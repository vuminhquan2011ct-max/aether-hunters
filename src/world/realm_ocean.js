// Colossal Sunken Atlantis Sea Teleport Portal & Mega-Expanded Deep Underwater Ocean World
// ("Đáy Đại Dương Atlantis — Rạn San Hô Sâu Thẳm & Thành Cổ Đáy Biển")
// Owns:
//   - 24.84m-tall Overworld Atlantis Marble & Golden Trident Sea Gate at (135, -0.98, 165) with
//     walkable circular marble sea-dais, submerged seabed columns, and 24m coral-stone causeway pier.
//   - 1,300m x 1,300m (radius = 650m) Explorable Deep Underwater Ocean World at (-10400, 120, -4000):
//     dual-tier live animated-caustics seabed (128x128 inner + 144x144 outer), r=1400m Snell's-window
//     ocean surface ceiling at y=225m, r=1460m abyssal dome, 48 volumetric sunlight god-rays,
//     Sunken Atlantis Rotunda + Heart-of-the-Ocean Pearl, Ruined Atlantean Sea-Aqueduct Arches,
//     Sunken Amphitheater Marble Colonnade, Giant Sunken Shipwreck Wooden Galleon,
//     7 monumental natural coral rock arches, 650 instanced multi-species corals, 550 swaying giant kelp,
//     480 schooling tropical reef fish (8 schools), 42 pulsing bioluminescent jellyfish,
//     16 gliding giant manta rays, 3 colossal 38m bioluminescent blue whales,
//     2,000 dynamically-wrapping rising air bubbles & marine snow, 22m matching return portal,
//     smooth collisions, and clean dispose().
// All GLSL shaders are NaN-safe and strictly avoid exponentiation intrinsics (pure multiplication only).

export const OCEAN_REALM_DEF = {
  id: 'ocean',
  name: 'Đáy Đại Dương Atlantis',
  shortName: 'Thế Giới Đại Dương',
  subtitle: 'Rạn San Hô Sâu Thẳm & Thành Cổ Đáy Biển',
  portalTitle: 'CỔNG ĐÁY ĐẠI DƯƠNG',
  overworldX: 135,
  overworldZ: 165,
  overworldFacing: 0,
  centerX: -10400,
  centerZ: -4000,
  floorY: 120.0,
  radius: 650,
  spawnOffset: [0, 34],
  returnOffset: [0, 48],
  color: 0x18e0ff,
  secondary: 0x7effdf,
  hexCss: '#18e0ff',
  secCss: '#7effdf',
  atmosphere: {
    fogHex: 0x063858,
    skyTintHex: 0x0a567e,
    ambientHex: 0x7ae8ff,
    fogBlend: 0.86,
    fogNear: 55,
    fogFar: 460,
    sunColor: 0x9ef6ff,
    sunIntensity: 1.45,
    hemiIntensity: 1.05,
    isUnderwater: true,
  },
};

/* ===== DETERMINISTIC PRNG & MATH HELPERS ===== */

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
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
      uvs[i * 2] = pos.getX(i) * 0.1 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.1 + 0.5;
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

function mergeBufferGeometries(THREE, parts) {
  const expanded = [];
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const src = parts[i];
    if (!src) continue;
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

function xform(geo, tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (tx || ty || tz) geo.translate(tx, ty, tz);
  return geo;
}

/* ===== PROCEDURAL TEXTURES (WITH HEADLESS FALLBACK) ===== */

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

function makeFallbackDataTexture(THREE, hexA, hexB, sz = 16) {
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
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeAtlantisMarbleTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xcce8e4, 0x6ea6b2);
  const { canvas, g } = c2d;

  // Ivory-jade sea marble base
  const grad = g.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#d8efe9');
  grad.addColorStop(0.45, '#b6dcd8');
  grad.addColorStop(1, '#8ec2c4');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle jade & gold-tinted marble veins
  const rand = makeRng(4049);
  for (let i = 0; i < 28; i++) {
    g.strokeStyle = i % 5 === 0 ? 'rgba(218, 190, 118, 0.24)' : 'rgba(54, 118, 132, 0.22)';
    g.lineWidth = 1.2 + rand() * 3.0;
    g.beginPath();
    let x = rand() * 512;
    let y = 0;
    g.moveTo(x, y);
    for (let s = 1; s <= 8; s++) {
      x += (rand() - 0.5) * 76;
      y = (s / 8) * 512;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  // Carved ashlar stone tile grid & Atlantean wave inlay band
  g.strokeStyle = 'rgba(42, 92, 108, 0.36)';
  g.lineWidth = 2.2;
  for (let y = 0; y <= 512; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * 64;
    for (let x = off; x < 512; x += 128) {
      g.beginPath();
      g.moveTo(x, row * 64);
      g.lineTo(x, (row + 1) * 64);
      g.stroke();
    }
  }

  // Luminous aquamarine Atlantean scroll border
  g.strokeStyle = 'rgba(28, 224, 248, 0.42)';
  g.lineWidth = 3.0;
  g.beginPath();
  for (let x = 0; x <= 512; x += 8) {
    const y = 256 + Math.sin((x / 512) * Math.PI * 8) * 14;
    if (x === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makePortalBannerTexture(THREE, header, title, subline, hexCss, secCss) {
  const c2d = makeCanvas2D(512, 160);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x09344c, 0x18e0ff);
  const { canvas, g } = c2d;
  g.clearRect(0, 0, 512, 160);

  // Deep ocean sapphire glass plaque with bevelled Atlantean corners
  const grad = g.createLinearGradient(0, 8, 0, 152);
  grad.addColorStop(0, 'rgba(6, 36, 58, 0.92)');
  grad.addColorStop(0.5, 'rgba(10, 58, 86, 0.88)');
  grad.addColorStop(1, 'rgba(5, 28, 46, 0.94)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(28, 12);
  g.lineTo(484, 12);
  g.lineTo(500, 30);
  g.lineTo(500, 130);
  g.lineTo(484, 148);
  g.lineTo(28, 148);
  g.lineTo(12, 130);
  g.lineTo(12, 30);
  g.closePath();
  g.fill();

  g.strokeStyle = hexCss;
  g.lineWidth = 3.5;
  g.stroke();

  g.strokeStyle = '#ffd562';
  g.globalAlpha = 0.7;
  g.lineWidth = 1.6;
  g.strokeRect(22, 20, 468, 120);
  g.globalAlpha = 1;

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secCss;
  g.fillText(header, 256, 40);

  g.font = '800 26px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#03121e';
  g.fillText(title, 258, 82);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80);

  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = hexCss;
  g.fillText(subline, 256, 122);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBubbleTexture(THREE) {
  const c2d = makeCanvas2D(64, 64);
  if (!c2d) {
    const sz = 16;
    const data = new Uint8Array(sz * sz * 4);
    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const dx = (x / (sz - 1)) * 2 - 1;
        const dy = (y / (sz - 1)) * 2 - 1;
        const r = Math.hypot(dx, dy);
        const a = r < 1 ? Math.round((1 - r * r) * 255) : 0;
        const i = (y * sz + x) * 4;
        data[i] = 200;
        data[i + 1] = 248;
        data[i + 2] = 255;
        data[i + 3] = a;
      }
    }
    const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }
  const { canvas, g } = c2d;
  g.clearRect(0, 0, 64, 64);
  const rad = g.createRadialGradient(32, 32, 4, 32, 32, 29);
  rad.addColorStop(0, 'rgba(215, 252, 255, 0.25)');
  rad.addColorStop(0.62, 'rgba(130, 240, 255, 0.45)');
  rad.addColorStop(0.86, 'rgba(235, 255, 255, 0.92)');
  rad.addColorStop(1, 'rgba(120, 230, 255, 0.0)');
  g.fillStyle = rad;
  g.beginPath();
  g.arc(32, 32, 29, 0, Math.PI * 2);
  g.fill();

  // Crisp glossy specular bubble highlight
  g.fillStyle = 'rgba(255, 255, 255, 0.95)';
  g.beginPath();
  g.arc(22, 21, 5.5, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY) ===== */

function createOceanVortexMaterial(THREE, primaryHex, secondaryHex, isReturn = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(primaryHex) },
      uColB: { value: new THREE.Color(secondaryHex) },
      uCore: { value: new THREE.Color(isReturn ? 0x063832 : 0x032440) },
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
        // Slight arch-oval framing
        vec2 ep = vec2(p.x * 1.04, p.y * 0.98);
        float r = length(ep);
        if (r > 1.0) discard;
        float angle = (r > 0.0002) ? atan(ep.y, ep.x) : 0.0;

        // Whirlpool ocean currents
        float sw1 = sin(angle * 4.0 - r * 13.0 + uTime * 3.1) * 0.5 + 0.5;
        float sw2 = sin(angle * 6.0 + r * 17.5 - uTime * 3.9) * 0.5 + 0.5;
        float sw3 = cos(angle * 2.0 - r * 8.4 + uTime * 2.1) * 0.5 + 0.5;
        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;

        // Foaming caustic whirlpool bands
        float foam = sin(r * 22.0 - uTime * 4.6 + sin(angle * 3.0 + uTime) * 1.4) * 0.5 + 0.5;
        foam = foam * foam * foam;

        float coreMask = smoothstep(0.05, 0.56, r);
        float innerPearl = 1.0 - smoothstep(0.0, 0.36, r);
        float rim = smoothstep(0.58, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.6 + foam * 0.4);
        vec3 col = mix(uCore, swirlCol, coreMask * (0.58 + 0.42 * sw1Sq));
        col += uColA * (sw3 * 0.30 + foam * 0.28) * coreMask;
        col += uColB * (rim * 1.25 + innerPearl * innerPearl * 0.48);
        col += vec3(0.82, 0.99, 1.0) * (foam * rim * 0.72);
        col = min(col, vec3(1.50));

        float alpha = (0.78 + 0.20 * rim + 0.12 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

function createWaterFoamHaloMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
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
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r < 0.52 || r > 1.0) discard;
        float ang = (r > 0.0002) ? atan(p.y, p.x) : 0.0;
        float band = smoothstep(0.52, 0.64, r) * (1.0 - smoothstep(0.78, 1.0, r));
        float w1 = sin(r * 28.0 - uTime * 3.2 + sin(ang * 7.0 + uTime * 1.1) * 1.3) * 0.5 + 0.5;
        float w2 = cos(ang * 13.0 + r * 16.0 - uTime * 2.4) * 0.5 + 0.5;
        float foam = (w1 * w1 * 0.7 + w2 * w2 * 0.3);
        vec3 col = mix(vec3(0.18, 0.88, 1.0), vec3(0.92, 0.99, 1.0), foam);
        float alpha = band * (0.28 + 0.58 * foam);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.84));
      }
    `,
  });
}

function createSkyBeaconMaterial(THREE, primaryHex, secondaryHex) {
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
        float yFade = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.32, 1.0, vUv.y));
        float r1 = sin(vUv.x * 18.8495 + vUv.y * 8.5 - uTime * 2.2) * 0.5 + 0.5;
        float r2 = sin(vUv.x * 31.4159 - vUv.y * 13.0 - uTime * 2.9) * 0.5 + 0.5;
        float rib = r1 * r1 * 0.62 + r2 * r2 * 0.38;
        vec3 col = mix(uColA, uColB, rib * 0.65) * (0.48 + 0.52 * rib);
        col = min(col, vec3(1.30));
        float alpha = yFade * (0.11 + 0.21 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.40));
      }
    `,
  });
}

function createSeabedCausticsMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(OCEAN_REALM_DEF.atmosphere.fogHex) },
      uFogNear: { value: OCEAN_REALM_DEF.atmosphere.fogNear },
      uFogFar: { value: OCEAN_REALM_DEF.atmosphere.fogFar },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      varying vec3 vNormalDir;
      varying float vViewDist;
      void main() {
        vLocalPos = position;
        float nl = length(normal);
        vNormalDir = (nl > 0.0001) ? (normal / nl) : vec3(0.0, 1.0, 0.0);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDist = length(mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vLocalPos;
      varying vec3 vNormalDir;
      varying float vViewDist;

      void main() {
        float nl = length(vNormalDir);
        vec3 n = (nl > 0.0001) ? (vNormalDir / nl) : vec3(0.0, 1.0, 0.0);
        float slope = clamp(n.y, 0.0, 1.0);

        // Ocean-floor sand ripples & subtle travertine variation
        vec2 p = vLocalPos.xz;
        float rip1 = sin(p.x * 1.15 + sin(p.y * 0.32) * 2.1) * 0.5 + 0.5;
        float rip2 = sin(p.y * 1.75 - p.x * 0.45 + cos(p.x * 0.25) * 1.5) * 0.5 + 0.5;
        float ripple = rip1 * 0.65 + rip2 * 0.35;

        // Bright sunlit coral white sand vs reef-rock cliff walls
        vec3 sandLight = vec3(0.78, 0.89, 0.90);
        vec3 sandShade = vec3(0.46, 0.69, 0.77);
        vec3 sandCol = mix(sandShade, sandLight, ripple);

        // Subtle sunken marble avenue & outer Atlantis ruins travertine tint
        float templeD = length(p - vec2(0.0, -32.0));
        float aveMask = (1.0 - smoothstep(6.0, 15.0, abs(p.x))) * smoothstep(-34.0, -20.0, p.y) * (1.0 - smoothstep(38.0, 56.0, p.y));
        float amphiD = length(p - vec2(240.0, -240.0));
        float aqueD = length(p - vec2(-210.0, -180.0));
        float outerPlaza = (1.0 - smoothstep(26.0, 48.0, amphiD)) * 0.65 + (1.0 - smoothstep(30.0, 68.0, aqueD)) * 0.35;
        float plazaMask = clamp((1.0 - smoothstep(18.0, 28.0, templeD)) + aveMask * 0.55 + outerPlaza, 0.0, 1.0);
        sandCol = mix(sandCol, vec3(0.76, 0.90, 0.88), plazaMask * 0.45);

        // Deep abyssal trench cobalt tint when seabed dips below -2m
        float trenchT = 1.0 - smoothstep(-6.0, -1.6, vLocalPos.y);
        sandCol = mix(sandCol, vec3(0.14, 0.34, 0.52), trenchT * 0.68);

        // Reef-rock slope transition (canyon ledges, glowing coral mesas & outer sea cliffs)
        float rockT = smoothstep(0.60, 0.88, 1.0 - slope) + smoothstep(11.0, 28.0, vLocalPos.y) * 0.52;
        rockT = clamp(rockT, 0.0, 1.0);
        float mossNoise = sin(p.x * 0.24) * cos(p.y * 0.22) * 0.5 + 0.5;
        vec3 reefRock = mix(vec3(0.13, 0.31, 0.43), vec3(0.16, 0.48, 0.44), mossNoise);
        // Subtle rose-aqua coral plateau mineral tint on elevated glowing mesas (+12..+42m)
        float mesaTop = smoothstep(12.0, 24.0, vLocalPos.y) * smoothstep(0.65, 0.92, slope);
        reefRock = mix(reefRock, vec3(0.28, 0.54, 0.64), mesaTop * 0.58);
        vec3 albedo = mix(sandCol, reefRock, rockT);

        // Sun directional underwater lighting + aquamarine bounce
        vec3 sunDir = normalize(vec3(0.28, 0.91, -0.30));
        float ndl = clamp(dot(n, sunDir), 0.0, 1.0);
        float wrapDiff = clamp(dot(n, sunDir) * 0.55 + 0.45, 0.0, 1.0);
        vec3 lit = albedo * (vec3(0.26, 0.54, 0.68) * 0.52 + vec3(0.78, 0.98, 1.0) * wrapDiff * 0.68);

        // Live animated dual-layer shimmering underwater caustic light webs (ZERO exponentiation!)
        vec2 cp1 = p * 0.22 + vec2(uTime * 0.34, -uTime * 0.26);
        vec2 w1 = vec2(sin(cp1.y * 1.25 + uTime * 0.72), cos(cp1.x * 1.18 - uTime * 0.64)) * 0.62;
        float c1 = abs(sin(cp1.x + w1.x) + cos(cp1.y + w1.y));
        float web1 = 1.0 - smoothstep(0.0, 0.50, c1);
        web1 = web1 * web1;

        vec2 cp2 = vec2(p.x * 0.29 - p.y * 0.21, p.x * 0.21 + p.y * 0.29) + vec2(-uTime * 0.29, uTime * 0.36);
        vec2 w2 = vec2(cos(cp2.y * 1.35 - uTime * 0.82), sin(cp2.x * 1.28 + uTime * 0.55)) * 0.54;
        float c2 = abs(sin(cp2.x + w2.x) + cos(cp2.y + w2.y));
        float web2 = 1.0 - smoothstep(0.0, 0.46, c2);
        web2 = web2 * web2;

        float causticFade = 1.0 - smoothstep(130.0, 410.0, vViewDist);
        float caustic = clamp((web1 * 0.72 + web2 * 0.56) * (0.35 + 0.65 * slope) * (0.45 + 0.55 * ndl), 0.0, 1.35) * causticFade;
        lit += vec3(0.40, 0.96, 1.0) * (caustic * 0.62);

        // Subtle warm aquamarine temple aura near the central Heart-of-the-Ocean Pearl & Amphitheater altar
        float pearlGlow = (1.0 - smoothstep(4.0, 32.0, templeD));
        float amphiGlow = (1.0 - smoothstep(6.0, 36.0, amphiD));
        lit += vec3(0.14, 0.78, 0.92) * ((pearlGlow * pearlGlow + amphiGlow * amphiGlow * 0.75) * 0.24);
        // Subtle bioluminescent teal glow rim on elevated coral mesas
        lit += vec3(0.12, 0.68, 0.78) * (mesaTop * 0.14);

        // Smooth underwater depth fog
        float fogT = smoothstep(uFogNear, uFogFar, vViewDist);
        vec3 finalCol = mix(lit, uFogColor, clamp(fogT * 0.92, 0.0, 0.96));
        gl_FragColor = vec4(min(finalCol, vec3(1.35)), 1.0);
      }
    `,
  });
}

function createOceanSurfaceCeilingMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uFollowXZ: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: `
      uniform float uTime;
      uniform vec2 uFollowXZ;
      varying vec2 vLocalXZ;
      varying vec2 vWorldXZ;
      varying float vWave;
      void main() {
        vec3 pos = position;
        vec2 wxz = pos.xz + uFollowXZ;
        float w = sin(wxz.x * 0.032 + uTime * 0.85) * 1.65 + cos(wxz.y * 0.038 - uTime * 0.72) * 1.45;
        pos.y += w;
        vLocalXZ = pos.xz;
        vWorldXZ = wxz;
        vWave = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vLocalXZ;
      varying vec2 vWorldXZ;
      varying float vWave;
      void main() {
        float dist = length(vLocalXZ);
        float rNorm = clamp(dist / 1380.0, 0.0, 1.0);

        // Shimmering animated wave crests anchored in world space, seen from beneath
        vec2 wp1 = vWorldXZ * 0.055 + vec2(uTime * 0.42, -uTime * 0.31);
        vec2 wp2 = vWorldXZ * 0.098 + vec2(-uTime * 0.36, uTime * 0.48);
        float r1 = sin(wp1.x + cos(wp1.y * 1.3)) * 0.5 + 0.5;
        float r2 = cos(wp2.x - sin(wp2.y * 1.2)) * 0.5 + 0.5;
        float shimmer = r1 * r1 * 0.55 + r2 * r2 * 0.45;

        // Snell's-window refracted sun disk overhead-northeast (scaled for y = 105m ocean ceiling)
        float sunD = length(vLocalXZ - vec2(44.0, -70.0));
        float snellWin = 1.0 - smoothstep(68.0, 440.0, sunD);
        float sunCore = 1.0 - smoothstep(0.0, 76.0, sunD);
        sunCore = sunCore * sunCore;
        float sunCorona = 1.0 - smoothstep(28.0, 240.0, sunD);
        sunCorona = sunCorona * sunCorona;

        vec3 deepSea = vec3(0.03, 0.24, 0.42);
        vec3 midTurq = vec3(0.14, 0.68, 0.84);
        vec3 brightAqua = vec3(0.62, 0.96, 1.0);
        vec3 sunTint = vec3(1.0, 0.99, 0.88);

        vec3 col = mix(deepSea, midTurq, snellWin * 0.82 + shimmer * 0.24);
        col = mix(col, brightAqua, sunCorona * 0.65 + shimmer * shimmer * snellWin * 0.45);
        col += sunTint * (sunCore * 0.92 + shimmer * sunCorona * 0.38);

        float rimFade = 1.0 - smoothstep(0.68, 1.0, rNorm);
        float alpha = (0.54 + 0.42 * snellWin + 0.12 * shimmer) * rimFade;
        gl_FragColor = vec4(min(col, vec3(1.55)), clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

function createAbyssalDomeMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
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
      varying vec3 vDir;
      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);

        vec3 abyssCol = vec3(0.015, 0.11, 0.22);
        vec3 horizonCol = vec3(0.025, 0.22, 0.36);
        vec3 midCol = vec3(0.05, 0.38, 0.56);
        vec3 zenithCol = vec3(0.24, 0.82, 0.94);

        vec3 col = mix(abyssCol, horizonCol, smoothstep(-0.28, 0.05, h));
        col = mix(col, midCol, smoothstep(0.02, 0.36, h));
        col = mix(col, zenithCol, smoothstep(0.28, 0.92, h));

        // Gentle underwater distant light-curtain shimmer
        float az = (length(d.xz) > 0.0002) ? atan(d.z, d.x) : 0.0;
        float veil = sin(az * 6.0 + uTime * 0.28) * cos(az * 9.0 - h * 6.0 - uTime * 0.22) * 0.5 + 0.5;
        float veilMask = smoothstep(0.04, 0.32, h) * (1.0 - smoothstep(0.48, 0.85, h));
        col += vec3(0.10, 0.52, 0.66) * (veil * veil * veilMask * 0.28);

        gl_FragColor = vec4(min(col, vec3(1.30)), 1.0);
      }
    `,
  });
}

function createGodRaysMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      attribute float aPhase;
      attribute float aWeight;
      varying vec2 vUv;
      varying float vPhase;
      varying float vWeight;
      varying vec3 vNrm;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vWeight = aWeight;
        vec3 pos = position;
        // Subtle sway of sun-shaft curtains in the ocean swell
        float sway = sin(uTime * 0.65 + aPhase + uv.y * 2.4) * 1.15 * (1.0 - uv.y);
        pos.x += sway;
        pos.z += cos(uTime * 0.52 + aPhase * 1.3) * 0.85 * (1.0 - uv.y);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vView = -mv.xyz;
        vNrm = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;
      varying float vWeight;
      varying vec3 vNrm;
      varying vec3 vView;
      void main() {
        float nl = length(vNrm);
        vec3 n = (nl > 0.0001) ? (vNrm / nl) : vec3(0.0, 1.0, 0.0);
        float vl = length(vView);
        vec3 v = (vl > 0.0001) ? (vView / vl) : vec3(0.0, 0.0, 1.0);

        // Soft volumetric edge fade (zero hard cylinder silhouette)
        float facing = abs(dot(n, v));
        float softEdge = facing * facing;

        // Vertical beam taper + deep-sea distance fade
        float distFade = 1.0 - smoothstep(280.0, 560.0, vl);
        float yFade = smoothstep(0.0, 0.20, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
        float streak1 = sin(vUv.x * 18.8495 + uTime * 0.72 + vPhase) * 0.5 + 0.5;
        float streak2 = cos(vUv.x * 12.5664 - uTime * 0.54 + vPhase * 1.7) * 0.5 + 0.5;
        float shimmer = 0.55 + 0.45 * (streak1 * streak2);

        vec3 col = mix(vec3(0.18, 0.84, 0.96), vec3(0.76, 1.0, 0.98), vUv.y * 0.6 + streak1 * 0.25);
        float alpha = softEdge * yFade * shimmer * vWeight * distFade * 0.21;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.34));
      }
    `,
  });
}

function createKelpShaderMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(OCEAN_REALM_DEF.atmosphere.fogHex) },
      uFogNear: { value: OCEAN_REALM_DEF.atmosphere.fogNear },
      uFogFar: { value: OCEAN_REALM_DEF.atmosphere.fogFar },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNrm;
      varying vec3 vColor;
      varying float vViewDist;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
        #endif
        float h = clamp(uv.y, 0.0, 1.0);
        float bend = h * h;
        pos.x += sin(uTime * 1.35 + phase + h * 3.1) * 1.15 * bend;
        pos.z += cos(uTime * 1.05 + phase * 1.4 + h * 2.4) * 0.85 * bend;

        vec4 localPos = vec4(pos, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        vec4 mvPos = modelViewMatrix * localPos;
        vViewDist = length(mvPos.xyz);

        vec3 n = normal;
        #ifdef USE_INSTANCING
          n = mat3(instanceMatrix) * n;
        #endif
        vNrm = normalMatrix * n;

        vColor = vec3(0.14, 0.64, 0.44);
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #endif
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec2 vUv;
      varying vec3 vNrm;
      varying vec3 vColor;
      varying float vViewDist;
      void main() {
        float nl = length(vNrm);
        vec3 n = (nl > 0.0001) ? (vNrm / nl) : vec3(0.0, 1.0, 0.0);
        float light = 0.48 + 0.52 * abs(dot(n, normalize(vec3(0.3, 0.9, -0.25))));
        // Translucent sunlit golden-emerald tip gradient
        vec3 tipCol = vec3(0.32, 0.92, 0.68);
        vec3 baseCol = mix(vColor * 0.62, tipCol, smoothstep(0.35, 1.0, vUv.y) * 0.68);
        vec3 lit = baseCol * light;

        float fogT = smoothstep(uFogNear, uFogFar, vViewDist);
        vec3 finalCol = mix(lit, uFogColor, clamp(fogT * 0.90, 0.0, 0.95));
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

function createJellyfishBellMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNrm;
      varying vec3 vView;
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        vUv = uv;
        vec4 localPos = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * localPos;
        vView = -mv.xyz;
        vNrm = normalMatrix * n;
        vCol = vec3(0.95, 0.42, 0.96);
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #endif
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNrm;
      varying vec3 vView;
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        float nl = length(vNrm);
        vec3 n = (nl > 0.0001) ? (vNrm / nl) : vec3(0.0, 1.0, 0.0);
        float vl = length(vView);
        vec3 v = (vl > 0.0001) ? (vView / vl) : vec3(0.0, 0.0, 1.0);
        float rim = 1.0 - abs(dot(n, v));
        float fres = rim * rim;
        float rib = sin(vUv.x * 37.6991) * 0.5 + 0.5;
        float pulse = 0.80 + 0.20 * sin(uTime * 2.4 + vUv.y * 5.0);
        vec3 col = vCol * (0.42 + 0.85 * fres + 0.25 * rib) * pulse;
        col += vec3(0.85, 0.98, 1.0) * (fres * fres * 0.55);
        float alpha = (0.28 + 0.62 * fres) * smoothstep(0.0, 0.12, vUv.y);
        gl_FragColor = vec4(min(col, vec3(1.5)), clamp(alpha, 0.0, 0.86));
      }
    `,
  });
}

function createJellyfishTentacleMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.25 + instanceMatrix[3][2] * 0.21;
        #endif
        float drop = clamp(-pos.y * 0.22, 0.0, 1.0);
        pos.x += sin(uTime * 2.2 + phase + drop * 4.5) * 0.45 * drop;
        pos.z += cos(uTime * 1.9 + phase * 1.3 + drop * 4.0) * 0.45 * drop;

        vec4 localPos = vec4(pos, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        vCol = vec3(0.45, 0.92, 1.0);
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        float fade = smoothstep(0.0, 0.88, vUv.y);
        gl_FragColor = vec4(vCol * (0.65 + 0.45 * fade), clamp(fade * 0.62, 0.0, 0.72));
      }
    `,
  });
}

function createMantaRayMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(OCEAN_REALM_DEF.atmosphere.fogHex) },
      uFogNear: { value: OCEAN_REALM_DEF.atmosphere.fogNear },
      uFogFar: { value: OCEAN_REALM_DEF.atmosphere.fogFar },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vLocal;
      varying vec3 vNrm;
      varying float vViewDist;
      void main() {
        vec3 pos = position;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.19;
        #endif
        // Smooth sinusoidal pectoral wing-tip undulation (pure multiplication)
        float span = clamp(abs(pos.x) * 0.24, 0.0, 1.0);
        float flap = sin(uTime * 2.15 + phase - abs(pos.x) * 0.48 + pos.z * 0.22);
        pos.y += span * span * flap * 1.05;
        vLocal = pos;

        vec4 localPos = vec4(pos, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * localPos;
        vViewDist = length(mv.xyz);
        vNrm = normalMatrix * n;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vLocal;
      varying vec3 vNrm;
      varying float vViewDist;
      void main() {
        float nl = length(vNrm);
        vec3 n = (nl > 0.0001) ? (vNrm / nl) : vec3(0.0, 1.0, 0.0);
        // Deep oceanic indigo-teal dorsal side, silvery-cyan glowing belly
        vec3 dorsal = vec3(0.07, 0.24, 0.40);
        vec3 belly = vec3(0.64, 0.92, 0.98);
        float topMask = smoothstep(-0.08, 0.14, vLocal.y);
        vec3 col = mix(belly, dorsal, topMask);

        // Pale bioluminescent shoulder chevron markings on dorsal surface
        float mark = smoothstep(0.65, 1.5, abs(vLocal.x)) * (1.0 - smoothstep(1.9, 2.8, abs(vLocal.x))) * smoothstep(-0.4, 0.8, vLocal.z);
        col = mix(col, vec3(0.45, 0.88, 0.98), mark * topMask * 0.55);

        float diff = 0.52 + 0.48 * clamp(dot(n, normalize(vec3(0.25, 0.92, -0.25))), 0.0, 1.0);
        vec3 lit = col * diff;
        float fogT = smoothstep(uFogNear, uFogFar, vViewDist);
        gl_FragColor = vec4(mix(lit, uFogColor, clamp(fogT * 0.85, 0.0, 0.92)), 1.0);
      }
    `,
  });
}

function createHeartPearlMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNrm;
      varying vec3 vView;
      varying vec3 vPos;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        vNrm = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNrm;
      varying vec3 vView;
      varying vec3 vPos;
      void main() {
        float nl = length(vNrm);
        vec3 n = (nl > 0.0001) ? (vNrm / nl) : vec3(0.0, 1.0, 0.0);
        float vl = length(vView);
        vec3 v = (vl > 0.0001) ? (vView / vl) : vec3(0.0, 0.0, 1.0);
        float rim = 1.0 - clamp(dot(n, v), 0.0, 1.0);
        float fres = rim * rim;
        float swirl = sin(vPos.x * 2.8 + uTime * 1.8) * cos(vPos.y * 2.5 - uTime * 1.4) * 0.5 + 0.5;
        vec3 core = mix(vec3(0.08, 0.72, 0.92), vec3(0.48, 1.0, 0.92), swirl);
        vec3 col = core + vec3(0.75, 0.98, 1.0) * (fres * 0.85 + 0.18);
        gl_FragColor = vec4(min(col, vec3(1.45)), 1.0);
      }
    `,
  });
}

