// Endless Emerald Meadow — Mega-Expanded Sunlit Emerald Green Meadow Realm & Colossal Portal
// Owns:
//  - 24.65m-tall Colossal Sunlit Ivory-Marble & Blooming Green-Vine Botanical Overworld Portal at (-118, -8)
//  - 1,300m x 1,300m (radius = 650m) Explorable Sunlit Emerald Green-Tree Meadow at (-10400, 120, -7200)
//  - Dual-tier crisp velvet-emerald rolling hills (inner 128x128 + outer 144x144 + 360° horizon ring to 1,180m)
//  - 3 Monumental Giant Ancient Sacred Trees (38m Great Sacred Oak, 46m Hilltop Blossom-Oak, 36m Lakeside Willow)
//  - Walkable Druid Hills, misty peaks and scattered GLB hill groves
//  - 7,200 Wind-Waving Tall Emerald Grass Tufts (4,800) & Wildflower Clusters (2,400) with NaN-safe GPU wind shader
//  - 4 Turning White-and-Timber Meadow Windmills (26-32m tall), 2 Sparkling Turquoise Meadow Lakes with wooden pier,
//    stepping stones & blooming water-lilies, Celtic Meadow Standing-Stone Circle, timber pasture fences & stone cairns,
//    110 fluttering butterflies, 42 soaring sky-birds, 1,800 drifting dandelion seeds, 1,480m Studio Ghibli Summer Sky Dome,
//    22m matching return portal, solid collisions & clean dispose.
// GLSL Safety: pure multiplication only (strictly zero exponentiation builtins; every uniform explicitly declared).

import { createMeadowHills } from './meadow_hills.js';
import { createForestVegetation } from './forest_vegetation.js';
import {
  createRealmHouseSystem,
  mergeColoredGeometries,
  pushColoredPart,
} from './realm_house_kit.js';

export const MEADOW_REALM_DEF = {
  id: 'meadow',
  name: 'Endless Emerald Meadow',
  shortName: 'Emerald Meadow',
  subtitle: 'Windswept Grasslands, Great Trees & Windmills',
  portalTitle: 'EMERALD MEADOW PORTAL',
  mapLabel: 'MEADOW',
  overworldX: -118,
  overworldZ: -8,
  overworldFacing: 0,
  centerX: -10400,
  centerZ: -7200,
  floorY: 120.0,
  radius: 650,
  spawnOffset: [0, 38],
  returnOffset: [0, 52],
  color: 0x54f078,
  secondary: 0x9ef6ff,
  hexCss: '#54f078',
  secCss: '#9ef6ff',
  atmosphere: {
    fogHex: 0xbce8ff,
    skyTintHex: 0x6ecbff,
    ambientHex: 0xf4fff0,
    fogBlend: 0.34,
    fogNear: 210,
    fogFar: 1200,
    sunColor: 0xfff8dc,
    sunIntensity: 1.65,
    hemiIntensity: 1.02,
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

/* ===== GEOMETRY SANITIZATION, VERTEX-COLOR TINTING & ZERO-DEPENDENCY MERGE ===== */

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

function paintGeometrySolidColor(THREE, geo, hexOrColor) {
  const c = new THREE.Color(hexOrColor);
  const count = geo.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function paintGeometryGradientY(THREE, geo, bottomHex, topHex, yMin, yMax) {
  const cBot = new THREE.Color(bottomHex);
  const cTop = new THREE.Color(topHex);
  const pos = geo.attributes.position;
  const count = pos.count;
  const cols = new Float32Array(count * 3);
  const span = Math.max(1e-4, yMax - yMin);
  for (let i = 0; i < count; i++) {
    const t = clamp((pos.getY(i) - yMin) / span, 0, 1);
    cols[i * 3] = lerp(cBot.r, cTop.r, t);
    cols[i * 3 + 1] = lerp(cBot.g, cTop.g, t);
    cols[i * 3 + 2] = lerp(cBot.b, cTop.b, t);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function mergeBufferGeometries(THREE, parts) {
  const expanded = [];
  let totalVerts = 0;
  let anyColor = false;
  for (let i = 0; i < parts.length; i++) {
    const src = parts[i];
    if (!src || !src.attributes || !src.attributes.position) continue;
    const g = src.index ? src.toNonIndexed() : src.clone();
    sanitizeGeometry(THREE, g);
    if (g.attributes.color) anyColor = true;
    expanded.push(g);
    totalVerts += g.attributes.position.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const norArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const colArr = anyColor ? new Float32Array(totalVerts * 3) : null;
  let offset = 0;
  for (let i = 0; i < expanded.length; i++) {
    const g = expanded[i];
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    const col = g.attributes.color;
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
      if (colArr) {
        if (col) {
          colArr[o3] = col.getX(k);
          colArr[o3 + 1] = col.getY(k);
          colArr[o3 + 2] = col.getZ(k);
        } else {
          colArr[o3] = 1;
          colArr[o3 + 1] = 1;
          colArr[o3 + 2] = 1;
        }
      }
    }
    offset += c;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  if (colArr) {
    merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  }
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
  if (opts.color != null) {
    paintGeometrySolidColor(THREE, g, opts.color);
  }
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

function makeMeadowGrassTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x62cc56, 0x45a840, 22, 22);
  const { canvas, g } = c2d;

  // Base vibrant sunlit spring-green meadow canvas
  // A mostly neutral base keeps the grass texture from tinting the pale paths.
  g.fillStyle = '#bdbe9a';
  g.fillRect(0, 0, 512, 512);

  const rng = mulberry32(77312);

  // Broad painterly Ghibli meadow dapple patches
  for (let i = 0; i < 110; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 24 + rng() * 58;
    const rg = g.createRadialGradient(x, y, 2, x, y, r);
    const bright = rng() > 0.45;
    rg.addColorStop(0, bright ? 'rgba(239, 225, 151, 0.32)' : 'rgba(73, 117, 76, 0.30)');
    rg.addColorStop(1, 'rgba(189, 190, 154, 0.0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Sunlit painterly grass blade strokes sweeping gently in the breeze
  for (let i = 0; i < 1800; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 5 + rng() * 14;
    const lean = 2 + rng() * 6;
    const pick = rng();
    if (pick > 0.66) g.strokeStyle = 'rgba(223, 231, 162, 0.46)';
    else if (pick > 0.30) g.strokeStyle = 'rgba(129, 177, 102, 0.42)';
    else g.strokeStyle = 'rgba(86, 122, 76, 0.36)';
    g.lineWidth = 1.0 + rng() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + lean * 0.5, y - len * 0.6, x + lean, y - len);
    g.stroke();
  }

  // Tiny clover tufts & dappled micro-wildflowers (buttercups, daisies, forget-me-nots)
  for (let i = 0; i < 320; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.2 + rng() * 2.1;
    const c = rng();
    if (c > 0.72) g.fillStyle = 'rgba(255, 248, 228, 0.78)';
    else if (c > 0.44) g.fillStyle = 'rgba(255, 232, 92, 0.75)';
    else if (c > 0.24) g.fillStyle = 'rgba(132, 222, 255, 0.65)';
    else g.fillStyle = 'rgba(196, 246, 128, 0.58)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.needsUpdate = true;
  return tex;
}

function makePortalBannerTexture(THREE, header, title, subline, accentHexCss, secHexCss) {
  const c2d = makeCanvas2D(512, 160);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x54f078, 0x163826);
  const { canvas, g } = c2d;

  // Rich botanical emerald-jade background with warm sunlit cream framing
  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#0f2b1c');
  bg.addColorStop(0.5, '#194a2e');
  bg.addColorStop(1, '#0c2317');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);

  const glow = g.createRadialGradient(256, 80, 16, 256, 80, 245);
  glow.addColorStop(0, 'rgba(84, 240, 120, 0.28)');
  glow.addColorStop(0.65, 'rgba(158, 246, 255, 0.08)');
  glow.addColorStop(1, 'rgba(15, 43, 28, 0.0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 160);

  // Clean sunlit gold & emerald double border well outside text bounds
  g.strokeStyle = '#f2d06b';
  g.lineWidth = 4;
  g.strokeRect(8, 8, 496, 144);
  g.strokeStyle = accentHexCss;
  g.lineWidth = 1.6;
  g.strokeRect(16, 16, 480, 128);

  // Corner botanical leaf diamonds (strictly at corners, zero text overlap)
  const corners = [[24, 24], [488, 24], [24, 136], [488, 136]];
  g.fillStyle = '#ffe588';
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy] = corners[i];
    g.beginPath();
    g.moveTo(cx, cy - 6);
    g.lineTo(cx + 6, cy);
    g.lineTo(cx, cy + 6);
    g.lineTo(cx - 6, cy);
    g.closePath();
    g.fill();
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';

  g.font = '700 16px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secHexCss;
  g.fillText(header, 256, 38);

  g.font = '800 30px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#07180f';
  g.fillText(title, 258, 82);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80);

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#ffe999';
  g.fillText(subline, 256, 124);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDandelionParticleTexture(THREE) {
  const c2d = makeCanvas2D(64, 64);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xffffff, 0xc8ffbe, 1, 1, true);
  const { canvas, g } = c2d;

  g.clearRect(0, 0, 64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 29);
  grad.addColorStop(0, 'rgba(255, 255, 246, 1.0)');
  grad.addColorStop(0.38, 'rgba(232, 255, 224, 0.85)');
  grad.addColorStop(0.75, 'rgba(154, 245, 178, 0.28)');
  grad.addColorStop(1, 'rgba(154, 245, 178, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  // Delicate radial dandelion fluff filaments
  g.strokeStyle = 'rgba(255, 255, 245, 0.65)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(32, 32);
    g.lineTo(32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY, ALL UNIFORMS DECLARED) ===== */

function createEmeraldBreezeVortexMaterial(THREE, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(isReturn ? 0x3ef5c6 : 0x54f078) },
      uColB: { value: new THREE.Color(isReturn ? 0xb4fff2 : 0x9ef6ff) },
      uColC: { value: new THREE.Color(isReturn ? 0xffe885 : 0xfff096) },
      uCore: { value: new THREE.Color(isReturn ? 0x0b3634 : 0x0d3a24) },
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
        // Soft arched portal silhouette
        float archX = p.x * (1.0 + 0.14 * max(0.0, p.y));
        float r = length(vec2(archX, p.y));
        if (r > 1.0) discard;

        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        // Swirling summer emerald wind currents & sunlit sky-ribbons
        float sw1 = sin(angle * 3.0 - r * 9.5 + uTime * 2.2) * 0.5 + 0.5;
        float sw2 = sin(angle * 5.0 + r * 13.5 - uTime * 2.8) * 0.5 + 0.5;
        float sw3 = cos(angle * 4.0 - r * 6.8 + uTime * 1.6) * 0.5 + 0.5;
        float breezeWave = sin(p.x * 4.8 + sin(p.y * 3.6 - uTime * 1.5) * 1.5 + uTime * 1.2) * 0.5 + 0.5;

        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;
        float breezeSq = breezeWave * breezeWave;

        // Five-petal wind-blossom shimmer near the heart
        float petal = cos(angle * 5.0 - uTime * 0.65) * 0.5 + 0.5;
        float petalSharp = petal * petal * petal * (1.0 - smoothstep(0.14, 0.78, r));

        float ringPulse = sin(r * 16.0 - uTime * 3.4) * 0.5 + 0.5;
        ringPulse = ringPulse * ringPulse;

        float coreMask = smoothstep(0.06, 0.54, r);
        float innerGlow = 1.0 - smoothstep(0.0, 0.48, r);
        float rim = smoothstep(0.58, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.58 + ringPulse * 0.30);
        swirlCol = mix(swirlCol, uColC, breezeSq * 0.28 * coreMask);

        vec3 col = mix(uCore, swirlCol, coreMask * (0.62 + 0.38 * sw1Sq));
        col += uColA * (sw3 * 0.24 + ringPulse * 0.18) * coreMask;
        col += uColB * (rim * 1.18 + innerGlow * innerGlow * 0.42);
        col += uColC * (petalSharp * 0.46 + rim * 0.22);
        col = min(col, vec3(1.50));

        float alpha = (0.78 + 0.18 * rim + 0.12 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

function createEmeraldBeaconMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x54f078) },
      uColB: { value: new THREE.Color(0x9ef6ff) },
      uColC: { value: new THREE.Color(0xfff09c) },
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
        float cur1 = sin(vUv.x * 18.8495 + sin(vUv.y * 5.2 - uTime * 1.4) * 1.3 - uTime * 1.5) * 0.5 + 0.5;
        float cur2 = sin(vUv.x * 31.4159 - vUv.y * 7.5 + uTime * 2.0) * 0.5 + 0.5;
        float rib = cur1 * cur1 * 0.65 + cur2 * cur2 * 0.35;
        vec3 col = mix(uColA, uColB, rib * 0.65);
        col = mix(col, uColC, smoothstep(0.42, 0.95, vUv.y) * 0.45);
        col = min(col * (0.42 + 0.58 * rib), vec3(1.30));
        float alpha = yFade * (0.09 + 0.20 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.38));
      }
    `,
  });
}

function createMeadowAuraDiscMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x54f078) },
      uColB: { value: new THREE.Color(0x9ef6ff) },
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
        float petals = cos(ang * 8.0 - uTime * 0.45) * 0.5 + 0.5;
        float petalGlow = petals * petals * petals * (1.0 - smoothstep(0.14, 0.86, r));
        float pulse = 0.80 + 0.20 * sin(uTime * 2.0 - r * 7.5);
        float soft = 1.0 - smoothstep(0.0, 1.0, r);
        vec3 col = mix(uColA, uColB, ring1 * 0.65 + petalGlow * 0.45);
        float alpha = (soft * soft * 0.22 + ring1 * 0.42 + ring2 * 0.32 + petalGlow * 0.22) * pulse;
        gl_FragColor = vec4(min(col, vec3(1.28)), clamp(alpha, 0.0, 0.72));
      }
    `,
  });
}

function createWindGrassMaterial(THREE, windAmp = 0.24, sunLift = 0.16) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uWindAmp: { value: windAmp },
      uSunLift: { value: sunLift },
      uSunDir: { value: new THREE.Vector3(0.45, 0.78, 0.42).normalize() },
      uFogColor: { value: new THREE.Color(MEADOW_REALM_DEF.atmosphere.fogHex) },
      uFogNear: { value: 220.0 },
      uFogFar: { value: 1180.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWindAmp;
      varying vec3 vColor;
      varying vec3 vNormalW;
      varying float vTip;
      varying float vFogDist;

      void main() {
        vColor = vec3(1.0);
        #ifdef USE_COLOR
          vColor *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor *= instanceColor;
        #endif

        vec3 localPos = position;
        // Smooth height-weighted tip flexibility (0 at root, 1 at tips)
        float hFactor = clamp(localPos.y * 0.85, 0.0, 1.0);
        float bend = hFactor * hFactor;
        vTip = hFactor;

        vec4 instPos = vec4(localPos, 1.0);
        vec3 instOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          instPos = instanceMatrix * instPos;
          instOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #endif

        // Rolling Ghibli meadow wind-wave gusts sweeping across the grass sea
        float wave1 = sin(instOrigin.x * 0.085 + instOrigin.z * 0.062 - uTime * 2.15);
        float wave2 = cos(instOrigin.x * 0.17 - instOrigin.z * 0.13 + uTime * 3.10) * 0.42;
        float gust = 0.55 + 0.45 * sin(instOrigin.x * 0.032 - instOrigin.z * 0.028 - uTime * 0.95);
        float swayX = (wave1 + wave2) * uWindAmp * (0.65 + 0.55 * gust) * bend;
        float swayZ = (wave1 * 0.55 - wave2 * 0.72) * uWindAmp * bend;

        instPos.x += swayX;
        instPos.z += swayZ;
        instPos.y -= abs(swayX) * 0.16;

        vec3 n = normal;
        #ifdef USE_INSTANCING
          n = mat3(instanceMatrix) * n;
        #endif
        float nLen = length(n);
        vNormalW = (nLen > 0.0001) ? (n / nLen) : vec3(0.0, 1.0, 0.0);

        vec4 mvPosition = modelViewMatrix * instPos;
        vFogDist = length(mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uSunLift;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vColor;
      varying vec3 vNormalW;
      varying float vTip;
      varying float vFogDist;

      void main() {
        float nLen = length(vNormalW);
        vec3 n = (nLen > 0.0001) ? (vNormalW / nLen) : vec3(0.0, 1.0, 0.0);
        float ndl = abs(dot(n, uSunDir));
        // Soft sunlit cel-shaded meadow illumination + translucent sunlit blade tips
        float light = 0.68 + 0.34 * smoothstep(0.12, 0.85, ndl) + vTip * uSunLift;
        vec3 col = vColor * light;
        col += vec3(0.14, 0.16, 0.04) * vTip * vTip * 0.45;
        float fogT = smoothstep(uFogNear, uFogFar, vFogDist) * 0.48;
        col = mix(col, uFogColor, clamp(fogT, 0.0, 0.58));
        gl_FragColor = vec4(min(col, vec3(1.25)), 1.0);
      }
    `,
  });
}

function createCrystalPondWaterMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallowCol: { value: new THREE.Color(0x6af2e4) },
      uMidCol: { value: new THREE.Color(0x28b8e2) },
      uDeepCol: { value: new THREE.Color(0x167bb8) },
      uSkyCol: { value: new THREE.Color(0xbef0ff) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        float r = length(p.xz);
        p.y += sin(p.x * 0.48 + uTime * 1.9) * 0.025 + cos(p.z * 0.52 - uTime * 1.6) * 0.025;
        p.y += sin(r * 0.9 - uTime * 2.3) * 0.014;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowCol;
      uniform vec3 uMidCol;
      uniform vec3 uDeepCol;
      uniform vec3 uSkyCol;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Concentric breeze ripples & sunlit crystal caustic sparkles
        float rip1 = sin(p.x * 16.0 + p.y * 11.0 + uTime * 2.1) * 0.5 + 0.5;
        float rip2 = cos(p.x * 13.0 - p.y * 18.0 - uTime * 1.7) * 0.5 + 0.5;
        float rip3 = sin(r * 24.0 - uTime * 2.6) * 0.5 + 0.5;
        float caustic = rip1 * rip2;
        float sparkle = caustic * caustic * caustic;

        vec3 col = mix(uDeepCol, uMidCol, smoothstep(0.08, 0.72, r));
        col = mix(col, uShallowCol, smoothstep(0.60, 0.95, r));
        col = mix(col, uSkyCol, 0.24 + 0.14 * rip3);

        // Sparkling summer sunlight glints on clear pond water
        col += vec3(0.95, 1.0, 0.98) * sparkle * 0.78;

        // Delicate pale shore foam ring
        float shoreRing = smoothstep(0.84, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));
        col += vec3(0.88, 0.98, 1.0) * shoreRing * (0.42 + 0.25 * rip1);

        float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
        float alpha = (0.76 + 0.16 * (1.0 - r)) * edgeFade;
        gl_FragColor = vec4(min(col, vec3(1.38)), clamp(alpha, 0.0, 0.90));
      }
    `,
  });
}

function createGhibliSummerSkyMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenithCol: { value: new THREE.Color(0x1c84e8) },
      uMidCol: { value: new THREE.Color(0x5ac6ff) },
      uHorizCol: { value: new THREE.Color(0xd2f5ff) },
      uCloudLit: { value: new THREE.Color(0xfffdf5) },
      uCloudShade: { value: new THREE.Color(0xbce0f7) },
      uSunDir: { value: new THREE.Vector3(0.46, 0.58, -0.67).normalize() },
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
      uniform vec3 uZenithCol;
      uniform vec3 uMidCol;
      uniform vec3 uHorizCol;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        // Radiant Studio Ghibli summer sky gradient: cerulean zenith -> azure -> pastel aqua horizon
        float lowT = smoothstep(-0.22, 0.05, h);
        float midT = smoothstep(0.02, 0.34, h);
        float topT = smoothstep(0.24, 0.86, h);
        vec3 col = mix(uHorizCol * 0.82, uHorizCol, lowT);
        col = mix(col, uMidCol, midT);
        col = mix(col, uZenithCol, topT);

        // Soft warm sunlit summer horizon glow
        float horizMist = 1.0 - smoothstep(0.0, 0.24, abs(h - 0.02));
        col += vec3(0.16, 0.22, 0.18) * horizMist * horizMist * 0.45;

        // Warm golden summer sun disc + crisp atmospheric halo (pure multiplication)
        float sunDot = max(0.0, dot(d, uSunDir));
        float s2 = sunDot * sunDot;
        float s4 = s2 * s2;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float sunDisc = smoothstep(0.9970, 0.9990, sunDot);
        col += vec3(1.0, 0.95, 0.78) * s4 * 0.14;
        col += vec3(1.0, 0.97, 0.84) * s16 * 0.32;
        col += vec3(1.0, 0.99, 0.92) * sunDisc * 1.12;

        // Fluffy Studio Ghibli cumulus cloud banks painted around the sky ring
        if (h > 0.015 && h < 0.72) {
          float az = atan(d.x, d.z) + uTime * 0.008;

          // Towering billowing cumulus horizon towers (layered sine domes)
          float bankBase = 0.055;
          float puff1 = 0.115 + 0.052 * sin(az * 4.0 + 0.4) + 0.036 * sin(az * 9.0 - 0.9)
                      + 0.022 * cos(az * 15.0 + 1.3) + 0.012 * sin(az * 24.0 - 0.5);
          float puff2 = 0.165 + 0.068 * cos(az * 3.0 - 1.2) + 0.044 * sin(az * 7.0 + 1.8)
                      + 0.024 * cos(az * 13.0 - 0.6) + 0.014 * sin(az * 21.0 + 0.9);

          // Main cumulus cloud silhouette mask
          float cloudMask1 = smoothstep(bankBase - 0.02, bankBase + 0.03, h) * (1.0 - smoothstep(puff1 - 0.035, puff1 + 0.02, h));
          float cloudMask2 = smoothstep(bankBase + 0.01, bankBase + 0.06, h) * (1.0 - smoothstep(puff2 - 0.04, puff2 + 0.025, h));
          float bankMask = clamp(max(cloudMask1, cloudMask2 * 0.92), 0.0, 1.0);

          // Painterly sunlit top & pastel powder-blue cloud belly shading
          float billowDetail = sin(az * 18.0 + h * 42.0) * 0.5 + 0.5;
          float topLit = smoothstep(bankBase, puff2, h) * 0.78 + billowDetail * 0.22;
          float sunRim = s4 * 0.28;
          vec3 cloudCol = mix(uCloudShade, uCloudLit, clamp(topLit + sunRim, 0.0, 1.0));
          cloudCol += vec3(0.08, 0.06, 0.02) * sunRim;

          col = mix(col, cloudCol, bankMask * 0.92);

          // High drifting wispy fair-weather summer clouds overhead
          vec2 skyP = d.xz / (h + 0.32);
          float w1 = sin(skyP.x * 2.2 + uTime * 0.045 + sin(skyP.y * 1.9) * 1.1) * 0.5 + 0.5;
          float w2 = cos(skyP.y * 2.8 - uTime * 0.035 + sin(skyP.x * 2.4) * 0.9) * 0.5 + 0.5;
          float wisp = w1 * w2;
          float wispMask = smoothstep(0.48, 0.82, wisp) * smoothstep(0.18, 0.36, h) * (1.0 - smoothstep(0.56, 0.72, h));
          col = mix(col, uCloudLit, wispMask * 0.42);
        }

        col = min(col, vec3(1.42));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/* ===== ANALYTICAL MEADOW TERRAIN, PATHWAYS, 2 LAKES & MULTI-ZONE LANDMARK LAYOUT ===== */

