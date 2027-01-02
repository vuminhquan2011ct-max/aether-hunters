// Golden Harvest Rice Field World ("Cánh Đồng Lúa Chín Vàng · Mùa Vàng") & Colossal Overworld Harvest Portal
// Owns:
//  - 25.0m-tall Colossal Vietnamese Harvest Village Archway (Cổng Làng Mùa Vàng) at (112, 24)
//  - 1,300m x 1,300m (radius 650m) Explorable Golden Terraced Rice Field World at (-7200, 120, -7200)
//  - Dual-tier sculpted Mù Cang Chải amphitheater stepped rice terraces + sunlit winding irrigation river
//  - 8,500 lush wind-waving golden rice stalk clusters (custom GLSL wave shader)
//  - 3 countryside farming hamlets: 3 turning wooden waterwheels, 4 warm-lit thatched farmhouses (grounded roofs),
//    4 arched wooden footbridges, 24 conical straw haystacks (cây rơm vàng), 360 swaying emerald bamboo culms,
//    16 scarecrows with Nón Lá, 32 misty Tam Cốc limestone karst mountains (75-185m),
//    45 flapping pure-white egrets (cò trắng), 22m matching return portal, 1,480m golden-hour sunset sky dome,
//    1,800 drifting golden pollen/chaff/firefly motes, solid collisions, and clean disposal.
// GLSL Safety: pure multiplication only (strictly zero exponentiation builtins).

import {
  createRealmHouseSystem,
  appendHollowWallBoxParts,
} from './realm_house_kit.js';

export const RICE_REALM_DEF = {
  id: 'rice',
  name: 'Golden Rice Terraces',
  shortName: 'Rice Terraces',
  subtitle: 'Golden Harvest Terraces, Waterwheels & White Egrets',
  portalTitle: 'RICE TERRACES GATE',
  mapLabel: 'RICE',
  overworldX: 112,
  overworldZ: 24,
  overworldFacing: 0,
  centerX: -7200,
  centerZ: -7200,
  floorY: 120.0,
  radius: 650,
  spawnOffset: [0, 38],
  returnOffset: [0, 52],
  color: 0xf6c93b,
  secondary: 0x9be858,
  hexCss: '#f6c93b',
  secCss: '#9be858',
  atmosphere: {
    fogHex: 0xecd098,
    skyTintHex: 0xf7cf86,
    ambientHex: 0xfff0cc,
    fogBlend: 0.48,
    fogNear: 195,
    fogFar: 1100,
    sunColor: 0xffdf9a,
    sunIntensity: 1.72,
    hemiIntensity: 0.96,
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

/* ===== GEOMETRY SANITIZATION & MERGE HELPERS ===== */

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

function fillVertexColor(THREE, geo, hex) {
  const c = new THREE.Color(hex);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function mergeBufferGeometries(THREE, parts, preserveColor = false) {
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
  const colArr = preserveColor ? new Float32Array(totalVerts * 3) : null;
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
  if (opts.colorHex !== undefined) {
    fillVertexColor(THREE, g, opts.colorHex);
  }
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

function makePaddyTerrainTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xc4a25a, 0x8e723a, 22, 22);
  const { canvas, g } = c2d;

  // Warm sunlit golden-ochre terraced soil base (tinted cleanly by terrain vertex colors!)
  g.fillStyle = '#d4bc7c';
  g.fillRect(0, 0, 512, 512);

  const rng = mulberry32(77412);
  // Subtle terraced soil contour ripples & paddy furrow lines
  for (let i = 0; i < 120; i++) {
    const y = rng() * 512;
    const amp = 2 + rng() * 7;
    const phase = rng() * Math.PI * 2;
    g.strokeStyle = i % 3 === 0 ? 'rgba(136, 108, 56, 0.20)' : 'rgba(246, 228, 168, 0.22)';
    g.lineWidth = 2 + rng() * 6;
    g.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const yy = y + Math.sin((x / 512) * Math.PI * 2 + phase) * amp;
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }

  // Organic soil grain, clover flecks, and golden fallen rice straw
  for (let i = 0; i < 900; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.0 + rng() * 3.0;
    const pick = rng();
    if (pick < 0.35) g.fillStyle = 'rgba(116, 94, 48, 0.16)';
    else if (pick < 0.7) g.fillStyle = 'rgba(164, 186, 78, 0.15)';
    else g.fillStyle = 'rgba(248, 214, 110, 0.24)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Fine straw blades scattered across the ground
  g.lineWidth = 1.2;
  for (let i = 0; i < 240; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const a = rng() * Math.PI;
    const len = 4 + rng() * 10;
    g.strokeStyle = rng() > 0.4 ? 'rgba(242, 206, 96, 0.34)' : 'rgba(132, 164, 62, 0.25)';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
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
  if (!c2d) return makeFallbackDataTexture(THREE, 0xf6c93b, 0x3b1f0e);
  const { canvas, g } = c2d;

  // Deep lacquered dark-mahogany wooden plaque gradient
  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#3a1b0c');
  bg.addColorStop(0.5, '#4e2410');
  bg.addColorStop(1, '#2b1207');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);

  // Subtle warm golden harvest glow behind text
  const glow = g.createRadialGradient(256, 80, 16, 256, 80, 235);
  glow.addColorStop(0, 'rgba(246, 201, 59, 0.22)');
  glow.addColorStop(1, 'rgba(246, 201, 59, 0.0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 160);

  // Clean burnished gold double border (strictly around outer frame, zero overlap with text!)
  g.strokeStyle = accentHexCss;
  g.lineWidth = 4.5;
  g.strokeRect(8, 8, 496, 144);
  g.strokeStyle = secHexCss;
  g.lineWidth = 1.6;
  g.strokeRect(16, 16, 480, 128);

  // Subtle corner gold rivets
  const corners = [[24, 24], [488, 24], [24, 136], [488, 136]];
  g.fillStyle = accentHexCss;
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy] = corners[i];
    g.beginPath();
    g.arc(cx, cy, 4.5, 0, Math.PI * 2);
    g.fill();
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';

  g.font = '700 16px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secHexCss;
  g.fillText(header, 256, 37);

  g.font = '800 31px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#1a0a02';
  g.fillText(title, 258, 82);
  g.fillStyle = '#fff5cc';
  g.fillText(title, 256, 80);

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = accentHexCss;
  g.fillText(subline, 256, 124);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeGoldenMoteTexture(THREE) {
  const c2d = makeCanvas2D(64, 64);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xfff4b8, 0xf6b932, 1, 1, true);
  const { canvas, g } = c2d;

  g.clearRect(0, 0, 64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 252, 224, 1.0)');
  grad.addColorStop(0.42, 'rgba(255, 218, 98, 0.88)');
  grad.addColorStop(0.78, 'rgba(232, 178, 52, 0.28)');
  grad.addColorStop(1, 'rgba(232, 178, 52, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY, ZERO EXPONENTIATION) ===== */

function createHarvestVortexMaterial(THREE, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(isReturn ? 0x62e87a : 0xf6c93b) },
      uColB: { value: new THREE.Color(isReturn ? 0xfff1a6 : 0xfff0a8) },
      uColC: { value: new THREE.Color(isReturn ? 0x3ad6b0 : 0x8be454) },
      uCore: { value: new THREE.Color(isReturn ? 0x16381c : 0x3b2206) },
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
        // Graceful rounded-arch village gate silhouette
        float archX = p.x * (1.0 + 0.10 * max(0.0, p.y));
        float r = length(vec2(archX, p.y));
        if (r > 1.0) discard;

        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        // Swirling golden harvest-sun & emerald-breeze currents
        float sw1 = sin(angle * 3.0 - r * 9.5 + uTime * 2.1) * 0.5 + 0.5;
        float sw2 = sin(angle * 5.0 + r * 13.0 - uTime * 2.7) * 0.5 + 0.5;
        float sw3 = cos(angle * 4.0 - r * 6.8 + uTime * 1.5) * 0.5 + 0.5;
        float breezeWave = sin(p.x * 4.6 + sin(p.y * 3.2 - uTime * 1.3) * 1.5 + uTime * 1.2) * 0.5 + 0.5;

        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;
        float breezeSq = breezeWave * breezeWave;

        // Twelve-ray golden harvest sun burst in center
        float rays = cos(angle * 12.0 - uTime * 0.55) * 0.5 + 0.5;
        float raySharp = rays * rays * rays * (1.0 - smoothstep(0.10, 0.82, r));

        float ringPulse = sin(r * 16.0 - uTime * 3.4) * 0.5 + 0.5;
        ringPulse = ringPulse * ringPulse;

        float coreMask = smoothstep(0.06, 0.54, r);
        float innerSun = 1.0 - smoothstep(0.0, 0.44, r);
        float rim = smoothstep(0.60, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.52 + ringPulse * 0.34);
        swirlCol = mix(swirlCol, uColC, breezeSq * 0.38 * coreMask);

        vec3 col = mix(uCore, swirlCol, coreMask * (0.62 + 0.38 * sw1Sq));
        col += uColA * (sw3 * 0.24 + ringPulse * 0.22) * coreMask;
        col += uColB * (rim * 1.18 + innerSun * innerSun * 0.65 + raySharp * 0.42);
        col = min(col, vec3(1.48));

        float alpha = (0.78 + 0.20 * rim + 0.12 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

function createHarvestBeaconMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xffc942) },
      uColB: { value: new THREE.Color(0xfff1a4) },
      uColC: { value: new THREE.Color(0x9be858) },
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
        float yFade = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.24, 1.0, vUv.y));
        float rib1 = sin(vUv.x * 18.8495 + sin(vUv.y * 4.5 - uTime * 1.1) * 1.2 - uTime * 1.4) * 0.5 + 0.5;
        float rib2 = sin(vUv.x * 31.4159 - vUv.y * 7.5 + uTime * 1.8) * 0.5 + 0.5;
        float rib = rib1 * rib1 * 0.65 + rib2 * rib2 * 0.35;
        vec3 col = mix(uColA, uColB, rib * 0.62);
        col = mix(col, uColC, smoothstep(0.42, 0.96, vUv.y) * 0.45);
        col = min(col * (0.48 + 0.58 * rib), vec3(1.32));
        float alpha = yFade * (0.10 + 0.20 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.40));
      }
    `,
  });
}

function createHarvestAuraDiscMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xf6c93b) },
      uColB: { value: new THREE.Color(0xfff0a2) },
      uColC: { value: new THREE.Color(0x9be858) },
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
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = (r > 0.0002) ? atan(p.y, p.x) : 0.0;
        float ring1 = smoothstep(0.68, 0.74, r) * (1.0 - smoothstep(0.74, 0.80, r));
        float ring2 = smoothstep(0.88, 0.93, r) * (1.0 - smoothstep(0.93, 0.98, r));
        float petals = cos(ang * 8.0 - uTime * 0.42) * 0.5 + 0.5;
        float petalGlow = petals * petals * petals * (1.0 - smoothstep(0.12, 0.84, r));
        float pulse = 0.80 + 0.20 * sin(uTime * 1.9 - r * 7.0);
        float soft = 1.0 - smoothstep(0.0, 1.0, r);
        vec3 col = mix(uColA, uColB, ring1 * 0.65 + petalGlow * 0.45);
        col = mix(col, uColC, ring2 * 0.55);
        float alpha = (soft * soft * 0.24 + ring1 * 0.44 + ring2 * 0.34 + petalGlow * 0.24) * pulse;
        gl_FragColor = vec4(min(col, vec3(1.28)), clamp(alpha, 0.0, 0.72));
      }
    `,
  });
}

function createGoldenRiceWindMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.34, 0.42, -0.84).normalize() },
      uSunCol: { value: new THREE.Color(0xffe194) },
      uFogCol: { value: new THREE.Color(0xecd098) },
      uFogNear: { value: 200.0 },
      uFogFar: { value: 1080.0 },
    },
    vertexShader: `
      uniform float uTime;
      attribute vec3 color;
      varying vec3 vColor;
      varying vec3 vNormalW;
      varying float vWave;
      varying float vHeight;
      varying float vFogDepth;

      void main() {
        vColor = color;
        float h = clamp(uv.y, 0.0, 1.0);
        vHeight = h;

        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instPos = vec3(0.0);
        #endif

        // Sweeping golden harvest wind waves across the entire terraced valley
        vec2 wp = instPos.xz + position.xz * 0.35;
        float w1 = sin(wp.x * 0.082 + wp.y * 0.056 - uTime * 2.05);
        float w2 = sin(wp.x * 0.165 - wp.y * 0.125 - uTime * 2.95) * 0.42;
        float gust = 0.52 + 0.48 * sin(wp.x * 0.030 + wp.y * 0.022 - uTime * 0.92);
        float waveCombined = (w1 + w2) * gust;
        vWave = clamp(waveCombined * 0.5 + 0.5, 0.0, 1.0);

        float sway = h * h;
        vec3 p = position;
        float bendAmt = waveCombined * sway * 0.36;
        p.x += bendAmt * 0.84;
        p.z += bendAmt * 0.54;
        p.y -= abs(bendAmt) * 0.22;

        #ifdef USE_INSTANCING
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
          mat3 instMat3 = mat3(instanceMatrix);
          vec3 nW = instMat3 * normal;
        #else
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          vec3 nW = normal;
        #endif

        float nl = length(nW);
        vNormalW = (nl > 0.0001) ? (nW / nl) : vec3(0.0, 1.0, 0.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunCol;
      uniform vec3 uFogCol;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vColor;
      varying vec3 vNormalW;
      varying float vWave;
      varying float vHeight;
      varying float vFogDepth;

      void main() {
        float nl = length(vNormalW);
        vec3 n = (nl > 0.0001) ? (vNormalW / nl) : vec3(0.0, 1.0, 0.0);
        float ndl = dot(n, uSunDir) * 0.5 + 0.5;
        // Soft painterly anime harvest lighting + root AO + sunlit wave shimmer
        float ao = 0.58 + 0.42 * smoothstep(0.0, 0.65, vHeight);
        float sunLit = 0.66 + 0.44 * ndl;
        vec3 col = vColor * ao * sunLit;
        // Golden sunset shimmer cresting along each wind wave
        float sheen = vWave * vWave * smoothstep(0.35, 1.0, vHeight);
        col += uSunCol * sheen * 0.28;
        col = min(col, vec3(1.38));

        float fogT = smoothstep(uFogNear, uFogFar, vFogDepth);
        col = mix(col, uFogCol, fogT * 0.68);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createBambooSwayMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.34, 0.42, -0.84).normalize() },
      uFogCol: { value: new THREE.Color(0xecd098) },
      uFogNear: { value: 200.0 },
      uFogFar: { value: 1080.0 },
    },
    vertexShader: `
      uniform float uTime;
      attribute vec3 color;
      varying vec3 vColor;
      varying vec3 vNormalW;
      varying float vFogDepth;

      void main() {
        vColor = color;
        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instPos = vec3(0.0);
        #endif

        float hNorm = clamp(position.y / 11.5, 0.0, 1.0);
        float sway = hNorm * hNorm;
        float ph = instPos.x * 0.19 + instPos.z * 0.14;
        float bendX = sin(uTime * 1.45 + ph) * 0.68 + sin(uTime * 2.6 + ph * 1.7) * 0.18;
        float bendZ = cos(uTime * 1.22 + ph * 1.3) * 0.46;

        vec3 p = position;
        p.x += bendX * sway;
        p.z += bendZ * sway;

        #ifdef USE_INSTANCING
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
          vec3 nW = mat3(instanceMatrix) * normal;
        #else
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          vec3 nW = normal;
        #endif

        float nl = length(nW);
        vNormalW = (nl > 0.0001) ? (nW / nl) : vec3(0.0, 1.0, 0.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uFogCol;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vColor;
      varying vec3 vNormalW;
      varying float vFogDepth;

      void main() {
        float nl = length(vNormalW);
        vec3 n = (nl > 0.0001) ? (vNormalW / nl) : vec3(0.0, 1.0, 0.0);
        float ndl = dot(n, uSunDir) * 0.5 + 0.5;
        vec3 col = vColor * (0.58 + 0.52 * ndl);
        col += vec3(0.12, 0.11, 0.03) * ndl * ndl;
        float fogT = smoothstep(uFogNear, uFogFar, vFogDepth);
        col = mix(col, uFogCol, fogT * 0.62);
        gl_FragColor = vec4(min(col, vec3(1.3)), 1.0);
      }
    `,
  });
}

function createSunsetMirrorWaterMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallowCol: { value: new THREE.Color(0x5da496) },
      uSkyReflCol: { value: new THREE.Color(0xf8b96a) },
      uSunCol: { value: new THREE.Color(0xfff1b0) },
      uFogCol: { value: new THREE.Color(0xecd098) },
      uFogNear: { value: 200.0 },
      uFogFar: { value: 1080.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowCol;
      uniform vec3 uSkyReflCol;
      uniform vec3 uSunCol;
      uniform vec3 uFogCol;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vec2 wp = vWorldPos.xz;
        float r1 = sin(wp.x * 0.55 + wp.y * 0.35 - uTime * 2.2) * 0.5 + 0.5;
        float r2 = sin(wp.x * 0.92 - wp.y * 0.78 + uTime * 1.7) * 0.5 + 0.5;
        float ripple = r1 * 0.55 + r2 * 0.45;

        // Shimmering sunset sky reflection + golden sun-glint sparkles (pure multiplication)
        float glintBase = clamp(r1 * r2 * 1.15, 0.0, 1.0);
        float g2 = glintBase * glintBase;
        float g4 = g2 * g2;
        float g8 = g4 * g4;

        vec3 col = mix(uShallowCol, uSkyReflCol, 0.56 + 0.30 * ripple);
        col += uSunCol * g8 * 0.95;

        float fogT = smoothstep(uFogNear, uFogFar, vFogDepth);
        col = mix(col, uFogCol, fogT * 0.62);

        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x))
                       * smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
        float alpha = (0.72 + 0.16 * ripple) * max(0.35, edgeFade);
        gl_FragColor = vec4(min(col, vec3(1.42)), clamp(alpha, 0.0, 0.90));
      }
    `,
  });
}

function createEgretFlapMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.34, 0.42, -0.84).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      attribute vec3 color;
      attribute float aPhase;
      varying vec3 vColor;
      varying vec3 vNormalW;

      void main() {
        vColor = color;
        vec3 p = position;
        float wingSpan = max(0.0, abs(p.x) - 0.14);
        if (wingSpan > 0.0) {
          float flap = sin(uTime * 5.6 + aPhase);
          float tipCurve = wingSpan * wingSpan * 0.32;
          p.y += flap * wingSpan * 0.56 + sin(uTime * 5.6 + aPhase - 0.65) * tipCurve;
        }

        #ifdef USE_INSTANCING
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
          vec3 nW = mat3(instanceMatrix) * normal;
        #else
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          vec3 nW = normal;
        #endif

        float nl = length(nW);
        vNormalW = (nl > 0.0001) ? (nW / nl) : vec3(0.0, 1.0, 0.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      varying vec3 vColor;
      varying vec3 vNormalW;
      void main() {
        float nl = length(vNormalW);
        vec3 n = (nl > 0.0001) ? (vNormalW / nl) : vec3(0.0, 1.0, 0.0);
        float ndl = dot(n, uSunDir) * 0.5 + 0.5;
        vec3 col = vColor * (0.78 + 0.34 * ndl);
        // Warm golden sunset rim kiss on pure white feathers
        col += vec3(0.14, 0.09, 0.02) * ndl;
        gl_FragColor = vec4(min(col, vec3(1.25)), 1.0);
      }
    `,
  });
}

function createGoldenSunsetSkyMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenithCol: { value: new THREE.Color(0x23526e) },
      uMidCol: { value: new THREE.Color(0xc98b78) },
      uHorizonCol: { value: new THREE.Color(0xffbd66) },
      uLowerCol: { value: new THREE.Color(0xe69f54) },
      uSunCol: { value: new THREE.Color(0xfff5c4) },
      uSunDir: { value: new THREE.Vector3(-0.28, 0.24, -0.93).normalize() },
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
      uniform vec3 uLowerCol;
      uniform vec3 uSunCol;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        // Radiant Studio Ghibli Golden Harvest Sunset Dome
        float lowT = smoothstep(-0.30, 0.04, h);
        float midT = smoothstep(0.02, 0.34, h);
        float topT = smoothstep(0.24, 0.84, h);

        vec3 col = mix(uLowerCol * 0.72, uHorizonCol, lowT);
        col = mix(col, uMidCol, midT);
        col = mix(col, uZenithCol, topT);

        // Warm glowing golden-apricot horizon band
        float hBand = 1.0 - smoothstep(0.0, 0.26, abs(h - 0.04));
        col += vec3(0.26, 0.14, 0.04) * hBand * hBand;

        // Luminous Golden Harvest Sun & warm sunset halo (pure multiplication!)
        float sunDot = max(0.0, dot(d, uSunDir));
        float s2 = sunDot * sunDot;
        float s4 = s2 * s2;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float sunDisc = smoothstep(0.9965, 0.9988, sunDot);
        col += vec3(0.55, 0.28, 0.08) * s4 * 0.55;
        col += vec3(0.95, 0.68, 0.28) * s16 * 0.85;
        col += uSunCol * sunDisc * 1.35;

        // Painterly golden-edged sunset clouds drifting softly across the sky
        if (h > 0.03) {
          vec2 skyP = d.xz / (h + 0.24);
          float drift = uTime * 0.018;
          float c1 = sin(skyP.x * 1.15 + drift) * cos(skyP.y * 0.85 - drift * 0.6);
          float c2 = sin(skyP.x * 2.45 - skyP.y * 1.75 + drift * 1.4) * 0.5;
          float c3 = cos(skyP.x * 4.10 + skyP.y * 2.90 - drift * 0.9) * 0.25;
          float cloudVal = (c1 + c2 + c3) * 0.5 + 0.5;
          float cloudMask = smoothstep(0.54, 0.84, cloudVal) * smoothstep(0.04, 0.20, h) * (1.0 - smoothstep(0.62, 0.92, h));
          vec3 cloudTint = mix(vec3(0.96, 0.72, 0.52), vec3(1.0, 0.90, 0.68), s2 * 0.65 + 0.35);
          col = mix(col, cloudTint, cloudMask * 0.58);
        }

        col = min(col, vec3(1.52));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/* ===== ANALYTICAL TERRACED RICE FIELD TERRAIN, RIVER, BRIDGES & HAMLETS ===== */

const STREAM_WATER_Y = -0.05;
const BRIDGE_HALF_W = 2.05;

function streamCenterZ(lx) {
  const s = clamp(lx * 0.046, -1.55, 1.55);
  let z = 4.0 - 11.2 * Math.sin(s) - 2.4 * smoothstep(6.0, 28.0, lx);
  // Sweep smoothly northwest past the Western Riverside Village (-230, -180)
  const wT = smoothstep(-40.0, -280.0, lx);
  const wExt = smoothstep(-280.0, -680.0, lx);
  z += (-188.0 * wT - 65.0 * wExt) + Math.sin(lx * 0.012 + 0.4) * 34.0 * smoothstep(-42.0, -140.0, lx);
  // Sweep smoothly east-southeast across the broad sunlit eastern paddies
  const eT = smoothstep(42.0, 320.0, lx);
  const eExt = smoothstep(320.0, 680.0, lx);
  z += (56.0 * eT + 42.0 * eExt) + Math.sin(lx * 0.011 - 0.5) * 44.0 * smoothstep(44.0, 145.0, lx);
  return z;
}

function streamSlopeZ(lx) {
  return (streamCenterZ(lx + 1.0) - streamCenterZ(lx - 1.0)) * 0.5;
}

const BRIDGE_DEFS = [
  // 1. Original Hero Central Footbridge (preserved exactly at x = 0, z = -3..11)
  { x: 0.0, zMin: -3.0, zMax: 11.0, halfW: BRIDGE_HALF_W, deckBaseY: 0.62, archH: 1.48 },
  // 2. Western Riverside Village Footbridge
  {
    x: -214.0,
    zMin: streamCenterZ(-214.0) - 7.8,
    zMax: streamCenterZ(-214.0) + 7.8,
    halfW: BRIDGE_HALF_W,
    deckBaseY: 0.62,
    archH: 1.52,
  },
  // 3. Eastern Harvest Crossing Footbridge
  {
    x: 172.0,
    zMin: streamCenterZ(172.0) - 7.8,
    zMax: streamCenterZ(172.0) + 7.8,
    halfW: BRIDGE_HALF_W,
    deckBaseY: 0.62,
    archH: 1.52,
  },
  // 4. Mid-West Country Dike Footbridge
  {
    x: -112.0,
    zMin: streamCenterZ(-112.0) - 7.8,
    zMax: streamCenterZ(-112.0) + 7.8,
    halfW: BRIDGE_HALF_W,
    deckBaseY: 0.62,
    archH: 1.52,
  },
];

// Northern Terrace Hamlet elevated highland spring reservoir pool beneath Waterwheel #3
// Matched to natural amphitheater terrace bench elevation (~35-37m) so Hamlet #3 sits proudly atop the terrace!
const NORTH_HAMLET_X = 216.0;
const NORTH_HAMLET_Z = -306.0;
const NORTH_HAMLET_Y = 36.5;
const NORTH_POOL_X = 204.0;
const NORTH_POOL_Z = -294.0;
const NORTH_POOL_WATER_Y = NORTH_HAMLET_Y - 0.10;

// Four Warm-Lit Thatched Farmhouses across 3 Countryside Hamlets
const FARMHOUSE_DEFS = [
  // Hamlet 1 (Original East Waterwheel Mill Farmhouse — preserved at +34, -18!)
  { x: 34.0, z: -18.0, ry: 0.0, scale: 1.0, yardR: 13.0, yardY: 1.68 },
  // Hamlet 2 (Western Riverside Village — twin cozy thatched homes facing the sunlit river!)
  { x: -230.0, z: -198.0, ry: 0.16, scale: 1.02, yardR: 16.5, yardY: 2.15 },
  { x: -198.0, z: -196.0, ry: -0.34, scale: 0.92, yardR: 15.5, yardY: 2.15 },
  // Hamlet 3 (Northern Terrace Hamlet — scenic highland farmstead overlooking the 1.3km golden valley!)
  { x: 220.0, z: -310.0, ry: -0.28, scale: 1.04, yardR: 16.0, yardY: NORTH_HAMLET_Y },
];

function footpathCenterX(lz) {
  if (lz >= -6.0) return 0.0;
  return Math.sin((-6.0 - lz) * 0.042) * 11.5;
}

function bridgeDeckLocalH(lx, lz) {
  let best = null;
  for (let i = 0; i < BRIDGE_DEFS.length; i++) {
    const b = BRIDGE_DEFS[i];
    if (Math.abs(lx - b.x) > b.halfW) continue;
    if (lz < b.zMin || lz > b.zMax) continue;
    const u = (lz - b.zMin) / (b.zMax - b.zMin);
    const arch = Math.sin(u * Math.PI);
    const h = b.deckBaseY + arch * b.archH;
    if (best === null || h > best) best = h;
  }
  return best;
}

// Meandering outer country dike trails (smoothly connecting all 3 hamlets & panoramic valley loop)
function outerTrailDist(lx, lz) {
  let bestD = 9999.0;

  // 1. Western Village Country Dike Trail: x from -12 to -390 following south/north of river through bridges -112 & -214
  if (lx >= -395 && lx <= 4) {
    const t = clamp((-lx) / 230.0, 0, 1);
    const trailZ =
      lx > -112
        ? lerp(-22.0, streamCenterZ(-112.0) + 12.0, smoothstep(0.0, -112.0, lx))
        : lx > -214
        ? lerp(streamCenterZ(-112.0) + 12.0, streamCenterZ(-214.0) + 12.0, smoothstep(-112.0, -214.0, lx))
        : lerp(streamCenterZ(-214.0) - 18.0, -215.0 + Math.sin(lx * 0.025) * 18.0, smoothstep(-214.0, -390.0, lx));
    const d = Math.abs(lz - trailZ);
    if (d < bestD) bestD = d;
    // Short N-S approaches to Bridge 4 (-112) and Bridge 2 (-214)
    if (Math.abs(lx - (-112.0)) < 10.0) {
      const bz = streamCenterZ(-112.0);
      if (lz >= bz - 16.0 && lz <= bz + 16.0) {
        bestD = Math.min(bestD, Math.abs(lx - (-112.0)));
      }
    }
    if (Math.abs(lx - (-214.0)) < 10.0) {
      const bz = streamCenterZ(-214.0);
      if (lz >= -196.0 && lz <= bz + 18.0) {
        bestD = Math.min(bestD, Math.abs(lx - (-214.0)));
      }
    }
    void t;
  }

  // 2. Northern Terrace Dike Trail: curving from East Farmhouse (+34, -18) northeast to Northern Terrace Hamlet (+220, -310)
  if (lz >= -430 && lz <= -14 && lx >= 20 && lx <= 265) {
    const u = clamp((-18.0 - lz) / 292.0, 0, 1);
    const trailX = lerp(34.0, 220.0, smoothstep(0, 1, u)) + Math.sin(u * Math.PI) * 28.0;
    const d = Math.abs(lx - trailX);
    if (d < bestD) bestD = d;
  }

  // 3. Eastern Harvest Crossing Trail: from (+34, -18) southeast across Bridge 3 (x = +172) into eastern paddies
  if (lx >= 30 && lx <= 410 && lz >= -30 && lz <= 220) {
    const u = clamp((lx - 34.0) / 340.0, 0, 1);
    const b3z = streamCenterZ(172.0);
    const trailZ =
      lx < 172.0
        ? lerp(-18.0, b3z - 11.0, smoothstep(34.0, 172.0, lx))
        : lerp(b3z + 11.0, 155.0 + Math.sin(u * 6.0) * 18.0, smoothstep(172.0, 390.0, lx));
    const d = Math.abs(lz - trailZ);
    if (d < bestD) bestD = d;
    if (Math.abs(lx - 172.0) < 10.0 && lz >= b3z - 16.0 && lz <= b3z + 16.0) {
      bestD = Math.min(bestD, Math.abs(lx - 172.0));
    }
  }

  // 4. Grand Panoramic Harvest Amphitheater Ring Dike around r ~ 405m
  const r = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);
  const ringR = 408.0 + Math.sin(ang * 3.0 + 0.5) * 24.0 + Math.cos(ang * 2.0 - 0.7) * 18.0;
  const ringD = Math.abs(r - ringR);
  if (ringD < bestD) bestD = ringD;

  return bestD;
}

function isOnFootpath(lx, lz, pad = 0.0) {
  // Main north-south golden country footpath (inner hero path)
  if (lz >= -66 && lz <= 60) {
    const px = footpathCenterX(lz);
    if (Math.abs(lx - px) <= 2.65 + pad) return true;
  }
  // East spur path curving to the farmhouse courtyard at (+34, -18)
  if (lx >= 0 && lx <= 36) {
    const spurZ = lerp(-12.0, -18.0, clamp(lx / 34.0, 0, 1)) - Math.sin((lx / 34.0) * Math.PI) * 3.0;
    if (Math.abs(lz - spurZ) <= 2.35 + pad) return true;
  }
  // Outer meandering country dike trails
  if (outerTrailDist(lx, lz) <= 3.15 + pad) return true;
  return false;
}

function localTerrainH(lx, lz) {
  const r = Math.hypot(lx, lz);
  const vdx = lx * 0.88;
  const vdz = (lz - 12.0) * 0.96;
  const rValley = Math.hypot(vdx, vdz);
  const ang = Math.atan2(vdz, vdx);

  // Sweeping Mù Cang Chải curved amphitheater contour warp
  const contourWarp =
    7.2 * Math.sin(ang * 2.0 + 0.55) +
    4.6 * Math.cos(ang * 3.0 - 0.65) +
    2.4 * Math.sin(lx * 0.030 - lz * 0.026) +
    14.0 * Math.sin(lx * 0.0085 + lz * 0.0072) * smoothstep(130.0, 260.0, r);
  const s = rValley + contourWarp;

  // River valley carving so the winding irrigation river flows naturally across the whole 1.3km valley
  const sz = streamCenterZ(lx);
  const slopeZ = streamSlopeZ(lx);
  const invLen = 1.0 / Math.hypot(1.0, slopeZ);
  const streamDistPerp = Math.abs(lz - sz) * invLen;
  const riverValleyOpen = smoothstep(12.0, 86.0, streamDistPerp);

  // Multi-valley sweeping Mù Cang Chải stepped rice terraces climbing smoothly from +0m to +64m!
  const northBias = smoothstep(24.0, -180.0, lz) * 4.5 + smoothstep(-80.0, -480.0, lz) * 8.5;
  const innerRise = smoothstep(46.0, 165.0, s) * (13.8 + smoothstep(24.0, -75.0, lz) * 3.2);
  const midBowlUndul =
    smoothstep(138.0, 395.0, s) *
    (16.5 + 5.8 * Math.sin(ang * 2.0 - 0.85) + 4.4 * Math.cos(ang * 3.0 + 0.45) + northBias * 0.55);
  const outerAmphitheater =
    smoothstep(355.0, 735.0, r + contourWarp * 0.65) * (27.5 + northBias * 0.65);

  const rawRise = (innerRise + midBowlUndul + outerAmphitheater) * riverValleyOpen;

  // Crisp stepped golden rice terrace contour benches (bậc thang Mù Cang Chải)
  const stepH = lerp(1.65, 2.25, smoothstep(130.0, 320.0, r));
  const stepIdx = Math.floor(rawRise / stepH);
  const stepFrac = rawRise / stepH - stepIdx;
  const terraceRise = (stepIdx + smoothstep(0.75, 0.96, stepFrac)) * stepH;

  // Gentle valley-floor & basin paddies divided by raised earthen paddy dikes (bờ ruộng)
  const valleyMask = 1.0 - smoothstep(44.0, 72.0, s);
  const outerBasinMask = (1.0 - smoothstep(14.0, 44.0, rawRise)) * 0.55;
  const dikeMask = Math.max(valleyMask, outerBasinMask);
  const leveeX = smoothstep(0.92, 0.99, Math.abs(Math.sin(lx * 0.145)));
  const leveeZ = smoothstep(0.92, 0.99, Math.abs(Math.sin(lz * 0.145)));
  const leveeBump = Math.max(leveeX, leveeZ) * 0.24 * dikeMask;

  let h = 0.48 + terraceRise + leveeBump;

  // Winding Sunlit Irrigation River channel across the entire 1.3km harvest valley
  const streamExtent = 1.0 - smoothstep(660.0, 735.0, Math.abs(lx));
  const streamFactor = (1.0 - smoothstep(2.9, 6.4, streamDistPerp)) * streamExtent;
  h = lerp(h, -0.88, streamFactor * 0.96);

  // Smooth bridge abutments at BOTH ends of ALL 4 arched wooden footbridges!
  let abutMask = 0.0;
  for (let i = 0; i < BRIDGE_DEFS.length; i++) {
    const b = BRIDGE_DEFS[i];
    const dN = Math.hypot(lx - b.x, lz - (b.zMin - 1.0));
    const dS = Math.hypot(lx - b.x, lz - (b.zMax + 1.0));
    const mN = 1.0 - smoothstep(2.0, 6.2, dN);
    const mS = 1.0 - smoothstep(2.0, 6.2, dS);
    if (mN > abutMask) abutMask = mN;
    if (mS > abutMask) abutMask = mS;
  }
  if (abutMask > 0.001) {
    h = lerp(h, 0.65, abutMask * 0.92);
  }

  // Smooth walkable raised inner country footpath (Return Portal 0,52 -> Spawn 0,38 -> Bridge -> Terraces)
  if (lz >= -68.0 && lz <= 62.0) {
    const px = footpathCenterX(lz);
    const pW = 1.0 - smoothstep(2.1, 4.6, Math.abs(lx - px));
    const pZ = smoothstep(-68.0, -60.0, lz) * (1.0 - smoothstep(55.0, 62.0, lz));
    const skipStream = smoothstep(3.2, 5.8, streamDistPerp);
    const pMask = pW * pZ * skipStream;
    let targetPathH = h;
    if (lz >= 10.0) {
      const t = clamp((lz - 11.0) / 41.0, 0, 1);
      targetPathH = lerp(0.65, 1.45, smoothstep(0, 1, t));
    } else if (lz <= -3.0) {
      targetPathH = Math.max(0.72, h + 0.16);
    }
    h = lerp(h, targetPathH, pMask * 0.88);
  }

  // East spur footpath to Farmhouse #1 Courtyard (+34, -18)
  if (lx >= 0.0 && lx <= 36.0) {
    const spurZ = lerp(-12.0, -18.0, clamp(lx / 34.0, 0, 1)) - Math.sin((lx / 34.0) * Math.PI) * 3.0;
    const spW = 1.0 - smoothstep(1.9, 4.2, Math.abs(lz - spurZ));
    const spX = smoothstep(0.0, 4.0, lx) * (1.0 - smoothstep(30.0, 36.0, lx));
    const skipStr = smoothstep(3.0, 5.6, streamDistPerp);
    const spTarget = lerp(0.78, 1.68, smoothstep(0.0, 34.0, lx));
    h = lerp(h, spTarget, spW * spX * skipStr * 0.86);
  }

  // Gently lift outer country dike footpaths slightly above adjacent paddy water
  const oTrailD = outerTrailDist(lx, lz);
  if (oTrailD < 5.2 && streamDistPerp > 6.2) {
    const dikeLift = (1.0 - smoothstep(2.4, 5.2, oTrailD)) * smoothstep(6.2, 10.5, streamDistPerp);
    h += dikeLift * 0.34;
  }

  // Level Flagstone Plaza around Return Portal (0, 52)
  const retDist = Math.hypot(lx, lz - 52.0);
  if (retDist < 16.0) {
    const retMask = 1.0 - smoothstep(8.2, 15.5, retDist);
    h = lerp(h, 1.45, retMask);
  }

  // Level Harvest Courtyards for Farmhouses #1-#3
  for (let i = 0; i < 3; i++) {
    const fh = FARMHOUSE_DEFS[i];
    const fd = Math.hypot(lx - fh.x, lz - fh.z);
    if (fd < fh.yardR + 11.0) {
      const fm = 1.0 - smoothstep(fh.yardR * 0.72, fh.yardR + 10.0, fd);
      h = lerp(h, fh.yardY, fm);
    }
  }

  // Wide Sunlit Highland Terrace Plateau for Northern Terrace Hamlet #3 (Farmhouse #4, Waterwheel #3, pool & haystacks!)
  // Flat 38m terrace bench smoothly blended out to 66m so 144x144 outer terrain grid represents it cleanly with ZERO sinkhole!
  const nhDist = Math.hypot(lx - NORTH_HAMLET_X, lz - NORTH_HAMLET_Z);
  if (nhDist < 68.0) {
    const plateauMask = 1.0 - smoothstep(38.0, 66.0, nhDist);
    h = lerp(h, NORTH_HAMLET_Y, plateauMask);
  }

  // Shallow Highland Spring Reservoir Basin beneath Northern Terrace Waterwheel #3 (+204, -294)
  const npDist = Math.hypot(lx - NORTH_POOL_X, lz - NORTH_POOL_Z);
  if (npDist < 15.5) {
    const basinBed = 1.0 - smoothstep(7.5, 14.5, npDist);
    h = lerp(h, NORTH_POOL_WATER_Y - 0.85, basinBed);
  }

  return Number.isFinite(h) ? h : 0.6;
}

/* ===== SCULPTED GEOMETRY BUILDERS ===== */

function buildCurvedRoofTierParts(THREE, list, opts) {
  // Traditional concave-curved East-Asian / Vietnamese terracotta pavilion roof with upturned corner eaves
  const {
    width,
    depth,
    baseY,
    peakY,
    upturn = 0.72,
    segsX = 14,
    segsZ = 8,
    thickness = 0.28,
  } = opts;

  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  function roofSurfaceY(nx, nz) {
    // nx in [-1, 1], nz in [-1, 1]
    const ax = Math.abs(nx);
    const az = Math.abs(nz);
    // Concave sagging slope from central ridge (az=0) to front/back eaves (az=1)
    const hipBlend = smoothstep(0.62, 1.0, ax);
    const slopeCoord = lerp(az, Math.max(az, (ax - 0.62) / 0.38), hipBlend * 0.65);
    const inv = 1.0 - clamp(slopeCoord, 0, 1);
    const concave = inv * inv; // pure multiplication!
    // Upturned graceful corner eaves (đầu đao)
    const cornerLift = ax * ax * ax * (0.55 + 0.45 * az * az) * upturn;
    return baseY + (peakY - baseY) * concave + cornerLift;
  }

  const pos = [];
  const uvs = [];

  function pushQuad(v0, v1, v2, v3, u0, u1, vA, vB) {
    pos.push(
      v0[0], v0[1], v0[2],
      v1[0], v1[1], v1[2],
      v2[0], v2[1], v2[2],
      v0[0], v0[1], v0[2],
      v2[0], v2[1], v2[2],
      v3[0], v3[1], v3[2]
    );
    uvs.push(u0, vA, u1, vA, u1, vB, u0, vA, u1, vB, u0, vB);
  }

  for (let ix = 0; ix < segsX; ix++) {
    const ux0 = ix / segsX;
    const ux1 = (ix + 1) / segsX;
    const nx0 = ux0 * 2 - 1;
    const nx1 = ux1 * 2 - 1;
    for (let iz = 0; iz < segsZ; iz++) {
      const uz0 = iz / segsZ;
      const uz1 = (iz + 1) / segsZ;
      const nz0 = uz0 * 2 - 1;
      const nz1 = uz1 * 2 - 1;

      const x0 = nx0 * halfW;
      const x1 = nx1 * halfW;
      const z0 = nz0 * halfD;
      const z1 = nz1 * halfD;

      const y00 = roofSurfaceY(nx0, nz0);
      const y10 = roofSurfaceY(nx1, nz0);
      const y11 = roofSurfaceY(nx1, nz1);
      const y01 = roofSurfaceY(nx0, nz1);

      // Top roof tiles surface
      pushQuad([x0, y00, z0], [x0, y01, z1], [x1, y11, z1], [x1, y10, z0], ux0, ux1, uz0, uz1);
      // Underside soffit surface
      pushQuad(
        [x0, y00 - thickness, z0],
        [x1, y10 - thickness, z0],
        [x1, y11 - thickness, z1],
        [x0, y01 - thickness, z1],
        ux0, ux1, uz0, uz1
      );
      // Eave perimeter fascia edges
      if (iz === 0) {
        pushQuad(
          [x0, y00, z0], [x1, y10, z0],
          [x1, y10 - thickness, z0], [x0, y00 - thickness, z0],
          ux0, ux1, 0, 1
        );
      }
      if (iz === segsZ - 1) {
        pushQuad(
          [x1, y11, z1], [x0, y01, z1],
          [x0, y01 - thickness, z1], [x1, y11 - thickness, z1],
          ux0, ux1, 0, 1
        );
      }
      if (ix === 0) {
        pushQuad(
          [x0, y01, z1], [x0, y00, z0],
          [x0, y00 - thickness, z0], [x0, y01 - thickness, z1],
          uz0, uz1, 0, 1
        );
      }
      if (ix === segsX - 1) {
        pushQuad(
          [x1, y10, z0], [x1, y11, z1],
          [x1, y11 - thickness, z1], [x1, y10 - thickness, z0],
          uz0, uz1, 0, 1
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  list.push(geo);
}

function buildGoldenRiceClusterGeometry(THREE) {
  // Rich 3D multi-stalk arching golden rice cluster (~10 stalks per tuft)
  // Vertex colors transition smoothly from lush paddy-green base -> chartreuse stem -> radiant ripe golden grain head!
  const pos = [];
  const uvs = [];
  const col = [];

  const cRoot = new THREE.Color(0x4c8829);
  const cMid = new THREE.Color(0x98cc38);
  const cGold = new THREE.Color(0xefb828);
  const cTip = new THREE.Color(0xffe466);
  const tmpC = new THREE.Color();

  const rng = mulberry32(88321);
  const stalkCount = 10;

  for (let s = 0; s < stalkCount; s++) {
    const baseAng = (s / stalkCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const baseRad = 0.08 + rng() * 0.46;
    const ox = Math.cos(baseAng) * baseRad;
    const oz = Math.sin(baseAng) * baseRad;

    const leanAng = baseAng + (rng() - 0.5) * 0.85;
    const dirX = Math.cos(leanAng);
    const dirZ = Math.sin(leanAng);
    const perpX = -dirZ;
    const perpZ = dirX;

    const totalH = 1.08 + rng() * 0.44;
    const droopReach = 0.36 + rng() * 0.30;
    const widthScale = 0.85 + rng() * 0.35;

    // 4 vertical curve rings (stem -> upper stem -> full heavy grain panicle -> arched golden tip)
    const segs = [
      { t: 0.00, r: 0.00, y: 0.00, w: 0.075 * widthScale },
      { t: 0.38, r: 0.14 * droopReach, y: 0.46 * totalH, w: 0.068 * widthScale },
      { t: 0.72, r: 0.52 * droopReach, y: 0.90 * totalH, w: 0.135 * widthScale },
      { t: 0.90, r: 0.86 * droopReach, y: 1.00 * totalH, w: 0.145 * widthScale },
      { t: 1.00, r: 1.08 * droopReach, y: 0.86 * totalH, w: 0.025 * widthScale },
    ];

    function sampleStalkColor(t, out) {
      if (t < 0.36) {
        out.copy(cRoot).lerp(cMid, t / 0.36);
      } else if (t < 0.72) {
        out.copy(cMid).lerp(cGold, (t - 0.36) / 0.36);
      } else {
        out.copy(cGold).lerp(cTip, (t - 0.72) / 0.28);
      }
      return out;
    }

    // Two crossed ribbon planes per arching stalk so the tuft looks lush & full from every angle
    for (let plane = 0; plane < 2; plane++) {
      const px = plane === 0 ? perpX : dirX * 0.55 + perpX * 0.45;
      const pz = plane === 0 ? perpZ : dirZ * 0.55 + perpZ * 0.45;
      for (let k = 0; k < segs.length - 1; k++) {
        const a = segs[k];
        const b = segs[k + 1];

        const ax = ox + dirX * a.r;
        const az = oz + dirZ * a.r;
        const bx = ox + dirX * b.r;
        const bz = oz + dirZ * b.r;

        const aL = [ax - px * a.w, a.y, az - pz * a.w];
        const aR = [ax + px * a.w, a.y, az + pz * a.w];
        const bL = [bx - px * b.w, b.y, bz - pz * b.w];
        const bR = [bx + px * b.w, b.y, bz + pz * b.w];

        const cA = sampleStalkColor(a.t, tmpC).clone();
        const cB = sampleStalkColor(b.t, tmpC).clone();

        pos.push(
          aL[0], aL[1], aL[2],
          aR[0], aR[1], aR[2],
          bR[0], bR[1], bR[2],
          aL[0], aL[1], aL[2],
          bR[0], bR[1], bR[2],
          bL[0], bL[1], bL[2]
        );
        uvs.push(
          0, a.t, 1, a.t, 1, b.t,
          0, a.t, 1, b.t, 0, b.t
        );
        col.push(
          cA.r, cA.g, cA.b,
          cA.r, cA.g, cA.b,
          cB.r, cB.g, cB.b,
          cA.r, cA.g, cA.b,
          cB.r, cB.g, cB.b,
          cB.r, cB.g, cB.b
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

function buildBambooCulmGeometry(THREE) {
  const parts = [];
  const segCount = 6;
  let y = 0;
  let x = 0;
  for (let i = 0; i < segCount; i++) {
    const h = 1.65 - i * 0.08;
    const rBot = 0.145 * (1 - i * 0.11);
    const rTop = 0.145 * (1 - (i + 1) * 0.11);
    const tilt = 0.03 + i * 0.025;
    const seg = new THREE.CylinderGeometry(rTop, rBot, h, 6);
    pushTransformedPart(THREE, parts, seg, {
      x: x + Math.sin(tilt) * h * 0.5,
      y: y + h * 0.5,
      rz: -tilt,
      colorHex: i % 2 === 0 ? 0x4f9e3a : 0x5fb244,
    });
    seg.dispose();

    // Bamboo node ring
    const ring = new THREE.CylinderGeometry(rTop * 1.18, rTop * 1.18, 0.07, 6);
    pushTransformedPart(THREE, parts, ring, {
      x: x + Math.sin(tilt) * h,
      y: y + h,
      rz: -tilt,
      colorHex: 0x8cc858,
    });
    ring.dispose();

    x += Math.sin(tilt) * h;
    y += h * Math.cos(tilt);
  }

  // Graceful airy emerald bamboo leaf sprays along upper culm
  const leafGeo = new THREE.ConeGeometry(0.42, 1.85, 4);
  for (let b = 0; b < 7; b++) {
    const by = y * (0.58 + (b / 7) * 0.44);
    const bx = x * (0.58 + (b / 7) * 0.44);
    const ang = b * 2.35;
    pushTransformedPart(THREE, parts, leafGeo, {
      x: bx + Math.cos(ang) * 0.65,
      y: by + 0.15,
      z: Math.sin(ang) * 0.65,
      rx: Math.sin(ang) * 0.95,
      ry: ang,
      rz: -Math.cos(ang) * 0.95,
      sx: 0.72,
      sy: 0.95 + (b % 3) * 0.22,
      sz: 0.26,
      colorHex: b % 2 === 0 ? 0x62b846 : 0x88cf54,
    });
  }
  leafGeo.dispose();

  const merged = mergeBufferGeometries(THREE, parts, true);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function buildEgretGeometry(THREE) {
  // Sculpted pure-white Vietnamese Egret / Stork (Cò Trắng) with wide wings for GLSL flap
  const parts = [];

  // Streamlined snowy-white body
  const body = new THREE.SphereGeometry(0.24, 8, 6);
  pushTransformedPart(THREE, parts, body, { sx: 0.78, sy: 0.72, sz: 1.95, colorHex: 0xfdfcf8 });
  body.dispose();

  // Graceful curved neck & small white head
  const neck = new THREE.CylinderGeometry(0.055, 0.085, 0.56, 6);
  pushTransformedPart(THREE, parts, neck, { y: 0.14, z: 0.56, rx: 1.12, colorHex: 0xffffff });
  neck.dispose();

  const head = new THREE.SphereGeometry(0.095, 6, 5);
  pushTransformedPart(THREE, parts, head, { y: 0.24, z: 0.82, sz: 1.25, colorHex: 0xffffff });
  head.dispose();

  // Golden-amber pointed beak
  const beak = new THREE.ConeGeometry(0.036, 0.34, 5);
  pushTransformedPart(THREE, parts, beak, { y: 0.22, z: 1.04, rx: Math.PI * 0.5, colorHex: 0xf2a82e });
  beak.dispose();

  // Trailing slender dark legs
  const leg = new THREE.CylinderGeometry(0.018, 0.015, 0.72, 4);
  for (const side of [-1, 1]) {
    pushTransformedPart(THREE, parts, leg, {
      x: side * 0.06,
      y: -0.05,
      z: -0.68,
      rx: Math.PI * 0.52,
      colorHex: 0x3a3228,
    });
  }
  leg.dispose();

  // Wide articulated snow-white wings (inner + outer feather panels so GLSL wing flap curves smoothly)
  const innerWing = new THREE.BoxGeometry(0.76, 0.032, 0.44);
  const outerWing = new THREE.BoxGeometry(0.72, 0.024, 0.32);
  for (const side of [-1, 1]) {
    pushTransformedPart(THREE, parts, innerWing, {
      x: side * 0.48,
      y: 0.05,
      z: 0.04,
      ry: -side * 0.10,
      colorHex: 0xffffff,
    });
    pushTransformedPart(THREE, parts, outerWing, {
      x: side * 1.16,
      y: 0.06,
      z: -0.08,
      ry: -side * 0.28,
      colorHex: 0xf4f4ec,
    });
  }
  innerWing.dispose();
  outerWing.dispose();

  const merged = mergeBufferGeometries(THREE, parts, true);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

/* ===== MAIN FACTORY ===== */

export function createRiceRealm(ctx = {}) {
  const { THREE, scene, groundY, toon } = ctx;
  if (!THREE) throw new Error('createRiceRealm requires ctx.THREE');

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

  const owX = RICE_REALM_DEF.overworldX;
  const owZ = RICE_REALM_DEF.overworldZ;
  const rawOwY = typeof groundY === 'function' ? groundY(owX, owZ) : 14.07;
  const owY = Number.isFinite(rawOwY) ? rawOwY : 14.07;

  const rawAppY = typeof groundY === 'function' ? groundY(owX, owZ + 19) : owY;
  const appY = Number.isFinite(rawAppY) ? rawAppY : owY;

  const cX = RICE_REALM_DEF.centerX;
  const cZ = RICE_REALM_DEF.centerZ;
  const fY = RICE_REALM_DEF.floorY;
  const realmRadius = RICE_REALM_DEF.radius;

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - owX;
    const lz = z - owZ;
    const d = Math.hypot(lx, lz);
    if (d > 12.2) return null;

    const baseTerrain = typeof groundY === 'function' ? groundY(x, z) : owY;
    const safeBase = Number.isFinite(baseTerrain) ? baseTerrain : owY;

    // Wide south-facing stepped flagstone staircase (lz = 4.0..11.6, |lx| <= 5.4)
    if (lz >= 3.8 && lz <= 11.8 && Math.abs(lx) <= 5.5) {
      const sideBlend = 1.0 - smoothstep(4.4, 5.5, Math.abs(lx));
      const stairT = 1.0 - smoothstep(4.4, 11.4, lz);
      const stairY = lerp(safeBase, owY + 0.85, stairT);
      return lerp(safeBase, stairY, sideBlend);
    }

    // Flat flagstone dais platform (y = owY + 0.85 within r <= 6.6, smooth ramp to 11.4)
    if (d <= 6.6) return owY + 0.85;
    if (d <= 11.6) {
      const t = 1.0 - smoothstep(6.6, 11.6, d);
      return lerp(safeBase, owY + 0.85, t);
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
    let surf = Math.max(STREAM_WATER_Y - 0.12, th);

    // Keep player above highland reservoir bed beneath Waterwheel #3
    if (Math.hypot(lx - NORTH_POOL_X, lz - NORTH_POOL_Z) < 9.0) {
      surf = Math.max(surf, NORTH_POOL_WATER_Y - 0.14);
    }

    const bH = bridgeDeckLocalH(lx, lz);
    if (bH !== null && bH > surf) {
      surf = bH;
    }

    // Smoothly walkable Return Portal flagstone dais & stairs at (0, 52)
    const rlx = lx - RICE_REALM_DEF.returnOffset[0];
    const rlz = RICE_REALM_DEF.returnOffset[1] - lz; // positive toward -Z (stair direction)
    const rDist = Math.hypot(rlx, rlz);
    if (rDist <= 10.8) {
      const daisTopH = localTerrainH(RICE_REALM_DEF.returnOffset[0], RICE_REALM_DEF.returnOffset[1]) + 0.82;
      let portalH = surf;
      if (rlz >= 3.4 && rlz <= 10.4 && Math.abs(rlx) <= 4.9) {
        const sideBlend = 1.0 - smoothstep(4.0, 4.9, Math.abs(rlx));
        const stairT = 1.0 - smoothstep(4.0, 10.0, rlz);
        portalH = lerp(surf, lerp(surf, daisTopH, stairT), sideBlend);
      } else if (rDist <= 5.9) {
        portalH = daisTopH;
      } else if (rDist <= 9.8) {
        portalH = lerp(surf, daisTopH, 1.0 - smoothstep(5.9, 9.8, rDist));
      }
      if (portalH > surf) surf = portalH;
    }

    let worldY = fY + surf;
    if (houseSys) {
      const hy = houseSys.floorAt(x, z, feetY);
      if (hy !== null && hy > worldY) worldY = hy;
    }
    return Number.isFinite(worldY) ? worldY : fY + 0.6;
  }

  const overworldPos = { x: owX, y: owY, z: owZ };
  const approachPos = { x: owX, y: appY, z: owZ + 19, face: Math.PI };
  const spawnX = cX + RICE_REALM_DEF.spawnOffset[0];
  const spawnZ = cZ + RICE_REALM_DEF.spawnOffset[1];
  const spawnPos = { x: spawnX, y: floorAt(spawnX, spawnZ), z: spawnZ, face: Math.PI };
  const returnX = cX + RICE_REALM_DEF.returnOffset[0];
  const returnZ = cZ + RICE_REALM_DEF.returnOffset[1];
  const returnPos = { x: returnX, y: floorAt(returnX, returnZ), z: returnZ };

  /* ===== SHARED TEXTURES & MATERIALS ===== */

  const paddyTex = trackTex(makePaddyTerrainTexture(THREE));
  const moteTex = trackTex(makeGoldenMoteTexture(THREE));

  const warmStoneMat = makeToonOrStd(0xc4b08e, { roughness: 0.86, metalness: 0.04 });
  const darkCedarMat = makeToonOrStd(0x4b2a17, { roughness: 0.78, metalness: 0.05 });
  const weatheredTimberMat = makeToonOrStd(0x6e4729, { roughness: 0.84, metalness: 0.04 });
  const terracottaRoofMat = makeToonOrStd(0xb84828, { roughness: 0.68, metalness: 0.06, side: THREE.DoubleSide });
  const harvestGoldMat = makeStdMat({
    color: 0xf4c438,
    emissive: 0x7c4f0a,
    emissiveIntensity: 0.36,
    roughness: 0.30,
    metalness: 0.55,
  });
  const goldenStrawMat = makeToonOrStd(0xe4ba48, { roughness: 0.88, metalness: 0.02 });
  const thatchRoofMat = makeToonOrStd(0xc99c46, { roughness: 0.90, metalness: 0.02 });
  const cobWallMat = makeToonOrStd(0xeedcb8, { roughness: 0.88, metalness: 0.02 });
  const lanternGlowMat = makeStdMat({
    color: 0xff5a2b,
    emissive: 0xff8c2b,
    emissiveIntensity: 1.35,
    roughness: 0.32,
  });
  const warmHearthMat = makeStdMat({
    color: 0xffe494,
    emissive: 0xffa838,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });
  const scarecrowGarbMat = makeToonOrStd(0x2f5b82, { roughness: 0.84 });
  const nonLaHatMat = makeToonOrStd(0xebd288, { roughness: 0.82, side: THREE.DoubleSide });

  /* ===== HELPER: BUILD COLOSSAL VIETNAMESE HARVEST VILLAGE ARCHWAY (CỔNG LÀNG MÙA VÀNG) ===== */

  function buildHarvestArchway(isReturn) {
    const s = isReturn ? 0.90 : 1.0;
    const stoneParts = [];
    const cedarParts = [];
    const roofParts = [];
    const goldParts = [];

    // 1. Deep Stone Footing (down to y = -4.0) & Wide Stepped Flagstone Dais
    const footing = new THREE.CylinderGeometry(7.9 * s, 9.4 * s, 4.7, 8);
    pushTransformedPart(THREE, stoneParts, footing, { y: -1.65 });
    footing.dispose();

    const daisMid = new THREE.CylinderGeometry(7.3 * s, 7.9 * s, 0.42, 8);
    pushTransformedPart(THREE, stoneParts, daisMid, { y: 0.45 });
    daisMid.dispose();

    const daisTop = new THREE.CylinderGeometry(6.7 * s, 7.1 * s, 0.32, 8);
    pushTransformedPart(THREE, stoneParts, daisTop, { y: 0.72 });
    daisTop.dispose();

    // Wide south-facing 6-step flagstone staircase
    const stepCount = 6;
    for (let i = 0; i < stepCount; i++) {
      const w = (9.4 - i * 0.24) * s;
      const stepD = 1.25 * s;
      const stepY = 0.76 - i * 0.15;
      const stepZ = (4.8 + i * 1.08) * s;
      const stepGeo = new THREE.BoxGeometry(w, 0.44 + (stepCount - i) * 0.12, stepD);
      pushTransformedPart(THREE, stoneParts, stepGeo, { y: stepY - 0.18, z: stepZ });
      stepGeo.dispose();
    }
    // Carved stone stair cheek walls
    for (const side of [-1, 1]) {
      const cheek = new THREE.BoxGeometry(0.88 * s, 1.15 * s, 7.0 * s);
      pushTransformedPart(THREE, stoneParts, cheek, {
        x: side * 4.85 * s,
        y: 0.38 * s,
        z: 7.5 * s,
        rx: 0.12,
      });
      cheek.dispose();
    }

    // 2. Towering Carved Dark-Cedar Main Columns (x = +-6.4*s) & Flanking Tam Quan Wing Columns (x = +-9.5*s)
    const mainX = 6.45 * s;
    const wingX = 9.55 * s;

    for (const side of [-1, 1]) {
      // Heavy carved stone plinths beneath main & wing columns
      const mainPlinth = new THREE.CylinderGeometry(1.42 * s, 1.85 * s, 2.5 * s, 8);
      pushTransformedPart(THREE, stoneParts, mainPlinth, { x: side * mainX, y: 1.95 * s });
      mainPlinth.dispose();

      const wingPlinth = new THREE.CylinderGeometry(0.95 * s, 1.28 * s, 2.0 * s, 8);
      pushTransformedPart(THREE, stoneParts, wingPlinth, { x: side * wingX, y: 1.65 * s });
      wingPlinth.dispose();

      // Main towering carved dark-cedar column
      const mainCol = new THREE.CylinderGeometry(0.92 * s, 1.16 * s, 15.6 * s, 10);
      pushTransformedPart(THREE, cedarParts, mainCol, { x: side * mainX, y: 10.6 * s });
      mainCol.dispose();

      // Decorative cedar base collar & capital bracket block
      const colRing = new THREE.CylinderGeometry(1.24 * s, 1.24 * s, 0.55 * s, 10);
      pushTransformedPart(THREE, cedarParts, colRing, { x: side * mainX, y: 3.35 * s });
      pushTransformedPart(THREE, cedarParts, colRing, { x: side * mainX, y: 13.6 * s });
      colRing.dispose();

      // Outer Tam Quan wing column
      const wingCol = new THREE.CylinderGeometry(0.62 * s, 0.78 * s, 9.8 * s, 8);
      pushTransformedPart(THREE, cedarParts, wingCol, { x: side * wingX, y: 7.3 * s });
      wingCol.dispose();

      // Connecting side bay beams between main & wing column
      const sideBeamLo = new THREE.BoxGeometry(3.2 * s, 0.72 * s, 0.92 * s);
      pushTransformedPart(THREE, cedarParts, sideBeamLo, { x: side * 8.0 * s, y: 10.2 * s });
      pushTransformedPart(THREE, cedarParts, sideBeamLo, { x: side * 8.0 * s, y: 11.7 * s });
      sideBeamLo.dispose();

      // Sculpted Dougong bracket tiers supporting upper roofs
      for (let b = 0; b < 3; b++) {
        const bw = (1.8 + b * 0.65) * s;
        const brk = new THREE.BoxGeometry(bw, 0.44 * s, (1.8 + b * 0.45) * s);
        pushTransformedPart(THREE, cedarParts, brk, { x: side * mainX, y: (16.4 + b * 0.42) * s });
        brk.dispose();
      }

      // Sculpted Golden Rice-Sheaf Reliefs adorning front & back of main columns!
      for (const fz of [-1, 1]) {
        // Bound waist tie
        const tie = new THREE.TorusGeometry(0.42 * s, 0.11 * s, 6, 12);
        pushTransformedPart(THREE, goldParts, tie, {
          x: side * mainX,
          y: 8.2 * s,
          z: fz * 1.12 * s,
          rx: Math.PI * 0.5,
        });
        tie.dispose();

        // Fanning golden rice-sheaf ribs (upper & lower bouquet)
        for (let r = -2; r <= 2; r++) {
          const rib = new THREE.CylinderGeometry(0.08 * s, 0.14 * s, 3.6 * s, 5);
          pushTransformedPart(THREE, goldParts, rib, {
            x: side * mainX + r * 0.18 * s,
            y: 10.0 * s,
            z: fz * 1.16 * s,
            rz: -r * 0.11,
          });
          pushTransformedPart(THREE, goldParts, rib, {
            x: side * mainX + r * 0.15 * s,
            y: 6.4 * s,
            z: fz * 1.16 * s,
            rz: r * 0.08,
          });
          rib.dispose();
        }
      }

      // Sculpted decorative gold finial scroll on outer wing roof tip
      const wingFinial = new THREE.ConeGeometry(0.28 * s, 1.35 * s, 5);
      pushTransformedPart(THREE, goldParts, wingFinial, {
        x: side * 11.15 * s,
        y: 12.85 * s,
        rz: -side * 0.48,
      });
      wingFinial.dispose();
    }

    // 3. Main Arch Cross-Beams (leaving a crystal-clear unobstructed frieze frame at y = 13.8..16.5*s for Banner Plaque!)
    const lowerBeam = new THREE.BoxGeometry(14.8 * s, 1.15 * s, 1.95 * s);
    pushTransformedPart(THREE, cedarParts, lowerBeam, { y: 13.35 * s });
    lowerBeam.dispose();

    const upperBeam = new THREE.BoxGeometry(16.6 * s, 1.10 * s, 2.25 * s);
    pushTransformedPart(THREE, cedarParts, upperBeam, { y: 17.05 * s });
    upperBeam.dispose();

    // Recessed mahogany backing board behind the banner plaque
    const plaqueBacking = new THREE.BoxGeometry(9.4 * s, 3.05 * s, 0.52 * s);
    pushTransformedPart(THREE, cedarParts, plaqueBacking, { y: 15.15 * s, z: 0.72 * s });
    plaqueBacking.dispose();

    // Decorative golden trim bars framing the banner frieze (above and below, never overlapping text)
    const trimBar = new THREE.BoxGeometry(13.6 * s, 0.24 * s, 2.15 * s);
    pushTransformedPart(THREE, goldParts, trimBar, { y: 13.88 * s });
    pushTransformedPart(THREE, goldParts, trimBar, { y: 16.56 * s });
    trimBar.dispose();

    // 4. Sweeping Double-Tiered Curved Terracotta-Tile Pavilion Roofs (plus flanking Tam Quan Wing Roofs!)
    // Flanking lower wing roofs (x = +-9.2*s, extending width to ~22.6m!)
    for (const side of [-1, 1]) {
      const wingRoofParts = [];
      buildCurvedRoofTierParts(THREE, wingRoofParts, {
        width: 5.2 * s,
        depth: 4.8 * s,
        baseY: 11.75 * s,
        peakY: 13.45 * s,
        upturn: 0.62 * s,
        segsX: 8,
        segsZ: 6,
        thickness: 0.24 * s,
      });
      for (let i = 0; i < wingRoofParts.length; i++) {
        pushTransformedPart(THREE, roofParts, wingRoofParts[i], { x: side * 8.75 * s });
        wingRoofParts[i].dispose();
      }
    }

    // Grand Lower Pavilion Roof Tier (y = 17.25..19.65*s, width = 21.4*s, sweeping upturned eaves!)
    buildCurvedRoofTierParts(THREE, roofParts, {
      width: 21.4 * s,
      depth: 7.4 * s,
      baseY: 17.25 * s,
      peakY: 19.75 * s,
      upturn: 1.05 * s,
      segsX: 16,
      segsZ: 8,
      thickness: 0.30 * s,
    });

    // Upper Pavilion Clerestory Neck Box between Tier 1 and Tier 2
    const clerestory = new THREE.BoxGeometry(11.6 * s, 1.55 * s, 3.6 * s);
    pushTransformedPart(THREE, cedarParts, clerestory, { y: 19.65 * s });
    clerestory.dispose();

    // Grand Upper Pavilion Roof Tier (y = 19.95..22.85*s, width = 16.0*s, sweeping upturned eaves!)
    buildCurvedRoofTierParts(THREE, roofParts, {
      width: 16.0 * s,
      depth: 6.2 * s,
      baseY: 19.95 * s,
      peakY: 22.85 * s,
      upturn: 1.18 * s,
      segsX: 14,
      segsZ: 8,
      thickness: 0.28 * s,
    });

    // 5. Golden Pavilion Ridge Beam, Upturned Corner Scrolls & Crowning Harvest-Sun Finial (apex ~24.55m!)
    const ridgeBeam = new THREE.BoxGeometry(11.2 * s, 0.56 * s, 0.56 * s);
    pushTransformedPart(THREE, goldParts, ridgeBeam, { y: 23.02 * s });
    ridgeBeam.dispose();

    // Upturned ridge end finials (chiwen / rice-ear scrolls)
    const ridgeScroll = new THREE.ConeGeometry(0.42 * s, 1.48 * s, 6);
    for (const side of [-1, 1]) {
      pushTransformedPart(THREE, goldParts, ridgeScroll, {
        x: side * 5.65 * s,
        y: 23.62 * s,
        rz: -side * 0.32,
      });
      // Upturned golden corner ornaments on Tier 1 & Tier 2 eaves
      for (const ez of [-1, 1]) {
        pushTransformedPart(THREE, goldParts, ridgeScroll, {
          x: side * 10.65 * s,
          y: 18.45 * s,
          z: ez * 3.55 * s,
          sx: 0.65,
          sy: 0.72,
          sz: 0.65,
          rz: -side * 0.52,
        });
        pushTransformedPart(THREE, goldParts, ridgeScroll, {
          x: side * 7.95 * s,
          y: 21.35 * s,
          z: ez * 2.95 * s,
          sx: 0.60,
          sy: 0.68,
          sz: 0.60,
          rz: -side * 0.48,
        });
      }
    }
    ridgeScroll.dispose();

    // Central Golden Harvest-Sun Lotus Finial Spire (reaches y = 24.55 * s!)
    const finialBase = new THREE.CylinderGeometry(0.62 * s, 0.92 * s, 0.68 * s, 8);
    pushTransformedPart(THREE, goldParts, finialBase, { y: 23.38 * s });
    finialBase.dispose();

    const finialOrb = new THREE.OctahedronGeometry(0.62 * s, 1);
    pushTransformedPart(THREE, goldParts, finialOrb, { y: 24.02 * s });
    finialOrb.dispose();

    const finialSpire = new THREE.ConeGeometry(0.28 * s, 0.96 * s, 6);
    pushTransformedPart(THREE, goldParts, finialSpire, { y: 24.52 * s });
    finialSpire.dispose();

    const stoneGeo = trackGeo(mergeBufferGeometries(THREE, stoneParts));
    const cedarGeo = trackGeo(mergeBufferGeometries(THREE, cedarParts));
    const roofGeo = trackGeo(mergeBufferGeometries(THREE, roofParts));
    const goldGeo = trackGeo(mergeBufferGeometries(THREE, goldParts));

    for (let i = 0; i < stoneParts.length; i++) stoneParts[i].dispose();
    for (let i = 0; i < cedarParts.length; i++) cedarParts[i].dispose();
    for (let i = 0; i < roofParts.length; i++) roofParts[i].dispose();
    for (let i = 0; i < goldParts.length; i++) goldParts[i].dispose();

    return { stoneGeo, cedarGeo, roofGeo, goldGeo };
  }

  function buildGoldenHaloRingGeo(radius, spokes, tubeR) {
    const parts = [];
    const ring = new THREE.TorusGeometry(radius, tubeR, 8, 48);
    pushTransformedPart(THREE, parts, ring, {});
    ring.dispose();

    const bead = new THREE.OctahedronGeometry(tubeR * 1.9, 0);
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      pushTransformedPart(THREE, parts, bead, {
        x: Math.cos(a) * radius,
        y: Math.sin(a) * radius,
        rz: a,
        sx: 0.72,
        sy: 1.55,
        sz: 0.72,
      });
    }
    bead.dispose();

    const geo = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return geo;
  }

  /* ========================================================================
   * PART A: COLOSSAL OVERWORLD GOLDEN HARVEST PORTAL at (112, owY, 24)
   * ======================================================================== */

  const portalGroup = new THREE.Group();
  portalGroup.name = 'RiceRealmOverworldPortal';
  portalGroup.position.set(owX, owY, owZ);
  portalGroup.rotation.y = RICE_REALM_DEF.overworldFacing;
  portalGroup.visible = true;

  const owArch = buildHarvestArchway(false);

  const owStoneMesh = new THREE.Mesh(owArch.stoneGeo, warmStoneMat);
  owStoneMesh.castShadow = true;
  owStoneMesh.receiveShadow = true;
  portalGroup.add(owStoneMesh);

  const owCedarMesh = new THREE.Mesh(owArch.cedarGeo, darkCedarMat);
  owCedarMesh.castShadow = true;
  owCedarMesh.receiveShadow = true;
  portalGroup.add(owCedarMesh);

  const owRoofMesh = new THREE.Mesh(owArch.roofGeo, terracottaRoofMat);
  owRoofMesh.castShadow = true;
  owRoofMesh.receiveShadow = true;
  portalGroup.add(owRoofMesh);

  const owGoldMesh = new THREE.Mesh(owArch.goldGeo, harvestGoldMat);
  portalGroup.add(owGoldMesh);

  // Measure actual Overworld Portal dimensions for stats & verification
  const owBox = new THREE.Box3();
  owBox.expandByObject(owStoneMesh);
  owBox.expandByObject(owCedarMesh);
  owBox.expandByObject(owRoofMesh);
  owBox.expandByObject(owGoldMesh);
  const measuredPortalHeight = owBox.max.y;
  const measuredPortalWidth = owBox.max.x - owBox.min.x;

  // Flanking Golden Straw Haystacks & Woven Bamboo Harvest Baskets beside the stepped dais
  const owPropParts = [];
  const hayBaseGeo = new THREE.CylinderGeometry(1.55, 1.95, 1.55, 10);
  const hayConeGeo = new THREE.ConeGeometry(1.65, 2.35, 10);
  const basketGeo = new THREE.CylinderGeometry(0.76, 0.56, 0.68, 9);
  const grainMoundGeo = new THREE.SphereGeometry(0.70, 8, 6);

  for (const side of [-1, 1]) {
    const hx = side * 9.8;
    const hz = 3.8;
    pushTransformedPart(THREE, owPropParts, hayBaseGeo, { x: hx, y: 0.72, z: hz });
    pushTransformedPart(THREE, owPropParts, hayConeGeo, { x: hx, y: 2.65, z: hz });
    // Second smaller haystack tucked behind
    pushTransformedPart(THREE, owPropParts, hayBaseGeo, {
      x: hx + side * 1.4,
      y: 0.55,
      z: hz - 2.3,
      sx: 0.75,
      sy: 0.75,
      sz: 0.75,
    });
    pushTransformedPart(THREE, owPropParts, hayConeGeo, {
      x: hx + side * 1.4,
      y: 2.02,
      z: hz - 2.3,
      sx: 0.75,
      sy: 0.75,
      sz: 0.75,
    });
    // Woven bamboo harvest baskets overflowing with golden paddy grain
    for (let b = 0; b < 2; b++) {
      const bx = side * (6.2 + b * 1.55);
      const bz = 5.4 + b * 1.15;
      pushTransformedPart(THREE, owPropParts, basketGeo, { x: bx, y: 0.34, z: bz });
      pushTransformedPart(THREE, owPropParts, grainMoundGeo, {
        x: bx,
        y: 0.66,
        z: bz,
        sy: 0.45,
      });
    }
  }
  hayBaseGeo.dispose();
  hayConeGeo.dispose();
  basketGeo.dispose();
  grainMoundGeo.dispose();

  const owPropGeo = trackGeo(mergeBufferGeometries(THREE, owPropParts));
  for (let i = 0; i < owPropParts.length; i++) owPropParts[i].dispose();
  const owPropMesh = new THREE.Mesh(owPropGeo, goldenStrawMat);
  owPropMesh.castShadow = true;
  owPropMesh.receiveShadow = true;
  portalGroup.add(owPropMesh);

  // Swaying Warm Red-Gold Paper Harvest Lanterns hanging from outer & upper eaves (6 lanterns, InstancedMesh)
  const lanternBodyGeo = trackGeo(new THREE.SphereGeometry(0.56, 10, 8));
  lanternBodyGeo.scale(1.0, 1.32, 1.0);
  const lanternCapParts = [];
  const capTop = new THREE.CylinderGeometry(0.32, 0.36, 0.14, 8);
  pushTransformedPart(THREE, lanternCapParts, capTop, { y: 0.74 });
  pushTransformedPart(THREE, lanternCapParts, capTop, { y: -0.74 });
  const cord = new THREE.CylinderGeometry(0.03, 0.03, 1.35, 5);
  pushTransformedPart(THREE, lanternCapParts, cord, { y: 1.40 });
  const tassel = new THREE.ConeGeometry(0.10, 0.55, 6);
  pushTransformedPart(THREE, lanternCapParts, tassel, { y: -1.08, rx: Math.PI });
  capTop.dispose();
  cord.dispose();
  tassel.dispose();
  const lanternCapGeo = trackGeo(mergeBufferGeometries(THREE, lanternCapParts));
  for (let i = 0; i < lanternCapParts.length; i++) lanternCapParts[i].dispose();

  const owLanternAnchors = [
    [-10.6, 11.45, 1.45],
    [10.6, 11.45, 1.45],
    [-9.8, 16.95, 2.95],
    [9.8, 16.95, 2.95],
    [-7.3, 19.65, 2.45],
    [7.3, 19.65, 2.45],
  ];
  const owLanternBodyIM = new THREE.InstancedMesh(lanternBodyGeo, lanternGlowMat, owLanternAnchors.length);
  const owLanternCapIM = new THREE.InstancedMesh(lanternCapGeo, darkCedarMat, owLanternAnchors.length);
  portalGroup.add(owLanternBodyIM);
  portalGroup.add(owLanternCapIM);

  // Massive Shimmering Golden Harvest-Sun & Emerald-Breeze Dimensional Vortex (11.5m x 10.0m)
  const owVortexGeo = trackGeo(new THREE.PlaneGeometry(11.5, 10.0, 1, 1));
  const owVortexMat = trackMat(createHarvestVortexMaterial(THREE, false));
  const owVortexMesh = new THREE.Mesh(owVortexGeo, owVortexMat);
  owVortexMesh.position.set(0, 7.1, 0);
  portalGroup.add(owVortexMesh);

  // Counter-Rotating Golden Harvest Halo Rings
  const ringOuterGeo = buildGoldenHaloRingGeo(5.35, 12, 0.14);
  const ringInnerGeo = buildGoldenHaloRingGeo(4.45, 8, 0.10);
  const ringOuterMat = makeStdMat({
    color: 0xffd54f,
    emissive: 0xf6a618,
    emissiveIntensity: 1.05,
    roughness: 0.22,
    metalness: 0.45,
  });
  const ringInnerMat = makeStdMat({
    color: 0xb4f26b,
    emissive: 0x6cd83a,
    emissiveIntensity: 0.95,
    roughness: 0.22,
    metalness: 0.35,
  });
  const ringOuterMesh = new THREE.Mesh(ringOuterGeo, ringOuterMat);
  ringOuterMesh.position.set(0, 7.1, 0.26);
  portalGroup.add(ringOuterMesh);

  const ringInnerMesh = new THREE.Mesh(ringInnerGeo, ringInnerMat);
  ringInnerMesh.position.set(0, 7.1, -0.22);
  portalGroup.add(ringInnerMesh);

  // Sunlit Harvest Mandala Aura Disc on the Flagstone Dais
  const auraGeo = trackGeo(new THREE.PlaneGeometry(11.8, 11.8));
  auraGeo.rotateX(-Math.PI * 0.5);
  const auraMat = trackMat(createHarvestAuraDiscMaterial(THREE));
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.position.set(0, 0.89, 0);
  portalGroup.add(auraMesh);

  // 85m Warm Golden Harvest Sky Beacon
  const beaconGeo = trackGeo(new THREE.CylinderGeometry(2.6, 5.4, 85.0, 16, 1, true));
  const beaconMat = trackMat(createHarvestBeaconMaterial(THREE));
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  beaconMesh.position.set(0, 21.5 + 42.5, 0);
  portalGroup.add(beaconMesh);

  // Razor-Clear 512x160 Canvas2D Banner Plaque (ZERO ornaments overlapping text!)
  const owBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ GOLDEN COUNTRYSIDE HARVEST ✦',
      'RICE TERRACES GATE',
      'Stepped Terraces · Waterwheels · White Egrets',
      '#f6c93b',
      '#9be858'
    )
  );
  const owBannerGeo = trackGeo(new THREE.PlaneGeometry(8.8, 2.75));
  const owBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: owBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const owBannerMesh = new THREE.Mesh(owBannerGeo, owBannerMat);
  owBannerMesh.position.set(0, 15.15, 1.16);
  portalGroup.add(owBannerMesh);

  // Gentle Drifting Golden Chaff Motes on the Overworld Portal Flanks (240 particles)
  const owChaffCount = 240;
  const owChaffPos = new Float32Array(owChaffCount * 3);
  const owChaffSeed = new Float32Array(owChaffCount);
  const rngOwChaff = mulberry32(31904);
  for (let i = 0; i < owChaffCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    owChaffPos[i * 3] = side * (3.5 + rngOwChaff() * 10.5);
    owChaffPos[i * 3 + 1] = 0.8 + rngOwChaff() * 18.0;
    owChaffPos[i * 3 + 2] = (rngOwChaff() - 0.5) * 14.0;
    owChaffSeed[i] = rngOwChaff() * Math.PI * 2;
  }
  const owChaffGeo = new THREE.BufferGeometry();
  owChaffGeo.setAttribute('position', new THREE.BufferAttribute(owChaffPos, 3));
  trackGeo(owChaffGeo);
  const owChaffMat = trackMat(
    new THREE.PointsMaterial({
      map: moteTex,
      color: 0xffe27a,
      size: 0.44,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const owChaffPoints = new THREE.Points(owChaffGeo, owChaffMat);
  portalGroup.add(owChaffPoints);

  // Decorative Golden Rice Sheaf Tufts flanking the outer steps of the Overworld Portal
  const riceClusterGeo = trackGeo(buildGoldenRiceClusterGeometry(THREE));
  const riceWindMat = trackMat(createGoldenRiceWindMaterial(THREE));

  const owRiceCoords = [
    [-7.6, 5.2], [-8.8, 6.2], [-7.2, 7.6], [-8.6, 8.4],
    [7.6, 5.2], [8.8, 6.2], [7.2, 7.6], [8.6, 8.4],
    [-11.2, 1.5], [11.2, 1.5], [-10.8, -1.8], [10.8, -1.8],
  ];
  const owRiceIM = new THREE.InstancedMesh(riceClusterGeo, riceWindMat, owRiceCoords.length);
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _e = new THREE.Euler();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  for (let i = 0; i < owRiceCoords.length; i++) {
    const [rx, rz] = owRiceCoords[i];
    _p.set(rx, -0.05, rz);
    _e.set(0, i * 1.15, 0);
    _q.setFromEuler(_e);
    const sc = 1.05 + (i % 3) * 0.16;
    _s.set(sc, sc * 1.12, sc);
    _m.compose(_p, _q, _s);
    owRiceIM.setMatrixAt(i, _m);
  }
  owRiceIM.instanceMatrix.needsUpdate = true;
  portalGroup.add(owRiceIM);

  /* ========================================================================
   * PART B: 1,300m x 1,300m EXPLORABLE GOLDEN TERRACED RICE FIELD WORLD
   * ======================================================================== */

  const realmGroup = new THREE.Group();
  realmGroup.name = 'GoldenHarvestRiceRealm';
  realmGroup.position.set(cX, fY, cZ);
  realmGroup.visible = false;

  const colliders = [];

  // 1. Golden-Hour Harvest Sky Dome (radius = 1480m, follows player XZ so horizon NEVER clips!)
  const skyDomeGeo = trackGeo(new THREE.SphereGeometry(1480, 36, 24));
  const skyDomeMat = trackMat(createGoldenSunsetSkyMaterial(THREE));
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.frustumCulled = false;
  realmGroup.add(skyDomeMesh);

  // 2. Dual-Tier Sculpted Mù Cang Chải Amphitheater Rice Terraces Terrain (ZERO blur, ZERO cracks!)
  //    - Inner Hero Mesh: 128x128 over 360m x 360m
  //    - Outer Amphitheater Mesh: 144x144 over 1,520m x 1,520m (tucked -0.12m under r < 172m, UV scaled ~4.22x!)
  const cPaddyGold = new THREE.Color(0xc4a644);
  const cLeveeGreen = new THREE.Color(0x6d9c38);
  const cPathEarth = new THREE.Color(0xcfa872);
  const cTerraceBank = new THREE.Color(0x7c6336);
  const cStreamBed = new THREE.Color(0x526b5c);
  const tmpTC = new THREE.Color();

  function colorTerrainVertex(lx, lz, h, sampleStep, outCol) {
    const hx = localTerrainH(lx + sampleStep, lz);
    const hz = localTerrainH(lx, lz + sampleStep);
    const slope = Math.hypot(hx - h, hz - h) / sampleStep;

    const sz = streamCenterZ(lx);
    const slopeZ = streamSlopeZ(lx);
    const streamD = Math.abs(lz - sz) / Math.hypot(1.0, slopeZ);
    const inNorthPool = Math.hypot(lx - NORTH_POOL_X, lz - NORTH_POOL_Z) < 8.6;
    const onPath = isOnFootpath(lx, lz, 0.35);
    const onPlaza = Math.hypot(lx, lz - 52.0) < 10.5;
    let onFarm = false;
    for (let f = 0; f < FARMHOUSE_DEFS.length; f++) {
      const fh = FARMHOUSE_DEFS[f];
      if (Math.hypot(lx - fh.x, lz - fh.z) < fh.yardR - 0.8) {
        onFarm = true;
        break;
      }
    }

    if ((streamD < 4.6 && Math.abs(lx) < 700) || inNorthPool) {
      outCol.copy(cStreamBed);
    } else if (onPath || onFarm || onPlaza) {
      outCol.copy(cPathEarth);
    } else if (slope > 0.34) {
      // Steep earthen terrace embankment (bờ ruộng bậc thang)
      outCol.copy(cTerraceBank).lerp(cLeveeGreen, 0.42);
    } else {
      // Lush golden-green irrigated paddy soil varying gently across terraces
      const blend = 0.5 + 0.5 * Math.sin(lx * 0.032 + lz * 0.028 + h * 0.25);
      outCol.copy(cPaddyGold).lerp(cLeveeGreen, blend * 0.38);
    }
  }

  // 2A. Inner Hero Terrain Mesh (128x128 over 360m x 360m)
  const terrainGeo = new THREE.PlaneGeometry(360, 360, 128, 128);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  const tCol = new Float32Array(tPos.count * 3);

  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const h = localTerrainH(lx, lz);
    // Subtle outer border skirt tuck (176..180m) so inner mesh meets outer mesh with ZERO cracks!
    const boxEdge = Math.max(Math.abs(lx), Math.abs(lz));
    const innerSkirt = -0.16 * smoothstep(176.0, 180.0, boxEdge);
    tPos.setY(i, h + innerSkirt);

    colorTerrainVertex(lx, lz, h, 1.4, tmpTC);
    tCol[i * 3] = tmpTC.r;
    tCol[i * 3 + 1] = tmpTC.g;
    tCol[i * 3 + 2] = tmpTC.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  terrainGeo.computeVertexNormals();
  trackGeo(terrainGeo);

  const terrainMat = makeToonOrStd(0xffffff, {
    map: paddyTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  realmGroup.add(terrainMesh);

  // 2B. Outer Sweeping Amphitheater Terrain Mesh (144x144 over 1,520m x 1,520m, tucked -0.12m under r < 172m)
  const outerTerrainGeo = new THREE.PlaneGeometry(1520, 1520, 144, 144);
  outerTerrainGeo.rotateX(-Math.PI * 0.5);
  const oPos = outerTerrainGeo.attributes.position;
  const oUv = outerTerrainGeo.attributes.uv;
  const oCol = new Float32Array(oPos.count * 3);
  const uvScaleRatio = 1520.0 / 360.0; // ~4.222x proportional UV repeat match!

  for (let i = 0; i < oPos.count; i++) {
    const lx = oPos.getX(i);
    const lz = oPos.getZ(i);
    const h = localTerrainH(lx, lz);

    // Tucked -0.12m cleanly beneath inner mesh (covers all r < 172m AND inner square corners!)
    const boxEdge = Math.max(Math.abs(lx), Math.abs(lz));
    const tuck = -0.12 * (1.0 - smoothstep(172.0, 179.0, boxEdge));
    oPos.setY(i, h + tuck);

    // Scale UV around center so outer terrain matches inner texel density pixel-for-pixel!
    const u = (oUv.getX(i) - 0.5) * uvScaleRatio + 0.5;
    const v = (oUv.getY(i) - 0.5) * uvScaleRatio + 0.5;
    oUv.setXY(i, u, v);

    colorTerrainVertex(lx, lz, h, 2.4, tmpTC);
    oCol[i * 3] = tmpTC.r;
    oCol[i * 3 + 1] = tmpTC.g;
    oCol[i * 3 + 2] = tmpTC.b;
  }
  oUv.needsUpdate = true;
  outerTerrainGeo.setAttribute('color', new THREE.BufferAttribute(oCol, 3));
  outerTerrainGeo.computeVertexNormals();
  trackGeo(outerTerrainGeo);

  const outerTerrainMesh = new THREE.Mesh(outerTerrainGeo, terrainMat);
  outerTerrainMesh.receiveShadow = true;
  realmGroup.add(outerTerrainMesh);

  // Define Waterwheel Mills & Haystacks early so rice placement keeps every landmark courtyard cleanly clear!
  const waterwheelDefs = [
    // 1. Original Hero East Bank Waterwheel Mill (9.0m diameter, preserved at x = +24!)
    {
      x: 24.0,
      z: streamCenterZ(24.0),
      radius: 4.5,
      centerY: 3.95,
      waterY: STREAM_WATER_Y,
      ry: 0.0,
      spinSpeed: -0.58,
      sluiceDir: 1,
    },
    // 2. Western Riverside Village Waterwheel Mill (9.0m diameter on main river!)
    {
      x: -244.0,
      z: streamCenterZ(-244.0),
      radius: 4.5,
      centerY: 3.95,
      waterY: STREAM_WATER_Y,
      ry: 0.28,
      spinSpeed: -0.54,
      sluiceDir: -1,
    },
    // 3. Northern Terrace Hamlet Highland Waterwheel Mill (8.4m diameter over highland spring pool!)
    {
      x: NORTH_POOL_X,
      z: NORTH_POOL_Z,
      radius: 4.2,
      centerY: NORTH_POOL_WATER_Y + 3.72,
      waterY: NORTH_POOL_WATER_Y,
      ry: -0.45,
      spinSpeed: 0.62,
      sluiceDir: 1,
    },
  ];

  // 24 Conical Golden Straw Haystacks (Cây Rơm Vàng) across all 3 Hamlets & scenic harvest meadows
  const haystackCoords = [
    // Inner Hero Valley & Hamlet 1 (7 preserved original haystacks!)
    [43.0, -14.5, 1.12],
    [45.5, -20.0, 0.92],
    [25.5, -24.5, 1.05],
    [-19.5, 34.0, 1.08],
    [-23.0, 30.2, 0.86],
    [18.5, 36.0, 0.96],
    [-34.0, -8.5, 1.04],
    // Hamlet 2: Western Riverside Village (6 haystacks)
    [-242.0, -208.0, 1.16],
    [-236.0, -214.0, 0.94],
    [-214.0, -212.0, 1.08],
    [-186.0, -204.0, 1.12],
    [-182.0, -196.0, 0.90],
    [-222.0, -144.0, 1.05],
    // Hamlet 3: Northern Terrace Hamlet (6 haystacks)
    [234.0, -304.0, 1.18],
    [238.0, -314.0, 0.96],
    [212.0, -326.0, 1.10],
    [194.0, -312.0, 0.92],
    [226.0, -292.0, 1.02],
    [248.0, -296.0, 1.06],
    // Outer Harvest Clearings & Dike Crossroads (5 haystacks)
    [156.0, streamCenterZ(156.0) + 18.0, 1.14],
    [164.0, streamCenterZ(164.0) + 23.0, 0.92],
    [-124.0, streamCenterZ(-124.0) + 17.0, 1.08],
    [82.0, 142.0, 1.15],
    [-96.0, 158.0, 1.06],
  ];

  // 3. LUSH, ENDLESS WIND-WAVING GOLDEN RICE FIELDS (InstancedMesh — 8,500 golden rice stalk clusters!)
  const maxRiceClusters = 8500;
  const riceIM = new THREE.InstancedMesh(riceClusterGeo, riceWindMat, maxRiceClusters);
  riceIM.frustumCulled = false;
  const rngRice = mulberry32(202699);
  let placedRice = 0;

  const riceZones = [
    // Tier 1: Dense Hero Inner Valley (r = 4.5..118m)
    { target: 2800, minR: 4.5, maxR: 118.0, scMin: 1.05, scMax: 1.68, syMin: 0.92, syMax: 1.42, maxSlope: 0.35 },
    // Tier 2: Mid Valley & Hamlet Golden Paddies (r = 108..350m)
    { target: 5900, minR: 108.0, maxR: 350.0, scMin: 1.85, scMax: 3.10, syMin: 1.08, syMax: 1.56, maxSlope: 0.39 },
    // Tier 3: Sweeping Outer Mù Cang Chải Amphitheater Terraces (r = 330..625m)
    { target: maxRiceClusters, minR: 330.0, maxR: 625.0, scMin: 2.65, scMax: 4.20, syMin: 1.18, syMax: 1.72, maxSlope: 0.44 },
  ];

  for (let zIdx = 0; zIdx < riceZones.length; zIdx++) {
    const zone = riceZones[zIdx];
    const minR2 = zone.minR * zone.minR;
    const maxR2 = zone.maxR * zone.maxR;
    let attempts = 0;
    const maxAttempts = (zone.target - placedRice) * 8 + 4000;

    while (placedRice < zone.target && attempts < maxAttempts) {
      attempts++;
      const rad = Math.sqrt(lerp(minR2, maxR2, rngRice()));
      const ang = rngRice() * Math.PI * 2;
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad;

      // Keep footpaths, return portal, spawn & highland reservoir cleanly clear!
      if (isOnFootpath(rx, rz, 0.95)) continue;
      if (Math.hypot(rx, rz - 52.0) < 12.8) continue;
      if (Math.hypot(rx, rz - 38.0) < 4.6) continue;
      if (Math.hypot(rx - NORTH_POOL_X, rz - NORTH_POOL_Z) < 11.5) continue;

      // Keep winding irrigation river clear
      const sz = streamCenterZ(rx);
      const sPerp = Math.abs(rz - sz) / Math.hypot(1.0, streamSlopeZ(rx));
      if (sPerp < 5.6 && Math.abs(rx) < 690.0) continue;

      // Keep all 4 farmhouse courtyards clear
      let blocked = false;
      for (let f = 0; f < FARMHOUSE_DEFS.length; f++) {
        const fh = FARMHOUSE_DEFS[f];
        if (Math.hypot(rx - fh.x, rz - fh.z) < fh.yardR) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Keep all 3 waterwheels clear
      for (let w = 0; w < waterwheelDefs.length; w++) {
        const ww = waterwheelDefs[w];
        if (Math.hypot(rx - ww.x, rz - ww.z) < 8.0) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Keep all 24 haystacks clear
      for (let hIdx = 0; hIdx < haystackCoords.length; hIdx++) {
        const hc = haystackCoords[hIdx];
        if (Math.hypot(rx - hc[0], rz - hc[1]) < 3.4 * hc[2]) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Keep golden rice cleanly seated on flat paddy terrace benches (not steep vertical walls)
      const ry = localTerrainH(rx, rz);
      if (ry < 0.22) continue;
      const slopeStep = zIdx === 0 ? 1.3 : 2.0;
      const slope =
        Math.hypot(
          localTerrainH(rx + slopeStep, rz) - ry,
          localTerrainH(rx, rz + slopeStep) - ry
        ) / slopeStep;
      if (slope > zone.maxSlope) continue;

      const scXZ = lerp(zone.scMin, zone.scMax, rngRice());
      const scY = lerp(zone.syMin, zone.syMax, rngRice());
      _p.set(rx, ry - 0.10, rz);
      _e.set((rngRice() - 0.5) * 0.08, rngRice() * Math.PI * 2, (rngRice() - 0.5) * 0.08);
      _q.setFromEuler(_e);
      _s.set(scXZ, scY, scXZ);
      _m.compose(_p, _q, _s);
      riceIM.setMatrixAt(placedRice++, _m);
    }
  }
  riceIM.count = placedRice;
  riceIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(riceIM);

  // 4. Shimmering Winding Irrigation River (1.38 km!) & 30 Mirrored Sunset Paddy Basins
  const waterMat = trackMat(createSunsetMirrorWaterMaterial(THREE));

  // River ribbon geometry following streamCenterZ(lx) with true perpendicular width across all bends!
  const stSegs = 220;
  const stPos = [];
  const stUvs = [];
  const stHalfW = 5.5;
  for (let i = 0; i < stSegs; i++) {
    const u0 = i / stSegs;
    const u1 = (i + 1) / stSegs;
    const x0 = lerp(-690.0, 690.0, u0);
    const x1 = lerp(-690.0, 690.0, u1);
    const z0 = streamCenterZ(x0);
    const z1 = streamCenterZ(x1);

    const m0 = streamSlopeZ(x0);
    const l0 = Math.hypot(1.0, m0);
    const nx0 = -m0 / l0;
    const nz0 = 1.0 / l0;

    const m1 = streamSlopeZ(x1);
    const l1 = Math.hypot(1.0, m1);
    const nx1 = -m1 / l1;
    const nz1 = 1.0 / l1;

    stPos.push(
      x0 - nx0 * stHalfW, STREAM_WATER_Y, z0 - nz0 * stHalfW,
      x0 + nx0 * stHalfW, STREAM_WATER_Y, z0 + nz0 * stHalfW,
      x1 + nx1 * stHalfW, STREAM_WATER_Y, z1 + nz1 * stHalfW,
      x0 - nx0 * stHalfW, STREAM_WATER_Y, z0 - nz0 * stHalfW,
      x1 + nx1 * stHalfW, STREAM_WATER_Y, z1 + nz1 * stHalfW,
      x1 - nx1 * stHalfW, STREAM_WATER_Y, z1 - nz1 * stHalfW
    );
    stUvs.push(
      0, u0, 1, u0, 1, u1,
      0, u0, 1, u1, 0, u1
    );
  }
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(stPos, 3));
  streamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(stUvs, 2));
  streamGeo.computeVertexNormals();
  trackGeo(streamGeo);
  const streamMesh = new THREE.Mesh(streamGeo, waterMat);
  realmGroup.add(streamMesh);

  // Mirrored Flooded Paddy Water Terrace Pools catching the golden sunset sky across inner & outer terraces
  const mirrorPoolCoords = [
    // Inner hero valley mirrored paddies (8 preserved!)
    [-28, -14, 15, 7, 0.25, null],
    [-46, -28, 17, 7, 0.55, null],
    [-18, -42, 16, 6.5, -0.15, null],
    [16, -46, 15, 6.5, 0.20, null],
    [-58, 12, 14, 6.5, 1.15, null],
    [48, 10, 15, 6.5, -0.95, null],
    [-36, 32, 14, 6.0, 0.72, null],
    [34, 28, 14, 6.0, -0.68, null],
    // Highland terrace spring reservoir directly beneath Northern Terrace Waterwheel #3!
    [NORTH_POOL_X, NORTH_POOL_Z, 16.5, 14.5, 0.35, NORTH_POOL_WATER_Y],
    // Sweeping mid-valley & outer amphitheater mirrored sunset paddy basins!
    [-165, -135, 34, 15, 0.38, null],
    [-265, -135, 38, 16, -0.22, null],
    [-285, -245, 36, 15, 0.62, null],
    [-160, -255, 34, 14, 0.15, null],
    [-85, -185, 32, 14, -0.35, null],
    [95, -165, 36, 15, 0.42, null],
    [165, -225, 38, 15, -0.28, null],
    [275, -255, 36, 15, 0.50, null],
    [265, -365, 34, 14, -0.18, null],
    [145, -370, 36, 15, 0.24, null],
    [255, -75, 40, 16, 0.85, null],
    [315, 65, 42, 16, -0.62, null],
    [215, 155, 38, 15, 0.48, null],
    [115, 225, 36, 15, -0.30, null],
    [-65, 215, 38, 16, 0.22, null],
    [-185, 175, 40, 16, 0.65, null],
    [-295, 85, 38, 15, -0.82, null],
    [-345, -55, 42, 16, 0.95, null],
    [-425, -235, 44, 16, 0.40, null],
    [420, -190, 44, 16, -0.52, null],
    [45, -455, 42, 16, 0.12, null],
  ];
  const mirrorParts = [];
  for (let i = 0; i < mirrorPoolCoords.length; i++) {
    const [mx, mz, mw, md, rotY, forcedY] = mirrorPoolCoords[i];
    const my = forcedY !== null ? forcedY : localTerrainH(mx, mz) + 0.12;
    const pool = new THREE.CircleGeometry(1.0, 18);
    pool.rotateX(-Math.PI * 0.5);
    pushTransformedPart(THREE, mirrorParts, pool, {
      x: mx,
      y: my,
      z: mz,
      ry: rotY,
      sx: mw * 0.5,
      sz: md * 0.5,
    });
    pool.dispose();
  }
  const mirrorGeo = trackGeo(mergeBufferGeometries(THREE, mirrorParts));
  for (let i = 0; i < mirrorParts.length; i++) mirrorParts[i].dispose();
  const mirrorMesh = new THREE.Mesh(mirrorGeo, waterMat);
  realmGroup.add(mirrorMesh);

  // 5. 32 Majestic Misty Tam Cốc / Tràng An Limestone Karst Mountains (75-185m tall) ringing r = 660..1,080m in 360°!
  const peakCount = 32;
  const karstParts = [];
  const rngKarst = mulberry32(55109);
  const cKarstCliff = new THREE.Color(0x9a9688);
  const cKarstBase = new THREE.Color(0x526b44);
  const cKarstCanopy = new THREE.Color(0x467a3e);
  const cKarstSunTip = new THREE.Color(0x7aa452);

  for (let i = 0; i < peakCount; i++) {
    const baseAng = (i / peakCount) * Math.PI * 2 + (rngKarst() - 0.5) * 0.12;
    const dist = 660.0 + rngKarst() * 420.0; // Strictly r = 660..1,080m!
    const px = Math.cos(baseAng) * dist;
    const pz = Math.sin(baseAng) * dist;
    const peakH = 75.0 + rngKarst() * 110.0; // Strictly 75..185m tall!
    const baseR = 54.0 + rngKarst() * 58.0;

    // Rounded-shoulder limestone karst monolith (distinct Tam Cốc / Tràng An silhouette)
    const kGeo = new THREE.ConeGeometry(baseR, peakH, 12, 6);
    const kp = kGeo.attributes.position;
    const kCol = new Float32Array(kp.count * 3);
    const seedPhase = rngKarst() * 25.0;
    const tmpKC = new THREE.Color();

    for (let v = 0; v < kp.count; v++) {
      let vx = kp.getX(v);
      let vy = kp.getY(v);
      let vz = kp.getZ(v);
      const hNorm = clamp((vy + peakH * 0.5) / peakH, 0, 1);
      const a = Math.atan2(vz, vx);

      // Bulge middle shoulders for rounded karst dome silhouette (not sharp alpine triangles)
      const domeBulge = 1.0 + Math.sin(hNorm * Math.PI) * 0.44;
      const crag =
        1.0 +
        0.18 * Math.sin(a * 3.0 + seedPhase) +
        0.11 * Math.cos(a * 5.0 - hNorm * 4.2 + seedPhase);
      vx *= domeBulge * crag;
      vz *= domeBulge * crag;

      // Softly round off summit dome
      if (hNorm > 0.85) {
        vy -= (hNorm - 0.85) * peakH * 0.30;
      }

      kp.setXYZ(v, vx, vy, vz);

      // Weathered pale limestone cliff strata on mid-flanks + lush emerald jungle dome cap
      if (hNorm < 0.24) {
        tmpKC.copy(cKarstBase);
      } else if (hNorm < 0.66) {
        const cliffFactor = 0.5 + 0.5 * Math.sin(a * 4.0 + seedPhase);
        tmpKC.copy(cKarstCanopy).lerp(cKarstCliff, cliffFactor * 0.65);
      } else {
        tmpKC.copy(cKarstCanopy).lerp(cKarstSunTip, (hNorm - 0.66) / 0.34);
      }
      kCol[v * 3] = tmpKC.r;
      kCol[v * 3 + 1] = tmpKC.g;
      kCol[v * 3 + 2] = tmpKC.b;
    }
    kGeo.setAttribute('color', new THREE.BufferAttribute(kCol, 3));
    kGeo.computeVertexNormals();

    // Anchor base firmly below outer rim terrain so ZERO karst mountains float!
    const groundRef = Math.min(48.0, localTerrainH(Math.cos(baseAng) * 650.0, Math.sin(baseAng) * 650.0));
    pushTransformedPart(THREE, karstParts, kGeo, {
      x: px,
      y: groundRef - 16.0 + peakH * 0.5,
      z: pz,
      ry: rngKarst() * Math.PI * 2,
    });
    kGeo.dispose();
  }
  const karstGeo = trackGeo(mergeBufferGeometries(THREE, karstParts, true));
  for (let i = 0; i < karstParts.length; i++) karstParts[i].dispose();
  const karstMat = makeToonOrStd(0xffffff, {
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02,
  });
  const karstMesh = new THREE.Mesh(karstGeo, karstMat);
  realmGroup.add(karstMesh);

  // 6. Four Charming Arched Wooden Footbridges spanning the Winding Irrigation River (merged into 2 meshes!)
  const bridgeWoodParts = [];
  const bridgeGlowParts = [];
  const plankCount = 24;
  const plankGeo = new THREE.BoxGeometry(BRIDGE_HALF_W * 2.0, 0.16, 0.60);
  const railPostGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.15, 6);
  const bLanternGeo = new THREE.SphereGeometry(0.24, 8, 6);

  for (let bIdx = 0; bIdx < BRIDGE_DEFS.length; bIdx++) {
    const b = BRIDGE_DEFS[bIdx];
    const spanLen = b.zMax - b.zMin;
    for (let i = 0; i <= plankCount; i++) {
      const u = i / plankCount;
      const bz = lerp(b.zMin, b.zMax, u);
      const by = b.deckBaseY + Math.sin(u * Math.PI) * b.archH;
      const slopeAng = -Math.cos(u * Math.PI) * ((b.archH * Math.PI) / spanLen);

      pushTransformedPart(THREE, bridgeWoodParts, plankGeo, {
        x: b.x,
        y: by - 0.08,
        z: bz,
        rx: slopeAng * 0.48,
      });

      if (i % 4 === 0) {
        for (const side of [-1, 1]) {
          pushTransformedPart(THREE, bridgeWoodParts, railPostGeo, {
            x: b.x + side * (b.halfW - 0.12),
            y: by + 0.52,
            z: bz,
          });
        }
      }
      if (i < plankCount) {
        const uNext = (i + 1) / plankCount;
        const bzNext = lerp(b.zMin, b.zMax, uNext);
        const byNext = b.deckBaseY + Math.sin(uNext * Math.PI) * b.archH;
        const segLen = Math.hypot(bzNext - bz, byNext - by);
        const segPitch = Math.atan2(byNext - by, bzNext - bz);
        const railSeg = new THREE.BoxGeometry(0.12, 0.12, segLen + 0.05);
        const stringerSeg = new THREE.BoxGeometry(0.24, 0.34, segLen + 0.08);
        for (const side of [-1, 1]) {
          pushTransformedPart(THREE, bridgeWoodParts, railSeg, {
            x: b.x + side * (b.halfW - 0.12),
            y: (by + byNext) * 0.5 + 1.02,
            z: (bz + bzNext) * 0.5,
            rx: -segPitch,
          });
          pushTransformedPart(THREE, bridgeWoodParts, stringerSeg, {
            x: b.x + side * (b.halfW - 0.25),
            y: (by + byNext) * 0.5 - 0.24,
            z: (bz + bzNext) * 0.5,
            rx: -segPitch,
          });
        }
        railSeg.dispose();
        stringerSeg.dispose();
      }
    }

    // Warm rustic bridge lanterns at both ends of each footbridge
    for (const bzEnd of [b.zMin, b.zMax]) {
      for (const side of [-1, 1]) {
        pushTransformedPart(THREE, bridgeGlowParts, bLanternGeo, {
          x: b.x + side * (b.halfW - 0.12),
          y: b.deckBaseY + 1.30,
          z: bzEnd,
        });
      }
    }
  }
  plankGeo.dispose();
  railPostGeo.dispose();
  bLanternGeo.dispose();

  const bridgeWoodGeo = trackGeo(mergeBufferGeometries(THREE, bridgeWoodParts));
  const bridgeGlowGeo = trackGeo(mergeBufferGeometries(THREE, bridgeGlowParts));
  for (let i = 0; i < bridgeWoodParts.length; i++) bridgeWoodParts[i].dispose();
  for (let i = 0; i < bridgeGlowParts.length; i++) bridgeGlowParts[i].dispose();

  const bridgeWoodMesh = new THREE.Mesh(bridgeWoodGeo, weatheredTimberMat);
  bridgeWoodMesh.castShadow = true;
  bridgeWoodMesh.receiveShadow = true;
  realmGroup.add(bridgeWoodMesh);

  const bridgeGlowMesh = new THREE.Mesh(bridgeGlowGeo, warmHearthMat);
  realmGroup.add(bridgeGlowMesh);

  // 7. Three Rustic Turning Wooden Waterwheel Mills (1 per Hamlet! 1 merged frame mesh + 3 turning wheels!)
  const millFrameParts = [];
  const legGeo = new THREE.CylinderGeometry(0.22, 0.28, 6.2, 7);
  const axleGeo = new THREE.CylinderGeometry(0.32, 0.32, 3.8, 8);
  const sluiceGeo = new THREE.BoxGeometry(9.5, 0.42, 0.78);
  const sluicePostGeo = new THREE.CylinderGeometry(0.16, 0.20, 7.6, 6);

  function buildLocalMillFrame(ww) {
    const localParts = [];
    const baseOffset = ww.centerY - 3.95; // aligns A-frame legs cleanly onto stream/pool bed
    const sd = ww.sluiceDir;
    for (const sideZ of [-1.45, 1.45]) {
      pushTransformedPart(THREE, localParts, legGeo, { x: -1.5, y: baseOffset + 2.2, z: sideZ, rz: -0.28 });
      pushTransformedPart(THREE, localParts, legGeo, { x: 1.5, y: baseOffset + 2.2, z: sideZ, rz: 0.28 });
    }
    pushTransformedPart(THREE, localParts, axleGeo, { y: ww.centerY, rx: Math.PI * 0.5 });
    pushTransformedPart(THREE, localParts, sluiceGeo, {
      x: sd * 4.2,
      y: ww.centerY + 3.2,
      z: -1.2,
      rz: -sd * 0.14,
    });
    pushTransformedPart(THREE, localParts, sluicePostGeo, { x: sd * 5.2, y: baseOffset + 3.0, z: -1.2 });
    pushTransformedPart(THREE, localParts, sluicePostGeo, { x: sd * 8.5, y: baseOffset + 2.6, z: -1.2 });
    const mergedLocal = mergeBufferGeometries(THREE, localParts);
    for (let k = 0; k < localParts.length; k++) localParts[k].dispose();
    pushTransformedPart(THREE, millFrameParts, mergedLocal, { x: ww.x, y: 0, z: ww.z, ry: ww.ry });
    mergedLocal.dispose();
  }

  for (let i = 0; i < waterwheelDefs.length; i++) {
    buildLocalMillFrame(waterwheelDefs[i]);
  }
  legGeo.dispose();
  axleGeo.dispose();
  sluiceGeo.dispose();
  sluicePostGeo.dispose();

  const millFrameGeo = trackGeo(mergeBufferGeometries(THREE, millFrameParts));
  for (let i = 0; i < millFrameParts.length; i++) millFrameParts[i].dispose();
  const millFrameMesh = new THREE.Mesh(millFrameGeo, darkCedarMat);
  millFrameMesh.castShadow = true;
  realmGroup.add(millFrameMesh);

  // Shared 9.0m Spoked Wooden Waterwheel Geometry (scaled cleanly per mill!)
  const baseWheelR = 4.5;
  const wheelParts = [];
  const rimOuter = new THREE.TorusGeometry(baseWheelR, 0.16, 7, 32);
  const rimInner = new THREE.TorusGeometry(baseWheelR * 0.76, 0.12, 6, 28);
  for (const rzOff of [-0.62, 0.62]) {
    pushTransformedPart(THREE, wheelParts, rimOuter, { z: rzOff });
    pushTransformedPart(THREE, wheelParts, rimInner, { z: rzOff });
  }
  const spokeGeo = new THREE.BoxGeometry(0.18, baseWheelR * 2.0, 0.16);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI;
    pushTransformedPart(THREE, wheelParts, spokeGeo, { z: -0.62, rz: a });
    pushTransformedPart(THREE, wheelParts, spokeGeo, { z: 0.62, rz: a });
  }
  const paddleGeo = new THREE.BoxGeometry(0.95, 0.14, 1.52);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pushTransformedPart(THREE, wheelParts, paddleGeo, {
      x: Math.cos(a) * baseWheelR,
      y: Math.sin(a) * baseWheelR,
      rz: a + 0.25,
    });
  }
  const hubGeo = new THREE.CylinderGeometry(0.58, 0.58, 1.65, 10);
  pushTransformedPart(THREE, wheelParts, hubGeo, { rx: Math.PI * 0.5 });
  rimOuter.dispose();
  rimInner.dispose();
  spokeGeo.dispose();
  paddleGeo.dispose();
  hubGeo.dispose();

  const wheelGeo = trackGeo(mergeBufferGeometries(THREE, wheelParts));
  for (let i = 0; i < wheelParts.length; i++) wheelParts[i].dispose();

  const waterwheelMeshes = [];
  for (let i = 0; i < waterwheelDefs.length; i++) {
    const ww = waterwheelDefs[i];
    const wm = new THREE.Mesh(wheelGeo, weatheredTimberMat);
    const sc = ww.radius / baseWheelR;
    wm.position.set(ww.x, ww.centerY, ww.z);
    wm.rotation.y = ww.ry;
    wm.scale.set(sc, sc, sc);
    wm.castShadow = true;
    realmGroup.add(wm);
    waterwheelMeshes.push(wm);
    // Solid cylinder collider for each waterwheel mill (height-banded!)
    colliders.push({ type: 'cyl', x: cX + ww.x, z: cZ + ww.z, r: 3.1 * sc, minY: fY + ww.waterY - 2, maxY: fY + ww.centerY + ww.radius + 1.5 });
  }

  // Sparkling water droplets dripping from ALL 3 turning waterwheels (240 particles in 1 THREE.Points!)
  const splashPerWheel = 80;
  const splashCount = splashPerWheel * waterwheelDefs.length;
  const splashPos = new Float32Array(splashCount * 3);
  const splashSeed = new Float32Array(splashCount);
  const splashWheelIdx = new Uint8Array(splashCount);
  const rngSplash = mulberry32(41822);
  for (let w = 0; w < waterwheelDefs.length; w++) {
    const ww = waterwheelDefs[w];
    const cosY = Math.cos(ww.ry);
    const sinY = Math.sin(ww.ry);
    for (let k = 0; k < splashPerWheel; k++) {
      const i = w * splashPerWheel + k;
      const a = rngSplash() * Math.PI * 2;
      const lx = Math.cos(a) * ww.radius * (0.85 + rngSplash() * 0.18);
      const lz = (rngSplash() - 0.5) * 1.6;
      splashPos[i * 3] = ww.x + lx * cosY + lz * sinY;
      splashPos[i * 3 + 1] = Math.max(ww.waterY + 0.15, ww.centerY + Math.sin(a) * ww.radius);
      splashPos[i * 3 + 2] = ww.z - lx * sinY + lz * cosY;
      splashSeed[i] = rngSplash();
      splashWheelIdx[i] = w;
    }
  }
  const splashGeo = new THREE.BufferGeometry();
  splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
  trackGeo(splashGeo);
  const splashMat = trackMat(
    new THREE.PointsMaterial({
      map: moteTex,
      color: 0xd8f8ff,
      size: 0.44,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const splashPoints = new THREE.Points(splashGeo, splashMat);
  splashPoints.frustumCulled = false;
  realmGroup.add(splashPoints);

  // 8. Four Enterable Warm-Lit Thatched-Roof Harvest Farmhouses across 3 Hamlets!
  //    EVERY farmhouse roof is built in local house space directly seated on hollow walls & verandah beam,
  //    instanced in 1 draw call for instant Sims-style roof cutaway when entered!
  houseSys = createRealmHouseSystem({
    THREE,
    realmId: 'rice',
    realmGroup,
    centerX: cX,
    centerZ: cZ,
    floorY: fY,
    doorTheme: 'rice',
    streamThemes: ['rice'],
    lightColor: 0xffb85c,
    lightIntensity: 2.5,
    lightRange: 22,
  });

  const farmWallParts = [];
  const farmWoodParts = [];
  const farmThatchParts = [];
  const farmGlowParts = [];
  const farmLights = [];

  const fPlinthProto = new THREE.BoxGeometry(12.2, 1.0, 9.2);
  const vPostProto = new THREE.CylinderGeometry(0.18, 0.21, 3.9, 7);
  const vBeamProto = new THREE.BoxGeometry(10.8, 0.30, 0.32);
  const dryingMatProto = new THREE.BoxGeometry(6.8, 0.10, 4.2);
  const winProto = new THREE.BoxGeometry(1.55, 1.35, 0.22);

  // Reusable local-space curved thatched roof (baseY = 4.55, thickness = 0.42 -> soffit at 4.13 overlaps wall top 4.85!)
  const localFarmRoofParts = [];
  buildCurvedRoofTierParts(THREE, localFarmRoofParts, {
    width: 14.2,
    depth: 11.4,
    baseY: 4.55,
    peakY: 8.65,
    upturn: 0.22,
    segsX: 10,
    segsZ: 8,
    thickness: 0.42,
  });
  const localFarmRoofGeo = trackGeo(mergeBufferGeometries(THREE, localFarmRoofParts));
  for (let i = 0; i < localFarmRoofParts.length; i++) localFarmRoofParts[i].dispose();

  const farmRoofIM = new THREE.InstancedMesh(localFarmRoofGeo, thatchRoofMat, FARMHOUSE_DEFS.length);
  farmRoofIM.castShadow = true;
  farmRoofIM.receiveShadow = true;
  farmRoofIM.frustumCulled = false;
  realmGroup.add(farmRoofIM);

  // Reusable local-space hollow wall, wood & glow assemblies for exact unified placement across all 4 farmhouses
  const localWallParts = [];
  pushTransformedPart(THREE, localWallParts, fPlinthProto, { y: 0.30 });
  appendHollowWallBoxParts(THREE, localWallParts, {
    w: 10.2,
    h: 4.1,
    d: 6.8,
    wallT: 0.42,
    doorW: 2.15,
    doorH: 2.75,
    doorFace: '+z',
    localY: 0.78,
    localZ: -0.60,
  });
  const localWallGeo = mergeBufferGeometries(THREE, localWallParts);
  for (let i = 0; i < localWallParts.length; i++) localWallParts[i].dispose();

  const localWoodParts = [];
  for (let p = -2; p <= 2; p++) {
    pushTransformedPart(THREE, localWoodParts, vPostProto, { x: p * 2.4, y: 2.75, z: 4.0 });
  }
  pushTransformedPart(THREE, localWoodParts, vBeamProto, { y: 4.70, z: 4.0 });
  // Open doorframe posts & top lintel framing the hollow doorway
  const jambProto = new THREE.BoxGeometry(0.18, 2.85, 0.48);
  pushTransformedPart(THREE, localWoodParts, jambProto, { x: -1.12, y: 2.20, z: 2.80 });
  pushTransformedPart(THREE, localWoodParts, jambProto, { x: 1.12, y: 2.20, z: 2.80 });
  jambProto.dispose();
  const lintelProto = new THREE.BoxGeometry(2.42, 0.22, 0.50);
  pushTransformedPart(THREE, localWoodParts, lintelProto, { y: 3.60, z: 2.80 });
  lintelProto.dispose();
  const localWoodGeo = mergeBufferGeometries(THREE, localWoodParts);
  for (let i = 0; i < localWoodParts.length; i++) localWoodParts[i].dispose();

  const localGlowParts = [];
  for (const wx of [-3.2, 3.2]) {
    pushTransformedPart(THREE, localGlowParts, winProto, { x: wx, y: 2.95, z: 2.84 });
  }
  const localGlowGeo = mergeBufferGeometries(THREE, localGlowParts);
  for (let i = 0; i < localGlowParts.length; i++) localGlowParts[i].dispose();

  fPlinthProto.dispose();
  vPostProto.dispose();
  vBeamProto.dispose();
  winProto.dispose();

  const FARMHOUSE_NAMES = [
    'East Waterwheel Farmhouse',
    'West River Farmhouse',
    'Bamboo Grove Farmhouse',
    'Highland Terrace Farmhouse',
  ];
  const farmhouseMeta = [];
  for (let i = 0; i < FARMHOUSE_DEFS.length; i++) {
    const fh = FARMHOUSE_DEFS[i];
    const fy = localTerrainH(fh.x, fh.z);
    const sc = fh.scale;
    const xform = { x: fh.x, y: fy, z: fh.z, ry: fh.ry, sx: sc, sy: sc, sz: sc };

    pushTransformedPart(THREE, farmWallParts, localWallGeo, xform);
    pushTransformedPart(THREE, farmWoodParts, localWoodGeo, xform);
    pushTransformedPart(THREE, farmGlowParts, localGlowGeo, xform);

    // Place instanced thatched roof for Sims-style cutaway
    _p.set(fh.x, fy, fh.z);
    _e.set(0, fh.ry, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    farmRoofIM.setMatrixAt(i, _m);
    const savedRoofMat = _m.clone();

    // Golden sun-drying paddy rice mat in front of each farmhouse!
    const cosY = Math.cos(fh.ry);
    const sinY = Math.sin(fh.ry);
    const matLx = -1.8 * sc;
    const matLz = 7.2 * sc;
    const matWx = fh.x + matLx * cosY + matLz * sinY;
    const matWz = fh.z - matLx * sinY + matLz * cosY;
    pushTransformedPart(THREE, farmThatchParts, dryingMatProto, {
      x: matWx,
      y: localTerrainH(matWx, matWz) + 0.08,
      z: matWz,
      ry: fh.ry + 0.14,
      sx: sc,
      sz: sc,
    });

    // Warm hearth PointLight for each hamlet (1 on Hamlet 1, 1 on Hamlet 2 main house, 1 on Hamlet 3)
    if (i !== 2) {
      const ltLx = 0;
      const ltLz = 4.4 * sc;
      const fl = new THREE.PointLight(0xffb454, 2.1, 28, 1.5);
      fl.position.set(fh.x + ltLx * cosY + ltLz * sinY, fy + 3.4 * sc, fh.z - ltLx * sinY + ltLz * cosY);
      realmGroup.add(fl);
      farmLights.push(fl);
    }

    // Register enterable thatched farmhouse with hollow 4-wall + double-slide door OBB colliders!
    const offZ = -0.60 * sc;
    houseSys.addHouse({
      id: `rice_farmhouse_${i}`,
      name: FARMHOUSE_NAMES[i] || `Harvest Farmhouse ${i + 1}`,
      theme: 'rice',
      x: fh.x + offZ * sinY,
      z: fh.z + offZ * cosY,
      baseY: fy,
      floorOffsetY: 0.80 * sc,
      yaw: fh.ry,
      width: 10.2 * sc,
      depth: 6.8 * sc,
      wallHeight: 4.1 * sc,
      roofHeight: 4.2 * sc,
      wallThick: 0.42 * sc,
      doorWidth: 2.15 * sc,
      doorHeight: 2.75 * sc,
      doorStyle: 'double_slide',
      interiorScale: [sc, sc, sc],
      porchBounds: {
        minX: -6.0 * sc,
        maxX: 6.0 * sc,
        minZ: 3.2 * sc,
        maxZ: 5.8 * sc,
        rampZ0: 4.7 * sc,
        rampZ1: 5.8 * sc,
        y0: 0.80 * sc,
        y1: 0.04 * sc,
      },
      cutawayTarget: { type: 'instanced', mesh: farmRoofIM, index: i, matrix: savedRoofMat },
    });

    farmhouseMeta.push({
      x: fh.x,
      y: fy,
      z: fh.z,
      wallTopY: fy + 4.85 * sc,
      roofEaveBottomY: fy + (4.55 - 0.42) * sc,
      roofPeakY: fy + 8.65 * sc,
    });
  }
  farmRoofIM.instanceMatrix.needsUpdate = true;
  houseSys.finalize();
  localWallGeo.dispose();
  localWoodGeo.dispose();
  localGlowGeo.dispose();
  dryingMatProto.dispose();

  const farmWallGeo = trackGeo(mergeBufferGeometries(THREE, farmWallParts));
  const farmWoodGeo = trackGeo(mergeBufferGeometries(THREE, farmWoodParts));
  const farmThatchGeo = trackGeo(mergeBufferGeometries(THREE, farmThatchParts));
  const farmGlowGeo = trackGeo(mergeBufferGeometries(THREE, farmGlowParts));
  for (let i = 0; i < farmWallParts.length; i++) farmWallParts[i].dispose();
  for (let i = 0; i < farmWoodParts.length; i++) farmWoodParts[i].dispose();
  for (let i = 0; i < farmThatchParts.length; i++) farmThatchParts[i].dispose();
  for (let i = 0; i < farmGlowParts.length; i++) farmGlowParts[i].dispose();

  const farmWallMesh = new THREE.Mesh(farmWallGeo, cobWallMat);
  farmWallMesh.castShadow = true;
  farmWallMesh.receiveShadow = true;
  realmGroup.add(farmWallMesh);

  const farmWoodMesh = new THREE.Mesh(farmWoodGeo, darkCedarMat);
  farmWoodMesh.castShadow = true;
  realmGroup.add(farmWoodMesh);

  const farmThatchMesh = new THREE.Mesh(farmThatchGeo, thatchRoofMat);
  farmThatchMesh.castShadow = true;
  farmThatchMesh.receiveShadow = true;
  realmGroup.add(farmThatchMesh);

  const farmGlowMesh = new THREE.Mesh(farmGlowGeo, warmHearthMat);
  realmGroup.add(farmGlowMesh);

  // 9. 24 Conical Golden Straw Haystacks (Cây Rơm Vàng — InstancedMesh!)
  const hsParts = [];
  const hsBase = new THREE.CylinderGeometry(1.75, 2.15, 1.75, 11);
  pushTransformedPart(THREE, hsParts, hsBase, { y: 0.85 });
  const hsMid = new THREE.ConeGeometry(2.05, 2.65, 11);
  pushTransformedPart(THREE, hsParts, hsMid, { y: 3.0 });
  const hsPole = new THREE.CylinderGeometry(0.08, 0.10, 4.9, 6);
  pushTransformedPart(THREE, hsParts, hsPole, { y: 2.45 });
  hsBase.dispose();
  hsMid.dispose();
  hsPole.dispose();
  const haystackGeo = trackGeo(mergeBufferGeometries(THREE, hsParts));
  for (let i = 0; i < hsParts.length; i++) hsParts[i].dispose();

  const haystackIM = new THREE.InstancedMesh(haystackGeo, goldenStrawMat, haystackCoords.length);
  haystackIM.castShadow = true;
  haystackIM.receiveShadow = true;
  haystackIM.frustumCulled = false;
  for (let i = 0; i < haystackCoords.length; i++) {
    const [hx, hz, sc] = haystackCoords[i];
    const hy = localTerrainH(hx, hz);
    _p.set(hx, hy - 0.08, hz);
    _e.set(0, i * 1.4, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    haystackIM.setMatrixAt(i, _m);
    colliders.push({ type: 'cyl', x: cX + hx, z: cZ + hz, r: 2.05 * sc, minY: fY + hy - 1, maxY: fY + hy + 4.9 * sc });
  }
  haystackIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(haystackIM);

  // 10. Graceful Swaying Emerald Bamboo Groves (360 culms, InstancedMesh + custom GLSL sway!)
  const bambooGeo = trackGeo(buildBambooCulmGeometry(THREE));
  const bambooMat = trackMat(createBambooSwayMaterial(THREE));
  const bambooCount = 360;
  const bambooIM = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
  bambooIM.frustumCulled = false;
  const bambooGroves = [
    // Inner Hero Valley Groves (preserved!)
    [43.0, -27.5, 8.2, 24],
    [22.5, -21.5, 4.8, 14],
    [-40.0, 29.0, 7.2, 18],
    [32.0, 20.0, 6.5, 14],
    [-26.0, 52.0, 6.5, 13],
    [26.0, 52.0, 6.5, 13],
    // Western Riverside Village Groves
    [-248.0, -218.0, 12.0, 34],
    [-186.0, -212.0, 10.5, 28],
    [-254.0, -160.0, 9.5, 24],
    [-178.0, -146.0, 9.0, 20],
    // Northern Terrace Hamlet Groves
    [238.0, -326.0, 12.5, 36],
    [192.0, -322.0, 10.5, 26],
    [244.0, -284.0, 9.5, 22],
    // Scenic Riverbank & Amphitheater Terrace Groves
    [152.0, streamCenterZ(152.0) - 22.0, 10.0, 20],
    [-128.0, streamCenterZ(-128.0) - 22.0, 10.0, 18],
    [118.0, 188.0, 12.0, 18],
    [-142.0, 195.0, 12.0, 18],
  ];
  const rngBam = mulberry32(99104);
  let placedBamboo = 0;
  for (let g = 0; g < bambooGroves.length; g++) {
    const [gx, gz, gr, count] = bambooGroves[g];
    let placedInGrove = 0;
    for (let attempt = 0; attempt < count * 8 && placedInGrove < count && placedBamboo < bambooCount; attempt++) {
      const a = rngBam() * Math.PI * 2;
      const rad = Math.sqrt(rngBam()) * gr;
      const bx = gx + Math.cos(a) * rad;
      const bz = gz + Math.sin(a) * rad;
      const by = localTerrainH(bx, bz);
      if (by < 0.25) continue;
      const sc = 0.85 + rngBam() * 0.62;
      _p.set(bx, by - 0.15, bz);
      _e.set((rngBam() - 0.5) * 0.08, rngBam() * Math.PI * 2, (rngBam() - 0.5) * 0.08);
      _q.setFromEuler(_e);
      _s.set(sc, sc * (0.95 + rngBam() * 0.34), sc);
      _m.compose(_p, _q, _s);
      bambooIM.setMatrixAt(placedBamboo++, _m);
      placedInGrove++;
    }
  }
  bambooIM.count = placedBamboo;
  bambooIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(bambooIM);

  // 11. 16 Traditional Scarecrows wearing Conical Straw Hats (Nón Lá!) guarding the 1.3km paddies
  const scarecrowCoords = [
    // Inner Hero Valley (4 preserved!)
    [-16.5, 22.0, 0.42],
    [17.5, 17.5, -0.55],
    [-22.0, -24.0, 0.78],
    [12.5, -34.0, -0.30],
    // Western Riverside Village & Mid-West Paddies
    [-92.0, -48.0, 0.65],
    [-162.0, -108.0, -0.44],
    [-256.0, -142.0, 0.25],
    [-264.0, -228.0, -0.82],
    [-148.0, -214.0, 0.52],
    // Northern Terrace Hamlet & Upper Terraces
    [128.0, -152.0, -0.36],
    [186.0, -252.0, 0.72],
    [258.0, -338.0, -0.22],
    // Eastern & Southern Sweeping Paddies
    [146.0, 38.0, 0.48],
    [232.0, 118.0, -0.68],
    [-86.0, 142.0, 0.34],
    [68.0, 168.0, -0.50],
  ];
  const scFrameParts = [];
  const scShirtParts = [];
  const scHatParts = [];

  const poleV = new THREE.CylinderGeometry(0.06, 0.07, 2.75, 6);
  const poleH = new THREE.CylinderGeometry(0.05, 0.05, 2.25, 6);
  const headBall = new THREE.SphereGeometry(0.24, 8, 6);
  const torso = new THREE.CylinderGeometry(0.26, 0.34, 1.02, 7);
  const sleeve = new THREE.CylinderGeometry(0.11, 0.13, 1.78, 6);
  const nonLa = new THREE.ConeGeometry(0.68, 0.44, 14, 1, true);

  for (let i = 0; i < scarecrowCoords.length; i++) {
    const [sx, sz, ry] = scarecrowCoords[i];
    const sy = localTerrainH(sx, sz);

    pushTransformedPart(THREE, scFrameParts, poleV, { x: sx, y: sy + 1.32, z: sz, ry });
    pushTransformedPart(THREE, scFrameParts, poleH, { x: sx, y: sy + 2.02, z: sz, ry, rz: Math.PI * 0.5 });
    pushTransformedPart(THREE, scFrameParts, headBall, { x: sx, y: sy + 2.48, z: sz, ry });

    pushTransformedPart(THREE, scShirtParts, torso, { x: sx, y: sy + 1.76, z: sz, ry });
    pushTransformedPart(THREE, scShirtParts, sleeve, { x: sx, y: sy + 2.02, z: sz, ry, rz: Math.PI * 0.5 });

    // Iconic tilted Vietnamese Conical Straw Hat (Nón Lá!)
    pushTransformedPart(THREE, scHatParts, nonLa, {
      x: sx,
      y: sy + 2.74,
      z: sz,
      rx: 0.14,
      ry,
      rz: (i % 2 === 0 ? 1 : -1) * 0.12,
    });
  }
  poleV.dispose();
  poleH.dispose();
  headBall.dispose();
  torso.dispose();
  sleeve.dispose();
  nonLa.dispose();

  const scFrameGeo = trackGeo(mergeBufferGeometries(THREE, scFrameParts));
  const scShirtGeo = trackGeo(mergeBufferGeometries(THREE, scShirtParts));
  const scHatGeo = trackGeo(mergeBufferGeometries(THREE, scHatParts));
  for (let i = 0; i < scFrameParts.length; i++) scFrameParts[i].dispose();
  for (let i = 0; i < scShirtParts.length; i++) scShirtParts[i].dispose();
  for (let i = 0; i < scHatParts.length; i++) scHatParts[i].dispose();

  realmGroup.add(new THREE.Mesh(scFrameGeo, goldenStrawMat));
  realmGroup.add(new THREE.Mesh(scShirtGeo, scarecrowGarbMat));
  realmGroup.add(new THREE.Mesh(scHatGeo, nonLaHatMat));

  // 12. 45 Pure White Egrets (Cò Trắng) gliding & flapping gracefully in 5 flocks across the 1.3km valley!
  const egretCount = 45;
  const egretGeo = trackGeo(buildEgretGeometry(THREE));
  const egretPhases = new Float32Array(egretCount);
  const egretOrbits = [];
  const rngEgret = mulberry32(62044);
  const egretFlocks = [
    // Flock 1: Central Hero Valley & East Waterwheel (11 birds)
    { count: 11, cx: 0, cz: -10, spread: 40, rxMin: 34, rxMax: 84, rzMin: 28, rzMax: 72, yMin: 15, yMax: 32, spdMin: 0.13, spdMax: 0.22 },
    // Flock 2: Western Riverside Village & River Bend (9 birds)
    { count: 9, cx: -225, cz: -175, spread: 50, rxMin: 55, rxMax: 120, rzMin: 45, rzMax: 95, yMin: 20, yMax: 38, spdMin: 0.10, spdMax: 0.17 },
    // Flock 3: Northern Terrace Hamlet & High Amphitheater (9 birds)
    { count: 9, cx: 210, cz: -305, spread: 55, rxMin: 60, rxMax: 135, rzMin: 50, rzMax: 110, yMin: 42, yMax: 64, spdMin: 0.09, spdMax: 0.16 },
    // Flock 4: Sunlit Eastern Golden Paddies (8 birds)
    { count: 8, cx: 245, cz: 105, spread: 60, rxMin: 65, rxMax: 145, rzMin: 55, rzMax: 120, yMin: 24, yMax: 44, spdMin: 0.09, spdMax: 0.15 },
    // Flock 5: High Grand-Valley Panoramic Thermal Flock (8 birds)
    { count: 8, cx: -20, cz: 40, spread: 70, rxMin: 190, rxMax: 340, rzMin: 170, rzMax: 310, yMin: 44, yMax: 72, spdMin: 0.05, spdMax: 0.09 },
  ];
  let egretIdx = 0;
  for (let f = 0; f < egretFlocks.length; f++) {
    const fl = egretFlocks[f];
    for (let k = 0; k < fl.count && egretIdx < egretCount; k++) {
      egretPhases[egretIdx] = rngEgret() * Math.PI * 2;
      egretOrbits.push({
        cx: fl.cx + (rngEgret() - 0.5) * fl.spread,
        cz: fl.cz + (rngEgret() - 0.5) * fl.spread,
        rx: lerp(fl.rxMin, fl.rxMax, rngEgret()),
        rz: lerp(fl.rzMin, fl.rzMax, rngEgret()),
        yBase: lerp(fl.yMin, fl.yMax, rngEgret()),
        yAmp: 1.8 + rngEgret() * 3.2,
        speed: lerp(fl.spdMin, fl.spdMax, rngEgret()) * (egretIdx % 3 === 0 ? -1 : 1),
        phase: (k / fl.count) * Math.PI * 2 + rngEgret() * 0.45,
        scale: 1.0 + rngEgret() * 0.42,
      });
      egretIdx++;
    }
  }
  egretGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(egretPhases, 1));
  const egretMat = trackMat(createEgretFlapMaterial(THREE));
  const egretIM = new THREE.InstancedMesh(egretGeo, egretMat, egretCount);
  egretIM.frustumCulled = false;
  realmGroup.add(egretIM);

  // 13. Colossal Matching Return Portal (22m tall) at returnOffset [0, 52] facing -Z
  const retLocalX = RICE_REALM_DEF.returnOffset[0];
  const retLocalZ = RICE_REALM_DEF.returnOffset[1];
  const retLocalY = localTerrainH(retLocalX, retLocalZ);

  const returnPortalGroup = new THREE.Group();
  returnPortalGroup.name = 'RiceRealmReturnPortal';
  returnPortalGroup.position.set(retLocalX, retLocalY, retLocalZ);
  returnPortalGroup.rotation.y = Math.PI; // Facing -Z straight across the golden valley!

  const retArch = buildHarvestArchway(true);
  const retStoneMesh = new THREE.Mesh(retArch.stoneGeo, warmStoneMat);
  retStoneMesh.castShadow = true;
  retStoneMesh.receiveShadow = true;
  returnPortalGroup.add(retStoneMesh);

  const retCedarMesh = new THREE.Mesh(retArch.cedarGeo, darkCedarMat);
  retCedarMesh.castShadow = true;
  returnPortalGroup.add(retCedarMesh);

  const retRoofMesh = new THREE.Mesh(retArch.roofGeo, terracottaRoofMat);
  retRoofMesh.castShadow = true;
  returnPortalGroup.add(retRoofMesh);

  const retGoldMesh = new THREE.Mesh(retArch.goldGeo, harvestGoldMat);
  returnPortalGroup.add(retGoldMesh);

  const retBox = new THREE.Box3();
  retBox.expandByObject(retStoneMesh);
  retBox.expandByObject(retRoofMesh);
  retBox.expandByObject(retGoldMesh);
  const measuredReturnHeight = retBox.max.y;

  const retVortexGeo = trackGeo(new THREE.PlaneGeometry(10.3, 9.0, 1, 1));
  const retVortexMat = trackMat(createHarvestVortexMaterial(THREE, true));
  const retVortexMesh = new THREE.Mesh(retVortexGeo, retVortexMat);
  retVortexMesh.position.set(0, 6.4, 0);
  returnPortalGroup.add(retVortexMesh);

  const retRingGeo = buildGoldenHaloRingGeo(4.75, 10, 0.12);
  const retRingMat = makeStdMat({
    color: 0x9be858,
    emissive: 0x52cc3a,
    emissiveIntensity: 1.10,
    roughness: 0.22,
  });
  const retRingMesh = new THREE.Mesh(retRingGeo, retRingMat);
  retRingMesh.position.set(0, 6.4, 0.24);
  returnPortalGroup.add(retRingMesh);

  const retBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ RETURN TO OVERWORLD ✦',
      'LEAVE RICE TERRACES',
      'Step through the gate or press [E] to return',
      '#9be858',
      '#fff1a8'
    )
  );
  const retBannerGeo = trackGeo(new THREE.PlaneGeometry(7.9, 2.48));
  const retBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: retBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const retBannerMesh = new THREE.Mesh(retBannerGeo, retBannerMat);
  retBannerMesh.position.set(0, 13.64, 1.05);
  returnPortalGroup.add(retBannerMesh);

  realmGroup.add(returnPortalGroup);

  // Solid colliders for twin return portal columns (leaving the center archway wide open!)
  colliders.push({ type: 'cyl', x: cX + retLocalX - 5.8, z: cZ + retLocalZ, r: 1.95, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });
  colliders.push({ type: 'cyl', x: cX + retLocalX + 5.8, z: cZ + retLocalZ, r: 1.95, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });

  // 14. Live Golden Harvest Breeze (1,800 sunlit pollen, chaff & evening firefly motes wrapping around player!)
  const breezeCount = 1800;
  const breezeHalfSpan = 72.0;
  const breezeHeightSpan = 26.0;
  const breezePosArr = new Float32Array(breezeCount * 3);
  const breezeSpeed = new Float32Array(breezeCount);
  const breezePhase = new Float32Array(breezeCount);
  const rngBreeze = mulberry32(202688);
  for (let i = 0; i < breezeCount; i++) {
    breezePosArr[i * 3] = (rngBreeze() - 0.5) * breezeHalfSpan * 2.0;
    breezePosArr[i * 3 + 1] = 0.5 + rngBreeze() * breezeHeightSpan;
    breezePosArr[i * 3 + 2] = (rngBreeze() - 0.5) * breezeHalfSpan * 2.0;
    breezeSpeed[i] = 1.15 + rngBreeze() * 1.45;
    breezePhase[i] = rngBreeze() * Math.PI * 2;
  }
  const breezeGeo = new THREE.BufferGeometry();
  breezeGeo.setAttribute('position', new THREE.BufferAttribute(breezePosArr, 3));
  trackGeo(breezeGeo);
  const breezeMat = trackMat(
    new THREE.PointsMaterial({
      map: moteTex,
      color: 0xffe67a,
      size: 0.48,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const breezePoints = new THREE.Points(breezeGeo, breezeMat);
  breezePoints.position.set(0, 0, 38);
  breezePoints.frustumCulled = false;
  realmGroup.add(breezePoints);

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
      const sc = maxR / distC;
      pos.x = cX + dxC * sc;
      pos.z = cZ + dzC * sc;
      hit = true;
    }

    // 2. Smooth push-out around enterable farmhouses (4-wall + doors), waterwheels, haystacks & portal pillars (height-aware!)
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
        const dxW = pos.x - col.cx;
        const dzW = pos.z - col.cz;
        const cosR = col.cosR != null ? col.cosR : 1.0;
        const sinR = col.sinR != null ? col.sinR : 0.0;
        // Transform into box-local coordinates (-ry)
        let lx = dxW * cosR - dzW * sinR;
        let lz = dxW * sinR + dzW * cosR;
        const ex = col.hx + safeRad;
        const ez = col.hz + safeRad;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const penX = ex - Math.abs(lx);
          const penZ = ez - Math.abs(lz);
          if (penX < penZ) {
            lx = lx >= 0 ? ex : -ex;
          } else {
            lz = lz >= 0 ? ez : -ez;
          }
          // Transform back to world (+ry)
          pos.x = col.cx + lx * cosR + lz * sinR;
          pos.z = col.cz - lx * sinR + lz * cosR;
          hit = true;
        }
      }
    }

    // 3. Re-enforce radial boundary after push-out
    const dxC2 = pos.x - cX;
    const dzC2 = pos.z - cZ;
    const distC2 = Math.hypot(dxC2, dzC2);
    if (distC2 > maxR && distC2 > 1e-6) {
      const sc2 = maxR / distC2;
      pos.x = cX + dxC2 * sc2;
      pos.z = cZ + dzC2 * sc2;
      hit = true;
    }

    // 4. Floor clamp (never sink beneath rice paddies, terraces, footbridges, or farmhouse floors)
    const fy = floorAt(pos.x, pos.z, pos.y);
    if (fy !== null && Number.isFinite(pos.y) && pos.y < fy) {
      pos.y = fy;
      hit = true;
    }

    return hit;
  }

  /* ===== ANIMATION UPDATE ===== */

  const _dummy = new THREE.Object3D();
  let prevBreezeLx = null;
  let prevBreezeLy = null;
  let prevBreezeLz = null;

  function updateLanterns(safeT) {
    for (let i = 0; i < owLanternAnchors.length; i++) {
      const [ax, ay, az] = owLanternAnchors[i];
      const swayZ = Math.sin(safeT * 1.55 + i * 1.15) * 0.14;
      const swayX = Math.cos(safeT * 1.25 + i * 0.9) * 0.08;
      _dummy.position.set(ax + swayZ * 0.65, ay - 1.35, az + swayX * 0.45);
      _dummy.rotation.set(swayX, safeT * 0.28 + i, swayZ);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      owLanternBodyIM.setMatrixAt(i, _dummy.matrix);
      owLanternCapIM.setMatrixAt(i, _dummy.matrix);
    }
    owLanternBodyIM.instanceMatrix.needsUpdate = true;
    owLanternCapIM.instanceMatrix.needsUpdate = true;
  }

  function updateEgrets(safeT) {
    for (let i = 0; i < egretCount; i++) {
      const o = egretOrbits[i];
      const a = safeT * o.speed + o.phase;
      const x = o.cx + Math.cos(a) * o.rx;
      const z = o.cz + Math.sin(a) * o.rz;
      const y = o.yBase + Math.sin(a * 2.0 + o.phase) * o.yAmp;

      const vx = -Math.sin(a) * o.rx * o.speed;
      const vz = Math.cos(a) * o.rz * o.speed;
      const heading = Math.atan2(vx, vz);
      const bank = (o.speed > 0 ? -1 : 1) * 0.24;

      _dummy.position.set(x, y, z);
      _dummy.rotation.set(Math.sin(a * 2.0) * 0.06, heading, bank);
      _dummy.scale.set(o.scale, o.scale, o.scale);
      _dummy.updateMatrix();
      egretIM.setMatrixAt(i, _dummy.matrix);
    }
    egretIM.instanceMatrix.needsUpdate = true;
  }

  function update(dt, t, playerPos, isActiveRealm = false) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;

    if (isActiveRealm) {
      const targetLx = playerPos && Number.isFinite(playerPos.x) ? playerPos.x - cX : 0;
      const targetLy = playerPos && Number.isFinite(playerPos.y) ? playerPos.y - fY : 1.0;
      const targetLz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z - cZ : 38.0;

      // Center 1,480m Golden Sunset Sky Dome around player XZ so horizon NEVER clips anywhere across 1.3km!
      skyDomeMesh.position.set(targetLx, 0, targetLz);

      skyDomeMat.uniforms.uTime.value = safeT;
      riceWindMat.uniforms.uTime.value = safeT;
      bambooMat.uniforms.uTime.value = safeT;
      waterMat.uniforms.uTime.value = safeT;
      egretMat.uniforms.uTime.value = safeT;
      retVortexMat.uniforms.uTime.value = safeT;
      retRingMesh.rotation.z = safeT * 0.65;

      // Turn ALL 3 rustic wooden waterwheels smoothly!
      for (let w = 0; w < waterwheelMeshes.length; w++) {
        waterwheelMeshes[w].rotation.z = safeT * waterwheelDefs[w].spinSpeed;
      }

      // Warm hamlet hearth flicker across all 3 countryside hamlets
      for (let l = 0; l < farmLights.length; l++) {
        farmLights[l].intensity =
          2.05 + Math.sin(safeT * (4.5 + l * 0.6) + l * 1.7) * 0.16 + Math.cos(safeT * (7.6 + l * 0.8)) * 0.09;
      }

      // Update 45 flapping soaring egrets across all 5 valley flocks
      updateEgrets(safeT);

      // Update sparkling waterwheel droplets across all 3 turning mills
      const spAttr = splashGeo.attributes.position;
      const spArr = spAttr.array;
      for (let i = 0; i < splashCount; i++) {
        const i3 = i * 3;
        const ww = waterwheelDefs[splashWheelIdx[i]];
        let y = spArr[i3 + 1] - (3.2 + splashSeed[i] * 2.4) * safeDt;
        if (y < ww.waterY + 0.12) {
          const a = (safeT * Math.abs(ww.spinSpeed) + splashSeed[i] * Math.PI * 2) % (Math.PI * 2);
          const lx = Math.cos(a) * ww.radius * 0.96;
          const lz = (splashSeed[i] - 0.5) * 1.5;
          const cosY = Math.cos(ww.ry);
          const sinY = Math.sin(ww.ry);
          spArr[i3] = ww.x + lx * cosY + lz * sinY;
          y = Math.max(ww.waterY + 0.45, ww.centerY + Math.sin(a) * ww.radius * 0.96);
          spArr[i3 + 2] = ww.z - lx * sinY + lz * cosY;
        }
        spArr[i3 + 1] = y;
      }
      spAttr.needsUpdate = true;

      // Dynamically wrap 1,800 sunlit golden pollen, chaff & evening firefly motes around player!
      const bOriginY = targetLy - 2.0;
      const shiftX = prevBreezeLx !== null ? clamp(targetLx - prevBreezeLx, -breezeHalfSpan, breezeHalfSpan) : 0;
      const shiftY = prevBreezeLy !== null ? clamp(bOriginY - prevBreezeLy, -breezeHeightSpan, breezeHeightSpan) : 0;
      const shiftZ = prevBreezeLz !== null ? clamp(targetLz - prevBreezeLz, -breezeHalfSpan, breezeHalfSpan) : 0;
      prevBreezeLx = targetLx;
      prevBreezeLy = bOriginY;
      prevBreezeLz = targetLz;

      breezePoints.position.set(targetLx, bOriginY, targetLz);

      const bAttr = breezeGeo.attributes.position;
      const bArr = bAttr.array;
      const windX = 2.25 + Math.sin(safeT * 0.42) * 0.85;
      const windZ = 1.35 + Math.cos(safeT * 0.35) * 0.65;
      const span2 = breezeHalfSpan * 2.0;
      for (let i = 0; i < breezeCount; i++) {
        const i3 = i * 3;
        const ph = breezePhase[i];
        const spd = breezeSpeed[i];
        let x = bArr[i3] - shiftX + (windX * spd + Math.sin(safeT * 1.3 + ph) * 0.55) * safeDt;
        let y = bArr[i3 + 1] - shiftY + Math.sin(safeT * 1.8 + ph) * 0.52 * safeDt;
        let z = bArr[i3 + 2] - shiftZ + (windZ * spd + Math.cos(safeT * 1.1 + ph) * 0.48) * safeDt;

        while (y < 0.3) y += breezeHeightSpan;
        while (y > breezeHeightSpan + 0.5) y -= breezeHeightSpan;
        while (x > breezeHalfSpan) x -= span2;
        while (x < -breezeHalfSpan) x += span2;
        while (z > breezeHalfSpan) z -= span2;
        while (z < -breezeHalfSpan) z += span2;

        bArr[i3] = x;
        bArr[i3 + 1] = y;
        bArr[i3 + 2] = z;
      }
      bAttr.needsUpdate = true;
      if (houseSys) houseSys.update(safeDt, safeT, playerPos);
    } else {
      prevBreezeLx = null;
      prevBreezeLy = null;
      prevBreezeLz = null;

      // Distance-cull Overworld harvest archway animation when player is far away
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - owX, playerPos.z - owZ) > 280) return;
      }
      owVortexMat.uniforms.uTime.value = safeT;
      beaconMat.uniforms.uTime.value = safeT;
      auraMat.uniforms.uTime.value = safeT;
      riceWindMat.uniforms.uTime.value = safeT;

      ringOuterMesh.rotation.z = safeT * 0.38;
      ringInnerMesh.rotation.z = -safeT * 0.62;
      ringInnerMesh.rotation.y = Math.sin(safeT * 0.70) * 0.14;

      updateLanterns(safeT);

      // Gentle drifting golden chaff motes on Overworld portal flanks
      const ocAttr = owChaffGeo.attributes.position;
      const oArr = ocAttr.array;
      for (let i = 0; i < owChaffCount; i++) {
        const i3 = i * 3;
        const ph = owChaffSeed[i];
        let x = oArr[i3] + (0.65 + Math.sin(safeT * 1.1 + ph) * 0.45) * safeDt;
        let y = oArr[i3 + 1] + Math.sin(safeT * 1.4 + ph) * 0.35 * safeDt;
        let z = oArr[i3 + 2] + Math.cos(safeT * 0.9 + ph) * 0.38 * safeDt;
        if (x > 14.5) x -= 29.0;
        else if (x < -14.5) x += 29.0;
        if (y < 0.6) y += 17.5;
        else if (y > 19.0) y -= 17.5;
        if (z > 8.5) z -= 17.0;
        else if (z < -8.5) z += 17.0;
        oArr[i3] = x;
        oArr[i3 + 1] = y;
        oArr[i3 + 2] = z;
      }
      ocAttr.needsUpdate = true;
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
      id: RICE_REALM_DEF.id,
      radius: RICE_REALM_DEF.radius,
      skyDomeRadius: 1480,
      portalHeight: Number(measuredPortalHeight.toFixed(2)),
      portalWidth: Number(measuredPortalWidth.toFixed(2)),
      returnPortalHeight: Number(measuredReturnHeight.toFixed(2)),
      portalDrawCalls: pStats.drawCalls,
      realmDrawCalls: rStats.drawCalls,
      drawEstimate: pStats.drawCalls + rStats.drawCalls,
      meshCount: pStats.meshes + rStats.meshes,
      instancedMeshCount: pStats.instanced + rStats.instanced,
      pointsCount: pStats.points + rStats.points,
      riceClusterCount: placedRice,
      hamletCount: 3,
      farmhouseCount: FARMHOUSE_DEFS.length,
      waterwheelCount: waterwheelDefs.length,
      bridgeCount: BRIDGE_DEFS.length,
      bambooCount: placedBamboo,
      haystackCount: haystackCoords.length,
      scarecrowCount: scarecrowCoords.length,
      peakCount,
      egretCount,
      breezeParticleCount: breezeCount,
      colliderCount: colliders.length,
      farmhouseRoofGrounded: farmhouseMeta.every((m) => m.roofEaveBottomY < m.wallTopY),
    };
  }

  function dispose() {
    if (houseSys) houseSys.dispose();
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

  // Run one initial tick on both portal & realm so instanced lanterns & egrets have valid initial matrices
  updateLanterns(0);
  updateEgrets(0);

  return {
    def: RICE_REALM_DEF,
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