function createBlueWhaleMaterial(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(OCEAN_REALM_DEF.atmosphere.fogHex) },
      uFogNear: { value: OCEAN_REALM_DEF.atmosphere.fogNear },
      uFogFar: { value: OCEAN_REALM_DEF.atmosphere.fogFar },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vLocal;
      varying vec3 vNrm;
      varying float vViewDist;
      void main() {
        vec3 pos = position;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.021 + instanceMatrix[3][2] * 0.017;
        #endif
        // Majestic slow tail-fluke propulsion undulation along -Z (tail at z = -19..+5)
        float tailT = clamp((5.0 - pos.z) / 24.0, 0.0, 1.0);
        float tailWave = sin(uTime * 1.15 + phase - pos.z * 0.14);
        pos.y += tailT * tailT * tailWave * 2.15;
        // Graceful pectoral flipper tip feathering
        float flipSpan = clamp((abs(pos.x) - 2.6) * 0.16, 0.0, 1.0);
        pos.y += flipSpan * flipSpan * cos(uTime * 0.92 + phase) * 0.95;

        vLocal = pos;
        vec4 localPos = vec4(pos, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * localPos;
        vViewDist = length(mv.xyz);
        vNrm = normalMatrix * n;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vLocal;
      varying vec3 vNrm;
      varying float vViewDist;
      void main() {
        float nl = length(vNrm);
        vec3 n = (nl > 0.0001) ? (vNrm / nl) : vec3(0.0, 1.0, 0.0);

        // Deep oceanic sapphire-indigo dorsal back vs pale pearlescent throat-pleated belly
        vec3 dorsal = vec3(0.05, 0.22, 0.42);
        vec3 flank = vec3(0.10, 0.42, 0.62);
        vec3 belly = vec3(0.68, 0.90, 0.96);
        float topMask = smoothstep(-0.75, 0.95, vLocal.y);
        float midMask = smoothstep(-1.4, 0.15, vLocal.y);
        vec3 col = mix(belly, flank, midMask);
        col = mix(col, dorsal, topMask);

        // Subtle ventral throat pleats on lower front belly
        float pleatZone = (1.0 - midMask) * smoothstep(-2.0, 12.0, vLocal.z);
        float pleat = sin(vLocal.x * 7.5) * 0.5 + 0.5;
        col *= 1.0 - pleatZone * pleat * 0.14;

        // Bioluminescent aquamarine constellation stripes & glowing mottling along flanks & tail flukes
        float pulse = 0.72 + 0.28 * sin(uTime * 1.4 - vLocal.z * 0.24);
        float stripe1 = sin(vLocal.z * 0.52 + abs(vLocal.x) * 0.95) * cos(vLocal.y * 1.65 - vLocal.z * 0.22);
        float bioSpeck = smoothstep(0.56, 0.88, stripe1);
        float flankBand = (1.0 - smoothstep(0.1, 1.9, abs(vLocal.y - 0.15))) * smoothstep(-18.0, 14.0, vLocal.z);
        float edgeGlow = smoothstep(3.2, 6.2, abs(vLocal.x)) * 0.75;
        float bio = clamp(bioSpeck * flankBand * 0.95 + edgeGlow * (0.45 + 0.55 * pulse), 0.0, 1.0);

        // Sunlit underwater caustic sheen across the whale's broad back
        vec3 sunDir = normalize(vec3(0.28, 0.91, -0.30));
        float diff = 0.46 + 0.54 * clamp(dot(n, sunDir), 0.0, 1.0);
        float backCaust = sin(vLocal.z * 0.75 + uTime * 1.2) * cos(vLocal.x * 0.85 - uTime * 0.9) * 0.5 + 0.5;
        vec3 lit = col * diff + vec3(0.24, 0.82, 0.96) * (topMask * backCaust * backCaust * 0.20);
        lit += vec3(0.28, 0.96, 1.0) * (bio * pulse * 0.72);

        float fogT = smoothstep(uFogNear, uFogFar, vViewDist);
        vec3 finalCol = mix(lit, uFogColor, clamp(fogT * 0.84, 0.0, 0.92));
        gl_FragColor = vec4(min(finalCol, vec3(1.42)), 1.0);
      }
    `,
  });
}

function createRisingBubblesMaterial(THREE, bubbleTex, heightSpan = 56.0, baseSize = 14.0, opacityScale = 0.74, maxPointPx = 22.0, wrapSpan = 0.0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uTex: { value: bubbleTex },
      uHeight: { value: heightSpan },
      uBaseSize: { value: baseSize },
      uOpacity: { value: opacityScale },
      uMaxPx: { value: maxPointPx },
      uWrapCenter: { value: new THREE.Vector3(0, 0, 0) },
      uWrapSpan: { value: wrapSpan },
    },
    vertexShader: `
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aScale;
      attribute vec3 aTint;
      uniform float uTime;
      uniform float uHeight;
      uniform float uBaseSize;
      uniform float uMaxPx;
      uniform vec3 uWrapCenter;
      uniform float uWrapSpan;
      varying vec3 vTint;
      varying float vAlpha;
      void main() {
        vTint = aTint;
        vec3 pos = position;
        float wrapFade = 1.0;
        if (uWrapSpan > 1.0) {
          float halfSpan = uWrapSpan * 0.5;
          vec2 relXZ = pos.xz - uWrapCenter.xz;
          vec2 wrappedXZ = mod(relXZ + halfSpan, uWrapSpan) - halfSpan;
          pos.xz = uWrapCenter.xz + wrappedXZ;
          float edgeR = max(abs(wrappedXZ.x), abs(wrappedXZ.y)) / max(1.0, halfSpan);
          wrapFade = 1.0 - smoothstep(0.76, 1.0, edgeR);
        }
        float yWrap = mod(pos.y + uTime * aSpeed, uHeight);
        pos.y = yWrap;
        pos.x += sin(uTime * 1.35 + aPhase + yWrap * 0.25) * 0.55;
        pos.z += cos(uTime * 1.15 + aPhase * 1.4 + yWrap * 0.22) * 0.55;

        float hNorm = clamp(yWrap / max(1.0, uHeight), 0.0, 1.0);
        vAlpha = smoothstep(0.0, 0.10, hNorm) * (1.0 - smoothstep(0.76, 1.0, hNorm)) * wrapFade;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(2.0, -mv.z);
        gl_PointSize = clamp((uBaseSize * aScale * 30.0) / dist, 1.5, uMaxPx);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying vec3 vTint;
      varying float vAlpha;
      void main() {
        vec4 s = texture2D(uTex, gl_PointCoord);
        float a = s.a * vAlpha * uOpacity;
        if (a < 0.02) discard;
        gl_FragColor = vec4(s.rgb * vTint, clamp(a, 0.0, 0.85));
      }
    `,
  });
}

/* ===== PROCEDURAL SCULPTED GEOMETRY BUILDERS ===== */

function buildCoralStaghornGeo(THREE) {
  const parts = [];
  // Organic branching coral antlers
  parts.push(xform(new THREE.CylinderGeometry(0.14, 0.30, 1.15, 7), 0, 0.55, 0));
  const arms = [
    [0.0, 0.75, 0.0, 0.36, 0.0, -0.45, 0.95],
    [0.0, 0.82, 0.0, -0.32, 2.1, -0.42, 0.90],
    [0.0, 0.70, 0.0, 0.18, 4.2, -0.50, 0.85],
    [0.34, 1.25, 0.15, 0.22, 0.4, -0.25, 0.68],
    [-0.30, 1.22, 0.22, -0.28, 1.9, -0.28, 0.64],
    [0.10, 1.18, -0.34, 0.30, 3.8, -0.22, 0.62],
  ];
  for (let i = 0; i < arms.length; i++) {
    const [tx, ty, tz, rx, ry, rz, h] = arms[i];
    parts.push(xform(new THREE.CylinderGeometry(0.06, 0.13, h, 6), tx, ty + h * 0.32, tz, rx, ry, rz));
    parts.push(xform(new THREE.SphereGeometry(0.08, 6, 5), tx + Math.sin(-rz) * h * 0.45, ty + h * 0.68, tz + Math.sin(rx) * h * 0.35));
  }
  return mergeBufferGeometries(THREE, parts);
}

function buildCoralBrainGeo(THREE) {
  const geo = new THREE.IcosahedronGeometry(0.88, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    if (y < 0) y *= 0.36;
    const ridge = 1 + 0.12 * Math.sin(x * 7.5 + z * 5.2) * Math.cos(y * 8.0);
    pos.setXYZ(i, x * ridge, y * ridge + 0.30, z * ridge);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

function buildSeaFanGeo(THREE) {
  const parts = [];
  parts.push(xform(new THREE.CylinderGeometry(0.10, 0.20, 0.45, 6), 0, 0.22, 0));
  for (let i = -3; i <= 3; i++) {
    const ang = i * 0.24;
    const len = 1.45 - Math.abs(i) * 0.15;
    const blade = new THREE.CylinderGeometry(0.03, 0.08, len, 5);
    xform(blade, Math.sin(ang) * len * 0.48, 0.35 + Math.cos(ang) * len * 0.48, Math.sin(i * 1.4) * 0.08, 0, 0, -ang);
    parts.push(blade);
    if (Math.abs(i) <= 2) {
      const frond = new THREE.SphereGeometry(0.24, 6, 5);
      xform(frond, Math.sin(ang) * len * 0.86, 0.35 + Math.cos(ang) * len * 0.86, 0, 0, 0, 0, 1.15, 1.35, 0.32);
      parts.push(frond);
    }
  }
  return mergeBufferGeometries(THREE, parts);
}

function buildGiantClamShellGeo(THREE) {
  const parts = [];
  // Two scalloped open clam valves
  for (let side = -1; side <= 1; side += 2) {
    const shell = new THREE.CylinderGeometry(0.92, 0.55, 0.22, 9, 1, false, 0, Math.PI);
    xform(shell, 0, 0.38, side * 0.12, side * 0.62, Math.PI * 0.5, 0, 1.0, 1.0, 1.12);
    parts.push(shell);
  }
  return mergeBufferGeometries(THREE, parts);
}

function buildKelpStrandGeo(THREE) {
  // Tall sinuous kelp ribbon stalk (12m nominal height, y in 0..12, uv.y in 0..1)
  const segY = 14;
  const parts = [];
  const ribbon = new THREE.PlaneGeometry(0.88, 12.0, 2, segY);
  ribbon.translate(0, 6.0, 0);
  const p = ribbon.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const t = clamp(y / 12.0, 0, 1);
    const taper = 1.0 - t * 0.55;
    const wave = Math.sin(t * Math.PI * 3.0) * 0.42 * t;
    const twist = Math.cos(t * Math.PI * 2.5) * 0.32;
    p.setXYZ(i, x * taper + wave, y, twist * (x > 0 ? 1 : -1));
  }
  p.needsUpdate = true;
  ribbon.computeVertexNormals();
  parts.push(ribbon);

  // Second perpendicular wavy frond so kelp reads full & lush from every camera angle
  const ribbon2 = ribbon.clone();
  ribbon2.rotateY(Math.PI * 0.52);
  parts.push(ribbon2);
  return mergeBufferGeometries(THREE, parts);
}

function buildTropicalFishGeo(THREE) {
  const parts = [];
  // Streamlined tropical reef fish facing +Z
  parts.push(xform(new THREE.SphereGeometry(0.28, 8, 6), 0, 0, 0.05, 0, 0, 0, 0.48, 0.92, 1.65));
  // Tall dorsal fin
  parts.push(xform(new THREE.ConeGeometry(0.16, 0.36, 4), 0, 0.26, -0.06, -0.35, 0, 0, 0.28, 1.0, 1.35));
  // Forked tail fin
  parts.push(xform(new THREE.ConeGeometry(0.22, 0.42, 4), 0, 0.08, -0.48, -1.25, 0, 0, 0.20, 1.0, 1.0));
  parts.push(xform(new THREE.ConeGeometry(0.18, 0.36, 4), 0, -0.08, -0.46, -1.85, 0, 0, 0.20, 1.0, 1.0));
  // Side pectoral fins
  parts.push(xform(new THREE.ConeGeometry(0.10, 0.24, 4), 0.16, -0.03, 0.08, 0, 0, -1.15, 0.35, 1.0, 0.8));
  parts.push(xform(new THREE.ConeGeometry(0.10, 0.24, 4), -0.16, -0.03, 0.08, 0, 0, 1.15, 0.35, 1.0, 0.8));
  return mergeBufferGeometries(THREE, parts);
}

function buildJellyfishBellGeo(THREE) {
  const geo = new THREE.SphereGeometry(1.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const scallop = 1.0 + 0.06 * Math.sin(ang * 8.0) * smoothstep(0.6, 1.5, r);
    pos.setXYZ(i, x * scallop, y * 0.82, z * scallop);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

function buildJellyfishTentaclesGeo(THREE) {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rad = i % 2 === 0 ? 0.55 : 1.05;
    const len = i % 2 === 0 ? 4.4 : 3.3;
    const t = new THREE.PlaneGeometry(0.20, len, 1, 7);
    t.translate(0, -len * 0.5 + 0.2, 0);
    t.rotateY(a);
    t.translate(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    parts.push(t);
  }
  return mergeBufferGeometries(THREE, parts);
}

function buildMantaRayGeo(THREE) {
  // Sculpted diamond-winged manta ray (wingspan ~8.4m along X, nose toward +Z)
  const parts = [];
  const wing = new THREE.BoxGeometry(8.4, 0.26, 4.4, 16, 1, 8);
  const p = wing.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ax = Math.abs(x) / 4.2; // 0 at spine -> 1 at wingtip
    // Sweep front leading edge back toward wingtips, pinch trailing edge into elegant diamond
    const zLead = 1.9 - ax * 2.25;
    const zTrail = -2.2 + ax * 1.45;
    const zNorm = (z + 2.2) / 4.4; // 0..1
    const nz = zTrail + zNorm * (zLead - zTrail);
    const thick = (1.0 - ax * 0.86) * (0.45 + 0.55 * Math.sin(zNorm * Math.PI));
    const archY = (1.0 - ax) * 0.14 * Math.sin(zNorm * Math.PI);
    p.setXYZ(i, x, y * thick + archY, nz);
  }
  p.needsUpdate = true;
  wing.computeVertexNormals();
  parts.push(wing);

  // Twin cephalic head lobes projecting forward (+Z)
  parts.push(xform(new THREE.ConeGeometry(0.24, 1.15, 6), 0.55, -0.02, 2.25, Math.PI * 0.5, 0, -0.14));
  parts.push(xform(new THREE.ConeGeometry(0.24, 1.15, 6), -0.55, -0.02, 2.25, Math.PI * 0.5, 0, 0.14));

  // Long slender whip tail extending toward -Z
  parts.push(xform(new THREE.CylinderGeometry(0.03, 0.14, 4.6, 6), 0, -0.02, -4.1, Math.PI * 0.5, 0, 0));

  return mergeBufferGeometries(THREE, parts);
}

function buildNaturalCoralArchGeo(THREE, span = 34, height = 22, thickness = 3.8, seed = 11) {
  const rng = makeRng(seed);
  const segs = 16;
  const parts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = t * Math.PI;
    const x = Math.cos(ang) * (span * 0.5);
    const y = Math.sin(ang) * height - 1.5;
    const r = thickness * (1.28 - 0.52 * Math.sin(ang)) * (0.90 + 0.22 * rng());
    const boulder = new THREE.DodecahedronGeometry(r, 1);
    const bp = boulder.attributes.position;
    for (let k = 0; k < bp.count; k++) {
      const vx = bp.getX(k);
      const vy = bp.getY(k);
      const vz = bp.getZ(k);
      const crag = 0.85 + 0.30 * Math.sin(vx * 0.9 + i) * Math.cos(vz * 0.8 - i);
      bp.setXYZ(k, vx * crag, vy * crag * 0.88, vz * crag * 1.15);
    }
    bp.needsUpdate = true;
    boulder.computeVertexNormals();
    boulder.translate(x, y, (rng() - 0.5) * 1.6);
    parts.push(boulder);
  }
  // Broad grounded reef footings at both arch bases
  parts.push(xform(new THREE.CylinderGeometry(thickness * 1.1, thickness * 1.85, 7.5, 8), -span * 0.5, -2.5, 0));
  parts.push(xform(new THREE.CylinderGeometry(thickness * 1.1, thickness * 1.85, 7.5, 8), span * 0.5, -2.5, 0));
  return mergeBufferGeometries(THREE, parts);
}

function buildBlueWhaleGeo(THREE) {
  // Colossal majestic 38m-long Blue Whale (z in -19..+19m, nose facing +Z)
  const parts = [];

  // 1. Sculpted organic streamlined whale body loft (34m torso from z=-16 to z=+19)
  const body = new THREE.SphereGeometry(1.0, 20, 24);
  const bp = body.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const ux = bp.getX(i);
    const uy = bp.getY(i);
    const uz = bp.getZ(i);
    // Map uz (-1..+1) -> z (-16.5 .. +19.0), total body length 35.5m (flukes extend to -19.0m -> 38.0m!)
    const t = (uz + 1.0) * 0.5; // 0 = tail stock, 1 = snout tip
    const z = -16.5 + t * 35.5;

    // Realistic blue whale girth profile: sleek peduncle, broad chest around t=0.68, gracefully tapered U-shaped rostrum
    let radX, radY, yOff;
    if (t >= 0.65) {
      const ht = (t - 0.65) / 0.35; // 0..1 toward snout
      const snoutEnv = Math.sqrt(Math.max(0.0004, 1.0 - ht * ht * 0.96));
      radX = 3.15 * snoutEnv * (1.0 - 0.14 * ht);
      radY = 2.65 * snoutEnv * (1.0 - 0.34 * ht);
      yOff = 0.25 * ht * (1.0 - ht);
    } else {
      const tt = t / 0.65; // 0 at tail stock -> 1 at chest
      const bodyEnv = 0.16 + 0.84 * Math.sin(tt * Math.PI * 0.5);
      radX = 3.15 * bodyEnv * (0.62 + 0.38 * tt);
      radY = 2.65 * bodyEnv * (0.72 + 0.28 * tt);
      yOff = -0.25 * (1.0 - tt);
    }
    // Slight ventral throat-pouch fullness on lower chest, flatter dorsal crown on head
    let nx = ux * radX;
    let ny = uy * radY + yOff;
    if (uy < 0 && t > 0.45 && t < 0.88) {
      ny *= 1.12;
    }
    if (uy > 0 && t > 0.72) {
      ny *= 0.86;
    }
    bp.setXYZ(i, nx, ny, z);
  }
  bp.needsUpdate = true;
  body.computeVertexNormals();
  parts.push(body);

  // 2. Small curved falcate dorsal fin far aft (z = -6.8m)
  const dorsal = new THREE.BoxGeometry(0.45, 1.85, 3.2, 2, 4, 4);
  const dp = dorsal.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i);
    const y = dp.getY(i);
    const z = dp.getZ(i);
    const yn = clamp((y + 0.925) / 1.85, 0, 1);
    const taper = 1.0 - yn * 0.78;
    const sweepZ = -yn * yn * 1.45;
    dp.setXYZ(i, x * taper, y + 2.35, z * taper + sweepZ - 6.8);
  }
  dp.needsUpdate = true;
  dorsal.computeVertexNormals();
  parts.push(dorsal);

  // 3. Pair of sweeping curved pectoral flippers (~7.4m outward each side, gracefully swept back!)
  for (let side = -1; side <= 1; side += 2) {
    const flip = new THREE.BoxGeometry(6.8, 0.34, 2.35, 12, 1, 4);
    const fp = flip.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i);
      const y = fp.getY(i);
      const z = fp.getZ(i);
      // s in 0..1 from shoulder root to sleek curved tip
      const s = clamp((x + 3.4) / 6.8, 0, 1);
      const chord = (1.0 - s * 0.68) * (0.72 + 0.28 * Math.sin(s * Math.PI));
      const thick = 1.0 - s * 0.74;
      const outX = side * (2.45 + s * 6.5);
      const sweepZ = 5.4 - s * 3.8 - s * s * 1.35 + z * chord;
      const archY = -1.05 - s * 0.85 + Math.sin(s * Math.PI) * 0.45 + y * thick;
      fp.setXYZ(i, outX, archY, sweepZ);
    }
    fp.needsUpdate = true;
    flip.computeVertexNormals();
    parts.push(flip);
  }

  // 4. Broad crescent horizontal tail flukes (~12.4m tip-to-tip span, extending to z = -19.0m!)
  const fluke = new THREE.BoxGeometry(12.4, 0.36, 4.4, 18, 1, 6);
  const flp = fluke.attributes.position;
  for (let i = 0; i < flp.count; i++) {
    const x = flp.getX(i);
    const y = flp.getY(i);
    const z = flp.getZ(i);
    const ax = Math.abs(x) / 6.2; // 0 at center notch -> 1 at fluke tip
    const zNorm = (z + 2.2) / 4.4; // 0 trailing edge -> 1 leading edge
    // Leading edge sweeps backward toward tips; trailing edge curves into iconic central whale notch
    const leadZ = -14.6 - ax * 2.85 - ax * ax * 1.0;
    const trailZ = -17.35 + (1.0 - ax) * 0.85 - ax * 1.65;
    const nz = trailZ + zNorm * (leadZ - trailZ);
    const thick = (1.0 - ax * 0.78) * (0.35 + 0.65 * Math.sin(zNorm * Math.PI));
    const liftY = ax * ax * 0.32 - 0.18;
    flp.setXYZ(i, x, y * thick + liftY, nz);
  }
  flp.needsUpdate = true;
  fluke.computeVertexNormals();
  parts.push(fluke);

  return mergeBufferGeometries(THREE, parts);
}

function buildShipwreckGalleonParts(THREE) {
  // Dramatic 46m-long Sunken Wooden Galleon (tilted hull, broken ribs, stern castle, broken masts, torn sails & corals!)
  const woodParts = [];
  const sailParts = [];
  const coralParts = [];
  const crystalParts = [];

  // 1. Sculpted Curved Oak Hull (44m long, beam 12.6m, depth 9.2m)
  const hull = new THREE.BoxGeometry(12.4, 8.6, 44.0, 10, 6, 18);
  const hp = hull.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i);
    const y = hp.getY(i);
    const z = hp.getZ(i);
    const zn = z / 22.0; // -1 stern .. +1 pointed bow
    const yn = (y + 4.3) / 8.6; // 0 keel .. 1 deck gunwale

    // Taper smoothly toward bow (+Z) and slightly toward stern (-Z)
    let beamScale;
    if (zn > 0.15) {
      const bt = (zn - 0.15) / 0.85;
      beamScale = Math.max(0.06, 1.0 - bt * bt * 0.94);
    } else {
      const st = (-zn - 0.15) / 0.85;
      beamScale = 1.0 - Math.max(0, st) * 0.26;
    }
    // Narrow sharply down toward the keel (yn = 0), flare out at mid-hull, tumblehome slightly near gunwale
    const keelScale = 0.22 + 0.78 * Math.sin(yn * Math.PI * 0.62);
    // Dramatic sheer curve: stern rises higher, bow lifts slightly
    const sheerY = (zn < -0.2 ? (-zn - 0.2) * 3.8 : 0) + (zn > 0.45 ? (zn - 0.45) * 2.4 : 0);
    // Dramatic shipwreck midship hull fracture indentation on starboard side
    const breach = Math.abs(z - 2.0) < 5.2 && x > 2.0 && yn > 0.48 ? 0.62 : 1.0;

    hp.setXYZ(i, x * beamScale * keelScale * breach, y + 4.3 + sheerY * yn, z);
  }
  hp.needsUpdate = true;
  hull.computeVertexNormals();
  woodParts.push(hull);

  // Heavy oak keel beam & dramatic prow stempost
  woodParts.push(xform(new THREE.BoxGeometry(1.4, 1.8, 43.0), 0, 0.7, 0));
  woodParts.push(xform(new THREE.BoxGeometry(1.1, 6.2, 2.2), 0, 6.2, 21.6, 0.35, 0, 0));

  // Long angled Bowsprit jutting 13m ahead from prow
  woodParts.push(xform(new THREE.CylinderGeometry(0.24, 0.52, 13.5, 8), 0, 11.4, 26.8, 1.18, 0, 0));
  // Bowsprit spritsail yardarm
  woodParts.push(xform(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 6), 0, 11.9, 27.6, 0, 0, Math.PI * 0.5 + 0.15));

  // Ornate Tiered Stern Poop Deck Castle (z = -21..-12m)
  woodParts.push(xform(new THREE.BoxGeometry(9.6, 4.6, 9.5), 0, 12.6, -16.8));
  woodParts.push(xform(new THREE.BoxGeometry(8.8, 2.8, 5.4), 0, 15.8, -18.8));
  // Stern wooden gallery rail & glowing cabin lantern windows
  woodParts.push(xform(new THREE.BoxGeometry(9.8, 0.75, 1.0), 0, 14.9, -21.6));
  for (let w = -2; w <= 2; w++) {
    crystalParts.push(xform(new THREE.BoxGeometry(1.05, 1.45, 0.45), w * 1.75, 13.2, -21.7));
  }

  // Exposed curved oak hull ribs & deck gunwale railing along midship & forecastle
  for (let i = -5; i <= 5; i++) {
    const rz = i * 3.1;
    const ribX = 5.4 * (1.0 - Math.max(0, (rz - 4) / 22) * 0.55);
    for (let s = -1; s <= 1; s += 2) {
      woodParts.push(xform(new THREE.BoxGeometry(0.45, 2.4, 0.48), s * ribX, 9.6, rz, 0, 0, -s * 0.18));
    }
  }
  // Wooden quarterdeck railings & helm wheel pedestal
  woodParts.push(xform(new THREE.BoxGeometry(10.6, 0.9, 0.55), 0, 11.1, -12.1));
  woodParts.push(xform(new THREE.TorusGeometry(0.95, 0.14, 6, 12), 0, 15.6, -15.2));

  // 2. Three Towering Broken Masts + Cross-Yardarms + Crow's Nest
  // Fore Mast (z = +11, 21m tall, leaning forward slightly)
  woodParts.push(xform(new THREE.CylinderGeometry(0.32, 0.62, 21.0, 9), 0, 18.8, 11.0, 0.08, 0, 0.04));
  woodParts.push(xform(new THREE.CylinderGeometry(1.35, 0.95, 1.35, 10), 0, 23.4, 11.4)); // Crow's nest
  woodParts.push(xform(new THREE.CylinderGeometry(0.20, 0.26, 13.6, 7), 0, 20.6, 11.3, 0, 0.18, Math.PI * 0.5 - 0.12));
  woodParts.push(xform(new THREE.CylinderGeometry(0.16, 0.22, 10.2, 7), 0, 26.2, 11.8, 0, -0.14, Math.PI * 0.5 + 0.10));

  // Main Mast (z = -1.5, 27m tall, dramatically snapped jaggedly at top!)
  woodParts.push(xform(new THREE.CylinderGeometry(0.38, 0.76, 26.5, 10), 0, 21.5, -1.5, -0.04, 0, -0.05));
  woodParts.push(xform(new THREE.CylinderGeometry(1.55, 1.10, 1.45, 10), 0, 27.0, -1.6));
  woodParts.push(xform(new THREE.CylinderGeometry(0.24, 0.30, 16.5, 7), 0, 22.8, -1.4, 0, -0.22, Math.PI * 0.5 + 0.09));
  woodParts.push(xform(new THREE.CylinderGeometry(0.18, 0.24, 12.0, 7), 0, 29.8, -1.7, 0, 0.15, Math.PI * 0.5 - 0.16));

  // Broken Mizzen Mast (z = -14.5, snapped at 14m + fallen broken topmast resting beside ship)
  woodParts.push(xform(new THREE.CylinderGeometry(0.34, 0.56, 13.5, 8), 0, 19.6, -14.5, -0.12, 0, 0.08));
  woodParts.push(xform(new THREE.CylinderGeometry(0.18, 0.24, 10.5, 7), 0, 23.2, -15.1, 0, 0.28, Math.PI * 0.5 - 0.22));
  // Fallen broken spar resting on the sand alongside starboard bow
  woodParts.push(xform(new THREE.CylinderGeometry(0.26, 0.42, 14.5, 8), 10.2, 1.2, 8.5, 0.12, 0.55, Math.PI * 0.48));

  // 3. Torn Billowing Sea-Weathered Canvas Sails (curling gracefully in deep current!)
  function addTornSail(cx, cy, cz, w, h, rotY, rotZ, seed) {
    const sail = new THREE.PlaneGeometry(w, h, 10, 8);
    const sp = sail.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const sx = sp.getX(i);
      const sy = sp.getY(i);
      const xn = sx / (w * 0.5); // -1..+1
      const yn = (sy + h * 0.5) / h; // 0 bottom tattered edge -> 1 top yardarm edge
      // Billow forward in underwater current
      const billow = Math.sin(yn * Math.PI) * (1.0 - xn * xn * 0.45) * 2.1;
      // Tattered jagged rips along bottom edge
      const rip = yn < 0.28 ? Math.sin(sx * 1.35 + seed) * 1.15 * (1.0 - yn / 0.28) : 0;
      sp.setXYZ(i, sx, sy + rip, billow + Math.sin(sx * 0.7 + sy * 0.5 + seed) * 0.28);
    }
    sp.needsUpdate = true;
    sail.computeVertexNormals();
    xform(sail, cx, cy, cz, 0, rotY, rotZ);
    sailParts.push(sail);
  }
  addTornSail(0, 16.4, 11.4, 12.6, 8.2, 0.18, -0.12, 1.1);
  addTornSail(0, 23.2, 11.9, 9.2, 5.8, -0.14, 0.10, 2.4);
  addTornSail(0, 17.8, -1.2, 15.2, 9.6, -0.22, 0.09, 3.7);
  addTornSail(0, 26.8, -1.6, 10.8, 6.2, 0.15, -0.16, 4.9);
  addTornSail(0, 20.1, -15.0, 9.4, 6.0, 0.28, -0.22, 6.2);

  // 4. Vibrant Glowing Sea-Corals & Sea-Crystals Encrusting the Shipwreck!
  const stagBase = buildCoralStaghornGeo(THREE);
  const brainBase = buildCoralBrainGeo(THREE);
  const encrustSpots = [
    [-5.2, 6.2, 12.5, 2.1, 0.5, 0],
    [5.0, 5.8, 10.2, 1.9, 2.1, 1],
    [-5.8, 7.0, -2.5, 2.4, 1.2, 0],
    [4.4, 6.4, 2.5, 2.2, 2.8, 1],
    [-4.8, 9.5, -14.2, 2.1, 0.9, 0],
    [4.8, 10.8, -16.8, 1.85, 2.3, 1],
    [0.0, 12.2, 24.5, 1.65, 1.7, 0],
    [0.4, 23.6, 11.4, 1.35, 0.4, 1],
    [-0.5, 27.4, -1.5, 1.45, 2.6, 0],
    [8.8, 1.5, 9.2, 2.0, 1.4, 1],
  ];
  for (let i = 0; i < encrustSpots.length; i++) {
    const [cx, cy, cz, cs, ry, kind] = encrustSpots[i];
    const g = (kind === 0 ? stagBase : brainBase).clone();
    xform(g, cx, cy, cz, 0, ry, 0, cs, cs, cs);
    coralParts.push(g);
  }
  // Glowing aqua barnacle-crystal clusters along hull breach & prow
  const shipCrys = [
    [4.6, 7.6, 2.4, 0.65, 2.8, -0.35],
    [4.2, 6.8, 4.1, 0.52, 2.2, -0.22],
    [-5.2, 8.2, -8.5, 0.60, 2.6, 0.30],
    [0.0, 15.6, -21.8, 0.55, 2.1, -0.18],
    [0.0, 12.4, 29.8, 0.48, 1.9, 0.25],
  ];
  for (let i = 0; i < shipCrys.length; i++) {
    const [cx, cy, cz, cr, ch, tilt] = shipCrys[i];
    crystalParts.push(xform(new THREE.ConeGeometry(cr, ch, 6), cx, cy, cz, 0.14, 0, tilt));
  }
  stagBase.dispose();
  brainBase.dispose();

  return {
    woodGeo: mergeBufferGeometries(THREE, woodParts),
    sailGeo: mergeBufferGeometries(THREE, sailParts),
    coralGeo: mergeBufferGeometries(THREE, coralParts),
    crystalGeo: mergeBufferGeometries(THREE, crystalParts),
  };
}

/* ===== ATLANTIS PORTAL ARCHITECTURAL BUILDER ===== */

function buildAtlantisGateParts(THREE, scale = 1.0, includeDaisAndPier = true) {
  const marbleParts = [];
  const goldParts = [];
  const coralWarmParts = [];
  const coralVioletParts = [];
  const crystalParts = [];

  if (includeDaisAndPier) {
    // 1. Stepped Circular Atlantis Marble Sea-Dais (top at y = 0 local = -0.98 world)
    marbleParts.push(xform(new THREE.CylinderGeometry(12.2, 12.8, 0.65, 28), 0, -0.325, 0));
    marbleParts.push(xform(new THREE.CylinderGeometry(10.6, 11.1, 0.24, 24), 0, -0.02, 0));
    marbleParts.push(xform(new THREE.CylinderGeometry(12.7, 13.6, 1.35, 24), 0, -1.30, 0));

    // Massive submerged sea-columns reaching down to y = -5.2 local (-6.18 world, deep in seabed!)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      marbleParts.push(
        xform(new THREE.CylinderGeometry(1.15, 1.45, 4.6, 10), Math.cos(a) * 10.4, -2.9, Math.sin(a) * 10.4)
      );
    }

    // 2. Graceful 24m-long Walkable Coral-Encrusted Marble Causeway Pier (z = 0..25m, width 8.4m)
    marbleParts.push(xform(new THREE.BoxGeometry(8.4, 0.72, 25.0), 0, -0.36, 12.5));
    // Low scalloped marble curb rails along x = +-3.95m (leaving 7.4m wide walkway clear!)
    marbleParts.push(xform(new THREE.BoxGeometry(0.55, 0.34, 23.6), -3.95, 0.14, 12.8));
    marbleParts.push(xform(new THREE.BoxGeometry(0.55, 0.34, 23.6), 3.95, 0.14, 12.8));
    // Southern sea steps dipping gently into turquoise water at z = 25..27m
    marbleParts.push(xform(new THREE.BoxGeometry(8.8, 0.48, 1.4), 0, -0.48, 25.5));
    marbleParts.push(xform(new THREE.BoxGeometry(9.2, 0.42, 1.2), 0, -0.78, 26.6));

    // 6 pairs of submerged pier support columns reaching down to y = -5.2 local
    for (let i = 0; i < 6; i++) {
      const pz = 5.5 + i * 3.8;
      for (let s = -1; s <= 1; s += 2) {
        marbleParts.push(xform(new THREE.CylinderGeometry(0.75, 0.98, 4.8, 8), s * 3.4, -2.8, pz));
        // Carved pier bollard + shell cap & glowing aqua pearl on every second post
        marbleParts.push(xform(new THREE.CylinderGeometry(0.32, 0.42, 1.15, 8), s * 3.95, 0.58, pz));
        goldParts.push(xform(new THREE.TorusGeometry(0.36, 0.06, 6, 12), s * 3.95, 1.02, pz, Math.PI * 0.5));
        if (i % 2 === 1) {
          crystalParts.push(xform(new THREE.OctahedronGeometry(0.28, 1), s * 3.95, 1.38, pz));
        }
      }
    }
  } else {
    // Return portal grounded marble step base inside the seabed realm
    marbleParts.push(xform(new THREE.CylinderGeometry(10.8 * scale, 11.8 * scale, 1.2, 24), 0, -0.45, 0));
  }

  // 3. Colossal Fluted Ivory-Jade Atlantean Twin Pillars (x = +-6.3 * scale)
  const px = 6.3 * scale;
  for (let s = -1; s <= 1; s += 2) {
    // Grand stepped pedestal plinth (y = 0..2.9)
    marbleParts.push(xform(new THREE.BoxGeometry(4.2 * scale, 1.1 * scale, 4.4 * scale), s * px, 0.55 * scale, 0));
    marbleParts.push(xform(new THREE.BoxGeometry(3.5 * scale, 1.7 * scale, 3.6 * scale), s * px, 1.95 * scale, 0));
    goldParts.push(xform(new THREE.BoxGeometry(3.75 * scale, 0.24 * scale, 3.85 * scale), s * px, 2.82 * scale, 0));

    // Towering fluted tapered Atlantean shaft (y = 2.9..16.2)
    marbleParts.push(
      xform(new THREE.CylinderGeometry(1.26 * scale, 1.62 * scale, 13.3 * scale, 12), s * px, 9.55 * scale, 0)
    );
    // Decorative fluted ribs around each column
    for (let f = 0; f < 6; f++) {
      const fa = (f / 6) * Math.PI * 2;
      marbleParts.push(
        xform(
          new THREE.CylinderGeometry(0.18 * scale, 0.24 * scale, 12.6 * scale, 5),
          s * px + Math.cos(fa) * 1.42 * scale,
          9.4 * scale,
          Math.sin(fa) * 1.42 * scale
        )
      );
    }
    // Golden Atlantis collar rings along pillars
    goldParts.push(xform(new THREE.TorusGeometry(1.54 * scale, 0.14 * scale, 8, 16), s * px, 5.2 * scale, 0, Math.PI * 0.5));
    goldParts.push(xform(new THREE.TorusGeometry(1.40 * scale, 0.14 * scale, 8, 16), s * px, 11.4 * scale, 0, Math.PI * 0.5));
    goldParts.push(xform(new THREE.TorusGeometry(1.36 * scale, 0.16 * scale, 8, 16), s * px, 15.8 * scale, 0, Math.PI * 0.5));

    // Wave-scroll ionic capital block
    marbleParts.push(xform(new THREE.BoxGeometry(3.8 * scale, 1.3 * scale, 3.6 * scale), s * px, 16.5 * scale, 0));
    marbleParts.push(xform(new THREE.CylinderGeometry(0.68 * scale, 0.68 * scale, 3.7 * scale, 10), s * (px + 1.65 * scale), 16.4 * scale, 0, Math.PI * 0.5));

    // Flanking outer sea-wing buttress pillars (giving monumental ~20.5m width!)
    const bx = 9.4 * scale;
    marbleParts.push(xform(new THREE.BoxGeometry(2.2 * scale, 9.2 * scale, 2.4 * scale), s * bx, 4.6 * scale, -0.35 * scale));
    marbleParts.push(xform(new THREE.ConeGeometry(1.45 * scale, 3.2 * scale, 6), s * bx, 10.8 * scale, -0.35 * scale));
    goldParts.push(xform(new THREE.ConeGeometry(0.38 * scale, 2.2 * scale, 6), s * bx, 13.1 * scale, -0.35 * scale));
    // Flying curved sea-bridge connecting buttress to main pillar
    marbleParts.push(
      xform(new THREE.BoxGeometry(2.6 * scale, 1.15 * scale, 1.4 * scale), s * 7.8 * scale, 8.6 * scale, -0.2 * scale, 0, 0, s * 0.36)
    );

    // Carved Nautilus Shell Medallion on front face of each pillar
    marbleParts.push(xform(new THREE.TorusGeometry(0.85 * scale, 0.20 * scale, 7, 14), s * px, 9.6 * scale, 1.55 * scale));
    goldParts.push(xform(new THREE.OctahedronGeometry(0.42 * scale, 1), s * px, 9.6 * scale, 1.65 * scale));
    crystalParts.push(xform(new THREE.OctahedronGeometry(0.32 * scale, 0), s * px, 13.2 * scale, 1.52 * scale));

    // Twin front sea-brazier pedestals flanking the archway approach
    const fx = 5.4 * scale;
    const fz = 4.6 * scale;
    marbleParts.push(xform(new THREE.CylinderGeometry(0.55 * scale, 0.78 * scale, 2.4 * scale, 8), s * fx, 1.2 * scale, fz));
    goldParts.push(xform(new THREE.CylinderGeometry(0.92 * scale, 0.46 * scale, 0.62 * scale, 10), s * fx, 2.62 * scale, fz));
    crystalParts.push(xform(new THREE.OctahedronGeometry(0.54 * scale, 1), s * fx, 3.25 * scale, fz));
  }

  // 4. Sweeping Ornate Wave-Carved Grand Arch (curving from y = 14.2m up to y = 21.0m)
  const archSegs = 18;
  for (let i = 0; i <= archSegs; i++) {
    const t = i / archSegs;
    const a = t * Math.PI;
    const ax = Math.cos(a) * 6.5 * scale;
    const ay = 14.3 * scale + Math.sin(a) * 6.35 * scale;
    const rotZ = a - Math.PI * 0.5;
    // Main carved marble voussoir arch block
    marbleParts.push(xform(new THREE.BoxGeometry(1.55 * scale, 2.05 * scale, 2.85 * scale), ax, ay, 0, 0, 0, rotZ));
    // Inner gilded archivolt trim
    goldParts.push(
      xform(
        new THREE.BoxGeometry(1.25 * scale, 0.34 * scale, 3.12 * scale),
        Math.cos(a) * 5.45 * scale,
        14.3 * scale + Math.sin(a) * 5.35 * scale,
        0,
        0,
        0,
        rotZ
      )
    );
    // Outer scalloped wave crest spines along the top curve
    if (i > 1 && i < archSegs - 1 && i % 2 === 0) {
      marbleParts.push(
        xform(
          new THREE.ConeGeometry(0.52 * scale, 1.65 * scale, 5),
          Math.cos(a) * 7.65 * scale,
          14.3 * scale + Math.sin(a) * 7.45 * scale,
          0,
          0,
          0,
          rotZ
        )
      );
    }
  }
  // Ornate Keystone Crown Block at arch apex
  marbleParts.push(xform(new THREE.BoxGeometry(2.8 * scale, 2.4 * scale, 3.35 * scale), 0, 20.65 * scale, 0));

  // 5. Colossal Gleaming Golden Poseidon Trident Crown (reaching y = 24.85m when scale = 1.0!)
  // Central shaft & barbed spear tine
  goldParts.push(xform(new THREE.CylinderGeometry(0.24 * scale, 0.30 * scale, 3.6 * scale, 8), 0, 21.8 * scale, 0));
  goldParts.push(xform(new THREE.ConeGeometry(0.46 * scale, 2.05 * scale, 6), 0, 23.82 * scale, 0)); // apex = 24.845 * scale!
  // Ornate horizontal trident cross-guard + glowing aquamarine pearl heart
  goldParts.push(xform(new THREE.BoxGeometry(5.6 * scale, 0.42 * scale, 0.52 * scale), 0, 21.15 * scale, 0));
  goldParts.push(xform(new THREE.TorusGeometry(0.76 * scale, 0.14 * scale, 8, 16), 0, 21.15 * scale, 0.25 * scale));
  crystalParts.push(xform(new THREE.SphereGeometry(0.56 * scale, 10, 8), 0, 21.15 * scale, 0.25 * scale));
  // Twin curved outer trident tines sweeping out to x = +-2.8m, y = 23.9m
  for (let s = -1; s <= 1; s += 2) {
    goldParts.push(xform(new THREE.CylinderGeometry(0.18 * scale, 0.24 * scale, 1.8 * scale, 7), s * 2.55 * scale, 21.85 * scale, 0, 0, -s * 0.24));
    goldParts.push(xform(new THREE.ConeGeometry(0.36 * scale, 1.65 * scale, 6), s * 2.75 * scale, 23.35 * scale, 0, 0, s * 0.10));
    // Side barb flare
    goldParts.push(xform(new THREE.ConeGeometry(0.20 * scale, 0.85 * scale, 5), s * 2.95 * scale, 22.75 * scale, 0, 0, -s * 0.65));
  }

  // 6. Vibrant Coral Encrustations & Glowing Aqua Sea-Crystals clinging to pillars & arch shoulders
  const stagBase = buildCoralStaghornGeo(THREE);
  const brainBase = buildCoralBrainGeo(THREE);
  const coralSpots = [
    [-7.8, 0.0, 2.2, 1.45, 0.4, 0],
    [-4.9, 0.0, 2.5, 1.15, 1.8, 1],
    [7.8, 0.0, 2.0, 1.50, 2.5, 0],
    [4.9, 0.0, 2.4, 1.20, 0.9, 1],
    [-7.4, 6.2, 1.4, 1.05, 0.5, 0],
    [7.4, 7.0, 1.4, 1.08, 2.2, 1],
    [-8.6, 0.0, -1.8, 1.65, 1.2, 1],
    [8.6, 0.0, -1.8, 1.60, 3.1, 0],
    [-5.6, 15.8, 1.4, 0.95, 0.8, 0],
    [5.6, 15.8, 1.4, 0.95, 2.1, 1],
  ];
  for (let i = 0; i < coralSpots.length; i++) {
    const [cx, cy, cz, cs, rotY, kind] = coralSpots[i];
    const g = (kind === 0 ? stagBase : brainBase).clone();
    xform(g, cx * scale, cy * scale, cz * scale, 0, rotY, 0, cs * scale, cs * scale, cs * scale);
    if (kind === 0) coralWarmParts.push(g);
    else coralVioletParts.push(g);
  }

  // Sea-crystals bursting around pillar plinths
  const crysSpots = [
    [-8.2, 0.4, 1.4, 0.55, 2.1, 0.25],
    [-7.6, 0.3, 2.4, 0.40, 1.5, -0.20],
    [8.2, 0.4, 1.4, 0.55, 2.2, -0.24],
    [7.6, 0.3, 2.4, 0.42, 1.6, 0.22],
    [-4.6, 0.3, 1.7, 0.36, 1.3, 0.18],
    [4.6, 0.3, 1.7, 0.36, 1.3, -0.18],
  ];
  for (let i = 0; i < crysSpots.length; i++) {
    const [cx, cy, cz, cr, ch, tilt] = crysSpots[i];
    crystalParts.push(xform(new THREE.ConeGeometry(cr * scale, ch * scale, 6), cx * scale, (cy + ch * 0.45) * scale, cz * scale, 0.12, 0, tilt));
  }

  if (includeDaisAndPier) {
    // Extra vibrant corals encrusting the marble pier edges & sea-dais rim
    const pierCorals = [
      [-4.2, -0.15, 10.5, 1.15, 0.6, 0],
      [4.2, -0.15, 14.5, 1.25, 2.1, 1],
      [-4.2, -0.15, 19.8, 1.05, 1.4, 1],
      [4.2, -0.15, 22.0, 1.18, 2.8, 0],
      [-10.8, -0.25, 4.6, 1.45, 0.9, 0],
      [10.8, -0.25, 4.6, 1.40, 2.4, 1],
    ];
    for (let i = 0; i < pierCorals.length; i++) {
      const [cx, cy, cz, cs, rotY, kind] = pierCorals[i];
      const g = (kind === 0 ? stagBase : brainBase).clone();
      xform(g, cx, cy, cz, 0, rotY, 0, cs, cs, cs);
      if (kind === 0) coralWarmParts.push(g);
      else coralVioletParts.push(g);
    }
  }

  stagBase.dispose();
  brainBase.dispose();

  return {
    marbleGeo: mergeBufferGeometries(THREE, marbleParts),
    goldGeo: mergeBufferGeometries(THREE, goldParts),
    coralWarmGeo: mergeBufferGeometries(THREE, coralWarmParts),
    coralVioletGeo: mergeBufferGeometries(THREE, coralVioletParts),
    crystalGeo: mergeBufferGeometries(THREE, crystalParts),
  };
}

/* ===== MAIN FACTORY ===== */

export function createOceanRealm(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createOceanRealm requires ctx.THREE');

  const scene = ctx.scene || null;
  const WATER_Y = Number.isFinite(ctx.WATER_Y) ? ctx.WATER_Y : -1.2;
  const daisY = +(WATER_Y + 0.22).toFixed(4); // -0.98m when WATER_Y = -1.2
  const def = OCEAN_REALM_DEF;

  // Resource tracking for rock-solid clean dispose()
  const ownedGeos = new Set();
  const ownedMats = new Set();
  const ownedTexs = new Set();
  const trackGeo = (g) => {
    if (g) ownedGeos.add(g);
    return g;
  };
  const trackMat = (m) => {
    if (m) ownedMats.add(m);
    return m;
  };
  const trackTex = (t) => {
    if (t) ownedTexs.add(t);
    return t;
  };

  function makeSurfaceMat(color, opts = {}) {
    if (typeof ctx.toon === 'function') {
      const toonOpts = Object.assign({}, opts);
      delete toonOpts.roughness;
      delete toonOpts.metalness;
      delete toonOpts._std;
      return trackMat(ctx.toon(color, toonOpts));
    }
    const clean = Object.assign({ color, roughness: 0.62, metalness: 0.08 }, opts);
    delete clean._gKind;
    delete clean._hairHl;
    delete clean._std;
    return trackMat(new THREE.MeshStandardMaterial(clean));
  }

  /* ----- Shared Textures & Materials ----- */
  const marbleTex = trackTex(makeAtlantisMarbleTexture(THREE));
  const bubbleTex = trackTex(makeBubbleTexture(THREE));

  const marbleMat = makeSurfaceMat(0xd6f0ec, { map: marbleTex });
  const goldMat = makeSurfaceMat(0xffd254, { emissive: 0x6b4708, emissiveIntensity: 0.42 });
  const coralWarmMat = makeSurfaceMat(0xff6b56, { emissive: 0x4a1410, emissiveIntensity: 0.28 });
  const coralVioletMat = makeSurfaceMat(0xc45cff, { emissive: 0x321254, emissiveIntensity: 0.34 });
  const crystalMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x4ef6ff })
  );
  const reefRockMat = makeSurfaceMat(0x28566a, { emissive: 0x062030, emissiveIntensity: 0.22 });
  const shipWoodMat = makeSurfaceMat(0x9c8266, { emissive: 0x1e404e, emissiveIntensity: 0.28 });
  const shipSailMat = makeSurfaceMat(0xb8dbd6, { side: THREE.DoubleSide, emissive: 0x143844, emissiveIntensity: 0.24 });

  /* ===== 1. ANALYTICAL SEABED HEIGHT FUNCTION floorAt(x, z) ===== */

  // 6 Sculpted Elevated Glowing Coral Mesas (+16..+40m) across the outer reef canyons
  const CORAL_MESAS = [
    { x: 335, z: 145, r: 80, h: 28.0 },
    { x: -375, z: -270, r: 86, h: 36.0 },
    { x: 115, z: -445, r: 84, h: 32.0 },
    { x: -145, z: 425, r: 78, h: 24.0 },
    { x: 445, z: -65, r: 88, h: 40.0 },
    { x: -440, z: 35, r: 82, h: 30.0 },
  ];

  function localSeabedY(lx, lz) {
    const r = Math.hypot(lx, lz);
    const ang = r > 1e-4 ? Math.atan2(lz, lx) : 0;

    // Gentle undulating white-sand ocean ripples
    let h =
      Math.sin(lx * 0.13 + lz * 0.07) * 0.34 +
      Math.cos(lx * 0.065 - lz * 0.14) * 0.26 +
      Math.sin(lx * 0.028 + lz * 0.024) * 0.92;

    // Twin raised Coral-Reef Canyon Walls framing the inner Atlantis valley (|lx| = 40..115, +4..+18m)
    const wallSide = smoothstep(30, 76, Math.abs(lx)) * (1.0 - smoothstep(105, 148, Math.abs(lx)));
    const wallSpanZ = smoothstep(-125, -80, lz) * (1.0 - smoothstep(42, 92, lz));
    const canyonRidge =
      (8.5 + 5.2 * Math.sin(lz * 0.055 + (lx > 0 ? 0.8 : -0.6)) + 3.4 * Math.cos(lx * 0.08 - lz * 0.04)) *
      wallSide *
      wallSpanZ;
    h += canyonRidge;

    // Smoothly transition into the sprawling 1,300m outer ocean expanse (r = 140..760m)
    const outerMix = smoothstep(132, 205, r);
    if (outerMix > 0.0001) {
      // Sweeping white-sand sea plains & rolling underwater swells
      const plains =
        Math.sin(lx * 0.011 + lz * 0.0085) * 3.4 +
        Math.cos(lx * 0.0075 - lz * 0.0125) * 2.6 +
        Math.sin(lx * 0.021 - lz * 0.017) * 1.35;

      // Dramatic winding underwater reef canyon ridges radiating through outer sectors
      const canyonWave = Math.sin(ang * 4.0 + Math.sin(r * 0.012) * 0.95);
      const canyonCorridor = smoothstep(0.28, 0.88, canyonWave) * smoothstep(170, 260, r) * (1.0 - smoothstep(540, 640, r));
      const canyonWallH = canyonCorridor * (9.5 + 4.8 * Math.cos(r * 0.028 + ang * 3.0));

      // Elevated glowing coral mesas (+12..+42m flat-topped terraced plateaus)
      let mesaH = 0;
      for (let i = 0; i < CORAL_MESAS.length; i++) {
        const m = CORAL_MESAS[i];
        const md = Math.hypot(lx - m.x, lz - m.z);
        if (md < m.r * 1.35) {
          const core = 1.0 - smoothstep(m.r * 0.38, m.r * 1.12, md);
          const rimTerrace = smoothstep(0.18, 0.72, core);
          const crag = 1.0 + 0.08 * Math.sin(lx * 0.09 + i) * Math.cos(lz * 0.08 - i);
          mesaH += m.h * rimTerrace * crag;
        }
      }

      // Sunken abyssal trenches (-6m) carving dramatic deep blue ocean floor channels
      const southTrenchD = Math.hypot((lx - 30) * 0.55, lz - 315);
      const southTrench = (1.0 - smoothstep(38, 118, southTrenchD)) * -6.4;
      const nwTrenchD = Math.hypot((lx + 215) * 0.65, lz + 345);
      const nwTrench = (1.0 - smoothstep(34, 108, nwTrenchD)) * -5.8;

      h += outerMix * (plains + canyonWallH + mesaH + southTrench + nwTrench);
    }

    // Massive outer sea-cliff walls (r = 620..820m) framing the colossal deep-sea horizon
    const rimT = smoothstep(615, 795, r);
    const rimCrags =
      52.0 +
      22.0 * Math.sin(ang * 5.0 + 0.4) +
      14.5 * Math.cos(ang * 9.0 - 0.8) +
      8.5 * Math.sin(ang * 13.0 + 1.3);
    h += rimT * rimT * rimCrags;

    // Smooth sculpted pads for outer Atlantis ruins & shipwreck so landmarks sit seamlessly
    // 1. Atlantean Sea-Aqueduct valley pad around (-210, -180)
    const aqueD = Math.hypot(lx + 210.0, lz + 180.0);
    if (aqueD < 92.0) {
      const aqueMask = 1.0 - smoothstep(42.0, 92.0, aqueD);
      h = h * (1.0 - aqueMask * 0.78) + 2.2 * (aqueMask * 0.78);
    }
    // 2. Sunken Amphitheater Colonnade terrace around (+240, -240)
    const amphiD = Math.hypot(lx - 240.0, lz + 240.0);
    if (amphiD < 66.0) {
      const amphiMask = 1.0 - smoothstep(38.0, 66.0, amphiD);
      h = h * (1.0 - amphiMask) + 3.8 * amphiMask;
    }
    // 3. Sunken Shipwreck Galleon sandy seabed hollow around (-260, +160)
    const shipD = Math.hypot(lx + 260.0, lz - 160.0);
    if (shipD < 58.0) {
      const shipMask = 1.0 - smoothstep(28.0, 58.0, shipD);
      h = h * (1.0 - shipMask * 0.85) + -1.4 * (shipMask * 0.85);
    }

    // Smooth sunlit Atlantis avenue from Return Portal [0, 48] -> Spawn [0, 34] -> Plaza [0, -10]
    const aveMask =
      (1.0 - smoothstep(9.0, 22.0, Math.abs(lx))) *
      smoothstep(-22.0, -8.0, lz) *
      (1.0 - smoothstep(44.0, 62.0, lz));
    h = h * (1.0 - aveMask * 0.86) + 0.35 * (aveMask * 0.86);

    // Broad sculpted Atlantis Rotunda Plaza at (0, -32), radius 24m (gently elevated flat terrace)
    const templeDist = Math.hypot(lx, lz + 32.0);
    const plazaMask = 1.0 - smoothstep(20.0, 32.0, templeDist);
    h = h * (1.0 - plazaMask) + 1.35 * plazaMask;

    // Return Portal Plaza at (0, +48), radius 14m
    const retDist = Math.hypot(lx, lz - 48.0);
    const retMask = 1.0 - smoothstep(11.0, 21.0, retDist);
    h = h * (1.0 - retMask) + 0.40 * retMask;

    return h;
  }

  function floorAt(worldX, worldZ) {
    if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) return null;
    const lx = worldX - def.centerX;
    const lz = worldZ - def.centerZ;
    const r = Math.hypot(lx, lz);
    if (r > def.radius + 40) return null;

    let y = def.floorY + localSeabedY(lx, lz);
    // Walkable stepped marble floor inside the Sunken Atlantis Rotunda at (0, -32)
    const templeDist = Math.hypot(lx, lz + 32.0);
    if (templeDist < 19.2) {
      const stepUp = (1.0 - smoothstep(16.2, 19.2, templeDist)) * 0.62;
      y += stepUp;
    }
    // Walkable stepped marble orchestra & seating tiers inside Sunken Amphitheater at (+240, -240)
    const amphiDist = Math.hypot(lx - 240.0, lz + 240.0);
    if (amphiDist < 36.0) {
      if (amphiDist < 11.5) {
        y += (1.0 - smoothstep(9.8, 11.5, amphiDist)) * 0.55;
      } else if (amphiDist > 20.5) {
        const angA = Math.atan2(lz + 240.0, lx - 240.0);
        // Open entrance facing southwest (toward central Atlantis at ang ~ 2.35 rad)
        const dAng = Math.abs(Math.atan2(Math.sin(angA - 2.356), Math.cos(angA - 2.356)));
        if (dAng > 0.62) {
          const tierT = smoothstep(20.5, 34.0, amphiDist);
          y += tierT * 3.2;
        }
      }
    }
    return y;
  }

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const dx = x - def.overworldX;
    const dz = z - def.overworldZ;
    // Circular Atlantis marble sea-dais (r <= 12.5m)
    if (dx * dx + dz * dz <= 12.5 * 12.5) return daisY;
    // 24m southern coral-marble causeway pier (|x - 135| <= 4.4 && z in [165, 190])
    if (Math.abs(dx) <= 4.4 && z >= def.overworldZ && z <= def.overworldZ + 25.0) return daisY;
    return null;
  }

  const overworldPos = { x: def.overworldX, y: daisY, z: def.overworldZ };
  const approachPos = { x: def.overworldX, y: daisY, z: def.overworldZ + 20, face: Math.PI };
  const spawnPos = {
    x: def.centerX + def.spawnOffset[0],
    y: floorAt(def.centerX + def.spawnOffset[0], def.centerZ + def.spawnOffset[1]),
    z: def.centerZ + def.spawnOffset[1],
    face: Math.PI,
  };
  const returnPos = {
    x: def.centerX + def.returnOffset[0],
    y: floorAt(def.centerX + def.returnOffset[0], def.centerZ + def.returnOffset[1]),
    z: def.centerZ + def.returnOffset[1],
  };

  /* ===== 2. COLOSSAL OVERWORLD ATLANTIS SEA PORTAL (portalGroup) ===== */

  const portalGroup = new THREE.Group();
  portalGroup.name = 'OceanRealmOverworldPortal';
  portalGroup.position.set(def.overworldX, daisY, def.overworldZ);
  portalGroup.rotation.y = def.overworldFacing || 0;
  portalGroup.visible = true;

  const owGate = buildAtlantisGateParts(THREE, 1.0, true);
  const owMarbleMesh = new THREE.Mesh(trackGeo(owGate.marbleGeo), marbleMat);
  owMarbleMesh.castShadow = true;
  owMarbleMesh.receiveShadow = true;
  portalGroup.add(owMarbleMesh);

  const owGoldMesh = new THREE.Mesh(trackGeo(owGate.goldGeo), goldMat);
  owGoldMesh.castShadow = true;
  portalGroup.add(owGoldMesh);

  const owCoralWarmMesh = new THREE.Mesh(trackGeo(owGate.coralWarmGeo), coralWarmMat);
  portalGroup.add(owCoralWarmMesh);

  const owCoralVioletMesh = new THREE.Mesh(trackGeo(owGate.coralVioletGeo), coralVioletMat);
  portalGroup.add(owCoralVioletMesh);

  const owCrystalMesh = new THREE.Mesh(trackGeo(owGate.crystalGeo), crystalMat);
  portalGroup.add(owCrystalMesh);

  // Massive Deep-Ocean Whirlpool Dimensional Vortex (10.2m wide x 13.8m tall, walkable from y=1.0m!)
  const owVortexMat = trackMat(createOceanVortexMaterial(THREE, def.color, def.secondary, false));
  const owVortexGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(10.2, 13.8)));
  const owVortexMesh = new THREE.Mesh(owVortexGeo, owVortexMat);
  owVortexMesh.position.set(0, 7.9, 0);
  portalGroup.add(owVortexMesh);

  // Counter-rotating Pearl & Aqua Tide-Rings cleanly framed inside the fluted pillars
  const outerRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x32f0ff, transparent: true, opacity: 0.78 }));
  const innerRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe58c, transparent: true, opacity: 0.84 }));
  const owOuterRingGeo = trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(4.85, 0.15, 8, 36)));
  const owInnerRingGeo = trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(4.10, 0.11, 8, 32)));
  const owOuterRing = new THREE.Mesh(owOuterRingGeo, outerRingMat);
  owOuterRing.position.set(0, 7.9, 0.25);
  portalGroup.add(owOuterRing);

  const owInnerRing = new THREE.Mesh(owInnerRingGeo, innerRingMat);
  owInnerRing.position.set(0, 7.9, -0.25);
  portalGroup.add(owInnerRing);

  // Foaming Splash Halo at waterline (y = -0.18 local -> -1.16 world, right above WATER_Y = -1.2)
  const foamHaloMat = trackMat(createWaterFoamHaloMaterial(THREE));
  const foamHaloGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(34, 34)));
  foamHaloGeo.rotateX(-Math.PI * 0.5);
  const foamHaloMesh = new THREE.Mesh(foamHaloGeo, foamHaloMat);
  foamHaloMesh.position.set(0, -0.16, 0);
  portalGroup.add(foamHaloMesh);

  // Towering Turquoise Sky Beacon (85m tall)
  const beaconMat = trackMat(createSkyBeaconMaterial(THREE, def.color, def.secondary));
  const beaconGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(2.6, 4.4, 85, 16, 1, true)));
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  beaconMesh.position.set(0, 42.5, 0);
  portalGroup.add(beaconMesh);

  // Canvas2D Banner Plaque above arch
  const owBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      `✦ ${def.portalTitle} ✦`,
      def.name.toUpperCase(),
      def.subtitle,
      def.hexCss,
      def.secCss
    )
  );
  const owBannerMat = trackMat(
    new THREE.MeshBasicMaterial({ map: owBannerTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })
  );
  const owBannerGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(11.4, 3.55)));
  const owBannerMesh = new THREE.Mesh(owBannerGeo, owBannerMat);
  owBannerMesh.position.set(0, 19.1, 1.95);
  portalGroup.add(owBannerMesh);

  // Delicate Rising Sea-Spray & Bubbles flanking the waterline & outer sea-dais
  // (keeps central banner plaque, whirlpool vortex, and Golden Poseidon Trident crystal-clear!)
  const owBubbleMat = trackMat(createRisingBubblesMaterial(THREE, bubbleTex, 13.5, 5.0, 0.42, 11.0));
  const owBubRng = makeRng(7711);
  const owBubN = 150;
  const owBubPos = new Float32Array(owBubN * 3);
  const owBubSpd = new Float32Array(owBubN);
  const owBubPha = new Float32Array(owBubN);
  const owBubScl = new Float32Array(owBubN);
  const owBubTin = new Float32Array(owBubN * 3);
  for (let i = 0; i < owBubN; i++) {
    let bx, bz;
    if (i < 105) {
      // Outer waterline flanks & rear of sea-dais (avoiding central front corridor |x| < 6.8 && z > -2)
      let tries = 0;
      do {
        const a = owBubRng() * Math.PI * 2;
        const rad = 8.2 + owBubRng() * 6.4;
        bx = Math.cos(a) * rad;
        bz = Math.sin(a) * rad;
        tries++;
      } while (Math.abs(bx) < 7.2 && bz > -2.0 && tries < 10);
    } else {
      // Gentle foaming sea-spray along outer pier flanks
      const side = i % 2 === 0 ? 1 : -1;
      bx = side * (4.8 + owBubRng() * 3.4);
      bz = 4.5 + owBubRng() * 20.5;
    }
    owBubPos[i * 3] = bx;
    owBubPos[i * 3 + 1] = owBubRng() * 13.5;
    owBubPos[i * 3 + 2] = bz;
    owBubSpd[i] = 1.2 + owBubRng() * 1.9;
    owBubPha[i] = owBubRng() * Math.PI * 2;
    owBubScl[i] = 0.45 + owBubRng() * 0.75;
    owBubTin[i * 3] = 0.72 + owBubRng() * 0.25;
    owBubTin[i * 3 + 1] = 0.94 + owBubRng() * 0.06;
    owBubTin[i * 3 + 2] = 1.0;
  }
  const owBubGeo = new THREE.BufferGeometry();
  owBubGeo.setAttribute('position', new THREE.BufferAttribute(owBubPos, 3));
  owBubGeo.setAttribute('aSpeed', new THREE.BufferAttribute(owBubSpd, 1));
  owBubGeo.setAttribute('aPhase', new THREE.BufferAttribute(owBubPha, 1));
  owBubGeo.setAttribute('aScale', new THREE.BufferAttribute(owBubScl, 1));
  owBubGeo.setAttribute('aTint', new THREE.BufferAttribute(owBubTin, 3));
  owBubGeo.computeBoundingSphere();
  trackGeo(owBubGeo);
  const owBubPoints = new THREE.Points(owBubGeo, owBubbleMat);
  owBubPoints.frustumCulled = false;
  portalGroup.add(owBubPoints);

  // Measure monumental portal height above dais (excluding 85m sky beacon)
  const portalBox = new THREE.Box3();
  portalBox.expandByObject(owMarbleMesh);
  portalBox.expandByObject(owGoldMesh);
  const portalHeight = +(portalBox.max.y - 0).toFixed(2); // ~24.85m above dais!
  const portalWidth = +(portalBox.max.x - portalBox.min.x).toFixed(2); // ~21.0m

  if (scene) scene.add(portalGroup);

  /* ===== 3. EXPLORABLE DEEP UNDERWATER OCEAN WORLD (realmGroup) ===== */

  const realmGroup = new THREE.Group();
  realmGroup.name = 'OceanRealmUnderwaterWorld';
  realmGroup.position.set(def.centerX, def.floorY, def.centerZ);
  realmGroup.visible = false;

  const colliders = []; // { x, z, r } in WORLD coordinates
  const addCollider = (lx, lz, r) => {
    colliders.push({ x: def.centerX + lx, z: def.centerZ + lz, r });
  };

  // --- 3A. Dual-Tier Displaced White-Sand Ocean Seabed WITH LIVE ANIMATED CAUSTICS ---
  // Inner crisp 128x128 caustics seabed mesh (350m x 350m)
  const terrainGeo = new THREE.PlaneGeometry(350, 350, 128, 128);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const r = Math.hypot(lx, lz);
    // Tuck extreme square corners (r > 168m) smoothly underneath outer seabed mesh to guarantee zero z-fighting
    const cornerTuck = smoothstep(168.0, 176.0, r) * 0.22;
    tPos.setY(i, localSeabedY(lx, lz) - cornerTuck);
  }
  tPos.needsUpdate = true;
  terrainGeo.computeVertexNormals();
  sanitizeGeometry(THREE, terrainGeo);
  const seabedMat = trackMat(createSeabedCausticsMaterial(THREE));
  const seabedMesh = new THREE.Mesh(trackGeo(terrainGeo), seabedMat);
  seabedMesh.receiveShadow = true;
  realmGroup.add(seabedMesh);

  // Outer sweeping 144x144 caustics seabed mesh (1,520m x 1,520m), tucked -0.12m beneath r < 170m
  const outerTerrainGeo = new THREE.PlaneGeometry(1520, 1520, 144, 144);
  outerTerrainGeo.rotateX(-Math.PI * 0.5);
  const otPos = outerTerrainGeo.attributes.position;
  for (let i = 0; i < otPos.count; i++) {
    const lx = otPos.getX(i);
    const lz = otPos.getZ(i);
    const r = Math.hypot(lx, lz);
    const innerTuck = (1.0 - smoothstep(164.0, 172.0, r)) * 0.12;
    otPos.setY(i, localSeabedY(lx, lz) - innerTuck);
  }
  otPos.needsUpdate = true;
  outerTerrainGeo.computeVertexNormals();
  sanitizeGeometry(THREE, outerTerrainGeo);
  const outerSeabedMesh = new THREE.Mesh(trackGeo(outerTerrainGeo), seabedMat);
  outerSeabedMesh.receiveShadow = true;
  realmGroup.add(outerSeabedMesh);

  // --- 3B. Realistic Shimmering Ocean Surface Overhead (y = +105 local -> 225m world, radius = 1,400m) ---
  const surfPlane = new THREE.PlaneGeometry(2800, 2800, 48, 48);
  surfPlane.rotateX(Math.PI * 0.5);
  sanitizeGeometry(THREE, surfPlane);
  const surfaceMat = trackMat(createOceanSurfaceCeilingMaterial(THREE));
  const surfaceMesh = new THREE.Mesh(trackGeo(surfPlane), surfaceMat);
  surfaceMesh.position.set(0, 105.0, 0);
  surfaceMesh.frustumCulled = false;
  realmGroup.add(surfaceMesh);

  // --- 3C. Deep Underwater Abyssal Sky Dome (radius = 1,460m, BackSide) ---
  const domeGeo = trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(1460, 36, 22)));
  const domeMat = trackMat(createAbyssalDomeMaterial(THREE));
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.position.set(0, 18, 0);
  domeMesh.frustumCulled = false;
  realmGroup.add(domeMesh);

  // --- 3D. 48 Towering Volumetric Underwater Sunlight God-Rays reaching y = 105m (1 Merged Draw Call!) ---
  const godRaySpec = [
    // 5 hero shafts illuminating Sunken Atlantis Rotunda & Heart-of-the-Ocean Pearl
    [0, -32, 5.2, 11.8, 1.05],
    [-9, -26, 3.8, 8.8, 0.85],
    [10, -35, 4.0, 9.2, 0.88],
    [-4, -44, 3.6, 8.2, 0.80],
    [6, -20, 3.4, 7.8, 0.78],
    // 5 sunlit avenue shafts right in front of spawn
    [-3, 18, 4.0, 9.2, 0.92],
    [7, 10, 3.6, 8.4, 0.86],
    [-11, 2, 3.5, 8.0, 0.82],
    [4, -8, 4.2, 9.6, 0.94],
    [0, 32, 3.4, 7.6, 0.72],
    // 12 inner reef canyon & arch framing shafts
    [-36, -18, 4.4, 10.0, 0.84],
    [-54, -10, 4.0, 9.2, 0.78],
    [-42, 14, 3.8, 8.6, 0.76],
    [-26, -54, 4.2, 9.6, 0.80],
    [36, -14, 4.6, 10.2, 0.86],
    [56, -8, 4.0, 9.2, 0.78],
    [42, 16, 3.7, 8.4, 0.74],
    [28, -56, 4.2, 9.6, 0.80],
    [0, -78, 5.4, 12.2, 0.90],
    [-22, 36, 3.6, 8.2, 0.70],
    [24, 34, 3.6, 8.2, 0.70],
    [0, 48, 3.8, 8.6, 0.76],
    // 4 shafts illuminating Ruined Atlantean Sea-Aqueduct Arches (-210, -180)
    [-210, -180, 6.4, 14.8, 0.96],
    [-242, -158, 5.4, 12.4, 0.84],
    [-176, -202, 5.6, 12.8, 0.86],
    [-195, -142, 5.0, 11.4, 0.78],
    // 4 shafts illuminating Sunken Amphitheater Marble Colonnade (+240, -240)
    [240, -240, 7.2, 16.5, 1.02],
    [214, -220, 5.2, 12.0, 0.84],
    [264, -258, 5.4, 12.4, 0.84],
    [232, -276, 5.0, 11.6, 0.80],
    // 3 dramatic shafts illuminating Giant Sunken Shipwreck Galleon (-260, +160)
    [-260, 160, 6.8, 15.6, 0.98],
    [-242, 178, 5.2, 12.2, 0.84],
    [-278, 142, 5.0, 11.8, 0.82],
    // 4 shafts framing the 4 colossal outer Natural Underwater Coral Rock Arches
    [-145, -310, 7.0, 16.2, 0.92],
    [280, 165, 6.8, 15.8, 0.90],
    [-360, -45, 7.0, 16.0, 0.90],
    [15, 330, 7.4, 17.0, 0.94],
    // 11 sweeping outer reef canyon, glowing coral mesa & whale flyway sunbeams
    [155, -110, 6.0, 13.8, 0.82],
    [-140, 88, 5.8, 13.4, 0.82],
    [180, 125, 6.2, 14.2, 0.84],
    [-95, -210, 5.8, 13.4, 0.80],
    [335, 145, 7.2, 16.4, 0.88],
    [-375, -270, 7.4, 16.8, 0.86],
    [115, -445, 7.2, 16.5, 0.86],
    [-145, 425, 6.8, 15.6, 0.84],
    [445, -65, 7.4, 16.8, 0.86],
    [-440, 35, 7.0, 16.0, 0.84],
    [120, 265, 6.4, 14.6, 0.82],
  ];
  const rayParts = [];
  const rayPhases = [];
  const rayWeights = [];
  for (let i = 0; i < godRaySpec.length; i++) {
    const [rx, rz, topR, botR, weight] = godRaySpec[i];
    const h = 114.0;
    const raw = new THREE.CylinderGeometry(topR, botR, h, 10, 1, true);
    const g = raw.toNonIndexed();
    raw.dispose();
    // Tilt diagonally matching overhead Snell's-window sun offset (+X, -Z at top)
    g.rotateZ(-0.20);
    g.rotateX(0.14);
    g.translate(rx + 10.5, 53.0, rz - 7.5);
    sanitizeGeometry(THREE, g);
    const cnt = g.attributes.position.count;
    const ph = i * 0.91 + 0.35;
    for (let k = 0; k < cnt; k++) {
      rayPhases.push(ph);
      rayWeights.push(weight);
    }
    rayParts.push(g);
  }
  const godRayGeo = mergeBufferGeometries(THREE, rayParts);
  godRayGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(rayPhases, 1));
  godRayGeo.setAttribute('aWeight', new THREE.Float32BufferAttribute(rayWeights, 1));
  for (let i = 0; i < rayParts.length; i++) rayParts[i].dispose();
  const godRayMat = trackMat(createGodRaysMaterial(THREE));
  const godRayMesh = new THREE.Mesh(trackGeo(godRayGeo), godRayMat);
  godRayMesh.frustumCulled = false;
  realmGroup.add(godRayMesh);

  // --- 3E. Grand Sunken Marble Atlantis Citadel Ruins + Outer Sea-Aqueduct + Sunken Amphitheater ---
  const templeMarble = [];
  const templeGold = [];
  const templeCrystal = [];
  const tx0 = 0;
  const tz0 = -32;
  const ty0 = localSeabedY(tx0, tz0); // ~1.35m

  // Circular stepped marble Rotunda floor
  templeMarble.push(xform(new THREE.CylinderGeometry(18.6, 19.8, 0.72, 32), tx0, ty0 + 0.05, tz0));
  templeMarble.push(xform(new THREE.CylinderGeometry(16.6, 17.4, 0.45, 32), tx0, ty0 + 0.40, tz0));
  templeGold.push(xform(new THREE.TorusGeometry(15.2, 0.14, 6, 48), tx0, ty0 + 0.64, tz0, Math.PI * 0.5));
  templeGold.push(xform(new THREE.TorusGeometry(6.8, 0.12, 6, 36), tx0, ty0 + 0.64, tz0, Math.PI * 0.5));

  // 12 Fluted sea-worn ivory-teal columns around the Rotunda (r = 14.4m)
  // 8 intact supporting scalloped marble ring dome, 4 dramatically broken/leaning!
  const brokenCols = new Set([1, 4, 7, 10]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const cx = tx0 + Math.cos(a) * 14.4;
    const cz = tz0 + Math.sin(a) * 14.4;
    addCollider(cx, cz, 1.45);

    // Base plinth
    templeMarble.push(xform(new THREE.BoxGeometry(2.5, 1.1, 2.5), cx, ty0 + 1.05, cz, 0, -a));

    if (brokenCols.has(i)) {
      // Dramatically broken column stub + fallen drum on the sand
      const stubH = 4.6 + (i % 3) * 1.9;
      templeMarble.push(xform(new THREE.CylinderGeometry(0.88, 1.08, stubH, 10), cx, ty0 + 1.55 + stubH * 0.5, cz, 0.05, 0, -0.06));
      const fx = tx0 + Math.cos(a) * 18.2;
      const fz = tz0 + Math.sin(a) * 18.2;
      const fy = localSeabedY(fx, fz);
      templeMarble.push(xform(new THREE.CylinderGeometry(0.86, 0.92, 4.4, 10), fx, fy + 0.72, fz, Math.PI * 0.5, a + 0.45, 0));
    } else {
      // Full towering fluted column (13.8m tall)
      templeMarble.push(xform(new THREE.CylinderGeometry(0.84, 1.10, 13.8, 12), cx, ty0 + 8.45, cz));
      templeMarble.push(xform(new THREE.BoxGeometry(2.4, 0.92, 2.4), cx, ty0 + 15.65, cz, 0, -a));
      templeGold.push(xform(new THREE.TorusGeometry(0.98, 0.12, 6, 14), cx, ty0 + 14.9, cz, Math.PI * 0.5));
    }
  }

  // Scalloped Marble Ring Dome Entablature crowning the Rotunda (y = ty0 + 16.4..21.5)
  templeMarble.push(xform(new THREE.TorusGeometry(14.4, 1.18, 10, 36), tx0, ty0 + 16.6, tz0, Math.PI * 0.5));
  templeGold.push(xform(new THREE.TorusGeometry(14.4, 0.24, 6, 36), tx0, ty0 + 17.85, tz0, Math.PI * 0.5));
  // Open-ribbed scalloped Atlantis dome arches curving overhead
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    const rib = new THREE.TorusGeometry(14.2, 0.52, 7, 20, Math.PI);
    xform(rib, tx0, ty0 + 16.6, tz0, 0, a, 0);
    templeMarble.push(rib);
  }
  // Open oculus ring at the top of the dome letting sunlight god-rays pour straight onto the Heart Pearl!
  templeGold.push(xform(new THREE.TorusGeometry(4.2, 0.34, 8, 24), tx0, ty0 + 30.4, tz0, Math.PI * 0.5));

  // Central Ornate Golden-Trident Pedestal Cradle for Heart-of-the-Ocean Pearl
  addCollider(tx0, tz0, 3.3);
  templeMarble.push(xform(new THREE.CylinderGeometry(3.4, 4.2, 1.8, 16), tx0, ty0 + 1.4, tz0));
  templeGold.push(xform(new THREE.CylinderGeometry(2.2, 2.8, 1.4, 12), tx0, ty0 + 2.9, tz0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    templeGold.push(
      xform(
        new THREE.ConeGeometry(0.42, 4.6, 6),
        tx0 + Math.cos(a) * 2.45,
        ty0 + 5.2,
        tz0 + Math.sin(a) * 2.45,
        Math.sin(a) * 0.34,
        0,
        -Math.cos(a) * 0.34
      )
    );
  }

  // Flanking Weathered Sea-Archways & Glowing Aqua Coral Braziers lining the sunlit Atlantis Avenue
  const aveArchZ = [16, -2];
  for (let i = 0; i < aveArchZ.length; i++) {
    const az = aveArchZ[i];
    const ay = localSeabedY(0, az);
    for (let s = -1; s <= 1; s += 2) {
      addCollider(s * 9.5, az, 1.35);
      templeMarble.push(xform(new THREE.CylinderGeometry(0.88, 1.12, 9.6, 10), s * 9.5, ay + 4.6, az));
      templeMarble.push(xform(new THREE.BoxGeometry(2.2, 0.9, 2.2), s * 9.5, ay + 9.6, az));
      templeGold.push(xform(new THREE.TorusGeometry(1.02, 0.12, 6, 14), s * 9.5, ay + 9.0, az, Math.PI * 0.5));
      // Glowing aqua coral brazier beside each archway pillar
      templeMarble.push(xform(new THREE.CylinderGeometry(0.45, 0.68, 2.1, 8), s * 7.2, ay + 1.0, az + 1.8));
      templeGold.push(xform(new THREE.CylinderGeometry(0.75, 0.42, 0.48, 8), s * 7.2, ay + 2.2, az + 1.8));
      templeCrystal.push(xform(new THREE.OctahedronGeometry(0.48, 1), s * 7.2, ay + 2.85, az + 1.8));
    }
    // Weathered curved lintel spanning over the sunlit avenue
    const lintel = new THREE.TorusGeometry(9.5, 0.72, 8, 18, Math.PI);
    xform(lintel, 0, ay + 9.6, az, 0, 0, 0);
    templeMarble.push(lintel);
  }
  // Low carved Atlantis guide-stones along the avenue from spawn (z=+34) toward the temple
  for (let z = 36; z >= 4; z -= 8) {
    for (let s = -1; s <= 1; s += 2) {
      const gx = s * 6.8;
      const gy = localSeabedY(gx, z);
      templeMarble.push(xform(new THREE.BoxGeometry(0.95, 1.45, 0.95), gx, gy + 0.65, z));
      templeCrystal.push(xform(new THREE.OctahedronGeometry(0.30, 0), gx, gy + 1.65, z));
    }
  }

  // --- OUTER WONDER 1: Ruined Atlantean Sea-Aqueduct Arches around (-210, -180) ---
  const aqueCX = -210;
  const aqueCZ = -180;
  const aqueRot = 0.56;
  const aqueCos = Math.cos(aqueRot);
  const aqueSin = Math.sin(aqueRot);
  const aquePierCount = 8;
  const aqueSpacing = 22.0;
  const aqueTopY = localSeabedY(aqueCX, aqueCZ) + 27.0;
  const aqueBrokenSpans = new Set([2, 5]); // 2 dramatic collapsed arch spans!
  for (let i = 0; i < aquePierCount; i++) {
    const localU = (i - (aquePierCount - 1) * 0.5) * aqueSpacing;
    const px = aqueCX + localU * aqueCos;
    const pz = aqueCZ - localU * aqueSin;
    const py = localSeabedY(px, pz);
    const isBrokenPier = i === 3;
    const pierTop = isBrokenPier ? py + 15.5 : aqueTopY;
    const pierH = Math.max(10.0, pierTop - (py - 4.0));
    addCollider(px, pz, 2.7);

    // Massive stepped marble pier base & shaft rooted deeply into seabed
    templeMarble.push(xform(new THREE.BoxGeometry(5.6, 3.6, 6.2), px, py + 0.8, pz, 0, aqueRot, 0));
    templeMarble.push(xform(new THREE.BoxGeometry(4.2, pierH, 4.8), px, (py - 4.0) + pierH * 0.5, pz, 0, aqueRot, 0));
    templeGold.push(xform(new THREE.BoxGeometry(4.7, 0.55, 5.3), px, py + 12.2, pz, 0, aqueRot, 0));
    if (!isBrokenPier) {
      templeMarble.push(xform(new THREE.BoxGeometry(5.0, 1.4, 5.6), px, pierTop, pz, 0, aqueRot, 0));
      templeGold.push(xform(new THREE.BoxGeometry(5.2, 0.42, 5.8), px, pierTop + 0.9, pz, 0, aqueRot, 0));
      if (i % 2 === 0) {
        templeCrystal.push(xform(new THREE.OctahedronGeometry(0.95, 1), px, pierTop + 2.4, pz));
      }
    } else {
      // Fallen stone ruins lying on the sand beside broken pier
      templeMarble.push(xform(new THREE.BoxGeometry(4.2, 3.4, 4.6), px + 6.5, py + 1.4, pz + 5.2, 0.28, aqueRot + 0.5, 0.42));
      templeMarble.push(xform(new THREE.CylinderGeometry(1.4, 1.5, 5.8, 10), px - 5.5, py + 1.1, pz + 7.2, Math.PI * 0.5, aqueRot - 0.3, 0));
    }

    // Double-tier Atlantean stone arches spanning between adjacent piers
    if (i < aquePierCount - 1) {
      const midU = localU + aqueSpacing * 0.5;
      const mx = aqueCX + midU * aqueCos;
      const mz = aqueCZ - midU * aqueSin;
      if (!aqueBrokenSpans.has(i)) {
        // Lower broad semicircular arch
        const lowArch = new THREE.TorusGeometry(aqueSpacing * 0.5 - 1.6, 1.45, 8, 16, Math.PI);
        xform(lowArch, mx, aqueTopY - 12.5, mz, 0, aqueRot, 0);
        templeMarble.push(lowArch);
        // Upper aqueduct channel lintel + twin smaller upper arches
        templeMarble.push(xform(new THREE.BoxGeometry(aqueSpacing, 2.4, 4.4), mx, aqueTopY + 0.5, mz, 0, aqueRot, 0));
        templeGold.push(xform(new THREE.BoxGeometry(aqueSpacing, 0.42, 4.8), mx, aqueTopY + 1.9, mz, 0, aqueRot, 0));
        for (let sub = -1; sub <= 1; sub += 2) {
          const su = midU + sub * (aqueSpacing * 0.23);
          const sx = aqueCX + su * aqueCos;
          const sz = aqueCZ - su * aqueSin;
          const upArch = new THREE.TorusGeometry(aqueSpacing * 0.21, 0.72, 7, 12, Math.PI);
          xform(upArch, sx, aqueTopY - 5.2, sz, 0, aqueRot, 0);
          templeMarble.push(upArch);
        }
      } else {
        // Dramatically snapped cantilevered arch stubs + fallen rubble blocks below
        const mby = localSeabedY(mx, mz);
        templeMarble.push(xform(new THREE.BoxGeometry(5.2, 2.2, 4.2), mx + 2.2, mby + 0.9, mz - 3.4, 0.16, aqueRot + 0.7, -0.22));
        templeMarble.push(xform(new THREE.BoxGeometry(3.8, 2.0, 3.6), mx - 3.6, mby + 0.8, mz + 2.8, -0.18, aqueRot - 0.5, 0.30));
      }
    }
  }

  // --- OUTER WONDER 2: Sunken Amphitheater Marble Colonnade at (+240, -240) ---
  const amphiCX = 240;
  const amphiCZ = -240;
  const amphiY = localSeabedY(amphiCX, amphiCZ); // ~3.8m
  const amphiColCount = 16;

  // Central raised circular marble orchestra stage & gilded sunburst inlay
  templeMarble.push(xform(new THREE.CylinderGeometry(10.8, 11.8, 0.95, 28), amphiCX, amphiY + 0.15, amphiCZ));
  templeGold.push(xform(new THREE.TorusGeometry(9.6, 0.18, 6, 36), amphiCX, amphiY + 0.68, amphiCZ, Math.PI * 0.5));
  templeGold.push(xform(new THREE.TorusGeometry(4.4, 0.16, 6, 28), amphiCX, amphiY + 0.68, amphiCZ, Math.PI * 0.5));
  // Central glowing aquamarine trident crystal altar
  addCollider(amphiCX, amphiCZ, 2.5);
  templeMarble.push(xform(new THREE.CylinderGeometry(1.9, 2.5, 2.4, 12), amphiCX, amphiY + 1.7, amphiCZ));
  templeGold.push(xform(new THREE.TorusGeometry(2.15, 0.18, 8, 20), amphiCX, amphiY + 3.0, amphiCZ, Math.PI * 0.5));
  templeCrystal.push(xform(new THREE.OctahedronGeometry(1.75, 1), amphiCX, amphiY + 5.2, amphiCZ));

  // 4 Sweeping Stepped Semicircular Marble Seating Tiers (3/4 arc open toward southwest at ang ~ 2.356 rad)
  for (let tier = 0; tier < 4; tier++) {
    const tRad = 22.0 + tier * 3.6;
    const tH = 0.85 + tier * 0.82;
    const segN = 18;
    for (let s = 0; s < segN; s++) {
      const a = (s / segN) * Math.PI * 2;
      const dAng = Math.abs(Math.atan2(Math.sin(a - 2.356), Math.cos(a - 2.356)));
      if (dAng < 0.62) continue; // Wide grand entrance portal facing central Atlantis!
      const sx = amphiCX + Math.cos(a) * tRad;
      const sz = amphiCZ + Math.sin(a) * tRad;
      const arcLen = (Math.PI * 2 * tRad) / segN + 0.5;
      templeMarble.push(xform(new THREE.BoxGeometry(3.5, tH + 1.4, arcLen), sx, amphiY + tH * 0.5 - 0.5, sz, 0, -a, 0));
    }
  }

  // 16 Towering Perimeter Fluted Colonnade Columns (r = 35.5m) with curved gilded entablature!
  const amphiBroken = new Set([2, 5, 9, 13]);
  for (let i = 0; i < amphiColCount; i++) {
    const a = (i / amphiColCount) * Math.PI * 2;
    const dAng = Math.abs(Math.atan2(Math.sin(a - 2.356), Math.cos(a - 2.356)));
    if (dAng < 0.58) continue;
    const cx = amphiCX + Math.cos(a) * 35.5;
    const cz = amphiCZ + Math.sin(a) * 35.5;
    addCollider(cx, cz, 1.55);
    const colBaseY = amphiY + 3.2;
    templeMarble.push(xform(new THREE.BoxGeometry(2.8, 1.4, 2.8), cx, colBaseY + 0.5, cz, 0, -a, 0));

    if (amphiBroken.has(i)) {
      const stubH = 5.2 + (i % 3) * 2.2;
      templeMarble.push(xform(new THREE.CylinderGeometry(0.95, 1.15, stubH, 10), cx, colBaseY + 1.2 + stubH * 0.5, cz, 0.04, 0, -0.05));
      const fx = amphiCX + Math.cos(a) * 30.8;
      const fz = amphiCZ + Math.sin(a) * 30.8;
      templeMarble.push(xform(new THREE.CylinderGeometry(0.92, 0.96, 5.2, 10), fx, amphiY + 2.6, fz, Math.PI * 0.5, a + 0.4, 0));
    } else {
      templeMarble.push(xform(new THREE.CylinderGeometry(0.92, 1.18, 15.2, 12), cx, colBaseY + 8.8, cz));
      templeMarble.push(xform(new THREE.BoxGeometry(2.8, 1.1, 2.8), cx, colBaseY + 16.6, cz, 0, -a, 0));
      templeGold.push(xform(new THREE.TorusGeometry(1.08, 0.14, 6, 14), cx, colBaseY + 15.8, cz, Math.PI * 0.5));
      // Overhead entablature beam segment linking toward next intact column
      const nextA = ((i + 1) / amphiColCount) * Math.PI * 2;
      const nextDAng = Math.abs(Math.atan2(Math.sin(nextA - 2.356), Math.cos(nextA - 2.356)));
      if (!amphiBroken.has((i + 1) % amphiColCount) && nextDAng >= 0.58) {
        const midA = a + Math.PI / amphiColCount;
        const bx = amphiCX + Math.cos(midA) * 35.5;
        const bz = amphiCZ + Math.sin(midA) * 35.5;
        const spanLen = 2 * 35.5 * Math.sin(Math.PI / amphiColCount) + 1.6;
        templeMarble.push(xform(new THREE.BoxGeometry(2.4, 1.7, spanLen), bx, colBaseY + 17.8, bz, 0, -midA, 0));
        templeGold.push(xform(new THREE.BoxGeometry(2.6, 0.35, spanLen), bx, colBaseY + 18.85, bz, 0, -midA, 0));
      }
      if (i % 3 === 0) {
        templeCrystal.push(xform(new THREE.OctahedronGeometry(0.75, 1), cx, colBaseY + 19.8, cz));
      }
    }
  }

  const templeMarbleMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, templeMarble)), marbleMat);
  templeMarbleMesh.castShadow = true;
  templeMarbleMesh.receiveShadow = true;
  realmGroup.add(templeMarbleMesh);

  const templeGoldMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, templeGold)), goldMat);
  realmGroup.add(templeGoldMesh);

  const templeCrystalMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, templeCrystal)), crystalMat);
  realmGroup.add(templeCrystalMesh);

  // Giant Levitating Heart-of-the-Ocean Aquamarine Pearl + Orbiting Golden Rune Ring
  const heartPearlMat = trackMat(createHeartPearlMaterial(THREE));
  const heartPearlGeo = trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(2.65, 24, 18)));
  const heartPearlMesh = new THREE.Mesh(heartPearlGeo, heartPearlMat);
  heartPearlMesh.position.set(tx0, ty0 + 7.2, tz0);
  realmGroup.add(heartPearlMesh);

  const heartRingGeo = trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(3.85, 0.16, 8, 36)));
  const heartRingMesh = new THREE.Mesh(heartRingGeo, goldMat);
  heartRingMesh.position.set(tx0, ty0 + 7.2, tz0);
  realmGroup.add(heartRingMesh);

  // --- OUTER WONDER 3: Giant Sunken Shipwreck Wooden Galleon at (-260, +160) ---
  const shipCX = -260;
  const shipCZ = 160;
  const shipY = localSeabedY(shipCX, shipCZ);
  const shipYaw = 0.72;
  const shipGroup = new THREE.Group();
  shipGroup.name = 'SunkenGalleonShipwreck';
  shipGroup.position.set(shipCX, shipY - 1.2, shipCZ);
  shipGroup.rotation.set(0.14, shipYaw, -0.36); // Dramatic tilted shipwreck hull!

  const shipParts = buildShipwreckGalleonParts(THREE);
  const shipWoodMesh = new THREE.Mesh(trackGeo(shipParts.woodGeo), shipWoodMat);
  shipWoodMesh.castShadow = true;
  shipWoodMesh.receiveShadow = true;
  shipGroup.add(shipWoodMesh);

  const shipSailMesh = new THREE.Mesh(trackGeo(shipParts.sailGeo), shipSailMat);
  shipGroup.add(shipSailMesh);

  const shipCoralMesh = new THREE.Mesh(trackGeo(shipParts.coralGeo), coralWarmMat);
  shipGroup.add(shipCoralMesh);

  const shipCrystalMesh = new THREE.Mesh(trackGeo(shipParts.crystalGeo), crystalMat);
  shipGroup.add(shipCrystalMesh);
  realmGroup.add(shipGroup);

  // Register 5 overlapping circular colliders along the tilted 44m galleon hull spine
  const shipSinY = Math.sin(shipYaw);
  const shipCosY = Math.cos(shipYaw);
  const shipHullSpines = [-17, -8.5, 0, 8.5, 17];
  for (let i = 0; i < shipHullSpines.length; i++) {
    const d = shipHullSpines[i];
    const colRad = Math.abs(d) > 14 ? 5.6 : 6.8;
    addCollider(shipCX + shipSinY * d, shipCZ + shipCosY * d, colRad);
  }

  // --- 3F. 7 Monumental Natural Underwater Coral Rock Arches (1 Merged Mesh!) ---
  const archSpecs = [
    // 3 iconic inner canyon arches
    { x: 0, z: -82, rotY: 0, span: 40, h: 25, thick: 4.2, seed: 101 },
    { x: -56, z: -12, rotY: 1.18, span: 34, h: 21, thick: 3.6, seed: 202 },
    { x: 56, z: -10, rotY: -1.14, span: 34, h: 22, thick: 3.7, seed: 303 },
    // 4 colossal outer canyon gateway arches spanning the vast 1,300m ocean
    { x: -145, z: -310, rotY: 0.45, span: 64, h: 38, thick: 6.2, seed: 404 },
    { x: 280, z: 165, rotY: -0.72, span: 58, h: 34, thick: 5.8, seed: 505 },
    { x: -360, z: -45, rotY: 1.38, span: 62, h: 36, thick: 6.0, seed: 606 },
    { x: 15, z: 330, rotY: 0.15, span: 68, h: 40, thick: 6.5, seed: 707 },
  ];
  const archParts = [];
  for (let i = 0; i < archSpecs.length; i++) {
    const a = archSpecs[i];
    const g = buildNaturalCoralArchGeo(THREE, a.span, a.h, a.thick, a.seed);
    const baseY = localSeabedY(a.x, a.z);
    xform(g, a.x, baseY, a.z, 0, a.rotY, 0);
    archParts.push(g);
    // Register solid colliders for both arch footings
    const cosR = Math.cos(a.rotY);
    const sinR = Math.sin(a.rotY);
    const halfS = a.span * 0.5;
    addCollider(a.x - cosR * halfS, a.z + sinR * halfS, a.thick * 1.35);
    addCollider(a.x + cosR * halfS, a.z - sinR * halfS, a.thick * 1.35);
  }
  const coralArchesMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, archParts)), reefRockMat);
  coralArchesMesh.receiveShadow = true;
  realmGroup.add(coralArchesMesh);

  // --- 3G. 650 Vibrant Multi-Species Instanced Corals (4 InstancedMesh Batches!) ---
  const coralRng = makeRng(9123);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  function pickCoralSpot(innerBias = false) {
    const minR = innerBias ? 14 : 132;
    const maxR = innerBias ? 132 : 595;
    for (let tries = 0; tries < 28; tries++) {
      const a = coralRng() * Math.PI * 2;
      const u = coralRng();
      const r = innerBias ? minR + u * (maxR - minR) : minR + Math.sqrt(u) * (maxR - minR);
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      // Keep central sunlit avenue, Rotunda floor, Return Portal, Amphitheater arena & Shipwreck hull clear
      if (Math.abs(lx) < 8.5 && lz > -12 && lz < 58) continue;
      if (Math.hypot(lx, lz + 32) < 19.5) continue;
      if (Math.hypot(lx, lz - 48) < 12.5) continue;
      if (Math.hypot(lx - 240, lz + 240) < 36.5) continue;
      if (Math.hypot(lx + 260, lz - 160) < 26.0) continue;
      return { lx, lz, ly: localSeabedY(lx, lz) };
    }
    return { lx: 24, lz: -8, ly: localSeabedY(24, -8) };
  }

  // Batch 1: 220 Staghorn Branching Corals (coral-pink, sunset-orange, peach-gold)
  const stagCount = 220;
  const stagGeo = trackGeo(buildCoralStaghornGeo(THREE));
  const stagMat = makeSurfaceMat(0xffffff, { emissive: 0x351212, emissiveIntensity: 0.25 });
  const stagInst = new THREE.InstancedMesh(stagGeo, stagMat, stagCount);
  stagInst.frustumCulled = false;
  const stagPalette = [0xff6b5c, 0xff8c42, 0xff5a8a, 0xffa852, 0xf86272];
  for (let i = 0; i < stagCount; i++) {
    const isInner = i < 55;
    const pt = pickCoralSpot(isInner);
    const sc = isInner ? 1.15 + coralRng() * 2.15 : 1.55 + coralRng() * 3.45;
    dummy.position.set(pt.lx, pt.ly - 0.14, pt.lz);
    dummy.rotation.set((coralRng() - 0.5) * 0.25, coralRng() * Math.PI * 2, (coralRng() - 0.5) * 0.25);
    dummy.scale.set(sc, sc * (0.9 + coralRng() * 0.45), sc);
    dummy.updateMatrix();
    stagInst.setMatrixAt(i, dummy.matrix);
    stagInst.setColorAt(i, tmpColor.setHex(stagPalette[i % stagPalette.length]));
  }
  stagInst.instanceMatrix.needsUpdate = true;
  if (stagInst.instanceColor) stagInst.instanceColor.needsUpdate = true;
  realmGroup.add(stagInst);

  // Batch 2: 165 Brain / Dome Corals (turquoise, violet, sea-emerald, magenta)
  const brainCount = 165;
  const brainGeo = trackGeo(buildCoralBrainGeo(THREE));
  const brainMat = makeSurfaceMat(0xffffff, { emissive: 0x162844, emissiveIntensity: 0.28 });
  const brainInst = new THREE.InstancedMesh(brainGeo, brainMat, brainCount);
  brainInst.frustumCulled = false;
  const brainPalette = [0x2ce8d8, 0xb862ff, 0x38d8ff, 0xee5cd8, 0x52f2b4];
  let monolithColliders = 0;
  for (let i = 0; i < brainCount; i++) {
    const isInner = i < 40;
    const pt = pickCoralSpot(isInner);
    const sc = isInner ? 1.05 + coralRng() * 2.25 : 1.45 + coralRng() * 3.65;
    dummy.position.set(pt.lx, pt.ly - 0.16, pt.lz);
    dummy.rotation.set((coralRng() - 0.5) * 0.22, coralRng() * Math.PI * 2, (coralRng() - 0.5) * 0.22);
    dummy.scale.set(sc, sc * (0.75 + coralRng() * 0.4), sc);
    dummy.updateMatrix();
    brainInst.setMatrixAt(i, dummy.matrix);
    brainInst.setColorAt(i, tmpColor.setHex(brainPalette[i % brainPalette.length]));
    if ((isInner && sc > 2.65) || (!isInner && sc > 4.25 && monolithColliders < 24)) {
      addCollider(pt.lx, pt.lz, sc * 0.72);
      monolithColliders++;
    }
  }
  brainInst.instanceMatrix.needsUpdate = true;
  if (brainInst.instanceColor) brainInst.instanceColor.needsUpdate = true;
  realmGroup.add(brainInst);

  // Batch 3: 165 Sea-Fans & Luminous Anemones (magenta, electric cyan, coral-amber)
  const fanCount = 165;
  const fanGeo = trackGeo(buildSeaFanGeo(THREE));
  const fanMat = makeSurfaceMat(0xffffff, { emissive: 0x241638, emissiveIntensity: 0.32 });
  const fanInst = new THREE.InstancedMesh(fanGeo, fanMat, fanCount);
  fanInst.frustumCulled = false;
  const fanPalette = [0xff4cc8, 0x2cf2ff, 0xff7b48, 0xc86aff, 0x62ffcf];
  for (let i = 0; i < fanCount; i++) {
    const isInner = i < 40;
    const pt = pickCoralSpot(isInner);
    const sc = isInner ? 1.15 + coralRng() * 1.95 : 1.45 + coralRng() * 2.85;
    dummy.position.set(pt.lx, pt.ly - 0.10, pt.lz);
    dummy.rotation.set((coralRng() - 0.5) * 0.2, coralRng() * Math.PI * 2, (coralRng() - 0.5) * 0.2);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    fanInst.setMatrixAt(i, dummy.matrix);
    fanInst.setColorAt(i, tmpColor.setHex(fanPalette[i % fanPalette.length]));
  }
  fanInst.instanceMatrix.needsUpdate = true;
  if (fanInst.instanceColor) fanInst.instanceColor.needsUpdate = true;
  realmGroup.add(fanInst);

  // Batch 4: 100 Giant Clams with Glowing Aquamarine Pearls (total corals = 220+165+165+100 = 650!)
  const clamCount = 100;
  const clamGeo = trackGeo(buildGiantClamShellGeo(THREE));
  const clamShellMat = makeSurfaceMat(0xb6c8e8, { emissive: 0x162442, emissiveIntensity: 0.22 });
  const clamShellInst = new THREE.InstancedMesh(clamGeo, clamShellMat, clamCount);
  clamShellInst.frustumCulled = false;
  const clamPearlGeo = trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(0.32, 10, 8)));
  const clamPearlMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x98ffff }));
  const clamPearlInst = new THREE.InstancedMesh(clamPearlGeo, clamPearlMat, clamCount);
  clamPearlInst.frustumCulled = false;
  for (let i = 0; i < clamCount; i++) {
    const isInner = i < 25;
    const pt = pickCoralSpot(isInner);
    const sc = isInner ? 1.05 + coralRng() * 0.95 : 1.25 + coralRng() * 1.45;
    const ry = coralRng() * Math.PI * 2;
    dummy.position.set(pt.lx, pt.ly - 0.05, pt.lz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    clamShellInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pt.lx, pt.ly + 0.44 * sc, pt.lz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    clamPearlInst.setMatrixAt(i, dummy.matrix);
  }
  clamShellInst.instanceMatrix.needsUpdate = true;
  clamPearlInst.instanceMatrix.needsUpdate = true;
  realmGroup.add(clamShellInst);
  realmGroup.add(clamPearlInst);

  // --- 3H. 550 Swaying Giant Emerald Kelp Strands (10..30m tall canopies via 1 InstancedMesh!) ---
  const kelpCount = 550;
  const kelpGeo = trackGeo(buildKelpStrandGeo(THREE));
  const kelpMat = trackMat(createKelpShaderMaterial(THREE));
  const kelpInst = new THREE.InstancedMesh(kelpGeo, kelpMat, kelpCount);
  kelpInst.frustumCulled = false;
  const kelpRng = makeRng(3347);
  const kelpPalette = [0x149868, 0x1cb276, 0x0f8262, 0x26c484, 0x18a67c];
  for (let i = 0; i < kelpCount; i++) {
    const isInner = i < 140;
    let lx = 0;
    let lz = 0;
    for (let tries = 0; tries < 24; tries++) {
      const a = kelpRng() * Math.PI * 2;
      const rad = isInner ? 16 + kelpRng() * 116 : 132 + Math.sqrt(kelpRng()) * 465;
      lx = Math.cos(a) * rad;
      lz = Math.sin(a) * rad;
      if (Math.abs(lx) < 11.5 && lz > -18 && lz < 58) continue;
      if (Math.hypot(lx, lz + 32) < 21.5) continue;
      if (Math.hypot(lx, lz - 48) < 14.0) continue;
      if (Math.hypot(lx - 240, lz + 240) < 38.0) continue;
      if (Math.hypot(lx + 260, lz - 160) < 28.0) continue;
      break;
    }
    const ly = localSeabedY(lx, lz);
    const hScale = (10.0 + kelpRng() * 20.0) / 12.0; // 10..30m tall underwater forest canopies!
    const wScale = 0.95 + kelpRng() * 0.95;
    dummy.position.set(lx, ly - 0.45, lz);
    dummy.rotation.set(0, kelpRng() * Math.PI * 2, 0);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    kelpInst.setMatrixAt(i, dummy.matrix);
    kelpInst.setColorAt(i, tmpColor.setHex(kelpPalette[i % kelpPalette.length]));
  }
  kelpInst.instanceMatrix.needsUpdate = true;
  if (kelpInst.instanceColor) kelpInst.instanceColor.needsUpdate = true;
  realmGroup.add(kelpInst);

  // --- 3I. 480 Swimming Tropical Reef Fish (8 Cohesive 3D Schools via 1 InstancedMesh!) ---
  const fishCount = 480;
  const fishGeo = trackGeo(buildTropicalFishGeo(THREE));
  const fishMat = makeSurfaceMat(0xffffff, { emissive: 0x1c3a4c, emissiveIntensity: 0.38 });
  const fishInst = new THREE.InstancedMesh(fishGeo, fishMat, fishCount);
  fishInst.frustumCulled = false;
  const fishRng = makeRng(5521);
  const fishSchools = [
    // 3 iconic inner Atlantis reef schools
    { cx: 0, cy: 10.5, cz: -26, rx: 24, rz: 19, speed: 0.34, fig8: true, colors: [0xffd838, 0x30f0ff, 0xffe872] },
    { cx: -32, cy: 9.2, cz: 4, rx: 19, rz: 22, speed: 0.38, fig8: false, colors: [0xff7838, 0xffa248, 0xff5a6e] },
    { cx: 32, cy: 10.0, cz: -4, rx: 20, rz: 20, speed: 0.36, fig8: true, colors: [0x28f2ff, 0x7effdf, 0xa878ff] },
    // 5 outer reef canyon & ruin schools
    { cx: -205, cy: 16.5, cz: -175, rx: 38, rz: 28, speed: 0.28, fig8: true, colors: [0xffe454, 0x24f0ff, 0x80ffe2] },
    { cx: 238, cy: 15.0, cz: -236, rx: 34, rz: 30, speed: 0.30, fig8: false, colors: [0xff5ec8, 0xb872ff, 0x48f2ff] },
    { cx: -255, cy: 13.5, cz: 160, rx: 34, rz: 26, speed: 0.32, fig8: true, colors: [0xff8c42, 0x36e8ff, 0xffda68] },
    { cx: 18, cy: 18.5, cz: 322, rx: 42, rz: 30, speed: 0.26, fig8: false, colors: [0x38ffcf, 0x26d8ff, 0xa2ffec] },
    { cx: 310, cy: 26.0, cz: 135, rx: 40, rz: 34, speed: 0.29, fig8: true, colors: [0xff6b72, 0xffb24c, 0x62f4ff] },
  ];
  const fishPerSchool = Math.floor(fishCount / fishSchools.length); // 60 per school
  const fishData = [];
  for (let i = 0; i < fishCount; i++) {
    const sIdx = Math.min(fishSchools.length - 1, Math.floor(i / fishPerSchool));
    const sc = fishSchools[sIdx];
    const fd = {
      school: sIdx,
      phase: (i % fishPerSchool) * 0.11 + fishRng() * 0.45,
      offX: (fishRng() - 0.5) * 7.5,
      offY: (fishRng() - 0.5) * 4.8,
      offZ: (fishRng() - 0.5) * 7.5,
      scale: 0.85 + fishRng() * 0.92,
      wiggleFreq: 6.5 + fishRng() * 3.5,
    };
    fishData.push(fd);
    fishInst.setColorAt(i, tmpColor.setHex(sc.colors[i % sc.colors.length]));
  }
  if (fishInst.instanceColor) fishInst.instanceColor.needsUpdate = true;
  realmGroup.add(fishInst);

  // --- 3J. 42 Pulsing Translucent Bioluminescent Jellyfish (2 InstancedMeshes: Bells + Tentacles) ---
  const jellyCount = 42;
  const jellyBellGeo = trackGeo(buildJellyfishBellGeo(THREE));
  const jellyBellMat = trackMat(createJellyfishBellMaterial(THREE));
  const jellyBellInst = new THREE.InstancedMesh(jellyBellGeo, jellyBellMat, jellyCount);
  jellyBellInst.frustumCulled = false;

  const jellyTentGeo = trackGeo(buildJellyfishTentaclesGeo(THREE));
  const jellyTentMat = trackMat(createJellyfishTentacleMaterial(THREE));
  const jellyTentInst = new THREE.InstancedMesh(jellyTentGeo, jellyTentMat, jellyCount);
  jellyTentInst.frustumCulled = false;

  const jellyRng = makeRng(6619);
  const jellyData = [];
  const jellyColors = [0xff5ce8, 0x30f5ff, 0xc862ff, 0x4effdf];
  for (let i = 0; i < jellyCount; i++) {
    const isInner = i < 14;
    const a = (i / (isInner ? 14 : 28)) * Math.PI * 2 + (isInner ? 0.35 : 0.72);
    const rad = isInner
      ? (i < 4 ? 16 + i * 5 : 28 + jellyRng() * 58)
      : 118 + jellyRng() * 425;
    const bx = Math.cos(a) * rad;
    const bz = Math.sin(a) * rad + (isInner ? -12.0 : 0.0);
    const baseY = Math.max(0, localSeabedY(bx, bz));
    const jd = {
      bx,
      by: isInner ? 11.5 + jellyRng() * 24.0 : baseY + 14.0 + jellyRng() * 44.0,
      bz,
      phase: jellyRng() * Math.PI * 2,
      speed: 1.05 + jellyRng() * 0.60,
      scale: isInner ? 0.85 + jellyRng() * 0.72 : 1.05 + jellyRng() * 1.15,
      driftR: 2.0 + jellyRng() * 3.5,
    };
    jellyData.push(jd);
    const colHex = jellyColors[i % jellyColors.length];
    jellyBellInst.setColorAt(i, tmpColor.setHex(colHex));
    jellyTentInst.setColorAt(i, tmpColor.setHex(colHex));
  }
  if (jellyBellInst.instanceColor) jellyBellInst.instanceColor.needsUpdate = true;
  if (jellyTentInst.instanceColor) jellyTentInst.instanceColor.needsUpdate = true;
  realmGroup.add(jellyBellInst);
  realmGroup.add(jellyTentInst);

  // --- 3K. 16 Graceful Gliding Giant Manta Rays Soaring Through Sunbeams ---
  const mantaCount = 16;
  const mantaGeo = trackGeo(buildMantaRayGeo(THREE));
  const mantaMat = trackMat(createMantaRayMaterial(THREE));
  const mantaInst = new THREE.InstancedMesh(mantaGeo, mantaMat, mantaCount);
  mantaInst.frustumCulled = false;
  const mantaOrbits = [
    // 5 iconic inner gliding manta rays
    { cx: 0, cy: 22, cz: -18, rx: 38, rz: 32, speed: 0.14, phase: 0.2, scale: 1.25 },
    { cx: -14, cy: 27, cz: -12, rx: 46, rz: 36, speed: -0.12, phase: 1.8, scale: 1.12 },
    { cx: 18, cy: 32, cz: -28, rx: 52, rz: 40, speed: 0.11, phase: 3.4, scale: 1.32 },
    { cx: 4, cy: 19, cz: 6, rx: 32, rz: 28, speed: -0.15, phase: 4.9, scale: 1.02 },
    { cx: -8, cy: 36, cz: -42, rx: 58, rz: 44, speed: 0.10, phase: 0.9, scale: 1.28 },
    // 11 wide-soaring outer reef & ruin manta rays
    { cx: -205, cy: 34, cz: -175, rx: 86, rz: 68, speed: 0.085, phase: 0.5, scale: 1.45 },
    { cx: 235, cy: 32, cz: -235, rx: 82, rz: 70, speed: -0.09, phase: 2.1, scale: 1.38 },
    { cx: -255, cy: 30, cz: 160, rx: 78, rz: 64, speed: 0.095, phase: 3.7, scale: 1.32 },
    { cx: 15, cy: 38, cz: 310, rx: 95, rz: 74, speed: -0.08, phase: 5.2, scale: 1.48 },
    { cx: 290, cy: 48, cz: 145, rx: 108, rz: 82, speed: 0.075, phase: 1.1, scale: 1.52 },
    { cx: -345, cy: 42, cz: -45, rx: 96, rz: 78, speed: -0.082, phase: 2.9, scale: 1.42 },
    { cx: 110, cy: 52, cz: -395, rx: 115, rz: 88, speed: 0.072, phase: 4.4, scale: 1.55 },
    { cx: -135, cy: 44, cz: 380, rx: 102, rz: 80, speed: -0.078, phase: 0.3, scale: 1.36 },
    { cx: 380, cy: 56, cz: -55, rx: 112, rz: 92, speed: 0.070, phase: 1.9, scale: 1.50 },
    { cx: -350, cy: 50, cz: -260, rx: 105, rz: 85, speed: -0.076, phase: 3.3, scale: 1.44 },
    { cx: 0, cy: 46, cz: -120, rx: 145, rz: 120, speed: 0.068, phase: 5.6, scale: 1.60 },
  ];
  realmGroup.add(mantaInst);

  // --- 3K2. 3 Colossal Majestic Bioluminescent Blue Whales (38m long, gliding overhead y = 45..78m!) ---
  const whaleCount = 3;
  const whaleGeo = trackGeo(buildBlueWhaleGeo(THREE));
  const whaleMat = trackMat(createBlueWhaleMaterial(THREE));
  const whaleInst = new THREE.InstancedMesh(whaleGeo, whaleMat, whaleCount);
  whaleInst.frustumCulled = false;
  const whaleOrbits = [
    { cx: 0, cy: 52, cz: -40, rx: 215, rz: 185, speed: 0.042, phase: 0.45, scale: 1.0, bobAmp: 4.5 },
    { cx: 115, cy: 64, cz: 55, rx: 275, rz: 235, speed: -0.036, phase: 2.55, scale: 1.05, bobAmp: 5.2 },
    { cx: -105, cy: 73, cz: -75, rx: 305, rz: 255, speed: 0.032, phase: 4.65, scale: 0.96, bobAmp: 4.8 },
  ];
  realmGroup.add(whaleInst);

  // --- 3L. 2,000 Rising Translucent Air Bubbles & Bioluminescent Marine Snow (Dynamically Wrapped!) ---
  const bubbleCount = 2000;
  const bubbleWrapSpan = 280.0;
  const bubbleHeightSpan = 98.0;
  const bubRng = makeRng(8841);
  const bubPos = new Float32Array(bubbleCount * 3);
  const bubSpd = new Float32Array(bubbleCount);
  const bubPha = new Float32Array(bubbleCount);
  const bubScl = new Float32Array(bubbleCount);
  const bubTin = new Float32Array(bubbleCount * 3);
  for (let i = 0; i < bubbleCount; i++) {
    bubPos[i * 3] = (bubRng() - 0.5) * bubbleWrapSpan;
    bubPos[i * 3 + 1] = bubRng() * bubbleHeightSpan;
    bubPos[i * 3 + 2] = (bubRng() - 0.5) * bubbleWrapSpan;
    const isPlankton = i % 3 === 0;
    bubSpd[i] = isPlankton ? 0.45 + bubRng() * 0.72 : 1.5 + bubRng() * 2.9;
    bubPha[i] = bubRng() * Math.PI * 2;
    bubScl[i] = isPlankton ? 0.48 + bubRng() * 0.68 : 0.65 + bubRng() * 1.18;
    if (isPlankton) {
      bubTin[i * 3] = 0.35 + bubRng() * 0.25;
      bubTin[i * 3 + 1] = 0.96;
      bubTin[i * 3 + 2] = 0.85 + bubRng() * 0.15;
    } else {
      bubTin[i * 3] = 0.78 + bubRng() * 0.22;
      bubTin[i * 3 + 1] = 0.96 + bubRng() * 0.04;
      bubTin[i * 3 + 2] = 1.0;
    }
  }
  const realmBubGeo = new THREE.BufferGeometry();
  realmBubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
  realmBubGeo.setAttribute('aSpeed', new THREE.BufferAttribute(bubSpd, 1));
  realmBubGeo.setAttribute('aPhase', new THREE.BufferAttribute(bubPha, 1));
  realmBubGeo.setAttribute('aScale', new THREE.BufferAttribute(bubScl, 1));
  realmBubGeo.setAttribute('aTint', new THREE.BufferAttribute(bubTin, 3));
  realmBubGeo.computeBoundingSphere();
  trackGeo(realmBubGeo);
  const realmBubMat = trackMat(
    createRisingBubblesMaterial(THREE, bubbleTex, bubbleHeightSpan, 11.5, 0.72, 18.0, bubbleWrapSpan)
  );
  const realmBubPoints = new THREE.Points(realmBubGeo, realmBubMat);
  realmBubPoints.frustumCulled = false;
  realmGroup.add(realmBubPoints);

  // --- 3M. Colossal Matching Return Portal (22m tall) at returnOffset [0, 48] facing -Z ---
  const retGroup = new THREE.Group();
  const retLocalY = localSeabedY(def.returnOffset[0], def.returnOffset[1]);
  retGroup.position.set(def.returnOffset[0], retLocalY, def.returnOffset[1]);
  retGroup.rotation.y = Math.PI; // Facing -Z (north, directly toward player!)

  const retScale = 0.90; // 24.85 * 0.90 = 22.36m tall!
  const retGate = buildAtlantisGateParts(THREE, retScale, false);
  retGroup.add(new THREE.Mesh(trackGeo(retGate.marbleGeo), marbleMat));
  retGroup.add(new THREE.Mesh(trackGeo(retGate.goldGeo), goldMat));
  retGroup.add(new THREE.Mesh(trackGeo(retGate.coralWarmGeo), coralWarmMat));
  retGroup.add(new THREE.Mesh(trackGeo(retGate.coralVioletGeo), coralVioletMat));
  retGroup.add(new THREE.Mesh(trackGeo(retGate.crystalGeo), crystalMat));

  // Return portal pillar colliders (leaving wide 10m central opening completely clear)
  addCollider(def.returnOffset[0] - 6.3 * retScale, def.returnOffset[1], 1.85);
  addCollider(def.returnOffset[0] + 6.3 * retScale, def.returnOffset[1], 1.85);

  const retVortexMat = trackMat(createOceanVortexMaterial(THREE, 0x26ffb8, 0x86fff4, true));
  const retVortexGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(9.2, 12.4)));
  const retVortexMesh = new THREE.Mesh(retVortexGeo, retVortexMat);
  retVortexMesh.position.set(0, 7.2, 0);
  retGroup.add(retVortexMesh);

  const retRingGeo = trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(4.35, 0.14, 8, 32)));
  const retRingMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x58ffd8, transparent: true, opacity: 0.82 }));
  const retRingMesh = new THREE.Mesh(retRingGeo, retRingMat);
  retRingMesh.position.set(0, 7.2, 0.22);
  retGroup.add(retRingMesh);

  const retBannerTex = trackTex(
    makePortalBannerTexture(
      THREE,
      '✦ CỔNG TRỞ VỀ ✦',
      'TRỞ VỀ THẾ GIỚI MỞ',
      '[E] hoặc bước qua cổng để rời Đáy Đại Dương',
      '#46ffc8',
      '#b2fff0'
    )
  );
  const retBannerMat = trackMat(
    new THREE.MeshBasicMaterial({ map: retBannerTex, transparent: true, side: THREE.DoubleSide, depthWrite: false })
  );
  const retBannerGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(10.2, 3.2)));
  const retBannerMesh = new THREE.Mesh(retBannerGeo, retBannerMat);
  retBannerMesh.position.set(0, 17.2, 1.8);
  retGroup.add(retBannerMesh);

  realmGroup.add(retGroup);

  if (scene) scene.add(realmGroup);

  /* ===== 4. SOLID COLLISIONS ===== */

  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    const rPad = Number.isFinite(rad) ? Math.max(0.1, rad) : 0.45;

    // 1. Soft radial boundary clamp at radius - rad - 1.5
    const maxR = def.radius - rPad - 1.5;
    const dxC = pos.x - def.centerX;
    const dzC = pos.z - def.centerZ;
    const distC = Math.hypot(dxC, dzC);
    if (distC > maxR && distC > 1e-4) {
      const k = maxR / distC;
      pos.x = def.centerX + dxC * k;
      pos.z = def.centerZ + dzC * k;
    }

    // 2. Smooth push-out around Atlantis columns, arch piers, giant corals, & portal pillars
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minD = c.r + rPad;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        if (d > 1e-4) {
          const push = (minD - d) / d;
          pos.x += dx * push;
          pos.z += dz * push;
        } else {
          pos.x += minD;
        }
      }
    }
  }

  /* ===== 5. FRAME UPDATE (ANIMATED CAUSTICS, FISH SCHOOLS, JELLYFISH, MANTA RAYS) ===== */

  const _up = new THREE.Vector3(0, 1, 0);
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _orthoUp = new THREE.Vector3();
  const _rotMat = new THREE.Matrix4();
  const _scaleVec = new THREE.Vector3();
  const _posVec = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _mat = new THREE.Matrix4();

  function composeOriented(px, py, pz, vx, vy, vz, sx, sy, sz, bankRad = 0) {
    const vl = Math.hypot(vx, vy, vz);
    if (vl > 1e-4) {
      _fwd.set(vx / vl, vy / vl, vz / vl);
    } else {
      _fwd.set(0, 0, 1);
    }
    _right.crossVectors(_up, _fwd);
    if (_right.lengthSq() < 1e-5) _right.set(1, 0, 0);
    else _right.normalize();
    _orthoUp.crossVectors(_fwd, _right).normalize();
    if (bankRad !== 0) {
      const cb = Math.cos(bankRad);
      const sb = Math.sin(bankRad);
      const rx = _right.x * cb + _orthoUp.x * sb;
      const ry = _right.y * cb + _orthoUp.y * sb;
      const rz = _right.z * cb + _orthoUp.z * sb;
      const ux = _orthoUp.x * cb - _right.x * sb;
      const uy = _orthoUp.y * cb - _right.y * sb;
      const uz = _orthoUp.z * cb - _right.z * sb;
      _right.set(rx, ry, rz);
      _orthoUp.set(ux, uy, uz);
    }
    _rotMat.makeBasis(_right, _orthoUp, _fwd);
    _quat.setFromRotationMatrix(_rotMat);
    _posVec.set(px, py, pz);
    _scaleVec.set(sx, sy, sz);
    _mat.compose(_posVec, _quat, _scaleVec);
    return _mat;
  }

  function updateMarineLife(t) {
    // 1. Update 180 Swimming Tropical Reef Fish in 3 cohesive 3D schools
    for (let i = 0; i < fishCount; i++) {
      const f = fishData[i];
      const sc = fishSchools[f.school];
      const ang = t * sc.speed + f.phase;
      let x, z, vx, vz;
      if (sc.fig8) {
        x = sc.cx + Math.sin(ang) * sc.rx + f.offX;
        z = sc.cz + Math.sin(ang * 2.0) * (sc.rz * 0.55) + f.offZ;
        vx = Math.cos(ang) * sc.rx * sc.speed;
        vz = Math.cos(ang * 2.0) * sc.rz * 1.1 * sc.speed;
      } else {
        x = sc.cx + Math.cos(ang) * sc.rx + f.offX;
        z = sc.cz + Math.sin(ang) * sc.rz + f.offZ;
        vx = -Math.sin(ang) * sc.rx * sc.speed;
        vz = Math.cos(ang) * sc.rz * sc.speed;
      }
      const y = sc.cy + f.offY + Math.sin(ang * 1.7 + f.phase) * 1.45;
      const vy = Math.cos(ang * 1.7 + f.phase) * 1.45 * 1.7 * sc.speed;
      // Subtle swimming body wiggle via slight horizontal yaw oscillation
      const wig = Math.sin(t * f.wiggleFreq + f.phase * 3.0) * 0.14;
      const wvx = vx * Math.cos(wig) - vz * Math.sin(wig);
      const wvz = vx * Math.sin(wig) + vz * Math.cos(wig);
      fishInst.setMatrixAt(i, composeOriented(x, y, z, wvx, vy, wvz, f.scale, f.scale, f.scale, 0));
    }
    fishInst.instanceMatrix.needsUpdate = true;

    // 2. Update 14 Pulsing Translucent Bioluminescent Jellyfish
    for (let i = 0; i < jellyCount; i++) {
      const j = jellyData[i];
      const p = t * j.speed + j.phase;
      const pulse = Math.sin(p);
      const jx = j.bx + Math.sin(t * 0.28 + j.phase) * j.driftR;
      const jz = j.bz + Math.cos(t * 0.24 + j.phase * 1.3) * j.driftR;
      const jy = j.by + Math.sin(p * 0.5) * 1.65 + pulse * 0.32;

      const bellXZ = j.scale * (1.0 + 0.16 * pulse);
      const bellY = j.scale * (1.0 - 0.14 * pulse);
      dummy.position.set(jx, jy, jz);
      dummy.rotation.set(Math.sin(t * 0.4 + j.phase) * 0.12, t * 0.15 + j.phase, Math.cos(t * 0.35 + j.phase) * 0.12);
      dummy.scale.set(bellXZ, bellY, bellXZ);
      dummy.updateMatrix();
      jellyBellInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(jx, jy + 0.1 * j.scale, jz);
      dummy.scale.set(j.scale * (1.0 + 0.06 * pulse), j.scale, j.scale * (1.0 + 0.06 * pulse));
      dummy.updateMatrix();
      jellyTentInst.setMatrixAt(i, dummy.matrix);
    }
    jellyBellInst.instanceMatrix.needsUpdate = true;
    jellyTentInst.instanceMatrix.needsUpdate = true;

    // 3. Update 16 Graceful Giant Manta Rays gliding overhead through the god-rays
    for (let i = 0; i < mantaCount; i++) {
      const m = mantaOrbits[i];
      const a = t * m.speed + m.phase;
      const x = m.cx + Math.cos(a) * m.rx;
      const z = m.cz + Math.sin(a) * m.rz;
      const y = m.cy + Math.sin(a * 2.0 + m.phase) * 2.8;
      const vx = -Math.sin(a) * m.rx * m.speed;
      const vz = Math.cos(a) * m.rz * m.speed;
      const vy = Math.cos(a * 2.0 + m.phase) * 2.8 * 2.0 * m.speed;
      const bank = (m.speed > 0 ? -0.22 : 0.22) + Math.sin(a) * 0.08;
      mantaInst.setMatrixAt(i, composeOriented(x, y, z, vx, vy, vz, m.scale, m.scale, m.scale, bank));
    }
    mantaInst.instanceMatrix.needsUpdate = true;

    // 4. Update 3 Colossal Majestic Bioluminescent Blue Whales (38m long) swimming high overhead
    for (let i = 0; i < whaleCount; i++) {
      const w = whaleOrbits[i];
      const a = t * w.speed + w.phase;
      const x = w.cx + Math.cos(a) * w.rx;
      const z = w.cz + Math.sin(a) * w.rz;
      const y = w.cy + Math.sin(a * 1.5 + w.phase) * w.bobAmp;
      const vx = -Math.sin(a) * w.rx * w.speed;
      const vz = Math.cos(a) * w.rz * w.speed;
      const vy = Math.cos(a * 1.5 + w.phase) * w.bobAmp * 1.5 * w.speed;
      const bank = (w.speed > 0 ? -0.10 : 0.10) + Math.sin(a) * 0.04;
      whaleInst.setMatrixAt(i, composeOriented(x, y, z, vx, vy, vz, w.scale, w.scale, w.scale, bank));
    }
    whaleInst.instanceMatrix.needsUpdate = true;
  }

  // Initialize marine life poses cleanly at t = 0 so first frame is immediately alive
  updateMarineLife(0);

  let accumT = 0;
  function update(dt, t, playerPos, isActiveRealm = false) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    accumT = Number.isFinite(t) ? t : accumT + safeDt;

    // Overworld Atlantis Sea Gate animations (cull when far away in overworld)
    const runOverworld =
      !isActiveRealm &&
      (!playerPos ||
        Math.hypot(playerPos.x - def.overworldX, playerPos.z - def.overworldZ) < 320);

    if (runOverworld) {
      owVortexMat.uniforms.uTime.value = accumT;
      foamHaloMat.uniforms.uTime.value = accumT;
      beaconMat.uniforms.uTime.value = accumT;
      owBubbleMat.uniforms.uTime.value = accumT;
      owOuterRing.rotation.z = accumT * 0.42;
      owInnerRing.rotation.z = -accumT * 0.64;
      owInnerRing.rotation.x = Math.sin(accumT * 0.7) * 0.14;
    }

    // Underwater Ocean World animations
    if (isActiveRealm || realmGroup.visible) {
      seabedMat.uniforms.uTime.value = accumT;
      surfaceMat.uniforms.uTime.value = accumT;
      domeMat.uniforms.uTime.value = accumT;
      godRayMat.uniforms.uTime.value = accumT;
      kelpMat.uniforms.uTime.value = accumT;
      jellyBellMat.uniforms.uTime.value = accumT;
      jellyTentMat.uniforms.uTime.value = accumT;
      mantaMat.uniforms.uTime.value = accumT;
      whaleMat.uniforms.uTime.value = accumT;
      heartPearlMat.uniforms.uTime.value = accumT;
      realmBubMat.uniforms.uTime.value = accumT;
      retVortexMat.uniforms.uTime.value = accumT;

      // Center Abyssal Sky Dome, Shimmering Ocean Surface Ceiling & Rising Bubbles on player horizontally
      // so the sunlit ocean sky & bubbles NEVER clip even out at r = 650m!
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        const px = playerPos.x - def.centerX;
        const pz = playerPos.z - def.centerZ;
        const py = Number.isFinite(playerPos.y) ? playerPos.y - def.floorY : 0;
        domeMesh.position.x = px;
        domeMesh.position.z = pz;
        surfaceMesh.position.x = px;
        surfaceMesh.position.z = pz;
        surfaceMat.uniforms.uFollowXZ.value.set(px, pz);
        realmBubMat.uniforms.uWrapCenter.value.set(px, py, pz);
      }

      // Levitating Heart-of-the-Ocean Aquamarine Pearl + orbiting golden rune ring
      heartPearlMesh.position.y = ty0 + 7.2 + Math.sin(accumT * 1.15) * 0.55;
      heartPearlMesh.rotation.y = accumT * 0.36;
      heartRingMesh.position.y = heartPearlMesh.position.y;
      heartRingMesh.rotation.x = Math.PI * 0.35 + Math.sin(accumT * 0.65) * 0.22;
      heartRingMesh.rotation.y = accumT * 0.58;
      heartRingMesh.rotation.z = Math.cos(accumT * 0.52) * 0.18;

      retRingMesh.rotation.z = -accumT * 0.55;

      updateMarineLife(accumT);
    }
  }

  /* ===== 6. STATS & CLEAN DISPOSAL ===== */

  function getStats() {
    let portalMeshes = 0;
    let realmMeshes = 0;
    portalGroup.traverse((o) => {
      if (o.isMesh || o.isPoints) portalMeshes++;
    });
    realmGroup.traverse((o) => {
      if (o.isMesh || o.isPoints) realmMeshes++;
    });
    return {
      id: def.id,
      radius: def.radius,
      portalHeight,
      portalWidth,
      portalDrawEstimate: portalMeshes,
      realmDrawEstimate: realmMeshes,
      drawEstimate: portalMeshes + realmMeshes,
      meshCount: portalMeshes + realmMeshes,
      coralCount: stagCount + brainCount + fanCount + clamCount,
      kelpCount,
      fishCount,
      fishSchoolCount: fishSchools.length,
      jellyfishCount: jellyCount,
      mantaCount,
      whaleCount,
      godRayCount: godRaySpec.length,
      coralArchCount: archSpecs.length,
      aqueductPierCount: aquePierCount,
      amphitheaterColCount: amphiColCount,
      shipwreckCount: 1,
      bubbleCount,
      colliderCount: colliders.length,
    };
  }

  function dispose() {
    if (portalGroup.parent) portalGroup.parent.remove(portalGroup);
    if (realmGroup.parent) realmGroup.parent.remove(realmGroup);
    for (const g of ownedGeos) {
      if (g && typeof g.dispose === 'function') g.dispose();
    }
    for (const m of ownedMats) {
      if (m && typeof m.dispose === 'function') m.dispose();
    }
    for (const tx of ownedTexs) {
      if (tx && typeof tx.dispose === 'function') tx.dispose();
    }
    ownedGeos.clear();
    ownedMats.clear();
    ownedTexs.clear();
    colliders.length = 0;
  }

  return {
    def: OCEAN_REALM_DEF,
    portalGroup,
    realmGroup,
    overworldPos,
    approachPos,
    spawnPos,
    returnPos,
    overworldFloorAt,
    floorAt,
    collide,
    update,
    getStats,
    dispose,
  };
}
