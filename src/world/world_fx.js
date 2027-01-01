import * as THREE from 'three';
import { expandedHeightAt, WATER_Y as MAP_WATER_Y } from './world_map.js';

/* ============================================================================
 * AETHER HUNTERS — Genshin-Grade Painterly World Textures, Stylized Terrain,
 * Crystal Turquoise-Cobalt Water, Interactive Tree Chopping & Atmospheric FX
 * ============================================================================ */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
let _terrainTimeUniform = null;

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return { width: w, height: h, getContext() { return null; } };
}

function get2d(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try {
    const g = canvas.getContext('2d');
    if (g && typeof g.fillRect === 'function') return g;
  } catch (_) {
    // Headless fallback
  }
  return null;
}

function wrapOffsets(x, y, margin, size) {
  const xs = [0];
  const ys = [0];
  if (x < margin) xs.push(size);
  else if (x > size - margin) xs.push(-size);
  if (y < margin) ys.push(size);
  else if (y > size - margin) ys.push(-size);
  return { xs, ys };
}

function configureTexture(T, canvas, opts) {
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = opts.repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  tex.wrapT = opts.repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  tex.colorSpace = opts.srgb ? T.SRGBColorSpace : T.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = opts.anisotropy || 8;
  tex.needsUpdate = true;
  return tex;
}

function resolveAnisotropy(anisoOrRenderer) {
  if (typeof anisoOrRenderer === 'number' && Number.isFinite(anisoOrRenderer)) {
    return clamp(Math.floor(anisoOrRenderer), 1, 16);
  }
  if (anisoOrRenderer && anisoOrRenderer.capabilities && typeof anisoOrRenderer.capabilities.getMaxAnisotropy === 'function') {
    return clamp(anisoOrRenderer.capabilities.getMaxAnisotropy(), 1, 16);
  }
  return 8;
}

/* ============================================================================
 * 1. HIGH-RES PROCEDURAL WORLD TEXTURES (1024x1024 Terrain + 512x512 World)
 * ============================================================================ */

export function createWorldTextures(anisoOrRenderer, THREE_ARG) {
  const T = THREE_ARG || THREE;
  const aniso = resolveAnisotropy(anisoOrRenderer);
  const TS = 1024;
  const S = 512;

  // --- 1A. Genshin Hand-Painted 1024x1024 Crisp Gouache Terrain Detail (albedo + bump, seamlessly tiled) ---
  // Luminance-centered around high-key neutral (#e2e7dc) with crisp blade clusters, clover,
  // wildflower flecks, fine gravel pebbles, layered soil variation, and crisp heightmap relief.
  const terrC = makeCanvas(TS, TS);
  const terrB = makeCanvas(TS, TS);
  const tg = get2d(terrC);
  const tb = get2d(terrB);
  if (tg && tb) {
    const r = makeRng(4109);
    tg.fillStyle = '#e2e7dc';
    tg.fillRect(0, 0, TS, TS);
    tb.fillStyle = '#808080';
    tb.fillRect(0, 0, TS, TS);

    // Layer 1: Layered painterly soil/turf tonal brush patches (wrapped seamlessly)
    for (let i = 0; i < 280; i++) {
      const x = r() * TS, y = r() * TS;
      const rx = 24 + r() * 68;
      const ry = rx * (0.40 + r() * 0.48);
      const rot = (r() - 0.5) * 1.1;
      const roll = r();
      const tone = Math.floor(204 + r() * 44);
      let col;
      if (roll < 0.36) {
        // Warm sunlit meadow turf wash
        col = `rgba(${Math.min(255, tone + 12)},${Math.min(255, tone + 9)},${tone - 12},0.28)`;
      } else if (roll < 0.72) {
        // Cool lush clover/jade mid-patch
        col = `rgba(${tone - 16},${Math.min(255, tone + 6)},${tone - 6},0.26)`;
      } else {
        // Subtle earthy soil-humus underlayer
        col = `rgba(${tone - 12},${tone - 18},${tone - 28},0.24)`;
      }
      const bVal = Math.floor(92 + r() * 72);
      const bCol = `rgba(${bVal},${bVal},${bVal},0.24)`;
      const { xs, ys } = wrapOffsets(x, y, rx + 6, TS);
      for (const ox of xs) {
        for (const oy of ys) {
          tg.save();
          tg.translate(x + ox, y + oy);
          tg.rotate(rot);
          tg.fillStyle = col;
          tg.beginPath();
          if (typeof tg.ellipse === 'function') tg.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          else tg.arc(0, 0, rx * 0.72, 0, Math.PI * 2);
          tg.fill();
          tg.restore();

          tb.fillStyle = bCol;
          tb.beginPath();
          tb.arc(x + ox, y + oy, rx * 0.66, 0, Math.PI * 2);
          tb.fill();
        }
      }
    }

    // Layer 2: Crisp fine gravel pebbles & tactile soil crevices with directional rim highlights
    for (let i = 0; i < 640; i++) {
      const x = r() * TS, y = r() * TS;
      const rad = 1.8 + r() * 4.4;
      const isDark = r() < 0.44;
      const { xs, ys } = wrapOffsets(x, y, rad * 2.5 + 4, TS);
      for (const ox of xs) {
        for (const oy of ys) {
          // Crisp contact shadow rim beneath pebble
          tg.fillStyle = 'rgba(116,126,112,0.44)';
          tg.beginPath();
          tg.arc(x + ox + rad * 0.28, y + oy + rad * 0.34, rad * 1.06, 0, Math.PI * 2);
          tg.fill();
          // Pebble body
          tg.fillStyle = isDark
            ? `rgba(154,158,146,${(0.46 + r() * 0.22).toFixed(2)})`
            : `rgba(248,246,236,${(0.54 + r() * 0.24).toFixed(2)})`;
          tg.beginPath();
          tg.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
          tg.fill();
          // Crisp bump height + recessed groove
          tb.fillStyle = 'rgba(42,42,42,0.48)';
          tb.beginPath();
          tb.arc(x + ox + rad * 0.28, y + oy + rad * 0.34, rad * 1.08, 0, Math.PI * 2);
          tb.fill();
          tb.fillStyle = isDark ? 'rgba(182,182,182,0.52)' : 'rgba(238,238,238,0.62)';
          tb.beginPath();
          tb.arc(x + ox, y + oy, rad * 0.92, 0, Math.PI * 2);
          tb.fill();
        }
      }
    }

    // Layer 3: Razor-sharp hand-painted Genshin grass-blade fan clusters & sunlit tip strokes
    for (let i = 0; i < 1450; i++) {
      const bx = r() * TS, by = r() * TS;
      const blades = 3 + Math.floor(r() * 3);
      const baseLen = 14 + r() * 20;
      const { xs, ys } = wrapOffsets(bx, by, baseLen + 14, TS);

      // Grounding tuft root shadow dot
      for (const ox of xs) {
        for (const oy of ys) {
          tg.fillStyle = 'rgba(118,140,114,0.34)';
          tg.beginPath();
          tg.arc(bx + ox, by + oy + 1.5, 4.2 + r() * 2.5, 0, Math.PI * 2);
          tg.fill();
          tb.fillStyle = 'rgba(54,54,54,0.36)';
          tb.beginPath();
          tb.arc(bx + ox, by + oy + 1.5, 4.4, 0, Math.PI * 2);
          tb.fill();
        }
      }

      for (let b = 0; b < blades; b++) {
        const fan = (b - (blades - 1) * 0.5) * 0.36 + (r() - 0.5) * 0.16;
        const len = baseLen * (0.68 + r() * 0.48);
        const ang = -Math.PI * 0.5 + fan;
        const curve = fan * 13.5 + (r() - 0.5) * 6.0;
        const light = r() > 0.34;
        const w = 1.45 + r() * 1.65;
        const ex = bx + Math.cos(ang) * len;
        const ey = by + Math.sin(ang) * len;
        const cx = (bx + ex) * 0.5 + curve;
        const cy = (by + ey) * 0.5 - 3.2;
        const col = light
          ? `rgba(255,254,242,${(0.50 + r() * 0.32).toFixed(2)})`
          : `rgba(128,150,124,${(0.42 + r() * 0.28).toFixed(2)})`;
        const bCol = light
          ? `rgba(240,240,240,${(0.52 + r() * 0.30).toFixed(2)})`
          : `rgba(48,48,48,${(0.44 + r() * 0.28).toFixed(2)})`;
        for (const ox of xs) {
          for (const oy of ys) {
            tg.strokeStyle = col;
            tg.lineWidth = w;
            tg.lineCap = 'round';
            tg.beginPath();
            tg.moveTo(bx + ox, by + oy);
            if (typeof tg.quadraticCurveTo === 'function') {
              tg.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
            } else {
              tg.lineTo(ex + ox, ey + oy);
            }
            tg.stroke();

            tb.strokeStyle = bCol;
            tb.lineWidth = w * 1.05;
            tb.lineCap = 'round';
            tb.beginPath();
            tb.moveTo(bx + ox, by + oy);
            if (typeof tb.quadraticCurveTo === 'function') {
              tb.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
            } else {
              tb.lineTo(ex + ox, ey + oy);
            }
            tb.stroke();
          }
        }
      }
    }

    // Layer 4: Crisp clover rosettes & tiny sunlit cream/buttercup wildflower flecks
    for (let i = 0; i < 520; i++) {
      const x = r() * TS, y = r() * TS;
      const roll = r();
      const rad = 2.4 + r() * 3.4;
      const { xs, ys } = wrapOffsets(x, y, rad * 3.2 + 4, TS);
      for (const ox of xs) {
        for (const oy of ys) {
          if (roll < 0.62) {
            // Crisp 3-leaf clover rosette with subtle shadow backing
            tg.fillStyle = 'rgba(122,144,116,0.34)';
            tg.beginPath();
            tg.arc(x + ox + 1.0, y + oy + 1.2, rad * 1.35, 0, Math.PI * 2);
            tg.fill();
            tg.fillStyle = r() > 0.42 ? 'rgba(218,242,208,0.68)' : 'rgba(248,255,238,0.74)';
            for (let p = 0; p < 3; p++) {
              const pa = p * 2.094 + i;
              tg.beginPath();
              tg.arc(x + ox + Math.cos(pa) * rad * 0.92, y + oy + Math.sin(pa) * rad * 0.92, rad * 0.68, 0, Math.PI * 2);
              tg.fill();
            }
            tb.fillStyle = 'rgba(216,216,216,0.52)';
            tb.beginPath();
            tb.arc(x + ox, y + oy, rad * 1.12, 0, Math.PI * 2);
            tb.fill();
          } else {
            // Tiny crisp wildflower ivory / buttercup / soft-blossom pinpoint fleck
            const petalCol = roll < 0.82
              ? 'rgba(255,253,234,0.82)'
              : (roll < 0.92 ? 'rgba(255,246,196,0.78)' : 'rgba(255,236,244,0.76)');
            tg.fillStyle = petalCol;
            tg.beginPath();
            tg.arc(x + ox, y + oy, rad * 0.72, 0, Math.PI * 2);
            tg.fill();
            tb.fillStyle = 'rgba(232,232,232,0.54)';
            tb.beginPath();
            tb.arc(x + ox, y + oy, rad * 0.78, 0, Math.PI * 2);
            tb.fill();
          }
        }
      }
    }
  }

  // --- 1B. Genshin Hand-Painted Wood Bark (color + bump) for Trunks & Stumps ---
  const barkC = makeCanvas(S, S);
  const barkB = makeCanvas(S, S);
  const bg = get2d(barkC);
  const bb = get2d(barkB);
  if (bg && bb) {
    const r = makeRng(7231);
    // High-key warm parchment-wood base so chestnut/mahogany trunk tints stay rich & painterly
    bg.fillStyle = '#f6ece2';
    bg.fillRect(0, 0, S, S);
    bb.fillStyle = '#848484';
    bb.fillRect(0, 0, S, S);

    // Sinuous gouache bark ribbons (warm sunlit ridge + cool violet-brown shadow groove)
    for (let i = 0; i < 105; i++) {
      const bx = r() * S;
      const w = 4 + r() * 14;
      const dark = r() < 0.48;
      bg.strokeStyle = dark
        ? `rgba(170,138,132,${(0.24 + r() * 0.24).toFixed(2)})`
        : `rgba(255,250,242,${(0.32 + r() * 0.28).toFixed(2)})`;
      bg.lineWidth = w;
      bb.strokeStyle = dark
        ? `rgba(48,48,48,${(0.36 + r() * 0.28).toFixed(2)})`
        : `rgba(224,224,224,${(0.32 + r() * 0.28).toFixed(2)})`;
      bb.lineWidth = w * 0.85;

      const phase = r() * Math.PI * 2;
      const amp = 4 + r() * 8;
      const { xs } = wrapOffsets(bx, 0, amp + w + 4, S);
      for (const ox of xs) {
        bg.beginPath();
        bb.beginPath();
        for (let step = 0; step <= 16; step++) {
          const py = (step / 16) * S;
          const px = bx + ox + Math.sin((step / 16) * Math.PI * 2 + phase) * amp;
          if (step === 0) { bg.moveTo(px, py); bb.moveTo(px, py); }
          else { bg.lineTo(px, py); bb.lineTo(px, py); }
        }
        bg.stroke();
        bb.stroke();
      }
    }

    // Crisp painterly vertical bark fissures with warm sunlit edge highlights
    for (let i = 0; i < 250; i++) {
      const x = r() * S, y = r() * S, h = 24 + r() * 72;
      const wobble = (r() - 0.5) * 6;
      const { xs, ys } = wrapOffsets(x, y, h + 8, S);
      for (const ox of xs) {
        for (const oy of ys) {
          bg.strokeStyle = 'rgba(150,118,114,0.36)';
          bg.lineWidth = 1.2 + r() * 1.6;
          bg.beginPath();
          bg.moveTo(x + ox, y + oy);
          bg.lineTo(x + ox + wobble, y + oy + h);
          bg.stroke();

          bg.strokeStyle = 'rgba(255,249,240,0.38)';
          bg.lineWidth = 1.1;
          bg.beginPath();
          bg.moveTo(x + ox + 1.8, y + oy);
          bg.lineTo(x + ox + wobble + 1.8, y + oy + h);
          bg.stroke();

          bb.strokeStyle = 'rgba(34,34,34,0.50)';
          bb.lineWidth = 1.5 + r() * 1.6;
          bb.beginPath();
          bb.moveTo(x + ox, y + oy);
          bb.lineTo(x + ox + wobble, y + oy + h);
          bb.stroke();
        }
      }
    }

    // Cherry-bark horizontal lenticels + subtle painterly sage lichen flecks
    for (let i = 0; i < 140; i++) {
      const x = r() * S, y = r() * S, len = 10 + r() * 26;
      const { xs, ys } = wrapOffsets(x, y, len + 4, S);
      for (const ox of xs) {
        for (const oy of ys) {
          bg.strokeStyle = 'rgba(156,124,116,0.36)';
          bg.lineWidth = 2.0;
          bg.beginPath();
          bg.moveTo(x + ox - len * 0.5, y + oy);
          bg.lineTo(x + ox + len * 0.5, y + oy);
          bg.stroke();
          bg.strokeStyle = 'rgba(255,249,242,0.50)';
          bg.lineWidth = 1.4;
          bg.beginPath();
          bg.moveTo(x + ox - len * 0.45, y + oy - 2);
          bg.lineTo(x + ox + len * 0.45, y + oy - 2);
          bg.stroke();
          bb.strokeStyle = 'rgba(58,58,58,0.44)';
          bb.lineWidth = 2.1;
          bb.beginPath();
          bb.moveTo(x + ox - len * 0.5, y + oy);
          bb.lineTo(x + ox + len * 0.5, y + oy);
          bb.stroke();
        }
      }
    }
    for (let i = 0; i < 28; i++) {
      const lx = r() * S, ly = r() * S, lr = 5 + r() * 10;
      const { xs, ys } = wrapOffsets(lx, ly, lr + 3, S);
      for (const ox of xs) {
        for (const oy of ys) {
          bg.fillStyle = 'rgba(218,234,210,0.22)';
          bg.beginPath();
          bg.arc(lx + ox, ly + oy, lr, 0, Math.PI * 2);
          bg.fill();
        }
      }
    }

    // 4 sculpted bark knots
    for (let k = 0; k < 4; k++) {
      const kx = 64 + r() * (S - 128), ky = 64 + r() * (S - 128);
      for (let ring = 4; ring >= 1; ring--) {
        bg.strokeStyle = ring % 2 === 0 ? 'rgba(154,120,114,0.40)' : 'rgba(255,247,238,0.46)';
        bg.lineWidth = 2.4;
        bg.beginPath();
        bg.arc(kx, ky, ring * 5.2, 0, Math.PI * 2);
        bg.stroke();
        bb.strokeStyle = ring % 2 === 0 ? 'rgba(64,64,64,0.44)' : 'rgba(216,216,216,0.44)';
        bb.lineWidth = 2.4;
        bb.beginPath();
        bb.arc(kx, ky, ring * 5.2, 0, Math.PI * 2);
        bb.stroke();
      }
    }
  }

  // --- 1C. Fresh-Cut Wood Rings (for chopped stumps & wood logs) ---
  const cutC = makeCanvas(S, S);
  const cg = get2d(cutC);
  if (cg) {
    const r = makeRng(8842);
    const cx = S * 0.5, cy = S * 0.5;
    if (typeof cg.createRadialGradient === 'function') {
      const gr = cg.createRadialGradient(cx, cy, 8, cx, cy, S * 0.5);
      gr.addColorStop(0.0, '#f4ddb4');
      gr.addColorStop(0.45, '#e8c48d');
      gr.addColorStop(0.84, '#d8aa6e');
      gr.addColorStop(0.92, '#7d503a');
      gr.addColorStop(1.0, '#5a382c');
      cg.fillStyle = gr;
    } else {
      cg.fillStyle = '#e6c38d';
    }
    cg.fillRect(0, 0, S, S);

    // Annual growth rings
    for (let ring = 1; ring <= 22; ring++) {
      const rad = (ring / 23) * (S * 0.44);
      cg.strokeStyle = ring % 3 === 0 ? 'rgba(135,88,48,0.44)' : 'rgba(168,118,68,0.28)';
      cg.lineWidth = 1.4 + (ring % 4 === 0 ? 1.2 : 0.4);
      cg.beginPath();
      for (let a = 0; a <= 48; a++) {
        const ang = (a / 48) * Math.PI * 2;
        const wob = Math.sin(ang * 3 + ring * 0.7) * 3.5 + Math.cos(ang * 5 - ring) * 2.0;
        const px = cx + Math.cos(ang) * (rad + wob);
        const py = cy + Math.sin(ang) * (rad + wob);
        if (a === 0) cg.moveTo(px, py);
        else cg.lineTo(px, py);
      }
      cg.closePath();
      cg.stroke();
    }

    // Radial wood grain checks / splits
    for (let i = 0; i < 18; i++) {
      const ang = r() * Math.PI * 2;
      const r0 = 12 + r() * 45;
      const r1 = r0 + 50 + r() * 145;
      cg.strokeStyle = 'rgba(116,74,40,0.34)';
      cg.lineWidth = 1.1 + r() * 1.4;
      cg.beginPath();
      cg.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      cg.lineTo(cx + Math.cos(ang + (r() - 0.5) * 0.08) * r1, cy + Math.sin(ang + (r() - 0.5) * 0.08) * r1);
      cg.stroke();
    }
  }

  // --- 1D. Genshin Painterly Gouache Blossom & Leaf-Fan Canopy Texture ---
  const canC = makeCanvas(S, S);
  const canB = makeCanvas(S, S);
  const lg = get2d(canC);
  const lb = get2d(canB);
  if (lg && lb) {
    const r = makeRng(5591);
    lg.fillStyle = '#eceaf3';
    lg.fillRect(0, 0, S, S);
    lb.fillStyle = '#7a7a7a';
    lb.fillRect(0, 0, S, S);

    // Cool sky-lavender shadow pockets giving canopy volumetric gouache depth
    for (let i = 0; i < 190; i++) {
      const x = r() * S, y = r() * S, rad = 14 + r() * 26;
      const { xs, ys } = wrapOffsets(x, y, rad + 4, S);
      for (const ox of xs) {
        for (const oy of ys) {
          lg.fillStyle = 'rgba(188,186,216,0.32)';
          lg.beginPath();
          lg.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
          lg.fill();
          lb.fillStyle = 'rgba(54,54,54,0.32)';
          lb.beginPath();
          lb.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
          lb.fill();
        }
      }
    }

    // Painterly leaf-fan gouache brush sprays (elliptical tapered leaf petals)
    for (let i = 0; i < 260; i++) {
      const x = r() * S, y = r() * S;
      const pr = 8 + r() * 12;
      const rot = r() * Math.PI * 2;
      const bright = r() > 0.36;
      const col = bright
        ? `rgba(255,254,248,${(0.38 + r() * 0.36).toFixed(2)})`
        : `rgba(220,222,238,${(0.34 + r() * 0.30).toFixed(2)})`;
      const bCol = bright ? 'rgba(218,218,218,0.40)' : 'rgba(136,136,136,0.36)';
      const { xs, ys } = wrapOffsets(x, y, pr * 2.4 + 4, S);
      for (const ox of xs) {
        for (const oy of ys) {
          for (let k = 0; k < 4; k++) {
            const a = rot + (k - 1.5) * 0.55;
            const px = x + ox + Math.cos(a) * pr * 0.62;
            const py = y + oy + Math.sin(a) * pr * 0.62;
            lg.save();
            lg.translate(px, py);
            lg.rotate(a);
            lg.fillStyle = col;
            lg.beginPath();
            if (typeof lg.ellipse === 'function') lg.ellipse(0, 0, pr * 0.72, pr * 0.36, 0, 0, Math.PI * 2);
            else lg.arc(0, 0, pr * 0.48, 0, Math.PI * 2);
            lg.fill();
            lg.restore();

            lb.fillStyle = bCol;
            lb.beginPath();
            lb.arc(px, py, pr * 0.44, 0, Math.PI * 2);
            lb.fill();
          }
        }
      }
    }

    // Crisp luminous 5-petal blossom highlight clusters
    for (let i = 0; i < 320; i++) {
      const x = r() * S, y = r() * S;
      const pr = 4.5 + r() * 8.5;
      const rot = r() * Math.PI * 2;
      const bright = r() > 0.30;
      const col = bright
        ? `rgba(255,255,252,${(0.46 + r() * 0.42).toFixed(2)})`
        : `rgba(226,224,242,${(0.38 + r() * 0.34).toFixed(2)})`;
      const bCol = bright ? 'rgba(232,232,232,0.46)' : 'rgba(154,154,154,0.38)';
      const { xs, ys } = wrapOffsets(x, y, pr * 2.4 + 4, S);
      for (const ox of xs) {
        for (const oy of ys) {
          lg.fillStyle = col;
          lb.fillStyle = bCol;
          for (let p = 0; p < 5; p++) {
            const a = rot + (p * Math.PI * 2) / 5;
            const px = x + ox + Math.cos(a) * pr * 0.72;
            const py = y + oy + Math.sin(a) * pr * 0.72;
            lg.beginPath();
            lg.arc(px, py, pr * 0.54, 0, Math.PI * 2);
            lg.fill();
            lb.beginPath();
            lb.arc(px, py, pr * 0.52, 0, Math.PI * 2);
            lb.fill();
          }
        }
      }
    }
  }

  // --- 1E. Genshin Hand-Painted Dressed Limestone & Granite Texture (color + bump) ---
  const stoneC = makeCanvas(S, S);
  const stoneB = makeCanvas(S, S);
  const sg = get2d(stoneC);
  const sb = get2d(stoneB);
  if (sg && sb) {
    const r = makeRng(9127);
    sg.fillStyle = '#e4e7f0';
    sg.fillRect(0, 0, S, S);
    sb.fillStyle = '#a8a8a8';
    sb.fillRect(0, 0, S, S);

    const rows = 8;
    const rowH = S / rows;
    for (let row = 0; row < rows; row++) {
      const cols = 4;
      const colW = S / cols;
      const shift = (row % 2) * (colW * 0.5);
      for (let col = -1; col <= cols; col++) {
        const bx = col * colW + shift;
        const by = row * rowH;
        const shade = Math.floor(218 + (r() - 0.5) * 30);
        const warmShift = Math.floor((r() - 0.5) * 10);
        sg.fillStyle = `rgb(${clamp(shade + warmShift, 180, 255)},${clamp(shade + 2, 182, 255)},${clamp(shade + 10 - warmShift * 0.4, 190, 255)})`;
        sg.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);

        // Soft painterly watercolor wash inside each stone block
        sg.fillStyle = r() > 0.5 ? 'rgba(255,252,242,0.22)' : 'rgba(154,166,196,0.18)';
        sg.beginPath();
        sg.arc(bx + colW * (0.28 + r() * 0.44), by + rowH * (0.28 + r() * 0.44), rowH * 0.42, 0, Math.PI * 2);
        sg.fill();

        // Warm sunlit top-left chisel bevel & cool periwinkle-slate shadow bevel
        sg.fillStyle = 'rgba(255,253,246,0.48)';
        sg.fillRect(bx + 3, by + 3, colW - 6, 4);
        sg.fillRect(bx + 3, by + 3, 3, rowH - 6);
        sg.fillStyle = 'rgba(122,132,162,0.36)';
        sg.fillRect(bx + 3, by + rowH - 7, colW - 6, 4);

        const bShade = Math.floor(178 + (r() - 0.5) * 36);
        sb.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
        sb.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      }
      // Horizontal mortar groove with delicate mossy crevice tint
      sg.fillStyle = 'rgba(114,124,146,0.70)';
      sg.fillRect(0, row * rowH - 2, S, 4);
      sb.fillStyle = '#262626';
      sb.fillRect(0, row * rowH - 2, S, 4);
    }

    // Vertical mortar joints
    for (let row = 0; row < rows; row++) {
      const cols = 4, colW = S / cols, shift = (row % 2) * (colW * 0.5);
      for (let col = 0; col <= cols; col++) {
        const vx = ((col * colW + shift) % S + S) % S;
        sg.fillStyle = 'rgba(114,124,146,0.70)';
        sg.fillRect(vx - 2, row * rowH, 4, rowH);
        sb.fillStyle = '#262626';
        sb.fillRect(vx - 2, row * rowH, 4, rowH);
      }
    }

    // Limestone mineral flecks, subtle moss specks & weathered hairline cracks
    for (let i = 0; i < 950; i++) {
      const x = r() * S, y = r() * S, rad = 0.8 + r() * 2.2;
      const dark = r() < 0.52;
      sg.fillStyle = dark ? 'rgba(130,138,162,0.28)' : 'rgba(255,253,246,0.40)';
      sg.fillRect(x, y, rad, rad);
      sb.fillStyle = dark ? 'rgba(72,72,72,0.35)' : 'rgba(225,225,225,0.35)';
      sb.fillRect(x, y, rad, rad);
    }
    for (let i = 0; i < 36; i++) {
      const mx = r() * S, my = Math.floor(r() * rows) * rowH + (r() - 0.5) * 6;
      sg.fillStyle = 'rgba(164,194,154,0.28)';
      sg.beginPath();
      sg.arc(mx, my, 3 + r() * 5, 0, Math.PI * 2);
      sg.fill();
    }
    for (let i = 0; i < 24; i++) {
      let cx = r() * S, cy = r() * S;
      sg.strokeStyle = 'rgba(104,112,136,0.36)';
      sg.lineWidth = 1.1;
      sb.strokeStyle = 'rgba(40,40,40,0.48)';
      sb.lineWidth = 1.4;
      sg.beginPath(); sb.beginPath();
      sg.moveTo(cx, cy); sb.moveTo(cx, cy);
      for (let k = 0; k < 5; k++) {
        cx += (r() - 0.5) * 24;
        cy += (r() - 0.5) * 24;
        sg.lineTo(cx, cy); sb.lineTo(cx, cy);
      }
      sg.stroke(); sb.stroke();
    }
  }

  // --- 1F. Inazuma Glazed Kawara Ceramic Roof Tile Texture (color + bump) ---
  const roofC = makeCanvas(S, S);
  const roofB = makeCanvas(S, S);
  const rg = get2d(roofC);
  const rb = get2d(roofB);
  if (rg && rb) {
    const r = makeRng(3347);
    rg.fillStyle = '#d4dae8';
    rg.fillRect(0, 0, S, S);
    rb.fillStyle = '#808080';
    rb.fillRect(0, 0, S, S);

    const rows = 8, cols = 8;
    const rh = S / rows, cw = S / cols;
    for (let row = 0; row < rows; row++) {
      const y = row * rh;
      for (let col = 0; col < cols; col++) {
        const x = col * cw;
        const v = Math.floor(208 + (r() - 0.5) * 22);
        if (typeof rg.createLinearGradient === 'function') {
          const gr = rg.createLinearGradient(x, y, x + cw, y);
          gr.addColorStop(0.0, `rgb(${v - 28},${v - 22},${v - 10})`);
          gr.addColorStop(0.32, `rgb(${Math.min(255, v + 32)},${Math.min(255, v + 34)},${Math.min(255, v + 40)})`);
          gr.addColorStop(0.68, `rgb(${v + 4},${v + 8},${Math.min(255, v + 18)})`);
          gr.addColorStop(1.0, `rgb(${v - 34},${v - 28},${v - 16})`);
          rg.fillStyle = gr;
        } else {
          rg.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
        }
        rg.fillRect(x, y, cw, rh);

        // Luminous sky-glaze sheen streak along tile crest
        rg.fillStyle = 'rgba(255,254,250,0.22)';
        rg.fillRect(x + cw * 0.24, y + 4, cw * 0.14, rh - 10);

        if (typeof rb.createLinearGradient === 'function') {
          const bgr = rb.createLinearGradient(x, y, x + cw, y);
          bgr.addColorStop(0.0, '#3a3a3a');
          bgr.addColorStop(0.35, '#ececec');
          bgr.addColorStop(0.75, '#b2b2b2');
          bgr.addColorStop(1.0, '#2e2e2e');
          rb.fillStyle = bgr;
        } else {
          rb.fillStyle = '#a0a0a0';
        }
        rb.fillRect(x, y, cw, rh);

        // Scalloped lower tile lip & decorative nokimarugawara round end-cap medallion
        rg.fillStyle = 'rgba(70,78,110,0.50)';
        rg.beginPath();
        rg.arc(x + cw * 0.5, y + rh - 2, cw * 0.44, Math.PI, Math.PI * 2);
        rg.fill();
        rg.strokeStyle = 'rgba(246,248,255,0.44)';
        rg.lineWidth = 1.6;
        rg.beginPath();
        rg.arc(x + cw * 0.5, y + rh - 5, cw * 0.22, Math.PI, Math.PI * 2);
        rg.stroke();
      }
      // Crisp overlap eave shadow
      rg.fillStyle = 'rgba(56,64,94,0.56)';
      rg.fillRect(0, y + rh - 5, S, 5);
      rb.fillStyle = '#202020';
      rb.fillRect(0, y + rh - 5, S, 5);
    }
  }

  // --- 1G. Genshin Hand-Painted Architectural Cedar Plank Texture (color + bump) ---
  const plankC = makeCanvas(S, S);
  const plankB = makeCanvas(S, S);
  const pg = get2d(plankC);
  const pb = get2d(plankB);
  if (pg && pb) {
    const r = makeRng(6183);
    const planks = 6;
    const ph = S / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const base = Math.floor(226 + (r() - 0.5) * 24);
      pg.fillStyle = `rgb(${Math.min(255, base + 12)},${base + 2},${base - 14})`;
      pg.fillRect(0, y, S, ph);
      pb.fillStyle = '#b4b4b4';
      pb.fillRect(0, y, S, ph);

      // Soft warm gouache color variation wash along plank
      pg.fillStyle = i % 2 === 0 ? 'rgba(255,248,232,0.18)' : 'rgba(208,176,144,0.14)';
      pg.fillRect(0, y + 6, S, ph * 0.45);

      // Flowing hand-painted horizontal wood grain ribbons
      for (let s = 0; s < 42; s++) {
        const sy = y + 4 + r() * (ph - 8);
        const dark = r() < 0.54;
        pg.strokeStyle = dark ? 'rgba(136,100,78,0.22)' : 'rgba(255,250,238,0.26)';
        pg.lineWidth = 1.0 + r() * 1.8;
        pg.beginPath();
        pg.moveTo(0, sy);
        for (let sx = 64; sx <= S; sx += 64) {
          pg.lineTo(sx, sy + Math.sin(sx * 0.025 + s) * 2.4);
        }
        pg.stroke();

        pb.strokeStyle = dark ? 'rgba(84,84,84,0.24)' : 'rgba(216,216,216,0.24)';
        pb.lineWidth = 1.2;
        pb.beginPath();
        pb.moveTo(0, sy);
        pb.lineTo(S, sy);
        pb.stroke();
      }

      // Subtle wood-grain knot whorl per plank
      const kx = ((i * 211 + 140) % (S - 80)) + 40;
      const ky = y + ph * (0.35 + (i % 2) * 0.28);
      pg.strokeStyle = 'rgba(132,96,74,0.26)';
      pg.lineWidth = 1.4;
      pg.beginPath();
      if (typeof pg.ellipse === 'function') pg.ellipse(kx, ky, 14, 5.5, 0, 0, Math.PI * 2);
      else pg.arc(kx, ky, 7, 0, Math.PI * 2);
      pg.stroke();

      // Sunlit plank bevel highlight + crisp joinery groove & pegs
      pg.fillStyle = 'rgba(255,250,238,0.40)';
      pg.fillRect(0, y + 3, S, 3);
      pg.fillStyle = 'rgba(86,62,50,0.68)';
      pg.fillRect(0, y, S, 3);
      pb.fillStyle = '#242424';
      pb.fillRect(0, y, S, 4);

      const joinX = ((i * 173 + 96) % (S - 40)) + 20;
      pg.fillStyle = 'rgba(86,62,50,0.64)';
      pg.fillRect(joinX - 1.5, y, 3, ph);
      pb.fillStyle = '#242424';
      pb.fillRect(joinX - 1.5, y, 3, ph);
      for (const px of [joinX - 10, joinX + 10]) {
        for (const py of [y + ph * 0.28, y + ph * 0.72]) {
          pg.fillStyle = 'rgba(92,66,52,0.60)';
          pg.beginPath();
          pg.arc(px, py, 2.8, 0, Math.PI * 2);
          pg.fill();
        }
      }
    }
  }

  // --- 1H. Soft Glowing Circular Radial Sprite (sparks / embers / fireflies) ---
  const spSize = 256;
  const sparkC = makeCanvas(spSize, spSize);
  const spg = get2d(sparkC);
  if (spg) {
    const c = spSize * 0.5;
    if (typeof spg.createRadialGradient === 'function') {
      const g = spg.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.22, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.48, 'rgba(255,255,255,0.42)');
      g.addColorStop(0.78, 'rgba(255,255,255,0.08)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      spg.fillStyle = g;
      spg.fillRect(0, 0, spSize, spSize);
    } else {
      spg.fillStyle = '#ffffff';
      spg.beginPath();
      spg.arc(c, c, c * 0.6, 0, Math.PI * 2);
      spg.fill();
    }
  }

  // --- 1I. Water Ripple Ring Sprite ---
  const ripC = makeCanvas(spSize, spSize);
  const ripg = get2d(ripC);
  if (ripg) {
    const c = spSize * 0.5;
    if (typeof ripg.createRadialGradient === 'function') {
      const g = ripg.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      g.addColorStop(0.38, 'rgba(255,255,255,0.0)');
      g.addColorStop(0.47, 'rgba(255,255,255,0.45)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.04)');
      g.addColorStop(0.68, 'rgba(255,255,255,0.12)');
      g.addColorStop(0.78, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.87, 'rgba(255,255,255,0.22)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ripg.fillStyle = g;
      ripg.fillRect(0, 0, spSize, spSize);
    }
  }

  // --- 1J. Wide Soft Atmospheric Glow Sprite (lanterns / campfire aura) ---
  const glowC = makeCanvas(spSize, spSize);
  const glg = get2d(glowC);
  if (glg) {
    const c = spSize * 0.5;
    if (typeof glg.createRadialGradient === 'function') {
      const g = glg.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0.0, 'rgba(255,250,235,0.92)');
      g.addColorStop(0.28, 'rgba(255,220,165,0.52)');
      g.addColorStop(0.62, 'rgba(255,180,105,0.14)');
      g.addColorStop(1.0, 'rgba(255,150,70,0.0)');
      glg.fillStyle = g;
      glg.fillRect(0, 0, spSize, spSize);
    }
  }

  const textures = {
    terrainMap: configureTexture(T, terrC, { repeat: true, srgb: true, anisotropy: aniso }),
    terrainBump: configureTexture(T, terrB, { repeat: true, srgb: false, anisotropy: aniso }),
    barkMap: configureTexture(T, barkC, { repeat: true, srgb: true, anisotropy: aniso }),
    barkBump: configureTexture(T, barkB, { repeat: true, srgb: false, anisotropy: aniso }),
    woodCutMap: configureTexture(T, cutC, { repeat: false, srgb: true, anisotropy: aniso }),
    canopyMap: configureTexture(T, canC, { repeat: true, srgb: true, anisotropy: aniso }),
    canopyBump: configureTexture(T, canB, { repeat: true, srgb: false, anisotropy: aniso }),
    stoneMap: configureTexture(T, stoneC, { repeat: true, srgb: true, anisotropy: aniso }),
    stoneBump: configureTexture(T, stoneB, { repeat: true, srgb: false, anisotropy: aniso }),
    roofTileMap: configureTexture(T, roofC, { repeat: true, srgb: true, anisotropy: aniso }),
    roofTileBump: configureTexture(T, roofB, { repeat: true, srgb: false, anisotropy: aniso }),
    plankMap: configureTexture(T, plankC, { repeat: true, srgb: true, anisotropy: aniso }),
    plankBump: configureTexture(T, plankB, { repeat: true, srgb: false, anisotropy: aniso }),
    sparkSprite: configureTexture(T, sparkC, { repeat: false, srgb: true, anisotropy: 4 }),
    rippleSprite: configureTexture(T, ripC, { repeat: false, srgb: true, anisotropy: 4 }),
    softGlowSprite: configureTexture(T, glowC, { repeat: false, srgb: true, anisotropy: 4 }),
  };

  // Tune repeats for crisp world scale (1024x1024 terrain -> 5.33m/tile = 192 texels/m!)
  textures.terrainMap.repeat.set(12, 12);
  textures.terrainBump.repeat.set(12, 12);
  textures.barkMap.repeat.set(2, 3);
  textures.barkBump.repeat.set(2, 3);
  textures.canopyMap.repeat.set(2, 2);
  textures.canopyBump.repeat.set(2, 2);
  textures.stoneMap.repeat.set(2, 2);
  textures.stoneBump.repeat.set(2, 2);
  textures.roofTileMap.repeat.set(3, 3);
  textures.roofTileBump.repeat.set(3, 3);
  textures.plankMap.repeat.set(2, 2);
  textures.plankBump.repeat.set(2, 2);

  Object.defineProperty(textures, 'dispose', {
    enumerable: false,
    value() {
      for (const k of Object.keys(textures)) {
        const t = textures[k];
        if (t && typeof t.dispose === 'function') t.dispose();
      }
    },
  });

  return textures;
}

