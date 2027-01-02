// Aetheria Floating Sky Isles — Celestia
// Owns:
//  - Interactive Physical Double-Leaf Dimensional Doorway ("Horizon Doorway") at Overworld (42, 56)
//    with real hinged marble-and-lapis double leaves, glowing starlight seam, radiant threshold portal
//    window + golden god-rays blooming on open, physical closed-door collision, and 6 marble approach steps.
//  - Matching Interactive Physical Return Doorway inside Aetheria at (centerX, y, centerZ + 48)
//    with hinged double leaves revealing a sunlit emerald-meadow & sakura-petal portal when opened.
//  - 1,800m x 1,800m Floating Sky-Islands Mega-World at (-4000, 120, -10400):
//    Central Sanctuary Sky-Island (r = 320m) + Northern Celestial Starlight Citadel & 3 counter-rotating
//    golden astrolabe rings + 6 Walkable Satellite Sky-Islands + 6 Glowing Starlight Bridges +
//    Sunlit Sea of Clouds lower deck + 24 distant floating sky-islets + underside stalactite rock cones +
//    GLB groves, golden & sakura celestial trees + floating star-lanterns + Celestial Golden-Aurora Sky Dome +
//    2,000 live 3D player-centered floating star-petals & golden sky-motes + full collisions & clean dispose.
// GLSL Safety: pure multiplication only, every custom uniform explicitly declared.

import { createCelestiaAscent } from './celestia_ascent.js';
import { createForestVegetation } from './forest_vegetation.js';
import {
  createRealmHouseSystem,
  mergeColoredGeometries,
  pushColoredPart,
} from './realm_house_kit.js';

export const CELESTIA_REALM_DEF = {
  id: 'celestia',
  name: 'Aetheria Floating Sky Isles',
  shortName: 'Sky Realm',
  mapLabel: 'CELESTIA',
  subtitle: 'Horizon Doorway · Starlight Archipelago',
  portalTitle: 'SKY REALM DOOR',
  requiresDoorOpen: true,
  overworldX: 42,
  overworldZ: 56,
  overworldFacing: 0,
  centerX: -4000,
  centerZ: -10400,
  floorY: 120.0,
  radius: 900,
  spawnOffset: [0, 32],
  returnOffset: [0, 48],
  color: 0x7cf0ff,
  secondary: 0xffd98a,
  hexCss: '#7cf0ff',
  secCss: '#ffd98a',
  atmosphere: {
    fogHex: 0x3b4d82,
    skyTintHex: 0x4b64a8,
    ambientHex: 0xffeccf,
    fogBlend: 0.56,
    fogNear: 210,
    fogFar: 1180,
    sunColor: 0xfff3d8,
    sunIntensity: 1.48,
    hemiIntensity: 1.08,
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

function smootherstep01(x) {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/* ===== GEOMETRY SANITIZATION, VERTEX-COLOR PAINTING & MERGE ===== */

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

function makeCelestialBannerTexture(THREE, header, title, subline, accentCss, secCss, isReturn) {
  const c2d = makeCanvas2D(640, 176);
  if (!c2d) return makeFallbackDataTexture(THREE, isReturn ? 0x54f0b8 : 0x7cf0ff, 0x1c2856);
  const { canvas, g } = c2d;

  const bg = g.createLinearGradient(0, 0, 0, 176);
  if (isReturn) {
    bg.addColorStop(0, '#0f2f2b');
    bg.addColorStop(0.5, '#194d42');
    bg.addColorStop(1, '#0c2320');
  } else {
    bg.addColorStop(0, '#131d47');
    bg.addColorStop(0.5, '#20326f');
    bg.addColorStop(1, '#10193c');
  }
  g.fillStyle = bg;
  g.fillRect(0, 0, 640, 176);

  const glow = g.createRadialGradient(320, 88, 18, 320, 88, 290);
  glow.addColorStop(0, isReturn ? 'rgba(116, 255, 206, 0.30)' : 'rgba(124, 240, 255, 0.30)');
  glow.addColorStop(0.55, 'rgba(255, 217, 138, 0.14)');
  glow.addColorStop(1, 'rgba(16, 25, 60, 0.0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 640, 176);

  // Subtle decorative starry filigree dots
  const rng = mulberry32(isReturn ? 91823 : 44127);
  g.fillStyle = 'rgba(255, 242, 200, 0.45)';
  for (let i = 0; i < 42; i++) {
    const sx = 24 + rng() * 592;
    const sy = 20 + rng() * 136;
    const sr = 0.8 + rng() * 1.4;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
  }

  // Crisp double gilded frame
  g.strokeStyle = '#f8d67a';
  g.lineWidth = 4.5;
  g.strokeRect(8, 8, 624, 160);
  g.strokeStyle = accentCss;
  g.lineWidth = 1.8;
  g.strokeRect(17, 17, 606, 142);

  // Corner star diamonds
  const corners = [[26, 26], [614, 26], [26, 150], [614, 150]];
  g.fillStyle = '#ffe9a8';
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

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secCss;
  g.fillText(header, 320, 40);

  g.font = '800 34px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#081028';
  g.fillText(title, 322, 90);
  g.fillStyle = '#ffffff';
  g.fillText(title, 320, 88);

  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = accentCss;
  g.fillText(subline, 320, 138);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeStarPetalTexture(THREE) {
  const c2d = makeCanvas2D(64, 64);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xffffff, 0xffd98a, 1, 1, true);
  const { canvas, g } = c2d;
  g.clearRect(0, 0, 64, 64);

  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 252, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 240, 198, 0.88)');
  grad.addColorStop(0.68, 'rgba(148, 240, 255, 0.34)');
  grad.addColorStop(1, 'rgba(148, 240, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  // Four-point starlight cross shimmer
  g.fillStyle = 'rgba(255, 255, 255, 0.92)';
  g.beginPath();
  g.moveTo(32, 6);
  g.lineTo(36, 28);
  g.lineTo(58, 32);
  g.lineTo(36, 36);
  g.lineTo(32, 58);
  g.lineTo(28, 36);
  g.lineTo(6, 32);
  g.lineTo(28, 28);
  g.closePath();
  g.fill();

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCelestialMarbleGroundTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xd8ead6, 0xb8d4c2, 18, 18);
  const { canvas, g } = c2d;

  g.fillStyle = '#d4d8cf';
  g.fillRect(0, 0, 512, 512);
  const rng = mulberry32(60419);

  for (let i = 0; i < 95; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 24 + rng() * 56;
    const rg = g.createRadialGradient(x, y, 2, x, y, r);
    const bright = rng() > 0.45;
    rg.addColorStop(0, bright ? 'rgba(255, 248, 220, 0.28)' : 'rgba(128, 168, 146, 0.24)');
    rg.addColorStop(1, 'rgba(212, 216, 207, 0.0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Delicate grass blades and celestial gold-petal speckles
  for (let i = 0; i < 1200; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 4 + rng() * 11;
    const pick = rng();
    g.strokeStyle = pick > 0.65
      ? 'rgba(245, 240, 200, 0.34)'
      : (pick > 0.30 ? 'rgba(130, 195, 145, 0.34)' : 'rgba(92, 148, 118, 0.28)');
    g.lineWidth = 1.0 + rng() * 1.1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 6, y - len);
    g.stroke();
  }

  for (let i = 0; i < 190; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.0 + rng() * 1.8;
    const p = rng();
    g.fillStyle = p > 0.6
      ? 'rgba(255, 232, 152, 0.58)'
      : (p > 0.3 ? 'rgba(255, 196, 220, 0.55)' : 'rgba(148, 240, 255, 0.50)');
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION, EVERY UNIFORM EXPLICITLY DECLARED) ===== */

function createDoorPortalMirrorMaterial(THREE, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uColA: { value: new THREE.Color(isReturn ? 0x52f29c : 0x7cf0ff) },
      uColB: { value: new THREE.Color(isReturn ? 0xffb8db : 0xffd98a) },
      uColC: { value: new THREE.Color(isReturn ? 0x8ef2ff : 0xffffff) },
      uDeep: { value: new THREE.Color(isReturn ? 0x164a3e : 0x1e3474) },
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
      uniform float uOpen;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform vec3 uColC;
      uniform vec3 uDeep;
      varying vec2 vUv;

      void main() {
        float openVis = smoothstep(0.02, 0.38, uOpen);
        if (openVis < 0.002) discard;

        vec2 p = vUv * 2.0 - 1.0;
        float r = length(vec2(p.x * 0.92, p.y * 0.86));
        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        // Swirling starlight currents & drifting sky-clouds inside the doorway window
        float sw1 = sin(angle * 3.0 - r * 8.5 + uTime * 2.1) * 0.5 + 0.5;
        float sw2 = cos(angle * 5.0 + r * 11.0 - uTime * 2.6) * 0.5 + 0.5;
        float cloud1 = sin(p.x * 4.2 + uTime * 0.55 + sin(p.y * 3.4 - uTime * 0.42) * 1.4) * 0.5 + 0.5;
        float cloud2 = cos(p.y * 5.0 - uTime * 0.65 + cos(p.x * 3.8 + uTime * 0.35) * 1.2) * 0.5 + 0.5;
        float cloudBand = cloud1 * cloud2;

        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;
        float ringWave = sin(r * 15.0 - uTime * 3.4) * 0.5 + 0.5;
        ringWave = ringWave * ringWave;

        // Starlight burst rays radiating from doorway heart
        float rays = cos(angle * 8.0 - uTime * 0.75) * 0.5 + 0.5;
        float rays4 = rays * rays * rays * rays;
        float centerCore = 1.0 - smoothstep(0.05, 0.72, r);

        // Twinkling micro-stars inside the portal mirror
        float stA = sin(vUv.x * 68.0 + uTime * 1.4) * cos(vUv.y * 92.0 - uTime * 1.1);
        float stB = sin(vUv.x * 43.0 - vUv.y * 57.0 + uTime * 1.9);
        float starSpark = smoothstep(0.84, 0.99, stA * stB * 0.5 + 0.5);

        vec3 col = mix(uDeep, uColA, 0.36 + 0.44 * sw1Sq + 0.20 * cloudBand);
        col = mix(col, uColB, 0.24 + 0.42 * sw2Sq * (1.0 - 0.35 * r) + 0.25 * cloudBand);
        col += uColC * (centerCore * centerCore * 0.85 + rays4 * centerCore * 0.52 + ringWave * 0.24);
        col += vec3(1.0, 0.98, 0.88) * starSpark * 0.95;

        // Crisp luminous inner frame rim glow
        float edgeX = max(0.0, abs(p.x) - 0.80) / 0.20;
        float edgeY = max(0.0, abs(p.y) - 0.86) / 0.14;
        float frameRim = clamp(max(edgeX, edgeY), 0.0, 1.0);
        col += mix(uColA, uColB, 0.5) * frameRim * frameRim * 0.92;

        float bloomBoost = 0.65 + 0.55 * smoothstep(0.25, 0.95, uOpen);
        float alpha = clamp((0.84 + 0.16 * centerCore) * openVis, 0.0, 0.96);
        gl_FragColor = vec4(min(col * bloomBoost, vec3(1.55)), alpha);
      }
    `,
  });
}

function createDoorGodRayMaterial(THREE, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uRayColA: { value: new THREE.Color(isReturn ? 0x7ef8be : 0xffe49c) },
      uRayColB: { value: new THREE.Color(isReturn ? 0xa6f4ff : 0x86f0ff) },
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
      uniform float uOpen;
      uniform vec3 uRayColA;
      uniform vec3 uRayColB;
      varying vec2 vUv;

      void main() {
        float openVis = smoothstep(0.10, 0.85, uOpen);
        if (openVis < 0.002) discard;

        // vUv.y = 0 at doorway threshold, 1 far down the marble stairs
        float along = clamp(vUv.y, 0.0, 1.0);
        float edgeFade = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
        float edgeFade2 = edgeFade * edgeFade;
        float distFade = (1.0 - along) * (1.0 - along);

        float shaft1 = sin(vUv.x * 22.0 + uTime * 0.85) * 0.5 + 0.5;
        float shaft2 = cos(vUv.x * 13.0 - uTime * 0.62 + along * 3.0) * 0.5 + 0.5;
        float shimmer = 0.55 + 0.45 * (shaft1 * shaft2);

        vec3 col = mix(uRayColA, uRayColB, 0.35 * along + 0.25 * shaft1);
        float alpha = edgeFade2 * distFade * shimmer * openVis * 0.44;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
      }
    `,
  });
}

function createSkyBeaconMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x7cf0ff) },
      uColB: { value: new THREE.Color(0xffd98a) },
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
        float y = clamp(vUv.y, 0.0, 1.0);
        float fadeTop = (1.0 - y) * (1.0 - y);
        float fadeBot = smoothstep(0.0, 0.14, y);
        float pulse = 0.72 + 0.28 * sin(y * 12.0 - uTime * 2.4);
        float streak = 0.65 + 0.35 * sin(vUv.x * 18.84955 + uTime * 1.1);
        vec3 col = mix(uColB, uColA, y * 0.7 + 0.2 * pulse);
        float alpha = fadeTop * fadeBot * pulse * streak * 0.24;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.34));
      }
    `,
  });
}

function createCelestiaSkyDomeMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenithCol: { value: new THREE.Color(0x162b6b) },
      uMidCol: { value: new THREE.Color(0x4670c4) },
      uHorizonCol: { value: new THREE.Color(0xffd6a6) },
      uAuroraA: { value: new THREE.Color(0x6af8dc) },
      uAuroraB: { value: new THREE.Color(0xffde88) },
      uSunDirA: { value: new THREE.Vector3(0.42, 0.44, -0.79).normalize() },
      uSunDirB: { value: new THREE.Vector3(-0.34, 0.32, -0.88).normalize() },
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
      uniform vec3 uHorizonCol;
      uniform vec3 uAuroraA;
      uniform vec3 uAuroraB;
      uniform vec3 uSunDirA;
      uniform vec3 uSunDirB;
      varying vec3 vDir;

      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        // Luminous azure zenith -> cerulean celestial mid -> warm golden-peach cloud horizon
        float lowT = smoothstep(-0.24, 0.06, h);
        float midT = smoothstep(0.02, 0.36, h);
        float topT = smoothstep(0.28, 0.88, h);
        vec3 col = mix(uHorizonCol * 0.72, uHorizonCol, lowT);
        col = mix(col, uMidCol, midT);
        col = mix(col, uZenithCol, topT);

        // Warm sunlit golden-peach horizon band
        float horizBand = 1.0 - smoothstep(0.0, 0.24, abs(h - 0.01));
        col += vec3(0.28, 0.18, 0.10) * horizBand * horizBand * 0.65;

        // Primary Golden Celestial Sun + Concentric Halo Ring (pure multiplication)
        float dotA = max(0.0, dot(d, uSunDirA));
        float a2 = dotA * dotA;
        float a4 = a2 * a2;
        float a8 = a4 * a4;
        float a16 = a8 * a8;
        float discA = smoothstep(0.9965, 0.9988, dotA);
        float haloRingA = smoothstep(0.978, 0.985, dotA) * (1.0 - smoothstep(0.985, 0.992, dotA));
        col += vec3(1.0, 0.90, 0.66) * a4 * 0.20;
        col += vec3(1.0, 0.95, 0.78) * a16 * 0.42;
        col += vec3(1.0, 0.98, 0.90) * discA * 1.15;
        col += vec3(1.0, 0.88, 0.65) * haloRingA * 0.34;

        // Twin Companion Rose-Cyan Celestial Sun
        float dotB = max(0.0, dot(d, uSunDirB));
        float b2 = dotB * dotB;
        float b4 = b2 * b2;
        float b8 = b4 * b4;
        float b16 = b8 * b8;
        float discB = smoothstep(0.9978, 0.9993, dotB);
        col += vec3(0.68, 0.94, 1.0) * b8 * 0.22;
        col += vec3(0.92, 0.98, 1.0) * b16 * 0.36;
        col += vec3(1.0, 0.95, 1.0) * discB * 0.92;

        // Shimmering Emerald-Cyan & Golden Aurora Ribbons sweeping across upper sky
        if (h > 0.08 && h < 0.85) {
          float az = atan(d.x, d.z);
          float band1 = sin(az * 3.0 + uTime * 0.14 + sin(h * 11.0 - uTime * 0.22) * 1.35) * 0.5 + 0.5;
          float band2 = cos(az * 5.0 - uTime * 0.18 + cos(h * 14.0 + uTime * 0.16) * 1.25) * 0.5 + 0.5;
          float curtain = band1 * band2;
          float curtain3 = curtain * curtain * curtain;
          float altMask = smoothstep(0.10, 0.26, h) * (1.0 - smoothstep(0.56, 0.82, h));
          vec3 aurCol = mix(uAuroraA, uAuroraB, sin(az * 2.0 + h * 7.0 - uTime * 0.20) * 0.5 + 0.5);
          col += aurCol * curtain3 * altMask * 0.72;
        }

        // Crisp Twinkling Celestial Starfield in the upper twilight azure dome
        if (h > 0.16) {
          vec2 sp = d.xz / (h + 0.25);
          float g1 = sin(sp.x * 58.0 + 0.7) * cos(sp.y * 62.0 - 1.2);
          float g2 = sin((sp.x + sp.y) * 44.0 - 0.5) * cos((sp.x - sp.y) * 49.0 + 0.9);
          float starRaw = max(0.0, g1 * g2);
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.6 + sp.x * 19.0 + sp.y * 23.0);
          float star = smoothstep(0.76, 0.96, starRaw) * twinkle;
          float starAlt = smoothstep(0.16, 0.45, h);
          col += vec3(1.0, 0.96, 0.86) * star * starAlt * 0.95;
        }

        // Sunlit pastel horizon cloud banks framing the floating archipelago
        if (h > -0.05 && h < 0.28) {
          float azC = atan(d.x, d.z) + uTime * 0.005;
          float puff = 0.065 + 0.032 * sin(azC * 5.0 + 0.3) + 0.022 * cos(azC * 11.0 - 0.8) + 0.012 * sin(azC * 19.0);
          float cMask = smoothstep(-0.04, 0.02, h) * (1.0 - smoothstep(puff - 0.03, puff + 0.025, h));
          vec3 cCol = mix(vec3(0.84, 0.82, 0.96), vec3(1.0, 0.95, 0.86), smoothstep(0.0, puff, h));
          col = mix(col, cCol, cMask * 0.68);
        }

        gl_FragColor = vec4(min(col, vec3(1.45)), 1.0);
      }
    `,
  });
}

function createCloudSeaMaterial(THREE, radius) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCloudRadius: { value: radius },
      uTopCol: { value: new THREE.Color(0xfff6e6) },
      uMidCol: { value: new THREE.Color(0xdde4f8) },
      uDeepCol: { value: new THREE.Color(0x9cb2df) },
      uGoldRim: { value: new THREE.Color(0xffdba0) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vLocalXZ;
      varying float vBillow;
      void main() {
        vec3 p = position;
        float w1 = sin(p.x * 0.018 + uTime * 0.32) * cos(p.z * 0.016 - uTime * 0.26);
        float w2 = sin((p.x + p.z) * 0.011 - uTime * 0.22);
        p.y += w1 * 2.1 + w2 * 1.3;
        vLocalXZ = p.xz;
        vBillow = w1 * 0.5 + 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCloudRadius;
      uniform vec3 uTopCol;
      uniform vec3 uMidCol;
      uniform vec3 uDeepCol;
      uniform vec3 uGoldRim;
      varying vec2 vLocalXZ;
      varying float vBillow;

      void main() {
        float dist = length(vLocalXZ);
        float rNorm = clamp(dist / uCloudRadius, 0.0, 1.0);

        float puff1 = sin(vLocalXZ.x * 0.035 + uTime * 0.25) * cos(vLocalXZ.y * 0.032 - uTime * 0.20) * 0.5 + 0.5;
        float puff2 = sin(vLocalXZ.x * 0.078 - vLocalXZ.y * 0.064 + uTime * 0.35) * 0.5 + 0.5;
        float cloud = clamp(vBillow * 0.55 + puff1 * 0.30 + puff2 * 0.15, 0.0, 1.0);

        vec3 col = mix(uDeepCol, uMidCol, smoothstep(0.15, 0.58, cloud));
        col = mix(col, uTopCol, smoothstep(0.52, 0.92, cloud));
        col = mix(col, uGoldRim, smoothstep(0.45, 0.96, rNorm) * 0.52 + smoothstep(0.75, 1.0, cloud) * 0.22);

        float edgeFade = 1.0 - smoothstep(0.78, 1.0, rNorm);
        float alpha = clamp((0.86 + 0.10 * cloud) * edgeFade, 0.0, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createStarlightBridgeMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x7cf0ff) },
      uColB: { value: new THREE.Color(0xffe198) },
      uColC: { value: new THREE.Color(0xf4fdff) },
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
        // vUv.x = across bridge (0..1), vUv.y = along bridge length
        float across = abs(vUv.x - 0.5) * 2.0;
        float flow = sin(vUv.y * 28.0 - uTime * 2.6) * 0.5 + 0.5;
        float flow2 = cos(vUv.y * 14.0 + uTime * 1.4 + across * 4.0) * 0.5 + 0.5;
        float tileGrid = smoothstep(0.86, 0.96, abs(sin(vUv.y * 36.0)));
        float railGlow = smoothstep(0.74, 0.98, across);
        float centerLane = 1.0 - smoothstep(0.0, 0.26, across);

        vec3 col = mix(uColA, uColB, 0.32 + 0.34 * flow2 + 0.34 * railGlow);
        col += uColC * (centerLane * (0.28 + 0.24 * flow) + tileGrid * 0.25 + railGlow * 0.42);

        float alpha = clamp(0.68 + 0.22 * railGlow + 0.12 * centerLane + 0.08 * tileGrid, 0.0, 0.95);
        gl_FragColor = vec4(min(col, vec3(1.45)), alpha);
      }
    `,
  });
}

function createCelestialWaterMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(0x98fbff) },
      uDeep: { value: new THREE.Color(0x289cc4) },
      uGoldGlint: { value: new THREE.Color(0xfff4cf) },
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
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uGoldGlint;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float rip1 = sin(p.x * 16.0 + p.y * 12.0 + uTime * 2.2) * 0.5 + 0.5;
        float rip2 = cos(p.x * 13.0 - p.y * 17.0 - uTime * 1.8) * 0.5 + 0.5;
        float c = rip1 * rip2;
        float sparkle = c * c * c;

        vec3 col = mix(uDeep, uShallow, smoothstep(0.10, 0.88, r) * 0.65 + 0.35 * rip1);
        col += uGoldGlint * sparkle * 0.85;

        float foam = smoothstep(0.84, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r));
        col += vec3(0.95, 1.0, 1.0) * foam * 0.55;

        float alpha = clamp((0.78 + 0.14 * (1.0 - r)) * (1.0 - smoothstep(0.92, 1.0, r)), 0.0, 0.90);
        gl_FragColor = vec4(min(col, vec3(1.42)), alpha);
      }
    `,
  });
}

function createStarWaterfallMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uTopCol: { value: new THREE.Color(0x96faff) },
      uMidCol: { value: new THREE.Color(0x5adcf8) },
      uMistCol: { value: new THREE.Color(0xfff5dc) },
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
      uniform vec3 uTopCol;
      uniform vec3 uMidCol;
      uniform vec3 uMistCol;
      varying vec2 vUv;

      void main() {
        // vUv.y = 1 at spring crest, 0 at cloud-sea mist plunge
        float flow1 = sin(vUv.y * 18.0 + uTime * 4.4 + sin(vUv.x * 10.0) * 1.1) * 0.5 + 0.5;
        float flow2 = cos(vUv.y * 29.0 + uTime * 6.2 + vUv.x * 16.0) * 0.5 + 0.5;
        float streak = flow1 * 0.55 + flow2 * 0.45;
        float edge = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
        float bottomMist = 1.0 - smoothstep(0.0, 0.34, vUv.y);
        float topCrest = smoothstep(0.84, 1.0, vUv.y);

        vec3 col = mix(uMidCol, uTopCol, 0.45 + 0.45 * streak);
        col = mix(col, uMistCol, clamp(bottomMist * 0.72 + topCrest * 0.45 + streak * streak * 0.25, 0.0, 1.0));

        float alpha = edge * (0.58 + 0.32 * streak) * smoothstep(0.0, 0.14, vUv.y);
        gl_FragColor = vec4(min(col, vec3(1.45)), clamp(alpha, 0.0, 0.90));
      }
    `,
  });
}

/* ===== FLOATING SKY-ISLANDS & STARLIGHT BRIDGES LAYOUT ===== */

const ISLANDS = [
  // 0: Central Sanctuary Sky-Island
  { id: 'central', cx: 0, cz: 0, r: 320, baseH: 3.0, peakH: 22.0, depth: 56, theme: 'sanctuary' },
  // 1: East Blossom Pavilion Island
  { id: 'east', cx: 520, cz: -30, r: 160, baseH: 10.0, peakH: 16.0, depth: 38, theme: 'blossom' },
  // 2: West Crystal Spire Island
  { id: 'west', cx: -520, cz: -24, r: 160, baseH: 12.0, peakH: 18.0, depth: 40, theme: 'crystal' },
  // 3: North Star-Crown Citadel Peak
  { id: 'north', cx: 0, cz: -560, r: 200, baseH: 15.0, peakH: 24.0, depth: 48, theme: 'starcrown' },
  // 4: South Horizon Overlook
  { id: 'south', cx: 0, cz: 500, r: 145, baseH: 6.0, peakH: 10.5, depth: 34, theme: 'overlook' },
  // 5: Northeast Sky-Waterfall Island
  { id: 'ne', cx: 390, cz: -405, r: 145, baseH: 15.0, peakH: 20.5, depth: 38, theme: 'waterfall' },
  // 6: Northwest Windmill & Lantern Spire Island
  { id: 'nw', cx: -390, cz: -405, r: 145, baseH: 14.5, peakH: 21.0, depth: 38, theme: 'windmill' },
];
export { ISLANDS as CELESTIA_ISLANDS };

const CITADEL_CX = 0;
const CITADEL_CZ = -125;

function cloudSeaH(lx, lz) {
  return -14.0
    + Math.sin(lx * 0.011) * 1.15
    + Math.cos(lz * 0.013) * 1.05
    + Math.sin((lx + lz) * 0.007) * 0.72;
}

function islandSurfaceH(isl, lx, lz) {
  const dx = lx - isl.cx;
  const dz = lz - isl.cz;
  const d = Math.hypot(dx, dz);
  const rn = clamp(d / isl.r, 0, 1.3);

  if (isl.id === 'central') {
    // Lush rolling golden-emerald terraces
    let h = 2.6
      + Math.sin(lx * 0.022) * 1.65
      + Math.cos(lz * 0.020) * 1.55
      + Math.sin((lx - lz) * 0.015) * 1.15;

    // Gentle dome lift across middle terraces, tapering gracefully toward rim
    const dome = (1.0 - smoothstep(0.18, 0.96, rn)) * 4.2;
    h += dome;

    // Grand Arrival & Return Ivory Marble Plaza (r <= 62m around spawn/return)
    const plazaFlat = 1.0 - smoothstep(42, 68, Math.hypot(lx, lz - 18));
    h = lerp(h, 2.0, plazaFlat);

    // Twin Turquoise Celestial Reflection Pools at (+-34, +12), r = 16m
    for (let s = -1; s <= 1; s += 2) {
      const dp = Math.hypot(lx - s * 34, lz - 12);
      if (dp < 18.5) {
        const poolDip = 1.0 - smoothstep(12.0, 18.5, dp);
        h = lerp(h, 1.65, poolDip);
      }
    }

    // Ceremonial Northern Avenue & Grand Northern Celestial Starlight Citadel at (0, -125)
    const dCit = Math.hypot(lx - CITADEL_CX, lz - CITADEL_CZ);
    if (dCit < 86) {
      const citTerrace = 1.0 - smoothstep(32, 82, dCit);
      const citCore = 1.0 - smoothstep(26, 44, dCit);
      const targetCitH = 18.0 + citCore * 4.0;
      h = lerp(h, Math.max(h, targetCitH), citTerrace);
    }

    // Smooth ceremonial ascending ramp from plaza (z = -46) all the way onto Citadel plateau (z = -98)
    if (Math.abs(lx) < 19 && lz <= -42 && lz >= -108) {
      const rampLat = 1.0 - smoothstep(10.0, 19.0, Math.abs(lx));
      const rampU = smoothstep(-46, -98, lz);
      const rampH = lerp(2.0, 22.0, rampU);
      h = lerp(h, Math.max(h, rampH), rampLat * 0.94);
    }

    // Gentle rim leveling so all 6 Starlight Bridges attach cleanly
    const rimBlend = smoothstep(0.82, 1.0, rn);
    h = lerp(h, 4.4, rimBlend * 0.65);

    // Return Doorway tiered marble dais at (0, +48) with north-facing steps toward spawn (0, +32)
    const rlx = lx - CELESTIA_REALM_DEF.returnOffset[0];
    const rlz = CELESTIA_REALM_DEF.returnOffset[1] - lz; // +Z toward North (plaza/spawn)
    const rDist = Math.hypot(rlx, rlz);
    if (rDist <= 14.5) {
      const daisTop = 2.95;
      if (rlz >= 5.2 && rlz <= 14.2 && Math.abs(rlx) <= 6.2) {
        const sideB = 1.0 - smoothstep(4.8, 6.2, Math.abs(rlx));
        const stT = 1.0 - smoothstep(5.5, 13.5, rlz);
        const stH = lerp(h, daisTop, stT);
        h = lerp(h, stH, sideB);
      } else if (rDist <= 7.2) {
        h = daisTop;
      } else if (rDist <= 11.4) {
        h = lerp(h, daisTop, 1.0 - smoothstep(7.2, 11.4, rDist));
      }
    }

    return h;
  }

  // Satellite Sky-Islands: crisp raised terraced plateau + sculpted central monument mound
  const wave = Math.sin(lx * 0.032 + isl.cx * 0.01) * 1.15 + Math.cos(lz * 0.030 - isl.cz * 0.01) * 1.05;
  const centerCrown = (1.0 - smoothstep(0.18, 0.72, rn)) * (isl.peakH - isl.baseH);
  const rimTaper = smoothstep(0.80, 1.02, rn) * 1.8;
  let h = isl.baseH + centerCrown + wave * (1.0 - smoothstep(0.5, 1.0, rn)) - rimTaper;

  // Flat monument plaza in the heart of each satellite island
  const monFlat = 1.0 - smoothstep(18, 34, d);
  h = lerp(h, isl.peakH - 0.8, monFlat);

  // Northeast Sky-Waterfall spring basin (shallow crystalline basin around center)
  if (isl.id === 'ne' && d < 28) {
    const basin = 1.0 - smoothstep(16, 28, d);
    h = lerp(h, isl.peakH - 1.35, basin);
  }

  return h;
}

// Precompute the 6 Radiant Starlight Bridges physically connecting Central Sanctuary to all 6 Satellite Islands
const BRIDGES = (function buildBridgeDefs() {
  const defs = [
    { satIdx: 1, archH: 4.4 }, // East Blossom Pavilion
    { satIdx: 2, archH: 4.6 }, // West Crystal Spire
    { satIdx: 3, archH: 5.5 }, // North Star-Crown Peak
    { satIdx: 4, archH: 3.8 }, // South Horizon Overlook
    { satIdx: 5, archH: 6.2 }, // NE Sky-Waterfall Island
    { satIdx: 6, archH: 6.0 }, // NW Windmill & Lantern Spire
  ];
  const cIsl = ISLANDS[0];
  return defs.map((d) => {
    const sat = ISLANDS[d.satIdx];
    const vx = sat.cx - cIsl.cx;
    const vz = sat.cz - cIsl.cz;
    const dist = Math.hypot(vx, vz);
    const ux = vx / dist;
    const uz = vz / dist;
    const startR = cIsl.r - 14;
    const endDist = dist - (sat.r - 14);
    const x0 = cIsl.cx + ux * startR;
    const z0 = cIsl.cz + uz * startR;
    const x1 = cIsl.cx + ux * endDist;
    const z1 = cIsl.cz + uz * endDist;
    const y0 = islandSurfaceH(cIsl, x0, z0);
    const y1 = islandSurfaceH(sat, x1, z1);
    const len = Math.hypot(x1 - x0, z1 - z0);
    return {
      satIdx: d.satIdx,
      x0, z0, y0,
      x1, z1, y1,
      ux, uz,
      px: -uz, pz: ux,
      len,
      archH: d.archH,
      halfW: 5.4,
    };
  });
})();

function bridgeDeckY(b, u) {
  const uc = clamp(u, 0, 1);
  return lerp(b.y0, b.y1, smoothstep(0, 1, uc)) + Math.sin(uc * Math.PI) * b.archH;
}

function localWorldFloorH(lx, lz) {
  const baseC = cloudSeaH(lx, lz);
  let surf = baseC;

  // All 7 Floating Sky-Islands with smooth buoyant cloud-cushion aprons outside rim (max slope < 1.5m/m)
  for (let i = 0; i < ISLANDS.length; i++) {
    const isl = ISLANDS[i];
    const d = Math.hypot(lx - isl.cx, lz - isl.cz);
    if (d < isl.r + 28) {
      const topH = islandSurfaceH(isl, lx, lz);
      const w = 1.0 - smoothstep(isl.r - 4, isl.r + 24, d);
      const cand = lerp(baseC, topH, w);
      if (cand > surf) surf = cand;
    }
  }

  // All 6 Glowing Starlight Bridges
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    const rx = lx - b.x0;
    const rz = lz - b.z0;
    const along = rx * b.ux + rz * b.uz;
    const u = along / b.len;
    if (u >= -0.08 && u <= 1.08) {
      const perp = Math.abs(rx * b.px + rz * b.pz);
      if (perp <= b.halfW + 14.0) {
        const wLat = 1.0 - smoothstep(b.halfW, b.halfW + 13.0, perp);
        const wLon = smoothstep(-0.05, 0.04, u) * (1.0 - smoothstep(0.96, 1.05, u));
        const bY = lerp(baseC, bridgeDeckY(b, u), wLat * wLon);
        if (bY > surf) surf = bY;
      }
    }
  }

  return surf;
}

function planIslandGroves(THREE) {
  const treeRng = mulberry32(314159);
  const treePlacements = [];
  const treePalette = [
    new THREE.Color(0xffb4d4), // Sakura Pink
    new THREE.Color(0xffd97a), // Celestial Gold
    new THREE.Color(0xffc9e4), // Soft Blossom Rose
    new THREE.Color(0xffe79e), // Sunlit Amber-Gold
    new THREE.Color(0x8ff2d8), // Celestial Jade Blossom
  ];

  const modelTrees = [], treeSpecies = {};
  // Index the trees by the cells under their crowns for spacing and baked ground shade.
  const cells = new Map();
  const cellKey = (x, z) => Math.floor(x / 16) * 256 + Math.floor(z / 16);
  function shadeAt(x, z) {
    const trees = cells.get(cellKey(x, z));
    if (!trees) return 0;
    let shade = 0;
    for (const t of trees) {
      const d2 = (t.x - x) ** 2 + (t.z - z) ** 2;
      shade = Math.max(shade, 1 - d2 / t.radius2);
    }
    return shade * shade;
  }

  // Keep clear sightlines from both entrances and along all six bridge axes.
  function canPlant(isl, x, z) {
    const d = Math.hypot(x - isl.cx, z - isl.cz);
    if (d > isl.r - 12 || d < 36) return false;
    if (isl.id === 'central') {
      if (Math.hypot(x, z - 14) < 61 || Math.hypot(x - CITADEL_CX, z - CITADEL_CZ) < 54) return false;
      if (Math.abs(x) < 23 && z > CITADEL_CZ && z < 70) return false;
    }
    if (isl.id === 'north' && d < 68) return false;
    if (isl.id === 'west' && d < 58) return false;
    if (isl.id === 'south' && Math.hypot(x, z - isl.cz - 18) < 36) return false;
    for (const b of BRIDGES) {
      if (x * b.ux + z * b.uz > 0 && Math.abs(x * b.px + z * b.pz) < b.halfW + 6) return false;
    }
    return true;
  }

  for (const isl of ISLANDS) {
    function plant(x, z, species, height) {
      if (cells.get(cellKey(x, z))?.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 8 ** 2)) return;
      const y = islandSurfaceH(isl, x, z);
      const yaw = treeRng() * Math.PI * 2;
      if (species) {
        modelTrees.push({ species, x, y, z, height, yaw });
        treeSpecies[species] = (treeSpecies[species] || 0) + 1;
      } else {
        const paletteSize = isl.id === 'east' ? 3 : treePalette.length;
        const col = treePalette[Math.floor(treeRng() * paletteSize)];
        treePlacements.push({ x, y, z, sc: height / 10, ry: yaw, col });
      }
      const tree = { x, z, radius2: Math.min(16, Math.max(8, height * 0.65)) ** 2 };
      for (let dx = -16; dx <= 16; dx += 16) {
        for (let dz = -16; dz <= 16; dz += 16) {
          const key = cellKey(x + dx, z + dz);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(tree);
        }
      }
    }

    // Frame the reflection pools and the final parkour landing with mature trees.
    if (isl.id === 'central') {
      plant(-22, 32, 'forest_oak', 15);
      plant(23, 31, 'forest_oak', 13);
      plant(-25, -11, 'forest_ancient', 17);
      plant(26, -10, 'forest_banyan', 21);
      plant(-53, 17, 'forest_banyan', 23);
      plant(54, 14, 'forest_ancient', 19);
    } else if (isl.id === 'south') {
      plant(-16, isl.cz + isl.r - 29, 'forest_oak', 15);
      plant(18, isl.cz + isl.r - 35, 'pine_tree', 21);
      plant(27, isl.cz + isl.r - 27, 'forest_oak', 12);
    }

    // Vary the mix by island. Small groups leave open grass between the crowns.
    const highland = isl.id === 'north' || isl.id === 'nw' || isl.id === 'west';
    const groves = Math.ceil(Math.PI * isl.r ** 2 / 2300);
    for (let i = 0; i < groves; i++) {
      const a = treeRng() * Math.PI * 2;
      const r = Math.sqrt(treeRng()) * (isl.r - 14);
      const cx = isl.cx + Math.cos(a) * r, cz = isl.cz + Math.sin(a) * r;
      const pines = treeRng() < (highland ? 0.68 : 0.20);
      const size = 5 + Math.floor(treeRng() * 7);
      for (let j = 0; j < size; j++) {
        const angle = treeRng() * Math.PI * 2;
        const spread = j ? 8 + treeRng() * 22 : 0;
        const x = cx + Math.cos(angle) * spread, z = cz + Math.sin(angle) * spread;
        if (!canPlant(isl, x, z)) continue;
        const scale = 0.70 + treeRng() * 0.56;
        if (treeRng() < (isl.id === 'east' ? 0.42 : 0.17)) {
          plant(x, z, null, 12 * scale);
        } else if (!j && !pines) {
          plant(x, z, isl.id === 'ne' || treeRng() < 0.4 ? 'forest_banyan' : 'forest_ancient', 22 * scale);
        } else {
          const pine = treeRng() < (pines ? 0.82 : 0.13);
          plant(x, z, pine ? 'pine_tree' : 'forest_oak', (pine ? 21 : 15) * scale);
        }
      }
    }
  }
  return { treePlacements, modelTrees, treeSpecies, shadeAt };
}

/* ===== MAIN FACTORY: createCelestiaRealm ===== */

export function createCelestiaRealm(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createCelestiaRealm requires ctx.THREE');

  const scene = ctx.scene || null;
  const groundY = typeof ctx.groundY === 'function' ? ctx.groundY : null;
  const toon = typeof ctx.toon === 'function' ? ctx.toon : null;

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTexs = [];
  const colliders = [];

  function trackGeo(g) {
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

  // Strictly strip PBR props before invoking toon() so THREE.MeshToonMaterial emits 0 warnings!
  function makeToonOrStd(color, opts = {}) {
    if (typeof toon === 'function' && !opts._std) {
      const toonOpts = Object.assign({}, opts);
      delete toonOpts._std;
      delete toonOpts.roughness;
      delete toonOpts.metalness;
      delete toonOpts.envMapIntensity;
      delete toonOpts.clearcoat;
      delete toonOpts.clearcoatRoughness;
      return trackMat(toon(color, toonOpts));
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

  function addCylinderCollider(lx, lz, radius, minY = -200, maxY = 400) {
    colliders.push({ kind: 'cyl', lx, lz, r: radius, minY, maxY });
  }

  /* ===== COORDINATES & FLOOR QUERIES ===== */

  const owX = CELESTIA_REALM_DEF.overworldX;
  const owZ = CELESTIA_REALM_DEF.overworldZ;
  const rawOwY = groundY ? groundY(owX, owZ) : 6.02;
  const owY = Number.isFinite(rawOwY) ? rawOwY : 6.02;

  // Sample hillside max elevation across the marble terrace footprint (r = 9.5m) so ALL tiers clear +X slopes!
  let maxTerraceRelY = 0;
  if (groundY) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const gy = groundY(owX + Math.cos(ang) * 9.5, owZ + Math.sin(ang) * 9.5);
      if (Number.isFinite(gy)) maxTerraceRelY = Math.max(maxTerraceRelY, gy - owY);
    }
  }
  const OW_TERRACE_H = Math.max(1.25, maxTerraceRelY + 0.45);

  // Compute bottom step height safely above the right-side (+X) meadow slope across stair width
  let maxFootGroundRelY = -1.6;
  if (groundY) {
    let hi = -Infinity;
    for (let sx = -3.4; sx <= 3.4; sx += 1.7) {
      const gy = groundY(owX + sx, owZ + 14.8);
      if (Number.isFinite(gy) && gy - owY > hi) hi = gy - owY;
    }
    if (Number.isFinite(hi)) maxFootGroundRelY = hi;
  }
  const stepFootRelY = clamp(maxFootGroundRelY + 0.24, -2.4, OW_TERRACE_H - 1.2);

  const cX = CELESTIA_REALM_DEF.centerX;
  const cZ = CELESTIA_REALM_DEF.centerZ;
  const fY = CELESTIA_REALM_DEF.floorY;
  const realmRadius = CELESTIA_REALM_DEF.radius;

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - owX;
    const lz = z - owZ;
    const d = Math.hypot(lx, lz);
    if (d > 17.5) return null;

    const rawBase = groundY ? groundY(x, z) : owY;
    const safeBase = Number.isFinite(rawBase) ? rawBase : owY;
    const topY = owY + OW_TERRACE_H;
    const footY = Math.max(safeBase, owY + stepFootRelY);

    // Wide southern approach marble stairs (zLocal = +6.4 .. +16.6, |xLocal| <= 5.0)
    if (lz >= 5.8 && lz <= 16.8 && Math.abs(lx) <= 5.2) {
      const sideBlend = 1.0 - smoothstep(3.8, 5.2, Math.abs(lx));
      if (lz <= 15.2) {
        const stairT = 1.0 - smoothstep(6.4, 15.0, lz);
        const stairY = lerp(footY, topY, stairT);
        return lerp(safeBase, stairY, sideBlend);
      }
      // Smooth welcome apron from bottom step (lz = 15.0) down to meadow at approachPos (lz = 16.8)
      const apronT = 1.0 - smoothstep(15.0, 16.8, lz);
      return lerp(safeBase, lerp(safeBase, footY, apronT), sideBlend);
    }

    // Tiered circular/octagonal marble terrace (r = 10.5m, flat deck inside r <= 7.8m)
    if (d <= 7.8) return topY;
    if (d <= 12.2) {
      const t = 1.0 - smoothstep(7.8, 12.2, d);
      return lerp(safeBase, topY, t);
    }
    return null;
  }

  let houseSys = null;

  function floorAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - cX;
    const lz = z - cZ;
    if (Math.hypot(lx, lz) > realmRadius + 40) return null;
    const h = localWorldFloorH(lx, lz);
    let y = Number.isFinite(fY + h) ? fY + h : fY;
    if (houseSys) {
      const hy = houseSys.floorAt(x, z, feetY);
      if (hy !== null && hy > y) y = hy;
    }
    return y;
  }

  const rawAppY = overworldFloorAt(owX, owZ + 16);
  const fallbackAppY = groundY ? groundY(owX, owZ + 16) : owY - 2.2;
  const appY = Number.isFinite(rawAppY) ? rawAppY : (Number.isFinite(fallbackAppY) ? fallbackAppY : owY);

  const overworldPos = { x: owX, y: owY + OW_TERRACE_H, z: owZ };
  const approachPos = { x: owX, y: appY, z: owZ + 16, face: Math.PI };
  const spawnX = cX + CELESTIA_REALM_DEF.spawnOffset[0];
  const spawnZ = cZ + CELESTIA_REALM_DEF.spawnOffset[1];
  const spawnPos = { x: spawnX, y: floorAt(spawnX, spawnZ), z: spawnZ, face: Math.PI };
  const returnX = cX + CELESTIA_REALM_DEF.returnOffset[0];
  const returnZ = cZ + CELESTIA_REALM_DEF.returnOffset[1];
  const returnPos = { x: returnX, y: floorAt(returnX, returnZ), z: returnZ };

  /* ===== SHARED TEXTURES & MATERIALS ===== */

  const starPetalTex = trackTex(makeStarPetalTexture(THREE));
  const groundTex = trackTex(makeCelestialMarbleGroundTexture(THREE));

  const ivoryMarbleMat = makeToonOrStd(0xf7f2e8, { roughness: 0.52, metalness: 0.06 });
  const celestiaGoldMat = makeStdMat({
    color: 0xffd97a,
    emissive: 0x7c5310,
    emissiveIntensity: 0.36,
    roughness: 0.22,
    metalness: 0.78,
  });
  const lapisRuneMat = makeStdMat({
    color: 0x22387c,
    emissive: 0x2668b8,
    emissiveIntensity: 0.58,
    roughness: 0.32,
    metalness: 0.25,
  });
  const doorLeafMat = makeStdMat({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.28,
  });
  const stainedGlassMat = makeStdMat({
    color: 0x8ef2ff,
    emissive: 0x5cc8ff,
    emissiveIntensity: 0.92,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
  });
  const seamGlowMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xb8faff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const crystalGlowMat = makeStdMat({
    color: 0x7cf0ff,
    emissive: 0x45d8ff,
    emissiveIntensity: 1.15,
    roughness: 0.16,
    metalness: 0.14,
    vertexColors: true,
  });
  const starRingGlowMat = makeStdMat({
    color: 0xffe494,
    emissive: 0xffb848,
    emissiveIntensity: 0.72,
    roughness: 0.20,
    metalness: 0.72,
  });

  const islandTopMat = makeToonOrStd(0xffffff, {
    map: groundTex,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });
  const islandRockMat = makeToonOrStd(0xffffff, {
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.06,
  });
  const archVertexMat = makeToonOrStd(0xffffff, {
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.12,
  });
  const cloudPuffMat = makeToonOrStd(0xfff8ec, {
    roughness: 0.92,
    metalness: 0.0,
  });
  const treeTrunkMat = makeToonOrStd(0xdacbb6, { roughness: 0.82, metalness: 0.02 });
  const treeCanopyMat = makeToonOrStd(0xffffff, { roughness: 0.62, metalness: 0.04 });
  const lanternFrameMat = makeStdMat({
    color: 0xf4cf6e,
    emissive: 0x624208,
    emissiveIntensity: 0.30,
    roughness: 0.28,
    metalness: 0.68,
  });
  const lanternCoreMat = makeStdMat({
    color: 0xfff4cf,
    emissive: 0xffd268,
    emissiveIntensity: 1.45,
    roughness: 0.12,
    metalness: 0.05,
  });

  /* ===== HELPER: BUILD INTERACTIVE CELESTIAL DOUBLE DOORWAY (OVERWORLD & RETURN) ===== */

  function buildSingleDoorLeafGeo(isRight) {
    const parts = [];
    const sgn = isRight ? -1 : 1; // left leaf extends +X from x=0; right leaf extends -X from x=0
    const leafW = 2.54;
    const leafH = 7.05;
    const cx = sgn * (leafW * 0.5);
    const cy = leafH * 0.5;

    // Warm celestial ivory-white carved timber/marble main slab
    const slab = new THREE.BoxGeometry(leafW, leafH, 0.24);
    pushTransformedPart(THREE, parts, slab, { x: cx, y: cy, color: 0xf6f0e4 });
    slab.dispose();

    // Sculpted raised ivory perimeter stiles & rails (front & back so 360-degree crisp!)
    const railH = new THREE.BoxGeometry(leafW - 0.06, 0.34, 0.30);
    pushTransformedPart(THREE, parts, railH, { x: cx, y: 0.22, color: 0xfbf7ee });
    pushTransformedPart(THREE, parts, railH, { x: cx, y: leafH - 0.22, color: 0xfbf7ee });
    pushTransformedPart(THREE, parts, railH, { x: cx, y: 3.15, color: 0xfbf7ee });
    railH.dispose();

    const stileV = new THREE.BoxGeometry(0.28, leafH - 0.12, 0.30);
    pushTransformedPart(THREE, parts, stileV, { x: sgn * 0.18, y: cy, color: 0xfbf7ee });
    pushTransformedPart(THREE, parts, stileV, { x: sgn * (leafW - 0.18), y: cy, color: 0xfbf7ee });
    stileV.dispose();

    // Deep lapis-indigo recessed celestial panels (upper & lower, front & back)
    const upperPanel = new THREE.BoxGeometry(leafW - 0.72, 3.15, 0.27);
    pushTransformedPart(THREE, parts, upperPanel, { x: cx, y: 5.05, color: 0x1f357a });
    upperPanel.dispose();

    const lowerPanel = new THREE.BoxGeometry(leafW - 0.72, 2.20, 0.27);
    pushTransformedPart(THREE, parts, lowerPanel, { x: cx, y: 1.68, color: 0x1b2e6a });
    lowerPanel.dispose();

    // Golden embossed trim frames around the lapis panels
    const trimTop = new THREE.BoxGeometry(leafW - 0.62, 0.09, 0.32);
    pushTransformedPart(THREE, parts, trimTop, { x: cx, y: 6.64, color: 0xffd56e });
    pushTransformedPart(THREE, parts, trimTop, { x: cx, y: 3.46, color: 0xffd56e });
    pushTransformedPart(THREE, parts, trimTop, { x: cx, y: 2.82, color: 0xffd56e });
    pushTransformedPart(THREE, parts, trimTop, { x: cx, y: 0.56, color: 0xffd56e });
    trimTop.dispose();

    const trimSide = new THREE.BoxGeometry(0.09, 3.24, 0.32);
    pushTransformedPart(THREE, parts, trimSide, { x: cx - 0.90, y: 5.05, color: 0xffd56e });
    pushTransformedPart(THREE, parts, trimSide, { x: cx + 0.90, y: 5.05, color: 0xffd56e });
    trimSide.dispose();

    // Embossed golden celestial Sun (left leaf) / Crescent-Moon & Star (right leaf) reliefs (both faces!)
    const sunRing = new THREE.TorusGeometry(0.56, 0.065, 6, 20);
    const sunRay = new THREE.ConeGeometry(0.09, 0.42, 4);
    const diamondStar = new THREE.OctahedronGeometry(0.24, 0);
    for (let fz = -1; fz <= 1; fz += 2) {
      const zFace = fz * 0.16;
      // Upper medallion
      pushTransformedPart(THREE, parts, sunRing, { x: cx, y: 5.10, z: zFace, color: 0xffe082 });
      pushTransformedPart(THREE, parts, diamondStar, { x: cx, y: 5.10, z: zFace, sy: 1.45, color: isRight ? 0x8ef2ff : 0xffe99a });
      const rayCount = isRight ? 6 : 8;
      for (let r = 0; r < rayCount; r++) {
        const a = (r / rayCount) * Math.PI * 2;
        pushTransformedPart(THREE, parts, sunRay, {
          x: cx + Math.cos(a) * 0.72,
          y: 5.10 + Math.sin(a) * 0.72,
          z: zFace,
          rz: a - Math.PI * 0.5,
          color: 0xffd464,
        });
      }
      // Lower celestial star emblem
      pushTransformedPart(THREE, parts, diamondStar, { x: cx, y: 1.70, z: zFace, sx: 1.1, sy: 1.6, sz: 0.5, color: 0xffd978 });
      // Sculpted brass ring knocker near inner seam (y = 3.15)
      const knockerX = sgn * (leafW - 0.46);
      const boss = new THREE.CylinderGeometry(0.14, 0.18, 0.10, 8);
      pushTransformedPart(THREE, parts, boss, { x: knockerX, y: 3.15, z: fz * 0.17, rx: Math.PI * 0.5, color: 0xffd260 });
      boss.dispose();
      const ring = new THREE.TorusGeometry(0.20, 0.045, 6, 14);
      pushTransformedPart(THREE, parts, ring, { x: knockerX, y: 2.94, z: fz * 0.21, color: 0xffe288 });
      ring.dispose();
    }
    sunRing.dispose();
    sunRay.dispose();
    diamondStar.dispose();

    // Brass hinge barrels along outer hinge edge (x = 0)
    const hingeGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.44, 8);
    for (let h = 0; h < 3; h++) {
      pushTransformedPart(THREE, parts, hingeGeo, { x: sgn * 0.04, y: 1.15 + h * 2.35, color: 0xffcf5c });
    }
    hingeGeo.dispose();

    const geo = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return geo;
  }

  const sharedLeftLeafGeo = buildSingleDoorLeafGeo(false);
  const sharedRightLeafGeo = buildSingleDoorLeafGeo(true);

  function buildInteractiveDoorwayAssembly(opts) {
    const {
      isReturn,
      terraceH,
      stepFootY,
      bannerHeader,
      bannerTitle,
      bannerSub,
    } = opts;

    const group = new THREE.Group();
    group.name = isReturn ? 'celestia_return_doorway' : 'celestia_overworld_doorway';

    const marbleParts = [];
    const goldParts = [];
    const lapisParts = [];
    const glassParts = [];

    // 1. Tiered Octagonal/Circular Marble Terrace (r = 10.5m, deep footing to -4.2m)
    const footingH = terraceH + 4.2;
    const footing = new THREE.CylinderGeometry(10.5, 11.4, footingH, 12);
    pushTransformedPart(THREE, marbleParts, footing, { y: -4.2 + footingH * 0.5 });
    footing.dispose();

    const tier1 = new THREE.CylinderGeometry(9.6, 10.2, 0.34, 12);
    pushTransformedPart(THREE, marbleParts, tier1, { y: terraceH - 0.56 });
    tier1.dispose();

    const tier2 = new THREE.CylinderGeometry(8.5, 9.0, 0.32, 12);
    pushTransformedPart(THREE, marbleParts, tier2, { y: terraceH - 0.24 });
    tier2.dispose();

    const deckTop = new THREE.CylinderGeometry(7.7, 8.0, 0.26, 16);
    pushTransformedPart(THREE, marbleParts, deckTop, { y: terraceH - 0.10 });
    deckTop.dispose();

    // Gilded celestial compass inlay rings on terrace top
    const deckRingOuter = new THREE.TorusGeometry(6.3, 0.11, 6, 36);
    pushTransformedPart(THREE, goldParts, deckRingOuter, { y: terraceH + 0.03, rx: Math.PI * 0.5 });
    deckRingOuter.dispose();
    const deckRingInner = new THREE.TorusGeometry(3.8, 0.09, 6, 28);
    pushTransformedPart(THREE, lapisParts, deckRingInner, { y: terraceH + 0.03, rx: Math.PI * 0.5 });
    deckRingInner.dispose();

    // Wide Southern Approach Marble Steps (6 crisp steps + grounded welcome tread) conforming cleanly above hillside
    const stepCount = isReturn ? 6 : 8;
    const stepTop = terraceH;
    const stepBot = Math.min(stepTop - 0.65, stepFootY);
    const stairBaseW = isReturn ? 8.8 : 7.4;
    const stepSpanZ = 8.4;
    for (let s = 0; s < stepCount; s++) {
      const f = (s + 1) / stepCount;
      const syTop = lerp(stepTop, stepBot, f);
      const sz = 6.6 + f * stepSpanZ;
      const sw = isReturn ? (stairBaseW + s * 0.25) : (stairBaseW - (s === stepCount - 1 ? 0.4 : 0));
      const treadD = (stepSpanZ / stepCount) + 0.22;
      const boxH = Math.max(1.8, syTop + 4.6);
      const stepBox = new THREE.BoxGeometry(sw, boxH, treadD);
      pushTransformedPart(THREE, marbleParts, stepBox, {
        y: syTop - boxH * 0.5,
        z: sz,
      });
      stepBox.dispose();

      // Thin golden nosing trim on each step riser
      const trim = new THREE.BoxGeometry(sw + 0.04, 0.06, 0.12);
      pushTransformedPart(THREE, goldParts, trim, { y: syTop - 0.015, z: sz + treadD * 0.5 - 0.04 });
      trim.dispose();
    }

    // Flanking marble retaining cheek walls & glowing celestial rune plinths (seated strictly ABOVE hillside!)
    const orbAnchors = [];
    const cheekX = isReturn ? 5.15 : 4.25;
    for (let side = -1; side <= 1; side += 2) {
      const cheekTopStart = stepTop + 0.95;
      const cheekTopEnd = stepBot + 0.85;
      const cheekMidY = (cheekTopStart + cheekTopEnd) * 0.5;
      const cheekH = 4.6;
      const cheek = new THREE.BoxGeometry(1.05, cheekH, 9.2);
      pushTransformedPart(THREE, marbleParts, cheek, {
        x: side * cheekX,
        y: cheekMidY - cheekH * 0.5 + 0.35,
        z: 10.6,
        rx: Math.atan2(cheekTopStart - cheekTopEnd, 9.2),
      });
      cheek.dispose();

      // Golden handrail cap along the marble retaining cheek wall
      const capRail = new THREE.BoxGeometry(1.18, 0.18, 9.35);
      pushTransformedPart(THREE, goldParts, capRail, {
        x: side * cheekX,
        y: cheekMidY + 0.42,
        z: 10.6,
        rx: Math.atan2(cheekTopStart - cheekTopEnd, 9.2),
      });
      capRail.dispose();

      // Glowing Celestial Rune Plinths flanking upper terrace & lower stair entrance
      const plinthPositions = [
        [side * 5.65, terraceH + 0.02, 5.2],
        [side * (cheekX + 0.32), stepBot + 0.08, 15.1],
      ];
      for (let p = 0; p < plinthPositions.length; p++) {
        const [px, pyDefault, pz] = plinthPositions[p];
        let py = pyDefault;
        if (!isReturn && groundY) {
          const gLocal = groundY(owX + px, owZ + pz);
          if (Number.isFinite(gLocal)) {
            py = Math.max(pyDefault, (gLocal - owY) + 0.18);
          }
        }
        // Deep foundation sub-pedestal so plinth NEVER floats on downhill side nor sinks on uphill side!
        const subPed = new THREE.CylinderGeometry(0.86, 0.98, 3.2, 8);
        pushTransformedPart(THREE, marbleParts, subPed, { x: px, y: py - 1.55, z: pz });
        subPed.dispose();

        const base = new THREE.CylinderGeometry(0.72, 0.88, 1.65, 8);
        pushTransformedPart(THREE, marbleParts, base, { x: px, y: py + 0.82, z: pz });
        base.dispose();
        const runeBand = new THREE.CylinderGeometry(0.75, 0.75, 0.55, 8);
        pushTransformedPart(THREE, lapisParts, runeBand, { x: px, y: py + 0.92, z: pz });
        runeBand.dispose();
        const cap = new THREE.CylinderGeometry(0.86, 0.68, 0.24, 8);
        pushTransformedPart(THREE, goldParts, cap, { x: px, y: py + 1.72, z: pz });
        cap.dispose();
        orbAnchors.push([px, py + 2.45, pz]);
      }
    }

    // 2. Grand Standalone Celestial Marble & Gilded-Gold Double Doorframe
    // Clear walkable opening: 5.2m wide (x = -2.60 .. +2.60) x 7.2m tall (y = terraceH .. terraceH + 7.20)
    const openTopY = terraceH + 7.20;
    const archCenterY = openTopY;
    const archR = 2.65;

    // Inner stone door jamb pillars (|x| = 2.62 .. 4.10, z = -0.85 .. +0.42 so open leaves NEVER clip!)
    for (let side = -1; side <= 1; side += 2) {
      const jx = side * 3.36;
      const jamb = new THREE.BoxGeometry(1.48, 7.60, 1.24);
      pushTransformedPart(THREE, marbleParts, jamb, { x: jx, y: terraceH + 3.80, z: -0.20 });
      jamb.dispose();

      // Golden inner jamb moulding
      const mould = new THREE.BoxGeometry(0.16, 7.35, 1.30);
      pushTransformedPart(THREE, goldParts, mould, { x: side * 2.66, y: terraceH + 3.68, z: -0.20 });
      mould.dispose();

      // Sculpted Fluted Corinthian Outer Marble Pillars (x = +-4.75, rising to y = terraceH + 9.2m)
      const colX = side * 4.78;
      const colH = 8.40;
      const colPlinth = new THREE.BoxGeometry(1.85, 1.05, 1.85);
      pushTransformedPart(THREE, marbleParts, colPlinth, { x: colX, y: terraceH + 0.52, z: -0.20 });
      colPlinth.dispose();

      const shaft = new THREE.CylinderGeometry(0.62, 0.72, colH, 12);
      pushTransformedPart(THREE, marbleParts, shaft, { x: colX, y: terraceH + 1.05 + colH * 0.5, z: -0.20 });
      shaft.dispose();

      const flute = new THREE.CylinderGeometry(0.10, 0.12, colH - 0.5, 6);
      for (let f = 0; f < 8; f++) {
        const fa = (f / 8) * Math.PI * 2;
        pushTransformedPart(THREE, marbleParts, flute, {
          x: colX + Math.cos(fa) * 0.64,
          y: terraceH + 1.05 + colH * 0.5,
          z: -0.20 + Math.sin(fa) * 0.64,
        });
      }
      flute.dispose();

      // Corinthian golden necking ring & flared acanthus capital
      const neck = new THREE.TorusGeometry(0.68, 0.09, 6, 18);
      pushTransformedPart(THREE, goldParts, neck, { x: colX, y: terraceH + 9.15, z: -0.20, rx: Math.PI * 0.5 });
      neck.dispose();

      const capBell = new THREE.CylinderGeometry(1.12, 0.64, 0.96, 8);
      pushTransformedPart(THREE, marbleParts, capBell, { x: colX, y: terraceH + 9.65, z: -0.20 });
      capBell.dispose();

      const capAbacus = new THREE.BoxGeometry(2.15, 0.34, 2.05);
      pushTransformedPart(THREE, goldParts, capAbacus, { x: colX, y: terraceH + 10.22, z: -0.20 });
      capAbacus.dispose();

      // Sculpted marble wing-scroll buttress outside each Corinthian pillar
      const wing = new THREE.BoxGeometry(1.15, 4.2, 0.92);
      pushTransformedPart(THREE, marbleParts, wing, { x: side * 5.95, y: terraceH + 2.1, z: -0.22, rz: side * 0.16 });
      wing.dispose();
      const wingTrim = new THREE.CylinderGeometry(0.32, 0.32, 0.98, 10);
      pushTransformedPart(THREE, goldParts, wingTrim, { x: side * 6.32, y: terraceH + 4.25, z: -0.22, rx: Math.PI * 0.5 });
      wingTrim.dispose();
      orbAnchors.push([side * 6.32, terraceH + 5.15, -0.22]);
    }

    // Horizontal Door Transom Lintel Beam (separates rectangular doors from stained-glass semicircular fanlight!)
    const lintel = new THREE.BoxGeometry(6.8, 0.44, 1.30);
    pushTransformedPart(THREE, marbleParts, lintel, { y: openTopY + 0.14, z: -0.20 });
    lintel.dispose();
    const lintelGold = new THREE.BoxGeometry(6.95, 0.12, 1.38);
    pushTransformedPart(THREE, goldParts, lintelGold, { y: openTopY - 0.08, z: -0.20 });
    pushTransformedPart(THREE, goldParts, lintelGold, { y: openTopY + 0.36, z: -0.20 });
    lintelGold.dispose();

    // Semicircular Stained-Glass Arch Transom & Sculpted Marble Archivolt (y = openTopY .. openTopY + 2.65)
    const archSegs = 14;
    const voussoir = new THREE.BoxGeometry(0.76, 0.95, 1.32);
    const goldKey = new THREE.BoxGeometry(0.58, 1.24, 1.46);
    for (let i = 0; i <= archSegs; i++) {
      const a = (i / archSegs) * Math.PI;
      const ax = Math.cos(a) * (archR + 0.34);
      const ay = archCenterY + 0.25 + Math.sin(a) * (archR + 0.34);
      const isKeystone = i === Math.floor(archSegs / 2);
      pushTransformedPart(THREE, isKeystone ? goldParts : marbleParts, isKeystone ? goldKey : voussoir, {
        x: ax,
        y: ay,
        z: -0.20,
        rz: a - Math.PI * 0.5,
      });
    }
    voussoir.dispose();
    goldKey.dispose();

    // Stained-glass fanlight disc + radial gilded mullions
    const fanGlass = new THREE.CircleGeometry(archR + 0.04, 24, 0, Math.PI);
    pushTransformedPart(THREE, glassParts, fanGlass, { y: archCenterY + 0.25, z: -0.18 });
    fanGlass.dispose();

    const mullion = new THREE.BoxGeometry(0.11, archR, 0.18);
    for (let m = 1; m <= 5; m++) {
      const ma = (m / 6) * Math.PI;
      pushTransformedPart(THREE, lapisParts, mullion, {
        x: Math.cos(ma) * (archR * 0.5),
        y: archCenterY + 0.25 + Math.sin(ma) * (archR * 0.5),
        z: -0.18,
        rz: ma - Math.PI * 0.5,
      });
    }
    mullion.dispose();
    const fanInnerArc = new THREE.TorusGeometry(archR * 0.56, 0.08, 6, 20, Math.PI);
    pushTransformedPart(THREE, goldParts, fanInnerArc, { y: archCenterY + 0.25, z: -0.16 });
    fanInnerArc.dispose();

    // Grand Marble Entablature Crown & Pediment (~11.5m above terrace!)
    const entabY = terraceH + 10.65;
    const entab = new THREE.BoxGeometry(11.4, 0.85, 2.05);
    pushTransformedPart(THREE, marbleParts, entab, { y: entabY, z: -0.20 });
    entab.dispose();
    const cornice = new THREE.BoxGeometry(12.2, 0.34, 2.38);
    pushTransformedPart(THREE, goldParts, cornice, { y: entabY + 0.52, z: -0.20 });
    cornice.dispose();

    // Nameplate Banner Backing Plaque seated cleanly on entablature front (unobstructed!)
    const plaqueY = entabY + 0.05;
    const plaqueBack = new THREE.BoxGeometry(6.65, 1.85, 0.26);
    pushTransformedPart(THREE, marbleParts, plaqueBack, { y: plaqueY, z: 0.96 });
    plaqueBack.dispose();
    const plaqueTrim = new THREE.BoxGeometry(6.85, 0.13, 0.32);
    pushTransformedPart(THREE, goldParts, plaqueTrim, { y: plaqueY + 0.96, z: 0.96 });
    pushTransformedPart(THREE, goldParts, plaqueTrim, { y: plaqueY - 0.96, z: 0.96 });
    plaqueTrim.dispose();

    // Celestial Golden Sun-Star Crest Finial atop entablature (y = terraceH + 11.9m)
    const crestPed = new THREE.CylinderGeometry(0.55, 0.95, 0.72, 8);
    pushTransformedPart(THREE, marbleParts, crestPed, { y: entabY + 0.95, z: -0.20 });
    crestPed.dispose();
    const crestStar = new THREE.OctahedronGeometry(0.68, 0);
    pushTransformedPart(THREE, goldParts, crestStar, { y: entabY + 1.85, z: -0.20, sy: 1.45 });
    crestStar.dispose();

    // Merge static architectural geometries
    const marbleGeo = trackGeo(mergeBufferGeometries(THREE, marbleParts));
    const goldGeo = trackGeo(mergeBufferGeometries(THREE, goldParts));
    const lapisGeo = trackGeo(mergeBufferGeometries(THREE, lapisParts));
    const glassGeo = trackGeo(mergeBufferGeometries(THREE, glassParts));
    for (let i = 0; i < marbleParts.length; i++) marbleParts[i].dispose();
    for (let i = 0; i < goldParts.length; i++) goldParts[i].dispose();
    for (let i = 0; i < lapisParts.length; i++) lapisParts[i].dispose();
    for (let i = 0; i < glassParts.length; i++) glassParts[i].dispose();

    const marbleMesh = new THREE.Mesh(marbleGeo, ivoryMarbleMat);
    const goldMesh = new THREE.Mesh(goldGeo, celestiaGoldMat);
    const lapisMesh = new THREE.Mesh(lapisGeo, lapisRuneMat);
    const glassMesh = new THREE.Mesh(glassGeo, stainedGlassMat);
    marbleMesh.castShadow = true;
    marbleMesh.receiveShadow = true;
    group.add(marbleMesh, goldMesh, lapisMesh, glassMesh);

    // 3. TWO REAL HINGED PHYSICAL DOOR LEAVES (hinged at x = -2.55 and +2.55, z = +0.42)
    const leftPivot = new THREE.Group();
    leftPivot.name = isReturn ? 'celestia_ret_left_door_pivot' : 'celestia_ow_left_door_pivot';
    leftPivot.position.set(-2.55, terraceH + 0.04, 0.42);
    const leftDoorMesh = new THREE.Mesh(sharedLeftLeafGeo, doorLeafMat);
    leftDoorMesh.castShadow = true;
    leftDoorMesh.receiveShadow = true;
    leftPivot.add(leftDoorMesh);
    group.add(leftPivot);

    const rightPivot = new THREE.Group();
    rightPivot.name = isReturn ? 'celestia_ret_right_door_pivot' : 'celestia_ow_right_door_pivot';
    rightPivot.position.set(2.55, terraceH + 0.04, 0.42);
    const rightDoorMesh = new THREE.Mesh(sharedRightLeafGeo, doorLeafMat);
    rightDoorMesh.castShadow = true;
    rightDoorMesh.receiveShadow = true;
    rightPivot.add(rightDoorMesh);
    group.add(rightPivot);

    // Glowing Starlight Seam down the middle when closed (fades smoothly as leaves swing open!)
    const seamGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(0.14, 7.02)));
    const seamMat = trackMat(seamGlowMat.clone());
    const seamMesh = new THREE.Mesh(seamGeo, seamMat);
    seamMesh.position.set(0, terraceH + 3.56, 0.58);
    group.add(seamMesh);

    // 4. Radiant Dimensional Threshold Mirror right inside doorframe (z = -0.08)
    const mirrorGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(5.18, 7.18)));
    const mirrorMat = trackMat(createDoorPortalMirrorMaterial(THREE, isReturn));
    const mirrorMesh = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirrorMesh.name = isReturn ? 'celestia_ret_portal_mirror' : 'celestia_ow_portal_mirror';
    mirrorMesh.position.set(0, terraceH + 3.60, -0.08);
    group.add(mirrorMesh);

    // 5. Warm Golden God-Ray Light Beams spilling forward down the marble steps when doors open!
    const rayParts = [];
    const rayPlaneA = new THREE.PlaneGeometry(5.1, 11.5);
    // Remap UV so vUv.y = 0 at threshold, 1 down stairs; build inclined ray curtain + floor spill
    const rayGeo = trackGeo(sanitizeGeometry(THREE, rayPlaneA));
    const rPos = rayGeo.attributes.position;
    const rUv = rayGeo.attributes.uv;
    for (let i = 0; i < rPos.count; i++) {
      const px = rPos.getX(i);
      const py = rPos.getY(i); // -5.75 .. +5.75
      const u = (py + 5.75) / 11.5; // 0 at door, 1 down steps
      const spreadX = px * (1.0 + u * 0.55);
      const worldY = lerp(terraceH + 3.8, terraceH - 0.15, u);
      const worldZ = lerp(0.15, 11.2, u);
      rPos.setXYZ(i, spreadX, worldY, worldZ);
      rUv.setXY(i, (px / 5.1) + 0.5, u);
    }
    rPos.needsUpdate = true;
    rUv.needsUpdate = true;
    sanitizeGeometry(THREE, rayGeo);
    const rayMat = trackMat(createDoorGodRayMaterial(THREE, isReturn));
    const rayMesh = new THREE.Mesh(rayGeo, rayMat);
    rayMesh.renderOrder = 2;
    group.add(rayMesh);
    for (let i = 0; i < rayParts.length; i++) rayParts[i].dispose();

    // 6. Floating Rotating Golden Star-Ring Halo crowning the doorway
    const ringParts = [];
    const outerHalo = new THREE.TorusGeometry(1.75, 0.085, 8, 32);
    pushTransformedPart(THREE, ringParts, outerHalo, {});
    outerHalo.dispose();
    const innerHalo = new THREE.TorusGeometry(1.18, 0.06, 8, 24);
    pushTransformedPart(THREE, ringParts, innerHalo, { rx: 0.45 });
    innerHalo.dispose();
    const starNode = new THREE.OctahedronGeometry(0.20, 0);
    for (let k = 0; k < 8; k++) {
      const ka = (k / 8) * Math.PI * 2;
      pushTransformedPart(THREE, ringParts, starNode, {
        x: Math.cos(ka) * 1.75,
        y: Math.sin(ka) * 1.75,
      });
    }
    starNode.dispose();
    const haloGeo = trackGeo(mergeBufferGeometries(THREE, ringParts));
    for (let i = 0; i < ringParts.length; i++) ringParts[i].dispose();
    const haloMesh = new THREE.Mesh(haloGeo, starRingGlowMat);
    haloMesh.position.set(0, entabY + 1.85, -0.20);
    group.add(haloMesh);

    // 7. Crisp Glowing Vietnamese Nameplate Banner
    const bannerTex = trackTex(makeCelestialBannerTexture(
      THREE,
      bannerHeader,
      bannerTitle,
      bannerSub,
      isReturn ? '#68ffd2' : CELESTIA_REALM_DEF.hexCss,
      CELESTIA_REALM_DEF.secCss,
      isReturn
    ));
    const bannerMat = trackMat(new THREE.MeshBasicMaterial({
      map: bannerTex,
      side: THREE.DoubleSide,
    }));
    const bannerGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(6.35, 1.72)));
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    bannerMesh.position.set(0, plaqueY, 1.12);
    group.add(bannerMesh);

    return {
      group,
      leftPivot,
      rightPivot,
      seamMesh,
      seamMat,
      mirrorMat,
      rayMat,
      haloMesh,
      orbAnchors,
      entabY,
    };
  }

  /* ===== 1. OVERWORLD GRAND INTERACTIVE DIMENSIONAL DOORWAY AT (42, 56) ===== */

  const owDoorBuild = buildInteractiveDoorwayAssembly({
    isReturn: false,
    terraceH: OW_TERRACE_H,
    stepFootY: stepFootRelY,
    bannerHeader: '✦ HORIZON DOORWAY · OPEN WITH [E] ✦',
    bannerTitle: '✦ SKY REALM DOOR ✦',
    bannerSub: 'Door [E]   ·   Parkour [Space] →',
  });
  const portalGroup = owDoorBuild.group;
  portalGroup.position.set(owX, owY, owZ);

  // Subtle ethereal sky-beacon spire rising softly from the crown finial so doorway is visible from afar
  const owBeaconGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(0.42, 0.92, 9.5, 12, 1, true)));
  const owBeaconMat = trackMat(createSkyBeaconMaterial(THREE));
  const owBeaconMesh = new THREE.Mesh(owBeaconGeo, owBeaconMat);
  owBeaconMesh.position.set(0, owDoorBuild.entabY + 6.4, -0.20);
  portalGroup.add(owBeaconMesh);

  // Floating glowing star-crystals hovering above the 6 plinth/wing anchors (1 InstancedMesh!)
  const owOrbGeo = trackGeo(sanitizeGeometry(THREE, new THREE.OctahedronGeometry(0.32, 0)));
  paintGeometryGradientY(THREE, owOrbGeo, 0x7cf0ff, 0xffe494, -0.35, 0.35);
  const owOrbIM = new THREE.InstancedMesh(owOrbGeo, crystalGlowMat, owDoorBuild.orbAnchors.length);
  portalGroup.add(owOrbIM);

  // 120 gentle golden star-motes drifting around the overworld doorway
  const owMoteCount = 120;
  const owMotePos = new Float32Array(owMoteCount * 3);
  const owMoteCol = new Float32Array(owMoteCount * 3);
  const owMotePhase = new Float32Array(owMoteCount);
  const owRng = mulberry32(42056);
  const cGold = new THREE.Color(0xffdf8a);
  const cCyan = new THREE.Color(0x7cf0ff);
  const cPink = new THREE.Color(0xffb8dd);
  for (let i = 0; i < owMoteCount; i++) {
    owMotePos[i * 3] = (owRng() - 0.5) * 18.0;
    owMotePos[i * 3 + 1] = 1.2 + owRng() * 12.5;
    owMotePos[i * 3 + 2] = (owRng() - 0.5) * 16.0 + 2.0;
    owMotePhase[i] = owRng() * Math.PI * 2;
    const pick = i % 3 === 0 ? cCyan : (i % 3 === 1 ? cGold : cPink);
    owMoteCol[i * 3] = pick.r;
    owMoteCol[i * 3 + 1] = pick.g;
    owMoteCol[i * 3 + 2] = pick.b;
  }
  const owMoteGeo = trackGeo(new THREE.BufferGeometry());
  owMoteGeo.setAttribute('position', new THREE.BufferAttribute(owMotePos, 3));
  owMoteGeo.setAttribute('color', new THREE.BufferAttribute(owMoteCol, 3));
  const owMoteMat = trackMat(new THREE.PointsMaterial({
    size: 0.42,
    map: starPetalTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  }));
  const owMotePoints = new THREE.Points(owMoteGeo, owMoteMat);
  portalGroup.add(owMotePoints);

  if (scene) scene.add(portalGroup);

  /* ===== 2. FLOATING SKY-ISLANDS (realmGroup) ===== */

  const realmGroup = new THREE.Group();
  realmGroup.name = 'celestia_sky_world';
  realmGroup.position.set(cX, fY, cZ);
  realmGroup.visible = false;

  // 2a. Custom 1,480m Celestial Golden-Aurora & Starry Twilight Sky Dome
  const skyDomeGeo = trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(1480, 36, 24)));
  const skyDomeMat = trackMat(createCelestiaSkyDomeMaterial(THREE));
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.frustumCulled = false;
  skyDomeMesh.renderOrder = -10;
  realmGroup.add(skyDomeMesh);

  // 2b. Sea of Clouds Lower Deck (y = -14m relative to floorY)
  const cloudRadius = realmRadius * 1.3;
  const cloudGridGeo = (function buildCloudDiscGeo() {
    const rings = 30;
    const segs = 64;
    const maxR = cloudRadius;
    const verts = [];
    const uvs = [];
    const indices = [];
    verts.push(0, 0, 0);
    uvs.push(0.5, 0.5);
    for (let r = 1; r <= rings; r++) {
      const rad = (r / rings) * maxR;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const x = Math.cos(a) * rad;
        const z = Math.sin(a) * rad;
        verts.push(x, 0, z);
        uvs.push(0.5 + x / (maxR * 2), 0.5 + z / (maxR * 2));
      }
    }
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      indices.push(0, 1 + next, 1 + s);
    }
    for (let r = 1; r < rings; r++) {
      const rowA = 1 + (r - 1) * segs;
      const rowB = 1 + r * segs;
      for (let s = 0; s < segs; s++) {
        const next = (s + 1) % segs;
        indices.push(rowA + s, rowA + next, rowB + next);
        indices.push(rowA + s, rowB + next, rowB + s);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    return trackGeo(sanitizeGeometry(THREE, g));
  })();
  const cloudSeaMat = trackMat(createCloudSeaMaterial(THREE, cloudRadius));
  const cloudSeaMesh = new THREE.Mesh(cloudGridGeo, cloudSeaMat);
  cloudSeaMesh.position.y = -15.2;
  cloudSeaMesh.renderOrder = -2;
  realmGroup.add(cloudSeaMesh);

  // 2c. 96 Volumetric Sunlit Cumulus Cloud Puffs drifting strictly below bridges & islands (crown <= -9.5m!)
  const puffParts = [];
  const puffSph = new THREE.IcosahedronGeometry(1.0, 1);
  pushTransformedPart(THREE, puffParts, puffSph, { x: 0, y: 0.25, z: 0, sx: 1.55, sy: 0.72, sz: 1.35 });
  pushTransformedPart(THREE, puffParts, puffSph, { x: -1.1, y: -0.05, z: 0.35, sx: 1.12, sy: 0.58, sz: 1.05 });
  pushTransformedPart(THREE, puffParts, puffSph, { x: 1.15, y: 0.0, z: -0.25, sx: 1.20, sy: 0.62, sz: 1.10 });
  pushTransformedPart(THREE, puffParts, puffSph, { x: 0.15, y: 0.55, z: -0.25, sx: 0.95, sy: 0.56, sz: 0.92 });
  puffSph.dispose();
  const puffGeo = trackGeo(mergeBufferGeometries(THREE, puffParts));
  for (let i = 0; i < puffParts.length; i++) puffParts[i].dispose();

  const cloudPuffCount = 96;
  const cloudPuffsIM = new THREE.InstancedMesh(puffGeo, cloudPuffMat, cloudPuffCount);
  const cloudPuffData = [];
  const cloudRng = mulberry32(99104);
  for (let i = 0; i < cloudPuffCount; i++) {
    const a = (i / cloudPuffCount) * Math.PI * 2 + cloudRng() * 0.28;
    const rad = ISLANDS[0].r - 35 + cloudRng() * (realmRadius - ISLANDS[0].r);
    const px = Math.cos(a) * rad;
    const pz = Math.sin(a) * rad;
    const py = -29.5 + cloudRng() * 7.5;
    const sc = 7.2 + cloudRng() * 7.8;
    cloudPuffData.push({ x: px, y: py, z: pz, sc, ry: cloudRng() * Math.PI * 2, phase: cloudRng() * Math.PI * 2 });
  }
  cloudPuffsIM.renderOrder = -1;
  realmGroup.add(cloudPuffsIM);

  // 2d. Build All 7 Walkable Floating Sky-Islands (Merged Top Surfaces + Sculpted Stalactite Undersides!)
  const islandTopParts = [];
  const { treePlacements, modelTrees, treeSpecies, shadeAt } = planIslandGroves(THREE);
  const islandUnderParts = [];
  const underCrystalParts = [];

  const cGrassJade = new THREE.Color(0x52c484);
  const cGrassGold = new THREE.Color(0xc4db74);
  const cBlossomGrass = new THREE.Color(0x74d498);
  const cCrystalMoss = new THREE.Color(0x52b8c8);
  const cMarblePlaza = new THREE.Color(0xf4eee0);
  const cCliffRim = new THREE.Color(0xd8d2c8);
  const cRockMid = new THREE.Color(0x7c86a8);
  const cRockDeep = new THREE.Color(0x3e4b76);
  const tmpCol = new THREE.Color();

  function buildIslandTopAndUnderside(isl) {
    // Keep the rendered slopes close to the analytic floor as the islands grow.
    const rings = Math.ceil(isl.r / 4);
    const segs = Math.ceil(isl.r / 12) * 8;
    const verts = [];
    const uvs = [];
    const cols = [];
    const indices = [];

    function sampleIslandColor(lx, lz, d, rn, h, out) {
      if (isl.id === 'central') {
        const dPlaza = Math.hypot(lx, lz - 18);
        const dCit = Math.hypot(lx - CITADEL_CX, lz - CITADEL_CZ);
        const onAve = Math.abs(lx) < 11.5 && lz < 32 && lz > -125;
        out.copy(cGrassJade).lerp(cGrassGold, clamp((h - 3.0) * 0.08 + Math.sin(lx * 0.03) * 0.25 + 0.25, 0, 0.72));
        if (dPlaza < 56) {
          out.lerp(cMarblePlaza, 1.0 - smoothstep(38, 56, dPlaza));
        }
        if (onAve) {
          out.lerp(cMarblePlaza, (1.0 - smoothstep(7.5, 11.5, Math.abs(lx))) * 0.88);
        }
        if (dCit < 58) {
          out.lerp(cMarblePlaza, (1.0 - smoothstep(34, 58, dCit)) * 0.92);
        }
      } else if (isl.theme === 'blossom') {
        out.copy(cBlossomGrass).lerp(cGrassGold, 0.35 + 0.25 * Math.sin(lx * 0.04));
        if (d < 28) out.lerp(cMarblePlaza, 1.0 - smoothstep(16, 28, d));
      } else if (isl.theme === 'crystal') {
        out.copy(cCrystalMoss).lerp(cGrassJade, 0.45);
        if (d < 30) out.lerp(cMarblePlaza, (1.0 - smoothstep(18, 30, d)) * 0.85);
      } else {
        out.copy(cGrassJade).lerp(cGrassGold, 0.32 + 0.28 * Math.cos(lz * 0.03));
        if (d < 32) out.lerp(cMarblePlaza, (1.0 - smoothstep(18, 32, d)) * 0.90);
      }
      if (rn > 0.90) {
        out.lerp(cCliffRim, smoothstep(0.90, 1.0, rn));
      }
      const shade = shadeAt(lx, lz);
      out.r *= 1 - 0.68 * shade;
      out.g *= 1 - 0.52 * shade;
      out.b *= 1 - 0.34 * shade;
    }

    const h0 = islandSurfaceH(isl, isl.cx, isl.cz);
    sampleIslandColor(isl.cx, isl.cz, 0, 0, h0, tmpCol);
    verts.push(isl.cx, h0, isl.cz);
    uvs.push(isl.cx * 0.025, isl.cz * 0.025);
    cols.push(tmpCol.r, tmpCol.g, tmpCol.b);

    const rimPts = [];
    for (let r = 1; r <= rings; r++) {
      const rn = r / rings;
      const rad = rn * isl.r;
      const isOuterSkirt = r === rings;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        // The skirt must stay outside the last walkable ring, including at the dock.
        const rim = isOuterSkirt ? 1.8 * Math.sin(a * 5 + isl.cx) + 1.2 * Math.cos(a * 9) : 0;
        const lx = isl.cx + Math.cos(a) * (rad + rim);
        const lz = isl.cz + Math.sin(a) * (rad + rim);
        const h = islandSurfaceH(isl, lx, lz) - (isOuterSkirt ? 2.2 : 0);
        sampleIslandColor(lx, lz, rad, rn, h, tmpCol);
        verts.push(lx, h, lz);
        uvs.push(lx * 0.025, lz * 0.025);
        cols.push(tmpCol.r, tmpCol.g, tmpCol.b);
        if (isOuterSkirt) rimPts.push([lx, h, lz, a]);
      }
    }

    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      indices.push(0, 1 + next, 1 + s);
    }
    for (let r = 1; r < rings; r++) {
      const rowA = 1 + (r - 1) * segs;
      const rowB = 1 + r * segs;
      for (let s = 0; s < segs; s++) {
        const next = (s + 1) % segs;
        indices.push(rowA + s, rowA + next, rowB + next);
        indices.push(rowA + s, rowB + next, rowB + s);
      }
    }

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    topGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    topGeo.setIndex(indices);
    islandTopParts.push(sanitizeGeometry(THREE, topGeo));

    // Sculpted Inverted Craggy Floating-Island Underside Cone
    const uRings = isl.id === 'central' ? 10 : 7;
    const uVerts = [];
    const uCols = [];
    const uIdx = [];
    for (let ur = 0; ur <= uRings; ur++) {
      const t = ur / uRings; // 0 = rim, 1 = deep stalactite tip
      const radScale = Math.max(0.02, (1.0 - t) * (1.0 - t * 0.25));
      for (let s = 0; s < segs; s++) {
        const [rx, ry, rz, a] = rimPts[s];
        const crag = 1.0 + (Math.sin(a * 7.0 + t * 6.0 + isl.cx * 0.1) * 0.10
          + Math.cos(a * 11.0 - t * 9.0) * 0.06) * Math.sin(t * Math.PI);
        const vx = isl.cx + (rx - isl.cx) * radScale * crag;
        const vz = isl.cz + (rz - isl.cz) * radScale * crag;
        const drop = t * t * isl.depth + Math.sin(a * 6.0 + ur) * 1.4 * t * (1.0 - t);
        const vy = ry - drop;
        uVerts.push(vx, vy, vz);
        tmpCol.copy(cCliffRim).lerp(cRockMid, smoothstep(0.0, 0.45, t)).lerp(cRockDeep, smoothstep(0.45, 1.0, t));
        uCols.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }
    for (let ur = 0; ur < uRings; ur++) {
      const rowA = ur * segs;
      const rowB = (ur + 1) * segs;
      for (let s = 0; s < segs; s++) {
        const next = (s + 1) % segs;
        // Outward-facing underside winding
        uIdx.push(rowA + s, rowA + next, rowB + next);
        uIdx.push(rowA + s, rowB + next, rowB + s);
      }
    }
    const underGeo = new THREE.BufferGeometry();
    underGeo.setAttribute('position', new THREE.Float32BufferAttribute(uVerts, 3));
    underGeo.setAttribute('color', new THREE.Float32BufferAttribute(uCols, 3));
    underGeo.setIndex(uIdx);
    islandUnderParts.push(sanitizeGeometry(THREE, underGeo));

    // Hanging secondary stalactite cones & glowing aquamarine crystal veins under the rim
    const spireCount = isl.id === 'central' ? 14 : 7;
    const spireGeo = new THREE.ConeGeometry(1.0, 1.0, 6);
    for (let k = 0; k < spireCount; k++) {
      const ka = (k / spireCount) * Math.PI * 2 + isl.cx * 0.01;
      const kr = isl.r * (0.48 + (k % 3) * 0.16);
      const sx = isl.cx + Math.cos(ka) * kr;
      const sz = isl.cz + Math.sin(ka) * kr;
      const sh = 14 + (k % 4) * 7.5;
      const sr = 5.5 + (k % 3) * 3.2;
      const baseTop = islandSurfaceH(isl, sx, sz) - 8.0;
      pushTransformedPart(THREE, islandUnderParts, spireGeo, {
        x: sx,
        y: baseTop - sh * 0.5,
        z: sz,
        rx: Math.PI,
        sx: sr,
        sy: sh,
        sz: sr,
        color: k % 2 === 0 ? 0x627098 : 0x4b5882,
      });

      // Glowing aquamarine crystal vein piercing the hanging rock
      if (k % 2 === 0) {
        pushTransformedPart(THREE, underCrystalParts, spireGeo, {
          x: sx + Math.cos(ka) * 2.2,
          y: baseTop - sh * 0.55,
          z: sz + Math.sin(ka) * 2.2,
          rx: Math.PI + 0.18,
          rz: ka * 0.2,
          sx: 1.45,
          sy: sh * 0.45,
          sz: 1.45,
          color: k % 4 === 0 ? 0x7cf0ff : 0xffe094,
        });
      }
    }
    spireGeo.dispose();
  }

  for (let i = 0; i < ISLANDS.length; i++) {
    buildIslandTopAndUnderside(ISLANDS[i]);
  }

  const islandsTopGeo = trackGeo(mergeBufferGeometries(THREE, islandTopParts));
  const islandsUnderGeo = trackGeo(mergeBufferGeometries(THREE, islandUnderParts));
  const underCrystalGeo = trackGeo(mergeBufferGeometries(THREE, underCrystalParts));
  for (let i = 0; i < islandTopParts.length; i++) islandTopParts[i].dispose();
  for (let i = 0; i < islandUnderParts.length; i++) islandUnderParts[i].dispose();
  for (let i = 0; i < underCrystalParts.length; i++) underCrystalParts[i].dispose();

  const islandsTopMesh = new THREE.Mesh(islandsTopGeo, islandTopMat);
  islandsTopMesh.receiveShadow = true;
  const islandsUnderMesh = new THREE.Mesh(islandsUnderGeo, islandRockMat);
  const underCrystalMesh = new THREE.Mesh(underCrystalGeo, crystalGlowMat);
  realmGroup.add(islandsTopMesh, islandsUnderMesh, underCrystalMesh);

  // 2e. Build All 6 Translucent Glowing Starlight Bridges + Marble Balustrade Pylons
  const bridgeDeckParts = [];
  const bridgeTrimParts = [];
  const pylonGeo = new THREE.CylinderGeometry(0.42, 0.58, 3.2, 6);
  const archSpanGeo = new THREE.TorusGeometry(5.6, 0.24, 6, 18, Math.PI);
  const stepStoneGeo = new THREE.BoxGeometry(2.4, 0.45, 2.0);

  for (let bi = 0; bi < BRIDGES.length; bi++) {
    const b = BRIDGES[bi];
    const segs = 28;
    const verts = [];
    const uvs = [];
    const indices = [];

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const cx = lerp(b.x0, b.x1, u);
      const cz = lerp(b.z0, b.z1, u);
      const cy = bridgeDeckY(b, u) + 0.08;
      verts.push(cx - b.px * b.halfW, cy, cz - b.pz * b.halfW);
      verts.push(cx + b.px * b.halfW, cy, cz + b.pz * b.halfW);
      uvs.push(0, u * (b.len * 0.05));
      uvs.push(1, u * (b.len * 0.05));
    }
    for (let s = 0; s < segs; s++) {
      const i0 = s * 2;
      indices.push(i0, i0 + 1, i0 + 3);
      indices.push(i0, i0 + 3, i0 + 2);
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    deckGeo.setIndex(indices);
    bridgeDeckParts.push(sanitizeGeometry(THREE, deckGeo));

    // Floating marble-gold balustrade pylons, side ribbons & triumphal midpoint sky-arch
    const bridgeYaw = Math.atan2(b.ux, b.uz);
    const pylonSteps = Math.max(4, Math.floor(b.len / 14));
    for (let k = 0; k <= pylonSteps; k++) {
      const u = k / pylonSteps;
      const cx = lerp(b.x0, b.x1, u);
      const cz = lerp(b.z0, b.z1, u);
      const cy = bridgeDeckY(b, u);
      for (let side = -1; side <= 1; side += 2) {
        pushTransformedPart(THREE, bridgeTrimParts, pylonGeo, {
          x: cx + b.px * side * (b.halfW + 0.35),
          y: cy + 1.15,
          z: cz + b.pz * side * (b.halfW + 0.35),
          color: k % 2 === 0 ? 0xf7f1e3 : 0xffd772,
        });
      }
      // Subtle floating stepping-stone accents under bridge edges
      if (k > 0 && k < pylonSteps) {
        pushTransformedPart(THREE, bridgeTrimParts, stepStoneGeo, {
          x: cx,
          y: cy - 0.34,
          z: cz,
          ry: bridgeYaw,
          color: 0xeae4d6,
        });
      }
    }
    // Triumphal midpoint golden bridge arch
    const midX = (b.x0 + b.x1) * 0.5;
    const midZ = (b.z0 + b.z1) * 0.5;
    const midY = bridgeDeckY(b, 0.5);
    pushTransformedPart(THREE, bridgeTrimParts, archSpanGeo, {
      x: midX,
      y: midY + 1.8,
      z: midZ,
      ry: bridgeYaw,
      color: 0xffd97a,
    });
  }
  pylonGeo.dispose();
  archSpanGeo.dispose();
  stepStoneGeo.dispose();

  const bridgesDeckGeo = trackGeo(mergeBufferGeometries(THREE, bridgeDeckParts));
  const bridgesTrimGeo = trackGeo(mergeBufferGeometries(THREE, bridgeTrimParts));
  for (let i = 0; i < bridgeDeckParts.length; i++) bridgeDeckParts[i].dispose();
  for (let i = 0; i < bridgeTrimParts.length; i++) bridgeTrimParts[i].dispose();

  const starlightBridgeMat = trackMat(createStarlightBridgeMaterial(THREE));
  const bridgesDeckMesh = new THREE.Mesh(bridgesDeckGeo, starlightBridgeMat);
  bridgesDeckMesh.renderOrder = 2;
  const bridgesTrimMesh = new THREE.Mesh(bridgesTrimGeo, archVertexMat);
  realmGroup.add(bridgesDeckMesh, bridgesTrimMesh);

  // 2f. Shimmering Turquoise Reflection Pools (Central Plaza x2 + NE Sky-Spring Pool)
  const poolParts = [];
  const centralPoolGeo = new THREE.CircleGeometry(15.2, 32);
  centralPoolGeo.rotateX(-Math.PI * 0.5);
  pushTransformedPart(THREE, poolParts, centralPoolGeo, { x: -34, y: 1.92, z: 12 });
  pushTransformedPart(THREE, poolParts, centralPoolGeo, { x: 34, y: 1.92, z: 12 });
  centralPoolGeo.dispose();

  const neIsl = ISLANDS[5];
  const neSpringGeo = new THREE.CircleGeometry(21.5, 32);
  neSpringGeo.rotateX(-Math.PI * 0.5);
  pushTransformedPart(THREE, poolParts, neSpringGeo, { x: neIsl.cx, y: neIsl.peakH - 0.92, z: neIsl.cz });
  neSpringGeo.dispose();

  const poolsGeo = trackGeo(mergeBufferGeometries(THREE, poolParts));
  for (let i = 0; i < poolParts.length; i++) poolParts[i].dispose();
  const celestialWaterMat = trackMat(createCelestialWaterMaterial(THREE));
  const reflectionPoolsMesh = new THREE.Mesh(poolsGeo, celestialWaterMat);
  reflectionPoolsMesh.renderOrder = 1;
  realmGroup.add(reflectionPoolsMesh);

  // 2g. Cascading Glowing Star-Mist Waterfalls pouring off Northeast Sky-Waterfall Island edge!
  const wfParts = [];
  const wfRibbon = new THREE.PlaneGeometry(11.5, 42.0, 6, 12);
  const wfAngles = [0.25, 0.78, 1.32];
  for (let w = 0; w < wfAngles.length; w++) {
    const wa = wfAngles[w];
    const wx = neIsl.cx + Math.cos(wa) * (neIsl.r - 3.0);
    const wz = neIsl.cz - Math.sin(wa) * (neIsl.r - 3.0);
    const wy = islandSurfaceH(neIsl, wx, wz);
    pushTransformedPart(THREE, wfParts, wfRibbon, {
      x: wx + Math.cos(wa) * 3.8,
      y: wy - 20.5,
      z: wz - Math.sin(wa) * 3.8,
      ry: Math.atan2(Math.cos(wa), -Math.sin(wa)),
      rx: -0.10,
    });
  }
  wfRibbon.dispose();
  const waterfallsGeo = trackGeo(mergeBufferGeometries(THREE, wfParts));
  for (let i = 0; i < wfParts.length; i++) wfParts[i].dispose();
  const waterfallMat = trackMat(createStarWaterfallMaterial(THREE));
  const waterfallsMesh = new THREE.Mesh(waterfallsGeo, waterfallMat);
  waterfallsMesh.renderOrder = 1;
  realmGroup.add(waterfallsMesh);

  /* ===== 3. GRAND LANDMARKS ACROSS ALL 7 SKY-ISLANDS ===== */

  // 3a. Central Sanctuary Plaza Colonnades, Triumphal Sky-Arches & Northern Celestial Starlight Citadel
  const centMarbleParts = [];
  const centGoldParts = [];

  // Marble curbing around the twin central reflection pools
  const poolCurb = new THREE.TorusGeometry(15.6, 0.52, 8, 36);
  pushTransformedPart(THREE, centMarbleParts, poolCurb, { x: -34, y: 2.02, z: 12, rx: Math.PI * 0.5 });
  pushTransformedPart(THREE, centMarbleParts, poolCurb, { x: 34, y: 2.02, z: 12, rx: Math.PI * 0.5 });
  poolCurb.dispose();

  // Central Star-Compass Sanctuary Medallion at (0, 0)
  const compassRing = new THREE.TorusGeometry(12.5, 0.36, 6, 36);
  pushTransformedPart(THREE, centGoldParts, compassRing, { x: 0, y: 2.08, z: 0, rx: Math.PI * 0.5 });
  compassRing.dispose();
  const compassStar = new THREE.ConeGeometry(1.4, 11.2, 4);
  for (let k = 0; k < 8; k++) {
    const ka = (k / 8) * Math.PI * 2;
    pushTransformedPart(THREE, centGoldParts, compassStar, {
      x: Math.cos(ka) * 5.4,
      y: 2.06,
      z: Math.sin(ka) * 5.4,
      rx: Math.PI * 0.5,
      rz: -ka + Math.PI * 0.5,
      sy: k % 2 === 0 ? 1.0 : 0.68,
      sz: 0.14,
    });
  }
  compassStar.dispose();

  // Ancient Marble Colonnades lining the Grand Northern Avenue (z = +22 .. -52)
  const aveColShaft = new THREE.CylinderGeometry(0.68, 0.82, 9.6, 10);
  const aveColCap = new THREE.BoxGeometry(2.1, 0.55, 2.1);
  const aveBeam = new THREE.BoxGeometry(1.4, 0.72, 11.4);
  for (let side = -1; side <= 1; side += 2) {
    const ax = side * 14.2;
    for (let k = 0; k < 6; k++) {
      const az = 18 - k * 11.2;
      const ay = islandSurfaceH(ISLANDS[0], ax, az);
      pushTransformedPart(THREE, centMarbleParts, aveColShaft, { x: ax, y: ay + 4.8, z: az });
      pushTransformedPart(THREE, centGoldParts, aveColCap, { x: ax, y: ay + 9.8, z: az });
      addCylinderCollider(ax, az, 1.1, ay - 2, ay + 12);
      if (k < 5) {
        const nextY = islandSurfaceH(ISLANDS[0], ax, az - 11.2);
        pushTransformedPart(THREE, centMarbleParts, aveBeam, {
          x: ax,
          y: (ay + nextY) * 0.5 + 10.35,
          z: az - 5.6,
        });
      }
    }
  }
  aveColShaft.dispose();
  aveColCap.dispose();
  aveBeam.dispose();

  // Two Triumphal Sky-Arches spanning the sacred avenue at z = -18 and z = -64
  const triPillar = new THREE.BoxGeometry(2.6, 14.5, 2.6);
  const triArch = new THREE.TorusGeometry(10.8, 1.15, 8, 24, Math.PI);
  for (let ti = 0; ti < 2; ti++) {
    const tz = ti === 0 ? -18 : -64;
    const ty = islandSurfaceH(ISLANDS[0], 0, tz);
    for (let side = -1; side <= 1; side += 2) {
      pushTransformedPart(THREE, centMarbleParts, triPillar, { x: side * 11.8, y: ty + 7.2, z: tz });
      addCylinderCollider(side * 11.8, tz, 1.75, ty - 2, ty + 16);
    }
    pushTransformedPart(THREE, centMarbleParts, triArch, { x: 0, y: ty + 13.8, z: tz });
    const triCrown = new THREE.OctahedronGeometry(1.45, 0);
    pushTransformedPart(THREE, centGoldParts, triCrown, { x: 0, y: ty + 26.2, z: tz, sy: 1.5 });
    triCrown.dispose();
  }
  triPillar.dispose();
  triArch.dispose();

  // Grand Northern Celestial Starlight Citadel at (0, -125) — seated FLUSH with citY (no blocking wall!)
  const citY = islandSurfaceH(ISLANDS[0], CITADEL_CX, CITADEL_CZ);
  const citBase = new THREE.CylinderGeometry(28.0, 32.0, 6.0, 12);
  pushTransformedPart(THREE, centMarbleParts, citBase, { x: CITADEL_CX, y: citY - 2.92, z: CITADEL_CZ });
  citBase.dispose();
  const citRingGold = new THREE.TorusGeometry(28.0, 0.34, 8, 36);
  pushTransformedPart(THREE, centGoldParts, citRingGold, { x: CITADEL_CX, y: citY + 0.14, z: CITADEL_CZ, rx: Math.PI * 0.5 });
  citRingGold.dispose();
  const citInnerRing = new THREE.TorusGeometry(14.5, 0.26, 6, 32);
  pushTransformedPart(THREE, centGoldParts, citInnerRing, { x: CITADEL_CX, y: citY + 0.12, z: CITADEL_CZ, rx: Math.PI * 0.5 });
  citInnerRing.dispose();

  // 8 soaring citadel sanctuary columns around the glowing crystal heart (walkable open rotunda!)
  const rotCol = new THREE.CylinderGeometry(1.30, 1.68, 25.0, 10);
  const rotSpire = new THREE.ConeGeometry(1.95, 11.0, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rx = CITADEL_CX + Math.cos(a) * 21.5;
    const rz = CITADEL_CZ + Math.sin(a) * 21.5;
    pushTransformedPart(THREE, centMarbleParts, rotCol, { x: rx, y: citY + 12.5, z: rz });
    pushTransformedPart(THREE, centGoldParts, rotSpire, { x: rx, y: citY + 30.5, z: rz });
    addCylinderCollider(rx, rz, 2.0, citY - 2, citY + 38);
  }
  rotCol.dispose();
  rotSpire.dispose();

  // Central Citadel Dome & Soaring Starlight Spire Crown
  const citDomeRing = new THREE.TorusGeometry(21.5, 1.25, 8, 32);
  pushTransformedPart(THREE, centMarbleParts, citDomeRing, { x: CITADEL_CX, y: citY + 25.5, z: CITADEL_CZ, rx: Math.PI * 0.5 });
  citDomeRing.dispose();
  const citButtress = new THREE.TorusGeometry(21.5, 0.82, 6, 20, Math.PI);
  for (let b = 0; b < 4; b++) {
    pushTransformedPart(THREE, centMarbleParts, citButtress, {
      x: CITADEL_CX,
      y: citY + 25.5,
      z: CITADEL_CZ,
      ry: (b / 4) * Math.PI,
    });
  }
  citButtress.dispose();
  const citCentralSpire = new THREE.ConeGeometry(3.4, 19.0, 8);
  pushTransformedPart(THREE, centGoldParts, citCentralSpire, { x: CITADEL_CX, y: citY + 53.5, z: CITADEL_CZ });
  citCentralSpire.dispose();

  // Solid central altar pedestal inside Citadel (flush on citY!)
  const altarPed = new THREE.CylinderGeometry(4.4, 5.4, 3.6, 8);
  pushTransformedPart(THREE, centMarbleParts, altarPed, { x: CITADEL_CX, y: citY + 1.8, z: CITADEL_CZ });
  altarPed.dispose();
  addCylinderCollider(CITADEL_CX, CITADEL_CZ, 5.4, citY - 2, citY + 12);

  const centMarbleGeo = trackGeo(mergeBufferGeometries(THREE, centMarbleParts));
  const centGoldGeo = trackGeo(mergeBufferGeometries(THREE, centGoldParts));
  for (let i = 0; i < centMarbleParts.length; i++) centMarbleParts[i].dispose();
  for (let i = 0; i < centGoldParts.length; i++) centGoldParts[i].dispose();

  const centralArchMarbleMesh = new THREE.Mesh(centMarbleGeo, ivoryMarbleMat);
  const centralArchGoldMesh = new THREE.Mesh(centGoldGeo, celestiaGoldMat);
  realmGroup.add(centralArchMarbleMesh, centralArchGoldMesh);

  // Giant Levitating Cyan-Gold Starlight Crystal Core inside Citadel
  const citCoreGeo = trackGeo(sanitizeGeometry(THREE, new THREE.OctahedronGeometry(4.2, 0)));
  paintGeometryGradientY(THREE, citCoreGeo, 0x5ae6ff, 0xffe896, -4.4, 4.4);
  const citadelCoreMesh = new THREE.Mesh(citCoreGeo, crystalGlowMat);
  citadelCoreMesh.scale.set(1.0, 1.85, 1.0);
  citadelCoreMesh.position.set(CITADEL_CX, citY + 14.5, CITADEL_CZ);
  realmGroup.add(citadelCoreMesh);

  // 3 Colossal Counter-Rotating Golden Astrolabe Rings overhead at the Northern Citadel!
  function buildAstrolabeRingGeo(radius, tube, nodes) {
    const parts = [];
    const ring = new THREE.TorusGeometry(radius, tube, 8, 48);
    pushTransformedPart(THREE, parts, ring, {});
    ring.dispose();
    const innerR = new THREE.TorusGeometry(radius - tube * 2.4, tube * 0.45, 6, 36);
    pushTransformedPart(THREE, parts, innerR, {});
    innerR.dispose();
    const star = new THREE.OctahedronGeometry(tube * 2.1, 0);
    for (let i = 0; i < nodes; i++) {
      const a = (i / nodes) * Math.PI * 2;
      pushTransformedPart(THREE, parts, star, {
        x: Math.cos(a) * radius,
        y: Math.sin(a) * radius,
      });
    }
    star.dispose();
    const g = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return g;
  }

  const astrolabeY = citY + 34.5;
  const astrolabeRing1Mesh = new THREE.Mesh(buildAstrolabeRingGeo(26.0, 0.74, 12), starRingGlowMat);
  const astrolabeRing2Mesh = new THREE.Mesh(buildAstrolabeRingGeo(19.5, 0.62, 8), starRingGlowMat);
  const astrolabeRing3Mesh = new THREE.Mesh(buildAstrolabeRingGeo(13.5, 0.50, 6), starRingGlowMat);
  astrolabeRing1Mesh.position.set(CITADEL_CX, astrolabeY, CITADEL_CZ);
  astrolabeRing2Mesh.position.set(CITADEL_CX, astrolabeY, CITADEL_CZ);
  astrolabeRing3Mesh.position.set(CITADEL_CX, astrolabeY, CITADEL_CZ);
  realmGroup.add(astrolabeRing1Mesh, astrolabeRing2Mesh, astrolabeRing3Mesh);

  // Enterable Celestial Sanctuaries (East Blossom Pagoda Pavilion + NW Observatory Tower!)
  houseSys = createRealmHouseSystem({
    THREE,
    realmId: 'celestia',
    realmGroup,
    centerX: cX,
    centerZ: cZ,
    floorY: fY,
    doorTheme: 'celestia',
    streamThemes: ['celestia'],
    lightColor: 0xffe498,
    lightIntensity: 2.6,
    lightRange: 28,
  });

  // 3b. Satellite 1 — East Blossom Pavilion Island: Enterable Pagoda Pavilion + Floating Torii Arch
  const eastParts = [];
  const eastCutParts = [];
  const eastIsl = ISLANDS[1];
  const eastY = islandSurfaceH(eastIsl, eastIsl.cx, eastIsl.cz);
  // Pagoda plinth (floor at eastY + 1.9) + stepped west approach + 8 outer crimson columns
  const pagPlinth = new THREE.CylinderGeometry(11.5, 13.0, 2.2, 8);
  pushTransformedPart(THREE, eastParts, pagPlinth, { x: eastIsl.cx, y: eastY + 0.8, z: eastIsl.cz, color: 0xf6efe0 });
  pagPlinth.dispose();
  for (let s = 0; s < 3; s++) {
    const step = new THREE.BoxGeometry(1.1, 0.52, 4.4);
    pushTransformedPart(THREE, eastParts, step, {
      x: eastIsl.cx - 11.4 - s * 0.95,
      y: eastY + 1.45 - s * 0.48,
      z: eastIsl.cz,
      color: 0xf2e9d8,
    });
    step.dispose();
  }
  const pagCol = new THREE.CylinderGeometry(0.55, 0.65, 8.8, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = eastIsl.cx + Math.cos(a) * 8.6;
    const pz = eastIsl.cz + Math.sin(a) * 8.6;
    pushTransformedPart(THREE, eastParts, pagCol, { x: px, y: eastY + 6.2, z: pz, color: 0xc83e4d });
    addCylinderCollider(px, pz, 0.9, eastY - 2, eastY + 14);
  }
  pagCol.dispose();
  // Hollow octagonal ivory-and-crimson sanctuary wall chamber (r = 6.2, doorway facing west -X toward Torii bridge!)
  const epWallR = 6.2;
  const epWallH = 6.4;
  const epAp = epWallR * Math.cos(Math.PI / 8) - 0.22;
  const epSegLen = epWallR * Math.sin(Math.PI / 8) * 2 + 0.24;
  const epPanel = new THREE.BoxGeometry(epSegLen, epWallH, 0.44);
  for (let k = 1; k < 8; k++) {
    const ang = -Math.PI * 0.5 + (k * Math.PI) / 4;
    pushTransformedPart(THREE, eastParts, epPanel, {
      x: eastIsl.cx + Math.sin(ang) * epAp,
      y: eastY + 1.9 + epWallH * 0.5,
      z: eastIsl.cz + Math.cos(ang) * epAp,
      ry: ang,
      color: k % 2 === 0 ? 0xf6efe0 : 0xebe0ce,
    });
  }
  epPanel.dispose();
  // Front -X jambs + lintel framing the 2.6m x 3.2m gilded crystal double doors
  const epJamb = new THREE.BoxGeometry(0.46, 3.2, 1.3);
  pushTransformedPart(THREE, eastParts, epJamb, { x: eastIsl.cx - epAp, y: eastY + 1.9 + 1.6, z: eastIsl.cz - 1.95, color: 0xc83e4d });
  pushTransformedPart(THREE, eastParts, epJamb, { x: eastIsl.cx - epAp, y: eastY + 1.9 + 1.6, z: eastIsl.cz + 1.95, color: 0xc83e4d });
  epJamb.dispose();
  const epLintel = new THREE.BoxGeometry(0.46, epWallH - 3.2, epSegLen);
  pushTransformedPart(THREE, eastParts, epLintel, { x: eastIsl.cx - epAp, y: eastY + 1.9 + 3.2 + (epWallH - 3.2) * 0.5, z: eastIsl.cz, color: 0xf6efe0 });
  epLintel.dispose();

  // Pagoda 2-tier upper roof placed in 1 cutaway mesh!
  const pagRoof1 = new THREE.ConeGeometry(14.5, 5.2, 8);
  pushColoredPart(THREE, eastCutParts, pagRoof1, { x: eastIsl.cx, y: eastY + 13.0, z: eastIsl.cz, color: 0x304274 });
  pagRoof1.dispose();
  const pagTier2 = new THREE.CylinderGeometry(6.2, 6.8, 5.8, 8);
  pushColoredPart(THREE, eastCutParts, pagTier2, { x: eastIsl.cx, y: eastY + 16.5, z: eastIsl.cz, color: 0xf7f0e2 });
  pagTier2.dispose();
  const pagRoof2 = new THREE.ConeGeometry(10.6, 5.5, 8);
  pushColoredPart(THREE, eastCutParts, pagRoof2, { x: eastIsl.cx, y: eastY + 21.8, z: eastIsl.cz, color: 0xffc864 });
  pagRoof2.dispose();
  const pagSpire = new THREE.ConeGeometry(0.95, 5.6, 6);
  pushColoredPart(THREE, eastCutParts, pagSpire, { x: eastIsl.cx, y: eastY + 27.0, z: eastIsl.cz, color: 0xffe288 });
  pagSpire.dispose();
  const eastPagodaRoofCutMesh = new THREE.Mesh(trackGeo(mergeColoredGeometries(THREE, eastCutParts)), archVertexMat);
  for (let i = 0; i < eastCutParts.length; i++) eastCutParts[i].dispose();

  houseSys.addHouse({
    id: 'celestia_east_pagoda',
    name: 'East Blossom Pagoda Pavilion',
    theme: 'celestia',
    x: eastIsl.cx,
    z: eastIsl.cz,
    baseY: eastY,
    floorOffsetY: 1.9,
    yaw: -Math.PI * 0.5, // house-local +Z faces west -X toward Torii arrival arch!
    shape: 'oct',
    radius: epWallR,
    wallHeight: epWallH,
    roofHeight: 20.0,
    wallThick: 0.46,
    doorWidth: 2.6,
    doorHeight: 3.2,
    doorStyle: 'double_swing',
    interiorScale: [1.04, 1.05, 1.04],
    porchBounds: {
      minX: -3.4,
      maxX: 3.4,
      minZ: 5.8,
      maxZ: 14.5,
      rampZ0: 10.6,
      rampZ1: 14.5,
      y0: 1.9,
      y1: 0.05,
    },
    cutawayTarget: { type: 'meshes', list: [eastPagodaRoofCutMesh] },
  });

  // Floating Golden-Ivory Torii Arch at East Island West Arrival (+266, -18)
  const toriiX = eastIsl.cx - 72;
  const toriiZ = eastIsl.cz + 2;
  const toriiY = islandSurfaceH(eastIsl, toriiX, toriiZ);
  const tPost = new THREE.CylinderGeometry(0.68, 0.85, 13.5, 10);
  pushTransformedPart(THREE, eastParts, tPost, { x: toriiX, y: toriiY + 6.6, z: toriiZ - 6.8, color: 0xd84654 });
  pushTransformedPart(THREE, eastParts, tPost, { x: toriiX, y: toriiY + 6.6, z: toriiZ + 6.8, color: 0xd84654 });
  tPost.dispose();
  addCylinderCollider(toriiX, toriiZ - 6.8, 1.15, toriiY - 2, toriiY + 15);
  addCylinderCollider(toriiX, toriiZ + 6.8, 1.15, toriiY - 2, toriiY + 15);
  const tBeamTop = new THREE.BoxGeometry(1.9, 1.15, 19.6);
  pushTransformedPart(THREE, eastParts, tBeamTop, { x: toriiX, y: toriiY + 13.6, z: toriiZ, color: 0xffd776 });
  tBeamTop.dispose();
  const tBeamMid = new THREE.BoxGeometry(1.2, 0.78, 15.8);
  pushTransformedPart(THREE, eastParts, tBeamMid, { x: toriiX, y: toriiY + 11.2, z: toriiZ, color: 0xd84654 });
  tBeamMid.dispose();

  const eastPagodaGeo = trackGeo(mergeBufferGeometries(THREE, eastParts));
  for (let i = 0; i < eastParts.length; i++) eastParts[i].dispose();
  const eastPagodaMesh = new THREE.Mesh(eastPagodaGeo, archVertexMat);
  realmGroup.add(eastPagodaMesh);

  // 3c. Satellite 2 — West Crystal Spire Island: Aquamarine & Amethyst Crystal Monoliths
  const westParts = [];
  const westIsl = ISLANDS[2];
  const westY = islandSurfaceH(westIsl, westIsl.cx, westIsl.cz);
  const crysCol = new THREE.CylinderGeometry(0.6, 2.8, 1.0, 6);
  const crysTip = new THREE.ConeGeometry(2.8, 4.5, 6);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rad = i < 6 ? 20.0 : 48.0;
    const cx = westIsl.cx + Math.cos(a) * rad;
    const cz = westIsl.cz + Math.sin(a) * rad;
    const cy = islandSurfaceH(westIsl, cx, cz);
    const ch = (i < 6 ? 26.0 : 18.0) + (i % 3) * 5.5;
    const tilt = i < 6 ? 0.14 : 0.22;
    const hex = i % 2 === 0 ? 0x62eeff : 0xc084ff;
    pushTransformedPart(THREE, westParts, crysCol, {
      x: cx,
      y: cy + ch * 0.45,
      z: cz,
      rx: Math.sin(a) * tilt,
      rz: -Math.cos(a) * tilt,
      sx: 1.2 + (i % 3) * 0.3,
      sy: ch,
      sz: 1.2 + (i % 3) * 0.3,
      color: hex,
    });
    pushTransformedPart(THREE, westParts, crysTip, {
      x: cx + Math.cos(a) * ch * 0.10,
      y: cy + ch * 0.94,
      z: cz + Math.sin(a) * ch * 0.10,
      sx: 0.72,
      sy: 1.4,
      sz: 0.72,
      color: 0xeafcff,
    });
    addCylinderCollider(cx, cz, 3.0, cy - 2, cy + ch + 4);
  }
  crysCol.dispose();
  crysTip.dispose();

  const westCrysGeo = trackGeo(mergeBufferGeometries(THREE, westParts));
  for (let i = 0; i < westParts.length; i++) westParts[i].dispose();
  const westCrystalsMesh = new THREE.Mesh(westCrysGeo, crystalGlowMat);
  realmGroup.add(westCrystalsMesh);

  // Levitating Prismatic Crystal Heart at West Island Center
  const westHeartGeo = trackGeo(sanitizeGeometry(THREE, new THREE.OctahedronGeometry(4.2, 0)));
  paintGeometryGradientY(THREE, westHeartGeo, 0xc482ff, 0x7cf0ff, -4.4, 4.4);
  const westHeartMesh = new THREE.Mesh(westHeartGeo, crystalGlowMat);
  westHeartMesh.scale.set(1.0, 1.75, 1.0);
  westHeartMesh.position.set(westIsl.cx, westY + 12.5, westIsl.cz);
  realmGroup.add(westHeartMesh);
  addCylinderCollider(westIsl.cx, westIsl.cz, 3.2, westY - 2, westY + 18);

  // 3d. Satellite 3 — North Star-Crown Citadel Peak: Amphitheater & 52m Sun-Ring Obelisk
  const northParts = [];
  const northIsl = ISLANDS[3];
  const northY = islandSurfaceH(northIsl, northIsl.cx, northIsl.cz);
  // Stepped semicircular white-marble amphitheater tiers
  for (let t = 0; t < 4; t++) {
    const rOuter = 34 + t * 7.5;
    const tierArc = new THREE.TorusGeometry(rOuter, 1.4, 6, 28, Math.PI * 1.15);
    pushTransformedPart(THREE, northParts, tierArc, {
      x: northIsl.cx,
      y: northY + 0.6 + t * 1.45,
      z: northIsl.cz,
      rx: Math.PI * 0.5,
      rz: -Math.PI * 0.075,
      color: t % 2 === 0 ? 0xf6f0e4 : 0xebe2d0,
    });
    tierArc.dispose();
  }
  // 12 Ringed Colonnade Pillars around the Amphitheater Crest
  const ampCol = new THREE.CylinderGeometry(1.05, 1.28, 16.0, 10);
  for (let i = 0; i < 12; i++) {
    const a = (i / 11) * Math.PI * 1.12 - Math.PI * 0.06;
    const px = northIsl.cx + Math.cos(a) * 58.0;
    const pz = northIsl.cz - Math.sin(a) * 58.0;
    const py = islandSurfaceH(northIsl, px, pz);
    pushTransformedPart(THREE, northParts, ampCol, { x: px, y: py + 8.0, z: pz, color: 0xf7f2e8 });
    addCylinderCollider(px, pz, 1.6, py - 2, py + 18);
  }
  ampCol.dispose();
  // Towering 52m Golden Sun-Ring Obelisk at North Peak Center
  const obBase = new THREE.BoxGeometry(11.0, 5.5, 11.0);
  pushTransformedPart(THREE, northParts, obBase, { x: northIsl.cx, y: northY + 2.5, z: northIsl.cz, color: 0xf5efe2 });
  obBase.dispose();
  const obShaft = new THREE.CylinderGeometry(1.8, 4.4, 42.0, 4);
  pushTransformedPart(THREE, northParts, obShaft, { x: northIsl.cx, y: northY + 26.0, z: northIsl.cz, ry: Math.PI * 0.25, color: 0xfaf5ea });
  obShaft.dispose();
  const obCap = new THREE.ConeGeometry(2.55, 7.5, 4);
  pushTransformedPart(THREE, northParts, obCap, { x: northIsl.cx, y: northY + 50.5, z: northIsl.cz, ry: Math.PI * 0.25, color: 0xffd76e });
  obCap.dispose();
  addCylinderCollider(northIsl.cx, northIsl.cz, 6.2, northY - 2, northY + 55);

  const northGeo = trackGeo(mergeBufferGeometries(THREE, northParts));
  for (let i = 0; i < northParts.length; i++) northParts[i].dispose();
  const northAmphitheaterMesh = new THREE.Mesh(northGeo, archVertexMat);
  realmGroup.add(northAmphitheaterMesh);

  // Rotating Golden Sun-Ring Halo atop the 52m North Obelisk
  const northSunHaloMesh = new THREE.Mesh(buildAstrolabeRingGeo(9.5, 0.45, 8), starRingGlowMat);
  northSunHaloMesh.position.set(northIsl.cx, northY + 53.5, northIsl.cz);
  realmGroup.add(northSunHaloMesh);

  // 3e. Satellite 4 — South Horizon Overlook: Panoramic Cliffside Terrace & Armillary Sphere
  const southParts = [];
  const southIsl = ISLANDS[4];
  const southY = islandSurfaceH(southIsl, southIsl.cx, southIsl.cz);
  const ovDeck = new THREE.CylinderGeometry(24.0, 26.0, 1.6, 16);
  pushTransformedPart(THREE, southParts, ovDeck, { x: southIsl.cx, y: southY + 0.5, z: southIsl.cz + 18, color: 0xf5efe0 });
  ovDeck.dispose();
  const ovBalustrade = new THREE.TorusGeometry(23.2, 0.52, 6, 28, Math.PI);
  pushTransformedPart(THREE, southParts, ovBalustrade, {
    x: southIsl.cx,
    y: southY + 2.35,
    z: southIsl.cz + 18,
    rx: Math.PI * 0.5,
    color: 0xffd878,
  });
  ovBalustrade.dispose();
  // Monumental Gilded Armillary Sphere Observatory Pedestal
  const armPed = new THREE.CylinderGeometry(3.2, 4.2, 4.0, 8);
  pushTransformedPart(THREE, southParts, armPed, { x: southIsl.cx, y: southY + 3.0, z: southIsl.cz + 18, color: 0xf7f2e6 });
  armPed.dispose();
  const armRing = new THREE.TorusGeometry(4.6, 0.24, 8, 28);
  pushTransformedPart(THREE, southParts, armRing, { x: southIsl.cx, y: southY + 9.2, z: southIsl.cz + 18, rx: 0.4, color: 0xffd874 });
  pushTransformedPart(THREE, southParts, armRing, { x: southIsl.cx, y: southY + 9.2, z: southIsl.cz + 18, ry: 1.05, rx: -0.35, color: 0x7cf0ff });
  armRing.dispose();
  addCylinderCollider(southIsl.cx, southIsl.cz + 18, 4.4, southY - 2, southY + 14);

  const southGeo = trackGeo(mergeBufferGeometries(THREE, southParts));
  for (let i = 0; i < southParts.length; i++) southParts[i].dispose();
  const southOverlookMesh = new THREE.Mesh(southGeo, archVertexMat);
  realmGroup.add(southOverlookMesh);

  // 3f. Satellite 5 — Northeast Sky-Waterfall Island: Crescent-Moon Rock Grotto & Spring Rim
  const neParts = [];
  const neY = neIsl.peakH - 0.9;
  const grottoRing = new THREE.TorusGeometry(22.0, 1.2, 8, 32);
  pushTransformedPart(THREE, neParts, grottoRing, { x: neIsl.cx, y: neY + 0.4, z: neIsl.cz, rx: Math.PI * 0.5, color: 0xf4eee0 });
  grottoRing.dispose();
  const grottoArch = new THREE.TorusGeometry(13.5, 2.2, 8, 22, Math.PI);
  pushTransformedPart(THREE, neParts, grottoArch, {
    x: neIsl.cx - 8,
    y: neY + 2.0,
    z: neIsl.cz + 8,
    ry: Math.PI * 0.25,
    color: 0xdce4f4,
  });
  grottoArch.dispose();
  addCylinderCollider(neIsl.cx - 17, neIsl.cz - 2, 3.2, neY - 2, neY + 16);
  addCylinderCollider(neIsl.cx + 2, neIsl.cz + 17, 3.2, neY - 2, neY + 16);

  const neGeo = trackGeo(mergeBufferGeometries(THREE, neParts));
  for (let i = 0; i < neParts.length; i++) neParts[i].dispose();
  const neGrottoMesh = new THREE.Mesh(neGeo, archVertexMat);
  realmGroup.add(neGrottoMesh);

  // 3g. Satellite 6 — Northwest Windmill & Lantern Spire Island: Enterable Observatory Tower + Rotating Wind-Sails!
  const nwParts = [];
  const nwCutParts = [];
  const nwIsl = ISLANDS[6];
  const nwY = islandSurfaceH(nwIsl, nwIsl.cx, nwIsl.cz);
  const nwDirToCenter = Math.atan2(-nwIsl.cx, -nwIsl.cz);

  // Ground-floor hollow octagonal ivory marble observatory sanctuary (r = 8.4, doorway facing SE toward Central Sanctuary!)
  const nwFloor = new THREE.CylinderGeometry(8.8, 9.5, 1.1, 8);
  pushTransformedPart(THREE, nwParts, nwFloor, { x: nwIsl.cx, y: nwY - 0.1, z: nwIsl.cz, color: 0xefe6d6 });
  nwFloor.dispose();
  const nwWallR = 8.4;
  const nwWallH = 7.0;
  const nwAp = nwWallR * Math.cos(Math.PI / 8) - 0.28;
  const nwSegLen = nwWallR * Math.sin(Math.PI / 8) * 2 + 0.30;
  const nwPanel = new THREE.BoxGeometry(nwSegLen, nwWallH, 0.56);
  for (let k = 1; k < 8; k++) {
    const ang = nwDirToCenter + (k * Math.PI) / 4;
    pushTransformedPart(THREE, nwParts, nwPanel, {
      x: nwIsl.cx + Math.sin(ang) * nwAp,
      y: nwY + 0.45 + nwWallH * 0.5,
      z: nwIsl.cz + Math.cos(ang) * nwAp,
      ry: ang,
      color: 0xf6f0e4,
    });
  }
  nwPanel.dispose();
  // Front SE jambs + lintel framing the 2.8m x 3.4m gilded crystal double doors
  const nwCos = Math.cos(nwDirToCenter);
  const nwSin = Math.sin(nwDirToCenter);
  const nwJambW = (nwSegLen - 2.8) * 0.5;
  const nwJamb = new THREE.BoxGeometry(nwJambW, 3.4, 0.58);
  for (const side of [-1, 1]) {
    const lx = side * (1.4 + nwJambW * 0.5);
    pushTransformedPart(THREE, nwParts, nwJamb, {
      x: nwIsl.cx + lx * nwCos + nwAp * nwSin,
      y: nwY + 0.45 + 1.7,
      z: nwIsl.cz - lx * nwSin + nwAp * nwCos,
      ry: nwDirToCenter,
      color: 0xf6f0e4,
    });
  }
  nwJamb.dispose();
  const nwLintel = new THREE.BoxGeometry(nwSegLen, nwWallH - 3.4, 0.58);
  pushTransformedPart(THREE, nwParts, nwLintel, {
    x: nwIsl.cx + nwAp * nwSin,
    y: nwY + 0.45 + 3.4 + (nwWallH - 3.4) * 0.5,
    z: nwIsl.cz + nwAp * nwCos,
    ry: nwDirToCenter,
    color: 0xffd772,
  });
  nwLintel.dispose();

  // Upper observatory shaft, gallery, sapphire dome & spire in 1 cutaway mesh!
  const nwUpper = new THREE.CylinderGeometry(7.2, 8.6, 18.2, 10);
  pushColoredPart(THREE, nwCutParts, nwUpper, { x: nwIsl.cx, y: nwY + 16.4, z: nwIsl.cz, color: 0xf6f0e4 });
  nwUpper.dispose();
  const nwGallery = new THREE.TorusGeometry(8.2, 0.72, 6, 24);
  pushColoredPart(THREE, nwCutParts, nwGallery, { x: nwIsl.cx, y: nwY + 25.0, z: nwIsl.cz, rx: Math.PI * 0.5, color: 0xffd772 });
  nwGallery.dispose();
  const nwDome = new THREE.SphereGeometry(7.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  pushColoredPart(THREE, nwCutParts, nwDome, { x: nwIsl.cx, y: nwY + 25.2, z: nwIsl.cz, color: 0x2a468a });
  nwDome.dispose();
  const nwSpire = new THREE.ConeGeometry(1.1, 8.5, 8);
  pushColoredPart(THREE, nwCutParts, nwSpire, { x: nwIsl.cx, y: nwY + 36.2, z: nwIsl.cz, color: 0xffe28a });
  nwSpire.dispose();
  const nwTowerUpperCutMesh = new THREE.Mesh(trackGeo(mergeColoredGeometries(THREE, nwCutParts)), archVertexMat);
  for (let i = 0; i < nwCutParts.length; i++) nwCutParts[i].dispose();

  houseSys.addHouse({
    id: 'celestia_nw_observatory',
    name: 'NW Observatory Tower',
    theme: 'celestia',
    x: nwIsl.cx,
    z: nwIsl.cz,
    baseY: nwY,
    floorOffsetY: 0.45,
    yaw: nwDirToCenter,
    shape: 'oct',
    radius: nwWallR,
    wallHeight: nwWallH,
    roofHeight: 30.0,
    wallThick: 0.56,
    doorWidth: 2.8,
    doorHeight: 3.4,
    doorStyle: 'double_swing',
    interiorScale: [1.35, 1.15, 1.35],
    cutawayTarget: { type: 'meshes', list: [nwTowerUpperCutMesh] },
  });
  houseSys.finalize();

  const nwTowerGeo = trackGeo(mergeBufferGeometries(THREE, nwParts));
  for (let i = 0; i < nwParts.length; i++) nwParts[i].dispose();
  const nwTowerMesh = new THREE.Mesh(nwTowerGeo, archVertexMat);
  realmGroup.add(nwTowerMesh);

  // 4 Giant Rotating Golden-Framed Starlight Wind-Sails mounted on NW Tower (facing SE toward Central Sanctuary!)
  const sailParts = [];
  const hub = new THREE.CylinderGeometry(1.4, 1.4, 2.6, 10);
  pushTransformedPart(THREE, sailParts, hub, { rx: Math.PI * 0.5, color: 0xffd76e });
  hub.dispose();
  const spar = new THREE.BoxGeometry(0.48, 17.5, 0.35);
  const cloth = new THREE.BoxGeometry(3.4, 13.8, 0.14);
  for (let b = 0; b < 4; b++) {
    const ba = (b / 4) * Math.PI * 2;
    const dx = Math.cos(ba);
    const dy = Math.sin(ba);
    pushTransformedPart(THREE, sailParts, spar, { x: dx * 8.6, y: dy * 8.6, rz: ba - Math.PI * 0.5, color: 0xffd770 });
    pushTransformedPart(THREE, sailParts, cloth, {
      x: dx * 10.2 - dy * 1.4,
      y: dy * 10.2 + dx * 1.4,
      z: 0.16,
      rz: ba - Math.PI * 0.5,
      color: 0xc2f8ff,
    });
  }
  spar.dispose();
  cloth.dispose();
  const nwSailsGeo = trackGeo(mergeBufferGeometries(THREE, sailParts));
  for (let i = 0; i < sailParts.length; i++) sailParts[i].dispose();
  const nwWindSailsMesh = new THREE.Mesh(nwSailsGeo, archVertexMat);
  nwWindSailsMesh.position.set(
    nwIsl.cx + Math.sin(nwDirToCenter) * 8.6,
    nwY + 21.5,
    nwIsl.cz + Math.cos(nwDirToCenter) * 8.6
  );
  nwWindSailsMesh.rotation.y = nwDirToCenter;
  realmGroup.add(nwWindSailsMesh);

  /* ===== 4. 24 DISTANT FLOATING SKY-ISLETS, CELESTIAL TREES & FLOATING STAR-LANTERNS ===== */

  // 4a. 24 Distant Floating Sky-Islets beyond the walkable islands
  const isletParts = [];
  const isletCap = new THREE.CylinderGeometry(11.5, 9.2, 3.2, 8);
  pushTransformedPart(THREE, isletParts, isletCap, { y: 0.8, color: 0x62cc8e });
  isletCap.dispose();
  const isletCone = new THREE.ConeGeometry(9.2, 18.0, 7);
  pushTransformedPart(THREE, isletParts, isletCone, { y: -9.5, rx: Math.PI, color: 0x68769e });
  isletCone.dispose();
  const isletCrys = new THREE.ConeGeometry(1.8, 7.5, 5);
  pushTransformedPart(THREE, isletParts, isletCrys, { x: 2.2, y: 5.5, z: -1.4, color: 0x7cf0ff });
  pushTransformedPart(THREE, isletParts, isletCrys, { x: -2.8, y: 4.2, z: 2.0, sx: 0.7, sy: 0.75, sz: 0.7, color: 0xffdf88 });
  isletCrys.dispose();
  const isletGeo = trackGeo(mergeBufferGeometries(THREE, isletParts));
  for (let i = 0; i < isletParts.length; i++) isletParts[i].dispose();

  const distantIsletCount = 24;
  const distantIsletsIM = new THREE.InstancedMesh(isletGeo, archVertexMat, distantIsletCount);
  const isletData = [];
  const isletRng = mulberry32(71024);
  for (let i = 0; i < distantIsletCount; i++) {
    const a = (i / distantIsletCount) * Math.PI * 2 + isletRng() * 0.18;
    const rad = realmRadius - 110 + isletRng() * 85;
    const ix = Math.cos(a) * rad;
    const iz = Math.sin(a) * rad;
    const iy = 14 + isletRng() * 62;
    const sc = 0.85 + isletRng() * 1.15;
    isletData.push({ x: ix, y: iy, z: iz, sc, ry: isletRng() * Math.PI * 2, phase: isletRng() * Math.PI * 2 });
  }
  realmGroup.add(distantIsletsIM);

  // 4b. Golden & Sakura-Pink Celestial Trees (Instanced cleanly across Central & Satellite Islands!)
  const trunkParts = [];
  const trMain = new THREE.CylinderGeometry(0.32, 0.62, 5.8, 7);
  pushTransformedPart(THREE, trunkParts, trMain, { y: 2.9 });
  trMain.dispose();
  const trBranch = new THREE.CylinderGeometry(0.14, 0.28, 3.2, 5);
  pushTransformedPart(THREE, trunkParts, trBranch, { x: 0.9, y: 5.2, z: 0.3, rz: -0.55 });
  pushTransformedPart(THREE, trunkParts, trBranch, { x: -0.8, y: 5.0, z: -0.4, rz: 0.50, rx: 0.3 });
  trBranch.dispose();
  const treeTrunkGeo = trackGeo(mergeBufferGeometries(THREE, trunkParts));
  for (let i = 0; i < trunkParts.length; i++) trunkParts[i].dispose();

  const canopyParts = [];
  const canSph = new THREE.IcosahedronGeometry(2.6, 1);
  pushTransformedPart(THREE, canopyParts, canSph, { x: 0, y: 7.4, z: 0, sx: 1.35, sy: 0.92, sz: 1.35 });
  pushTransformedPart(THREE, canopyParts, canSph, { x: 1.9, y: 6.4, z: 0.7, sx: 0.92, sy: 0.72, sz: 0.92 });
  pushTransformedPart(THREE, canopyParts, canSph, { x: -1.8, y: 6.6, z: -0.8, sx: 0.95, sy: 0.75, sz: 0.95 });
  pushTransformedPart(THREE, canopyParts, canSph, { x: 0.2, y: 8.8, z: -0.4, sx: 0.88, sy: 0.68, sz: 0.88 });
  canSph.dispose();
  const treeCanopyGeo = trackGeo(mergeBufferGeometries(THREE, canopyParts));
  for (let i = 0; i < canopyParts.length; i++) canopyParts[i].dispose();

  const treeCount = treePlacements.length;
  const celestialTreeTrunksIM = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, treeCount);
  const celestialTreeCanopiesIM = new THREE.InstancedMesh(treeCanopyGeo, treeCanopyMat, treeCount);
  const _initMat = new THREE.Matrix4();
  const _initPos = new THREE.Vector3();
  const _initQuat = new THREE.Quaternion();
  const _initEuler = new THREE.Euler();
  const _initScl = new THREE.Vector3();

  for (let i = 0; i < treeCount; i++) {
    const tp = treePlacements[i];
    _initPos.set(tp.x, tp.y - 0.25, tp.z);
    _initEuler.set(0, tp.ry, 0);
    _initQuat.setFromEuler(_initEuler);
    _initScl.set(tp.sc, tp.sc, tp.sc);
    _initMat.compose(_initPos, _initQuat, _initScl);
    celestialTreeTrunksIM.setMatrixAt(i, _initMat);
    celestialTreeCanopiesIM.setMatrixAt(i, _initMat);
    celestialTreeCanopiesIM.setColorAt(i, tp.col);
    addCylinderCollider(tp.x, tp.z, 0.55 * tp.sc, tp.y - 2, tp.y + 7 * tp.sc);
  }
  celestialTreeTrunksIM.instanceMatrix.needsUpdate = true;
  celestialTreeCanopiesIM.instanceMatrix.needsUpdate = true;
  if (celestialTreeCanopiesIM.instanceColor) celestialTreeCanopiesIM.instanceColor.needsUpdate = true;
  realmGroup.add(celestialTreeTrunksIM, celestialTreeCanopiesIM);

  // 4c. Warm Floating Star-Lanterns lining plaza, avenues, bridges & all 6 satellite islands!
  const lFrameParts = [];
  const lCapTop = new THREE.ConeGeometry(0.65, 0.55, 6);
  pushTransformedPart(THREE, lFrameParts, lCapTop, { y: 0.85 });
  lCapTop.dispose();
  const lCapBot = new THREE.ConeGeometry(0.45, 0.45, 6);
  pushTransformedPart(THREE, lFrameParts, lCapBot, { y: -0.75, rx: Math.PI });
  lCapBot.dispose();
  const lRing = new THREE.TorusGeometry(0.62, 0.06, 6, 12);
  pushTransformedPart(THREE, lFrameParts, lRing, { y: 0.48, rx: Math.PI * 0.5 });
  pushTransformedPart(THREE, lFrameParts, lRing, { y: -0.38, rx: Math.PI * 0.5 });
  lRing.dispose();
  const lanternFrameGeo = trackGeo(mergeBufferGeometries(THREE, lFrameParts));
  for (let i = 0; i < lFrameParts.length; i++) lFrameParts[i].dispose();

  const lanternCoreGeo = trackGeo(sanitizeGeometry(THREE, new THREE.OctahedronGeometry(0.44, 0)));
  const lanternAnchors = [];
  // Plaza & Avenue lanterns
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const lx = Math.cos(a) * 44;
    const lz = Math.sin(a) * 44 + 14;
    lanternAnchors.push({ x: lx, y: islandSurfaceH(ISLANDS[0], lx, lz) + 4.4, z: lz, ph: i * 0.7 });
  }
  // Bridgehead & mid-bridge floating lanterns
  for (let bi = 0; bi < BRIDGES.length; bi++) {
    const b = BRIDGES[bi];
    const samples = [0.08, 0.5, 0.92];
    for (let s = 0; s < samples.length; s++) {
      const u = samples[s];
      const cx = lerp(b.x0, b.x1, u);
      const cz = lerp(b.z0, b.z1, u);
      const cy = bridgeDeckY(b, u) + 4.2;
      for (let side = -1; side <= 1; side += 2) {
        lanternAnchors.push({
          x: cx + b.px * side * (b.halfW + 1.2),
          y: cy,
          z: cz + b.pz * side * (b.halfW + 1.2),
          ph: bi * 1.1 + s + side,
        });
      }
    }
  }
  // Satellite Island Observatory & Sanctuary floating lanterns
  for (let si = 1; si < ISLANDS.length; si++) {
    const isl = ISLANDS[si];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const lx = isl.cx + Math.cos(a) * 26;
      const lz = isl.cz + Math.sin(a) * 26;
      lanternAnchors.push({
        x: lx,
        y: islandSurfaceH(isl, lx, lz) + 5.2 + (k % 2) * 1.8,
        z: lz,
        ph: si * 1.3 + k,
      });
    }
  }
  const lanternCount = lanternAnchors.length;
  const lanternPostsIM = new THREE.InstancedMesh(lanternFrameGeo, lanternFrameMat, lanternCount);
  const lanternCoresIM = new THREE.InstancedMesh(lanternCoreGeo, lanternCoreMat, lanternCount);
  realmGroup.add(lanternPostsIM, lanternCoresIM);

  /* ===== 5. MATCHING INTERACTIVE RETURN DOORWAY AT (centerX, y, centerZ + 48) ===== */

  const retBaseY = islandSurfaceH(ISLANDS[0], CELESTIA_REALM_DEF.returnOffset[0], CELESTIA_REALM_DEF.returnOffset[1]) - 0.95;
  const retDoorBuild = buildInteractiveDoorwayAssembly({
    isReturn: true,
    terraceH: 0.95,
    stepFootY: 0.14,
    bannerHeader: '✦ HORIZON DOORWAY · OPEN WITH [E] ✦',
    bannerTitle: '✦ RETURN TO OVERWORLD ✦',
    bannerSub: 'Sunlit Meadow · Sakura Village',
  });
  const returnDoorGroup = retDoorBuild.group;
  returnDoorGroup.position.set(
    CELESTIA_REALM_DEF.returnOffset[0],
    retBaseY,
    CELESTIA_REALM_DEF.returnOffset[1]
  );
  // Rotate 180 deg so front faces -Z (North, toward Spawn & Sky Sanctuary Plaza!)
  returnDoorGroup.rotation.y = Math.PI;
  realmGroup.add(returnDoorGroup);

  /* ===== 6. 2,000 LIVE 3D PLAYER-CENTERED FLOATING STAR-PETALS & GOLDEN SKY-MOTES ===== */

  const particleCount = 2000;
  const partHalfSpan = 56.0;
  const partHeightSpan = 42.0;
  const partPos = new Float32Array(particleCount * 3);
  const partCol = new Float32Array(particleCount * 3);
  const partPhase = new Float32Array(particleCount);
  const partSpeed = new Float32Array(particleCount);
  const partRng = mulberry32(202677);

  for (let i = 0; i < particleCount; i++) {
    partPos[i * 3] = (partRng() - 0.5) * partHalfSpan * 2.0;
    partPos[i * 3 + 1] = partRng() * partHeightSpan;
    partPos[i * 3 + 2] = (partRng() - 0.5) * partHalfSpan * 2.0;
    partPhase[i] = partRng() * Math.PI * 2;
    partSpeed[i] = 0.45 + partRng() * 0.95;
    const pick = i % 4 === 0 ? cCyan : (i % 4 === 1 ? cPink : cGold);
    partCol[i * 3] = pick.r;
    partCol[i * 3 + 1] = pick.g;
    partCol[i * 3 + 2] = pick.b;
  }
  const starPartGeo = trackGeo(new THREE.BufferGeometry());
  starPartGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
  starPartGeo.setAttribute('color', new THREE.BufferAttribute(partCol, 3));
  const starPartMat = trackMat(new THREE.PointsMaterial({
    size: 0.58,
    map: starPetalTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  }));
  const starParticlesPoints = new THREE.Points(starPartGeo, starPartMat);
  starParticlesPoints.frustumCulled = false;
  starParticlesPoints.renderOrder = 3;
  realmGroup.add(starParticlesPoints);

  if (scene) scene.add(realmGroup);

  /* ===== INTERACTIVE DOUBLE-LEAF DOOR STATE MACHINE ===== */

  const DOOR_OPEN_THRESHOLD = 0.72;
  const DOOR_SWING_RAD = 1.92; // ~110 degrees wide open!
  const DOOR_OPEN_SPEED = 1.0 / 1.05; // ~1.05s full swing
  const DOOR_CLOSE_SPEED = 1.0 / 1.20;
  const AUTO_CLOSE_DIST = 24.0;

  let owDoorRaw = 0;
  let owDoorT = 0;
  let owDoorTarget = 0;

  let retDoorRaw = 0;
  let retDoorT = 0;
  let retDoorTarget = 0;

  function normalizeWhich(which) {
    return which === 'return' ? 'return' : 'overworld';
  }

  function applyDoorVisuals(build, t) {
    const e = clamp(t, 0, 1);
    build.leftPivot.rotation.y = -DOOR_SWING_RAD * e;
    build.rightPivot.rotation.y = DOOR_SWING_RAD * e;
    build.mirrorMat.uniforms.uOpen.value = e;
    build.rayMat.uniforms.uOpen.value = e;
    const seamOpacity = clamp(1.0 - smoothstep(0.0, 0.24, e), 0, 1);
    build.seamMat.opacity = seamOpacity * 0.92;
    build.seamMesh.visible = seamOpacity > 0.01;
  }

  function getDoorState(which = 'overworld') {
    const w = normalizeWhich(which);
    const prog = w === 'return' ? retDoorT : owDoorT;
    const tgt = w === 'return' ? retDoorTarget : owDoorTarget;
    return {
      open: prog >= DOOR_OPEN_THRESHOLD,
      opening: tgt > 0.5 && prog < 0.999,
      progress: Number(prog.toFixed(4)),
      target: tgt,
      which: w,
    };
  }

  function isDoorOpen(which = 'overworld') {
    const w = normalizeWhich(which);
    return (w === 'return' ? retDoorT : owDoorT) >= DOOR_OPEN_THRESHOLD;
  }

  function openDoor(which = 'overworld') {
    const w = normalizeWhich(which);
    if (w === 'return') {
      retDoorTarget = 1;
    } else {
      vegetation.preload();
      owDoorTarget = 1;
    }
    return getDoorState(w);
  }

  function closeDoor(which = 'overworld', opts = null) {
    const w = normalizeWhich(which);
    const smooth = Boolean(opts && opts.smooth);
    if (w === 'return') {
      retDoorTarget = 0;
      if (!smooth) {
        retDoorRaw = 0;
        retDoorT = 0;
        applyDoorVisuals(retDoorBuild, 0);
      }
    } else {
      owDoorTarget = 0;
      if (!smooth) {
        owDoorRaw = 0;
        owDoorT = 0;
        applyDoorVisuals(owDoorBuild, 0);
      }
    }
    return getDoorState(w);
  }

  function stepSingleDoor(raw, target, dt) {
    if (raw === target) return raw;
    if (target > raw) {
      return Math.min(target, raw + dt * DOOR_OPEN_SPEED);
    }
    return Math.max(target, raw - dt * DOOR_CLOSE_SPEED);
  }

  /* ===== COLLISION: OVERWORLD DOORWAY + SKY-WORLD LANDMARKS & RETURN DOORWAY ===== */

  function collideDoorFrameLocal(lx, lz, rad, doorOpenT, outPush) {
    let hit = false;
    let nx = lx;
    let nz = lz;

    // 1. Physical closed-door leaf slab: blocks walk-through while doorOpenT < 0.72!
    if (doorOpenT < DOOR_OPEN_THRESHOLD) {
      const halfSlabW = 2.9 + rad;
      const halfSlabD = 0.65 + rad;
      if (Math.abs(nx) <= halfSlabW && Math.abs(nz) <= halfSlabD) {
        nz = nz >= -0.15 ? halfSlabD : -halfSlabD;
        hit = true;
      }
    }

    // 2. Solid left & right stone door jamb pillars (|lx| >= 2.65 stay solid even when doors wide open!)
    // Inner face at |lx| = 2.75 ensures |lx| < 2.25 is 100% open & walkable at rad = 0.45!
    const jambMinX = 2.75 - rad;
    const jambMaxX = 5.45 + rad;
    const jambHalfZ = 1.05 + rad;
    if (Math.abs(nx) >= jambMinX && Math.abs(nx) <= jambMaxX && Math.abs(nz) <= jambHalfZ) {
      const sgnX = nx >= 0 ? 1 : -1;
      const dInner = Math.abs(Math.abs(nx) - jambMinX);
      const dOuter = Math.abs(jambMaxX - Math.abs(nx));
      const dZ = Math.abs(jambHalfZ - Math.abs(nz));
      if (dInner <= dOuter && dInner <= dZ) {
        nx = sgnX * (jambMinX - 0.005);
      } else if (dZ <= dOuter) {
        nz = (nz >= 0 ? 1 : -1) * (jambHalfZ + 0.005);
      } else {
        nx = sgnX * (jambMaxX + 0.005);
      }
      hit = true;
    }

    // 3. Flanking celestial rune plinths at (+-5.65, +5.2)
    for (let side = -1; side <= 1; side += 2) {
      const px = side * 5.65;
      const pz = 5.2;
      const dx = nx - px;
      const dz = nz - pz;
      const dist = Math.hypot(dx, dz);
      const minR = 0.92 + rad;
      if (dist < minR) {
        if (dist > 1e-5) {
          nx = px + (dx / dist) * minR;
          nz = pz + (dz / dist) * minR;
        } else {
          nz = pz + minR;
        }
        hit = true;
      }
    }

    outPush.x = nx;
    outPush.z = nz;
    return hit;
  }

  const _doorPush = { x: 0, z: 0 };

  function collideOverworld(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const r = Number.isFinite(rad) ? Math.max(0.1, rad) : 0.45;
    if (ascent.collide(pos, r)) return true;
    const lx = pos.x - owX;
    const lz = pos.z - owZ;
    if (Math.abs(lx) > 10.5 || Math.abs(lz) > 9.0) return false;
    if (Number.isFinite(pos.y) && (pos.y < owY - 3.0 || pos.y > owY + OW_TERRACE_H + 11.5)) return false;

    const hit = collideDoorFrameLocal(lx, lz, r, owDoorT, _doorPush);
    if (hit) {
      pos.x = owX + _doorPush.x;
      pos.z = owZ + _doorPush.z;
    }
    return hit;
  }

  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const r = Number.isFinite(rad) ? Math.max(0.1, rad) : 0.45;
    let hit = false;

    // 1. Return Doorway physical closed-door slab & jamb pillars (rotated 180 deg at returnOffset)
    const retOffX = CELESTIA_REALM_DEF.returnOffset[0];
    const retOffZ = CELESTIA_REALM_DEF.returnOffset[1];
    const rlx = -(pos.x - (cX + retOffX));
    const rlz = (cZ + retOffZ) - pos.z; // +Z in returnDoorGroup local frame = North toward plaza
    if (Math.abs(rlx) <= 10.5 && Math.abs(rlz) <= 9.0) {
      const pyLocal = Number.isFinite(pos.y) ? pos.y - fY : retBaseY + 1.5;
      if (pyLocal >= retBaseY - 2.0 && pyLocal <= retBaseY + 12.5) {
        if (collideDoorFrameLocal(rlx, rlz, r, retDoorT, _doorPush)) {
          pos.x = cX + retOffX - _doorPush.x;
          pos.z = cZ + retOffZ - _doorPush.z;
          hit = true;
        }
      }
    }

    // 2. Enterable Celestia landmark walls/doors + solid architectural & landmark cylinder colliders (capsule height-aware!)
    if (houseSys && houseSys.collide(pos, r)) hit = true;
    const lx = pos.x - cX;
    const lz = pos.z - cZ;
    const ly = Number.isFinite(pos.y) ? pos.y - fY : 2.0;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (ly >= c.maxY || ly + 1.8 <= c.minY) continue;
      const dx = (pos.x - cX) - c.lx;
      const dz = (pos.z - cZ) - c.lz;
      const minR = c.r + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < minR * minR) {
        const d = Math.sqrt(d2);
        if (d > 1e-5) {
          pos.x = cX + c.lx + (dx / d) * minR;
          pos.z = cZ + c.lz + (dz / d) * minR;
        } else {
          pos.z = cZ + c.lz + minR;
        }
        hit = true;
      }
    }

    if (vegetation.collide(pos, r)) hit = true;

    // 3. Radial world boundary clamp at radius - 2.0m
    const dxC = pos.x - cX;
    const dzC = pos.z - cZ;
    const distC = Math.hypot(dxC, dzC);
    const maxR = realmRadius - 2.0;
    if (distC > maxR && distC > 1e-6) {
      const s = maxR / distC;
      pos.x = cX + dxC * s;
      pos.z = cZ + dzC * s;
      hit = true;
    }

    // 4. Floor safety clamp (never sink below island terrain, starlight bridges, sanctuary floors, or cloud-sea deck)
    const fy = floorAt(pos.x, pos.z, pos.y);
    if (fy !== null && Number.isFinite(pos.y) && pos.y < fy) {
      pos.y = fy;
      hit = true;
    }

    // Guard against NaN
    if (!Number.isFinite(pos.x)) pos.x = cX + lx;
    if (!Number.isFinite(pos.z)) pos.z = cZ + lz;
    return hit;
  }

  /* ===== ANIMATION UPDATE (ZERO PER-FRAME ALLOCATIONS) ===== */

  const _dummy = new THREE.Object3D();
  let lastPartX = 0;
  let lastPartY = 0;
  let lastPartZ = 0;
  let hasPartCenter = false;

  function update(dt, t, playerPos, isActiveRealm = false) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;
    islandDetails.visible = isActiveRealm || playerPos?.y > fY - 42;
    // The same grove travels with the landscape as the player steps off the dock.
    if (islandDetails.visible && playerPos) {
      if (isActiveRealm) {
        vegetation.update(playerPos.x - cX, playerPos.z - cZ);
      } else if (nearIslands(playerPos.x, playerPos.z)) {
        vegetation.preload();
        vegetation.update(playerPos.x - skyX, playerPos.z - skyZ);
      }
    }

    // Gentle auto-close when player walks > 24m away from the respective doorway
    if (!isActiveRealm) {
      if (owDoorTarget > 0.5 && playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - owX, playerPos.z - owZ) > AUTO_CLOSE_DIST) {
          owDoorTarget = 0;
        }
      }
      // Quietly close return doorway while player is back in overworld
      if (retDoorTarget > 0.5) retDoorTarget = 0;
    } else {
      if (retDoorTarget > 0.5 && playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - returnX, playerPos.z - returnZ) > AUTO_CLOSE_DIST) {
          retDoorTarget = 0;
        }
      }
      if (owDoorTarget > 0.5) owDoorTarget = 0;
    }

    // Advance both hinged double doors smoothly
    owDoorRaw = stepSingleDoor(owDoorRaw, owDoorTarget, safeDt);
    owDoorT = smootherstep01(owDoorRaw);
    applyDoorVisuals(owDoorBuild, owDoorT);

    retDoorRaw = stepSingleDoor(retDoorRaw, retDoorTarget, safeDt);
    retDoorT = smootherstep01(retDoorRaw);
    applyDoorVisuals(retDoorBuild, retDoorT);

    starlightBridgeMat.uniforms.uTime.value = safeT;
    if (isActiveRealm) {
      // Update Sky World shaders
      skyDomeMat.uniforms.uTime.value = safeT;
      cloudSeaMat.uniforms.uTime.value = safeT;
      celestialWaterMat.uniforms.uTime.value = safeT;
      waterfallMat.uniforms.uTime.value = safeT;
      retDoorBuild.mirrorMat.uniforms.uTime.value = safeT;
      retDoorBuild.rayMat.uniforms.uTime.value = safeT;
      retDoorBuild.haloMesh.rotation.z = safeT * 0.55;
      retDoorBuild.haloMesh.rotation.y = Math.sin(safeT * 0.7) * 0.25;

      // Center the Celestial Sky Dome on the player.
      const targetLx = playerPos && Number.isFinite(playerPos.x) ? playerPos.x - cX : 0;
      const targetLy = playerPos && Number.isFinite(playerPos.y) ? playerPos.y - fY : 4.0;
      const targetLz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z - cZ : 32.0;
      skyDomeMesh.position.set(targetLx, 0, targetLz);

      // 3 Colossal Counter-Rotating Golden Astrolabe Rings overhead at Northern Citadel
      astrolabeRing1Mesh.rotation.set(0.42 + Math.sin(safeT * 0.18) * 0.16, safeT * 0.24, safeT * 0.12);
      astrolabeRing2Mesh.rotation.set(-0.55, -safeT * 0.34, 0.32 + Math.cos(safeT * 0.22) * 0.14);
      astrolabeRing3Mesh.rotation.set(safeT * 0.42, 0.48, -safeT * 0.28);

      // Levitating Citadel & West Crystal Hearts + North Sun Halo + NW Celestial Wind-Sails
      citadelCoreMesh.rotation.y = safeT * 0.52;
      citadelCoreMesh.position.y = citY + 14.5 + Math.sin(safeT * 1.45) * 1.05;
      westHeartMesh.rotation.y = -safeT * 0.65;
      westHeartMesh.position.y = westY + 12.5 + Math.sin(safeT * 1.6 + 0.8) * 0.95;
      northSunHaloMesh.rotation.z = safeT * 0.45;
      northSunHaloMesh.rotation.y = safeT * 0.28;
      nwWindSailsMesh.rotation.z = safeT * 0.48;

      // Gentle bobbing on 24 Distant Floating Sky-Islets
      for (let i = 0; i < distantIsletCount; i++) {
        const d = isletData[i];
        _dummy.position.set(d.x, d.y + Math.sin(safeT * 0.55 + d.phase) * 1.6, d.z);
        _dummy.rotation.set(0, d.ry + safeT * 0.03, 0);
        _dummy.scale.set(d.sc, d.sc, d.sc);
        _dummy.updateMatrix();
        distantIsletsIM.setMatrixAt(i, _dummy.matrix);
      }
      distantIsletsIM.instanceMatrix.needsUpdate = true;

      // Gentle breathing drift on 96 Volumetric Cloud Puffs (strictly below bridges & island rims!)
      for (let i = 0; i < cloudPuffCount; i++) {
        const cp = cloudPuffData[i];
        _dummy.position.set(
          cp.x + Math.sin(safeT * 0.14 + cp.phase) * 4.5,
          cp.y + Math.cos(safeT * 0.26 + cp.phase) * 0.85,
          cp.z + Math.cos(safeT * 0.12 + cp.phase) * 3.8
        );
        _dummy.rotation.set(0, cp.ry, 0);
        _dummy.scale.set(cp.sc, cp.sc * 0.64, cp.sc);
        _dummy.updateMatrix();
        cloudPuffsIM.setMatrixAt(i, _dummy.matrix);
      }
      cloudPuffsIM.instanceMatrix.needsUpdate = true;

      // Gently floating warm Star-Lanterns
      for (let i = 0; i < lanternCount; i++) {
        const la = lanternAnchors[i];
        const bob = Math.sin(safeT * 1.55 + la.ph) * 0.38;
        _dummy.position.set(la.x, la.y + bob, la.z);
        _dummy.rotation.set(0, safeT * 0.45 + la.ph, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lanternPostsIM.setMatrixAt(i, _dummy.matrix);
        lanternCoresIM.setMatrixAt(i, _dummy.matrix);
      }
      lanternPostsIM.instanceMatrix.needsUpdate = true;
      lanternCoresIM.instanceMatrix.needsUpdate = true;

      // 2,000 Live 3D Player-Centered Floating Star-Petals & Golden Sky-Motes
      const dpx = hasPartCenter ? clamp(targetLx - lastPartX, -partHalfSpan, partHalfSpan) : 0;
      const dpy = hasPartCenter ? clamp(targetLy - lastPartY, -partHeightSpan * 0.5, partHeightSpan * 0.5) : 0;
      const dpz = hasPartCenter ? clamp(targetLz - lastPartZ, -partHalfSpan, partHalfSpan) : 0;
      lastPartX = targetLx;
      lastPartY = targetLy;
      lastPartZ = targetLz;
      hasPartCenter = true;
      starParticlesPoints.position.set(targetLx, targetLy - 6.0, targetLz);

      const pAttr = starPartGeo.attributes.position;
      const arr = pAttr.array;
      const spanXZ = partHalfSpan * 2.0;
      const breezeX = Math.sin(safeT * 0.30) * 1.15 + 0.55;
      const breezeZ = Math.cos(safeT * 0.25) * 0.95 - 0.30;
      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const ph = partPhase[i];
        const sp = partSpeed[i];
        let x = arr[i3] - dpx + (breezeX * sp + Math.sin(safeT * 1.2 + ph) * 0.65) * safeDt;
        let y = arr[i3 + 1] - dpy + (0.42 * sp + Math.sin(safeT * 1.6 + ph) * 0.32) * safeDt;
        let z = arr[i3 + 2] - dpz + (breezeZ * sp + Math.cos(safeT * 1.1 + ph) * 0.55) * safeDt;

        if (y > partHeightSpan) y -= partHeightSpan;
        else if (y < 0) y += partHeightSpan;
        if (x > partHalfSpan) x -= spanXZ;
        else if (x < -partHalfSpan) x += spanXZ;
        if (z > partHalfSpan) z -= spanXZ;
        else if (z < -partHalfSpan) z += spanXZ;

        arr[i3] = x;
        arr[i3 + 1] = y;
        arr[i3 + 2] = z;
      }
      pAttr.needsUpdate = true;
      if (houseSys) houseSys.update(safeDt, safeT, playerPos);
    } else {
      // Distance-cull heavy overworld particle animations when player is far away (> 280m)
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - owX, playerPos.z - owZ) > 280) return;
      }

      owDoorBuild.mirrorMat.uniforms.uTime.value = safeT;
      owDoorBuild.rayMat.uniforms.uTime.value = safeT;
      owBeaconMat.uniforms.uTime.value = safeT;

      owDoorBuild.haloMesh.rotation.z = safeT * 0.52;
      owDoorBuild.haloMesh.rotation.y = Math.sin(safeT * 0.65) * 0.22;

      // Floating glowing star-crystals on the 6 flanking plinths & wing scrolls
      const anchors = owDoorBuild.orbAnchors;
      for (let i = 0; i < anchors.length; i++) {
        const [ox, oy, oz] = anchors[i];
        _dummy.position.set(ox, oy + Math.sin(safeT * 2.1 + i * 1.3) * 0.24, oz);
        _dummy.rotation.set(safeT * 0.6 + i, safeT * 1.15 + i, 0.25);
        const pulse = 0.92 + Math.sin(safeT * 2.6 + i) * 0.10;
        _dummy.scale.set(pulse, pulse * 1.35, pulse);
        _dummy.updateMatrix();
        owOrbIM.setMatrixAt(i, _dummy.matrix);
      }
      owOrbIM.instanceMatrix.needsUpdate = true;

      // Gentle upward drifting golden starlight motes around the overworld doorway
      const mAttr = owMoteGeo.attributes.position;
      const mArr = mAttr.array;
      for (let i = 0; i < owMoteCount; i++) {
        const i3 = i * 3;
        const ph = owMotePhase[i];
        let x = mArr[i3] + Math.sin(safeT * 1.0 + ph) * 0.45 * safeDt;
        let y = mArr[i3 + 1] + (0.55 + (i % 4) * 0.14) * safeDt;
        let z = mArr[i3 + 2] + Math.cos(safeT * 0.9 + ph) * 0.40 * safeDt;
        if (y > 14.5) y = 1.2;
        if (x > 9.5) x = -9.5;
        else if (x < -9.5) x = 9.5;
        if (z > 10.5) z = -6.5;
        else if (z < -6.5) z = 10.5;
        mArr[i3] = x;
        mArr[i3 + 1] = y;
        mArr[i3 + 2] = z;
      }
      mAttr.needsUpdate = true;
    }
  }

  /* ===== STATS & CLEAN DISPOSAL ===== */

  const portalBox = new THREE.Box3().setFromObject(portalGroup);
  const measuredPortalHeight = Number.isFinite(portalBox.max.y - portalBox.min.y)
    ? portalBox.max.y - portalBox.min.y
    : 12.6;
  const measuredPortalWidth = Number.isFinite(portalBox.max.x - portalBox.min.x)
    ? portalBox.max.x - portalBox.min.x
    : 21.0;

  // The same seven islands are visible from below. Only the dome, cloud sea
  // and close-up effects belong exclusively to the sky realm. Translate the
  // landscape and player by the same amount when switching coordinate systems.
  const ascent = createCelestiaAscent({
    THREE, door: overworldPos, groundY,
    dockY: fY + islandSurfaceH(southIsl, 0, southIsl.cz + southIsl.r - 13) + 0.05,
  });
  ascent.group.position.set(-owX, -owY, -owZ);
  portalGroup.add(ascent.group);
  const skyX = ascent.dock.x;
  const skyZ = ascent.dock.z - (southIsl.cz + southIsl.r - 6);
  const landscape = new THREE.Group();
  landscape.name = 'celestia_archipelago';
  const islandDetails = new THREE.Group();
  landscape.add(islandsTopMesh, islandsUnderMesh, underCrystalMesh, islandDetails);
  islandDetails.add(bridgesDeckMesh, bridgesTrimMesh,
    southOverlookMesh, centralArchMarbleMesh, centralArchGoldMesh, eastPagodaMesh, eastPagodaRoofCutMesh, westCrystalsMesh,
    northAmphitheaterMesh, neGrottoMesh, nwTowerMesh, nwTowerUpperCutMesh, celestialTreeTrunksIM, celestialTreeCanopiesIM);
  const vegetation = createForestVegetation({
    THREE, realmGroup, GLTFLoader: ctx.GLTFLoader, randomSource: mulberry32,
    treeLayout: {
      name: 'CelestiaGroves', parent: islandDetails, trees: modelTrees,
      range: CELESTIA_REALM_DEF.atmosphere.fogFar, sunlit: true,
    },
  });

  // The ground fog ends before the island on short view distances. Retain
  // the rock colours at altitude without extending the terrain draw distance.
  const fogScale = { value: 1 };
  for (const mat of [islandTopMat, islandRockMat, crystalGlowMat]) {
    const original = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (shader, renderer) => {
      original.call(mat, shader, renderer);
      shader.uniforms.islandFogScale = fogScale;
      shader.vertexShader = 'uniform float islandFogScale;\n' + shader.vertexShader.replace(
        '#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= islandFogScale;\n#endif');
    };
    mat.customProgramCacheKey = () => key + '_islandFog';
  }
  function enter() {
    vegetation.preload();
    fogScale.value = 1;
    islandDetails.visible = true;
    landscape.position.set(0, 0, 0);
    realmGroup.add(landscape);
  }
  function leave() {
    fogScale.value = 0.33;
    islandDetails.visible = false;
    landscape.position.set(skyX - owX, fY - owY, skyZ - owZ);
    portalGroup.add(landscape);
  }
  leave();

  function islandFloorAt(x, z, feet) {
    if (!(feet >= fY - 4)) return null;
    const lx = x - skyX, lz = z - skyZ;
    // No cloud floor outside. A missed jump over open air is still a fall.
    for (const island of ISLANDS) {
      const dx = lx - island.cx, dz = lz - island.cz;
      if (dx * dx + dz * dz > (island.r - 4) ** 2) continue;
      const y = fY + localWorldFloorH(lx, lz);
      return feet >= y - 0.3 ? y : null;
    }
    return null;
  }
  function skyFloorAt(x, z, feet) {
    return ascent.floorAt(x, z, feet) ?? islandFloorAt(x, z, feet);
  }
  function islandArrival(pos) {
    const y = islandFloorAt(pos.x, pos.z, pos.y);
    if (y == null || Math.abs(pos.y - y) > 0.12 || ascent.supportAt(pos.x, pos.z, pos.y)) return null;
    return { x: cX + pos.x - skyX, z: cZ + pos.z - skyZ };
  }
  function nearIslands(x, z) {
    return (x - skyX) ** 2 + (z - skyZ) ** 2 < (realmRadius + 220) ** 2;
  }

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
      id: CELESTIA_REALM_DEF.id,
      radius: CELESTIA_REALM_DEF.radius,
      worldSpanMeters: CELESTIA_REALM_DEF.radius * 2,
      skyDomeRadius: 1480,
      islandCount: ISLANDS.length,
      bridgeCount: BRIDGES.length,
      distantIsletCount,
      treeCount: treeCount + modelTrees.length,
      modelTreeCount: modelTrees.length,
      treeSpecies: { ...treeSpecies },
      lanternCount,
      particleCount,
      overworldDoorOpen: owDoorT >= DOOR_OPEN_THRESHOLD,
      returnDoorOpen: retDoorT >= DOOR_OPEN_THRESHOLD,
      overworldDoorProgress: Number(owDoorT.toFixed(4)),
      returnDoorProgress: Number(retDoorT.toFixed(4)),
      portalHeight: Number(measuredPortalHeight.toFixed(2)),
      portalWidth: Number(measuredPortalWidth.toFixed(2)),
      portalDrawCalls: pStats.drawCalls,
      realmDrawCalls: rStats.drawCalls,
      drawEstimate: pStats.drawCalls + rStats.drawCalls,
      meshCount: pStats.meshes + rStats.meshes,
      instancedMeshCount: pStats.instanced + rStats.instanced,
      pointsCount: pStats.points + rStats.points,
      colliderCount: colliders.length,
    };
  }

  function dispose() {
    if (houseSys) houseSys.dispose();
    ascent.dispose();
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

  // Run initial tick for both overworld & active sky-world so every InstancedMesh matrix starts crisp & finite!
  update(0.016, 0, spawnPos, true);
  update(0.016, 0, overworldPos, false);

  return {
    def: CELESTIA_REALM_DEF,
    portalGroup,
    realmGroup,
    overworldPos,
    approachPos,
    spawnPos,
    returnPos,
    ascent,
    skyFloorAt,
    islandArrival,
    nearIslands,
    enter,
    leave,
    floorAt,
    overworldFloorAt,
    collide,
    collideOverworld,
    isIndoor: (pos) => (houseSys ? houseSys.isIndoor(pos) : false),
    houseAt: (x, z, y) => (houseSys ? houseSys.houseAt(x, z, y) : null),
    getInteractPrompt: (pos) => (houseSys ? houseSys.getInteractPrompt(pos) : null),
    interact: (pos) => (houseSys ? houseSys.interact(pos) : null),
    constrainCamera: (eye, focus, dt, player) => { if (houseSys) houseSys.constrainCamera(eye, focus, dt, player); },
    getEnterableHouses: () => (houseSys ? houseSys.getHouses() : []),
    update,
    openDoor,
    closeDoor,
    isDoorOpen,
    getDoorState,
    getStats,
    dispose,
  };
}