const TREE_CX = 0;
const TREE_CZ = -44;
const BLOSSOM_OAK_CX = -220;
const BLOSSOM_OAK_CZ = -290;
const ANCIENT_WILLOW_CX = 270;
const ANCIENT_WILLOW_CZ = -220;

const WINDMILL_CX = 62;
const WINDMILL_CZ = -28;
const WINDMILLS = [
  { x: 62, z: -28, yaw: -0.62, scale: 1.00, speed: 0.42, phase: 0.0, plateauH: 8.75, inner: true },
  { x: -280, z: 140, yaw: 0.85, scale: 1.09, speed: 0.36, phase: 1.4, plateauH: 26.5, inner: false },
  { x: 310, z: 210, yaw: -1.15, scale: 1.16, speed: 0.33, phase: 2.7, plateauH: 29.0, inner: false },
  { x: -140, z: -420, yaw: 0.28, scale: 1.22, speed: 0.38, phase: 4.1, plateauH: 38.0, inner: false },
];

const POND_CX = -46;
const POND_CZ = -16;
const POND_WATER_Y = 0.0;

const LAKE2_CX = 236;
const LAKE2_CZ = -248;
const LAKE2_WATER_Y = 7.5;

const STONE_CIRCLE_CX = -310;
const STONE_CIRCLE_CZ = -80;
const STONE_CIRCLE_RAD = 21.5;

// Highland Lake Wooden Pier extending from western shore (+188, -230) out over turquoise water (+211, -239)
const PIER_X0 = 188;
const PIER_Z0 = -230;
const PIER_X1 = 211;
const PIER_Z1 = -239;
const PIER_LEN = Math.hypot(PIER_X1 - PIER_X0, PIER_Z1 - PIER_Z0);
const PIER_DX = (PIER_X1 - PIER_X0) / PIER_LEN;
const PIER_DZ = (PIER_Z1 - PIER_Z0) / PIER_LEN;
const PIER_YAW = Math.atan2(PIER_DX, PIER_DZ);
const PIER_DECK_Y = LAKE2_WATER_Y + 0.58;

// 3 Meandering Outer White-Pebble Countryside Trails connecting all monumental wonders
const COUNTRYSIDE_TRAILS = [
  // Trail 1: Northwest Heritage Trail (Great Tree -> Standing-Stone Circle -> Blossom-Oak -> North Windmill)
  {
    minX: -325, maxX: 25, minZ: -435, maxZ: -38,
    segs: [
      [0, -54, -52, -92, 6.5],
      [-52, -92, -130, -96, -7.0],
      [-130, -96, -218, -86, 6.0],
      [-218, -86, -286, -80, -4.5],
      [-218, -86, -228, -172, 8.0],
      [-228, -172, -222, -264, -7.5],
      [-206, -308, -176, -366, 7.0],
      [-176, -366, -146, -408, -5.0],
    ],
  },
  // Trail 2: Northeast Highland Lake Trail (East Windmill -> Highland Lake Pier -> Lakeside Ancient Willow)
  {
    minX: 48, maxX: 288, minZ: -260, maxZ: -18,
    segs: [
      [68, -34, 118, -76, -7.0],
      [118, -76, 156, -138, 8.5],
      [156, -138, 182, -198, -6.5],
      [182, -198, 188, -230, 3.5],
      [188, -230, 222, -194, -5.5],
      [222, -194, 262, -212, 4.5],
    ],
  },
  // Trail 3: Southern Pastoral Windmill Trails (Spawn/Return -> SW Windmill & SE Windmill)
  {
    minX: -295, maxX: 325, minZ: 30, maxZ: 225,
    segs: [
      [-10, 44, -84, 68, 7.5],
      [-84, 68, -162, 98, -8.0],
      [-162, 98, -234, 124, 6.5],
      [-234, 124, -270, 138, -3.5],
      [10, 44, 88, 78, -7.5],
      [88, 78, 170, 128, 8.5],
      [170, 128, 246, 176, -6.5],
      [246, 176, 300, 206, 4.0],
    ],
  },
];

// Distance to meandering warm pale-pebble footpath from Return Portal (0,52) -> Spawn (0,38) -> Great Tree (0,-44)
function mainPathCenterX(lz) {
  // Smooth gentle S-curve staying centered at Return Portal (52), Spawn (38), and Great Tree (-44)
  const t = clamp((lz - TREE_CZ) / (52 - TREE_CZ), 0, 1);
  const env = Math.sin(t * Math.PI);
  return Math.sin((lz - 12) * 0.072) * 6.2 * env;
}

function distToCurvedSeg(lx, lz, x0, z0, x1, z1, bow) {
  const vx = x1 - x0;
  const vz = z1 - z0;
  const len2 = vx * vx + vz * vz;
  if (len2 < 1e-4) return Math.hypot(lx - x0, lz - z0);
  const u = clamp(((lx - x0) * vx + (lz - z0) * vz) / len2, 0, 1);
  const invLen = 1.0 / Math.sqrt(len2);
  const nx = -vz * invLen;
  const nz = vx * invLen;
  const offset = Math.sin(u * Math.PI) * bow;
  const cx = x0 + vx * u + nx * offset;
  const cz = z0 + vz * u + nz * offset;
  return Math.hypot(lx - cx, lz - cz);
}

function distToMeadowPath(lx, lz) {
  let minD = 999;
  // Main path from z = -34 to z = +54
  if (lz >= -36 && lz <= 56 && Math.abs(lx) < 30) {
    const px = mainPathCenterX(lz);
    minD = Math.min(minD, Math.abs(lx - px));
  }
  // Circular shrine plaza ring around Great Tree (0, -44)
  const dTree = Math.hypot(lx - TREE_CX, lz - TREE_CZ);
  if (dTree < 14.5) {
    minD = Math.min(minD, Math.max(0, dTree - 10.6));
  }
  // Gentle branch path curving west from (2, 4) toward Crystal Pond shore (-29, -12)
  if (lx > -42 && lx < 16 && lz > -24 && lz < 16) {
    const x0 = 2, z0 = 4, x1 = -28, z1 = -11;
    const vx = x1 - x0, vz = z1 - z0;
    const len2 = vx * vx + vz * vz;
    const u = clamp(((lx - x0) * vx + (lz - z0) * vz) / len2, 0, 1);
    const cx = x0 + vx * u;
    const cz = z0 + vz * u + Math.sin(u * Math.PI) * 3.8;
    minD = Math.min(minD, Math.hypot(lx - cx, lz - cz));
  }
  // Gentle branch path curving east from (3, -6) toward Windmill hilltop (+54, -26)
  if (lx > -8 && lx < 68 && lz > -38 && lz < 10) {
    const x0 = 3, z0 = -6, x1 = 54, z1 = -25;
    const vx = x1 - x0, vz = z1 - z0;
    const len2 = vx * vx + vz * vz;
    const u = clamp(((lx - x0) * vx + (lz - z0) * vz) / len2, 0, 1);
    const cx = x0 + vx * u;
    const cz = z0 + vz * u - Math.sin(u * Math.PI) * 4.5;
    minD = Math.min(minD, Math.hypot(lx - cx, lz - cz));
  }
  // 3 Meandering Outer White-Pebble Countryside Trails
  for (let ti = 0; ti < COUNTRYSIDE_TRAILS.length; ti++) {
    const tr = COUNTRYSIDE_TRAILS[ti];
    if (lx < tr.minX || lx > tr.maxX || lz < tr.minZ || lz > tr.maxZ) continue;
    const segs = tr.segs;
    for (let si = 0; si < segs.length; si++) {
      const s = segs[si];
      const d = distToCurvedSeg(lx, lz, s[0], s[1], s[2], s[3], s[4]);
      if (d < minD) minD = d;
    }
  }
  // Ceremonial clearing rings around Blossom-Oak & Celtic Standing-Stone Circle
  const dBlossom = Math.hypot(lx - BLOSSOM_OAK_CX, lz - BLOSSOM_OAK_CZ);
  if (dBlossom < 18.0) {
    minD = Math.min(minD, Math.max(0, dBlossom - 13.5));
  }
  const dStoneRing = Math.hypot(lx - STONE_CIRCLE_CX, lz - STONE_CIRCLE_CZ);
  if (dStoneRing < 24.5) {
    minD = Math.min(minD, Math.abs(dStoneRing - 16.0));
  }
  return minD;
}

// Flat stepping stones curving cleanly across the southern crystal pond shallows
const POND_STEPPING_STONES = [
  [-56.5, -6.2, 1.35],
  [-53.2, -7.8, 1.28],
  [-49.8, -8.8, 1.40],
  [-46.2, -9.1, 1.32],
  [-42.6, -8.5, 1.36],
  [-39.2, -7.2, 1.30],
  [-36.0, -5.6, 1.25],
];

function pondSteppingStoneH(lx, lz) {
  for (let i = 0; i < POND_STEPPING_STONES.length; i++) {
    const [sx, sz, sr] = POND_STEPPING_STONES[i];
    const d = Math.hypot(lx - sx, lz - sz);
    if (d <= sr) return POND_WATER_Y + 0.16;
  }
  return null;
}

function lakePierFloorH(lx, lz) {
  const rx = lx - PIER_X0;
  const rz = lz - PIER_Z0;
  const along = rx * PIER_DX + rz * PIER_DZ;
  if (along < -2.2 || along > PIER_LEN + 2.4) return null;
  const perp = Math.abs(-rx * PIER_DZ + rz * PIER_DX);
  // Wider gazebo landing platform at pier head (along >= PIER_LEN - 4.0)
  const halfW = along > PIER_LEN - 4.2 ? 3.5 : 2.25;
  if (perp > halfW) return null;
  if (along < 0) {
    const rampT = 1.0 - smoothstep(-2.2, 0.0, along);
    return lerp(PIER_DECK_Y, localTerrainH(lx, lz), rampT);
  }
  return PIER_DECK_Y;
}

function highlandLakeRadAt(ang) {
  return 44.0 + 5.5 * Math.sin(ang * 2.0 + 0.4) + 3.2 * Math.cos(ang * 3.0 - 0.9);
}

function localTerrainH(lx, lz) {
  const r = Math.hypot(lx, lz);

  // Soft Studio-Ghibli rolling hills (inner r <= 145m preserved intact!)
  const hill1 = Math.sin(lx * 0.032 + lz * 0.021 + 0.4) * 2.45 + Math.cos(lx * 0.022 - lz * 0.034) * 2.10;
  const hill2 = Math.sin(lx * 0.068 - lz * 0.052 + 1.1) * 0.85 + Math.cos(lx * 0.055 + lz * 0.072) * 0.68;
  const outerUndulate = smoothstep(55, 148, r) * (
    5.8 + 3.4 * Math.sin(lx * 0.026 - lz * 0.022 + 0.6) + 2.6 * Math.cos(Math.atan2(lz, lx) * 4.0 - 0.5)
  );
  const rimGentle = smoothstep(138, 178, r) * (1.0 - smoothstep(180, 260, r)) * (
    4.2 + 2.2 * Math.sin(Math.atan2(lz, lx) * 5.0 + 0.8)
  );

  let hInner = 2.6 + hill1 + hill2 + outerUndulate + rimGentle;

  // Sweeping Studio-Ghibli outer rolling emerald hills (+1..+46m) & gentle clover valleys (r = 145..760m)
  const outerBlend = smoothstep(142, 240, r);
  let h = hInner;
  if (outerBlend > 0.0001) {
    const grandHills =
      Math.sin(lx * 0.0095 + lz * 0.0072 + 0.35) * 9.5 +
      Math.cos(lx * 0.0078 - lz * 0.0105 - 0.40) * 8.2 +
      Math.sin(lx * 0.0175 - lz * 0.0145 + 1.20) * 4.2 +
      Math.cos(lx * 0.0155 + lz * 0.0190 + 0.70) * 3.1;
    const rimSweep = smoothstep(520, 745, r) * (
      8.5 + 5.2 * Math.sin(Math.atan2(lz, lx) * 6.0 + 0.7) + 2.8 * Math.cos(Math.atan2(lz, lx) * 9.0 - 0.4)
    );
    const outerElev = 19.2 + grandHills * 0.60 + hill1 * 0.52 + hill2 * 0.40 + rimSweep;
    h = lerp(hInner, Math.max(1.2, outerElev), outerBlend);
  }

  // --- INNER MEADOW LANDMARKS (preserved verbatim!) ---
  // Gentle verdant knoll crowning the Hero Great Windrise Sacred Oak Tree at (0, -44)
  const dTree = Math.hypot(lx - TREE_CX, lz - TREE_CZ);
  if (dTree < 35.0) {
    const treeKnoll = 1.0 - smoothstep(10.5, 34.0, dTree);
    const treeFlat = 1.0 - smoothstep(8.2, 14.5, dTree);
    h = lerp(h, 4.45 + 0.25 * Math.cos(dTree * 0.18), treeKnoll * 0.85);
    h = lerp(h, 4.55, treeFlat * 0.92);
  }

  // Sunlit Eastern Hilltop for the Turning White-and-Timber Windmill at (+62, -28)
  const dMill = Math.hypot(lx - WINDMILL_CX, lz - WINDMILL_CZ);
  if (dMill < 39.0) {
    const millSlope = 1.0 - smoothstep(10.0, 38.0, dMill);
    const millPlateau = 1.0 - smoothstep(7.8, 13.8, dMill);
    h = lerp(h, 8.65, millSlope * 0.88);
    h = lerp(h, 8.75, millPlateau * 0.96);
  }

  // Picturesque Western Hollow for the Sparkling Crystal-Blue Meadow Pond at (-46, -16)
  const pdx = lx - POND_CX;
  const pdz = lz - POND_CZ;
  if (Math.abs(pdx) < 42 && Math.abs(pdz) < 38) {
    const pAng = Math.atan2(pdz, pdx);
    const pondRad = 18.0 + 2.2 * Math.sin(pAng * 2.0 + 0.5) + 1.1 * Math.cos(pAng * 3.0 - 0.6);
    const pondDist = Math.hypot(pdx / 1.16, pdz / 0.90);
    const pondBowl = 1.0 - smoothstep(pondRad - 4.5, pondRad + 11.0, pondDist);
    const pondDepth = -1.18 + smoothstep(0, pondRad, pondDist) * 1.18;
    h = lerp(h, pondDepth, pondBowl);
  }

  // Smooth Return Portal Plaza at (0, +52) & Spawn Meadow Knoll at (0, +38)
  const dRet = Math.hypot(lx, lz - 52);
  if (dRet < 18.5) {
    const retMask = 1.0 - smoothstep(8.8, 17.5, dRet);
    h = lerp(h, 2.35, retMask);
  }
  const dSpawn = Math.hypot(lx, lz - 38);
  if (dSpawn < 19.0) {
    const spawnMask = 1.0 - smoothstep(8.0, 18.0, dSpawn);
    h = lerp(h, 2.05, spawnMask * 0.88);
  }

  // Gentle smooth sweep along the main footpath from Spawn (0,38) -> Great Tree (0,-44)
  if (lz > -36 && lz < 54 && Math.abs(lx) < 22) {
    const px = mainPathCenterX(lz);
    const pathMask = (1.0 - smoothstep(3.2, 11.5, Math.abs(lx - px))) *
      smoothstep(-36, -26, lz) * (1.0 - smoothstep(46, 54, lz));
    const pathT = clamp((38 - lz) / 82, 0, 1);
    const pathTarget = lerp(2.05, 4.45, smoothstep(0, 1, pathT)) - Math.sin(pathT * Math.PI) * 0.65;
    h = lerp(h, pathTarget, pathMask * 0.62);
  }

  // --- OUTER MEADOW WONDERS (r = 150..650m) ---
  // 1. Grand Sunlit Hilltop for the 46m Windrise Blossom-Oak at (-220, -290)
  const dBlossom = Math.hypot(lx - BLOSSOM_OAK_CX, lz - BLOSSOM_OAK_CZ);
  if (dBlossom < 92.0) {
    const bSlope = 1.0 - smoothstep(18.0, 90.0, dBlossom);
    const bFlat = 1.0 - smoothstep(10.5, 19.5, dBlossom);
    h = lerp(h, 34.2 + 0.4 * Math.cos(dBlossom * 0.12), bSlope * 0.88);
    h = lerp(h, 34.5, bFlat * 0.95);
  }

  // 2. Large Crystal Emerald Highland Lake Hollow around (+236, -248) & Dry Willow Peninsula at (+270, -220)
  const l2dx = lx - LAKE2_CX;
  const l2dz = lz - LAKE2_CZ;
  if (Math.abs(l2dx) < 92 && Math.abs(l2dz) < 88) {
    const l2Ang = Math.atan2(l2dz, l2dx);
    const l2Rad = highlandLakeRadAt(l2Ang);
    const l2Dist = Math.hypot(l2dx / 1.08, l2dz / 0.94);
    const l2Bowl = 1.0 - smoothstep(l2Rad - 7.5, l2Rad + 28.0, l2Dist);
    const l2Depth = (LAKE2_WATER_Y - 1.75) + smoothstep(0, l2Rad, l2Dist) * 1.95;
    h = lerp(h, l2Depth, l2Bowl);

    // Gentle dry shore landing for the Wooden Lakeside Pier at (+188, -230)
    const dPierBank = Math.hypot(lx - PIER_X0, lz - PIER_Z0);
    if (dPierBank < 14.0) {
      const bankMask = 1.0 - smoothstep(4.5, 13.5, dPierBank);
      h = lerp(h, LAKE2_WATER_Y + 0.55, bankMask * 0.85);
    }
  }
  // Elevated dry emerald lakeside bluff for the 36m Lakeside Ancient Emerald Willow at (+270, -220)
  const dWillow2 = Math.hypot(lx - ANCIENT_WILLOW_CX, lz - ANCIENT_WILLOW_CZ);
  if (dWillow2 < 32.0) {
    const wSlope = 1.0 - smoothstep(11.0, 30.0, dWillow2);
    const wFlat = 1.0 - smoothstep(7.5, 13.0, dWillow2);
    h = lerp(h, LAKE2_WATER_Y + 2.35, wSlope * 0.90);
    h = lerp(h, LAKE2_WATER_Y + 2.55, wFlat * 0.96);
  }

  // 3. Three Outer Sunlit Windmill Hilltops (-280,+140), (+310,+210), (-140,-420)
  for (let i = 1; i < WINDMILLS.length; i++) {
    const wm = WINDMILLS[i];
    const dm = Math.hypot(lx - wm.x, lz - wm.z);
    if (dm < 62.0) {
      const mSlope = 1.0 - smoothstep(13.0, 58.0, dm);
      const mFlat = 1.0 - smoothstep(9.0, 16.0, dm);
      h = lerp(h, wm.plateauH - 0.15, mSlope * 0.86);
      h = lerp(h, wm.plateauH, mFlat * 0.96);
    }
  }

  // 4. Grassy Sunlit Ridge for the Celtic Meadow Standing-Stone Circle at (-310, -80)
  const dCircle = Math.hypot(lx - STONE_CIRCLE_CX, lz - STONE_CIRCLE_CZ);
  if (dCircle < 70.0) {
    const cSlope = 1.0 - smoothstep(24.0, 68.0, dCircle);
    const cFlat = 1.0 - smoothstep(18.0, 26.5, dCircle);
    h = lerp(h, 28.4, cSlope * 0.86);
    h = lerp(h, 28.5, cFlat * 0.95);
  }

  return Number.isFinite(h) ? h : 2.0;
}

/* ===== MAIN FACTORY ===== */

