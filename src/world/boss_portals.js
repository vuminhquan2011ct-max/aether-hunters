// Dedicated Raid Boss Teleport Portals & Isolated Private Pocket-Dimension Arenas
// Owns: 5 themed Overworld Raid Teleport Portal Gates + 5 isolated Private Boss Colosseum Arenas
//       (kurogane, leviathan, titan, ignis, aetherion), procedural 512x512 floor & 512x160 banner textures,
//       NaN-safe GLSL vortex / barrier / sky-dome / beacon shaders (pure multiplication, no exponentiation),
//       walk-in & [E] portal interaction, dimensional transition FX, and clean full disposal.

export const PRIVATE_BOSS_ARENAS = {
  kurogane:  { id: 'kurogane',  name: 'Huyết Nguyệt Cổ Điện',   bossName: 'Kiếm Thánh Hắc Ám · Kurogane',   stars: '★★★★★',    biome: 1, x: 2400, z: -2400, floorY: 120.0, radius: 30, color: 0xff2a55, secondary: 0x9b30ff, fogHex: 0x241438, skyTintHex: 0x3b1854, ambientHex: 0xc292ff, fogBlend: 0.52 },
  leviathan: { id: 'leviathan', name: 'Thánh Điện Biển Sâu',    bossName: 'Hải Long Vương · Deep Sea King', stars: '★★★★★',    biome: 2, x: 3200, z: -2400, floorY: 120.0, radius: 30, color: 0x38d8ff, secondary: 0x9ef8ff, fogHex: 0x103854, skyTintHex: 0x1a6894, ambientHex: 0x9ef0ff, fogBlend: 0.46 },
  titan:     { id: 'titan',     name: 'Thiên Đàn Thái Dương',   bossName: 'Cự Thần Thái Cổ · Solaris Titan',stars: '★★★★★+',   biome: 3, x: 4000, z: -2400, floorY: 120.0, radius: 30, color: 0xffc838, secondary: 0xfff0a0, fogHex: 0x483824, skyTintHex: 0x8a642c, ambientHex: 0xffe6a8, fogBlend: 0.36 },
  ignis:     { id: 'ignis',     name: 'Lò Luyện Hắc Hỏa',       bossName: 'Dragon Nemesis',                  stars: '★★★★★★',   biome: 4, x: 4800, z: -2400, floorY: 120.0, radius: 30, color: 0xff5218, secondary: 0xffae2b, fogHex: 0x3d1410, skyTintHex: 0x6e2012, ambientHex: 0xff9b66, fogBlend: 0.54 },
  aetherion: { id: 'aetherion', name: 'Hư Không Thiên Đỉnh',    bossName: 'Cổ Long Vực Thẳm · Aetherion',   stars: '★★★★★★★',  biome: 5, x: 5600, z: -2400, floorY: 120.0, radius: 32, color: 0xb84aff, secondary: 0xffd25a, fogHex: 0x201242, skyTintHex: 0x381c74, ambientHex: 0xd4a4ff, fogBlend: 0.56 },
};

const ARENA_ORDER = ['kurogane', 'leviathan', 'titan', 'ignis', 'aetherion'];

const FALLBACK_OVERWORLD_POS = {
  kurogane:  { x: -60,  z: -290, floorY: 8.5 },
  leviathan: { x: 245,  z: 185,  floorY: -0.85 },
  titan:     { x: 360,  z: -340, floorY: 28.0 },
  ignis:     { x: -360, z: 320,  floorY: 14.0 },
  aetherion: { x: -480, z: -540, floorY: 36.0 },
};

const THEME_PALETTES = {
  kurogane: {
    stone: 0x241930,
    trim: 0x4a2448,
    floorBase: '#181022',
    floorTile: '#261836',
    floorStroke: '#52295c',
    runeMain: '#ff3666',
    runeSub: '#b45cff',
    skyTop: 0x0b0518,
    skyMid: 0x2a103f,
    skyBot: 0x5c1738,
    hexCss: '#ff3666',
    secCss: '#b45cff',
  },
  leviathan: {
    stone: 0x16324a,
    trim: 0x245878,
    floorBase: '#0b2238',
    floorTile: '#123554',
    floorStroke: '#256c94',
    runeMain: '#38e4ff',
    runeSub: '#b2fbff',
    skyTop: 0x05182c,
    skyMid: 0x0f4064,
    skyBot: 0x1f7fa6,
    hexCss: '#38e4ff',
    secCss: '#a4f8ff',
  },
  titan: {
    stone: 0x4b3c28,
    trim: 0x8d6c34,
    floorBase: '#2a2216',
    floorTile: '#3e3220',
    floorStroke: '#7a6134',
    runeMain: '#ffd24c',
    runeSub: '#fff4b8',
    skyTop: 0x24190d,
    skyMid: 0x62451c,
    skyBot: 0xb08036,
    hexCss: '#ffd24c',
    secCss: '#fff2a6',
  },
  ignis: {
    stone: 0x281816,
    trim: 0x5c2418,
    floorBase: '#1c0f0d',
    floorTile: '#2e1612',
    floorStroke: '#6e2816',
    runeMain: '#ff5a1f',
    runeSub: '#ffbc42',
    skyTop: 0x180706,
    skyMid: 0x48140d,
    skyBot: 0x8f2b12,
    hexCss: '#ff5a1f',
    secCss: '#ffbc42',
  },
  aetherion: {
    stone: 0x211638,
    trim: 0x523280,
    floorBase: '#130c24',
    floorTile: '#20153d',
    floorStroke: '#4d3285',
    runeMain: '#c45cff',
    runeSub: '#ffd966',
    skyTop: 0x090418,
    skyMid: 0x241252,
    skyBot: 0x4c2488,
    hexCss: '#c45cff',
    secCss: '#ffd966',
  },
};

/* ===== GEOMETRY SANITIZATION & ZERO-DEPENDENCY MERGE ===== */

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

function mergeBufferGeometries(THREE, parts) {
  const expanded = [];
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i].index ? parts[i].toNonIndexed() : parts[i].clone();
    sanitizeGeometry(THREE, g);
    expanded.push(g);
    totalVerts += g.attributes.position.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const norArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let offset = 0;
  for (let i = 0; i < expanded.length; i++) {
    const g = expanded[i];
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    const c = p.count;
    for (let k = 0; k < c; k++) {
      const o3 = (offset + k) * 3;
      const o2 = (offset + k) * 2;
      posArr[o3] = p.getX(k);
      posArr[o3 + 1] = p.getY(k);
      posArr[o3 + 2] = p.getZ(k);
      norArr[o3] = n.getX(k);
      norArr[o3 + 1] = n.getY(k);
      norArr[o3 + 2] = n.getZ(k);
      uvArr[o2] = u.getX(k);
      uvArr[o2 + 1] = u.getY(k);
    }
    offset += c;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return sanitizeGeometry(THREE, merged);
}

/* ===== PROCEDURAL TEXTURE HELPERS (WITH HEADLESS FALLBACK) ===== */

function makeCanvas2D(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext && c.getContext('2d');
    if (g) return { canvas: c, g };
  }
  return null;
}

