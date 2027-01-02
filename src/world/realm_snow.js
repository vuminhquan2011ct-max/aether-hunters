// Frostveil Glacial Snow World & Colossal Overworld Snow Teleport Portal
// Owns:
//  - 24.7m-tall Colossal Nordic Frost-Slate & Glacial Crystal Overworld Gate at (76, -62)
//  - 1,300m x 1,300m (radius = 650m) Explorable Frostveil Glacial Snow World at (-4000, 120, -4000)
//  - Dual-tier seamless high-res terrain + Central & NW frozen glacier lakes + timber footbridge & pier
//  - GLB mountain ranges around the perimeter, 520 snow-laden Nordic pines,
//    3 giant walk-under glacial ice arches, Colossal Glacial Ice Cathedral / Frozen Crystal Fortress,
//    4 frozen icefall cliffs, East lakeside chalet + NW Nordic Alpine Village (4 chalets + frost watchtower),
//    48 warm trail lanterns, 22m return portal, 1450m Polar Aurora Borealis sky dome,
//    2,000 live 3D player-centered snowfall flakes, full collisions, and clean disposal.
// GLSL Safety: pure multiplication only (strictly zero exponentiation builtins).

import {
  createRealmHouseSystem,
  appendHollowWallBoxParts,
  mergeColoredGeometries,
  pushColoredPart,
} from './realm_house_kit.js';

export const SNOW_REALM_DEF = {
  id: 'snow',
  name: 'Frostveil Snow Kingdom',
  shortName: 'Snow Realm',
  subtitle: 'Aurora Ice Peaks & Frozen Lake',
  portalTitle: 'SNOW REALM PORTAL',
  overworldX: 76,
  overworldZ: -62,
  overworldFacing: 0,
  centerX: -4000,
  centerZ: -4000,
  floorY: 120.0,
  radius: 650,
  spawnOffset: [0, 34],
  returnOffset: [0, 48],
  color: 0x62e8ff,
  secondary: 0xc2f6ff,
  hexCss: '#62e8ff',
  secCss: '#c2f6ff',
  atmosphere: {
    fogHex: 0x1e3554,
    skyTintHex: 0x264872,
    ambientHex: 0xbce6ff,
    fogBlend: 0.72,
    fogNear: 180,
    fogFar: 1050,
    sunColor: 0xdff2ff,
    sunIntensity: 1.35,
    hemiIntensity: 0.95,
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

function makeSnowTerrainTexture(THREE, repeat = 18) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xeef7ff, 0xcbe2f6, repeat, repeat);
  const { canvas, g } = c2d;

  g.fillStyle = '#edf6ff';
  g.fillRect(0, 0, 512, 512);

  // Sastrugi wind-carved snow ripples
  const rng = mulberry32(90210);
  for (let i = 0; i < 95; i++) {
    const y = rng() * 512;
    const amp = 4 + rng() * 14;
    const phase = rng() * Math.PI * 2;
    const isShadow = rng() > 0.42;
    g.strokeStyle = isShadow ? 'rgba(155, 192, 228, 0.24)' : 'rgba(255, 255, 255, 0.55)';
    g.lineWidth = 3 + rng() * 9;
    g.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const yy = y + Math.sin((x / 512) * Math.PI * 2 + phase) * amp;
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }

  // Subtle exposed slate micro-pebbles & frost drift grain
  for (let i = 0; i < 420; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1 + rng() * 3.5;
    g.fillStyle = rng() > 0.72 ? 'rgba(120, 152, 186, 0.14)' : 'rgba(255, 255, 255, 0.35)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Crisp diamond-dust ice sparkles
  for (let i = 0; i < 650; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const s = 0.7 + rng() * 1.6;
    g.fillStyle = rng() > 0.3 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(148, 240, 255, 0.75)';
    g.fillRect(x, y, s, s);
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

function makeFrozenLakeTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x82e6ff, 0x2a76a8, 4, 4);
  const { canvas, g } = c2d;

  const grad = g.createRadialGradient(256, 256, 20, 256, 256, 300);
  grad.addColorStop(0, '#58c8ec');
  grad.addColorStop(0.55, '#3b9fd1');
  grad.addColorStop(1, '#266da0');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle frozen air-bubble clouds under the ice
  const rng = mulberry32(44118);
  for (let i = 0; i < 80; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 10 + rng() * 34;
    const rg = g.createRadialGradient(x, y, 1, x, y, r);
    rg.addColorStop(0, 'rgba(215, 248, 255, 0.24)');
    rg.addColorStop(1, 'rgba(215, 248, 255, 0.0)');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // Deep translucent glacial stress cracks
  for (let i = 0; i < 42; i++) {
    let x = rng() * 512;
    let y = rng() * 512;
    let ang = rng() * Math.PI * 2;
    const steps = 4 + Math.floor(rng() * 7);
    g.strokeStyle = i % 3 === 0 ? 'rgba(235, 252, 255, 0.72)' : 'rgba(175, 238, 255, 0.42)';
    g.lineWidth = i % 4 === 0 ? 1.8 : 0.9;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < steps; s++) {
      ang += (rng() - 0.5) * 0.75;
      const len = 18 + rng() * 44;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // Bright frost-bloom flecks on top
  for (let i = 0; i < 320; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    g.fillStyle = 'rgba(240, 253, 255, 0.55)';
    g.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  tex.needsUpdate = true;
  return tex;
}

function makePortalBannerTexture(THREE, header, title, subline, accentHexCss, secHexCss) {
  const c2d = makeCanvas2D(512, 160);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x62e8ff, 0x102842);
  const { canvas, g } = c2d;

  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#0a1c34');
  bg.addColorStop(0.5, '#123254');
  bg.addColorStop(1, '#081628');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);

  // Subtle frost glow in center
  const glow = g.createRadialGradient(256, 80, 12, 256, 80, 240);
  glow.addColorStop(0, 'rgba(98, 232, 255, 0.24)');
  glow.addColorStop(1, 'rgba(98, 232, 255, 0.0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 160);

  // Ornate Nordic crystalline double border
  g.strokeStyle = accentHexCss;
  g.lineWidth = 4;
  g.strokeRect(8, 8, 496, 144);
  g.strokeStyle = secHexCss;
  g.lineWidth = 1.5;
  g.strokeRect(16, 16, 480, 128);

  // Corner crystal diamonds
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

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secHexCss;
  g.fillText(header, 256, 38);

  g.font = '800 30px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#04101e';
  g.fillText(title, 258, 82);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80);

  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = accentHexCss;
  g.fillText(subline, 256, 124);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSnowflakeParticleTexture(THREE) {
  const c2d = makeCanvas2D(64, 64);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xffffff, 0x9ceeff, 1, 1, true);
  const { canvas, g } = c2d;

  g.clearRect(0, 0, 64, 64);
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(225, 248, 255, 0.88)');
  grad.addColorStop(0.8, 'rgba(160, 232, 255, 0.26)');
  grad.addColorStop(1, 'rgba(160, 232, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY) ===== */

function createAuroraVortexMaterial(THREE, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(isReturn ? 0x2cffc2 : 0x52e6ff) },
      uColB: { value: new THREE.Color(isReturn ? 0x98ffe8 : 0xd0faff) },
      uColC: { value: new THREE.Color(isReturn ? 0x38b6ff : 0x7e6bff) },
      uCore: { value: new THREE.Color(isReturn ? 0x062a28 : 0x071a34) },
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
        // Gothic arched portal silhouette: slightly pointed top, flat base
        float archX = p.x * (1.0 + 0.16 * max(0.0, p.y));
        float r = length(vec2(archX, p.y));
        if (r > 1.0) discard;

        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        float sw1 = sin(angle * 3.0 - r * 10.5 + uTime * 2.4) * 0.5 + 0.5;
        float sw2 = sin(angle * 6.0 + r * 15.0 - uTime * 3.1) * 0.5 + 0.5;
        float sw3 = cos(angle * 4.0 - r * 7.5 + uTime * 1.7) * 0.5 + 0.5;
        float auroraWave = sin(p.x * 5.2 + sin(p.y * 3.4 - uTime * 1.4) * 1.6 + uTime * 1.3) * 0.5 + 0.5;

        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;
        float auroraSq = auroraWave * auroraWave;

        // Six-fold snowflake crystalline shimmer
        float flake = cos(angle * 6.0 + uTime * 0.45) * 0.5 + 0.5;
        float flakeSharp = flake * flake * flake * (1.0 - smoothstep(0.15, 0.78, r));

        float ringPulse = sin(r * 18.0 - uTime * 3.9) * 0.5 + 0.5;
        ringPulse = ringPulse * ringPulse;

        float coreMask = smoothstep(0.05, 0.55, r);
        float innerGlow = 1.0 - smoothstep(0.0, 0.46, r);
        float rim = smoothstep(0.58, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.55 + ringPulse * 0.35);
        swirlCol = mix(swirlCol, uColC, auroraSq * 0.36 * coreMask);

        vec3 col = mix(uCore, swirlCol, coreMask * (0.58 + 0.42 * sw1Sq));
        col += uColA * (sw3 * 0.25 + ringPulse * 0.20) * coreMask;
        col += uColB * (rim * 1.25 + innerGlow * innerGlow * 0.38 + flakeSharp * 0.42);
        col = min(col, vec3(1.52));

        float alpha = (0.78 + 0.20 * rim + 0.12 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

function createAuroraBeaconMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x48f2d8) },
      uColB: { value: new THREE.Color(0x62d8ff) },
      uColC: { value: new THREE.Color(0x9a6eff) },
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
        float yFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.26, 1.0, vUv.y));
        float cur1 = sin(vUv.x * 18.8495 + sin(vUv.y * 5.0 - uTime * 1.3) * 1.4 - uTime * 1.6) * 0.5 + 0.5;
        float cur2 = sin(vUv.x * 31.4159 - vUv.y * 8.0 + uTime * 2.1) * 0.5 + 0.5;
        float rib = cur1 * cur1 * 0.65 + cur2 * cur2 * 0.35;
        vec3 col = mix(uColA, uColB, rib * 0.65);
        col = mix(col, uColC, smoothstep(0.35, 0.95, vUv.y) * 0.65);
        col = min(col * (0.45 + 0.62 * rib), vec3(1.35));
        float alpha = yFade * (0.10 + 0.22 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
      }
    `,
  });
}

function createBrazierFlameMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColCore: { value: new THREE.Color(0xd8fbff) },
      uColMid: { value: new THREE.Color(0x4ee6ff) },
      uColTip: { value: new THREE.Color(0x3a6cff) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = uv.y * uv.y;
        p.x += sin(uTime * 5.2 + position.y * 3.5 + position.z * 2.0) * 0.12 * sway;
        p.z += cos(uTime * 4.6 + position.y * 3.1 + position.x * 2.0) * 0.12 * sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColCore;
      uniform vec3 uColMid;
      uniform vec3 uColTip;
      varying vec2 vUv;
      void main() {
        float y = clamp(vUv.y, 0.0, 1.0);
        float flick = sin(vUv.x * 12.5664 + y * 9.0 - uTime * 7.2) * 0.5 + 0.5;
        float body = (1.0 - smoothstep(0.45, 1.0, y)) * smoothstep(0.0, 0.15, y);
        vec3 col = mix(uColCore, uColMid, smoothstep(0.1, 0.55, y));
        col = mix(col, uColTip, smoothstep(0.55, 0.95, y));
        col = min(col * (0.85 + 0.45 * flick), vec3(1.45));
        float alpha = body * (0.55 + 0.40 * flick);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

function createFrostAuraDiscMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0x62e8ff) },
      uColB: { value: new THREE.Color(0xc2f6ff) },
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
        float spokes = cos(ang * 6.0 - uTime * 0.5) * 0.5 + 0.5;
        float spokeGlow = spokes * spokes * spokes * (1.0 - smoothstep(0.12, 0.85, r));
        float pulse = 0.78 + 0.22 * sin(uTime * 2.1 - r * 8.0);
        float soft = (1.0 - smoothstep(0.0, 1.0, r));
        vec3 col = mix(uColA, uColB, ring1 * 0.7 + spokeGlow * 0.5);
        float alpha = (soft * soft * 0.24 + ring1 * 0.45 + ring2 * 0.35 + spokeGlow * 0.25) * pulse;
        gl_FragColor = vec4(min(col, vec3(1.3)), clamp(alpha, 0.0, 0.75));
      }
    `,
  });
}

function createPolarAuroraSkyMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTopCol: { value: new THREE.Color(0x061024) },
      uMidCol: { value: new THREE.Color(0x142c50) },
      uBotCol: { value: new THREE.Color(0x2d5884) },
      uAuroraGreen: { value: new THREE.Color(0x36ffa8) },
      uAuroraCyan: { value: new THREE.Color(0x3ee8ff) },
      uAuroraViolet: { value: new THREE.Color(0xaa5cff) },
      uMoonDir: { value: new THREE.Vector3(-0.36, 0.52, -0.77).normalize() },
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
      uniform vec3 uAuroraGreen;
      uniform vec3 uAuroraCyan;
      uniform vec3 uAuroraViolet;
      uniform vec3 uMoonDir;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        // Rich arctic twilight-night dome gradient
        float lowerT = smoothstep(-0.35, 0.06, h);
        float midT = smoothstep(-0.02, 0.28, h);
        float topT = smoothstep(0.18, 0.82, h);
        vec3 col = mix(uBotCol * 0.45, uBotCol, lowerT);
        col = mix(col, uMidCol, midT);
        col = mix(col, uTopCol, topT);

        // Subtle glacial horizon mist glow
        float horizBand = 1.0 - smoothstep(0.0, 0.22, abs(h - 0.03));
        col += vec3(0.10, 0.22, 0.34) * horizBand * horizBand * 0.55;

        // Crisp polar starfield in upper sky
        if (h > 0.06) {
          float az = atan(d.x, d.z);
          vec2 starUv1 = vec2(az * 26.0, h * 34.0);
          vec2 cell1 = floor(starUv1);
          vec2 f1 = fract(starUv1) - 0.5;
          float rnd1 = hash21(cell1);
          if (rnd1 > 0.86) {
            float dist1 = length(f1);
            float star1 = smoothstep(0.18, 0.02, dist1);
            float tw1 = 0.65 + 0.35 * sin(uTime * (2.2 + rnd1 * 3.0) + rnd1 * 50.0);
            col += vec3(0.82, 0.93, 1.0) * star1 * star1 * tw1 * smoothstep(0.06, 0.26, h) * 0.95;
          }

          vec2 starUv2 = vec2(az * 54.0 + 13.7, h * 68.0);
          vec2 cell2 = floor(starUv2);
          vec2 f2 = fract(starUv2) - 0.5;
          float rnd2 = hash21(cell2);
          if (rnd2 > 0.90) {
            float dist2 = length(f2);
            float star2 = smoothstep(0.22, 0.03, dist2);
            col += vec3(0.68, 0.86, 1.0) * star2 * star2 * smoothstep(0.10, 0.35, h) * 0.55;
          }
        }

        // Pale polar moon + icy halo
        float moonDot = max(0.0, dot(d, uMoonDir));
        float m2 = moonDot * moonDot;
        float m4 = m2 * m2;
        float m8 = m4 * m4;
        float m16 = m8 * m8;
        float moonDisc = smoothstep(0.9982, 0.9994, moonDot);
        col += vec3(0.55, 0.82, 1.0) * m16 * 0.35;
        col += vec3(0.92, 0.97, 1.0) * moonDisc * 1.15;

        // Two shimmering multi-colored Aurora Borealis curtains sweeping overhead
        if (h > 0.04) {
          vec2 skyP = d.xz / (h + 0.28);

          // Curtain 1: grand northern arc (emerald -> electric cyan -> violet crest)
          float wave1 = sin(skyP.x * 1.35 + uTime * 0.24) * 0.48
                      + sin(skyP.x * 2.90 - uTime * 0.38) * 0.18;
          float band1Dist = abs((skyP.y + 0.88) - wave1);
          float band1 = 1.0 - smoothstep(0.0, 0.52, band1Dist);
          float rays1 = sin(skyP.x * 13.5 + wave1 * 6.0 + uTime * 0.85) * 0.5 + 0.5;
          float rays1B = sin(skyP.x * 24.0 - uTime * 1.15 + skyP.y * 4.0) * 0.5 + 0.5;
          float curtain1 = band1 * band1 * (0.42 + 0.58 * (rays1 * rays1 * 0.65 + rays1B * rays1B * 0.35));
          float alt1 = smoothstep(0.08, 0.26, h) * (1.0 - smoothstep(0.62, 0.92, h));
          vec3 aurCol1 = mix(uAuroraGreen, uAuroraCyan, smoothstep(0.16, 0.42, h));
          aurCol1 = mix(aurCol1, uAuroraViolet, smoothstep(0.40, 0.68, h));
          col += aurCol1 * curtain1 * alt1 * 1.08;

          // Curtain 2: secondary ribbon drifting higher across east-west polar zenith
          float wave2 = cos(skyP.x * 1.05 - uTime * 0.19 + 1.2) * 0.55
                      + sin(skyP.x * 2.35 + uTime * 0.31) * 0.22;
          float band2Dist = abs((skyP.y - 0.32) - wave2);
          float band2 = 1.0 - smoothstep(0.0, 0.48, band2Dist);
          float rays2 = sin(skyP.x * 11.0 - wave2 * 5.0 - uTime * 0.72) * 0.5 + 0.5;
          float curtain2 = band2 * band2 * (0.38 + 0.62 * rays2 * rays2);
          float alt2 = smoothstep(0.14, 0.36, h) * (1.0 - smoothstep(0.68, 0.95, h));
          vec3 aurCol2 = mix(uAuroraCyan, uAuroraGreen, rays2 * 0.55);
          aurCol2 = mix(aurCol2, uAuroraViolet, smoothstep(0.38, 0.72, h) * 0.85);
          col += aurCol2 * curtain2 * alt2 * 0.82;
        }

        col = min(col, vec3(1.55));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/* ===== ANALYTICAL FROSTVEIL TERRAIN & FOOTBRIDGE HEIGHT ===== */

const LAKE_CX = 0;
const LAKE_CZ = -14;
const LAKE_ICE_Y = 0.05;

const NW_LAKE_CX = -330;
const NW_LAKE_CZ = -185;
const NW_LAKE_ICE_Y = 8.2;

const VILLAGE_CX = -220;
const VILLAGE_CZ = -210;
const VILLAGE_BASE_H = 11.2;

const CATHEDRAL_CX = 240;
const CATHEDRAL_CZ = -290;
const CATHEDRAL_BASE_H = 18.5;

const SW_ARCH_CX = -190;
const SW_ARCH_CZ = 160;
const SW_ARCH_ROT = 0.65;
const SW_ARCH_BASE_H = 8.5;

const SE_ARCH_CX = 260;
const SE_ARCH_CZ = 140;
const SE_ARCH_ROT = -0.58;
const SE_ARCH_BASE_H = 10.5;

