// Colossal Overworld Egyptian Pharaoh Pylon Teleport Portal & Mega-Expanded 1,300m x 1,300m All-Sand Sahara Pyramid World
// Owns:
//  - EGYPT_REALM_DEF (shared contract for realm_portals.js)
//  - 24.53m-tall Karnak/Luxor Twin Battered Sandstone Pylon Gate in Overworld (-76, 48)
//    with Winged Solar Disc of Ra, 13.5m Red-Granite Obelisks, Seated Golden Anubis/Sphinx Guardians,
//    4 Bronze Fire-Braziers, Golden Solar Sandstorm Vortex, Astrolabe Rings, 85m Sky Beacon & Banner Plaque
//  - 1,300m x 1,300m (radius = 650m) Explorable All-Sand Egyptian Sahara Pyramid World at (-7200, 120, -4000):
//    dual-tier rolling Sahara erg sand dunes (+0..+52m), endless horizon dune ring out to 1,180m,
//    Great Pyramids of Giza (Khufu 50m, Khafre 36m, Menkaure 24m) + Great Sphinx of Giza (24m x 14m),
//    Colossal 74m Black-Gold Royal Step Pharaoh Pyramid + 2 Tall Companion Pyramids (48m & 36m),
//    Grand Karnak Hypostyle Temple Complex (32 massive lotus-capital columns & twin carved pylons),
//    Twin 36m Colossi of Memnon Seated Pharaoh Statues, 3 Lush Jewel Desert Oases (84 instanced date-palms & 8 Bedouin pavilions),
//    28 Red-Granite Obelisks, 8 Ruined Sandstone Dune Arches, 36 Blazing Fire-Braziers,
//    22.5m Return Portal, 1,480m player-centered Blazing Sahara Sun Sky Dome, and 1,800 live wind-blown sand particles.
//  - Pure multiplication only in GLSL (no pow), 100% NaN-sanitized geometries, headless Node-safe, and leak-free dispose().

import {
  createRealmHouseSystem,
  appendEgyptPavilionInterior,
  mergeColoredGeometries,
} from './realm_house_kit.js';

export const EGYPT_REALM_DEF = {
  id: 'egypt',
  name: "Pharaoh's Pyramid Desert",
  shortName: 'Egypt Realm',
  subtitle: 'Endless Golden Dunes & Great Pyramids',
  portalTitle: 'EGYPT REALM PORTAL',
  overworldX: -76,
  overworldZ: 48,
  overworldFacing: 0,
  centerX: -7200,
  centerZ: -4000,
  floorY: 120.0,
  radius: 650,
  spawnOffset: [0, 42],
  returnOffset: [0, 56],
  color: 0xffb830,
  secondary: 0xfff0a8,
  hexCss: '#ffb830',
  secCss: '#fff0a8',
  atmosphere: {
    fogHex: 0xdca764,
    skyTintHex: 0xf4c47a,
    ambientHex: 0xffe4b8,
    fogBlend: 0.68,
    fogNear: 210,
    fogFar: 1180,
    sunColor: 0xffe8b0,
    sunIntensity: 1.75,
    hemiIntensity: 0.92,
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
  return v < lo ? lo : (v > hi ? hi : v);
}

function smoothstep(edge0, edge1, x) {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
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
        nor.setXYZ(i, 0, pos.getY(i) < 0 ? -1 : 1, 0);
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

// Tapered rectangular frustum (authentic Egyptian pylon batter & obelisk shafts)
function createTaperedBoxGeo(THREE, bw, bd, tw, td, h) {
  const geo = new THREE.BoxGeometry(1, h, 1, 1, 1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = (y + h * 0.5) / (h > 1e-4 ? h : 1);
    const w = lerp(bw, tw, t);
    const d = lerp(bd, td, t);
    pos.setX(i, pos.getX(i) * w);
    pos.setZ(i, pos.getZ(i) * d);
  }
  geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

// 4-sided true square pyramid (base b x b, height h, optional top plateau topSize for truncated/stepped)
function createSquarePyramidGeo(THREE, baseSize, topSize, height) {
  const rBot = baseSize * Math.SQRT1_2;
  const rTop = Math.max(0.001, topSize * Math.SQRT1_2);
  const geo = new THREE.CylinderGeometry(rTop, rBot, height, 4, 1, false);
  geo.rotateY(Math.PI * 0.25);
  // Tile UVs cleanly per face so limestone blocks scale naturally across massive pyramids
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const scale = Math.max(1, Math.round(baseSize / 12));
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * (height / 14));
  }
  uv.needsUpdate = true;
  if (pos) geo.computeVertexNormals();
  return sanitizeGeometry(THREE, geo);
}

/* ===== PROCEDURAL TEXTURES (HEADLESS NODE-SAFE) ===== */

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

function makeFallbackDataTexture(THREE, hexA, hexB, repeatX = 1, repeatY = 1) {
  const sz = 16;
  const data = new Uint8Array(sz * sz * 4);
  const cA = new THREE.Color(hexA);
  const cB = new THREE.Color(hexB);
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const wave = Math.sin((x + y * 0.6) * 0.85) * 0.5 + 0.5;
      const idx = (y * sz + x) * 4;
      data[idx] = Math.round(lerp(cA.r, cB.r, wave) * 255);
      data[idx + 1] = Math.round(lerp(cA.g, cB.g, wave) * 255);
      data[idx + 2] = Math.round(lerp(cA.b, cB.b, wave) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function makeSaharaSandTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xe8bc72, 0xc79248, 28, 28);
  const { canvas, g } = c2d;
  const img = g.createImageData(512, 512);
  const d = img.data;
  const rng = mulberry32(42071);

  for (let y = 0; y < 512; y++) {
    const ny = (y / 512) * Math.PI * 2;
    for (let x = 0; x < 512; x++) {
      const nx = (x / 512) * Math.PI * 2;
      // Seamless periodic wind-blown Sahara sand ripples
      const warp = Math.sin(nx * 2 + ny * 1) * 0.65 + Math.cos(nx * 1 - ny * 3) * 0.35;
      const ripple1 = Math.sin(ny * 14 + nx * 5 + warp * 1.4);
      const ripple2 = Math.sin(ny * 28 + nx * 10 + warp * 2.1) * 0.35;
      const crest = smoothstep(-0.35, 0.92, ripple1 * 0.78 + ripple2 * 0.22);
      const broad = Math.sin(nx * 2 - ny * 2) * 0.5 + 0.5;
      const grain = (rng() - 0.5) * 14;
      const sparkle = rng() > 0.992 ? 26 : 0;

      // Warm sunlit apricot-gold crests to deep honey-ochre troughs
      const r = clamp(Math.round(lerp(202, 245, crest) + broad * 9 + grain + sparkle), 0, 255);
      const gg = clamp(Math.round(lerp(148, 202, crest) + broad * 7 + grain * 0.8 + sparkle), 0, 255);
      const b = clamp(Math.round(lerp(76, 126, crest) + broad * 4 + grain * 0.5 + sparkle * 0.8), 0, 255);

      const idx = (y * 512 + x) * 4;
      d[idx] = r;
      d[idx + 1] = gg;
      d[idx + 2] = b;
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeLimestonePyramidTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xd8b478, 0xb28b52, 4, 4);
  const { canvas, g } = c2d;
  const rng = mulberry32(88317);

  g.fillStyle = '#c8a166';
  g.fillRect(0, 0, 512, 512);

  const rows = 16;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 6 + (r % 2);
    const offset = (r % 2) * 38;
    const bw = 512 / cols;
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + offset;
      const v = rng();
      const cr = Math.round(lerp(194, 232, v));
      const cg = Math.round(lerp(158, 198, v));
      const cb = Math.round(lerp(104, 140, v));
      g.fillStyle = `rgb(${cr},${cg},${cb})`;
      g.fillRect(x + 2, y + 2, bw - 3, rowH - 3);

      // Sunlit top bevel on stepped masonry
      g.fillStyle = 'rgba(255, 240, 200, 0.24)';
      g.fillRect(x + 2, y + 2, bw - 3, 4);
      // Warm deep shadow under each block course
      g.fillStyle = 'rgba(92, 62, 28, 0.34)';
      g.fillRect(x + 2, y + rowH - 4, bw - 3, 3);
    }
  }

  // Wind-blown sand erosion streaks & pitting
  for (let i = 0; i < 650; i++) {
    const sx = rng() * 512;
    const sy = rng() * 512;
    const sw = 4 + rng() * 22;
    const sh = 1.5 + rng() * 4;
    g.fillStyle = rng() > 0.45 ? 'rgba(240, 206, 146, 0.16)' : 'rgba(116, 82, 42, 0.18)';
    g.fillRect(sx, sy, sw, sh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeSandstoneHieroglyphTexture(THREE) {
  const c2d = makeCanvas2D(512, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0xd9b072, 0xa87c3e, 1, 1);
  const { canvas, g } = c2d;
  const rng = mulberry32(19402);

  // Warm Karnak temple sandstone base
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#e3be84');
  grad.addColorStop(0.5, '#d1a464');
  grad.addColorStop(1, '#ba8c4e');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle ashlar seams
  g.strokeStyle = 'rgba(98, 66, 28, 0.32)';
  g.lineWidth = 2;
  for (let y = 0; y < 512; y += 64) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
    const off = ((y / 64) % 2) * 64;
    for (let x = off; x < 512; x += 128) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 64);
      g.stroke();
    }
  }

  // Carved horizontal gilded hieroglyphic frieze bands
  const bands = [72, 208, 344, 444];
  for (let b = 0; b < bands.length; b++) {
    const by = bands[b];
    // Recessed frieze channel
    g.fillStyle = 'rgba(94, 60, 22, 0.32)';
    g.fillRect(0, by - 22, 512, 44);
    // Top & bottom gold-ochre border lines
    g.fillStyle = '#f2c45a';
    g.fillRect(0, by - 22, 512, 4);
    g.fillRect(0, by + 18, 512, 4);

    // Repeating carved Egyptian hieroglyph motifs (Ankh, Solar Disc, Eye, Lotus, Wave, Cartouche)
    for (let gx = 24; gx < 512; gx += 48) {
      const kind = ((gx / 48) + b * 2) % 5;
      g.strokeStyle = '#ffd76e';
      g.fillStyle = '#ffd76e';
      g.lineWidth = 2.6;
      if (kind === 0) {
        // Ankh
        g.beginPath();
        g.arc(gx, by - 7, 5.5, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.moveTo(gx, by - 1);
        g.lineTo(gx, by + 13);
        g.moveTo(gx - 7, by + 3);
        g.lineTo(gx + 7, by + 3);
        g.stroke();
      } else if (kind === 1) {
        // Winged solar disc motif
        g.beginPath();
        g.arc(gx, by, 6, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.moveTo(gx - 15, by);
        g.lineTo(gx - 7, by - 4);
        g.lineTo(gx - 7, by + 4);
        g.closePath();
        g.moveTo(gx + 15, by);
        g.lineTo(gx + 7, by - 4);
        g.lineTo(gx + 7, by + 4);
        g.closePath();
        g.fill();
      } else if (kind === 2) {
        // Royal cartouche oval
        g.strokeRect(gx - 8, by - 12, 16, 24);
        g.beginPath();
        g.arc(gx, by - 4, 3, 0, Math.PI * 2);
        g.fill();
        g.fillRect(gx - 4, by + 3, 8, 3);
      } else if (kind === 3) {
        // Stylized lotus & reeds
        g.beginPath();
        g.moveTo(gx, by + 12);
        g.lineTo(gx, by - 10);
        g.moveTo(gx, by + 2);
        g.lineTo(gx - 9, by - 9);
        g.moveTo(gx, by + 2);
        g.lineTo(gx + 9, by - 9);
        g.stroke();
      } else {
        // Nile water zig-zags
        g.beginPath();
        for (let k = -12; k <= 12; k += 6) {
          const yy = by + ((k / 6) % 2 === 0 ? -4 : 4);
          if (k === -12) g.moveTo(gx + k, yy);
          else g.lineTo(gx + k, yy);
        }
        g.stroke();
      }
    }
  }

  // Fine desert sandstone weathering speckles
  for (let i = 0; i < 800; i++) {
    g.fillStyle = rng() > 0.5 ? 'rgba(255, 232, 180, 0.14)' : 'rgba(88, 56, 22, 0.14)';
    g.fillRect(rng() * 512, rng() * 512, 2 + rng() * 5, 2 + rng() * 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeRedGraniteObeliskTexture(THREE) {
  const c2d = makeCanvas2D(256, 512);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x9b5742, 0x693426, 1, 1);
  const { canvas, g } = c2d;
  const rng = mulberry32(55219);

  g.fillStyle = '#8f4f3c';
  g.fillRect(0, 0, 256, 512);

  // Aswan rose granite crystalline speckles
  for (let i = 0; i < 2400; i++) {
    const r = rng();
    g.fillStyle = r < 0.35 ? 'rgba(218, 152, 118, 0.42)' : r < 0.7 ? 'rgba(72, 34, 26, 0.40)' : 'rgba(245, 210, 175, 0.25)';
    g.fillRect(rng() * 256, rng() * 512, 2 + rng() * 4, 2 + rng() * 4);
  }

  // Central carved golden hieroglyphic register column
  g.fillStyle = 'rgba(54, 24, 16, 0.45)';
  g.fillRect(102, 18, 52, 476);
  g.strokeStyle = '#f5c759';
  g.lineWidth = 3;
  g.strokeRect(102, 18, 52, 476);

  g.fillStyle = '#ffd56a';
  g.strokeStyle = '#ffd56a';
  g.lineWidth = 2.4;
  for (let y = 44; y < 480; y += 36) {
    const t = Math.floor(y / 36) % 4;
    if (t === 0) {
      g.beginPath();
      g.arc(128, y, 7, 0, Math.PI * 2);
      g.stroke();
      g.fillRect(126, y + 7, 4, 10);
    } else if (t === 1) {
      g.fillRect(114, y - 3, 28, 4);
      g.fillRect(118, y + 5, 20, 4);
    } else if (t === 2) {
      g.beginPath();
      g.moveTo(128, y - 9);
      g.lineTo(138, y + 7);
      g.lineTo(118, y + 7);
      g.closePath();
      g.stroke();
    } else {
      g.strokeRect(116, y - 8, 24, 16);
      g.beginPath();
      g.arc(128, y, 3.5, 0, Math.PI * 2);
      g.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makePortalBannerTexture(THREE, header, title, subline, hexCss, secCss) {
  const c2d = makeCanvas2D(512, 160);
  if (!c2d) return makeFallbackDataTexture(THREE, 0x1a1c38, 0xffb830, 1, 1);
  const { canvas, g } = c2d;

  g.clearRect(0, 0, 512, 160);

  // Royal Egyptian lapis-and-obsidian beveled plaque
  const grad = g.createLinearGradient(0, 8, 0, 152);
  grad.addColorStop(0, 'rgba(18, 26, 54, 0.94)');
  grad.addColorStop(0.5, 'rgba(28, 20, 12, 0.92)');
  grad.addColorStop(1, 'rgba(14, 16, 36, 0.95)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(28, 10);
  g.lineTo(484, 10);
  g.lineTo(502, 28);
  g.lineTo(502, 132);
  g.lineTo(484, 150);
  g.lineTo(28, 150);
  g.lineTo(10, 132);
  g.lineTo(10, 28);
  g.closePath();
  g.fill();

  // Double golden royal frame
  g.strokeStyle = hexCss;
  g.lineWidth = 4;
  g.stroke();

  g.strokeStyle = secCss;
  g.globalAlpha = 0.65;
  g.lineWidth = 1.6;
  g.strokeRect(20, 20, 472, 120);
  g.globalAlpha = 1;

  // Corner golden solar triangles
  g.fillStyle = hexCss;
  const corners = [[22, 22, 1, 1], [490, 22, -1, 1], [22, 138, 1, -1], [490, 138, -1, -1]];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cy, sx, sy] = corners[i];
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + sx * 16, cy);
    g.lineTo(cx, cy + sy * 16);
    g.closePath();
    g.fill();
  }

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secCss;
  g.fillText(header, 256, 38);

  g.font = '800 28px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#090604';
  g.fillText(title, 258, 82);
  g.fillStyle = '#fff9e6';
  g.fillText(title, 256, 80);

  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = hexCss;
  g.fillText(subline, 256, 122);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION ONLY) ===== */

function createSolarVortexMaterial(THREE, isReturn) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(isReturn ? 0x26d8a8 : 0xffb830) },
      uColB: { value: new THREE.Color(isReturn ? 0xfff099 : 0xfff2b2) },
      uCore: { value: new THREE.Color(isReturn ? 0x092b28 : 0x2a1404) },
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
        // Arch-framed elliptical portal aperture
        float r = length(vec2(p.x * 1.04, p.y * 0.96));
        if (r > 1.0) discard;
        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;

        // Swirling golden desert sandstorm & solar vortex arms
        float sw1 = sin(angle * 4.0 - r * 12.5 + uTime * 2.9) * 0.5 + 0.5;
        float sw2 = sin(angle * 7.0 + r * 17.5 - uTime * 3.7) * 0.5 + 0.5;
        float sw3 = cos(angle * 3.0 - r * 8.5 + uTime * 2.0) * 0.5 + 0.5;
        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;

        // Pulsing hieroglyphic solar rings
        float ring = sin(r * 22.0 - uTime * 4.6) * 0.5 + 0.5;
        float ringSq = ring * ring;
        float glyphTicks = sin(angle * 24.0 + uTime * 1.1) * 0.5 + 0.5;
        float glyphRing = smoothstep(0.66, 0.72, r) * (1.0 - smoothstep(0.75, 0.81, r)) * glyphTicks * glyphTicks;

        float coreMask = smoothstep(0.05, 0.55, r);
        float innerGlow = 1.0 - smoothstep(0.0, 0.46, r);
        float rim = smoothstep(0.60, 0.91, r) * (1.0 - smoothstep(0.91, 1.0, r));
        float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);

        vec3 swirlCol = mix(uColA, uColB, sw2Sq * 0.62 + ringSq * 0.38);
        vec3 col = mix(uCore, swirlCol, coreMask * (0.58 + 0.42 * sw1Sq));
        col += uColA * (sw3 * 0.32 + ringSq * 0.24) * coreMask;
        col += uColB * (rim * 1.35 + innerGlow * innerGlow * 0.55 + glyphRing * 0.85);
        col = min(col, vec3(1.65));

        float alpha = (0.80 + 0.18 * rim + 0.10 * sw1) * edgeFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

function createSkyBeamMaterial(THREE, colA, colB) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(colA) },
      uColB: { value: new THREE.Color(colB) },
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
        float yFade = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.24, 1.0, vUv.y));
        float r1 = sin(vUv.x * 18.8495 + vUv.y * 10.0 - uTime * 2.5) * 0.5 + 0.5;
        float r2 = sin(vUv.x * 31.4159 - vUv.y * 15.0 - uTime * 3.1) * 0.5 + 0.5;
        float rib = r1 * r1 * 0.65 + r2 * r2 * 0.35;
        vec3 col = mix(uColA, uColB, rib * 0.65) * (0.52 + 0.48 * rib);
        col = min(col, vec3(1.4));
        float alpha = yFade * (0.14 + 0.22 * rib);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.44));
      }
    `,
  });
}

function createFlameMaterial(THREE) {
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
      void main() {
        vUv = uv;
        vec3 p = position;
        float tip = clamp(vUv.y, 0.0, 1.0);
        float sway = sin(uTime * 6.5 + position.y * 3.0 + position.x * 4.0) * 0.14 * tip * tip;
        p.x += sway;
        p.z += cos(uTime * 5.2 + position.y * 2.7) * 0.10 * tip * tip;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float y = clamp(vUv.y, 0.0, 1.0);
        float x = abs(vUv.x * 2.0 - 1.0);
        float flicker = sin(uTime * 11.0 - y * 10.0 + x * 4.0) * 0.5 + 0.5;
        float core = (1.0 - y) * (1.0 - x);
        float mask = smoothstep(0.18, 0.85, core + flicker * 0.16 * (1.0 - y));
        vec3 col = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.84, 0.28), smoothstep(0.1, 0.72, 1.0 - y));
        col = mix(col, vec3(1.0, 0.98, 0.82), smoothstep(0.55, 0.95, core));
        float alpha = mask * (1.0 - smoothstep(0.75, 1.0, y)) * 0.92;
        gl_FragColor = vec4(min(col, vec3(1.5)), clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

function createOasisWaterMaterial(THREE) {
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
        if (r > 1.0) discard;
        float w1 = sin(r * 18.0 - uTime * 2.2) * 0.5 + 0.5;
        float w2 = sin(p.x * 16.0 + p.y * 12.0 + uTime * 1.8) * 0.5 + 0.5;
        float caust = w1 * w2;
        float caustSq = caust * caust;
        vec3 deepCol = vec3(0.05, 0.44, 0.54);
        vec3 shallowCol = vec3(0.18, 0.76, 0.72);
        vec3 col = mix(deepCol, shallowCol, smoothstep(0.15, 0.88, r));
        col += vec3(0.55, 0.92, 0.86) * (caustSq * 0.42);
        col += vec3(1.0, 0.92, 0.65) * (smoothstep(0.76, 0.96, caust) * 0.35);
        float edgeAlpha = 1.0 - smoothstep(0.76, 1.0, r);
        gl_FragColor = vec4(min(col, vec3(1.35)), clamp(edgeAlpha * 0.88, 0.0, 0.90));
      }
    `,
  });
}