function makeFallbackDataTexture(THREE, hexA, hexB) {
  const sz = 16;
  const data = new Uint8Array(sz * sz * 4);
  const cA = new THREE.Color(hexA);
  const cB = new THREE.Color(hexB);
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const dx = (x / (sz - 1)) * 2 - 1;
      const dy = (y / (sz - 1)) * 2 - 1;
      const r = Math.min(1, Math.hypot(dx, dy));
      const idx = (y * sz + x) * 4;
      data[idx] = Math.round((cA.r * (1 - r) + cB.r * r) * 255);
      data[idx + 1] = Math.round((cA.g * (1 - r) + cB.g * r) * 255);
      data[idx + 2] = Math.round((cA.b * (1 - r) + cB.b * r) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeArenaFloorTexture(THREE, arena, pal) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, arena.color, pal.stone);
  const { canvas, g } = c2d;
  const cx = 256, cy = 256;

  // Radial masonry base
  const bg = g.createRadialGradient(cx, cy, 18, cx, cy, 256);
  bg.addColorStop(0, pal.floorTile);
  bg.addColorStop(0.68, pal.floorBase);
  bg.addColorStop(1, '#09070d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 512);

  // Subtle concentric stone slabs & radial seams
  g.strokeStyle = pal.floorStroke;
  g.lineWidth = 2;
  const rings = [52, 102, 152, 198, 232, 248];
  for (let i = 0; i < rings.length; i++) {
    g.beginPath();
    g.arc(cx, cy, rings[i], 0, Math.PI * 2);
    g.stroke();
  }
  const spokes = arena.id === 'titan' ? 12 : arena.id === 'aetherion' ? 16 : 12;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    g.lineTo(cx + Math.cos(a) * 248, cy + Math.sin(a) * 248);
    g.stroke();
  }

  // Thematic surface details
  if (arena.id === 'ignis') {
    // Cracked magma veins radiating from core
    g.strokeStyle = pal.runeMain;
    g.globalAlpha = 0.72;
    g.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      let a = (i / 10) * Math.PI * 2 + 0.15;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
      for (let s = 1; s <= 5; s++) {
        const rr = 34 + s * 40;
        const jitter = ((i * 7 + s * 13) % 5 - 2) * 0.06;
        g.lineTo(cx + Math.cos(a + jitter) * rr, cy + Math.sin(a + jitter) * rr);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (arena.id === 'leviathan') {
    // Flowing ripple arcs
    g.strokeStyle = pal.runeMain;
    g.globalAlpha = 0.35;
    g.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.arc(cx, cy, 78 + (i % 3) * 44, a0, a0 + 0.85);
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (arena.id === 'kurogane') {
    // Crescent blood-moon emblem in center
    g.fillStyle = pal.runeMain;
    g.globalAlpha = 0.32;
    g.beginPath();
    g.arc(cx, cy, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pal.floorTile;
    g.globalAlpha = 0.95;
    g.beginPath();
    g.arc(cx + 15, cy - 8, 36, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  } else if (arena.id === 'titan') {
    // Golden solar compass star
    g.strokeStyle = pal.runeMain;
    g.globalAlpha = 0.65;
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rr = i % 2 === 0 ? 116 : 58;
      if (i === 0) g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
    g.stroke();
    g.globalAlpha = 1;
  } else if (arena.id === 'aetherion') {
    // Interlocking astral hexagrams
    g.strokeStyle = pal.runeSub;
    g.globalAlpha = 0.65;
    g.lineWidth = 2.2;
    for (let rot = 0; rot < 2; rot++) {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rot * (Math.PI / 6);
        const rr = 148;
        if (i === 0) g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        else g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      g.closePath();
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // Luminous radial magic seal rings
  g.strokeStyle = pal.runeMain;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cy, 198, 0, Math.PI * 2);
  g.stroke();

  g.strokeStyle = pal.runeSub;
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(cx, cy, 188, 0, Math.PI * 2);
  g.stroke();

  g.beginPath();
  g.arc(cx, cy, 52, 0, Math.PI * 2);
  g.stroke();

  // Outer perimeter runic glyphs (24 glowing ticks around rim)
  g.fillStyle = pal.runeSub;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 216;
    const ry = cy + Math.sin(a) * 216;
    g.save();
    g.translate(rx, ry);
    g.rotate(a + Math.PI * 0.5);
    g.fillRect(-5, -2.5, 10, 5);
    if (i % 2 === 0) {
      g.fillStyle = pal.runeMain;
      g.fillRect(-2, -9, 4, 18);
      g.fillStyle = pal.runeSub;
    }
    g.restore();
  }

  // Outer beveled curb glow
  g.strokeStyle = pal.runeMain;
  g.lineWidth = 7;
  g.beginPath();
  g.arc(cx, cy, 246, 0, Math.PI * 2);
  g.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makePortalBannerTexture(THREE, header, title, subline, hexCss, secCss) {
  const c2d = makeCanvas2D(512, 160);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x161224, 0xffffff);
  const { canvas, g } = c2d;

  g.clearRect(0, 0, 512, 160);

  // Dark glass panel with bevelled corners
  const grad = g.createLinearGradient(0, 8, 0, 152);
  grad.addColorStop(0, 'rgba(14, 10, 26, 0.90)');
  grad.addColorStop(0.5, 'rgba(22, 14, 38, 0.86)');
  grad.addColorStop(1, 'rgba(10, 8, 20, 0.92)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(26, 12);
  g.lineTo(486, 12);
  g.lineTo(500, 28);
  g.lineTo(500, 132);
  g.lineTo(486, 148);
  g.lineTo(26, 148);
  g.lineTo(12, 132);
  g.lineTo(12, 28);
  g.closePath();
  g.fill();

  // Glowing outer & inner border
  g.strokeStyle = hexCss;
  g.lineWidth = 3.5;
  g.stroke();

  g.strokeStyle = secCss;
  g.globalAlpha = 0.55;
  g.lineWidth = 1.4;
  g.strokeRect(20, 20, 472, 120);
  g.globalAlpha = 1;

  // Header line
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secCss;
  g.fillText(header, 256, 40);

  // Main boss / portal name
  g.font = '800 26px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#06040b';
  g.fillText(title, 258, 82);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80);

  // Subline (stars + prompt)
  g.font = '700 19px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = hexCss;
  g.fillText(subline, 256, 122);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY) ===== */

function createVortexMaterial(THREE, primaryHex, secondaryHex, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(primaryHex) },
      uColB: { value: new THREE.Color(secondaryHex) },
      uCore: { value: new THREE.Color(isReturn ? 0x062824 : 0x090414) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform vec3 uCore;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        float sw1 = sin(angle * 3.0 - r * 11.5 + uTime * 2.8) * 0.5 + 0.5;
        float sw2 = sin(angle * 5.0 + r * 16.0 - uTime * 3.8) * 0.5 + 0.5;
        float sw3 = cos(angle * 2.0 - r * 7.2 + uTime * 1.9) * 0.5 + 0.5;
        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;

        float ringPulse = sin(r * 19.0 - uTime * 4.4) * 0.5 + 0.5;
        ringPulse = ringPulse * ringPulse;

        float coreMask = smoothstep(0.06, 0.58, r);
        float innerGlow = 1.0 - smoothstep(0.0, 0.42, r);
        float rim = smoothstep(0.56, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.65 + ringPulse * 0.35);
        vec3 col = mix(uCore, swirlCol, coreMask * (0.55 + 0.45 * sw1Sq));
        col += uColA * (sw3 * 0.28 + ringPulse * 0.22) * coreMask;
        col += uColB * (rim * 1.28 + innerGlow * innerGlow * 0.36);
        col = min(col, vec3(1.55));

        float alpha = (0.76 + 0.22 * rim + 0.12 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

function createSkyBeamMaterial(THREE, primaryHex, secondaryHex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(primaryHex) },
      uColB: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying vec2 vUv;
      void main() {
        float yFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));
        float rib1 = sin(vUv.x * 18.8495 + vUv.y * 9.0 - uTime * 2.4) * 0.5 + 0.5;
        float rib2 = sin(vUv.x * 31.4159 - vUv.y * 14.0 - uTime * 3.2) * 0.5 + 0.5;
        float rib = rib1 * rib1 * 0.65 + rib2 * rib2 * 0.35;
        vec3 col = mix(uColA, uColB, rib * 0.65) * (0.45 + 0.55 * rib);
        col = min(col, vec3(1.35));
        float alpha = yFade * (0.12 + 0.20 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
      }
    `,
  });
}

function createBarrierMaterial(THREE, primaryHex, secondaryHex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(primaryHex) },
      uColB: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying vec2 vUv;
      void main() {
        float invY = clamp(1.0 - vUv.y, 0.0, 1.0);
        float botGlow = invY * invY * invY;
        float wave1 = sin(vUv.x * 75.3982 + uTime * 1.4) * 0.5 + 0.5;
        float wave2 = sin(vUv.y * 16.0 - uTime * 2.5) * 0.5 + 0.5;
        float lattice = smoothstep(0.62, 0.96, wave1 * wave2);
        float topRim = smoothstep(0.88, 0.96, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
        float pulse = 0.82 + 0.18 * sin(uTime * 2.2 + vUv.x * 12.5664);

        vec3 col = mix(uColA, uColB, lattice * 0.72 + topRim * 0.8);
        col = min(col * (0.75 + 0.55 * lattice + 0.4 * botGlow), vec3(1.45));
        float alpha = (0.06 + 0.24 * botGlow + 0.16 * lattice + 0.22 * topRim) * pulse;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.48));
      }
    `,
  });
}

function createArenaSkyMaterial(THREE, pal, primaryHex) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTopCol: { value: new THREE.Color(pal.skyTop) },
      uMidCol: { value: new THREE.Color(pal.skyMid) },
      uBotCol: { value: new THREE.Color(pal.skyBot) },
      uAccent: { value: new THREE.Color(primaryHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        float l = length(position);
        vDir = (l > 0.0001) ? (position / l) : vec3(0.0, 1.0, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopCol;
      uniform vec3 uMidCol;
      uniform vec3 uBotCol;
      uniform vec3 uAccent;
      varying vec3 vDir;
      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        float upperT = smoothstep(0.0, 0.72, h);
        float lowerT = smoothstep(-0.45, 0.08, h);
        vec3 col = mix(uBotCol * 0.55, uBotCol, lowerT);
        col = mix(col, uMidCol, smoothstep(-0.04, 0.28, h));
        col = mix(col, uTopCol, upperT);

        // Horizon glow band
        float hBand = 1.0 - clamp(abs(h - 0.02) * 3.8, 0.0, 1.0);
        hBand = hBand * hBand;
        col += uAccent * (hBand * 0.28);

        // Subtle animated dimensional nebula ribbons
        float az = (length(d.xz) > 0.0002) ? atan(d.z, d.x) : 0.0;
        float neb1 = sin(az * 4.0 + h * 7.5 + uTime * 0.35) * 0.5 + 0.5;
        float neb2 = cos(az * 7.0 - h * 10.0 - uTime * 0.25) * 0.5 + 0.5;
        float nebMask = smoothstep(0.04, 0.42, h) * (1.0 - smoothstep(0.55, 0.94, h));
        float neb = neb1 * neb1 * neb2 * nebMask;
        col += uAccent * (neb * 0.32);

        // Soft upper-hemisphere starlight shimmer
        float st1 = sin(az * 37.0 + h * 53.0) * sin(az * 29.0 - h * 41.0);
        float star = smoothstep(0.92, 0.99, st1) * smoothstep(0.18, 0.65, h);
        float tw = 0.65 + 0.35 * sin(uTime * 2.4 + az * 11.0);
        col += vec3(0.95, 0.96, 1.0) * (star * tw * 0.75);

        gl_FragColor = vec4(min(col, vec3(1.35)), 1.0);
      }
    `,
  });
}

/* ===== MAIN SYSTEM FACTORY ===== */

export function createBossPortalSystem(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createBossPortalSystem requires ctx.THREE');

  const scene = ctx.scene || null;
  const P = ctx.P || null;
  const G = ctx.G || null;
  const CAM = ctx.CAM || null;
  const loco = ctx.loco || null;
  const toonFn = typeof ctx.toon === 'function' ? ctx.toon : null;
  const groundY = typeof ctx.groundY === 'function' ? ctx.groundY : null;
  const WATER_Y = Number.isFinite(ctx.WATER_Y) ? ctx.WATER_Y : -1.2;
  const updateTerrain = typeof ctx.updateTerrain === 'function' ? ctx.updateTerrain : null;
  const burst = typeof ctx.burst === 'function' ? ctx.burst : null;
  const toast = typeof ctx.toast === 'function' ? ctx.toast : null;
  const logMsg = typeof ctx.logMsg === 'function' ? ctx.logMsg : null;
  const addShake = typeof ctx.addShake === 'function' ? ctx.addShake : null;
  const onEnterArena = typeof ctx.onEnterArena === 'function' ? ctx.onEnterArena : null;
  const onExitArena = typeof ctx.onExitArena === 'function' ? ctx.onExitArena : null;

  // Resource tracking for 100% leak-free dispose()
  const ownedGeos = [];
  const ownedMats = [];
  const ownedTexs = [];
  const rootGroups = [];
  const pendingTimers = new Set();

  const trackGeo = (g) => { if (g) { sanitizeGeometry(THREE, g); ownedGeos.push(g); } return g; };
  const trackMat = (m) => { if (m) ownedMats.push(m); return m; };
  const trackTex = (t) => { if (t) ownedTexs.push(t); return t; };

  function makeSurfaceMat(hex, extra = {}) {
    if (toonFn) {
      return trackMat(toonFn(hex, extra));
    }
    return trackMat(new THREE.MeshStandardMaterial(Object.assign({
      color: hex,
      roughness: 0.72,
      metalness: 0.18,
    }, extra)));
  }

  function makeGlowMat(hex, opacity = 1.0) {
    return trackMat(new THREE.MeshBasicMaterial({
      color: hex,
      transparent: opacity < 0.999,
      opacity,
      depthWrite: opacity >= 0.999,
      side: THREE.DoubleSide,
    }));
  }

  // Normalize ctx.BOSS_ARENAS (supports Array OR keyed object OR omitted)
  const overworldMap = new Map();
  if (Array.isArray(ctx.BOSS_ARENAS)) {
    for (let i = 0; i < ctx.BOSS_ARENAS.length; i++) {
      const entry = ctx.BOSS_ARENAS[i];
      if (entry && entry.id) overworldMap.set(entry.id, entry);
    }
  } else if (ctx.BOSS_ARENAS && typeof ctx.BOSS_ARENAS === 'object') {
    for (const k of Object.keys(ctx.BOSS_ARENAS)) {
      const entry = ctx.BOSS_ARENAS[k];
      if (entry) overworldMap.set(entry.id || k, entry);
    }
  }

  // Build merged reusable stone geometry for Overworld Portal Gate (dais + steps + twin pillars + arch + keystone)
  function buildOverworldGateStoneGeo(isWaterPortal) {
    const parts = [];
    const skirtH = isWaterPortal ? 3.2 : 2.2;

    // Octagonal stone dais with deep skirt anchored into terrain/water
    const dais = new THREE.CylinderGeometry(5.2, 5.8, skirtH, 8);
    dais.translate(0, 0.36 - skirtH * 0.5, 0);
    parts.push(dais);

    // Raised inner dais step
    const innerStep = new THREE.CylinderGeometry(3.85, 4.2, 0.28, 8);
    innerStep.translate(0, 0.50, 0);
    parts.push(innerStep);

    // Front landing ramp / coral-stone steps toward +Z so player approaches smoothly
    const frontStep = new THREE.BoxGeometry(4.4, 0.36, 2.8);
    frontStep.translate(0, 0.18, 4.9);
    parts.push(frontStep);

    // Twin ornate fluted pillars + plinths + flared capitals
    for (const sx of [-2.85, 2.85]) {
      const plinth = new THREE.BoxGeometry(1.32, 0.85, 1.32);
      plinth.translate(sx, 0.96, 0);
      parts.push(plinth);

      const shaft = new THREE.CylinderGeometry(0.42, 0.54, 4.2, 8);
      shaft.translate(sx, 3.25, 0);
      parts.push(shaft);

      const cap = new THREE.BoxGeometry(1.22, 0.42, 1.22);
      cap.translate(sx, 5.28, 0);
      parts.push(cap);

      // Flanking ceremonial brazier pedestals
      const brazier = new THREE.CylinderGeometry(0.36, 0.48, 1.45, 6);
      brazier.translate(sx * 1.42, 1.05, 1.85);
      parts.push(brazier);
    }

    // Curved monumental arch (reaches ~6.8m..7.1m tall)
    const arch = new THREE.TorusGeometry(2.85, 0.36, 8, 22, Math.PI);
    arch.translate(0, 4.15, 0);
    parts.push(arch);

    // Sculpted arched keystone crown
    const keystone = new THREE.OctahedronGeometry(0.68, 0);
    keystone.scale(0.95, 1.35, 0.65);
    keystone.translate(0, 7.05, 0);
    parts.push(keystone);

    const merged = mergeBufferGeometries(THREE, parts);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return trackGeo(merged);
  }

  // Build merged reusable stone geometry for Private Arena Return Portal Gate
  function buildReturnGateStoneGeo() {
    const parts = [];
    const base = new THREE.CylinderGeometry(3.4, 3.85, 0.38, 8);
    base.translate(0, 0.19, 0);
    parts.push(base);

    for (const sx of [-2.15, 2.15]) {
      const plinth = new THREE.BoxGeometry(0.92, 0.62, 0.92);
      plinth.translate(sx, 0.65, 0);
      parts.push(plinth);

      const shaft = new THREE.CylinderGeometry(0.30, 0.38, 3.2, 8);
      shaft.translate(sx, 2.45, 0);
      parts.push(shaft);
    }

    const arch = new THREE.TorusGeometry(2.15, 0.26, 8, 20, Math.PI);
    arch.translate(0, 3.15, 0);
    parts.push(arch);

    const crown = new THREE.OctahedronGeometry(0.46, 0);
    crown.scale(0.9, 1.3, 0.65);
    crown.translate(0, 5.45, 0);
    parts.push(crown);

    const merged = mergeBufferGeometries(THREE, parts);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return trackGeo(merged);
  }

  // Shared geometries across portals & arenas
  const sharedLandGateGeo = buildOverworldGateStoneGeo(false);
  const sharedWaterGateGeo = buildOverworldGateStoneGeo(true);
  const sharedReturnGateGeo = buildReturnGateStoneGeo();
  const sharedVortexGeo = trackGeo(new THREE.CircleGeometry(2.6, 36));
  const sharedReturnVortexGeo = trackGeo(new THREE.CircleGeometry(1.95, 32));
  const sharedOuterHaloGeo = trackGeo(new THREE.TorusGeometry(3.22, 0.085, 8, 40));
  const sharedInnerHaloGeo = trackGeo(new THREE.TorusGeometry(2.74, 0.055, 8, 36));
  const sharedReturnHaloGeo = trackGeo(new THREE.TorusGeometry(2.38, 0.065, 8, 32));
  const sharedShardGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
  const sharedSkyBeamGeo = trackGeo(new THREE.CylinderGeometry(0.72, 2.05, 28, 18, 1, true));
  const sharedSkyDomeGeo = trackGeo(new THREE.SphereGeometry(160, 26, 16));
  const sharedMonolithGeo = trackGeo(new THREE.ConeGeometry(3.2, 22, 6));

  // Reusable temporary transform objects for InstancedMesh setup
  const _dummy = new THREE.Object3D();

  // Build 12 thematic perimeter pillars for a private arena (3 InstancedMeshes = 3 draw calls total!)
  function buildArenaPillars(arenaGroup, arena, pal, stoneMat, trimMat, glowMat) {
    const count = 12;
    const r = arena.radius + 0.35;
    let shaftGeo, capGeo, coreGeo;

    if (arena.id === 'kurogane') {
      // Blood-moon torii/lantern pillars
      shaftGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 8.6, 8));
      capGeo = trackGeo(new THREE.BoxGeometry(3.2, 0.48, 0.95));
      coreGeo = trackGeo(new THREE.OctahedronGeometry(0.56, 0));
    } else if (arena.id === 'leviathan') {
      // Glowing aqua coral crystal spires
      shaftGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.95, 9.2, 6));
      capGeo = trackGeo(new THREE.ConeGeometry(0.75, 3.2, 6));
      coreGeo = trackGeo(new THREE.OctahedronGeometry(0.62, 0));
    } else if (arena.id === 'titan') {
      // Golden starstone sundial columns
      shaftGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.78, 9.0, 10));
      capGeo = trackGeo(new THREE.CylinderGeometry(1.18, 0.82, 0.78, 10));
      coreGeo = trackGeo(new THREE.IcosahedronGeometry(0.66, 0));
    } else if (arena.id === 'ignis') {
      // Jagged volcanic obsidian spikes + lava crystals
      shaftGeo = trackGeo(new THREE.ConeGeometry(1.12, 10.2, 5));
      capGeo = trackGeo(new THREE.ConeGeometry(0.62, 2.8, 5));
      coreGeo = trackGeo(new THREE.OctahedronGeometry(0.64, 0));
    } else {
      // Fractured amethyst monoliths + arcane halo rings
      shaftGeo = trackGeo(new THREE.CylinderGeometry(0.64, 0.86, 9.6, 6));
      capGeo = trackGeo(new THREE.TorusGeometry(1.05, 0.12, 6, 18));
      coreGeo = trackGeo(new THREE.OctahedronGeometry(0.72, 0));
    }

    const shaftIM = new THREE.InstancedMesh(shaftGeo, stoneMat, count);
    const capIM = new THREE.InstancedMesh(capGeo, trimMat, count);
    const coreIM = new THREE.InstancedMesh(coreGeo, glowMat, count);
    shaftIM.castShadow = false;
    shaftIM.receiveShadow = true;
    capIM.castShadow = false;
    capIM.receiveShadow = false;
    coreIM.castShadow = false;
    coreIM.receiveShadow = false;

    for (let i = 0; i < count; i++) {
      // Skip placing a pillar squarely in front of the Return Portal at angle = PI/2 (z = +r)
      // Shift by PI/12 so pillars frame the Return Portal symmetrically!
      const ang = (i / count) * Math.PI * 2 + Math.PI / count;
      const px = Math.cos(ang) * r;
      const pz = Math.sin(ang) * r;
      const faceCenter = Math.atan2(-px, -pz);

      // Pillar shaft
      _dummy.position.set(px, arena.id === 'ignis' ? 4.8 : 4.2, pz);
      _dummy.rotation.set(0, faceCenter, arena.id === 'ignis' ? ((i % 2 ? 1 : -1) * 0.08) : 0);
      _dummy.scale.set(1, 0.92 + (i % 3) * 0.09, 1);
      _dummy.updateMatrix();
      shaftIM.setMatrixAt(i, _dummy.matrix);

      // Pillar cap / crown
      if (arena.id === 'aetherion') {
        _dummy.position.set(px, 10.3 + (i % 2) * 0.5, pz);
        _dummy.rotation.set(Math.PI * 0.5, 0, ang);
        _dummy.scale.set(1, 1, 1);
      } else if (arena.id === 'ignis') {
        _dummy.position.set(px, 9.9, pz);
        _dummy.rotation.set(Math.PI, faceCenter, 0);
        _dummy.scale.set(1, 1, 1);
      } else if (arena.id === 'leviathan') {
        _dummy.position.set(px, 9.6, pz);
        _dummy.rotation.set(0, faceCenter, 0);
        _dummy.scale.set(1, 1, 1);
      } else {
        _dummy.position.set(px, 8.75, pz);
        _dummy.rotation.set(0, faceCenter, 0);
        _dummy.scale.set(1, 1, 1);
      }
      _dummy.updateMatrix();
      capIM.setMatrixAt(i, _dummy.matrix);

      // Glowing lantern / crystal / solar orb core
      const coreY = arena.id === 'kurogane' ? 7.65 : arena.id === 'ignis' ? 11.4 : 10.65;
      _dummy.position.set(px, coreY, pz);
      _dummy.rotation.set(0.3, ang, 0.25);
      _dummy.scale.set(1, arena.id === 'kurogane' ? 1.35 : 1.15, 1);
      _dummy.updateMatrix();
      coreIM.setMatrixAt(i, _dummy.matrix);
    }

    shaftIM.instanceMatrix.needsUpdate = true;
    capIM.instanceMatrix.needsUpdate = true;
    coreIM.instanceMatrix.needsUpdate = true;

    arenaGroup.add(shaftIM, capIM, coreIM);
  }

  // Build dramatic overhead centerpiece per boss dimension (1-2 draw calls)
  function buildArenaCenterpiece(arenaGroup, arena, glowPrimaryMat, glowSecondaryMat) {
    const animParts = [];
    if (arena.id === 'kurogane') {
      // Giant Crimson Blood Moon + Dark Eclipse Ring behind boss (-Z)
      const moonGeo = trackGeo(new THREE.CircleGeometry(14, 36));
      const moon = new THREE.Mesh(moonGeo, glowPrimaryMat);
      moon.position.set(0, 26, -68);
      arenaGroup.add(moon);

      const haloGeo = trackGeo(new THREE.TorusGeometry(16.2, 0.52, 8, 48));
      const halo = new THREE.Mesh(haloGeo, glowSecondaryMat);
      halo.position.set(0, 26, -67.2);
      arenaGroup.add(halo);
      animParts.push({ obj: halo, spinZ: 0.22 });
    } else if (arena.id === 'leviathan') {
      // Twin luminous abyssal ocean rings hovering overhead
      const r1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(20, 0.42, 8, 48)), glowPrimaryMat);
      r1.position.set(0, 24, 0);
      r1.rotation.set(Math.PI * 0.44, 0.15, 0);
      arenaGroup.add(r1);

      const r2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(25, 0.28, 8, 48)), glowSecondaryMat);
      r2.position.set(0, 29, 0);
      r2.rotation.set(Math.PI * 0.56, -0.18, 0);
      arenaGroup.add(r2);
      animParts.push({ obj: r1, spinZ: 0.24 }, { obj: r2, spinZ: -0.18 });
    } else if (arena.id === 'titan') {
      // Golden Solaris Astrolabe Gyro-Rings overhead
      const g1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(19, 0.55, 8, 48)), glowPrimaryMat);
      g1.position.set(0, 26, 0);
      g1.rotation.set(Math.PI * 0.42, 0, 0);
      arenaGroup.add(g1);

      const g2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(14.5, 0.36, 8, 44)), glowSecondaryMat);
      g2.position.set(0, 26, 0);
      g2.rotation.set(Math.PI * 0.58, 0.3, 0);
      arenaGroup.add(g2);
      animParts.push({ obj: g1, spinZ: 0.28, spinY: 0.14 }, { obj: g2, spinZ: -0.34, spinX: 0.12 });
    } else if (arena.id === 'ignis') {
      // Burning Blackfire Caldera Crown overhead
      const crown = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(22, 0.65, 8, 40)), glowPrimaryMat);
      crown.position.set(0, 24, 0);
      crown.rotation.x = Math.PI * 0.5;
      arenaGroup.add(crown);

      const emberRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(17.5, 0.30, 8, 36)), glowSecondaryMat);
      emberRing.position.set(0, 20.5, 0);
      emberRing.rotation.x = Math.PI * 0.5;
      arenaGroup.add(emberRing);
      animParts.push({ obj: crown, spinZ: 0.18 }, { obj: emberRing, spinZ: -0.32 });
    } else {
      // Interlocking Cosmic Void Zenith Rings
      const v1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(23, 0.48, 8, 48)), glowPrimaryMat);
      v1.position.set(0, 27, 0);
      v1.rotation.set(Math.PI * 0.44, 0.2, 0);
      arenaGroup.add(v1);

      const v2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(28, 0.34, 8, 52)), glowSecondaryMat);
      v2.position.set(0, 27, 0);
      v2.rotation.set(Math.PI * 0.56, -0.25, 0);
      arenaGroup.add(v2);
      animParts.push({ obj: v1, spinZ: 0.22, spinY: 0.16 }, { obj: v2, spinZ: -0.26, spinY: -0.11 });
    }
    return animParts;
  }

  // Construct all 5 Overworld Portal Gates + 5 Private Boss Arenas
  const portals = [];
  const portalMap = new Map();

  for (let i = 0; i < ARENA_ORDER.length; i++) {
    const id = ARENA_ORDER[i];
    const arena = PRIVATE_BOSS_ARENAS[id];
    const pal = THEME_PALETTES[id];
    const owDef = overworldMap.get(id) || FALLBACK_OVERWORLD_POS[id];
    const overworldX = Number.isFinite(owDef.x) ? owDef.x : FALLBACK_OVERWORLD_POS[id].x;
    const overworldZ = Number.isFinite(owDef.z) ? owDef.z : FALLBACK_OVERWORLD_POS[id].z;
    const sampledGy = groundY ? groundY(overworldX, overworldZ) : (Number.isFinite(owDef.floorY) ? owDef.floorY : 0);
    const safeGy = Number.isFinite(sampledGy) ? sampledGy : (Number.isFinite(owDef.floorY) ? owDef.floorY : 0);
    const isWaterPortal = id === 'leviathan' || safeGy < WATER_Y + 0.15;
    const overworldY = isWaterPortal ? Math.max(safeGy, WATER_Y + 0.15) : safeGy;

    const stoneMat = makeSurfaceMat(pal.stone);
    const trimMat = makeSurfaceMat(pal.trim);
    const glowPrimaryMat = makeGlowMat(arena.color, 0.92);
    const glowSecondaryMat = makeGlowMat(arena.secondary, 0.88);
    const vortexMat = trackMat(createVortexMaterial(THREE, arena.color, arena.secondary, false));
    const beamMat = trackMat(createSkyBeamMaterial(THREE, arena.color, arena.secondary));

    /* ----- A. OVERWORLD RAID TELEPORT PORTAL GATE ----- */
    const gateGroup = new THREE.Group();
    gateGroup.name = `boss_portal_gate_${id}`;
    gateGroup.position.set(overworldX, overworldY, overworldZ);

    const gateStoneMesh = new THREE.Mesh(isWaterPortal ? sharedWaterGateGeo : sharedLandGateGeo, stoneMat);
    gateStoneMesh.castShadow = true;
    gateStoneMesh.receiveShadow = true;
    gateGroup.add(gateStoneMesh);

    const vortexMesh = new THREE.Mesh(sharedVortexGeo, vortexMat);
    vortexMesh.position.set(0, 3.65, 0);
    gateGroup.add(vortexMesh);

    const ringOuter = new THREE.Mesh(sharedOuterHaloGeo, glowPrimaryMat);
    ringOuter.position.set(0, 3.65, 0);
    gateGroup.add(ringOuter);

    const ringInner = new THREE.Mesh(sharedInnerHaloGeo, glowSecondaryMat);
    ringInner.position.set(0, 3.65, 0);
    gateGroup.add(ringInner);

    // 4 Hovering crystal shards orbiting arch crown (1 InstancedMesh = 1 draw call)
    const shardsIM = new THREE.InstancedMesh(sharedShardGeo, glowSecondaryMat, 4);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      _dummy.position.set(Math.cos(a) * 3.8, 5.4 + Math.sin(a * 2) * 0.4, Math.sin(a) * 1.1);
      _dummy.rotation.set(0.4, a, 0.2);
      _dummy.scale.set(1, 1.45, 1);
      _dummy.updateMatrix();
      shardsIM.setMatrixAt(s, _dummy.matrix);
    }
    shardsIM.instanceMatrix.needsUpdate = true;
    gateGroup.add(shardsIM);

    // Tall translucent sky beacon landmark
    const skyBeam = new THREE.Mesh(sharedSkyBeamGeo, beamMat);
    skyBeam.position.set(0, 14.5, 0);
    gateGroup.add(skyBeam);

    // Crisp 512x160 Floating Nameplate Sprite
    const gateBannerTex = trackTex(makePortalBannerTexture(
      THREE,
      '✦ CỔNG ĐẤU TRƯỜNG BOSS ✦',
      arena.bossName,
      `${arena.stars}  ·  [E] BƯỚC VÀO CỔNG`,
      pal.hexCss,
      pal.secCss
    ));
    const gateBannerMat = trackMat(new THREE.SpriteMaterial({
      map: gateBannerTex,
      transparent: true,
      depthWrite: false,
    }));
    const gateBanner = new THREE.Sprite(gateBannerMat);
    gateBanner.position.set(0, 8.75, 0);
    gateBanner.scale.set(6.2, 1.94, 1);
    gateGroup.add(gateBanner);

    if (scene) scene.add(gateGroup);
    rootGroups.push(gateGroup);

    /* ----- B. ISOLATED PRIVATE POCKET-DIMENSION BOSS ARENA (<= 15 draw calls!) ----- */
    const arenaGroup = new THREE.Group();
    arenaGroup.name = `private_boss_arena_${id}`;
    arenaGroup.position.set(arena.x, arena.floorY, arena.z);
    arenaGroup.visible = false; // Hidden until player enters this boss's arena!

    // 1. Dimensional Sky Horizon Dome (1 draw call)
    const skyMat = trackMat(createArenaSkyMaterial(THREE, pal, arena.color));
    const skyDome = new THREE.Mesh(sharedSkyDomeGeo, skyMat);
    arenaGroup.add(skyDome);

    // 2. Solid Circular Platform Plinth + High-Res Procedural Magic Seal Floor Disc (2 draw calls)
    const plinthGeo = trackGeo(new THREE.CylinderGeometry(arena.radius + 0.55, arena.radius + 2.4, 3.8, 44));
    const plinthMesh = new THREE.Mesh(plinthGeo, stoneMat);
    plinthMesh.position.y = -1.92;
    plinthMesh.receiveShadow = true;
    arenaGroup.add(plinthMesh);

    const floorTex = trackTex(makeArenaFloorTexture(THREE, arena, pal));
    const floorMat = makeSurfaceMat(0xffffff, { map: floorTex });
    const floorGeo = trackGeo(new THREE.CircleGeometry(arena.radius + 0.15, 48));
    floorGeo.rotateX(-Math.PI * 0.5);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = 0.01;
    floorMesh.receiveShadow = true;
    arenaGroup.add(floorMesh);

    // 3. 12 Sculpted Thematic Perimeter Pillars (3 InstancedMeshes = 3 draw calls)
    buildArenaPillars(arenaGroup, arena, pal, stoneMat, trimMat, glowPrimaryMat);

    // 4. Translucent Glowing Circular Energy Barrier Wall (1 draw call)
    const barrierGeo = trackGeo(new THREE.CylinderGeometry(arena.radius + 0.2, arena.radius + 0.2, 4.5, 48, 1, true));
    const barrierMat = trackMat(createBarrierMaterial(THREE, arena.color, arena.secondary));
    const barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
    barrierMesh.position.y = 2.25;
    arenaGroup.add(barrierMesh);

    // 5. Distant Floating Ring Monoliths (1 InstancedMesh = 1 draw call)
    const monoCount = 12;
    const monolithIM = new THREE.InstancedMesh(sharedMonolithGeo, trimMat, monoCount);
    for (let m = 0; m < monoCount; m++) {
      const ang = (m / monoCount) * Math.PI * 2 + 0.2;
      const dist = arena.radius + 26 + (m % 3) * 11;
      const my = -4 + (m % 4) * 5.5;
      _dummy.position.set(Math.cos(ang) * dist, my, Math.sin(ang) * dist);
      _dummy.rotation.set(Math.PI, ang, (m % 2 ? 1 : -1) * 0.08);
      const sc = 0.85 + (m % 3) * 0.35;
      _dummy.scale.set(sc, sc * 1.15, sc);
      _dummy.updateMatrix();
      monolithIM.setMatrixAt(m, _dummy.matrix);
    }
    monolithIM.instanceMatrix.needsUpdate = true;
    arenaGroup.add(monolithIM);

    // 6. Dramatic Overhead Celestial Centerpiece (2 draw calls)
    const centerpieceAnims = buildArenaCenterpiece(arenaGroup, arena, glowPrimaryMat, glowSecondaryMat);

    // 7. Emerald-Cyan Return Portal Gate at local (0, 0, arena.radius - 3.2) (4 draw calls)
    const retLocalZ = arena.radius - 3.2;
    const returnGateGroup = new THREE.Group();
    returnGateGroup.position.set(0, 0, retLocalZ);

    const retStone = new THREE.Mesh(sharedReturnGateGeo, stoneMat);
    retStone.receiveShadow = true;
    returnGateGroup.add(retStone);

    const retVortexMat = trackMat(createVortexMaterial(THREE, 0x22ffaa, 0x70f8ff, true));
    const retVortex = new THREE.Mesh(sharedReturnVortexGeo, retVortexMat);
    retVortex.position.set(0, 2.75, 0);
    returnGateGroup.add(retVortex);

    const retHaloMat = makeGlowMat(0x46ffcf, 0.92);
    const retHalo = new THREE.Mesh(sharedReturnHaloGeo, retHaloMat);
    retHalo.position.set(0, 2.75, 0);
    returnGateGroup.add(retHalo);

    const retBannerTex = trackTex(makePortalBannerTexture(
      THREE,
      '↩ CỔNG TRỞ VỀ THẾ GIỚI MỞ',
      'Rời Đấu Trường Boss',
      '[E] TRỞ VỀ THẾ GIỚI MỞ',
      '#3affc2',
      '#a8fff0'
    ));
    const retBannerMat = trackMat(new THREE.SpriteMaterial({
      map: retBannerTex,
      transparent: true,
      depthWrite: false,
    }));
    const retBanner = new THREE.Sprite(retBannerMat);
    retBanner.position.set(0, 6.75, 0);
    retBanner.scale.set(5.2, 1.62, 1);
    returnGateGroup.add(retBanner);

    arenaGroup.add(returnGateGroup);

    if (scene) scene.add(arenaGroup);
    rootGroups.push(arenaGroup);

    const returnPos = { x: arena.x, y: arena.floorY, z: arena.z + retLocalZ };
    const entry = {
      id,
      name: arena.name,
      bossName: arena.bossName,
      stars: arena.stars,
      overworldX,
      overworldZ,
      overworldY,
      arena,
      gateGroup,
      arenaGroup,
      returnPos,
      _anim: {
        vortexMat,
        beamMat,
        ringOuter,
        ringInner,
        shardsIM,
        skyMat,
        barrierMat,
        retVortexMat,
        retHalo,
        centerpieceAnims,
      },
    };
    portals.push(entry);
    portalMap.set(id, entry);
  }

  /* ===== DOM TRANSITION OVERLAY & COMPACT EXIT HUD PILL (GUARDED FOR HEADLESS) ===== */

  let styleEl = null;
  let flashEl = null;
  let bannerTagEl = null;
  let bannerTitleEl = null;
  let bannerSubEl = null;
  let exitBtnEl = null;

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      fn();
    }, ms);
    pendingTimers.add(id);
    return id;
  }

  function initDomOverlay() {
    if (typeof document === 'undefined' || !document.head || !document.body) return;
    if (document.getElementById('awBossPortalStyle')) document.getElementById('awBossPortalStyle').remove();
    if (document.getElementById('awBossPortalFlash')) document.getElementById('awBossPortalFlash').remove();
    if (document.getElementById('awBossArenaExitBtn')) document.getElementById('awBossArenaExitBtn').remove();

    styleEl = document.createElement('style');
    styleEl.id = 'awBossPortalStyle';
    styleEl.textContent = `
      #awBossPortalFlash {
        position: fixed;
        inset: 0;
        z-index: 980;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        opacity: 0;
        background: radial-gradient(circle at 50% 50%, rgba(180,90,255,0.42) 0%, rgba(12,6,26,0.88) 78%);
        transition: opacity 0.48s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #awBossPortalFlash.active {
        opacity: 1;
      }
      #awBossPortalFlash .bp-tag {
        font: 700 13px/1.2 "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.28em;
        text-transform: uppercase;
        color: #ffe79e;
        text-shadow: 0 2px 12px rgba(0,0,0,0.85);
        margin-bottom: 8px;
      }
      #awBossPortalFlash .bp-title {
        font: 800 38px/1.15 "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.06em;
        color: #ffffff;
        text-shadow: 0 4px 24px rgba(0,0,0,0.92), 0 0 24px var(--bp-glow, #c45cff);
        text-align: center;
        padding: 0 24px;
      }
      #awBossPortalFlash .bp-sub {
        font: 600 17px/1.3 "Segoe UI", system-ui, sans-serif;
        color: #f4e8ff;
        text-shadow: 0 2px 10px rgba(0,0,0,0.9);
        margin-top: 8px;
      }
      #awBossArenaExitBtn {
        position: fixed;
        left: 14px;
        top: 78px;
        z-index: 860;
        display: none;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        border: 1.3px solid rgba(70, 255, 207, 0.72);
        background: linear-gradient(135deg, rgba(12, 24, 34, 0.84) 0%, rgba(16, 48, 52, 0.82) 100%);
        backdrop-filter: blur(8px);
        color: #d8fff4;
        font: 700 11.5px/1.2 "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.03em;
        cursor: pointer;
        box-shadow: 0 3px 14px rgba(0, 0, 0, 0.42), 0 0 10px rgba(56, 248, 204, 0.22);
        transition: transform 0.16s ease, background 0.18s ease, box-shadow 0.18s ease, top 0.18s ease;
      }
      body.aw-hud-zen #awBossArenaExitBtn {
        top: 48px;
      }
      #awBossArenaExitBtn:hover {
        transform: translateY(-1px);
        background: linear-gradient(135deg, rgba(18, 42, 54, 0.94) 0%, rgba(24, 78, 76, 0.92) 100%);
        box-shadow: 0 5px 18px rgba(0, 0, 0, 0.52), 0 0 16px rgba(70, 255, 207, 0.44);
      }
      #awBossArenaExitBtn.show {
        display: inline-flex;
      }
    `;
    document.head.appendChild(styleEl);

    flashEl = document.createElement('div');
    flashEl.id = 'awBossPortalFlash';
    bannerTagEl = document.createElement('div');
    bannerTagEl.className = 'bp-tag';
    bannerTitleEl = document.createElement('div');
    bannerTitleEl.className = 'bp-title';
    bannerSubEl = document.createElement('div');
    bannerSubEl.className = 'bp-sub';
    flashEl.appendChild(bannerTagEl);
    flashEl.appendChild(bannerTitleEl);
    flashEl.appendChild(bannerSubEl);
    document.body.appendChild(flashEl);

    exitBtnEl = document.createElement('button');
    exitBtnEl.id = 'awBossArenaExitBtn';
    exitBtnEl.type = 'button';
    exitBtnEl.textContent = '↩ Rời Đấu Trường';
    exitBtnEl.title = 'Rời đấu trường boss và trở về thế giới mở';
    exitBtnEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      exitArena();
    });
    document.body.appendChild(exitBtnEl);
  }

  initDomOverlay();

  function triggerDimensionalFlash(tag, title, sub, glowCss) {
    if (!flashEl) return;
    flashEl.style.setProperty('--bp-glow', glowCss || '#b84aff');
    flashEl.style.background = `radial-gradient(circle at 50% 50%, ${glowCss || '#b84aff'}66 0%, rgba(10,6,22,0.90) 78%)`;
    bannerTagEl.textContent = tag || '';
    bannerTitleEl.textContent = title || '';
    bannerSubEl.textContent = sub || '';
    flashEl.classList.add('active');
    scheduleTimer(() => {
      if (flashEl) flashEl.classList.remove('active');
    }, 1050);
  }

  /* ===== STATE & RUNTIME METHODS ===== */

  let activeArenaId = null;
  let portalCooldown = 0;

  function syncExitButton() {
    if (!exitBtnEl) return;
    const show = activeArenaId !== null && (!G || G.run !== false);
    exitBtnEl.classList.toggle('show', show);
  }

  function getArenaDef(id) {
    return (id && PRIVATE_BOSS_ARENAS[id]) ? PRIVATE_BOSS_ARENAS[id] : null;
  }

  function getPortalPos(id) {
    const p = portalMap.get(id);
    return p ? { x: p.overworldX, y: p.overworldY, z: p.overworldZ } : null;
  }

  function isInArena() {
    return activeArenaId !== null;
  }

  function getActiveArena() {
    return activeArenaId ? (PRIVATE_BOSS_ARENAS[activeArenaId] || null) : null;
  }

  function getAtmosphereOverride() {
    if (!activeArenaId) return null;
    const a = PRIVATE_BOSS_ARENAS[activeArenaId];
    if (!a) return null;
    return {
      fogHex: a.fogHex,
      skyTintHex: a.skyTintHex,
      ambientHex: a.ambientHex,
      fogBlend: a.fogBlend,
    };
  }

  function floorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    for (let i = 0; i < ARENA_ORDER.length; i++) {
      const a = PRIVATE_BOSS_ARENAS[ARENA_ORDER[i]];
      if (Math.hypot(x - a.x, z - a.z) <= a.radius + 4) {
        return a.floorY;
      }
    }
    return null;
  }

  function collide(pos, rad = 0.45) {
    if (!activeArenaId || !pos) return false;
    const a = PRIVATE_BOSS_ARENAS[activeArenaId];
    if (!a) return false;
    const dx = pos.x - a.x;
    const dz = pos.z - a.z;
    const dist = Math.hypot(dx, dz);
    const maxR = Math.max(1.0, a.radius - rad - 0.6);
    let clamped = false;
    if (dist > maxR && dist > 1e-6) {
      const s = maxR / dist;
      pos.x = a.x + dx * s;
      pos.z = a.z + dz * s;
      clamped = true;
    }
    if (pos.y < a.floorY) {
      pos.y = a.floorY;
      clamped = true;
    }
    return clamped;
  }

  function teleportToPortal(bossId) {
    const p = portalMap.get(bossId);
    if (!p) return null;

    if (activeArenaId !== null) {
      exitArena({ keepPosition: true, silent: true });
    }

    const tx = p.overworldX;
    const tz = p.overworldZ + 7.5;
    if (updateTerrain) updateTerrain(tx, tz, true);

    const rawGy = groundY ? groundY(tx, tz) : p.overworldY;
    const ty = Number.isFinite(rawGy) ? Math.max(rawGy, WATER_Y - 0.1) : p.overworldY;
    const faceAng = Math.atan2(p.overworldX - tx, p.overworldZ - tz); // Math.PI (facing -Z straight into vortex)

    if (P) {
      if (P.pos && P.pos.set) P.pos.set(tx, ty, tz);
      else if (P.pos) { P.pos.x = tx; P.pos.y = ty; P.pos.z = tz; }
      if (P.vel && P.vel.set) P.vel.set(0, 0, 0);
      P.vy = 0;
      P.grounded = true;
      P.flying = false;
      P.flyBoost = false;
      P.flyAlt = 0;
      P.swimming = false;
      P.wading = false;
      P.swimFast = false;
      P.waterDepth = 0;
      P.face = faceAng;
      P.faceT = faceAng;
    }
    if (CAM) {
      CAM.yaw = faceAng + Math.PI;
      CAM.pitch = 0.22;
      if (CAM.look && CAM.look.set) CAM.look.set(tx, ty + 1.4, tz);
    }
    if (loco && typeof loco.reset === 'function') loco.reset();

    portalCooldown = 1.2;
    if (burst) {
      burst(tx, ty + 1.3, tz, 34, p.arena.color, 6.8, 2.3);
      burst(p.overworldX, p.overworldY + 3.4, p.overworldZ, 26, p.arena.secondary, 5.2, 1.8);
    }
    if (toast) toast(`✦ CỔNG ĐẤU TRƯỜNG ${p.bossName} — Bấm [E] hoặc bước vào cổng!`);
    if (logMsg) logMsg(`Dịch chuyển tới Cổng Đấu Trường ${p.bossName}`);

    return p;
  }

  function enterArena(bossId) {
    const p = portalMap.get(bossId);
    if (!p) return null;
    const a = p.arena;
    const pal = THEME_PALETTES[p.id];

    activeArenaId = p.id;
    for (let i = 0; i < portals.length; i++) {
      portals[i].arenaGroup.visible = (portals[i].id === p.id);
    }

    const sx = a.x;
    const sy = a.floorY;
    const sz = a.z + 18.0;

    if (P) {
      if (P.pos && P.pos.set) P.pos.set(sx, sy, sz);
      else if (P.pos) { P.pos.x = sx; P.pos.y = sy; P.pos.z = sz; }
      if (P.vel && P.vel.set) P.vel.set(0, 0, 0);
      P.vy = 0;
      P.grounded = true;
      P.flying = false;
      P.flyBoost = false;
      P.flyAlt = 0;
      P.swimming = false;
      P.wading = false;
      P.swimFast = false;
      P.waterDepth = 0;
      P.face = Math.PI;
      P.faceT = Math.PI;
    }
    if (CAM) {
      CAM.yaw = 0; // P.face (PI) + PI = 2*PI => 0, camera behind Kaito looking straight north at Boss
      CAM.pitch = 0.24;
      if (CAM.look && CAM.look.set) CAM.look.set(sx, sy + 1.5, sz);
    }
    if (loco && typeof loco.reset === 'function') loco.reset();

    portalCooldown = 1.8;
    syncExitButton();

    triggerDimensionalFlash(
      '✦ ĐẤU TRƯỜNG RIÊNG · KHÔNG GIAN PHONG ẤN ✦',
      a.name,
      `${a.bossName}  ·  ${a.stars}`,
      pal.hexCss
    );
    if (burst) burst(sx, sy + 1.5, sz, 48, a.color, 8.2, 2.7);
    if (addShake) addShake(0.35);
    if (toast) toast(`⚔ TIẾN VÀO ${a.name.toUpperCase()} · ${a.bossName}`);
    if (logMsg) logMsg(`Đã tiến vào đấu trường riêng: ${a.name} (${a.bossName})`);
    if (onEnterArena) onEnterArena(p.id, a);

    return a;
  }

  function exitArena(opts = {}) {
    const prevId = activeArenaId;
    for (let i = 0; i < portals.length; i++) {
      portals[i].arenaGroup.visible = false;
    }
    activeArenaId = null;
    syncExitButton();

    if (!prevId) return null;
    const p = portalMap.get(prevId);

    if (!opts.keepPosition && p) {
      const tx = opts.toVillage ? 0 : p.overworldX;
      const tz = opts.toVillage ? 0 : p.overworldZ + 8.5;
      if (updateTerrain) updateTerrain(tx, tz, true);
      const rawGy = groundY ? groundY(tx, tz) : (opts.toVillage ? 1.5 : p.overworldY);
      const ty = Number.isFinite(rawGy) ? Math.max(rawGy, WATER_Y - 0.1) : (opts.toVillage ? 1.5 : p.overworldY);

      if (P) {
        if (P.pos && P.pos.set) P.pos.set(tx, ty, tz);
        else if (P.pos) { P.pos.x = tx; P.pos.y = ty; P.pos.z = tz; }
        if (P.vel && P.vel.set) P.vel.set(0, 0, 0);
        P.vy = 0;
        P.grounded = true;
        P.flying = false;
        P.flyBoost = false;
        P.flyAlt = 0;
        P.swimming = false;
        P.wading = false;
        P.swimFast = false;
        P.waterDepth = 0;
        P.face = 0;
        P.faceT = 0;
      }
      if (CAM) {
        CAM.yaw = Math.PI;
        CAM.pitch = 0.24;
        if (CAM.look && CAM.look.set) CAM.look.set(tx, ty + 1.4, tz);
      }
      if (loco && typeof loco.reset === 'function') loco.reset();

      if (!opts.silent) {
        triggerDimensionalFlash(
          '✦ DỊCH CHUYỂN TRỞ VỀ ✦',
          opts.toVillage ? 'Làng Khởi Đầu' : 'Thế Giới Mở Aether',
          'Đã rời đấu trường boss an toàn',
          '#38f8cc'
        );
        if (burst) burst(tx, ty + 1.3, tz, 36, 0x38f8cc, 7.2, 2.4);
        if (toast) toast('✦ ĐÃ RỜI ĐẤU TRƯỜNG · TRỞ VỀ THẾ GIỚI MỞ');
        if (logMsg) logMsg('Đã rời đấu trường boss, trở về thế giới mở.');
      }
    }

    portalCooldown = 1.8;
    if (onExitArena) onExitArena(prevId, opts);
    return prevId;
  }

  function syncExternalTeleport(pos) {
    if (!activeArenaId || !pos) return false;
    const a = PRIVATE_BOSS_ARENAS[activeArenaId];
    if (!a) return false;
    const dist = Math.hypot((pos.x || 0) - a.x, (pos.z || 0) - a.z);
    if (!Number.isFinite(dist) || dist > a.radius + 40) {
      exitArena({ keepPosition: true, silent: true });
      return true;
    }
    return false;
  }

  function getInteractPrompt(pos) {
    if (!pos) return null;
    if (activeArenaId) {
      const p = portalMap.get(activeArenaId);
      if (!p) return null;
      const d = Math.hypot(pos.x - p.returnPos.x, pos.z - p.returnPos.z);
      if (d <= 4.8) return '[E] Rời Đấu Trường · Trở Về Thế Giới Mở';
      return null;
    }
    let best = null;
    let bestD = 5.2;
    for (let i = 0; i < portals.length; i++) {
      const p = portals[i];
      const d = Math.hypot(pos.x - p.overworldX, pos.z - p.overworldZ);
      const dy = Math.abs((pos.y || 0) - p.overworldY);
      if (d <= bestD && dy < 8.0) {
        bestD = d;
        best = p;
      }
    }
    return best ? ('[E] Bước vào Đấu Trường · ' + best.bossName) : null;
  }

  function interact(pos) {
    if (!pos) return false;
    if (activeArenaId) {
      const p = portalMap.get(activeArenaId);
      if (p && Math.hypot(pos.x - p.returnPos.x, pos.z - p.returnPos.z) <= 5.2) {
        exitArena();
        return true;
      }
      return false;
    }
    let best = null;
    let bestD = 5.6;
    for (let i = 0; i < portals.length; i++) {
      const p = portals[i];
      const d = Math.hypot(pos.x - p.overworldX, pos.z - p.overworldZ);
      const dy = Math.abs((pos.y || 0) - p.overworldY);
      if (d <= bestD && dy < 8.0) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      enterArena(best.id);
      return true;
    }
    return false;
  }

  function update(dt, t, playerPos, bossesList = null) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    const safeT = Number.isFinite(t) ? t : 0;
    if (portalCooldown > 0) portalCooldown = Math.max(0, portalCooldown - safeDt);

    if (playerPos) syncExternalTeleport(playerPos);
    syncExitButton();

    // Animate either the active private arena OR nearby overworld portal gates (within 260m)
    if (activeArenaId) {
      const p = portalMap.get(activeArenaId);
      if (p) {
        const an = p._anim;
        an.skyMat.uniforms.uTime.value = safeT;
        an.barrierMat.uniforms.uTime.value = safeT;
        an.retVortexMat.uniforms.uTime.value = safeT;
        an.retHalo.rotation.z = safeT * 0.85;
        for (let k = 0; k < an.centerpieceAnims.length; k++) {
          const ca = an.centerpieceAnims[k];
          if (ca.spinZ) ca.obj.rotation.z += safeDt * ca.spinZ;
          if (ca.spinY) ca.obj.rotation.y += safeDt * ca.spinY;
          if (ca.spinX) ca.obj.rotation.x += safeDt * ca.spinX;
        }
      }
    } else {
      for (let i = 0; i < portals.length; i++) {
        const p = portals[i];
        if (playerPos && Math.hypot(playerPos.x - p.overworldX, playerPos.z - p.overworldZ) > 260) {
          continue;
        }
        const an = p._anim;
        an.vortexMat.uniforms.uTime.value = safeT;
        an.beamMat.uniforms.uTime.value = safeT;
        an.ringOuter.rotation.z = safeT * 0.65;
        an.ringInner.rotation.z = -safeT * 1.05;
        an.ringInner.rotation.y = Math.sin(safeT * 0.9 + i) * 0.18;

        for (let s = 0; s < 4; s++) {
          const a = safeT * 0.7 + (s / 4) * Math.PI * 2 + i;
          _dummy.position.set(
            Math.cos(a) * 3.75,
            5.35 + Math.sin(safeT * 2.1 + s * 1.5) * 0.42,
            Math.sin(a) * 1.05
          );
          _dummy.rotation.set(safeT * 0.8 + s, a, 0.3);
          _dummy.scale.set(1, 1.45, 1);
          _dummy.updateMatrix();
          an.shardsIM.setMatrixAt(s, _dummy.matrix);
        }
        an.shardsIM.instanceMatrix.needsUpdate = true;
      }
    }

    // Walk-in Auto-Portal when on foot & cooldown elapsed
    const canAutoPortal = portalCooldown <= 0 && playerPos && (!P || (!P.dead && !P.flying));
    if (canAutoPortal) {
      if (activeArenaId) {
        const p = portalMap.get(activeArenaId);
        if (p && Math.hypot(playerPos.x - p.returnPos.x, playerPos.z - p.returnPos.z) < 2.0) {
          exitArena();
        }
      } else {
        for (let i = 0; i < portals.length; i++) {
          const p = portals[i];
          const dx = playerPos.x - p.overworldX;
          const dz = playerPos.z - p.overworldZ;
          const dy = (playerPos.y || 0) - p.overworldY;
          if (Math.hypot(dx, dz) < 2.2 && Math.abs(dy) < 3.5) {
            enterArena(p.id);
            break;
          }
        }
      }
    }

    // Optional reference to bossesList kept future-safe without mutating external boss objects
    void bossesList;
  }

  function dispose() {
    for (const id of pendingTimers) clearTimeout(id);
    pendingTimers.clear();

    for (let i = 0; i < rootGroups.length; i++) {
      const grp = rootGroups[i];
      if (grp.parent) grp.parent.remove(grp);
    }
    rootGroups.length = 0;

    for (let i = 0; i < ownedGeos.length; i++) ownedGeos[i].dispose();
    ownedGeos.length = 0;
    for (let i = 0; i < ownedMats.length; i++) ownedMats[i].dispose();
    ownedMats.length = 0;
    for (let i = 0; i < ownedTexs.length; i++) ownedTexs[i].dispose();
    ownedTexs.length = 0;

    if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    if (flashEl && flashEl.parentNode) flashEl.parentNode.removeChild(flashEl);
    if (exitBtnEl && exitBtnEl.parentNode) exitBtnEl.parentNode.removeChild(exitBtnEl);
    styleEl = null;
    flashEl = null;
    bannerTagEl = null;
    bannerTitleEl = null;
    bannerSubEl = null;
    exitBtnEl = null;
    activeArenaId = null;
  }

  return {
    portals,
    getArenaDef,
    getPortalPos,
    isInArena,
    getActiveArena,
    getAtmosphereOverride,
    floorAt,
    collide,
    teleportToPortal,
    enterArena,
    exitArena,
    syncExternalTeleport,
    getInteractPrompt,
    interact,
    update,
    dispose,
  };
}
