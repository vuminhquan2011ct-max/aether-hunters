// Primeval Rocky Mountain Forest World & Colossal Overworld Forest-Mountain Portal
// Owns:
//  - 24.6m-tall Colossal Mossy Stratified Granite & Ancient Root Overworld Gate at (-68, -92)
//  - 1,300m x 1,300m Explorable Rocky Mountain Primeval Forest ("Rung Nguyen Sinh & Nui Da Co") at (-4000, 120, -7200)
//  - Dual-tier analytical sculpted rocky valley & mountain-pass terrain + walkable arched stone bridges + pagoda stairway
//  - 36 colossal stratified granite karst peaks (110..250m), 4 sheer waterfall cliffs & cascading silver waterfalls (38..66m),
//    18 towering interior Zhangjiajie/Liyue rocky stone spires (38..95m) + 6 inner valley outcrops,
//    4 monumental walk-under natural granite rock arches, woodland stone shrine + 3-tier mountain-top pagoda sanctuary,
//    Six species of instanced trees, windblown grass, clover and mossy boulders,
//    44 mossy stone trail & stairway lanterns, 32 volumetric golden-emerald forest sunbeams,
//    1,480m player-centered sunlit mountain sky dome, 1,800 dynamically wrapped fireflies/sun-motes/leaves,
//    22m matching return portal, solid collisions, and clean disposal.
// GLSL Safety: pure multiplication only (strictly zero exponentiation builtins).

import { createForestVegetation } from './forest_vegetation.js';
import {
  createRealmHouseSystem,
  mergeColoredGeometries,
  pushColoredPart,
} from './realm_house_kit.js';

export const FOREST_REALM_DEF = {
  id: 'forest',
  name: 'Ancient Primeval Forest & Crags',
  shortName: 'Primeval Forest',
  subtitle: 'Ancient Cliffs, Silver Falls & Deep Woods',
  portalTitle: 'PRIMEVAL FOREST PORTAL',
  mapLabel: 'FOREST',
  overworldX: -68,
  overworldZ: -92,
  overworldFacing: 0,
  centerX: -4000,
  centerZ: -7200,
  floorY: 120.0,
  radius: 650,
  spawnOffset: [0, 36],
  returnOffset: [0, 50],
  color: 0x38e882,
  secondary: 0xffe07a,
  hexCss: '#38e882',
  secCss: '#ffe07a',
  atmosphere: {
    fogHex: 0x4b7466,
    skyTintHex: 0x6ba698,
    ambientHex: 0xd6edff,
    fogBlend: 0.56,
    fogNear: 72,
    fogFar: 510,
    sunColor: 0xfff0c8,
    sunIntensity: 1.55,
    hemiIntensity: 1.18,
  },
};

/* ===== DETERMINISTIC PRNG & MATH HELPERS ===== */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  if (e1 === e0) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/* ===== GEOMETRY SANITIZATION & ZERO-DEPENDENCY MERGE ===== */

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
      uvs[i * 2] = pos.getX(i) * 0.25 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25 + 0.5;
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

  if (geo.attributes.color) {
    const col = geo.attributes.color;
    for (let i = 0; i < col.count; i++) {
      const r = col.getX(i);
      const g = col.getY(i);
      const b = col.getZ(i);
      if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
        col.setXYZ(
          i,
          Number.isFinite(r) ? clamp(r, 0, 1) : 1,
          Number.isFinite(g) ? clamp(g, 0, 1) : 1,
          Number.isFinite(b) ? clamp(b, 0, 1) : 1
        );
      }
    }
    col.needsUpdate = true;
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function mergeBufferGeometries(THREE, parts) {
  const expanded = [];
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const src = parts[i];
    if (!src || !src.attributes || !src.attributes.position) continue;
    const g = src.index ? src.toNonIndexed() : src.clone();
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

function pushTransformedPart(THREE, list, geo, opts = {}) {
  const g = geo.clone();
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3(opts.x || 0, opts.y || 0, opts.z || 0);
  const rot = new THREE.Euler(opts.rx || 0, opts.ry || 0, opts.rz || 0, 'XYZ');
  const q = new THREE.Quaternion().setFromEuler(rot);
  const scl = new THREE.Vector3(
    opts.sx != null ? opts.sx : 1,
    opts.sy != null ? opts.sy : 1,
    opts.sz != null ? opts.sz : 1
  );
  m.compose(pos, q, scl);
  g.applyMatrix4(m);
  list.push(g);
}

/* ===== PROCEDURAL TEXTURES (WITH HEADLESS DATATEXTURE FALLBACKS) ===== */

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

function makeFallbackDataTexture(THREE, hexA, hexB, repeatX = 1, repeatY = 1, alphaRadial = false) {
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
      data[idx] = Math.round(lerp(cA.r, cB.r, r) * 255);
      data[idx + 1] = Math.round(lerp(cA.g, cB.g, r) * 255);
      data[idx + 2] = Math.round(lerp(cA.b, cB.b, r) * 255);
      data[idx + 3] = alphaRadial ? Math.round(Math.max(0, 1 - r * r) * 255) : 255;
    }
  }
  const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

const FLOOR_TILE = 5;
function makeForestFloorTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xeee9d9, 0xdddace);
  const { canvas, g } = c2d;

  // Vertex colours supply the grass, trail and cliff hues in linear space.
  // Keep the extra sRGB layer neutral so earth and stone stay legible.
  g.fillStyle = '#deddd2';
  g.fillRect(0, 0, 512, 512);

  const rng = mulberry32(48219);
  // Rich mossy patches & sunlit woodland turf variation
  for (let i = 0; i < 140; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 14 + rng() * 44;
    const tone = ['245,248,198','96,115,101','146,109,72'][i % 3];
    // Wrap colour patches at the tile edges, including the four corners.
    for (let u=x-512; u<512+r; u+=512) for (let v=y-512; v<512+r; v+=512) {
      if (u < -r || v < -r) continue;
      const rg = g.createRadialGradient(u, v, 2, u, v, r);
      rg.addColorStop(0, 'rgba('+tone+',0.21)');
      rg.addColorStop(1, 'rgba('+tone+',0)');
      g.fillStyle = rg;
      g.fillRect(u-r, v-r, r*2, r*2);
    }
  }

  // Fine woodland moss tufts, pine needles & fallen golden leaves
  for (let i = 0; i < 900; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 3 + rng() * 7;
    const ang = rng() * Math.PI * 2;
    const pick = rng();
    if (pick < 0.55) g.strokeStyle = 'rgba(239, 246, 188, 0.56)';
    else if (pick < 0.85) g.strokeStyle = 'rgba(38, 62, 34, 0.35)';
    else g.strokeStyle = 'rgba(196, 168, 88, 0.28)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }

  // Granite gravel & mossy forest pebbles
  for (let i = 0; i < 240; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.2 + rng() * 3.4;
    const a = rng()*Math.PI;
    g.fillStyle = 'rgba(60, 49, 36, .34)';
    g.beginPath();
    g.ellipse(x+1, y+1.4, r, r*.67, a, 0, Math.PI*2);
    g.fill();
    g.fillStyle = rng() > .5 ? '#f6f0df' : '#aaa99e';
    g.beginPath();
    g.ellipse(x, y, r, r*.67, a, 0, Math.PI*2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeStratifiedGraniteTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x9ba6a0, 0x6c7872, 4, 4);
  const { canvas, g } = c2d;

  g.fillStyle = '#9ba6a0';
  g.fillRect(0, 0, 512, 512);

  const rng = mulberry32(91307);
  // Horizontal geological sunlit alpine granite strata bands (Liyue / Yosemite cliff feel)
  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * 512 + (rng() - 0.5) * 6;
    const h = 4 + rng() * 14;
    const isHighlight = rng() > 0.44;
    const shade = isHighlight
      ? 168 + Math.floor(rng() * 34) // #a8..#ca sunlit granite strata highlights
      : 122 + Math.floor(rng() * 34); // #7a..#9c mid granite bands
    const warm = Math.floor((rng() - 0.35) * 12);
    g.fillStyle = `rgba(${shade + warm}, ${shade + 4}, ${shade}, ${0.38 + rng() * 0.28})`;
    g.fillRect(0, y, 512, h);

    // Crisp horizontal bedding cleft (#6c7872 range)
    if (rng() > 0.38) {
      g.strokeStyle = 'rgba(84, 96, 90, 0.55)';
      g.lineWidth = 1.2 + rng() * 2.2;
      g.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const yy = y + Math.sin(x * 0.03 + i) * 3.5;
        if (x === 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    }
  }

  // Vertical fracture fissures & bright quartz cliff mineral streaks
  for (let i = 0; i < 48; i++) {
    let x = rng() * 512;
    let y = rng() * 512;
    g.strokeStyle = i % 3 === 0 ? 'rgba(92, 104, 98, 0.48)' : 'rgba(208, 218, 210, 0.34)';
    g.lineWidth = 1 + rng() * 2;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 18;
      y += 22 + rng() * 34;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // Clinging emerald moss & pale sage lichen veins in rock crevices
  for (let i = 0; i < 70; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const rx = 8 + rng() * 28;
    const ry = 3 + rng() * 9;
    g.fillStyle = rng() > 0.3 ? 'rgba(86, 152, 82, 0.34)' : 'rgba(164, 192, 146, 0.28)';
    g.beginPath();
    g.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function makePortalBannerTexture(THREE, header, title, subline, accentHexCss, secHexCss) {
  const c2d = makeCanvas2D(512, 160);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x38e882, 0x0e291d);
  const { canvas, g } = c2d;

  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#091f16');
  bg.addColorStop(0.5, '#123a29');
  bg.addColorStop(1, '#081a12');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);

  // Subtle emerald-gold spirit glow in center
  const glow = g.createRadialGradient(256, 80, 10, 256, 80, 240);
  glow.addColorStop(0, 'rgba(56, 232, 130, 0.24)');
  glow.addColorStop(0.6, 'rgba(255, 224, 122, 0.08)');
  glow.addColorStop(1, 'rgba(56, 232, 130, 0.0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 160);

  // Carved forest-stone emerald & gold double border
  g.strokeStyle = accentHexCss;
  g.lineWidth = 4;
  g.strokeRect(8, 8, 496, 144);
  g.strokeStyle = secHexCss;
  g.lineWidth = 1.6;
  g.strokeRect(16, 16, 480, 128);

  // Corner leaf-diamond ornaments (safely tucked at corners, far from text)
  const corners = [[24, 24], [488, 24], [24, 136], [488, 136]];
  g.fillStyle = secHexCss;
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy] = corners[i];
    g.beginPath();
    g.moveTo(cx, cy - 7);
    g.lineTo(cx + 7, cy);
    g.lineTo(cx, cy + 7);
    g.lineTo(cx - 7, cy);
    g.closePath();
    g.fill();
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';

  g.font = '700 16px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secHexCss;
  g.fillText(header, 256, 37);

  g.font = '800 32px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#03120b';
  g.fillText(title, 258, 82);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80);

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = accentHexCss;
  g.fillText(subline, 256, 124);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSoftParticleTexture(THREE) {
  const c2d = makeCanvas2D(64, 64);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xfff4c2, 0x38e882, 1, 1, true);
  const { canvas, g } = c2d;

  g.clearRect(0, 0, 64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 245, 1.0)');
  grad.addColorStop(0.42, 'rgba(218, 255, 210, 0.85)');
  grad.addColorStop(0.78, 'rgba(84, 232, 140, 0.25)');
  grad.addColorStop(1, 'rgba(84, 232, 140, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY, ALL UNIFORMS DECLARED) ===== */

function createForestVortexMaterial(THREE, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(isReturn ? 0x48ffd0 : 0x38e882) },
      uColB: { value: new THREE.Color(isReturn ? 0xd8fff0 : 0xffe07a) },
      uColC: { value: new THREE.Color(isReturn ? 0x24b8a6 : 0x16a874) },
      uCore: { value: new THREE.Color(isReturn ? 0x062824 : 0x072416) },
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
      uniform vec3 uColC;
      uniform vec3 uCore;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        // Carved natural stone arch opening silhouette
        float archX = p.x * (1.0 + 0.14 * max(0.0, p.y));
        float r = length(vec2(archX, p.y));
        if (r > 1.0) discard;

        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        float sw1 = sin(angle * 4.0 - r * 10.0 + uTime * 2.1) * 0.5 + 0.5;
        float sw2 = sin(angle * 7.0 + r * 14.0 - uTime * 2.7) * 0.5 + 0.5;
        float sw3 = cos(angle * 3.0 - r * 7.0 + uTime * 1.4) * 0.5 + 0.5;
        float canopyWave = sin(p.x * 4.8 + cos(p.y * 3.6 - uTime * 1.2) * 1.5 + uTime * 1.1) * 0.5 + 0.5;

        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;
        float canopySq = canopyWave * canopyWave;

        // Five-petal forest spirit blossom shimmer near center
        float petal = cos(angle * 5.0 - uTime * 0.65) * 0.5 + 0.5;
        float petalGlow = petal * petal * petal * (1.0 - smoothstep(0.14, 0.76, r));

        float ringPulse = sin(r * 16.0 - uTime * 3.4) * 0.5 + 0.5;
        ringPulse = ringPulse * ringPulse;

        float coreMask = smoothstep(0.05, 0.54, r);
        float innerGlow = 1.0 - smoothstep(0.0, 0.44, r);
        float rim = smoothstep(0.56, 0.88, r) * (1.0 - smoothstep(0.88, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.52 + ringPulse * 0.34);
        swirlCol = mix(swirlCol, uColC, canopySq * 0.38 * coreMask);

        vec3 col = mix(uCore, swirlCol, coreMask * (0.58 + 0.42 * sw1Sq));
        col += uColA * (sw3 * 0.26 + ringPulse * 0.18) * coreMask;
        col += uColB * (rim * 1.15 + innerGlow * innerGlow * 0.42 + petalGlow * 0.44);
        col = min(col, vec3(1.50));

        float alpha = (0.78 + 0.20 * rim + 0.12 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

function createForestBeaconMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x38e882) },
      uColB: { value: new THREE.Color(0xffe07a) },
      uColC: { value: new THREE.Color(0x28c896) },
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
      uniform vec3 uColC;
      varying vec2 vUv;
      void main() {
        float yFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.24, 1.0, vUv.y));
        float cur1 = sin(vUv.x * 18.8495 + sin(vUv.y * 5.0 - uTime * 1.2) * 1.3 - uTime * 1.5) * 0.5 + 0.5;
        float cur2 = sin(vUv.x * 31.4159 - vUv.y * 7.5 + uTime * 1.9) * 0.5 + 0.5;
        float rib = cur1 * cur1 * 0.65 + cur2 * cur2 * 0.35;
        vec3 col = mix(uColA, uColB, rib * 0.55);
        col = mix(col, uColC, smoothstep(0.35, 0.95, vUv.y) * 0.62);
        col = min(col * (0.42 + 0.58 * rib), vec3(1.30));
        float alpha = yFade * (0.09 + 0.20 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.38));
      }
    `,
  });
}

function createForestAuraDiscMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x38e882) },
      uColB: { value: new THREE.Color(0xffe07a) },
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
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = (r > 0.0002) ? atan(p.y, p.x) : 0.0;
        float ring1 = smoothstep(0.68, 0.74, r) * (1.0 - smoothstep(0.74, 0.80, r));
        float ring2 = smoothstep(0.88, 0.93, r) * (1.0 - smoothstep(0.93, 0.98, r));
        float spokes = cos(ang * 8.0 - uTime * 0.45) * 0.5 + 0.5;
        float spokeGlow = spokes * spokes * spokes * (1.0 - smoothstep(0.14, 0.85, r));
        float pulse = 0.78 + 0.22 * sin(uTime * 1.9 - r * 7.5);
        float soft = 1.0 - smoothstep(0.0, 1.0, r);
        vec3 col = mix(uColA, uColB, ring1 * 0.65 + spokeGlow * 0.5);
        float alpha = (soft * soft * 0.22 + ring1 * 0.42 + ring2 * 0.32 + spokeGlow * 0.24) * pulse;
        gl_FragColor = vec4(min(col, vec3(1.25)), clamp(alpha, 0.0, 0.72));
      }
    `,
  });
}

function createSunlitForestSkyMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTopCol: { value: new THREE.Color(0x286a98) },
      uMidCol: { value: new THREE.Color(0x69b2a8) },
      uBotCol: { value: new THREE.Color(0xd2ebd6) },
      uMistCol: { value: new THREE.Color(0xffeec4) },
      uSunCol: { value: new THREE.Color(0xfff6d2) },
      uSunDir: { value: new THREE.Vector3(0.40, 0.46, -0.79).normalize() },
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
      uniform vec3 uMistCol;
      uniform vec3 uSunCol;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        // Crisp sunlit mountain azure sky fading into warm misty forest horizon
        float lowerT = smoothstep(-0.30, 0.06, h);
        float midT = smoothstep(-0.02, 0.30, h);
        float topT = smoothstep(0.22, 0.85, h);
        vec3 col = mix(uBotCol * 0.65, uBotCol, lowerT);
        col = mix(col, uMidCol, midT);
        col = mix(col, uTopCol, topT);

        // Warm sunlit golden-emerald valley mist along the mountain horizon
        float horizBand = 1.0 - smoothstep(0.0, 0.24, abs(h - 0.02));
        float sunSide = clamp(dot(d, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
        col = mix(col, uMistCol, horizBand * horizBand * (0.28 + 0.34 * sunSide));

        // Soft drifting high mountain clouds
        if (h > 0.05) {
          vec2 cp = d.xz / (h + 0.35);
          float c1 = sin(cp.x * 1.4 + uTime * 0.04) * cos(cp.y * 1.2 - uTime * 0.03);
          float c2 = sin(cp.x * 3.1 - cp.y * 2.2 + uTime * 0.06) * 0.5;
          float c3 = cos(cp.x * 5.2 + cp.y * 4.4 - uTime * 0.08) * 0.25;
          float cloudVal = (c1 + c2 + c3) * 0.5 + 0.5;
          float cloudMask = smoothstep(0.56, 0.88, cloudVal) * smoothstep(0.06, 0.28, h) * (1.0 - smoothstep(0.72, 0.98, h));
          vec3 cloudCol = mix(vec3(0.95, 0.99, 0.97), uSunCol, 0.35 + 0.35 * sunSide);
          col = mix(col, cloudCol, cloudMask * 0.62);
        }

        // Warm alpine sun disc + layered atmospheric golden halo (pure multiplications!)
        float sunDot = max(0.0, dot(d, uSunDir));
        float s2 = sunDot * sunDot;
        float s4 = s2 * s2;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float sunDisc = smoothstep(0.9968, 0.9992, sunDot);
        col += uMistCol * s4 * 0.22;
        col += uSunCol * s16 * 0.52;
        col += vec3(1.0, 0.99, 0.92) * sunDisc * 1.18;

        col = min(col, vec3(1.55));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createWaterfallMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColDeep: { value: new THREE.Color(0x2ca898) },
      uColMid: { value: new THREE.Color(0x98f4e4) },
      uColFoam: { value: new THREE.Color(0xf2fffc) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uv.y * 9.0 + uTime * 3.8 + uv.x * 6.0) * 0.22;
        p.z += sway * (1.0 - uv.y * 0.45);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColDeep;
      uniform vec3 uColMid;
      uniform vec3 uColFoam;
      varying vec2 vUv;
      void main() {
        // Horizontal feathered edges so water ribbon hugs cliff naturally
        float edgeX = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        // Rapidly descending cascading silver-white waterfall streaks
        float flow1 = sin(vUv.x * 26.0 + sin(vUv.y * 8.0 + uTime * 4.4) * 1.2) * 0.5 + 0.5;
        float flow2 = sin(vUv.x * 52.0 - vUv.y * 18.0 - uTime * 9.2) * 0.5 + 0.5;
        float flow3 = cos(vUv.x * 16.0 + vUv.y * 12.0 + uTime * 6.5) * 0.5 + 0.5;
        float streak = flow1 * flow1 * 0.45 + flow2 * flow2 * 0.35 + flow3 * 0.20;

        // Top crest spill foam + dense crashing splash foam at base
        float topFoam = smoothstep(0.86, 1.0, vUv.y);
        float botFoam = 1.0 - smoothstep(0.0, 0.22, vUv.y);
        float foamAmt = clamp(streak * 0.65 + topFoam * 0.60 + botFoam * 0.85, 0.0, 1.0);

        vec3 col = mix(uColDeep, uColMid, 0.42 + streak * 0.48);
        col = mix(col, uColFoam, foamAmt * foamAmt * 0.88 + botFoam * 0.45);
        col = min(col, vec3(1.38));

        float topFade = 1.0 - smoothstep(0.95, 1.0, vUv.y);
        float botFade = smoothstep(0.0, 0.04, vUv.y);
        float alpha = edgeX * topFade * botFade * (0.68 + 0.28 * foamAmt);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

function createWaterfallMistMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColMist: { value: new THREE.Color(0xe6fff8) },
      uColTint: { value: new THREE.Color(0x88eed8) },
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
      uniform vec3 uColMist;
      uniform vec3 uColTint;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float w1 = sin(p.x * 5.0 + uTime * 1.4 + p.y * 3.0) * 0.5 + 0.5;
        float w2 = cos(p.y * 6.0 - uTime * 1.8 - p.x * 4.0) * 0.5 + 0.5;
        float cloud = (w1 * 0.55 + w2 * 0.45);
        float soft = 1.0 - smoothstep(0.15, 1.0, r);
        vec3 col = mix(uColTint, uColMist, 0.55 + cloud * 0.45);
        float alpha = soft * soft * (0.28 + 0.30 * cloud);
        gl_FragColor = vec4(min(col, vec3(1.25)), clamp(alpha, 0.0, 0.58));
      }
    `,
  });
}

function createJadeStreamMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColDeep: { value: new THREE.Color(0x166c62) },
      uColShallow: { value: new THREE.Color(0x3ad4a6) },
      uColFoam: { value: new THREE.Color(0xeafff7) },
      uColSun: { value: new THREE.Color(0xfff2be) },
    },
    vertexShader: `
      varying vec2 vLocalXZ;
      void main() {
        vLocalXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColDeep;
      uniform vec3 uColShallow;
      uniform vec3 uColFoam;
      uniform vec3 uColSun;
      varying vec2 vLocalXZ;
      void main() {
        vec2 p = vLocalXZ;
        // Flowing caustic ripples moving south from waterfall toward the brook
        float r1 = sin(p.x * 0.55 + p.y * 0.42 - uTime * 2.2) * 0.5 + 0.5;
        float r2 = cos(p.x * 0.92 - p.y * 0.78 + uTime * 1.7) * 0.5 + 0.5;
        float r3 = sin((p.x - p.y) * 1.45 - uTime * 2.8) * 0.5 + 0.5;
        float caust = r1 * r2 * 0.65 + r3 * r3 * 0.35;

        // Expanding turquoise-white foam rings around all 4 waterfall impact zones!
        float wfDist0 = length(vec2(p.x * 0.85, (p.y + 60.0) * 1.1));
        float wfDist1 = length(vec2((p.x + 228.0) * 0.68, (p.y + 272.0) * 0.68));
        float wfDist2 = length(vec2((p.x - 264.0) * 0.65, (p.y + 242.0) * 0.65));
        float wfDist3 = length(vec2((p.x + 282.0) * 0.72, (p.y - 194.0) * 0.72));
        float wfDist = min(min(wfDist0, wfDist1), min(wfDist2, wfDist3));

        float wfRing = sin(wfDist * 1.6 - uTime * 4.2) * 0.5 + 0.5;
        float wfFoam = (1.0 - smoothstep(4.5, 20.5, wfDist)) * (0.45 + 0.55 * wfRing * wfRing);
        float plungeCenter = 1.0 - smoothstep(0.0, 10.5, wfDist);

        // Pool depth tint (deeper jade in central plunge pool & outer waterfall basins)
        float poolD0 = length(vec2(p.x / 20.0, (p.y + 46.0) / 18.0));
        float poolD1 = length(vec2((p.x + 224.0) / 28.0, (p.y + 264.0) / 26.0));
        float poolD2 = length(vec2((p.x - 258.0) / 30.0, (p.y + 234.0) / 28.0));
        float poolD3 = length(vec2((p.x + 284.0) / 26.0, (p.y - 198.0) / 22.0));
        float minPoolD = min(min(poolD0, poolD1), min(poolD2, poolD3));
        float depthT = 1.0 - smoothstep(0.1, 1.05, minPoolD);

        vec3 col = mix(uColShallow, uColDeep, depthT * 0.62);
        col += uColSun * caust * caust * 0.24;
        col = mix(col, uColFoam, clamp(wfFoam * 0.82 + plungeCenter * 0.55, 0.0, 0.92));
        col = min(col, vec3(1.32));

        float alpha = clamp(0.76 + depthT * 0.14 + wfFoam * 0.14, 0.0, 0.93);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createSunbeamMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xffe896) },
      uColB: { value: new THREE.Color(0x7af4b4) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vEdge;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vec3 nrm = normalize(normalMatrix * normal);
        vec3 viewDir = normalize(-mvPos.xyz);
        vEdge = abs(dot(nrm, viewDir));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      varying vec2 vUv;
      varying float vEdge;
      void main() {
        float yFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        float softSide = vEdge * vEdge;
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 12.5664 + vUv.y * 4.0 - uTime * 0.85);
        vec3 col = mix(uColB, uColA, 0.62 + 0.38 * vUv.y);
        float alpha = yFade * softSide * shimmer * 0.14;
        gl_FragColor = vec4(min(col, vec3(1.25)), clamp(alpha, 0.0, 0.22));
      }
    `,
  });
}

/* ===== ANALYTICAL ROCKY VALLEY & MOUNTAIN-PASS TERRAIN, RIVER, BRIDGES & STAIRWAY ===== */

const POOL_CX = 0;
const POOL_CZ = -46;
const POOL_Y = -0.20; // world y = 120.0 + (-0.20) = 119.8m!

const BRIDGE_X = 0;
const BRIDGE_Z_MIN = 2.0;
const BRIDGE_Z_MAX = 14.0;
const BRIDGE_Z_MID = 8.0;
const BRIDGE_HALF_W = 2.45;

// Ancient Mountain-Top Pagoda Sanctuary & Walkable Mossy Stone Stairway on Eastern Granite Ridge
const PAGODA_X = 210.0;
const PAGODA_Z = -160.0;
const PAGODA_Y = 26.0;
const STAIR_X0 = 164.0;
const STAIR_Z0 = -124.0;
const STAIR_Y0 = 6.2;
const STAIR_X1 = 196.0;
const STAIR_Z1 = -149.0;
const STAIR_Y1 = PAGODA_Y;
const STAIR_HALF_W = 3.2;

// Wide Shimmering Emerald Mountain River curving across the 1,300m valley floor
function grandRiverZ(lx) {
  return 148.0 - Math.sin(lx * 0.0082) * 58.0 + Math.cos(lx * 0.0046 + 0.5) * 26.0;
}

// Outer River Bridges (South Grand River Bridge & East Pagoda River Bridge)
const S_BRIDGE_X = 0.0;
const S_BRIDGE_Z_MID = grandRiverZ(S_BRIDGE_X); // ~170.8
const S_BRIDGE_Z_MIN = S_BRIDGE_Z_MID - 14.5;
const S_BRIDGE_Z_MAX = S_BRIDGE_Z_MID + 14.5;
const S_BRIDGE_HALF_W = 3.4;

const E_BRIDGE_X = 205.0;
const E_BRIDGE_Z_MID = grandRiverZ(E_BRIDGE_X); // ~93.7
const E_BRIDGE_Z_MIN = E_BRIDGE_Z_MID - 14.0;
const E_BRIDGE_Z_MAX = E_BRIDGE_Z_MID + 14.0;
const E_BRIDGE_HALF_W = 3.2;

// Outer Waterfall Plunge Pool Centers
const OUTER_POOLS = [
  { cx: -224, cz: -264, rx: 28, rz: 24 }, // NW 58m Waterfall Plunge Pool
  { cx: 258, cz: -234, rx: 30, rz: 26 },  // NE 66m Waterfall Plunge Pool
  { cx: -284, cz: 198, rx: 24, rz: 20 },  // SW 52m Waterfall Plunge Pool (feeds Grand River)
];

// Distance from point (lx, lz) to line segment (ax, az)-(bx, bz)
function distToSegment2D(lx, lz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return { dist: Math.hypot(lx - ax, lz - az), t: 0 };
  const t = clamp(((lx - ax) * vx + (lz - az) * vz) / lenSq, 0, 1);
  return { dist: Math.hypot(lx - (ax + vx * t), lz - (az + vz * t)), t };
}

// Stream & Grand Mountain River centerline helper
function distToStreamAndWidth(lx, lz) {
  let minD = 999;
  let widthAtMin = 4.2;

  // Segment 1: Inner plunge pool outlet (-10, -34) curving south-southwest to (-16, -6) -> (-10, +6)
  if (lz >= -38 && lz <= 12 && Math.abs(lx) < 35) {
    const t = clamp((lz - (-34)) / 42.0, 0, 1);
    const sx = -9.5 - Math.sin(t * Math.PI * 0.92) * 8.5 + t * t * 9.5;
    const d1 = Math.abs(lx - sx);
    if (d1 < minD) {
      minD = d1;
      widthAtMin = 4.0;
    }
  }

  // Segment 2: Inner East-West brook crossing directly beneath Arched Footbridge at (0, +8)
  if (lx >= -16 && lx <= 56 && lz >= -6 && lz <= 46) {
    const u = clamp((lx + 10) / 54.0, 0, 1);
    const sz = 8.0 + Math.sin(u * Math.PI * 1.15) * 3.8 + smoothstep(0.45, 1.0, u) * 14.0;
    const d2 = Math.abs(lz - sz);
    if (d2 < minD) {
      minD = d2;
      widthAtMin = 3.85;
    }
  }

  // Segment 3: Tributary connecting inner brook (44, 21) southeast into the Grand Emerald River (88, 126)
  if (lx >= 34 && lx <= 104 && lz >= 14 && lz <= 138) {
    const segT = distToSegment2D(lx, lz, 44, 21, 88, grandRiverZ(88));
    if (segT.dist < minD) {
      minD = segT.dist;
      widthAtMin = lerp(3.8, 6.2, segT.t);
    }
  }

  // Segment 4: Grand Emerald Mountain River sweeping across the entire 1,300m valley floor!
  if (lx >= -650 && lx <= 650 && lz >= 50 && lz <= 275) {
    const rz = grandRiverZ(lx);
    const dRiver = Math.abs(lz - rz);
    if (dRiver < minD) {
      minD = dRiver;
      widthAtMin = 10.5 + Math.sin(lx * 0.015) * 1.8;
    }
  }

  // Segment 5: NW Waterfall crystal brook flowing SE from (-224, -264) to (-158, -196)
  if (lx >= -250 && lx <= -140 && lz >= -285 && lz <= -180) {
    const segNW = distToSegment2D(lx, lz, -224, -264, -158, -196);
    if (segNW.dist < minD) {
      minD = segNW.dist;
      widthAtMin = lerp(7.2, 4.2, segNW.t);
    }
  }

  // Segment 6: NE Waterfall crystal brook flowing WSW from (+258, -234) to (+165, -214)
  if (lx >= 150 && lx <= 280 && lz >= -260 && lz <= -195) {
    const segNE = distToSegment2D(lx, lz, 258, -234, 165, -214);
    if (segNE.dist < minD) {
      minD = segNE.dist;
      widthAtMin = lerp(7.5, 4.4, segNE.t);
    }
  }

  return { dist: minD, halfW: widthAtMin };
}

function bridgeDeckLocalH(lx, lz) {
  // 1. Central Arched Mossy Stone Footbridge at (0, +8)
  if (Math.abs(lx - BRIDGE_X) <= BRIDGE_HALF_W && lz >= BRIDGE_Z_MIN && lz <= BRIDGE_Z_MAX) {
    const u = (lz - BRIDGE_Z_MIN) / (BRIDGE_Z_MAX - BRIDGE_Z_MIN);
    return 0.72 + Math.sin(u * Math.PI) * 1.48;
  }
  // 2. South Grand River Bridge at (0, ~170.8)
  if (Math.abs(lx - S_BRIDGE_X) <= S_BRIDGE_HALF_W && lz >= S_BRIDGE_Z_MIN && lz <= S_BRIDGE_Z_MAX) {
    const u = (lz - S_BRIDGE_Z_MIN) / (S_BRIDGE_Z_MAX - S_BRIDGE_Z_MIN);
    return 1.35 + Math.sin(u * Math.PI) * 3.45;
  }
  // 3. East Pagoda River Bridge at (+205, ~93.7)
  if (Math.abs(lx - E_BRIDGE_X) <= E_BRIDGE_HALF_W && lz >= E_BRIDGE_Z_MIN && lz <= E_BRIDGE_Z_MAX) {
    const u = (lz - E_BRIDGE_Z_MIN) / (E_BRIDGE_Z_MAX - E_BRIDGE_Z_MIN);
    return 1.30 + Math.sin(u * Math.PI) * 3.25;
  }
  return null;
}

function pagodaStairLocalH(lx, lz) {
  // Fast AABB reject around the eastern pagoda stairway & summit terrace
  if (lx < 155 || lx > 232 || lz < -182 || lz > -116) return null;

  // Walkable Mossy Stone Stairway ascending from (STAIR_X0, STAIR_Z0) to (STAIR_X1, STAIR_Z1)
  const dx = STAIR_X1 - STAIR_X0;
  const dz = STAIR_Z1 - STAIR_Z0;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const rx = lx - STAIR_X0;
  const rz = lz - STAIR_Z0;
  const along = rx * ux + rz * uz;
  const perp = Math.abs(-rx * uz + rz * ux);

  if (along >= -2.0 && along <= len + 4.5 && perp <= STAIR_HALF_W + 0.35) {
    const t = clamp(along / len, 0, 1);
    return lerp(STAIR_Y0, STAIR_Y1 + 0.85, t);
  }

  // Pagoda Octagonal Stone Terrace platform at (PAGODA_X, PAGODA_Z)
  const pd = Math.hypot(lx - PAGODA_X, lz - PAGODA_Z);
  if (pd <= 13.8) {
    return PAGODA_Y + 0.85;
  }
  return null;
}

function southPassX(z) {
  return Math.sin((z - 170) * 0.018) * 10 * smoothstep(55, 110, z) * (1 - smoothstep(140, 162, z))
    + Math.sin((z - 330) * 0.016) * 14 * smoothstep(190, 250, z) * (1 - smoothstep(300, 325, z));
}

function localTerrainH(lx, lz) {
  const r = Math.hypot(lx, lz);
  const outerBlend = smoothstep(105, 175, r);
  const innerBlend = 1.0 - smoothstep(105, 165, r);

  // Rolling mossy primeval hills & terraced rocky valley shelves (preserved in inner valley!)
  const hill1 = Math.sin(lx * 0.048 + lz * 0.032) * 2.1 + Math.cos(lx * 0.034 - lz * 0.056) * 1.85;
  const hill2 = Math.sin(lx * 0.11 - lz * 0.088 + 0.9) * 0.55 + Math.cos(lx * 0.075 + lz * 0.105) * 0.42;

  // Inner valley flanking walls (smoothly fade out past r=105..165 into the grand outer mountain wilderness!)
  const sideDist = Math.abs(lx);
  const innerValleyWalls =
    smoothstep(24, 118, sideDist) *
    (14.5 + 5.5 * Math.sin(lz * 0.055 + (lx > 0 ? 0.5 : -0.7))) *
    innerBlend;
  const rawMid = smoothstep(42, 116, r) * 6.4 * innerBlend;

  // Outer 1,300m rocky wilderness: elevated pine plateaus (+12..+62m), rocky ridges & deep forest ravines!
  const macroSwell =
    Math.sin(lx * 0.0085 + lz * 0.0052) * 13.5 +
    Math.cos(lx * 0.0062 - lz * 0.0094 + 0.7) * 12.5 +
    Math.sin((lx - lz) * 0.0048) * 10.5;
  const midRidge =
    Math.sin(lx * 0.019 - lz * 0.015 + 1.2) * 4.8 +
    Math.cos(lx * 0.023 + lz * 0.017) * 4.0;
  // Elevated terraced pine plateau shelves across outer quadrants
  const plateauRaw = clamp((macroSwell + 18.0) / 48.0, 0, 1);
  const plateauTerrace = Math.floor(plateauRaw * 4.0) * 0.25 + smoothstep(0.15, 0.85, (plateauRaw * 4.0) % 1.0) * 0.25;
  const outerHighlands = (10.5 + plateauTerrace * 34.0 + midRidge + smoothstep(260, 560, r) * 14.0) * outerBlend;

  // Deep rocky forest ravines carving dramatically between outer pine plateaus
  const ravineWave = Math.abs(Math.sin(lx * 0.0068 - lz * 0.0082 + 0.4));
  const ravineCut = (1.0 - smoothstep(0.0, 0.18, ravineWave)) * 13.5 * smoothstep(180, 320, r);

  // Colossal outer basin rim rise (r = 580..760m) seamlessly merging into the 36 karst peaks
  const angR = Math.atan2(lz, lx);
  const rimRise = smoothstep(575, 675, r) * (24.0 + 9.5 * Math.sin(angR * 8.0 + 0.5));
  const outerSkirt = smoothstep(665, 760, r) * (32.0 + 11.0 * Math.cos(angR * 12.0 - 0.3));

  let h = 1.55 + hill1 + hill2 + innerValleyWalls + rawMid + outerHighlands - ravineCut + rimRise + outerSkirt;

  // Steep mossy rocky amphitheater rise behind the central northern waterfall cliff (z in [-132, -58])
  if (lz < -58 && lz > -135) {
    const cliffZ = smoothstep(-60, -84, lz) * (1.0 - smoothstep(-98, -132, lz));
    const cliffX = 1.0 - smoothstep(24, 66, Math.abs(lx));
    h += cliffZ * cliffX * 26.0;
  }

  // Dramatic rocky cliff highlands rising behind the 3 monumental outer waterfalls!
  const nwCliffM = 1.0 - smoothstep(28, 72, Math.hypot(lx - (-252), lz - (-308)));
  const neCliffM = 1.0 - smoothstep(30, 76, Math.hypot(lx - 294, lz - (-278)));
  const swCliffM = 1.0 - smoothstep(26, 68, Math.hypot(lx - (-294), lz - 160));
  h += nwCliffM * 26.0 + neCliffM * 28.0 + swCliffM * 22.0;

  // Winding Mossy Mountain Passes connecting central valley to outer wonders (walkable gentle trails!)
  // Pass 1: South Pass from Return Portal (0, 50) -> South River Bridge (0, 171) -> South Rock Arch (0, 330) -> (0, 460)
  if (lz > 50 && lz < 480 && Math.abs(lx) < 52) {
    const passCx = southPassX(lz);
    const pw = 1.0 - smoothstep(11.0, 32.0, Math.abs(lx - passCx));
    const pz = smoothstep(50, 75, lz) * (1.0 - smoothstep(430, 480, lz));
    const targetH = 1.8 + smoothstep(200, 440, lz) * 6.5;
    h = lerp(h, targetH, pw * pz * 0.84);
  }

  // Pass 2: NW Waterfall Canyon Pass from (-28, -95) -> NW Arch (-145, -165) -> NW Pool Overlook (-205, -242)
  if (lx < 0 && lx > -260 && lz < -55 && lz > -290) {
    const sNW1 = distToSegment2D(lx, lz, -36, -98, -145, -165);
    const sNW2 = distToSegment2D(lx, lz, -145, -165, -206, -242);
    const dNW = Math.min(sNW1.dist, sNW2.dist);
    if (dNW < 38) {
      const mNW = 1.0 - smoothstep(12, 36, dNW);
      h = lerp(h, 3.2, mNW * 0.86);
    }
  }

  // Pass 3: SW River & Arch Pass from (-45, 72) -> SW Arch (-190, 125) -> SW Pool Overlook (-255, 178)
  if (lx < -10 && lx > -295 && lz > 45 && lz < 215) {
    const sSW1 = distToSegment2D(lx, lz, -45, 72, -190, 125);
    const sSW2 = distToSegment2D(lx, lz, -190, 125, -255, 178);
    const dSW = Math.min(sSW1.dist, sSW2.dist);
    if (dSW < 36) {
      const mSW = 1.0 - smoothstep(12, 34, dSW);
      h = lerp(h, 2.8, mSW * 0.85);
    }
  }

  // Pass 4: East Valley Pass from (45, -15) -> Stairway Foot (164, -124) & East River Bridge (205, 94) -> NE Pool Overlook (220, -210)
  if (lx > 25 && lx < 275 && lz > -245 && lz < 140) {
    const sE1 = distToSegment2D(lx, lz, 48, -18, STAIR_X0, STAIR_Z0);
    const sE2 = distToSegment2D(lx, lz, 150, -90, E_BRIDGE_X, E_BRIDGE_Z_MIN - 6);
    const sE3 = distToSegment2D(lx, lz, 120, -155, 224, -218);
    const dE = Math.min(sE1.dist, Math.min(sE2.dist, sE3.dist));
    if (dE < 34) {
      const mE = 1.0 - smoothstep(10, 32, dE);
      h = lerp(h, 4.8, mE * 0.84);
    }
  }

  // Ancient Mountain-Top Pagoda Sanctuary dramatic Eastern Granite Ridge at (+210, -160) (+26.0m summit!)
  const pagDist = Math.hypot(lx - PAGODA_X, lz - PAGODA_Z);
  if (pagDist < 72) {
    const pagRidge = 1.0 - smoothstep(20.0, 68.0, pagDist);
    h = lerp(h, PAGODA_Y, pagRidge);
  }
  // Smooth rocky ramp spine supporting the walkable Pagoda Mossy Stone Stairway
  if (lx >= 152 && lx <= 212 && lz >= -162 && lz <= -114) {
    const stSeg = distToSegment2D(lx, lz, STAIR_X0, STAIR_Z0, STAIR_X1, STAIR_Z1);
    if (stSeg.dist < 16.0) {
      const stMask = 1.0 - smoothstep(5.5, 15.5, stSeg.dist);
      const stTarget = lerp(STAIR_Y0 - 0.35, STAIR_Y1 - 0.15, stSeg.t);
      h = lerp(h, stTarget, stMask * 0.92);
    }
  }

  // Central Plunge Pool Basin around (0, -46) (carved below POOL_Y = -0.20)
  const dpx = lx - POOL_CX;
  const dpz = lz - POOL_CZ;
  const pAng = Math.atan2(dpz, dpx);
  const pRad = 18.5 + 2.2 * Math.sin(pAng * 3.0 + 0.5) + 1.2 * Math.cos(pAng * 5.0 - 0.6);
  const pDist = Math.hypot(dpx / 1.18, dpz / 0.95);
  const poolFactor = 1.0 - smoothstep(pRad - 5.2, pRad + 8.5, pDist);
  const poolBed = -1.75 + smoothstep(0, pRad, pDist) * 1.25;
  h = lerp(h, poolBed, poolFactor);

  // 3 Outer Waterfall Plunge Pool Basins (carved cleanly below POOL_Y = -0.20!)
  for (let i = 0; i < OUTER_POOLS.length; i++) {
    const op = OUTER_POOLS[i];
    const od = Math.hypot((lx - op.cx) / op.rx, (lz - op.cz) / op.rz);
    if (od < 1.65) {
      const opFactor = 1.0 - smoothstep(0.72, 1.52, od);
      const opBed = -1.95 + smoothstep(0, 1.0, od) * 1.35;
      h = lerp(h, opBed, opFactor);
    }
  }

  // Meandering Jade Forest Brook, Tributaries & Wide Grand Mountain River Channel
  const st = distToStreamAndWidth(lx, lz);
  if (st.dist < st.halfW + 10.5) {
    const streamFactor = 1.0 - smoothstep(st.halfW * 0.62, st.halfW + 9.2, st.dist);
    h = lerp(h, -1.45, streamFactor * 0.95);
  }

  // Smooth bridge abutment banks for Central Bridge (0, +8) & Outer Grand River Bridges!
  const abutN = 1.0 - smoothstep(2.4, 6.4, Math.hypot(lx - BRIDGE_X, lz - (BRIDGE_Z_MIN - 1.2)));
  const abutS = 1.0 - smoothstep(2.4, 6.4, Math.hypot(lx - BRIDGE_X, lz - (BRIDGE_Z_MAX + 1.2)));
  h = lerp(h, 0.74, Math.max(abutN, abutS) * 0.88);

  const sAbutN = 1.0 - smoothstep(3.8, 10.5, Math.hypot(lx - S_BRIDGE_X, lz - (S_BRIDGE_Z_MIN - 1.5)));
  const sAbutS = 1.0 - smoothstep(3.8, 10.5, Math.hypot(lx - S_BRIDGE_X, lz - (S_BRIDGE_Z_MAX + 1.5)));
  h = lerp(h, 1.36, Math.max(sAbutN, sAbutS) * 0.90);

  const eAbutN = 1.0 - smoothstep(3.6, 10.0, Math.hypot(lx - E_BRIDGE_X, lz - (E_BRIDGE_Z_MIN - 1.5)));
  const eAbutS = 1.0 - smoothstep(3.6, 10.0, Math.hypot(lx - E_BRIDGE_X, lz - (E_BRIDGE_Z_MAX + 1.5)));
  h = lerp(h, 1.32, Math.max(eAbutN, eAbutS) * 0.90);

  // Winding Mossy Woodland Trail: Return Portal (0, 50) -> Spawn (0, 36) -> Bridge South (0, 15)
  if (lz > 13 && lz < 62 && Math.abs(lx) < 22) {
    const trailCenter = Math.sin((lz - 36) * 0.11) * 1.6 * smoothstep(50, 38, lz) * smoothstep(14, 24, lz);
    const trailW = 1.0 - smoothstep(5.5, 14.5, Math.abs(lx - trailCenter));
    const trailZ = smoothstep(13.5, 19.0, lz) * (1.0 - smoothstep(54.0, 61.5, lz));
    const trailMask = trailW * trailZ;
    const trailT = clamp((lz - 15.0) / 35.0, 0, 1);
    const trailTarget = lerp(0.76, 1.85, smoothstep(0, 1, trailT));
    h = lerp(h, trailTarget, trailMask);
  }

  // Return Portal level mossy stone plaza around (0, 50)
  const retDist = Math.hypot(lx, lz - 50);
  if (retDist < 18) {
    const retMask = 1.0 - smoothstep(8.5, 16.0, retDist);
    h = lerp(h, 1.85, retMask);
  }

  // Clear mossy forest floor trail from Bridge North (0, 1) -> Walk-Under Rock Arch (0, -16) -> Pool Overlook (0, -27)
  if (lz >= -30 && lz <= 2 && Math.abs(lx) < 20) {
    const passW = 1.0 - smoothstep(6.2, 13.5, Math.abs(lx - 1.2));
    const passZ = smoothstep(-30, -23, lz) * (1.0 - smoothstep(-2, 2.5, lz));
    h = lerp(h, 0.72, passW * passZ * 0.90);
  }

  // Dramatic rocky shoulders anchoring the Central Walk-Under Natural Granite Rock Arch at (-15, -16) and (+15, -16)
  const archL = 1.0 - smoothstep(4.5, 14.5, Math.hypot(lx - (-16.5), lz - (-16)));
  const archR = 1.0 - smoothstep(4.5, 14.5, Math.hypot(lx - 16.5, lz - (-16)));
  h += (archL + archR) * 5.2;

  // Serene Moss-Roofed Woodland Stone Shrine terrace overlooking the plunge pool at (+28, -42)
  const shDist = Math.hypot(lx - 28, lz - (-42));
  if (shDist < 17) {
    const shMask = 1.0 - smoothstep(7.8, 15.2, shDist);
    h = lerp(h, 1.55, shMask);
  }

  return Number.isFinite(h) ? h : 1.5;
}

/* ===== MAIN FACTORY ===== */

export function createForestRealm(ctx = {}) {
  const { THREE, scene, groundY, toon } = ctx;
  if (!THREE) throw new Error('createForestRealm requires ctx.THREE');

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTexs = [];

  function trackGeo(g) {
    sanitizeGeometry(THREE, g);
    ownedGeos.push(g);
    return g;
  }
  function trackMat(m) {
    ownedMats.push(m);
    return m;
  }
  function trackTex(t) {
    ownedTexs.push(t);
    return t;
  }

  function makeToonOrStd(color, opts = {}) {
    if (typeof toon === 'function' && !opts._std) {
      const toonOpts = Object.assign({}, opts);
      delete toonOpts._std;
      delete toonOpts.roughness;
      delete toonOpts.metalness;
      const m = toon(color, toonOpts);
      return trackMat(m);
    }
    const clean = Object.assign({ color }, opts);
    delete clean._std;
    delete clean._gKind;
    delete clean._hairHl;
    return trackMat(new THREE.MeshStandardMaterial(clean));
  }

  function makeStdMat(opts) {
    return trackMat(new THREE.MeshStandardMaterial(opts));
  }

  /* ===== COORDINATES & FLOOR QUERIES ===== */

  const owX = FOREST_REALM_DEF.overworldX;
  const owZ = FOREST_REALM_DEF.overworldZ;
  const rawOwY = typeof groundY === 'function' ? groundY(owX, owZ) : 17.76;
  const owY = Number.isFinite(rawOwY) ? rawOwY : 17.76;

  const rawAppY = typeof groundY === 'function' ? groundY(owX, owZ + 19) : owY;
  const appY = Number.isFinite(rawAppY) ? rawAppY : owY;

  const cX = FOREST_REALM_DEF.centerX;
  const cZ = FOREST_REALM_DEF.centerZ;
  const fY = FOREST_REALM_DEF.floorY;
  const realmRadius = FOREST_REALM_DEF.radius;

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - owX;
    const lz = z - owZ;
    const d = Math.hypot(lx, lz);
    if (d > 12.0) return null;

    const baseTerrain = typeof groundY === 'function' ? groundY(x, z) : owY;
    const safeBase = Number.isFinite(baseTerrain) ? baseTerrain : owY;

    // Grand south-facing mossy granite terrace steps (zLocal = 4.2..11.6, |xLocal| <= 5.4)
    if (lz >= 3.8 && lz <= 11.8 && Math.abs(lx) <= 5.6) {
      const sideBlend = 1.0 - smoothstep(4.4, 5.6, Math.abs(lx));
      const stairT = 1.0 - smoothstep(4.4, 11.4, lz);
      const stairY = lerp(safeBase, owY + 0.82, stairT);
      return lerp(safeBase, stairY, sideBlend);
    }

    // Main mossy stone terrace dais (flat top y = owY + 0.82 within r <= 6.4, smooth ramp out to 11.4)
    if (d <= 6.4) return owY + 0.82;
    if (d <= 11.4) {
      const t = 1.0 - smoothstep(6.4, 11.4, d);
      return lerp(safeBase, owY + 0.82, t);
    }
    return null;
  }

  let houseSys = null;

  function floorAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - cX;
    const lz = z - cZ;
    if (Math.hypot(lx, lz) > realmRadius + 40) return null;

    const th = localTerrainH(lx, lz);
    // Keep player smoothly wade-able on crystal brook, mountain river & plunge pool floors
    let surf = Math.max(POOL_Y - 0.14, th);

    // Arched mossy stone bridges (central footbridge + South & East Grand River Bridges)
    const bH = bridgeDeckLocalH(lx, lz);
    if (bH !== null && bH > surf) {
      surf = bH;
    }

    // Walkable Grand Mossy Stone Stairway & Mountain-Top Pagoda Sanctuary Terrace
    const pH = pagodaStairLocalH(lx, lz);
    if (pH !== null && pH > surf) {
      surf = pH;
    }

    // Smoothly walkable Return Portal mossy stone terrace & north-facing steps at (0, 50)
    const rlx = lx - FOREST_REALM_DEF.returnOffset[0];
    const rlz = FOREST_REALM_DEF.returnOffset[1] - lz; // positive toward -Z (stair direction)
    const rDist = Math.hypot(rlx, rlz);
    if (rDist <= 11.0) {
      const daisTopH = localTerrainH(FOREST_REALM_DEF.returnOffset[0], FOREST_REALM_DEF.returnOffset[1]) + 0.78;
      let portalH = surf;
      if (rlz >= 3.4 && rlz <= 10.6 && Math.abs(rlx) <= 5.0) {
        const sideBlend = 1.0 - smoothstep(4.0, 5.0, Math.abs(rlx));
        const stairT = 1.0 - smoothstep(4.0, 10.2, rlz);
        portalH = lerp(surf, lerp(surf, daisTopH, stairT), sideBlend);
      } else if (rDist <= 5.8) {
        portalH = daisTopH;
      } else if (rDist <= 10.0) {
        portalH = lerp(surf, daisTopH, 1.0 - smoothstep(5.8, 10.0, rDist));
      }
      if (portalH > surf) surf = portalH;
    }

    let worldY = fY + surf;
    if (houseSys) {
      const hy = houseSys.floorAt(x, z, feetY);
      if (hy !== null && hy > worldY) worldY = hy;
    }
    return worldY;
  }

  const overworldPos = { x: owX, y: owY, z: owZ };
  const approachPos = { x: owX, y: appY, z: owZ + 19, face: Math.PI };
  const spawnX = cX + FOREST_REALM_DEF.spawnOffset[0];
  const spawnZ = cZ + FOREST_REALM_DEF.spawnOffset[1];
  const spawnPos = { x: spawnX, y: floorAt(spawnX, spawnZ), z: spawnZ, face: Math.PI };
  const returnX = cX + FOREST_REALM_DEF.returnOffset[0];
  const returnZ = cZ + FOREST_REALM_DEF.returnOffset[1];
  const returnPos = { x: returnX, y: floorAt(returnX, returnZ), z: returnZ };

  /* ===== SHARED PROCEDURAL TEXTURES & MATERIALS ===== */

  const forestFloorTex = trackTex(makeForestFloorTexture(THREE));
  const graniteTex = trackTex(makeStratifiedGraniteTexture(THREE));
  const particleTex = trackTex(makeSoftParticleTexture(THREE));

  const graniteMat = makeStdMat({
    map: graniteTex,
    color: 0xdce4de,
    emissive: 0x2a3530,
    emissiveIntensity: 0.30,
    roughness: 0.80,
    metalness: 0.02,
  });
  const darkGraniteMat = makeStdMat({
    map: graniteTex,
    color: 0xb0bcb5,
    emissive: 0x1e2824,
    emissiveIntensity: 0.22,
    roughness: 0.84,
    metalness: 0.02,
  });
  const mossMat = makeToonOrStd(0x3a8444, { roughness: 0.86 });
  const richMossMat = makeToonOrStd(0x4a9c4e, { roughness: 0.82 });
  const ancientBarkMat = makeToonOrStd(0x6b4b32, { roughness: 0.92 });
  const shrineWoodMat = makeStdMat({
    color: 0x8e5c3a,
    emissive: 0x26180c,
    emissiveIntensity: 0.24,
    roughness: 0.78,
    metalness: 0.04,
  });

  const spiritCrystalMat = makeStdMat({
    color: 0x46f592,
    emissive: 0x18a85c,
    emissiveIntensity: 0.78,
    roughness: 0.16,
    metalness: 0.14,
    transparent: true,
    opacity: 0.90,
  });
  const returnCrystalMat = makeStdMat({
    color: 0x52ffcf,
    emissive: 0x16a882,
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.14,
    transparent: true,
    opacity: 0.90,
  });
  const warmLanternGlowMat = makeStdMat({
    color: 0xffe896,
    emissive: 0xffb838,
    emissiveIntensity: 1.45,
    roughness: 0.22,
  });

  /* ===== HELPER: BUILD COLOSSAL ROCKY FOREST PORTAL ARCHITECTURE ===== */

  function buildForestPortalGate(isReturn) {
    const scale = isReturn ? 0.90 : 1.0;
    const graniteParts = [];
    const mossParts = [];
    const rootParts = [];
    const crystalParts = [];

    // 1. Deep stratified stone footing (y = -4.5..+0.8) & grand mossy stepped terrace facing +Z
    const footingBase = new THREE.CylinderGeometry(7.8 * scale, 9.6 * scale, 5.2, 8);
    pushTransformedPart(THREE, graniteParts, footingBase, { y: -1.9 });
    footingBase.dispose();

    const daisTop = new THREE.CylinderGeometry(6.8 * scale, 7.6 * scale, 0.42, 8);
    pushTransformedPart(THREE, graniteParts, daisTop, { y: 0.62 });
    daisTop.dispose();

    // Lush moss trim hugging terrace outer ledge
    const daisMoss = new THREE.CylinderGeometry(7.1 * scale, 7.4 * scale, 0.16, 8);
    pushTransformedPart(THREE, mossParts, daisMoss, { y: 0.78 });
    daisMoss.dispose();

    // Grand mossy stone staircase descending toward +Z
    const stepCount = 6;
    for (let s = 0; s < stepCount; s++) {
      const w = (9.4 - s * 0.24) * scale;
      const stepD = 1.28 * scale;
      const stepY = 0.74 - s * 0.15;
      const stepZ = (4.9 + s * 1.08) * scale;
      const stepGeo = new THREE.BoxGeometry(w, 0.44 + (stepCount - s) * 0.14, stepD);
      pushTransformedPart(THREE, graniteParts, stepGeo, { y: stepY - 0.18, z: stepZ });
      stepGeo.dispose();
    }

    // Flanking mossy stone terrace cheek walls
    for (const side of [-1, 1]) {
      const cheek = new THREE.BoxGeometry(0.95 * scale, 1.2 * scale, 7.0 * scale);
      pushTransformedPart(THREE, graniteParts, cheek, {
        x: side * 4.85 * scale,
        y: 0.36 * scale,
        z: 7.6 * scale,
        rx: 0.11,
      });
      cheek.dispose();

      const cheekMoss = new THREE.BoxGeometry(1.04 * scale, 0.24 * scale, 7.05 * scale);
      pushTransformedPart(THREE, mossParts, cheekMoss, {
        x: side * 4.85 * scale,
        y: 1.02 * scale,
        z: 7.6 * scale,
        rx: 0.11,
      });
      cheekMoss.dispose();
    }

    // 2. Twin Monumental Mossy Stratified Granite Monolith Pillars (~20m total width!)
    const pillarX = 6.9 * scale;
    const strataLevels = [
      { y: 2.0, w: 3.6, h: 3.2, d: 4.0, ox: 0.2 },
      { y: 5.0, w: 3.3, h: 3.1, d: 3.6, ox: 0.05 },
      { y: 8.0, w: 3.0, h: 3.2, d: 3.3, ox: -0.05 },
      { y: 11.1, w: 2.85, h: 3.2, d: 3.1, ox: 0.08 },
      { y: 14.2, w: 2.75, h: 3.1, d: 2.95, ox: -0.04 },
      { y: 17.2, w: 3.1, h: 3.0, d: 3.1, ox: 0.0 },
    ];

    for (const side of [-1, 1]) {
      // Stratified granite monolith stack
      for (let k = 0; k < strataLevels.length; k++) {
        const st = strataLevels[k];
        const block = new THREE.BoxGeometry(st.w * scale, st.h * scale, st.d * scale);
        pushTransformedPart(THREE, graniteParts, block, {
          x: side * (pillarX + st.ox * scale),
          y: st.y * scale,
          ry: side * (k % 2 === 0 ? 0.04 : -0.05),
        });
        block.dispose();

        // Lush emerald moss shelf on every other granite ledge
        if (k % 2 === 1) {
          const mShelf = new THREE.BoxGeometry((st.w + 0.24) * scale, 0.34 * scale, (st.d + 0.24) * scale);
          pushTransformedPart(THREE, mossParts, mShelf, {
            x: side * (pillarX + st.ox * scale),
            y: (st.y + st.h * 0.52) * scale,
          });
          mShelf.dispose();
        }
      }

      // Outer Karst Rock Buttress Crags widening the silhouette to ~20m!
      const buttLo = new THREE.DodecahedronGeometry(2.45 * scale, 0);
      pushTransformedPart(THREE, graniteParts, buttLo, {
        x: side * (pillarX + 2.35 * scale),
        y: 3.8 * scale,
        sx: 1.05,
        sy: 2.25,
        sz: 1.0,
        rz: side * 0.12,
      });
      buttLo.dispose();

      const buttMid = new THREE.DodecahedronGeometry(1.9 * scale, 0);
      pushTransformedPart(THREE, graniteParts, buttMid, {
        x: side * (pillarX + 2.05 * scale),
        y: 10.6 * scale,
        sx: 0.95,
        sy: 2.1,
        sz: 0.9,
        rz: side * 0.16,
      });
      buttMid.dispose();

      // Moss cap on buttress shoulder
      const buttMoss = new THREE.SphereGeometry(1.65 * scale, 7, 5);
      pushTransformedPart(THREE, mossParts, buttMoss, {
        x: side * (pillarX + 2.2 * scale),
        y: 13.8 * scale,
        sx: 1.15,
        sy: 0.45,
        sz: 1.05,
      });
      buttMoss.dispose();

      // Gnarled Ancient Living Tree Roots wrapping up the granite pillars & sprawling onto terrace!
      for (let r = 0; r < 6; r++) {
        const ang = (r / 6) * Math.PI * 1.45;
        const ryBase = (1.6 + r * 2.8) * scale;
        const rootSeg = new THREE.CylinderGeometry(0.28 * scale, 0.44 * scale, 3.8 * scale, 6);
        pushTransformedPart(THREE, rootParts, rootSeg, {
          x: side * (pillarX + Math.cos(ang) * 1.65 * scale),
          y: ryBase,
          z: Math.sin(ang) * 1.65 * scale,
          rx: Math.cos(ang) * 0.34,
          rz: -side * (0.28 + (r % 2) * 0.12),
        });
        rootSeg.dispose();
      }
      // Sprawling anchor root claws gripping the terrace
      for (let c = 0; c < 3; c++) {
        const claw = new THREE.CylinderGeometry(0.18 * scale, 0.52 * scale, 3.6 * scale, 6);
        pushTransformedPart(THREE, rootParts, claw, {
          x: side * (pillarX + (c - 1) * 1.15 * scale),
          y: 1.15 * scale,
          z: (1.55 + c * 0.55) * scale,
          rx: 0.85,
          rz: -side * (0.22 - c * 0.18),
        });
        claw.dispose();
      }

      // Hanging green forest vines draping gracefully from pillar shoulders (away from banner!)
      for (let v = 0; v < 3; v++) {
        const vLen = (3.4 + v * 1.25) * scale;
        const vine = new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, vLen, 5);
        pushTransformedPart(THREE, mossParts, vine, {
          x: side * (pillarX + (0.85 + v * 0.65) * scale),
          y: (14.6 - v * 1.6) * scale - vLen * 0.4,
          z: (v % 2 === 0 ? 1.45 : -1.45) * scale,
          rz: side * 0.05,
        });
        vine.dispose();
      }

      // Glowing emerald spirit crystal veins inlaid along inner pillar faces
      for (const fz of [-1, 1]) {
        const runeStrip = new THREE.BoxGeometry(0.26 * scale, 11.4 * scale, 0.18 * scale);
        pushTransformedPart(THREE, crystalParts, runeStrip, {
          x: side * (pillarX - 1.38 * scale),
          y: 9.2 * scale,
          z: fz * 0.95 * scale,
        });
        runeStrip.dispose();
      }

      // Ancient windswept mountain pine boughs growing out from the upper rocky pillar shoulders!
      const pineTrunk = new THREE.CylinderGeometry(0.24 * scale, 0.42 * scale, 4.4 * scale, 6);
      pushTransformedPart(THREE, rootParts, pineTrunk, {
        x: side * (pillarX + 0.95 * scale),
        y: 19.6 * scale,
        rz: -side * 0.52,
      });
      pineTrunk.dispose();

      // Layered bonsai-like sculpted pine foliage clouds
      const pads = [
        { ox: 2.0, oy: 21.3, oz: 0.0, sx: 2.3, sy: 0.72, sz: 1.75 },
        { ox: 0.4, oy: 22.2, oz: -0.35, sx: 1.9, sy: 0.68, sz: 1.5 },
        { ox: 3.1, oy: 20.5, oz: 0.4, sx: 1.6, sy: 0.58, sz: 1.35 },
      ];
      for (let p = 0; p < pads.length; p++) {
        const pd = pads[p];
        const padGeo = new THREE.DodecahedronGeometry(1.0 * scale, 0);
        pushTransformedPart(THREE, mossParts, padGeo, {
          x: side * (pillarX + pd.ox * scale),
          y: pd.oy * scale,
          z: pd.oz * scale,
          sx: pd.sx,
          sy: pd.sy,
          sz: pd.sz,
        });
        padGeo.dispose();
      }
    }

    // 3. Colossal Carved Cliff-Stone Arch spanning the twin monoliths
    const archSegments = 14;
    for (let i = 0; i <= archSegments; i++) {
      const u = i / archSegments;
      const ang = lerp(Math.PI, 0, u);
      const lift = Math.sin(u * Math.PI);
      const ax = Math.cos(ang) * 6.85 * scale;
      const ay = (14.0 + Math.sin(ang) * 5.7 + lift * lift * 1.15) * scale;
      const tilt = ang - Math.PI * 0.5;

      const stoneBlock = new THREE.BoxGeometry(1.85 * scale, 2.05 * scale, 2.65 * scale);
      pushTransformedPart(THREE, graniteParts, stoneBlock, {
        x: ax,
        y: ay,
        rz: tilt * 0.72,
      });
      stoneBlock.dispose();

      // Lush emerald moss cushion crowning the upper arch stone
      if (i >= 1 && i <= archSegments - 1) {
        const archMoss = new THREE.BoxGeometry(1.95 * scale, 0.42 * scale, 2.75 * scale);
        pushTransformedPart(THREE, mossParts, archMoss, {
          x: ax,
          y: ay + 1.14 * scale,
          rz: tilt * 0.72,
        });
        archMoss.dispose();
      }

      // Subtle hanging moss fronds ONLY on outer flanks (keep banner center |x| < 5.0 completely clean!)
      if ((i >= 2 && i <= 4) || (i >= archSegments - 4 && i <= archSegments - 2)) {
        const vLen = (1.5 + (i % 2) * 0.7) * scale;
        const frond = new THREE.ConeGeometry(0.20 * scale, vLen, 5);
        pushTransformedPart(THREE, mossParts, frond, {
          x: ax * 0.90,
          y: ay - 1.35 * scale - vLen * 0.4,
          z: -0.95 * scale,
          rx: Math.PI,
        });
        frond.dispose();
      }
    }

    // 4. Sculpted Keystone Crown & Glowing Emerald Forest Spirit Crystal Spire (reaching ~24.6m!)
    const keystone = new THREE.BoxGeometry(3.0 * scale, 2.4 * scale, 2.9 * scale);
    pushTransformedPart(THREE, graniteParts, keystone, { y: 20.8 * scale });
    keystone.dispose();

    const keystoneMoss = new THREE.BoxGeometry(3.15 * scale, 0.36 * scale, 3.0 * scale);
    pushTransformedPart(THREE, mossParts, keystoneMoss, { y: 22.1 * scale });
    keystoneMoss.dispose();

    // Central faceted Emerald Forest Spirit Crystal reaching y = 24.65m (22.2m for return gate)
    const centralCrystal = new THREE.OctahedronGeometry(1.25 * scale, 0);
    pushTransformedPart(THREE, crystalParts, centralCrystal, {
      y: 23.05 * scale,
      sx: 0.78,
      sy: 1.32,
      sz: 0.78,
    });
    centralCrystal.dispose();

    const crownNeedle = new THREE.ConeGeometry(0.68 * scale, 3.2 * scale, 6);
    pushTransformedPart(THREE, crystalParts, crownNeedle, { y: 23.08 * scale });
    crownNeedle.dispose();

    // Flanking emerald crystal shards framing the crown
    for (const side of [-1, 1]) {
      const shard = new THREE.ConeGeometry(0.55 * scale, 2.9 * scale, 5);
      pushTransformedPart(THREE, crystalParts, shard, {
        x: side * 1.45 * scale,
        y: 22.2 * scale,
        rz: -side * 0.28,
      });
      shard.dispose();
    }

    // 5. Four Glowing Emerald Stone Forest Lanterns on Pedestals flanking the south terrace (Overworld gate)
    if (!isReturn) {
      const lanternSpots = [
        [-6.4, 0.75, 5.8],
        [6.4, 0.75, 5.8],
        [-5.4, 0.14, 9.8],
        [5.4, 0.14, 9.8],
      ];
      for (let i = 0; i < lanternSpots.length; i++) {
        const [lx, ly, lz] = lanternSpots[i];
        const base = new THREE.CylinderGeometry(0.58, 0.78, 1.45, 6);
        pushTransformedPart(THREE, graniteParts, base, { x: lx, y: ly + 0.72, z: lz });
        base.dispose();

        const shelf = new THREE.BoxGeometry(1.25, 0.26, 1.25);
        pushTransformedPart(THREE, graniteParts, shelf, { x: lx, y: ly + 1.56, z: lz });
        shelf.dispose();

        const core = new THREE.OctahedronGeometry(0.46, 0);
        pushTransformedPart(THREE, crystalParts, core, { x: lx, y: ly + 2.12, z: lz, sy: 1.22 });
        core.dispose();

        const roof = new THREE.ConeGeometry(1.05, 0.72, 6);
        pushTransformedPart(THREE, graniteParts, roof, { x: lx, y: ly + 2.86, z: lz });
        roof.dispose();

        const roofMoss = new THREE.ConeGeometry(1.08, 0.28, 6);
        pushTransformedPart(THREE, mossParts, roofMoss, { x: lx, y: ly + 3.04, z: lz });
        roofMoss.dispose();
      }
    }

    const graniteGeo = trackGeo(mergeBufferGeometries(THREE, graniteParts));
    const mossGeo = trackGeo(mergeBufferGeometries(THREE, mossParts));
    const rootGeo = trackGeo(mergeBufferGeometries(THREE, rootParts));
    const crystalGeo = trackGeo(mergeBufferGeometries(THREE, crystalParts));
    for (let i = 0; i < graniteParts.length; i++) graniteParts[i].dispose();
    for (let i = 0; i < mossParts.length; i++) mossParts[i].dispose();
    for (let i = 0; i < rootParts.length; i++) rootParts[i].dispose();
    for (let i = 0; i < crystalParts.length; i++) crystalParts[i].dispose();

    return { graniteGeo, mossGeo, rootGeo, crystalGeo, scale };
  }

  /* ===== HELPER: RUNICAL MOSSY STONE & LEAF RINGS ===== */

  function buildRunicForestRingGeo(radius, ornaments, thickness) {
    const parts = [];
    const mainRing = new THREE.TorusGeometry(radius, thickness, 6, 36);
    parts.push(mainRing);

    const innerRing = new THREE.TorusGeometry(radius * 0.90, thickness * 0.52, 5, 30);
    parts.push(innerRing);

    for (let i = 0; i < ornaments; i++) {
      const a = (i / ornaments) * Math.PI * 2;
      const leaf = new THREE.OctahedronGeometry(thickness * 2.4, 0);
      pushTransformedPart(THREE, parts, leaf, {
        x: Math.cos(a) * (radius + thickness * 1.25),
        y: Math.sin(a) * (radius + thickness * 1.25),
        rz: a - Math.PI * 0.5,
        sx: 0.62,
        sy: 1.85,
        sz: 0.48,
      });
      leaf.dispose();
    }
    const merged = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return merged;
  }

  /* ===== A. COLOSSAL OVERWORLD ROCKY FOREST PORTAL (`portalGroup`) ===== */

  const portalGroup = new THREE.Group();
  portalGroup.name = 'ForestRealmOverworldPortal';
  portalGroup.position.set(owX, owY, owZ);
  portalGroup.rotation.y = FOREST_REALM_DEF.overworldFacing;
  portalGroup.visible = true;

  const owGate = buildForestPortalGate(false);

  const owGraniteMesh = new THREE.Mesh(owGate.graniteGeo, graniteMat);
  owGraniteMesh.castShadow = true;
  owGraniteMesh.receiveShadow = true;
  portalGroup.add(owGraniteMesh);

  const owMossMesh = new THREE.Mesh(owGate.mossGeo, richMossMat);
  owMossMesh.castShadow = true;
  owMossMesh.receiveShadow = true;
  portalGroup.add(owMossMesh);

  const owRootMesh = new THREE.Mesh(owGate.rootGeo, ancientBarkMat);
  owRootMesh.castShadow = true;
  portalGroup.add(owRootMesh);

  const owCrystalMesh = new THREE.Mesh(owGate.crystalGeo, spiritCrystalMat);
  portalGroup.add(owCrystalMesh);

  // Measure solid architectural height & width
  const archBox = new THREE.Box3();
  archBox.expandByObject(owGraniteMesh);
  archBox.expandByObject(owCrystalMesh);
  const measuredPortalHeight = archBox.max.y;
  const measuredPortalWidth = archBox.max.x - archBox.min.x;

  // Massive Shimmering Emerald-Gold Forest Spirit Dimensional Vortex (11.5m x 10.0m)
  const owVortexGeo = trackGeo(new THREE.PlaneGeometry(11.5, 10.0, 1, 1));
  const owVortexMat = trackMat(createForestVortexMaterial(THREE, false));
  const owVortexMesh = new THREE.Mesh(owVortexGeo, owVortexMat);
  owVortexMesh.position.set(0, 8.6, 0);
  portalGroup.add(owVortexMesh);

  // Counter-rotating mossy runic stone & emerald-gold leaf rings
  const ringOuterGeo = buildRunicForestRingGeo(5.75, 12, 0.16);
  const ringOuterMat = makeStdMat({
    color: 0x62b878,
    emissive: 0x248c4c,
    emissiveIntensity: 0.72,
    roughness: 0.42,
    metalness: 0.16,
  });
  const ringOuterMesh = new THREE.Mesh(ringOuterGeo, ringOuterMat);
  ringOuterMesh.position.set(0, 8.6, 0.28);
  portalGroup.add(ringOuterMesh);

  const ringInnerGeo = buildRunicForestRingGeo(4.65, 8, 0.12);
  const ringInnerMat = makeStdMat({
    color: 0xffe488,
    emissive: 0x38e882,
    emissiveIntensity: 1.05,
    roughness: 0.22,
    metalness: 0.22,
  });
  const ringInnerMesh = new THREE.Mesh(ringInnerGeo, ringInnerMat);
  ringInnerMesh.position.set(0, 8.6, -0.28);
  portalGroup.add(ringInnerMesh);

  // 85m Emerald-Gold Sky Beacon rising from the portal crown
  const beaconGeo = trackGeo(new THREE.CylinderGeometry(3.6, 6.0, 85.0, 20, 1, true));
  const beaconMat = trackMat(createForestBeaconMaterial(THREE));
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  beaconMesh.position.set(0, 14.5 + 42.5, 0);
  portalGroup.add(beaconMesh);

  // Razor-clear 512x160 Canvas2D Banner Plaque (ZERO overlapping ornaments over the text!)
  const owBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ PRIMEVAL DIMENSIONAL PORTAL ✦',
      FOREST_REALM_DEF.portalTitle,
      'Ancient Cliffs · Silver Falls · [E]',
      FOREST_REALM_DEF.hexCss,
      FOREST_REALM_DEF.secCss
    )
  );
  const owBannerGeo = trackGeo(new THREE.PlaneGeometry(9.6, 3.0));
  const owBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: owBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const owBannerMesh = new THREE.Mesh(owBannerGeo, owBannerMat);
  owBannerMesh.position.set(0, 18.0, 1.92);
  portalGroup.add(owBannerMesh);

  // Glowing emerald-gold forest spirit rune aura on terrace floor
  const auraGeo = trackGeo(new THREE.PlaneGeometry(11.8, 11.8));
  const auraMat = trackMat(createForestAuraDiscMaterial(THREE));
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.rotation.x = -Math.PI * 0.5;
  auraMesh.position.set(0, 0.88, 0);
  portalGroup.add(auraMesh);

  // Swirling emerald fireflies & golden leaves strictly around the portal FLANKS (never blocking banner!)
  const owFlankCount = 220;
  const owFlankPos = new Float32Array(owFlankCount * 3);
  const owFlankCol = new Float32Array(owFlankCount * 3);
  const owFlankSeed = new Float32Array(owFlankCount);
  const rngOwF = mulberry32(64812);
  const cFirefly = new THREE.Color(0xffe07a);
  const cEmerald = new THREE.Color(0x38e882);
  const cLeaf = new THREE.Color(0x98f26a);
  for (let i = 0; i < owFlankCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    owFlankPos[i * 3] = side * (6.8 + rngOwF() * 7.6);
    owFlankPos[i * 3 + 1] = 1.0 + rngOwF() * 21.0;
    owFlankPos[i * 3 + 2] = (rngOwF() - 0.5) * 14.0;
    owFlankSeed[i] = rngOwF() * Math.PI * 2;
    const pick = i % 3 === 0 ? cFirefly : i % 3 === 1 ? cEmerald : cLeaf;
    owFlankCol[i * 3] = pick.r;
    owFlankCol[i * 3 + 1] = pick.g;
    owFlankCol[i * 3 + 2] = pick.b;
  }
  const owFlankGeo = new THREE.BufferGeometry();
  owFlankGeo.setAttribute('position', new THREE.BufferAttribute(owFlankPos, 3));
  owFlankGeo.setAttribute('color', new THREE.BufferAttribute(owFlankCol, 3));
  trackGeo(owFlankGeo);
  const owFlankMat = trackMat(
    new THREE.PointsMaterial({
      map: particleTex,
      vertexColors: true,
      size: 0.46,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const owFlankPoints = new THREE.Points(owFlankGeo, owFlankMat);
  owFlankPoints.frustumCulled = false;
  portalGroup.add(owFlankPoints);

  /* ===== B. FULL EXPLORABLE ROCKY MOUNTAIN PRIMEVAL FOREST (`realmGroup`) ===== */

  const realmGroup = new THREE.Group();
  realmGroup.name = 'ForestRealmPrimevalWorld';
  realmGroup.position.set(cX, fY, cZ);
  realmGroup.visible = false;

  const colliders = []; // { type: 'cyl', x, z, r } or { type: 'box', cx, cz, hx, hz }

  // 1. Crisp Sunlit Mountain Sky Dome (radius = 1480m, BackSide, NaN-safe GLSL, recentered on player!)
  const skyDomeGeo = trackGeo(new THREE.SphereGeometry(1480, 40, 24));
  const skyDomeMat = trackMat(createSunlitForestSkyMaterial(THREE));
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  realmGroup.add(skyDomeMesh);

  // 2. Dual-Tier Sculpted Rocky Valley & Mountain-Pass Terrain (ZERO blur, ZERO cracks!)
  function colorTerrainVertex(lx, lz, h, ny) {
    const r = Math.hypot(lx, lz);
    let cr = 0.34;
    let cg = 0.56;
    let cb = 0.30;

    if (h < POOL_Y + 0.08) {
      // Crystal emerald-pebble riverbed & plunge pool floor
      const depthT = clamp((POOL_Y + 0.08 - h) / 1.8, 0, 1);
      cr = lerp(0.46, 0.14, depthT);
      cg = lerp(0.58, 0.34, depthT);
      cb = lerp(0.42, 0.32, depthT);
    } else {
      // Sunlit moss highland & alpine plateau variation
      const elevT = smoothstep(2.0, 26.0, h);
      const alpineT = smoothstep(28.0, 64.0, h);
      const patch = .5 + .5 * Math.sin(lx*.46 + Math.sin(lz*.39)) * Math.cos(lz*.52-lx*.21);
      cr = lerp(.105 + .075*patch, .32, elevT);
      cg = lerp(.32 + .095*patch, .52, elevT);
      cb = lerp(.145 - .045*patch, .24, elevT);

      // High pine plateau sunlit sage-granite tint
      cr = lerp(cr, 0.52, alpineT * 0.42);
      cg = lerp(cg, 0.58, alpineT * 0.35);
      cb = lerp(cb, 0.44, alpineT * 0.40);

      // Exposed sunlit stratified mountain granite on steeper rocky slopes!
      const slopeRock = smoothstep(0.87, 0.62, ny) * smoothstep(1.8, 11.0, h);
      cr = lerp(cr, 0.54, slopeRock * 0.86);
      cg = lerp(cg, 0.56, slopeRock * 0.86);
      cb = lerp(cb, 0.53, slopeRock * 0.86);

      // Warm mossy woodland earth trail running from Return Portal -> Spawn -> Bridge -> Arch -> Pool Overlook
      if (lz > -28 && lz < 56 && Math.abs(lx) < 12) {
        const trailCenter = lz > 14
          ? Math.sin((lz - 36) * 0.11) * 1.6 * smoothstep(50, 38, lz) * smoothstep(14, 24, lz)
          : 1.0 * smoothstep(-28, -14, lz);
        const trailT = (1.0 - smoothstep(1.15, 3.6+patch, Math.abs(lx - trailCenter))) *
          smoothstep(-28, -21, lz) * smoothstep(56, 48, lz);
        cr = lerp(cr, .43+.12*patch, trailT);
        cg = lerp(cg, .31+.08*patch, trailT);
        cb = lerp(cb, .19+.045*patch, trailT);
      }

      // Soft distant basin-rim atmospheric depth shading
      const rimShade = smoothstep(590, 750, r) * 0.16;
      cr *= 1.0 - rimShade;
      cg *= 1.0 - rimShade * 0.88;
      cb *= 1.0 - rimShade * 0.88;
    }
    return [cr, cg, cb];
  }

  // 2a. Crisp Inner Valley Terrain Mesh: 128x128 over 350m x 350m
  const terrainSize = 350;
  const terrainSegs = 128;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  const tCol = new Float32Array(tPos.count * 3);
  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const edgeDist = Math.max(Math.abs(lx), Math.abs(lz));
    const rimSkirt = -0.24 * smoothstep(171.5, 175.0, edgeDist);
    tPos.setY(i, localTerrainH(lx, lz) + rimSkirt);
  }
  terrainGeo.computeVertexNormals();
  const tNor = terrainGeo.attributes.normal;
  for (let i = 0; i < tPos.count; i++) {
    const [cr, cg, cb] = colorTerrainVertex(tPos.getX(i), tPos.getZ(i), tPos.getY(i), clamp(tNor.getY(i), 0, 1));
    tCol[i * 3] = cr;
    tCol[i * 3 + 1] = cg;
    tCol[i * 3 + 2] = cb;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  trackGeo(terrainGeo);

  forestFloorTex.repeat.setScalar(terrainSize/FLOOR_TILE);
  const terrainMat = makeStdMat({
    map: forestFloorTex,
    bumpMap: forestFloorTex,
    bumpScale: .022,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  realmGroup.add(terrainMesh);

  // Continue the inner valley's UV scale across the outer terrain.
  const outerTerrainSize = 1520;
  const outerTerrainSegs = 144;
  const outerTerrainGeo = new THREE.PlaneGeometry(outerTerrainSize, outerTerrainSize, outerTerrainSegs, outerTerrainSegs);
  outerTerrainGeo.rotateX(-Math.PI * 0.5);
  const otPos = outerTerrainGeo.attributes.position;
  const otCol = new Float32Array(otPos.count * 3);
  for (let i = 0; i < otPos.count; i++) {
    const lx = otPos.getX(i);
    const lz = otPos.getZ(i);
    const r = Math.hypot(lx, lz);
    const edgeDist = Math.max(Math.abs(lx), Math.abs(lz));
    // Keep the coarse triangles beneath the path even where they bridge
    // a hollow. Preserve the original overlap at the edge of the fine mesh.
    const tuckMask = Math.max(1.0 - smoothstep(164, 174, edgeDist), 1.0 - smoothstep(162, 172, r));
    otPos.setY(i, localTerrainH(lx, lz) - 0.12 * tuckMask - 4 * (1-smoothstep(135,164,edgeDist)));
  }
  outerTerrainGeo.computeVertexNormals();
  const otNor = outerTerrainGeo.attributes.normal;
  for (let i = 0; i < otPos.count; i++) {
    const [cr, cg, cb] = colorTerrainVertex(otPos.getX(i), otPos.getZ(i), otPos.getY(i), clamp(otNor.getY(i), 0, 1));
    otCol[i * 3] = cr;
    otCol[i * 3 + 1] = cg;
    otCol[i * 3 + 2] = cb;
  }
  outerTerrainGeo.setAttribute('color', new THREE.BufferAttribute(otCol, 3));
  trackGeo(outerTerrainGeo);

  const outerForestFloorTex = trackTex(forestFloorTex.clone());
  outerForestFloorTex.wrapS = THREE.RepeatWrapping;
  outerForestFloorTex.wrapT = THREE.RepeatWrapping;
  outerForestFloorTex.repeat.setScalar(outerTerrainSize/FLOOR_TILE);
  outerForestFloorTex.needsUpdate = true;

  const outerTerrainMat = makeStdMat({
    map: outerForestFloorTex,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02,
  });
  const outerTerrainMesh = new THREE.Mesh(outerTerrainGeo, outerTerrainMat);
  outerTerrainMesh.receiveShadow = true;
  realmGroup.add(outerTerrainMesh);

  // 3. Shimmering Turquoise-Jade Plunge Pools, Meandering Forest Brooks & Grand Mountain River (y = POOL_Y)
  const waterParts = [];
  // 3a. Central plunge pool at (0, -46)
  const poolDisc = new THREE.CircleGeometry(24, 36);
  poolDisc.rotateX(-Math.PI * 0.5);
  pushTransformedPart(THREE, waterParts, poolDisc, { x: POOL_CX, y: POOL_Y, z: POOL_CZ, sx: 1.18, sz: 0.98 });
  poolDisc.dispose();

  // 3b. Inner stream ribbons under the Arched Mossy Stone Footbridge
  const seg1 = new THREE.PlaneGeometry(11.5, 48, 8, 20);
  seg1.rotateX(-Math.PI * 0.5);
  const s1Pos = seg1.attributes.position;
  for (let i = 0; i < s1Pos.count; i++) {
    const zLocal = s1Pos.getZ(i) - 13.0; // -37..+11
    const t = clamp((zLocal - (-34)) / 42.0, 0, 1);
    const sx = -9.5 - Math.sin(t * Math.PI * 0.92) * 8.5 + t * t * 9.5;
    s1Pos.setX(i, s1Pos.getX(i) + sx);
    s1Pos.setY(i, POOL_Y);
    s1Pos.setZ(i, zLocal);
  }
  seg1.computeVertexNormals();
  waterParts.push(seg1);

  const seg2 = new THREE.PlaneGeometry(60, 10.5, 24, 6);
  seg2.rotateX(-Math.PI * 0.5);
  const s2Pos = seg2.attributes.position;
  for (let i = 0; i < s2Pos.count; i++) {
    const xLocal = s2Pos.getX(i) + 17.0; // -13..+47
    const u = clamp((xLocal + 10) / 54.0, 0, 1);
    const sz = 8.0 + Math.sin(u * Math.PI * 1.15) * 3.8 + smoothstep(0.45, 1.0, u) * 14.0;
    s2Pos.setX(i, xLocal);
    s2Pos.setY(i, POOL_Y);
    s2Pos.setZ(i, s2Pos.getZ(i) + sz);
  }
  seg2.computeVertexNormals();
  waterParts.push(seg2);

  // 3c. Tributary brook connecting inner brook (44, 21) -> Grand Emerald Mountain River (88, grandRiverZ(88))
  function pushBrookRibbon(ax, az, bx, bz, wStart, wEnd, segsL) {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const nx = -dz / len;
    const nz = dx / len;
    const rib = new THREE.PlaneGeometry(1, len, 4, segsL);
    rib.rotateX(-Math.PI * 0.5);
    const rp = rib.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const side = rp.getX(i); // -0.5..+0.5
      const t = clamp((rp.getZ(i) + len * 0.5) / len, 0, 1);
      const w = lerp(wStart, wEnd, t);
      const cx = lerp(ax, bx, t) + nx * side * w;
      const cz = lerp(az, bz, t) + nz * side * w;
      rp.setXYZ(i, cx, POOL_Y, cz);
    }
    rib.computeVertexNormals();
    waterParts.push(rib);
  }
  pushBrookRibbon(44, 21, 88, grandRiverZ(88), 9.5, 15.0, 14);
  pushBrookRibbon(-224, -264, -158, -196, 16.5, 10.5, 12);
  pushBrookRibbon(258, -234, 165, -214, 17.5, 11.0, 12);

  // 3d. Wide Shimmering Emerald Mountain River sweeping across the entire 1,300m valley floor!
  const riverRib = new THREE.PlaneGeometry(1280, 26.5, 96, 6);
  riverRib.rotateX(-Math.PI * 0.5);
  const rvPos = riverRib.attributes.position;
  for (let i = 0; i < rvPos.count; i++) {
    const xLocal = rvPos.getX(i);
    const zOff = rvPos.getZ(i);
    const widthMul = 1.0 + Math.sin(xLocal * 0.015) * 0.16;
    rvPos.setXYZ(i, xLocal, POOL_Y, grandRiverZ(xLocal) + zOff * widthMul);
  }
  riverRib.computeVertexNormals();
  waterParts.push(riverRib);

  // 3e. 3 Outer Waterfall Plunge Pools
  for (let i = 0; i < OUTER_POOLS.length; i++) {
    const op = OUTER_POOLS[i];
    const oDisc = new THREE.CircleGeometry(1.0, 32);
    oDisc.rotateX(-Math.PI * 0.5);
    pushTransformedPart(THREE, waterParts, oDisc, {
      x: op.cx,
      y: POOL_Y,
      z: op.cz,
      sx: op.rx * 1.12,
      sz: op.rz * 1.12,
    });
    oDisc.dispose();
  }

  const waterGeo = trackGeo(mergeBufferGeometries(THREE, waterParts));
  for (let i = 0; i < waterParts.length; i++) waterParts[i].dispose();
  const waterMat = trackMat(createJadeStreamMaterial(THREE));
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  realmGroup.add(waterMesh);

  // 4. 4 Cascading Silver Mountain Waterfalls (38m Central + 58m NW + 66m NE + 52m SW) & Billowing Spray Mists!
  const wfParts = [];
  const mistParts = [];

  function pushWaterfallRibbon(x, z, width, height, leap, yaw) {
    const fall = new THREE.PlaneGeometry(width, height, 14, 24);
    const fp = fall.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const wy = fp.getY(i);
      const frac = clamp((wy + height * 0.5) / height, 0, 1);
      fp.setZ(i, (1.0 - frac * frac) * leap);
    }
    fall.computeVertexNormals();
    pushTransformedPart(THREE, wfParts, fall, { x, y: POOL_Y + height * 0.5 - 0.2, z, ry: yaw });
    fall.dispose();
  }

  function pushWaterfallMist(cx, cz, scale, yaw) {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const localMists = [
      { ox: 0, oy: 4.4 * scale, oz: 0, w: 23 * scale, h: 11 * scale, rx: 0, ry: yaw },
      { ox: -6.5 * scale, oy: 3.2 * scale, oz: 1.3 * scale, w: 14 * scale, h: 8.5 * scale, rx: 0, ry: yaw + 0.35 },
      { ox: 7.5 * scale, oy: 3.5 * scale, oz: 1.5 * scale, w: 16 * scale, h: 9.0 * scale, rx: 0, ry: yaw - 0.35 },
      { ox: 0, oy: 0.55, oz: 1.0 * scale, w: 24 * scale, h: 16 * scale, rx: -Math.PI * 0.5, ry: yaw },
    ];
    for (let i = 0; i < localMists.length; i++) {
      const ms = localMists[i];
      const wx = cx + ms.ox * cosY + ms.oz * sinY;
      const wz = cz - ms.ox * sinY + ms.oz * cosY;
      const pl = new THREE.PlaneGeometry(ms.w, ms.h);
      pushTransformedPart(THREE, mistParts, pl, { x: wx, y: POOL_Y + ms.oy, z: wz, rx: ms.rx, ry: ms.ry });
      pl.dispose();
    }
  }

  // 4a. Central 38.6m Hero Waterfall + Eastern Side-Cascade at North Cliff (0, -65.2)
  pushWaterfallRibbon(0, -65.2, 13.2, 38.6, 4.2, 0);
  pushWaterfallRibbon(11.4, -64.2, 4.4, 29.0, 2.8, -0.14);
  pushWaterfallMist(0, -59.5, 1.0, 0);

  // 4b. 3 Additional Monumental Cascading Silver Mountain Waterfalls (48..68m tall!)
  const outerWaterfalls = [
    // NW 58m Silver Waterfall at (-240, -290) pouring SE into (-224, -264) plunge pool
    { x: -240, z: -290, w: 18.0, h: 58.0, leap: 6.2, yaw: 0.62, mistX: -229, mistZ: -275, mistScale: 1.38, sideOff: -12.5, sideH: 44.0 },
    // NE 66m Twin Silver Waterfall at (+280, -260) pouring SW into (+258, -234) plunge pool
    { x: 280, z: -260, w: 20.5, h: 66.0, leap: 6.8, yaw: -0.72, mistX: 266, mistZ: -245, mistScale: 1.48, sideOff: 13.5, sideH: 49.0 },
    // SW 52m River-Feeding Silver Waterfall at (-290, +180) pouring SSE into (-284, +198) plunge pool
    { x: -290, z: 180, w: 16.5, h: 52.0, leap: 5.4, yaw: 0.22, mistX: -286, mistZ: 192, mistScale: 1.30, sideOff: -11.0, sideH: 39.0 },
  ];
  for (let i = 0; i < outerWaterfalls.length; i++) {
    const wf = outerWaterfalls[i];
    pushWaterfallRibbon(wf.x, wf.z, wf.w, wf.h, wf.leap, wf.yaw);
    // Flanking secondary silver cascade ribbon
    const sx = wf.x + Math.cos(wf.yaw) * wf.sideOff;
    const sz = wf.z - Math.sin(wf.yaw) * wf.sideOff;
    pushWaterfallRibbon(sx, sz, wf.w * 0.34, wf.sideH, wf.leap * 0.72, wf.yaw + (wf.sideOff > 0 ? -0.10 : 0.10));
    pushWaterfallMist(wf.mistX, wf.mistZ, wf.mistScale, wf.yaw);
  }
  const waterfallCount = 1 + outerWaterfalls.length; // 4 waterfalls!

  const waterfallGeo = trackGeo(mergeBufferGeometries(THREE, wfParts));
  for (let i = 0; i < wfParts.length; i++) wfParts[i].dispose();
  const waterfallMat = trackMat(createWaterfallMaterial(THREE));
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  realmGroup.add(waterfallMesh);

  const waterfallMistGeo = trackGeo(mergeBufferGeometries(THREE, mistParts));
  for (let i = 0; i < mistParts.length; i++) mistParts[i].dispose();
  const waterfallMistMat = trackMat(createWaterfallMistMaterial(THREE));
  const waterfallMistMesh = new THREE.Mesh(waterfallMistGeo, waterfallMistMat);
  realmGroup.add(waterfallMistMesh);

  // 5. 36 Colossal Stratified Granite Karst Mountains & Towering Stone Peaks (r = 650..1,080m, 110..250m tall!)
  const peakCount = 36;
  const horizonRockParts = [];
  const horizonMossParts = [];
  const rngPeaks = mulberry32(73911);

  for (let i = 0; i < peakCount; i++) {
    const baseAng = (i / peakCount) * Math.PI * 2 + (rngPeaks() - 0.5) * 0.085;
    const dist = 660 + rngPeaks() * 410; // 660..1,070m!
    const px = Math.cos(baseAng) * dist;
    const pz = Math.sin(baseAng) * dist;
    const northBoost = Math.max(0, -Math.sin(baseAng)) * 42.0;
    const farBoost = smoothstep(700, 1050, dist) * 32.0;
    const height = clamp(114 + rngPeaks() * 76 + northBoost + farBoost, 110, 250); // 110..250m!
    const botR = 54 + rngPeaks() * 42;
    const topR = botR * (0.24 + rngPeaks() * 0.22); // Dramatic flat-topped/jagged karst plateau crag!
    const yaw = rngPeaks() * Math.PI * 2;

    // Stratified karst mountain monolith
    const crag = new THREE.CylinderGeometry(topR, botR, height, 8, 6);
    const cPos = crag.attributes.position;
    for (let v = 0; v < cPos.count; v++) {
      const vx = cPos.getX(v);
      const vy = cPos.getY(v);
      const vz = cPos.getZ(v);
      const frac = clamp((vy + height * 0.5) / height, 0, 1);
      const ang = Math.atan2(vz, vx);
      // Angular granite ridge flutes + crisp horizontal geological strata ledges
      const flute = 1.0 + Math.sin(ang * 3.0 + i * 1.9) * 0.22 + Math.cos(ang * 5.0 - i * 1.3) * 0.12;
      const strataStep = 1.0 + Math.sin(frac * 28.0 + i) * 0.08;
      const topJagged = frac > 0.84 ? Math.sin(ang * 4.0 + i) * 7.5 * (frac - 0.84) * 6.0 : 0;
      cPos.setXYZ(v, vx * flute * strataStep, vy + topJagged, vz * flute * strataStep);
    }
    crag.computeVertexNormals();
    pushTransformedPart(THREE, horizonRockParts, crag, {
      x: px,
      y: height * 0.5 - 10.0,
      z: pz,
      ry: yaw,
    });
    crag.dispose();

    // Lush emerald moss-forest cap crowning the karst peak summit
    const capH = height * 0.16;
    const mossCap = new THREE.CylinderGeometry(topR * 0.78, topR * 1.18, capH, 8, 2);
    const mPos = mossCap.attributes.position;
    for (let v = 0; v < mPos.count; v++) {
      const vx = mPos.getX(v);
      const vy = mPos.getY(v);
      const vz = mPos.getZ(v);
      const ang = Math.atan2(vz, vx);
      const flute = 1.0 + Math.sin(ang * 3.0 + i * 1.9) * 0.20;
      mPos.setXYZ(v, vx * flute, vy, vz * flute);
    }
    mossCap.computeVertexNormals();
    pushTransformedPart(THREE, horizonMossParts, mossCap, {
      x: px,
      y: height - 9.5,
      z: pz,
      ry: yaw,
    });
    mossCap.dispose();

    // Secondary sheer flanking karst stone finger for layered Liyue/Zhangjiajie depth
    const subAng = baseAng + (i % 2 === 0 ? 0.08 : -0.08);
    const subH = height * (0.60 + rngPeaks() * 0.24);
    const subR = botR * 0.52;
    const subX = Math.cos(subAng) * (dist - 36);
    const subZ = Math.sin(subAng) * (dist - 36);
    const spire = new THREE.CylinderGeometry(subR * 0.30, subR, subH, 7, 3);
    pushTransformedPart(THREE, horizonRockParts, spire, {
      x: subX,
      y: subH * 0.5 - 8.0,
      z: subZ,
      ry: i * 1.15,
    });
    spire.dispose();

    const spireCap = new THREE.DodecahedronGeometry(subR * 0.56, 0);
    pushTransformedPart(THREE, horizonMossParts, spireCap, {
      x: subX,
      y: subH - 8.2,
      z: subZ,
      sx: 1.15,
      sy: 0.55,
      sz: 1.15,
    });
    spireCap.dispose();
  }

  const horizonGraniteGeo = trackGeo(mergeBufferGeometries(THREE, horizonRockParts));
  const horizonMossGeo = trackGeo(mergeBufferGeometries(THREE, horizonMossParts));
  for (let i = 0; i < horizonRockParts.length; i++) horizonRockParts[i].dispose();
  for (let i = 0; i < horizonMossParts.length; i++) horizonMossParts[i].dispose();

  // Keep lifted bright granite palette from #411 (NEVER crush granite to black!)
  const horizonGraniteMesh = new THREE.Mesh(horizonGraniteGeo, darkGraniteMat);
  realmGroup.add(horizonGraniteMesh);
  const horizonMossMesh = new THREE.Mesh(horizonMossGeo, mossMat);
  realmGroup.add(horizonMossMesh);

  // 6. 4 Sheer Waterfall Cliffs + 4 Walk-Under Natural Granite Rock Arches + 6 Inner Outcrops + 18 Towering Interior Spires!
  const cliffRockParts = [];
  const cliffMossParts = [];

  function pushStratifiedCliffWall(cx, cz, yaw, scaleW, scaleH, colliderR) {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const blocks = [
      { ox: 0, y: 19.5 * scaleH, oz: -7.5, sx: 22 * scaleW, sy: 41.5 * scaleH, sz: 14 * scaleW, ry: 0 },
      { ox: -16.5 * scaleW, y: 21.5 * scaleH, oz: -5.5, sx: 17 * scaleW, sy: 44.5 * scaleH, sz: 17 * scaleW, ry: 0.14 },
      { ox: -29.5 * scaleW, y: 17.5 * scaleH, oz: -0.5, sx: 16 * scaleW, sy: 36.5 * scaleH, sz: 15 * scaleW, ry: 0.34 },
      { ox: 17.5 * scaleW, y: 21.8 * scaleH, oz: -5.0, sx: 17.5 * scaleW, sy: 44.8 * scaleH, sz: 17 * scaleW, ry: -0.15 },
      { ox: 31.0 * scaleW, y: 16.5 * scaleH, oz: 0.5, sx: 16 * scaleW, sy: 34.5 * scaleH, sz: 15 * scaleW, ry: -0.36 },
      { ox: -12.0 * scaleW, y: 39.5 * scaleH, oz: -1.8, sx: 11 * scaleW, sy: 4.5 * scaleH, sz: 9 * scaleW, ry: 0 },
      { ox: 13.5 * scaleW, y: 38.8 * scaleH, oz: -1.5, sx: 12 * scaleW, sy: 4.5 * scaleH, sz: 9 * scaleW, ry: 0 },
    ];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const wx = cx + b.ox * cosY + b.oz * sinY;
      const wz = cz - b.ox * sinY + b.oz * cosY;
      const blk = new THREE.BoxGeometry(b.sx, b.sy, b.sz, 3, 6, 3);
      const bp = blk.attributes.position;
      for (let v = 0; v < bp.count; v++) {
        const vx = bp.getX(v);
        const vy = bp.getY(v);
        const vz = bp.getZ(v);
        const hFrac = clamp((vy + b.sy * 0.5) / b.sy, 0, 1);
        // Gentle natural karst taper toward the upper ridge & sculpted crag strata
        const taper = 1.0 - smoothstep(0.35, 1.0, hFrac) * (scaleW > 1.05 ? 0.24 : 0.08);
        const strata = Math.sin(vy * 0.40 + i) * (scaleW > 1.05 ? 1.55 : 0.95);
        const cragNoise = Math.cos(vx * 0.22 + vy * 0.16 + i) * (scaleW > 1.05 ? 1.25 : 0.72);
        bp.setXYZ(v, vx * taper + strata * 0.55, vy, vz * taper + strata + cragNoise);
      }
      blk.computeVertexNormals();
      pushTransformedPart(THREE, cliffRockParts, blk, { x: wx, y: b.y, z: wz, ry: yaw + b.ry });
      blk.dispose();

      const topScale = scaleW > 1.05 ? 0.84 : 1.04;
      const topMoss = new THREE.BoxGeometry(b.sx * topScale, 1.6 * scaleH, b.sz * topScale);
      pushTransformedPart(THREE, cliffMossParts, topMoss, {
        x: wx,
        y: b.y + b.sy * 0.5 + 0.45,
        z: wz,
        ry: yaw + b.ry,
      });
      topMoss.dispose();
    }
    if (colliderR > 0) {
      // Three overlapping cylinder colliders spanning the angled cliff wall
      const offsets = [-20 * scaleW, 0, 20 * scaleW];
      for (let k = 0; k < offsets.length; k++) {
        const ox = offsets[k];
        const oz = -6.5;
        const wx = cx + ox * cosY + oz * sinY;
        const wz = cz - ox * sinY + oz * cosY;
        colliders.push({ type: 'cyl', x: cX + wx, z: cZ + wz, r: colliderR, minY: fY - 4, maxY: fY + 72 * scaleH });
      }
    }
  }

  // 6a. Central Sheer 44m Waterfall Cliff Amphitheater directly north at (0, -65) local
  pushStratifiedCliffWall(0, -65.0, 0, 1.0, 1.0, 0);
  colliders.push({ type: 'box', cx: cX, cz: cZ - 70, hx: 36, hz: 7.5, minY: fY - 4, maxY: fY + 52 });

  // 3 Additional Towering Waterfall Cliffs behind the 3 outer cascading waterfalls!
  pushStratifiedCliffWall(-240, -290, 0.62, 1.38, 1.50, 14.5);
  pushStratifiedCliffWall(280, -260, -0.72, 1.50, 1.68, 16.0);
  pushStratifiedCliffWall(-290, 180, 0.22, 1.28, 1.35, 13.5);

  // 6b. 4 Monumental Walk-Under Natural Granite Rock Arches (Central Hero Arch + 3 Outer Wilderness Arches!)
  const archSpecs = [
    { x: 0, z: -16, yaw: 0, spanR: 14.8, archH: 15.8, baseThick: 3.1, pierR: 4.9, segs: 16 },
    { x: -145, z: -165, yaw: 0.62, spanR: 13.8, archH: 23.0, baseThick: 3.6, pierR: 5.6, segs: 16 },
    { x: -190, z: 125, yaw: -0.55, spanR: 14.8, archH: 24.5, baseThick: 3.8, pierR: 5.8, segs: 16 },
    { x: 0, z: 330, yaw: 0.0, spanR: 16.4, archH: 27.5, baseThick: 4.2, pierR: 6.4, segs: 18 },
  ];
  const archCount = archSpecs.length; // 4 natural rock arches!

  for (let aIdx = 0; aIdx < archSpecs.length; aIdx++) {
    const ar = archSpecs[aIdx];
    const cosY = Math.cos(ar.yaw);
    const sinY = Math.sin(ar.yaw);
    const baseGroundY = aIdx === 0 ? 1.6 : localTerrainH(ar.x, ar.z) + 0.8;

    for (let i = 0; i <= ar.segs; i++) {
      const u = i / ar.segs;
      const ang = lerp(Math.PI, 0, u);
      const lxA = Math.cos(ang) * ar.spanR;
      const lyA = baseGroundY + Math.sin(ang) * ar.archH;
      const lzA = Math.sin(u * Math.PI * 2) * 0.7;
      const wx = ar.x + lxA * cosY + lzA * sinY;
      const wz = ar.z - lxA * sinY + lzA * cosY;
      const segTilt = ang - Math.PI * 0.5;
      const thick = ar.baseThick + (1.0 - Math.sin(u * Math.PI)) * (ar.baseThick * 0.65);

      const rockRib = new THREE.DodecahedronGeometry(thick, 0);
      pushTransformedPart(THREE, cliffRockParts, rockRib, {
        x: wx,
        y: lyA,
        z: wz,
        sx: 1.25,
        sy: 0.88,
        sz: 1.62,
        ry: ar.yaw,
        rz: segTilt * 0.62,
      });
      rockRib.dispose();

      // Lush emerald moss blanket crowning the top of the Natural Rock Arch
      if (i >= 2 && i <= ar.segs - 2) {
        const mOff = i % 2 === 0 ? 0.4 : -0.4;
        const mTop = new THREE.DodecahedronGeometry(thick * 0.78, 0);
        pushTransformedPart(THREE, cliffMossParts, mTop, {
          x: wx + mOff * sinY,
          y: lyA + thick * 0.76,
          z: wz + mOff * cosY,
          sx: 1.35,
          sy: 0.46,
          sz: 1.45,
          ry: ar.yaw,
          rz: segTilt * 0.5,
        });
        mTop.dispose();
      }

      // Hanging emerald forest vines draping underneath the rock arch ceiling
      if (i >= 4 && i <= ar.segs - 4 && i % 2 === 0) {
        const vLen = 2.6 + (i % 3) * 1.15;
        const vZ = i % 4 === 0 ? 2.1 : -2.1;
        const vx = ar.x + lxA * 0.94 * cosY + vZ * sinY;
        const vz = ar.z - lxA * 0.94 * sinY + vZ * cosY;
        const vine = new THREE.CylinderGeometry(0.11, 0.19, vLen, 5);
        pushTransformedPart(THREE, cliffMossParts, vine, {
          x: vx,
          y: lyA - thick * 0.75 - vLen * 0.45,
          z: vz,
        });
        vine.dispose();
      }
    }

    // Anchor piers + solid colliders (center passage wide open!)
    for (const side of [-1, 1]) {
      const pOff = side * (ar.spanR + 0.4);
      const px = ar.x + pOff * cosY;
      const pz = ar.z - pOff * sinY;
      const pierH = ar.archH * 0.92;
      const pier = new THREE.CylinderGeometry(ar.pierR * 0.84, ar.pierR * 1.32, pierH, 7, 2);
      pushTransformedPart(THREE, cliffRockParts, pier, {
        x: px,
        y: baseGroundY + pierH * 0.34,
        z: pz,
        ry: ar.yaw,
        rz: -side * 0.12,
      });
      pier.dispose();
      colliders.push({ type: 'cyl', x: cX + px, z: cZ + pz, r: ar.pierR, minY: fY + baseGroundY - 4, maxY: fY + baseGroundY + pierH + 4 });
    }
  }

  // 6c. 6 Inner Valley Rocky Outcrops + 18 Towering Interior Zhangjiajie/Liyue-Style Rocky Stone Spires (38..95m tall!)
  const outcropSpecs = [
    { x: -46, z: -34, r: 9.2, h: 28, tilt: 0.12, colR: 6.8 },
    { x: 50, z: -30, r: 9.8, h: 31, tilt: -0.14, colR: 7.2 },
    { x: -56, z: 10, r: 8.6, h: 24, tilt: 0.15, colR: 6.2 },
    { x: 58, z: 14, r: 9.0, h: 26, tilt: -0.13, colR: 6.5 },
    { x: -44, z: 48, r: 8.4, h: 22, tilt: 0.10, colR: 6.0 },
    { x: 46, z: 46, r: 8.8, h: 25, tilt: -0.11, colR: 6.2 },
  ];

  const spireSpecs = [
    { x: -165, z: -65, r: 16, h: 52, tilt: 0.08, colR: 12.5 },
    { x: -340, z: -165, r: 21, h: 78, tilt: 0.10, colR: 16.5 },
    { x: -115, z: -315, r: 19, h: 72, tilt: -0.09, colR: 15.0 },
    { x: 55, z: -275, r: 20, h: 82, tilt: 0.07, colR: 15.5 },
    { x: 160, z: -345, r: 22, h: 92, tilt: -0.08, colR: 17.5 },
    { x: 395, z: -155, r: 20, h: 84, tilt: -0.10, colR: 16.0 },
    { x: 335, z: -35, r: 17, h: 58, tilt: 0.09, colR: 13.5 },
    { x: 475, z: 35, r: 21, h: 88, tilt: -0.07, colR: 16.5 },
    { x: 125, z: 25, r: 14, h: 42, tilt: -0.11, colR: 10.5 },
    { x: 320, z: 225, r: 19, h: 68, tilt: 0.08, colR: 15.0 },
    { x: 465, z: 295, r: 23, h: 94, tilt: -0.09, colR: 18.0 },
    { x: 175, z: 360, r: 18, h: 64, tilt: 0.10, colR: 14.0 },
    { x: -155, z: 355, r: 19, h: 70, tilt: -0.08, colR: 15.0 },
    { x: -345, z: 340, r: 22, h: 86, tilt: 0.09, colR: 17.0 },
    { x: -455, z: 75, r: 20, h: 76, tilt: 0.11, colR: 16.0 },
    { x: -350, z: -15, r: 17, h: 56, tilt: -0.10, colR: 13.5 },
    { x: -120, z: 95, r: 14, h: 40, tilt: 0.12, colR: 10.5 },
    { x: 75, z: -455, r: 23, h: 95, tilt: 0.06, colR: 18.0 },
  ];
  const allRockFormations = outcropSpecs.concat(spireSpecs);

  for (let i = 0; i < allRockFormations.length; i++) {
    const os = allRockFormations[i];
    const isTallSpire = i >= outcropSpecs.length;
    const gy = localTerrainH(os.x, os.z);

    // Zhangjiajie/Liyue stratified fluted rock monolith (slightly flared upper crown on tall spires!)
    const topRadius = isTallSpire ? os.r * 0.56 : os.r * 0.42;
    const cragMain = new THREE.CylinderGeometry(topRadius, os.r, os.h, 7, isTallSpire ? 6 : 4);
    const cp = cragMain.attributes.position;
    for (let v = 0; v < cp.count; v++) {
      const vx = cp.getX(v);
      const vy = cp.getY(v);
      const vz = cp.getZ(v);
      const ang = Math.atan2(vz, vx);
      const frac = clamp((vy + os.h * 0.5) / os.h, 0, 1);
      const pinch = isTallSpire ? (1.0 - Math.sin(frac * Math.PI) * 0.16) : 1.0;
      const s = pinch * (1.0 + Math.sin(ang * 3.0 + i * 2.1) * 0.18 + Math.sin(vy * 0.42) * 0.09);
      cp.setXYZ(v, vx * s, vy, vz * s);
    }
    cragMain.computeVertexNormals();
    pushTransformedPart(THREE, cliffRockParts, cragMain, {
      x: os.x,
      y: gy + os.h * 0.44 - 2.5,
      z: os.z,
      rz: os.tilt,
      ry: i * 1.2,
    });
    cragMain.dispose();

    // Flanking shoulder crag buttress
    const subOff = (os.tilt > 0 ? 1 : -1) * (os.r * 0.62);
    const subCrag = new THREE.CylinderGeometry(os.r * 0.28, os.r * 0.60, os.h * 0.60, 6, 3);
    pushTransformedPart(THREE, cliffRockParts, subCrag, {
      x: os.x + subOff,
      y: gy + os.h * 0.28 - 2.0,
      z: os.z + os.r * 0.38,
      rz: -os.tilt * 0.85,
      ry: i * 1.7,
    });
    subCrag.dispose();

    // Lush emerald moss cap crowning the karst spire summit
    const mCap = new THREE.DodecahedronGeometry(topRadius * 1.22, 0);
    pushTransformedPart(THREE, cliffMossParts, mCap, {
      x: os.x - os.tilt * (os.h * 0.40),
      y: gy + os.h * 0.88 - 2.0,
      z: os.z,
      sx: 1.25,
      sy: 0.46,
      sz: 1.15,
    });
    mCap.dispose();

    colliders.push({ type: 'cyl', x: cX + os.x, z: cZ + os.z, r: os.colR, minY: fY + gy - 4, maxY: fY + gy + os.h + 2 });
  }

  const cliffGraniteGeo = trackGeo(mergeBufferGeometries(THREE, cliffRockParts));
  const cliffMossGeo = trackGeo(mergeBufferGeometries(THREE, cliffMossParts));
  for (let i = 0; i < cliffRockParts.length; i++) cliffRockParts[i].dispose();
  for (let i = 0; i < cliffMossParts.length; i++) cliffMossParts[i].dispose();

  const cliffGraniteMesh = new THREE.Mesh(cliffGraniteGeo, graniteMat);
  cliffGraniteMesh.castShadow = true;
  cliffGraniteMesh.receiveShadow = true;
  realmGroup.add(cliffGraniteMesh);

  const cliffMossMesh = new THREE.Mesh(cliffMossGeo, richMossMat);
  cliffMossMesh.receiveShadow = true;
  realmGroup.add(cliffMossMesh);

  // 7. 3 Walkable Arched Mossy Stone Bridges (Central Brook + South & East Grand River) + Pagoda Stone Stairway!
  const bridgeStoneParts = [];
  const bridgeMossParts = [];

  function pushArchedStoneBridge(bx, zMin, zMax, halfW, baseH, archRise, segs) {
    const stepLen = (zMax - zMin) / segs;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const bz = lerp(zMin, zMax, u);
      const by = baseH + Math.sin(u * Math.PI) * archRise;
      const slope = Math.cos(u * Math.PI) * (archRise * Math.PI / (zMax - zMin));

      const slab = new THREE.BoxGeometry(halfW * 2.0, 0.56, stepLen * 1.22);
      // Give the deck continuous stone grain instead of compressing three
      // complete cliff textures into the depth of every narrow tread.
      const uv = slab.attributes.uv;
      for(let v=0;v<uv.count;v++){
        const top = Math.abs(slab.attributes.normal.getY(v)) > .5;
        uv.setXY(v,uv.getX(v)*halfW*.23,top ? (uv.getY(v)-i)*stepLen*.13 : uv.getY(v)*.135);
      }
      pushTransformedPart(THREE, bridgeStoneParts, slab, {
        x: bx,
        y: by - 0.28,
        z: bz,
        rx: -slope,
      });
      slab.dispose();

      if (i > 0 && i < segs && i % 4 === 0) {
        const haunchH = by + 1.65;
        for (const side of [-1, 1]) {
          const pier = new THREE.BoxGeometry(0.76, haunchH, 0.92);
          pushTransformedPart(THREE, bridgeStoneParts, pier, {
            x: bx + side * (halfW - 0.26),
            y: (by - 1.65) * 0.5 - 0.15,
            z: bz,
          });
          pier.dispose();
        }
      }

      for (const side of [-1, 1]) {
        const parapet = new THREE.BoxGeometry(0.42, 0.84, stepLen * 1.15);
        pushTransformedPart(THREE, bridgeStoneParts, parapet, {
          x: bx + side * (halfW - 0.20),
          y: by + 0.36,
          z: bz,
          rx: -slope,
        });
        parapet.dispose();

        if (i % 2 === 0) {
          const pMoss = new THREE.BoxGeometry(0.48, 0.18, stepLen * 1.24);
          pushTransformedPart(THREE, bridgeMossParts, pMoss, {
            x: bx + side * (halfW - 0.20),
            y: by + 0.82,
            z: bz,
            rx: -slope,
          });
          pMoss.dispose();
        }

        if (i === 0 || i === segs || i === Math.floor(segs / 2)) {
          const pillar = new THREE.BoxGeometry(0.64, 1.38, 0.64);
          pushTransformedPart(THREE, bridgeStoneParts, pillar, {
            x: bx + side * (halfW - 0.18),
            y: by + 0.62,
            z: bz,
          });
          pillar.dispose();
        }
      }
    }
  }

  // 7a. Central Arched Mossy Stone Footbridge at (0, +8)
  pushArchedStoneBridge(BRIDGE_X, BRIDGE_Z_MIN, BRIDGE_Z_MAX, BRIDGE_HALF_W, 0.72, 1.48, 20);
  // 7b. South Grand River Bridge at (0, ~170.8)
  pushArchedStoneBridge(S_BRIDGE_X, S_BRIDGE_Z_MIN, S_BRIDGE_Z_MAX, S_BRIDGE_HALF_W, 1.35, 3.45, 24);
  // 7c. East Pagoda River Bridge at (+205, ~93.7)
  pushArchedStoneBridge(E_BRIDGE_X, E_BRIDGE_Z_MIN, E_BRIDGE_Z_MAX, E_BRIDGE_HALF_W, 1.30, 3.25, 24);
  const bridgeCount = 3;

  // 7d. Grand Walkable Mossy Stone Stairway ascending the Eastern Granite Ridge to the Pagoda Sanctuary!
  const stDx = STAIR_X1 - STAIR_X0;
  const stDz = STAIR_Z1 - STAIR_Z0;
  const stLen = Math.hypot(stDx, stDz);
  const stYaw = Math.atan2(stDx, stDz);
  const stNx = -stDz / stLen;
  const stNz = stDx / stLen;
  const stSteps = 34;

  for (let i = 0; i <= stSteps; i++) {
    const t = i / stSteps;
    const sx = lerp(STAIR_X0, STAIR_X1, t);
    const sz = lerp(STAIR_Z0, STAIR_Z1, t);
    const sy = lerp(STAIR_Y0, STAIR_Y1 + 0.85, t);

    // Broad carved mossy granite stair tread anchored deep into the mountain ridge
    const tread = new THREE.BoxGeometry(STAIR_HALF_W * 2.0, 1.85, stLen / stSteps + 0.55);
    pushTransformedPart(THREE, bridgeStoneParts, tread, {
      x: sx,
      y: sy - 0.92,
      z: sz,
      ry: stYaw,
    });
    tread.dispose();

    // Flanking mossy carved stone stair balustrades
    for (const side of [-1, 1]) {
      const bx = sx + stNx * side * (STAIR_HALF_W - 0.25);
      const bz = sz + stNz * side * (STAIR_HALF_W - 0.25);
      const rail = new THREE.BoxGeometry(0.54, 1.05, stLen / stSteps + 0.5);
      pushTransformedPart(THREE, bridgeStoneParts, rail, {
        x: bx,
        y: sy + 0.36,
        z: bz,
        ry: stYaw,
      });
      rail.dispose();

      if (i % 2 === 0) {
        const rMoss = new THREE.BoxGeometry(0.62, 0.20, stLen / stSteps + 0.6);
        pushTransformedPart(THREE, bridgeMossParts, rMoss, {
          x: bx,
          y: sy + 0.94,
          z: bz,
          ry: stYaw,
        });
        rMoss.dispose();
      }
    }
  }

  const bridgeStoneGeo = trackGeo(mergeBufferGeometries(THREE, bridgeStoneParts));
  const bridgeMossGeo = trackGeo(mergeBufferGeometries(THREE, bridgeMossParts));
  for (let i = 0; i < bridgeStoneParts.length; i++) bridgeStoneParts[i].dispose();
  for (let i = 0; i < bridgeMossParts.length; i++) bridgeMossParts[i].dispose();

  const bridgeStoneMat = makeStdMat({
    map:graniteTex, bumpMap:graniteTex, bumpScale:.032,
    color:0xc9d3d9, roughness:.86,
  });
  const bridgeStoneMesh = new THREE.Mesh(bridgeStoneGeo, bridgeStoneMat);
  bridgeStoneMesh.castShadow = true;
  bridgeStoneMesh.receiveShadow = true;
  realmGroup.add(bridgeStoneMesh);

  const bridgeMossMesh = new THREE.Mesh(bridgeMossGeo, richMossMat);
  bridgeMossMesh.receiveShadow = true;
  realmGroup.add(bridgeMossMesh);

  // 8. Enterable Woodland Stone Shrine (+28, -42) + Ancient 3-Tier Mountain-Top Pagoda Sanctuary (+210, -160)!
  houseSys = createRealmHouseSystem({
    THREE,
    realmId: 'forest',
    realmGroup,
    centerX: cX,
    centerZ: cZ,
    floorY: fY,
    doorTheme: 'forest',
    streamThemes: ['forest'],
    lightColor: 0xffd27a,
    lightIntensity: 2.6,
    lightRange: 26,
  });

  const shX = 28;
  const shZ = -42;
  const shY = localTerrainH(shX, shZ);

  const shrineStoneParts = [];
  const shrineWoodParts = [];
  const shrineGlowParts = [];
  const cutRoofMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));

  // 8a. Enterable Moss-Roofed Woodland Stone Shrine Sanctuary beside the plunge pool at (+28, -42)
  const shBase = new THREE.CylinderGeometry(5.6, 6.4, 1.5, 8);
  pushTransformedPart(THREE, shrineStoneParts, shBase, { x: shX, y: shY + 0.35, z: shZ });
  shBase.dispose();

  for (let s = 0; s < 3; s++) {
    const st = new THREE.BoxGeometry(0.85, 0.32, 3.2);
    pushTransformedPart(THREE, shrineStoneParts, st, {
      x: shX - 5.5 - s * 0.72,
      y: shY + 0.85 - s * 0.28,
      z: shZ,
    });
    st.dispose();
  }

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = shX + Math.cos(a) * 4.4;
    const cz = shZ + Math.sin(a) * 4.4;
    const col = new THREE.CylinderGeometry(0.22, 0.28, 4.8, 7);
    pushTransformedPart(THREE, shrineWoodParts, col, { x: cx, y: shY + 3.5, z: cz });
    col.dispose();

    const plinth = new THREE.CylinderGeometry(0.36, 0.44, 0.42, 6);
    pushTransformedPart(THREE, shrineStoneParts, plinth, { x: cx, y: shY + 1.32, z: cz });
    plinth.dispose();
  }

  // Hollow octagonal cedar walls enclosing 7 sides (leaving -X facing steps open for sliding shoji doors!)
  const shWallPanel = new THREE.BoxGeometry(3.55, 4.6, 0.36);
  for (let k = 1; k < 8; k++) {
    const ang = -Math.PI * 0.5 + (k * Math.PI) / 4; // k=0 is -X entrance!
    const rMid = 4.4 * Math.cos(Math.PI / 8) - 0.16;
    pushTransformedPart(THREE, shrineWoodParts, shWallPanel, {
      x: shX + Math.sin(ang) * rMid,
      y: shY + 3.4,
      z: shZ + Math.cos(ang) * rMid,
      ry: ang,
    });
  }
  shWallPanel.dispose();
  // Front -X jamb segments & lintel framing the 2.1m sliding shoji doorway
  const shLintel = new THREE.BoxGeometry(0.38, 1.8, 3.6);
  pushTransformedPart(THREE, shrineWoodParts, shLintel, { x: shX - 3.9, y: shY + 4.8, z: shZ });
  shLintel.dispose();
  const shJamb = new THREE.BoxGeometry(0.38, 2.85, 0.72);
  pushTransformedPart(THREE, shrineWoodParts, shJamb, { x: shX - 3.9, y: shY + 2.52, z: shZ - 1.44 });
  pushTransformedPart(THREE, shrineWoodParts, shJamb, { x: shX - 3.9, y: shY + 2.52, z: shZ + 1.44 });
  shJamb.dispose();

  const beamRing = new THREE.TorusGeometry(4.45, 0.24, 6, 8);
  pushTransformedPart(THREE, shrineWoodParts, beamRing, {
    x: shX,
    y: shY + 5.85,
    z: shZ,
    rx: Math.PI * 0.5,
  });
  beamRing.dispose();

  // Cutaway mossy roof for Woodland Stone Shrine (1 vertex-colored mesh!)
  const shCutParts = [];
  const roofUnder = new THREE.ConeGeometry(6.8, 2.8, 8);
  pushColoredPart(THREE, shCutParts, roofUnder, { x: shX, y: shY + 7.1, z: shZ, color: 0x4e331f });
  roofUnder.dispose();
  const roofLowerMoss = new THREE.ConeGeometry(7.0, 2.75, 8);
  pushColoredPart(THREE, shCutParts, roofLowerMoss, { x: shX, y: shY + 7.38, z: shZ, color: 0x3b7a38 });
  roofLowerMoss.dispose();
  const roofUpperMoss = new THREE.ConeGeometry(4.2, 2.35, 8);
  pushColoredPart(THREE, shCutParts, roofUpperMoss, { x: shX, y: shY + 9.25, z: shZ, color: 0x498e42 });
  roofUpperMoss.dispose();
  const shCutGeo = trackGeo(mergeColoredGeometries(THREE, shCutParts));
  for (let i = 0; i < shCutParts.length; i++) shCutParts[i].dispose();
  const shCutMesh = new THREE.Mesh(shCutGeo, cutRoofMat);
  shCutMesh.castShadow = true;
  realmGroup.add(shCutMesh);

  const roofFinial = new THREE.OctahedronGeometry(0.52, 0);
  pushTransformedPart(THREE, shrineGlowParts, roofFinial, { x: shX, y: shY + 10.65, z: shZ, sy: 1.5 });
  roofFinial.dispose();

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const lan = new THREE.OctahedronGeometry(0.34, 0);
    pushTransformedPart(THREE, shrineGlowParts, lan, {
      x: shX + Math.cos(a) * 5.25,
      y: shY + 5.35,
      z: shZ + Math.sin(a) * 5.25,
    });
    lan.dispose();
  }

  houseSys.addHouse({
    id: 'forest_woodland_shrine',
    name: 'Woodland Stone Shrine',
    theme: 'forest',
    x: shX,
    z: shZ,
    baseY: shY,
    floorOffsetY: 1.10,
    yaw: -Math.PI * 0.5, // house-local +Z faces OUT -X stone entrance steps!
    shape: 'oct',
    radius: 4.35,
    wallHeight: 4.8,
    roofHeight: 5.0,
    wallThick: 0.42,
    doorWidth: 2.15,
    doorHeight: 2.85,
    doorStyle: 'double_slide',
    interiorScale: [0.98, 1.0, 0.98],
    porchBounds: {
      minX: -1.9,
      maxX: 1.9,
      minZ: 4.0,
      maxZ: 7.6,
      rampZ0: 4.8,
      rampZ1: 7.6,
      y0: 1.10,
      y1: 0.06,
    },
    cutawayTarget: { type: 'meshes', list: [shCutMesh] },
  });

  // 8b. Enterable Ancient 3-Tier Mountain-Top Pagoda Sanctuary perched atop Eastern Granite Ridge (+210, -160)!
  const pagodaDoorYaw = Math.atan2(STAIR_X0 - PAGODA_X, STAIR_Z0 - PAGODA_Z);
  const pagFooting = new THREE.CylinderGeometry(14.4, 17.5, 9.5, 8);
  pushTransformedPart(THREE, shrineStoneParts, pagFooting, { x: PAGODA_X, y: PAGODA_Y - 3.9, z: PAGODA_Z });
  pagFooting.dispose();

  const pagTerrace = new THREE.CylinderGeometry(13.8, 14.4, 0.9, 8);
  pushTransformedPart(THREE, shrineStoneParts, pagTerrace, { x: PAGODA_X, y: PAGODA_Y + 0.4, z: PAGODA_Z });
  pagTerrace.dispose();

  const pagInnerDais = new THREE.CylinderGeometry(9.2, 10.0, 1.2, 8);
  pushTransformedPart(THREE, shrineStoneParts, pagInnerDais, { x: PAGODA_X, y: PAGODA_Y + 1.4, z: PAGODA_Z });
  pagInnerDais.dispose();

  // Tier 0 (Ground Floor): Hollow octagonal cedar sanctuary with wide sliding shoji doorway facing the stairway!
  const t0BaseY = PAGODA_Y + 2.0;
  const t0H = 7.4;
  const t0ColR = 7.8;
  const t0WallR = 6.2;
  const pWallPanel = new THREE.BoxGeometry(5.15, t0H, 0.46);
  for (let k = 1; k < 8; k++) {
    const ang = pagodaDoorYaw + (k * Math.PI) / 4;
    const rMid = t0WallR * Math.cos(Math.PI / 8) - 0.18;
    pushTransformedPart(THREE, shrineWoodParts, pWallPanel, {
      x: PAGODA_X + Math.sin(ang) * rMid,
      y: t0BaseY + t0H * 0.5,
      z: PAGODA_Z + Math.cos(ang) * rMid,
      ry: ang,
    });
  }
  pWallPanel.dispose();
  // Front wall jambs + lintel framing the 2.5m x 3.2m double shoji doorway facing the stairway
  const pCos = Math.cos(pagodaDoorYaw);
  const pSin = Math.sin(pagodaDoorYaw);
  const pFrontR = t0WallR * Math.cos(Math.PI / 8) - 0.18;
  const pLintel = new THREE.BoxGeometry(5.2, t0H - 3.2, 0.48);
  pushTransformedPart(THREE, shrineWoodParts, pLintel, {
    x: PAGODA_X + pSin * pFrontR,
    y: t0BaseY + 3.2 + (t0H - 3.2) * 0.5,
    z: PAGODA_Z + pCos * pFrontR,
    ry: pagodaDoorYaw,
  });
  pLintel.dispose();
  const pJamb = new THREE.BoxGeometry(1.3, 3.2, 0.48);
  for (const side of [-1, 1]) {
    const lx = side * 1.9;
    pushTransformedPart(THREE, shrineWoodParts, pJamb, {
      x: PAGODA_X + lx * pCos + pFrontR * pSin,
      y: t0BaseY + 1.6,
      z: PAGODA_Z - lx * pSin + pFrontR * pCos,
      ry: pagodaDoorYaw,
    });
  }
  pJamb.dispose();

  for (let c = 0; c < 8; c++) {
    const a = (c / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = PAGODA_X + Math.cos(a) * t0ColR;
    const cz = PAGODA_Z + Math.sin(a) * t0ColR;
    const col = new THREE.CylinderGeometry(0.30, 0.38, t0H, 7);
    pushTransformedPart(THREE, shrineWoodParts, col, { x: cx, y: t0BaseY + t0H * 0.5, z: cz });
    col.dispose();
    const pl = new THREE.CylinderGeometry(0.52, 0.64, 0.55, 6);
    pushTransformedPart(THREE, shrineStoneParts, pl, { x: cx, y: t0BaseY + 0.25, z: cz });
    pl.dispose();
  }

  // Tier 0 Roof + Upper Tiers 1 & 2 merged into 1 Sims-style cutaway mesh!
  const pagCutParts = [];
  const pagodaTiers = [
    { baseY: PAGODA_Y + 2.0, h: 7.4, colR: 7.8, roofR: 12.2, roofH: 3.6, lanCount: 8 },
    { baseY: PAGODA_Y + 10.8, h: 6.2, colR: 5.8, roofR: 9.6, roofH: 3.2, lanCount: 8 },
    { baseY: PAGODA_Y + 18.2, h: 5.2, colR: 4.0, roofR: 7.2, roofH: 3.4, lanCount: 4 },
  ];
  for (let tIdx = 0; tIdx < pagodaTiers.length; tIdx++) {
    const pt = pagodaTiers[tIdx];
    if (tIdx > 0) {
      const coreWall = new THREE.CylinderGeometry(pt.colR * 0.72, pt.colR * 0.76, pt.h, 8);
      pushColoredPart(THREE, pagCutParts, coreWall, {
        x: PAGODA_X,
        y: pt.baseY + pt.h * 0.5,
        z: PAGODA_Z,
        color: 0x4b301d,
      });
      coreWall.dispose();
      for (let c = 0; c < 8; c++) {
        const a = (c / 8) * Math.PI * 2 + Math.PI / 8;
        const col = new THREE.CylinderGeometry(0.30, 0.38, pt.h, 7);
        pushColoredPart(THREE, pagCutParts, col, {
          x: PAGODA_X + Math.cos(a) * pt.colR,
          y: pt.baseY + pt.h * 0.5,
          z: PAGODA_Z + Math.sin(a) * pt.colR,
          color: 0x563822,
        });
        col.dispose();
      }
      const pBalcony = new THREE.TorusGeometry(pt.colR * 1.12, 0.24, 6, 8);
      pushColoredPart(THREE, pagCutParts, pBalcony, {
        x: PAGODA_X,
        y: pt.baseY + 0.42,
        z: PAGODA_Z,
        rx: Math.PI * 0.5,
        color: 0x9aa4a0,
      });
      pBalcony.dispose();
    }

    const pRing = new THREE.TorusGeometry(pt.colR * 1.04, 0.34, 6, 8);
    pushColoredPart(THREE, pagCutParts, pRing, { x: PAGODA_X, y: pt.baseY + pt.h, z: PAGODA_Z, rx: Math.PI * 0.5, color: 0x4c301c });
    pRing.dispose();

    const pRoofUnder = new THREE.ConeGeometry(pt.roofR * 0.98, pt.roofH, 8);
    pushColoredPart(THREE, pagCutParts, pRoofUnder, { x: PAGODA_X, y: pt.baseY + pt.h + pt.roofH * 0.42, z: PAGODA_Z, color: 0x4e321e });
    pRoofUnder.dispose();

    const pEaveTrim = new THREE.TorusGeometry(pt.roofR * 0.95, 0.22, 6, 8);
    pushColoredPart(THREE, pagCutParts, pEaveTrim, { x: PAGODA_X, y: pt.baseY + pt.h - 0.04, z: PAGODA_Z, rx: Math.PI * 0.5, color: 0x5e3e24 });
    pEaveTrim.dispose();

    const pRoofMoss = new THREE.ConeGeometry(pt.roofR, pt.roofH * 0.96, 8);
    pushColoredPart(THREE, pagCutParts, pRoofMoss, { x: PAGODA_X, y: pt.baseY + pt.h + pt.roofH * 0.52, z: PAGODA_Z, color: 0x3f803c });
    pRoofMoss.dispose();

    for (let l = 0; l < pt.lanCount; l++) {
      const a = (l / pt.lanCount) * Math.PI * 2 + Math.PI / pt.lanCount;
      const lr = pt.roofR * 0.86;
      const lan = new THREE.OctahedronGeometry(0.52 - tIdx * 0.06, 0);
      pushTransformedPart(THREE, shrineGlowParts, lan, {
        x: PAGODA_X + Math.cos(a) * lr,
        y: pt.baseY + pt.h - 0.45,
        z: PAGODA_Z + Math.sin(a) * lr,
        sy: 1.35,
      });
      lan.dispose();
    }
  }
  const pagCutGeo = trackGeo(mergeColoredGeometries(THREE, pagCutParts));
  for (let i = 0; i < pagCutParts.length; i++) pagCutParts[i].dispose();
  const pagCutMesh = new THREE.Mesh(pagCutGeo, cutRoofMat);
  pagCutMesh.castShadow = true;
  realmGroup.add(pagCutMesh);

  // Towering Golden-Emerald Pagoda Apex Spire Finial
  const pagSpire = new THREE.ConeGeometry(0.95, 5.2, 6);
  pushTransformedPart(THREE, shrineGlowParts, pagSpire, {
    x: PAGODA_X,
    y: PAGODA_Y + 28.4,
    z: PAGODA_Z,
  });
  pagSpire.dispose();

  const pagOrb = new THREE.OctahedronGeometry(1.15, 0);
  pushTransformedPart(THREE, shrineGlowParts, pagOrb, {
    x: PAGODA_X,
    y: PAGODA_Y + 31.4,
    z: PAGODA_Z,
    sy: 1.3,
  });
  pagOrb.dispose();

  houseSys.addHouse({
    id: 'forest_mountain_pagoda',
    name: 'Mountain Pagoda Sanctuary',
    theme: 'forest',
    x: PAGODA_X,
    z: PAGODA_Z,
    baseY: PAGODA_Y,
    floorOffsetY: 2.0,
    yaw: pagodaDoorYaw,
    shape: 'oct',
    radius: 6.2,
    wallHeight: 7.4,
    roofHeight: 24.0,
    wallThick: 0.46,
    doorWidth: 2.5,
    doorHeight: 3.1,
    doorStyle: 'double_slide',
    interiorScale: [1.42, 1.15, 1.42],
    porchBounds: {
      minX: -5.5,
      maxX: 5.5,
      minZ: 5.8,
      maxZ: 10.6,
      rampZ0: 6.4,
      rampZ1: 10.2,
      y0: 2.0,
      y1: 0.85,
    },
    cutawayTarget: { type: 'meshes', list: [pagCutMesh] },
  });
  houseSys.finalize();

  const shrineStoneGeo = trackGeo(mergeBufferGeometries(THREE, shrineStoneParts));
  const shrineWoodGeo = trackGeo(mergeBufferGeometries(THREE, shrineWoodParts));
  const shrineGlowGeo = trackGeo(mergeBufferGeometries(THREE, shrineGlowParts));
  for (let i = 0; i < shrineStoneParts.length; i++) shrineStoneParts[i].dispose();
  for (let i = 0; i < shrineWoodParts.length; i++) shrineWoodParts[i].dispose();
  for (let i = 0; i < shrineGlowParts.length; i++) shrineGlowParts[i].dispose();

  const shrineStoneMesh = new THREE.Mesh(shrineStoneGeo, graniteMat);
  shrineStoneMesh.castShadow = true;
  shrineStoneMesh.receiveShadow = true;
  realmGroup.add(shrineStoneMesh);

  const shrineWoodMesh = new THREE.Mesh(shrineWoodGeo, shrineWoodMat);
  shrineWoodMesh.castShadow = true;
  realmGroup.add(shrineWoodMesh);

  const shrineGlowMesh = new THREE.Mesh(shrineGlowGeo, warmLanternGlowMat);
  realmGroup.add(shrineGlowMesh);

  // Warm sanctuary PointLights illuminating both the central shrine & the mountain-top pagoda!
  const shrineLight = new THREE.PointLight(0xffd27a, 2.3, 36, 1.5);
  shrineLight.position.set(shX - 1.5, shY + 4.4, shZ);
  realmGroup.add(shrineLight);

  const pagodaLight = new THREE.PointLight(0xffd888, 2.8, 72, 1.4);
  pagodaLight.position.set(PAGODA_X, PAGODA_Y + 12.0, PAGODA_Z);
  realmGroup.add(pagodaLight);

  // 9. Mixed forest and understory
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();

  const trails = [
    [-36,-98,-145,-165], [-145,-165,-206,-242],
    [-45,72,-190,125], [-190,125,-255,178],
    [48,-18,STAIR_X0,STAIR_Z0], [150,-90,E_BRIDGE_X,E_BRIDGE_Z_MIN-6],
    [120,-155,224,-218], [STAIR_X0,STAIR_Z0,STAIR_X1,STAIR_Z1],
  ];
  function isTrail(x, z, margin) {
    if (z > -32 && z < 56 && Math.abs(x) < 3.6 + margin) return true;
    if (z > 50 && z < 470 && Math.abs(x - southPassX(z)) < 2.8 + margin) return true;
    if (x < -300 || x > 290 || z < -300 || z > 210) return false;
    if (Math.hypot(x, z - 50) < 9 + margin || Math.hypot(x - shX, z - shZ) < 8 + margin ||
        Math.hypot(x - PAGODA_X, z - PAGODA_Z) < 17 + margin) return true;
    return trails.some(([ax,az,bx,bz]) => distToSegment2D(x,z,ax,az,bx,bz).dist < 3.6 + margin);
  }

  function isTreeSpotClear(tx, tz) {
    // Preserve unobstructed central hero vista: Spawn -> Bridge -> Rock Arch -> Plunge Pool -> Waterfall!
    if (Math.abs(tx) < 8 && tz > -78 && tz < 60) return false;
    if (isTrail(tx, tz, 3)) return false;
    // Keep water channels, Grand River & all 4 plunge pools dry
    const river = distToStreamAndWidth(tx, tz);
    if (river.dist < river.halfW + 1.4) return false;
    // Keep central shrine pavilion & Mountain-Top Pagoda Sanctuary clear
    if (Math.hypot(tx - shX, tz - shZ) < 12.2) return false;
    if (Math.hypot(tx - PAGODA_X, tz - PAGODA_Z) < 21.0) return false;
    // Keep Pagoda Mossy Stone Stairway clear
    if (distToSegment2D(tx, tz, STAIR_X0, STAIR_Z0, STAIR_X1, STAIR_Z1).dist < 8.5) return false;
    // Keep return portal plaza & Grand River bridges clear
    if (Math.hypot(tx, tz - 50) < 15.5) return false;
    if (Math.abs(tx - S_BRIDGE_X) < 10.0 && tz > S_BRIDGE_Z_MIN - 8 && tz < S_BRIDGE_Z_MAX + 8) return false;
    if (Math.abs(tx - E_BRIDGE_X) < 10.0 && tz > E_BRIDGE_Z_MIN - 8 && tz < E_BRIDGE_Z_MAX + 8) return false;
    // Keep all 4 Natural Rock Arch passages & piers clear
    for (let k = 0; k < archSpecs.length; k++) {
      if (Math.hypot(tx - archSpecs[k].x, tz - archSpecs[k].z) < archSpecs[k].spanR + 8.5) return false;
    }
    // Keep all 3 outer waterfall cliff faces clear
    for (let k = 0; k < outerWaterfalls.length; k++) {
      if (Math.hypot(tx - outerWaterfalls[k].x, tz - outerWaterfalls[k].z) < 42.0) return false;
    }
    // Keep all 6 inner outcrops & 18 towering interior karst spires clear
    for (let k = 0; k < allRockFormations.length; k++) {
      if (Math.hypot(tx - allRockFormations[k].x, tz - allRockFormations[k].z) < allRockFormations[k].colR + 5.5) {
        return false;
      }
    }
    return true;
  }

  const heroCliffPines = [
    [-20, 42.8, -69, 1.15, 0.4],
    [-11, 41.2, -68, 0.95, 1.2],
    [13, 41.0, -67.5, 1.05, -0.6],
    [23, 43.0, -69, 1.18, 2.1],
    [-31, 35.0, -64, 1.05, 0.8],
    [32, 33.5, -63, 1.02, -1.4],
    // Crowning the 3 outer colossal waterfall cliffs & Eastern Pagoda ridge
    [-256, 65.0, -296, 1.55, 0.6],
    [-226, 63.0, -304, 1.45, 2.1],
    [292, 73.0, -270, 1.65, -0.8],
    [264, 71.0, -280, 1.50, 1.4],
    [-304, 58.0, 174, 1.45, 0.3],
    [-274, 56.0, 172, 1.40, -1.7],
    [224, PAGODA_Y - 0.2, -174, 1.28, 0.9],
    [194, PAGODA_Y - 0.2, -174, 1.22, -1.1],
    [228, PAGODA_Y - 0.2, -146, 1.25, 2.4],
  ];
  const vegetation = createForestVegetation({
    THREE, realmGroup, terrainGeo, outerTerrainGeo, heroCliffPines, isTreeSpotClear, isTrail,
    GLTFLoader: ctx.GLTFLoader, grassModels: ctx.grassModels, makeGrassMaterial: ctx.makeGrassMaterial,
    randomSource: mulberry32, radius: realmRadius
  });

  // 10. Mossy granite boulders
  const rngProps = mulberry32(81925);
  const boulderCount = 210;
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.45, 0));
  const boulderIM = new THREE.InstancedMesh(boulderGeo, graniteMat, boulderCount);
  let placedBoulders = 0;
  for (let tries = 0; tries < 7000 && placedBoulders < boulderCount; tries++) {
    const a = rngProps() * Math.PI * 2;
    const rad = placedBoulders < 55 ? (16 + rngProps() * 108) : (124 + Math.sqrt(rngProps()) * 490);
    const bx = Math.cos(a) * rad;
    const bz = Math.sin(a) * rad;
    if (Math.abs(bx) < 6.5 && bz > -26 && bz < 58) continue;
    if (Math.hypot(bx - shX, bz - shZ) < 9.5) continue;
    if (Math.hypot(bx - PAGODA_X, bz - PAGODA_Z) < 18.0) continue;
    if (distToSegment2D(bx, bz, STAIR_X0, STAIR_Z0, STAIR_X1, STAIR_Z1).dist < 7.0) continue;
    const by = localTerrainH(bx, bz);
    if (by < POOL_Y - 0.25) continue;
    const scaleBoost = placedBoulders < 55 ? 1.0 : 1.45;
    const sx = (0.75 + rngProps() * 1.45) * scaleBoost;
    const sy = (0.52 + rngProps() * 0.92) * scaleBoost;
    const sz = (0.75 + rngProps() * 1.45) * scaleBoost;
    _p.set(bx, by + sy * 0.32, bz);
    _e.set(rngProps() * 0.5, rngProps() * Math.PI * 2, rngProps() * 0.5);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    boulderIM.setMatrixAt(placedBoulders++, _m);
  }
  boulderIM.count = placedBoulders;
  boulderIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(boulderIM);

  // 11. 44 Warm Glowing Mossy Stone Forest Trail, Bridge & Pagoda Stairway Lanterns (InstancedMesh)
  const lanternCoords = [
    // Inner hero trail (14 preserved!)
    [-5.6, 42], [5.6, 42],
    [-5.8, 31], [5.8, 31],
    [-5.4, 21], [5.4, 21],
    [-4.2, 15.2], [4.2, 15.2],
    [-4.6, 0.5], [4.6, 0.5],
    [-6.2, -11], [6.2, -11],
    [14.5, -28], [20.5, -36],
    // South Grand River Bridge approaches & South Pass (8)
    [-5.2, S_BRIDGE_Z_MIN - 2.5], [5.2, S_BRIDGE_Z_MIN - 2.5],
    [-5.2, S_BRIDGE_Z_MAX + 2.5], [5.2, S_BRIDGE_Z_MAX + 2.5],
    [-8.0, 240], [8.0, 240],
    [-11.0, 310], [11.0, 310],
    // East Pagoda River Bridge approaches (4)
    [E_BRIDGE_X - 5.0, E_BRIDGE_Z_MIN - 2.5], [E_BRIDGE_X + 5.0, E_BRIDGE_Z_MIN - 2.5],
    [E_BRIDGE_X - 5.0, E_BRIDGE_Z_MAX + 2.5], [E_BRIDGE_X + 5.0, E_BRIDGE_Z_MAX + 2.5],
    // Outer canyon & waterfall overlook waymarkers (8)
    [-130, -150], [-160, -180],
    [-196, -236], [-212, -230],
    [-175, 118], [-204, 134],
    [216, -206], [234, -214],
  ];
  // Add 10 flanking lanterns climbing the Pagoda Mossy Stone Stairway (exact step heights!)
  const stairLanterns = [];
  for (let s = 0; s < 5; s++) {
    const t = 0.08 + (s / 4) * 0.84;
    const sx = lerp(STAIR_X0, STAIR_X1, t);
    const sz = lerp(STAIR_Z0, STAIR_Z1, t);
    const sy = lerp(STAIR_Y0, STAIR_Y1 + 0.85, t);
    for (const side of [-1, 1]) {
      stairLanterns.push([
        sx + stNx * side * (STAIR_HALF_W + 0.95),
        sy,
        sz + stNz * side * (STAIR_HALF_W + 0.95),
      ]);
    }
  }
  const lanternCount = lanternCoords.length + stairLanterns.length; // 44 lanterns!

  const lStoneParts = [];
  // Carved foot, tapered stem, octagonal light chamber and flared eaves.
  // Merge the whole frame once for all the trail and stairway lamps.
  function ring(top, bottom, y, height, sides=8) {
    const g = new THREE.CylinderGeometry(top, bottom, height, sides);
    pushTransformedPart(THREE, lStoneParts, g, {y});
    g.dispose();
  }
  ring(.5,.62,.205,.41);
  ring(.36,.47,.47,.125);
  ring(.215,.3,1.07,1.1);
  ring(.32,.25,1.64,.16);
  ring(.55,.32,1.8,.23);
  ring(.55,.57,1.96,.105);
  const frame = new THREE.BoxGeometry(.068,.655,.068);
  for (let i=0; i<8; i++) {
    const a=i*Math.PI/4;
    pushTransformedPart(THREE,lStoneParts,frame,{x:.386*Math.cos(a),y:2.33,z:.386*Math.sin(a),ry:-a});
  }
  frame.dispose();
  ring(.52,.45,2.67,.10);
  ring(.75,.8,2.755,.085);
  ring(.39,.76,2.88,.18);
  ring(.14,.39,3.10,.27);
  ring(.18,.18,3.25,.08);
  ring(.035,.13,3.405,.24);
  const lStoneGeo = trackGeo(mergeBufferGeometries(THREE, lStoneParts));
  for (let i = 0; i < lStoneParts.length; i++) lStoneParts[i].dispose();

  const lCoreGeo = trackGeo(new THREE.CylinderGeometry(.326,.326,.62,8));
  const lanternStoneIM = new THREE.InstancedMesh(lStoneGeo, graniteMat, lanternCount);
  const lanternGlowIM = new THREE.InstancedMesh(lCoreGeo, warmLanternGlowMat, lanternCount);
  lanternStoneIM.castShadow = true;
  lanternStoneIM.receiveShadow = true;

  for (let i = 0; i < lanternCoords.length; i++) {
    const [lx, lz] = lanternCoords[i];
    const ly = Math.max(POOL_Y + 0.1, localTerrainH(lx, lz));
    _p.set(lx, ly - 0.12, lz);
    _e.set(0, i * 0.7, 0);
    _q.setFromEuler(_e);
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    lanternStoneIM.setMatrixAt(i, _m);

    _p.set(lx, ly + 2.26, lz);
    _m.compose(_p, _q, _s);
    lanternGlowIM.setMatrixAt(i, _m);
  }
  for (let j = 0; j < stairLanterns.length; j++) {
    const idx = lanternCoords.length + j;
    const [lx, ly, lz] = stairLanterns[j];
    _p.set(lx, ly - 0.12, lz);
    _e.set(0, stYaw, 0);
    _q.setFromEuler(_e);
    _s.set(1.08, 1.08, 1.08);
    _m.compose(_p, _q, _s);
    lanternStoneIM.setMatrixAt(idx, _m);

    _p.set(lx, ly + 2.44, lz);
    _m.compose(_p, _q, _s);
    lanternGlowIM.setMatrixAt(idx, _m);
  }
  lanternStoneIM.instanceMatrix.needsUpdate = true;
  lanternGlowIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(lanternStoneIM, lanternGlowIM);

  // 12. 32 Angled Volumetric Golden-Emerald Forest Sunbeams piercing the 1,300m rocky canyon & wilderness!
  const sunbeamParts = [];
  const sunbeamSpecs = [
    // 14 inner hero valley sunbeams (preserved!)
    [-6, -42, 2.4, 5.2, 54],
    [4, -46, 2.8, 6.0, 58],
    [16, -38, 2.2, 4.8, 52],
    [-18, -32, 2.5, 5.4, 54],
    [0, -16, 2.6, 5.6, 52],
    [-12, -8, 2.1, 4.5, 48],
    [14, -6, 2.3, 4.8, 50],
    [-2, 8, 2.5, 5.4, 50],
    [-24, 14, 2.2, 4.8, 48],
    [24, 12, 2.4, 5.2, 50],
    [-14, 28, 2.2, 4.6, 46],
    [16, 26, 2.3, 4.8, 48],
    [28, -42, 2.0, 4.4, 48],
    [0, 36, 2.2, 4.8, 46],
    // 18 outer monumental golden-emerald forest sunbeams over waterfalls, pagoda, arches, river & groves!
    [-224, -264, 4.8, 10.5, 86],
    [-208, -242, 4.2, 9.2, 78],
    [258, -234, 5.2, 11.4, 92],
    [242, -218, 4.4, 9.6, 82],
    [-284, 198, 4.5, 9.8, 80],
    [-264, 184, 3.8, 8.4, 74],
    [PAGODA_X, PAGODA_Z, 5.0, 11.2, 88],
    [182, -138, 3.6, 8.0, 72],
    [-145, -165, 4.2, 9.2, 76],
    [-190, 125, 4.4, 9.6, 78],
    [0, 330, 4.8, 10.4, 84],
    [0, S_BRIDGE_Z_MID, 4.0, 8.8, 72],
    [E_BRIDGE_X, E_BRIDGE_Z_MID, 3.8, 8.4, 72],
    [-310, -45, 4.2, 9.4, 78],
    [340, 45, 4.4, 9.6, 80],
    [-110, 290, 4.0, 8.8, 74],
    [140, 275, 4.2, 9.2, 76],
    [65, -240, 4.5, 10.0, 84],
  ];
  for (let i = 0; i < sunbeamSpecs.length; i++) {
    const [bx, bz, rTop, rBot, h] = sunbeamSpecs[i];
    const by = Math.max(POOL_Y, localTerrainH(bx, bz));
    const beam = new THREE.CylinderGeometry(rTop, rBot, h, 10, 1, true);
    pushTransformedPart(THREE, sunbeamParts, beam, {
      x: bx + 8.5,
      y: by + h * 0.44,
      z: bz - 10.5,
      rx: 0.34,
      rz: -0.26,
    });
    beam.dispose();
  }
  const sunbeamsGeo = trackGeo(mergeBufferGeometries(THREE, sunbeamParts));
  for (let i = 0; i < sunbeamParts.length; i++) sunbeamParts[i].dispose();
  const sunbeamsMat = trackMat(createSunbeamMaterial(THREE));
  const sunbeamsMesh = new THREE.Mesh(sunbeamsGeo, sunbeamsMat);
  realmGroup.add(sunbeamsMesh);

  // 13. Colossal Matching Return Portal (22m tall) at returnOffset [0, 50] facing -Z
  const retLocalX = FOREST_REALM_DEF.returnOffset[0];
  const retLocalZ = FOREST_REALM_DEF.returnOffset[1];
  const retLocalY = localTerrainH(retLocalX, retLocalZ);

  const returnPortalGroup = new THREE.Group();
  returnPortalGroup.name = 'ForestRealmReturnPortal';
  returnPortalGroup.position.set(retLocalX, retLocalY, retLocalZ);
  returnPortalGroup.rotation.y = Math.PI; // Facing -Z straight toward Spawn, Bridge, Arch & Waterfall!

  const retGate = buildForestPortalGate(true);
  const retGraniteMesh = new THREE.Mesh(retGate.graniteGeo, graniteMat);
  retGraniteMesh.castShadow = true;
  retGraniteMesh.receiveShadow = true;
  returnPortalGroup.add(retGraniteMesh);

  const retMossMesh = new THREE.Mesh(retGate.mossGeo, richMossMat);
  returnPortalGroup.add(retMossMesh);

  const retRootMesh = new THREE.Mesh(retGate.rootGeo, ancientBarkMat);
  returnPortalGroup.add(retRootMesh);

  const retCrystalMesh = new THREE.Mesh(retGate.crystalGeo, returnCrystalMat);
  returnPortalGroup.add(retCrystalMesh);

  const retBox = new THREE.Box3();
  retBox.expandByObject(retGraniteMesh);
  retBox.expandByObject(retCrystalMesh);
  const measuredReturnHeight = retBox.max.y;

  const retVortexGeo = trackGeo(new THREE.PlaneGeometry(10.4, 9.2, 1, 1));
  const retVortexMat = trackMat(createForestVortexMaterial(THREE, true));
  const retVortexMesh = new THREE.Mesh(retVortexGeo, retVortexMat);
  retVortexMesh.position.set(0, 7.8, 0);
  returnPortalGroup.add(retVortexMesh);

  const retRingGeo = buildRunicForestRingGeo(5.15, 8, 0.14);
  const retRingMat = makeStdMat({
    color: 0x62ffd4,
    emissive: 0x28f2b8,
    emissiveIntensity: 1.05,
    roughness: 0.22,
  });
  const retRingMesh = new THREE.Mesh(retRingGeo, retRingMat);
  retRingMesh.position.set(0, 7.8, 0.24);
  returnPortalGroup.add(retRingMesh);

  const retBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ RETURN TO OVERWORLD PORTAL ✦',
      'LEAVE PRIMEVAL FOREST',
      'Step into the portal or press [E] to return',
      '#48ffd0',
      '#ffe896'
    )
  );
  const retBannerGeo = trackGeo(new THREE.PlaneGeometry(8.8, 2.75));
  const retBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: retBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const retBannerMesh = new THREE.Mesh(retBannerGeo, retBannerMat);
  retBannerMesh.position.set(0, 16.2, 1.78);
  returnPortalGroup.add(retBannerMesh);

  realmGroup.add(returnPortalGroup);

  // Solid colliders for return portal twin monolith pillars (center passage clear!)
  colliders.push({ type: 'cyl', x: cX + retLocalX - 6.2, z: cZ + retLocalZ, r: 2.3, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });
  colliders.push({ type: 'cyl', x: cX + retLocalX + 6.2, z: cZ + retLocalZ, r: 2.3, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });

  // 14. 1,800 Drifting Golden Forest Fireflies, Sun-Motes & Floating Green Leaves (`THREE.Points`)
  // Dynamically wrapped in world space around (playerPos.x - cX, playerPos.y - fY, playerPos.z - cZ)!
  const moteCount = 1800;
  const moteHalfSpan = 92.0;
  const moteSpan = moteHalfSpan * 2.0;
  const moteHeightSpan = 34.0;
  const motePosArr = new Float32Array(moteCount * 3);
  const moteColArr = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  const moteDriftY = new Float32Array(moteCount);
  const rngMotes = mulberry32(905214);
  const colGold = new THREE.Color(0xffe07a);
  const colEmer = new THREE.Color(0x4aff94);
  const colLeaf = new THREE.Color(0x8ae85c);

  for (let i = 0; i < moteCount; i++) {
    motePosArr[i * 3] = (rngMotes() - 0.5) * moteSpan;
    motePosArr[i * 3 + 1] = 0.6 + rngMotes() * moteHeightSpan;
    motePosArr[i * 3 + 2] = (rngMotes() - 0.5) * moteSpan;
    motePhase[i] = rngMotes() * Math.PI * 2;
    // Mix gently rising fireflies & gently drifting leaves
    moteDriftY[i] = i % 3 === 0 ? -(0.35 + rngMotes() * 0.45) : (0.18 + rngMotes() * 0.34);

    const pick = i % 3 === 0 ? colLeaf : i % 3 === 1 ? colGold : colEmer;
    moteColArr[i * 3] = pick.r;
    moteColArr[i * 3 + 1] = pick.g;
    moteColArr[i * 3 + 2] = pick.b;
  }
  const forestMotesGeo = new THREE.BufferGeometry();
  forestMotesGeo.setAttribute('position', new THREE.BufferAttribute(motePosArr, 3));
  forestMotesGeo.setAttribute('color', new THREE.BufferAttribute(moteColArr, 3));
  trackGeo(forestMotesGeo);

  const forestMotesMat = trackMat(
    new THREE.PointsMaterial({
      map: particleTex,
      vertexColors: true,
      size: 0.54,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const forestMotesPoints = new THREE.Points(forestMotesGeo, forestMotesMat);
  forestMotesPoints.position.set(0, 0, 12);
  forestMotesPoints.frustumCulled = false;
  realmGroup.add(forestMotesPoints);

  let prevMoteLx = 0;
  let prevMoteLy = 0;
  let prevMoteLz = 12;

  // Add both groups to scene
  if (scene && typeof scene.add === 'function') {
    scene.add(portalGroup);
    scene.add(realmGroup);
  }

  /* ===== COLLISION SOLVER ===== */

  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const safeRad = Number.isFinite(rad) ? Math.max(0.1, rad) : 0.45;
    let hit = false;

    // 1. Soft radial realm boundary clamp at radius - rad - 1.5 (~648m)
    const dxC = pos.x - cX;
    const dzC = pos.z - cZ;
    const distC = Math.hypot(dxC, dzC);
    const maxR = Math.max(12.0, realmRadius - safeRad - 1.5);
    if (distC > maxR && distC > 1e-6) {
      const s = maxR / distC;
      pos.x = cX + dxC * s;
      pos.z = cZ + dzC * s;
      hit = true;
    }

    // 2. Smooth push-out around rocky spires, outcrops, waterfall cliffs, enterable shrines/pagoda, arch piers & portal pillars (height-aware!)
    const py = Number.isFinite(pos.y) ? pos.y : null;
    if (houseSys && houseSys.collide(pos, safeRad)) hit = true;
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (py !== null && col.maxY != null && col.minY != null && (py >= col.maxY || py + 1.8 <= col.minY)) continue;
      if (col.type === 'cyl') {
        const dx = pos.x - col.x;
        const dz = pos.z - col.z;
        const d = Math.hypot(dx, dz);
        const minD = col.r + safeRad;
        if (d < minD) {
          if (d > 1e-6) {
            const push = minD / d;
            pos.x = col.x + dx * push;
            pos.z = col.z + dz * push;
          } else {
            pos.z = col.z + minD;
          }
          hit = true;
        }
      } else if (col.type === 'box') {
        const dx = pos.x - col.cx;
        const dz = pos.z - col.cz;
        const ex = col.hx + safeRad;
        const ez = col.hz + safeRad;
        if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
          const penX = ex - Math.abs(dx);
          const penZ = ez - Math.abs(dz);
          if (penX < penZ) {
            pos.x = col.cx + (dx >= 0 ? ex : -ex);
          } else {
            pos.z = col.cz + (dz >= 0 ? ez : -ez);
          }
          hit = true;
        }
      }
    }

    if (vegetation.collide(pos, safeRad)) hit = true;

    // 3. Re-enforce outer radial bound after obstacle push-out
    const dxC2 = pos.x - cX;
    const dzC2 = pos.z - cZ;
    const distC2 = Math.hypot(dxC2, dzC2);
    if (distC2 > maxR && distC2 > 1e-6) {
      const s2 = maxR / distC2;
      pos.x = cX + dxC2 * s2;
      pos.z = cZ + dzC2 * s2;
      hit = true;
    }

    // 4. Floor clamp (never sink beneath terrain, bridges, pagoda stairway, stream floor, or sanctuary interiors)
    const fy = floorAt(pos.x, pos.z, pos.y);
    if (fy !== null && Number.isFinite(pos.y) && pos.y < fy) {
      pos.y = fy;
      hit = true;
    }

    return hit;
  }

  /* ===== ANIMATION UPDATE ===== */

  function update(dt, t, playerPos, isActiveRealm = false) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;

    const portalDistance = playerPos ? Math.hypot(playerPos.x - owX, playerPos.z - owZ) : Infinity;
    if (isActiveRealm || portalDistance < 48) {
      vegetation.preload();
    } else if (portalDistance < 125) {
      vegetation.preloadCanopy();
    }
    if (isActiveRealm) {
      skyDomeMat.uniforms.uTime.value = safeT;
      waterfallMat.uniforms.uTime.value = safeT;
      waterfallMistMat.uniforms.uTime.value = safeT;
      waterMat.uniforms.uTime.value = safeT;
      sunbeamsMat.uniforms.uTime.value = safeT;
      retVortexMat.uniforms.uTime.value = safeT;
      retRingMesh.rotation.z = safeT * 0.64;

      // Gentle warm sanctuary lantern breathing on shrine & mountain-top pagoda PointLights
      shrineLight.intensity = 2.2 + Math.sin(safeT * 3.8) * 0.22 + Math.cos(safeT * 6.4) * 0.10;
      pagodaLight.intensity = 2.75 + Math.sin(safeT * 3.2 + 1.1) * 0.28 + Math.cos(safeT * 5.7) * 0.12;

      // Recenter 1,480m Sky Dome on player so sky NEVER clips even at r = 650m!
      const targetLx = playerPos && Number.isFinite(playerPos.x) ? playerPos.x - cX : 0;
      const targetLy = playerPos && Number.isFinite(playerPos.y) ? playerPos.y - fY : 1.5;
      const targetLz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z - cZ : 24.0;
      skyDomeMesh.position.set(targetLx, 0, targetLz);
      vegetation.update(targetLx, targetLz);

      // Dynamically wrap 1,800 fireflies & leaves around (playerPos.x - cX, playerPos.y - fY, playerPos.z - cZ)
      const moteYBase = targetLy - 2.5;
      const shiftX = targetLx - prevMoteLx;
      const shiftY = moteYBase - prevMoteLy;
      const shiftZ = targetLz - prevMoteLz;
      prevMoteLx = targetLx;
      prevMoteLy = moteYBase;
      prevMoteLz = targetLz;
      forestMotesPoints.position.set(targetLx, moteYBase, targetLz);

      const mAttr = forestMotesGeo.attributes.position;
      const arr = mAttr.array;
      const breezeX = Math.sin(safeT * 0.32) * 0.65;
      const breezeZ = Math.cos(safeT * 0.27) * 0.55;
      for (let i = 0; i < moteCount; i++) {
        const i3 = i * 3;
        const ph = motePhase[i];
        let x = arr[i3] - shiftX + (breezeX + Math.sin(safeT * 1.15 + ph) * 0.68) * safeDt;
        let y = arr[i3 + 1] - shiftY + (moteDriftY[i] + Math.sin(safeT * 1.6 + ph) * 0.24) * safeDt;
        let z = arr[i3 + 2] - shiftZ + (breezeZ + Math.cos(safeT * 1.05 + ph) * 0.62) * safeDt;

        // Safe modulo wrapping handles sprints, flight, and instant teleports cleanly!
        x = ((((x + moteHalfSpan) % moteSpan) + moteSpan) % moteSpan) - moteHalfSpan;
        y = ((((y - 0.4) % moteHeightSpan) + moteHeightSpan) % moteHeightSpan) + 0.4;
        z = ((((z + moteHalfSpan) % moteSpan) + moteSpan) % moteSpan) - moteHalfSpan;

        arr[i3] = x;
        arr[i3 + 1] = y;
        arr[i3 + 2] = z;
      }
      mAttr.needsUpdate = true;
      if (houseSys) houseSys.update(safeDt, safeT, playerPos);
    } else {
      // Distance-cull Overworld gate animation when player is far away
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - owX, playerPos.z - owZ) > 280) return;
      }
      owVortexMat.uniforms.uTime.value = safeT;
      beaconMat.uniforms.uTime.value = safeT;
      auraMat.uniforms.uTime.value = safeT;

      ringOuterMesh.rotation.z = safeT * 0.38;
      ringInnerMesh.rotation.z = -safeT * 0.62;
      ringInnerMesh.rotation.y = Math.sin(safeT * 0.7) * 0.14;

      // Gentle swirling emerald fireflies & golden leaves strictly along the flanks
      const fAttr = owFlankGeo.attributes.position;
      const fArr = fAttr.array;
      for (let i = 0; i < owFlankCount; i++) {
        const i3 = i * 3;
        const ph = owFlankSeed[i];
        const side = i % 2 === 0 ? -1 : 1;
        let x = fArr[i3] + Math.sin(safeT * 1.1 + ph) * 0.42 * safeDt;
        let y = fArr[i3 + 1] + ((i % 3 === 0 ? -0.55 : 0.48) + Math.sin(safeT * 1.5 + ph) * 0.25) * safeDt;
        let z = fArr[i3 + 2] + Math.cos(safeT * 0.95 + ph) * 0.45 * safeDt;

        // Keep particles on their outer flank so they NEVER cross in front of the center banner!
        if (side < 0) {
          if (x > -6.5) x = -14.2;
          else if (x < -14.8) x = -6.8;
        } else {
          if (x < 6.5) x = 14.2;
          else if (x > 14.8) x = 6.8;
        }
        if (y < 0.8) y += 21.0;
        else if (y > 22.0) y -= 21.0;
        if (z > 7.2) z -= 14.4;
        else if (z < -7.2) z += 14.4;

        fArr[i3] = x;
        fArr[i3 + 1] = y;
        fArr[i3 + 2] = z;
      }
      fAttr.needsUpdate = true;
    }
  }

  /* ===== STATS & DISPOSAL ===== */

  function countRenderables(root) {
    let meshes = 0;
    let instanced = 0;
    let points = 0;
    root.traverse((obj) => {
      if (obj.isInstancedMesh) {
        instanced++;
        meshes++;
      } else if (obj.isMesh) {
        meshes++;
      } else if (obj.isPoints) {
        points++;
      }
    });
    return { meshes, instanced, points, drawCalls: meshes + points };
  }

  function getStats() {
    const pStats = countRenderables(portalGroup);
    const rStats = countRenderables(realmGroup);
    return {
      id: FOREST_REALM_DEF.id,
      radius: realmRadius,
      portalHeight: Number(measuredPortalHeight.toFixed(2)),
      portalWidth: Number(measuredPortalWidth.toFixed(2)),
      returnPortalHeight: Number(measuredReturnHeight.toFixed(2)),
      portalDrawCalls: pStats.drawCalls,
      realmDrawCalls: rStats.drawCalls,
      drawEstimate: pStats.drawCalls + rStats.drawCalls,
      meshCount: pStats.meshes + rStats.meshes,
      instancedMeshCount: pStats.instanced + rStats.instanced,
      pointsCount: pStats.points + rStats.points,
      ...vegetation.getStats(),
      boulderCount: placedBoulders,
      peakCount,
      waterfallCount,
      archCount,
      spireCount: spireSpecs.length,
      outcropCount: outcropSpecs.length,
      bridgeCount,
      pagodaCount: 1,
      sunbeamCount: sunbeamSpecs.length,
      lanternCount,
      moteParticleCount: moteCount,
      colliderCount: colliders.length,
    };
  }

  function dispose() {
    if (houseSys) houseSys.dispose();
    vegetation.dispose();
    if (portalGroup.parent) portalGroup.parent.remove(portalGroup);
    if (realmGroup.parent) realmGroup.parent.remove(realmGroup);

    for (let i = 0; i < ownedGeos.length; i++) ownedGeos[i].dispose();
    ownedGeos.length = 0;
    for (let i = 0; i < ownedMats.length; i++) ownedMats[i].dispose();
    ownedMats.length = 0;
    for (let i = 0; i < ownedTexs.length; i++) ownedTexs[i].dispose();
    ownedTexs.length = 0;
    colliders.length = 0;
  }

  // Initial tick so animated uniforms & particles start in valid state
  update(0.016, 0, null, false);

  return {
    def: FOREST_REALM_DEF,
    portalGroup,
    realmGroup,
    overworldPos,
    approachPos,
    spawnPos,
    returnPos,
    overworldFloorAt,
    floorAt,
    collide,
    isIndoor: (pos) => (houseSys ? houseSys.isIndoor(pos) : false),
    houseAt: (x, z, y) => (houseSys ? houseSys.houseAt(x, z, y) : null),
    getInteractPrompt: (pos) => (houseSys ? houseSys.getInteractPrompt(pos) : null),
    interact: (pos) => (houseSys ? houseSys.interact(pos) : null),
    constrainCamera: (eye, focus, dt, player) => { if (houseSys) houseSys.constrainCamera(eye, focus, dt, player); },
    getEnterableHouses: () => (houseSys ? houseSys.getHouses() : []),
    update,
    getStats,
    dispose,
  };
}