function createSaharaSkyMaterial(THREE) {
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

        // Blazing Sahara cobalt zenith melting into glowing apricot-gold horizon
        vec3 zenithCol  = vec3(0.13, 0.39, 0.68);
        vec3 midSkyCol  = vec3(0.38, 0.64, 0.82);
        vec3 horizonCol = vec3(0.96, 0.77, 0.46);
        vec3 dustCol    = vec3(0.84, 0.62, 0.34);

        vec3 col = mix(dustCol, horizonCol, smoothstep(-0.22, 0.04, h));
        col = mix(col, midSkyCol, smoothstep(0.03, 0.30, h));
        col = mix(col, zenithCol, smoothstep(0.24, 0.82, h));

        // Warm golden horizon haze band
        float hBand = 1.0 - clamp(abs(h - 0.03) * 4.2, 0.0, 1.0);
        float hBandSq = hBand * hBand;
        col += vec3(0.98, 0.74, 0.36) * (hBandSq * 0.30);

        // Giant Egyptian Desert Sun behind the Great Pyramid (north-northwest sky)
        vec3 sunDir = normalize(vec3(-0.30, 0.33, -0.89));
        float sunDot = clamp(dot(d, sunDir), 0.0, 1.0);
        float s2 = sunDot * sunDot;
        float s4 = s2 * s2;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float s32 = s16 * s16;

        // Broad atmospheric solar glow + tight blazing corona + crisp sun disc
        col += vec3(1.0, 0.78, 0.40) * (s4 * 0.34 + s16 * 0.45);
        col += vec3(1.0, 0.94, 0.74) * (s32 * 0.65);
        float sunDisc = smoothstep(0.9945, 0.9978, sunDot);
        col = mix(col, vec3(1.25, 1.18, 0.95), sunDisc);

        // Subtle high-altitude sunlit desert cirrus wisps
        float az = (length(d.xz) > 0.0002) ? atan(d.z, d.x) : 0.0;
        float c1 = sin(az * 5.0 + h * 11.0 + uTime * 0.05) * 0.5 + 0.5;
        float c2 = cos(az * 9.0 - h * 15.0 + uTime * 0.03) * 0.5 + 0.5;
        float cMask = smoothstep(0.08, 0.28, h) * (1.0 - smoothstep(0.42, 0.78, h));
        float cirrus = c1 * c1 * c2 * cMask;
        col += vec3(1.0, 0.90, 0.70) * (cirrus * 0.14);

        gl_FragColor = vec4(min(col, vec3(1.38)), 1.0);
      }
    `,
  });
}

/* ===== CONTINUOUS ALL-SAND SAHARA HEIGHTFIELD (r = 0..1180m) ===== */

const PYRAMID_SPECS = [
  // Iconic Central Giza Trio (preserved intact!)
  { id: 'khufu',      x:  -14, z:  -68, base:  74, height: 50, plateauY:  1.6, coreR: 41, blendR: 60 },
  { id: 'khafre',     x:   52, z:  -92, base:  52, height: 36, plateauY:  3.2, coreR: 30, blendR: 46 },
  { id: 'menkaure',   x:  -72, z:  -46, base:  36, height: 24, plateauY:  2.6, coreR: 22, blendR: 36 },
  // Outer Mega-Sahara Pyramid Complex (r = 385..456m)
  { id: 'royal_step', x: -260, z: -340, base: 104, height: 74, plateauY: 16.0, coreR: 62, blendR: 96 },
  { id: 'dashur_ne',  x:  280, z: -360, base:  68, height: 48, plateauY: 18.0, coreR: 40, blendR: 66 },
  { id: 'saqqara_sw', x: -340, z:  180, base:  54, height: 36, plateauY: 14.5, coreR: 32, blendR: 54 },
];

const SPHINX_SPEC = { x: 22, z: -16, yaw: -0.32, plateauY: 1.2 };
const RUINS_SPEC = { x: -56, z: 12 };
const KARNAK_SPEC = { x: -240, z: 60, plateauY: 10.2, coreR: 42, blendR: 68 };
const MEMNON_SPEC = { x: 260, z: -140, yaw: -0.96, plateauY: 12.2, coreR: 34, blendR: 62 };

const OASIS_SPECS = [
  { id: 'east',  x:   78, z:   14, waterY: -0.25, poolW: 24.0, poolD: 18.5, rx: 12.0, rz:  9.25, basinMin: -1.15, rimY: 0.95, palms: 22, tents: 2 },
  { id: 'west',  x: -310, z: -110, waterY:  6.38, poolW: 36.0, poolD: 28.0, rx: 18.0, rz: 14.00, basinMin:  5.30, rimY: 7.80, palms: 32, tents: 3 },
  { id: 'south', x:  190, z:  280, waterY:  7.62, poolW: 40.0, poolD: 30.0, rx: 20.0, rz: 15.00, basinMin:  6.50, rimY: 9.10, palms: 30, tents: 3 },
];

function localSandHeight(lx, lz) {
  if (!Number.isFinite(lx) || !Number.isFinite(lz)) return 0.8;

  // 1. Sweeping barchan wind-sculpted inner Giza sand ridges (preserved for r <= 140m)
  const warp1 = Math.sin(lz * 0.017 + 0.4) * 1.15;
  const s1 = Math.sin(lx * 0.021 + lz * 0.014 + warp1);
  const barchan = 1.0 - Math.sqrt(s1 * s1 + 0.065);

  const s2 = Math.sin(lx * 0.032 - lz * 0.026 + 1.2) * 0.5 + 0.5;
  const s3 = Math.sin(lx * 0.011 + 0.7) * Math.cos(lz * 0.012 - 0.5);
  const s4 = Math.sin(lx * 0.062 + lz * 0.044) * 0.38;

  let h = 3.2 + barchan * 7.2 + s2 * 3.8 + s3 * 3.2 + s4;

  // 2. Massive sweeping wind-sculpted Sahara Erg sand dunes (+0..+52m curved barchan ridges & dune valleys)
  const r = Math.hypot(lx, lz);
  const ergT = smoothstep(138, 305, r);
  if (ergT > 0.0001) {
    const ergWarp = Math.sin(lz * 0.0054 + lx * 0.0031 + 0.75) * 1.45
      + Math.cos(lx * 0.0042 - lz * 0.0049) * 0.70;
    const e1 = Math.sin(lx * 0.0076 + lz * 0.0052 + ergWarp);
    const barchanErg = 1.0 - Math.sqrt(e1 * e1 + 0.045);
    const e2 = Math.sin(lx * 0.0046 - lz * 0.0066 + 1.15) * 0.5 + 0.5;
    const e3 = Math.cos(lx * 0.0108 - lz * 0.0084 - 0.55) * 0.5 + 0.5;
    const valleyMod = Math.sin(lx * 0.0033 + lz * 0.0038 - 0.4) * 0.5 + 0.5;
    const ergH = (barchanErg * 36.0 + e2 * 18.5 + e3 * 6.5) * (0.50 + 0.50 * valleyMod) - 1.8;
    h += ergT * ergH;
  }

  // 3. Endless distant horizon erg mountain-dunes rising smoothly beyond playable desert (r = 640..1180m)
  const rimT = smoothstep(640, 1020, r);
  if (rimT > 0.0001) {
    const rimWave = (Math.sin(lx * 0.0062 - lz * 0.0048 + 0.5) * 0.5 + 0.5) * 24.0 + 14.0;
    h += rimT * rimWave;
  }

  // 4. Royal Processional Causeway (from Return Portal [0,56] -> Spawn [0,42] -> [0,-20])
  const clampedZ = clamp(lz, -20, 60);
  const aveDist = Math.hypot(lx, lz - clampedZ);
  if (aveDist < 27) {
    const aveT = 1.0 - smoothstep(13, 27, aveDist);
    const aveY = 0.85 + Math.sin(lz * 0.045) * 0.22;
    h = lerp(h, aveY, aveT);
  }

  // 5. Smooth sandy plateaus for all 6 Pyramids (3 Inner Giza + 3 Outer Sahara) so zero corners float
  for (let i = 0; i < PYRAMID_SPECS.length; i++) {
    const p = PYRAMID_SPECS[i];
    const d = Math.hypot(lx - p.x, lz - p.z);
    if (d < p.blendR) {
      const t = 1.0 - smoothstep(p.coreR, p.blendR, d);
      h = lerp(h, p.plateauY, t);
    }
  }

  // 6. Great Sphinx bedrock/sand plateau
  const spDist = Math.hypot(lx - SPHINX_SPEC.x, lz - SPHINX_SPEC.z);
  if (spDist < 28) {
    const spT = 1.0 - smoothstep(14, 28, spDist);
    h = lerp(h, SPHINX_SPEC.plateauY, spT);
  }

  // 7. Grand Karnak Hypostyle Temple Complex sandy court (with gentle half-burying golden sand drifts!)
  const knDist = Math.hypot(lx - KARNAK_SPEC.x, lz - KARNAK_SPEC.z);
  if (knDist < KARNAK_SPEC.blendR) {
    const knT = 1.0 - smoothstep(KARNAK_SPEC.coreR, KARNAK_SPEC.blendR, knDist);
    const drift = Math.sin((lx - KARNAK_SPEC.x) * 0.075 + (lz - KARNAK_SPEC.z) * 0.055) * 0.80
      + Math.cos((lz - KARNAK_SPEC.z) * 0.105) * 0.45;
    h = lerp(h, KARNAK_SPEC.plateauY + drift, knT);
  }

  // 8. Twin Colossi of Memnon sweeping dune avenue plateau
  const mmDist = Math.hypot(lx - MEMNON_SPEC.x, lz - MEMNON_SPEC.z);
  if (mmDist < MEMNON_SPEC.blendR) {
    const mmT = 1.0 - smoothstep(MEMNON_SPEC.coreR, MEMNON_SPEC.blendR, mmDist);
    h = lerp(h, MEMNON_SPEC.plateauY, mmT);
  }

  // 9. 3 Lush Jewel Desert Oasis natural sandy spring basins (East, West, South)
  for (let i = 0; i < OASIS_SPECS.length; i++) {
    const oa = OASIS_SPECS[i];
    const sx = 12.0 / oa.rx;
    const sz = 9.25 / oa.rz;
    const oaDist = Math.hypot((lx - oa.x) * 0.88 * sx, (lz - oa.z) * 1.12 * sz);
    if (oaDist < 32) {
      const oaT = 1.0 - smoothstep(9.5, 30.0, oaDist);
      const basinDepth = lerp(oa.basinMin, oa.rimY, smoothstep(5.5, 16.5, oaDist));
      h = lerp(h, basinDepth, oaT);
    }
  }

  return Number.isFinite(h) ? h : 0.85;
}

/* ===== MONUMENTAL EGYPTIAN ARCHITECTURAL GEOMETRY BUILDERS ===== */

// Builds a complete Colossal Karnak/Luxor Twin Pylon Gate (24.6m overworld / 22.5m return)
function buildPharaohPylonGate(THREE, opts) {
  const {
    scale = 1.0,
    isReturn = false,
    sandstoneMat,
    goldMat,
    graniteMat,
    darkBronzeMat,
    lapisMat,
    flameMat,
    vortexMat,
    beamMat,
    bannerMat,
    trackGeo,
    includeGuardians = true,
  } = opts;

  const group = new THREE.Group();
  const s = scale;

  // --- 1. MERGED SANDSTONE PYLON TOWERS + CORNICE + LINTEL + CAUSEWAY STEPS ---
  const stoneParts = [];

  // Deep buried footing skirt (y = -3.6 .. 0.0) so no floating corners on sloped terrain
  const footing = new THREE.BoxGeometry(24.0 * s, 3.6, 13.6 * s);
  footing.translate(0, -1.8, 0.6 * s);
  stoneParts.push(footing);

  // Monumental 3-tier sandstone dais
  const dais1 = new THREE.BoxGeometry(22.4 * s, 0.34, 12.2 * s);
  dais1.translate(0, 0.17, 0.6 * s);
  stoneParts.push(dais1);

  const dais2 = new THREE.BoxGeometry(19.6 * s, 0.24, 9.8 * s);
  dais2.translate(0, 0.44, 0.2 * s);
  stoneParts.push(dais2);

  // Wide front approach stairs (toward +Z)
  for (let st = 0; st < 3; st++) {
    const step = new THREE.BoxGeometry((11.2 - st * 0.7) * s, 0.18, (2.2 + (2 - st) * 1.05) * s);
    step.translate(0, 0.09 + st * 0.18, (6.2 + (2 - st) * 0.65) * s);
    stoneParts.push(step);
  }

  // Twin Battered Karnak Pylon Towers (20.8m tall stone body + 1.0m cavetto cornice = 21.8m * s!)
  const towerH = 20.6 * s;
  for (const side of [-1, 1]) {
    const tx = side * 7.2 * s;
    const tower = createTaperedBoxGeo(THREE, 7.6 * s, 5.2 * s, 5.5 * s, 3.7 * s, towerH);
    tower.translate(tx, 0.54 + towerH * 0.5, 0);
    stoneParts.push(tower);

    // Lower plinth base collar around each tower
    const plinth = new THREE.BoxGeometry(8.2 * s, 1.4 * s, 5.8 * s);
    plinth.translate(tx, 0.54 + 0.7 * s, 0);
    stoneParts.push(plinth);

    // Authentic flaring Egyptian Cavetto Cornice Crown (y = 21.1 .. 22.1 * s)
    const cavetto = createTaperedBoxGeo(THREE, 5.6 * s, 3.8 * s, 6.7 * s, 4.7 * s, 1.15 * s);
    cavetto.translate(tx, 0.54 + towerH + 0.57 * s, 0);
    stoneParts.push(cavetto);

    // Cornice flat capstone slab
    const capSlab = new THREE.BoxGeometry(6.85 * s, 0.26 * s, 4.85 * s);
    capSlab.translate(tx, 0.54 + towerH + 1.24 * s, 0);
    stoneParts.push(capSlab);

    // Vertical recessed flagstaff niche pilasters on front face
    for (const nx of [-1.45, 1.45]) {
      const pil = createTaperedBoxGeo(THREE, 0.65 * s, 0.42 * s, 0.52 * s, 0.32 * s, 15.6 * s);
      pil.translate(tx + nx * s, 0.54 + 7.8 * s, 2.35 * s);
      stoneParts.push(pil);
    }

    // Inner gateway jamb columns framing the 10m portal opening
    const jamb = new THREE.BoxGeometry(1.15 * s, 12.6 * s, 3.6 * s);
    jamb.translate(side * 4.7 * s, 0.54 + 6.3 * s, 0);
    stoneParts.push(jamb);
  }

  // Grand Central Gateway Lintel & Cavetto Entablature bridging the twin pylons
  const lintel = new THREE.BoxGeometry(11.0 * s, 3.2 * s, 4.4 * s);
  lintel.translate(0, 0.54 + 14.3 * s, 0);
  stoneParts.push(lintel);

  const lintelCavetto = createTaperedBoxGeo(THREE, 11.2 * s, 4.5 * s, 12.6 * s, 5.5 * s, 1.15 * s);
  lintelCavetto.translate(0, 0.54 + 16.45 * s, 0);
  stoneParts.push(lintelCavetto);

  // Upper central altar bridge supporting the Colossal Solar Crown of Ra (reaching 24.6m!)
  const crownBridge = createTaperedBoxGeo(THREE, 7.2 * s, 3.6 * s, 5.2 * s, 2.8 * s, 2.1 * s);
  crownBridge.translate(0, 0.54 + 18.0 * s, 0);
  stoneParts.push(crownBridge);

  // Pedestals for Twin Flanking Red-Granite Obelisks
  for (const side of [-1, 1]) {
    const obPed = createTaperedBoxGeo(THREE, 2.5 * s, 2.5 * s, 2.1 * s, 2.1 * s, 1.55 * s);
    obPed.translate(side * 8.8 * s, 0.54 + 0.77 * s, 5.1 * s);
    stoneParts.push(obPed);
  }

  // Pedestals for 4 Bronze Fire-Braziers
  const brazierSpots = [
    [-5.3 * s, 6.4 * s],
    [5.3 * s, 6.4 * s],
    [-9.8 * s, 3.1 * s],
    [9.8 * s, 3.1 * s],
  ];
  for (let i = 0; i < brazierSpots.length; i++) {
    const [bx, bz] = brazierSpots[i];
    const bp = createTaperedBoxGeo(THREE, 1.25 * s, 1.25 * s, 0.92 * s, 0.92 * s, 1.55 * s);
    bp.translate(bx, 0.54 + 0.77 * s, bz);
    stoneParts.push(bp);
  }

  // Guardian statue sandstone plinths
  if (includeGuardians) {
    for (const side of [-1, 1]) {
      const gp = new THREE.BoxGeometry(2.6 * s, 1.25 * s, 4.6 * s);
      gp.translate(side * 6.5 * s, 0.54 + 0.62 * s, 8.6 * s);
      stoneParts.push(gp);
    }
  }

  const stoneMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, stoneParts)), sandstoneMat);
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  // --- 2. MERGED POLISHED GOLD TRIM, WINGED SOLAR DISC OF RA & 24.6m SOLAR CROWN ---
  const goldParts = [];

  // Torus molding & cornice gold strips on both pylon towers
  for (const side of [-1, 1]) {
    const tx = side * 7.2 * s;
    const band1 = new THREE.BoxGeometry(6.1 * s, 0.34 * s, 4.25 * s);
    band1.translate(tx, 0.54 + towerH - 0.1 * s, 0);
    goldParts.push(band1);

    const band2 = new THREE.BoxGeometry(6.95 * s, 0.24 * s, 4.92 * s);
    band2.translate(tx, 0.54 + towerH + 1.38 * s, 0);
    goldParts.push(band2);

    const midBand = new THREE.BoxGeometry(6.85 * s, 0.36 * s, 4.72 * s);
    midBand.translate(tx, 0.54 + 10.6 * s, 0);
    goldParts.push(midBand);

    // Twin gilded obelisk pyramidion tips (atop 13.5m granite shafts)
    const tip = createSquarePyramidGeo(THREE, 0.84 * s, 0.02, 1.75 * s);
    tip.translate(side * 8.8 * s, 0.54 + 1.55 * s + 12.0 * s + 0.875 * s, 5.1 * s);
    goldParts.push(tip);
  }

  // Winged Solar Disc of Ra across the central lintel front & back faces
  for (const faceZ of [2.32 * s, -2.32 * s]) {
    const sunDisc = new THREE.SphereGeometry(1.18 * s, 16, 12);
    sunDisc.scale(1, 1, 0.42);
    sunDisc.translate(0, 0.54 + 15.1 * s, faceZ);
    goldParts.push(sunDisc);

    // Sweeping tiered golden falcon wings
    for (const side of [-1, 1]) {
      for (let tier = 0; tier < 3; tier++) {
        const wLen = (4.6 - tier * 0.65) * s;
        const wH = (0.54 - tier * 0.08) * s;
        const wing = new THREE.BoxGeometry(wLen, wH, 0.26 * s);
        wing.rotateZ(side * (-0.06 - tier * 0.04));
        wing.translate(side * (1.25 * s + wLen * 0.5), 0.54 + (15.45 - tier * 0.46) * s, faceZ);
        goldParts.push(wing);
      }
    }
  }

  // Colossal Solar Crown of Ra perched atop central bridge (top reaches y = ~24.5m * s!)
  const crownBaseY = 0.54 + 18.8 * s;
  // Twin sweeping Hathor Solar Horns cradling the blazing sun sphere
  for (const side of [-1, 1]) {
    const hornLow = new THREE.CylinderGeometry(0.28 * s, 0.42 * s, 2.4 * s, 10);
    hornLow.rotateZ(side * -0.58);
    hornLow.translate(side * 1.42 * s, crownBaseY + 1.05 * s, 0);
    goldParts.push(hornLow);

    const hornHigh = new THREE.CylinderGeometry(0.10 * s, 0.28 * s, 2.9 * s, 10);
    hornHigh.rotateZ(side * 0.16);
    hornHigh.translate(side * 2.1 * s, crownBaseY + 3.15 * s, 0);
    goldParts.push(hornHigh);
  }
  // Radiant Solar Sun Orb (center at y = 21.45m * s, radius 1.65m * s)
  const crownSun = new THREE.SphereGeometry(1.65 * s, 20, 14);
  crownSun.translate(0, crownBaseY + 2.12 * s, 0);
  goldParts.push(crownSun);

  // Sun-ray spire crown reaching ~24.5m * s!
  for (let i = 0; i < 9; i++) {
    const ang = ((i - 4) / 4) * 1.18;
    const rayLen = (i === 4 ? 1.45 : (Math.abs(i - 4) === 1 ? 1.15 : 0.85)) * s;
    const ray = new THREE.ConeGeometry(0.18 * s, rayLen, 6);
    ray.translate(0, 1.62 * s + rayLen * 0.5, 0);
    ray.rotateZ(-ang);
    ray.translate(0, crownBaseY + 2.12 * s, 0);
    goldParts.push(ray);
  }

  const goldMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, goldParts)), goldMat);
  goldMesh.castShadow = true;
  group.add(goldMesh);

  // --- 3. TWIN 13.5m RED-GRANITE OBELISK SHAFTS ---
  const obParts = [];
  for (const side of [-1, 1]) {
    const shaft = createTaperedBoxGeo(THREE, 1.48 * s, 1.48 * s, 0.84 * s, 0.84 * s, 12.0 * s);
    shaft.translate(side * 8.8 * s, 0.54 + 1.55 * s + 6.0 * s, 5.1 * s);
    obParts.push(shaft);
  }
  const obMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, obParts)), graniteMat);
  obMesh.castShadow = true;
  obMesh.receiveShadow = true;
  group.add(obMesh);

  // --- 4. TWIN SEATED ANUBIS / SPHINX GUARDIANS + 4 BRONZE FIRE-BRAZIERS ---
  const bronzeParts = [];
  const guardianGoldParts = [];
  for (let i = 0; i < brazierSpots.length; i++) {
    const [bx, bz] = brazierSpots[i];
    const bowl = new THREE.CylinderGeometry(0.76 * s, 0.38 * s, 0.56 * s, 10);
    bowl.translate(bx, 0.54 + 1.55 * s + 0.28 * s, bz);
    bronzeParts.push(bowl);
  }
  if (includeGuardians) {
    for (const side of [-1, 1]) {
      const gx = side * 6.5 * s;
      const gy = 0.54 + 1.25 * s;
      const gz = 8.6 * s;

      // Reclining obsidian-bronze royal jackal / Anubis guardian body
      const body = createTaperedBoxGeo(THREE, 1.45 * s, 2.8 * s, 1.18 * s, 2.3 * s, 1.35 * s);
      body.translate(gx, gy + 0.68 * s, gz - 0.35 * s);
      bronzeParts.push(body);

      // Extended royal front paws
      for (const px of [-0.46, 0.46]) {
        const paw = new THREE.BoxGeometry(0.44 * s, 0.42 * s, 1.75 * s);
        paw.translate(gx + px * s, gy + 0.22 * s, gz + 1.35 * s);
        bronzeParts.push(paw);
      }

      // Proud chest & neck
      const chest = createTaperedBoxGeo(THREE, 1.22 * s, 1.1 * s, 0.82 * s, 0.82 * s, 1.55 * s);
      chest.translate(gx, gy + 1.65 * s, gz + 0.55 * s);
      bronzeParts.push(chest);

      // Sculpted Anubis head & snout facing +Z
      const head = new THREE.BoxGeometry(0.76 * s, 0.78 * s, 0.92 * s);
      head.translate(gx, gy + 2.65 * s, gz + 0.72 * s);
      bronzeParts.push(head);
      const snout = createTaperedBoxGeo(THREE, 0.52 * s, 0.86 * s, 0.32 * s, 0.48 * s, 0.44 * s);
      snout.translate(gx, gy + 2.52 * s, gz + 1.35 * s);
      bronzeParts.push(snout);

      // Tall iconic pointed Anubis ears
      for (const ex of [-0.24, 0.24]) {
        const ear = new THREE.ConeGeometry(0.16 * s, 1.05 * s, 4);
        ear.translate(gx + ex * s, gy + 3.45 * s, gz + 0.62 * s);
        bronzeParts.push(ear);
      }

      // Golden royal collar & headdress stripes
      const collar = new THREE.CylinderGeometry(0.68 * s, 0.96 * s, 0.52 * s, 10);
      collar.translate(gx, gy + 2.15 * s, gz + 0.58 * s);
      guardianGoldParts.push(collar);
    }
  }
  const bronzeMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, bronzeParts)), darkBronzeMat);
  bronzeMesh.castShadow = true;
  group.add(bronzeMesh);

  if (guardianGoldParts.length > 0 && lapisMat) {
    const collarMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, guardianGoldParts)), lapisMat);
    group.add(collarMesh);
  }

  // --- 5. ANIMATED BLAZING BRAZIER FLAMES ---
  const flameParts = [];
  for (let i = 0; i < brazierSpots.length; i++) {
    const [bx, bz] = brazierSpots[i];
    for (let k = 0; k < 2; k++) {
      const fPlane = new THREE.PlaneGeometry(1.18 * s, 1.75 * s, 2, 4);
      fPlane.rotateY(k * Math.PI * 0.5 + 0.3);
      fPlane.translate(bx, 0.54 + 1.55 * s + 1.25 * s, bz);
      flameParts.push(fPlane);
    }
  }
  const flameMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, flameParts)), flameMat);
  group.add(flameMesh);

  // --- 6. MASSIVE GOLDEN SOLAR SANDSTORM DIMENSIONAL VORTEX (10m x 11.8m) ---
  const vortexGeo = trackGeo(new THREE.PlaneGeometry(10.0 * s, 11.8 * s, 1, 1));
  const vortexMesh = new THREE.Mesh(vortexGeo, vortexMat);
  vortexMesh.position.set(0, 0.54 + 6.45 * s, 0);
  group.add(vortexMesh);

  // --- 7. TWIN COUNTER-ROTATING GOLDEN SOLAR ASTROLABE RINGS ---
  const ringOuterGeo = trackGeo(new THREE.TorusGeometry(4.95 * s, 0.16 * s, 10, 48));
  const ringOuter = new THREE.Mesh(ringOuterGeo, goldMat);
  ringOuter.position.set(0, 0.54 + 6.45 * s, 0.18 * s);
  group.add(ringOuter);

  const ringInnerGeo = trackGeo(new THREE.TorusGeometry(4.15 * s, 0.12 * s, 10, 40));
  const ringInner = new THREE.Mesh(ringInnerGeo, goldMat);
  ringInner.position.set(0, 0.54 + 6.45 * s, -0.18 * s);
  group.add(ringInner);

  // --- 8. 85m SKY-REACHING WARM GOLDEN LIGHT BEACON ---
  const beamH = isReturn ? 68 : 85;
  const beamGeo = trackGeo(new THREE.CylinderGeometry(2.6 * s, 4.8 * s, beamH, 16, 1, true));
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 12.0 * s + beamH * 0.5, 0);
  group.add(beamMesh);

  // --- 9. ROYAL BANNER PLAQUE (512x160 Canvas2D) ---
  const bannerGeo = trackGeo(new THREE.PlaneGeometry(8.4 * s, 2.62 * s));
  const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
  bannerMesh.position.set(0, 0.54 + 13.65 * s, 2.38 * s);
  group.add(bannerMesh);

  return { group, ringOuter, ringInner, vortexMesh, beamMesh };
}

/* ===== EXPLORABLE ALL-SAND EGYPT SAHARA WORLD BUILDER ===== */

export function createEgyptRealm(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createEgyptRealm requires ctx.THREE');

  const scene = ctx.scene || null;
  const groundY = typeof ctx.groundY === 'function' ? ctx.groundY : null;
  const toonFn = typeof ctx.toon === 'function' ? ctx.toon : null;

  // Owned resources for 100% clean dispose()
  const ownedGeos = [];
  const ownedMats = [];
  const ownedTexs = [];

  const trackGeo = (g) => { if (g) { sanitizeGeometry(THREE, g); ownedGeos.push(g); } return g; };
  const trackMat = (m) => { if (m) ownedMats.push(m); return m; };
  const trackTex = (t) => { if (t) ownedTexs.push(t); return t; };

  // --- PROCEDURAL TEXTURES ---
  const saharaSandTex = trackTex(makeSaharaSandTexture(THREE));
  const limestoneTex = trackTex(makeLimestonePyramidTexture(THREE));
  const sandstoneTex = trackTex(makeSandstoneHieroglyphTexture(THREE));
  const graniteTex = trackTex(makeRedGraniteObeliskTexture(THREE));

  const overworldBannerTex = trackTex(makePortalBannerTexture(
    THREE,
    '✦ DIMENSIONAL TELEPORT PORTAL ✦',
    EGYPT_REALM_DEF.portalTitle,
    "Pharaoh's Pyramid Desert · [E] Enter",
    EGYPT_REALM_DEF.hexCss,
    EGYPT_REALM_DEF.secCss
  ));
  const returnBannerTex = trackTex(makePortalBannerTexture(
    THREE,
    '✦ RETURN TO OVERWORLD PORTAL ✦',
    'LEAVE EGYPT DESERT',
    'Return to Mainland · [E] Return',
    '#4ef0c2',
    '#fff0a8'
  ));

  // --- SHARED REALISTIC MATERIALS ---
  const sandTerrainMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: saharaSandTex,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  }));

  const horizonSandMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xe6bc76,
    map: saharaSandTex,
    roughness: 0.92,
    metalness: 0.02,
  }));

  const sandstoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf4dfb4,
    map: sandstoneTex,
    roughness: 0.82,
    metalness: 0.06,
  }));

  const pyramidLimestoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xefd7a8,
    map: limestoneTex,
    roughness: 0.85,
    metalness: 0.04,
  }));

  const khafreCapMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf6e6c4,
    roughness: 0.62,
    metalness: 0.06,
  }));

  const sphinxStoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xdfb97e,
    map: limestoneTex,
    roughness: 0.86,
    metalness: 0.04,
  }));

  const graniteMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xdca48a,
    map: graniteTex,
    roughness: 0.64,
    metalness: 0.14,
  }));

  const polishedGoldMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffce4a,
    emissive: 0x5c3604,
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.86,
  }));

  const darkBronzeMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x3b2d22,
    roughness: 0.42,
    metalness: 0.72,
  }));

  const lapisMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1e4388,
    emissive: 0x0b1c40,
    emissiveIntensity: 0.35,
    roughness: 0.38,
    metalness: 0.45,
  }));

  const palmTrunkMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x7c5432,
    roughness: 0.90,
    metalness: 0.02,
  }));

  const blackBasaltMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x3b332d,
    map: limestoneTex,
    emissive: 0x100b06,
    emissiveIntensity: 0.22,
    roughness: 0.54,
    metalness: 0.26,
  }));

  // Strip PBR-only keys (roughness, metalness, _std) before calling toonFn to guarantee 0 MeshToonMaterial warnings
  function makeToonSafe(color, extra = {}) {
    if (toonFn) {
      const clean = {};
      for (const k in extra) {
        if (k === 'roughness' || k === 'metalness' || k === '_std') continue;
        clean[k] = extra[k];
      }
      return trackMat(toonFn(color, clean));
    }
    const stdOpts = Object.assign({ color, roughness: 0.76 }, extra);
    delete stdOpts._std;
    return trackMat(new THREE.MeshStandardMaterial(stdOpts));
  }

  const palmFrondMat = makeToonSafe(0x3e8c40, { side: THREE.DoubleSide });
  const tentFabricMat = makeToonSafe(0xc43b2b, { side: THREE.DoubleSide });

  const overworldVortexMat = trackMat(createSolarVortexMaterial(THREE, false));
  const returnVortexMat = trackMat(createSolarVortexMaterial(THREE, true));
  const overworldBeamMat = trackMat(createSkyBeamMaterial(THREE, 0xffb830, 0xfff0a8));
  const returnBeamMat = trackMat(createSkyBeamMaterial(THREE, 0x2de0b0, 0xfff0a8));
  const flameMat = trackMat(createFlameMaterial(THREE));
  const oasisWaterMat = trackMat(createOasisWaterMaterial(THREE));
  const skyMat = trackMat(createSaharaSkyMaterial(THREE));

  const overworldBannerMat = trackMat(new THREE.MeshBasicMaterial({
    map: overworldBannerTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const returnBannerMat = trackMat(new THREE.MeshBasicMaterial({
    map: returnBannerTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));

  // --- OVERWORLD PORTAL GROUP (24.6m tall at (-76, owY, 48)) ---
  const owX = EGYPT_REALM_DEF.overworldX;
  const owZ = EGYPT_REALM_DEF.overworldZ;
  const owY = groundY ? groundY(owX, owZ) : 1.6;

  const overworldGate = buildPharaohPylonGate(THREE, {
    scale: 1.0,
    isReturn: false,
    sandstoneMat,
    goldMat: polishedGoldMat,
    graniteMat,
    darkBronzeMat,
    lapisMat,
    flameMat,
    vortexMat: overworldVortexMat,
    beamMat: overworldBeamMat,
    bannerMat: overworldBannerMat,
    trackGeo,
    includeGuardians: true,
  });
  const portalGroup = overworldGate.group;
  portalGroup.name = 'EgyptOverworldPortal';
  portalGroup.position.set(owX, owY, owZ);
  portalGroup.rotation.y = EGYPT_REALM_DEF.overworldFacing;
  portalGroup.visible = true;

  // Soft golden sand drifts hugging the overworld gate stairs so desert sand spills into overworld!
  const driftParts = [];
  for (const side of [-1, 1]) {
    const drift = new THREE.SphereGeometry(4.4, 14, 10);
    drift.scale(1.35, 0.24, 1.55);
    drift.translate(side * 8.6, 0.22, 6.2);
    driftParts.push(drift);
  }
  const owDriftMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, driftParts)), horizonSandMat);
  owDriftMesh.receiveShadow = true;
  portalGroup.add(owDriftMesh);

  // Measure true architectural portal height (excluding 85m sky beam)
  const archBox = new THREE.Box3();
  portalGroup.updateMatrixWorld(true);
  for (let i = 0; i < portalGroup.children.length; i++) {
    const ch = portalGroup.children[i];
    if (ch === overworldGate.beamMesh) continue;
    archBox.expandByObject(ch);
  }
  const measuredPortalHeight = Number.isFinite(archBox.max.y) ? +(archBox.max.y - owY).toFixed(2) : 24.6;

  // --- EXPLORABLE ALL-SAND EGYPT SAHARA REALM GROUP ---
  const centerX = EGYPT_REALM_DEF.centerX;
  const centerZ = EGYPT_REALM_DEF.centerZ;
  const floorY = EGYPT_REALM_DEF.floorY;

  const realmGroup = new THREE.Group();
  realmGroup.name = 'EgyptSaharaRealm';
  realmGroup.position.set(centerX, floorY, centerZ);
  realmGroup.visible = false;

  // 1. BLAZING SAHARA SUN SKY DOME (r = 1,480m — player-centered in update() so sky/sun NEVER clip!)
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1480, 44, 26)), skyMat);
  skyDome.frustumCulled = false;
  realmGroup.add(skyDome);

  // 2A. TIER-1 INNER CRISP 128x128 ROLLING GOLDEN SAND DUNES TERRAIN (360m x 360m)
  const terrainGeo = new THREE.PlaneGeometry(360, 360, 128, 128);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const colCrest = new THREE.Color(0xfff5db);
  const colTrough = new THREE.Color(0xdfba7f);
  const colDeepValley = new THREE.Color(0xd1a360);
  const colWet = new THREE.Color(0xb88a4c);
  const tmpCol = new THREE.Color();

  function shadeSandVertex(lx, lz, ly, outCol) {
    const hT = smoothstep(0.6, 15.0, ly);
    const highErgT = smoothstep(16.0, 48.0, ly);
    outCol.copy(colTrough).lerp(colCrest, hT * 0.78);
    if (highErgT > 0.001) {
      outCol.lerp(colCrest, highErgT * 0.22);
    } else if (ly < 4.0) {
      outCol.lerp(colDeepValley, (1.0 - smoothstep(0.5, 4.0, ly)) * 0.25);
    }
    // Warm moist shoreline sand tint right around all 3 Oasis spring pools
    for (let o = 0; o < OASIS_SPECS.length; o++) {
      const oa = OASIS_SPECS[o];
      const sx = 12.0 / oa.rx;
      const sz = 9.25 / oa.rz;
      const oaD = Math.hypot((lx - oa.x) * 0.88 * sx, (lz - oa.z) * 1.12 * sz);
      if (oaD < 16.5) {
        const wetT = 1.0 - smoothstep(8.5, 16.5, oaD);
        outCol.lerp(colWet, wetT * 0.65);
      }
    }
  }

  for (let i = 0; i < tPos.count; i++) {
    const lx = tPos.getX(i);
    const lz = tPos.getZ(i);
    const r = Math.hypot(lx, lz);
    const ly = localSandHeight(lx, lz);
    // Gently dip outer square corners (r > 173m) underneath outer mesh -> ZERO corner z-fighting!
    const cornerDrop = smoothstep(173, 181, r) * 0.36;
    tPos.setY(i, ly - cornerDrop);

    shadeSandVertex(lx, lz, ly, tmpCol);
    tColors[i * 3] = tmpCol.r;
    tColors[i * 3 + 1] = tmpCol.g;
    tColors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(trackGeo(terrainGeo), sandTerrainMat);
  terrainMesh.receiveShadow = true;
  realmGroup.add(terrainMesh);

  // 2B. TIER-2 OUTER 144x144 MEGA-SAHARA SAND TERRAIN (1,520m x 1,520m, tucked under r < 172m, 4.22x UV repeat!)
  const outerTerrainGeo = new THREE.PlaneGeometry(1520, 1520, 144, 144);
  outerTerrainGeo.rotateX(-Math.PI * 0.5);
  const otPos = outerTerrainGeo.attributes.position;
  const otUv = outerTerrainGeo.attributes.uv;
  const otColors = new Float32Array(otPos.count * 3);
  const uvScaleOuter = 1520 / 360; // ~4.222x so wind-blown sand ripples match crisp inner density!

  for (let i = 0; i < otPos.count; i++) {
    const lx = otPos.getX(i);
    const lz = otPos.getZ(i);
    const r = Math.hypot(lx, lz);
    const ly = localSandHeight(lx, lz);
    // Tucked smoothly underneath inner mesh for r < 172m AND dipped cleanly at outer perimeter under horizon ring
    const innerTuck = (1.0 - smoothstep(168, 175, r)) * 0.18;
    const outerDrop = smoothstep(736, 762, r) * 1.45;
    otPos.setY(i, ly - innerTuck - outerDrop);

    otUv.setXY(i, otUv.getX(i) * uvScaleOuter, otUv.getY(i) * uvScaleOuter);

    shadeSandVertex(lx, lz, ly, tmpCol);
    otColors[i * 3] = tmpCol.r;
    otColors[i * 3 + 1] = tmpCol.g;
    otColors[i * 3 + 2] = tmpCol.b;
  }
  otUv.needsUpdate = true;
  outerTerrainGeo.setAttribute('color', new THREE.BufferAttribute(otColors, 3));
  outerTerrainGeo.computeVertexNormals();
  const outerTerrainMesh = new THREE.Mesh(trackGeo(outerTerrainGeo), sandTerrainMat);
  outerTerrainMesh.receiveShadow = true;
  realmGroup.add(outerTerrainMesh);

  // 3. ENDLESS OUTER HORIZON DUNE RING (r = 725..1,180m in all 360°)
  const ringSegs = 96;
  const ringSteps = 14;
  const hVerts = [];
  const hUvs = [];
  const hIndices = [];
  for (let s = 0; s <= ringSteps; s++) {
    const rad = lerp(725, 1180, s / ringSteps);
    for (let a = 0; a <= ringSegs; a++) {
      const ang = (a / ringSegs) * Math.PI * 2;
      const lx = Math.cos(ang) * rad;
      const lz = Math.sin(ang) * rad;
      const ly = localSandHeight(lx, lz) - (s === 0 ? 0.65 : 0);
      hVerts.push(lx, ly, lz);
      hUvs.push((a / ringSegs) * 16.0, (s / ringSteps) * 1.35);
    }
  }
  for (let s = 0; s < ringSteps; s++) {
    for (let a = 0; a < ringSegs; a++) {
      const i0 = s * (ringSegs + 1) + a;
      const i1 = i0 + 1;
      const i2 = i0 + (ringSegs + 1);
      const i3 = i2 + 1;
      hIndices.push(i0, i2, i1, i1, i2, i3);
    }
  }
  const horizonGeo = new THREE.BufferGeometry();
  horizonGeo.setAttribute('position', new THREE.Float32BufferAttribute(hVerts, 3));
  horizonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hUvs, 2));
  horizonGeo.setIndex(hIndices);
  horizonGeo.computeVertexNormals();
  const horizonMesh = new THREE.Mesh(trackGeo(horizonGeo), horizonSandMat);
  realmGroup.add(horizonMesh);

  // 4. GREAT PYRAMIDS OF GIZA (3 INNER) + COLOSSAL SECOND PYRAMID COMPLEX (3 OUTER: 74m, 48m, 36m)
  const pyramidStoneParts = [];
  const blackBasaltParts = [];
  const khafreCapParts = [];
  const pyramidGoldParts = [];
  const pyramidDoorParts = [];

  for (let i = 0; i < PYRAMID_SPECS.length; i++) {
    const p = PYRAMID_SPECS[i];
    const baseY = p.plateauY - 4.8; // deeply sunk into desert floor -> zero floating!

    if (p.id === 'khufu') {
      // Great Pyramid of Khufu: 50m tall, 74m x 74m base with stepped limestone body + electrum apex
      const bodyH = 44.2;
      const topW = p.base * ((p.height - bodyH) / p.height);
      const body = createSquarePyramidGeo(THREE, p.base + 5.8, topW, bodyH + 4.8);
      body.translate(p.x, baseY + (bodyH + 4.8) * 0.5, p.z);
      pyramidStoneParts.push(body);

      for (let st = 0; st < 3; st++) {
        const ledgeW = p.base - st * 3.8;
        const ledge = new THREE.BoxGeometry(ledgeW, 1.4, ledgeW);
        ledge.translate(p.x, p.plateauY + 0.7 + st * 1.4, p.z);
        pyramidStoneParts.push(ledge);
      }

      const entZ = p.z + p.base * 0.5 - 1.2;
      for (const side of [-1, 1]) {
        const pylon = createTaperedBoxGeo(THREE, 4.4, 5.8, 3.4, 4.6, 11.2);
        pylon.translate(p.x + side * 5.4, p.plateauY + 5.6, entZ + 2.2);
        pyramidStoneParts.push(pylon);
      }
      const entLintel = new THREE.BoxGeometry(14.8, 2.8, 5.2);
      entLintel.translate(p.x, p.plateauY + 10.6, entZ + 2.2);
      pyramidStoneParts.push(entLintel);
      for (const side of [-1, 1]) {
        const chev = new THREE.BoxGeometry(5.6, 1.5, 4.4);
        chev.rotateZ(side * -0.48);
        chev.translate(p.x + side * 2.1, p.plateauY + 13.0, entZ + 2.2);
        pyramidStoneParts.push(chev);
      }

      const kDoor = new THREE.BoxGeometry(5.6, 8.2, 2.2);
      kDoor.translate(p.x, p.plateauY + 4.1, p.z + 37 - 0.5);
      pyramidDoorParts.push(kDoor);

      const cap = createSquarePyramidGeo(THREE, topW + 0.25, 0.02, p.height - bodyH);
      cap.translate(p.x, p.plateauY + bodyH + (p.height - bodyH) * 0.5, p.z);
      pyramidGoldParts.push(cap);
    } else if (p.id === 'khafre') {
      const bodyH = 26.2;
      const topW = p.base * ((p.height - bodyH) / p.height);
      const body = createSquarePyramidGeo(THREE, p.base + 5.0, topW, bodyH + 4.8);
      body.translate(p.x, baseY + (bodyH + 4.8) * 0.5, p.z);
      pyramidStoneParts.push(body);

      const cap = createSquarePyramidGeo(THREE, topW + 0.35, 0.02, p.height - bodyH);
      cap.translate(p.x, p.plateauY + bodyH + (p.height - bodyH) * 0.5, p.z);
      khafreCapParts.push(cap);
    } else if (p.id === 'menkaure') {
      const bodyH = 21.4;
      const topW = p.base * ((p.height - bodyH) / p.height);
      const body = createSquarePyramidGeo(THREE, p.base + 4.2, topW, bodyH + 4.8);
      body.translate(p.x, baseY + (bodyH + 4.8) * 0.5, p.z);
      pyramidStoneParts.push(body);

      const chapel = new THREE.BoxGeometry(8.5, 4.4, 5.2);
      chapel.translate(p.x, p.plateauY + 2.2, p.z + p.base * 0.5 + 1.8);
      pyramidStoneParts.push(chapel);

      const cap = createSquarePyramidGeo(THREE, topW + 0.18, 0.02, p.height - bodyH);
      cap.translate(p.x, p.plateauY + bodyH + (p.height - bodyH) * 0.5, p.z);
      pyramidGoldParts.push(cap);
    } else if (p.id === 'royal_step') {
      // Colossal 74m-tall, 104m x 104m Black-Gold Royal Step Pharaoh Pyramid on NW Horizon Dunes!
      // Deep buried foundation skirt
      const skirt = createSquarePyramidGeo(THREE, 114, 105, 6.2);
      skirt.translate(p.x, p.plateauY - 3.0, p.z);
      blackBasaltParts.push(skirt);

      // 6 colossal stepped obsidian-basalt tiers (y = 0 .. 64m) crowned with gleaming golden frieze bands
      const tiers = [
        { bw: 104, tw: 96, y0: 0.0,  h: 12.5 },
        { bw:  88, tw: 81, y0: 12.5, h: 11.5 },
        { bw:  72, tw: 66, y0: 24.0, h: 11.0 },
        { bw:  56, tw: 51, y0: 35.0, h: 10.5 },
        { bw:  40, tw: 36, y0: 45.5, h: 10.0 },
        { bw:  26, tw: 22, y0: 55.5, h:  8.5 },
      ];
      for (let t = 0; t < tiers.length; t++) {
        const tr = tiers[t];
        const tierGeo = createSquarePyramidGeo(THREE, tr.bw, tr.tw, tr.h);
        tierGeo.translate(p.x, p.plateauY + tr.y0 + tr.h * 0.5, p.z);
        blackBasaltParts.push(tierGeo);

        // Gleaming royal gold cornice trim band crowning each massive step!
        const goldBand = new THREE.BoxGeometry(tr.tw + 0.9, 0.95, tr.tw + 0.9);
        goldBand.translate(p.x, p.plateauY + tr.y0 + tr.h - 0.3, p.z);
        pyramidGoldParts.push(goldBand);
      }

      // Colossal 10m-tall gleaming golden electrum pyramidion apex (y = 64 .. 74m!)
      const apex = createSquarePyramidGeo(THREE, 17.5, 0.04, 10.0);
      apex.translate(p.x, p.plateauY + 64.0 + 5.0, p.z);
      pyramidGoldParts.push(apex);

      // Monumental South Black-Gold Mortuary Entrance Pylon facing Spawn & Giza!
      const entZ = p.z + p.base * 0.5 + 1.5;
      for (const side of [-1, 1]) {
        const pylon = createTaperedBoxGeo(THREE, 6.2, 7.6, 4.6, 5.8, 16.5);
        pylon.translate(p.x + side * 7.6, p.plateauY + 8.25, entZ + 2.8);
        blackBasaltParts.push(pylon);

        const pylonTrim = new THREE.BoxGeometry(5.1, 0.75, 6.2);
        pylonTrim.translate(p.x + side * 7.6, p.plateauY + 16.6, entZ + 2.8);
        pyramidGoldParts.push(pylonTrim);
      }
      const entLintel = new THREE.BoxGeometry(20.6, 3.6, 6.4);
      entLintel.translate(p.x, p.plateauY + 14.2, entZ + 2.8);
      blackBasaltParts.push(entLintel);
      const entSun = new THREE.SphereGeometry(1.85, 14, 10);
      entSun.scale(1, 1, 0.45);
      entSun.translate(p.x, p.plateauY + 14.4, entZ + 6.1);
      pyramidGoldParts.push(entSun);

      const royalDoor = new THREE.BoxGeometry(8.2, 11.4, 2.8);
      royalDoor.translate(p.x, p.plateauY + 5.7, entZ + 0.8);
      pyramidDoorParts.push(royalDoor);
    } else if (p.id === 'dashur_ne') {
      // Tall Companion Sand Pyramid NE (48m tall, 68m x 68m base) with smooth limestone upper casing + gold tip!
      const bodyH = 34.0;
      const capH = 10.5;
      const goldH = p.height - bodyH - capH;
      const midW = p.base * ((p.height - bodyH) / p.height);
      const topW = p.base * (goldH / p.height);

      const body = createSquarePyramidGeo(THREE, p.base + 6.0, midW, bodyH + 4.8);
      body.translate(p.x, baseY + (bodyH + 4.8) * 0.5, p.z);
      pyramidStoneParts.push(body);

      const upper = createSquarePyramidGeo(THREE, midW + 0.35, topW, capH);
      upper.translate(p.x, p.plateauY + bodyH + capH * 0.5, p.z);
      khafreCapParts.push(upper);

      const tip = createSquarePyramidGeo(THREE, topW + 0.25, 0.03, goldH);
      tip.translate(p.x, p.plateauY + bodyH + capH + goldH * 0.5, p.z);
      pyramidGoldParts.push(tip);

      // South mortuary offering chapel & doorway
      const chapel = new THREE.BoxGeometry(12.5, 6.8, 7.2);
      chapel.translate(p.x, p.plateauY + 3.4, p.z + p.base * 0.5 + 2.2);
      pyramidStoneParts.push(chapel);
      const neDoor = new THREE.BoxGeometry(4.4, 5.2, 1.8);
      neDoor.translate(p.x, p.plateauY + 2.6, p.z + p.base * 0.5 + 5.4);
      pyramidDoorParts.push(neDoor);
    } else {
      // Tall Companion Sand Pyramid SW (36m tall, 54m x 54m base) with stepped courses & golden apex!
      const bodyH = 31.2;
      const topW = p.base * ((p.height - bodyH) / p.height);
      const body = createSquarePyramidGeo(THREE, p.base + 5.6, topW, bodyH + 4.8);
      body.translate(p.x, baseY + (bodyH + 4.8) * 0.5, p.z);
      pyramidStoneParts.push(body);

      for (let st = 0; st < 2; st++) {
        const ledgeW = p.base - st * 4.2;
        const ledge = new THREE.BoxGeometry(ledgeW, 1.6, ledgeW);
        ledge.translate(p.x, p.plateauY + 0.8 + st * 1.6, p.z);
        pyramidStoneParts.push(ledge);
      }

      const chapel = new THREE.BoxGeometry(7.2, 5.4, 11.2);
      chapel.translate(p.x + p.base * 0.5 + 2.0, p.plateauY + 2.7, p.z);
      pyramidStoneParts.push(chapel);
      const swDoor = new THREE.BoxGeometry(1.8, 4.2, 3.8);
      swDoor.translate(p.x + p.base * 0.5 + 5.2, p.plateauY + 2.1, p.z);
      pyramidDoorParts.push(swDoor);

      const tip = createSquarePyramidGeo(THREE, topW + 0.22, 0.03, p.height - bodyH);
      tip.translate(p.x, p.plateauY + bodyH + (p.height - bodyH) * 0.5, p.z);
      pyramidGoldParts.push(tip);
    }
  }

  const pyramidsMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, pyramidStoneParts)), pyramidLimestoneMat);
  pyramidsMesh.castShadow = true;
  pyramidsMesh.receiveShadow = true;
  realmGroup.add(pyramidsMesh);

  const khafreCapMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, khafreCapParts)), khafreCapMat);
  khafreCapMesh.castShadow = true;
  realmGroup.add(khafreCapMesh);

  const pyramidGoldMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, pyramidGoldParts)), polishedGoldMat);
  realmGroup.add(pyramidGoldMesh);

  const pyramidDoorsMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, pyramidDoorParts)), darkBronzeMat);
  realmGroup.add(pyramidDoorsMesh);

  // 5. THE GREAT SPHINX OF GIZA (24m long x 14m tall at (+22, y, -16))
  const sphinxGroup = new THREE.Group();
  sphinxGroup.position.set(SPHINX_SPEC.x, SPHINX_SPEC.plateauY, SPHINX_SPEC.z);
  sphinxGroup.rotation.y = SPHINX_SPEC.yaw;

  const spStoneParts = [];
  const spLapisParts = [];
  const spGoldParts = [];

  // Deep bedrock plinth (25m long x 11m wide)
  const spPlinth = createTaperedBoxGeo(THREE, 12.2, 25.0, 11.2, 23.6, 2.8);
  spPlinth.translate(0, -0.4, 0.6);
  spStoneParts.push(spPlinth);

  // Reclining lion torso & muscular haunches
  const spBody = createTaperedBoxGeo(THREE, 7.6, 13.8, 6.2, 11.6, 5.8);
  spBody.translate(0, 3.6, -2.6);
  spStoneParts.push(spBody);

  // Rounded back & hindquarters
  const spHaunch = new THREE.SphereGeometry(4.1, 14, 10);
  spHaunch.scale(1.02, 0.86, 1.35);
  spHaunch.translate(0, 4.4, -7.2);
  spStoneParts.push(spHaunch);

  // Curled stone tail hugging right flank
  const spTail = new THREE.CylinderGeometry(0.65, 0.75, 7.2, 8);
  spTail.rotateX(Math.PI * 0.5);
  spTail.translate(4.1, 1.65, -5.8);
  spStoneParts.push(spTail);

  // Colossal extended front paws (10m long reaching toward +Z)
  for (const side of [-1, 1]) {
    const pawShaft = createTaperedBoxGeo(THREE, 2.25, 10.4, 1.85, 9.8, 2.25);
    pawShaft.translate(side * 3.25, 1.95, 6.8);
    spStoneParts.push(pawShaft);
    // Sculpted lion knuckles at tips
    const pawTip = new THREE.SphereGeometry(1.35, 10, 8);
    pawTip.scale(1.0, 0.72, 1.25);
    pawTip.translate(side * 3.25, 1.65, 11.6);
    spStoneParts.push(pawTip);
  }

  // Dream Stele Shrine nestled between the Sphinx's colossal paws
  const steleBase = new THREE.BoxGeometry(2.8, 0.9, 1.5);
  steleBase.translate(0, 1.35, 6.6);
  spStoneParts.push(steleBase);
  const steleSlab = new THREE.BoxGeometry(2.1, 3.4, 0.65);
  steleSlab.translate(0, 3.25, 6.6);
  spStoneParts.push(steleSlab);
  const steleArch = new THREE.CylinderGeometry(1.05, 1.05, 0.65, 12);
  steleArch.rotateX(Math.PI * 0.5);
  steleArch.translate(0, 4.95, 6.6);
  spStoneParts.push(steleArch);

  const steleGold = new THREE.BoxGeometry(1.55, 2.6, 0.74);
  steleGold.translate(0, 3.5, 6.6);
  spGoldParts.push(steleGold);

  // Broad royal chest & proud neck
  const spChest = createTaperedBoxGeo(THREE, 6.4, 5.2, 4.4, 4.2, 4.8);
  spChest.translate(0, 7.2, 2.6);
  spStoneParts.push(spChest);

  // Sculpted weathered sandstone Pharaoh head & regal face
  const spHead = new THREE.BoxGeometry(3.5, 4.2, 3.7);
  spHead.translate(0, 11.2, 3.2);
  spStoneParts.push(spHead);
  // Brow ridge, cheekbones, chin
  const spBrow = new THREE.BoxGeometry(3.2, 0.55, 0.6);
  spBrow.translate(0, 12.15, 5.0);
  spStoneParts.push(spBrow);
  const spNose = new THREE.BoxGeometry(0.62, 1.05, 0.55);
  spNose.translate(0, 11.35, 5.12);
  spStoneParts.push(spNose);
  const spLips = new THREE.BoxGeometry(1.45, 0.42, 0.45);
  spLips.translate(0, 10.45, 5.05);
  spStoneParts.push(spLips);

  // Royal Striped Lapis-Blue & Gold Nemes Pharaoh Headdress (reaching 14.3m tall!)
  const nemesCrown = createTaperedBoxGeo(THREE, 5.8, 4.4, 4.5, 3.8, 1.8);
  nemesCrown.translate(0, 13.4, 2.8);
  spLapisParts.push(nemesCrown);

  for (const side of [-1, 1]) {
    // Broad flaring Nemes side wings
    const wing = createTaperedBoxGeo(THREE, 2.2, 2.4, 1.5, 3.2, 5.2);
    wing.rotateZ(side * 0.14);
    wing.translate(side * 2.65, 11.0, 2.65);
    spLapisParts.push(wing);

    // Front chest lappets
    const lappet = createTaperedBoxGeo(THREE, 1.15, 0.9, 1.35, 1.0, 3.6);
    lappet.translate(side * 1.95, 8.2, 4.6);
    spLapisParts.push(lappet);

    // Horizontal gleaming gold Nemes stripes along the flared headdress wings
    for (let st = 0; st < 5; st++) {
      const stripe = new THREE.BoxGeometry(2.15, 0.28, 2.55);
      stripe.translate(side * 2.65, 9.1 + st * 0.92, 2.75);
      spGoldParts.push(stripe);
    }
  }

  // Royal Uraeus Cobra on forehead + braided Pharaoh ceremonial beard
  const uraeus = new THREE.CylinderGeometry(0.24, 0.36, 1.65, 8);
  uraeus.translate(0, 13.5, 5.05);
  spGoldParts.push(uraeus);
  const uraeusHood = new THREE.SphereGeometry(0.45, 10, 8);
  uraeusHood.scale(1.1, 1.3, 0.6);
  uraeusHood.translate(0, 14.1, 5.12);
  spGoldParts.push(uraeusHood);

  const beard = createTaperedBoxGeo(THREE, 0.72, 0.62, 0.56, 0.56, 2.6);
  beard.rotateX(0.16);
  beard.translate(0, 8.85, 5.05);
  spGoldParts.push(beard);

  const spStoneMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, spStoneParts)), sphinxStoneMat);
  spStoneMesh.castShadow = true;
  spStoneMesh.receiveShadow = true;
  sphinxGroup.add(spStoneMesh);

  const spLapisMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, spLapisParts)), lapisMat);
  spLapisMesh.castShadow = true;
  sphinxGroup.add(spLapisMesh);

  const spGoldMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, spGoldParts)), polishedGoldMat);
  sphinxGroup.add(spGoldMesh);

  realmGroup.add(sphinxGroup);

  // 6. AVENUE OF OBELISKS + OUTER DUNE-CREST & MONUMENT OBELISKS (28 TOTAL) & 36 BLAZING FIRE-BRAZIERS
  const avenueObeliskSpots = [];
  const avenueZ = [34, 24, 14, 4, -6, -16];
  for (let i = 0; i < avenueZ.length; i++) {
    const az = avenueZ[i];
    const tall = i % 2 === 0;
    avenueObeliskSpots.push({ x: -11.2, z: az, h: tall ? 11.4 : 8.6 });
    avenueObeliskSpots.push({ x:  11.2, z: az, h: tall ? 11.4 : 8.6 });
  }

  // Transform helper for Colossi of Memnon local avenue spots
  const mmCos = Math.cos(MEMNON_SPEC.yaw);
  const mmSin = Math.sin(MEMNON_SPEC.yaw);
  const memnonToLocal = (mx, mz) => ({
    x: MEMNON_SPEC.x + mx * mmCos + mz * mmSin,
    z: MEMNON_SPEC.z - mx * mmSin + mz * mmCos,
  });

  // 16 Towering Outer Obelisks flanking Memnon Avenue, Grand Karnak, Black-Gold Royal Pyramid & Distant Dune Crests!
  const memOb1 = memnonToLocal(-18, 22);
  const memOb2 = memnonToLocal( 18, 22);
  const memOb3 = memnonToLocal(-18, 42);
  const memOb4 = memnonToLocal( 18, 42);
  const outerObeliskSpecs = [
    // Colossi of Memnon dune avenue (4)
    { x: memOb1.x, z: memOb1.z, h: 15.5 },
    { x: memOb2.x, z: memOb2.z, h: 15.5 },
    { x: memOb3.x, z: memOb3.z, h: 13.0 },
    { x: memOb4.x, z: memOb4.z, h: 13.0 },
    // Grand Karnak East Pylon ceremonial forecourt (4)
    { x: -192, z: 48, h: 16.0 },
    { x: -192, z: 72, h: 16.0 },
    { x: -174, z: 46, h: 12.8 },
    { x: -174, z: 74, h: 12.8 },
    // Colossal Black-Gold Royal Step Pyramid south causeway (4)
    { x: -276, z: -272, h: 17.5 },
    { x: -244, z: -272, h: 17.5 },
    { x: -276, z: -246, h: 14.0 },
    { x: -244, z: -246, h: 14.0 },
    // Distant Sahara Dune-Crest Landmarks (4)
    { x:  455, z: -210, h: 16.5 },
    { x: -470, z: -250, h: 16.5 },
    { x:  380, z:  320, h: 15.5 },
    { x: -110, z:  455, h: 15.5 },
  ];
  for (let i = 0; i < outerObeliskSpecs.length; i++) {
    avenueObeliskSpots.push(outerObeliskSpecs[i]);
  }

  // InstancedMesh for all 28 Red-Granite Obelisk Shafts
  const unitShaftGeo = trackGeo(createTaperedBoxGeo(THREE, 1.42, 1.42, 0.76, 0.76, 1.0));
  unitShaftGeo.translate(0, 0.5, 0);
  const obShaftInst = new THREE.InstancedMesh(unitShaftGeo, graniteMat, avenueObeliskSpots.length);
  obShaftInst.castShadow = true;
  obShaftInst.receiveShadow = true;

  // InstancedMesh for all 28 Gleaming Golden Pyramidion Caps
  const unitTipGeo = trackGeo(createSquarePyramidGeo(THREE, 0.80, 0.02, 1.65));
  unitTipGeo.translate(0, 0.825, 0);
  const obTipInst = new THREE.InstancedMesh(unitTipGeo, polishedGoldMat, avenueObeliskSpots.length);

  // Merged sandstone pedestals + weathered royal processional flagstones along the avenue
  const aveStoneParts = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < avenueObeliskSpots.length; i++) {
    const ob = avenueObeliskSpots[i];
    const gy = localSandHeight(ob.x, ob.z);

    // Pedestal deeply grounded into sand
    const ped = createTaperedBoxGeo(THREE, 2.35, 2.35, 1.85, 1.85, 3.0);
    ped.translate(ob.x, gy - 0.05, ob.z);
    aveStoneParts.push(ped);

    dummy.position.set(ob.x, gy + 1.4, ob.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, ob.h, 1);
    dummy.updateMatrix();
    obShaftInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(ob.x, gy + 1.4 + ob.h, ob.z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    obTipInst.setMatrixAt(i, dummy.matrix);
  }
  obShaftInst.instanceMatrix.needsUpdate = true;
  obTipInst.instanceMatrix.needsUpdate = true;
  realmGroup.add(obShaftInst);
  realmGroup.add(obTipInst);

  // Half-sand-drifted weathered limestone processional slabs from Return Portal to Khufu approach
  const rngAve = mulberry32(31415);
  for (let z = 50; z >= -20; z -= 4.2) {
    const gy = localSandHeight(0, z);
    const slab = new THREE.BoxGeometry(7.2 + (rngAve() - 0.5) * 1.4, 0.34, 3.1);
    slab.rotateY((rngAve() - 0.5) * 0.04);
    slab.translate((rngAve() - 0.5) * 0.5, gy - 0.08, z);
    aveStoneParts.push(slab);
  }
  const aveStoneMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, aveStoneParts)), sandstoneMat);
  aveStoneMesh.receiveShadow = true;
  realmGroup.add(aveStoneMesh);

  // 36 Blazing Bronze Fire-Braziers (12 Giza Avenue + 24 Outer Monuments, Oases & Dune Trails)
  const aveBrazierSpots = [];
  for (let i = 0; i < avenueZ.length; i++) {
    const bz = avenueZ[i] + 4.8;
    aveBrazierSpots.push({ x: -7.6, z: bz });
    aveBrazierSpots.push({ x:  7.6, z: bz });
  }
  const memBr1 = memnonToLocal(-11, 14);
  const memBr2 = memnonToLocal( 11, 14);
  const memBr3 = memnonToLocal(-11, 32);
  const memBr4 = memnonToLocal( 11, 32);
  const outerBrazierSpecs = [
    // Colossi of Memnon avenue (4)
    memBr1, memBr2, memBr3, memBr4,
    // Grand Karnak entry pylons & sacred courtyard (6)
    { x: -198, z: 53 }, { x: -198, z: 67 },
    { x: -214, z: 54 }, { x: -214, z: 66 },
    { x: -266, z: 54 }, { x: -266, z: 66 },
    // Royal Black-Gold Step Pyramid mortuary portico & causeway (6)
    { x: -268, z: -279 }, { x: -252, z: -279 },
    { x: -269, z: -260 }, { x: -251, z: -260 },
    { x: -269, z: -236 }, { x: -251, z: -236 },
    // Companion Pyramids NE & SW entrances (4)
    { x:  272, z: -318 }, { x:  288, z: -318 },
    { x: -306, z:  173 }, { x: -306, z:  187 },
    // Distant Western & Southern Oasis Nomad Camps (4)
    { x: -332, z: -112 }, { x: -292, z: -130 },
    { x:  168, z:  272 }, { x:  212, z:  298 },
  ];
  for (let i = 0; i < outerBrazierSpecs.length; i++) {
    aveBrazierSpots.push(outerBrazierSpecs[i]);
  }

  const brazierUnitParts = [
    (() => { const p = createTaperedBoxGeo(THREE, 1.05, 1.05, 0.72, 0.72, 1.85); p.translate(0, 0.45, 0); return p; })(),
    (() => { const b = new THREE.CylinderGeometry(0.68, 0.34, 0.52, 10); b.translate(0, 1.62, 0); return b; })(),
  ];
  const brazierUnitGeo = trackGeo(mergeBufferGeometries(THREE, brazierUnitParts));
  const brazierInst = new THREE.InstancedMesh(brazierUnitGeo, darkBronzeMat, aveBrazierSpots.length);
  const aveFlameParts = [];
  for (let i = 0; i < aveBrazierSpots.length; i++) {
    const b = aveBrazierSpots[i];
    const gy = localSandHeight(b.x, b.z);
    dummy.position.set(b.x, gy, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    brazierInst.setMatrixAt(i, dummy.matrix);

    for (let k = 0; k < 2; k++) {
      const fp = new THREE.PlaneGeometry(1.08, 1.62, 2, 4);
      fp.rotateY(k * Math.PI * 0.5 + 0.35);
      fp.translate(b.x, gy + 2.45, b.z);
      aveFlameParts.push(fp);
    }
  }
  brazierInst.instanceMatrix.needsUpdate = true;
  realmGroup.add(brazierInst);
  realmGroup.add(new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, aveFlameParts)), flameMat));

  // 7A. HALF-BURIED WEST DUNES RUINS (-56, +12) — preserved intact!
  const ruinsParts = [];
  const ruinsGoldParts = [];
  const ruinsColumns = [];
  const rngRuins = mulberry32(77123);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const rx = RUINS_SPEC.x + (col - 1.5) * 8.4;
      const rz = RUINS_SPEC.z + (row - 1.0) * 9.2;
      const gy = localSandHeight(rx, rz);
      const intact = (row === 1 && col < 3) || (row === 0 && col === 1);
      const colH = intact ? 12.6 : (6.8 + rngRuins() * 4.4);
      const tiltX = intact ? 0 : (rngRuins() - 0.5) * 0.34;
      const tiltZ = intact ? 0 : (rngRuins() - 0.5) * 0.36;

      ruinsColumns.push({ x: rx, z: rz, r: 1.35 });

      const shaft = new THREE.CylinderGeometry(1.05, 1.24, colH + 3.0, 12);
      shaft.translate(0, (colH - 3.0) * 0.5, 0);
      shaft.rotateX(tiltX);
      shaft.rotateZ(tiltZ);
      shaft.translate(rx, gy, rz);
      ruinsParts.push(shaft);

      if (intact || rngRuins() > 0.45) {
        const cap = new THREE.CylinderGeometry(1.95, 1.08, 1.65, 12);
        cap.translate(0, colH + 0.4, 0);
        cap.rotateX(tiltX);
        cap.rotateZ(tiltZ);
        cap.translate(rx, gy, rz);
        ruinsParts.push(cap);

        const abacus = new THREE.BoxGeometry(2.5, 0.55, 2.5);
        abacus.translate(0, colH + 1.48, 0);
        abacus.rotateX(tiltX);
        abacus.rotateZ(tiltZ);
        abacus.translate(rx, gy, rz);
        ruinsParts.push(abacus);
      }
    }
  }
  const archY = Math.max(
    localSandHeight(RUINS_SPEC.x - 12.6, RUINS_SPEC.z),
    localSandHeight(RUINS_SPEC.x + 4.2, RUINS_SPEC.z)
  );
  const archBeam = new THREE.BoxGeometry(19.4, 2.0, 2.3);
  archBeam.translate(RUINS_SPEC.x - 4.2, archY + 13.9, RUINS_SPEC.z);
  ruinsParts.push(archBeam);

  const wallY = localSandHeight(RUINS_SPEC.x - 15, RUINS_SPEC.z + 11);
  const ruinWall = createTaperedBoxGeo(THREE, 14.5, 2.6, 12.8, 2.0, 9.6);
  ruinWall.rotateZ(-0.18);
  ruinWall.rotateY(0.28);
  ruinWall.translate(RUINS_SPEC.x - 14, wallY + 2.4, RUINS_SPEC.z + 11);
  ruinsParts.push(ruinWall);

  const fallenDisc = new THREE.CylinderGeometry(1.75, 1.75, 0.42, 16);
  fallenDisc.rotateX(1.12);
  fallenDisc.rotateZ(0.35);
  fallenDisc.translate(RUINS_SPEC.x + 11, localSandHeight(RUINS_SPEC.x + 11, RUINS_SPEC.z + 7) + 0.55, RUINS_SPEC.z + 7);
  ruinsGoldParts.push(fallenDisc);

  const ruinsMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, ruinsParts)), sandstoneMat);
  ruinsMesh.castShadow = true;
  ruinsMesh.receiveShadow = true;
  realmGroup.add(ruinsMesh);

  // 7B. GRAND KARNAK HYPOSTYLE TEMPLE COMPLEX AT (-240, +60): 32 LOTUS COLUMNS, TWIN PYLONS & SACRED COURT!
  const karnakParts = [];
  const karnakColumns = [];
  const karnakPylonAabbs = [];
  const rngKarnak = mulberry32(64019);

  // Twin Carved Temple Entry Pylons facing East (+X toward Giza!)
  const knPylonX = KARNAK_SPEC.x + 36;
  const knBaseY = KARNAK_SPEC.plateauY;
  for (const side of [-1, 1]) {
    const pz = KARNAK_SPEC.z + side * 12.0;
    const pyTower = createTaperedBoxGeo(THREE, 5.8, 12.4, 4.2, 9.8, 17.5);
    pyTower.translate(knPylonX, knBaseY + 7.2, pz);
    karnakParts.push(pyTower);

    const pyCornice = createTaperedBoxGeo(THREE, 4.4, 10.0, 5.4, 11.4, 1.25);
    pyCornice.translate(knPylonX, knBaseY + 16.5, pz);
    karnakParts.push(pyCornice);

    const pyTrim = new THREE.BoxGeometry(5.6, 0.45, 11.6);
    pyTrim.translate(knPylonX, knBaseY + 17.3, pz);
    ruinsGoldParts.push(pyTrim);

    karnakPylonAabbs.push({ cx: knPylonX, cz: pz, hx: 3.1, hz: 6.3 });
  }
  // Monumental Gateway Lintel spanning the Karnak Entry Pylons (central 11m portal wide open!)
  const knLintel = new THREE.BoxGeometry(5.0, 3.0, 14.8);
  knLintel.translate(knPylonX, knBaseY + 12.8, KARNAK_SPEC.z);
  karnakParts.push(knLintel);
  const knSunDisc = new THREE.SphereGeometry(1.45, 14, 10);
  knSunDisc.scale(0.45, 1.0, 1.0);
  knSunDisc.translate(knPylonX + 2.6, knBaseY + 13.0, KARNAK_SPEC.z);
  ruinsGoldParts.push(knSunDisc);

  // 32 Massive Lotus-Capital Carved Sandstone Columns (4 rows x 8 columns, wide 13m central sacred nave!)
  const knRowsZ = [-16.5, -6.5, 6.5, 16.5];
  for (let rIdx = 0; rIdx < 4; rIdx++) {
    const isNave = rIdx === 1 || rIdx === 2;
    const rz = KARNAK_SPEC.z + knRowsZ[rIdx];
    for (let cIdx = 0; cIdx < 8; cIdx++) {
      const rx = KARNAK_SPEC.x - 28 + cIdx * 8.0;
      const gy = localSandHeight(rx, rz);
      // Central nave stays mostly towering (16.8m), outer aisles mix towering & broken half-buried columns!
      const broken = isNave ? ((cIdx === 2 && rIdx === 1) || (cIdx === 6 && rIdx === 2)) : (rngKarnak() < 0.48);
      const colH = broken ? (7.2 + rngKarnak() * 5.2) : (isNave ? 16.6 : 13.4);
      const tiltX = broken ? (rngKarnak() - 0.5) * 0.24 : 0;
      const tiltZ = broken ? (rngKarnak() - 0.5) * 0.26 : 0;

      karnakColumns.push({ x: rx, z: rz, r: isNave ? 1.55 : 1.35 });

      const rBot = isNave ? 1.48 : 1.28;
      const rTop = isNave ? 1.24 : 1.08;
      const shaft = new THREE.CylinderGeometry(rTop, rBot, colH + 3.8, 12);
      shaft.translate(0, (colH - 3.8) * 0.5, 0);
      shaft.rotateX(tiltX);
      shaft.rotateZ(tiltZ);
      shaft.translate(rx, gy, rz);
      karnakParts.push(shaft);

      if (!broken || rngKarnak() > 0.55) {
        // Flared Egyptian Lotus/Papyrus Bell Capital
        const cap = new THREE.CylinderGeometry(rTop * 1.88, rTop * 1.02, 1.95, 12);
        cap.translate(0, colH + 0.55, 0);
        cap.rotateX(tiltX);
        cap.rotateZ(tiltZ);
        cap.translate(rx, gy, rz);
        karnakParts.push(cap);

        const abacus = new THREE.BoxGeometry(rTop * 2.25, 0.65, rTop * 2.25);
        abacus.translate(0, colH + 1.82, 0);
        abacus.rotateX(tiltX);
        abacus.rotateZ(tiltZ);
        abacus.translate(rx, gy, rz);
        karnakParts.push(abacus);
      }
    }
  }
  // Carved Stone Architrave Beams bridging intact stretches of the central nave
  for (const navZ of [-6.5, 6.5]) {
    const beam1 = new THREE.BoxGeometry(26.5, 2.2, 2.5);
    beam1.translate(KARNAK_SPEC.x + 12.0, knBaseY + 18.8, KARNAK_SPEC.z + navZ);
    karnakParts.push(beam1);

    const beam2 = new THREE.BoxGeometry(18.5, 2.2, 2.5);
    beam2.translate(KARNAK_SPEC.x - 20.0, knBaseY + 18.8, KARNAK_SPEC.z + navZ);
    karnakParts.push(beam2);
  }
  // Sacred Courtyard Enclosing Ruined Sandstone Walls (North, South, West)
  for (const side of [-1, 1]) {
    const wall = createTaperedBoxGeo(THREE, 68.0, 2.6, 66.0, 1.9, 6.4);
    wall.translate(KARNAK_SPEC.x, knBaseY + 2.2, KARNAK_SPEC.z + side * 24.5);
    karnakParts.push(wall);
  }
  const westWall = createTaperedBoxGeo(THREE, 2.8, 50.0, 2.0, 48.0, 8.6);
  westWall.translate(KARNAK_SPEC.x - 36.5, knBaseY + 3.2, KARNAK_SPEC.z);
  karnakParts.push(westWall);

  // Obsidian-and-Gold Sacred Solar Barque Sanctuary Altar at West End of Karnak Nave
  const altarX = KARNAK_SPEC.x - 32.5;
  const altarZ = KARNAK_SPEC.z;
  const altarY = localSandHeight(altarX, altarZ);
  const altarBase = createTaperedBoxGeo(THREE, 5.2, 7.6, 4.2, 6.4, 3.2);
  altarBase.translate(altarX, altarY + 1.1, altarZ);
  blackBasaltParts.push(altarBase);
  const altarSun = new THREE.SphereGeometry(1.45, 14, 10);
  altarSun.translate(altarX, altarY + 4.3, altarZ);
  ruinsGoldParts.push(altarSun);

  const blackBasaltMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, blackBasaltParts)), blackBasaltMat);
  blackBasaltMesh.castShadow = true;
  blackBasaltMesh.receiveShadow = true;
  realmGroup.add(blackBasaltMesh);

  const karnakStoneMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, karnakParts)), sandstoneMat);
  karnakStoneMesh.castShadow = true;
  karnakStoneMesh.receiveShadow = true;
  realmGroup.add(karnakStoneMesh);

  // 7C. TWIN COLOSSAL SEATED PHARAOH STATUES (COLOSSI OF MEMNON, 36m TALL!) AT (+260, -140)
  const memnonGroup = new THREE.Group();
  memnonGroup.position.set(MEMNON_SPEC.x, MEMNON_SPEC.plateauY, MEMNON_SPEC.z);
  memnonGroup.rotation.y = MEMNON_SPEC.yaw;

  const mmStoneParts = [];
  const mmLapisParts = [];
  const mmGoldParts = [];
  const memnonLocalCenters = [-16.0, 16.0];

  for (let sIdx = 0; sIdx < memnonLocalCenters.length; sIdx++) {
    const cx = memnonLocalCenters[sIdx];

    // Deep buried foundation skirt (-4.5 .. 0.0) + stepped monumental pedestal (0.0 .. 4.4m)
    const skirt = new THREE.BoxGeometry(12.4, 4.6, 16.0);
    skirt.translate(cx, -2.2, 0.5);
    mmStoneParts.push(skirt);

    const ped1 = createTaperedBoxGeo(THREE, 11.4, 15.0, 10.6, 14.2, 2.4);
    ped1.translate(cx, 1.2, 0.5);
    mmStoneParts.push(ped1);

    const ped2 = createTaperedBoxGeo(THREE, 10.2, 13.6, 9.6, 12.8, 2.0);
    ped2.translate(cx, 3.4, 0.5);
    mmStoneParts.push(ped2);

    // Monumental Carved Royal Cubic Throne (y = 4.4 .. 17.5m) + tall stele backrest pillar (to y = 29m)
    const throne = createTaperedBoxGeo(THREE, 9.4, 10.4, 8.8, 9.6, 13.1);
    throne.translate(cx, 10.95, -1.3);
    mmStoneParts.push(throne);

    const backrest = createTaperedBoxGeo(THREE, 5.2, 2.2, 3.8, 1.6, 12.5);
    backrest.translate(cx, 23.0, -4.6);
    mmStoneParts.push(backrest);

    // Seated Colossal Pharaoh Legs, Shins, Knees & Extended Sandaled Feet (y = 4.4 .. 16.4m)
    for (const side of [-1, 1]) {
      const shin = createTaperedBoxGeo(THREE, 2.6, 3.2, 2.4, 3.0, 11.4);
      shin.translate(cx + side * 2.15, 10.1, 4.4);
      mmStoneParts.push(shin);

      const foot = new THREE.BoxGeometry(2.6, 1.6, 4.4);
      foot.translate(cx + side * 2.15, 5.2, 5.6);
      mmStoneParts.push(foot);

      const thigh = new THREE.BoxGeometry(2.8, 3.2, 6.8);
      thigh.translate(cx + side * 2.15, 16.0, 2.0);
      mmStoneParts.push(thigh);

      // Authentic Colossi of Memnon mini standing consort statues beside the throne shins
      const consort = createTaperedBoxGeo(THREE, 1.4, 1.5, 1.0, 1.1, 6.2);
      consort.translate(cx + side * 4.2, 7.5, 4.4);
      mmStoneParts.push(consort);
      const consortHead = new THREE.SphereGeometry(0.68, 8, 8);
      consortHead.translate(cx + side * 4.2, 11.1, 4.4);
      mmStoneParts.push(consortHead);
    }

    // Colossal Royal Torso, Broad Shoulders & Massive Arms Resting on Knees (y = 16.5 .. 26.4m)
    const torso = createTaperedBoxGeo(THREE, 6.2, 5.2, 8.2, 5.6, 9.6);
    torso.translate(cx, 21.6, -1.0);
    mmStoneParts.push(torso);

    // Pleated Royal Gold Kilt Apron & Belt
    const belt = new THREE.BoxGeometry(6.8, 1.2, 5.6);
    belt.translate(cx, 17.6, -0.4);
    mmGoldParts.push(belt);

    for (const side of [-1, 1]) {
      const upperArm = createTaperedBoxGeo(THREE, 2.0, 2.2, 2.2, 2.3, 7.8);
      upperArm.translate(cx + side * 4.4, 21.8, -0.4);
      mmStoneParts.push(upperArm);

      const forearm = new THREE.BoxGeometry(2.1, 2.0, 6.6);
      forearm.translate(cx + side * 3.2, 18.2, 2.6);
      mmStoneParts.push(forearm);
    }

    // Proud Neck & Sculpted Regal Pharaoh Head (y = 26.2 .. 31.4m)
    const neck = new THREE.CylinderGeometry(1.75, 2.05, 1.8, 10);
    neck.translate(cx, 26.8, -0.4);
    mmStoneParts.push(neck);

    const head = new THREE.BoxGeometry(3.8, 4.4, 4.0);
    head.translate(cx, 29.3, 0.0);
    mmStoneParts.push(head);
    const brow = new THREE.BoxGeometry(3.4, 0.55, 0.65);
    brow.translate(cx, 30.3, 2.05);
    mmStoneParts.push(brow);
    const nose = new THREE.BoxGeometry(0.68, 1.25, 0.65);
    nose.translate(cx, 29.4, 2.15);
    mmStoneParts.push(nose);

    // Flaring Lapis-Blue & Gold Striped Nemes Pharaoh Headdress (y = 25.0 .. 32.2m)
    const nemesTop = createTaperedBoxGeo(THREE, 6.6, 5.0, 5.2, 4.2, 2.1);
    nemesTop.translate(cx, 31.4, -0.4);
    mmLapisParts.push(nemesTop);
    for (const side of [-1, 1]) {
      const nWing = createTaperedBoxGeo(THREE, 2.6, 2.8, 1.8, 3.6, 6.0);
      nWing.rotateZ(side * 0.14);
      nWing.translate(cx + side * 3.1, 28.8, -0.5);
      mmLapisParts.push(nWing);

      const lappet = createTaperedBoxGeo(THREE, 1.35, 1.0, 1.55, 1.1, 4.4);
      lappet.translate(cx + side * 2.15, 25.4, 1.9);
      mmLapisParts.push(lappet);

      for (let st = 0; st < 5; st++) {
        const stripe = new THREE.BoxGeometry(2.5, 0.34, 2.95);
        stripe.translate(cx + side * 3.1, 26.5 + st * 1.05, -0.45);
        mmGoldParts.push(stripe);
      }
    }

    // Braided Golden Ceremonial Beard + Royal Uraeus Cobra + Towering Double Crown (Pschent) reaching 36.0m!
    const beard = createTaperedBoxGeo(THREE, 0.85, 0.72, 0.65, 0.65, 3.0);
    beard.rotateX(0.14);
    beard.translate(cx, 26.4, 2.0);
    mmGoldParts.push(beard);

    const crownLower = new THREE.CylinderGeometry(1.75, 2.15, 1.7, 12);
    crownLower.translate(cx, 33.1, -0.3);
    mmGoldParts.push(crownLower);

    const crownSpire = new THREE.CylinderGeometry(0.65, 1.35, 2.2, 12);
    crownSpire.translate(cx, 34.7, -0.4);
    mmGoldParts.push(crownSpire);

    const crownBulb = new THREE.SphereGeometry(0.75, 10, 8);
    crownBulb.translate(cx, 35.65, -0.4);
    mmGoldParts.push(crownBulb);

    const uraeus = new THREE.CylinderGeometry(0.28, 0.42, 1.9, 8);
    uraeus.translate(cx, 31.8, 2.1);
    mmGoldParts.push(uraeus);
  }

  const memnonStoneMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, mmStoneParts)), sphinxStoneMat);
  memnonStoneMesh.castShadow = true;
  memnonStoneMesh.receiveShadow = true;
  memnonGroup.add(memnonStoneMesh);

  const memnonLapisMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, mmLapisParts)), lapisMat);
  memnonLapisMesh.castShadow = true;
  memnonGroup.add(memnonLapisMesh);

  const memnonGoldMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, mmGoldParts)), polishedGoldMat);
  memnonGroup.add(memnonGoldMesh);
  realmGroup.add(memnonGroup);

  // 7D. 8 MONUMENTAL RUINED SANDSTONE DUNE ARCHES DOTTING CARAVAN ROUTES & DISTANT DUNE CRESTS
  const archSpecs = [
    { x:  140, z:  -68, yaw:  0.62, span: 10.5, h: 12.0, intact: true  },
    { x: -148, z:   36, yaw:  1.38, span: 11.0, h: 12.6, intact: true  },
    { x: -128, z: -210, yaw:  0.58, span: 11.5, h: 13.4, intact: true  },
    { x:  145, z: -245, yaw: -0.52, span: 10.5, h: 11.8, intact: false },
    { x:   95, z:  168, yaw: -0.54, span: 10.2, h: 11.2, intact: true  },
    { x: -220, z:  215, yaw:  0.85, span: 10.6, h: 11.6, intact: false },
    { x: -440, z:  -20, yaw:  1.20, span: 11.4, h: 13.2, intact: true  },
    { x:  420, z:   85, yaw: -1.10, span: 11.0, h: 12.4, intact: false },
  ];
  const outerArchParts = [];
  const archPierObstacles = [];

  for (let i = 0; i < archSpecs.length; i++) {
    const a = archSpecs[i];
    const cosA = Math.cos(a.yaw);
    const sinA = Math.sin(a.yaw);
    const halfSpan = a.span * 0.5;
    const baseY = Math.min(
      localSandHeight(a.x - halfSpan * cosA, a.z + halfSpan * sinA),
      localSandHeight(a.x + halfSpan * cosA, a.z - halfSpan * sinA)
    );

    for (const side of [-1, 1]) {
      const px = a.x + side * halfSpan * cosA;
      const pz = a.z - side * halfSpan * sinA;
      const pierH = (!a.intact && side === 1) ? a.h * 0.68 : a.h;
      const pier = createTaperedBoxGeo(THREE, 3.2, 2.8, 2.4, 2.1, pierH + 3.5);
      pier.rotateY(a.yaw);
      pier.translate(px, baseY + (pierH - 3.5) * 0.5, pz);
      outerArchParts.push(pier);

      archPierObstacles.push({ x: px, z: pz, r: 1.85 });
    }

    if (a.intact) {
      const lintel = new THREE.BoxGeometry(a.span + 4.4, 2.2, 2.6);
      lintel.rotateY(a.yaw);
      lintel.translate(a.x, baseY + a.h + 0.6, a.z);
      outerArchParts.push(lintel);

      const cav = createTaperedBoxGeo(THREE, a.span + 4.6, 2.7, a.span + 5.6, 3.4, 0.9);
      cav.rotateY(a.yaw);
      cav.translate(a.x, baseY + a.h + 2.15, a.z);
      outerArchParts.push(cav);

      const sun = new THREE.SphereGeometry(0.95, 10, 8);
      sun.scale(1.0, 1.0, 0.5);
      sun.rotateY(a.yaw);
      sun.translate(a.x + sinA * 1.35, baseY + a.h + 0.7, a.z + cosA * 1.35);
      ruinsGoldParts.push(sun);
    } else {
      // Dramatically broken half-cantilevered lintel resting on left pier + fallen block in sand!
      const stub = new THREE.BoxGeometry(a.span * 0.52, 2.1, 2.5);
      stub.rotateZ(-0.08);
      stub.rotateY(a.yaw);
      stub.translate(a.x - halfSpan * 0.48 * cosA, baseY + a.h + 0.35, a.z + halfSpan * 0.48 * sinA);
      outerArchParts.push(stub);

      const fallen = new THREE.BoxGeometry(4.8, 2.0, 2.4);
      fallen.rotateZ(0.32);
      fallen.rotateY(a.yaw + 0.25);
      fallen.translate(a.x + halfSpan * 0.35 * cosA, baseY + 0.5, a.z - halfSpan * 0.35 * sinA);
      outerArchParts.push(fallen);
    }
  }
  const outerArchesMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, outerArchParts)), sandstoneMat);
  outerArchesMesh.castShadow = true;
  outerArchesMesh.receiveShadow = true;
  realmGroup.add(outerArchesMesh);

  realmGroup.add(new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, ruinsGoldParts)), polishedGoldMat));

  // 8. 3 LUSH JEWEL DESERT OASES (EAST, WEST, SOUTH) — 3 Turquoise Spring Pools + 84 Instanced Date-Palms + 8 Bedouin Pavilions!
  const oasisPoolParts = [];
  for (let i = 0; i < OASIS_SPECS.length; i++) {
    const oa = OASIS_SPECS[i];
    const pool = new THREE.PlaneGeometry(oa.poolW, oa.poolD, 1, 1);
    pool.rotateX(-Math.PI * 0.5);
    pool.translate(oa.x, oa.waterY, oa.z);
    oasisPoolParts.push(pool);
  }
  const oasisPoolsMesh = new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, oasisPoolParts)), oasisWaterMat);
  realmGroup.add(oasisPoolsMesh);

  // 84 Lush Curved Desert Date-Palms arranged organically around all 3 spring shorelines (22 + 32 + 30 = 84)
  const palmSpots = [];
  const rngPalm = mulberry32(90210);
  for (let o = 0; o < OASIS_SPECS.length; o++) {
    const oa = OASIS_SPECS[o];
    for (let i = 0; i < oa.palms; i++) {
      const ang = (i / oa.palms) * Math.PI * 2 + (rngPalm() - 0.5) * 0.24;
      const ringFactor = (i % 3 === 0) ? 1.38 : 1.05;
      const radX = (oa.rx * 1.02 + rngPalm() * 6.5) * ringFactor;
      const radZ = (oa.rz * 1.05 + rngPalm() * 5.2) * ringFactor;
      const px = oa.x + Math.cos(ang) * radX;
      const pz = oa.z + Math.sin(ang) * radZ;
      palmSpots.push({
        x: px,
        z: pz,
        y: localSandHeight(px, pz),
        scale: 0.82 + rngPalm() * 0.50,
        yaw: rngPalm() * Math.PI * 2,
      });
    }
  }

  // Reusable curved palm trunk geometry (built from 6 gracefully curving tapered segments)
  const trunkSegs = [];
  let curX = 0, curY = -1.0;
  for (let seg = 0; seg < 6; seg++) {
    const segH = 1.65;
    const rBot = lerp(0.46, 0.24, seg / 6);
    const rTop = lerp(0.42, 0.21, (seg + 1) / 6);
    const tilt = 0.06 + seg * 0.045;
    const cyl = new THREE.CylinderGeometry(rTop, rBot, segH + 0.12, 8);
    cyl.rotateZ(-tilt);
    cyl.translate(curX + Math.sin(tilt) * segH * 0.5, curY + Math.cos(tilt) * segH * 0.5, 0);
    trunkSegs.push(cyl);
    curX += Math.sin(tilt) * segH;
    curY += Math.cos(tilt) * segH;
  }
  const palmTrunkGeo = trackGeo(mergeBufferGeometries(THREE, trunkSegs));
  const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmSpots.length);
  palmTrunkInst.castShadow = true;

  // Reusable arched palm frond canopy crown (9 graceful radiating arched fronds per tree!)
  const frondSegs = [];
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * Math.PI * 2;
    const droop = 0.35 + (f % 2) * 0.28;
    const f1 = new THREE.PlaneGeometry(1.15, 2.6, 1, 2);
    f1.rotateX(Math.PI * 0.5 - droop);
    f1.translate(0, 0.35, 1.35);
    f1.rotateY(a);
    frondSegs.push(f1);
    const f2 = new THREE.ConeGeometry(0.56, 2.4, 3);
    f2.scale(1.0, 1.0, 0.15);
    f2.rotateX(Math.PI * 0.5 + 0.36);
    f2.translate(0, -0.35, 3.25);
    f2.rotateY(a);
    frondSegs.push(f2);
  }
  const palmFrondGeo = trackGeo(mergeBufferGeometries(THREE, frondSegs));
  const palmFrondInst = new THREE.InstancedMesh(palmFrondGeo, palmFrondMat, palmSpots.length);

  for (let i = 0; i < palmSpots.length; i++) {
    const pm = palmSpots[i];
    dummy.position.set(pm.x, pm.y, pm.z);
    dummy.rotation.set(0, pm.yaw, 0);
    dummy.scale.setScalar(pm.scale);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(i, dummy.matrix);

    const cosY = Math.cos(pm.yaw), sinY = Math.sin(pm.yaw);
    const tipX = pm.x + cosY * (curX * pm.scale);
    const tipZ = pm.z - sinY * (curX * pm.scale);
    dummy.position.set(tipX, pm.y + curY * pm.scale, tipZ);
    dummy.rotation.set(0, pm.yaw + 0.4, 0);
    dummy.scale.setScalar(pm.scale);
    dummy.updateMatrix();
    palmFrondInst.setMatrixAt(i, dummy.matrix);
  }
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmFrondInst.instanceMatrix.needsUpdate = true;
  realmGroup.add(palmTrunkInst);
  realmGroup.add(palmFrondInst);

  // 8 Lush Furnished Bedouin Nomad Pavilions across all 3 Desert Oases (2 East + 3 West + 3 South)
  // Solid corner-pole & banquet-table colliders + simultaneous Arabian oasis interiors + cutaway canopy IM!
  const houseSys = createRealmHouseSystem({
    THREE,
    realmId: 'egypt',
    realmGroup,
    centerX,
    centerZ,
    floorY,
    doorTheme: 'egypt',
    streamThemes: [],
    lightColor: 0xffc456,
    lightIntensity: 2.2,
    lightRange: 20,
  });

  const tentPoleParts = [];
  const pavSolidParts = [];
  const pavGlowParts = [];
  const tentSpots = [
    // East Oasis (preserved!)
    { x: OASIS_SPECS[0].x - 16.5, z: OASIS_SPECS[0].z - 8.5, yaw:  0.45, name: 'East Oasis Silk Pavilion' },
    { x: OASIS_SPECS[0].x - 11.5, z: OASIS_SPECS[0].z + 13.5, yaw: -0.62, name: 'East Oasis Caravan Tent' },
    // Distant Western Palm Oasis
    { x: OASIS_SPECS[1].x - 24.0, z: OASIS_SPECS[1].z - 6.0, yaw:  0.30, name: 'West Oasis Nomad Pavilion' },
    { x: OASIS_SPECS[1].x - 16.0, z: OASIS_SPECS[1].z + 18.0, yaw: -0.75, name: 'West Palm Spice Pavilion' },
    { x: OASIS_SPECS[1].x + 21.0, z: OASIS_SPECS[1].z - 16.0, yaw:  2.20, name: 'West Spring Canopy' },
    // Southern Caravan Oasis
    { x: OASIS_SPECS[2].x - 24.5, z: OASIS_SPECS[2].z - 10.0, yaw:  0.55, name: 'South Caravan Pavilion' },
    { x: OASIS_SPECS[2].x + 24.0, z: OASIS_SPECS[2].z + 12.0, yaw: -2.40, name: 'South Mirage Pavilion' },
    { x: OASIS_SPECS[2].x - 10.0, z: OASIS_SPECS[2].z + 22.5, yaw: -0.25, name: 'Southern Palm Sanctuary' },
  ];

  // Single instanced Bedouin canopy mesh (replaces merged canopy mesh -> 0 extra DCs + cutaway support!)
  const canopyProto = new THREE.ConeGeometry(4.6, 2.5, 4);
  canopyProto.rotateY(Math.PI * 0.25);
  canopyProto.translate(0, 3.6, 0);
  trackGeo(canopyProto);
  const tentCanopyIM = new THREE.InstancedMesh(canopyProto, tentFabricMat, tentSpots.length);
  tentCanopyIM.castShadow = true;
  tentCanopyIM.frustumCulled = false;

  for (let i = 0; i < tentSpots.length; i++) {
    const ts = tentSpots[i];
    const ty = localSandHeight(ts.x, ts.z);

    dummy.position.set(ts.x, ty, ts.z);
    dummy.rotation.set(0, ts.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tentCanopyIM.setMatrixAt(i, dummy.matrix);
    const savedCanopyMat = dummy.matrix.clone();

    for (let c = 0; c < 4; c++) {
      const a = ts.yaw + Math.PI * 0.25 + c * Math.PI * 0.5;
      const pole = new THREE.CylinderGeometry(0.12, 0.14, 3.8, 6);
      pole.translate(ts.x + Math.cos(a) * 2.95, ty + 1.4, ts.z + Math.sin(a) * 2.95);
      tentPoleParts.push(pole);
    }

    appendEgyptPavilionInterior(THREE, pavSolidParts, pavGlowParts, ts.x, ty, ts.z, ts.yaw);

    houseSys.addHouse({
      id: `egypt_pavilion_${i}`,
      name: ts.name,
      theme: 'egypt',
      x: ts.x,
      z: ts.z,
      baseY: ty,
      floorOffsetY: 0.24,
      yaw: ts.yaw,
      openPavilion: true,
      poleDist: 2.95,
      poleRadius: 0.28,
      width: 5.8,
      depth: 5.8,
      wallHeight: 3.8,
      roofHeight: 2.5,
      doorStyle: 'none',
      cutawayTarget: { type: 'instanced', mesh: tentCanopyIM, index: i, matrix: savedCanopyMat },
    });
  }
  tentCanopyIM.instanceMatrix.needsUpdate = true;
  houseSys.finalize();
  realmGroup.add(tentCanopyIM);
  realmGroup.add(new THREE.Mesh(trackGeo(mergeBufferGeometries(THREE, tentPoleParts)), palmTrunkMat));

  const pavSolidMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
  const pavGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
  realmGroup.add(new THREE.Mesh(trackGeo(mergeColoredGeometries(THREE, pavSolidParts)), pavSolidMat));
  realmGroup.add(new THREE.Mesh(trackGeo(mergeColoredGeometries(THREE, pavGlowParts)), pavGlowMat));
  for (let i = 0; i < pavSolidParts.length; i++) pavSolidParts[i].dispose();
  for (let i = 0; i < pavGlowParts.length; i++) pavGlowParts[i].dispose();

  // 9. COLOSSAL MATCHING RETURN PORTAL (22.5m tall at [0, 56], facing -Z toward spawn & Great Pyramid!)
  const retX = EGYPT_REALM_DEF.returnOffset[0];
  const retZ = EGYPT_REALM_DEF.returnOffset[1];
  const retLocalY = localSandHeight(retX, retZ);

  const returnGate = buildPharaohPylonGate(THREE, {
    scale: 0.915, // ~22.5m tall monumental return gate!
    isReturn: true,
    sandstoneMat,
    goldMat: polishedGoldMat,
    graniteMat,
    darkBronzeMat,
    lapisMat,
    flameMat,
    vortexMat: returnVortexMat,
    beamMat: returnBeamMat,
    bannerMat: returnBannerMat,
    trackGeo,
    includeGuardians: false,
  });
  returnGate.group.name = 'EgyptReturnPortal';
  returnGate.group.position.set(retX, retLocalY, retZ);
  returnGate.group.rotation.y = Math.PI; // Faces -Z down the Avenue of Obelisks toward Kaito!
  realmGroup.add(returnGate.group);

  // 10. LIVE WIND-BLOWN SAHARA SAND & GOLDEN DUST MOTES (1,800 particles dynamically wrapping around player!)
  const SAND_COUNT = 1800;
  const SAND_WRAP_SPAN = 320;
  const SAND_HALF_SPAN = SAND_WRAP_SPAN * 0.5;
  const sandPosArr = new Float32Array(SAND_COUNT * 3);
  const sandSeedArr = new Float32Array(SAND_COUNT * 3); // [speedMul, heightOff, phase]
  const rngSand = mulberry32(202607);
  for (let i = 0; i < SAND_COUNT; i++) {
    const sx = (rngSand() - 0.5) * SAND_WRAP_SPAN;
    const sz = (rngSand() - 0.5) * SAND_WRAP_SPAN;
    const hOff = 0.35 + rngSand() * 11.5;
    sandPosArr[i * 3] = sx;
    sandPosArr[i * 3 + 1] = localSandHeight(sx, sz) + hOff;
    sandPosArr[i * 3 + 2] = sz;
    sandSeedArr[i * 3] = 0.65 + rngSand() * 1.05;
    sandSeedArr[i * 3 + 1] = hOff;
    sandSeedArr[i * 3 + 2] = rngSand() * Math.PI * 2;
  }
  const sandPtsGeo = new THREE.BufferGeometry();
  sandPtsGeo.setAttribute('position', new THREE.BufferAttribute(sandPosArr, 3));
  const sandPtsMat = trackMat(new THREE.PointsMaterial({
    color: 0xffdf9a,
    size: 0.38,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    sizeAttenuation: true,
  }));
  const sandPoints = new THREE.Points(trackGeo(sandPtsGeo), sandPtsMat);
  sandPoints.frustumCulled = false;
  realmGroup.add(sandPoints);

  // Add both root groups to scene (realmGroup hidden until player enters)
  if (scene) {
    scene.add(portalGroup);
    scene.add(realmGroup);
  }

  /* ===== FLOOR & COLLISION QUERIES ===== */

  function overworldFloorAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const dx = x - owX;
    const dz = z - owZ;
    const d = Math.hypot(dx, dz);
    if (d > 14.5) return null;
    const baseG = groundY ? groundY(x, z) : owY;
    // Smooth flat approach terrace within 12m (dais plateau at owY + 0.55m, seamless skirt blend out to 14m)
    const terraceY = owY + 0.55;
    if (d <= 8.2) return terraceY;
    const t = smoothstep(8.2, 14.0, d);
    return lerp(terraceY, baseG, t);
  }

  function floorAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const lx = x - centerX;
    const lz = z - centerZ;
    if (Math.hypot(lx, lz) > EGYPT_REALM_DEF.radius + 40) return null;
    const ly = localSandHeight(lx, lz);
    // Keep walkable oasis pool beds gently wadeable
    let y = floorY + Math.max(ly, -0.85);
    const hy = houseSys.floorAt(x, z, feetY);
    if (hy !== null && hy > y) y = hy;
    return y;
  }

  // Solid height-banded collision push-out helpers (zero trapping, zero NaN, rooftop flyover supported!)
  const circleObstacles = [];
  for (let i = 0; i < avenueObeliskSpots.length; i++) {
    const oy = localSandHeight(avenueObeliskSpots[i].x, avenueObeliskSpots[i].z);
    circleObstacles.push({ x: avenueObeliskSpots[i].x, z: avenueObeliskSpots[i].z, r: 1.35, minY: oy - 2, maxY: oy + 19 });
  }
  for (let i = 0; i < ruinsColumns.length; i++) {
    const rc = ruinsColumns[i];
    const ry = localSandHeight(rc.x, rc.z);
    circleObstacles.push({ ...rc, minY: ry - 2, maxY: ry + 15 });
  }
  for (let i = 0; i < karnakColumns.length; i++) {
    const kc = karnakColumns[i];
    const ky = localSandHeight(kc.x, kc.z);
    circleObstacles.push({ ...kc, minY: ky - 2, maxY: ky + 22 });
  }
  for (let i = 0; i < archPierObstacles.length; i++) {
    const ap = archPierObstacles[i];
    const ay = localSandHeight(ap.x, ap.z);
    circleObstacles.push({ ...ap, minY: ay - 2, maxY: ay + 16 });
  }
  for (let i = 0; i < palmSpots.length; i++) {
    const pm = palmSpots[i];
    circleObstacles.push({ x: pm.x, z: pm.z, r: 0.55, minY: pm.y - 2, maxY: pm.y + 11.5 * pm.scale });
  }
  // Return portal flanking obelisks
  circleObstacles.push({ x: retX - 8.05, z: retZ - 4.65, r: 1.25, minY: retLocalY - 2, maxY: retLocalY + 15 });
  circleObstacles.push({ x: retX + 8.05, z: retZ - 4.65, r: 1.25, minY: retLocalY - 2, maxY: retLocalY + 15 });

  // Solid height-banded AABB obstacles: ALL 6 Pyramids + Grand Karnak Pylons + Return Portal Towers
  const aabbObstacles = [
    // Inner 3 Great Pyramids
    { cx: PYRAMID_SPECS[0].x, cz: PYRAMID_SPECS[0].z, hx: 36.6, hz: 36.6, minY: localSandHeight(PYRAMID_SPECS[0].x, PYRAMID_SPECS[0].z) - 4, maxY: localSandHeight(PYRAMID_SPECS[0].x, PYRAMID_SPECS[0].z) + 52 },
    { cx: PYRAMID_SPECS[1].x, cz: PYRAMID_SPECS[1].z, hx: 25.6, hz: 25.6, minY: localSandHeight(PYRAMID_SPECS[1].x, PYRAMID_SPECS[1].z) - 4, maxY: localSandHeight(PYRAMID_SPECS[1].x, PYRAMID_SPECS[1].z) + 38 },
    { cx: PYRAMID_SPECS[2].x, cz: PYRAMID_SPECS[2].z, hx: 17.6, hz: 17.6, minY: localSandHeight(PYRAMID_SPECS[2].x, PYRAMID_SPECS[2].z) - 4, maxY: localSandHeight(PYRAMID_SPECS[2].x, PYRAMID_SPECS[2].z) + 26 },
    // Outer 3 Pyramids (74m Royal Step Pyramid, 48m NE Companion, 36m SW Companion)
    { cx: PYRAMID_SPECS[3].x, cz: PYRAMID_SPECS[3].z, hx: 51.8, hz: 51.8, minY: localSandHeight(PYRAMID_SPECS[3].x, PYRAMID_SPECS[3].z) - 4, maxY: localSandHeight(PYRAMID_SPECS[3].x, PYRAMID_SPECS[3].z) + 76 },
    { cx: PYRAMID_SPECS[4].x, cz: PYRAMID_SPECS[4].z, hx: 33.8, hz: 33.8, minY: localSandHeight(PYRAMID_SPECS[4].x, PYRAMID_SPECS[4].z) - 4, maxY: localSandHeight(PYRAMID_SPECS[4].x, PYRAMID_SPECS[4].z) + 50 },
    { cx: PYRAMID_SPECS[5].x, cz: PYRAMID_SPECS[5].z, hx: 26.8, hz: 26.8, minY: localSandHeight(PYRAMID_SPECS[5].x, PYRAMID_SPECS[5].z) - 4, maxY: localSandHeight(PYRAMID_SPECS[5].x, PYRAMID_SPECS[5].z) + 38 },
    // Return portal twin battered towers (leaves central 7.5m gateway wide open!)
    { cx: retX - 6.6, cz: retZ, hx: 3.3, hz: 2.5, minY: retLocalY - 2, maxY: retLocalY + 23 },
    { cx: retX + 6.6, cz: retZ, hx: 3.3, hz: 2.5, minY: retLocalY - 2, maxY: retLocalY + 23 },
  ];
  for (let i = 0; i < karnakPylonAabbs.length; i++) {
    const kp = karnakPylonAabbs[i];
    const ky = localSandHeight(kp.cx, kp.cz);
    aabbObstacles.push({ ...kp, minY: ky - 3, maxY: ky + 28 });
  }

  const spCos = Math.cos(SPHINX_SPEC.yaw);
  const spSin = Math.sin(SPHINX_SPEC.yaw);
  const sphinxBaseY = localSandHeight(SPHINX_SPEC.x, SPHINX_SPEC.z);
  const memnonBaseY = localSandHeight(MEMNON_SPEC.x, MEMNON_SPEC.z);

  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const r = Number.isFinite(rad) ? clamp(rad, 0.1, 4.0) : 0.45;
    const prevX = pos.x, prevZ = pos.z;
    const ly = Number.isFinite(pos.y) ? (pos.y - floorY) : null;

    // 0. Bedouin Nomad Pavilion corner poles & low banquet tables
    let hit = houseSys.collide(pos, r);

    let lx = pos.x - centerX;
    let lz = pos.z - centerZ;

    // 1. Axis-aligned solid monuments (ALL 6 Pyramids + Karnak Pylons + Return Portal Towers, height-aware!)
    for (let i = 0; i < aabbObstacles.length; i++) {
      const b = aabbObstacles[i];
      if (ly !== null && b.maxY != null && b.minY != null && (ly >= b.maxY || ly + 1.8 <= b.minY)) continue;
      const dx = lx - b.cx;
      const dz = lz - b.cz;
      const ox = (b.hx + r) - Math.abs(dx);
      const oz = (b.hz + r) - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) lx += dx >= 0 ? ox : -ox;
        else lz += dz >= 0 ? oz : -oz;
      }
    }

    // 2. Rotated Great Sphinx OBB collision (height-aware!)
    if (ly === null || (ly < sphinxBaseY + 21 && ly + 1.8 > sphinxBaseY - 3)) {
      const sdx = lx - SPHINX_SPEC.x;
      const sdz = lz - SPHINX_SPEC.z;
      let slx = sdx * spCos - sdz * spSin;
      let slz = sdx * spSin + sdz * spCos;
      const sox = (5.8 + r) - Math.abs(slx);
      const soz = (11.6 + r) - Math.abs(slz - 0.5);
      if (sox > 0 && soz > 0) {
        if (sox < soz) slx += slx >= 0 ? sox : -sox;
        else slz += (slz - 0.5) >= 0 ? soz : -soz;
        lx = SPHINX_SPEC.x + (slx * spCos + slz * spSin);
        lz = SPHINX_SPEC.z + (-slx * spSin + slz * spCos);
      }
    }

    // 3. Rotated Twin 36m Colossi of Memnon OBB collisions (height-aware!)
    if (ly === null || (ly < memnonBaseY + 38 && ly + 1.8 > memnonBaseY - 3)) {
      const mdx = lx - MEMNON_SPEC.x;
      const mdz = lz - MEMNON_SPEC.z;
      if (mdx * mdx + mdz * mdz < 1600) {
        let mlx = mdx * mmCos - mdz * mmSin;
        let mlz = mdx * mmSin + mdz * mmCos;
        let pushedMemnon = false;
        for (let i = 0; i < memnonLocalCenters.length; i++) {
          const cx = memnonLocalCenters[i];
          const mox = (5.9 + r) - Math.abs(mlx - cx);
          const moz = (7.7 + r) - Math.abs(mlz - 0.5);
          if (mox > 0 && moz > 0) {
            if (mox < moz) mlx += (mlx - cx) >= 0 ? mox : -mox;
            else mlz += (mlz - 0.5) >= 0 ? moz : -moz;
            pushedMemnon = true;
          }
        }
        if (pushedMemnon) {
          lx = MEMNON_SPEC.x + (mlx * mmCos + mlz * mmSin);
          lz = MEMNON_SPEC.z + (-mlx * mmSin + mlz * mmCos);
        }
      }
    }

    // 4. Cylindrical solid obstacles (Obelisks, Karnak Columns, Ruins Columns, Arch Piers, Palms, height-aware!)
    for (let i = 0; i < circleObstacles.length; i++) {
      const c = circleObstacles[i];
      if (ly !== null && c.maxY != null && c.minY != null && (ly >= c.maxY || ly + 1.8 <= c.minY)) continue;
      const dx = lx - c.x;
      const dz = lz - c.z;
      const minD = c.r + r;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        if (d > 1e-4) {
          const push = (minD - d) / d;
          lx += dx * push;
          lz += dz * push;
        } else {
          lx += minD;
        }
      }
    }

    // 5. Soft radial world boundary clamp (radius - rad - 1.5 ~ 648m)
    const maxR = Math.max(10, EGYPT_REALM_DEF.radius - r - 1.5);
    const dist = Math.hypot(lx, lz);
    if (dist > maxR && dist > 1e-4) {
      const k = maxR / dist;
      lx *= k;
      lz *= k;
    }

    pos.x = centerX + lx;
    pos.z = centerZ + lz;
    if (!Number.isFinite(pos.y)) pos.y = floorY + localSandHeight(lx, lz);
    return hit || Math.abs(pos.x - prevX) > 1e-6 || Math.abs(pos.z - prevZ) > 1e-6;
  }

  /* ===== ANIMATION UPDATE LOOP ===== */

  function update(dt, t, playerPos, isActiveRealm) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;

    if (isActiveRealm) {
      skyMat.uniforms.uTime.value = safeT;
      returnVortexMat.uniforms.uTime.value = safeT;
      returnBeamMat.uniforms.uTime.value = safeT;
      oasisWaterMat.uniforms.uTime.value = safeT;
      flameMat.uniforms.uTime.value = safeT;

      returnGate.ringOuter.rotation.z = safeT * 0.48;
      returnGate.ringOuter.rotation.y = Math.sin(safeT * 0.7) * 0.14;
      returnGate.ringInner.rotation.z = -safeT * 0.72;
      returnGate.ringInner.rotation.x = Math.cos(safeT * 0.85) * 0.12;

      // Center 1,480m Blazing Sahara Sun Sky Dome on player so desert sky & sun NEVER clip anywhere!
      let focusX = 0;
      let focusY = 2;
      let focusZ = 0;
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        focusX = playerPos.x - centerX;
        focusZ = playerPos.z - centerZ;
        focusY = Number.isFinite(playerPos.y) ? (playerPos.y - floorY) : localSandHeight(focusX, focusZ);
        skyDome.position.set(focusX, 0, focusZ);
      } else {
        skyDome.position.set(0, 0, 0);
      }

      // Animate 1,800 wind-blown Sahara sand & golden dust motes dynamically wrapped around Kaito!
      const posAttr = sandPtsGeo.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < SAND_COUNT; i++) {
        const i3 = i * 3;
        const spd = sandSeedArr[i3];
        const hOff = sandSeedArr[i3 + 1];
        const ph = sandSeedArr[i3 + 2];

        let sx = arr[i3] + safeDt * 10.5 * spd;
        let sz = arr[i3 + 2] - safeDt * 3.4 * spd + Math.sin(safeT * 1.4 + ph) * safeDt * 1.3;

        let dx = sx - focusX;
        let dz = sz - focusZ;
        if (dx > SAND_HALF_SPAN || dx < -SAND_HALF_SPAN) {
          dx = ((((dx + SAND_HALF_SPAN) % SAND_WRAP_SPAN) + SAND_WRAP_SPAN) % SAND_WRAP_SPAN) - SAND_HALF_SPAN;
          sx = focusX + dx;
        }
        if (dz > SAND_HALF_SPAN || dz < -SAND_HALF_SPAN) {
          dz = ((((dz + SAND_HALF_SPAN) % SAND_WRAP_SPAN) + SAND_WRAP_SPAN) % SAND_WRAP_SPAN) - SAND_HALF_SPAN;
          sz = focusZ + dz;
        }

        const groundH = localSandHeight(sx, sz);
        const baseH = Math.max(groundH, focusY - 8.5);
        const sy = baseH + hOff + Math.sin(safeT * 2.1 + ph) * 0.55;
        arr[i3] = sx;
        arr[i3 + 1] = sy;
        arr[i3 + 2] = sz;
      }
      posAttr.needsUpdate = true;
      houseSys.update(safeDt, safeT, playerPos);
    } else {
      // Distance-cull Overworld Portal VFX when player is > 280m away
      let nearGate = true;
      if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        const d = Math.hypot(playerPos.x - owX, playerPos.z - owZ);
        nearGate = d < 280;
      }
      if (nearGate) {
        overworldVortexMat.uniforms.uTime.value = safeT;
        overworldBeamMat.uniforms.uTime.value = safeT;
        flameMat.uniforms.uTime.value = safeT;

        overworldGate.ringOuter.rotation.z = safeT * 0.46;
        overworldGate.ringOuter.rotation.y = Math.sin(safeT * 0.65) * 0.14;
        overworldGate.ringInner.rotation.z = -safeT * 0.68;
        overworldGate.ringInner.rotation.x = Math.cos(safeT * 0.80) * 0.12;
      }
    }
  }

  /* ===== STATS & CLEAN DISPOSAL ===== */

  function countRenderables(root) {
    let count = 0;
    root.traverse((obj) => {
      if (obj && (obj.isMesh || obj.isPoints || obj.isLine)) count++;
    });
    return count;
  }

  function getStats() {
    const portalMeshes = countRenderables(portalGroup);
    const realmMeshes = countRenderables(realmGroup);
    return {
      id: EGYPT_REALM_DEF.id,
      radius: EGYPT_REALM_DEF.radius,
      portalHeight: measuredPortalHeight,
      beaconHeight: 85,
      portalMeshes,
      realmMeshes,
      meshCount: portalMeshes + realmMeshes,
      drawEstimate: portalMeshes + realmMeshes,
      geometries: ownedGeos.length,
      materials: ownedMats.length,
      textures: ownedTexs.length,
      monuments: {
        pyramids: PYRAMID_SPECS.length,
        sphinx: 1,
        colossiOfMemnon: memnonLocalCenters.length,
        karnakColumns: karnakColumns.length,
        westRuinsColumns: ruinsColumns.length,
        obelisks: avenueObeliskSpots.length,
        braziers: aveBrazierSpots.length,
        oases: OASIS_SPECS.length,
        palms: palmSpots.length,
        nomadPavilions: tentSpots.length,
        ruinedArches: archSpecs.length,
        sandParticles: SAND_COUNT,
      },
    };
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    houseSys.dispose();
    const disposeInstanced = (root) => {
      root.traverse((obj) => {
        if (obj && obj.isInstancedMesh && typeof obj.dispose === 'function') {
          try { obj.dispose(); } catch (_) {}
        }
      });
    };
    disposeInstanced(portalGroup);
    disposeInstanced(realmGroup);
    if (portalGroup.parent) portalGroup.parent.remove(portalGroup);
    if (realmGroup.parent) realmGroup.parent.remove(realmGroup);
    for (let i = 0; i < ownedGeos.length; i++) {
      try { ownedGeos[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < ownedMats.length; i++) {
      try { ownedMats[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < ownedTexs.length; i++) {
      try { ownedTexs[i].dispose(); } catch (_) {}
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    ownedTexs.length = 0;
  }

  const approachY = groundY ? groundY(owX, owZ + 18) : owY;
  const overworldPos = { x: owX, y: owY, z: owZ };
  const approachPos = { x: owX, y: approachY, z: owZ + 18, face: Math.PI };
  const spawnX = centerX + EGYPT_REALM_DEF.spawnOffset[0];
  const spawnZ = centerZ + EGYPT_REALM_DEF.spawnOffset[1];
  const spawnPos = { x: spawnX, y: floorAt(spawnX, spawnZ), z: spawnZ, face: Math.PI };
  const returnX = centerX + EGYPT_REALM_DEF.returnOffset[0];
  const returnZ = centerZ + EGYPT_REALM_DEF.returnOffset[1];
  const returnPos = { x: returnX, y: floorAt(returnX, returnZ), z: returnZ };

  return {
    def: EGYPT_REALM_DEF,
    portalGroup,
    realmGroup,
    overworldPos,
    approachPos,
    spawnPos,
    returnPos,
    overworldFloorAt,
    floorAt,
    collide,
    isIndoor: (pos) => houseSys.isIndoor(pos),
    houseAt: (x, z, y) => houseSys.houseAt(x, z, y),
    getInteractPrompt: (pos) => houseSys.getInteractPrompt(pos),
    interact: (pos) => houseSys.interact(pos),
    constrainCamera: (eye, focus, dt, player) => houseSys.constrainCamera(eye, focus, dt, player),
    getEnterableHouses: () => houseSys.getHouses(),
    update,
    getStats,
    dispose,
  };
}