/* ============================================================================
 * 2. MULTI-SURFACE PHOTOREAL + ANIME TERRAIN MATERIAL
 *    (Grass Blades, Forest Humus/Moss, Dirt/Gravel Footpaths, Wind-Rippled &
 *     Wet-Glossy Sand Beach, Stratified Cliffs, Sparkle Snow & Rain Puddles)
 * ============================================================================ */

export function createEnhancedTerrainMaterial(toonGrad, tex, THREE_ARG) {
  const T = THREE_ARG || THREE;
  const opts = {
    color: 0xffffff,
    vertexColors: true,
    gradientMap: toonGrad || null,
  };
  if (tex && tex.terrainMap) {
    tex.terrainMap.repeat.set(12, 12);
    opts.map = tex.terrainMap;
  }
  if (tex && tex.terrainBump) {
    tex.terrainBump.repeat.set(12, 12);
    opts.bumpMap = tex.terrainBump;
    opts.bumpScale = 0.24;
  }

  const uTime = { value: 0 };
  const uWetness = { value: 0 };
  const uRain = { value: 0 };
  const uWind = { value: 0.25 };
  const uWaterY = { value: Number.isFinite(MAP_WATER_Y) ? MAP_WATER_Y : -1.2 };
  _terrainTimeUniform = uTime;

  const mat = new T.MeshToonMaterial(opts);
  mat.userData.uTime = uTime;
  mat.userData.uWetness = uWetness;
  mat.userData.uRain = uRain;
  mat.userData.uWind = uWind;
  mat.userData.uWaterY = uWaterY;

  mat.userData.setWeather = (wetness, rain, wind) => {
    let wVal = wetness;
    let rVal = rain;
    let wiVal = wind;
    if (wetness && typeof wetness === 'object') {
      wVal = wetness.wetness;
      rVal = wetness.rain;
      wiVal = wetness.wind;
    }
    if (Number.isFinite(wVal)) uWetness.value = clamp(wVal, 0, 1);
    if (Number.isFinite(rVal)) uRain.value = clamp(rVal, 0, 1);
    if (Number.isFinite(wiVal)) uWind.value = clamp(wiVal, 0, 2.5);
  };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uWetness = uWetness;
    shader.uniforms.uRain = uRain;
    shader.uniforms.uWind = uWind;
    shader.uniforms.uWaterY = uWaterY;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vTerrWPos;
varying vec3 vTerrWNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 _tWPos = modelMatrix * vec4(transformed, 1.0);
vTerrWPos = _tWPos.xyz;
vec3 _rawN = (modelMatrix * vec4(objectNormal, 0.0)).xyz;
float _nLen = length(_rawN);
vTerrWNorm = _nLen > 1e-5 ? (_rawN / _nLen) : vec3(0.0, 1.0, 0.0);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uWetness;
uniform float uRain;
uniform float uWind;
uniform float uWaterY;
varying vec3 vTerrWPos;
varying vec3 vTerrWNorm;

float _tHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 _tHash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float _tNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(_tHash12(i), _tHash12(i + vec2(1.0, 0.0)), u.x),
    mix(_tHash12(i + vec2(0.0, 1.0)), _tHash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float _tFbm2(vec2 p) {
  float v = _tNoise(p) * 0.65;
  p = mat2(0.80, -0.60, 0.60, 0.80) * p * 2.07 + vec2(3.1, -1.7);
  v += _tNoise(p) * 0.35;
  return v;
}

// Fine concentric raindrop ripples inside terrain puddles (returns dNx, dNz, ringHi)
vec3 _tRainRipples(vec2 wp, float t) {
  vec3 acc = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float sc = layer == 0 ? 1.55 : 2.35;
    vec2 sp = wp * sc + vec2(float(layer) * 17.3, float(layer) * -11.9);
    vec2 cell = floor(sp);
    vec2 f = fract(sp);
    vec2 h = _tHash22(cell + float(layer) * 41.7);
    vec2 center = 0.22 + 0.56 * h;
    float cycle = fract(t * (0.95 + h.x * 0.55) + h.y * 6.2831);
    vec2 d = f - center;
    float dist = length(d);
    float rad = cycle * 0.44;
    float ringD = dist - rad;
    float env = (1.0 - cycle) * smoothstep(0.0, 0.08, cycle) * exp(-ringD * ringD * 95.0);
    float wave = sin(ringD * 44.0) * env;
    vec2 dir = dist > 1e-3 ? (d / dist) : vec2(0.0);
    acc.xy += dir * wave * 0.38;
    acc.z += max(wave, 0.0) * 0.55;
  }
  return acc;
}`
      )
      .replace(
        '#include <map_fragment>',
        `vec4 _tMapSample = vec4(1.0);
#ifdef USE_MAP
  _tMapSample = texture2D( map, vMapUv );
  #ifdef DECODE_VIDEO_TEXTURE
    _tMapSample = sRGBTransferEOTF( _tMapSample );
  #endif
#endif`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 _tWorldBump = vec3(0.0);
float _tGrassMask = 0.0;
float _tWetShore = 0.0;
float _tPuddle = 0.0;
float _tRoughWet = 0.0;
float _tSnowSparkle = 0.0;
float _tPuddleRing = 0.0;
{
  vec3 _wn = normalize(vTerrWNorm + vec3(0.0, 1e-5, 0.0));
  vec2 _wp = vTerrWPos.xz;
  float _hRel = vTerrWPos.y - uWaterY;
  vec3 _vc = diffuseColor.rgb;
  float _camD = length(vTerrWPos - cameraPosition);
  float _near = 1.0 - smoothstep(14.0, 58.0, _camD);
  float _mid = 1.0 - smoothstep(42.0, 160.0, _camD);
  // Derivative-guarded near-camera micro-detail envelope (fades cleanly past 45m -> zero moire!)
  float _pixAA = 1.0 - smoothstep(0.055, 0.22, length(fwidth(_wp)));
  float _nearMicro = (1.0 - smoothstep(12.0, 45.0, _camD)) * _pixAA;

  // Luminance-centered high-res 1024x1024 painterly detail modulation (preserves vivid biome hue!)
  vec3 _tMapDet = vec3(1.0);
  #ifdef USE_MAP
    _tMapDet = clamp((_tMapSample.rgb - 0.74) * 1.38 + 1.0, 0.56, 1.34);
  #endif

  // Dual-scale near-camera world-space micro-detail (~1.4m tuft clumps + ~0.4m blade/pebble grain)
  float _micro14 = _tNoise(_wp * 0.72 + vec2(3.1, -2.4)) * 0.58 + _tNoise(_wp * 1.48 - vec2(1.9, 4.7)) * 0.42;
  float _micro04A = _tNoise(vec2(_wp.x * 2.55 + _wp.y * 0.95, _wp.y * 3.85 - _wp.x * 0.80));
  float _micro04B = _tNoise(_wp * 5.20 + vec2(-6.3, 2.9));
  float _microDual = (_micro14 - 0.5) * 0.55 + (_micro04A * 0.58 + _micro04B * 0.42 - 0.5) * 0.75;

  // ---- A. Multi-Surface Classification from World Slope, Height & Pure Vertex Color ----
  float _vcLum = dot(_vc, vec3(0.299, 0.587, 0.114));
  float _slope = 1.0 - smoothstep(0.58, 0.84, _wn.y);

  // Highland Snow (alpine peaks > 34m or bright high-altitude snow blankets > 21m)
  float _snowCue = smoothstep(0.42, 0.62, min(_vc.r, min(_vc.g, _vc.b))) * smoothstep(21.0, 30.0, vTerrWPos.y);
  float _snowW = clamp(
    max(smoothstep(35.0, 44.0, vTerrWPos.y), _snowCue) * smoothstep(0.48, 0.78, _wn.y),
    0.0,
    1.0
  );

  // Sandy Shoreline & Beach near WATER_Y
  float _shoreZone = 1.0 - smoothstep(0.65, 2.05, _hRel);
  float _sandHue = smoothstep(-0.02, 0.12, _vc.r - _vc.b * 0.92);
  float _sandW = clamp(_shoreZone * mix(0.62, 1.0, _sandHue) * smoothstep(0.58, 0.82, _wn.y) * (1.0 - _snowW), 0.0, 1.0);

  // Dirt & Ochre Footpaths (warm r > g > b above shoreline on walkable slopes)
  float _dirtHue = smoothstep(-0.03, 0.10, _vc.r - _vc.g * 0.96)
                 * smoothstep(0.06, 0.24, _vc.r - _vc.b)
                 * smoothstep(0.16, 0.42, _vc.r);
  float _dirtW = clamp(_dirtHue * (1.0 - _slope) * (1.0 - _sandW) * (1.0 - _snowW), 0.0, 1.0);

  // Steep Cliffs & Rocky Slopes (vWN.y < 0.78 plus exposed high rock)
  float _rockW = clamp(_slope * 1.15 + smoothstep(28.0, 38.0, vTerrWPos.y) * (1.0 - _snowW) * 0.52, 0.0, 1.0) * (1.0 - _snowW * 0.82);

  // Remaining walkable ground is Meadow Grass / Forest Floor
  float _grassW = clamp(1.0 - max(max(_rockW, _sandW), max(_dirtW, _snowW)), 0.0, 1.0);
  _tGrassMask = _grassW;

  // Forest / dark-moss humus detector (Shadow Forest teal-jade & shaded woodland hollows)
  float _forestCue = clamp(
    (1.0 - smoothstep(0.12, 0.30, _vcLum)) * 0.70 + smoothstep(-0.02, 0.08, _vc.b - _vc.r) * 0.72,
    0.0,
    1.0
  );

  vec3 _col = _vc;
  vec2 _bGrad = vec2(0.0);

  // ---- B. Surface 1: Meadow Grass & Forest Humus/Moss/Pine-Needles ----
  if (_grassW > 0.005) {
    float _tuftMacro = _tFbm2(_wp * 0.42 + vec2(1.7, -3.2));
    float _cloverPatch = _tNoise(_wp * 1.45 - vec2(4.1, 2.6));
    // Crisp multi-scale anisotropic grass blade grain (zero periodic tiling!)
    float _blade1 = _tNoise(vec2(_wp.x * 9.2 + _wp.y * 3.4, _wp.y * 13.8 - _wp.x * 2.8));
    float _blade2 = _tNoise(vec2(_wp.x * 21.5 - _wp.y * 8.4, _wp.y * 11.2 + _wp.x * 16.4));
    float _bladeUltra = _tNoise(_wp * 34.0 + vec2(-5.1, 7.3));
    float _bladeFine = _blade1 * 0.46 + _blade2 * 0.36 + _bladeUltra * 0.18;

    // Meadow grass modulation: crisp 62% luminance-centered painterly albedo + dual-scale near micro-detail!
    vec3 _meadowCol = _vc * mix(vec3(1.0), _tMapDet, 0.62);
    float _rootAO = smoothstep(0.14, 0.78, _bladeFine);
    _meadowCol *= mix(0.82, 1.15, _rootAO * 0.72 + _tuftMacro * 0.28);
    // Crisp dual-scale near-camera blade/tuft relief (0.4m & 1.4m, fades out smoothly past 45m!)
    _meadowCol *= 1.0 + _microDual * (0.28 * _nearMicro);
    // Organic clover / warm straw / soil-peep tonal variety
    vec3 _cloverTint = mix(vec3(0.86, 1.08, 0.84), vec3(1.08, 1.03, 0.85), _cloverPatch);
    _meadowCol *= mix(vec3(1.0), _cloverTint, 0.36 * _mid);
    // Tiny warm humus peeks between tufts
    float _soilGap = (1.0 - smoothstep(0.20, 0.42, _tuftMacro * 0.55 + _bladeFine * 0.45)) * _near;
    _meadowCol = mix(_meadowCol, _meadowCol * vec3(0.75, 0.65, 0.51), _soilGap * 0.34);

    // Keep bright meadows green even under the warm directional light.
    vec3 _grassFinal = _meadowCol * mix(vec3(.84,1.02,.94),vec3(1.02,1.05,.93),_tuftMacro);
    // Skip woodland noise layers on open grass, the most common foreground.
    if (_forestCue > .005) {
      float _mossCush = smoothstep(0.36, 0.74, _tFbm2(_wp * 0.85 + vec2(-6.3, 4.9)));
      float _needleA = _tNoise(vec2(_wp.x * 16.0 + _wp.y * 4.5, _wp.y * 4.2 - _wp.x * 11.0));
      float _needleB = _tNoise(vec2(_wp.x * 5.0 - _wp.y * 15.5, _wp.y * 12.5 + _wp.x * 5.5));
      float _needles = smoothstep(0.64, 0.88, max(_needleA, _needleB)) * _near;
      float _leafLitter = smoothstep(0.76, 0.92, _tNoise(_wp * 5.4 + vec2(9.2, -3.8))) * _near;

      vec3 _forestCol = _vc * mix(vec3(1.0), _tMapDet, 0.48) * mix(0.78, 1.15, _mossCush * 0.68 + _bladeFine * 0.32);
      // Rich dark woodland soil humus in recessed pockets
      _forestCol = mix(_forestCol, _forestCol * vec3(0.68, 0.58, 0.48), (1.0 - _mossCush) * 0.45 * _mid);
      // Warm amber-brown fallen pine needles & occasional dry forest leaf specks
      _forestCol = mix(_forestCol, vec3(0.24, 0.16, 0.09), _needles * 0.44);
      _forestCol = mix(_forestCol, vec3(0.34, 0.22, 0.11), _leafLitter * 0.38);

      _grassFinal = mix(_grassFinal, _forestCol, _forestCue);
    }

    // Animated rolling Genshin meadow wind-wave sheen (responds smoothly to uWind)
    float _isLush = smoothstep(0.75, 0.91, _wn.y) * (1.0 - _forestCue * 0.65);
    float _wSpd = 1.05 + uWind * 1.15;
    float _wProj = _wp.x * 0.105 + _wp.y * 0.082;
    float _g1 = sin(_wProj - uTime * _wSpd + sin(_wp.y * 0.062 + uTime * 0.32) * 1.55);
    float _g2 = sin((_wp.x * 0.22 - _wp.y * 0.17) - uTime * (_wSpd * 1.38)) * 0.42;
    float _wWave = smoothstep(0.24, 0.95, (_g1 * 0.70 + _g2 * 0.30) * 0.5 + 0.5);
    _grassFinal += vec3(0.082, 0.112, 0.016) * (_wWave * _isLush * _mid * (0.78 + uWind * 0.38));

    _col = mix(_col, _grassFinal, _grassW);
    _bGrad += (vec2(_blade1 - 0.5, _blade2 - 0.5) * 0.44 + vec2(_micro04A - 0.5, _micro04B - 0.5) * (0.42 * _nearMicro)) * (_grassW * _near);
  }

  // ---- C. Surface 2: Dirt & Ochre Footpaths (Packed Earth Grain + Scattered Gravel/Pebbles) ----
  if (_dirtW > 0.005) {
    float _earthSwirl = _tFbm2(_wp * 0.68 + vec2(4.2, -7.1));
    float _siltGrain = _tNoise(_wp * 8.5);
    float _microGrit = _tNoise(_wp * 21.0 + vec2(-2.1, 5.4));
    // Scattered fine realistic gravel & tiny pebbles (4-9cm, never oversized polka dots!)
    vec2 _pCell = floor(_wp * 9.2);
    vec2 _pFrac = fract(_wp * 9.2);
    vec2 _pOff = _tHash22(_pCell);
    vec2 _shape = _tHash22(_pCell + vec2(21.6, -53.1));
    vec2 _pDelta = _pFrac - (0.26 + 0.48 * _pOff);
    vec2 _cut = vec2(_pDelta.x + (_shape.x-.5)*_pDelta.y, _pDelta.y*(1.+_shape.y));
    float _pDist = length(_cut) + (_microGrit-.5)*.08;
    float _radius = .075+.115*_shape.x;
    float _scatter = step(.58+.23*_earthSwirl,_tHash12(_pCell+4.5))*_near;
    float _pebble = (1.0-smoothstep(_radius*.55,_radius+.035,_pDist))*_scatter;
    float _pebbleAO = (1.0-smoothstep(_radius,_radius+.09,length(_cut-vec2(.026,.043))))*_scatter;

    // Warm packed ochre earth with crisp 1024px stone/pebble texture + dual-scale near grit
    vec3 _dirtCol = _vc * mix(vec3(1.0), _tMapDet, 0.36) * mix(0.82, 1.13, _earthSwirl * 0.52 + _siltGrain * 0.30 + _microGrit * 0.18);
    _dirtCol *= 1.0 + _microDual * (0.22 * _nearMicro);
    _dirtCol *= mix(vec3(0.94, 0.89, 0.82), vec3(1.06, 1.01, 0.94), _earthSwirl);
    // Light quartz & dark river-slate fine gravel pebbles
    vec3 _pebTone = _pOff.x > 0.52 ? vec3(0.68, 0.63, 0.54) : vec3(0.32, 0.28, 0.24);
    _dirtCol *= 1.0 - _pebbleAO * 0.20;
    _dirtCol = mix(_dirtCol, _pebTone, _pebble * 0.49);

    _col = mix(_col, _dirtCol, _dirtW);
    _bGrad += (vec2(_siltGrain - 0.5, _microGrit - 0.5) * 0.52 + vec2(_micro04A - 0.5, _micro04B - 0.5) * (0.34 * _nearMicro)) * (_dirtW * _near);
    _bGrad += _pDelta * (_pebble * 0.85 * _dirtW);
  }

  // ---- D. Surface 3: Sandy Shoreline & Glossy Wet-Sand Band (WATER_Y to WATER_Y + 0.85m) ----
  if (_sandW > 0.005) {
    float _ripWarp = _tNoise(_wp * 0.48) * 3.8;
    float _ripPhase = _wp.x * 5.2 + _wp.y * 2.9 + _ripWarp;
    float _sandRipple = sin(_ripPhase);
    float _sandGrain = _tNoise(_wp * 14.5) * 0.55 + _tNoise(_wp * 29.0 + vec2(3.3, -1.9)) * 0.45;

    // Organic wave-washed wet-sand band from WATER_Y up to WATER_Y + 0.85m
    float _wetUpper = 0.85 + sin(_wp.x * 0.44 + _wp.y * 0.36) * 0.12 + (_tNoise(_wp * 0.68) - 0.5) * 0.16;
    float _wetBand = (1.0 - smoothstep(0.08, _wetUpper, _hRel)) * smoothstep(-0.75, -0.04, _hRel);
    _tWetShore = _wetBand * _sandW;

    vec3 _sandCol = _vc * mix(0.86, 1.11, _sandRipple * 0.32 * _near + _sandGrain * 0.48 + 0.25);
    // Subtle sun-bleached shell/quartz flecks in dry beach sand
    float _silica = smoothstep(0.82, 0.95, _tNoise(_wp * 34.0)) * _near * (1.0 - _wetBand);
    _sandCol += vec3(0.12, 0.11, 0.08) * _silica;
    // Wet-sand optical absorption darkening (rich damp golden-amber sheen)
    _sandCol = mix(_sandCol, _sandCol * vec3(0.49, 0.46, 0.43), _wetBand * 0.88);

    _col = mix(_col, _sandCol, _sandW);
    float _ripSlope = cos(_ripPhase) * (0.34 * _near * (1.0 - _wetBand * 0.50));
    _bGrad += vec2(_ripSlope + (_sandGrain - 0.5) * 0.28, _ripSlope * 0.55 + (_sandGrain - 0.5) * 0.28) * _sandW;
  }

  // ---- E. Surface 4: Steep Cliffs & Rocky Slopes (Sedimentary Strata, Crevice AO, Mossy Ledges) ----
  if (_rockW > 0.005) {
    float _sWarp = _tFbm2(_wp * 0.14) * 2.8 + sin(_wp.x * 0.17 - _wp.y * 0.15) * 1.2;
    float _st1 = sin(vTerrWPos.y * 2.35 + _sWarp);
    float _st2 = cos(vTerrWPos.y * 6.10 + _tNoise(_wp * 0.45) * 2.4);
    float _strata = smoothstep(-0.85, 0.85, _st1 * 0.68 + _st2 * 0.32);

    // Crisp rock fracture crevices (sharp ridge-inverted cracks for real crevice AO)
    float _cr1 = abs(_tNoise(vec2(_wp.x * 0.95 + vTerrWPos.y * 0.35, _wp.y * 0.95 - vTerrWPos.y * 0.28)) * 2.0 - 1.0);
    float _cr2 = abs(_tNoise(vec2(_wp.x * 2.4 - _wp.y * 1.9, vTerrWPos.y * 2.1 + _wp.x * 0.7)) * 2.0 - 1.0);
    float _crevice = (1.0 - smoothstep(0.02, 0.16, _cr1)) * 0.65 + (1.0 - smoothstep(0.02, 0.14, _cr2)) * 0.45 * _near;
    float _rockGrain = _tNoise(_wp * 6.5 + vec2(vTerrWPos.y * 5.2, -vTerrWPos.y * 3.8));

    vec3 _rockTint = mix(vec3(0.70, 0.75, 0.86), vec3(1.06, 1.04, 1.01), _strata);
    vec3 _rockCol = _vc * _rockTint * mix(0.86, 1.12, _rockGrain);
    // Crisp dark crevice AO in fractures & horizontal strata undercuts
    float _undercut = (1.0 - smoothstep(-0.55, 0.15, _st1)) * 0.24;
    _rockCol *= clamp(1.0 - _crevice * 0.46 - _undercut, 0.36, 1.0);

    // Mossy horizontal ledges along upward-facing rock shoulders & strata shelves
    float _ledgeSlope = smoothstep(0.54, 0.79, _wn.y) * smoothstep(-0.2, 1.4, _hRel) * (1.0 - smoothstep(28.0, 36.0, vTerrWPos.y));
    float _ledgeMoss = _ledgeSlope * smoothstep(0.32, 0.76, _strata * 0.65 + _tNoise(_wp * 0.65) * 0.55);
    float _tempBiome = smoothstep(0.10, 0.36, _vc.g + _vc.b * 0.32);
    vec3 _mossTone = vec3(0.16, 0.34, 0.14) * mix(0.82, 1.16, _rockGrain);
    _rockCol = mix(_rockCol, mix(_rockCol * vec3(0.78, 1.14, 0.74), _mossTone, 0.45), _ledgeMoss * _tempBiome * 0.68);

    // Damp waterline darkening on coastal cliffs right above WATER_Y
    float _cliffWet = (1.0 - smoothstep(0.0, 0.90, _hRel)) * smoothstep(-0.6, 0.0, _hRel);
    _rockCol *= (1.0 - _cliffWet * 0.32);
    _tWetShore = max(_tWetShore, _cliffWet * _rockW * 0.75);

    _col = mix(_col, _rockCol, _rockW);
    float _stBump = cos(vTerrWPos.y * 2.35 + _sWarp) * 0.38;
    _bGrad += vec2(_stBump + (_rockGrain - 0.5) * 0.48 - _crevice * 0.45, (_rockGrain - 0.5) * 0.48 - _crevice * 0.35) * (_rockW * _mid);
  }

  // ---- F. Surface 5: Highland Snow (Wind-Scoured Drifts + Sunlit Crystalline Sparkle) ----
  if (_snowW > 0.005) {
    float _drift = _tFbm2(_wp * 0.35 + vec2(2.4, 5.1));
    float _sMicro = _tNoise(_wp * 9.5);
    vec3 _snowCol = _vc * mix(vec3(0.88, 0.94, 1.04), vec3(1.03, 1.03, 1.05), _drift * 0.7 + _sMicro * 0.3);

    // View-angle dependent sunlit ice-crystal micro-sparkle (pure multiplication, 0 pow!)
    vec3 _vToCam = cameraPosition - vTerrWPos;
    float _vL = length(_vToCam);
    vec3 _vDir = _vL > 1e-4 ? (_vToCam / _vL) : vec3(0.0, 1.0, 0.0);
    vec2 _spCell = floor(_wp * 14.5 + _vDir.xz * 2.4);
    vec2 _spH = _tHash22(_spCell);
    float _spAlign = clamp(1.0 - length(_spH - fract(_vDir.xz * 3.7 + _spH * 0.5)) * 2.2, 0.0, 1.0);
    float _spDot = step(0.90, _tHash12(_spCell + vec2(13.7, 29.1))) * _spAlign * _spAlign;
    _tSnowSparkle = _spDot * _snowW * _near;

    _col = mix(_col, _snowCol, _snowW);
    _bGrad += vec2(_drift - 0.5, _sMicro - 0.5) * (0.18 * _snowW * _near);
  }

  // ---- G. Weather Wetness & Organic Rain Puddles with Concentric Raindrop Ripples ----
  if (uWetness > 0.005) {
    float _dryMask = 1.0 - _snowW;
    float _wetDark = uWetness * 0.22 * _dryMask;
    _col *= mix(vec3(1.0), vec3(0.76, 0.79, 0.84), _wetDark);
    _tRoughWet = uWetness * _dryMask * (0.42 + _rockW * 0.38 + _dirtW * 0.32);

    // Organic low-slope rain puddles (only on genuinely flat basins & dirt footpaths, never steep hillsides!)
    float _flatGround = smoothstep(0.935, 0.985, _wn.y) * smoothstep(0.18, 0.78, _hRel) * _dryMask;
    if (_flatGround > 0.01) {
      float _pField = _tFbm2(_wp * 0.16 + vec2(3.7, -5.2)) * 0.65 + _tNoise(_wp * 0.48) * 0.35;
      // Footpaths & packed earth pool rain slightly more readily than grassy turf
      float _pBias = _dirtW * 0.07 + _sandW * 0.04;
      float _pLo = mix(0.88, 0.64, uWetness) - _pBias;
      float _pEdge = smoothstep(_pLo - 0.07, _pLo + 0.02, _pField);
      float _pPool = smoothstep(_pLo, _pLo + 0.10, _pField) * smoothstep(0.14, 0.58, uWetness) * _flatGround;
      // Darkened wet absorption rim hugging each puddle
      _col *= (1.0 - (_pEdge - _pPool) * 0.28 * uWetness * _flatGround);
      // Clear shallow puddle darkens underlying soil/grass realistically (glossy mirror look, never milky!)
      _col = mix(_col, _col * vec3(0.46, 0.50, 0.56), _pPool * 0.82);
      _tPuddle = _pPool;

      // Concentric animated raindrop impact ripples inside puddles
      if (_pPool > 0.02 && uRain > 0.01 && _near > 0.01) {
        vec3 _rip = _tRainRipples(_wp, uTime);
        float _rAmt = _pPool * uRain * _near;
        _bGrad = mix(_bGrad, _rip.xy * 1.15, _rAmt);
        _tPuddleRing = _rip.z * _rAmt;
      }
    }
  }

  // ---- H. Subtle Macro Cloud-Dapple & Painterly Anti-Tiling Wash ----
  float _cloudDrift = uTime * (0.045 + uWind * 0.04);
  float _mac1 = sin(_wp.x * 0.062 + _cloudDrift + sin(_wp.y * 0.048 - _cloudDrift * 0.6) * 1.45)
              * cos(_wp.y * 0.058 + _cloudDrift * 0.42);
  vec3 _dappleTint = mix(vec3(0.96, 0.98, 1.02), vec3(1.03, 1.02, 0.97), _mac1 * 0.5 + 0.5);
  float _macroMod = 1.0 + _mac1 * 0.038 * (1.0 - uWetness * 0.45);
  float _lum = dot(_col, vec3(0.299, 0.587, 0.114));
  _col = mix(vec3(_lum), _col, 1.0 + 0.05 * _near) * _dappleTint * _macroMod;

  diffuseColor.rgb = clamp(_col, 0.0, 1.25);
  _tWorldBump = vec3(-_bGrad.x, 0.0, -_bGrad.y);
}`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#ifdef USE_NORMALMAP_OBJECTSPACE
  normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
  #ifdef FLIP_SIDED
    normal = - normal;
  #endif
  #ifdef DOUBLE_SIDED
    normal = normal * faceDirection;
  #endif
  normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
  vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
  mapN.xy *= normalScale;
  normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
  // Apply canvas grass bump ONLY on grass surfaces (never on dirt/sand/cliffs/snow/puddles)
  float _grassBumpAtt = _tGrassMask * (1.0 - _tPuddle);
  if (_grassBumpAtt > 0.01) {
    normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd() * _grassBumpAtt, faceDirection );
  }
#endif
{
  // Flatten puddle surface toward mirror-up normal, then add crisp world-space micro-detail + ripple normals
  vec3 _upView = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vec3 _pertView = (viewMatrix * vec4(_tWorldBump, 0.0)).xyz;
  vec3 _nTarget = mix(normal, _upView, _tPuddle * 0.88) + _pertView * mix(0.45, 0.65, _tPuddle);
  float _nTLen = length(_nTarget);
  normal = _nTLen > 1e-4 ? (_nTarget / _nTLen) : nonPerturbedNormal;
}`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  // Genshin Impact colored cel-ramp shadow tinting & luminous sky bounce
  float _dirLum = max(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)), 0.0);
  float _indLum = max(dot(reflectedLight.indirectDiffuse, vec3(0.299, 0.587, 0.114)), 0.0);
  float _sunRatio = clamp(_dirLum / max(_dirLum + _indLum, 0.001), 0.0, 1.0);
  float _celSun = smoothstep(0.20, 0.62, _sunRatio);

  vec3 _warmSunTint = mix(vec3(1.05, 1.02, 0.94), vec3(0.95, 0.98, 1.02), uWetness * 0.55);
  vec3 _coolShadeTint = vec3(0.86, 0.92, 1.10);
  outgoingLight *= mix(_coolShadeTint, _warmSunTint, _celSun);

  float _shadowMask = 1.0 - _celSun;
  vec3 _periwinkleBounce = vec3(0.154, 0.235, 0.486) * diffuseColor.rgb * (0.19 * _shadowMask * clamp(_indLum * 1.45, 0.0, 1.0));
  outgoingLight += _periwinkleBounce;

  // View vector & world normal for Fresnel sheen, wet beach, puddles & snow sparkle
  vec3 _vDir = cameraPosition - vTerrWPos;
  float _distH = length(_vDir);
  vec3 _viewN = _distH > 1e-4 ? (_vDir / _distH) : vec3(0.0, 1.0, 0.0);
  vec3 _wnOut = normalize(vTerrWNorm + vec3(0.0, 1e-5, 0.0));
  float _om = 1.0 - clamp(dot(_wnOut, _viewN), 0.0, 1.0);
  float _om2 = _om * _om;
  float _fres3 = _om2 * _om;
  float _rimFade = 1.0 - smoothstep(38.0, 145.0, _distH);
  outgoingLight += vec3(0.92, 0.96, 0.84) * (_fres3 * _celSun * 0.065 * _rimFade * (1.0 - uWetness * 0.5));

  // Wet-sand beach sheen, damp-terrain sheen & mirror-reflective rain puddles
  float _wetGloss = max(_tWetShore, max(_tPuddle, _tRoughWet * 0.45));
  if (_wetGloss > 0.01) {
    float _vpLen = length(vViewPosition);
    vec3 _Vview = _vpLen > 1e-4 ? (vViewPosition / _vpLen) : vec3(0.0, 0.0, 1.0);
    float _ndvSurf = clamp(dot(normal, _Vview), 0.0, 1.0);
    float _fom = 1.0 - _ndvSurf;
    float _fom2 = _fom * _fom;
    float _schlick = clamp(0.03 + 0.92 * (_fom2 * _fom2 * _fom), 0.03, 0.95);

    vec3 _Rview = reflect(-_Vview, normal);
    vec3 _Rworld = inverseTransformDirection(_Rview, viewMatrix);
    float _ry = clamp(_Rworld.y, 0.0, 1.0);

    #if NUM_HEMI_LIGHTS > 0
      vec3 _skyTopRef = hemisphereLights[0].skyColor * 0.92;
    #else
      vec3 _skyTopRef = vec3(0.32, 0.54, 0.86);
    #endif
    #ifdef USE_FOG
      vec3 _skyHorRef = fogColor * 0.96;
    #else
      vec3 _skyHorRef = vec3(0.62, 0.78, 0.94);
    #endif
    vec3 _envSky = mix(_skyHorRef, _skyTopRef, smoothstep(0.0, 0.65, _ry)) * 0.78;

    // Glossy Fresnel puddle reflection + wet-sand grazing sky sheen (dark translucent center -> mirror grazing!)
    float _reflAmt = clamp(_tPuddle * (0.14 + 0.76 * _schlick) + _tWetShore * (0.08 + 0.40 * _schlick) + _tRoughWet * (0.03 + 0.12 * _schlick), 0.0, 0.84);
    outgoingLight = mix(outgoingLight, _envSky, _reflAmt * _rimFade);

    // Crisp sun specular off wet beach sand, puddles & rain-slicked slopes (pure multiplication!)
    #if NUM_DIR_LIGHTS > 0
      vec3 _Lview = normalize(directionalLights[0].direction + vec3(0.0, 0.0, 1e-5));
      vec3 _Hview = normalize(_Lview + _Vview);
      float _ndh = max(dot(normal, _Hview), 0.0);
      float _h2 = _ndh * _ndh;
      float _h4 = _h2 * _h2;
      float _h8 = _h4 * _h4;
      float _h16 = _h8 * _h8;
      float _h64 = _h16 * _h16 * _h16 * _h16;
      float _specBroad = _h16 * (0.18 * _tWetShore + 0.12 * _tRoughWet);
      float _specSharp = _h64 * (0.85 * _tPuddle + 0.42 * _tWetShore);
      outgoingLight += directionalLights[0].color * (_specBroad + _specSharp) * (0.35 + 0.65 * _celSun) * _rimFade;
    #endif

    // Subtle concentric raindrop ripple highlight rings on puddles
    if (_tPuddleRing > 0.005) {
      outgoingLight += _skyHorRef * (_tPuddleRing * 0.24 * _rimFade);
    }
  }

  // Sunlit alpine snow crystalline sparkles
  if (_tSnowSparkle > 0.005) {
    outgoingLight += vec3(0.96, 0.98, 1.05) * (_tSnowSparkle * (0.28 + 0.62 * _celSun));
  }

  // Soft distance aerial-perspective haze tint blending far hills smoothly into horizon light
  float _aerial = smoothstep(58.0, 295.0, _distH);
  float _elevRelief = 1.0 - smoothstep(18.0, 74.0, vTerrWPos.y) * 0.34;
  #ifdef USE_FOG
    vec3 _horizonCol = fogColor * vec3(0.96, 1.0, 1.06);
  #else
    vec3 _horizonCol = vec3(0.54, 0.74, 0.95);
  #endif
  outgoingLight = mix(outgoingLight, _horizonCol, _aerial * 0.34 * _elevRelief);
  outgoingLight = clamp(outgoingLight, 0.0, 2.2);
}
#include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'enhanced_terrain_photoreal_v4';
  return mat;
}