export function createMeadowRealm(ctx = {}) {
  const { THREE, scene, groundY, toon } = ctx;
  if (!THREE) throw new Error('createMeadowRealm requires ctx.THREE');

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

  // Strictly strip PBR props (roughness, metalness, _std, etc.) before calling toon()
  function makeToonOrStd(color, opts = {}) {
    if (typeof toon === 'function' && !opts._std) {
      const toonOpts = Object.assign({}, opts);
      delete toonOpts._std;
      delete toonOpts.roughness;
      delete toonOpts.metalness;
      delete toonOpts.envMapIntensity;
      delete toonOpts.clearcoat;
      delete toonOpts.clearcoatRoughness;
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

  const owX = MEADOW_REALM_DEF.overworldX;
  const owZ = MEADOW_REALM_DEF.overworldZ;
  const rawOwY = typeof groundY === 'function' ? groundY(owX, owZ) : 7.50;
  const owY = Number.isFinite(rawOwY) ? rawOwY : 7.50;

  const rawAppY = typeof groundY === 'function' ? groundY(owX, owZ + 19) : owY;
  const appY = Number.isFinite(rawAppY) ? rawAppY : owY;

  const cX = MEADOW_REALM_DEF.centerX;
  const cZ = MEADOW_REALM_DEF.centerZ;
  const fY = MEADOW_REALM_DEF.floorY;
  const realmRadius = MEADOW_REALM_DEF.radius;
  const hills = createMeadowHills(THREE, ctx.GLTFLoader, mulberry32);

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - owX;
    const lz = z - owZ;
    const d = Math.hypot(lx, lz);
    if (d > 12.0) return null;

    const baseTerrain = typeof groundY === 'function' ? groundY(x, z) : owY;
    const safeBase = Number.isFinite(baseTerrain) ? baseTerrain : owY;

    // Sweeping south-facing cobblestone meadow steps (zLocal = 4.2..11.4, |xLocal| <= 5.4)
    if (lz >= 4.0 && lz <= 11.6 && Math.abs(lx) <= 5.5) {
      const sideBlend = 1.0 - smoothstep(4.5, 5.5, Math.abs(lx));
      const stairT = 1.0 - smoothstep(4.4, 11.2, lz);
      const stairY = lerp(safeBase, owY + 0.80, stairT);
      return lerp(safeBase, stairY, sideBlend);
    }

    // Wide stepped cobblestone terrace (flat top owY + 0.80 within r <= 6.8, smooth apron to 11.6)
    if (d <= 6.8) return owY + 0.80;
    if (d <= 11.6) {
      const t = 1.0 - smoothstep(6.8, 11.6, d);
      return lerp(safeBase, owY + 0.80, t);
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
    let surf = hills.heightAt(lx, lz, th);

    // Keep West Crystal Pond shallows pleasantly wadeable (never dropping below -0.55m)
    if (Math.hypot(lx - POND_CX, lz - POND_CZ) < 32.0) {
      surf = Math.max(-0.55, surf);
    }

    // Keep Highland Lake shallows pleasantly wadeable (never dropping below LAKE2_WATER_Y - 0.62m)
    if (Math.hypot(lx - LAKE2_CX, lz - LAKE2_CZ) < 62.0) {
      surf = Math.max(LAKE2_WATER_Y - 0.62, surf);
    }

    // Stepping stones curving cleanly across the southern crystal pond
    const stepH = pondSteppingStoneH(lx, lz);
    if (stepH !== null && stepH > surf) {
      surf = stepH;
    }

    // Walkable Wooden Lakeside Pier extending out over the Crystal Emerald Highland Lake
    const pierH = lakePierFloorH(lx, lz);
    if (pierH !== null && pierH > surf) {
      surf = pierH;
    }

    // Wooden picnic terrace floor on southern side of Great Sacred Tree
    const tDx = lx - TREE_CX;
    const tDz = lz - (TREE_CZ + 8.6);
    if (Math.abs(tDx) <= 5.2 && Math.abs(tDz) <= 3.1) {
      const terraceH = localTerrainH(TREE_CX, TREE_CZ) + 0.34;
      if (terraceH > surf) surf = terraceH;
    }

    // Smoothly walkable Return Portal dais & north-facing steps at (0, +52)
    const rlx = lx - MEADOW_REALM_DEF.returnOffset[0];
    const rlz = MEADOW_REALM_DEF.returnOffset[1] - lz; // positive toward -Z (stair direction)
    const rDist = Math.hypot(rlx, rlz);
    if (rDist <= 10.8) {
      const daisTopH = localTerrainH(MEADOW_REALM_DEF.returnOffset[0], MEADOW_REALM_DEF.returnOffset[1]) + 0.78;
      let portalH = surf;
      if (rlz >= 3.6 && rlz <= 10.4 && Math.abs(rlx) <= 4.9) {
        const sideBlend = 1.0 - smoothstep(4.0, 4.9, Math.abs(rlx));
        const stairT = 1.0 - smoothstep(4.1, 10.1, rlz);
        portalH = lerp(surf, lerp(surf, daisTopH, stairT), sideBlend);
      } else if (rDist <= 5.8) {
        portalH = daisTopH;
      } else if (rDist <= 9.8) {
        portalH = lerp(surf, daisTopH, 1.0 - smoothstep(5.8, 9.8, rDist));
      }
      if (portalH > surf) surf = portalH;
    }

    let worldY = Number.isFinite(fY + surf) ? fY + surf : fY + 2.0;
    if (houseSys) {
      const hy = houseSys.floorAt(x, z, feetY);
      if (hy !== null && hy > worldY) worldY = hy;
    }
    return worldY;
  }

  const overworldPos = { x: owX, y: owY, z: owZ };
  const approachPos = { x: owX, y: appY, z: owZ + 19, face: Math.PI };
  const spawnX = cX + MEADOW_REALM_DEF.spawnOffset[0];
  const spawnZ = cZ + MEADOW_REALM_DEF.spawnOffset[1];
  const spawnPos = { x: spawnX, y: floorAt(spawnX, spawnZ), z: spawnZ, face: Math.PI };
  const returnX = cX + MEADOW_REALM_DEF.returnOffset[0];
  const returnZ = cZ + MEADOW_REALM_DEF.returnOffset[1];
  const returnPos = { x: returnX, y: floorAt(returnX, returnZ), z: returnZ };

  /* ===== SHARED TEXTURES & MATERIALS ===== */

  const meadowGrassTex = trackTex(makeMeadowGrassTexture(THREE));
  const dandelionTex = trackTex(makeDandelionParticleTexture(THREE));

  const ivoryMarbleMat = makeToonOrStd(0xf6f0e2, { roughness: 0.62, metalness: 0.04 });
  const warmCobbleMat = makeToonOrStd(0xd8ccb4, { roughness: 0.84, metalness: 0.02 });
  const sageEmeraldStoneMat = makeToonOrStd(0x529b6e, { roughness: 0.58, metalness: 0.08 });
  const botanicalGoldMat = makeStdMat({
    color: 0xf4cf64,
    emissive: 0x6b4c08,
    emissiveIntensity: 0.32,
    roughness: 0.24,
    metalness: 0.68,
  });
  const portalFoliageMat = makeToonOrStd(0x3ab654, { vertexColors: true, roughness: 0.72, metalness: 0.02 });
  const portalBlossomMat = makeToonOrStd(0xffffff, { vertexColors: true, roughness: 0.55, metalness: 0.02 });
  const breezeOrbMat = makeStdMat({
    color: 0x9ef6ff,
    emissive: 0x4ef082,
    emissiveIntensity: 1.25,
    roughness: 0.14,
    metalness: 0.08,
  });
  const emblemMat = makeStdMat({
    color: 0xffe478,
    emissive: 0x45e87c,
    emissiveIntensity: 0.78,
    roughness: 0.20,
    metalness: 0.55,
    vertexColors: true,
  });

  /* ===== HELPER: BUILD BOTANICAL IVORY-MARBLE ARCHWAY (24.5m OVERWORLD / 22m RETURN) ===== */

  function buildBotanicalPortalArch(isReturn) {
    const s = isReturn ? 0.90 : 1.0;
    const marbleParts = [];
    const cobbleParts = [];
    const sageParts = [];
    const goldParts = [];
    const foliageParts = [];
    const blossomParts = [];

    // 1. Deep stepped cobblestone meadow terrace (footing down to y = -4.0!)
    const footingH = 4.5;
    const footing = new THREE.CylinderGeometry(9.6 * s, 10.8 * s, footingH, 10);
    pushTransformedPart(THREE, cobbleParts, footing, { y: -4.0 + footingH * 0.5 });
    footing.dispose();

    const stepLow = new THREE.CylinderGeometry(8.9 * s, 9.5 * s, 0.36, 10);
    pushTransformedPart(THREE, cobbleParts, stepLow, { y: 0.24 });
    stepLow.dispose();

    const stepMid = new THREE.CylinderGeometry(7.9 * s, 8.4 * s, 0.32, 10);
    pushTransformedPart(THREE, marbleParts, stepMid, { y: 0.50 });
    stepMid.dispose();

    const terraceTop = new THREE.CylinderGeometry(7.1 * s, 7.4 * s, 0.28, 12);
    pushTransformedPart(THREE, cobbleParts, terraceTop, { y: 0.68 });
    terraceTop.dispose();

    // Decorative sage-emerald inlay ring on terrace top
    const inlayRing = new THREE.TorusGeometry(5.6 * s, 0.14 * s, 6, 32);
    pushTransformedPart(THREE, sageParts, inlayRing, { y: 0.80, rx: Math.PI * 0.5 });
    inlayRing.dispose();

    // Sweeping south-facing cobblestone steps (z = +4.4..+11.1)
    for (let st = 0; st < 5; st++) {
      const zStep = (5.0 + st * 1.38) * s;
      const wStep = (9.6 + st * 0.46) * s;
      const hStep = Math.max(0.24, 0.78 - st * 0.14);
      const stepBox = new THREE.BoxGeometry(wStep, hStep + 2.4, 1.55 * s);
      pushTransformedPart(THREE, st % 2 === 0 ? cobbleParts : marbleParts, stepBox, {
        y: hStep - (hStep + 2.4) * 0.5,
        z: zStep,
      });
      stepBox.dispose();
    }

    // 2. Twin Soaring Fluted Cream-Marble Main Columns (x = +-6.75*s, y = 0.8..15.2*s)
    const mainColX = 6.75 * s;
    const colTopY = 14.8 * s;
    const colH = colTopY - 0.8;
    const fluteCount = 8;

    for (let side = -1; side <= 1; side += 2) {
      const cx = side * mainColX;

      // Stepped octagonal pedestal plinth
      const plinthBase = new THREE.CylinderGeometry(1.75 * s, 2.05 * s, 1.65 * s, 8);
      pushTransformedPart(THREE, marbleParts, plinthBase, { x: cx, y: 0.8 + 0.82 * s });
      plinthBase.dispose();

      const plinthTrim = new THREE.CylinderGeometry(1.58 * s, 1.78 * s, 0.42 * s, 8);
      pushTransformedPart(THREE, sageParts, plinthTrim, { x: cx, y: 0.8 + 1.82 * s });
      plinthTrim.dispose();

      // Core column shaft
      const shaft = new THREE.CylinderGeometry(1.02 * s, 1.24 * s, colH - 1.6 * s, 12);
      pushTransformedPart(THREE, marbleParts, shaft, { x: cx, y: 0.8 + 1.6 * s + (colH - 1.6 * s) * 0.5 });
      shaft.dispose();

      // Fluted marble ribs around each column
      const fluteGeo = new THREE.CylinderGeometry(0.16 * s, 0.20 * s, colH - 2.2 * s, 6);
      for (let f = 0; f < fluteCount; f++) {
        const fa = (f / fluteCount) * Math.PI * 2;
        const fr = 1.08 * s;
        pushTransformedPart(THREE, marbleParts, fluteGeo, {
          x: cx + Math.cos(fa) * fr,
          y: 0.8 + 1.9 * s + (colH - 2.2 * s) * 0.5,
          z: Math.sin(fa) * fr,
        });
      }
      fluteGeo.dispose();

      // Mid-shaft golden wind-band & sage-emerald collar
      const midBand = new THREE.TorusGeometry(1.18 * s, 0.12 * s, 6, 18);
      pushTransformedPart(THREE, goldParts, midBand, { x: cx, y: 7.4 * s, rx: Math.PI * 0.5 });
      midBand.dispose();

      // Sculpted Botanical Corinthian-style Capital
      const capBell = new THREE.CylinderGeometry(1.78 * s, 1.06 * s, 1.45 * s, 8);
      pushTransformedPart(THREE, marbleParts, capBell, { x: cx, y: colTopY + 0.35 * s });
      capBell.dispose();

      const capCrown = new THREE.BoxGeometry(3.4 * s, 0.52 * s, 3.2 * s);
      pushTransformedPart(THREE, sageParts, capCrown, { x: cx, y: colTopY + 1.25 * s });
      capCrown.dispose();

      const capGold = new THREE.BoxGeometry(3.6 * s, 0.22 * s, 3.4 * s);
      pushTransformedPart(THREE, goldParts, capGold, { x: cx, y: colTopY + 1.56 * s });
      capGold.dispose();

      // Flanking Outer Marble Buttress-Wing Colonnette (x = +-9.55*s, gives ~20.4m total width!)
      const wingX = side * 9.55 * s;
      const wingBase = new THREE.CylinderGeometry(1.05 * s, 1.32 * s, 1.3 * s, 8);
      pushTransformedPart(THREE, marbleParts, wingBase, { x: wingX, y: 0.8 + 0.55 * s, z: -0.4 * s });
      wingBase.dispose();

      const wingShaft = new THREE.CylinderGeometry(0.62 * s, 0.78 * s, 8.8 * s, 10);
      pushTransformedPart(THREE, marbleParts, wingShaft, { x: wingX, y: 0.8 + 5.3 * s, z: -0.4 * s });
      wingShaft.dispose();

      const wingCap = new THREE.CylinderGeometry(1.05 * s, 0.64 * s, 0.9 * s, 8);
      pushTransformedPart(THREE, sageParts, wingCap, { x: wingX, y: 0.8 + 10.0 * s, z: -0.4 * s });
      wingCap.dispose();

      // Leafy marble finial atop outer wing pillar
      const wingFinial = new THREE.ConeGeometry(0.68 * s, 2.2 * s, 6);
      pushTransformedPart(THREE, goldParts, wingFinial, { x: wingX, y: 0.8 + 11.55 * s, z: -0.4 * s });
      wingFinial.dispose();

      // Sweeping flying-buttress arch strut joining outer wing to main column
      const strut = new THREE.BoxGeometry(2.85 * s, 0.72 * s, 0.86 * s);
      pushTransformedPart(THREE, marbleParts, strut, {
        x: side * 8.15 * s,
        y: 10.6 * s,
        z: -0.35 * s,
        rz: side * -0.44,
      });
      strut.dispose();

      const goldScroll = new THREE.TorusGeometry(0.92 * s, 0.11 * s, 6, 16, Math.PI * 1.25);
      pushTransformedPart(THREE, goldParts, goldScroll, {
        x: side * 8.35 * s,
        y: 8.8 * s,
        z: 0.15 * s,
        rz: side > 0 ? 0.35 : Math.PI - 0.35,
      });
      goldScroll.dispose();

      // Intertwined Helical Flowering Ivy Vines spiralling up each main column
      const vineSegGeo = new THREE.CylinderGeometry(0.11 * s, 0.12 * s, 0.85 * s, 5);
      const leafPuffGeo = new THREE.DodecahedronGeometry(0.38 * s, 0);
      const bloomGeo = new THREE.OctahedronGeometry(0.22 * s, 0);
      const bloomPalette = [0xffe761, 0xffffff, 0x8ae6ff, 0xffa8d2];
      const leafPalette = [0x39b84e, 0x56d858, 0x2d9644];
      const vineSteps = 22;
      for (let v = 0; v < vineSteps; v++) {
        const vt = v / (vineSteps - 1);
        const vy = 1.6 * s + vt * (colTopY - 1.2 * s);
        const vang = vt * Math.PI * 4.4 + (side > 0 ? 0 : Math.PI);
        const vr = 1.24 * s;
        const vx = cx + Math.cos(vang) * vr;
        const vz = Math.sin(vang) * vr;

        pushTransformedPart(THREE, foliageParts, vineSegGeo, {
          x: vx,
          y: vy,
          z: vz,
          rx: Math.cos(vang) * 0.45,
          rz: -Math.sin(vang) * 0.45,
          color: 0x2a863a,
        });
        if (v % 2 === 0) {
          pushTransformedPart(THREE, foliageParts, leafPuffGeo, {
            x: vx + Math.cos(vang) * 0.22 * s,
            y: vy + 0.08 * s,
            z: vz + Math.sin(vang) * 0.22 * s,
            sx: 1.15,
            sy: 0.72,
            sz: 1.15,
            ry: vang,
            color: leafPalette[v % leafPalette.length],
          });
        }
        if (v % 3 === 1) {
          pushTransformedPart(THREE, blossomParts, bloomGeo, {
            x: vx + Math.cos(vang) * 0.42 * s,
            y: vy + 0.12 * s,
            z: vz + Math.sin(vang) * 0.42 * s,
            color: bloomPalette[(v + (side > 0 ? 0 : 2)) % bloomPalette.length],
          });
        }
      }
      vineSegGeo.dispose();
      leafPuffGeo.dispose();
      bloomGeo.dispose();
    }

    // 3. Sweeping Sunlit Floral-Emerald Crown Arch (y = 14.8*s -> apex 20.8*s)
    const archSegs = 18;
    const archBlock = new THREE.BoxGeometry(1.52 * s, 1.55 * s, 2.15 * s);
    const archSageRib = new THREE.BoxGeometry(1.56 * s, 0.42 * s, 2.42 * s);
    const archGoldRib = new THREE.BoxGeometry(1.58 * s, 0.18 * s, 2.55 * s);
    const archLeaf = new THREE.DodecahedronGeometry(0.56 * s, 0);
    const archFlower = new THREE.OctahedronGeometry(0.28 * s, 0);
    const archBloomCols = [0xffe966, 0xffffff, 0x8ce8ff, 0xffaad4, 0xd4ff7a];

    for (let i = 0; i <= archSegs; i++) {
      const u = i / archSegs; // 0..1
      const ang = Math.PI * (1 - u); // PI -> 0
      const ax = Math.cos(ang) * mainColX;
      const ay = (14.4 + Math.sin(ang) * 5.75) * s;
      const tangent = Math.atan2(Math.cos(ang) * 5.75, -Math.sin(ang) * mainColX);

      pushTransformedPart(THREE, marbleParts, archBlock, {
        x: ax,
        y: ay,
        rz: tangent,
      });
      pushTransformedPart(THREE, sageParts, archSageRib, {
        x: ax,
        y: ay + 0.85 * s,
        rz: tangent,
      });
      pushTransformedPart(THREE, goldParts, archGoldRib, {
        x: ax,
        y: ay - 0.78 * s,
        rz: tangent,
      });

      // Lush flowering ivy garland draped across the arch extrados (strictly clear of banner zone!)
      if (i % 2 === 0) {
        const outY = ay + 1.15 * s;
        pushTransformedPart(THREE, foliageParts, archLeaf, {
          x: ax,
          y: outY,
          z: 0.72 * s,
          sx: 1.25,
          sy: 0.82,
          sz: 0.95,
          ry: i * 0.6,
          color: i % 4 === 0 ? 0x52d658 : 0x36ad4c,
        });
        pushTransformedPart(THREE, foliageParts, archLeaf, {
          x: ax,
          y: outY,
          z: -0.72 * s,
          sx: 1.25,
          sy: 0.82,
          sz: 0.95,
          ry: i * 0.6 + 1.1,
          color: 0x3eb852,
        });
        pushTransformedPart(THREE, blossomParts, archFlower, {
          x: ax,
          y: outY + 0.28 * s,
          z: 1.05 * s,
          color: archBloomCols[i % archBloomCols.length],
        });
      }
    }
    archBlock.dispose();
    archSageRib.dispose();
    archGoldRib.dispose();
    archLeaf.dispose();
    archFlower.dispose();

    // Sculpted Crown Keystone Pedestal holding the Rotating Wind-Bloom Emblem
    const keystone = new THREE.CylinderGeometry(1.35 * s, 1.75 * s, 1.35 * s, 8);
    pushTransformedPart(THREE, marbleParts, keystone, { y: 20.55 * s });
    keystone.dispose();
    const keyTrim = new THREE.CylinderGeometry(1.52 * s, 1.52 * s, 0.26 * s, 8);
    pushTransformedPart(THREE, goldParts, keyTrim, { y: 21.18 * s });
    keyTrim.dispose();

    // 4. Flanking Flower Pedestals (4 carved ivory-marble pedestals holding glowing breeze-orbs)
    const pedCoords = [
      [-8.7 * s, 4.4 * s],
      [8.7 * s, 4.4 * s],
      [-9.5 * s, -2.2 * s],
      [9.5 * s, -2.2 * s],
    ];
    const pedFoot = new THREE.CylinderGeometry(0.95 * s, 1.18 * s, 2.2, 8);
    const pedShaft = new THREE.CylinderGeometry(0.55 * s, 0.72 * s, 2.15 * s, 8);
    const pedBowl = new THREE.CylinderGeometry(1.08 * s, 0.56 * s, 0.58 * s, 8);
    const pedLeaf = new THREE.DodecahedronGeometry(0.42 * s, 0);
    const pedFlower = new THREE.OctahedronGeometry(0.20 * s, 0);
    const orbAnchors = [];

    for (let i = 0; i < pedCoords.length; i++) {
      const [px, pz] = pedCoords[i];
      pushTransformedPart(THREE, cobbleParts, pedFoot, { x: px, y: -0.6, z: pz });
      pushTransformedPart(THREE, marbleParts, pedShaft, { x: px, y: 1.55 * s, z: pz });
      pushTransformedPart(THREE, sageParts, pedBowl, { x: px, y: 2.75 * s, z: pz });
      for (let k = 0; k < 5; k++) {
        const ka = (k / 5) * Math.PI * 2 + i * 0.5;
        pushTransformedPart(THREE, foliageParts, pedLeaf, {
          x: px + Math.cos(ka) * 0.72 * s,
          y: 2.95 * s,
          z: pz + Math.sin(ka) * 0.72 * s,
          sx: 1.0,
          sy: 0.65,
          sz: 1.0,
          color: k % 2 === 0 ? 0x4cc956 : 0x34a648,
        });
        pushTransformedPart(THREE, blossomParts, pedFlower, {
          x: px + Math.cos(ka + 0.35) * 0.85 * s,
          y: 3.16 * s,
          z: pz + Math.sin(ka + 0.35) * 0.85 * s,
          color: archBloomCols[(i + k) % archBloomCols.length],
        });
      }
      orbAnchors.push([px, 4.05 * s, pz]);
    }
    pedFoot.dispose();
    pedShaft.dispose();
    pedBowl.dispose();
    pedLeaf.dispose();
    pedFlower.dispose();

    // 5. Clover & Daisy Tufts dusting the cobblestone terrace rim & stair cheeks
    const cloverGeo = new THREE.DodecahedronGeometry(0.32 * s, 0);
    const daisyGeo = new THREE.OctahedronGeometry(0.16 * s, 0);
    const rngTerr = mulberry32(isReturn ? 91823 : 44501);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      // Leave the south staircase entry lane clear
      if (Math.sin(a) > 0.45 && Math.abs(Math.cos(a)) < 0.58) continue;
      const rad = (7.45 + rngTerr() * 1.65) * s;
      const cx = Math.cos(a) * rad;
      const cz = Math.sin(a) * rad;
      const cy = rad < 8.1 * s ? 0.72 : 0.45;
      pushTransformedPart(THREE, foliageParts, cloverGeo, {
        x: cx,
        y: cy,
        z: cz,
        sx: 1.35,
        sy: 0.55,
        sz: 1.35,
        ry: a,
        color: i % 2 === 0 ? 0x56d658 : 0x3eb04c,
      });
      if (i % 2 === 0) {
        pushTransformedPart(THREE, blossomParts, daisyGeo, {
          x: cx + (rngTerr() - 0.5) * 0.35,
          y: cy + 0.20,
          z: cz + (rngTerr() - 0.5) * 0.35,
          color: i % 4 === 0 ? 0xffffff : 0xffe75c,
        });
      }
    }
    cloverGeo.dispose();
    daisyGeo.dispose();

    // Clean Banner Support Plaque Frame at y = 17.55*s (strictly unobstructed!)
    const bannerBack = new THREE.BoxGeometry(9.6 * s, 3.05 * s, 0.32 * s);
    pushTransformedPart(THREE, marbleParts, bannerBack, { y: 17.55 * s, z: 1.15 * s });
    bannerBack.dispose();
    const bannerTrim = new THREE.BoxGeometry(9.85 * s, 0.16 * s, 0.40 * s);
    pushTransformedPart(THREE, goldParts, bannerTrim, { y: 19.12 * s, z: 1.15 * s });
    pushTransformedPart(THREE, goldParts, bannerTrim, { y: 15.98 * s, z: 1.15 * s });
    bannerTrim.dispose();

    const marbleGeo = trackGeo(mergeBufferGeometries(THREE, marbleParts));
    const cobbleGeo = trackGeo(mergeBufferGeometries(THREE, cobbleParts));
    const sageGeo = trackGeo(mergeBufferGeometries(THREE, sageParts));
    const goldGeo = trackGeo(mergeBufferGeometries(THREE, goldParts));
    const foliageGeo = trackGeo(mergeBufferGeometries(THREE, foliageParts));
    const blossomGeo = trackGeo(mergeBufferGeometries(THREE, blossomParts));

    for (let i = 0; i < marbleParts.length; i++) marbleParts[i].dispose();
    for (let i = 0; i < cobbleParts.length; i++) cobbleParts[i].dispose();
    for (let i = 0; i < sageParts.length; i++) sageParts[i].dispose();
    for (let i = 0; i < goldParts.length; i++) goldParts[i].dispose();
    for (let i = 0; i < foliageParts.length; i++) foliageParts[i].dispose();
    for (let i = 0; i < blossomParts.length; i++) blossomParts[i].dispose();

    return { marbleGeo, cobbleGeo, sageGeo, goldGeo, foliageGeo, blossomGeo, orbAnchors };
  }

  function buildWindBloomEmblemGeo(scale = 1.0) {
    const parts = [];
    // Sculpted outer golden-emerald wind-bloom halo (reaches ~24.6m when mounted at y = 22.7m!)
    const outerRing = new THREE.TorusGeometry(1.55 * scale, 0.14 * scale, 8, 28);
    pushTransformedPart(THREE, parts, outerRing, { color: 0xffe478 });
    outerRing.dispose();

    const innerRing = new THREE.TorusGeometry(0.92 * scale, 0.10 * scale, 8, 22);
    pushTransformedPart(THREE, parts, innerRing, { color: 0x62f696 });
    innerRing.dispose();

    // 8 radiant wind-petals fanning symmetrically around the emblem
    const petalGeo = new THREE.ConeGeometry(0.28 * scale, 1.05 * scale, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = 1.48 * scale;
      pushTransformedPart(THREE, parts, petalGeo, {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        rz: a - Math.PI * 0.5,
        color: i % 2 === 0 ? 0xffe780 : 0x74f8b8,
      });
    }
    petalGeo.dispose();

    // Luminous central sky-emerald crystal seed
    const core = new THREE.OctahedronGeometry(0.62 * scale, 0);
    pushTransformedPart(THREE, parts, core, { sy: 1.35, color: 0x9ef6ff });
    core.dispose();

    const geo = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return geo;
  }

  function buildBotanicalRingGeo(radius, leafCount, tubeR) {
    const parts = [];
    const ring = new THREE.TorusGeometry(radius, tubeR, 8, 40);
    pushTransformedPart(THREE, parts, ring, {});
    ring.dispose();

    const leaf = new THREE.ConeGeometry(tubeR * 1.9, tubeR * 5.2, 5);
    for (let i = 0; i < leafCount; i++) {
      const a = (i / leafCount) * Math.PI * 2;
      pushTransformedPart(THREE, parts, leaf, {
        x: Math.cos(a) * (radius + tubeR * 1.8),
        y: Math.sin(a) * (radius + tubeR * 1.8),
        rz: a - Math.PI * 0.5,
      });
    }
    leaf.dispose();

    const geo = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return geo;
  }

  /* =========================================================================
     A. COLOSSAL OVERWORLD EMERALD MEADOW PORTAL (24.5m TALL, ~20m WIDE)
     ========================================================================= */

  const portalGroup = new THREE.Group();
  portalGroup.name = 'MeadowOverworldPortal';
  portalGroup.position.set(owX, owY, owZ);
  portalGroup.visible = true;

  const owArch = buildBotanicalPortalArch(false);

  const owMarbleMesh = new THREE.Mesh(owArch.marbleGeo, ivoryMarbleMat);
  owMarbleMesh.castShadow = true;
  owMarbleMesh.receiveShadow = true;
  portalGroup.add(owMarbleMesh);

  const owCobbleMesh = new THREE.Mesh(owArch.cobbleGeo, warmCobbleMat);
  owCobbleMesh.receiveShadow = true;
  portalGroup.add(owCobbleMesh);

  const owSageMesh = new THREE.Mesh(owArch.sageGeo, sageEmeraldStoneMat);
  owSageMesh.castShadow = true;
  portalGroup.add(owSageMesh);

  const owGoldMesh = new THREE.Mesh(owArch.goldGeo, botanicalGoldMat);
  portalGroup.add(owGoldMesh);

  const owFoliageMesh = new THREE.Mesh(owArch.foliageGeo, portalFoliageMat);
  owFoliageMesh.castShadow = true;
  portalGroup.add(owFoliageMesh);

  const owBlossomMesh = new THREE.Mesh(owArch.blossomGeo, portalBlossomMat);
  portalGroup.add(owBlossomMesh);

  // Rotating Golden-Emerald Wind-Bloom Emblem crowning the 24.5m monument!
  const owEmblemGeo = buildWindBloomEmblemGeo(1.0);
  const owEmblemMesh = new THREE.Mesh(owEmblemGeo, emblemMat);
  owEmblemMesh.position.set(0, 22.65, 0);
  portalGroup.add(owEmblemMesh);

  // Measure actual portal height & width cleanly
  const owBox = new THREE.Box3();
  owBox.expandByObject(owMarbleMesh);
  owBox.expandByObject(owGoldMesh);
  owBox.expandByObject(owEmblemMesh);
  const measuredPortalHeight = owBox.max.y;
  const measuredPortalWidth = owBox.max.x - owBox.min.x;

  // Massive Shimmering Emerald-Breeze & Sky-Light Dimensional Vortex (11.5m x 10.0m)
  const owVortexGeo = trackGeo(new THREE.PlaneGeometry(11.5, 10.0, 1, 1));
  const owVortexMat = trackMat(createEmeraldBreezeVortexMaterial(THREE, false));
  const owVortexMesh = new THREE.Mesh(owVortexGeo, owVortexMat);
  owVortexMesh.position.set(0, 7.9, 0);
  portalGroup.add(owVortexMesh);

  // Counter-Rotating Botanical-Gold & Emerald-Light Rings
  const owRingOuterGeo = buildBotanicalRingGeo(5.35, 10, 0.14);
  const owRingOuterMesh = new THREE.Mesh(owRingOuterGeo, botanicalGoldMat);
  owRingOuterMesh.position.set(0, 7.9, 0.28);
  portalGroup.add(owRingOuterMesh);

  const owRingInnerGeo = buildBotanicalRingGeo(4.45, 8, 0.11);
  const owRingInnerMat = makeStdMat({
    color: 0x7effa2,
    emissive: 0x3ef076,
    emissiveIntensity: 1.05,
    roughness: 0.18,
    metalness: 0.22,
  });
  const owRingInnerMesh = new THREE.Mesh(owRingInnerGeo, owRingInnerMat);
  owRingInnerMesh.position.set(0, 7.9, -0.26);
  portalGroup.add(owRingInnerMesh);

  // Flanking Glowing Breeze-Orbs hovering above the 4 flower pedestals
  const owOrbGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 1));
  const owOrbIM = new THREE.InstancedMesh(owOrbGeo, breezeOrbMat, owArch.orbAnchors.length);
  portalGroup.add(owOrbIM);

  // Razor-Clear 512x160 Canvas2D Banner Plaque (ZERO ornaments overlapping text!)
  const owBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ ENDLESS EMERALD MEADOW ✦',
      'EMERALD MEADOW PORTAL',
      'Step into the portal or press [E] to explore',
      '#54f078',
      '#9ef6ff'
    )
  );
  const owBannerGeo = trackGeo(new THREE.PlaneGeometry(9.2, 2.88));
  const owBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: owBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const owBannerMesh = new THREE.Mesh(owBannerGeo, owBannerMat);
  owBannerMesh.position.set(0, 17.55, 1.38);
  portalGroup.add(owBannerMesh);

  // 85m Emerald-Sky Sky Beacon rising gracefully into the summer sky
  const owBeaconGeo = trackGeo(new THREE.CylinderGeometry(1.15, 3.8, 85, 16, 1, true));
  const owBeaconMat = trackMat(createEmeraldBeaconMaterial(THREE));
  const owBeaconMesh = new THREE.Mesh(owBeaconGeo, owBeaconMat);
  owBeaconMesh.position.set(0, 62.5, 0);
  portalGroup.add(owBeaconMesh);

  // Luminous Emerald-Breeze Aura Ring on the cobblestone terrace floor
  const owAuraGeo = trackGeo(new THREE.PlaneGeometry(13.2, 13.2));
  const owAuraMat = trackMat(createMeadowAuraDiscMaterial(THREE));
  const owAuraMesh = new THREE.Mesh(owAuraGeo, owAuraMat);
  owAuraMesh.rotation.x = -Math.PI * 0.5;
  owAuraMesh.position.set(0, 0.86, 0);
  portalGroup.add(owAuraMesh);

  // Gentle Swirling Dandelion Seeds on the Portal Flanks (240 particles)
  const owSeedCount = 240;
  const owSeedPos = new Float32Array(owSeedCount * 3);
  const owSeedPhase = new Float32Array(owSeedCount);
  const rngOwSeed = mulberry32(314159);
  for (let i = 0; i < owSeedCount; i++) {
    const flank = i % 2 === 0 ? -1 : 1;
    owSeedPos[i * 3] = flank * (4.2 + rngOwSeed() * 10.5);
    owSeedPos[i * 3 + 1] = 1.0 + rngOwSeed() * 22.0;
    owSeedPos[i * 3 + 2] = (rngOwSeed() - 0.5) * 18.0;
    owSeedPhase[i] = rngOwSeed() * Math.PI * 2;
  }
  const owSeedGeo = new THREE.BufferGeometry();
  owSeedGeo.setAttribute('position', new THREE.BufferAttribute(owSeedPos, 3));
  trackGeo(owSeedGeo);
  const owSeedMat = trackMat(
    new THREE.PointsMaterial({
      map: dandelionTex,
      color: 0xf4fff2,
      size: 0.46,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const owSeedPoints = new THREE.Points(owSeedGeo, owSeedMat);
  owSeedPoints.frustumCulled = false;
  portalGroup.add(owSeedPoints);

  /* =========================================================================
     B. MEGA-EXPANDED SUNLIT EMERALD GREEN-TREE MEADOW (1,300m x 1,300m, r=650m)
     ========================================================================= */

  const realmGroup = new THREE.Group();
  realmGroup.name = 'MeadowPocketRealm';
  realmGroup.position.set(cX, fY, cZ);
  realmGroup.visible = false;

  const colliders = [];
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  const _c = new THREE.Color();

  // 1. Radiant Studio Ghibli Summer Sky Dome (radius = 1,480m, follows player XZ so it NEVER clips!)
  const skyDomeGeo = trackGeo(new THREE.SphereGeometry(1480, 40, 28));
  const skyDomeMat = trackMat(createGhibliSummerSkyMaterial(THREE));
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.position.set(0, 0, 0);
  skyDomeMesh.frustumCulled = false;
  realmGroup.add(skyDomeMesh);

  // 2. Dual-Tier Rolling Velvet-Emerald Hills Terrain (ZERO blur, ZERO cracks!)
  // Shared vertex-shading helper for both crisp inner (360m) & expansive outer (1,520m) meshes
  const colMeadowRich = new THREE.Color(0x719e4e);
  const colMeadowSun = new THREE.Color(0xacc46a);
  const colMeadowClover = new THREE.Color(0x488353);
  const colHillGold = new THREE.Color(0xc4bc65);
  const colPebblePath = new THREE.Color(0xe6d8b8);
  const colPondSand = new THREE.Color(0xc8d4a2);
  const colPondBed = new THREE.Color(0x3a9ab8);
  const colTmp = new THREE.Color();

  function shadeMeadowVertex(lx, lz, h, outCol) {
    const sunWave = 0.5 + 0.5 * Math.sin(lx * 0.042 + lz * 0.036);
    const broadWave = 0.5 + 0.5 * Math.sin(lx * 0.011 - lz * 0.013 + 0.7);
    const heightLift = smoothstep(1.0, 14.0, h);
    const summitLift = smoothstep(20.0, 42.0, h);
    outCol.copy(colMeadowClover).lerp(colMeadowRich, 0.42 + 0.58 * sunWave);
    outCol.lerp(colMeadowSun, heightLift * 0.44 + broadWave * 0.14);
    outCol.lerp(colHillGold, summitLift * 0.28);

    // Warm pale-pebble meandering footpaths & 3 outer countryside trails
    const pathD = distToMeadowPath(lx, lz);
    const pathBlend = 1.0 - smoothstep(2.0, 4.3, pathD);
    const inWestPond = Math.hypot(lx - POND_CX, lz - POND_CZ) < 30.0 && h < 0.35;
    const inHighLake = Math.hypot(lx - LAKE2_CX, lz - LAKE2_CZ) < 62.0 && h < LAKE2_WATER_Y + 0.25;
    if (pathBlend > 0.001 && !inWestPond && !inHighLake) {
      outCol.lerp(colPebblePath, pathBlend * 0.82);
    }

    // West Crystal Meadow Pond shoreline & turquoise bed
    if (Math.hypot(lx - POND_CX, lz - POND_CZ) < 36.0) {
      if (h < 0.72) {
        const shoreT = 1.0 - smoothstep(-0.1, 0.72, h);
        outCol.lerp(colPondSand, shoreT * 0.72);
      }
      if (h < 0.05) {
        const bedT = 1.0 - smoothstep(-1.1, 0.05, h);
        outCol.lerp(colPondBed, bedT * 0.85);
      }
    }

    // Highland Crystal Emerald Lake shoreline & turquoise bed
    if (Math.hypot(lx - LAKE2_CX, lz - LAKE2_CZ) < 76.0) {
      const relH = h - LAKE2_WATER_Y;
      if (relH < 0.95) {
        const shoreT = 1.0 - smoothstep(-0.15, 0.95, relH);
        outCol.lerp(colPondSand, shoreT * 0.70);
      }
      if (relH < 0.08) {
        const bedT = 1.0 - smoothstep(-1.55, 0.08, relH);
        outCol.lerp(colPondBed, bedT * 0.86);
      }
    }
  }

  // 2a. Crisp Inner Meadow Terrain Mesh (128x128 over 360m x 360m)
  const terrainGeo = new THREE.PlaneGeometry(360, 360, 128, 128);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  const tCol = new Float32Array(tPos.count * 3);

  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const h = localTerrainH(lx, lz);
    const edgeDrop = smoothstep(177.2, 180.0, Math.max(Math.abs(lx), Math.abs(lz))) * 0.08;
    tPos.setY(i, h - edgeDrop);
    shadeMeadowVertex(lx, lz, h, colTmp);
    tCol[i * 3] = colTmp.r;
    tCol[i * 3 + 1] = colTmp.g;
    tCol[i * 3 + 2] = colTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  terrainGeo.computeVertexNormals();
  trackGeo(terrainGeo);

  const terrainMat = makeToonOrStd(0xffffff, {
    map: meadowGrassTex,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  realmGroup.add(terrainMesh);

  // 2b. Outer Meadow Terrain Mesh (144x144 over 1,520m x 1,520m, tucked -0.12m under r < 172m, UV scaled ~4.22x!)
  const outerTerrainGeo = new THREE.PlaneGeometry(1520, 1520, 144, 144);
  outerTerrainGeo.rotateX(-Math.PI * 0.5);
  const otPos = outerTerrainGeo.attributes.position;
  const otUv = outerTerrainGeo.attributes.uv;
  const otCol = new Float32Array(otPos.count * 3);
  const outerUvScale = 1520 / 360;

  for (let i = 0; i < otPos.count; i++) {
    const lx = otPos.getX(i);
    const lz = otPos.getZ(i);
    const r = Math.hypot(lx, lz);
    const boxD = Math.max(Math.abs(lx), Math.abs(lz));
    const h = localTerrainH(lx, lz);
    // Tucked -0.12m cleanly under r < 172m (and inner 360m box) to prevent z-fighting, zero cracks at 180m!
    const innerTuck = 0.12 * (1.0 - smoothstep(172.0, 179.0, Math.min(r, boxD)));
    // Dip corners outside r = 746m smoothly below the circular horizon hills ring (r = 736..1180m)
    const outerSkirt = smoothstep(744.0, 778.0, r) * 14.0;
    otPos.setY(i, h - innerTuck - outerSkirt);
    otUv.setXY(i, otUv.getX(i) * outerUvScale, otUv.getY(i) * outerUvScale);

    shadeMeadowVertex(lx, lz, h, colTmp);
    otCol[i * 3] = colTmp.r;
    otCol[i * 3 + 1] = colTmp.g;
    otCol[i * 3 + 2] = colTmp.b;
  }
  otUv.needsUpdate = true;
  outerTerrainGeo.setAttribute('color', new THREE.BufferAttribute(otCol, 3));
  outerTerrainGeo.computeVertexNormals();
  trackGeo(outerTerrainGeo);

  const outerTerrainMesh = new THREE.Mesh(outerTerrainGeo, terrainMat);
  outerTerrainMesh.receiveShadow = true;
  realmGroup.add(outerTerrainMesh);

  // 3. 360° Endless Rolling Green Horizon Hills Ring (r = 736..1,180m) fading into pastel summer sky mist!
  const horRadialSegs = 112;
  const horRingSegs = 14;
  const horVerts = (horRadialSegs + 1) * (horRingSegs + 1);
  const horPos = new Float32Array(horVerts * 3);
  const horUv = new Float32Array(horVerts * 2);
  const horCol = new Float32Array(horVerts * 3);
  const horIdx = [];

  const colHorizNear = new THREE.Color(0x63874c);
  const colHorizMid = new THREE.Color(0x719674);
  const colHorizMist = new THREE.Color(0xbce8ff);

  for (let ri = 0; ri <= horRingSegs; ri++) {
    const rt = ri / horRingSegs;
    const rad = lerp(736, 1180, rt);
    for (let ai = 0; ai <= horRadialSegs; ai++) {
      const at = ai / horRadialSegs;
      const ang = at * Math.PI * 2;
      const hx = Math.cos(ang) * rad;
      const hz = Math.sin(ang) * rad;

      const innerH = localTerrainH(Math.cos(ang) * 736, Math.sin(ang) * 736);
      const rollHills = 34.0
        + 18.0 * Math.sin(ang * 5.0 + rt * 2.4 + 0.5)
        + 11.5 * Math.cos(ang * 9.0 - rt * 3.1)
        + 7.2 * Math.sin(ang * 14.0 + 1.2)
        + rt * 14.0;
      const hy = lerp(innerH - 0.8, rollHills, smoothstep(0.0, 0.38, rt)) - smoothstep(0.76, 1.0, rt) * 14.0;

      const vi = ri * (horRadialSegs + 1) + ai;
      horPos[vi * 3] = hx;
      horPos[vi * 3 + 1] = hy;
      horPos[vi * 3 + 2] = hz;
      horUv[vi * 2] = at * 28.0;
      horUv[vi * 2 + 1] = rt * 8.0;

      colTmp.copy(colHorizNear)
        .lerp(colHorizMid, smoothstep(0.08, 0.58, rt))
        .lerp(colHorizMist, smoothstep(0.45, 1.0, rt));
      horCol[vi * 3] = colTmp.r;
      horCol[vi * 3 + 1] = colTmp.g;
      horCol[vi * 3 + 2] = colTmp.b;
    }
  }
  for (let ri = 0; ri < horRingSegs; ri++) {
    for (let ai = 0; ai < horRadialSegs; ai++) {
      const a = ri * (horRadialSegs + 1) + ai;
      const b = a + 1;
      const c = (ri + 1) * (horRadialSegs + 1) + ai;
      const d = c + 1;
      // Angle increases toward +Z, so the angular tangent must come first
      // for upward-facing triangles when looking down from a summit.
      horIdx.push(a, b, c, b, d, c);
    }
  }
  const horizonGeo = new THREE.BufferGeometry();
  horizonGeo.setAttribute('position', new THREE.BufferAttribute(horPos, 3));
  horizonGeo.setAttribute('uv', new THREE.BufferAttribute(horUv, 2));
  horizonGeo.setAttribute('color', new THREE.BufferAttribute(horCol, 3));
  horizonGeo.setIndex(horIdx);
  horizonGeo.computeVertexNormals();
  trackGeo(horizonGeo);

  const horizonMat = makeToonOrStd(0xffffff, {
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });
  const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
  realmGroup.add(horizonMesh);

  // 4. THREE MONUMENTAL GIANT ANCIENT SACRED TREES (merged cleanly into 2 draw calls!)
  //    (a) Central 38m Great Sacred Oak at (0, -44)
  //    (b) 46m Hilltop Windrise Blossom-Oak at (-220, -290)
  //    (c) 36m Lakeside Ancient Emerald Willow at (+270, -220)
  const treeBaseY = localTerrainH(TREE_CX, TREE_CZ);
  const blossomBaseY = localTerrainH(BLOSSOM_OAK_CX, BLOSSOM_OAK_CZ);
  const ancientWillowBaseY = localTerrainH(ANCIENT_WILLOW_CX, ANCIENT_WILLOW_CZ);

  const gtWoodParts = [];
  const gtCanopyParts = [];
  const giantRootAudit = [];

  const rootUp = new THREE.Vector3(0, 1, 0);
  const rootDir = new THREE.Vector3();
  const rootQ = new THREE.Quaternion();
  const rootM = new THREE.Matrix4();
  const rootMid = new THREE.Vector3();
  const rootScale = new THREE.Vector3(1, 1, 1);

  // Helper: guarantees EVERY buttress root slopes strictly DOWNWARD & OUTWARD into the exact local terrain!
  function addGroundedButtressRoots(cx, baseY, cz, count, baseR, tipR, baseRelY, topRad, botRad, angleOff, barkA, barkB) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + angleOff;
      const bx = cx + Math.cos(a) * baseR;
      const bz = cz + Math.sin(a) * baseR;
      const tx = cx + Math.cos(a) * tipR;
      const tz = cz + Math.sin(a) * tipR;
      const by = baseY + baseRelY;
      // Anchor root tip deeply below the exact terrain surface at (tx, tz) and always strictly below by!
      const tipTerrainY = localTerrainH(tx, tz);
      const ty = Math.min(by - 2.2, tipTerrainY - 1.15);
      const segLen = Math.hypot(bx - tx, by - ty, bz - tz);
      const rg = new THREE.CylinderGeometry(topRad, botRad, segLen, 7);
      // Cylinder +Y points from ground tip UP & INWARD into trunk; -Y tapers DOWN & OUTWARD into earth
      rootDir.set(bx - tx, by - ty, bz - tz).normalize();
      rootQ.setFromUnitVectors(rootUp, rootDir);
      rootMid.set((bx + tx) * 0.5, (by + ty) * 0.5, (bz + tz) * 0.5);
      rootM.compose(rootMid, rootQ, rootScale);
      rg.applyMatrix4(rootM);
      paintGeometrySolidColor(THREE, rg, i % 2 === 0 ? barkA : barkB);
      gtWoodParts.push(rg);
      giantRootAudit.push({ bx, by, bz, tx, ty, tz, baseR, tipR });
    }
  }

  const puffBase = new THREE.IcosahedronGeometry(1.0, 2);

  // --- 4a. Central 38m Great Windrise Sacred Oak at (0, -44) (preserved intact!) ---
  const gtOriginY = treeBaseY - 0.5;
  {
    const gtBase = new THREE.CylinderGeometry(3.4, 5.2, 8.5, 12);
    pushTransformedPart(THREE, gtWoodParts, gtBase, { x: TREE_CX, y: gtOriginY + 3.4, z: TREE_CZ, color: 0x5c422c });
    gtBase.dispose();
    const gtMid = new THREE.CylinderGeometry(2.8, 3.6, 10.5, 12);
    pushTransformedPart(THREE, gtWoodParts, gtMid, { x: TREE_CX, y: gtOriginY + 11.8, z: TREE_CZ, rz: 0.03, color: 0x6a4b32 });
    gtMid.dispose();
    const gtUpper = new THREE.CylinderGeometry(1.9, 2.9, 8.2, 10);
    pushTransformedPart(THREE, gtWoodParts, gtUpper, { x: TREE_CX, y: gtOriginY + 19.6, z: TREE_CZ, rx: -0.04, color: 0x725236 });
    gtUpper.dispose();

    addGroundedButtressRoots(TREE_CX, gtOriginY, TREE_CZ, 8, 2.55, 6.85, 3.55, 1.38, 0.56, 0.18, 0x54402a, 0x4b5c34);

    const boughGeo = new THREE.CylinderGeometry(0.55, 1.38, 12.8, 8);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.25;
      const tilt = 0.72 + (i % 3) * 0.14;
      const hStart = 14.8 + (i % 3) * 2.2;
      const reach = 5.4;
      pushTransformedPart(THREE, gtWoodParts, boughGeo, {
        x: TREE_CX + Math.cos(a) * reach,
        y: gtOriginY + hStart + 2.4,
        z: TREE_CZ + Math.sin(a) * reach,
        rx: Math.sin(a) * tilt,
        rz: -Math.cos(a) * tilt,
        color: 0x6b4c32,
      });
    }
    boughGeo.dispose();

    const gtCanopyLobes = [
      [-11.2, 21.8, 4.2, 6.2, 4.4, 6.0, 0x289c44],
      [11.4, 21.6, 3.8, 6.1, 4.3, 6.0, 0x2aa046],
      [-9.8, 22.2, -7.8, 6.4, 4.5, 6.2, 0x269640],
      [10.2, 22.0, -7.4, 6.2, 4.4, 6.0, 0x2ca248],
      [0.2, 21.5, 11.4, 6.5, 4.4, 5.9, 0x30aa4b],
      [-0.5, 22.0, -11.6, 6.4, 4.5, 6.1, 0x289a42],
      [-13.0, 23.2, -1.8, 5.4, 4.0, 5.5, 0x32ae4c],
      [13.2, 23.0, -1.6, 5.3, 4.1, 5.4, 0x34b24e],
      [-6.6, 26.2, 5.8, 6.8, 5.2, 6.5, 0x42c454],
      [6.8, 26.0, 5.4, 6.6, 5.1, 6.4, 0x46c856],
      [-6.2, 26.6, -5.6, 6.9, 5.3, 6.6, 0x3cbd50],
      [6.4, 26.4, -5.8, 6.7, 5.2, 6.5, 0x44c654],
      [-9.8, 26.8, 0.2, 5.8, 4.6, 5.8, 0x4ad058],
      [10.0, 26.6, 0.4, 5.8, 4.6, 5.8, 0x4ed25a],
      [0.0, 26.4, 8.6, 6.2, 4.8, 5.8, 0x52d65b],
      [0.0, 26.6, -8.8, 6.1, 4.8, 5.9, 0x42c252],
      [-4.2, 31.4, 3.2, 5.8, 4.6, 5.6, 0x6ae260],
      [4.4, 31.2, 2.8, 5.7, 4.6, 5.5, 0x70e662],
      [-3.8, 31.8, -3.4, 5.8, 4.7, 5.6, 0x62dc5c],
      [4.0, 31.5, -3.2, 5.6, 4.6, 5.5, 0x6ce260],
      [0.0, 34.0, 0.0, 5.9, 4.3, 5.9, 0x86f068],
    ];
    for (let i = 0; i < gtCanopyLobes.length; i++) {
      const [lx, ly, lz, sx, sy, sz, col] = gtCanopyLobes[i];
      pushTransformedPart(THREE, gtCanopyParts, puffBase, {
        x: TREE_CX + lx,
        y: gtOriginY + ly,
        z: TREE_CZ + lz,
        sx,
        sy,
        sz,
        ry: i * 0.7,
        color: col,
      });
    }
  }

  // --- 4b. 46m Hilltop Windrise Blossom-Oak at (-220, -290) ---
  const boOriginY = blossomBaseY - 0.5;
  {
    const boBase = new THREE.CylinderGeometry(4.1, 6.2, 10.5, 12);
    pushTransformedPart(THREE, gtWoodParts, boBase, { x: BLOSSOM_OAK_CX, y: boOriginY + 4.4, z: BLOSSOM_OAK_CZ, color: 0x5a402c });
    boBase.dispose();
    const boMid = new THREE.CylinderGeometry(3.3, 4.2, 13.0, 12);
    pushTransformedPart(THREE, gtWoodParts, boMid, { x: BLOSSOM_OAK_CX, y: boOriginY + 14.8, z: BLOSSOM_OAK_CZ, rz: -0.025, color: 0x6a4b34 });
    boMid.dispose();
    const boUpper = new THREE.CylinderGeometry(2.2, 3.4, 10.5, 10);
    pushTransformedPart(THREE, gtWoodParts, boUpper, { x: BLOSSOM_OAK_CX, y: boOriginY + 24.5, z: BLOSSOM_OAK_CZ, rx: 0.03, color: 0x76543a });
    boUpper.dispose();

    // 10 Massive downward-sloping mossy buttress roots anchoring into the hilltop
    addGroundedButtressRoots(BLOSSOM_OAK_CX, boOriginY, BLOSSOM_OAK_CZ, 10, 3.1, 8.6, 4.4, 1.55, 0.62, 0.12, 0x563f2a, 0x4b5e36);

    const boBoughGeo = new THREE.CylinderGeometry(0.66, 1.58, 15.8, 8);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.14;
      const tilt = 0.74 + (i % 3) * 0.12;
      const hStart = 18.8 + (i % 3) * 2.6;
      const reach = 6.8;
      pushTransformedPart(THREE, gtWoodParts, boBoughGeo, {
        x: BLOSSOM_OAK_CX + Math.cos(a) * reach,
        y: boOriginY + hStart + 2.8,
        z: BLOSSOM_OAK_CZ + Math.sin(a) * reach,
        rx: Math.sin(a) * tilt,
        rz: -Math.cos(a) * tilt,
        color: 0x6b4b32,
      });
    }
    boBoughGeo.dispose();

    // Sweeping 42m-wide, 46m-tall emerald & sunlit spring-blossom canopy crown!
    const boLobes = [
      // Lower deep emerald ring
      [-14.2, 26.8, 5.2, 7.6, 5.2, 7.4, 0x2ba048],
      [14.4, 26.4, 4.8, 7.5, 5.1, 7.2, 0x30a84c],
      [-12.4, 27.2, -9.8, 7.8, 5.3, 7.5, 0x289842],
      [12.8, 26.8, -9.2, 7.5, 5.2, 7.3, 0x2ea44a],
      [0.4, 26.5, 14.4, 7.8, 5.2, 7.2, 0x34b04e],
      [-0.6, 27.0, -14.6, 7.6, 5.3, 7.4, 0x2ca248],
      [-16.2, 28.4, -2.2, 6.6, 4.8, 6.6, 0x38b852],
      [16.4, 28.2, -2.0, 6.5, 4.8, 6.5, 0x3cbe54],
      // Mid vibrant spring-green & warm sunlit blossom billows
      [-8.4, 32.4, 7.2, 8.2, 6.0, 7.9, 0x54d25e],
      [8.6, 32.0, 6.8, 8.0, 5.9, 7.8, 0x5ad862],
      [-7.8, 32.8, -7.2, 8.3, 6.1, 8.0, 0x4cc858],
      [8.0, 32.5, -7.4, 8.1, 6.0, 7.9, 0x52d05c],
      [-12.6, 33.4, 0.5, 7.0, 5.4, 7.0, 0xffd2e2], // sunlit blossom bough!
      [12.8, 33.0, 0.8, 6.8, 5.3, 6.8, 0xffe4ec],  // pale blossom accent!
      [0.0, 33.2, 11.2, 7.4, 5.5, 7.0, 0x6ce264],
      [0.0, 33.0, -11.4, 7.2, 5.5, 7.2, 0xffd8e6], // blossom crown!
      // Upper 46m sunlit lime-emerald & ivory-pink blossom crest
      [-5.4, 38.6, 4.2, 7.0, 5.4, 6.8, 0x7ae868],
      [5.6, 38.4, 3.8, 6.9, 5.4, 6.7, 0xffe6ee],
      [-4.8, 39.2, -4.4, 7.0, 5.5, 6.8, 0xffdce8],
      [5.0, 38.8, -4.0, 6.8, 5.4, 6.7, 0x74e466],
      [0.0, 41.6, 0.0, 7.2, 5.0, 7.2, 0xfff0f4],   // radiant 46.6m blossom-emerald summit!
    ];
    for (let i = 0; i < boLobes.length; i++) {
      const [lx, ly, lz, sx, sy, sz, col] = boLobes[i];
      pushTransformedPart(THREE, gtCanopyParts, puffBase, {
        x: BLOSSOM_OAK_CX + lx,
        y: boOriginY + ly,
        z: BLOSSOM_OAK_CZ + lz,
        sx,
        sy,
        sz,
        ry: i * 0.65,
        color: col,
      });
    }
  }

  // --- 4c. 36m Lakeside Ancient Emerald Willow at (+270, -220) ---
  const awOriginY = ancientWillowBaseY - 0.5;
  {
    const awBase = new THREE.CylinderGeometry(3.0, 4.6, 8.2, 12);
    pushTransformedPart(THREE, gtWoodParts, awBase, { x: ANCIENT_WILLOW_CX, y: awOriginY + 3.4, z: ANCIENT_WILLOW_CZ, color: 0x564430 });
    awBase.dispose();
    const awMid = new THREE.CylinderGeometry(2.4, 3.2, 10.6, 12);
    pushTransformedPart(THREE, gtWoodParts, awMid, { x: ANCIENT_WILLOW_CX, y: awOriginY + 11.4, z: ANCIENT_WILLOW_CZ, rz: 0.06, color: 0x624d36 });
    awMid.dispose();
    const awUpper = new THREE.CylinderGeometry(1.6, 2.5, 8.4, 10);
    pushTransformedPart(THREE, gtWoodParts, awUpper, { x: ANCIENT_WILLOW_CX, y: awOriginY + 19.2, z: ANCIENT_WILLOW_CZ, rx: 0.05, color: 0x6b543c });
    awUpper.dispose();

    // 8 Downward-sloping mossy lakeside buttress roots anchoring cleanly into the willow bluff
    addGroundedButtressRoots(ANCIENT_WILLOW_CX, awOriginY, ANCIENT_WILLOW_CZ, 8, 2.3, 6.4, 3.4, 1.28, 0.52, 0.32, 0x4f412e, 0x446038);

    // 10 Broad weeping arms arching out toward the sparkling Highland Lake
    const awArmGeo = new THREE.CylinderGeometry(0.46, 1.18, 12.6, 8);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const tilt = 0.88 + (i % 3) * 0.10;
      const hStart = 15.0 + (i % 3) * 2.0;
      const reach = 5.6;
      pushTransformedPart(THREE, gtWoodParts, awArmGeo, {
        x: ANCIENT_WILLOW_CX + Math.cos(a) * reach,
        y: awOriginY + hStart + 2.0,
        z: ANCIENT_WILLOW_CZ + Math.sin(a) * reach,
        rx: Math.sin(a) * tilt,
        rz: -Math.cos(a) * tilt,
        color: 0x604c34,
      });
    }
    awArmGeo.dispose();

    // Broad luminous emerald willow dome crown (reaching 36.2m!)
    const awCrownLobes = [
      [0.0, 29.8, 0.0, 9.6, 6.6, 9.6, 0x5ee066],
      [-7.8, 25.4, 4.4, 7.2, 5.2, 7.0, 0x44c656],
      [7.8, 25.2, 4.2, 7.0, 5.2, 7.0, 0x48ca58],
      [-6.8, 25.6, -6.6, 7.2, 5.2, 7.2, 0x3eb850],
      [7.0, 25.4, -6.2, 7.0, 5.2, 7.0, 0x46c856],
      [0.0, 25.8, 9.4, 7.0, 5.0, 6.8, 0x52d45e],
      [0.0, 25.6, -9.4, 7.0, 5.0, 6.8, 0x42c254],
      [0.0, 32.8, 0.0, 6.2, 3.8, 6.2, 0x8cf274],
    ];
    for (let i = 0; i < awCrownLobes.length; i++) {
      const [lx, ly, lz, sx, sy, sz, col] = awCrownLobes[i];
      pushTransformedPart(THREE, gtCanopyParts, puffBase, {
        x: ANCIENT_WILLOW_CX + lx,
        y: awOriginY + ly,
        z: ANCIENT_WILLOW_CZ + lz,
        sx,
        sy,
        sz,
        ry: i * 0.8,
        color: col,
      });
    }

    // 20 Cascading emerald weeping willow frond curtains draping gracefully down around the canopy
    const awFrondGeo = new THREE.ConeGeometry(2.15, 16.5, 6);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const rad = 9.4 + (i % 3) * 1.9;
      const fy = 15.6 + (i % 2) * 1.4;
      pushTransformedPart(THREE, gtCanopyParts, awFrondGeo, {
        x: ANCIENT_WILLOW_CX + Math.cos(a) * rad,
        y: awOriginY + fy,
        z: ANCIENT_WILLOW_CZ + Math.sin(a) * rad,
        rx: Math.PI,
        color: i % 3 === 0 ? 0x62e268 : i % 3 === 1 ? 0x48ca5a : 0x76ec72,
      });
    }
    awFrondGeo.dispose();
  }

  puffBase.dispose();

  const gtWoodGeo = trackGeo(mergeBufferGeometries(THREE, gtWoodParts));
  const gtCanopyGeo = trackGeo(mergeBufferGeometries(THREE, gtCanopyParts));
  for (let i = 0; i < gtWoodParts.length; i++) gtWoodParts[i].dispose();
  for (let i = 0; i < gtCanopyParts.length; i++) gtCanopyParts[i].dispose();

  const oakBarkMat = makeToonOrStd(0xffffff, { vertexColors: true, roughness: 0.90, metalness: 0.0 });
  const lushCanopyMat = makeToonOrStd(0xffffff, { vertexColors: true, roughness: 0.78, metalness: 0.0 });

  const gtWoodMesh = new THREE.Mesh(gtWoodGeo, oakBarkMat);
  gtWoodMesh.castShadow = true;
  gtWoodMesh.receiveShadow = true;
  realmGroup.add(gtWoodMesh);

  const gtCanopyMesh = new THREE.Mesh(gtCanopyGeo, lushCanopyMat);
  gtCanopyMesh.castShadow = true;
  realmGroup.add(gtCanopyMesh);

  // Solid cylinder colliders for all 3 Giant Sacred Tree trunks (height-banded!)
  colliders.push({ type: 'cyl', x: cX + TREE_CX, z: cZ + TREE_CZ, r: 4.2, minY: fY + treeBaseY - 2, maxY: fY + treeBaseY + 40 });
  colliders.push({ type: 'cyl', x: cX + BLOSSOM_OAK_CX, z: cZ + BLOSSOM_OAK_CZ, r: 5.1, minY: fY + localTerrainH(BLOSSOM_OAK_CX, BLOSSOM_OAK_CZ) - 2, maxY: fY + localTerrainH(BLOSSOM_OAK_CX, BLOSSOM_OAK_CZ) + 48 });
  colliders.push({ type: 'cyl', x: cX + ANCIENT_WILLOW_CX, z: cZ + ANCIENT_WILLOW_CZ, r: 3.8, minY: fY + localTerrainH(ANCIENT_WILLOW_CX, ANCIENT_WILLOW_CZ) - 2, maxY: fY + localTerrainH(ANCIENT_WILLOW_CX, ANCIENT_WILLOW_CZ) + 38 });

  // Peaceful Stone Shrine (Great Oak), Celtic Meadow Standing-Stone Circle (-310, -80),
  // Wooden Picnic Terrace (Great Oak) & Highland Lake Wooden Pier (+188, -230 -> +211, -239)
  const shrineStoneParts = [];
  const shrineWoodParts = [];

  // (a) Central Great Sacred Oak Circular Stone Shrine Bench & 4 Stone Lanterns
  const benchSegGeo = new THREE.BoxGeometry(2.6, 0.58, 0.95);
  const benchLegGeo = new THREE.BoxGeometry(0.45, 0.56, 0.82);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) < 0.36) continue;
    const br = 7.4;
    const bx = TREE_CX + Math.cos(a) * br;
    const bz = TREE_CZ + Math.sin(a) * br;
    pushTransformedPart(THREE, shrineStoneParts, benchSegGeo, {
      x: bx,
      y: treeBaseY + 0.58,
      z: bz,
      ry: -a + Math.PI * 0.5,
      color: 0xe6dfd0,
    });
    pushTransformedPart(THREE, shrineStoneParts, benchLegGeo, {
      x: bx,
      y: treeBaseY + 0.25,
      z: bz,
      ry: -a + Math.PI * 0.5,
      color: 0xc8c0ae,
    });
  }
  benchSegGeo.dispose();
  benchLegGeo.dispose();

  const slBase = new THREE.CylinderGeometry(0.42, 0.56, 1.55, 6);
  const slCap = new THREE.ConeGeometry(0.68, 0.45, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const lr = 10.2;
    pushTransformedPart(THREE, shrineStoneParts, slBase, { x: TREE_CX + Math.cos(a) * lr, y: treeBaseY + 0.72, z: TREE_CZ + Math.sin(a) * lr, color: 0xddd6c6 });
    pushTransformedPart(THREE, shrineStoneParts, slCap, { x: TREE_CX + Math.cos(a) * lr, y: treeBaseY + 1.72, z: TREE_CZ + Math.sin(a) * lr, color: 0x9ab08e });
  }
  slBase.dispose();
  slCap.dispose();

  // (b) Celtic Meadow Standing-Stone Circle on the Grassy Ridge at (-310, -80)
  const circleBaseY = localTerrainH(STONE_CIRCLE_CX, STONE_CIRCLE_CZ);
  const standingStoneCount = 12;
  const rngStone = mulberry32(310809);
  const stonePositions = [];
  const monolithGeo = new THREE.BoxGeometry(2.4, 1.0, 1.45);
  const capStoneGeo = new THREE.BoxGeometry(2.6, 0.75, 1.65);

  for (let i = 0; i < standingStoneCount; i++) {
    const a = (i / standingStoneCount) * Math.PI * 2;
    const sx = STONE_CIRCLE_CX + Math.cos(a) * STONE_CIRCLE_RAD;
    const sz = STONE_CIRCLE_CZ + Math.sin(a) * STONE_CIRCLE_RAD;
    const sy = localTerrainH(sx, sz);
    const sh = 6.2 + (i % 3) * 1.15 + rngStone() * 0.55;
    const lean = (rngStone() - 0.5) * 0.08;
    const yaw = -a + Math.PI * 0.5;
    stonePositions.push({ x: sx, y: sy, z: sz, h: sh, a });

    // Sunk -1.4m deep into hillside so zero standing stone ever floats!
    pushTransformedPart(THREE, shrineStoneParts, monolithGeo, {
      x: sx,
      y: sy + sh * 0.5 - 0.7,
      z: sz,
      ry: yaw,
      rz: lean,
      sx: 0.92 + (i % 2) * 0.16,
      sy: sh + 1.4,
      sz: 0.95 + (i % 3) * 0.12,
      color: i % 3 === 0 ? 0xaab49e : i % 3 === 1 ? 0xc8c2b4 : 0xb8b8a8,
    });
    // Mossy stone cap slab
    pushTransformedPart(THREE, shrineStoneParts, capStoneGeo, {
      x: sx,
      y: sy + sh + 0.18,
      z: sz,
      ry: yaw + 0.05,
      color: 0x8ea882,
    });

    // Solid cylinder collider for each megalith standing stone (height-banded!)
    colliders.push({ type: 'cyl', x: cX + sx, z: cZ + sz, r: 1.75, minY: fY + sy - 2, maxY: fY + sy + sh + 2 });
  }
  monolithGeo.dispose();
  capStoneGeo.dispose();

  // 4 Grand Horizontal Trilithon Lintels crowning paired Celtic standing stones
  const lintelPairs = [[1, 2], [4, 5], [7, 8], [10, 11]];
  for (let i = 0; i < lintelPairs.length; i++) {
    const sA = stonePositions[lintelPairs[i][0]];
    const sB = stonePositions[lintelPairs[i][1]];
    const span = Math.hypot(sB.x - sA.x, sB.z - sA.z) + 2.8;
    const lintelGeo = new THREE.BoxGeometry(span, 1.35, 1.75);
    const mx = (sA.x + sB.x) * 0.5;
    const mz = (sA.z + sB.z) * 0.5;
    const my = Math.max(sA.y + sA.h, sB.y + sB.h) + 0.65;
    const lyaw = Math.atan2(sA.z - sB.z, sB.x - sA.x);
    pushTransformedPart(THREE, shrineStoneParts, lintelGeo, {
      x: mx,
      y: my,
      z: mz,
      ry: lyaw,
      color: 0xc2bcb0,
    });
    lintelGeo.dispose();
  }

  // Central Mossy Celtic Sun-Altar Dais & Carved Standing Menhir Core at (-310, -80)
  const altarDais = new THREE.CylinderGeometry(3.8, 4.5, 1.4, 10);
  pushTransformedPart(THREE, shrineStoneParts, altarDais, { x: STONE_CIRCLE_CX, y: circleBaseY + 0.25, z: STONE_CIRCLE_CZ, color: 0xcdc6b6 });
  altarDais.dispose();
  const altarTable = new THREE.CylinderGeometry(2.1, 2.5, 1.25, 8);
  pushTransformedPart(THREE, shrineStoneParts, altarTable, { x: STONE_CIRCLE_CX, y: circleBaseY + 1.35, z: STONE_CIRCLE_CZ, color: 0xa0b494 });
  altarTable.dispose();
  colliders.push({ type: 'cyl', x: cX + STONE_CIRCLE_CX, z: cZ + STONE_CIRCLE_CZ, r: 2.6, minY: fY + circleBaseY - 1, maxY: fY + circleBaseY + 3.2 });

  // Glowing Celtic Emerald-Gold Floating Sun-Rune Crystal hovering above the Stone Circle Altar (1 draw call)
  const celticRuneGeo = buildWindBloomEmblemGeo(0.85);
  const celticRuneMesh = new THREE.Mesh(celticRuneGeo, emblemMat);
  celticRuneMesh.position.set(STONE_CIRCLE_CX, circleBaseY + 4.2, STONE_CIRCLE_CZ);
  realmGroup.add(celticRuneMesh);

  // (c) Central Great Tree Wooden Picnic Terrace & Picnic Table
  const deckSlab = new THREE.BoxGeometry(9.8, 0.36, 5.6);
  pushTransformedPart(THREE, shrineWoodParts, deckSlab, { x: TREE_CX, y: treeBaseY + 0.16, z: TREE_CZ + 8.6, color: 0xb6824e });
  deckSlab.dispose();

  const deckPost = new THREE.CylinderGeometry(0.14, 0.16, 1.05, 6);
  const deckPosts = [[-4.7, 6.0], [4.7, 6.0], [-4.7, 11.2], [4.7, 11.2], [-2.2, 11.2], [2.2, 11.2]];
  for (let i = 0; i < deckPosts.length; i++) {
    pushTransformedPart(THREE, shrineWoodParts, deckPost, {
      x: TREE_CX + deckPosts[i][0],
      y: treeBaseY + 0.72,
      z: TREE_CZ + deckPosts[i][1],
      color: 0x8f6236,
    });
  }
  deckPost.dispose();

  const tableTop = new THREE.BoxGeometry(2.6, 0.14, 1.25);
  pushTransformedPart(THREE, shrineWoodParts, tableTop, { x: TREE_CX - 2.2, y: treeBaseY + 1.08, z: TREE_CZ + 8.7, color: 0xc9945c });
  tableTop.dispose();
  const tableBench = new THREE.BoxGeometry(2.6, 0.12, 0.45);
  pushTransformedPart(THREE, shrineWoodParts, tableBench, { x: TREE_CX - 2.2, y: treeBaseY + 0.68, z: TREE_CZ + 7.75, color: 0xb8824c });
  pushTransformedPart(THREE, shrineWoodParts, tableBench, { x: TREE_CX - 2.2, y: treeBaseY + 0.68, z: TREE_CZ + 9.65, color: 0xb8824c });
  tableBench.dispose();
  const tableLeg = new THREE.BoxGeometry(0.16, 0.76, 1.9);
  pushTransformedPart(THREE, shrineWoodParts, tableLeg, { x: TREE_CX - 3.1, y: treeBaseY + 0.68, z: TREE_CZ + 8.7, color: 0x855a32 });
  pushTransformedPart(THREE, shrineWoodParts, tableLeg, { x: TREE_CX - 1.3, y: treeBaseY + 0.68, z: TREE_CZ + 8.7, color: 0x855a32 });
  tableLeg.dispose();

  // (d) Charming Highland Lake Wooden Pier extending over the sparkling turquoise water!
  {
    const pierDeckGeo = new THREE.BoxGeometry(4.4, 0.32, PIER_LEN + 1.2);
    const pmx = (PIER_X0 + PIER_X1) * 0.5;
    const pmz = (PIER_Z0 + PIER_Z1) * 0.5;
    pushTransformedPart(THREE, shrineWoodParts, pierDeckGeo, {
      x: pmx,
      y: PIER_DECK_Y - 0.16,
      z: pmz,
      ry: PIER_YAW,
      color: 0xb98552,
    });
    pierDeckGeo.dispose();

    // Wider scenic viewing deck at the pier head
    const headDeckGeo = new THREE.BoxGeometry(6.8, 0.34, 5.2);
    pushTransformedPart(THREE, shrineWoodParts, headDeckGeo, {
      x: PIER_X1,
      y: PIER_DECK_Y - 0.15,
      z: PIER_Z1,
      ry: PIER_YAW,
      color: 0xc4905a,
    });
    headDeckGeo.dispose();

    // Sturdy timber pilings driven deep into the lakebed + side mooring posts
    const pilingGeo = new THREE.CylinderGeometry(0.22, 0.26, 4.6, 6);
    const pierPerpX = -PIER_DZ;
    const pierPerpZ = PIER_DX;
    const pilingSteps = 7;
    for (let i = 0; i <= pilingSteps; i++) {
      const along = (i / pilingSteps) * PIER_LEN;
      const halfSpan = i === pilingSteps ? 3.1 : 1.95;
      for (let side = -1; side <= 1; side += 2) {
        const px = PIER_X0 + PIER_DX * along + pierPerpX * side * halfSpan;
        const pz = PIER_Z0 + PIER_DZ * along + pierPerpZ * side * halfSpan;
        pushTransformedPart(THREE, shrineWoodParts, pilingGeo, {
          x: px,
          y: PIER_DECK_Y - 1.35,
          z: pz,
          color: 0x764f2c,
        });
      }
    }
    pilingGeo.dispose();

    // Wooden railing beams along pier sides
    const railBeamGeo = new THREE.BoxGeometry(0.14, 0.14, PIER_LEN - 2.6);
    for (let side = -1; side <= 1; side += 2) {
      const rx = PIER_X0 + PIER_DX * (PIER_LEN * 0.44) + pierPerpX * side * 1.95;
      const rz = PIER_Z0 + PIER_DZ * (PIER_LEN * 0.44) + pierPerpZ * side * 1.95;
      pushTransformedPart(THREE, shrineWoodParts, railBeamGeo, {
        x: rx,
        y: PIER_DECK_Y + 0.85,
        z: rz,
        ry: PIER_YAW,
        color: 0x9b6d40,
      });
    }
    railBeamGeo.dispose();
  }

  const shrineStoneGeo = trackGeo(mergeBufferGeometries(THREE, shrineStoneParts));
  const shrineWoodGeo = trackGeo(mergeBufferGeometries(THREE, shrineWoodParts));
  for (let i = 0; i < shrineStoneParts.length; i++) shrineStoneParts[i].dispose();
  for (let i = 0; i < shrineWoodParts.length; i++) shrineWoodParts[i].dispose();

  const shrineStoneMat = makeToonOrStd(0xffffff, { vertexColors: true, roughness: 0.84, metalness: 0.02 });
  const shrineWoodMat = makeToonOrStd(0xffffff, { vertexColors: true, roughness: 0.82, metalness: 0.02 });

  const shrineStoneMesh = new THREE.Mesh(shrineStoneGeo, shrineStoneMat);
  shrineStoneMesh.castShadow = true;
  shrineStoneMesh.receiveShadow = true;
  realmGroup.add(shrineStoneMesh);

  const shrineWoodMesh = new THREE.Mesh(shrineWoodGeo, shrineWoodMat);
  shrineWoodMesh.castShadow = true;
  shrineWoodMesh.receiveShadow = true;
  realmGroup.add(shrineWoodMesh);

  // Tiny Glowing Green-Gold & Blossom Breeze-Wisps orbiting gently around EACH of the 3 Giant Sacred Trees (260 particles)
  const wispCount = 260;
  const wispPos = new Float32Array(wispCount * 3);
  const wispCol = new Float32Array(wispCount * 3);
  const wispOrbit = [];
  const rngWisp = mulberry32(88421);
  const wispTrees = [
    { x: TREE_CX, y: treeBaseY, z: TREE_CZ, rad: 15.0, h: 17.0, col: 0x8dff9a, count: 100 },
    { x: BLOSSOM_OAK_CX, y: blossomBaseY, z: BLOSSOM_OAK_CZ, rad: 19.0, h: 22.0, col: 0xffd2ea, count: 90 },
    { x: ANCIENT_WILLOW_CX, y: ancientWillowBaseY, z: ANCIENT_WILLOW_CZ, rad: 15.5, h: 16.5, col: 0x94ffca, count: 70 },
  ];
  let wispIdx = 0;
  for (let ti = 0; ti < wispTrees.length; ti++) {
    const wt = wispTrees[ti];
    _c.setHex(wt.col);
    for (let k = 0; k < wt.count && wispIdx < wispCount; k++) {
      const a = rngWisp() * Math.PI * 2;
      const rad = 3.5 + rngWisp() * wt.rad;
      const baseY = wt.y + 1.4 + rngWisp() * wt.h;
      const speed = (0.045 + rngWisp() * 0.045) * (k % 2 === 0 ? 1 : -1);
      const phase = rngWisp() * Math.PI * 2;
      wispOrbit.push({ cx: wt.x, cz: wt.z, baseY, rad, angle0: a, speed, phase });
      wispPos[wispIdx * 3] = wt.x + Math.cos(a) * rad;
      wispPos[wispIdx * 3 + 1] = baseY;
      wispPos[wispIdx * 3 + 2] = wt.z + Math.sin(a) * rad;
      wispCol[wispIdx * 3] = _c.r;
      wispCol[wispIdx * 3 + 1] = _c.g;
      wispCol[wispIdx * 3 + 2] = _c.b;
      wispIdx++;
    }
  }
  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  wispGeo.setAttribute('color', new THREE.BufferAttribute(wispCol, 3));
  trackGeo(wispGeo);
  const wispMat = trackMat(
    new THREE.PointsMaterial({
      map: dandelionTex,
      vertexColors: true,
      size: 0.68,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const wispPoints = new THREE.Points(wispGeo, wispMat);
  wispPoints.frustumCulled = false;
  realmGroup.add(wispPoints);

  // 5. Meadow groves: keep the main views and open pastures clear.
  // Sightline & landmark clearance guard keeps Spawn vista, 3 Giant Trees, 4 Windmills, 2 Lakes & Stone Circle clear!
  function isClearForTree(lx, lz, allowPondShore = false) {
    const r = Math.hypot(lx, lz);
    if (r > realmRadius - 14) return false;
    // Keep Return Portal, Spawn & southern entrance completely clear
    if (Math.hypot(lx, lz - 52) < 16) return false;
    if (Math.hypot(lx, lz - 38) < 15) return false;
    // Keep sweeping central sightline corridor from Spawn (0,38) -> Great Tree (0,-44) crisp & open!
    if (lz > -34 && lz < 42 && Math.abs(lx - mainPathCenterX(lz)) < 13.5) return false;
    // Keep all 3 Giant Sacred Tree sanctuary rings clear
    if (Math.hypot(lx - TREE_CX, lz - TREE_CZ) < 23.5) return false;
    if (Math.hypot(lx - BLOSSOM_OAK_CX, lz - BLOSSOM_OAK_CZ) < 28.0) return false;
    if (Math.hypot(lx - ANCIENT_WILLOW_CX, lz - ANCIENT_WILLOW_CZ) < 22.0) return false;
    // Keep all 4 Windmill hilltops & Spawn->East Windmill sightline clear
    for (let wi = 0; wi < WINDMILLS.length; wi++) {
      if (Math.hypot(lx - WINDMILLS[wi].x, lz - WINDMILLS[wi].z) < 19.5 * WINDMILLS[wi].scale) return false;
    }
    if (lx > 8 && lx < 58 && lz > -28 && lz < 24) {
      const u = clamp((lx - 0) / 62, 0, 1);
      const lineZ = lerp(38, -28, u);
      if (Math.abs(lz - lineZ) < 9.5) return false;
    }
    // Keep Celtic Standing-Stone Circle open & ceremonial
    if (Math.hypot(lx - STONE_CIRCLE_CX, lz - STONE_CIRCLE_CZ) < 30.0) return false;
    // West Crystal Pond water clearance
    const pDist = Math.hypot((lx - POND_CX) / 1.16, (lz - POND_CZ) / 0.90);
    if (allowPondShore) {
      if (pDist < 17.8) return false;
    } else {
      if (pDist < 23.5) return false;
    }
    // Highland Lake water clearance + Pier approach clearance
    const l2dx = lx - LAKE2_CX;
    const l2dz = lz - LAKE2_CZ;
    const l2Dist = Math.hypot(l2dx / 1.08, l2dz / 0.94);
    const l2Rad = highlandLakeRadAt(Math.atan2(l2dz, l2dx));
    if (allowPondShore) {
      if (l2Dist < l2Rad + 1.5) return false;
    } else {
      if (l2Dist < l2Rad + 8.5) return false;
    }
    if (Math.hypot(lx - PIER_X0, lz - PIER_Z0) < 12.0) return false;
    // Keep all footpaths & countryside trails clear
    if (distToMeadowPath(lx, lz) < 5.6) return false;
    return true;
  }

  // 6. DENSE WIND-WAVING TALL EMERALD GRASS (4,800 tufts) & COLORFUL WILDFLOWER SEA (2,400 clusters) = 7,200!
  function isClearForFlora(fx, fz) {
    if (distToMeadowPath(fx, fz) < 2.55) return false;
    if (Math.hypot(fx, fz - 52) < 9.5) return false;
    if (Math.hypot(fx - TREE_CX, fz - TREE_CZ) < 11.2) return false;
    if (Math.hypot(fx - BLOSSOM_OAK_CX, fz - BLOSSOM_OAK_CZ) < 12.5) return false;
    if (Math.hypot(fx - ANCIENT_WILLOW_CX, fz - ANCIENT_WILLOW_CZ) < 9.5) return false;
    for (let wi = 0; wi < WINDMILLS.length; wi++) {
      if (Math.hypot(fx - WINDMILLS[wi].x, fz - WINDMILLS[wi].z) < 8.5 * WINDMILLS[wi].scale) return false;
    }
    if (Math.hypot(fx - STONE_CIRCLE_CX, fz - STONE_CIRCLE_CZ) < 5.5) return false;
    if (Math.hypot((fx - POND_CX) / 1.16, (fz - POND_CZ) / 0.90) < 19.2) return false;
    const l2dx = fx - LAKE2_CX;
    const l2dz = fz - LAKE2_CZ;
    const l2Dist = Math.hypot(l2dx / 1.08, l2dz / 0.94);
    if (l2Dist < highlandLakeRadAt(Math.atan2(l2dz, l2dx)) + 2.2) return false;
    return true;
  }

  const vegetation = createForestVegetation({
    THREE, realmGroup, terrainGeo, outerTerrainGeo, meadowHills:hills,
    isTreeSpotClear:isClearForTree, isTrail:(x,z) => !isClearForFlora(x,z),
    GLTFLoader:ctx.GLTFLoader, grassModels:ctx.grassModels, makeGrassMaterial:ctx.makeGrassMaterial,
    randomSource:mulberry32, radius:realmRadius,
  });
  const sacredTrees = [
    [TREE_CX, treeBaseY, TREE_CZ, 47, 39, 0],
    [BLOSSOM_OAK_CX, blossomBaseY, BLOSSOM_OAK_CZ, 55, 47, 2.2],
    [ANCIENT_WILLOW_CX, ancientWillowBaseY, ANCIENT_WILLOW_CZ, 43, 37, 4.8],
  ];
  let hillsRequested = false;

  const grassParts = [];
  const bladeSpec = [
    [-0.22, 0.0, 0.14, 0.0, 0.18, 0.95],
    [0.24, 0.0, -0.10, 1.1, -0.16, 1.05],
    [0.02, 0.0, 0.22, 2.2, 0.12, 0.88],
    [-0.14, 0.0, -0.20, 0.6, -0.20, 1.12],
    [0.16, 0.0, 0.18, 1.8, 0.15, 0.92],
    [0.0, 0.0, 0.0, 2.6, 0.05, 1.18],
  ];
  for (let i = 0; i < bladeSpec.length; i++) {
    const [bx, by, bz, ry, tilt, bh] = bladeSpec[i];
    const blade = new THREE.ConeGeometry(0.10, bh, 3);
    blade.translate(0, bh * 0.5, 0);
    paintGeometryGradientY(THREE, blade, 0x426634, 0xb7d269, 0, bh);
    pushTransformedPart(THREE, grassParts, blade, { x: bx, y: by, z: bz, ry, rz: tilt, sz: 0.35 });
    blade.dispose();
  }
  const grassTuftGeo = trackGeo(mergeBufferGeometries(THREE, grassParts));
  for (let i = 0; i < grassParts.length; i++) grassParts[i].dispose();

  const grassWindMat = trackMat(createWindGrassMaterial(THREE, 0.28, 0.18));
  const grassTarget = 4800;
  const grassIM = new THREE.InstancedMesh(grassTuftGeo, grassWindMat, grassTarget);
  const rngGrass = mulberry32(202607);
  const grassTints = [0xffffff, 0xe8ffd8, 0xf6ffd6, 0xd8f8cc, 0xffffe0];
  let grassCount = 0;

  for (let tries = 0; tries < 14000 && grassCount < grassTarget; tries++) {
    // 1,800 lush dense tufts in the inner 145m spawn vista + 3,000 sweeping across r = 135..625m!
    const isInner = grassCount < 1800;
    const rad = isInner
      ? Math.sqrt(rngGrass()) * 142.0
      : 132.0 + Math.sqrt(rngGrass()) * 495.0;
    const ang = rngGrass() * Math.PI * 2;
    const gx = Math.cos(ang) * rad;
    const gz = Math.sin(ang) * rad;
    if (!isClearForFlora(gx, gz)) continue;
    const gy = localTerrainH(gx, gz);
    if (gy < 0.25) continue;

    const sc = (isInner ? 0.4 + rngGrass() * 0.58 : 0.62 + rngGrass() * 0.84);
    _p.set(gx, gy - 0.08, gz);
    _e.set(0, rngGrass() * Math.PI * 2, 0);
    _q.setFromEuler(_e);
    _s.set(sc * 1.18, sc * (0.85 + rngGrass() * 0.48), sc * 1.18);
    _m.compose(_p, _q, _s);
    grassIM.setMatrixAt(grassCount, _m);
    _c.setHex(grassTints[grassCount % grassTints.length]);
    grassIM.setColorAt(grassCount, _c);
    grassCount++;
  }
  grassIM.count = grassCount;
  grassIM.instanceMatrix.needsUpdate = true;
  if (grassIM.instanceColor) grassIM.instanceColor.needsUpdate = true;
  realmGroup.add(grassIM);

  // Build colorful wildflower cluster geometry (5 slender stems + open blooming crowns)
  const flowerParts = [];
  const flOffsets = [
    [0.0, 0.0, 0.92],
    [0.26, 0.16, 0.78],
    [-0.24, 0.18, 0.82],
    [0.18, -0.22, 0.74],
    [-0.20, -0.20, 0.86],
  ];
  for (let i = 0; i < flOffsets.length; i++) {
    const [fx, fz, fh] = flOffsets[i];
    const stem = new THREE.CylinderGeometry(0.025, 0.035, fh, 3, 1, true);
    stem.translate(0, fh * 0.5, 0);
    paintGeometrySolidColor(THREE, stem, 0x42a84a);
    pushTransformedPart(THREE, flowerParts, stem, { x: fx, z: fz });
    stem.dispose();

    const bloom = new THREE.OctahedronGeometry(0.16, 0);
    paintGeometrySolidColor(THREE, bloom, 0xffffff);
    pushTransformedPart(THREE, flowerParts, bloom, {
      x: fx,
      y: fh + 0.04,
      z: fz,
      sx: 1.25,
      sy: 0.65,
      sz: 1.25,
      ry: i * 0.9,
    });
    bloom.dispose();
  }
  const flowerClusterGeo = trackGeo(mergeBufferGeometries(THREE, flowerParts));
  for (let i = 0; i < flowerParts.length; i++) flowerParts[i].dispose();

  const flowerWindMat = trackMat(createWindGrassMaterial(THREE, 0.24, 0.22));
  const flowerTarget = 2400;
  const flowerIM = new THREE.InstancedMesh(flowerClusterGeo, flowerWindMat, flowerTarget);
  const rngFl = mulberry32(509183);
  const flowerPalette = [0xffe44a, 0xffffff, 0x70d8ff, 0xcfa4ff, 0xffe44a, 0xffffff, 0xffa8cc];
  let flowerCount = 0;

  for (let tries = 0; tries < 8000 && flowerCount < flowerTarget; tries++) {
    const isInner = flowerCount < 900;
    const rad = isInner
      ? Math.sqrt(rngFl()) * 134.0
      : 126.0 + Math.sqrt(rngFl()) * 490.0;
    const ang = rngFl() * Math.PI * 2;
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    if (!isClearForFlora(fx, fz)) continue;
    const fy = localTerrainH(fx, fz);
    if (fy < 0.25) continue;

    // Group wildflower colors into sweeping painterly hilltop drifts!
    const freq = isInner ? 0.048 : 0.016;
    const patchIdx = Math.abs(Math.floor(Math.sin(fx * freq) * 3.5 + Math.cos(fz * freq) * 3.5)) % flowerPalette.length;
    const sc = isInner ? (0.82 + rngFl() * 0.68) : (1.12 + rngFl() * 0.92);
    _p.set(fx, fy - 0.05, fz);
    _e.set(0, rngFl() * Math.PI * 2, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    flowerIM.setMatrixAt(flowerCount, _m);
    _c.setHex(flowerPalette[patchIdx]);
    flowerIM.setColorAt(flowerCount, _c);
    flowerCount++;
  }
  flowerIM.count = flowerCount;
  flowerIM.instanceMatrix.needsUpdate = true;
  if (flowerIM.instanceColor) flowerIM.instanceColor.needsUpdate = true;
  realmGroup.add(flowerIM);

  // 7. FOUR ENTERABLE TURNING WHITE-AND-TIMBER MEADOW WINDMILLS (26-32m tall) via InstancedMesh + animated sails & cutaway!
  //    Locations: (+62, -28), (-280, +140), (+310, +210), (-140, -420)
  houseSys = createRealmHouseSystem({
    THREE,
    realmId: 'meadow',
    realmGroup,
    centerX: cX,
    centerZ: cZ,
    floorY: fY,
    doorTheme: 'meadow',
    streamThemes: ['meadow'],
    lightColor: 0xffc86a,
    lightIntensity: 2.6,
    lightRange: 22,
  });

  const millWallParts = [];
  const millTimberParts = [];
  const millUpperCutParts = [];

  // Ground-floor hollow octagonal millhouse base (y = -1.2 .. 4.6) with open front +Z doorway!
  const mFloorSlab = new THREE.CylinderGeometry(4.95, 5.45, 1.5, 8);
  pushTransformedPart(THREE, millWallParts, mFloorSlab, { y: -0.45, color: 0xcbc2b0 });
  mFloorSlab.dispose();
  const mSegWall = new THREE.BoxGeometry(3.98, 4.4, 0.56);
  const mWallApothem = 4.92 * Math.cos(Math.PI / 8) - 0.24;
  for (let k = 1; k < 8; k++) {
    const ang = (k * Math.PI) / 4;
    pushTransformedPart(THREE, millWallParts, mSegWall, {
      x: Math.sin(ang) * mWallApothem,
      y: 2.45,
      z: Math.cos(ang) * mWallApothem,
      ry: ang,
      color: 0xd9d1c0,
    });
  }
  mSegWall.dispose();
  // Front +Z doorway jambs & lintel (2.05m wide x 3.05m tall arched timber entrance!)
  const mFrontJamb = new THREE.BoxGeometry(1.05, 3.15, 0.58);
  pushTransformedPart(THREE, millWallParts, mFrontJamb, { x: -1.52, y: 1.85, z: mWallApothem, color: 0xd9d1c0 });
  pushTransformedPart(THREE, millWallParts, mFrontJamb, { x: 1.52, y: 1.85, z: mWallApothem, color: 0xd9d1c0 });
  mFrontJamb.dispose();
  const mFrontLintel = new THREE.BoxGeometry(4.12, 1.35, 0.58);
  pushTransformedPart(THREE, millWallParts, mFrontLintel, { x: 0, y: 4.0, z: mWallApothem, color: 0xd9d1c0 });
  mFrontLintel.dispose();

  // Arched timber doorway surround on front +Z face
  const mFramePost = new THREE.BoxGeometry(0.24, 3.15, 0.66);
  pushTransformedPart(THREE, millTimberParts, mFramePost, { x: -1.08, y: 1.85, z: mWallApothem + 0.04, color: 0x6b4322 });
  pushTransformedPart(THREE, millTimberParts, mFramePost, { x: 1.08, y: 1.85, z: mWallApothem + 0.04, color: 0x6b4322 });
  mFramePost.dispose();
  const mFrameTop = new THREE.BoxGeometry(2.42, 0.30, 0.68);
  pushTransformedPart(THREE, millTimberParts, mFrameTop, { x: 0, y: 3.42, z: mWallApothem + 0.04, color: 0x6b4322 });
  mFrameTop.dispose();

  // Upper windmill tower, balcony, windows, conical roof & hub merged into 1 cutaway InstancedMesh (+1 DC for all 4!)
  const mTower = new THREE.CylinderGeometry(3.2, 4.72, 13.0, 12);
  pushColoredPart(THREE, millUpperCutParts, mTower, { y: 11.1, color: 0xfbf6ea, shadeY: true });
  mTower.dispose();

  const mBalcony = new THREE.CylinderGeometry(4.3, 4.1, 0.36, 12);
  pushColoredPart(THREE, millUpperCutParts, mBalcony, { y: 12.2, color: 0x8a5b32 });
  mBalcony.dispose();
  const mRail = new THREE.TorusGeometry(4.15, 0.11, 6, 24);
  pushColoredPart(THREE, millUpperCutParts, mRail, { y: 13.15, rx: Math.PI * 0.5, color: 0x764c28 });
  mRail.dispose();
  const mPost = new THREE.CylinderGeometry(0.09, 0.09, 1.0, 5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pushColoredPart(THREE, millUpperCutParts, mPost, {
      x: Math.cos(a) * 4.12,
      y: 12.7,
      z: Math.sin(a) * 4.12,
      color: 0x764c28,
    });
  }
  mPost.dispose();

  const mBand = new THREE.TorusGeometry(4.55, 0.16, 6, 24);
  pushColoredPart(THREE, millUpperCutParts, mBand, { y: 6.4, rx: Math.PI * 0.5, color: 0x6c4626 });
  mBand.dispose();
  const mWin = new THREE.BoxGeometry(1.15, 1.55, 0.35);
  pushColoredPart(THREE, millUpperCutParts, mWin, { y: 8.6, z: 4.15, color: 0x4b7496 });
  pushColoredPart(THREE, millUpperCutParts, mWin, { x: 4.15, y: 8.6, z: 0, ry: Math.PI * 0.5, color: 0x4b7496 });
  pushColoredPart(THREE, millUpperCutParts, mWin, { x: -4.15, y: 8.6, z: 0, ry: Math.PI * 0.5, color: 0x4b7496 });
  mWin.dispose();

  const mRoof = new THREE.ConeGeometry(3.85, 4.4, 12);
  pushColoredPart(THREE, millUpperCutParts, mRoof, { y: 19.6, color: 0xb65238, shadeY: true });
  mRoof.dispose();
  const mSpire = new THREE.CylinderGeometry(0.08, 0.16, 1.8, 6);
  pushColoredPart(THREE, millUpperCutParts, mSpire, { y: 22.3, color: 0xdca84a });
  mSpire.dispose();
  const mHubBox = new THREE.CylinderGeometry(0.68, 0.82, 2.2, 8);
  pushColoredPart(THREE, millUpperCutParts, mHubBox, { y: 16.0, z: 3.3, rx: Math.PI * 0.5, color: 0x664022 });
  mHubBox.dispose();

  const millWallGeo = trackGeo(mergeBufferGeometries(THREE, millWallParts));
  const millTimberGeo = trackGeo(mergeBufferGeometries(THREE, millTimberParts));
  const millUpperCutGeo = trackGeo(mergeColoredGeometries(THREE, millUpperCutParts));
  for (let i = 0; i < millWallParts.length; i++) millWallParts[i].dispose();
  for (let i = 0; i < millTimberParts.length; i++) millTimberParts[i].dispose();
  for (let i = 0; i < millUpperCutParts.length; i++) millUpperCutParts[i].dispose();

  const windmillCount = WINDMILLS.length;
  const millWallIM = new THREE.InstancedMesh(millWallGeo, shrineStoneMat, windmillCount);
  const millTimberIM = new THREE.InstancedMesh(millTimberGeo, shrineWoodMat, windmillCount);
  const millUpperMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
  const millUpperCutIM = new THREE.InstancedMesh(millUpperCutGeo, millUpperMat, windmillCount);
  millWallIM.castShadow = true;
  millWallIM.receiveShadow = true;
  millTimberIM.castShadow = true;
  millUpperCutIM.castShadow = true;
  millUpperCutIM.frustumCulled = false;

  const sailWoodParts = [];
  const sailCanvasParts = [];
  const hubCap = new THREE.CylinderGeometry(0.75, 0.75, 0.65, 10);
  pushTransformedPart(THREE, sailWoodParts, hubCap, { rx: Math.PI * 0.5, color: 0x5c381c });
  hubCap.dispose();

  const sparGeo = new THREE.BoxGeometry(0.28, 10.2, 0.24);
  const rungGeo = new THREE.BoxGeometry(2.15, 0.12, 0.14);
  const canvasGeo = new THREE.BoxGeometry(1.88, 7.6, 0.06);

  for (let b = 0; b < 4; b++) {
    const ba = (b / 4) * Math.PI * 2;
    const cosA = Math.cos(ba);
    const sinA = Math.sin(ba);

    pushTransformedPart(THREE, sailWoodParts, sparGeo, {
      x: -sinA * 5.1,
      y: cosA * 5.1,
      rz: ba,
      color: 0x744926,
    });
    for (let rIdx = 0; rIdx < 6; rIdx++) {
      const dist = 2.6 + rIdx * 1.42;
      const offX = 0.82;
      pushTransformedPart(THREE, sailWoodParts, rungGeo, {
        x: cosA * offX - sinA * dist,
        y: sinA * offX + cosA * dist,
        rz: ba,
        color: 0x865630,
      });
    }
    pushTransformedPart(THREE, sailCanvasParts, canvasGeo, {
      x: cosA * 0.92 - sinA * 6.0,
      y: sinA * 0.92 + cosA * 6.0,
      z: 0.09,
      rz: ba,
      color: 0xfff8e6,
    });
  }
  sparGeo.dispose();
  rungGeo.dispose();
  canvasGeo.dispose();

  const sailWoodGeo = trackGeo(mergeBufferGeometries(THREE, sailWoodParts));
  const sailCanvasGeo = trackGeo(mergeBufferGeometries(THREE, sailCanvasParts));
  for (let i = 0; i < sailWoodParts.length; i++) sailWoodParts[i].dispose();
  for (let i = 0; i < sailCanvasParts.length; i++) sailCanvasParts[i].dispose();

  const sailCanvasMat = makeToonOrStd(0xfff9ea, { roughness: 0.72, metalness: 0.0, side: THREE.DoubleSide });
  const millSailWoodIM = new THREE.InstancedMesh(sailWoodGeo, shrineWoodMat, windmillCount);
  const millSailCanvasIM = new THREE.InstancedMesh(sailCanvasGeo, sailCanvasMat, windmillCount);
  millSailWoodIM.castShadow = true;
  millSailCanvasIM.castShadow = true;

  const WINDMILL_NAMES = [
    'East Meadow Windmill',
    'West Ridge Windmill',
    'South Pasture Windmill',
    'North Highland Windmill',
  ];
  const windmillAnim = [];
  for (let wi = 0; wi < windmillCount; wi++) {
    const wm = WINDMILLS[wi];
    const baseY = localTerrainH(wm.x, wm.z);
    const sc = wm.scale;
    _p.set(wm.x, baseY, wm.z);
    _e.set(0, wm.yaw, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    millWallIM.setMatrixAt(wi, _m);
    millTimberIM.setMatrixAt(wi, _m);
    millUpperCutIM.setMatrixAt(wi, _m);
    const savedUpperMat = _m.clone();

    const hubX = wm.x + Math.sin(wm.yaw) * (4.35 * sc);
    const hubY = baseY + 16.0 * sc;
    const hubZ = wm.z + Math.cos(wm.yaw) * (4.35 * sc);
    windmillAnim.push({
      hubX,
      hubY,
      hubZ,
      yaw: wm.yaw,
      scale: sc,
      speed: wm.speed,
      phase: wm.phase,
    });

    // Register enterable millhouse with octagonal hollow walls, swinging arched door & upper cutaway!
    houseSys.addHouse({
      id: `meadow_windmill_${wi}`,
      name: WINDMILL_NAMES[wi] || `Hill Windmill ${wi + 1}`,
      theme: 'meadow',
      x: wm.x,
      z: wm.z,
      baseY,
      floorOffsetY: 0.30 * sc,
      yaw: wm.yaw,
      shape: 'oct',
      radius: 4.92 * sc,
      wallHeight: 4.6 * sc,
      roofHeight: 19.0 * sc,
      wallThick: 0.48 * sc,
      doorWidth: 2.0 * sc,
      doorHeight: 3.0 * sc,
      doorStyle: 'swing',
      interiorScale: [sc, sc, sc],
      cutawayTarget: { type: 'instanced', mesh: millUpperCutIM, index: wi, matrix: savedUpperMat },
    });
  }
  millWallIM.instanceMatrix.needsUpdate = true;
  millTimberIM.instanceMatrix.needsUpdate = true;
  millUpperCutIM.instanceMatrix.needsUpdate = true;
  houseSys.finalize();
  realmGroup.add(millWallIM, millTimberIM, millUpperCutIM, millSailWoodIM, millSailCanvasIM);

  // 8. TWO SPARKLING TURQUOISE MEADOW LAKES:
  //    (a) West Crystal Pond (-46, -16) with Stepping Stones
  //    (b) Large Crystal Emerald Highland Lake (+236, -248) with Wooden Pier, Lily Pads & Water-Lilies
  const pondWaterGeo = trackGeo(new THREE.PlaneGeometry(45, 36, 28, 24));
  pondWaterGeo.rotateX(-Math.PI * 0.5);
  const pondWaterMat = trackMat(createCrystalPondWaterMaterial(THREE));
  const pondWaterMesh = new THREE.Mesh(pondWaterGeo, pondWaterMat);
  pondWaterMesh.position.set(POND_CX, POND_WATER_Y, POND_CZ);
  realmGroup.add(pondWaterMesh);

  const highlandLakeWaterGeo = trackGeo(new THREE.PlaneGeometry(118, 102, 36, 32));
  highlandLakeWaterGeo.rotateX(-Math.PI * 0.5);
  const highlandLakeWaterMesh = new THREE.Mesh(highlandLakeWaterGeo, pondWaterMat);
  highlandLakeWaterMesh.position.set(LAKE2_CX, LAKE2_WATER_Y, LAKE2_CZ);
  realmGroup.add(highlandLakeWaterMesh);

  // Flat warm stepping stones + mossy shore boulders around BOTH lakes
  const pondStoneParts = [];
  const stepStoneGeo = new THREE.CylinderGeometry(1.0, 1.15, 0.75, 8);
  for (let i = 0; i < POND_STEPPING_STONES.length; i++) {
    const [sx, sz, sr] = POND_STEPPING_STONES[i];
    pushTransformedPart(THREE, pondStoneParts, stepStoneGeo, {
      x: sx,
      y: POND_WATER_Y - 0.18,
      z: sz,
      sx: sr,
      sy: 1.0,
      sz: sr * 0.88,
      ry: i * 0.8,
      color: i % 2 === 0 ? 0xddd4c0 : 0xd2c9b4,
    });
  }
  stepStoneGeo.dispose();

  const shoreBoulderGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const rngShore = mulberry32(72819);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.2;
    const rad = 17.5 + rngShore() * 2.5;
    const bx = POND_CX + Math.cos(a) * rad * 1.14;
    const bz = POND_CZ + Math.sin(a) * rad * 0.88;
    const by = localTerrainH(bx, bz);
    pushTransformedPart(THREE, pondStoneParts, shoreBoulderGeo, {
      x: bx,
      y: by + 0.22,
      z: bz,
      sx: 0.9 + rngShore() * 0.9,
      sy: 0.45 + rngShore() * 0.45,
      sz: 0.9 + rngShore() * 0.9,
      ry: rngShore() * Math.PI * 2,
      color: i % 3 === 0 ? 0x98ad8a : 0xc6beb0,
    });
  }
  // Highland Lake scenic mossy shoreline boulders
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + 0.14;
    const rad = highlandLakeRadAt(a) + 1.5 + rngShore() * 4.2;
    const bx = LAKE2_CX + Math.cos(a) * rad * 1.08;
    const bz = LAKE2_CZ + Math.sin(a) * rad * 0.94;
    if (Math.hypot(bx - PIER_X0, bz - PIER_Z0) < 9.0) continue;
    const by = localTerrainH(bx, bz);
    pushTransformedPart(THREE, pondStoneParts, shoreBoulderGeo, {
      x: bx,
      y: by + 0.35,
      z: bz,
      sx: 1.3 + rngShore() * 1.4,
      sy: 0.55 + rngShore() * 0.65,
      sz: 1.3 + rngShore() * 1.4,
      ry: rngShore() * Math.PI * 2,
      color: i % 3 === 0 ? 0x8ea884 : 0xc4bcb0,
    });
  }
  shoreBoulderGeo.dispose();
  const pondStoneGeo = trackGeo(mergeBufferGeometries(THREE, pondStoneParts));
  for (let i = 0; i < pondStoneParts.length; i++) pondStoneParts[i].dispose();

  const pondStoneMesh = new THREE.Mesh(pondStoneGeo, shrineStoneMat);
  pondStoneMesh.receiveShadow = true;
  realmGroup.add(pondStoneMesh);

  // Floating Emerald Lily Pads (96) & Blooming Pink/White Water-Lilies (48) across BOTH lakes!
  const lilyPadGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 0.05, 10, 1, false, 0.18, Math.PI * 1.84));
  const lilyPadMat = makeToonOrStd(0x3ab654, { roughness: 0.65, metalness: 0.0 });
  const lilyPadCount = 96;
  const lilyPadIM = new THREE.InstancedMesh(lilyPadGeo, lilyPadMat, lilyPadCount);

  const lotusParts = [];
  const lPet = new THREE.ConeGeometry(0.14, 0.36, 4);
  for (let k = 0; k < 6; k++) {
    const ka = (k / 6) * Math.PI * 2;
    pushTransformedPart(THREE, lotusParts, lPet, {
      x: Math.cos(ka) * 0.16,
      y: 0.14,
      z: Math.sin(ka) * 0.16,
      rx: Math.sin(ka) * 0.72,
      rz: -Math.cos(ka) * 0.72,
      color: 0xffffff,
    });
  }
  lPet.dispose();
  const lCore = new THREE.SphereGeometry(0.10, 6, 5);
  pushTransformedPart(THREE, lotusParts, lCore, { y: 0.14, color: 0xffe45c });
  lCore.dispose();
  const waterLilyGeo = trackGeo(mergeBufferGeometries(THREE, lotusParts));
  for (let i = 0; i < lotusParts.length; i++) lotusParts[i].dispose();

  const waterLilyMat = makeToonOrStd(0xffffff, { vertexColors: true, roughness: 0.52, metalness: 0.0 });
  const waterLilyCount = 48;
  const waterLilyIM = new THREE.InstancedMesh(waterLilyGeo, waterLilyMat, waterLilyCount);

  const rngLily = mulberry32(99104);
  const lilyPosList = [];
  // 36 lily pads on West Crystal Pond
  for (let i = 0; i < 36; i++) {
    const a = rngLily() * Math.PI * 2;
    const rad = 2.8 + Math.sqrt(rngLily()) * 11.5;
    const lx = POND_CX + Math.cos(a) * rad * 1.05;
    const lz = POND_CZ + Math.sin(a) * rad * 0.78;
    const sc = 0.72 + rngLily() * 0.65;
    _p.set(lx, POND_WATER_Y + 0.04, lz);
    _e.set(0, rngLily() * Math.PI * 2, 0);
    _q.setFromEuler(_e);
    _s.set(sc, 1, sc);
    _m.compose(_p, _q, _s);
    lilyPadIM.setMatrixAt(i, _m);
    lilyPosList.push([lx, POND_WATER_Y + 0.06, lz, sc]);
  }
  // 60 lily pads on Crystal Emerald Highland Lake
  for (let i = 36; i < lilyPadCount; i++) {
    const a = rngLily() * Math.PI * 2;
    const rad = 5.5 + Math.sqrt(rngLily()) * 31.0;
    const lx = LAKE2_CX + Math.cos(a) * rad * 1.02;
    const lz = LAKE2_CZ + Math.sin(a) * rad * 0.86;
    const sc = 0.92 + rngLily() * 0.82;
    _p.set(lx, LAKE2_WATER_Y + 0.05, lz);
    _e.set(0, rngLily() * Math.PI * 2, 0);
    _q.setFromEuler(_e);
    _s.set(sc, 1, sc);
    _m.compose(_p, _q, _s);
    lilyPadIM.setMatrixAt(i, _m);
    lilyPosList.push([lx, LAKE2_WATER_Y + 0.07, lz, sc]);
  }
  lilyPadIM.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < waterLilyCount; i++) {
    const [lx, ly, lz, sc] = lilyPosList[i * 2];
    _p.set(lx, ly, lz);
    _e.set(0, i * 1.1, 0);
    _q.setFromEuler(_e);
    _s.set(sc * 0.95, sc * 0.95, sc * 0.95);
    _m.compose(_p, _q, _s);
    waterLilyIM.setMatrixAt(i, _m);
    _c.setHex(i % 2 === 0 ? 0xffb2d4 : 0xfff8f4);
    waterLilyIM.setColorAt(i, _c);
  }
  waterLilyIM.instanceMatrix.needsUpdate = true;
  if (waterLilyIM.instanceColor) waterLilyIM.instanceColor.needsUpdate = true;
  realmGroup.add(lilyPadIM, waterLilyIM);

  // 9. CHARMING WOODEN PASTURE FENCES, MEADOW STONE CAIRNS & FOOTPATH PEBBLE STONES
  const fenceParts = [];
  const fPost = new THREE.CylinderGeometry(0.11, 0.13, 1.55, 5);
  pushTransformedPart(THREE, fenceParts, fPost, { x: -1.75, y: 0.65, color: 0x8a603a });
  pushTransformedPart(THREE, fenceParts, fPost, { x: 1.75, y: 0.65, color: 0x8a603a });
  fPost.dispose();
  const fRail = new THREE.BoxGeometry(3.65, 0.13, 0.10);
  pushTransformedPart(THREE, fenceParts, fRail, { y: 1.12, color: 0xa47448 });
  pushTransformedPart(THREE, fenceParts, fRail, { y: 0.62, color: 0x9b6c42 });
  fRail.dispose();
  const fenceGeo = trackGeo(mergeBufferGeometries(THREE, fenceParts));
  for (let i = 0; i < fenceParts.length; i++) fenceParts[i].dispose();

  const fencePlacements = [];
  // Inner footpath & east windmill pasture fences
  for (let i = 0; i < 16; i++) {
    const lz = 30 - i * 3.8;
    const px = mainPathCenterX(lz);
    const nextPx = mainPathCenterX(lz - 3.8);
    const yaw = Math.atan2(nextPx - px, -3.8) + Math.PI * 0.5;
    if (i % 4 !== 2) fencePlacements.push([px + 5.2, lz, yaw]);
    if (i % 4 !== 1) fencePlacements.push([px - 5.4, lz, yaw]);
  }
  for (let i = 0; i < 12; i++) {
    const fx = 28 + i * 3.6;
    const fz = -46 - Math.sin(i * 0.35) * 4.5;
    fencePlacements.push([fx, fz, -Math.cos(i * 0.35) * 0.35]);
  }
  for (let i = 0; i < 10; i++) {
    const fx = 24 + i * 3.6;
    const fz = 16 + Math.sin(i * 0.4) * 4.0;
    fencePlacements.push([fx, fz, Math.cos(i * 0.4) * 0.38]);
  }
  // Charming countryside pasture fences lining outer windmill ridges & clover paddocks!
  const outerFenceLines = [
    [-315, 112, -245, 118, 16],
    [275, 178, 345, 186, 16],
    [-178, -392, -104, -398, 16],
    [135, -165, 175, -212, 14],
    [-185, -125, -135, -165, 14],
    [-210, 62, -140, 88, 14],
    [155, 92, 220, 128, 14],
  ];
  for (let li = 0; li < outerFenceLines.length; li++) {
    const [x0, z0, x1, z1, count] = outerFenceLines[li];
    const yaw = Math.atan2(z0 - z1, x1 - x0);
    for (let sIdx = 0; sIdx < count; sIdx++) {
      if (sIdx === Math.floor(count * 0.5)) continue; // open wooden pasture gate gap
      const u = count > 1 ? sIdx / (count - 1) : 0.5;
      fencePlacements.push([lerp(x0, x1, u), lerp(z0, z1, u), yaw]);
    }
  }
  const fenceIM = new THREE.InstancedMesh(fenceGeo, shrineWoodMat, fencePlacements.length);
  fenceIM.castShadow = true;
  let fenceCount = 0;
  for (let i = 0; i < fencePlacements.length; i++) {
    const [fx, fz, fyaw] = fencePlacements[i];
    if (distToMeadowPath(fx, fz) < 3.6) continue;
    const fy = localTerrainH(fx, fz);
    if (fy < 0.4) continue;
    _p.set(fx, fy - 0.14, fz);
    _e.set(0, fyaw, 0);
    _q.setFromEuler(_e);
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    fenceIM.setMatrixAt(fenceCount++, _m);
  }
  fenceIM.count = fenceCount;
  fenceIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(fenceIM);

  // Meadow Stone Cairns (32 charming stacked mossy waymarker cairns across inner + outer trails!)
  const cairnParts = [];
  const c1 = new THREE.DodecahedronGeometry(0.72, 0);
  pushTransformedPart(THREE, cairnParts, c1, { y: 0.32, sx: 1.25, sy: 0.65, sz: 1.15, color: 0xbcb6a6 });
  c1.dispose();
  const c2 = new THREE.DodecahedronGeometry(0.52, 0);
  pushTransformedPart(THREE, cairnParts, c2, { y: 0.84, sx: 1.15, sy: 0.62, sz: 1.05, ry: 0.7, color: 0xcdc7b8 });
  c2.dispose();
  const c3 = new THREE.DodecahedronGeometry(0.36, 0);
  pushTransformedPart(THREE, cairnParts, c3, { y: 1.24, sx: 1.05, sy: 0.68, sz: 1.0, ry: 1.4, color: 0x9ab38e });
  c3.dispose();
  const c4 = new THREE.DodecahedronGeometry(0.22, 0);
  pushTransformedPart(THREE, cairnParts, c4, { y: 1.54, color: 0xded9ca });
  c4.dispose();
  const cairnGeo = trackGeo(mergeBufferGeometries(THREE, cairnParts));
  for (let i = 0; i < cairnParts.length; i++) cairnParts[i].dispose();

  const cairnCoords = [
    [-6.8, 34], [7.2, 30], [-7.5, 12], [8.0, 6],
    [-6.2, -16], [7.4, -22], [18, -11], [38, -19],
    [-18, -4], [-28, -10], [46, -34], [-34, -36],
    [16, 44], [-16, 44],
    // Outer countryside trail & landmark waymarkers
    [-62, -96], [-145, -102], [-248, -88], [-276, -82],
    [-236, -180], [-202, -264], [-192, -338], [-158, -396],
    [106, -68], [150, -130], [176, -194], [244, -200],
    [-92, 74], [-178, 108], [-252, 132],
    [98, 86], [188, 138], [272, 192],
  ];
  const cairnIM = new THREE.InstancedMesh(cairnGeo, shrineStoneMat, cairnCoords.length);
  cairnIM.castShadow = true;
  for (let i = 0; i < cairnCoords.length; i++) {
    const [cx, cz] = cairnCoords[i];
    const cy = localTerrainH(cx, cz);
    const sc = 0.85 + (i % 3) * 0.26;
    _p.set(cx, cy - 0.1, cz);
    _e.set(0, i * 1.1, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    cairnIM.setMatrixAt(i, _m);
  }
  cairnIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(cairnIM);

  // Embedded warm footpath pebble flagstones meandering from Return Portal -> Spawn -> Great Tree
  const flagGeo = trackGeo(new THREE.CylinderGeometry(0.72, 0.82, 0.14, 7));
  const flagCount = 46;
  const flagIM = new THREE.InstancedMesh(flagGeo, warmCobbleMat, flagCount);
  flagIM.receiveShadow = true;
  for (let i = 0; i < flagCount; i++) {
    const lz = 45.0 - i * 1.72;
    const px = mainPathCenterX(lz) + Math.sin(i * 1.7) * 0.55;
    const py = localTerrainH(px, lz);
    const sc = 0.75 + (i % 4) * 0.18;
    _p.set(px, py + 0.02, lz);
    _e.set(0, i * 0.9, 0);
    _q.setFromEuler(_e);
    _s.set(sc * 1.2, 1.0, sc * 0.85);
    _m.compose(_p, _q, _s);
    flagIM.setMatrixAt(i, _m);
  }
  flagIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(flagIM);

  // 10. ALIVE SUMMER MEADOW WILDLIFE — 110 Fluttering Butterflies & 42 Soaring White Sky-Birds!
  function buildWingGeo(side) {
    const shape = new THREE.BufferGeometry();
    const s = side;
    const verts = new Float32Array([
      0.0, 0.0, 0.04,
      s * 0.34, 0.06, 0.22,
      s * 0.28, 0.02, -0.06,
      0.0, 0.0, -0.02,
      s * 0.26, 0.02, -0.05,
      s * 0.16, -0.02, -0.24,
    ]);
    shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    shape.computeVertexNormals();
    return trackGeo(shape);
  }

  const bflyWingLGeo = buildWingGeo(-1);
  const bflyWingRGeo = buildWingGeo(1);
  const bflyMat = makeToonOrStd(0xffffff, { side: THREE.DoubleSide, roughness: 0.45, metalness: 0.0 });

  const butterflyCount = 110;
  const bflyLeftIM = new THREE.InstancedMesh(bflyWingLGeo, bflyMat, butterflyCount);
  const bflyRightIM = new THREE.InstancedMesh(bflyWingRGeo, bflyMat, butterflyCount);
  const bflyData = [];
  const bflyColors = [0xff8c24, 0x4cd4ff, 0xfff04d, 0xff9ed2, 0xff8c24, 0x70e8ff, 0xfff8c8];
  const rngBfly = mulberry32(821044);
  const bflyHubs = [
    [0, 6, 82],
    [BLOSSOM_OAK_CX, BLOSSOM_OAK_CZ, 68],
    [LAKE2_CX, LAKE2_CZ, 72],
    [STONE_CIRCLE_CX, STONE_CIRCLE_CZ, 54],
    [-280, 140, 72],
    [310, 210, 72],
    [-140, -420, 72],
  ];

  for (let i = 0; i < butterflyCount; i++) {
    const hub = i < 44 ? bflyHubs[0] : bflyHubs[1 + ((i - 44) % (bflyHubs.length - 1))];
    const a = rngBfly() * Math.PI * 2;
    const rad = 6 + Math.sqrt(rngBfly()) * hub[2];
    const bx = hub[0] + Math.cos(a) * rad;
    const bz = hub[1] + Math.sin(a) * rad;
    const baseY = Math.max(0.5, localTerrainH(bx, bz)) + 1.2 + rngBfly() * 3.4;
    bflyData.push({
      cx: bx,
      cz: bz,
      baseY,
      orbitR: 2.2 + rngBfly() * 4.8,
      speed: 0.55 + rngBfly() * 0.75,
      flapFreq: 10.5 + rngBfly() * 6.5,
      phase: rngBfly() * Math.PI * 2,
      scale: 0.78 + rngBfly() * 0.54,
    });
    _c.setHex(bflyColors[i % bflyColors.length]);
    bflyLeftIM.setColorAt(i, _c);
    bflyRightIM.setColorAt(i, _c);
  }
  if (bflyLeftIM.instanceColor) bflyLeftIM.instanceColor.needsUpdate = true;
  if (bflyRightIM.instanceColor) bflyRightIM.instanceColor.needsUpdate = true;
  realmGroup.add(bflyLeftIM, bflyRightIM);

  // 42 Soaring White Sky-Birds gliding gracefully across the 1,300m emerald sky!
  function buildBirdWingGeo(side) {
    const s = side;
    const g = new THREE.BufferGeometry();
    const verts = new Float32Array([
      0.0, 0.0, 0.42,
      s * 0.65, 0.08, 0.08,
      0.0, 0.0, -0.32,
      s * 0.65, 0.08, 0.08,
      s * 1.38, 0.02, -0.18,
      s * 0.35, 0.02, -0.20,
    ]);
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return trackGeo(g);
  }

  const birdWingLGeo = buildBirdWingGeo(-1);
  const birdWingRGeo = buildBirdWingGeo(1);
  const birdMat = makeToonOrStd(0xffffff, { side: THREE.DoubleSide, roughness: 0.5, metalness: 0.0 });
  const birdCount = 42;
  const birdLeftIM = new THREE.InstancedMesh(birdWingLGeo, birdMat, birdCount);
  const birdRightIM = new THREE.InstancedMesh(birdWingRGeo, birdMat, birdCount);
  const birdData = [];
  const rngBird = mulberry32(419088);
  const birdFlocks = [
    [0, -36, 36, 44],
    [BLOSSOM_OAK_CX, BLOSSOM_OAK_CZ, 68, 62],
    [LAKE2_CX, LAKE2_CZ, 48, 68],
    [STONE_CIRCLE_CX, STONE_CIRCLE_CZ, 56, 58],
    [-280, 140, 58, 64],
    [310, 210, 62, 68],
    [-140, -420, 66, 70],
  ];

  for (let i = 0; i < birdCount; i++) {
    const fl = birdFlocks[i % birdFlocks.length];
    birdData.push({
      cx: fl[0] + (rngBird() - 0.5) * 44,
      cz: fl[1] + (rngBird() - 0.5) * 44,
      alt: fl[2] + rngBird() * 28,
      rx: fl[3] + rngBird() * 52,
      rz: fl[3] * 0.85 + rngBird() * 48,
      speed: (0.11 + rngBird() * 0.13) * (i % 2 === 0 ? 1 : -1),
      phase: rngBird() * Math.PI * 2,
      scale: 0.88 + rngBird() * 0.52,
    });
  }
  realmGroup.add(birdLeftIM, birdRightIM);

  // 11. 1,800 Drifting Sunlit Dandelion Fluff Seeds & Bright Green Meadow Leaves (THREE.Points)
  const driftCount = 1800;
  const driftHalfSpan = 92.0;
  const driftHeightSpan = 34.0;
  const driftPosArr = new Float32Array(driftCount * 3);
  const driftColArr = new Float32Array(driftCount * 3);
  const driftPhase = new Float32Array(driftCount);
  const driftSpeed = new Float32Array(driftCount);
  const rngDrift = mulberry32(202688);

  for (let i = 0; i < driftCount; i++) {
    driftPosArr[i * 3] = (rngDrift() - 0.5) * driftHalfSpan * 2.0;
    driftPosArr[i * 3 + 1] = rngDrift() * driftHeightSpan;
    driftPosArr[i * 3 + 2] = (rngDrift() - 0.5) * driftHalfSpan * 2.0;
    driftPhase[i] = rngDrift() * Math.PI * 2;
    driftSpeed[i] = 1.6 + rngDrift() * 2.2;
    if (i % 10 < 7) {
      _c.setHex(i % 2 === 0 ? 0xffffff : 0xfff8d4);
    } else {
      _c.setHex(i % 2 === 0 ? 0x76f274 : 0xa8ff7a);
    }
    driftColArr[i * 3] = _c.r;
    driftColArr[i * 3 + 1] = _c.g;
    driftColArr[i * 3 + 2] = _c.b;
  }
  const driftGeo = new THREE.BufferGeometry();
  driftGeo.setAttribute('position', new THREE.BufferAttribute(driftPosArr, 3));
  driftGeo.setAttribute('color', new THREE.BufferAttribute(driftColArr, 3));
  trackGeo(driftGeo);
  const driftMat = trackMat(
    new THREE.PointsMaterial({
      map: dandelionTex,
      size: 0.50,
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const driftPoints = new THREE.Points(driftGeo, driftMat);
  driftPoints.position.set(0, 0, 38);
  driftPoints.frustumCulled = false;
  realmGroup.add(driftPoints);

  // 12. COLOSSAL MATCHING RETURN PORTAL (22m tall) at returnOffset [0, 52] facing -Z
  const retLocalX = MEADOW_REALM_DEF.returnOffset[0];
  const retLocalZ = MEADOW_REALM_DEF.returnOffset[1];
  const retLocalY = localTerrainH(retLocalX, retLocalZ);

  const returnPortalGroup = new THREE.Group();
  returnPortalGroup.name = 'MeadowRealmReturnPortal';
  returnPortalGroup.position.set(retLocalX, retLocalY, retLocalZ);
  returnPortalGroup.rotation.y = Math.PI; // Facing -Z straight toward Spawn & Great Sacred Tree!

  const retArch = buildBotanicalPortalArch(true);
  const retMarbleMesh = new THREE.Mesh(retArch.marbleGeo, ivoryMarbleMat);
  retMarbleMesh.castShadow = true;
  retMarbleMesh.receiveShadow = true;
  returnPortalGroup.add(retMarbleMesh);

  const retCobbleMesh = new THREE.Mesh(retArch.cobbleGeo, warmCobbleMat);
  retCobbleMesh.receiveShadow = true;
  returnPortalGroup.add(retCobbleMesh);

  const retSageMesh = new THREE.Mesh(retArch.sageGeo, sageEmeraldStoneMat);
  returnPortalGroup.add(retSageMesh);

  const retGoldMesh = new THREE.Mesh(retArch.goldGeo, botanicalGoldMat);
  returnPortalGroup.add(retGoldMesh);

  const retFoliageMesh = new THREE.Mesh(retArch.foliageGeo, portalFoliageMat);
  returnPortalGroup.add(retFoliageMesh);

  const retBlossomMesh = new THREE.Mesh(retArch.blossomGeo, portalBlossomMat);
  returnPortalGroup.add(retBlossomMesh);

  const retEmblemGeo = buildWindBloomEmblemGeo(0.90);
  const retEmblemMesh = new THREE.Mesh(retEmblemGeo, emblemMat);
  retEmblemMesh.position.set(0, 20.4, 0);
  returnPortalGroup.add(retEmblemMesh);

  const retBox = new THREE.Box3();
  retBox.expandByObject(retMarbleMesh);
  retBox.expandByObject(retEmblemMesh);
  const measuredReturnHeight = retBox.max.y;

  const retVortexGeo = trackGeo(new THREE.PlaneGeometry(10.3, 9.0, 1, 1));
  const retVortexMat = trackMat(createEmeraldBreezeVortexMaterial(THREE, true));
  const retVortexMesh = new THREE.Mesh(retVortexGeo, retVortexMat);
  retVortexMesh.position.set(0, 7.1, 0);
  returnPortalGroup.add(retVortexMesh);

  const retRingGeo = buildBotanicalRingGeo(4.8, 8, 0.12);
  const retRingMesh = new THREE.Mesh(retRingGeo, botanicalGoldMat);
  retRingMesh.position.set(0, 7.1, 0.24);
  returnPortalGroup.add(retRingMesh);

  const retBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ RETURN TO OVERWORLD PORTAL ✦',
      'LEAVE EMERALD MEADOW',
      'Step into the portal or press [E] to return',
      '#54f078',
      '#9ef6ff'
    )
  );
  const retBannerGeo = trackGeo(new THREE.PlaneGeometry(8.28, 2.58));
  const retBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: retBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const retBannerMesh = new THREE.Mesh(retBannerGeo, retBannerMat);
  retBannerMesh.position.set(0, 15.8, 1.24);
  returnPortalGroup.add(retBannerMesh);

  realmGroup.add(returnPortalGroup);

  // Colliders for the twin Return Portal pillars (leaving center arch wide open!)
  colliders.push({ type: 'cyl', x: cX + retLocalX - 6.08, z: cZ + retLocalZ, r: 1.95, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });
  colliders.push({ type: 'cyl', x: cX + retLocalX + 6.08, z: cZ + retLocalZ, r: 1.95, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });

  // Add both groups to scene
  if (scene && typeof scene.add === 'function') {
    scene.add(portalGroup);
    scene.add(realmGroup);
  }

  /* ===== SOLID COLLISION SOLVER ===== */

  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const safeRad = Number.isFinite(rad) ? Math.max(0.1, rad) : 0.45;
    let hit = false;

    // 1. Soft radial clamp at radius - rad - 1.5
    const dxC = pos.x - cX;
    const dzC = pos.z - cZ;
    const distC = Math.hypot(dxC, dzC);
    const maxR = Math.max(12.0, realmRadius - safeRad - 1.5);
    if (distC > maxR && distC > 1e-6) {
      const sc = maxR / distC;
      pos.x = cX + dxC * sc;
      pos.z = cZ + dzC * sc;
      hit = true;
    }

    // 2. Smooth push-out around enterable windmills, Great Tree trunks, Standing Stones & Return Portal pillars (height-aware!)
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
      }
    }

    if (vegetation.collide(pos, safeRad)) hit = true;
    // 3. Re-enforce outer radial bound after obstacle push-out
    const dxC2 = pos.x - cX;
    const dzC2 = pos.z - cZ;
    const distC2 = Math.hypot(dxC2, dzC2);
    if (distC2 > maxR && distC2 > 1e-6) {
      const sc2 = maxR / distC2;
      pos.x = cX + dxC2 * sc2;
      pos.z = cZ + dzC2 * sc2;
      hit = true;
    }

    // 4. Floor clamp (never sink below meadow terrain, stepping stones, or millhouse interior floors)
    const fy = floorAt(pos.x, pos.z, pos.y);
    if (fy !== null && Number.isFinite(pos.y) && pos.y < fy) {
      pos.y = fy;
      hit = true;
    }

    return hit;
  }

  /* ===== ANIMATION UPDATE ===== */

  const _dummy = new THREE.Object3D();
  const _wingMatL = new THREE.Matrix4();
  const _wingMatR = new THREE.Matrix4();
  const _bodyMat = new THREE.Matrix4();
  const _qFlap = new THREE.Quaternion();
  const _vZero = new THREE.Vector3(0, 0, 0);
  const _vOne = new THREE.Vector3(1, 1, 1);

  function update(dt, t, playerPos, isActiveRealm = false, initializing = false) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;

    if (!initializing && !hillsRequested && ctx.GLTFLoader &&
        (isActiveRealm || (playerPos && Math.hypot(playerPos.x - owX, playerPos.z - owZ) < 52))) {
      hillsRequested = true;
      hills.loadTrees(realmGroup, sacredTrees, gtWoodMesh, gtCanopyMesh)
        .catch(err => console.warn('[Meadow] Sacred trees:', err));
      // Sample vegetation after the hill geometry arrives, even on direct entry.
      hills.load(realmGroup).then(() => {
        // Existing wildflowers are planted before the GLB arrives. Lift them
        // onto the new slopes rather than leaving them under the hillside.
        for (const plants of [grassIM, flowerIM]) {
          for (let i = 0; i < plants.count; i++) {
            plants.getMatrixAt(i, _m);
            const p = _m.elements;
            p[13] = hills.heightAt(p[12], p[14], p[13] + 0.06) - 0.06;
            plants.setMatrixAt(i, _m);
          }
          plants.instanceMatrix.needsUpdate = true;
          plants.computeBoundingSphere();
        }
      }).catch(err => console.warn('[Meadow] Hills:', err)).then(vegetation.preload);
    }
    if (isActiveRealm) {
      const targetLx = playerPos && Number.isFinite(playerPos.x) ? playerPos.x - cX : 0;
      const targetLy = playerPos && Number.isFinite(playerPos.y) ? playerPos.y - fY : 2.0;
      const targetLz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z - cZ : 38.0;

      // Center 1,480m Summer Sky Dome on player XZ so the sky NEVER clips even at r = 650m!
      skyDomeMesh.position.set(targetLx, 0, targetLz);
      hills.update(safeT);
      vegetation.update(targetLx, targetLz);

      skyDomeMat.uniforms.uTime.value = safeT;
      grassWindMat.uniforms.uTime.value = safeT;
      flowerWindMat.uniforms.uTime.value = safeT;
      pondWaterMat.uniforms.uTime.value = safeT;
      retVortexMat.uniforms.uTime.value = safeT;

      // Smoothly spin all 4 meadow windmill sails via InstancedMesh!
      for (let wi = 0; wi < windmillCount; wi++) {
        const wa = windmillAnim[wi];
        _p.set(wa.hubX, wa.hubY, wa.hubZ);
        _e.set(0, wa.yaw, -safeT * wa.speed + wa.phase, 'YXZ');
        _q.setFromEuler(_e);
        _s.set(wa.scale, wa.scale, wa.scale);
        _m.compose(_p, _q, _s);
        millSailWoodIM.setMatrixAt(wi, _m);
        millSailCanvasIM.setMatrixAt(wi, _m);
      }
      millSailWoodIM.instanceMatrix.needsUpdate = true;
      millSailCanvasIM.instanceMatrix.needsUpdate = true;

      // Return portal crown emblem & Celtic Standing-Stone Sun-Rune crystal
      retRingMesh.rotation.z = safeT * 0.65;
      retEmblemMesh.rotation.y = safeT * 0.55;
      retEmblemMesh.position.y = 20.4 + Math.sin(safeT * 1.6) * 0.18;
      celticRuneMesh.rotation.y = -safeT * 0.48;
      celticRuneMesh.position.y = circleBaseY + 4.2 + Math.sin(safeT * 1.35) * 0.28;

      // Gentle per-tree orbiting float on all 3 Giant Sacred Trees' breeze-wisps (zero double-Y!)
      const wAttr = wispGeo.attributes.position;
      const wArr = wAttr.array;
      for (let i = 0; i < wispOrbit.length; i++) {
        const wo = wispOrbit[i];
        const a = wo.angle0 + safeT * wo.speed;
        const i3 = i * 3;
        wArr[i3] = wo.cx + Math.cos(a) * wo.rad;
        wArr[i3 + 1] = wo.baseY + Math.sin(safeT * 0.9 + wo.phase) * 0.55;
        wArr[i3 + 2] = wo.cz + Math.sin(a) * wo.rad;
      }
      wAttr.needsUpdate = true;

      // Animate 110 fluttering colorful butterflies dancing over the wildflower hills
      for (let i = 0; i < butterflyCount; i++) {
        const b = bflyData[i];
        const ang = safeT * b.speed + b.phase;
        const bx = b.cx + Math.cos(ang) * b.orbitR;
        const bz = b.cz + Math.sin(ang * 2.0) * (b.orbitR * 0.58);
        const by = b.baseY + Math.sin(safeT * 2.1 + b.phase) * 0.48;
        const vx = -Math.sin(ang) * b.orbitR * b.speed;
        const vz = Math.cos(ang * 2.0) * (b.orbitR * 1.16) * b.speed;
        const heading = Math.atan2(vx, vz);
        const flap = Math.sin(safeT * b.flapFreq + b.phase) * 0.92 + 0.12;

        _p.set(bx, by, bz);
        _e.set(0, heading, 0);
        _q.setFromEuler(_e);
        _s.set(b.scale, b.scale, b.scale);
        _bodyMat.compose(_p, _q, _s);

        _e.set(0, 0, flap);
        _qFlap.setFromEuler(_e);
        _wingMatL.compose(_vZero, _qFlap, _vOne);
        _wingMatL.premultiply(_bodyMat);
        bflyLeftIM.setMatrixAt(i, _wingMatL);

        _e.set(0, 0, -flap);
        _qFlap.setFromEuler(_e);
        _wingMatR.compose(_vZero, _qFlap, _vOne);
        _wingMatR.premultiply(_bodyMat);
        bflyRightIM.setMatrixAt(i, _wingMatR);
      }
      bflyLeftIM.instanceMatrix.needsUpdate = true;
      bflyRightIM.instanceMatrix.needsUpdate = true;

      // Animate 42 soaring white sky-birds gliding high across the 1,300m meadow sky
      for (let i = 0; i < birdCount; i++) {
        const bd = birdData[i];
        const ang = safeT * bd.speed + bd.phase;
        const bx = bd.cx + Math.cos(ang) * bd.rx;
        const bz = bd.cz + Math.sin(ang) * bd.rz;
        const by = bd.alt + Math.sin(ang * 2.0 + bd.phase) * 2.6;
        const vx = -Math.sin(ang) * bd.rx * bd.speed;
        const vz = Math.cos(ang) * bd.rz * bd.speed;
        const heading = Math.atan2(vx, vz);
        const bank = (bd.speed > 0 ? -0.18 : 0.18);
        const glideCycle = Math.max(0, Math.sin(safeT * 0.55 + bd.phase));
        const wingBeat = Math.sin(safeT * 5.2 + bd.phase) * 0.48 * glideCycle + 0.08;

        _p.set(bx, by, bz);
        _e.set(0, heading, bank);
        _q.setFromEuler(_e);
        _s.set(bd.scale, bd.scale, bd.scale);
        _bodyMat.compose(_p, _q, _s);

        _e.set(0, 0, wingBeat);
        _qFlap.setFromEuler(_e);
        _wingMatL.compose(_vZero, _qFlap, _vOne);
        _wingMatL.premultiply(_bodyMat);
        birdLeftIM.setMatrixAt(i, _wingMatL);

        _e.set(0, 0, -wingBeat);
        _qFlap.setFromEuler(_e);
        _wingMatR.compose(_vZero, _qFlap, _vOne);
        _wingMatR.premultiply(_bodyMat);
        birdRightIM.setMatrixAt(i, _wingMatR);
      }
      birdLeftIM.instanceMatrix.needsUpdate = true;
      birdRightIM.instanceMatrix.needsUpdate = true;

      // Dynamically wrap 1,800 drifting sunlit dandelion fluff seeds around player
      driftPoints.position.set(targetLx, targetLy - 2.0, targetLz);

      const dAttr = driftGeo.attributes.position;
      const arr = dAttr.array;
      const windX = 2.15 + Math.sin(safeT * 0.42) * 0.85;
      const windZ = -1.25 + Math.cos(safeT * 0.35) * 0.65;
      for (let i = 0; i < driftCount; i++) {
        const i3 = i * 3;
        const ph = driftPhase[i];
        const sp = driftSpeed[i];
        let x = arr[i3] + (windX * sp * 0.48 + Math.sin(safeT * 1.1 + ph) * 0.55) * safeDt;
        let y = arr[i3 + 1] + (Math.sin(safeT * 1.45 + ph) * 0.42 - 0.14) * safeDt;
        let z = arr[i3 + 2] + (windZ * sp * 0.48 + Math.cos(safeT * 0.95 + ph) * 0.45) * safeDt;

        if (y < 0) y += driftHeightSpan;
        else if (y > driftHeightSpan) y -= driftHeightSpan;
        if (x > driftHalfSpan) x -= driftHalfSpan * 2.0;
        else if (x < -driftHalfSpan) x += driftHalfSpan * 2.0;
        if (z > driftHalfSpan) z -= driftHalfSpan * 2.0;
        else if (z < -driftHalfSpan) z += driftHalfSpan * 2.0;

        arr[i3] = x;
        arr[i3 + 1] = y;
        arr[i3 + 2] = z;
      }
      dAttr.needsUpdate = true;
      if (houseSys) houseSys.update(safeDt, safeT, playerPos);
    } else {
      // Distance-cull Overworld gate animation when player is far away
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - owX, playerPos.z - owZ) > 280) return;
      }
      owVortexMat.uniforms.uTime.value = safeT;
      owBeaconMat.uniforms.uTime.value = safeT;
      owAuraMat.uniforms.uTime.value = safeT;

      owRingOuterMesh.rotation.z = safeT * 0.38;
      owRingInnerMesh.rotation.z = -safeT * 0.62;
      owRingInnerMesh.rotation.y = Math.sin(safeT * 0.72) * 0.14;
      owEmblemMesh.rotation.y = safeT * 0.52;
      owEmblemMesh.rotation.z = Math.sin(safeT * 0.9) * 0.12;
      owEmblemMesh.position.y = 22.65 + Math.sin(safeT * 1.55) * 0.18;

      // Bobbing & rotating glowing breeze-orbs on the 4 flanking flower pedestals
      for (let i = 0; i < owArch.orbAnchors.length; i++) {
        const [ox, oy, oz] = owArch.orbAnchors[i];
        _dummy.position.set(ox, oy + Math.sin(safeT * 2.0 + i * 1.5) * 0.24, oz);
        _dummy.rotation.set(safeT * 0.8 + i, safeT * 1.2 + i, 0.3);
        const pulse = 0.92 + Math.sin(safeT * 2.8 + i) * 0.10;
        _dummy.scale.set(pulse, pulse * 1.15, pulse);
        _dummy.updateMatrix();
        owOrbIM.setMatrixAt(i, _dummy.matrix);
      }
      owOrbIM.instanceMatrix.needsUpdate = true;

      // Gentle swirling dandelion seeds drifting around the portal flanks
      const sAttr = owSeedGeo.attributes.position;
      const oArr = sAttr.array;
      for (let i = 0; i < owSeedCount; i++) {
        const i3 = i * 3;
        const ph = owSeedPhase[i];
        let x = oArr[i3] + (Math.sin(safeT * 0.95 + ph) * 0.75 + 0.32) * safeDt;
        let y = oArr[i3 + 1] + (0.48 + Math.sin(safeT * 1.2 + ph) * 0.35) * safeDt;
        let z = oArr[i3 + 2] + Math.cos(safeT * 0.85 + ph) * 0.62 * safeDt;
        if (y > 23.5) y = 0.8;
        if (x > 15.5) x = -15.5;
        else if (x < -15.5) x = 15.5;
        if (z > 11.5) z = -11.5;
        else if (z < -11.5) z = 11.5;
        oArr[i3] = x;
        oArr[i3 + 1] = y;
        oArr[i3 + 2] = z;
      }
      sAttr.needsUpdate = true;
    }
  }

  /* ===== STATS & CLEAN DISPOSAL ===== */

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
    let invertedRoots = 0;
    for (let i = 0; i < giantRootAudit.length; i++) {
      const rt = giantRootAudit[i];
      if (!(rt.ty < rt.by && rt.tipR > rt.baseR)) invertedRoots++;
    }
    return {
      id: MEADOW_REALM_DEF.id,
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
      giantSacredTreeCount: 3,
      giantRootCount: giantRootAudit.length,
      invertedRoots,
      ...vegetation.getStats(),
      grassTuftCount: grassCount,
      wildflowerCount: flowerCount,
      grassAndFlowerTotal: grassCount + flowerCount,
      windmillCount,
      lakeCount: 2,
      lilyPadCount,
      waterLilyCount,
      standingStoneCount,
      butterflyCount,
      birdCount,
      dandelionSeedCount: driftCount,
      fenceCount,
      colliderCount: colliders.length,
    };
  }

  function dispose() {
    if (houseSys) houseSys.dispose();
    vegetation.dispose();
    hills.dispose();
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

  // Run one initial tick for both modes so all instanced matrices & uniforms start crisp and finite
  update(0.016, 0, overworldPos, false, true);
  update(0.016, 0, spawnPos, true, true);

  return {
    def: MEADOW_REALM_DEF,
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
