// Cinematic Anime Boss Skill VFX Engine for Aether Hunters
// Owns: 6 procedural 512x512 anime VFX textures (Canvas2D + headless DataTexture fallback),
//       5 pre-allocated pooled cinematic accent FX layers (chargePool, phantomPool, impactPool,
//       slashLinePool, swordWavePool), separate THREE.Group ('RaidBossSkillVFX'),
//       Wave-15 restrained bloom-safe color clamping, zero per-frame GC allocations,
//       zero PointLights, zero NaN, 0 draw calls when idle, clean full disposal.

const TAU = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sq = (x) => x * x;
const cube = (x) => x * x * x;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

function seededRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ===== GEOMETRY SANITIZATION ===== */
function sanitizeGeometry(THREE, geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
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
      const nx = nor.getX(i);
      const ny = nor.getY(i);
      const nz = nor.getZ(i);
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
      const u = uv.getX(i);
      const v = uv.getY(i);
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

/* ===== PROCEDURAL TEXTURE SUITE (512x512 CANVAS2D + HEADLESS DATATEXTURE FALLBACK) ===== */
function makeCanvas2D(size) {
  if (typeof document !== 'undefined' && document.createElement) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) return { canvas, g };
  }
  return null;
}

function finalizeVfxTexture(THREE, tex, wrapRepeat, maxAniso) {
  const wrap = wrapRepeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (maxAniso > 1) tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeFallbackDataTex(THREE, size, evalPixel, wrapRepeat, maxAniso) {
  const data = new Uint8Array(size * size * 4);
  const out = [0, 0, 0, 0];
  const inv = 1 / (size - 1);
  for (let y = 0; y < size; y++) {
    const v = y * inv;
    for (let x = 0; x < size; x++) {
      const u = x * inv;
      out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
      evalPixel(u, v, out);
      const idx = (y * size + x) * 4;
      data[idx] = clamp(Math.round(out[0]), 0, 255);
      data[idx + 1] = clamp(Math.round(out[1]), 0, 255);
      data[idx + 2] = clamp(Math.round(out[2]), 0, 255);
      data[idx + 3] = clamp(Math.round(out[3]), 0, 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  return finalizeVfxTexture(THREE, tex, wrapRepeat, maxAniso);
}

/* 1. magicCircleTex: High-res 8-point anime arcane summoning circle */
function createMagicCircleTexture(THREE, maxAniso) {
  const c2d = makeCanvas2D(512);
  if (!c2d) {
    return makeFallbackDataTex(THREE, 64, (u, v, out) => {
      const dx = u * 2 - 1;
      const dy = v * 2 - 1;
      const r = Math.hypot(dx, dy);
      if (r >= 0.98) return;
      const ang = Math.atan2(dy, dx);
      const outer = Math.exp(-sq((r - 0.90) / 0.042));
      const mid = Math.exp(-sq((r - 0.72) / 0.036));
      const inner = Math.exp(-sq((r - 0.44) / 0.032));
      const star = Math.exp(-sq((r - (0.58 + 0.16 * Math.cos(ang * 8))) / 0.045)) * 0.85;
      const spokes = (0.5 + 0.5 * Math.cos(ang * 8)) * smoothstep(0.18, 0.32, r) * (1 - smoothstep(0.86, 0.96, r)) * 0.28;
      const edgeFade = 1 - smoothstep(0.88, 0.98, r);
      const lum = clamp((outer + mid * 0.88 + inner * 0.78 + star + spokes) * edgeFade, 0, 1);
      const core = clamp(outer * 0.5 + star * 0.5, 0, 1);
      out[0] = (0.86 + 0.14 * core) * 255;
      out[1] = (0.90 + 0.10 * core) * 255;
      out[2] = 255;
      out[3] = lum * 255;
    }, false, maxAniso);
  }

  const { canvas, g } = c2d;
  const cx = 256;
  const cy = 256;
  g.clearRect(0, 0, 512, 512);

  // Subtle ambient radial sigil aura (strictly 0 before canvas edge)
  const aura = g.createRadialGradient(cx, cy, 18, cx, cy, 248);
  aura.addColorStop(0.0, 'rgba(255,255,255,0.22)');
  aura.addColorStop(0.24, 'rgba(240,246,255,0.06)');
  aura.addColorStop(0.68, 'rgba(235,244,255,0.16)');
  aura.addColorStop(0.88, 'rgba(255,255,255,0.26)');
  aura.addColorStop(0.96, 'rgba(220,235,255,0.04)');
  aura.addColorStop(1.0, 'rgba(220,235,255,0.0)');
  g.fillStyle = aura;
  g.beginPath();
  g.arc(cx, cy, 248, 0, TAU);
  g.fill();

  const strokeGlow = (drawFn, width, color, blurColor, blurWidth) => {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (blurWidth > 0) {
      g.strokeStyle = blurColor;
      g.lineWidth = blurWidth;
      drawFn();
    }
    g.strokeStyle = color;
    g.lineWidth = width;
    drawFn();
    g.restore();
  };

  // Dashed glowing outer perimeter (32 crisp anime arc segments + corner beads)
  strokeGlow(() => {
    for (let i = 0; i < 32; i++) {
      const a0 = (i / 32) * TAU + 0.032;
      const a1 = ((i + 1) / 32) * TAU - 0.048;
      g.beginPath();
      g.arc(cx, cy, 236, a0, a1);
      g.stroke();
    }
  }, 3.2, 'rgba(255,255,255,0.96)', 'rgba(225,240,255,0.34)', 8.5);

  // Concentric engraved sigil rings
  const ringSpecs = [
    { r: 224, w: 2.6, a: 0.92, glow: 7.0 },
    { r: 190, w: 2.8, a: 0.94, glow: 7.5 },
    { r: 181, w: 1.4, a: 0.65, glow: 3.5 },
    { r: 122, w: 2.4, a: 0.88, glow: 6.0 },
    { r: 113, w: 1.2, a: 0.56, glow: 0 },
    { r: 64,  w: 2.2, a: 0.86, glow: 5.5 }
  ];
  for (let i = 0; i < ringSpecs.length; i++) {
    const rs = ringSpecs[i];
    strokeGlow(() => {
      g.beginPath();
      g.arc(cx, cy, rs.r, 0, TAU);
      g.stroke();
    }, rs.w, `rgba(255,255,255,${rs.a})`, 'rgba(225,240,255,0.28)', rs.glow);
  }

  // 48 fine compass ticks & 24 stylized arcane rune glyphs between r=190..224
  g.save();
  g.strokeStyle = 'rgba(245,250,255,0.75)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const isMajor = (i % 6) === 0;
    const r0 = isMajor ? 182 : 187;
    const r1 = isMajor ? 228 : 194;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.stroke();
  }
  g.restore();

  // Crisp deterministic angular rune glyphs along the outer rune channel
  g.save();
  g.strokeStyle = 'rgba(255,255,255,0.88)';
  g.lineWidth = 2.0;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    g.save();
    g.translate(cx + Math.cos(a) * 207, cy + Math.sin(a) * 207);
    g.rotate(a + HALF_PI);
    const kind = i % 6;
    g.beginPath();
    if (kind === 0) {
      g.moveTo(-6, -8); g.lineTo(0, 8); g.lineTo(6, -8);
      g.moveTo(-5, 0); g.lineTo(5, 0);
    } else if (kind === 1) {
      g.moveTo(0, -9); g.lineTo(0, 9);
      g.moveTo(-6, -4); g.lineTo(6, 4);
      g.moveTo(-5, 5); g.lineTo(5, -5);
    } else if (kind === 2) {
      g.moveTo(-6, -7); g.lineTo(6, -7); g.lineTo(-5, 7); g.lineTo(6, 7);
    } else if (kind === 3) {
      g.moveTo(0, -9); g.lineTo(6, 0); g.lineTo(0, 9); g.lineTo(-6, 0); g.closePath();
      g.moveTo(0, -4); g.lineTo(0, 4);
    } else if (kind === 4) {
      g.moveTo(-6, 7); g.lineTo(-6, -7); g.lineTo(6, -2); g.lineTo(-6, 3);
      g.moveTo(2, 2); g.lineTo(6, 8);
    } else {
      g.moveTo(-6, -6); g.lineTo(0, -9); g.lineTo(6, -6);
      g.moveTo(0, -9); g.lineTo(0, 9);
      g.moveTo(-5, 4); g.lineTo(5, 4);
    }
    g.stroke();
    g.restore();
  }
  g.restore();

  // 8-point anime octagram star lattice (two nested rotated squares)
  const drawSquareStar = (radius, rotOffset, width, alpha, glow) => {
    strokeGlow(() => {
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = rotOffset + i * HALF_PI;
        const px = cx + Math.cos(a) * radius;
        const py = cy + Math.sin(a) * radius;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
    }, width, `rgba(255,255,255,${alpha})`, 'rgba(220,238,255,0.32)', glow);
  };
  drawSquareStar(188, 0, 3.0, 0.96, 8.0);
  drawSquareStar(188, Math.PI * 0.25, 3.0, 0.96, 8.0);
  drawSquareStar(176, 0, 1.3, 0.62, 0);
  drawSquareStar(176, Math.PI * 0.25, 1.3, 0.62, 0);

  // Inner 8-point star + radial needle rays
  strokeGlow(() => {
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const rr = (i % 2 === 0) ? 120 : 66;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
  }, 2.0, 'rgba(255,255,255,0.88)', 'rgba(220,240,255,0.28)', 5.0);

  // 8 cardinal vertex diamond seals + radial spikes
  g.save();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    g.strokeStyle = 'rgba(245,252,255,0.72)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(cx + ca * 64, cy + sa * 64);
    g.lineTo(cx + ca * 238, cy + sa * 238);
    g.stroke();

    // Diamond node at r=188
    g.save();
    g.translate(cx + ca * 188, cy + sa * 188);
    g.rotate(a);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath();
    g.moveTo(10, 0); g.lineTo(0, 6); g.lineTo(-10, 0); g.lineTo(0, -6);
    g.closePath();
    g.fill();
    g.restore();

    // Outer beacon pip at r=236
    g.fillStyle = 'rgba(255,255,255,0.94)';
    g.beginPath();
    g.arc(cx + ca * 236, cy + sa * 236, 3.6, 0, TAU);
    g.fill();
  }
  g.restore();

  // Inner core compass star (compact so center never washes out)
  g.save();
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rr = (i % 2 === 0) ? 34 : 11;
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.restore();

  // Strict radial edge fade mask so zero square artifacts appear
  g.save();
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(cx, cy, 212, cx, cy, 250);
  mask.addColorStop(0.0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.75, 'rgba(255,255,255,0.92)');
  mask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 512, 512);
  g.restore();

  return finalizeVfxTexture(THREE, new THREE.CanvasTexture(canvas), false, maxAniso);
}