/* ============================================================================
 * 3. PHOTOREALISTIC LAKE, RIVER & OCEAN WATER
 *    (Multi-Octave Gerstner+FBM Waves, Capillary Ripples, Beer-Lambert Depth
 *     Absorption, Refracted Seabed Pebbles + Caustics, Sky/Cloud/Sun/Moon
 *     Fresnel Reflections, Cellular Lacy Shore Foam & Raindrop Impact Rings)
 * ============================================================================ */

export function createHDWater(THREE_ARG) {
  const T = THREE_ARG || THREE;
  const MAX_RIPPLES = 10;
  const rippleVecs = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    rippleVecs.push(new T.Vector4(0, 0, -999, 0));
  }

  // Dynamic 128x128 shoreline depth DataTexture (covers 256m x 256m around player, 2m/texel)
  // Re-baked lazily ONLY when player moves > 42m -> 0.00ms/frame during play, 0 GC!
  const DEPTH_N = 128;
  const DEPTH_SPAN = 256.0;
  const depthBuf = new Uint8Array(DEPTH_N * DEPTH_N * 4);
  const depthTex = new T.DataTexture(depthBuf, DEPTH_N, DEPTH_N, T.RGBAFormat);
  depthTex.magFilter = T.LinearFilter;
  depthTex.minFilter = T.LinearFilter;
  depthTex.wrapS = T.ClampToEdgeWrapping;
  depthTex.wrapT = T.ClampToEdgeWrapping;
  depthTex.generateMipmaps = false;

  const depthCenter = new T.Vector2(0, 0);
  let bakedX = 1e9;
  let bakedZ = 1e9;

  function bakeDepthMap(cx, cz) {
    const scx = Number.isFinite(cx) ? Math.round(cx / 8) * 8 : 0;
    const scz = Number.isFinite(cz) ? Math.round(cz / 8) * 8 : 0;
    bakedX = scx;
    bakedZ = scz;
    depthCenter.set(scx, scz);
    const half = DEPTH_SPAN * 0.5;
    const step = DEPTH_SPAN / DEPTH_N;
    for (let j = 0; j < DEPTH_N; j++) {
      const wz = scz - half + (j + 0.5) * step;
      for (let i = 0; i < DEPTH_N; i++) {
        const wx = scx - half + (i + 0.5) * step;
        const h = expandedHeightAt(wx, wz);
        const depth = MAP_WATER_Y - h; // >0 underwater, 0 at exact shoreline, <0 on dry land
        const enc = clamp(Math.round(((depth + 0.6) / 6.6) * 255), 0, 255);
        const o = (j * DEPTH_N + i) * 4;
        depthBuf[o] = enc;
        depthBuf[o + 1] = enc;
        depthBuf[o + 2] = enc;
        depthBuf[o + 3] = 255;
      }
    }
    depthTex.needsUpdate = true;
  }
  bakeDepthMap(0, 0);

  const uniforms = {
    uTime: { value: 0 },
    uShallow: { value: new T.Color(0x28b8a8) },
    uMidWater: { value: new T.Color(0x0c6e8c) },
    uDeep: { value: new T.Color(0x092b66) },
    uFoam: { value: new T.Color(0xf4fbff) },
    uSun: { value: new T.Vector3(0.5, 0.6, 0.35).normalize() },
    uSkyMid: { value: new T.Color(0xbfe6ff) },
    uSkyTop: { value: new T.Color(0x2e8ef2) },
    uNight: { value: 0 },
    uWetness: { value: 0 },
    uRain: { value: 0 },
    uWind: { value: 0.25 },
    uPlayerPos: { value: new T.Vector3(0, 10, 0) },
    uPlayerSpeed: { value: 0 },
    uSwimming: { value: 0 },
    uRipples: { value: rippleVecs },
    uDepthMap: { value: depthTex },
    uDepthCenter: { value: depthCenter },
    uDepthSpan: { value: DEPTH_SPAN },
  };

  const waterMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
uniform float uTime;
uniform float uWind;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float d = length(w.xz - cameraPosition.xz);
  float nearFade = 1.0 - smoothstep(80.0, 210.0, d);
  float wAmp = (0.72 + uWind * 0.58) * nearFade;
  // 4 non-orthogonal Gerstner-like swell waves (zero repeating grid)
  float p1 = dot(w.xz, vec2(0.41, 0.24)) + uTime * 1.42;
  float p2 = dot(w.xz, vec2(-0.27, 0.58)) - uTime * 1.18;
  float p3 = dot(w.xz, vec2(0.19, -0.64)) + uTime * 1.76;
  float p4 = dot(w.xz, vec2(-0.74, -0.29)) - uTime * 2.05;
  float swell = (sin(p1) * 0.42 + sin(p2) * 0.30 + sin(p3) * 0.18 + sin(p4) * 0.10) * 0.045 * wAmp;
  w.y += swell;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