const BRIDGE_X = -30;
const BRIDGE_Z_MIN = -9.0;
const BRIDGE_Z_MAX = 5.0;
const BRIDGE_Z_MID = -2.0;
const BRIDGE_HALF_W = 1.85;

const NW_PIER_X_MIN = -280.0;
const NW_PIER_X_MAX = -261.0;
const NW_PIER_Z = -195.0;
const NW_PIER_HALF_W = 2.1;

function bridgeDeckLocalH(lx, lz) {
  if (Math.abs(lx - BRIDGE_X) > BRIDGE_HALF_W) return null;
  if (lz < BRIDGE_Z_MIN || lz > BRIDGE_Z_MAX) return null;
  const u = (lz - BRIDGE_Z_MIN) / (BRIDGE_Z_MAX - BRIDGE_Z_MIN); // 0..1
  const arch = Math.sin(u * Math.PI);
  return 0.48 + arch * 1.32;
}

function nwPierDeckLocalH(lx, lz) {
  if (Math.abs(lz - NW_PIER_Z) > NW_PIER_HALF_W) return null;
  if (lx < NW_PIER_X_MIN || lx > NW_PIER_X_MAX) return null;
  const deckY = NW_LAKE_ICE_Y + 0.92;
  if (lx > -265.0) {
    const t = clamp((lx - (-265.0)) / 4.0, 0, 1);
    return lerp(deckY, NW_LAKE_ICE_Y + 1.55, t);
  }
  return deckY;
}

function cathedralDaisLocalH(lx, lz) {
  const dx = lx - CATHEDRAL_CX;
  const dz = lz - CATHEDRAL_CZ;
  const d = Math.hypot(dx, dz);
  if (d > 38.0) return null;
  const topY = CATHEDRAL_BASE_H + 1.35;
  if (d <= 28.0) return topY;
  const t = 1.0 - smoothstep(28.0, 37.5, d);
  return lerp(CATHEDRAL_BASE_H, topY, t);
}

function localTerrainH(lx, lz) {
  const r = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);

  // Rolling snowdrifts & sculpted inner hills (preserved seamlessly for r <= 145m)
  const drift1 = Math.sin(lx * 0.055 + lz * 0.032) * 1.65 + Math.cos(lx * 0.028 - lz * 0.062) * 1.35;
  const drift2 = Math.sin(lx * 0.12 - lz * 0.095 + 0.7) * 0.48 + Math.cos(lx * 0.085 + lz * 0.11) * 0.38;
  const midHills =
    smoothstep(38, 108, r) *
    (4.6 + Math.sin(lx * 0.042 - lz * 0.036) * 2.8 + Math.cos(lx * 0.035 + lz * 0.048) * 2.2);

  // Sweeping outer alpine snow valleys & scenic mountain passes (r = 118..560m)
  const outerBlend = smoothstep(118, 205, r);
  const valleyWaves =
    Math.sin(lx * 0.011 + lz * 0.0085) * 6.8 +
    Math.cos(lx * 0.0078 - lz * 0.012 + 0.9) * 5.8 +
    Math.sin((lx + lz) * 0.018) * 2.6 +
    Math.cos((lx - lz) * 0.015 - 0.6) * 2.2;

  // 4 scenic mountain pass corridors radiating toward NW, NE, SW, SE landmarks
  const corridorCos = 0.5 + 0.5 * Math.cos(ang * 4.0 + Math.PI);
  const corridorCut = outerBlend * (1.0 - smoothstep(460, 590, r)) * corridorCos * 5.2;
  const outerValleys = outerBlend * (9.5 + valleyWaves) - corridorCut;

  // Dramatic rising alpine foothills (+8..+75m) toward the outer perimeter (r = 410..650..760m)
  const foothillRidge =
    0.72 +
    0.26 * Math.sin(ang * 6.0 + 0.55) +
    0.18 * Math.cos(ang * 11.0 - 0.8) +
    0.12 * Math.sin(lx * 0.022 - lz * 0.019);
  const outerFoothills = smoothstep(410, 650, r) * (50.0 * foothillRidge);
  const outerSkirt = smoothstep(640, 760, r) * 34.0;

  const innerFineScale = 1.0 - 0.35 * smoothstep(220, 480, r);
  let h =
    1.9 +
    drift1 * innerFineScale +
    drift2 * innerFineScale +
    midHills +
    outerValleys +
    outerFoothills +
    outerSkirt;

  // Central Frozen Glacier Lake Basin around (0, -14)
  if (r < 95.0) {
    const dlx = lx - LAKE_CX;
    const dlz = lz - LAKE_CZ;
    const lakeAng = Math.atan2(dlz, dlx);
    const lakeRad = 32.5 + 2.4 * Math.sin(lakeAng * 3.0 + 0.4) + 1.3 * Math.cos(lakeAng * 5.0 - 0.8);
    const lakeDist = Math.hypot(dlx / 1.12, dlz / 0.94);
    const lakeFactor = 1.0 - smoothstep(lakeRad - 6.5, lakeRad + 9.5, lakeDist);
    const basinDepth = -1.65 + smoothstep(0, lakeRad, lakeDist) * 1.35;
    h = lerp(h, basinDepth, lakeFactor);

    // Western Frozen Glacial Inlet running under the Arched Timber Footbridge at (-30, -2)
    const inletDx = (lx - (-31.5)) / 14.0;
    const inletDz = (lz - BRIDGE_Z_MID) / 4.2;
    const inletDist = Math.hypot(inletDx, inletDz);
    const inletFactor = 1.0 - smoothstep(0.65, 1.35, inletDist);
    h = lerp(h, -0.95, inletFactor * 0.92);

    // Smooth bridge abutment banks at (-30, -9) and (-30, +5) so bridge ends meet snow seamlessly
    const abutN = 1.0 - smoothstep(2.2, 6.2, Math.hypot(lx - BRIDGE_X, lz - (BRIDGE_Z_MIN - 1.2)));
    const abutS = 1.0 - smoothstep(2.2, 6.2, Math.hypot(lx - BRIDGE_X, lz - (BRIDGE_Z_MAX + 1.2)));
    h = lerp(h, 0.52, Math.max(abutN, abutS) * 0.88);

    // Smooth Promenade & Portal Plaza from Return Portal (0, 48) -> Spawn (0, 34) -> Overlook (0, 18)
    if (lz > 12 && lz < 62) {
      const promW = 1.0 - smoothstep(6.0, 16.5, Math.abs(lx));
      const promZ = smoothstep(14.0, 21.0, lz) * (1.0 - smoothstep(54.0, 61.0, lz));
      const promMask = promW * promZ;
      const promT = clamp((lz - 18.0) / 30.0, 0, 1);
      const promTarget = lerp(0.42, 1.85, smoothstep(0, 1, promT));
      h = lerp(h, promTarget, promMask);
    }

    // Return Portal level plaza around (0, 48)
    const retDist = Math.hypot(lx, lz - 48);
    const retMask = 1.0 - smoothstep(8.5, 16.0, retDist);
    h = lerp(h, 1.85, retMask);

    // Cozy Alpine Chalet Shelf around (+32, -8) overlooking the east lakeshore
    const chDist = Math.hypot(lx - 32, lz - (-8));
    const chMask = 1.0 - smoothstep(8.8, 16.8, chDist);
    h = lerp(h, 1.62, chMask);

    // Clear Walk-Under Pass beneath the Towering Natural Glacier Arch at (0, -52)
    const archPassW = 1.0 - smoothstep(7.5, 13.5, Math.abs(lx));
    const archPassZ = 1.0 - smoothstep(10.0, 22.0, Math.abs(lz - (-54)));
    const archPassMask = archPassW * archPassZ;
    h = lerp(h, 0.45 + smoothstep(-44, -68, lz) * 1.15, archPassMask * 0.92);

    // Dramatic glacier bluffs anchoring the left & right piers of the Natural Ice Arch
    const bluffL = 1.0 - smoothstep(5.0, 18.0, Math.hypot(lx - (-19), lz - (-54)));
    const bluffR = 1.0 - smoothstep(5.0, 18.0, Math.hypot(lx - 19, lz - (-54)));
    h += (bluffL + bluffR) * 6.8;
  }

  // Second Frozen Glacial Basin in the Northwest around (-330, -185)
  const nwDx = lx - NW_LAKE_CX;
  const nwDz = lz - NW_LAKE_CZ;
  const nwRough = Math.hypot(nwDx, nwDz);
  if (nwRough < 102.0) {
    const nwAng = Math.atan2(nwDz, nwDx);
    const nwRad = 54.0 + 4.8 * Math.sin(nwAng * 3.0 - 0.5) + 2.6 * Math.cos(nwAng * 5.0 + 0.9);
    const nwDist = Math.hypot(nwDx / 1.14, nwDz / 0.92);
    if (nwDist < nwRad + 26.0) {
      const bankRing =
        smoothstep(nwRad - 4.0, nwRad + 10.0, nwDist) *
        (1.0 - smoothstep(nwRad + 12.0, nwRad + 26.0, nwDist));
      const bankTarget = Math.max(h, NW_LAKE_ICE_Y + 3.2);
      h = lerp(h, bankTarget, bankRing * 0.85);

      const nwLakeFactor = 1.0 - smoothstep(nwRad - 9.0, nwRad + 11.0, nwDist);
      const nwDepth = NW_LAKE_ICE_Y - 2.4 + smoothstep(0, nwRad, nwDist) * 1.9;
      h = lerp(h, nwDepth, nwLakeFactor);
    }
  }

  // Second Frozen Alpine Nordic Village / Mountain Outpost Terrace around (-220, -210)
  const vDist = Math.hypot(lx - VILLAGE_CX, lz - VILLAGE_CZ);
  if (vDist < 62.0) {
    const vMask = 1.0 - smoothstep(32.0, 62.0, vDist);
    h = lerp(h, VILLAGE_BASE_H, vMask * 0.92);
  }

  // Colossal Glacial Ice Cathedral / Frozen Crystal Fortress Plateau around (+240, -290)
  const catDist = Math.hypot(lx - CATHEDRAL_CX, lz - CATHEDRAL_CZ);
  if (catDist < 76.0) {
    const catMask = 1.0 - smoothstep(42.0, 76.0, catDist);
    h = lerp(h, CATHEDRAL_BASE_H, catMask * 0.94);
  }

  // Walk-Under Glacial Ice Arch #2 (SW Pass) at (-190, +160)
  const swDx = lx - SW_ARCH_CX;
  const swDz = lz - SW_ARCH_CZ;
  if (Math.hypot(swDx, swDz) < 54.0) {
    const c = Math.cos(-SW_ARCH_ROT);
    const s = Math.sin(-SW_ARCH_ROT);
    const u = swDx * c - swDz * s;
    const v = swDx * s + swDz * c;
    const passW = 1.0 - smoothstep(10.5, 18.0, Math.abs(u));
    const passZ = 1.0 - smoothstep(14.0, 30.0, Math.abs(v));
    h = lerp(h, SW_ARCH_BASE_H, passW * passZ * 0.92);
    const bL = 1.0 - smoothstep(6.0, 20.0, Math.hypot(u + 21.0, v));
    const bR = 1.0 - smoothstep(6.0, 20.0, Math.hypot(u - 21.0, v));
    h += (bL + bR) * 8.5;
  }

  // Walk-Under Glacial Ice Arch #3 (SE Pass) at (+260, +140)
  const seDx = lx - SE_ARCH_CX;
  const seDz = lz - SE_ARCH_CZ;
  if (Math.hypot(seDx, seDz) < 56.0) {
    const c = Math.cos(-SE_ARCH_ROT);
    const s = Math.sin(-SE_ARCH_ROT);
    const u = seDx * c - seDz * s;
    const v = seDx * s + seDz * c;
    const passW = 1.0 - smoothstep(11.0, 19.0, Math.abs(u));
    const passZ = 1.0 - smoothstep(14.0, 30.0, Math.abs(v));
    h = lerp(h, SE_ARCH_BASE_H, passW * passZ * 0.92);
    const bL = 1.0 - smoothstep(6.0, 21.0, Math.hypot(u + 22.0, v));
    const bR = 1.0 - smoothstep(6.0, 21.0, Math.hypot(u - 22.0, v));
    h += (bL + bR) * 9.0;
  }

  return Number.isFinite(h) ? h : 1.5;
}