/* 2. slashArcTex: ufotable-style sweeping crescent blade energy wave */
function createSlashArcTexture(THREE, maxAniso) {
  const c2d = makeCanvas2D(512);
  if (!c2d) {
    return makeFallbackDataTex(THREE, 64, (u, v, out) => {
      const tipTaper = Math.sin(clamp(u, 0, 1) * Math.PI);
      const arcCenter = 0.56 - 0.24 * sq(u * 2 - 1);
      const dy = v - arcCenter;
      const leading = Math.exp(-sq((dy + 0.04) / (0.042 * tipTaper + 0.008)));
      const flame = Math.exp(-sq((dy - 0.05) / (0.145 * tipTaper + 0.012))) * (0.65 + 0.35 * Math.sin(u * 28 + v * 14));
      const wake = Math.exp(-sq((dy - 0.14) / (0.18 * tipTaper + 0.015))) * 0.42;
      const border = smoothstep(0.02, 0.12, u) * (1 - smoothstep(0.88, 0.98, u))
        * smoothstep(0.04, 0.14, v) * (1 - smoothstep(0.86, 0.96, v));
      const alpha = clamp((leading + flame * 0.8 + wake) * tipTaper * border, 0, 1);
      const hot = clamp(leading * 1.15, 0, 1);
      out[0] = (0.82 + 0.18 * hot) * 255;
      out[1] = (0.78 + 0.21 * hot) * 255;
      out[2] = (0.72 + 0.24 * hot) * 255;
      out[3] = alpha * 255;
    }, false, maxAniso);
  }

  const { canvas, g } = c2d;
  const rng = seededRng(20260719);
  g.clearRect(0, 0, 512, 512);

  // Sweeping crescent spine helper: bows cleanly upward near top-center, razor-tapered at tips
  const spineY = (u) => {
    const s = u * 2 - 1; // -1..1
    return 152 + 122 * sq(s);
  };
  const widthAt = (u) => {
    const s = Math.sin(clamp(u, 0, 1) * Math.PI);
    return s * (0.45 + 0.55 * s);
  };

  // Pass 1: Feathered ink-aura trailing wake (deep painterly brushstroke envelope behind blade)
  g.save();
  g.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const u = 0.03 + (i / steps) * 0.94;
    const x = u * 512;
    const y = spineY(u) - 10 * widthAt(u);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = 0.03 + (i / steps) * 0.94;
    const x = u * 512;
    const jag = Math.sin(u * 29.0) * 14 + Math.sin(u * 53.0 + 1.2) * 8;
    const y = spineY(u) + (152 + jag) * widthAt(u);
    g.lineTo(x, y);
  }
  g.closePath();
  const wakeGrad = g.createLinearGradient(0, 128, 0, 380);
  wakeGrad.addColorStop(0.0, 'rgba(255,250,236,0.92)');
  wakeGrad.addColorStop(0.28, 'rgba(232,238,255,0.68)');
  wakeGrad.addColorStop(0.62, 'rgba(175,186,214,0.34)');
  wakeGrad.addColorStop(0.86, 'rgba(95,104,132,0.14)');
  wakeGrad.addColorStop(1.0, 'rgba(40,44,64,0.0)');
  g.fillStyle = wakeGrad;
  g.fill();
  g.restore();

  // Pass 2: Painted dry-brush ink-aura carve-outs (creates ufotable flame-tongue negative space)
  g.save();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 16; i++) {
    const u0 = 0.12 + rng() * 0.62;
    const span = 0.09 + rng() * 0.18;
    const offY = 44 + rng() * 98;
    const thick = 5 + rng() * 14;
    g.strokeStyle = `rgba(0,0,0,${0.26 + rng() * 0.36})`;
    g.lineWidth = thick;
    g.lineCap = 'round';
    g.beginPath();
    for (let s = 0; s <= 12; s++) {
      const u = clamp(u0 + (s / 12) * span, 0.05, 0.95);
      const x = u * 512;
      const y = spineY(u) + offY * widthAt(u) + Math.sin(s * 0.8 + i) * 7;
      if (s === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();

  // Pass 3: Rich mid-tone plasma flame arcs & sweeping speed-ribbon streaks
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const u0 = 0.04 + rng() * 0.34;
    const u1 = clamp(u0 + 0.34 + rng() * 0.56, 0.16, 0.96);
    const layerOff = 8 + (i / 20) * 108;
    const alpha = clamp(0.86 - (i / 20) * 0.52, 0.24, 0.88);
    const w = 2.4 + (1 - i / 20) * 11.5;
    g.strokeStyle = i < 7
      ? `rgba(255,248,228,${alpha})`
      : `rgba(224,234,255,${alpha})`;
    g.lineWidth = w;
    g.beginPath();
    for (let s = 0; s <= 24; s++) {
      const f = s / 24;
      const u = lerp(u0, u1, f);
      const wFactor = widthAt(u);
      const wave = Math.sin(f * Math.PI * 3 + i * 1.7) * (4 + layerOff * 0.08);
      const x = u * 512;
      const y = spineY(u) + layerOff * wFactor + wave * wFactor;
      if (s === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();

  // Pass 4: Blinding incandescent white-gold leading blade edge (tapered ribbon polygon)
  const drawEdgeBlade = (topOff, botOff, fillStyle) => {
    g.save();
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = 0.025 + (i / steps) * 0.95;
      const x = u * 512;
      const y = spineY(u) - topOff * widthAt(u);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const u = 0.025 + (i / steps) * 0.95;
      const x = u * 512;
      const y = spineY(u) + botOff * widthAt(u);
      g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = fillStyle;
    g.fill();
    g.restore();
  };

  drawEdgeBlade(16, 44, 'rgba(255,242,208,0.68)');
  drawEdgeBlade(9, 24, 'rgba(255,250,234,0.92)');
  drawEdgeBlade(4.5, 11, 'rgba(255,255,255,1.0)');

  // Pass 5: Crisp anime velocity sparks along the trailing wake
  g.save();
  for (let i = 0; i < 28; i++) {
    const u = 0.08 + rng() * 0.84;
    const wf = widthAt(u);
    const x = u * 512;
    const y = spineY(u) + (14 + rng() * 124) * wf;
    const len = 8 + rng() * 24;
    const slope = (spineY(clamp(u + 0.02, 0, 1)) - spineY(clamp(u - 0.02, 0, 1))) / (0.04 * 512);
    const ang = Math.atan(slope);
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = `rgba(255,252,238,${0.48 + rng() * 0.48})`;
    g.beginPath();
    g.moveTo(len, 0);
    g.lineTo(0, 2.2);
    g.lineTo(-len, 0);
    g.lineTo(0, -2.2);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();

  // Clean border feather mask so UV 0/1 edges never show a hard quad cut
  g.save();
  g.globalCompositeOperation = 'destination-in';
  const hMask = g.createLinearGradient(0, 0, 512, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.05, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.95, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = hMask;
  g.fillRect(0, 0, 512, 512);

  const vMask = g.createLinearGradient(0, 0, 0, 512);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.08, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.90, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = vMask;
  g.fillRect(0, 0, 512, 512);
  g.restore();

  return finalizeVfxTexture(THREE, new THREE.CanvasTexture(canvas), false, maxAniso);
}

/* 3. beamScrollTex: Seamless horizontal & vertical tileable streaked plasma & spiraling anime lightning */
function createBeamScrollTexture(THREE, maxAniso) {
  const c2d = makeCanvas2D(512);
  if (!c2d) {
    return makeFallbackDataTex(THREE, 64, (u, v, out) => {
      const aU = u * TAU;
      const aV = v * TAU;
      const s1 = 0.5 + 0.5 * Math.sin(aU * 3 + aV * 2);
      const s2 = 0.5 + 0.5 * Math.sin(aU * 5 - aV * 1 + 1.1);
      const helix = sq(sq(0.5 + 0.5 * Math.cos(aU * 2 + aV * 2)));
      const streak = sq(sq(0.5 + 0.5 * Math.cos(aU * 6 + Math.sin(aV) * 0.9)));
      const val = clamp(0.18 + s1 * 0.24 + s2 * 0.18 + helix * 0.65 + streak * 0.55, 0, 1);
      const hot = clamp(helix * 0.7 + streak * 0.5, 0, 1);
      out[0] = (0.82 + 0.18 * hot) * 255;
      out[1] = (0.90 + 0.10 * hot) * 255;
      out[2] = 255;
      out[3] = val * 255;
    }, true, maxAniso);
  }

  const { canvas, g } = c2d;
  const rng = seededRng(20260823);
  g.clearRect(0, 0, 512, 512);

  // Seamless translucent plasma base bands (periodic in both U and V)
  const img = g.createImageData(512, 512);
  const px = img.data;
  for (let y = 0; y < 512; y++) {
    const av = (y / 512) * TAU;
    const sv1 = Math.sin(av);
    const cv1 = Math.cos(av);
    const sv2 = Math.sin(av * 2);
    for (let x = 0; x < 512; x++) {
      const au = (x / 512) * TAU;
      const band1 = 0.5 + 0.5 * Math.sin(au * 4 + sv1 * 1.1);
      const band2 = 0.5 + 0.5 * Math.sin(au * 7 - av * 2 + cv1 * 0.8);
      const ribbon = 0.5 + 0.5 * Math.cos(au * 2 + av * 2 + sv2 * 0.4);
      const ribSharp = sq(sq(ribbon));
      const streak = sq(band1) * 0.34 + sq(band2) * 0.22 + ribSharp * 0.34;
      const idx = (y * 512 + x) * 4;
      const lum = clamp(0.76 + 0.24 * ribSharp, 0, 1);
      px[idx] = Math.round(lum * 245);
      px[idx + 1] = Math.round(lum * 250);
      px[idx + 2] = 255;
      px[idx + 3] = Math.round(clamp(0.10 + streak * 0.52, 0, 0.72) * 255);
    }
  }
  g.putImageData(img, 0, 0);

  // Helper to draw a seamless periodic polyline wrapped across X and Y by +-512
  const drawTiledPath = (pts, strokeStyle, lineWidth) => {
    g.save();
    g.strokeStyle = strokeStyle;
    g.lineWidth = lineWidth;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let ox = -512; ox <= 512; ox += 512) {
      for (let oy = -512; oy <= 512; oy += 512) {
        g.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const x = pts[i][0] + ox;
          const y = pts[i][1] + oy;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    g.restore();
  };

  // 6 vertical rushing plasma streaks (integer periodic wave so y=0 matches y=512 seamlessly)
  for (let i = 0; i < 6; i++) {
    const baseX = ((i + 0.5) / 6) * 512;
    const phase = i * 1.35;
    const amp = 14 + (i % 3) * 8;
    const pts = [];
    for (let s = 0; s <= 48; s++) {
      const f = s / 48;
      const a = f * TAU;
      const x = baseX + Math.sin(a + phase) * amp + Math.sin(a * 3 - phase) * (amp * 0.25);
      pts.push([x, f * 512]);
    }
    drawTiledPath(pts, 'rgba(215,238,255,0.28)', 14);
    drawTiledPath(pts, 'rgba(255,255,255,0.78)', 3.6);
  }

  // 3 spiraling jagged anime lightning ribbons wrapping seamlessly (+1 or +2 full turns per 512px)
  for (let b = 0; b < 3; b++) {
    const turns = b === 2 ? -1 : 1;
    const startX = (b / 3) * 512 + 40;
    const segs = 32;
    const jitter = new Float32Array(segs);
    for (let s = 0; s < segs; s++) {
      jitter[s] = (rng() - 0.5) * 34;
    }
    const pts = [];
    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const j = jitter[s % segs];
      const x = startX + turns * f * 512 + j;
      const y = f * 512;
      pts.push([x, y]);
    }
    drawTiledPath(pts, 'rgba(210,235,255,0.34)', 13);
    drawTiledPath(pts, 'rgba(245,252,255,0.78)', 5.2);
    drawTiledPath(pts, 'rgba(255,255,255,0.98)', 2.1);
  }

  // Kinetic speed dashes wrapped seamlessly
  g.save();
  for (let i = 0; i < 42; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 18 + rng() * 44;
    const w = 1.6 + rng() * 2.4;
    const alpha = 0.42 + rng() * 0.46;
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    for (let oy = -512; oy <= 512; oy += 512) {
      g.fillRect(x - w * 0.5, y + oy - len * 0.5, w, len);
    }
  }
  g.restore();

  return finalizeVfxTexture(THREE, new THREE.CanvasTexture(canvas), true, maxAniso);
}

/* 4. vortexPoolTex: Swirling molten magma / abyssal void / glacial whirlpool radial map */
function createVortexPoolTexture(THREE, maxAniso) {
  const c2d = makeCanvas2D(512);
  if (!c2d) {
    return makeFallbackDataTex(THREE, 64, (u, v, out) => {
      const dx = u * 2 - 1;
      const dy = v * 2 - 1;
      const r = Math.hypot(dx, dy);
      if (r >= 0.98) return;
      const ang = Math.atan2(dy, dx);
      const swirl = 0.5 + 0.5 * Math.sin(ang * 5 + r * 11.5);
      const swirlSharp = sq(swirl);
      const rim = Math.exp(-sq((r - 0.84) / 0.065)) * 0.72;
      const eye = Math.exp(-sq(r / 0.22)) * 0.85;
      const fade = 1 - smoothstep(0.76, 0.98, r);
      const alpha = clamp((0.20 + swirlSharp * 0.62 + rim + eye) * fade, 0, 1);
      const hot = clamp(eye + swirlSharp * 0.45, 0, 1);
      out[0] = (0.80 + 0.20 * hot) * 255;
      out[1] = (0.82 + 0.18 * hot) * 255;
      out[2] = (0.88 + 0.12 * hot) * 255;
      out[3] = alpha * 255;
    }, false, maxAniso);
  }

  const { canvas, g } = c2d;
  const cx = 256;
  const cy = 256;
  const rng = seededRng(20260931);
  g.clearRect(0, 0, 512, 512);

  // Swirling fluid/magma pixel base with high-contrast spiral troughs
  const img = g.createImageData(512, 512);
  const px = img.data;
  for (let y = 0; y < 512; y++) {
    const dy = (y - cy) / 248;
    for (let x = 0; x < 512; x++) {
      const dx = (x - cx) / 248;
      const r = Math.hypot(dx, dy);
      if (r >= 1.0) continue;
      const ang = Math.atan2(dy, dx);
      const s1 = 0.5 + 0.5 * Math.sin(ang * 5 + r * 13.5);
      const s2 = 0.5 + 0.5 * Math.sin(ang * 3 - r * 8.2 + 0.9);
      const ripple = 0.5 + 0.5 * Math.cos(ang * 8 + r * 20.0);
      const ridges = sq(s1) * 0.56 + sq(s2) * 0.24 + sq(ripple) * 0.16;
      const rim = Math.exp(-sq((r - 0.84) / 0.06)) * 0.42;
      const eye = Math.exp(-sq(r / 0.18)) * 0.65;
      const fade = 1 - smoothstep(0.74, 0.99, r);
      const val = clamp((0.12 + ridges * 0.72 + rim + eye) * fade, 0, 1);
      const idx = (y * 512 + x) * 4;
      const hot = clamp(ridges * 0.55 + eye, 0, 1);
      px[idx] = Math.round((0.76 + 0.24 * hot) * 255);
      px[idx + 1] = Math.round((0.78 + 0.22 * hot) * 255);
      px[idx + 2] = Math.round((0.86 + 0.14 * hot) * 255);
      px[idx + 3] = Math.round(val * 225);
    }
  }
  g.putImageData(img, 0, 0);

  // 5 dramatic anime brush vortex arms spiraling into the eye
  g.save();
  g.lineCap = 'round';
  for (let arm = 0; arm < 5; arm++) {
    const aBase = (arm / 5) * TAU;
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? 'rgba(235,244,255,0.34)' : 'rgba(255,255,255,0.88)';
      g.lineWidth = pass === 0 ? 18 : 5.2;
      g.beginPath();
      for (let s = 0; s <= 44; s++) {
        const f = s / 44;
        const r = lerp(228, 18, f);
        const a = aBase + f * 3.85 + Math.sin(f * 10 + arm) * 0.08;
        const px0 = cx + Math.cos(a) * r;
        const py0 = cy + Math.sin(a) * r;
        if (s === 0) g.moveTo(px0, py0);
        else g.lineTo(px0, py0);
      }
      g.stroke();
    }
  }

  // Secondary wispy foam / magma fracture arcs
  for (let i = 0; i < 22; i++) {
    const r = 46 + rng() * 176;
    const a0 = rng() * TAU;
    const span = 0.28 + rng() * 0.65;
    g.strokeStyle = `rgba(255,252,245,${0.32 + rng() * 0.44})`;
    g.lineWidth = 1.8 + rng() * 3.2;
    g.beginPath();
    g.arc(cx, cy, r, a0, a0 + span);
    g.stroke();
  }

  // Bright eye core glow
  const eyeGrad = g.createRadialGradient(cx, cy, 4, cx, cy, 58);
  eyeGrad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  eyeGrad.addColorStop(0.45, 'rgba(240,248,255,0.45)');
  eyeGrad.addColorStop(1.0, 'rgba(240,248,255,0.0)');
  g.fillStyle = eyeGrad;
  g.beginPath();
  g.arc(cx, cy, 58, 0, TAU);
  g.fill();
  g.restore();

  // Clean radial alpha edge falloff
  g.save();
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(cx, cy, 178, cx, cy, 248);
  mask.addColorStop(0.0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.72, 'rgba(255,255,255,0.78)');
  mask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 512, 512);
  g.restore();

  return finalizeVfxTexture(THREE, new THREE.CanvasTexture(canvas), false, maxAniso);
}

/* 5. flareTex: Crisp 4-point anime star-flare burst sprite */
function createFlareTexture(THREE, maxAniso) {
  const c2d = makeCanvas2D(512);
  if (!c2d) {
    return makeFallbackDataTex(THREE, 64, (u, v, out) => {
      const dx = u * 2 - 1;
      const dy = v * 2 - 1;
      const r = Math.hypot(dx, dy);
      if (r >= 0.98) return;
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      const core = Math.exp(-sq(r / 0.16));
      const halo = Math.exp(-sq(r / 0.44)) * 0.52;
      const rayH = Math.exp(-sq(ay / 0.045)) * (1 - smoothstep(0.0, 0.95, ax));
      const rayV = Math.exp(-sq(ax / 0.045)) * (1 - smoothstep(0.0, 0.95, ay));
      const fade = 1 - smoothstep(0.84, 0.98, r);
      const alpha = clamp((core + halo + Math.max(rayH, rayV) * 0.92) * fade, 0, 1);
      out[0] = 255;
      out[1] = (0.94 + 0.06 * core) * 255;
      out[2] = (0.88 + 0.12 * core) * 255;
      out[3] = alpha * 255;
    }, false, maxAniso);
  }

  const { canvas, g } = c2d;
  const cx = 256;
  const cy = 256;
  g.clearRect(0, 0, 512, 512);

  // Soft radial outer halo
  const halo = g.createRadialGradient(cx, cy, 4, cx, cy, 224);
  halo.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.16, 'rgba(255,250,238,0.68)');
  halo.addColorStop(0.42, 'rgba(235,244,255,0.24)');
  halo.addColorStop(0.75, 'rgba(215,232,255,0.06)');
  halo.addColorStop(1.0, 'rgba(215,232,255,0.0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(cx, cy, 224, 0, TAU);
  g.fill();

  // Helper: razor diamond star spike
  const drawSpike = (rot, len, halfWidth, fillStyle) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    const grad = g.createLinearGradient(-len, 0, len, 0);
    grad.addColorStop(0.0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.32, fillStyle);
    grad.addColorStop(0.5, 'rgba(255,255,255,1)');
    grad.addColorStop(0.68, fillStyle);
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(len, 0);
    g.quadraticCurveTo(len * 0.12, halfWidth * 0.35, 0, halfWidth);
    g.quadraticCurveTo(-len * 0.12, halfWidth * 0.35, -len, 0);
    g.quadraticCurveTo(-len * 0.12, -halfWidth * 0.35, 0, -halfWidth);
    g.quadraticCurveTo(len * 0.12, -halfWidth * 0.35, len, 0);
    g.closePath();
    g.fill();
    g.restore();
  };

  // 4 secondary diagonal glint rays
  drawSpike(Math.PI * 0.25, 128, 12, 'rgba(235,246,255,0.42)');
  drawSpike(-Math.PI * 0.25, 128, 12, 'rgba(235,246,255,0.42)');

  // 4 primary razor anime cardinal star rays (wide glow + incandescent needle core)
  drawSpike(0, 244, 28, 'rgba(235,246,255,0.48)');
  drawSpike(HALF_PI, 244, 28, 'rgba(235,246,255,0.48)');
  drawSpike(0, 238, 10, 'rgba(255,252,240,0.92)');
  drawSpike(HALF_PI, 238, 10, 'rgba(255,252,240,0.92)');

  // Subtle crisp anime glint ring around core
  g.save();
  g.strokeStyle = 'rgba(255,255,255,0.34)';
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(cx, cy, 44, 0, TAU);
  g.stroke();
  g.restore();

  // Blinding circular core flash
  const core = g.createRadialGradient(cx, cy, 0, cx, cy, 42);
  core.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  core.addColorStop(0.48, 'rgba(255,253,246,0.92)');
  core.addColorStop(1.0, 'rgba(255,250,240,0.0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(cx, cy, 42, 0, TAU);
  g.fill();

  return finalizeVfxTexture(THREE, new THREE.CanvasTexture(canvas), false, maxAniso);
}

/* 6. swordWaveTex: Straight-UV sculpted anime crescent blade-wave energy map
   (UV v=1: razor incandescent leading cutting edge -> UV v=0: painterly ufotable trailing flame tongues) */
function createSwordWaveTexture(THREE, maxAniso) {
  const c2d = makeCanvas2D(512);
  if (!c2d) {
    return makeFallbackDataTex(THREE, 64, (u, v, out) => {
      const tip = Math.sin(clamp(u, 0, 1) * Math.PI);
      const borderU = smoothstep(0.02, 0.11, u) * (1 - smoothstep(0.89, 0.98, u));
      const borderV = smoothstep(0.03, 0.14, v) * (1 - smoothstep(0.95, 0.995, v));
      const leadEdge = Math.exp(-sq((v - 0.89) / (0.048 * tip + 0.014)));
      const midBody = smoothstep(0.24, 0.88, v) * (1 - smoothstep(0.90, 0.98, v)) * (0.68 + 0.32 * Math.sin(u * 22.0 + v * 10.0));
      const flameTail = smoothstep(0.05, 0.62, v) * (1 - smoothstep(0.62, 0.92, v)) * sq(0.5 + 0.5 * Math.sin(u * 34.0 - v * 12.0)) * 0.52;
      const alpha = clamp((leadEdge * 1.05 + midBody * 0.72 + flameTail) * (0.28 + 0.72 * tip) * borderU * borderV, 0, 1);
      const hot = clamp(leadEdge * 1.15, 0, 1);
      out[0] = (0.78 + 0.22 * hot) * 255;
      out[1] = (0.80 + 0.20 * hot) * 255;
      out[2] = (0.84 + 0.16 * hot) * 255;
      out[3] = alpha * 255;
    }, false, maxAniso);
  }

  const { canvas, g } = c2d;
  const rng = seededRng(20261107);
  g.clearRect(0, 0, 512, 512);

  // Canvas y=0 corresponds to UV v=1 (razor leading edge); y=512 is UV v=0 (trailing plasma wake)
  const tipProfile = (u) => {
    const s = Math.sin(clamp(u, 0, 1) * Math.PI);
    return s * (0.35 + 0.65 * s);
  };

  // Pass 1: Lush painterly trailing energy body tapering smoothly toward razor tips
  g.save();
  const steps = 64;
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const u = 0.02 + (i / steps) * 0.96;
    const x = u * 512;
    const y = 26 + (1 - tipProfile(u)) * 18;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = 0.02 + (i / steps) * 0.96;
    const x = u * 512;
    const tp = tipProfile(u);
    const jag = Math.sin(u * 31.0) * 38 + Math.sin(u * 61.0 + 0.9) * 22 + Math.cos(u * 17.0) * 18;
    const y = 78 + (382 + jag) * tp;
    g.lineTo(x, y);
  }
  g.closePath();
  const bodyGrad = g.createLinearGradient(0, 22, 0, 488);
  bodyGrad.addColorStop(0.0, 'rgba(255,255,255,0.96)');
  bodyGrad.addColorStop(0.14, 'rgba(255,250,242,0.88)');
  bodyGrad.addColorStop(0.42, 'rgba(232,240,255,0.62)');
  bodyGrad.addColorStop(0.76, 'rgba(176,192,224,0.26)');
  bodyGrad.addColorStop(1.0, 'rgba(90,104,138,0.0)');
  g.fillStyle = bodyGrad;
  g.fill();
  g.restore();

  // Pass 2: Ufotable dry-brush ink-aura carve-outs sweeping diagonally back from leading edge
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const u0 = 0.08 + rng() * 0.84;
    const sgn = u0 < 0.5 ? -1 : 1;
    const x0 = u0 * 512;
    const y0 = 92 + rng() * 140;
    const lenY = 120 + rng() * 210;
    const driftX = sgn * (16 + rng() * 44);
    g.strokeStyle = `rgba(0,0,0,${0.24 + rng() * 0.36})`;
    g.lineWidth = 6 + rng() * 16;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + driftX * 0.55, y0 + lenY * 0.45, x0 + driftX, y0 + lenY);
    g.stroke();
  }
  g.restore();

  // Pass 3: Sweeping high-velocity energy shear filaments fanning backward from center
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 28; i++) {
    const u0 = 0.05 + rng() * 0.90;
    const tp = tipProfile(u0);
    const sgn = u0 < 0.5 ? -1 : 1;
    const x0 = u0 * 512;
    const y0 = 36 + rng() * 58;
    const lenY = (90 + rng() * 255) * (0.35 + 0.65 * tp);
    const driftX = sgn * (12 + rng() * 48);
    const alpha = clamp(0.32 + rng() * 0.52, 0.25, 0.86);
    g.strokeStyle = i < 10 ? `rgba(255,252,240,${alpha})` : `rgba(226,238,255,${alpha})`;
    g.lineWidth = 2.0 + rng() * 6.5;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + driftX * 0.4, y0 + lenY * 0.52, x0 + driftX, y0 + lenY);
    g.stroke();
  }
  g.restore();

  // Pass 4: Blinding razor leading cutting edge (tapered ribbon along top y=28..96)
  const drawLeadingRibbon = (yTop, yBot, fillStyle) => {
    g.save();
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = 0.02 + (i / steps) * 0.96;
      const tp = tipProfile(u);
      const x = u * 512;
      const y = lerp(52, yTop, tp);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const u = 0.02 + (i / steps) * 0.96;
      const tp = tipProfile(u);
      const x = u * 512;
      const y = lerp(56, yBot, tp);
      g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = fillStyle;
    g.fill();
    g.restore();
  };
  drawLeadingRibbon(26, 118, 'rgba(255,244,218,0.58)');
  drawLeadingRibbon(32, 86, 'rgba(255,252,240,0.88)');
  drawLeadingRibbon(38, 66, 'rgba(255,255,255,1.0)');

  // Pass 5: Crisp trailing diamond anime sparks peeling off the blade wake
  g.save();
  for (let i = 0; i < 32; i++) {
    const u = 0.08 + rng() * 0.84;
    const tp = tipProfile(u);
    const x = u * 512;
    const y = 70 + rng() * 340 * (0.25 + 0.75 * tp);
    const len = 10 + rng() * 26;
    const ang = HALF_PI + (u - 0.5) * 0.42;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = `rgba(255,252,240,${0.42 + rng() * 0.48})`;
    g.beginPath();
    g.moveTo(len, 0);
    g.lineTo(0, 2.2);
    g.lineTo(-len, 0);
    g.lineTo(0, -2.2);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();

  // Strict border feather mask so UV 0/1 edges never show a hard quad seam
  g.save();
  g.globalCompositeOperation = 'destination-in';
  const hMask = g.createLinearGradient(0, 0, 512, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.05, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.95, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = hMask;
  g.fillRect(0, 0, 512, 512);

  const vMask = g.createLinearGradient(0, 0, 0, 512);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.055, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.86, 'rgba(255,255,255,0.86)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = vMask;
  g.fillRect(0, 0, 512, 512);
  g.restore();

  return finalizeVfxTexture(THREE, new THREE.CanvasTexture(canvas), false, maxAniso);
}

/* ===== STYLIZED SILHOUETTE PRISM GEOMETRY FOR AFTERIMAGES ===== */
function createSilhouettePrismGeometry(THREE) {
  // Sculpted 8-sided heroic anime cloak/torso silhouette standing from y=0..1
  const geo = new THREE.CylinderGeometry(0.18, 0.56, 1.0, 8, 3, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + 0.5; // 0..1
    const z = pos.getZ(i);
    // Pinch waist around y=0.45, broaden shoulders around y=0.72, taper crown at y=1.0
    const shoulder = Math.exp(-sq((y - 0.72) / 0.20)) * 0.42;
    const crown = smoothstep(0.76, 1.0, y);
    const waist = 1.0 - Math.exp(-sq((y - 0.40) / 0.18)) * 0.24;
    const sx = (waist + shoulder) * (1.0 - crown * 0.58);
    const sz = (waist * 0.78 + shoulder * 0.55) * (1.0 - crown * 0.55);
    pos.setXYZ(i, x * sx, y, z * sz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

/* ===== SCULPTED 3D CURVED SLASH ARC RIBBON FOR MARTIAL KICKS / CLEAVES ===== */
function createCurvedSlashArcGeometry(THREE, segsU, segsV, arcDepth, crossAngle) {
  const verts = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = [];
  const cA = Math.cos(crossAngle);
  const sA = Math.sin(crossAngle);

  let pIdx = 0;
  let uvIdx = 0;
  for (let j = 0; j <= segsV; j++) {
    const v = j / segsV;
    const ly = v - 0.5; // -0.5..+0.5
    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const s = u * 2 - 1; // -1..+1
      const taper = Math.sin(u * Math.PI);
      const x = s * 0.5;
      const zCurve = arcDepth * (1.0 - s * s);
      // Tilt strip height around X by crossAngle so both primary & cross fins share the exact 3D arc bow
      const y = ly * cA * (0.28 + 0.72 * taper);
      const z = zCurve + ly * sA * (0.28 + 0.72 * taper);
      positions[pIdx++] = x;
      positions[pIdx++] = y;
      positions[pIdx++] = z;
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = v;
    }
  }
  const stride = segsU + 1;
  for (let j = 0; j < segsV; j++) {
    for (let i = 0; i < segsU; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

/* ===== SCULPTED 3D ANIME CRESCENT SWORD-WAVE BLADE GEOMETRY ===== */
function createSwordWaveBladeGeometry(THREE, segsU, segsV, archForward, chordDepth, ridgeHeight, tipInset) {
  const verts = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = [];

  let pIdx = 0;
  let uvIdx = 0;
  for (let j = 0; j <= segsV; j++) {
    const v = j / segsV; // 0 = trailing flame skirt, 1 = convex leading razor edge
    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const s = u * 2 - 1; // -1..+1 horn to horn
      const taper = Math.sin(u * Math.PI);
      const chordShape = taper * (0.36 + 0.64 * taper);
      const chord = chordDepth * (0.045 + 0.955 * chordShape);
      const x = s * 0.5 * (1.0 - (1.0 - v) * tipInset * (1.0 - taper * 0.55));
      const zLead = archForward * (1.0 - s * s);
      const z = zLead - (1.0 - v) * chord;
      const camber = Math.sin(v * Math.PI);
      const y = ridgeHeight * camber * (0.18 + 0.82 * taper);

      positions[pIdx++] = x;
      positions[pIdx++] = y;
      positions[pIdx++] = z;
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = v;
    }
  }
  const stride = segsU + 1;
  for (let j = 0; j < segsV; j++) {
    for (let i = 0; i < segsU; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

/* ===== SCULPTED 3D CHEVRON OUTER AURA FIN FOR SWORD WAVES (VISIBLE FROM EVERY ANGLE) ===== */
function createSwordWaveFinGeometry(THREE, segsU, segsV, archForward, chordDepth, finHeight) {
  const sheetVerts = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(sheetVerts * 2 * 3);
  const uvs = new Float32Array(sheetVerts * 2 * 2);
  const indices = [];

  let pIdx = 0;
  let uvIdx = 0;
  for (let sheet = 0; sheet < 2; sheet++) {
    const sign = sheet === 0 ? 1 : -1;
    const baseVert = sheet * sheetVerts;
    for (let j = 0; j <= segsV; j++) {
      const v = j / segsV; // 1 = meets crescent cutting edge (y=0), 0 = flared dorsal/ventral plasma wake
      const flare = Math.sin((1.0 - v) * HALF_PI);
      for (let i = 0; i <= segsU; i++) {
        const u = i / segsU;
        const s = u * 2 - 1;
        const taper = Math.sin(u * Math.PI);
        const chordShape = taper * (0.40 + 0.60 * taper);
        const chord = chordDepth * (0.05 + 0.95 * chordShape);
        const x = s * 0.5 * (1.0 - (1.0 - v) * 0.06);
        const zLead = archForward * (1.0 - s * s);
        const z = zLead - (1.0 - v) * chord;
        const y = sign * finHeight * (0.14 + 0.86 * taper) * flare;

        positions[pIdx++] = x;
        positions[pIdx++] = y;
        positions[pIdx++] = z;
        uvs[uvIdx++] = u;
        uvs[uvIdx++] = v;
      }
    }
    const stride = segsU + 1;
    for (let j = 0; j < segsV; j++) {
      for (let i = 0; i < segsU; i++) {
        const a = baseVert + j * stride + i;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (sheet === 0) indices.push(a, b, d, a, d, c);
        else indices.push(a, d, b, a, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

/* ===== TRAILING STREAMING PLASMA WAKE RIBBON FOR SWORD WAVES ===== */
function createSwordWaveWakeGeometry(THREE, segsU, segsV, archForward, wakeDepth) {
  const verts = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = [];

  let pIdx = 0;
  let uvIdx = 0;
  for (let j = 0; j <= segsV; j++) {
    const f = j / segsV; // 0 = attached behind blade spine, 1 = trailing tail end
    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const s = u * 2 - 1;
      const taper = Math.sin(u * Math.PI);
      const x = s * 0.44 * (1.0 - f * 0.22);
      const zStart = archForward * (1.0 - s * s) - 0.14 * (0.2 + 0.8 * taper);
      const z = zStart - f * wakeDepth * (0.24 + 0.76 * taper);
      const y = 0.02 * (1.0 - f) * taper;

      positions[pIdx++] = x;
      positions[pIdx++] = y;
      positions[pIdx++] = z;
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = f * 0.85; // scrolls backward with beamScrollTex.offset.y -= dt * 2.4
    }
  }
  const stride = segsU + 1;
  for (let j = 0; j < segsV; j++) {
    for (let i = 0; i < segsU; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

/* ===== WAVE-15 BLOOM-SAFE LUMINANCE COLOR CLAMP (ZERO ALLOCATION) ===== */
function clampBloomColor(col, maxLuma) {
  const r = Number.isFinite(col.r) ? clamp(col.r, 0, 1) : 0;
  const g = Number.isFinite(col.g) ? clamp(col.g, 0, 1) : 0;
  const b = Number.isFinite(col.b) ? clamp(col.b, 0, 1) : 0;
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (luma > maxLuma && luma > 1e-4) {
    const k = maxLuma / luma;
    col.setRGB(r * k, g * k, b * k);
  } else {
    col.setRGB(r, g, b);
  }
  return col;
}

/* ===== MAIN EXPORT: createBossSkillVFX ===== */
export function createBossSkillVFX({ THREE, scene = null, maxAniso = 4 } = {}) {
  if (!THREE) {
    throw new Error('createBossSkillVFX requires { THREE }');
  }

  const root = new THREE.Group();
  root.name = 'RaidBossSkillVFX';
  if (scene && typeof scene.add === 'function') {
    scene.add(root);
  }

  const trackedGeos = [];
  const trackedMats = [];
  const trackGeo = (geo) => {
    sanitizeGeometry(THREE, geo);
    trackedGeos.push(geo);
    return geo;
  };
  const trackMat = (mat) => {
    trackedMats.push(mat);
    return mat;
  };

  // Build 6 procedural anime VFX textures
  const magicCircleTex = createMagicCircleTexture(THREE, maxAniso);
  const slashArcTex = createSlashArcTexture(THREE, maxAniso);
  const beamScrollTex = createBeamScrollTexture(THREE, maxAniso);
  const vortexPoolTex = createVortexPoolTexture(THREE, maxAniso);
  const flareTex = createFlareTexture(THREE, maxAniso);
  const swordWaveTex = createSwordWaveTexture(THREE, maxAniso);
  const textures = {
    magicCircleTex,
    slashArcTex,
    beamScrollTex,
    vortexPoolTex,
    flareTex,
    swordWaveTex
  };

  // Shared geometries (all sanitized, zero per-slot duplicates)
  const circlePlaneGeo = new THREE.PlaneGeometry(2.0, 2.0);
  circlePlaneGeo.rotateX(-HALF_PI);
  trackGeo(circlePlaneGeo);

  const riseRingGeo = new THREE.RingGeometry(0.84, 1.0, 28);
  riseRingGeo.rotateX(-HALF_PI);
  trackGeo(riseRingGeo);

  const haloCylGeo = new THREE.CylinderGeometry(0.96, 1.08, 1.0, 24, 1, true);
  haloCylGeo.translate(0, 0.5, 0);
  trackGeo(haloCylGeo);

  const pillarCylGeo = new THREE.CylinderGeometry(0.42, 0.94, 1.0, 16, 1, true);
  pillarCylGeo.translate(0, 0.5, 0);
  trackGeo(pillarCylGeo);

  const silhouetteGeo = trackGeo(createSilhouettePrismGeometry(THREE));

  const corePrismGeo = new THREE.CylinderGeometry(0.06, 0.34, 1.0, 6, 1, true);
  corePrismGeo.translate(0, 0.5, 0);
  trackGeo(corePrismGeo);

  const unitPlaneGeo = trackGeo(new THREE.PlaneGeometry(1.0, 1.0));
  const slashArcCurvedGeo = trackGeo(createCurvedSlashArcGeometry(THREE, 20, 4, 0.20, 0.0));
  const slashArcFinGeo = trackGeo(createCurvedSlashArcGeometry(THREE, 20, 4, 0.20, HALF_PI * 0.72));
  const slashArcCoreGeo = trackGeo(createCurvedSlashArcGeometry(THREE, 20, 3, 0.215, 0.0));

  const swordWaveBladeGeo = trackGeo(createSwordWaveBladeGeometry(THREE, 26, 6, 0.44, 0.64, 0.075, 0.08));
  const swordWaveCoreGeo = trackGeo(createSwordWaveBladeGeometry(THREE, 26, 4, 0.46, 0.28, 0.105, 0.04));
  const swordWaveFinGeo = trackGeo(createSwordWaveFinGeometry(THREE, 24, 4, 0.44, 0.56, 0.26));
  const swordWaveWakeGeo = trackGeo(createSwordWaveWakeGeometry(THREE, 18, 4, 0.44, 0.96));

  const flarePlaneXY = trackGeo(new THREE.PlaneGeometry(2.0, 2.0));
  const flarePlaneYZ = new THREE.PlaneGeometry(2.0, 2.0);
  flarePlaneYZ.rotateY(HALF_PI);
  trackGeo(flarePlaneYZ);
  const flarePlaneXZ = new THREE.PlaneGeometry(2.0, 2.0);
  flarePlaneXZ.rotateX(-HALF_PI);
  trackGeo(flarePlaneXZ);

  // Reusable scratch colors (zero per-call / per-frame GC allocations)
  const _colPrimary = new THREE.Color();
  const _colSecondary = new THREE.Color();
  const _colHot = new THREE.Color();
  const _colWhiteWarm = new THREE.Color(0xfff8eb);

  const makeAddMat = (map, opacity) => trackMat(new THREE.MeshBasicMaterial({
    color: 0xd8dce6,
    map: map || null,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: true
  }));

  const prepMesh = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    return m;
  };

  /* ===== POOL 1: chargePool (8 slots) ===== */
  const chargePool = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    g.visible = false;
    const ringAMat = makeAddMat(magicCircleTex, 0.0);
    const ringBMat = makeAddMat(magicCircleTex, 0.0);
    const haloMat = makeAddMat(beamScrollTex, 0.0);
    const riseMat = makeAddMat(null, 0.0);

    const ringA = prepMesh(circlePlaneGeo, ringAMat);
    ringA.position.y = 0.06;
    const ringB = prepMesh(circlePlaneGeo, ringBMat);
    ringB.position.y = 0.11;
    const haloCyl = prepMesh(haloCylGeo, haloMat);
    haloCyl.position.y = 0.04;
    const riseRing = prepMesh(riseRingGeo, riseMat);
    riseRing.position.y = 0.12;

    g.add(ringA, ringB, haloCyl, riseRing);
    root.add(g);
    chargePool.push({
      active: false,
      g,
      ringA, ringB, haloCyl, riseRing,
      ringAMat, ringBMat, haloMat, riseMat,
      x: 0, y: 0, z: 0,
      radius: 4.0,
      t: 0,
      dur: 1.0,
      ownerId: '',
      followBoss: null,
      seed: i * 1.13
    });
  }

  /* ===== POOL 2: phantomPool (16 slots) ===== */
  const phantomPool = [];
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    g.visible = false;
    const silMat = makeAddMat(beamScrollTex, 0.0);
    const coreMat = makeAddMat(null, 0.0);
    const streakLMat = makeAddMat(slashArcTex, 0.0);
    const streakRMat = makeAddMat(slashArcTex, 0.0);

    const silhouette = prepMesh(silhouetteGeo, silMat);
    const corePrism = prepMesh(corePrismGeo, coreMat);
    const streakL = prepMesh(unitPlaneGeo, streakLMat);
    const streakR = prepMesh(unitPlaneGeo, streakRMat);

    // Angle twin speed-streak ribbons diagonally flanking the silhouette
    streakL.rotation.set(0.18, 0.42, 0.62);
    streakR.rotation.set(0.18, -0.42, -0.62);

    g.add(silhouette, corePrism, streakL, streakR);
    root.add(g);
    phantomPool.push({
      active: false,
      g,
      silhouette, corePrism, streakL, streakR,
      silMat, coreMat, streakLMat, streakRMat,
      x: 0, y: 0, z: 0,
      yaw: 0,
      height: 3.5,
      t: 0,
      dur: 0.42,
      ownerId: ''
    });
  }

  /* ===== POOL 3: impactPool (12 slots) ===== */
  const impactPool = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    g.visible = false;
    const flareCoreMat = makeAddMat(flareTex, 0.0);
    const flareHaloMat = makeAddMat(flareTex, 0.0);
    const shockMat = makeAddMat(magicCircleTex, 0.0);
    const pillarMat = makeAddMat(beamScrollTex, 0.0);

    // Crossed 3-plane star-flare billboard visible from EVERY camera angle
    const flareA = prepMesh(flarePlaneXY, flareCoreMat);
    const flareB = prepMesh(flarePlaneYZ, flareCoreMat);
    const flareC = prepMesh(flarePlaneXZ, flareHaloMat);
    const shockRing = prepMesh(circlePlaneGeo, shockMat);
    shockRing.position.y = 0.08;
    const pillar = prepMesh(pillarCylGeo, pillarMat);
    pillar.position.y = 0.04;

    g.add(flareA, flareB, flareC, shockRing, pillar);
    root.add(g);
    impactPool.push({
      active: false,
      g,
      flareA, flareB, flareC, shockRing, pillar,
      flareCoreMat, flareHaloMat, shockMat, pillarMat,
      x: 0, y: 0, z: 0,
      radius: 4.0,
      t: 0,
      dur: 0.48,
      ownerId: '',
      seed: i * 0.91
    });
  }

  /* ===== POOL 4: slashLinePool (16 slots — curved 3D martial kick/punch arcs & greatsword cleave flashes) ===== */
  const slashLinePool = [];
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    g.visible = false;
    g.rotation.order = 'YXZ';

    const auraAMat = makeAddMat(slashArcTex, 0.0);
    const auraBMat = makeAddMat(swordWaveTex, 0.0);
    const coreMat = makeAddMat(slashArcTex, 0.0);

    const planeA = prepMesh(slashArcCurvedGeo, auraAMat);
    const planeB = prepMesh(slashArcFinGeo, auraBMat);
    const corePlane = prepMesh(slashArcCoreGeo, coreMat);
    corePlane.position.z = 0.025;

    g.add(planeA, planeB, corePlane);
    root.add(g);
    slashLinePool.push({
      active: false,
      g,
      planeA, planeB, corePlane,
      auraAMat, auraBMat, coreMat,
      x: 0, y: 0, z: 0,
      yaw: 0, pitch: 0, roll: 0,
      length: 6.0,
      width: 1.2,
      isMartial: false,
      t: 0,
      dur: 0.28,
      ownerId: ''
    });
  }

  /* ===== POOL 5: swordWavePool (14 pre-allocated traveling 3D anime crescent blade-waves — visible = false when idle) ===== */
  const swordWavePool = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    g.visible = false;
    g.rotation.order = 'YXZ';

    const bladeMat = makeAddMat(swordWaveTex, 0.0);
    const coreMat = makeAddMat(swordWaveTex, 0.0);
    const finMat = makeAddMat(swordWaveTex, 0.0);
    const wakeMat = makeAddMat(beamScrollTex, 0.0);

    const bladeMesh = prepMesh(swordWaveBladeGeo, bladeMat);
    const coreMesh = prepMesh(swordWaveCoreGeo, coreMat);
    const finMesh = prepMesh(swordWaveFinGeo, finMat);
    const wakeMesh = prepMesh(swordWaveWakeGeo, wakeMat);

    bladeMesh.renderOrder = 3;
    finMesh.renderOrder = 3;
    wakeMesh.renderOrder = 2;
    coreMesh.renderOrder = 4;

    g.add(wakeMesh, finMesh, bladeMesh, coreMesh);
    root.add(g);
    swordWavePool.push({
      active: false,
      g,
      bladeMesh, coreMesh, finMesh, wakeMesh,
      bladeMat, coreMat, finMat, wakeMat,
      x: 0, y: 0, baseY: 0, z: 0,
      dirX: 0, dirZ: 1,
      yaw: 0, roll: 0,
      speed: 22.0,
      width: 3.6,
      range: 24.0,
      dist: 0,
      t: 0,
      dur: 1.1,
      ownerId: '',
      seed: i * 1.37
    });
  }

  let disposed = false;
  let spawnSeq = 0;

  // Pick free slot or recycle the most-elapsed active slot (FIFO tie-break on same-frame bursts, zero allocations)
  function acquireSlot(pool) {
    let oldest = pool[0];
    let bestProg = -1;
    let bestSeq = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i];
      if (!s.active) {
        s.seq = ++spawnSeq;
        return s;
      }
      const prog = s.dur > 0 ? s.t / s.dur : 1;
      const seq = s.seq || 0;
      if (prog > bestProg || (prog === bestProg && seq < bestSeq)) {
        bestProg = prog;
        bestSeq = seq;
        oldest = s;
      }
    }
    oldest.seq = ++spawnSeq;
    return oldest;
  }

  function resolvePalette(colorHex, secondaryHex) {
    _colPrimary.setHex(Number.isFinite(colorHex) ? colorHex : 0xff3b6b);
    _colSecondary.setHex(Number.isFinite(secondaryHex) ? secondaryHex : _colPrimary.getHex());
    clampBloomColor(_colPrimary, 0.84);
    clampBloomColor(_colSecondary, 0.86);
    // Preserve vibrant elemental hue even when secondaryHex/coreHex is pure white (0xffffff)
    _colHot.copy(_colSecondary).lerp(_colPrimary, 0.22).lerp(_colWhiteWarm, 0.36);
    clampBloomColor(_colHot, 0.90);
  }

  /* ===== SPAWNERS ===== */
  function spawnCastCharge(x, y, z, radius, dur, colorHex, secondaryHex, ownerId, followBoss = null) {
    if (disposed) return;
    const slot = acquireSlot(chargePool);
    resolvePalette(colorHex, secondaryHex);

    slot.active = true;
    slot.t = 0;
    slot.dur = clamp(finiteOr(dur, 1.0), 0.08, 12.0);
    slot.radius = clamp(finiteOr(radius, 4.0), 0.6, 36.0);
    slot.x = finiteOr(x, 0);
    slot.y = finiteOr(y, 0);
    slot.z = finiteOr(z, 0);
    slot.ownerId = ownerId ? String(ownerId) : '';
    slot.followBoss = followBoss || null;

    if (slot.followBoss && slot.followBoss.pos && Number.isFinite(slot.followBoss.pos.x)) {
      slot.x = slot.followBoss.pos.x;
      slot.y = finiteOr(slot.followBoss.pos.y, slot.y);
      slot.z = finiteOr(slot.followBoss.pos.z, slot.z);
    }

    slot.ringAMat.color.copy(_colPrimary);
    slot.ringBMat.color.copy(_colSecondary);
    slot.haloMat.color.copy(_colPrimary);
    slot.riseMat.color.copy(_colHot);

    slot.ringAMat.opacity = 0.08;
    slot.ringBMat.opacity = 0.08;
    slot.haloMat.opacity = 0.06;
    slot.riseMat.opacity = 0.08;

    slot.g.position.set(slot.x, slot.y, slot.z);
    slot.ringA.scale.set(slot.radius * 0.85, 1, slot.radius * 0.85);
    slot.ringB.scale.set(slot.radius * 0.62, 1, slot.radius * 0.62);
    slot.haloCyl.scale.set(slot.radius * 1.15, clamp(slot.radius * 0.72, 2.0, 6.2), slot.radius * 1.15);
    slot.riseRing.scale.set(slot.radius * 0.9, 1, slot.radius * 0.9);
    slot.riseRing.position.y = 0.12;
    slot.g.visible = true;
  }

  function spawnAfterimage(x, y, z, yaw, height, colorHex, secondaryHex, ownerId, dur = 0.42) {
    if (disposed) return;
    const slot = acquireSlot(phantomPool);
    resolvePalette(colorHex, secondaryHex);

    slot.active = true;
    slot.t = 0;
    slot.dur = clamp(finiteOr(dur, 0.42), 0.06, 4.0);
    slot.x = finiteOr(x, 0);
    slot.y = finiteOr(y, 0);
    slot.z = finiteOr(z, 0);
    slot.yaw = finiteOr(yaw, 0);
    slot.height = clamp(finiteOr(height, 3.6), 0.6, 28.0);
    slot.ownerId = ownerId ? String(ownerId) : '';

    slot.silMat.color.copy(_colPrimary);
    slot.coreMat.color.copy(_colHot);
    slot.streakLMat.color.copy(_colSecondary);
    slot.streakRMat.color.copy(_colPrimary);

    slot.silMat.opacity = 0.42;
    slot.coreMat.opacity = 0.30;
    slot.streakLMat.opacity = 0.48;
    slot.streakRMat.opacity = 0.42;

    const h = slot.height;
    // Sleek athletic proportions for compact agile bosses (~2.35m) AND towering colossi (~9.75m)
    const widthRatio = h <= 3.0 ? 0.25 : 0.28;
    const depthRatio = h <= 3.0 ? 0.21 : 0.24;
    slot.g.position.set(slot.x, slot.y, slot.z);
    slot.g.rotation.set(0, slot.yaw, 0);
    slot.silhouette.position.set(0, 0, 0);
    slot.silhouette.scale.set(h * widthRatio, h * 0.94, h * depthRatio);
    slot.corePrism.position.set(0, h * 0.04, 0);
    slot.corePrism.scale.set(h * (widthRatio * 0.54), h * 0.84, h * (depthRatio * 0.58));

    slot.streakL.position.set(-h * 0.22, h * 0.48, -h * 0.08);
    slot.streakL.scale.set(h * 0.78, h * 0.22, 1);
    slot.streakR.position.set(h * 0.22, h * 0.56, -h * 0.12);
    slot.streakR.scale.set(h * 0.74, h * 0.20, 1);

    slot.g.visible = true;
  }

  function spawnImpactBurst(x, y, z, radius, colorHex, secondaryHex, ownerId, dur = 0.48) {
    if (disposed) return;
    const slot = acquireSlot(impactPool);
    resolvePalette(colorHex, secondaryHex);

    slot.active = true;
    slot.t = 0;
    slot.dur = clamp(finiteOr(dur, 0.48), 0.08, 4.0);
    slot.radius = clamp(finiteOr(radius, 4.0), 0.5, 36.0);
    slot.x = finiteOr(x, 0);
    slot.y = finiteOr(y, 0);
    slot.z = finiteOr(z, 0);
    slot.ownerId = ownerId ? String(ownerId) : '';

    slot.flareCoreMat.color.copy(_colHot);
    slot.flareHaloMat.color.copy(_colPrimary);
    slot.shockMat.color.copy(_colPrimary);
    slot.pillarMat.color.copy(_colSecondary);

    slot.flareCoreMat.opacity = 0.78;
    slot.flareHaloMat.opacity = 0.56;
    slot.shockMat.opacity = 0.66;
    slot.pillarMat.opacity = 0.48;

    const r = slot.radius;
    const flareY = clamp(r * 0.34, 0.55, 3.2);
    const flareS = clamp(r * 0.68, 1.1, 8.5);
    slot.g.position.set(slot.x, slot.y, slot.z);

    slot.flareA.position.set(0, flareY, 0);
    slot.flareB.position.set(0, flareY, 0);
    slot.flareC.position.set(0, flareY * 0.38 + 0.12, 0);
    slot.flareA.scale.set(flareS, flareS, 1);
    slot.flareB.scale.set(1, flareS, flareS);
    slot.flareC.scale.set(flareS * 1.12, 1, flareS * 1.12);

    slot.shockRing.scale.set(r * 0.35, 1, r * 0.35);
    slot.pillar.scale.set(r * 0.38, clamp(r * 0.6, 1.4, 5.0), r * 0.38);

    slot.g.visible = true;
  }

  function spawnSlashLine(x, y, z, yaw, pitch, roll, length, width, colorHex, secondaryHex, ownerId, dur = 0.28) {
    if (disposed) return;
    const slot = acquireSlot(slashLinePool);
    resolvePalette(colorHex, secondaryHex);

    slot.active = true;
    slot.t = 0;
    slot.dur = clamp(finiteOr(dur, 0.28), 0.05, 3.0);
    slot.x = finiteOr(x, 0);
    slot.y = finiteOr(y, 0);
    slot.z = finiteOr(z, 0);
    slot.yaw = finiteOr(yaw, 0);
    slot.pitch = finiteOr(pitch, 0);
    slot.roll = finiteOr(roll, 0);
    slot.length = clamp(finiteOr(length, 6.0), 0.6, 48.0);
    slot.width = clamp(finiteOr(width, 1.25), 0.14, 14.0);
    slot.isMartial = slot.length <= 5.2;
    slot.ownerId = ownerId ? String(ownerId) : '';

    slot.auraAMat.color.copy(_colPrimary);
    slot.auraBMat.color.copy(_colSecondary);
    slot.coreMat.color.copy(_colHot);

    slot.auraAMat.opacity = 0.62;
    slot.auraBMat.opacity = 0.40;
    slot.coreMat.opacity = 0.72;

    slot.g.position.set(slot.x, slot.y, slot.z);
    slot.g.rotation.set(slot.pitch, slot.yaw, slot.roll);
    const l0 = slot.length * (slot.isMartial ? 0.42 : 0.34);
    const w0 = slot.width * 0.72;
    const zBow = clamp(slot.length * (slot.isMartial ? 0.42 : 0.36), 0.5, 4.4);
    slot.planeA.position.set(0, 0, 0);
    slot.planeB.position.set(0, 0, 0);
    slot.corePlane.position.set(0, 0, 0.025);
    slot.planeA.scale.set(l0, w0, zBow);
    slot.planeB.scale.set(l0 * 0.96, w0 * 0.82, zBow * 0.92);
    slot.corePlane.scale.set(l0 * 0.95, w0 * 0.42, zBow * 1.02);

    slot.g.visible = true;
  }

  function spawnSwordWave(
    x, y, z, yaw, roll, speed, width, range, primaryHex, coreHex, ownerId, life
  ) {
    if (disposed) return;
    const slot = acquireSlot(swordWavePool);
    resolvePalette(primaryHex, coreHex);

    const safeYaw = finiteOr(yaw, 0);
    const safeRoll = finiteOr(roll, 0);
    const safeSpeed = clamp(finiteOr(speed, 22.0), 1.0, 120.0);
    const safeWidth = clamp(finiteOr(width, 3.6), 0.5, 22.0);
    const safeRange = clamp(finiteOr(range, 24.0), 1.0, 120.0);
    const defaultLife = clamp(safeRange / safeSpeed, 0.18, 6.0);
    const safeLife = (Number.isFinite(life) && life > 0) ? clamp(life, 0.08, 10.0) : defaultLife;

    slot.active = true;
    slot.t = 0;
    slot.dur = safeLife;
    slot.x = finiteOr(x, 0);
    slot.baseY = finiteOr(y, 0);
    slot.y = slot.baseY;
    slot.z = finiteOr(z, 0);
    slot.yaw = safeYaw;
    slot.roll = safeRoll;
    slot.dirX = Math.sin(safeYaw);
    slot.dirZ = Math.cos(safeYaw);
    slot.speed = safeSpeed;
    slot.width = safeWidth;
    slot.range = safeRange;
    slot.dist = 0;
    slot.ownerId = ownerId ? String(ownerId) : '';

    slot.bladeMat.color.copy(_colPrimary);
    slot.coreMat.color.copy(_colHot);
    slot.finMat.color.copy(_colSecondary);
    slot.wakeMat.color.copy(_colPrimary);

    // Smooth zero-pop launch initial state (ramps swiftly in first 10% of life)
    slot.bladeMat.opacity = 0.08;
    slot.coreMat.opacity = 0.10;
    slot.finMat.opacity = 0.05;
    slot.wakeMat.opacity = 0.04;

    const w0 = safeWidth * 0.56;
    const d0 = clamp(safeWidth * 0.42, 0.65, 4.0);
    const h0 = clamp(safeWidth * 0.24, 0.35, 2.2);
    const halfVert0 = 0.5 * w0 * Math.abs(Math.sin(safeRoll));
    const lift0 = halfVert0 > 0.90 ? Math.min(halfVert0 - 0.90, halfVert0 * 0.74) : 0;
    slot.y = slot.baseY + lift0;

    slot.g.position.set(slot.x, slot.y, slot.z);
    slot.g.rotation.set(0, safeYaw, safeRoll);
    slot.bladeMesh.scale.set(w0, h0, d0);
    slot.coreMesh.scale.set(w0 * 0.96, h0 * 1.12, d0 * 0.96);
    slot.finMesh.scale.set(w0 * 0.94, h0 * 1.24, d0 * 0.92);
    slot.wakeMesh.scale.set(w0 * 0.82, h0 * 0.72, d0 * 0.85);
    slot.g.visible = true;
  }

  /* ===== ZERO-ALLOCATION PER-FRAME UPDATE ===== */
  function update(dt, t) {
    if (disposed) return;
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = dt > 0.1 ? 0.1 : dt;
    const time = Number.isFinite(t) ? t : 0;

    // 1. Update Cast Charge Circles (8)
    for (let i = 0; i < chargePool.length; i++) {
      const s = chargePool[i];
      if (!s.active) continue;
      s.t += safeDt;
      if (s.t >= s.dur) {
        s.active = false;
        s.g.visible = false;
        s.followBoss = null;
        continue;
      }

      if (s.followBoss && s.followBoss.pos && Number.isFinite(s.followBoss.pos.x)) {
        s.x = s.followBoss.pos.x;
        s.y = finiteOr(s.followBoss.pos.y, s.y);
        s.z = finiteOr(s.followBoss.pos.z, s.z);
        s.g.position.set(s.x, s.y, s.z);
      }

      const u = clamp(s.t / s.dur, 0, 1);
      const fadeIn = smoothstep(0.0, 0.18, u);
      const fadeOut = 1.0 - smoothstep(0.78, 1.0, u);
      const env = fadeIn * fadeOut;
      const pulse = 0.88 + 0.12 * Math.sin(time * 14.0 + s.seed);

      // Counter-rotating arcane ground sigil rings
      const rOuter = Math.max(0.05, s.radius * (0.86 + 0.22 * (1.0 - sq(1.0 - u))));
      const rInner = Math.max(0.05, s.radius * (0.76 - 0.24 * u));
      s.ringA.scale.set(rOuter, 1, rOuter);
      s.ringB.scale.set(rInner, 1, rInner);
      s.ringA.rotation.y += safeDt * (1.25 + u * 2.4);
      s.ringB.rotation.y -= safeDt * (2.05 + u * 3.2);

      // Contracting vertical energy convergence halo cylinder
      const haloR = Math.max(0.08, s.radius * (1.24 - 0.56 * u));
      const haloH = clamp(s.radius * (0.58 + 0.34 * u), 1.8, 6.8);
      s.haloCyl.scale.set(haloR, haloH, haloR);
      s.haloCyl.rotation.y += safeDt * (2.4 + u * 3.0);

      // Rising rhythmic energy ring pulse
      const cycle = (u * 2.5) % 1.0;
      const riseEnv = Math.sin(cycle * Math.PI);
      const riseR = Math.max(0.08, s.radius * (1.06 - 0.38 * cycle));
      s.riseRing.position.y = 0.10 + cycle * haloH * 0.92;
      s.riseRing.scale.set(riseR, 1, riseR);
      s.riseRing.rotation.y -= safeDt * 1.8;

      // Restrained Wave-15 bloom opacity
      s.ringAMat.opacity = clamp(env * 0.64 * pulse, 0, 0.72);
      s.ringBMat.opacity = clamp(env * 0.56 * (1.06 - 0.06 * pulse), 0, 0.66);
      s.haloMat.opacity = clamp(env * (0.24 + 0.22 * u) * pulse, 0, 0.48);
      s.riseMat.opacity = clamp(env * riseEnv * 0.58, 0, 0.62);
    }

    // 2. Update Afterimage Phantoms (16)
    for (let i = 0; i < phantomPool.length; i++) {
      const s = phantomPool[i];
      if (!s.active) continue;
      s.t += safeDt;
      if (s.t >= s.dur) {
        s.active = false;
        s.g.visible = false;
        continue;
      }

      const u = clamp(s.t / s.dur, 0, 1);
      const inv = 1.0 - u;
      const fade = smoothstep(0.0, 0.08, u) * sq(inv);
      const coreFade = smoothstep(0.0, 0.06, u) * cube(inv);
      const h = s.height;
      const widthRatio = h <= 3.0 ? 0.25 : 0.28;
      const depthRatio = h <= 3.0 ? 0.21 : 0.24;

      const taperW = Math.max(0.05, 1.0 - 0.42 * u);
      const stretchH = 0.94 + 0.16 * u;
      const slipZ = -h * 0.12 * u;
      s.silhouette.position.set(0, h * 0.07 * u, slipZ);
      s.silhouette.scale.set(h * widthRatio * taperW, h * stretchH, h * depthRatio * taperW);

      s.corePrism.position.set(0, h * (0.04 + 0.09 * u), slipZ);
      s.corePrism.scale.set(h * (widthRatio * 0.54) * taperW, h * (0.84 + 0.13 * u), h * (depthRatio * 0.58) * taperW);

      // Twin angled anime speed-streak ribbons whip backward & narrow cleanly
      const streakW = Math.max(0.04, h * 0.22 * (0.25 + 0.75 * inv));
      const streakL = h * (0.74 + 0.50 * u);
      const driftZ = -h * (0.08 + 0.42 * u);
      const driftY = h * 0.16 * u;
      s.streakL.position.set(-h * (0.22 + 0.10 * u), h * 0.46 + driftY, driftZ);
      s.streakL.scale.set(streakL, streakW, 1);
      s.streakR.position.set(h * (0.22 + 0.10 * u), h * 0.54 + driftY, driftZ - h * 0.05);
      s.streakR.scale.set(streakL * 0.94, streakW * 0.92, 1);

      s.silMat.opacity = clamp(fade * 0.42, 0, 0.48);
      s.coreMat.opacity = clamp(coreFade * 0.32, 0, 0.36);
      s.streakLMat.opacity = clamp(fade * 0.50, 0, 0.54);
      s.streakRMat.opacity = clamp(fade * 0.44, 0, 0.48);
    }

    // 3. Update Impact Star-Flares & Shock Rings (12)
    for (let i = 0; i < impactPool.length; i++) {
      const s = impactPool[i];
      if (!s.active) continue;
      s.t += safeDt;
      if (s.t >= s.dur) {
        s.active = false;
        s.g.visible = false;
        continue;
      }

      const u = clamp(s.t / s.dur, 0, 1);
      const inv = 1.0 - u;
      const easeOut = 1.0 - sq(inv);
      const easeFast = 1.0 - cube(inv);
      const r = s.radius;

      // Blazing 4-point star-flare burst (snaps large quickly, then tightens and fades)
      const flareEnv = smoothstep(0.0, 0.10, u) * sq(inv);
      const flareScale = Math.max(0.05, clamp(r * 0.72, 1.2, 8.8) * (0.52 + 0.78 * easeFast) * (0.45 + 0.55 * inv));
      const haloScale = flareScale * (1.16 + 0.24 * easeOut);
      s.flareA.scale.set(flareScale, flareScale, 1);
      s.flareB.scale.set(1, flareScale, flareScale);
      s.flareC.scale.set(haloScale, 1, haloScale);
      s.flareA.rotation.z = s.seed + u * 0.65;
      s.flareB.rotation.x = -s.seed - u * 0.65;
      s.flareC.rotation.y = s.seed + u * 1.45;

      // Expanding arcane ground shock ring
      const ringR = Math.max(0.08, r * (0.30 + 1.12 * easeOut));
      s.shockRing.scale.set(ringR, 1, ringR);
      s.shockRing.rotation.y += safeDt * 2.2;

      // Brief luminous vertical impact pillar
      const pillarR = Math.max(0.06, r * (0.42 * (0.28 + 0.72 * inv)));
      const pillarH = Math.max(0.15, clamp(r * 1.42, 3.0, 11.5) * (0.32 + 0.84 * easeFast));
      s.pillar.scale.set(pillarR, pillarH, pillarR);
      s.pillar.rotation.y += safeDt * 3.4;

      // Restrained Wave-15 bloom opacity
      s.flareCoreMat.opacity = clamp(flareEnv * 0.80, 0, 0.82);
      s.flareHaloMat.opacity = clamp(sq(inv) * 0.54, 0, 0.58);
      s.shockMat.opacity = clamp(sq(inv) * 0.66, 0, 0.68);
      s.pillarMat.opacity = clamp(cube(inv) * 0.48, 0, 0.52);
    }

    // 4. Update Curved 3D Martial Kick/Punch & Greatsword Slash Arcs (16)
    for (let i = 0; i < slashLinePool.length; i++) {
      const s = slashLinePool[i];
      if (!s.active) continue;
      s.t += safeDt;
      if (s.t >= s.dur) {
        s.active = false;
        s.g.visible = false;
        continue;
      }

      const u = clamp(s.t / s.dur, 0, 1);
      const inv = 1.0 - u;
      const whip = 1.0 - cube(inv); // rapid anime whip extension along crescent arc
      const snapThin = smoothstep(0.0, s.isMartial ? 0.11 : 0.14, u) * sq(inv);

      const lenNow = Math.max(0.12, s.length * ((s.isMartial ? 0.38 : 0.30) + 0.84 * whip));
      const widNow = Math.max(0.04, s.width * (0.14 + 1.04 * snapThin));
      const coreWid = Math.max(0.02, s.width * (0.05 + 0.48 * smoothstep(0.0, 0.09, u) * cube(inv)));
      const bowNow = Math.max(0.18, clamp(s.length * (s.isMartial ? 0.44 : 0.38), 0.5, 4.8) * (0.76 + 0.34 * whip));

      // Subtle kinetic whip sweep forward & laterally along the cut
      const shiftX = s.length * 0.065 * (u - 0.38);
      const shiftZ = s.length * (s.isMartial ? 0.055 : 0.045) * whip;
      s.planeA.position.set(shiftX, 0, shiftZ);
      s.planeB.position.set(shiftX, 0, shiftZ);
      s.corePlane.position.set(shiftX, 0, shiftZ + 0.025);

      s.planeA.scale.set(lenNow, widNow, bowNow);
      s.planeB.scale.set(lenNow * 0.96, widNow * 0.78, bowNow * 0.94);
      s.corePlane.scale.set(lenNow * 0.95, coreWid, bowNow * 1.04);

      const fade = smoothstep(0.0, 0.07, u) * sq(inv);
      const coreFade = smoothstep(0.0, 0.05, u) * cube(inv);
      // Wave-15 bloom-safe additive opacity budget (zero whiteout on cyan-white & solar-gold!)
      s.auraAMat.opacity = clamp(fade * 0.64, 0, 0.68);
      s.auraBMat.opacity = clamp(fade * 0.38, 0, 0.42);
      s.coreMat.opacity = clamp(coreFade * 0.72, 0, 0.76);
    }

    // 5. Update Traveling 3D Anime Crescent Sword Waves (14)
    for (let i = 0; i < swordWavePool.length; i++) {
      const s = swordWavePool[i];
      if (!s.active) continue;
      s.t += safeDt;
      if (s.t >= s.dur || s.dist >= s.range * 1.04) {
        s.active = false;
        s.g.visible = false;
        continue;
      }

      const u = clamp(s.t / s.dur, 0, 1);
      // Smooth launch acceleration -> blistering cruise -> aerodynamic fade-glide
      const launchAccel = 0.62 + 0.46 * smoothstep(0.0, 0.20, u);
      const endDecel = 1.0 - 0.18 * smoothstep(0.78, 1.0, u);
      const stepDist = s.speed * launchAccel * endDecel * safeDt;
      const remain = Math.max(0, s.range * 1.04 - s.dist);
      const actualStep = stepDist < remain ? stepDist : remain;

      s.dist += actualStep;
      s.x += s.dirX * actualStep;
      s.z += s.dirZ * actualStep;

      // Unfurl cleanly on launch (0.56 -> 1.00) and expand gracefully across flight (1.00 -> 1.28)
      const unfurl = smoothstep(0.0, 0.12, u);
      const curWidth = Math.max(0.25, s.width * (0.56 + 0.44 * unfurl + 0.28 * u));
      const curDepth = Math.max(0.35, clamp(s.width * 0.54, 0.75, 5.4) * (0.68 + 0.42 * smoothstep(0.0, 0.18, u)));
      const curHeight = Math.max(0.22, clamp(s.width * 0.32, 0.42, 2.8) * (0.66 + 0.42 * smoothstep(0.0, 0.20, u)) * (1.0 - 0.30 * smoothstep(0.72, 1.0, u)));
      const wakeStretch = curDepth * (0.85 + 0.65 * smoothstep(0.0, 0.24, u));

      // Keep steep/vertical crescent tips cleanly skimming above the arena floor (zero underground clipping!)
      const halfVert = 0.5 * curWidth * Math.abs(Math.sin(s.roll));
      const safeLift = halfVert > 0.90 ? Math.min(halfVert - 0.90, halfVert * 0.74) : 0;
      s.y = s.baseY + safeLift;

      s.g.position.set(s.x, s.y, s.z);
      s.bladeMesh.scale.set(curWidth, curHeight, curDepth);
      s.coreMesh.scale.set(curWidth * 0.96, curHeight * 1.14, curDepth * 0.96);
      s.finMesh.scale.set(curWidth * 0.94, curHeight * 1.26, curDepth * 0.94);
      s.wakeMesh.scale.set(curWidth * 0.84, curHeight * 0.78, wakeStretch);

      const fadeIn = smoothstep(0.0, 0.10, u);
      const timeFade = 1.0 - smoothstep(0.70, 1.0, u);
      const distFade = 1.0 - smoothstep(0.80, 1.02, s.dist / s.range);
      const tailEnv = timeFade < distFade ? timeFade : distFade;
      const env = fadeIn * tailEnv;
      const coreTail = sq(1.0 - smoothstep(0.62, 1.0, u));
      const coreEnv = fadeIn * (coreTail < distFade ? coreTail : distFade);
      const shimmer = 0.93 + 0.07 * Math.sin(time * 28.0 + s.seed);

      // Wave-15 bloom-safe layered additive opacities
      s.bladeMat.opacity = clamp(env * 0.66 * shimmer, 0, 0.70);
      s.coreMat.opacity = clamp(coreEnv * 0.76 * (1.04 - 0.04 * shimmer), 0, 0.78);
      s.finMat.opacity = clamp(env * 0.42 * shimmer, 0, 0.46);
      s.wakeMat.opacity = clamp(env * 0.34, 0, 0.38);
    }
  }

  /* ===== CLEAR, STATS & FULL DISPOSAL ===== */
  function clearPool(pool, ownerId) {
    const matchAll = !ownerId;
    const key = matchAll ? '' : String(ownerId);
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i];
      if (matchAll || s.ownerId === key) {
        s.active = false;
        s.g.visible = false;
        s.ownerId = '';
        if ('followBoss' in s) s.followBoss = null;
      }
    }
  }

  function clear(ownerId = null) {
    clearPool(chargePool, ownerId);
    clearPool(phantomPool, ownerId);
    clearPool(impactPool, ownerId);
    clearPool(slashLinePool, ownerId);
    clearPool(swordWavePool, ownerId);
  }

  function clearOwner(ownerId = null) {
    clear(ownerId);
  }

  function countActive(pool) {
    let n = 0;
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].active) n++;
    }
    return n;
  }

  function getStats() {
    const activeCharges = countActive(chargePool);
    const activePhantoms = countActive(phantomPool);
    const activeImpacts = countActive(impactPool);
    const activeSlashLines = countActive(slashLinePool);
    const activeSwordWaves = countActive(swordWavePool);
    return {
      activeCharges,
      activePhantoms,
      activeImpacts,
      activeSlashLines,
      activeSwordWaves,
      totalActive: activeCharges + activePhantoms + activeImpacts + activeSlashLines + activeSwordWaves
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clear(null);

    if (root.parent && typeof root.parent.remove === 'function') {
      root.parent.remove(root);
    } else if (scene && typeof scene.remove === 'function') {
      scene.remove(root);
    }

    for (let i = 0; i < trackedGeos.length; i++) {
      if (trackedGeos[i] && typeof trackedGeos[i].dispose === 'function') {
        trackedGeos[i].dispose();
      }
    }
    trackedGeos.length = 0;

    for (let i = 0; i < trackedMats.length; i++) {
      if (trackedMats[i] && typeof trackedMats[i].dispose === 'function') {
        trackedMats[i].dispose();
      }
    }
    trackedMats.length = 0;

    const texList = [magicCircleTex, slashArcTex, beamScrollTex, vortexPoolTex, flareTex, swordWaveTex];
    for (let i = 0; i < texList.length; i++) {
      if (texList[i] && typeof texList[i].dispose === 'function') {
        texList[i].dispose();
      }
    }
  }

  return {
    textures,
    root,
    spawnCastCharge,
    spawnAfterimage,
    spawnImpactBurst,
    spawnSlashLine,
    spawnSwordWave,
    update,
    clear,
    clearOwner,
    getStats,
    dispose
  };
}