uniform float uTime;
uniform vec3 uShallow, uMidWater, uDeep, uFoam, uSun, uSkyMid, uSkyTop, uPlayerPos;
uniform float uNight, uWetness, uRain, uWind, uPlayerSpeed, uSwimming, uDepthSpan;
uniform vec4 uRipples[10];
uniform sampler2D uDepthMap;
uniform vec2 uDepthCenter;
varying vec3 vW;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += vNoise(p) * a;
    p = rot * p * 2.09 + vec2(2.7, -1.9);
    a *= 0.48;
  }
  return v;
}

// Crisp cellular Voronoi edge caustic web (pure multiplication, 0 pow!)
float voronoiCaustic(vec2 p, float t) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float md1 = 8.0;
  float md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.40 * sin(t * 1.12 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  float edge = sqrt(max(md2, 0.0001)) - sqrt(max(md1, 0.0001));
  float e = 1.0 - clamp(edge * 2.45, 0.0, 1.0);
  float e2 = e * e;
  return e2 * e2;
}

// Multi-octave non-repeating Gerstner + FBM directional wave height & analytical-like gradient
float waveHeight(vec2 p, float t, float windAmt, float capFade) {
  float wSpd = 0.85 + windAmt * 0.55;
  // Subtle domain warp breaks up any directional periodicity completely
  vec2 warp = vec2(
    vNoise(p * 0.13 + vec2(t * 0.08, -t * 0.06)),
    vNoise(p * 0.13 + vec2(-t * 0.07, t * 0.09) + vec2(5.1, 2.9))
  ) * 1.35;
  vec2 wp = p + warp;

  // 4 non-orthogonal Gerstner-sharpened directional octaves
  float h = 0.0;
  float s1 = sin(dot(wp, vec2(0.46, 0.27)) + t * 1.25 * wSpd);
  h += (s1 + 0.24 * s1 * s1) * 0.42;
  float s2 = sin(dot(wp, vec2(-0.34, 0.69)) - t * 1.52 * wSpd);
  h += (s2 + 0.22 * s2 * s2) * 0.28;
  float s3 = sin(dot(wp, vec2(0.79, -0.49)) + t * 1.94 * wSpd);
  h += s3 * 0.17;
  float s4 = sin(dot(wp, vec2(-0.98, -0.62)) - t * 2.38 * wSpd);
  h += s4 * 0.10;

  // FBM chop + fine wind capillary ripples (fade cleanly at distance)
  float fbmWave = (vNoise(wp * 0.72 + vec2(t * 0.45, -t * 0.34)) - 0.5) * 0.52;
  float cap1 = (vNoise(p * 2.65 + vec2(t * 0.92, t * 0.58)) - 0.5) * 0.26;
  float cap2 = (vNoise(mat2(0.76, -0.65, 0.65, 0.76) * p * 5.2 - vec2(t * 1.35, -t * 1.08)) - 0.5) * 0.15;
  h += fbmWave + (cap1 + cap2) * capFade * (0.75 + windAmt * 0.75);
  return h * (0.72 + windAmt * 0.48);
}

// Animated concentric raindrop impact rings across water surface
vec3 waterRainDrops(vec2 wp, float t) {
  vec3 acc = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float sc = layer == 0 ? 0.95 : 1.55;
    vec2 sp = wp * sc + vec2(float(layer) * 23.1, float(layer) * -14.7);
    vec2 cell = floor(sp);
    vec2 f = fract(sp);
    vec2 h = hash22(cell + float(layer) * 31.3);
    vec2 center = 0.20 + 0.60 * h;
    float cycle = fract(t * (0.88 + h.x * 0.52) + h.y * 6.2831);
    vec2 d = f - center;
    float dist = length(d);
    float rad = cycle * 0.44;
    float ringD = dist - rad;
    float env = (1.0 - cycle) * smoothstep(0.0, 0.07, cycle) * exp(-ringD * ringD * 82.0);
    float wave = sin(ringD * 42.0) * env;
    vec2 dir = dist > 1e-3 ? (d / dist) : vec2(0.0);
    acc.xy += dir * wave * 0.42;
    // Tiny crisp crown splash pinpoint right when drop hits
    float splash = (1.0 - smoothstep(0.0, 0.08, dist)) * (1.0 - smoothstep(0.0, 0.12, cycle));
    acc.z += max(wave, 0.0) * 0.45 + splash * 0.55;
  }
  return acc;
}

// Procedural refracted river/lakebed sand + smooth submerged pebbles
vec3 sampleSeabed(vec2 p) {
  float sandVar = fbm3(p * 0.55);
  vec3 sandBase = mix(vec3(0.46, 0.41, 0.30), vec3(0.64, 0.57, 0.42), sandVar);

  // Submerged rounded river pebbles (2 cell scales)
  vec2 c1 = floor(p * 1.9);
  vec2 f1 = fract(p * 1.9);
  vec2 h1 = hash22(c1);
  float d1 = length(f1 - (0.24 + 0.52 * h1));
  float peb1 = (1.0 - smoothstep(0.12, 0.26 + h1.x * 0.09, d1)) * step(0.32, h1.y);
  vec3 pebCol1 = mix(vec3(0.24, 0.26, 0.25), vec3(0.48, 0.43, 0.35), h1.x);

  vec2 c2 = floor(p * 3.9 + vec2(7.3, -4.1));
  vec2 f2 = fract(p * 3.9 + vec2(7.3, -4.1));
  vec2 h2 = hash22(c2);
  float d2 = length(f2 - (0.22 + 0.56 * h2));
  float peb2 = (1.0 - smoothstep(0.10, 0.24, d2)) * step(0.46, h2.y);
  vec3 pebCol2 = mix(vec3(0.30, 0.28, 0.24), vec3(0.58, 0.53, 0.44), h2.x);

  vec3 bed = mix(sandBase, pebCol1, peb1 * 0.72);
  bed = mix(bed, pebCol2, peb2 * 0.55);
  // Subtle submerged mossy-silt hollows
  float silt = smoothstep(0.58, 0.85, vNoise(p * 0.34 + vec2(-3.2, 6.1)));
  bed = mix(bed, vec3(0.18, 0.28, 0.24), silt * 0.32);
  return bed;
}