// Both GLBs are 362 x 362 height fields split across several primitives.
// UVs index the original grid; use the node transforms for elevation.
function buildSnowRanges(THREE, model, isPeak) {
  const grid = 362;
  const heights = new Float32Array(grid * grid);
  const point = new THREE.Vector3();
  model.updateMatrixWorld(true);
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { position, uv } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = Math.round(uv.getX(i) * (grid - 1));
      const z = Math.round(uv.getY(i) * (grid - 1));
      heights[z * grid + x] = point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y;
    }
  });

  // Sample roughly every third vertex. Mirror alternate sectors so their shared
  // borders match in both elevation and texture, including the last/first seam.
  const sectors = 8;
  // Place individual summits over the four low passes of the continuous ring.
  const summits = [-0.30, 1.58, 3.71, 5.50];
  return Array.from({ length: isPeak ? summits.length : sectors }, (_, sector) => {
    const geo = new THREE.PlaneGeometry(1, 1, 120, 120);
    const { position, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = uv.getX(i);
      const arc = isPeak ? summits[sector] + (t - 0.5) * 0.82 : sector + t - 0.35;
      const angle = arc * 2 * Math.PI / sectors;
      const u = sector % 2 ? 1 - t : t;
      const v = uv.getY(i);
      const col = Math.round(u * (grid - 1));
      const row = Math.round(v * (grid - 1));
      const elevation = heights[row * grid + col];
      const radius = SNOW_REALM_DEF.radius + v * (isPeak ? 365 : 490);
      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius;
      const relief = 1850 + 300 * Math.cos(angle) + 260 * Math.sin(5 * angle);
      // The individual mountain is authored in metres, the range in unit space.
      const summit = isPeak ? 85 + elevation * (1.35 + 0.25 * Math.cos(angle)) : 123 + elevation * relief;
      // Bury the square cut edges without changing any walkable ground.
      const foot = v < 0.14 ? localTerrainH(x, z) - 10 : 0;
      const y = lerp(foot, summit, smoothstep(0, 0.14, v)) * (1 - smoothstep(0.92, 1, v));
      const side = isPeak ? smoothstep(0, 0.15, Math.min(t, 1 - t)) : 1;
      position.setXYZ(i, x, lerp(-40, y, side), z);
      uv.setX(i, u);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/* ===== MAIN FACTORY ===== */

export function createSnowRealm(ctx = {}) {
  const { THREE, scene, groundY, toon } = ctx;
  if (!THREE) throw new Error('createSnowRealm requires ctx.THREE');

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

  const owX = SNOW_REALM_DEF.overworldX;
  const owZ = SNOW_REALM_DEF.overworldZ;
  const rawOwY = typeof groundY === 'function' ? groundY(owX, owZ) : 7.2;
  const owY = Number.isFinite(rawOwY) ? rawOwY : 7.2;

  const rawAppY = typeof groundY === 'function' ? groundY(owX, owZ + 18) : owY;
  const appY = Number.isFinite(rawAppY) ? rawAppY : owY;

  const cX = SNOW_REALM_DEF.centerX;
  const cZ = SNOW_REALM_DEF.centerZ;
  const fY = SNOW_REALM_DEF.floorY;
  const realmRadius = SNOW_REALM_DEF.radius;

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - owX;
    const lz = z - owZ;
    const d = Math.hypot(lx, lz);
    if (d > 11.8) return null;

    const baseTerrain = typeof groundY === 'function' ? groundY(x, z) : owY;
    const safeBase = Number.isFinite(baseTerrain) ? baseTerrain : owY;

    // Grand south-facing frost-stone staircase (zLocal = 4.2..11.2, |xLocal| <= 4.8)
    if (lz >= 3.8 && lz <= 11.4 && Math.abs(lx) <= 5.2) {
      const sideBlend = 1.0 - smoothstep(4.2, 5.2, Math.abs(lx));
      const stairT = 1.0 - smoothstep(4.4, 11.0, lz); // 1 at top, 0 at bottom
      const stairY = lerp(safeBase, owY + 0.80, stairT);
      return lerp(safeBase, stairY, sideBlend);
    }

    // Main octagonal dais platform (flat top y = owY + 0.80 within r <= 6.2, smooth ramp out to 10.6)
    if (d <= 6.2) return owY + 0.80;
    if (d <= 10.8) {
      const t = 1.0 - smoothstep(6.2, 10.8, d);
      return lerp(safeBase, owY + 0.80, t);
    }
    return null;
  }

  let houseSys = null;

  function floorAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - cX;
    const lz = z - cZ;
    const dist = Math.hypot(lx, lz);
    if (dist > realmRadius + 40) return null;

    const th = localTerrainH(lx, lz);
    let surf = dist < 76.0 ? Math.max(LAKE_ICE_Y, th) : th;

    // Second Frozen Glacial Basin ice surface around (-330, -185)
    if (Math.hypot(lx - NW_LAKE_CX, lz - NW_LAKE_CZ) < 69.0) {
      if (NW_LAKE_ICE_Y > surf) surf = NW_LAKE_ICE_Y;
    }

    const bH = bridgeDeckLocalH(lx, lz);
    if (bH !== null && bH > surf) {
      surf = bH;
    }

    const pierH = nwPierDeckLocalH(lx, lz);
    if (pierH !== null && pierH > surf) {
      surf = pierH;
    }

    const catDaisH = cathedralDaisLocalH(lx, lz);
    if (catDaisH !== null && catDaisH > surf) {
      surf = catDaisH;
    }

    // Smoothly walkable Return Portal dais & north-facing stairs at (0, 48)
    const rlx = lx - SNOW_REALM_DEF.returnOffset[0];
    const rlz = SNOW_REALM_DEF.returnOffset[1] - lz; // positive toward -Z (stair direction)
    const rDist = Math.hypot(rlx, rlz);
    if (rDist <= 10.6) {
      const daisTopH = localTerrainH(SNOW_REALM_DEF.returnOffset[0], SNOW_REALM_DEF.returnOffset[1]) + 0.78;
      let portalH = surf;
      if (rlz >= 3.4 && rlz <= 10.2 && Math.abs(rlx) <= 4.7) {
        const sideBlend = 1.0 - smoothstep(3.8, 4.7, Math.abs(rlx));
        const stairT = 1.0 - smoothstep(3.9, 9.9, rlz);
        portalH = lerp(surf, lerp(surf, daisTopH, stairT), sideBlend);
      } else if (rDist <= 5.6) {
        portalH = daisTopH;
      } else if (rDist <= 9.6) {
        portalH = lerp(surf, daisTopH, 1.0 - smoothstep(5.6, 9.6, rDist));
      }
      if (portalH > surf) surf = portalH;
    }

    let worldY = Number.isFinite(fY + surf) ? fY + surf : fY + 1.5;
    if (houseSys) {
      const hy = houseSys.floorAt(x, z, feetY);
      if (hy !== null && hy > worldY) worldY = hy;
    }
    return worldY;
  }

  const overworldPos = { x: owX, y: owY, z: owZ };
  const approachPos = { x: owX, y: appY, z: owZ + 18, face: Math.PI };
  const spawnX = cX + SNOW_REALM_DEF.spawnOffset[0];
  const spawnZ = cZ + SNOW_REALM_DEF.spawnOffset[1];
  const spawnPos = { x: spawnX, y: floorAt(spawnX, spawnZ), z: spawnZ, face: Math.PI };
  const returnX = cX + SNOW_REALM_DEF.returnOffset[0];
  const returnZ = cZ + SNOW_REALM_DEF.returnOffset[1];
  const returnPos = { x: returnX, y: floorAt(returnX, returnZ), z: returnZ };

  /* ===== SHARED MATERIALS & TEXTURES ===== */

  const snowTex = trackTex(makeSnowTerrainTexture(THREE, 18));
  const outerSnowTex = trackTex(makeSnowTerrainTexture(THREE, 76));
  const iceLakeTex = trackTex(makeFrozenLakeTexture(THREE));
  const flakeTex = trackTex(makeSnowflakeParticleTexture(THREE));

  const nordicSlateMat = makeToonOrStd(0x3a4d68, { roughness: 0.82, metalness: 0.08 });
  const crispSnowMat = makeToonOrStd(0xf2f8ff, { roughness: 0.72, metalness: 0.02 });
  const glacialCrystalMat = makeStdMat({
    color: 0x74e8ff,
    emissive: 0x16648c,
    emissiveIntensity: 0.42,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.86,
  });
  const glacierSolidIceMat = makeStdMat({
    color: 0x62d6f8,
    emissive: 0x124e76,
    emissiveIntensity: 0.34,
    roughness: 0.18,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const runeGlowMat = makeStdMat({
    color: 0x8ef5ff,
    emissive: 0x3ce4ff,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.1,
  });
  const returnCrystalMat = makeStdMat({
    color: 0x48ffd0,
    emissive: 0x169e7c,
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });

  /* ===== HELPER: BUILD COLOSSAL FROST PORTAL ARCHITECTURE ===== */

  function buildPortalGate(isReturn) {
    const scale = isReturn ? 0.90 : 1.0;
    const stoneParts = [];
    const snowParts = [];
    const crystalParts = [];
    const runeParts = [];

    // 1. Deep stone footing & grand octagonal dais (y = -3.5..+0.8)
    const daisBase = new THREE.CylinderGeometry(7.2 * scale, 8.6 * scale, 4.3, 8);
    pushTransformedPart(THREE, stoneParts, daisBase, { y: -1.35 });
    daisBase.dispose();

    const daisTop = new THREE.CylinderGeometry(6.4 * scale, 7.1 * scale, 0.36, 8);
    pushTransformedPart(THREE, stoneParts, daisTop, { y: 0.62 });
    daisTop.dispose();

    // Snow-frosted outer rim of dais
    const daisSnow = new THREE.CylinderGeometry(6.7 * scale, 7.0 * scale, 0.14, 8);
    pushTransformedPart(THREE, snowParts, daisSnow, { y: 0.78 });
    daisSnow.dispose();

    // Grand south-facing stone staircase (for Overworld gate, facing +Z; for Return gate, facing +Z in local before PI rotation)
    const stepCount = 6;
    for (let s = 0; s < stepCount; s++) {
      const w = (8.8 - s * 0.22) * scale;
      const stepD = 1.25 * scale;
      const stepY = 0.72 - s * 0.15;
      const stepZ = (4.8 + s * 1.05) * scale;
      const stepGeo = new THREE.BoxGeometry(w, 0.42 + (stepCount - s) * 0.12, stepD);
      pushTransformedPart(THREE, stoneParts, stepGeo, { y: stepY - 0.18, z: stepZ });
      stepGeo.dispose();
    }
    // Flanking stair cheek walls + snow caps
    for (const side of [-1, 1]) {
      const cheek = new THREE.BoxGeometry(0.85 * scale, 1.15 * scale, 6.8 * scale);
      pushTransformedPart(THREE, stoneParts, cheek, {
        x: side * 4.55 * scale,
        y: 0.35 * scale,
        z: 7.4 * scale,
        rx: 0.12,
      });
      cheek.dispose();

      const cheekSnow = new THREE.BoxGeometry(0.92 * scale, 0.22 * scale, 6.85 * scale);
      pushTransformedPart(THREE, snowParts, cheekSnow, {
        x: side * 4.55 * scale,
        y: 0.96 * scale,
        z: 7.4 * scale,
        rx: 0.12,
      });
      cheekSnow.dispose();
    }

    // 2. Twin Colossal Nordic Frost-Slate Pillars & Flying Buttresses (width ~18.6m, rising to 20.5m)
    const pillarX = 6.5 * scale;
    for (const side of [-1, 1]) {
      // Heavy pedestal plinth
      const plinth = new THREE.BoxGeometry(3.2 * scale, 2.8 * scale, 3.6 * scale);
      pushTransformedPart(THREE, stoneParts, plinth, { x: side * pillarX, y: 2.1 * scale });
      plinth.dispose();

      // Main towering chamfered/octagonal shaft
      const shaft = new THREE.CylinderGeometry(1.18 * scale, 1.62 * scale, 15.6 * scale, 8);
      pushTransformedPart(THREE, stoneParts, shaft, { x: side * pillarX, y: 11.2 * scale });
      shaft.dispose();

      // Gothic stepped buttress wings extending outward to x = +-9.2m
      const wingLo = new THREE.BoxGeometry(2.1 * scale, 9.6 * scale, 2.2 * scale);
      pushTransformedPart(THREE, stoneParts, wingLo, {
        x: side * (pillarX + 1.85 * scale),
        y: 5.5 * scale,
        rz: side * 0.08,
      });
      wingLo.dispose();

      const wingMid = new THREE.BoxGeometry(1.4 * scale, 7.2 * scale, 1.65 * scale);
      pushTransformedPart(THREE, stoneParts, wingMid, {
        x: side * (pillarX + 1.55 * scale),
        y: 12.6 * scale,
        rz: side * 0.14,
      });
      wingMid.dispose();

      // Pillar capital cornice + snow ledge
      const cap = new THREE.BoxGeometry(3.1 * scale, 1.2 * scale, 3.1 * scale);
      pushTransformedPart(THREE, stoneParts, cap, { x: side * pillarX, y: 19.2 * scale });
      cap.dispose();

      const capSnow = new THREE.BoxGeometry(3.25 * scale, 0.34 * scale, 3.25 * scale);
      pushTransformedPart(THREE, snowParts, capSnow, { x: side * pillarX, y: 19.95 * scale });
      capSnow.dispose();

      const wingSnow = new THREE.BoxGeometry(2.25 * scale, 0.32 * scale, 2.35 * scale);
      pushTransformedPart(THREE, snowParts, wingSnow, {
        x: side * (pillarX + 1.9 * scale),
        y: 10.4 * scale,
      });
      wingSnow.dispose();

      // Glowing inlaid vertical Nordic rune strip on front & back of pillar
      for (const fz of [-1, 1]) {
        const runeStrip = new THREE.BoxGeometry(0.28 * scale, 13.8 * scale, 0.18 * scale);
        pushTransformedPart(THREE, runeParts, runeStrip, {
          x: side * pillarX,
          y: 10.8 * scale,
          z: fz * 1.38 * scale,
        });
        runeStrip.dispose();
      }

      // Towering side glacial crystal pinnacles (reaching ~22.6m)
      const sideSpire = new THREE.ConeGeometry(1.05 * scale, 5.2 * scale, 6);
      pushTransformedPart(THREE, crystalParts, sideSpire, {
        x: side * pillarX,
        y: 22.1 * scale,
        rz: -side * 0.05,
      });
      sideSpire.dispose();

      // Dramatic outward jutting ice crystals along buttresses
      const cHeights = [4.5, 9.2, 14.5, 18.2];
      for (let k = 0; k < cHeights.length; k++) {
        const cLen = (3.4 - k * 0.35) * scale;
        const cRad = (0.58 - k * 0.06) * scale;
        const shard = new THREE.ConeGeometry(cRad, cLen, 5);
        pushTransformedPart(THREE, crystalParts, shard, {
          x: side * (pillarX + (2.3 - k * 0.25) * scale),
          y: cHeights[k] * scale,
          z: (k % 2 === 0 ? 0.45 : -0.45) * scale,
          rz: -side * (0.42 + k * 0.08),
          rx: (k % 2 === 0 ? 0.15 : -0.15),
        });
        shard.dispose();
      }
    }

    // 3. Sweeping Gothic Stone Arch + Jagged Glacial Crystal Archway
    const archSegments = 14;
    for (let i = 0; i <= archSegments; i++) {
      const u = i / archSegments; // 0..1
      const ang = lerp(Math.PI, 0, u);
      const peakLift = Math.sin(u * Math.PI);
      const ax = Math.cos(ang) * 6.45 * scale;
      const ay = (14.4 + Math.sin(ang) * 5.8 + peakLift * peakLift * 1.45) * scale;
      const tilt = ang - Math.PI * 0.5;

      // Stone voussoir block
      const voussoir = new THREE.BoxGeometry(1.65 * scale, 1.85 * scale, 2.25 * scale);
      pushTransformedPart(THREE, stoneParts, voussoir, {
        x: ax,
        y: ay,
        rz: tilt * 0.72,
      });
      voussoir.dispose();

      // Thick snow blanket crowning the upper arch
      if (i >= 2 && i <= archSegments - 2) {
        const archSnow = new THREE.BoxGeometry(1.75 * scale, 0.36 * scale, 2.38 * scale);
        pushTransformedPart(THREE, snowParts, archSnow, {
          x: ax,
          y: ay + 1.04 * scale,
          rz: tilt * 0.72,
        });
        archSnow.dispose();
      }

      // Inner faceted glacial crystal rib framing the vortex
      const crystalRib = new THREE.OctahedronGeometry(0.92 * scale, 0);
      pushTransformedPart(THREE, crystalParts, crystalRib, {
        x: ax * 0.90,
        y: ay - 0.92 * scale,
        sx: 0.95,
        sy: 1.55,
        sz: 1.05,
        rz: tilt * 0.85,
      });
      crystalRib.dispose();

      // Hanging icicles underneath the arch soffit
      if (i >= 3 && i <= archSegments - 3) {
        const icicleLen = (1.2 + (i % 3) * 0.55) * scale;
        const icicle = new THREE.ConeGeometry(0.18 * scale, icicleLen, 5);
        pushTransformedPart(THREE, crystalParts, icicle, {
          x: ax * 0.86,
          y: ay - 1.85 * scale - icicleLen * 0.4,
          z: (i % 2 === 0 ? 0.55 : -0.55) * scale,
          rx: Math.PI,
        });
        icicle.dispose();
      }
    }

    // 4. Towering Central Frosted Crown Spire (reaches y = 24.6m for Overworld Gate, 22.1m for Return Gate!)
    const keystone = new THREE.BoxGeometry(2.6 * scale, 2.6 * scale, 2.75 * scale);
    pushTransformedPart(THREE, stoneParts, keystone, { y: 21.1 * scale });
    keystone.dispose();

    const centralSpire = new THREE.ConeGeometry(1.32 * scale, 4.6 * scale, 6);
    pushTransformedPart(THREE, crystalParts, centralSpire, { y: 22.3 * scale });
    centralSpire.dispose();

    // Tall diamond frost crown tip reaching 24.6m
    const crownTip = new THREE.OctahedronGeometry(1.05 * scale, 0);
    pushTransformedPart(THREE, crystalParts, crownTip, {
      y: 23.15 * scale,
      sx: 0.72,
      sy: 1.42,
      sz: 0.72,
    });
    crownTip.dispose();

    // Flanking crown fins
    for (const side of [-1, 1]) {
      const fin = new THREE.ConeGeometry(0.62 * scale, 3.6 * scale, 5);
      pushTransformedPart(THREE, crystalParts, fin, {
        x: side * 1.45 * scale,
        y: 22.0 * scale,
        rz: -side * 0.24,
      });
      fin.dispose();
    }

    // Glowing keystone rune diamond
    const keyRune = new THREE.OctahedronGeometry(0.78 * scale, 0);
    pushTransformedPart(THREE, runeParts, keyRune, {
      y: 21.0 * scale,
      z: 1.45 * scale,
      sx: 0.85,
      sy: 1.35,
      sz: 0.35,
    });
    keyRune.dispose();

    // 5. Four Frosted Stone Fire-Braziers flanking the grand stairs (Overworld gate only)
    const brazierPositions = [];
    if (!isReturn) {
      const coords = [
        [-6.3, 0.72, 5.6],
        [6.3, 0.72, 5.6],
        [-5.2, 0.12, 9.4],
        [5.2, 0.12, 9.4],
      ];
      for (let i = 0; i < coords.length; i++) {
        const [bx, by, bz] = coords[i];
        const ped = new THREE.CylinderGeometry(0.55, 0.78, 1.9, 6);
        pushTransformedPart(THREE, stoneParts, ped, { x: bx, y: by + 0.95, z: bz });
        ped.dispose();

        const bowl = new THREE.CylinderGeometry(0.95, 0.52, 0.58, 6);
        pushTransformedPart(THREE, stoneParts, bowl, { x: bx, y: by + 2.05, z: bz });
        bowl.dispose();

        const rimSnow = new THREE.TorusGeometry(0.86, 0.11, 5, 6);
        pushTransformedPart(THREE, snowParts, rimSnow, {
          x: bx,
          y: by + 2.28,
          z: bz,
          rx: Math.PI * 0.5,
        });
        rimSnow.dispose();

        brazierPositions.push([bx, by + 2.35, bz]);
      }
    }

    const stoneGeo = trackGeo(mergeBufferGeometries(THREE, stoneParts));
    const snowGeo = trackGeo(mergeBufferGeometries(THREE, snowParts));
    const crystalGeo = trackGeo(mergeBufferGeometries(THREE, crystalParts));
    const runeGeo = trackGeo(mergeBufferGeometries(THREE, runeParts));
    for (let i = 0; i < stoneParts.length; i++) stoneParts[i].dispose();
    for (let i = 0; i < snowParts.length; i++) snowParts[i].dispose();
    for (let i = 0; i < crystalParts.length; i++) crystalParts[i].dispose();
    for (let i = 0; i < runeParts.length; i++) runeParts[i].dispose();

    return { stoneGeo, snowGeo, crystalGeo, runeGeo, brazierPositions, scale };
  }

  /* ===== HELPER: RUNICAL SNOWFLAKE RINGS ===== */

  function buildSnowflakeRingGeo(radius, spokes, thickness) {
    const parts = [];
    const mainTorus = new THREE.TorusGeometry(radius, thickness, 6, 36);
    parts.push(mainTorus);

    const innerTorus = new THREE.TorusGeometry(radius * 0.88, thickness * 0.55, 5, 30);
    parts.push(innerTorus);

    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const spike = new THREE.OctahedronGeometry(thickness * 2.5, 0);
      pushTransformedPart(THREE, parts, spike, {
        x: Math.cos(a) * (radius + thickness * 1.4),
        y: Math.sin(a) * (radius + thickness * 1.4),
        rz: a - Math.PI * 0.5,
        sx: 0.55,
        sy: 1.9,
        sz: 0.55,
      });
      spike.dispose();
    }
    const merged = trackGeo(mergeBufferGeometries(THREE, parts));
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    return merged;
  }

  /* ===== A. COLOSSAL OVERWORLD SNOW GATE (`portalGroup`) ===== */

  const portalGroup = new THREE.Group();
  portalGroup.name = 'SnowRealmOverworldPortal';
  portalGroup.position.set(owX, owY, owZ);
  portalGroup.rotation.y = SNOW_REALM_DEF.overworldFacing;
  portalGroup.visible = true;

  const owGate = buildPortalGate(false);

  const owStoneMesh = new THREE.Mesh(owGate.stoneGeo, nordicSlateMat);
  owStoneMesh.castShadow = true;
  owStoneMesh.receiveShadow = true;
  portalGroup.add(owStoneMesh);

  const owSnowMesh = new THREE.Mesh(owGate.snowGeo, crispSnowMat);
  owSnowMesh.castShadow = true;
  owSnowMesh.receiveShadow = true;
  portalGroup.add(owSnowMesh);

  const owCrystalMesh = new THREE.Mesh(owGate.crystalGeo, glacialCrystalMat);
  owCrystalMesh.castShadow = true;
  portalGroup.add(owCrystalMesh);

  const owRuneMesh = new THREE.Mesh(owGate.runeGeo, runeGlowMat);
  portalGroup.add(owRuneMesh);

  // Compute exact architectural height & width from the solid gate meshes
  const archBox = new THREE.Box3();
  archBox.expandByObject(owStoneMesh);
  archBox.expandByObject(owCrystalMesh);
  const measuredPortalHeight = archBox.max.y; // y above owY (~24.6m)
  const measuredPortalWidth = archBox.max.x - archBox.min.x; // ~18.5m

  // Massive Shimmering Aurora-Ice Dimensional Vortex (10.2m wide x 11.8m tall)
  const owVortexGeo = trackGeo(new THREE.PlaneGeometry(10.6, 12.6, 1, 1));
  const owVortexMat = trackMat(createAuroraVortexMaterial(THREE, false));
  const owVortexMesh = new THREE.Mesh(owVortexGeo, owVortexMat);
  owVortexMesh.position.set(0, 8.8, 0);
  portalGroup.add(owVortexMesh);

  // Twin counter-rotating runic crystal snowflake rings
  const ringOuterGeo = buildSnowflakeRingGeo(5.85, 12, 0.16);
  const ringOuterMat = makeStdMat({
    color: 0x9cf4ff,
    emissive: 0x4ae6ff,
    emissiveIntensity: 1.05,
    roughness: 0.18,
    metalness: 0.25,
  });
  const ringOuterMesh = new THREE.Mesh(ringOuterGeo, ringOuterMat);
  ringOuterMesh.position.set(0, 9.0, 0.26);
  portalGroup.add(ringOuterMesh);

  const ringInnerGeo = buildSnowflakeRingGeo(4.65, 6, 0.12);
  const ringInnerMat = makeStdMat({
    color: 0xd8fcff,
    emissive: 0x70ecff,
    emissiveIntensity: 1.15,
    roughness: 0.15,
    metalness: 0.22,
  });
  const ringInnerMesh = new THREE.Mesh(ringInnerGeo, ringInnerMat);
  ringInnerMesh.position.set(0, 9.0, -0.26);
  portalGroup.add(ringInnerMesh);

  // Orbiting Ice Shards (InstancedMesh, count = 16)
  const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.55, 0));
  const owShardsIM = new THREE.InstancedMesh(shardGeo, glacialCrystalMat, 16);
  owShardsIM.frustumCulled = false;
  portalGroup.add(owShardsIM);

  // 4 Cyan-Blue Brazier Flames (merged single animated ShaderMaterial)
  const flameParts = [];
  for (let i = 0; i < owGate.brazierPositions.length; i++) {
    const [bx, by, bz] = owGate.brazierPositions[i];
    const coneA = new THREE.ConeGeometry(0.56, 1.95, 7, 4, true);
    pushTransformedPart(THREE, flameParts, coneA, { x: bx, y: by + 0.92, z: bz });
    coneA.dispose();
    const coneB = new THREE.ConeGeometry(0.36, 1.45, 6, 3, true);
    pushTransformedPart(THREE, flameParts, coneB, { x: bx, y: by + 0.72, z: bz, ry: 0.8 });
    coneB.dispose();
  }
  const brazierFlameGeo = trackGeo(mergeBufferGeometries(THREE, flameParts));
  for (let i = 0; i < flameParts.length; i++) flameParts[i].dispose();
  const brazierFlameMat = trackMat(createBrazierFlameMaterial(THREE));
  const brazierFlameMesh = new THREE.Mesh(brazierFlameGeo, brazierFlameMat);
  portalGroup.add(brazierFlameMesh);

  // Tall Semi-Transparent Northern-Lights Sky Beacon (85m high)
  const beaconGeo = trackGeo(new THREE.CylinderGeometry(3.8, 6.2, 85.0, 20, 1, true));
  const beaconMat = trackMat(createAuroraBeaconMaterial(THREE));
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  beaconMesh.position.set(0, 14.0 + 42.5, 0);
  portalGroup.add(beaconMesh);

  // Canvas2D Banner Plaque (512x160, headless-safe) above the arch
  const owBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ AURORA DIMENSIONAL PORTAL ✦',
      SNOW_REALM_DEF.portalTitle,
      'Frostveil Snow Kingdom · [E]',
      SNOW_REALM_DEF.hexCss,
      SNOW_REALM_DEF.secCss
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
  owBannerMesh.position.set(0, 18.2, 1.55);
  portalGroup.add(owBannerMesh);

  // Glowing ground frost rune aura on dais floor
  const auraGeo = trackGeo(new THREE.PlaneGeometry(11.5, 11.5));
  const auraMat = trackMat(createFrostAuraDiscMaterial(THREE));
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.rotation.x = -Math.PI * 0.5;
  auraMesh.position.set(0, 0.86, 0);
  portalGroup.add(auraMesh);

  // Gentle localized falling snow around the Overworld Gate (260 particles)
  const owSnowCount = 260;
  const owSnowPos = new Float32Array(owSnowCount * 3);
  const owSnowSeed = new Float32Array(owSnowCount);
  const rngOwSnow = mulberry32(7731);
  for (let i = 0; i < owSnowCount; i++) {
    owSnowPos[i * 3] = (rngOwSnow() - 0.5) * 26.0;
    owSnowPos[i * 3 + 1] = rngOwSnow() * 24.0 + 0.5;
    owSnowPos[i * 3 + 2] = (rngOwSnow() - 0.5) * 24.0;
    owSnowSeed[i] = rngOwSnow() * Math.PI * 2;
  }
  const owSnowGeo = new THREE.BufferGeometry();
  owSnowGeo.setAttribute('position', new THREE.BufferAttribute(owSnowPos, 3));
  trackGeo(owSnowGeo);
  const owSnowMat = trackMat(
    new THREE.PointsMaterial({
      map: flakeTex,
      color: 0xe6f8ff,
      size: 0.42,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const owSnowPoints = new THREE.Points(owSnowGeo, owSnowMat);
  owSnowPoints.frustumCulled = false;
  portalGroup.add(owSnowPoints);

  /* ===== B. FULL EXPLORABLE FROSTVEIL SNOW WORLD (`realmGroup`) ===== */

  const realmGroup = new THREE.Group();
  realmGroup.name = 'SnowRealmFrostveilWorld';
  realmGroup.position.set(cX, fY, cZ);
  realmGroup.visible = false;

  const colliders = []; // { type: 'cyl', x, z, r } | { type: 'box', cx, cz, hx, hz } | { type: 'obox', cx, cz, hx, hz, cos, sin }

  // 1. Polar Aurora Borealis Sky Dome (radius = 1450m, BackSide, NaN-safe GLSL, follows player XZ)
  const skyDomeGeo = trackGeo(new THREE.SphereGeometry(1450, 48, 28));
  const skyDomeMat = trackMat(createPolarAuroraSkyMaterial(THREE));
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDomeMesh.frustumCulled = false;
  realmGroup.add(skyDomeMesh);

  // Shared helper for crisp snow/lakebed/slate alpine vertex coloring
  function colorTerrainVertex(lx, lz, h, ny) {
    const r = Math.hypot(lx, lz);
    let cr = 0.93;
    let cg = 0.97;
    let cb = 1.0;

    const inCentralLake = r < 70.0 && h < LAKE_ICE_Y - 0.05;
    const inNwLake = Math.hypot(lx - NW_LAKE_CX, lz - NW_LAKE_CZ) < 70.0 && h < NW_LAKE_ICE_Y - 0.08;

    if (inCentralLake) {
      const depthT = clamp((LAKE_ICE_Y - h) / 1.7, 0, 1);
      cr = lerp(0.55, 0.14, depthT);
      cg = lerp(0.84, 0.36, depthT);
      cb = lerp(0.96, 0.62, depthT);
    } else if (inNwLake) {
      const depthT = clamp((NW_LAKE_ICE_Y - h) / 2.2, 0, 1);
      cr = lerp(0.52, 0.12, depthT);
      cg = lerp(0.82, 0.34, depthT);
      cb = lerp(0.96, 0.60, depthT);
    } else {
      // Subtle cool polar valley tint vs crisp white alpine snow crests
      const crestT = smoothstep(2.0, 42.0, h);
      cr = lerp(0.84, 0.98, crestT);
      cg = lerp(0.92, 0.99, crestT);
      cb = lerp(0.99, 1.0, crestT);

      // Exposed dark Nordic slate rock on steeper alpine slopes & foothill ridges
      const slopeRock = smoothstep(0.84, 0.60, ny) * smoothstep(2.5, 16.0, h);
      cr = lerp(cr, 0.25, slopeRock * 0.78);
      cg = lerp(cg, 0.34, slopeRock * 0.78);
      cb = lerp(cb, 0.46, slopeRock * 0.78);

      // Promenade compacted blue-white snow path tint
      if (lz > 15 && lz < 54 && Math.abs(lx) < 7.5) {
        const pathT = (1.0 - smoothstep(3.2, 7.5, Math.abs(lx))) * 0.32;
        cr = lerp(cr, 0.76, pathT);
        cg = lerp(cg, 0.88, pathT);
        cb = lerp(cb, 0.99, pathT);
      }

      // Subtle cool crystalline frost tint around the Glacial Ice Cathedral plateau
      const catD = Math.hypot(lx - CATHEDRAL_CX, lz - CATHEDRAL_CZ);
      if (catD < 58.0) {
        const catT = (1.0 - smoothstep(18.0, 58.0, catD)) * 0.35;
        cr = lerp(cr, 0.72, catT);
        cg = lerp(cg, 0.92, catT);
        cb = lerp(cb, 1.0, catT);
      }

      // Soft snowy twilight darkening near outer mountain perimeter
      const rimShade = smoothstep(540, 740, r) * 0.16;
      cr *= 1.0 - rimShade;
      cg *= 1.0 - rimShade * 0.8;
    }
    return [cr, cg, cb];
  }

  // 2a. Inner High-Res Sculpted 128x128 Terrain Mesh over 360m x 360m (2.81m cells, crisp UV)
  const terrainSize = 360;
  const terrainSegs = 128;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  const tCol = new Float32Array(tPos.count * 3);
  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    tPos.setY(i, localTerrainH(lx, lz));
  }
  // Compute seamless normals BEFORE applying tiny outer border sealing lip
  terrainGeo.computeVertexNormals();
  const tNor = terrainGeo.attributes.normal;
  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const h = tPos.getY(i);
    const ny = clamp(tNor.getY(i), 0, 1);
    const [cr, cg, cb] = colorTerrainVertex(lx, lz, h, ny);
    tCol[i * 3] = cr;
    tCol[i * 3 + 1] = cg;
    tCol[i * 3 + 2] = cb;

    // Tiny -0.18m sealing lip on outermost 2 rings so inner edge tucks seamlessly into outer mesh (ZERO cracks!)
    const boxD = Math.max(Math.abs(lx), Math.abs(lz));
    if (boxD > 173.0) {
      tPos.setY(i, h - 0.18 * smoothstep(173.0, 180.0, boxD));
    }
  }
  tPos.needsUpdate = true;
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  trackGeo(terrainGeo);

  const terrainMat = makeStdMat({
    map: snowTex,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  realmGroup.add(terrainMesh);

  // 2b. Outer High-Res Sculpted 144x144 Terrain Mesh over 1,520m x 1,520m (UV repeat ~4.22x = 76)
  const outerTerrainSize = 1520;
  const outerTerrainSegs = 144;
  const outerTerrainGeo = new THREE.PlaneGeometry(
    outerTerrainSize,
    outerTerrainSize,
    outerTerrainSegs,
    outerTerrainSegs
  );
  outerTerrainGeo.rotateX(-Math.PI * 0.5);
  const otPos = outerTerrainGeo.attributes.position;
  const otCol = new Float32Array(otPos.count * 3);
  for (let i = 0; i < otPos.count; i++) {
    const lx = otPos.getX(i);
    const lz = otPos.getZ(i);
    otPos.setY(i, localTerrainH(lx, lz));
  }
  // Compute smooth normals on true analytical height BEFORE tucking underneath inner mesh
  outerTerrainGeo.computeVertexNormals();
  const otNor = outerTerrainGeo.attributes.normal;
  for (let i = 0; i < otPos.count; i++) {
    const lx = otPos.getX(i);
    const lz = otPos.getZ(i);
    const h = otPos.getY(i);
    const ny = clamp(otNor.getY(i), 0, 1);
    const [cr, cg, cb] = colorTerrainVertex(lx, lz, h, ny);
    otCol[i * 3] = cr;
    otCol[i * 3 + 1] = cg;
    otCol[i * 3 + 2] = cb;

    // Tuck outer mesh cleanly underneath inner 360x360 mesh (ZERO z-fighting, ZERO cracks!)
    const boxD = Math.max(Math.abs(lx), Math.abs(lz));
    if (boxD <= 165.0) {
      otPos.setY(i, h - 1.45);
    } else if (boxD <= 180.0) {
      otPos.setY(i, h + lerp(-1.45, -0.13, smoothstep(165.0, 180.0, boxD)));
    } else if (boxD < 196.0) {
      otPos.setY(i, h + lerp(-0.13, 0.0, smoothstep(180.0, 196.0, boxD)));
    }
  }
  otPos.needsUpdate = true;
  outerTerrainGeo.setAttribute('color', new THREE.BufferAttribute(otCol, 3));
  trackGeo(outerTerrainGeo);

  const outerTerrainMat = makeStdMat({
    map: outerSnowTex,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });
  const outerTerrainMesh = new THREE.Mesh(outerTerrainGeo, outerTerrainMat);
  outerTerrainMesh.receiveShadow = true;
  realmGroup.add(outerTerrainMesh);

  // 3a. Central Frozen Glacier Lake Ice Surface (flat at y = 0.05)
  const lakeGeo = trackGeo(new THREE.CircleGeometry(54, 48));
  lakeGeo.rotateX(-Math.PI * 0.5);
  const lakeMat = makeStdMat({
    map: iceLakeTex,
    color: 0xbef4ff,
    emissive: 0x164a6c,
    emissiveIntensity: 0.26,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.86,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(-4, LAKE_ICE_Y, -13);
  lakeMesh.receiveShadow = true;
  realmGroup.add(lakeMesh);

  // 3b. Second Frozen Glacial Basin Ice Surface in the Northwest around (-330, -185)
  const nwLakeGeo = trackGeo(new THREE.CircleGeometry(66, 48));
  nwLakeGeo.rotateX(-Math.PI * 0.5);
  const nwLakeMesh = new THREE.Mesh(nwLakeGeo, lakeMat);
  nwLakeMesh.position.set(NW_LAKE_CX, NW_LAKE_ICE_Y, NW_LAKE_CZ);
  nwLakeMesh.receiveShadow = true;
  realmGroup.add(nwLakeMesh);

  // 4. Load the distant ranges once, on approach to the gate or direct entry.
  let mountainLoadStarted = false;
  let disposed = false;
  let peakCount = 0;
  let rangeCount = 0;

  async function loadMountains(file, isPeak) {
    const url = typeof document !== 'undefined' && document.baseURI
      ? new URL('./models/' + file, document.baseURI)
      : new URL('../../models/' + file, import.meta.url);
    const { scene: model } = await new ctx.GLTFLoader().loadAsync(url.href);
    const material = model.getObjectByProperty('isMesh', true).material;
    const map = material.map;
    let attached = false;
    try {
      if (disposed) return;
      // The original 8K map is shared across all sectors. Keep only 2K for the skyline.
      const reduced = map?.image.width > 2048 && makeCanvas2D(2048, 2048);
      if (reduced) {
        reduced.g.drawImage(map.image, 0, 0, 2048, 2048);
        map.image.close?.();
        map.image = reduced.canvas;
        map.needsUpdate = true;
      }
      const ranges = buildSnowRanges(THREE, model, isPeak);
      trackMat(material);
      if (map) {
        map.addEventListener('dispose', () => map.image.close?.());
        trackTex(map);
      }
      for (const geo of ranges) {
        ownedGeos.push(geo);
        const range = new THREE.Mesh(geo, material);
        range.name = isPeak ? 'FrostveilSnowyMountain' : 'FrostveilMountainRange';
        realmGroup.add(range);
      }
      if (isPeak) peakCount = ranges.length;
      else rangeCount = ranges.length;
      attached = true;
    } finally {
      model.traverse(obj => { if (obj.isMesh) obj.geometry.dispose(); });
      if (!attached) {
        map?.image.close?.();
        map?.dispose();
        material.dispose();
      }
    }
  }

  // 5. Snow-Laden Nordic Pine Forest (520 multi-tiered evergreens via InstancedMesh across valley ridges & foothills)
  const pineCount = 520;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.44, 3.2, 6));

  const foliageParts = [];
  const pineSnowParts = [];
  const tierSpec = [
    { y: 3.1, r: 2.35, h: 3.3 },
    { y: 5.3, r: 1.88, h: 3.0 },
    { y: 7.3, r: 1.38, h: 2.7 },
    { y: 9.0, r: 0.85, h: 2.2 },
  ];
  for (let t = 0; t < tierSpec.length; t++) {
    const ts = tierSpec[t];
    const cone = new THREE.ConeGeometry(ts.r, ts.h, 7);
    pushTransformedPart(THREE, foliageParts, cone, { y: ts.y });
    cone.dispose();

    const sCap = new THREE.ConeGeometry(ts.r * 0.92, ts.h * 0.56, 7);
    pushTransformedPart(THREE, pineSnowParts, sCap, { y: ts.y + ts.h * 0.26 });
    sCap.dispose();
  }
  const pineFoliageGeo = trackGeo(mergeBufferGeometries(THREE, foliageParts));
  const pineSnowGeo = trackGeo(mergeBufferGeometries(THREE, pineSnowParts));
  for (let i = 0; i < foliageParts.length; i++) foliageParts[i].dispose();
  for (let i = 0; i < pineSnowParts.length; i++) pineSnowParts[i].dispose();

  const pineBarkMat = makeToonOrStd(0x463226, { roughness: 0.9 });
  const pineLeafMat = makeToonOrStd(0x1b463d, { roughness: 0.85 });

  const pineTrunkIM = new THREE.InstancedMesh(trunkGeo, pineBarkMat, pineCount);
  const pineLeafIM = new THREE.InstancedMesh(pineFoliageGeo, pineLeafMat, pineCount);
  const pineSnowIM = new THREE.InstancedMesh(pineSnowGeo, crispSnowMat, pineCount);
  pineTrunkIM.castShadow = true;
  pineLeafIM.castShadow = true;
  pineSnowIM.receiveShadow = true;

  const rngPine = mulberry32(88241);
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();

  const icefallCenters = [
    [-110, -340],
    [410, -60],
    [-340, 270],
    [40, -440],
  ];

  let placedPines = 0;
  let attempts = 0;
  const innerPineQuota = 110;
  while (placedPines < pineCount && attempts < 12000) {
    attempts++;
    const isInner = placedPines < innerPineQuota;
    const ang = rngPine() * Math.PI * 2;
    const rad = isInner
      ? 38 + rngPine() * 105
      : 145 + Math.sqrt(rngPine()) * 445; // r = 145..590m uniform area distribution!
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;

    // Keep central hero vista from spawn -> lake -> glacier arch wide open
    if (Math.abs(px) < 16 && pz > -68 && pz < 62) continue;
    const py = localTerrainH(px, pz);
    // Keep central frozen lake & western inlet clear
    if (rad < 78 && py < 0.72) continue;
    // Keep chalet clearing clear
    if (Math.hypot(px - 32, pz - (-8)) < 14.5) continue;
    // Keep arched bridge approach clear
    if (Math.hypot(px - BRIDGE_X, pz - BRIDGE_Z_MID) < 12.0) continue;
    // Keep return portal clear
    if (Math.hypot(px, pz - 48) < 16.0) continue;
    // Keep natural ice arch piers clear
    if (Math.hypot(px, pz - (-52)) < 24.0) continue;

    // Outer landmark clearances
    if (Math.hypot(px - NW_LAKE_CX, pz - NW_LAKE_CZ) < 68.0) continue;
    if (Math.hypot(px - VILLAGE_CX, pz - VILLAGE_CZ) < 42.0) continue;
    if (Math.hypot(px - CATHEDRAL_CX, pz - CATHEDRAL_CZ) < 52.0) continue;
    if (Math.hypot(px - SW_ARCH_CX, pz - SW_ARCH_CZ) < 30.0) continue;
    if (Math.hypot(px - SE_ARCH_CX, pz - SE_ARCH_CZ) < 30.0) continue;

    let nearIcefall = false;
    for (let k = 0; k < icefallCenters.length; k++) {
      if (Math.hypot(px - icefallCenters[k][0], pz - icefallCenters[k][1]) < 34.0) {
        nearIcefall = true;
        break;
      }
    }
    if (nearIcefall) continue;

    // Avoid overly steep rocky cliff walls so pines always sit grounded
    const slopeX = Math.abs(localTerrainH(px + 2.5, pz) - py);
    const slopeZ = Math.abs(localTerrainH(px, pz + 2.5) - py);
    if (slopeX > 2.2 || slopeZ > 2.2) continue;

    const sc = (isInner ? 0.82 : 0.92) + rngPine() * 0.85;
    const sy = sc * (0.94 + rngPine() * 0.34);
    const ry = rngPine() * Math.PI * 2;

    _p.set(px, py + 1.45 * sy - 0.45, pz);
    _e.set((rngPine() - 0.5) * 0.05, ry, (rngPine() - 0.5) * 0.05);
    _q.setFromEuler(_e);
    _s.set(sc, sy, sc);
    _m.compose(_p, _q, _s);
    pineTrunkIM.setMatrixAt(placedPines, _m);

    _p.set(px, py - 0.45, pz);
    _m.compose(_p, _q, _s);
    pineLeafIM.setMatrixAt(placedPines, _m);
    pineSnowIM.setMatrixAt(placedPines, _m);
    placedPines++;
  }
  pineTrunkIM.count = placedPines;
  pineLeafIM.count = placedPines;
  pineSnowIM.count = placedPines;
  pineTrunkIM.instanceMatrix.needsUpdate = true;
  pineLeafIM.instanceMatrix.needsUpdate = true;
  pineSnowIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(pineTrunkIM, pineLeafIM, pineSnowIM);

  // Helper to push a geometry transformed into a rotated local landmark frame
  function pushLandmarkPart(list, geo, opts, ox, oy, oz, yaw = 0, uniScale = 1) {
    const g = geo.clone();
    const mLocal = new THREE.Matrix4();
    const lPos = new THREE.Vector3(opts.x || 0, opts.y || 0, opts.z || 0);
    const lQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(opts.rx || 0, opts.ry || 0, opts.rz || 0, 'XYZ')
    );
    const lScl = new THREE.Vector3(
      opts.sx != null ? opts.sx : 1,
      opts.sy != null ? opts.sy : 1,
      opts.sz != null ? opts.sz : 1
    );
    mLocal.compose(lPos, lQuat, lScl);

    const mParent = new THREE.Matrix4();
    const pPos = new THREE.Vector3(ox, oy, oz);
    const pQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'XYZ'));
    const pScl = new THREE.Vector3(uniScale, uniScale, uniScale);
    mParent.compose(pPos, pQuat, pScl);

    mParent.multiply(mLocal);
    g.applyMatrix4(mParent);
    list.push(g);
  }

  // 6. Monumental Translucent Blue Glacial Formations:
  //    - Central Walk-Under Natural Ice Arch (0, -52) + 2 Giant Outer Walk-Under Ice Arches (-190, +160) & (+260, +140)
  //    - Colossal Glacial Ice Cathedral / Frozen Crystal Fortress at (+240, -290)
  //    - 4 Frozen Icefall Cliffs & 16 Jagged Glacier Cliffs / Monoliths
  const glacierIceParts = [];
  const glacierVeinParts = [];
  const glacierSnowIcicleParts = [];
  const cathedralCrystalParts = [];

  // 6a. Towering Walk-Under Natural Ice Bridge / Arch spanning north shore at (0, -52)
  const archSpanSegs = 18;
  for (let i = 0; i <= archSpanSegs; i++) {
    const u = i / archSpanSegs;
    const ang = lerp(Math.PI, 0, u);
    const ax = Math.cos(ang) * 14.2;
    const ay = 1.0 + Math.sin(ang) * 16.8;
    const segTilt = ang - Math.PI * 0.5;
    const thickness = 3.2 + (1.0 - Math.sin(u * Math.PI)) * 2.2;

    const archBlock = new THREE.DodecahedronGeometry(thickness, 0);
    pushTransformedPart(THREE, glacierIceParts, archBlock, {
      x: ax,
      y: ay,
      z: -52 + Math.sin(u * Math.PI * 2) * 0.9,
      sx: 1.15,
      sy: 0.92,
      sz: 1.55,
      rz: segTilt * 0.6,
    });
    archBlock.dispose();

    if (i >= 2 && i <= archSpanSegs - 2 && i % 2 === 0) {
      const vein = new THREE.OctahedronGeometry(1.15, 0);
      pushTransformedPart(THREE, glacierVeinParts, vein, {
        x: ax,
        y: ay,
        z: -52,
        sx: 1.8,
        sy: 0.65,
        sz: 0.9,
        rz: segTilt * 0.7,
      });
      vein.dispose();
    }

    if (i >= 4 && i <= archSpanSegs - 4 && i % 2 === 1) {
      const spH = 4.2 + Math.sin(u * Math.PI) * 3.8;
      const spire = new THREE.ConeGeometry(1.45, spH, 5);
      pushTransformedPart(THREE, glacierIceParts, spire, {
        x: ax,
        y: ay + thickness * 0.7 + spH * 0.4,
        z: -52 + (i % 4 === 1 ? 0.6 : -0.6),
        rz: -segTilt * 0.35,
      });
      spire.dispose();
    }

    if (i >= 3 && i <= archSpanSegs - 3) {
      const icH = 2.0 + (i % 3) * 1.15;
      const ic = new THREE.ConeGeometry(0.32, icH, 5);
      pushTransformedPart(THREE, glacierSnowIcicleParts, ic, {
        x: ax * 0.95,
        y: ay - thickness * 0.85 - icH * 0.38,
        z: -52 + (i % 2 === 0 ? 1.8 : -1.8),
        rx: Math.PI,
      });
      ic.dispose();
    }
  }

  for (const side of [-1, 1]) {
    const pierX = side * 14.2;
    const pierZ = -52;
    const pier = new THREE.ConeGeometry(6.8, 17.5, 6);
    pushTransformedPart(THREE, glacierIceParts, pier, {
      x: pierX,
      y: 7.5,
      z: pierZ,
      rz: -side * 0.14,
    });
    pier.dispose();

    const snowDrift = new THREE.ConeGeometry(5.2, 4.5, 6);
    pushTransformedPart(THREE, glacierSnowIcicleParts, snowDrift, {
      x: pierX + side * 2.4,
      y: 3.2,
      z: pierZ + 1.8,
    });
    snowDrift.dispose();

    colliders.push({ type: 'cyl', x: cX + pierX, z: cZ + pierZ, r: 4.8, minY: fY - 2, maxY: fY + 24 });
  }

  // 6b. 2 Additional Giant Walk-Under Glacial Ice Arches at (-190, +160) and (+260, +140)
  const outerIceArches = [
    { x: SW_ARCH_CX, z: SW_ARCH_CZ, rot: SW_ARCH_ROT, spanR: 18.5, archH: 23.5, baseH: SW_ARCH_BASE_H },
    { x: SE_ARCH_CX, z: SE_ARCH_CZ, rot: SE_ARCH_ROT, spanR: 19.5, archH: 25.0, baseH: SE_ARCH_BASE_H },
  ];
  for (let aIdx = 0; aIdx < outerIceArches.length; aIdx++) {
    const ar = outerIceArches[aIdx];
    const segs = 18;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const ang = lerp(Math.PI, 0, u);
      const ax = Math.cos(ang) * ar.spanR;
      const ay = 1.2 + Math.sin(ang) * ar.archH;
      const segTilt = ang - Math.PI * 0.5;
      const thickness = 3.8 + (1.0 - Math.sin(u * Math.PI)) * 2.6;

      const blk = new THREE.DodecahedronGeometry(thickness, 0);
      pushLandmarkPart(
        glacierIceParts,
        blk,
        {
          x: ax,
          y: ay,
          z: Math.sin(u * Math.PI * 2) * 1.2,
          sx: 1.22,
          sy: 0.94,
          sz: 1.65,
          rz: segTilt * 0.62,
        },
        ar.x,
        ar.baseH,
        ar.z,
        ar.rot
      );
      blk.dispose();

      if (i >= 2 && i <= segs - 2 && i % 2 === 0) {
        const vein = new THREE.OctahedronGeometry(1.45, 0);
        pushLandmarkPart(
          glacierVeinParts,
          vein,
          { x: ax, y: ay, z: 0, sx: 2.0, sy: 0.72, sz: 1.0, rz: segTilt * 0.7 },
          ar.x,
          ar.baseH,
          ar.z,
          ar.rot
        );
        vein.dispose();
      }

      if (i >= 3 && i <= segs - 3 && i % 2 === 1) {
        const spH = 5.4 + Math.sin(u * Math.PI) * 5.2;
        const spire = new THREE.ConeGeometry(1.85, spH, 5);
        pushLandmarkPart(
          glacierIceParts,
          spire,
          {
            x: ax,
            y: ay + thickness * 0.68 + spH * 0.38,
            z: i % 4 === 1 ? 0.9 : -0.9,
            rz: -segTilt * 0.32,
          },
          ar.x,
          ar.baseH,
          ar.z,
          ar.rot
        );
        spire.dispose();
      }

      if (i >= 3 && i <= segs - 3) {
        const icH = 2.6 + (i % 3) * 1.4;
        const ic = new THREE.ConeGeometry(0.42, icH, 5);
        pushLandmarkPart(
          glacierSnowIcicleParts,
          ic,
          {
            x: ax * 0.95,
            y: ay - thickness * 0.82 - icH * 0.36,
            z: i % 2 === 0 ? 2.2 : -2.2,
            rx: Math.PI,
          },
          ar.x,
          ar.baseH,
          ar.z,
          ar.rot
        );
        ic.dispose();
      }
    }

    // Massive buttress piers + solid colliders
    const cosR = Math.cos(ar.rot);
    const sinR = Math.sin(ar.rot);
    for (const side of [-1, 1]) {
      const lxPier = side * ar.spanR;
      const pier = new THREE.ConeGeometry(8.2, 23.0, 6);
      pushLandmarkPart(
        glacierIceParts,
        pier,
        { x: lxPier, y: 9.5, z: 0, rz: -side * 0.14 },
        ar.x,
        ar.baseH,
        ar.z,
        ar.rot
      );
      pier.dispose();

      const drift = new THREE.ConeGeometry(6.6, 5.8, 6);
      pushLandmarkPart(
        glacierSnowIcicleParts,
        drift,
        { x: lxPier + side * 3.0, y: 3.6, z: 2.2 },
        ar.x,
        ar.baseH,
        ar.z,
        ar.rot
      );
      drift.dispose();

      // World position of rotated pier (Three.js Ry: wx = lx*cos + lz*sin, wz = -lx*sin + lz*cos)
      const wx = ar.x + lxPier * cosR;
      const wz = ar.z - lxPier * sinR;
      colliders.push({ type: 'cyl', x: cX + wx, z: cZ + wz, r: 6.2, minY: fY + ar.baseH - 2, maxY: fY + ar.baseH + ar.archH + 6 });
    }
  }

  // 6c. Colossal Glacial Ice Cathedral / Frozen Crystal Fortress at (+240, -290)
  {
    const cx = CATHEDRAL_CX;
    const cz = CATHEDRAL_CZ;
    const cy = CATHEDRAL_BASE_H;

    // Multi-tiered hexagonal glacial stone/ice dais
    const daisBase = new THREE.CylinderGeometry(33.5, 37.5, 2.8, 8);
    pushTransformedPart(THREE, glacierIceParts, daisBase, { x: cx, y: cy + 0.1, z: cz });
    daisBase.dispose();
    const daisTop = new THREE.CylinderGeometry(28.5, 30.2, 0.7, 8);
    pushTransformedPart(THREE, cathedralCrystalParts, daisTop, { x: cx, y: cy + 1.05, z: cz });
    daisTop.dispose();

    // Soaring Central Cathedral Crystal Sanctuary Spire (reaches 62m above plateau!)
    const sanctZ = cz - 14.0;
    const mainTower = new THREE.CylinderGeometry(3.2, 6.4, 38.0, 6);
    pushTransformedPart(THREE, cathedralCrystalParts, mainTower, { x: cx, y: cy + 20.0, z: sanctZ });
    mainTower.dispose();

    const mainCrown = new THREE.ConeGeometry(4.4, 24.0, 6);
    pushTransformedPart(THREE, cathedralCrystalParts, mainCrown, { x: cx, y: cy + 50.0, z: sanctZ });
    mainCrown.dispose();

    // Glowing inner crystal core soaring inside the central spire
    const spireVein = new THREE.OctahedronGeometry(2.6, 0);
    pushTransformedPart(THREE, glacierVeinParts, spireVein, {
      x: cx,
      y: cy + 28.0,
      z: sanctZ,
      sy: 5.5,
    });
    spireVein.dispose();

    // 4 Towering Corner Fortress Bell-Spires & Flying Ice Buttresses surrounding the sanctuary
    const cornerOffsets = [
      [-15.5, -18.0],
      [15.5, -18.0],
      [-16.5, 6.0],
      [16.5, 6.0],
    ];
    for (let i = 0; i < cornerOffsets.length; i++) {
      const [ox, oz] = cornerOffsets[i];
      const tx = cx + ox;
      const tz = cz + oz;
      const towerH = i < 2 ? 32.0 : 27.0;

      const tShaft = new THREE.CylinderGeometry(2.0, 3.6, towerH, 6);
      pushTransformedPart(THREE, glacierIceParts, tShaft, { x: tx, y: cy + towerH * 0.5, z: tz });
      tShaft.dispose();

      const tSpire = new THREE.ConeGeometry(2.6, 13.5, 6);
      pushTransformedPart(THREE, cathedralCrystalParts, tSpire, {
        x: tx,
        y: cy + towerH + 6.4,
        z: tz,
      });
      tSpire.dispose();

      const tVein = new THREE.OctahedronGeometry(1.15, 0);
      pushTransformedPart(THREE, glacierVeinParts, tVein, {
        x: tx,
        y: cy + towerH * 0.55,
        z: tz,
        sy: 3.4,
      });
      tVein.dispose();

      const tSnow = new THREE.ConeGeometry(3.8, 3.2, 6);
      pushTransformedPart(THREE, glacierSnowIcicleParts, tSnow, {
        x: tx,
        y: cy + 2.4,
        z: tz,
      });
      tSnow.dispose();

      colliders.push({ type: 'cyl', x: cX + tx, z: cZ + tz, r: 3.4, minY: fY + cy - 2, maxY: fY + cy + towerH + 14 });
    }

    // Grand Crystal Colonnade: 12 towering faceted ice columns (6 per side) with Gothic ice arches!
    for (let row = 0; row < 6; row++) {
      const colZ = cz + 22.0 - row * 7.2;
      for (const side of [-1, 1]) {
        const colX = cx + side * 11.2;
        const colShaft = new THREE.CylinderGeometry(1.05, 1.45, 15.5, 6);
        pushTransformedPart(THREE, cathedralCrystalParts, colShaft, {
          x: colX,
          y: cy + 8.8,
          z: colZ,
        });
        colShaft.dispose();

        const colPin = new THREE.ConeGeometry(1.15, 5.2, 5);
        pushTransformedPart(THREE, cathedralCrystalParts, colPin, {
          x: colX,
          y: cy + 19.0,
          z: colZ,
        });
        colPin.dispose();

        // Glowing rune gem inlaid on every column
        const colGem = new THREE.OctahedronGeometry(0.55, 0);
        pushTransformedPart(THREE, glacierVeinParts, colGem, {
          x: colX - side * 1.15,
          y: cy + 9.5,
          z: colZ,
          sy: 2.0,
        });
        colGem.dispose();

        colliders.push({ type: 'cyl', x: cX + colX, z: cZ + colZ, r: 1.75, minY: fY + cy - 2, maxY: fY + cy + 23 });
      }

      // Pointed Gothic crystal vaulting rib spanning across the grand nave
      if (row % 2 === 0) {
        for (const side of [-1, 1]) {
          const rib = new THREE.BoxGeometry(11.8, 1.35, 1.45);
          pushTransformedPart(THREE, cathedralCrystalParts, rib, {
            x: cx + side * 5.6,
            y: cy + 19.8,
            z: colZ,
            rz: -side * 0.56,
          });
          rib.dispose();
        }
        const keyCrystal = new THREE.OctahedronGeometry(1.35, 0);
        pushTransformedPart(THREE, glacierVeinParts, keyCrystal, {
          x: cx,
          y: cy + 23.2,
          z: colZ,
          sy: 1.5,
        });
        keyCrystal.dispose();
      }
    }

    // Ring of 8 Outer Fortress Ice Bastion Spires framing the Cathedral silhouette from afar
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2 + 0.39;
      // Leave southern grand approach entrance wide open!
      if (Math.sin(ba) > 0.72 && Math.abs(Math.cos(ba)) < 0.55) continue;
      const bx = cx + Math.cos(ba) * 32.0;
      const bz = cz + Math.sin(ba) * 32.0;
      const bh = 22.0 + (b % 3) * 5.5;
      const bastion = new THREE.ConeGeometry(4.4, bh, 6);
      pushTransformedPart(THREE, glacierIceParts, bastion, {
        x: bx,
        y: cy + bh * 0.45,
        z: bz,
        rz: -Math.cos(ba) * 0.14,
        rx: Math.sin(ba) * 0.14,
      });
      bastion.dispose();

      colliders.push({ type: 'cyl', x: cX + bx, z: cZ + bz, r: 3.4, minY: fY + cy - 2, maxY: fY + cy + bh + 2 });
    }

    // Central Glowing Heart of Frost Altar inside the Sanctuary
    const altarBase = new THREE.CylinderGeometry(3.4, 4.4, 2.2, 6);
    pushTransformedPart(THREE, glacierIceParts, altarBase, { x: cx, y: cy + 2.2, z: cz - 3.5 });
    altarBase.dispose();
    const altarHeart = new THREE.OctahedronGeometry(2.1, 0);
    pushTransformedPart(THREE, glacierVeinParts, altarHeart, {
      x: cx,
      y: cy + 6.4,
      z: cz - 3.5,
      sy: 1.8,
    });
    altarHeart.dispose();
    colliders.push({ type: 'cyl', x: cX + cx, z: cZ + cz - 3.5, r: 3.6, minY: fY + cy - 2, maxY: fY + cy + 12 });
    colliders.push({ type: 'cyl', x: cX + cx, z: cZ + sanctZ, r: 5.8, minY: fY + cy - 2, maxY: fY + cy + 64 });
  }

  // Subtle crystalline cyan PointLight illuminating the Glacial Ice Cathedral sanctuary
  const cathedralLight = new THREE.PointLight(0x52ecff, 3.2, 62, 1.5);
  cathedralLight.position.set(CATHEDRAL_CX, CATHEDRAL_BASE_H + 10.5, CATHEDRAL_CZ - 3.5);
  realmGroup.add(cathedralLight);

  // 6d. 4 Dramatic Frozen Icefall Cliffs cascading down the alpine valley walls
  const icefallSpecs = [
    { x: -110, z: -340, rot: 0.22, width: 42, height: 36 },
    { x: 410, z: -60, rot: -1.42, width: 48, height: 42 },
    { x: -340, z: 270, rot: 2.35, width: 40, height: 34 },
    { x: 40, z: -440, rot: -0.08, width: 52, height: 46 },
  ];
  for (let f = 0; f < icefallSpecs.length; f++) {
    const icf = icefallSpecs[f];
    const fy = localTerrainH(icf.x, icf.z);
    const cols = 9;
    for (let c = 0; c < cols; c++) {
      const frac = c / (cols - 1) - 0.5; // -0.5..+0.5
      const uX = frac * icf.width;
      const archCurve = 1.0 - frac * frac * 1.4;
      const colH = icf.height * (0.62 + 0.38 * archCurve) * (0.9 + ((c * 7 + f) % 3) * 0.08);
      const colR = 2.8 + ((c + f) % 3) * 1.05;

      // Cascading frozen waterfall ice column
      const cascade = new THREE.CylinderGeometry(colR * 0.72, colR * 1.15, colH, 6);
      pushLandmarkPart(
        glacierIceParts,
        cascade,
        {
          x: uX,
          y: colH * 0.44 - 2.0,
          z: Math.abs(frac) * 6.0,
          rx: 0.14,
          ry: c * 0.7,
        },
        icf.x,
        fy,
        icf.z,
        icf.rot
      );
      cascade.dispose();

      // Jagged icicle curtain hanging down the icefall face
      const icicle = new THREE.ConeGeometry(colR * 0.42, colH * 0.48, 5);
      pushLandmarkPart(
        glacierSnowIcicleParts,
        icicle,
        {
          x: uX,
          y: colH * 0.68,
          z: Math.abs(frac) * 6.0 + colR * 0.85,
          rx: Math.PI + 0.08,
        },
        icf.x,
        fy,
        icf.z,
        icf.rot
      );
      icicle.dispose();

      // Glowing turquoise ice vein inside alternate waterfall cascades
      if (c % 2 === 1) {
        const fVein = new THREE.OctahedronGeometry(colR * 0.45, 0);
        pushLandmarkPart(
          glacierVeinParts,
          fVein,
          { x: uX, y: colH * 0.36, z: Math.abs(frac) * 6.0 + 0.9, sy: 3.2 },
          icf.x,
          fy,
          icf.z,
          icf.rot
        );
        fVein.dispose();
      }
    }
    // Snow-drift crest crowning the icefall cliff
    const crest = new THREE.BoxGeometry(icf.width * 1.04, 3.8, 7.5);
    pushLandmarkPart(
      glacierSnowIcicleParts,
      crest,
      { x: 0, y: icf.height * 0.86, z: -1.8 },
      icf.x,
      fy,
      icf.z,
      icf.rot
    );
    crest.dispose();

    // Register 3 solid colliders along the base of the icefall cliff
    const cosI = Math.cos(icf.rot);
    const sinI = Math.sin(icf.rot);
    for (const off of [-icf.width * 0.32, 0, icf.width * 0.32]) {
      colliders.push({
        type: 'cyl',
        x: cX + icf.x + off * cosI,
        z: cZ + icf.z - off * sinI,
        r: 6.5,
        minY: fY + fy - 4,
        maxY: fY + fy + icf.height + 4,
      });
    }
  }

  // 6e. Dramatic Jagged Turquoise Glacier Cliffs & Monoliths (6 inner + 10 outer!)
  const glacierSpecs = [
    // Inner valley monoliths (preserved!)
    { x: -48, z: -42, r: 8.5, h: 26, tilt: 0.16, colR: 6.2 },
    { x: 52, z: -46, r: 9.2, h: 28, tilt: -0.18, colR: 6.8 },
    { x: -28, z: -88, r: 10.5, h: 32, tilt: 0.12, colR: 7.5 },
    { x: 30, z: -94, r: 11.0, h: 35, tilt: -0.14, colR: 7.8 },
    { x: -64, z: 16, r: 7.8, h: 22, tilt: 0.2, colR: 5.5 },
    { x: 66, z: 24, r: 8.2, h: 24, tilt: -0.17, colR: 5.8 },
    // Outer sweeping valley glacier spires
    { x: -165, z: -105, r: 12.0, h: 38, tilt: 0.16, colR: 8.2 },
    { x: 155, z: -145, r: 13.0, h: 42, tilt: -0.15, colR: 8.8 },
    { x: -390, z: -65, r: 14.5, h: 46, tilt: 0.18, colR: 9.5 },
    { x: -430, z: -290, r: 16.0, h: 52, tilt: 0.14, colR: 10.5 },
    { x: 380, z: -245, r: 15.0, h: 48, tilt: -0.16, colR: 9.8 },
    { x: -115, z: 295, r: 13.5, h: 40, tilt: 0.15, colR: 8.8 },
    { x: 120, z: 310, r: 14.0, h: 44, tilt: -0.17, colR: 9.2 },
    { x: 390, z: 260, r: 15.5, h: 50, tilt: -0.14, colR: 10.0 },
    { x: -460, z: 130, r: 15.0, h: 46, tilt: 0.19, colR: 9.8 },
    { x: 470, z: 65, r: 14.5, h: 45, tilt: -0.18, colR: 9.5 },
  ];
  for (let i = 0; i < glacierSpecs.length; i++) {
    const gs = glacierSpecs[i];
    const gy = localTerrainH(gs.x, gs.z);

    const mainCliff = new THREE.ConeGeometry(gs.r, gs.h, 6);
    pushTransformedPart(THREE, glacierIceParts, mainCliff, {
      x: gs.x,
      y: gy + gs.h * 0.44 - 1.5,
      z: gs.z,
      rz: gs.tilt,
      ry: i * 1.1,
    });
    mainCliff.dispose();

    const subSpire = new THREE.ConeGeometry(gs.r * 0.56, gs.h * 0.72, 5);
    pushTransformedPart(THREE, glacierIceParts, subSpire, {
      x: gs.x + (gs.tilt > 0 ? 4.8 : -4.8),
      y: gy + gs.h * 0.30 - 1.2,
      z: gs.z + 3.4,
      rz: -gs.tilt * 1.15,
      ry: i * 1.9,
    });
    subSpire.dispose();

    const coreVein = new THREE.OctahedronGeometry(gs.r * 0.34, 0);
    pushTransformedPart(THREE, glacierVeinParts, coreVein, {
      x: gs.x,
      y: gy + gs.h * 0.32,
      z: gs.z,
      sy: 2.2,
    });
    coreVein.dispose();

    const cap = new THREE.ConeGeometry(gs.r * 0.58, gs.h * 0.24, 6);
    pushTransformedPart(THREE, glacierSnowIcicleParts, cap, {
      x: gs.x - gs.tilt * 6.5,
      y: gy + gs.h * 0.78 - 1.5,
      z: gs.z,
      rz: gs.tilt,
      ry: i * 1.1,
    });
    cap.dispose();

    colliders.push({ type: 'cyl', x: cX + gs.x, z: cZ + gs.z, r: gs.colR, minY: fY + gy - 4, maxY: fY + gy + gs.h + 2 });
  }

  const glacierIceGeo = trackGeo(mergeBufferGeometries(THREE, glacierIceParts));
  const glacierVeinGeo = trackGeo(mergeBufferGeometries(THREE, glacierVeinParts));
  const glacierSnowGeo = trackGeo(mergeBufferGeometries(THREE, glacierSnowIcicleParts));
  const cathedralCrystalGeo = trackGeo(mergeBufferGeometries(THREE, cathedralCrystalParts));
  for (let i = 0; i < glacierIceParts.length; i++) glacierIceParts[i].dispose();
  for (let i = 0; i < glacierVeinParts.length; i++) glacierVeinParts[i].dispose();
  for (let i = 0; i < glacierSnowIcicleParts.length; i++) glacierSnowIcicleParts[i].dispose();
  for (let i = 0; i < cathedralCrystalParts.length; i++) cathedralCrystalParts[i].dispose();

  const glacierIceMesh = new THREE.Mesh(glacierIceGeo, glacierSolidIceMat);
  glacierIceMesh.castShadow = true;
  realmGroup.add(glacierIceMesh);

  const cathedralCrystalMesh = new THREE.Mesh(cathedralCrystalGeo, glacialCrystalMat);
  cathedralCrystalMesh.castShadow = true;
  realmGroup.add(cathedralCrystalMesh);

  const glacierVeinMesh = new THREE.Mesh(glacierVeinGeo, runeGlowMat);
  realmGroup.add(glacierVeinMesh);

  const glacierSnowMesh = new THREE.Mesh(glacierSnowGeo, crispSnowMat);
  realmGroup.add(glacierSnowMesh);

  // 7. Cozy Enterable Alpine Nordic Timber Chalets (East Lakeside Chalet + 4 NW Nordic Village Chalets + Frost Watchtower!)
  houseSys = createRealmHouseSystem({
    THREE,
    realmId: 'snow',
    realmGroup,
    centerX: cX,
    centerZ: cZ,
    floorY: fY,
    doorTheme: 'snow',
    streamThemes: ['snow', 'snow_tower'],
    lightColor: 0xffaa44,
    lightIntensity: 2.75,
    lightRange: 24,
  });

  const chaletWoodParts = [];
  const chaletStoneParts = [];
  const chaletRoofSnowParts = [];
  const chaletGlowParts = [];

  // Single instanced cutaway chalet roof (wood slopes + snow blanket + icicles + ridge + gables = 1 draw call for all 5!)
  const chaletRoofColorParts = [];
  const roofPitch = 0.64;
  for (const side of [-1, 1]) {
    const slope = new THREE.BoxGeometry(8.8, 0.45, 14.0);
    pushColoredPart(THREE, chaletRoofColorParts, slope, { x: -0.4 + side * 3.55, y: 7.25, rz: -side * roofPitch, color: 0x523422 });
    slope.dispose();

    const snowSlope = new THREE.BoxGeometry(9.2, 0.72, 14.4);
    pushColoredPart(THREE, chaletRoofColorParts, snowSlope, { x: -0.4 + side * 3.55, y: 7.75, rz: -side * roofPitch, color: 0xeef7ff });
    snowSlope.dispose();

    for (let k = -5; k <= 5; k += 2) {
      const icH = 0.65 + ((k + 9) % 3) * 0.28;
      const ic = new THREE.ConeGeometry(0.08, icH, 4);
      pushColoredPart(THREE, chaletRoofColorParts, ic, {
        x: -0.4 + side * 7.2,
        y: 4.9 - icH * 0.45,
        z: k * 1.25,
        rx: Math.PI,
        color: 0xd6f4ff,
      });
      ic.dispose();
    }
  }
  const ridgeSnow = new THREE.CylinderGeometry(0.55, 0.55, 14.3, 6);
  pushColoredPart(THREE, chaletRoofColorParts, ridgeSnow, { x: -0.4, y: 10.1, rx: Math.PI * 0.5, color: 0xf4fbff });
  ridgeSnow.dispose();
  for (const gz of [-5.5, 5.5]) {
    const gable = new THREE.ConeGeometry(5.8, 4.4, 4);
    pushColoredPart(THREE, chaletRoofColorParts, gable, {
      x: 0.5,
      y: 7.8,
      z: gz,
      ry: Math.PI * 0.25,
      sz: 0.16,
      color: 0x5a3a26,
    });
    gable.dispose();
  }
  const chaletRoofGeo = trackGeo(mergeColoredGeometries(THREE, chaletRoofColorParts));
  for (let i = 0; i < chaletRoofColorParts.length; i++) chaletRoofColorParts[i].dispose();
  const chaletRoofMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
  const chaletRoofIM = new THREE.InstancedMesh(chaletRoofGeo, chaletRoofMat, 5);
  chaletRoofIM.castShadow = true;
  chaletRoofIM.receiveShadow = true;
  chaletRoofIM.frustumCulled = false;
  realmGroup.add(chaletRoofIM);

  let chaletRoofIdx = 0;
  function addAlpineChalet(ox, oz, yaw = 0, sc = 1.0, chaletId = 'snow_chalet', chaletName = 'Alpine Chalet') {
    const oy = localTerrainH(ox, oz);

    // Stone foundation & tall cobblestone chimney
    const chFound = new THREE.BoxGeometry(10.8, 2.6, 13.4);
    pushLandmarkPart(chaletStoneParts, chFound, { y: -0.3 }, ox, oy, oz, yaw, sc);
    chFound.dispose();

    const chimney = new THREE.BoxGeometry(1.75, 11.4, 1.75);
    pushLandmarkPart(chaletStoneParts, chimney, { x: 4.5, y: 5.7, z: -3.6 }, ox, oy, oz, yaw, sc);
    chimney.dispose();

    const chimneyCap = new THREE.BoxGeometry(2.15, 0.35, 2.15);
    pushLandmarkPart(chaletRoofSnowParts, chimneyCap, { x: 4.5, y: 11.55, z: -3.6 }, ox, oy, oz, yaw, sc);
    chimneyCap.dispose();

    // Hollow dark Nordic timber log walls with wide openable front doorway facing -X porch!
    appendHollowWallBoxParts(THREE, chaletWoodParts, {
      w: 9.2,
      h: 5.0,
      d: 11.4,
      wallT: 0.44,
      doorW: 2.0,
      doorH: 2.9,
      doorFace: '-x',
      localX: 0.5,
      localY: 0.90,
      localZ: 0,
      ox,
      oy,
      oz,
      yaw,
      sc,
      includeFloor: true,
      floorT: 0.14,
    });

    // Wooden porch deck + steps + posts + railings (facing local -X)
    const porchDeck = new THREE.BoxGeometry(3.4, 0.38, 11.8);
    pushLandmarkPart(chaletWoodParts, porchDeck, { x: -5.2, y: 0.92 }, ox, oy, oz, yaw, sc);
    porchDeck.dispose();

    for (let st = 0; st < 3; st++) {
      const step = new THREE.BoxGeometry(0.9, 0.32, 3.6);
      pushLandmarkPart(
        chaletWoodParts,
        step,
        { x: -7.15 - st * 0.72, y: 0.65 - st * 0.28 },
        ox,
        oy,
        oz,
        yaw,
        sc
      );
      step.dispose();
    }

    const postZs = [-5.4, -2.0, 2.0, 5.4];
    for (let i = 0; i < postZs.length; i++) {
      const pPost = new THREE.CylinderGeometry(0.18, 0.22, 4.4, 6);
      pushLandmarkPart(chaletWoodParts, pPost, { x: -6.6, y: 3.2, z: postZs[i] }, ox, oy, oz, yaw, sc);
      pPost.dispose();
    }
    const railN = new THREE.BoxGeometry(0.16, 0.16, 3.5);
    pushLandmarkPart(chaletWoodParts, railN, { x: -6.6, y: 2.0, z: -3.7 }, ox, oy, oz, yaw, sc);
    pushLandmarkPart(chaletWoodParts, railN, { x: -6.6, y: 2.0, z: 3.7 }, ox, oy, oz, yaw, sc);
    railN.dispose();

    // Place roof instance for Sims-style cutaway
    const rIdx = chaletRoofIdx++;
    _p.set(ox, oy, oz);
    _e.set(0, yaw, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc, sc);
    _m.compose(_p, _q, _s);
    chaletRoofIM.setMatrixAt(rIdx, _m);
    const roofSavedMat = _m.clone();

    // Warm Golden-Amber Glowing Windows & Porch Lantern (doorway kept genuinely hollow!)
    const winPositions = [
      [-4.16, 3.3, -3.3, 0.22, 1.85, 2.2],
      [-4.16, 3.3, 3.3, 0.22, 1.85, 2.2],
      [0.5, 3.3, 5.76, 2.4, 1.85, 0.22],
      [0.5, 3.3, -5.76, 2.4, 1.85, 0.22],
    ];
    for (let i = 0; i < winPositions.length; i++) {
      const [wx, wy, wz, sx, sy, sz] = winPositions[i];
      const pane = new THREE.BoxGeometry(sx, sy, sz);
      pushLandmarkPart(chaletGlowParts, pane, { x: wx, y: wy, z: wz }, ox, oy, oz, yaw, sc);
      pane.dispose();
    }
    const porchLantern = new THREE.OctahedronGeometry(0.42, 0);
    pushLandmarkPart(chaletGlowParts, porchLantern, { x: -5.8, y: 4.2 }, ox, oy, oz, yaw, sc);
    porchLantern.dispose();

    // Register enterable chalet with solid 4-wall + closed-door + central banquet table OBB colliders
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cabinOffX = 0.5 * sc;
    const cxLocal = ox + cabinOffX * cosY;
    const czLocal = oz - cabinOffX * sinY;
    houseSys.addHouse({
      id: chaletId,
      name: chaletName,
      theme: 'snow',
      x: cxLocal,
      z: czLocal,
      baseY: oy,
      floorOffsetY: 1.0 * sc,
      yaw: yaw - Math.PI * 0.5, // house-local +Z faces OUT the -X front porch!
      width: 11.4 * sc,
      depth: 9.2 * sc,
      wallHeight: 5.0 * sc,
      roofHeight: 4.6 * sc,
      wallThick: 0.44 * sc,
      doorWidth: 2.0 * sc,
      doorHeight: 2.9 * sc,
      doorStyle: 'swing',
      interiorScale: [1.18 * sc, sc, 1.05 * sc],
      porchBounds: {
        minX: -5.8 * sc,
        maxX: 5.8 * sc,
        minZ: 4.5 * sc,
        maxZ: 9.6 * sc,
        rampZ0: 7.4 * sc,
        rampZ1: 9.6 * sc,
        y0: 1.0 * sc,
        y1: 0.04 * sc,
      },
      furnitureCols: [
        // Carved oak mead banquet table at hall center (solid interior centerpiece!)
        {
          kind: 'box',
          cx: 0,
          cz: 0.25 * 1.05 * sc,
          hx: 1.38 * sc,
          hz: 0.72 * sc,
          minY: fY + oy - 1.4,
          maxY: fY + oy + 2.6 * sc,
        },
      ],
      cutawayTarget: { type: 'instanced', mesh: chaletRoofIM, index: rIdx, matrix: roofSavedMat },
    });
    return oy;
  }

  // 7a. Preserved Hero East Lakeside Alpine Chalet at (+32, -8)
  const chX = 32;
  const chZ = -8;
  const chY = addAlpineChalet(chX, chZ, 0, 1.0, 'snow_east_chalet', 'East Lakeside Chalet');

  // 7b. Second Frozen Alpine Nordic Village / Mountain Outpost around (-220, -210)
  // 4 cozy snow-roofed timber chalets facing the glowing village square & NW frozen lake
  const villageChalets = [
    { x: -206, z: -226, yaw: 0.62, sc: 1.06, id: 'snow_mead_hall', name: "Chief's Mead Hall" },
    { x: -237, z: -223, yaw: -2.45, sc: 0.86, id: 'snow_hunter_lodge', name: "Hunter's Lodge" },
    { x: -236, z: -193, yaw: 2.38, sc: 0.84, id: 'snow_lakeside_cottage', name: 'Lakeside Cottage' },
    { x: -203, z: -194, yaw: -0.68, sc: 0.88, id: 'snow_guide_chalet', name: "Guide's Chalet" },
  ];
  for (let i = 0; i < villageChalets.length; i++) {
    const vc = villageChalets[i];
    addAlpineChalet(vc.x, vc.z, vc.yaw, vc.sc, vc.id, vc.name);
  }
  chaletRoofIM.instanceMatrix.needsUpdate = true;

  // 7c. Enterable Wooden Frost Watchtower at (-218, -242) guarding the NW Nordic Village & northern aurora pass
  {
    const wtX = -218;
    const wtZ = -242;
    const wtY = localTerrainH(wtX, wtZ);

    // Hollow Nordic slate stone ground guardroom with doorway facing +Z village square!
    appendHollowWallBoxParts(THREE, chaletStoneParts, {
      w: 5.2,
      h: 3.8,
      d: 5.2,
      wallT: 0.44,
      doorW: 1.9,
      doorH: 2.75,
      doorFace: '+z',
      localY: -0.2,
      ox: wtX,
      oy: wtY,
      oz: wtZ,
      yaw: 0,
      sc: 1.0,
      includeFloor: true,
      floorT: 0.42,
    });

    // Upper tower structure + lookout deck + snow roof merged into 1 cutaway mesh!
    const wtCutParts = [];
    const legOff = 1.95;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.CylinderGeometry(0.24, 0.34, 10.6, 6);
        pushColoredPart(THREE, wtCutParts, leg, {
          x: wtX + sx * legOff,
          y: wtY + 8.8,
          z: wtZ + sz * legOff,
          color: 0x523422,
        });
        leg.dispose();
      }
    }
    for (const by of [5.4, 9.2, 13.0]) {
      const bx1 = new THREE.BoxGeometry(4.4, 0.28, 0.28);
      pushColoredPart(THREE, wtCutParts, bx1, { x: wtX, y: wtY + by, z: wtZ - legOff, color: 0x523422 });
      pushColoredPart(THREE, wtCutParts, bx1, { x: wtX, y: wtY + by, z: wtZ + legOff, color: 0x523422 });
      bx1.dispose();
      const bz1 = new THREE.BoxGeometry(0.28, 0.28, 4.4);
      pushColoredPart(THREE, wtCutParts, bz1, { x: wtX - legOff, y: wtY + by, z: wtZ, color: 0x523422 });
      pushColoredPart(THREE, wtCutParts, bz1, { x: wtX + legOff, y: wtY + by, z: wtZ, color: 0x523422 });
      bz1.dispose();
    }
    const deck = new THREE.BoxGeometry(5.8, 0.45, 5.8);
    pushColoredPart(THREE, wtCutParts, deck, { x: wtX, y: wtY + 13.4, z: wtZ, color: 0x5a3a26 });
    deck.dispose();
    for (const side of [-1, 1]) {
      const paraZ = new THREE.BoxGeometry(5.8, 1.15, 0.28);
      pushColoredPart(THREE, wtCutParts, paraZ, { x: wtX, y: wtY + 14.1, z: wtZ + side * 2.75, color: 0x523422 });
      paraZ.dispose();
      const paraX = new THREE.BoxGeometry(0.28, 1.15, 5.8);
      pushColoredPart(THREE, wtCutParts, paraX, { x: wtX + side * 2.75, y: wtY + 14.1, z: wtZ, color: 0x523422 });
      paraX.dispose();
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const rp = new THREE.CylinderGeometry(0.16, 0.18, 3.2, 6);
        pushColoredPart(THREE, wtCutParts, rp, {
          x: wtX + sx * 2.55,
          y: wtY + 15.2,
          z: wtZ + sz * 2.55,
          color: 0x523422,
        });
        rp.dispose();
      }
    }
    const wtRoofWood = new THREE.ConeGeometry(4.6, 3.4, 4);
    pushColoredPart(THREE, wtCutParts, wtRoofWood, { x: wtX, y: wtY + 18.2, z: wtZ, ry: Math.PI * 0.25, color: 0x523422 });
    wtRoofWood.dispose();
    const wtRoofSnow = new THREE.ConeGeometry(4.85, 3.2, 4);
    pushColoredPart(THREE, wtCutParts, wtRoofSnow, { x: wtX, y: wtY + 18.75, z: wtZ, ry: Math.PI * 0.25, color: 0xeef7ff });
    wtRoofSnow.dispose();

    const wtCutGeo = trackGeo(mergeColoredGeometries(THREE, wtCutParts));
    for (let i = 0; i < wtCutParts.length; i++) wtCutParts[i].dispose();
    const wtCutMesh = new THREE.Mesh(wtCutGeo, chaletRoofMat);
    wtCutMesh.castShadow = true;
    realmGroup.add(wtCutMesh);

    const wtBeacon = new THREE.OctahedronGeometry(0.85, 0);
    pushTransformedPart(THREE, chaletGlowParts, wtBeacon, {
      x: wtX,
      y: wtY + 15.4,
      z: wtZ,
      sy: 1.35,
    });
    wtBeacon.dispose();

    houseSys.addHouse({
      id: 'snow_watchtower',
      name: 'Frost Watchtower',
      theme: 'snow_tower',
      x: wtX,
      z: wtZ,
      baseY: wtY,
      floorOffsetY: 0.22,
      yaw: 0,
      width: 5.2,
      depth: 5.2,
      wallHeight: 3.8,
      roofHeight: 16.5,
      wallThick: 0.44,
      doorWidth: 1.9,
      doorHeight: 2.75,
      doorStyle: 'swing',
      interiorScale: [1, 1, 1],
      cutawayTarget: { type: 'meshes', list: [wtCutMesh] },
    });
  }

  // 7d. Warm Central Nordic Village Hearth Brazier / Bonfire at (-220, -210)
  {
    const vbY = localTerrainH(VILLAGE_CX, VILLAGE_CZ);
    const hearthRing = new THREE.CylinderGeometry(2.1, 2.5, 0.95, 8);
    pushTransformedPart(THREE, chaletStoneParts, hearthRing, {
      x: VILLAGE_CX,
      y: vbY + 0.35,
      z: VILLAGE_CZ,
    });
    hearthRing.dispose();

    const hearthGlow = new THREE.OctahedronGeometry(1.15, 0);
    pushTransformedPart(THREE, chaletGlowParts, hearthGlow, {
      x: VILLAGE_CX,
      y: vbY + 1.35,
      z: VILLAGE_CZ,
      sy: 1.45,
    });
    hearthGlow.dispose();

    colliders.push({ type: 'cyl', x: cX + VILLAGE_CX, z: cZ + VILLAGE_CZ, r: 2.35, minY: fY + vbY - 1, maxY: fY + vbY + 3.2 });
  }
  houseSys.finalize();

  const chaletWoodGeo = trackGeo(mergeBufferGeometries(THREE, chaletWoodParts));
  const chaletStoneGeo = trackGeo(mergeBufferGeometries(THREE, chaletStoneParts));
  const chaletSnowGeo = trackGeo(mergeBufferGeometries(THREE, chaletRoofSnowParts));
  const chaletGlowGeo = trackGeo(mergeBufferGeometries(THREE, chaletGlowParts));
  for (let i = 0; i < chaletWoodParts.length; i++) chaletWoodParts[i].dispose();
  for (let i = 0; i < chaletStoneParts.length; i++) chaletStoneParts[i].dispose();
  for (let i = 0; i < chaletRoofSnowParts.length; i++) chaletRoofSnowParts[i].dispose();
  for (let i = 0; i < chaletGlowParts.length; i++) chaletGlowParts[i].dispose();

  const chaletWoodMat = makeToonOrStd(0x523422, { roughness: 0.88 });
  const chaletGlowMat = makeStdMat({
    color: 0xffd27a,
    emissive: 0xff9b28,
    emissiveIntensity: 1.45,
    roughness: 0.25,
  });

  const chaletWoodMesh = new THREE.Mesh(chaletWoodGeo, chaletWoodMat);
  chaletWoodMesh.castShadow = true;
  chaletWoodMesh.receiveShadow = true;
  realmGroup.add(chaletWoodMesh);

  const chaletStoneMesh = new THREE.Mesh(chaletStoneGeo, nordicSlateMat);
  chaletStoneMesh.castShadow = true;
  chaletStoneMesh.receiveShadow = true;
  realmGroup.add(chaletStoneMesh);

  const chaletSnowMesh = new THREE.Mesh(chaletSnowGeo, crispSnowMat);
  chaletSnowMesh.castShadow = true;
  chaletSnowMesh.receiveShadow = true;
  realmGroup.add(chaletSnowMesh);

  const chaletGlowMesh = new THREE.Mesh(chaletGlowGeo, chaletGlowMat);
  realmGroup.add(chaletGlowMesh);

  // Subtle cozy warm PointLights bathing the East Chalet porch & NW Nordic Village Square
  const chaletLight = new THREE.PointLight(0xffaa44, 2.4, 34, 1.6);
  chaletLight.position.set(chX - 6.0, chY + 4.4, chZ + 1.5);
  realmGroup.add(chaletLight);

  const villageLight = new THREE.PointLight(0xffa63d, 3.0, 56, 1.5);
  villageLight.position.set(VILLAGE_CX, VILLAGE_BASE_H + 4.2, VILLAGE_CZ);
  realmGroup.add(villageLight);

  // 8. Arched Timber Footbridge at (-30, -2) + NW Glacial Basin Timber Lookout Pier at (-272, -195)
  const bridgeWoodParts = [];
  const bridgeSnowParts = [];
  const plankCount = 22;
  for (let i = 0; i <= plankCount; i++) {
    const u = i / plankCount;
    const bz = lerp(BRIDGE_Z_MIN, BRIDGE_Z_MAX, u);
    const by = bridgeDeckLocalH(BRIDGE_X, bz);
    const slope = Math.cos(u * Math.PI) * 0.28;

    const plank = new THREE.BoxGeometry(BRIDGE_HALF_W * 2.0, 0.22, 0.62);
    pushTransformedPart(THREE, bridgeWoodParts, plank, {
      x: BRIDGE_X,
      y: by - 0.11,
      z: bz,
      rx: -slope,
    });
    plank.dispose();

    if (i % 4 === 0) {
      for (const side of [-1, 1]) {
        const post = new THREE.BoxGeometry(0.22, 1.35, 0.22);
        pushTransformedPart(THREE, bridgeWoodParts, post, {
          x: BRIDGE_X + side * (BRIDGE_HALF_W - 0.12),
          y: by + 0.58,
          z: bz,
        });
        post.dispose();

        const pSnow = new THREE.BoxGeometry(0.26, 0.14, 0.26);
        pushTransformedPart(THREE, bridgeSnowParts, pSnow, {
          x: BRIDGE_X + side * (BRIDGE_HALF_W - 0.12),
          y: by + 1.30,
          z: bz,
        });
        pSnow.dispose();

        if (i > 0 && i < plankCount) {
          const piling = new THREE.CylinderGeometry(0.16, 0.20, by + 1.4, 6);
          pushTransformedPart(THREE, bridgeWoodParts, piling, {
            x: BRIDGE_X + side * (BRIDGE_HALF_W - 0.2),
            y: (by - 1.4) * 0.5,
            z: bz,
          });
          piling.dispose();
        }
      }
    }

    if (i < plankCount) {
      const bzNext = lerp(BRIDGE_Z_MIN, BRIDGE_Z_MAX, (i + 1) / plankCount);
      const byNext = bridgeDeckLocalH(BRIDGE_X, bzNext);
      const midZ = (bz + bzNext) * 0.5;
      const midY = (by + byNext) * 0.5 + 1.15;
      const dz = bzNext - bz;
      const dy = byNext - by;
      const segLen = Math.hypot(dz, dy) + 0.08;
      const segPitch = -Math.atan2(dy, dz);
      for (const side of [-1, 1]) {
        const rail = new THREE.BoxGeometry(0.15, 0.14, segLen);
        pushTransformedPart(THREE, bridgeWoodParts, rail, {
          x: BRIDGE_X + side * (BRIDGE_HALF_W - 0.12),
          y: midY,
          z: midZ,
          rx: segPitch,
        });
        rail.dispose();
      }
    }
  }

  // Rustic Nordic Timber Lookout Pier jutting onto the Northwest Frozen Glacial Basin
  const pierDeckY = NW_LAKE_ICE_Y + 0.92;
  const pierPlanks = 20;
  for (let i = 0; i <= pierPlanks; i++) {
    const px = lerp(NW_PIER_X_MIN, NW_PIER_X_MAX, i / pierPlanks);
    const py = nwPierDeckLocalH(px, NW_PIER_Z) || pierDeckY;
    const plk = new THREE.BoxGeometry(0.86, 0.22, NW_PIER_HALF_W * 2.0);
    pushTransformedPart(THREE, bridgeWoodParts, plk, { x: px, y: py - 0.11, z: NW_PIER_Z });
    plk.dispose();

    if (i % 5 === 0) {
      for (const side of [-1, 1]) {
        const pz = NW_PIER_Z + side * (NW_PIER_HALF_W - 0.18);
        const piling = new THREE.CylinderGeometry(0.18, 0.22, 3.6, 6);
        pushTransformedPart(THREE, bridgeWoodParts, piling, { x: px, y: py - 1.1, z: pz });
        piling.dispose();

        const pCap = new THREE.BoxGeometry(0.32, 0.16, 0.32);
        pushTransformedPart(THREE, bridgeSnowParts, pCap, { x: px, y: py + 0.78, z: pz });
        pCap.dispose();
      }
    }
  }

  const bridgeWoodGeo = trackGeo(mergeBufferGeometries(THREE, bridgeWoodParts));
  const bridgeSnowGeo = trackGeo(mergeBufferGeometries(THREE, bridgeSnowParts));
  for (let i = 0; i < bridgeWoodParts.length; i++) bridgeWoodParts[i].dispose();
  for (let i = 0; i < bridgeSnowParts.length; i++) bridgeSnowParts[i].dispose();

  const bridgeWoodMesh = new THREE.Mesh(bridgeWoodGeo, chaletWoodMat);
  bridgeWoodMesh.castShadow = true;
  bridgeWoodMesh.receiveShadow = true;
  realmGroup.add(bridgeWoodMesh);

  const bridgeSnowMesh = new THREE.Mesh(bridgeSnowGeo, crispSnowMat);
  realmGroup.add(bridgeSnowMesh);

  // 9. 48 Warm Glowing Frost-Iron Trail Lanterns (InstancedMesh) curving through inner & outer alpine trails
  const lanternCoords = [
    // Inner Frostveil Promenade & Central Vista (16 preserved!)
    [-5.8, 40], [5.8, 40],
    [-6.2, 31], [6.2, 31],
    [-6.8, 22], [6.8, 22],
    [13.5, 16], [20.5, 9], [23.8, 1], [23.5, -6], [23.5, -13],
    [-14.5, 16], [-22.5, 11], [-27.5, 6.2], [-27.5, -10.5],
    [11.5, -40],
    // Scenic Trail Northwest -> Nordic Mountain Village (-220, -210)
    [-46, -68], [-78, -96], [-112, -124], [-146, -152], [-180, -178],
    // Nordic Village Square & Lakeside Pier Lanterns
    [-212, -206], [-228, -206], [-212, -218], [-228, -218],
    [-218, -234], [-252, -204], [-264, -192], [-278, -193],
    // Scenic Trail Northeast -> Colossal Glacial Ice Cathedral (+240, -290)
    [42, -74], [78, -114], [116, -154], [154, -194], [192, -232],
    [224, -252], [256, -252], [228, -270], [252, -270],
    // Scenic Trail Southwest -> SW Giant Ice Arch (-190, +160)
    [-58, 56], [-102, 88], [-146, 122], [-174, 148], [-214, 178],
    // Scenic Trail Southeast -> SE Giant Ice Arch (+260, +140)
    [68, 52], [124, 78], [182, 106], [236, 130], [286, 156],
  ];
  const lanternCount = lanternCoords.length; // 48

  const lPostParts = [];
  const lPole = new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6);
  pushTransformedPart(THREE, lPostParts, lPole, { y: 1.6 });
  lPole.dispose();
  const lArm = new THREE.BoxGeometry(0.75, 0.10, 0.10);
  pushTransformedPart(THREE, lPostParts, lArm, { x: 0.34, y: 3.12 });
  lArm.dispose();
  const lHood = new THREE.ConeGeometry(0.32, 0.28, 5);
  pushTransformedPart(THREE, lPostParts, lHood, { x: 0.64, y: 2.96 });
  lHood.dispose();
  const lPostGeo = trackGeo(mergeBufferGeometries(THREE, lPostParts));
  for (let i = 0; i < lPostParts.length; i++) lPostParts[i].dispose();

  const lCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.24, 0));
  const frostIronMat = makeToonOrStd(0x222c3a, { roughness: 0.55, metalness: 0.45 });

  const lanternPostIM = new THREE.InstancedMesh(lPostGeo, frostIronMat, lanternCount);
  const lanternCoreIM = new THREE.InstancedMesh(lCoreGeo, chaletGlowMat, lanternCount);
  lanternPostIM.castShadow = true;

  for (let i = 0; i < lanternCount; i++) {
    const [lx, lz] = lanternCoords[i];
    const baseH = localTerrainH(lx, lz);
    const pierH = nwPierDeckLocalH(lx, lz);
    let ly = Math.hypot(lx, lz) < 76 ? Math.max(LAKE_ICE_Y, baseH) : baseH;
    if (pierH !== null && pierH > ly) ly = pierH;
    const faceAngle = Math.atan2(-lx, -lz);
    _p.set(lx, ly - 0.08, lz);
    _e.set(0, faceAngle, 0);
    _q.setFromEuler(_e);
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    lanternPostIM.setMatrixAt(i, _m);

    const cx = lx + Math.cos(faceAngle) * 0.64;
    const cz = lz - Math.sin(faceAngle) * 0.64;
    _p.set(cx, ly + 2.66, cz);
    _m.compose(_p, _q, _s);
    lanternCoreIM.setMatrixAt(i, _m);
  }
  lanternPostIM.instanceMatrix.needsUpdate = true;
  lanternCoreIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(lanternPostIM, lanternCoreIM);

  // 10. Frost-Crusted Alpine Boulders (120) & Glowing Ice Crystal Clusters (56) via InstancedMesh
  const boulderCount = 120;
  const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(1.5, 0));
  const boulderIM = new THREE.InstancedMesh(boulderGeo, nordicSlateMat, boulderCount);
  const rngRock = mulberry32(55123);
  let placedRocks = 0;
  for (let tries = 0; tries < 2400 && placedRocks < boulderCount; tries++) {
    const isInner = placedRocks < 28;
    const a = rngRock() * Math.PI * 2;
    const r = isInner ? 34 + rngRock() * 96 : 135 + Math.sqrt(rngRock()) * 475;
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    if (Math.abs(rx) < 12 && rz > 14 && rz < 58) continue;
    if (Math.hypot(rx - chX, rz - chZ) < 13) continue;
    if (Math.hypot(rx - BRIDGE_X, rz - BRIDGE_Z_MID) < 10) continue;
    if (Math.hypot(rx - NW_LAKE_CX, rz - NW_LAKE_CZ) < 64) continue;
    if (Math.hypot(rx - VILLAGE_CX, rz - VILLAGE_CZ) < 38) continue;
    if (Math.hypot(rx - CATHEDRAL_CX, rz - CATHEDRAL_CZ) < 46) continue;
    if (Math.hypot(rx - SW_ARCH_CX, rz - SW_ARCH_CZ) < 24) continue;
    if (Math.hypot(rx - SE_ARCH_CX, rz - SE_ARCH_CZ) < 24) continue;
    const ry = localTerrainH(rx, rz);
    if (r < 75 && ry < 0.25) continue;
    const scaleBoost = isInner ? 1.0 : 1.55;
    const sx = (0.8 + rngRock() * 1.4) * scaleBoost;
    const sy = (0.55 + rngRock() * 0.85) * scaleBoost;
    const sz = (0.8 + rngRock() * 1.4) * scaleBoost;
    _p.set(rx, ry + sy * 0.32, rz);
    _e.set(rngRock(), rngRock() * Math.PI * 2, rngRock());
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    boulderIM.setMatrixAt(placedRocks++, _m);
  }
  boulderIM.count = placedRocks;
  boulderIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(boulderIM);

  const clusterParts = [];
  const clA = new THREE.ConeGeometry(0.65, 3.2, 5);
  pushTransformedPart(THREE, clusterParts, clA, { y: 1.5 });
  clA.dispose();
  const clB = new THREE.ConeGeometry(0.45, 2.2, 5);
  pushTransformedPart(THREE, clusterParts, clB, { x: 0.55, y: 1.0, rz: -0.32 });
  clB.dispose();
  const clC = new THREE.ConeGeometry(0.42, 1.9, 5);
  pushTransformedPart(THREE, clusterParts, clC, { x: -0.48, y: 0.85, z: 0.35, rz: 0.28, rx: 0.22 });
  clC.dispose();
  const clusterGeo = trackGeo(mergeBufferGeometries(THREE, clusterParts));
  for (let i = 0; i < clusterParts.length; i++) clusterParts[i].dispose();

  const clusterCoords = [
    // Inner hero crystal clusters (14 preserved!)
    [-21, -36], [22, -38], [-16, -62], [17, -64],
    [-36, -24], [38, -28], [-40, 14], [42, 18],
    [-26, 36], [26, 36], [-12, -48], [12, -48],
    [-46, -10], [48, -18],
    // Outer crystal groves framing the Cathedral, Giant Ice Arches, NW Basin & Icefalls (+42!)
    [205, -245], [275, -245], [198, -285], [282, -285], [206, -328], [274, -328],
    [172, -210], [218, -218], [262, -218], [140, -172],
    [-168, 138], [-212, 182], [-172, 180], [-208, 140],
    [238, 118], [282, 162], [240, 162], [280, 118],
    [-276, -144], [-388, -148], [-392, -222], [-294, -242],
    [-112, -308], [-92, -314], [378, -46], [382, -78],
    [-312, 248], [-330, 236], [26, -408], [58, -408],
    [-150, -68], [148, -68], [-265, 42], [295, -45],
    [-75, 225], [85, 235], [-435, -165], [445, -185],
    [-245, -355], [155, -395], [-385, 165], [375, 195],
  ];
  const clusterCount = clusterCoords.length; // 56
  const crystalClusterIM = new THREE.InstancedMesh(clusterGeo, glacialCrystalMat, clusterCount);
  for (let i = 0; i < clusterCount; i++) {
    const [cx, cz] = clusterCoords[i];
    const baseH = localTerrainH(cx, cz);
    const cy = Math.hypot(cx, cz) < 76 ? Math.max(LAKE_ICE_Y, baseH) : baseH;
    const sc = (i < 14 ? 0.85 : 1.25) + (i % 4) * 0.28;
    _p.set(cx, cy - 0.15, cz);
    _e.set(0, i * 1.3, 0);
    _q.setFromEuler(_e);
    _s.set(sc, sc * 1.2, sc);
    _m.compose(_p, _q, _s);
    crystalClusterIM.setMatrixAt(i, _m);
  }
  crystalClusterIM.instanceMatrix.needsUpdate = true;
  realmGroup.add(crystalClusterIM);

  // 11. Colossal Matching Return Portal (22m tall) at returnOffset [0, 48] facing -Z
  const retLocalX = SNOW_REALM_DEF.returnOffset[0];
  const retLocalZ = SNOW_REALM_DEF.returnOffset[1];
  const retLocalY = localTerrainH(retLocalX, retLocalZ);

  const returnPortalGroup = new THREE.Group();
  returnPortalGroup.name = 'SnowRealmReturnPortal';
  returnPortalGroup.position.set(retLocalX, retLocalY, retLocalZ);
  returnPortalGroup.rotation.y = Math.PI; // Facing -Z toward Spawn & Frozen Lake!

  const retGate = buildPortalGate(true);
  const retStoneMesh = new THREE.Mesh(retGate.stoneGeo, nordicSlateMat);
  retStoneMesh.castShadow = true;
  retStoneMesh.receiveShadow = true;
  returnPortalGroup.add(retStoneMesh);

  const retSnowMesh = new THREE.Mesh(retGate.snowGeo, crispSnowMat);
  returnPortalGroup.add(retSnowMesh);

  const retCrystalMesh = new THREE.Mesh(retGate.crystalGeo, returnCrystalMat);
  returnPortalGroup.add(retCrystalMesh);

  const retBox = new THREE.Box3();
  retBox.expandByObject(retStoneMesh);
  retBox.expandByObject(retCrystalMesh);
  const measuredReturnHeight = retBox.max.y;

  // Emerald-cyan return vortex
  const retVortexGeo = trackGeo(new THREE.PlaneGeometry(9.6, 11.4, 1, 1));
  const retVortexMat = trackMat(createAuroraVortexMaterial(THREE, true));
  const retVortexMesh = new THREE.Mesh(retVortexGeo, retVortexMat);
  retVortexMesh.position.set(0, 7.9, 0);
  returnPortalGroup.add(retVortexMesh);

  // Rotating emerald-cyan return ring
  const retRingGeo = buildSnowflakeRingGeo(5.2, 8, 0.14);
  const retRingMat = makeStdMat({
    color: 0x62ffd4,
    emissive: 0x26f5b8,
    emissiveIntensity: 1.15,
    roughness: 0.18,
  });
  const retRingMesh = new THREE.Mesh(retRingGeo, retRingMat);
  retRingMesh.position.set(0, 8.1, 0.24);
  returnPortalGroup.add(retRingMesh);

  // Return Portal Banner Plaque
  const retBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ RETURN TO OVERWORLD PORTAL ✦',
      'LEAVE SNOW KINGDOM',
      'Step into the portal or press [E] to return',
      '#3effc8',
      '#c8fff0'
    )
  );
  const retBannerGeo = trackGeo(new THREE.PlaneGeometry(8.6, 2.7));
  const retBannerMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: retBannerTex,
      side: THREE.DoubleSide,
    })
  );
  const retBannerMesh = new THREE.Mesh(retBannerGeo, retBannerMat);
  retBannerMesh.position.set(0, 16.4, 1.45);
  returnPortalGroup.add(retBannerMesh);

  realmGroup.add(returnPortalGroup);

  // Colliders for the twin return portal pillars (leaving center arch clear!)
  colliders.push({ type: 'cyl', x: cX + retLocalX - 5.9, z: cZ + retLocalZ, r: 2.1, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });
  colliders.push({ type: 'cyl', x: cX + retLocalX + 5.9, z: cZ + retLocalZ, r: 2.1, minY: fY + retLocalY - 2, maxY: fY + retLocalY + 23 });

  // 12. Live Swirling 3D Snowfall (2,000 soft snow particles dynamically centered/wrapped around player anywhere in 1,300m x 1,300m!)
  const snowCount = 2000;
  const snowHalfSpan = 72.0;
  const snowHeightSpan = 42.0;
  const snowPosArr = new Float32Array(snowCount * 3);
  const snowVelY = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  const rngSnow = mulberry32(202612);
  for (let i = 0; i < snowCount; i++) {
    snowPosArr[i * 3] = (rngSnow() - 0.5) * snowHalfSpan * 2.0;
    snowPosArr[i * 3 + 1] = rngSnow() * snowHeightSpan;
    snowPosArr[i * 3 + 2] = (rngSnow() - 0.5) * snowHalfSpan * 2.0;
    snowVelY[i] = 1.65 + rngSnow() * 1.95;
    snowPhase[i] = rngSnow() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPosArr, 3));
  trackGeo(snowGeo);
  const snowMat = trackMat(
    new THREE.PointsMaterial({
      map: flakeTex,
      color: 0xf0fbff,
      size: 0.52,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.position.set(0, 0, 34);
  snowPoints.frustumCulled = false;
  realmGroup.add(snowPoints);

  let hasSnowCenter = false;
  let lastSnowX = 0;
  let lastSnowY = 2.0;
  let lastSnowZ = 34.0;

  // 13. Glacial Ice-Sparkle Motes floating softly over the central lake, Glacial Cathedral & NW Basin (360 particles)
  const moteCount = 360;
  const motePos = new Float32Array(moteCount * 3);
  const rngMote = mulberry32(60991);
  for (let i = 0; i < moteCount; i++) {
    const a = rngMote() * Math.PI * 2;
    if (i < 160) {
      // Central frozen lake & arch
      const rad = rngMote() * 54.0;
      motePos[i * 3] = Math.cos(a) * rad;
      motePos[i * 3 + 1] = 0.8 + rngMote() * 16.0;
      motePos[i * 3 + 2] = -22 + Math.sin(a) * rad;
    } else if (i < 270) {
      // Colossal Glacial Ice Cathedral crystal sanctuary
      const rad = rngMote() * 44.0;
      motePos[i * 3] = CATHEDRAL_CX + Math.cos(a) * rad;
      motePos[i * 3 + 1] = CATHEDRAL_BASE_H + 1.5 + rngMote() * 36.0;
      motePos[i * 3 + 2] = CATHEDRAL_CZ + Math.sin(a) * rad;
    } else {
      // Northwest Frozen Glacial Basin
      const rad = rngMote() * 56.0;
      motePos[i * 3] = NW_LAKE_CX + Math.cos(a) * rad;
      motePos[i * 3 + 1] = NW_LAKE_ICE_Y + 0.8 + rngMote() * 14.0;
      motePos[i * 3 + 2] = NW_LAKE_CZ + Math.sin(a) * rad;
    }
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  trackGeo(moteGeo);
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      map: flakeTex,
      color: 0x7ef2ff,
      size: 0.56,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  realmGroup.add(motePoints);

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

    // 2. Smooth push-out from ALL inner & outer solid landmarks (height-aware!) + enterable houses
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
      } else if (col.type === 'obox') {
        const dx = pos.x - col.cx;
        const dz = pos.z - col.cz;
        let lx = dx * col.cos - dz * col.sin;
        let lz = dx * col.sin + dz * col.cos;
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
          pos.x = col.cx + lx * col.cos + lz * col.sin;
          pos.z = col.cz - lx * col.sin + lz * col.cos;
          hit = true;
        }
      }
    }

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

    // 4. Floor clamp (never sink beneath snow, lake ice, or chalet interior floors)
    const fy = floorAt(pos.x, pos.z, pos.y);
    if (fy !== null && Number.isFinite(pos.y) && pos.y < fy) {
      pos.y = fy;
      hit = true;
    }

    return hit;
  }

  /* ===== ANIMATION UPDATE ===== */

  const _dummy = new THREE.Object3D();

  function update(dt, t, playerPos, isActiveRealm = false) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;

    if (!mountainLoadStarted && !disposed && ctx.GLTFLoader &&
        (isActiveRealm || (playerPos && Math.hypot(playerPos.x - owX, playerPos.z - owZ) < 45))) {
      mountainLoadStarted = true;
      loadMountains('snowy_mountain_-_terrain.glb', false).catch(err => console.warn('[Frostveil] Ranges:', err));
      loadMountains('snowy_mountain.glb', true).catch(err => console.warn('[Frostveil] Summits:', err));
    }

    if (isActiveRealm) {
      skyDomeMat.uniforms.uTime.value = safeT;
      retVortexMat.uniforms.uTime.value = safeT;
      retRingMesh.rotation.z = safeT * 0.72;

      // Keep 1,450m Polar Aurora Sky Dome centered on player XZ so starry aurora sky NEVER clips even at r = 650m flying high!
      const targetLx = playerPos && Number.isFinite(playerPos.x) ? playerPos.x - cX : 0;
      const targetLy = playerPos && Number.isFinite(playerPos.y) ? playerPos.y - fY : 2.0;
      const targetLz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z - cZ : 34.0;
      skyDomeMesh.position.set(targetLx, 0, targetLz);

      // Subtle warm fireplace & hearth flicker + crystalline sanctuary pulse
      chaletLight.intensity = 2.25 + Math.sin(safeT * 5.3) * 0.18 + Math.cos(safeT * 8.7) * 0.10;
      villageLight.intensity = 2.85 + Math.sin(safeT * 4.7 + 1.1) * 0.24 + Math.cos(safeT * 7.9) * 0.12;
      cathedralLight.intensity = 3.0 + Math.sin(safeT * 1.9) * 0.45;

      // Dynamically center & world-wrap 2,000 live 3D snowflakes around player anywhere in 1,300m x 1,300m
      const dpx = hasSnowCenter ? clamp(targetLx - lastSnowX, -snowHalfSpan, snowHalfSpan) : 0;
      const dpy = hasSnowCenter ? clamp(targetLy - lastSnowY, -snowHeightSpan * 0.5, snowHeightSpan * 0.5) : 0;
      const dpz = hasSnowCenter ? clamp(targetLz - lastSnowZ, -snowHalfSpan, snowHalfSpan) : 0;
      lastSnowX = targetLx;
      lastSnowY = targetLy;
      lastSnowZ = targetLz;
      hasSnowCenter = true;
      snowPoints.position.set(targetLx, targetLy - 6.0, targetLz);

      const sAttr = snowGeo.attributes.position;
      const arr = sAttr.array;
      const windX = Math.sin(safeT * 0.35) * 1.45 + 0.65;
      const windZ = Math.cos(safeT * 0.28) * 1.15 + 0.35;
      const spanXZ = snowHalfSpan * 2.0;
      for (let i = 0; i < snowCount; i++) {
        const i3 = i * 3;
        const ph = snowPhase[i];
        let x = arr[i3] - dpx + (windX + Math.sin(safeT * 1.4 + ph) * 0.85) * safeDt;
        let y = arr[i3 + 1] - dpy - snowVelY[i] * safeDt;
        let z = arr[i3 + 2] - dpz + (windZ + Math.cos(safeT * 1.2 + ph) * 0.75) * safeDt;

        if (y < 0) y += snowHeightSpan;
        else if (y > snowHeightSpan) y -= snowHeightSpan;
        if (x > snowHalfSpan) x -= spanXZ;
        else if (x < -snowHalfSpan) x += spanXZ;
        if (z > snowHalfSpan) z -= spanXZ;
        else if (z < -snowHalfSpan) z += spanXZ;

        arr[i3] = x;
        arr[i3 + 1] = y;
        arr[i3 + 2] = z;
      }
      sAttr.needsUpdate = true;

      // Gentle breathing drift on glacial ice-sparkle motes
      motePoints.position.y = Math.sin(safeT * 0.65) * 0.75;
      if (houseSys) houseSys.update(safeDt, safeT, playerPos);
    } else {
      // Distance-cull Overworld gate animation when player is far away
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - owX, playerPos.z - owZ) > 280) return;
      }
      owVortexMat.uniforms.uTime.value = safeT;
      beaconMat.uniforms.uTime.value = safeT;
      brazierFlameMat.uniforms.uTime.value = safeT;
      auraMat.uniforms.uTime.value = safeT;

      ringOuterMesh.rotation.z = safeT * 0.42;
      ringInnerMesh.rotation.z = -safeT * 0.68;
      ringInnerMesh.rotation.y = Math.sin(safeT * 0.75) * 0.16;

      // Orbiting ice shards around the colossal 24m gate
      for (let i = 0; i < 16; i++) {
        const a = safeT * 0.52 + (i / 16) * Math.PI * 2;
        const radX = 6.9 + (i % 3) * 0.85;
        const radY = 5.4 + (i % 2) * 0.9;
        _dummy.position.set(
          Math.cos(a) * radX,
          9.4 + Math.sin(a) * radY + Math.sin(safeT * 1.8 + i) * 0.35,
          Math.sin(a * 2.0 + i) * 1.65
        );
        _dummy.rotation.set(safeT * 0.9 + i, a, 0.35);
        const sc = 0.75 + (i % 4) * 0.22;
        _dummy.scale.set(sc * 0.7, sc * 1.65, sc * 0.7);
        _dummy.updateMatrix();
        owShardsIM.setMatrixAt(i, _dummy.matrix);
      }
      owShardsIM.instanceMatrix.needsUpdate = true;

      // Gentle localized falling snow around the Overworld Gate
      const owAttr = owSnowGeo.attributes.position;
      const oArr = owAttr.array;
      for (let i = 0; i < owSnowCount; i++) {
        const i3 = i * 3;
        const ph = owSnowSeed[i];
        let x = oArr[i3] + Math.sin(safeT * 1.1 + ph) * 0.55 * safeDt;
        let y = oArr[i3 + 1] - (1.4 + (i % 5) * 0.25) * safeDt;
        let z = oArr[i3 + 2] + Math.cos(safeT * 0.9 + ph) * 0.45 * safeDt;
        if (y < 0.4) y += 24.0;
        if (x > 13.0) x -= 26.0;
        else if (x < -13.0) x += 26.0;
        if (z > 12.0) z -= 24.0;
        else if (z < -12.0) z += 24.0;
        oArr[i3] = x;
        oArr[i3 + 1] = y;
        oArr[i3 + 2] = z;
      }
      owAttr.needsUpdate = true;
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
      id: SNOW_REALM_DEF.id,
      radius: SNOW_REALM_DEF.radius,
      worldSpanMeters: SNOW_REALM_DEF.radius * 2,
      skyDomeRadius: 1450,
      portalHeight: Number(measuredPortalHeight.toFixed(2)),
      portalWidth: Number(measuredPortalWidth.toFixed(2)),
      returnPortalHeight: Number(measuredReturnHeight.toFixed(2)),
      portalDrawCalls: pStats.drawCalls,
      realmDrawCalls: rStats.drawCalls,
      drawEstimate: pStats.drawCalls + rStats.drawCalls,
      meshCount: pStats.meshes + rStats.meshes,
      instancedMeshCount: pStats.instanced + rStats.instanced,
      pointsCount: pStats.points + rStats.points,
      pineCount: placedPines,
      peakCount,
      rangeCount,
      chaletCount: 5,
      watchtowerCount: 1,
      iceArchCount: 3,
      icefallCount: icefallSpecs.length,
      glacierMonolithCount: glacierSpecs.length,
      frozenLakeCount: 2,
      lanternCount,
      boulderCount: placedRocks,
      crystalClusterCount: clusterCount,
      snowParticleCount: snowCount,
      moteParticleCount: moteCount,
      colliderCount: colliders.length,
    };
  }

  function dispose() {
    disposed = true;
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

  // Run one initial tick so instanced shards have valid initial matrices
  update(0.016, 0, null, false);

  return {
    def: SNOW_REALM_DEF,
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