void main() {
  vec2 wPos = vW.xz;
  float camDist = length(wPos - cameraPosition.xz);
  float capFade = 1.0 - smoothstep(16.0, 92.0, camDist);
  float nearDetail = 1.0 - smoothstep(28.0, 128.0, camDist);

  // Sample exact terrain shoreline depth from dynamic DataTexture + organic sub-meter shoreline jitter
  vec2 depthUV = (wPos - uDepthCenter) / max(uDepthSpan, 1.0) + 0.5;
  float inDepth = step(0.015, depthUV.x) * step(depthUV.x, 0.985)
                * step(0.015, depthUV.y) * step(depthUV.y, 0.985);
  float rawD = texture2D(uDepthMap, clamp(depthUV, 0.008, 0.992)).r;
  float shoreJitter = (fbm3(wPos * 0.42) - 0.5) * 0.16;
  float waterDepth = mix(3.4, rawD * 6.6 - 0.6 + shoreJitter, inDepth);

  // 1. Multi-octave Gerstner + FBM wave normal & fine capillary ripples (silky distance attenuation!)
  float eps = mix(0.28, 0.11, capFade);
  float h0 = waveHeight(wPos, uTime, uWind, capFade);
  float hx = waveHeight(wPos + vec2(eps, 0.0), uTime, uWind, capFade);
  float hz = waveHeight(wPos + vec2(0.0, eps), uTime, uWind, capFade);
  float calmShore = smoothstep(-0.05, 0.65, waterDepth);
  float distSmooth = mix(1.0, 0.28, smoothstep(32.0, 175.0, camDist));
  float nStrength = mix(0.20, 0.46, calmShore) * (0.78 + uWind * 0.30) * distSmooth;
  vec3 N = vec3(-(hx - h0) / eps * nStrength, 1.0, -(hz - h0) / eps * nStrength);

  // 2. Animated raindrop impact rings when raining
  float rainHighlight = 0.0;
  if (uRain > 0.01 && capFade > 0.01) {
    vec3 rDrop = waterRainDrops(wPos, uTime);
    float rScale = uRain * capFade;
    N.xz += rDrop.xy * (0.68 * rScale);
    rainHighlight = rDrop.z * rScale;
  }

  // 3. Expanding live player/splash ripple rings
  float rippleFoam = 0.0;
  for (int i = 0; i < 10; i++) {
    vec4 rp = uRipples[i];
    float age = uTime - rp.z;
    if (age > 0.0 && age < 2.55 && rp.w > 0.01) {
      vec2 toP = wPos - rp.xy;
      float dist = length(toP);
      float life = 1.0 - age / 2.55;
      float spd = 2.0 + rp.w * 0.68;
      float rad1 = 0.20 + age * spd;
      float rad2 = max(0.08, rad1 - 0.48);
      float d1 = (dist - rad1) / (0.13 + age * 0.05);
      float d2 = (dist - rad2) / (0.10 + age * 0.04);
      float ring1 = exp(-(d1 * d1));
      float ring2 = exp(-(d2 * d2)) * 0.52;
      float fade = life * life * smoothstep(0.0, 0.08, age) * min(1.35, rp.w);
      rippleFoam += (ring1 + ring2) * fade * 0.72;
      if (dist > 0.02) {
        vec2 rDir = toP / dist;
        float slope = ((dist - rad1) * ring1 + (dist - rad2) * ring2 * 0.6) * fade;
        N.xz -= rDir * clamp(slope * 1.45, -0.38, 0.38);
      }
    }
  }

  // Continuous gentle collar wake around player while swimming or wading
  vec2 pDiff = wPos - uPlayerPos.xz;
  float pDist = length(pDiff);
  float inWaterBand = 1.0 - smoothstep(0.65, 1.85, abs(uPlayerPos.y - vW.y));
  float activeBody = max(uSwimming, inWaterBand * smoothstep(0.15, 1.5, uPlayerSpeed));
  if (activeBody > 0.01 && pDist < 3.4) {
    float wavePhase = fract(pDist * 1.35 - uTime * (1.25 + uPlayerSpeed * 0.22));
    float collar = smoothstep(0.06, 0.24, wavePhase) * smoothstep(0.58, 0.24, wavePhase);
    float env = smoothstep(3.3, 0.35, pDist) * smoothstep(0.12, 0.40, pDist);
    rippleFoam += collar * env * activeBody * 0.58;
  }

  float nLen = length(N);
  N = nLen > 1e-4 ? (N / nLen) : vec3(0.0, 1.0, 0.0);

  vec3 viewVec = cameraPosition - vW;
  float viewLen = length(viewVec);
  vec3 V = viewLen > 1e-4 ? (viewVec / viewLen) : vec3(0.0, 1.0, 0.0);
  float ndv = clamp(dot(N, V), 0.0, 1.0);

  // True Schlick Fresnel (F0 = 0.02, exact (1-ndv)^5 via multiplication, 0 pow!)
  float om = 1.0 - ndv;
  float om2 = om * om;
  float fresnel = clamp(0.02 + 0.94 * (om2 * om2 * om), 0.02, 0.96);

  // 4. Physically-Grounded Beer-Lambert Depth Absorption + Refracted Seabed Pebbles & Caustics
  float posDepth = max(waterDepth, 0.0);
  float opticalPath = posDepth / max(ndv, 0.36);
  // Red absorbs fastest, green intermediate, blue penetrates deepest (crystal -> emerald-teal -> sapphire)
  vec3 absorbSigma = vec3(0.76, 0.30, 0.16);
  vec3 transmittance = exp(-absorbSigma * opticalPath * 1.12);

  // Refracted lakebed pebbles & sunlit sand visible clearly in shallows
  vec2 refractXZ = wPos + N.xz * clamp(posDepth * 0.42, 0.0, 0.72);
  vec3 seabed = sampleSeabed(refractXZ);
  float sunLightFade = (1.0 - uNight * 0.74) * (1.0 - uWetness * 0.32);

  // Moving underwater sun caustics projected onto the shallow seabed
  float depthCaustMask = smoothstep(-0.08, 0.14, waterDepth) * exp(-posDepth * 0.58);
  vec2 cUv1 = refractXZ * 0.46 + vec2(uTime * 0.13, -uTime * 0.10);
  vec2 cUv2 = refractXZ * 0.74 + vec2(-uTime * 0.11, uTime * 0.15);
  float vCaust = (voronoiCaustic(cUv1, uTime) * 0.65 + voronoiCaustic(cUv2, uTime * 1.15) * 0.48)
               * nearDetail * depthCaustMask;
  vec3 causticCol = mix(vec3(0.86, 1.0, 0.92), vec3(0.38, 0.58, 0.92), uNight);
  vec3 litSeabed = seabed * mix(vec3(0.24, 0.32, 0.48), vec3(1.06, 1.03, 0.96), 1.0 - uNight)
                 + causticCol * (vCaust * 0.48 * sunLightFade);

  // Deep volume scatter: luminous emerald-teal mid-depth -> rich deep sapphire/indigo
  float midToDeep = 1.0 - exp(-posDepth * 0.56);
  vec3 volCol = mix(uMidWater, uDeep, midToDeep);
  // Subtle turquoise subsurface forward-scatter when sunlit swells catch backlighting
  float sunLen = length(uSun);
  vec3 sunRaw = sunLen > 1e-4 ? (uSun / sunLen) : vec3(0.45, 0.65, 0.35);
  vec3 lightDir = normalize(vec3(sunRaw.x, max(0.14, abs(sunRaw.y)), sunRaw.z) + vec3(0.0, 1e-5, 0.0));
  float sssWave = clamp(h0 * 0.5 + 0.5, 0.0, 1.0) * max(dot(-V, lightDir), 0.0);
  volCol += uShallow * (sssWave * 0.22 * (1.0 - uNight * 0.80) * (1.0 - uWetness * 0.45));

  vec3 waterBody = litSeabed * transmittance + volCol * (1.0 - transmittance);

  // 5. Realistic Fresnel Reflection: Zenith/Horizon Sky Gradient + Sunlit Clouds
  vec3 R = reflect(-V, N);
  float ry = clamp(abs(R.y), 0.02, 1.0);
  float dayF = 1.0 - uNight;
  float golden = (1.0 - smoothstep(0.02, 0.42, abs(sunRaw.y))) * dayF;
  float skyGloom = clamp(uWetness * 0.62 + uRain * 0.38, 0.0, 1.0);

  vec3 horizonRef = mix(uSkyMid, vec3(0.98, 0.72, 0.52), golden * 0.65);
  horizonRef = mix(horizonRef, vec3(0.42, 0.48, 0.56), skyGloom * 0.65 * dayF);
  vec3 zenithRef = mix(uSkyTop, vec3(0.28, 0.36, 0.48), skyGloom * 0.65 * dayF);
  vec3 skyRefl = mix(horizonRef, zenithRef, smoothstep(0.0, 0.68, ry));

  // Procedural drifting sunlit clouds reflected on the water surface
  vec2 rCloudUV = R.xz / (ry + 0.22) * 0.85 + vec2(uTime * 0.016, uTime * 0.006);
  float rCloudN = fbm3(rCloudUV);
  float rCloudMask = smoothstep(0.50 - skyGloom * 0.18, 0.78 - skyGloom * 0.10, rCloudN) * smoothstep(0.02, 0.22, ry);
  vec3 rCloudDay = mix(vec3(1.02, 0.99, 0.94), vec3(1.08, 0.74, 0.54), golden * 0.82);
  rCloudDay = mix(rCloudDay, vec3(0.46, 0.50, 0.58), skyGloom * 0.75);
  vec3 rCloudCol = mix(rCloudDay, vec3(0.22, 0.30, 0.48), uNight);
  skyRefl = mix(skyRefl, rCloudCol, rCloudMask * mix(0.62, 0.32, uNight));

  // Blend refracted Beer-Lambert body with Fresnel reflection (more transparent looking straight down in shallows!)
  float shallowReflScale = mix(0.65, 1.0, smoothstep(0.0, 1.2, posDepth));
  vec3 col = mix(waterBody, skyRefl, clamp(fresnel * shallowReflScale, 0.02, 0.92));

  // 6. Crisp Sun Specular Glitter Trail (Day/Sunset) + Soft Moon-Path Shimmer (Night)
  float specDot = max(dot(R, lightDir), 0.0);
  float s2 = specDot * specDot;
  float s4 = s2 * s2;
  float s8 = s4 * s4;
  float s16 = s8 * s8;
  float s32 = s16 * s16;
  float s128 = s32 * s32 * s32 * s32;

  float sunClear = dayF * (1.0 - uRain * 0.68 - uWetness * 0.22);
  float glitterNoise = vNoise(wPos * 4.4 + N.xz * 3.8 + vec2(uTime * 1.6, -uTime * 1.2));
  float glitterPin = smoothstep(0.60, 0.92, glitterNoise) * s16 * nearDetail;
  vec3 sunGlintCol = mix(vec3(1.04, 0.98, 0.88), vec3(1.16, 0.76, 0.44), golden);
  col += sunGlintCol * (s32 * 0.36 + s128 * 1.28 + glitterPin * 0.95) * max(sunClear, 0.0);

  // Serene silvery-blue moon-path shimmer across night water
  if (uNight > 0.01) {
    vec3 mRaw = vec3(-sunRaw.x, max(0.22, -sunRaw.y + 0.14), -sunRaw.z);
    float mLen = length(mRaw);
    vec3 moonDir = mLen > 1e-4 ? (mRaw / mLen) : vec3(0.0, 0.5, -0.86);
    float mDot = max(dot(R, moonDir), 0.0);
    float m2 = mDot * mDot;
    float m4 = m2 * m2;
    float m8 = m4 * m4;
    float m16 = m8 * m8;
    float m64 = m16 * m16 * m16 * m16;
    float moonSpark = smoothstep(0.56, 0.90, glitterNoise) * m8 * nearDetail;
    float moonClear = uNight * (1.0 - uRain * 0.55);
    col += vec3(0.68, 0.84, 1.06) * (m16 * 0.28 + m64 * 0.92 + moonSpark * 0.55) * moonClear;
  }

  // Subtle raindrop impact glint highlights
  if (rainHighlight > 0.005) {
    col += mix(uSkyMid, vec3(0.76, 0.86, 0.96), 0.5) * (rainHighlight * 0.28 * (1.0 - uNight * 0.45));
  }

  // 7. Natural Cellular Lacy Shoreline Surf Foam (ZERO thick white ribbons or repeating oval blobs!)
  float lace1 = fbm3(wPos * 1.85 + N.xz * 0.55 - vec2(uTime * 0.14, uTime * 0.09));
  float lace2 = vNoise(wPos * 5.6 - N.xz * 0.85 + vec2(-uTime * 0.22, uTime * 0.19));
  float cellularLace = smoothstep(0.36, 0.72, lace1 * 0.65 + lace2 * 0.35) * (1.0 - smoothstep(0.76, 0.95, lace2) * 0.45);

  float shoreSurge = sin(uTime * 1.35 + fbm3(wPos * 0.28) * 5.2) * 0.10;
  float dShore = waterDepth + shoreSurge;
  // Thin natural lacy contact edge right where water meets wet sand
  float contactEnv = smoothstep(0.34, -0.02, dShore) * smoothstep(-0.18, 0.03, dShore);
  float contactFoam = contactEnv * smoothstep(0.24, 0.64, cellularLace + contactEnv * 0.35);

  // Delicate broken wispy secondary lap tendril (never a thick uniform band)
  float lapWave = sin(dShore * 10.5 - uTime * 1.85 + lace1 * 2.8);
  float lapEnv = smoothstep(0.06, 0.20, dShore) * (1.0 - smoothstep(0.42, 0.88, dShore));
  float lapFoam = smoothstep(0.58, 0.92, lapWave) * lapEnv * smoothstep(0.38, 0.76, cellularLace) * 0.52;

  float shoreFoam = clamp(contactFoam * 0.88 + lapFoam, 0.0, 0.90) * inDepth;

  // Delicate wind-whipped whitecaps ONLY in breezy/stormy conditions (calm lakes stay crystal-clear!)
  float windCapMask = smoothstep(0.52, 1.35, uWind);
  float whitecap = smoothstep(0.68, 1.18, h0) * smoothstep(0.48, 0.82, cellularLace) * windCapMask * 0.42;

  float totalFoam = clamp(shoreFoam + whitecap + rippleFoam * smoothstep(0.22, 0.70, cellularLace + 0.35), 0.0, 0.92);
  col = mix(col, uFoam, totalFoam);

  // 8. Seamless horizon atmospheric blend
  float horizonFade = smoothstep(165.0, 420.0, camDist);
  col = mix(col, horizonRef, horizonFade * 0.86);
  col = clamp(col, 0.0, 2.0);

  // Crystal-clear translucent shoreline feather -> rich natural optical opacity in deeper water
  float shoreFeather = smoothstep(-0.08, 0.12, waterDepth);
  float depthOpacity = mix(0.46, 0.94, 1.0 - exp(-posDepth * 0.95));
  float alpha = clamp(max(depthOpacity, fresnel * 0.88 + totalFoam * 0.65), 0.0, 0.98);
  alpha = mix(alpha, 0.97, smoothstep(70.0, 210.0, camDist));
  alpha *= shoreFeather;

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}`,
  });

  const geo = new T.PlaneGeometry(900, 900, 64, 64);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mesh = new T.Mesh(geo, waterMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -1.2;
  mesh.renderOrder = 1;

  let ripHead = 0;
  let lastTime = 0;
  let autoRippleCd = 0;
  const _tmpCol = new T.Color();
  const _nightShallow = new T.Color(0x16425c);
  const _nightMid = new T.Color(0x0b264a);
  const _nightDeep = new T.Color(0x05122e);
  const _nightFoam = new T.Color(0x96b4dc);
  const _rainMid = new T.Color(0x154458);
  const _rainDeep = new T.Color(0x0c2138);

  function setWeather(wetness, rain, wind) {
    let wVal = wetness;
    let rVal = rain;
    let wiVal = wind;
    if (wetness && typeof wetness === 'object') {
      wVal = wetness.wetness;
      rVal = wetness.rain;
      wiVal = wetness.wind;
    }
    if (Number.isFinite(wVal)) uniforms.uWetness.value = clamp(wVal, 0, 1);
    if (Number.isFinite(rVal)) uniforms.uRain.value = clamp(rVal, 0, 1);
    if (Number.isFinite(wiVal)) uniforms.uWind.value = clamp(wiVal, 0, 2.5);
  }
  mesh.setWeather = setWeather;
  mesh.userData.setWeather = setWeather;
  waterMat.userData.setWeather = setWeather;

  function spawnRipple(x, z, strength = 1.0) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const str = clamp(Number.isFinite(strength) ? strength : 1.0, 0.2, 2.5);
    rippleVecs[ripHead].set(x, z, lastTime, str);
    ripHead = (ripHead + 1) % MAX_RIPPLES;
  }

  function update(t, sunDir, skyMid, skyTop, night, playerPos, playerSpeed, isSwimming) {
    const safeT = Number.isFinite(t) ? t : 0;
    const dt = clamp(safeT - lastTime, 0, 0.1);
    lastTime = safeT;
    uniforms.uTime.value = safeT;
    if (_terrainTimeUniform) _terrainTimeUniform.value = safeT;

    if (sunDir && Number.isFinite(sunDir.x)) {
      uniforms.uSun.value.set(sunDir.x, sunDir.y, sunDir.z);
      if (uniforms.uSun.value.lengthSq() > 1e-6) uniforms.uSun.value.normalize();
    }
    if (skyMid && skyMid.isColor) uniforms.uSkyMid.value.copy(skyMid);
    else if (typeof skyMid === 'number') uniforms.uSkyMid.value.setHex(skyMid);

    if (skyTop && skyTop.isColor) uniforms.uSkyTop.value.copy(skyTop);
    else if (typeof skyTop === 'number') uniforms.uSkyTop.value.setHex(skyTop);

    const nf = clamp(Number.isFinite(night) ? night : 0, 0, 1);
    uniforms.uNight.value = nf;
    const wetF = clamp(uniforms.uWetness.value, 0, 1);

    // Rich realistic emerald-teal midwater -> deep sapphire/indigo (zero milky cyan soup!)
    uniforms.uShallow.value
      .setHex(0x28b8a8)
      .lerp(uniforms.uSkyMid.value, 0.14)
      .lerp(_nightShallow, nf * 0.80);
    uniforms.uMidWater.value
      .setHex(0x0c6e8c)
      .lerp(uniforms.uSkyTop.value, 0.15)
      .lerp(_rainMid, wetF * 0.42)
      .lerp(_nightMid, nf * 0.82);
    uniforms.uDeep.value
      .setHex(0x092b66)
      .lerp(uniforms.uSkyTop.value, 0.16)
      .lerp(_rainDeep, wetF * 0.45)
      .lerp(_nightDeep, nf * 0.84);
    uniforms.uFoam.value
      .setHex(0xf4fbff)
      .lerp(_tmpCol.copy(uniforms.uSkyMid.value), 0.18)
      .lerp(_nightFoam, nf * 0.65);

    const spd = Number.isFinite(playerSpeed) ? Math.max(0, playerSpeed) : 0;
    const swim = isSwimming ? 1 : 0;
    uniforms.uPlayerSpeed.value = spd;
    uniforms.uSwimming.value = swim;

    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      // Lazily refresh shoreline depth map only when player travels > 42m from last bake center
      const dBake = Math.hypot(playerPos.x - bakedX, playerPos.z - bakedZ);
      if (dBake > 42.0) {
        bakeDepthMap(playerPos.x, playerPos.z);
      }

      const py = Number.isFinite(playerPos.y) ? playerPos.y : mesh.position.y;
      uniforms.uPlayerPos.value.set(playerPos.x, py, playerPos.z);

      const wading = !swim && py < mesh.position.y + 0.55 && py > mesh.position.y - 1.8 && spd > 0.35;
      if (swim || wading) {
        autoRippleCd -= dt;
        if (autoRippleCd <= 0) {
          const moving = spd > 0.35;
          const strength = swim ? (moving ? 1.15 : 0.65) : clamp(0.45 + spd * 0.12, 0.45, 1.0);
          spawnRipple(playerPos.x, playerPos.z, strength);
          autoRippleCd = swim ? (moving ? 0.26 : 0.58) : 0.34;
        }
      } else {
        autoRippleCd = 0;
      }
    }
  }

  function dispose() {
    geo.dispose();
    waterMat.dispose();
    depthTex.dispose();
  }

  return { mesh, material: waterMat, uniforms, update, spawnRipple, setWeather, dispose };
}

/* ============================================================================
 * INTERNAL GEOMETRY MERGER (preserves position, normal, uv, optional color)
 * ============================================================================ */

function mergeGeosLocal(T, items, withColor = false) {
  const _m = new T.Matrix4();
  const _q = new T.Quaternion();
  const _s = new T.Vector3();
  const _p = new T.Vector3();
  const _e = new T.Euler();
  const _nm = new T.Matrix3();
  const _tv = new T.Vector3();
  const _tn = new T.Vector3();
  const _k = new T.Color();
  const _c1 = new T.Color();
  const _c2 = new T.Color();

  let total = 0;
  const prep = items.map((it) => {
    const g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    total += g.attributes.position.count;
    return { g, pos: it.pos, rot: it.rot, scale: it.scale, color: it.color, grad: it.grad };
  });

  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const col = withColor ? new Float32Array(total * 3) : null;

  let off = 0;
  for (const it of prep) {
    _p.set(it.pos ? it.pos[0] : 0, it.pos ? it.pos[1] : 0, it.pos ? it.pos[2] : 0);
    _e.set(it.rot ? it.rot[0] : 0, it.rot ? it.rot[1] : 0, it.rot ? it.rot[2] : 0);
    _q.setFromEuler(_e);
    _s.set(it.scale ? it.scale[0] : 1, it.scale ? it.scale[1] : 1, it.scale ? it.scale[2] : 1);
    _m.compose(_p, _q, _s);
    _nm.getNormalMatrix(_m);

    const gp = it.g.attributes.position;
    const gn = it.g.attributes.normal;
    const gu = it.g.attributes.uv;
    const gc = it.g.attributes.color;
    if (it.color != null) _k.setHex(it.color);
    else _k.setHex(0xffffff);

    for (let i = 0; i < gp.count; i++) {
      _tv.fromBufferAttribute(gp, i).applyMatrix4(_m);
      _tn.fromBufferAttribute(gn, i).applyMatrix3(_nm);
      if (_tn.lengthSq() > 1e-8) _tn.normalize();
      else _tn.set(0, 1, 0);

      const o = (off + i) * 3;
      pos[o] = _tv.x; pos[o + 1] = _tv.y; pos[o + 2] = _tv.z;
      nor[o] = _tn.x; nor[o + 1] = _tn.y; nor[o + 2] = _tn.z;

      const uo = (off + i) * 2;
      if (gu) {
        uv[uo] = gu.getX(i);
        uv[uo + 1] = gu.getY(i);
      } else {
        uv[uo] = _tv.x * 0.5 + 0.5;
        uv[uo + 1] = _tv.y * 0.5 + 0.5;
      }

      if (col) {
        if (it.grad) {
          const span = Math.max(1e-4, it.grad[1] - it.grad[0]);
          const f = clamp((_tv.y - it.grad[0]) / span, 0, 1);
          _c1.setHex(it.grad[2]).lerp(_c2.setHex(it.grad[3]), f);
          col[o] = _c1.r; col[o + 1] = _c1.g; col[o + 2] = _c1.b;
        } else if (gc && it.color == null) {
          col[o] = gc.getX(i); col[o + 1] = gc.getY(i); col[o + 2] = gc.getZ(i);
        } else {
          col[o] = _k.r; col[o + 1] = _k.g; col[o + 2] = _k.b;
        }
      }
    }
    off += gp.count;
    it.g.dispose();
  }

  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new T.BufferAttribute(col, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function sculptStoneGeo(T, r, det, seed, amp, sx = 1, sy = 1, sz = 1) {
  const g = new T.IcosahedronGeometry(r, det);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 4.2 + seed) * Math.cos(y * 3.8 - seed * 1.3) * Math.sin(z * 4.0 + seed * 0.7);
    const f = 1 + n * amp;
    p.setXYZ(i, x * f * sx, y * f * sy, z * f * sz);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/* ============================================================================
 * 4. INTERACTIVE TREE CHOPPING & REALISTIC FELLING SYSTEM
 * ============================================================================ */

const GLB_TREE_SPECIES = new Set([
  'lowpoly_a',
  'lowpoly_b',
  'realistic_tree',
  'ancient_tree',
  'pine_tree',
  'banana_tree',
]);

function getSpeciesChopProfile(kind) {
  switch (kind) {
    case 'ancient_tree':
      return { maxHp: 115, woodYield: 6, label: 'Đốn hạ Cổ Thụ Ngàn Năm!' };
    case 'realistic_tree':
      return { maxHp: 90, woodYield: 4, label: 'Đốn hạ Đại Thụ Rừng Xanh!' };
    case 'pine_tree':
      return { maxHp: 90, woodYield: 4, label: 'Đốn hạ cây Thông Bóng Đêm!' };
    case 'banana_tree':
      return { maxHp: 60, woodYield: 3, label: 'Đốn hạ cây Chuối Nhiệt Đới!' };
    case 'lowpoly_a':
    case 'lowpoly_b':
      return { maxHp: 60, woodYield: 3, label: 'Đốn hạ cây Anh Đào!' };
    case 'pine':
      return { maxHp: 75, woodYield: 3, label: 'Đốn hạ cây Thông Bóng Đêm!' };
    default:
      return { maxHp: 60, woodYield: 2, label: 'Đốn hạ cây Anh Đào!' };
  }
}

/**
 * Registers choppable trees on a chunk using the canonical `ch.userData.treeList` schema:
 * Supports both multi-part GLB InstancedMesh entries (`parts: [InstancedMesh...]`)
 * and legacy procedural entries (`tm`, `lm`).
 */
export function registerChunkTrees(ch, treeEntries) {
  if (!ch) return [];
  if (!ch.userData) ch.userData = {};
  const ox = ch.position ? ch.position.x : 0;
  const oz = ch.position ? ch.position.z : 0;
  const list = [];
  for (const e of (treeEntries || [])) {
    const kind = e.kind || 'sakura';
    const isGLB = !!(e.parts && e.parts.length) || GLB_TREE_SPECIES.has(kind);
    const prof = getSpeciesChopProfile(kind);
    const maxHp = e.maxHp != null ? e.maxHp : prof.maxHp;
    const hp = e.hp != null ? e.hp : maxHp;
    const s = e.s != null ? e.s : 1;
    const rawParts = Array.isArray(e.parts) && e.parts.length
      ? e.parts.filter(Boolean)
      : [e.tm || e.trunkMesh, e.lm || e.canopyMesh].filter(Boolean);
    const parts = [];
    for (let i = 0; i < rawParts.length; i++) {
      if (!parts.includes(rawParts[i])) parts.push(rawParts[i]);
    }
    const defaultTint = (kind === 'pine' || kind === 'pine_tree') ? 0x3da87e : 0xffb6d5;
    const tintHex = e.tintHex != null ? e.tintHex : (e.colHex != null ? e.colHex : defaultTint);
    const isWorldSpace = !!e.isWorldSpace;
    const chopped = !!(e.chopped || e.felled);
    list.push({
      idx: e.idx != null ? e.idx : -1,
      colIdx: e.colIdx,
      wx: e.wx,
      wy: e.wy,
      wz: e.wz,
      lx: e.lx != null ? e.lx : (e.wx - ox),
      lz: e.lz != null ? e.lz : (e.wz - oz),
      s,
      ry: e.ry != null ? e.ry : 0,
      tiltX: e.tiltX != null ? e.tiltX : 0,
      tiltZ: e.tiltZ != null ? e.tiltZ : 0,
      wScale: e.wScale != null ? e.wScale : 1,
      yOffset: e.yOffset != null ? e.yOffset : (isGLB ? -0.16 : 0),
      trunkR: e.trunkR != null ? e.trunkR : (0.62 * s),
      woodYield: e.woodYield != null ? e.woodYield : prof.woodYield,
      kind,
      isGLB,
      isWorldSpace,
      tintHex,
      colHex: tintHex,
      hp,
      maxHp,
      felled: chopped,
      chopped,
      shakeT: e.shakeT || 0,
      shakeX: e.shakeX || 0,
      shakeZ: e.shakeZ || 0,
      parts: parts.length ? parts : null,
      trunkMesh: e.trunkMesh || e.tm || parts[0] || null,
      canopyMesh: e.canopyMesh || e.lm || (parts.length > 1 ? parts[parts.length - 1] : null),
      tm: e.tm || e.trunkMesh || parts[0] || null,
      lm: e.lm || e.canopyMesh || (parts.length > 1 ? parts[parts.length - 1] : null),
    });
  }
  ch.userData.treeList = list;
  return list;
}

/**
 * Ensures a BufferGeometry has clean non-NaN UVs (box-projected by dominant normal)
 * so procedural bark & canopy CanvasTextures render crisply even on merged geometries.
 */
export function ensureUVs(geo, scale = 0.5, THREE_ARG) {
  const T = THREE_ARG || THREE;
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  if (geo.attributes.uv) return geo;
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const sc = Number.isFinite(scale) ? scale : 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = nor ? Math.abs(nor.getX(i)) : 0;
    const ny = nor ? Math.abs(nor.getY(i)) : 1;
    const nz = nor ? Math.abs(nor.getZ(i)) : 0;
    if (ny >= nx && ny >= nz) {
      uv[i * 2] = x * sc;
      uv[i * 2 + 1] = z * sc;
    } else if (nx >= nz) {
      uv[i * 2] = z * sc;
      uv[i * 2 + 1] = y * sc;
    } else {
      uv[i * 2] = x * sc;
      uv[i * 2 + 1] = y * sc;
    }
  }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  return geo;
}

export function createTreeChopper(ctx) {
  const T = (ctx && ctx.THREE) || THREE;
  const scene = ctx.scene;
  const CH = ctx.CH || 64;
  const heightAt = ctx.heightAt || (() => 0);
  const groundY = ctx.groundY || heightAt;
  const burst = ctx.burst || (() => {});
  const addShake = ctx.addShake || (() => {});
  const addHitStop = ctx.addHitStop || (() => {});
  const spawnDmg = ctx.spawnDmg || (() => {});
  const logMsg = ctx.logMsg || (() => {});
  const onWoodGain = ctx.onWoodGain || (() => {});
  const tex = ctx.tex || null;
  const toonGrad = ctx.toonGrad || null;

  // Ensure standing & falling tree geometries have crisp UVs for bark/canopy maps
  if (ctx.sakuraTrunkGeo) ensureUVs(ctx.sakuraTrunkGeo, 0.55, T);
  if (ctx.pineTrunkGeo) ensureUVs(ctx.pineTrunkGeo, 0.55, T);
  if (ctx.sakuraCanopyGeo) ensureUVs(ctx.sakuraCanopyGeo, 0.42, T);
  if (ctx.pineCanopyGeo) ensureUVs(ctx.pineCanopyGeo, 0.42, T);

  const CUT_Y = 0.72;

  // Materials for stumps, splinters, and collectible wood logs
  const woodCutMat = new T.MeshToonMaterial({
    color: 0xf7e3c2,
    gradientMap: toonGrad,
    map: tex && tex.woodCutMap ? tex.woodCutMap : null,
  });
  const splinterMat = new T.MeshToonMaterial({
    color: 0xe6c391,
    gradientMap: toonGrad,
  });
  const sakuraBarkMat = ctx.sakuraTrunkMat || new T.MeshToonMaterial({
    color: 0xb57c62,
    gradientMap: toonGrad,
    map: tex && tex.barkMap ? tex.barkMap : null,
    bumpMap: tex && tex.barkBump ? tex.barkBump : null,
    bumpScale: 0.11,
  });
  const pineBarkMat = ctx.pineTrunkMat || new T.MeshToonMaterial({
    color: 0x946a58,
    gradientMap: toonGrad,
    map: tex && tex.barkMap ? tex.barkMap : null,
    bumpMap: tex && tex.barkBump ? tex.barkBump : null,
    bumpScale: 0.11,
  });

  // Ensure bark materials stay crisp warm chestnut/mahogany in both sun and canopy shadow
  function liftBarkMaterial(mat, targetHex, emHex, emInt) {
    if (!mat || !mat.color) return;
    const lum = mat.color.r * 0.299 + mat.color.g * 0.587 + mat.color.b * 0.114;
    if (lum < 0.28) {
      mat.color.setHex(targetHex);
    }
    if (mat.emissive) {
      mat.emissive.setHex(emHex);
      mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0, emInt);
    }
    if (typeof mat.bumpScale === 'number' && mat.bumpScale > 0.11) {
      mat.bumpScale = 0.11;
    }
    mat.needsUpdate = true;
  }
  liftBarkMaterial(sakuraBarkMat, 0xb57c62, 0x2b1812, 0.30);
  liftBarkMaterial(pineBarkMat, 0x946a58, 0x221612, 0.28);
  const glbStumpBarkMat = new T.MeshToonMaterial({
    color: 0x5c4230,
    gradientMap: toonGrad,
    map: tex && tex.barkMap ? tex.barkMap : null,
    bumpMap: tex && tex.barkBump ? tex.barkBump : null,
    bumpScale: 0.11,
    emissive: 0x18110c,
    emissiveIntensity: 0.22,
  });
  const logGlowMat = new T.MeshBasicMaterial({
    color: 0xffe082,
    transparent: true,
    opacity: 0.75,
    side: T.DoubleSide,
  });

  // --- Sculpted Stump Exterior + Jagged Splinter Cap Geometries ---
  function buildStumpBarkGeo(isPine) {
    const rTop = isPine ? 0.28 : 0.33;
    const rBot = isPine ? 0.37 : 0.46;
    const parts = [
      { geo: new T.CylinderGeometry(rTop, rBot, CUT_Y + 0.04, 9), pos: [0, (CUT_Y + 0.04) * 0.5, 0] },
    ];
    const rootCount = isPine ? 3 : 4;
    for (let k = 0; k < rootCount; k++) {
      const a = (k * Math.PI * 2) / rootCount + 0.4;
      parts.push({
        geo: new T.CylinderGeometry(0.08, 0.17, 0.82, 6),
        pos: [Math.cos(a) * (rBot * 0.82), 0.22, Math.sin(a) * (rBot * 0.82)],
        rot: [Math.sin(a) * 0.88, 0, -Math.cos(a) * 0.88],
      });
    }
    return mergeGeosLocal(T, parts, false);
  }

  function buildStumpCutGeo(isPine) {
    const rTop = isPine ? 0.275 : 0.325;
    const parts = [
      // Angled fresh-cut cross-section disc
      { geo: new T.CylinderGeometry(rTop, rTop * 0.98, 0.05, 10), pos: [0, CUT_Y + 0.02, 0], rot: [0.09, 0, -0.06] },
    ];
    // 6 sculpted jagged wood splinters bursting unevenly around the fracture rim
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + (k % 2) * 0.18;
      const h = 0.18 + (k % 3) * 0.11;
      const rr = rTop * (0.58 + (k % 2) * 0.26);
      parts.push({
        geo: new T.ConeGeometry(0.055 + (k % 2) * 0.02, h, 4),
        pos: [Math.cos(a) * rr, CUT_Y + h * 0.42, Math.sin(a) * rr],
        rot: [(k % 2 ? 0.18 : -0.14) * Math.sin(a), a, (k % 2 ? -0.16 : 0.14) * Math.cos(a)],
      });
    }
    return mergeGeosLocal(T, parts, false);
  }

  // --- Severed Upper Trunk Geometries (origin y = 0 at fracture pivot CUT_Y) ---
  const sakuraUpperGeo = mergeGeosLocal(T, [
    { geo: new T.CylinderGeometry(0.24, 0.31, 0.64, 8), pos: [0.02, 0.32, 0], rot: [0, 0, 0.04] },
    { geo: new T.CylinderGeometry(0.18, 0.26, 1.65, 8), pos: [0.09, 2.0 - CUT_Y, -0.02], rot: [0.04, 0, -0.08] },
    { geo: new T.CylinderGeometry(0.10, 0.16, 1.45, 7), pos: [-0.58, 3.15 - CUT_Y, 0.22], rot: [0.22, 0, 0.68] },
    { geo: new T.CylinderGeometry(0.09, 0.15, 1.55, 7), pos: [0.66, 3.25 - CUT_Y, -0.16], rot: [-0.18, 0, -0.64] },
    { geo: new T.CylinderGeometry(0.08, 0.13, 1.25, 7), pos: [0.06, 3.35 - CUT_Y, 0.52], rot: [0.58, 0, 0.08] },
    { geo: new T.CylinderGeometry(0.08, 0.13, 1.20, 7), pos: [-0.12, 3.30 - CUT_Y, -0.52], rot: [-0.56, 0, 0.12] },
  ], false);

  const pineUpperGeo = mergeGeosLocal(T, [
    { geo: new T.CylinderGeometry(0.14, 0.28, 3.4 - CUT_Y, 7), pos: [0, (3.4 - CUT_Y) * 0.5, 0] },
  ], false);

  const sakuraBreakBaseGeo = mergeGeosLocal(T, [
    { geo: new T.CylinderGeometry(0.30, 0.28, 0.06, 9), pos: [0, 0.01, 0] },
    { geo: new T.ConeGeometry(0.06, 0.22, 4), pos: [0.16, -0.08, 0.08], rot: [Math.PI, 0.3, 0.12] },
    { geo: new T.ConeGeometry(0.055, 0.26, 4), pos: [-0.14, -0.10, -0.06], rot: [Math.PI, 1.9, -0.15] },
    { geo: new T.ConeGeometry(0.05, 0.19, 4), pos: [0.02, -0.07, -0.16], rot: [Math.PI, 3.4, 0.08] },
  ], false);

  const stumpBarkSakuraGeo = buildStumpBarkGeo(false);
  const stumpCutSakuraGeo = buildStumpCutGeo(false);
  const stumpBarkPineGeo = buildStumpBarkGeo(true);
  const stumpCutPineGeo = buildStumpCutGeo(true);

  // --- Collectible 3D Wood Log Geometry (bark cylinder + concentric-ring caps) ---
  const logBarkGeo = new T.CylinderGeometry(0.15, 0.16, 0.76, 9, 1, true);
  logBarkGeo.rotateZ(Math.PI / 2);
  logBarkGeo.computeBoundingBox();
  logBarkGeo.computeBoundingSphere();

  const logCapGeo = mergeGeosLocal(T, [
    { geo: new T.CircleGeometry(0.152, 9), pos: [0.38, 0, 0], rot: [0, Math.PI / 2, 0] },
    { geo: new T.CircleGeometry(0.162, 9), pos: [-0.38, 0, 0], rot: [0, -Math.PI / 2, 0] },
  ], false);

  const logRingGeo = new T.TorusGeometry(0.28, 0.022, 6, 16);
  const chipGeo = new T.BoxGeometry(0.15, 0.045, 0.08);

  // Reusable scratch objects (zero per-frame heap churn)
  const _mat = new T.Matrix4();
  const _pos = new T.Vector3();
  const _quat = new T.Quaternion();
  const _qYaw = new T.Quaternion();
  const _qTilt = new T.Quaternion();
  const _scl = new T.Vector3();
  const _eul = new T.Euler();
  const _axis = new T.Vector3();
  const _up = new T.Vector3(0, 1, 0);
  const _tgt = new T.Vector3();

  // Active state lists
  const shakingTrees = [];
  const fallingTrees = [];
  const stumps = [];
  const logs = [];
  const chips = [];

  function getEntryMeshes(entry) {
    if (!entry || entry.idx == null || entry.idx < 0) return [];
    if (entry.parts && entry.parts.length) return entry.parts;
    if (entry.isWorldSpace) return [];
    const arr = [];
    if (entry.tm) arr.push(entry.tm);
    if (entry.lm && entry.lm !== entry.tm) arr.push(entry.lm);
    return arr;
  }

  function writeTreeMatrix(entry, tiltAxis, tiltAngle) {
    if (!entry || entry.idx == null || entry.idx < 0) return;
    const meshes = getEntryMeshes(entry);
    if (!meshes.length) return;
    const px = entry.isWorldSpace ? entry.wx : (entry.lx != null ? entry.lx : entry.wx);
    const pz = entry.isWorldSpace ? entry.wz : (entry.lz != null ? entry.lz : entry.wz);
    const yOff = entry.yOffset != null ? entry.yOffset : (entry.isGLB ? -0.16 : 0);
    _pos.set(px, entry.wy + yOff, pz);
    _eul.set(entry.tiltX || 0, entry.ry || 0, entry.tiltZ || 0, 'XYZ');
    _qYaw.setFromEuler(_eul);
    if (tiltAngle && Math.abs(tiltAngle) > 1e-5) {
      _qTilt.setFromAxisAngle(tiltAxis, tiltAngle);
      _quat.multiplyQuaternions(_qTilt, _qYaw);
    } else {
      _quat.copy(_qYaw);
    }
    const ws = entry.wScale || 1;
    _scl.set(entry.s * ws, entry.s, entry.s * ws);
    _mat.compose(_pos, _quat, _scl);
    for (let i = 0; i < meshes.length; i++) {
      const im = meshes[i];
      if (!im || !im.instanceMatrix) continue;
      im.setMatrixAt(entry.idx, _mat);
      im.instanceMatrix.needsUpdate = true;
    }
  }

  function hideTreeInstance(entry) {
    if (!entry || entry.idx == null || entry.idx < 0) return;
    const meshes = getEntryMeshes(entry);
    if (!meshes.length) return;
    _pos.set(0, -9999, 0);
    _quat.identity();
    _scl.set(0, 0, 0);
    _mat.compose(_pos, _quat, _scl);
    for (let i = 0; i < meshes.length; i++) {
      const im = meshes[i];
      if (!im || !im.instanceMatrix) continue;
      im.setMatrixAt(entry.idx, _mat);
      im.instanceMatrix.needsUpdate = true;
    }
  }

  function spawnChips(wx, wy, wz, count, dirX, dirZ) {
    const n = Math.min(count, 10);
    for (let i = 0; i < n; i++) {
      if (chips.length > 48) {
        const old = chips.shift();
        scene.remove(old.mesh);
      }
      const m = new T.Mesh(chipGeo, i % 3 === 0 ? sakuraBarkMat : splinterMat);
      m.position.set(
        wx + (Math.random() - 0.5) * 0.45,
        wy + 0.65 + Math.random() * 0.45,
        wz + (Math.random() - 0.5) * 0.45
      );
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const sc = 0.7 + Math.random() * 0.75;
      m.scale.set(sc, sc, sc);
      scene.add(m);
      const sp = 2.6 + Math.random() * 4.2;
      const spread = (Math.random() - 0.5) * 2.2;
      chips.push({
        mesh: m,
        vx: dirX * sp + (Math.random() - 0.5) * 3.2 + spread,
        vy: 2.8 + Math.random() * 4.2,
        vz: dirZ * sp + (Math.random() - 0.5) * 3.2 - spread,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.65 + Math.random() * 0.35,
        maxLife: 1.0,
      });
    }
  }

  function spawnStump(entry) {
    const isPine = entry.kind === 'pine' || entry.kind === 'pine_tree';
    const g = new T.Group();
    g.position.set(entry.wx, entry.wy, entry.wz);
    g.rotation.y = entry.ry || 0;
    if (entry.isGLB) {
      const tr = entry.trunkR != null ? entry.trunkR : 0.48;
      const sxz = clamp(tr / 0.62, 0.72, 2.35);
      const sy = clamp(0.76 + tr * 0.36, 0.76, 1.38);
      g.scale.set(sxz, sy, sxz);
    } else {
      g.scale.setScalar(entry.s);
    }

    const bGeo = isPine ? stumpBarkPineGeo : stumpBarkSakuraGeo;
    const cGeo = isPine ? stumpCutPineGeo : stumpCutSakuraGeo;
    const bMat = entry.isGLB ? glbStumpBarkMat : (isPine ? pineBarkMat : sakuraBarkMat);

    const barkM = new T.Mesh(bGeo, bMat);
    barkM.castShadow = true;
    barkM.receiveShadow = true;
    if (ctx.OUT_THIN) {
      const o = new T.Mesh(bGeo, ctx.OUT_THIN);
      barkM.add(o);
    }
    g.add(barkM);

    const cutM = new T.Mesh(cGeo, woodCutMat);
    cutM.castShadow = true;
    cutM.receiveShadow = true;
    g.add(cutM);

    scene.add(g);
    stumps.push({ group: g, baseY: entry.wy, age: 0, maxAge: 45 });

    // Cap active stumps cleanly
    if (stumps.length > 28) {
      const oldest = stumps.shift();
      scene.remove(oldest.group);
    }
  }

  function spawnWoodLogs(wx, wy, wz, dirX, dirZ, s, isPine, count) {
    const barkMat = isPine ? pineBarkMat : sakuraBarkMat;
    for (let i = 0; i < count; i++) {
      const along = (1.1 + i * 1.15) * s;
      const lx = wx + dirX * along + (Math.random() - 0.5) * 0.55;
      const lz = wz + dirZ * along + (Math.random() - 0.5) * 0.55;
      const ly = Math.max(groundY(lx, lz) + 0.35, wy + 0.55);

      const g = new T.Group();
      const body = new T.Mesh(logBarkGeo, barkMat);
      body.castShadow = true;
      body.receiveShadow = true;
      if (ctx.OUT_THIN) body.add(new T.Mesh(logBarkGeo, ctx.OUT_THIN));
      g.add(body);

      const caps = new T.Mesh(logCapGeo, woodCutMat);
      g.add(caps);

      const ring = new T.Mesh(logRingGeo, logGlowMat);
      ring.rotation.x = Math.PI / 3;
      g.add(ring);

      g.position.set(lx, ly, lz);
      g.rotation.set(Math.random() * 2, Math.random() * 6.28, Math.random() * 2);
      scene.add(g);

      const outAng = Math.random() * Math.PI * 2;
      const outSpd = 1.6 + Math.random() * 2.2;
      logs.push({
        group: g,
        ring,
        vx: Math.cos(outAng) * outSpd,
        vy: 4.6 + Math.random() * 1.8,
        vz: Math.sin(outAng) * outSpd,
        age: 0,
        bounced: false,
      });
    }
  }

  function fellTree(ch, entry, fallDirX, fallDirZ) {
    entry.chopped = true;
    entry.felled = true;
    entry.hp = 0;
    entry.shakeT = 0;

    // 1. Hide instanced tree cleanly
    hideTreeInstance(entry);

    // 2. Disable its collider in ch.userData.trees without shifting indices
    const cols = ch && ch.userData && ch.userData.trees;
    if (cols && entry.colIdx != null && entry.colIdx + 2 < cols.length) {
      cols[entry.colIdx] = 1e9;
      cols[entry.colIdx + 1] = 1e9;
      cols[entry.colIdx + 2] = 0;
    }

    // 3. Leave sculpted jagged splintered 3D stump on ground
    spawnStump(entry);

    // 4. Normalize fall direction away from Kaito's slash
    let fx = fallDirX;
    let fz = fallDirZ;
    const fl = Math.hypot(fx, fz);
    if (fl > 1e-4) {
      fx /= fl;
      fz /= fl;
    } else {
      fx = Math.sin(entry.ry);
      fz = Math.cos(entry.ry);
    }
    // Tiny organic angle jitter
    const jit = (Math.random() - 0.5) * 0.22;
    const cj = Math.cos(jit), sj = Math.sin(jit);
    const nfx = fx * cj - fz * sj;
    const nfz = fx * sj + fz * cj;
    fx = nfx;
    fz = nfz;

    // Right-hand rotation axis so +Y tilts cleanly toward (fx, 0, fz): u = (fz, 0, -fx)
    const axis = new T.Vector3(fz, 0, -fx).normalize();

    // 5. Build full 3D toppling tree (real GLB template when available, else procedural upper trunk + canopy)
    const isPine = entry.kind === 'pine' || entry.kind === 'pine_tree';
    const leafCol = entry.tintHex != null ? entry.tintHex : (entry.colHex != null ? entry.colHex : (isPine ? 0x3da87e : 0xffb6d5));
    const useGLBFall = !!(ctx.treeLib && ctx.treeLib.isReady && ctx.treeLib.isReady() && ctx.treeLib.getSpecies && ctx.treeLib.getSpecies(entry.kind));
    const pivotY = entry.wy + (useGLBFall ? 0.55 : CUT_Y * entry.s);
    const fallGroup = new T.Group();
    fallGroup.position.set(entry.wx, pivotY, entry.wz);

    const inner = new T.Group();
    inner.rotation.set(entry.tiltX || 0, entry.ry || 0, entry.tiltZ || 0, 'XYZ');
    fallGroup.add(inner);

    let canopyMat = null;
    let glbGroup = null;

    if (useGLBFall) {
      const ws = entry.wScale || 1;
      inner.scale.set(entry.s * ws, entry.s, entry.s * ws);
      glbGroup = ctx.treeLib.getFallingTemplate(entry.kind, leafCol);
      if (glbGroup) {
        inner.add(glbGroup);
      }
    }

    if (!glbGroup) {
      inner.scale.setScalar(entry.isGLB ? clamp(entry.s * 0.22, 1.0, 3.2) : entry.s);
      const uTrunkGeo = isPine ? pineUpperGeo : sakuraUpperGeo;
      const bMat = isPine ? pineBarkMat : sakuraBarkMat;
      const uTrunk = new T.Mesh(uTrunkGeo, bMat);
      uTrunk.castShadow = true;
      uTrunk.receiveShadow = true;
      if (ctx.OUT_THIN) uTrunk.add(new T.Mesh(uTrunkGeo, ctx.OUT_THIN));
      inner.add(uTrunk);

      const breakBase = new T.Mesh(sakuraBreakBaseGeo, woodCutMat);
      inner.add(breakBase);

      const canopyGeo = isPine ? ctx.pineCanopyGeo : ctx.sakuraCanopyGeo;
      if (canopyGeo) {
        canopyMat = new T.MeshToonMaterial({
          color: leafCol,
          vertexColors: !!canopyGeo.attributes.color,
          gradientMap: toonGrad,
          map: tex && tex.canopyMap ? tex.canopyMap : null,
        });
        const canopy = new T.Mesh(canopyGeo, canopyMat);
        canopy.position.y = -CUT_Y;
        canopy.castShadow = true;
        canopy.receiveShadow = true;
        const cOut = isPine ? ctx.OUT_PINE : ctx.OUT_CANOPY;
        if (cOut) canopy.add(new T.Mesh(canopyGeo, cOut));
        inner.add(canopy);
      }
    }

    scene.add(fallGroup);

    // Compute exact terrain impact angle along fall path
    const canopyDist = entry.isGLB ? entry.s * 0.68 : 3.8 * entry.s;
    const logSpan = entry.isGLB ? clamp(entry.s * 0.14, 1.1, 2.6) : entry.s;
    const fallInertia = entry.isGLB ? clamp(entry.s * 0.19, 1.9, 4.4) : Math.max(1.2, 2.3 * entry.s);
    const woodYield = entry.woodYield != null ? entry.woodYield : (entry.s > 1.25 ? 3 : 2);
    const landX = entry.wx + fx * canopyDist;
    const landZ = entry.wz + fz * canopyDist;
    const landY = heightAt(landX, landZ);
    const maxTheta = clamp(Math.PI * 0.5 + Math.atan2(pivotY - landY, canopyDist) - 0.10, 1.15, 1.88);

    fallingTrees.push({
      group: fallGroup,
      glbGroup,
      canopyMat,
      wx: entry.wx,
      wy: entry.wy,
      wz: entry.wz,
      s: entry.s,
      logSpan,
      fallInertia,
      woodYield,
      isPine,
      colHex: leafCol,
      fx,
      fz,
      axis,
      theta: 0.04,
      omega: 0.62,
      maxTheta,
      bounces: 0,
      settleT: 0,
      landX,
      landZ,
      landY,
    });

    // Cracking wood & blossom burst right at snap moment
    const snapLeafY = entry.wy + (entry.isGLB ? entry.s * 0.66 : 3.8 * entry.s);
    spawnChips(entry.wx, entry.wy + 0.15, entry.wz, 8, fx, fz);
    burst(entry.wx, pivotY, entry.wz, 18, 0xe8ba82, 5.5, 2.2);
    burst(entry.wx, snapLeafY, entry.wz, entry.isGLB ? 30 : 24, leafCol, 5.5, 1.8);
    addShake(entry.isGLB ? 0.28 : 0.24);
    addHitStop(42);
    logMsg(getSpeciesChopProfile(entry.kind).label);
  }

  function tryChopTrees(pos, face, range, arc, dmg, isFull360 = false) {
    const result = { hitCount: 0, felledCount: 0, hits: [] };
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return result;
    const chunks = ctx.chunks;
    if (!chunks) return result;

    const r = Math.max(0.5, Number.isFinite(range) ? range : 3.2);
    const a = Number.isFinite(arc) ? arc : 1.15;
    const cosArc = Math.cos(a);
    const fx = Math.sin(Number.isFinite(face) ? face : 0);
    const fz = Math.cos(Number.isFinite(face) ? face : 0);
    const baseDmg = Math.max(1, Number.isFinite(dmg) ? dmg : 22);

    const cx = Math.floor(pos.x / CH);
    const cz = Math.floor(pos.z / CH);
    let triggeredHitFx = false;

    const getChunk = (key) => (chunks instanceof Map ? chunks.get(key) : chunks[key]);

    for (let dxC = -1; dxC <= 1; dxC++) {
      for (let dzC = -1; dzC <= 1; dzC++) {
        const ch = getChunk(`${cx + dxC},${cz + dzC}`);
        const list = ch && ch.userData && ch.userData.treeList;
        if (!list || !list.length) continue;

        for (const entry of list) {
          if (entry.felled || entry.chopped) continue;
          const dx = entry.wx - pos.x;
          const dz = entry.wz - pos.z;
          const dist = Math.hypot(dx, dz);
          const trunkR = entry.trunkR != null ? entry.trunkR : (0.62 * entry.s);
          if (dist > r + trunkR) continue;
          if (Number.isFinite(pos.y) && Math.abs(entry.wy - pos.y) > 5.0) continue;

          if (!isFull360 && dist > 1.05 + trunkR * 0.45) {
            const dot = (dx * fx + dz * fz) / (dist || 1);
            if (dot < cosArc) continue;
          }

          const dirX = dist > 1e-4 ? dx / dist : fx;
          const dirZ = dist > 1e-4 ? dz / dist : fz;
          const appliedDmg = Math.max(1, Math.round(baseDmg));
          entry.hp = Math.max(0, entry.hp - appliedDmg);
          result.hitCount++;
          result.hits.push({ wx: entry.wx, wy: entry.wy, wz: entry.wz, kind: entry.kind, hp: entry.hp });

          const dmgY = entry.wy + (entry.isGLB ? clamp(entry.s * 0.20, 1.9, 4.2) : 2.1 * entry.s);
          spawnDmg(entry.wx, dmgY, entry.wz, appliedDmg, entry.hp <= 0);

          if (entry.hp <= 0) {
            result.felledCount++;
            fellTree(ch, entry, dirX, dirZ);
          } else {
            // Elastic directional tree hit-shake
            entry.shakeT = 0.44;
            entry.shakeX = dirX;
            entry.shakeZ = dirZ;
            if (!shakingTrees.includes(entry)) {
              // Ensure lx/lz exist even if caller populated treeList manually
              if (entry.lx == null) entry.lx = entry.wx - (ch.position ? ch.position.x : 0);
              if (entry.lz == null) entry.lz = entry.wz - (ch.position ? ch.position.z : 0);
              shakingTrees.push(entry);
            }
            const leafBurstY = entry.wy + (entry.isGLB ? entry.s * 0.65 : 3.6 * entry.s);
            const barkBurstY = entry.wy + (entry.isGLB ? 1.15 : 0.95 * entry.s);
            const leafHex = entry.tintHex != null ? entry.tintHex : entry.colHex;
            spawnChips(entry.wx, entry.wy + 0.1, entry.wz, 5, -dirX, -dirZ);
            burst(entry.wx, barkBurstY, entry.wz, 10, 0xdba974, 4.6, 1.9);
            burst(entry.wx, leafBurstY, entry.wz, 14, leafHex, 4.0, 1.1);
            if (!triggeredHitFx) {
              triggeredHitFx = true;
              addShake(0.13);
              addHitStop(26);
            }
          }
        }
      }
    }
    return result;
  }

  function updateFallingTrees(dt, t, playerPos) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    if (safeDt <= 0) return;

    // 1. Active hit-shaking live trees
    for (let i = shakingTrees.length - 1; i >= 0; i--) {
      const e = shakingTrees[i];
      if (e.felled) {
        shakingTrees.splice(i, 1);
        continue;
      }
      e.shakeT -= safeDt;
      if (e.shakeT <= 0) {
        e.shakeT = 0;
        writeTreeMatrix(e, _up, 0);
        shakingTrees.splice(i, 1);
      } else {
        const u = e.shakeT / 0.44;
        const tilt = Math.sin((1 - u) * Math.PI * 5.0) * u * u * 0.13;
        _axis.set(e.shakeZ, 0, -e.shakeX);
        if (_axis.lengthSq() > 1e-6) _axis.normalize();
        else _axis.set(1, 0, 0);
        writeTreeMatrix(e, _axis, tilt);
      }
    }

    // 2. Flying 3D wood chips
    for (let i = chips.length - 1; i >= 0; i--) {
      const c = chips[i];
      c.life -= safeDt;
      if (c.life <= 0) {
        scene.remove(c.mesh);
        chips.splice(i, 1);
        continue;
      }
      c.vy -= 17.5 * safeDt;
      c.mesh.position.x += c.vx * safeDt;
      c.mesh.position.y += c.vy * safeDt;
      c.mesh.position.z += c.vz * safeDt;
      const gy = groundY(c.mesh.position.x, c.mesh.position.z) + 0.04;
      if (c.mesh.position.y < gy) {
        c.mesh.position.y = gy;
        c.vy = Math.abs(c.vy) * 0.25;
        c.vx *= 0.6;
        c.vz *= 0.6;
      }
      c.mesh.rotation.x += c.rx * safeDt;
      c.mesh.rotation.y += c.ry * safeDt;
      const fade = clamp(c.life * 2.4, 0.05, 1.0);
      c.mesh.scale.setScalar(fade);
    }

    // 3. Toppling 3D felled trees under angular gravity
    for (let i = fallingTrees.length - 1; i >= 0; i--) {
      const f = fallingTrees[i];
      if (f.settleT > 0) {
        f.settleT -= safeDt;
        if (f.settleT <= 0) {
          // Split into spinning 3D collectible Wood Logs scaled by tree species!
          const logCount = f.woodYield != null ? f.woodYield : (f.s > 1.25 ? 3 : 2);
          const span = f.logSpan != null ? f.logSpan : f.s;
          spawnWoodLogs(f.wx, f.wy, f.wz, f.fx, f.fz, span, f.isPine, logCount);
          burst(f.wx + f.fx * 2.2 * span, f.landY + 0.6, f.wz + f.fz * 2.2 * span, 22, 0xf2cb88, 5.2, 2.2);
          burst(f.landX, f.landY + 0.8, f.landZ, 28, f.colHex, 5.8, 1.9);
          scene.remove(f.group);
          if (f.glbGroup && ctx.treeLib && ctx.treeLib.disposeFallingGroup) {
            ctx.treeLib.disposeFallingGroup(f.glbGroup);
          }
          if (f.canopyMat) f.canopyMat.dispose();
          fallingTrees.splice(i, 1);
        }
        continue;
      }

      // Physical rotational acceleration around stump hinge
      const gTorque = (15.5 / (f.fallInertia || Math.max(1.2, 2.3 * f.s))) * Math.sin(Math.max(0.18, f.theta));
      f.omega += gTorque * safeDt;
      f.theta += f.omega * safeDt;

      if (f.theta >= f.maxTheta) {
        f.theta = f.maxTheta;
        if (f.bounces === 0) {
          f.bounces = 1;
          f.omega = -f.omega * 0.27;
          // Heavy ground-impact bounce, camera shake, dust & leaf burst!
          addShake(0.32);
          burst(f.landX, f.landY + 0.65, f.landZ, 34, f.colHex, 6.8, 2.1);
          burst(f.landX, f.landY + 0.35, f.landZ, 18, 0xd8c8a8, 5.5, 1.5);
          spawnChips(f.landX, f.landY, f.landZ, 5, f.fx, f.fz);
        } else {
          f.omega = 0;
          f.settleT = 0.42;
        }
      }

      f.group.quaternion.setFromAxisAngle(f.axis, f.theta);
    }

    // 4. Collectible spinning 3D Wood Logs (arc -> bounce -> magnet to Kaito)
    for (let i = logs.length - 1; i >= 0; i--) {
      const l = logs[i];
      l.age += safeDt;
      l.group.rotation.y += safeDt * 4.2;
      l.group.rotation.x += safeDt * 2.1;
      l.ring.rotation.z += safeDt * 3.6;

      const hasPlayer = playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z);
      const magnetize = l.age >= 0.52;

      if (!magnetize) {
        l.vy -= 14.5 * safeDt;
        l.group.position.x += l.vx * safeDt;
        l.group.position.z += l.vz * safeDt;
        l.group.position.y += l.vy * safeDt;
        const gy = groundY(l.group.position.x, l.group.position.z) + 0.34;
        if (l.group.position.y < gy) {
          l.group.position.y = gy;
          if (!l.bounced) {
            l.bounced = true;
            l.vy = Math.abs(l.vy) * 0.38;
            l.vx *= 0.65;
            l.vz *= 0.65;
          } else {
            l.vy = 0;
            l.vx *= 0.85;
            l.vz *= 0.85;
          }
        }
      } else if (hasPlayer) {
        const py = Number.isFinite(playerPos.y) ? playerPos.y : groundY(playerPos.x, playerPos.z);
        _tgt.set(playerPos.x, py + 1.05, playerPos.z);
        l.group.position.lerp(_tgt, 1 - Math.exp(-10.5 * safeDt));
        if (l.group.position.distanceTo(_tgt) < 0.72 || l.age > 2.6) {
          burst(_tgt.x, _tgt.y, _tgt.z, 14, 0xffd77a, 5.2, 2.0);
          scene.remove(l.group);
          logs.splice(i, 1);
          onWoodGain(1);
          continue;
        }
      } else if (l.age > 2.6) {
        scene.remove(l.group);
        logs.splice(i, 1);
        onWoodGain(1);
        continue;
      }
    }

    // 5. Gradual stump decay so old stumps sink naturally
    for (let i = stumps.length - 1; i >= 0; i--) {
      const st = stumps[i];
      st.age += safeDt;
      if (st.age > st.maxAge) {
        const sink = (st.age - st.maxAge) / 1.8;
        if (sink >= 1) {
          scene.remove(st.group);
          stumps.splice(i, 1);
        } else {
          st.group.position.y = st.baseY - sink * 1.1;
        }
      }
    }
  }

  function dispose() {
    for (const f of fallingTrees) {
      scene.remove(f.group);
      if (f.glbGroup && ctx.treeLib && ctx.treeLib.disposeFallingGroup) {
        ctx.treeLib.disposeFallingGroup(f.glbGroup);
      }
      if (f.canopyMat) f.canopyMat.dispose();
    }
    fallingTrees.length = 0;
    for (const s of stumps) scene.remove(s.group);
    stumps.length = 0;
    for (const l of logs) scene.remove(l.group);
    logs.length = 0;
    for (const c of chips) scene.remove(c.mesh);
    chips.length = 0;
    shakingTrees.length = 0;

    sakuraUpperGeo.dispose();
    pineUpperGeo.dispose();
    sakuraBreakBaseGeo.dispose();
    stumpBarkSakuraGeo.dispose();
    stumpCutSakuraGeo.dispose();
    stumpBarkPineGeo.dispose();
    stumpCutPineGeo.dispose();
    logBarkGeo.dispose();
    logCapGeo.dispose();
    logRingGeo.dispose();
    chipGeo.dispose();
    woodCutMat.dispose();
    splinterMat.dispose();
    glbStumpBarkMat.dispose();
    logGlowMat.dispose();
  }

  return {
    tryChopTrees,
    updateFallingTrees,
    registerChunkTrees,
    stumps,
    fallingTrees,
    logs,
    chips,
    dispose,
  };
}

/* ============================================================================
 * 5. RICH ATMOSPHERIC 3D WORLD DETAILS, LANDMARKS, 3D PETALS & SKY BIRDS
 * ============================================================================ */

export function buildRichWorldDetails(ctx) {
  const T = (ctx && ctx.THREE) || THREE;
  const scene = ctx.scene;
  const heightAt = ctx.heightAt || (() => 1.5);
  const groundY = ctx.groundY || heightAt;
  const WATER_Y = ctx.WATER_Y != null ? ctx.WATER_Y : -1.2;
  const toonGrad = ctx.toonGrad || null;
  const tex = ctx.tex || null;
  const OUT_THIN = ctx.OUT_THIN || null;
  const OUT_FINE = ctx.OUT_FINE || null;
  const STATIC_COLS = ctx.STATIC_COLS || null;

  const root = new T.Group();
  root.name = 'richWorldDetails';
  const disposableGeos = [];
  const disposableMats = [];

  function trackGeo(g) {
    if (g && !disposableGeos.includes(g)) disposableGeos.push(g);
    return g;
  }
  function trackMat(m) {
    if (m && !disposableMats.includes(m)) disposableMats.push(m);
    return m;
  }
  function makeToon(color, extra) {
    const opts = Object.assign({ color, gradientMap: toonGrad }, extra || {});
    return trackMat(new T.MeshToonMaterial(opts));
  }
  function addMesh(geo, mat, x, y, z, parent, outline) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (outline) {
      const o = new T.Mesh(geo, outline);
      o.castShadow = false;
      o.receiveShadow = false;
      m.add(o);
    }
    parent.add(m);
    return m;
  }

  // Static-batch non-animated meshes inside a landmark group into 1 draw call per (material, shadow) bucket!
  function batchStaticGroup(group) {
    if (!group) return;
    group.updateMatrixWorld(true);
    const invGroup = new T.Matrix4().copy(group.matrixWorld).invert();
    const localMat = new T.Matrix4();
    const normalMat = new T.Matrix3();
    const tv = new T.Vector3();
    const tn = new T.Vector3();

    const staticMeshes = [];
    const buckets = new Map();

    function collect(obj) {
      if (!obj || (obj.userData && obj.userData.dynamic)) return;
      if (obj.isMesh && !obj.isInstancedMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
        staticMeshes.push(obj);
      }
      const ch = obj.children;
      for (let i = 0; i < ch.length; i++) collect(ch[i]);
    }
    collect(group);
    if (staticMeshes.length < 2) return;

    for (let i = 0; i < staticMeshes.length; i++) {
      const m = staticMeshes[i];
      const mat = m.material;
      let matMap = buckets.get(mat);
      if (!matMap) {
        matMap = new Map();
        buckets.set(mat, matMap);
      }
      const hasCol = !!(m.geometry.attributes && m.geometry.attributes.color);
      const key = `${m.castShadow ? 1 : 0}_${m.receiveShadow ? 1 : 0}_${hasCol ? 1 : 0}`;
      let list = matMap.get(key);
      if (!list) {
        list = [];
        matMap.set(key, list);
      }
      list.push(m);
    }

    // Bake local transforms BEFORE detaching nested meshes (e.g. outline shells parented to main meshes)
    const baked = [];
    for (const [mat, matMap] of buckets.entries()) {
      for (const [key, list] of matMap.entries()) {
        const parts = [];
        let total = 0;
        const hasCol = key.endsWith('_1');
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
          if (!g.attributes.normal) g.computeVertexNormals();
          const cnt = g.attributes.position ? g.attributes.position.count : 0;
          if (cnt <= 0) {
            g.dispose();
            continue;
          }
          localMat.multiplyMatrices(invGroup, m.matrixWorld);
          parts.push({ g, mat4: localMat.clone() });
          total += cnt;
        }
        if (total <= 0) continue;

        const pos = new Float32Array(total * 3);
        const nor = new Float32Array(total * 3);
        const uv = new Float32Array(total * 2);
        const col = hasCol ? new Float32Array(total * 3) : null;
        let off = 0;

        for (let p = 0; p < parts.length; p++) {
          const it = parts[p];
          const gp = it.g.attributes.position;
          const gn = it.g.attributes.normal;
          const gu = it.g.attributes.uv;
          const gc = it.g.attributes.color;
          normalMat.getNormalMatrix(it.mat4);
          const flip = it.mat4.determinant() < 0;

          for (let v = 0; v < gp.count; v++) {
            const srcV = flip && (v % 3 !== 0) ? (v % 3 === 1 ? v + 1 : v - 1) : v;
            tv.fromBufferAttribute(gp, srcV).applyMatrix4(it.mat4);
            if (!Number.isFinite(tv.x) || !Number.isFinite(tv.y) || !Number.isFinite(tv.z)) tv.set(0, 0, 0);

            if (gn) tn.fromBufferAttribute(gn, srcV).applyMatrix3(normalMat);
            else tn.set(0, 1, 0);
            const nLenSq = tn.lengthSq();
            if (Number.isFinite(nLenSq) && nLenSq > 1e-8) tn.divideScalar(Math.sqrt(nLenSq));
            else tn.set(0, 1, 0);

            const o3 = (off + v) * 3;
            pos[o3] = tv.x; pos[o3 + 1] = tv.y; pos[o3 + 2] = tv.z;
            nor[o3] = tn.x; nor[o3 + 1] = tn.y; nor[o3 + 2] = tn.z;

            const o2 = (off + v) * 2;
            if (gu && Number.isFinite(gu.getX(srcV)) && Number.isFinite(gu.getY(srcV))) {
              uv[o2] = gu.getX(srcV);
              uv[o2 + 1] = gu.getY(srcV);
            } else {
              uv[o2] = tv.x * 0.45;
              uv[o2 + 1] = tv.y * 0.45;
            }

            if (col) {
              if (gc) {
                col[o3] = gc.getX(srcV); col[o3 + 1] = gc.getY(srcV); col[o3 + 2] = gc.getZ(srcV);
              } else {
                col[o3] = 1; col[o3 + 1] = 1; col[o3 + 2] = 1;
              }
            }
          }
          off += gp.count;
          it.g.dispose();
        }

        const merged = trackGeo(new T.BufferGeometry());
        merged.setAttribute('position', new T.BufferAttribute(pos, 3));
        merged.setAttribute('normal', new T.BufferAttribute(nor, 3));
        merged.setAttribute('uv', new T.BufferAttribute(uv, 2));
        if (col) merged.setAttribute('color', new T.BufferAttribute(col, 3));
        merged.computeBoundingBox();
        merged.computeBoundingSphere();

        const mOut = new T.Mesh(merged, mat);
        mOut.castShadow = list[0].castShadow;
        mOut.receiveShadow = list[0].receiveShadow;
        baked.push(mOut);
      }
    }

    for (let i = 0; i < staticMeshes.length; i++) {
      const m = staticMeshes[i];
      if (m.parent) m.parent.remove(m);
    }
    for (let i = 0; i < baked.length; i++) {
      group.add(baked[i]);
    }
  }

  // Shared high-detail architectural materials (harmonized with Genshin warm limestone & slate)
  const M = {
    stone: makeToon(0xd4d7e2, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.15,
    }),
    darkStone: makeToon(0x707892, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.16,
    }),
    mossStone: makeToon(0x8ea880, {
      map: tex && tex.stoneMap ? tex.stoneMap : null,
      bumpMap: tex && tex.stoneBump ? tex.stoneBump : null,
      bumpScale: 0.16,
    }),
    vermilion: makeToon(0xd8353f, {
      map: tex && tex.plankMap ? tex.plankMap : null,
      bumpMap: tex && tex.plankBump ? tex.plankBump : null,
      bumpScale: 0.08,
    }),
    plank: makeToon(0xa46d49, {
      map: tex && tex.plankMap ? tex.plankMap : null,
      bumpMap: tex && tex.plankBump ? tex.plankBump : null,
      bumpScale: 0.14,
    }),
    charredLog: makeToon(0x96684c, {
      map: tex && tex.barkMap ? tex.barkMap : null,
      bumpMap: tex && tex.barkBump ? tex.barkBump : null,
      bumpScale: 0.11,
      emissive: 0x22140e,
      emissiveIntensity: 0.22,
    }),
    gold: makeToon(0xffd978, { emissive: 0x6b480a, emissiveIntensity: 0.32 }),
    emberBed: trackMat(new T.MeshBasicMaterial({ color: 0xb8360e })),
    flameOuter: null,
    flameMid: null,
    flameCore: null,
    lanternBulb: trackMat(new T.MeshBasicMaterial({ color: 0xf4d88c })),
    runeGlow: trackMat(new T.MeshBasicMaterial({ color: 0x6ef0ff, transparent: true, opacity: 0.78, side: T.DoubleSide })),
    aetherCrystal: makeToon(0x78efff, { emissive: 0x2cb4ff, emissiveIntensity: 1.05 }),
  };

  // Volumetric animated campfire flame ShaderMaterials (0 extra DC, pure algebra, soft feathered licks)
  const uCampTime = { value: 0 };
  function makeCampFlameMat(botHex, midHex, topHex, phaseOff, alphaMul, additive) {
    return trackMat(new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      uniforms: {
        uTime: uCampTime,
        uBotCol: { value: new T.Color(botHex) },
        uMidCol: { value: new T.Color(midHex) },
        uTopCol: { value: new T.Color(topHex) },
        uPhase: { value: phaseOff },
        uAlpha: { value: alphaMul },
      },
      vertexShader: `
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;
varying vec3 vNView;
varying vec3 vVDir;
void main() {
  vUv = uv;
  vec3 pos = position;
  float h = clamp(uv.y, 0.0, 1.0);
  float swayX = sin(uTime * 6.4 + h * 4.8 + uPhase) * 0.095 * h * h;
  float swayZ = cos(uTime * 5.2 - h * 4.1 + uPhase * 1.3) * 0.085 * h * h;
  float pinch = 1.0 + sin(uTime * 9.0 - h * 6.5 + uPhase) * 0.14 * h;
  pos.x = pos.x * pinch + swayX;
  pos.z = pos.z * pinch + swayZ;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vec3 nv = (modelViewMatrix * vec4(normal, 0.0)).xyz;
  float nl = length(nv);
  vNView = nl > 1e-4 ? (nv / nl) : vec3(0.0, 0.0, 1.0);
  float vl = length(mv.xyz);
  vVDir = vl > 1e-4 ? (-mv.xyz / vl) : vec3(0.0, 0.0, 1.0);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `
uniform float uTime;
uniform float uPhase;
uniform float uAlpha;
uniform vec3 uBotCol;
uniform vec3 uMidCol;
uniform vec3 uTopCol;
varying vec2 vUv;
varying vec3 vNView;
varying vec3 vVDir;
void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  float wave1 = sin(vUv.x * 12.566 + uPhase + sin(h * 5.5 - uTime * 7.2) * 1.4);
  float wave2 = cos(vUv.x * 18.849 - uPhase * 0.7 - h * 6.8 + uTime * 9.4);
  float lick = (wave1 * 0.55 + wave2 * 0.45) * 0.5 + 0.5;
  float topDissolve = 1.0 - smoothstep(0.42 + lick * 0.36, 0.98, h);
  float botFade = smoothstep(0.0, 0.14, h);
  float rim = clamp(abs(dot(normalize(vNView + vec3(0.0, 0.0, 1e-5)), normalize(vVDir + vec3(0.0, 0.0, 1e-5)))), 0.0, 1.0);
  float softEdge = smoothstep(0.08, 0.62, rim);
  vec3 col = mix(uBotCol, uMidCol, smoothstep(0.06, 0.48, h));
  col = mix(col, uTopCol, smoothstep(0.44, 0.92, h));
  col *= (0.90 + lick * 0.22);
  float a = clamp(topDissolve * botFade * softEdge * uAlpha, 0.0, 0.95);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`,
    }));
  }
  M.flameOuter = makeCampFlameMat(0xff9224, 0xe84a14, 0xb61e0c, 0.0, 0.82, false);
  M.flameMid = makeCampFlameMat(0xffd25a, 0xff7a18, 0xd8320e, 1.9, 0.86, true);
  M.flameCore = makeCampFlameMat(0xfff4c2, 0xffc646, 0xf26814, 3.7, 0.92, true);

  /* --------------------------------------------------------------------------
   * 5A. WARM FLICKERING 3D SANCTUARY CAMPFIRE AT (6.5, y, 4.5)
   * -------------------------------------------------------------------------- */
  const campX = 6.5, campZ = 4.5;
  const campY = groundY(campX, campZ);
  const campfire = new T.Group();
  campfire.position.set(campX, campY, campZ);

  // Ring of 11 sculpted hearth stones
  const hearthParts = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const rad = 0.92 + (i % 2) * 0.08;
    const sg = sculptStoneGeo(T, 0.24 + (i % 3) * 0.04, 1, 2.3 + i * 1.9, 0.22, 1.15, 0.72, 0.95);
    hearthParts.push({ geo: sg, pos: [Math.cos(a) * rad, 0.14, Math.sin(a) * rad], rot: [0.1, a, 0.08] });
  }
  const hearthGeo = trackGeo(mergeGeosLocal(T, hearthParts, false));
  addMesh(hearthGeo, M.darkStone, 0, 0, 0, campfire, OUT_FINE);

  // Glowing ember bed + charcoal mounds
  const emberBedGeo = trackGeo(new T.CylinderGeometry(0.68, 0.76, 0.10, 12));
  const emberBed = addMesh(emberBedGeo, M.emberBed, 0, 0.06, 0, campfire);
  emberBed.castShadow = false;

  // Crossed charred firewood logs
  const fireLogGeo = trackGeo(new T.CylinderGeometry(0.095, 0.115, 1.28, 7));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.25;
    const lg = addMesh(fireLogGeo, M.charredLog, Math.cos(a) * 0.26, 0.24, Math.sin(a) * 0.26, campfire, OUT_FINE);
    lg.rotation.set(Math.sin(a) * 1.02, a, -Math.cos(a) * 1.02);
  }

  // Two cozy sitting log benches beside campfire
  const benchGeo = trackGeo(new T.CylinderGeometry(0.24, 0.26, 2.15, 9));
  benchGeo.rotateZ(Math.PI / 2);
  const bench1 = addMesh(benchGeo, M.charredLog, -2.05, 0.22, 0.85, campfire, OUT_FINE);
  bench1.rotation.y = 0.58;
  const bench2 = addMesh(benchGeo, M.charredLog, 1.55, 0.22, 1.85, campfire, OUT_FINE);
  bench2.rotation.y = -0.62;

  // Layered animated cel-fire flames
  function makeFlameGeo(r, h, curve) {
    const g = new T.CylinderGeometry(0.012, r, h, 8, 5);
    g.translate(0, h * 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const u = clamp(y / h, 0, 1);
      const bulge = Math.sin(u * Math.PI) * 0.35 + (1 - u) * 0.65;
      p.setXYZ(i, p.getX(i) * (0.65 + bulge * 0.7) + Math.sin(u * Math.PI) * curve, y, p.getZ(i) * (0.65 + bulge * 0.7));
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) {
      if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 1e-4) n.setXYZ(i, 0, 1, 0);
    }
    n.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return trackGeo(g);
  }
  const fOuterGeo = makeFlameGeo(0.42, 1.38, 0.08);
  const fMidGeo = makeFlameGeo(0.28, 1.05, -0.06);
  const fCoreGeo = makeFlameGeo(0.16, 0.68, 0.03);
  const fTongueGeo = makeFlameGeo(0.18, 0.84, 0.14);

  const flames = [];
  const flDefs = [
    { geo: fOuterGeo, mat: M.flameOuter, x: 0, y: 0.12, z: 0, ph: 0.0, sp: 7.5 },
    { geo: fMidGeo, mat: M.flameMid, x: 0.04, y: 0.14, z: -0.02, ph: 1.4, sp: 9.2 },
    { geo: fCoreGeo, mat: M.flameCore, x: -0.02, y: 0.15, z: 0.02, ph: 2.7, sp: 11.4 },
    { geo: fTongueGeo, mat: M.flameOuter, x: 0.19, y: 0.12, z: 0.11, ph: 3.9, sp: 8.8 },
    { geo: fTongueGeo, mat: M.flameMid, x: -0.18, y: 0.12, z: -0.10, ph: 5.1, sp: 9.8 },
  ];
  for (const fd of flDefs) {
    const fm = new T.Mesh(fd.geo, fd.mat);
    fm.position.set(fd.x, fd.y, fd.z);
    fm.castShadow = false;
    fm.userData.dynamic = true;
    campfire.add(fm);
    flames.push({ mesh: fm, ph: fd.ph, sp: fd.sp, bx: fd.x, bz: fd.z });
  }

  // Rising campfire embers (crisp circular glow sprites, NOT squares!)
  const EMBER_N = 40;
  const embPos = new Float32Array(EMBER_N * 3);
  const embCol = new Float32Array(EMBER_N * 3);
  const embData = [];
  const rngAmb = makeRng(2468);
  for (let i = 0; i < EMBER_N; i++) {
    embData.push({
      age: rngAmb() * 2.4,
      maxAge: 1.4 + rngAmb() * 1.4,
      ang: rngAmb() * Math.PI * 2,
      rad: 0.1 + rngAmb() * 0.42,
      spd: 1.1 + rngAmb() * 1.2,
    });
  }
  const embGeo = trackGeo(new T.BufferGeometry());
  embGeo.setAttribute('position', new T.BufferAttribute(embPos, 3));
  embGeo.setAttribute('color', new T.BufferAttribute(embCol, 3));
  const embMat = trackMat(new T.PointsMaterial({
    size: 0.16,
    map: tex && tex.sparkSprite ? tex.sparkSprite : null,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: T.NormalBlending,
    depthWrite: false,
  }));
  const emberPts = new T.Points(embGeo, embMat);
  emberPts.frustumCulled = false;
  campfire.add(emberPts);

  // Warm flickering campfire PointLight + compact glare-free glow halo
  const campfireLight = new T.PointLight(0xff8a36, 0.22, 8.5, 2.0);
  campfireLight.position.set(0, 1.15, 0);
  campfire.add(campfireLight);

  const haloSprites = [];
  function addGlowHalo(parent, x, y, z, colorHex, baseScale) {
    if (!tex || !tex.softGlowSprite) return null;
    const sm = trackMat(new T.SpriteMaterial({
      map: tex.softGlowSprite,
      color: colorHex,
      transparent: true,
      opacity: 0.08,
      blending: T.NormalBlending,
      depthWrite: false,
    }));
    const sp = new T.Sprite(sm);
    sp.position.set(x, y, z);
    sp.scale.setScalar(baseScale);
    parent.add(sp);
    const owner = parent === campfire ? 'camp' : parent === root ? 'sanct' : 'bridge';
    haloSprites.push({ sprite: sp, mat: sm, baseScale, ph: haloSprites.length * 1.37, owner });
    return sp;
  }
  addGlowHalo(campfire, 0, 0.85, 0, 0xf08428, 1.15);

  batchStaticGroup(campfire);
  root.add(campfire);
  if (STATIC_COLS) STATIC_COLS.push(campX, campZ, 1.15);

  /* --------------------------------------------------------------------------
   * 5B. WARM GLOW POINT LIGHTS & HALOS ON SANCTUARY LANTERNS
   * -------------------------------------------------------------------------- */
  const lanternLights = [];
  const lanternSpots = [
    [-3.9, -8.2, 1.85, true],
    [3.9, -8.2, 1.85, true],
    [-4.2, -13.5, 1.85, false],
    [4.2, -13.5, 1.85, false],
    [11.8, -16.8, 3.35, true],
  ];
  for (const [lx, lz, lyOff, withLight] of lanternSpots) {
    const ly = groundY(lx, lz) + lyOff;
    addGlowHalo(root, lx, ly, lz, 0xf2b44c, 1.05);
    if (withLight) {
      const pl = new T.PointLight(0xffb858, 0.14, 13, 1.8);
      pl.position.set(lx, ly + 0.1, lz);
      root.add(pl);
      lanternLights.push({ light: pl, ph: lanternLights.length * 1.7 });
    }
  }

  /* --------------------------------------------------------------------------
   * 5C. 3D CURVED RED-TIMBER JAPANESE FOOTBRIDGE (TAIKO-BASHI) OVER LAGOON
   * -------------------------------------------------------------------------- */
  const brCenterX = -2.0;
  const brCenterZ = 60.0;
  const brSpan = 18.0;
  const brWidth = 3.2;
  const brArchH = 2.25;
  const brBaseY = WATER_Y + 0.25;

  const bridge = new T.Group();
  bridge.position.set(brCenterX, brBaseY, brCenterZ);

  const plankSegs = 18;
  const plankGeo = trackGeo(new T.BoxGeometry(brSpan / plankSegs + 0.08, 0.16, brWidth));
  const stringerSegGeo = trackGeo(new T.BoxGeometry(brSpan / plankSegs + 0.16, 0.34, 0.24));
  const railSegGeo = trackGeo(new T.BoxGeometry(brSpan / plankSegs + 0.16, 0.13, 0.13));
  const balusterGeo = trackGeo(new T.BoxGeometry(0.11, 0.92, 0.11));
  const mainPostGeo = trackGeo(new T.CylinderGeometry(0.11, 0.125, 1.25, 8));
  const giboshiGeo = trackGeo(new T.SphereGeometry(0.13, 10, 8));
  const pierStoneGeo = trackGeo(new T.CylinderGeometry(0.32, 0.44, 2.8, 8));

  const archY = (u) => Math.sin(u * Math.PI) * brArchH;
  const archSlope = (u) => (Math.cos(u * Math.PI) * Math.PI * brArchH) / brSpan;

  for (let i = 0; i < plankSegs; i++) {
    const u = (i + 0.5) / plankSegs;
    const x = (u - 0.5) * brSpan;
    const y = archY(u);
    const ang = Math.atan(archSlope(u));

    // Curved timber walkway plank
    const pl = addMesh(plankGeo, M.plank, x, y, 0, bridge, OUT_FINE);
    pl.rotation.z = ang;

    // Twin arched vermilion side stringers + twin handrails
    for (const sz of [-brWidth * 0.48, brWidth * 0.48]) {
      const str = addMesh(stringerSegGeo, M.vermilion, x, y - 0.14, sz, bridge, OUT_FINE);
      str.rotation.z = ang;

      const topR = addMesh(railSegGeo, M.vermilion, x, y + 0.95, sz, bridge, OUT_FINE);
      topR.rotation.z = ang;

      const midR = addMesh(railSegGeo, M.vermilion, x, y + 0.50, sz, bridge);
      midR.rotation.z = ang;
      midR.castShadow = false;
    }
  }

  // Vertical posts, balusters, golden giboshi finials, and water piers
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const x = (u - 0.5) * brSpan;
    const y = archY(u);
    const isMain = i === 0 || i === 2 || i === 4 || i === 6 || i === 8;

    for (const sz of [-brWidth * 0.48, brWidth * 0.48]) {
      if (isMain) {
        addMesh(mainPostGeo, M.vermilion, x, y + 0.54, sz, bridge, OUT_FINE);
        const cap = addMesh(giboshiGeo, M.gold, x, y + 1.24, sz, bridge, OUT_FINE);
        cap.scale.set(0.95, 1.25, 0.95);
        cap.castShadow = false;
      } else {
        const bal = addMesh(balusterGeo, M.vermilion, x, y + 0.46, sz, bridge);
        bal.castShadow = false;
      }
      // Stone-and-timber piers anchored solidly down into lakebed
      if (i === 2 || i === 6) {
        addMesh(pierStoneGeo, M.darkStone, x, y - 1.48, sz * 0.85, bridge, OUT_THIN);
      }
    }
  }

  // Stone abutment steps anchoring both ends of the footbridge onto sandy shore
  const abutGeo = trackGeo(new T.BoxGeometry(2.2, 1.6, brWidth + 0.5));
  const bridgeLanternPostGeo = trackGeo(new T.CylinderGeometry(0.08, 0.10, 2.35, 7));
  const bridgeLanternBulbGeo = trackGeo(new T.SphereGeometry(0.18, 8, 6));
  for (const sx of [-1, 1]) {
    addMesh(abutGeo, M.stone, sx * (brSpan * 0.5 + 0.75), -0.78, 0, bridge, OUT_THIN);
    // Miniature glowing bridge entrance lanterns
    for (const sz of [-brWidth * 0.56, brWidth * 0.56]) {
      const lx = sx * (brSpan * 0.5 + 0.25);
      const post = addMesh(bridgeLanternPostGeo, M.vermilion, lx, 1.15, sz, bridge, OUT_FINE);
      post.castShadow = true;
      const bulb = addMesh(bridgeLanternBulbGeo, M.lanternBulb, lx, 2.38, sz, bridge);
      bulb.scale.set(0.88, 1.22, 0.88);
      bulb.castShadow = false;
      addGlowHalo(bridge, lx, 2.38, sz, 0xffd27a, 1.35);
    }
  }
  batchStaticGroup(bridge);
  root.add(bridge);

  /* --------------------------------------------------------------------------
   * 5D. ANCIENT WEATHERED STONE RUINS IN THE HILLS
   * -------------------------------------------------------------------------- */
  const ruinCrystals = [];
  const ruinX = 52.0, ruinZ = 16.0;
  const ruinY = groundY(ruinX, ruinZ);
  const ruins = new T.Group();
  ruins.position.set(ruinX, ruinY, ruinZ);

  // Mossy stepped circular temple dais
  const dais1 = trackGeo(new T.CylinderGeometry(5.6, 6.2, 0.48, 14));
  const dais2 = trackGeo(new T.CylinderGeometry(4.4, 4.9, 0.34, 14));
  addMesh(dais1, M.darkStone, 0, 0.12, 0, ruins, OUT_THIN);
  addMesh(dais2, M.stone, 0, 0.52, 0, ruins, OUT_THIN);

  const floorRuneGeo = trackGeo(new T.RingGeometry(2.55, 2.92, 32));
  const floorRune = addMesh(floorRuneGeo, M.runeGlow, 0, 0.71, 0, ruins);
  floorRune.rotation.x = -Math.PI / 2;
  floorRune.castShadow = false;

  // 6 Ancient fluted columns in broken semicircle + stone arch lintels
  const colShaftTall = trackGeo(new T.CylinderGeometry(0.36, 0.44, 4.4, 8));
  const colShaftMid = trackGeo(new T.CylinderGeometry(0.38, 0.44, 2.3, 8));
  const colCapGeo = trackGeo(new T.BoxGeometry(1.08, 0.34, 1.08));
  const colBaseGeo = trackGeo(new T.BoxGeometry(1.12, 0.42, 1.12));
  const drumGeo = trackGeo(new T.CylinderGeometry(0.38, 0.40, 1.15, 8));

  const colSpecs = [
    { a: -2.2, tall: true },
    { a: -1.45, tall: true },
    { a: -0.68, tall: true },
    { a: 0.28, tall: false },
    { a: 1.12, tall: true },
    { a: 2.02, tall: false },
  ];
  const colRadius = 4.15;
  for (const cs of colSpecs) {
    const cx = Math.cos(cs.a) * colRadius;
    const cz = Math.sin(cs.a) * colRadius;
    addMesh(colBaseGeo, M.darkStone, cx, 0.88, cz, ruins, OUT_FINE);
    if (cs.tall) {
      addMesh(colShaftTall, M.stone, cx, 3.25, cz, ruins, OUT_THIN);
      addMesh(colCapGeo, M.mossStone, cx, 5.55, cz, ruins, OUT_FINE);
    } else {
      const broken = addMesh(colShaftMid, M.mossStone, cx, 2.15, cz, ruins, OUT_THIN);
      broken.rotation.z = 0.07;
      // Fallen broken column drum resting nearby
      const drum = addMesh(drumGeo, M.stone, cx + Math.cos(cs.a) * 1.45, 0.42, cz + Math.sin(cs.a) * 1.45, ruins, OUT_FINE);
      drum.rotation.set(Math.PI * 0.48, cs.a + 0.5, 0.14);
    }
    if (STATIC_COLS) STATIC_COLS.push(ruinX + cx, ruinZ + cz, 0.68);
  }

  // Stone lintel beams spanning adjacent tall columns
  function addLintel(a1, a2, y) {
    const x1 = Math.cos(a1) * colRadius, z1 = Math.sin(a1) * colRadius;
    const x2 = Math.cos(a2) * colRadius, z2 = Math.sin(a2) * colRadius;
    const len = Math.hypot(x2 - x1, z2 - z1) + 0.85;
    const lg = trackGeo(new T.BoxGeometry(len, 0.58, 0.88));
    const m = addMesh(lg, M.mossStone, (x1 + x2) * 0.5, y, (z1 + z2) * 0.5, ruins, OUT_THIN);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  }
  addLintel(-2.2, -1.45, 5.95);
  addLintel(-1.45, -0.68, 5.95);

  // Levitating cracked Aether obelisk at ruin center
  const monoGroup = new T.Group();
  monoGroup.position.set(0, 2.55, 0);
  monoGroup.userData.dynamic = true;
  const monoGeo = trackGeo(new T.OctahedronGeometry(0.72, 0));
  const mono = addMesh(monoGeo, M.aetherCrystal, 0, 0, 0, monoGroup, OUT_FINE);
  mono.scale.set(0.68, 1.95, 0.68);
  const monoRingGeo = trackGeo(new T.TorusGeometry(1.28, 0.04, 7, 24));
  const monoRing = addMesh(monoRingGeo, M.gold, 0, 0, 0, monoGroup);
  monoRing.castShadow = false;
  ruins.add(monoGroup);
  ruinCrystals.push({ group: monoGroup, ring: monoRing, baseY: 2.55 });
  batchStaticGroup(ruins);
  root.add(ruins);

  // Secondary weathered stone archway on northwest hill overlook (-36, y, -52)
  const archX = -36.0, archZ = -52.0;
  const archBaseY = groundY(archX, archZ);
  const archRuin = new T.Group();
  archRuin.position.set(archX, archBaseY, archZ);
  archRuin.rotation.y = 0.62;

  const archPillarGeo = trackGeo(new T.BoxGeometry(1.15, 4.6, 1.15));
  addMesh(archPillarGeo, M.stone, -2.25, 2.25, 0, archRuin, OUT_THIN);
  addMesh(archPillarGeo, M.mossStone, 2.25, 2.25, 0, archRuin, OUT_THIN);
  // Curved keystone arch stones
  const keyGeo = trackGeo(new T.BoxGeometry(1.18, 0.78, 1.18));
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * Math.PI;
    const kx = -Math.cos(a) * 2.25;
    const ky = 4.55 + Math.sin(a) * 1.95;
    const km = addMesh(keyGeo, i % 2 === 0 ? M.stone : M.mossStone, kx, ky, 0, archRuin, OUT_FINE);
    km.rotation.z = a - Math.PI * 0.5;
  }
  const boulderGeo = trackGeo(sculptStoneGeo(T, 0.85, 1, 8.7, 0.25, 1.2, 0.7, 1.0));
  addMesh(boulderGeo, M.darkStone, -3.4, 0.45, 0.9, archRuin, OUT_FINE);
  addMesh(boulderGeo, M.mossStone, 3.3, 0.42, -0.7, archRuin, OUT_FINE);
  batchStaticGroup(archRuin);
  root.add(archRuin);

  /* --------------------------------------------------------------------------
   * 5E. TRUE 3D SPINNING SAKURA PETALS (InstancedMesh replacing square dots)
   * -------------------------------------------------------------------------- */
  const PETAL_N = 140;
  const petalGeo = (() => {
    // Delicate sculpted 3D curved notched cherry blossom petal (6 verts, 4 tris)
    const pos = new Float32Array([
      0.0, 0.0, 0.0,         // 0: base stem
      -0.068, 0.075, 0.022,  // 1: left belly (cupped forward)
      0.068, 0.075, 0.022,   // 2: right belly
      -0.044, 0.165, -0.012, // 3: left tip lobe
      0.0, 0.135, 0.008,     // 4: central sakura notch
      0.044, 0.165, -0.012,  // 5: right tip lobe
    ]);
    const col = new Float32Array([
      1.0, 0.76, 0.88,
      1.0, 0.86, 0.93,
      1.0, 0.86, 0.93,
      1.0, 0.96, 0.99,
      1.0, 0.92, 0.96,
      1.0, 0.96, 0.99,
    ]);
    const idx = [
      0, 2, 1,
      1, 2, 4,
      1, 4, 3,
      4, 2, 5,
    ];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return trackGeo(g);
  })();

  const petalMat = trackMat(new T.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.92,
  }));
  const petalsMesh = new T.InstancedMesh(petalGeo, petalMat, PETAL_N);
  petalsMesh.frustumCulled = false;
  petalsMesh.castShadow = false;
  petalsMesh.receiveShadow = false;

  const petalRng = makeRng(13579);
  const petals = [];
  const _pm = new T.Matrix4();
  const _pp = new T.Vector3();
  const _pq = new T.Quaternion();
  const _pe = new T.Euler();
  const _ps = new T.Vector3();
  const _pc = new T.Color();

  for (let i = 0; i < PETAL_N; i++) {
    petals.push({
      ox: (petalRng() - 0.5) * 52,
      oy: 0.6 + petalRng() * 14,
      oz: (petalRng() - 0.5) * 52,
      ph: petalRng() * Math.PI * 2,
      sp: 0.65 + petalRng() * 0.85,
      sc: 0.85 + petalRng() * 0.85,
      spinX: (petalRng() - 0.5) * 3.8,
      spinY: (petalRng() - 0.5) * 3.2,
      spinZ: (petalRng() - 0.5) * 3.5,
      tint: petalRng(),
    });
    _pc.setHex([0xffb8d8, 0xffd0e6, 0xffe4f2, 0xffa6cc][i % 4]);
    petalsMesh.setColorAt(i, _pc);
  }
  if (petalsMesh.instanceColor) petalsMesh.instanceColor.needsUpdate = true;
  root.add(petalsMesh);

  /* --------------------------------------------------------------------------
   * 5F. SOARING DISTANT 3D ANIME SKY BIRDS (3 InstancedMeshes instead of 42!)
   * -------------------------------------------------------------------------- */
  const birdBodyGeo = trackGeo(mergeGeosLocal(T, [
    { geo: new T.ConeGeometry(0.11, 0.72, 6), pos: [0, 0, 0.08], rot: [Math.PI * 0.5, 0, 0] },
    { geo: new T.ConeGeometry(0.14, 0.36, 4), pos: [0, 0.01, -0.34], rot: [-Math.PI * 0.5, 0, 0], scale: [1.3, 1, 0.25] },
  ], false));

  // Swept anime crane/swallow wing geometry (pivoted cleanly at x = 0 shoulder!)
  function makeWingGeo(side) {
    const s = side;
    const pos = new Float32Array([
      0.0, 0.0, 0.14,          // 0: root front
      0.0, 0.0, -0.14,         // 1: root back
      s * 0.52, 0.06, 0.10,    // 2: mid front
      s * 0.48, 0.04, -0.12,   // 3: mid back
      s * 1.12, -0.02, -0.10,  // 4: wingtip
    ]);
    const idx = s > 0
      ? [0, 1, 2, 1, 3, 2, 2, 3, 4]
      : [0, 2, 1, 1, 2, 3, 2, 4, 3];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return trackGeo(g);
  }
  const wingRGeo = makeWingGeo(1);
  const wingLGeo = makeWingGeo(-1);
  const birdMat = trackMat(new T.MeshBasicMaterial({ color: 0xf7fbff, side: T.DoubleSide }));

  const BIRD_N = 14;
  const birdsGroup = new T.Group();
  birdsGroup.name = 'skyBirds';
  const birdBodies = new T.InstancedMesh(birdBodyGeo, birdMat, BIRD_N);
  const birdWingsL = new T.InstancedMesh(wingLGeo, birdMat, BIRD_N);
  const birdWingsR = new T.InstancedMesh(wingRGeo, birdMat, BIRD_N);
  birdBodies.frustumCulled = false;
  birdWingsL.frustumCulled = false;
  birdWingsR.frustumCulled = false;
  birdBodies.castShadow = birdWingsL.castShadow = birdWingsR.castShadow = false;
  birdBodies.receiveShadow = birdWingsL.receiveShadow = birdWingsR.receiveShadow = false;
  birdsGroup.add(birdBodies, birdWingsL, birdWingsR);
  root.add(birdsGroup);

  const birds = [];
  const birdRng = makeRng(97531);
  const _bm = new T.Matrix4();
  const _bwm = new T.Matrix4();
  const _bwl = new T.Matrix4();
  const _bp = new T.Vector3();
  const _bq = new T.Quaternion();
  const _be = new T.Euler(0, 0, 0, 'YXZ');
  const _bs = new T.Vector3();
  const _bc = new T.Color();

  for (let i = 0; i < BIRD_N; i++) {
    const sc = 0.85 + birdRng() * 0.65;
    _bc.setHex(0xffffff);
    birdBodies.setColorAt(i, _bc);
    _bc.setHex(i % 3 === 0 ? 0xdbeeff : 0xffffff);
    birdWingsL.setColorAt(i, _bc);
    birdWingsR.setColorAt(i, _bc);

    const flock = i % 3;
    birds.push({
      idx: i,
      sc,
      cx: (flock - 1) * 32 + (birdRng() - 0.5) * 18,
      cz: (flock === 1 ? 24 : -18) + (birdRng() - 0.5) * 20,
      radX: 26 + birdRng() * 44,
      radZ: 22 + birdRng() * 42,
      alt: 24 + birdRng() * 20,
      ang: birdRng() * Math.PI * 2,
      angSpd: (0.14 + birdRng() * 0.14) * (i % 2 === 0 ? 1 : -1),
      flapPh: birdRng() * Math.PI * 2,
      flapFreq: 5.5 + birdRng() * 2.5,
      glidePh: birdRng() * 10,
    });
  }
  if (birdBodies.instanceColor) birdBodies.instanceColor.needsUpdate = true;
  if (birdWingsL.instanceColor) birdWingsL.instanceColor.needsUpdate = true;
  if (birdWingsR.instanceColor) birdWingsR.instanceColor.needsUpdate = true;

  /* --------------------------------------------------------------------------
   * 5G. DREAMY FLOATING GENSHIN ANEMO / AETHER DANDELION & SUNLIT POLLEN MOTES
   *     (Single pooled Points draw call, zero extra DC spikes, zero per-frame GC!)
   * -------------------------------------------------------------------------- */
  const dandelionC = makeCanvas(128, 128);
  const dg = get2d(dandelionC);
  if (dg) {
    const c = 64;
    if (typeof dg.createRadialGradient === 'function') {
      const gr = dg.createRadialGradient(c, c, 0, c, c, c);
      gr.addColorStop(0.0, 'rgba(255,255,252,1.0)');
      gr.addColorStop(0.18, 'rgba(255,250,224,0.92)');
      gr.addColorStop(0.42, 'rgba(246,255,232,0.34)');
      gr.addColorStop(0.76, 'rgba(220,255,245,0.06)');
      gr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      dg.fillStyle = gr;
      dg.fillRect(0, 0, 128, 128);
    }
    // Delicate 4-point Genshin Anemo dandelion-seed star cross
    dg.strokeStyle = 'rgba(255,254,242,0.72)';
    dg.lineWidth = 2.4;
    dg.lineCap = 'round';
    dg.beginPath();
    dg.moveTo(c - 26, c); dg.lineTo(c + 26, c);
    dg.moveTo(c, c - 26); dg.lineTo(c, c + 26);
    dg.stroke();
    dg.strokeStyle = 'rgba(255,252,230,0.38)';
    dg.lineWidth = 1.6;
    dg.beginPath();
    dg.moveTo(c - 14, c - 14); dg.lineTo(c + 14, c + 14);
    dg.moveTo(c - 14, c + 14); dg.lineTo(c + 14, c - 14);
    dg.stroke();
  }
  const dandelionTex = configureTexture(T, dandelionC, { repeat: false, srgb: true, anisotropy: 4 });

  const MOTE_N = 96;
  const motePos = new Float32Array(MOTE_N * 3);
  const moteCol = new Float32Array(MOTE_N * 3);
  const moteData = [];
  const moteRng = makeRng(31415);
  for (let i = 0; i < MOTE_N; i++) {
    moteData.push({
      ox: (moteRng() - 0.5) * 68,
      oy: 0.7 + moteRng() * 12.5,
      oz: (moteRng() - 0.5) * 68,
      ph: moteRng() * Math.PI * 2,
      driftSpd: 0.35 + moteRng() * 0.65,
      bobFreq: 0.9 + moteRng() * 1.4,
      twinkleFreq: 1.8 + moteRng() * 2.4,
      warmth: moteRng(),
    });
  }
  const moteGeo = trackGeo(new T.BufferGeometry());
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new T.BufferAttribute(moteCol, 3));
  const moteMat = trackMat(new T.PointsMaterial({
    size: 0.42,
    sizeAttenuation: true,
    map: dandelionTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }));
  const anemoMotes = new T.Points(moteGeo, moteMat);
  anemoMotes.frustumCulled = false;
  anemoMotes.renderOrder = 2;
  root.add(anemoMotes);

  scene.add(root);

  /* --------------------------------------------------------------------------
   * PER-FRAME ANIMATION LOOP (6-Biome Adaptive Particles, Distance Culling, 0 Alloc)
   * -------------------------------------------------------------------------- */
  // Pre-allocated 6-biome ambient particle palettes (zero per-frame allocations!)
  const BIOME_MOTE_PALETTES = [
    [0xffc4de, 0xffd9eb, 0xfff0f7, 0xffb4d4], // 0: Sakura Meadows — soft Narukami cherry petals
    [0xa478ff, 0x6ef0ff, 0xc89cff, 0x58e4c8], // 1: Shadow Forest — Chinju violet-cyan spirit spores
    [0x78f6ff, 0xd8fcff, 0x42d8f5, 0xfff8d6], // 2: Azure Lagoon — sparkling cyan sea-mist motes
    [0xffe68a, 0xf2f8ff, 0xffd258, 0xd4ecff], // 3: Starstone Peaks — golden starlight & snow flakes
    [0xff4e1c, 0xff8e28, 0xffd046, 0xe82818], // 4: Obsidian Caldera — rising glowing volcanic embers
    [0xd860ff, 0xff4888, 0x8c5cff, 0x76e8ff], // 5: Abyssal Citadel — crimson-violet abyssal motes
  ];
  const LANDMARK_CULL_SQ = 220 * 220;
  let lastZone = -1;
  let ambientFxAccum = 1; // force frame-0 initial update
  let wasVillageNear = true;

  function update(dt, t, playerPos, nightFactor, zoneIdx) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    const safeT = Number.isFinite(t) ? t : 0;
    if (_terrainTimeUniform) _terrainTimeUniform.value = safeT;
    const nf = clamp(Number.isFinite(nightFactor) ? nightFactor : 0, 0, 1);
    const zIdx = clamp(Number.isFinite(zoneIdx) ? Math.floor(zoneIdx) : 0, 0, 5);
    const px = playerPos && Number.isFinite(playerPos.x) ? playerPos.x : 0;
    const pz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z : 0;

    // 0. Distance-cull Sakura-area landmarks when exploring outer biomes (0 draw calls when far!)
    const campVis = (px - campX) * (px - campX) + (pz - campZ) * (pz - campZ) <= LANDMARK_CULL_SQ;
    campfire.visible = campVis;
    bridge.visible = (px - brCenterX) * (px - brCenterX) + (pz - brCenterZ) * (pz - brCenterZ) <= LANDMARK_CULL_SQ;
    const ruinsVis = (px - ruinX) * (px - ruinX) + (pz - ruinZ) * (pz - ruinZ) <= LANDMARK_CULL_SQ;
    ruins.visible = ruinsVis;
    archRuin.visible = (px - archX) * (px - archX) + (pz - archZ) * (pz - archZ) <= LANDMARK_CULL_SQ;

    // 1. Campfire flickering flames, warm light & rising circular embers (skip if culled)
    if (campVis) {
      uCampTime.value = safeT;
      const flicker = 0.88 + 0.12 * Math.sin(safeT * 13.7) * Math.cos(safeT * 8.3) + 0.06 * Math.sin(safeT * 23.1);
      campfireLight.intensity = (0.48 + nf * 2.2) * flicker;
      campfireLight.distance = 8.5 + nf * 6.5;

      for (let i = 0; i < flames.length; i++) {
        const fl = flames[i];
        const f1 = Math.sin(safeT * fl.sp + fl.ph);
        const f2 = Math.cos(safeT * (fl.sp * 0.73) - fl.ph * 1.4);
        fl.mesh.scale.set(
          0.88 + f2 * 0.16,
          0.86 + Math.abs(f1) * 0.34,
          0.88 - f2 * 0.14
        );
        fl.mesh.rotation.z = f1 * 0.16;
        fl.mesh.rotation.x = f2 * 0.14;
        fl.mesh.position.x = fl.bx + f1 * 0.035;
        fl.mesh.position.z = fl.bz + f2 * 0.035;
      }

      for (let i = 0; i < EMBER_N; i++) {
        const e = embData[i];
        e.age += safeDt;
        if (e.age >= e.maxAge) {
          e.age = 0;
          e.ang = (i * 1.618 + safeT * 2.1) % (Math.PI * 2);
        }
        const u = e.age / e.maxAge;
        const swirl = e.ang + u * 3.4;
        const rad = e.rad * (1 + u * 0.9);
        const k = i * 3;
        embPos[k] = Math.cos(swirl) * rad;
        embPos[k + 1] = 0.25 + u * e.spd * 2.1;
        embPos[k + 2] = Math.sin(swirl) * rad;
        const bright = Math.sin(u * Math.PI) * (0.72 + nf * 0.28);
        embCol[k] = 0.92 * bright;
        embCol[k + 1] = lerp(0.54, 0.20, u) * bright;
        embCol[k + 2] = lerp(0.14, 0.02, u) * bright;
      }
      embGeo.attributes.position.needsUpdate = true;
      embGeo.attributes.color.needsUpdate = true;
    }

    // 2. Sanctuary lantern warm lights & soft halo sprites (explicitly cull sprites when far!)
    const sanctNear = px * px + pz * pz <= LANDMARK_CULL_SQ;
    for (let i = 0; i < lanternLights.length; i++) {
      const ll = lanternLights[i];
      ll.light.visible = sanctNear;
      if (sanctNear) {
        const sway = 0.94 + 0.06 * Math.sin(safeT * 4.5 + ll.ph);
        ll.light.intensity = (0.12 + nf * 2.6) * sway;
      }
    }
    for (let i = 0; i < haloSprites.length; i++) {
      const hs = haloSprites[i];
      const vis = hs.owner === 'camp' ? campVis : hs.owner === 'bridge' ? bridge.visible : sanctNear;
      hs.sprite.visible = vis;
      if (vis) {
        const pulse = 0.92 + 0.08 * Math.sin(safeT * 3.8 + hs.ph);
        hs.mat.opacity = (0.06 + nf * 0.36) * pulse;
        hs.sprite.scale.setScalar(hs.baseScale * (0.85 + nf * 0.35) * pulse);
      }
    }

    // 3. Ancient ruin levitating Aether monolith
    if (ruinsVis) {
      for (let i = 0; i < ruinCrystals.length; i++) {
        const rc = ruinCrystals[i];
        rc.group.position.y = rc.baseY + Math.sin(safeT * 1.9) * 0.28;
        rc.group.rotation.y = safeT * 0.65;
        rc.ring.rotation.x = safeT * 0.85;
        rc.ring.rotation.z = Math.sin(safeT * 0.6) * 0.5;
      }
    }

    // Skip petal, bird & dandelion-mote matrix rebuilds completely when >220m away from Sakura Village
    // (0 CPU matrix work & 0 GPU buffer uploads in Aether Metropolis or outer boss arenas!).
    if (!sanctNear) {
      if (wasVillageNear || petalsMesh.count !== 0 || birdsGroup.visible || anemoMotes.visible) {
        petalsMesh.count = 0;
        petalsMesh.visible = false;
        birdsGroup.visible = false;
        anemoMotes.visible = false;
        wasVillageNear = false;
      }
      return;
    }

    const zoneChanged = zIdx !== lastZone;
    lastZone = zIdx;
    const enteredVillage = !wasVillageNear;
    wasVillageNear = true;
    petalsMesh.count = PETAL_N;
    anemoMotes.visible = true;

    // Throttle village ambient petal/bird/mote GPU buffer uploads to ~30 Hz for smooth motion at half CPU/GPU cost
    ambientFxAccum += safeDt;
    if (!enteredVillage && !zoneChanged && ambientFxAccum < 0.033) {
      birdsGroup.visible = zIdx < 4;
      return;
    }
    const stepDt = Math.min(ambientFxAccum, 0.08);
    ambientFxAccum = 0;

    // 4. Adaptive 6-Biome 3D Ambient Particles (InstancedMesh, ZERO per-frame allocations!)
    const pal = BIOME_MOTE_PALETTES[zIdx];

    for (let i = 0; i < PETAL_N; i++) {
      const p = petals[i];
      if (zIdx === 0) {
        // Biome 0: Sakura Meadows — fluttering pink sakura petals drifting down
        p.oy -= stepDt * (0.75 + p.sp * 0.42);
        p.ox += (0.55 + Math.sin(safeT * 1.3 + p.ph) * 0.95) * stepDt;
        p.oz += Math.cos(safeT * 1.05 + p.ph) * 0.72 * stepDt;
        if (p.oy < 0.25) {
          p.oy = 11.5 + (i % 6) * 0.9;
          p.ox = ((i * 7.13 + safeT * 3.1) % 52) - 26;
          p.oz = ((i * 11.41 - safeT * 2.3) % 52) - 26;
        }
      } else if (zIdx === 1) {
        // Biome 1: Shadow Forest — ethereal violet-cyan forest spores drifting upward
        p.oy += (0.28 + Math.sin(safeT * 1.7 + p.ph) * 0.55) * stepDt;
        p.ox += Math.cos(safeT * 0.85 + p.ph) * 0.68 * stepDt;
        p.oz += Math.sin(safeT * 0.75 - p.ph) * 0.55 * stepDt;
        if (p.oy > 12.0 || p.oy < 0.6) p.oy = 0.8 + (i % 9) * 0.6;
      } else if (zIdx === 2) {
        // Biome 2: Azure Lagoon — sparkling cyan sea-mist motes & coastal spray glints
        p.oy += Math.sin(safeT * 1.45 + p.ph) * 0.48 * stepDt;
        p.ox += (0.85 + Math.cos(safeT * 1.15 + p.ph) * 0.65) * stepDt;
        p.oz += (0.35 + Math.sin(safeT * 0.95 + p.ph) * 0.58) * stepDt;
        if (p.oy < 0.45 || p.oy > 9.5) p.oy = 0.7 + (i % 8) * 0.85;
      } else if (zIdx === 3) {
        // Biome 3: Starstone Peaks — golden starlight & alpine snow flakes sweeping in wind
        p.oy -= stepDt * (0.62 + p.sp * 0.38);
        p.ox += (0.95 + Math.sin(safeT * 1.6 + p.ph) * 1.25) * stepDt;
        p.oz += Math.cos(safeT * 1.25 + p.ph) * 0.95 * stepDt;
        if (p.oy < 0.3) p.oy = 12.2 + (i % 5) * 0.9;
      } else if (zIdx === 4) {
        // Biome 4: Obsidian Volcanic Caldera — brisk rising glowing embers & ash sparks!
        p.oy += stepDt * (1.85 + p.sp * 1.45);
        p.ox += Math.sin(safeT * 2.6 + p.ph) * 1.35 * stepDt;
        p.oz += Math.cos(safeT * 2.2 - p.ph) * 1.15 * stepDt;
        if (p.oy > 14.5) {
          p.oy = 0.35 + (i % 4) * 0.45;
          p.ox = ((i * 9.31 + safeT * 4.7) % 52) - 26;
          p.oz = ((i * 13.17 - safeT * 3.9) % 52) - 26;
        }
      } else {
        // Biome 5: Abyssal Celestial Citadel — slow spiraling crimson-violet arcane motes
        p.oy += stepDt * (0.65 + p.sp * 0.55);
        p.ox += Math.cos(safeT * 1.35 + p.ph * 1.7) * 1.15 * stepDt;
        p.oz += Math.sin(safeT * 1.35 + p.ph * 1.7) * 1.15 * stepDt;
        if (p.oy > 14.0) p.oy = 0.6 + (i % 6) * 0.55;
      }

      if (p.ox > 26) p.ox -= 52;
      else if (p.ox < -26) p.ox += 52;
      if (p.oz > 26) p.oz -= 52;
      else if (p.oz < -26) p.oz += 52;

      const wx = px + p.ox;
      const wz = pz + p.oz;
      const wy = groundY(wx, wz) + p.oy;

      _pp.set(wx, wy, wz);
      if (zIdx === 0) {
        _pe.set(
          safeT * p.spinX + p.ph,
          safeT * p.spinY + p.ph * 0.7,
          safeT * p.spinZ + Math.sin(safeT * 2.2 + p.ph) * 0.8
        );
        _ps.set(p.sc, p.sc, p.sc);
      } else if (zIdx === 4) {
        // Stretching glowing embers rising quickly
        _pe.set(safeT * 3.2 + p.ph, safeT * 2.8 + p.ph, 0);
        const emberPulse = 0.72 + 0.38 * Math.sin(safeT * 7.2 + p.ph);
        _ps.set(p.sc * 0.62 * emberPulse, p.sc * 1.05 * emberPulse, p.sc * 0.62 * emberPulse);
      } else {
        _pe.set(safeT * 1.45 + p.ph, safeT * 1.95 + p.ph, safeT * 0.8);
        const pulse = 0.65 + 0.35 * Math.sin(safeT * 3.8 + p.ph);
        const sMul = zIdx === 5 ? 0.92 : zIdx === 2 ? 0.74 : 0.78;
        _ps.setScalar(p.sc * sMul * pulse);
      }
      _pq.setFromEuler(_pe);
      _pm.compose(_pp, _pq, _ps);
      petalsMesh.setMatrixAt(i, _pm);

      if (zoneChanged) {
        _pc.setHex(pal[i & 3]);
        petalsMesh.setColorAt(i, _pc);
      }
    }
    petalsMesh.instanceMatrix.needsUpdate = true;
    if (zoneChanged && petalsMesh.instanceColor) {
      petalsMesh.instanceColor.needsUpdate = true;
    }

    // 5. Soaring distant 3D Anime Sky Birds (3 instanced draw calls in Biomes 0-3, 0 in Volcano/Abyss!)
    const showBirds = zIdx < 4;
    birdsGroup.visible = showBirds;
    if (showBirds) {
      const birdTint = lerp(1.0, 0.55, nf);
      birdMat.color.setRGB(0.97 * birdTint, 0.98 * birdTint, 1.0 * birdTint);

      for (let i = 0; i < BIRD_N; i++) {
        const b = birds[i];
        b.ang += b.angSpd * stepDt;
        const bx = px * 0.35 + b.cx + Math.cos(b.ang) * b.radX;
        const bz = pz * 0.35 + b.cz + Math.sin(b.ang) * b.radZ;
        const by = b.alt + Math.sin(safeT * 0.65 + b.glidePh) * 3.2;

        // Tangent direction for smooth heading & graceful bank angle
        const vx = -Math.sin(b.ang) * b.radX * b.angSpd;
        const vz = Math.cos(b.ang) * b.radZ * b.angSpd;
        _bp.set(bx, by, bz);
        _be.set(
          Math.cos(safeT * 0.65 + b.glidePh) * 0.06,
          Math.atan2(vx, vz),
          (b.angSpd > 0 ? -0.26 : 0.26) + Math.sin(safeT * 0.9 + b.glidePh) * 0.08
        );
        _bq.setFromEuler(_be);
        _bs.setScalar(b.sc);
        _bm.compose(_bp, _bq, _bs);
        birdBodies.setMatrixAt(i, _bm);

        // Alternate between crisp wingbeat flaps and serene gliding soars
        const glideCycle = Math.sin(safeT * 0.55 + b.glidePh);
        const flapAmp = glideCycle > 0.15 ? 0.68 : 0.08;
        const flap = Math.sin(safeT * b.flapFreq + b.flapPh) * flapAmp + (glideCycle <= 0.15 ? 0.12 : 0);

        _bwl.makeRotationZ(-flap);
        _bwm.multiplyMatrices(_bm, _bwl);
        birdWingsL.setMatrixAt(i, _bwm);

        _bwl.makeRotationZ(flap);
        _bwm.multiplyMatrices(_bm, _bwl);
        birdWingsR.setMatrixAt(i, _bwm);
      }
      birdBodies.instanceMatrix.needsUpdate = true;
      birdWingsL.instanceMatrix.needsUpdate = true;
      birdWingsR.instanceMatrix.needsUpdate = true;
    }

    // 6. Dreamy Floating Genshin Anemo/Aether Dandelion & Sunlit Pollen Motes (pooled, 0 GC!)
    for (let i = 0; i < MOTE_N; i++) {
      const m = moteData[i];
      // Gentle Mondstadt Anemo breeze sweeping diagonally across village & meadows
      m.ox += (0.52 * m.driftSpd + Math.sin(safeT * 0.65 + m.ph) * 0.42) * stepDt;
      m.oz += (0.28 * m.driftSpd + Math.cos(safeT * 0.55 - m.ph) * 0.36) * stepDt;
      m.oy += (0.14 * m.driftSpd + Math.sin(safeT * m.bobFreq + m.ph) * 0.24) * stepDt;

      if (m.ox > 34) m.ox -= 68;
      else if (m.ox < -34) m.ox += 68;
      if (m.oz > 34) m.oz -= 68;
      else if (m.oz < -34) m.oz += 68;
      if (m.oy > 13.8) m.oy = 0.7 + (i % 7) * 0.45;
      else if (m.oy < 0.5) m.oy = 1.2 + (i % 5) * 0.5;

      const wx = px + m.ox;
      const wz = pz + m.oz;
      const wy = groundY(wx, wz) + m.oy;
      const k = i * 3;
      motePos[k] = wx;
      motePos[k + 1] = wy;
      motePos[k + 2] = wz;

      // Soft pulsing golden-white Anemo dandelion / sunlit pollen glow (shifts to warm fireflies at night!)
      const tw = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(safeT * m.twinkleFreq + m.ph));
      const hFade = clamp(Math.sin(clamp((m.oy - 0.5) / 13.0, 0, 1) * Math.PI) * 1.45, 0.2, 1.0);
      const b = tw * hFade * (0.68 + nf * 0.22);

      let cr = 0.96, cg = 0.93, cb = 0.76; // Warm golden-white sunlit dandelion pollen
      if (zIdx === 0) {
        if (nf > 0.35) {
          // Nighttime Mondstadt golden-chartreuse firefly glow
          cr = lerp(0.96, 0.92, nf);
          cg = lerp(0.93, 0.98, nf);
          cb = lerp(0.76, 0.48, nf);
        } else if (m.warmth > 0.74) {
          // Luminous pale Aether-Anemo mint-white dandelion seed
          cr = 0.80; cg = 0.98; cb = 0.92;
        }
      } else if (zIdx === 1) {
        cr = 0.74; cg = 0.86; cb = 1.0;
      } else if (zIdx === 2) {
        cr = 0.76; cg = 0.98; cb = 0.98;
      } else if (zIdx === 3) {
        cr = 1.0; cg = 0.94; cb = 0.74;
      } else if (zIdx === 4) {
        cr = 1.0; cg = 0.62; cb = 0.26;
      } else {
        cr = 0.84; cg = 0.72; cb = 1.0;
      }
      moteCol[k] = clamp(cr * b, 0, 1);
      moteCol[k + 1] = clamp(cg * b, 0, 1);
      moteCol[k + 2] = clamp(cb * b, 0, 1);
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteGeo.attributes.color.needsUpdate = true;
  }

  function dispose() {
    scene.remove(root);
    petalsMesh.dispose();
    birdBodies.dispose();
    birdWingsL.dispose();
    birdWingsR.dispose();
    dandelionTex.dispose();
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
  }

  // Populate initial frame-0 transforms for petals, embers, soaring birds & Anemo motes
  update(0.016, 0, { x: 0, y: 1.5, z: 0 }, 0, 0);

  return {
    root,
    campfire,
    campfireLight,
    lanternLights,
    bridge,
    ruins,
    petalsMesh,
    anemoMotes,
    birds,
    update,
    dispose,
  };
}
