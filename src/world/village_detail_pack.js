/* ============================================================================
 * AETHER HUNTERS — Sakura Village Detail Pack
 * Genshin Impact Inazuma / Ritou / Studio Ghibli Masterpiece Enhancement
 * - Centerpiece Statue of the Seven (Astral Deity Statue) in Sakura Plaza
 * - Inazuma Roof Finials (Onigawara), Ridge Crests, Dou Gong Eaves, Kōshi Shutters
 * - Overflowing Window Flower Planters, Custom Noren Curtains & Shrine Nobori
 * - 12 Carved Glowing Tōrō Stone Lanterns, Ema Wish-Plaque Rack
 * - Animated Shishi-odoshi Bamboo Fountain, Lacquered Tea Deck, Forge Details
 * - Cozy Interior Bonsai & Gold-Screen Accents (Cutaway & Culling Aware)
 * - Lean GPU Budget: <= 20 Draw Calls via Merging & Instancing, 0 Custom GLSL
 * ============================================================================ */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const STATUE_X = 4.4;
const STATUE_Z = -5.6;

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
    // Headless environment fallback
  }
  return null;
}

function sanitizeGeo(g) {
  if (!g || !g.attributes || !g.attributes.position) return g;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      p.setXYZ(i, 0, 0, 0);
    }
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const l = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(l) || l < 1e-4) {
      n.setXYZ(i, 0, 1, 0);
    } else if (Math.abs(l - 1) > 1e-3) {
      n.setXYZ(i, nx / l, ny / l, nz / l);
    }
  }
  p.needsUpdate = true;
  n.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function localToWorldXZ(cx, cz, rotY, lx, lz) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

/**
 * Lightweight Vertex-Colored Geometry Accumulator
 * Merges dozens of sculpted sub-parts into a single BufferGeometry (1 Draw Call).
 */
function createGeoAccumulator(T) {
  const parts = [];
  const _m = new T.Matrix4();
  const _p = new T.Vector3();
  const _q = new T.Quaternion();
  const _s = new T.Vector3();
  const _e = new T.Euler();
  const _c = new T.Color();

  function add(srcGeo, colorHex, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, parentMat = null) {
    _p.set(x, y, z);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    const mat = parentMat ? new T.Matrix4().multiplyMatrices(parentMat, _m) : _m.clone();
    _c.setHex(colorHex);
    parts.push({ srcGeo, mat, r: _c.r, g: _c.g, b: _c.b });
  }

  function addMatrix(srcGeo, colorHex, mat) {
    _c.setHex(colorHex);
    parts.push({ srcGeo, mat: mat.clone(), r: _c.r, g: _c.g, b: _c.b });
  }

  function build() {
    let totalVerts = 0;
    const prepared = [];
    for (let i = 0; i < parts.length; i++) {
      const pt = parts[i];
      let g = pt.srcGeo;
      let temp = false;
      if (g.index) {
        g = g.toNonIndexed();
        temp = true;
      }
      const pos = g.attributes && g.attributes.position;
      if (!pos || pos.count === 0) {
        if (temp) g.dispose();
        continue;
      }
      if (!g.attributes.normal) {
        if (!temp) { g = g.clone(); temp = true; }
        g.computeVertexNormals();
      }
      totalVerts += pos.count;
      prepared.push({ pt, g, temp });
    }
    if (totalVerts === 0) return null;

    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    const colArr = new Float32Array(totalVerts * 3);
    const uvArr = new Float32Array(totalVerts * 2);
    const _v = new T.Vector3();
    const _n = new T.Vector3();
    const _nm = new T.Matrix3();
    let off = 0;

    for (let i = 0; i < prepared.length; i++) {
      const { pt, g, temp } = prepared[i];
      const pos = g.attributes.position;
      const norm = g.attributes.normal;
      const col = g.attributes.color || null;
      const count = pos.count;
      _nm.getNormalMatrix(pt.mat);
      const flip = pt.mat.determinant() < 0;

      for (let k = 0; k < count; k += 3) {
        const tri = Math.min(3, count - k);
        for (let j = 0; j < tri; j++) {
          const si = flip && tri === 3 ? (j === 1 ? k + 2 : j === 2 ? k + 1 : k) : (k + j);
          const vi = off + k + j;
          const d3 = vi * 3;
          const d2 = vi * 2;
          _v.fromBufferAttribute(pos, si).applyMatrix4(pt.mat);
          const vx = Number.isFinite(_v.x) ? _v.x : 0;
          const vy = Number.isFinite(_v.y) ? _v.y : 0;
          const vz = Number.isFinite(_v.z) ? _v.z : 0;
          posArr[d3] = vx;
          posArr[d3 + 1] = vy;
          posArr[d3 + 2] = vz;

          _n.fromBufferAttribute(norm, si).applyMatrix3(_nm);
          const nl = Math.hypot(_n.x, _n.y, _n.z);
          let nx = 0, ny = 1, nz = 0;
          if (Number.isFinite(nl) && nl >= 1e-4) {
            nx = _n.x / nl; ny = _n.y / nl; nz = _n.z / nl;
          }
          normArr[d3] = nx; normArr[d3 + 1] = ny; normArr[d3 + 2] = nz;

          // Seamless box-projected UVs so weathered stone & cedar wood textures map cleanly
          const anx = Math.abs(nx), any = Math.abs(ny), anz = Math.abs(nz);
          if (any >= anx && any >= anz) {
            uvArr[d2] = vx * 0.65;
            uvArr[d2 + 1] = vz * 0.65;
          } else if (anx >= anz) {
            uvArr[d2] = vz * 0.65;
            uvArr[d2 + 1] = vy * 0.65;
          } else {
            uvArr[d2] = vx * 0.65;
            uvArr[d2 + 1] = vy * 0.65;
          }

          if (col) {
            colArr[d3] = col.getX(si) * pt.r;
            colArr[d3 + 1] = col.getY(si) * pt.g;
            colArr[d3 + 2] = col.getZ(si) * pt.b;
          } else {
            colArr[d3] = pt.r;
            colArr[d3 + 1] = pt.g;
            colArr[d3 + 2] = pt.b;
          }
        }
      }
      off += count;
      if (temp) g.dispose();
    }

    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(posArr, 3));
    out.setAttribute('normal', new T.BufferAttribute(normArr, 3));
    out.setAttribute('color', new T.BufferAttribute(colArr, 3));
    out.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
    return sanitizeGeo(out);
  }

  return { add, addMatrix, build, get count() { return parts.length; } };
}

/* ============================================================================
 * PROCEDURAL TEXTURES (Statue Rune Halo + Bespoke Noren/Nobori Motif Atlas)
 * ============================================================================ */

function createStatueHaloTexture(T) {
  const c = makeCanvas(256, 256);
  const g = get2d(c);
  if (g) {
    g.clearRect(0, 0, 256, 256);
    if (typeof g.createRadialGradient === 'function') {
      const rg = g.createRadialGradient(128, 128, 22, 128, 128, 124);
      rg.addColorStop(0.0, 'rgba(130, 245, 255, 0.55)');
      rg.addColorStop(0.45, 'rgba(92, 224, 255, 0.28)');
      rg.addColorStop(0.76, 'rgba(255, 222, 128, 0.22)');
      rg.addColorStop(1.0, 'rgba(92, 224, 255, 0.0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, 256, 256);
    }
    // Concentric celestial rune rings
    g.strokeStyle = 'rgba(180, 252, 255, 0.85)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(128, 128, 108, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = 'rgba(255, 224, 132, 0.82)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(128, 128, 92, 0, Math.PI * 2);
    g.stroke();

    // 8-point Genshin Aether star compass glyphs
    g.strokeStyle = 'rgba(220, 252, 255, 0.72)';
    g.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x0 = 128 + Math.cos(a) * 62;
      const y0 = 128 + Math.sin(a) * 62;
      const x1 = 128 + Math.cos(a) * 108;
      const y1 = 128 + Math.sin(a) * 108;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();

      // Tiny star diamond between ticks
      const ma = a + Math.PI / 8;
      const dx = 128 + Math.cos(ma) * 100;
      const dy = 128 + Math.sin(ma) * 100;
      g.fillStyle = 'rgba(255, 232, 148, 0.90)';
      g.beginPath();
      g.arc(dx, dy, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new T.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x256 Bespoke Fabric Atlas (4x2 tiles of 128x128):
 * (0,0) Tea House Indigo-Pink Seigaiha Wave Motif
 * (1,0) Forge Crimson-Gold Flame Motif
 * (2,0) Elder Hall Royal Navy-Gold Crest Motif
 * (3,0) Minka Sakura-Ivory Blossom Motif
 * (0,1) Minka Matcha-Pine Motif
 * (1,1) Shrine Vermilion-Gold Nobori Banner
 * (2,1) Shrine Ivory-Sakura Nobori Banner
 * (3,1) Soft Particle Spark/Mote Tile (unused by cloth)
 */
function createFabricAtlasTexture(T) {
  const c = makeCanvas(512, 256);
  const g = get2d(c);
  if (g) {
    const drawTile = (col, row, fn) => {
      g.save();
      g.translate(col * 128, row * 128);
      g.beginPath();
      g.rect(0, 0, 128, 128);
      g.clip();
      fn(g);
      // Woven linen horizontal texture pass
      g.fillStyle = 'rgba(255,255,255,0.06)';
      for (let y = 0; y < 128; y += 5) g.fillRect(0, y, 128, 1.5);
      g.restore();
    };

    // (0,0) Tea House: Indigo-Pink Seigaiha Wave Motif
    drawTile(0, 0, (ctx) => {
      ctx.fillStyle = '#25396a';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#ff96bc';
      ctx.lineWidth = 3;
      for (let ry = 18; ry < 138; ry += 22) {
        const shift = ((ry / 22) | 0) % 2 === 0 ? 0 : 18;
        for (let rx = -18 + shift; rx < 146; rx += 36) {
          ctx.beginPath();
          ctx.arc(rx, ry, 16, Math.PI, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(rx, ry, 9, Math.PI, 0);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#ffd5e5';
      ctx.fillRect(0, 112, 128, 8);
      // Center sakura blossom medallion
      ctx.fillStyle = '#ff8bb5';
      ctx.beginPath();
      ctx.arc(64, 56, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7f0';
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5 - Math.PI * 0.5;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * 8, 56 + Math.sin(a) * 8, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // (1,0) Forge: Crimson-Gold Flame Motif
    drawTile(1, 0, (ctx) => {
      ctx.fillStyle = '#8e1f2c';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#ffba42';
      ctx.fillRect(0, 108, 128, 10);
      ctx.fillStyle = '#ffe38c';
      ctx.fillRect(0, 121, 128, 4);
      // Golden flame tongues rising along center
      ctx.fillStyle = '#ffb838';
      ctx.beginPath();
      ctx.moveTo(64, 18);
      ctx.quadraticCurveTo(96, 52, 86, 86);
      ctx.quadraticCurveTo(64, 102, 42, 86);
      ctx.quadraticCurveTo(32, 52, 64, 18);
      ctx.fill();
      ctx.fillStyle = '#fff0b2';
      ctx.beginPath();
      ctx.moveTo(64, 42);
      ctx.quadraticCurveTo(80, 64, 74, 82);
      ctx.quadraticCurveTo(64, 90, 54, 82);
      ctx.quadraticCurveTo(48, 64, 64, 42);
      ctx.fill();
    });

    // (2,0) Elder Hall: Royal Navy-Gold Crest Motif
    drawTile(2, 0, (ctx) => {
      ctx.fillStyle = '#1c244b';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = '#ffd56b';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, 112, 104);
      // Imperial gold triple-tomoe / sunburst kamon
      ctx.beginPath();
      ctx.arc(64, 58, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd56b';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * 14, 58 + Math.sin(a) * 14, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath();
      ctx.arc(64, 58, 6, 0, Math.PI * 2);
      ctx.fill();
    });

    // (3,0) Minka: Sakura-Ivory Motif
    drawTile(3, 0, (ctx) => {
      ctx.fillStyle = '#c84b70';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#fff4e6';
      ctx.fillRect(0, 108, 128, 10);
      ctx.strokeStyle = '#fff4e6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(64, 56, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffdbe8';
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5 - Math.PI * 0.5;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * 10, 56 + Math.sin(a) * 10, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // (0,1) Minka: Matcha-Pine Motif
    drawTile(0, 1, (ctx) => {
      ctx.fillStyle = '#366048';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#e7d69a';
      ctx.fillRect(0, 108, 128, 10);
      ctx.strokeStyle = '#f5f0d8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(64, 56, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#cfe8a6';
      ctx.beginPath();
      ctx.moveTo(64, 34);
      ctx.lineTo(82, 68);
      ctx.lineTo(46, 68);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(60, 68, 8, 12);
    });

    // (1,1) Shrine Vermilion-Gold Nobori Banner
    drawTile(1, 1, (ctx) => {
      ctx.fillStyle = '#d42c3c';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#ffd770';
      ctx.fillRect(6, 0, 7, 128);
      ctx.fillRect(115, 0, 7, 128);
      ctx.fillRect(0, 114, 128, 8);
      // Sacred Torii & Sun Emblem
      ctx.fillStyle = '#fff5dc';
      ctx.beginPath();
      ctx.arc(64, 34, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd770';
      ctx.fillRect(36, 64, 56, 7);
      ctx.fillRect(42, 76, 44, 5);
      ctx.fillRect(46, 68, 7, 34);
      ctx.fillRect(75, 68, 7, 34);
    });

    // (2,1) Shrine Ivory-Sakura Nobori Banner
    drawTile(2, 1, (ctx) => {
      ctx.fillStyle = '#fbf2e4';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#d63a52';
      ctx.fillRect(6, 0, 6, 128);
      ctx.fillRect(116, 0, 6, 128);
      ctx.fillRect(0, 112, 128, 10);
      // Stylized crimson sakura crest & vertical calligraphy strokes
      ctx.fillStyle = '#e04868';
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5 - Math.PI * 0.5;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * 11, 34 + Math.sin(a) * 11, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#2d2432';
      ctx.fillRect(58, 58, 12, 8);
      ctx.fillRect(54, 72, 20, 6);
      ctx.fillRect(60, 84, 8, 22);
    });
  }
  const tex = new T.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWeatheredStoneTexture(T) {
  const c = makeCanvas(256, 256);
  const g = get2d(c);
  if (g) {
    let seed = 45091;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.fillStyle = '#eceee9';
    g.fillRect(0, 0, 256, 256);
    // Soft granite mineral mottling & subtle weathered lichen washes
    for (let i = 0; i < 420; i++) {
      const x = rnd() * 256, y = rnd() * 256;
      const w = 6 + rnd() * 24, h = 4 + rnd() * 14;
      const r = rnd();
      g.fillStyle = r > 0.62
        ? 'rgba(255,255,252,0.22)'
        : (r > 0.24 ? 'rgba(130,136,144,0.16)' : 'rgba(104,132,96,0.14)');
      g.fillRect(x, y, w, h);
    }
    // Fine hand-tooled granite grain & subtle stone speckles
    for (let i = 0; i < 650; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(92,98,108,0.20)' : 'rgba(255,254,248,0.24)';
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 1.5 + rnd() * 2.5);
    }
    // Subtle carved chisel lines
    g.strokeStyle = 'rgba(108,112,120,0.14)';
    g.lineWidth = 1.2;
    for (let y = 12; y < 256; y += 22) {
      g.beginPath();
      g.moveTo(0, y + (rnd() - 0.5) * 4);
      g.lineTo(256, y + (rnd() - 0.5) * 4);
      g.stroke();
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCedarGrainTexture(T) {
  const c = makeCanvas(256, 256);
  const g = get2d(c);
  if (g) {
    let seed = 45217;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.fillStyle = '#f4efe6';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * 256;
      g.strokeStyle = i % 3 === 0 ? 'rgba(138,108,82,0.18)' : 'rgba(98,72,52,0.12)';
      g.lineWidth = 1.2 + rnd() * 1.4;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(85, y + (rnd() - 0.5) * 6, 170, y + (rnd() - 0.5) * 6, 256, y);
      g.stroke();
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,250,242,0.16)' : 'rgba(102,76,56,0.10)';
      g.fillRect(rnd() * 256, rnd() * 256, 12 + rnd() * 28, 2 + rnd() * 3);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftMoteTexture(T) {
  const c = makeCanvas(64, 64);
  const g = get2d(c);
  if (g) {
    if (typeof g.createRadialGradient === 'function') {
      const rg = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      rg.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      rg.addColorStop(0.42, 'rgba(255,255,255,0.65)');
      rg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      g.fillStyle = rg;
    } else {
      g.fillStyle = '#ffffff';
    }
    g.fillRect(0, 0, 64, 64);
  }
  const tex = new T.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * DEFAULT FALLBACK BUILDING METADATA (Used only if buildingsMeta omitted)
 * ============================================================================ */

function makeFallbackBuildings(groundY) {
  const mkHouse = (name, x, z, rotY, w, d, twoStory, variant) => {
    const baseY = groundY(x, z);
    const deckY = 0.62;
    const wallH1 = 2.85;
    const verandaD = 1.18;
    const floor1LocalY = deckY + 0.14;
    let topRoofBaseY = deckY + wallH1 + 0.14;
    let topW = w + 1.45;
    let topD = d + verandaD + 1.35;
    let topZOff = verandaD * 0.38;
    let roofRise = 1.62;
    if (twoStory) {
      topRoofBaseY = floor1LocalY + wallH1 + 2.15;
      topW = w * 0.84 + 1.55;
      topD = d * 0.82 + 1.45;
      topZOff = -0.10;
      roofRise = 1.38;
    }
    return {
      name, kind: 'house', x, z, baseY, rotY, w, d, verandaD, twoStory, variant,
      deckY, floor1LocalY, wallH1,
      topRoofBaseY, topW, topD, topZOff, roofRise, curveLift: 0.30,
      extClosedGroup: null, interior1F: null,
    };
  };
  return [
    mkHouse('Northwest Minka House', -26.5, -12.5, 1.25, 6.4, 4.8, false, 0),
    mkHouse('Southwest Machiya House', -22.5, 11.5, 2.22, 6.8, 5.0, true, 1),
    mkHouse('Northeast Minka House', 22.5, -22.5, -0.85, 6.4, 4.8, false, 2),
    mkHouse('East Machiya House', 26.5, -7.5, -1.35, 6.8, 5.0, true, 3),
    mkHouse('Southeast Minka House', 20.5, 18.5, -2.38, 6.4, 4.8, false, 4),
    {
      name: 'Renji\'s Forge', kind: 'forge', x: -18.5, z: -4.0, baseY: groundY(-18.5, -4.0),
      rotY: Math.PI * 0.5, w: 7.2, d: 5.6, verandaD: 0, deckY: 0.42, floor1LocalY: 0.42,
      wallH1: 3.25, topRoofBaseY: 3.67, topW: 8.7, topD: 7.3, topZOff: 0.15, roofRise: 1.55, curveLift: 0.28,
      extClosedGroup: null, interior1F: null,
    },
    {
      name: 'Sora\'s Teahouse & Alchemy', kind: 'teahouse', x: 17.5, z: 4.0, baseY: groundY(17.5, 4.0),
      rotY: -Math.PI * 0.5, w: 6.8, d: 5.0, verandaD: 0, deckY: 0.50, floor1LocalY: 0.64,
      wallH1: 2.95, topRoofBaseY: 3.45, topW: 8.35, topD: 6.75, topZOff: 0.15, roofRise: 1.52, curveLift: 0.32,
      extClosedGroup: null, interior1F: null,
    },
    {
      name: 'Village Elder\'s Hall', kind: 'hall', x: -19.5, z: -22.5, baseY: groundY(-19.5, -22.5),
      rotY: Math.PI * 0.25, w: 9.4, d: 7.4, verandaD: 1.45, deckY: 1.0, floor1LocalY: 1.16,
      wallH1: 3.25, topRoofBaseY: 7.41, topW: 8.87, topD: 7.03, topZOff: 0, roofRise: 1.68, curveLift: 0.38,
      extClosedGroup: null, interior1F: null,
    },
    {
      name: 'Timber Watchtower', kind: 'watchtower', x: -5.6, z: -35.5, baseY: groundY(-5.6, -35.5),
      rotY: 0.18, w: 3.55, d: 3.55, verandaD: 0, deckY: 4.65, floor1LocalY: 4.65,
      wallH1: 2.70, topRoofBaseY: 7.35, topW: 4.5, topD: 4.5, topZOff: 0, roofRise: 1.45, curveLift: 0.32,
      extClosedGroup: null, interior1F: null,
    },
  ];
}

/* ============================================================================
 * MAIN BUILDER: buildVillageDetailPack(ctx)
 * ============================================================================ */

export function buildVillageDetailPack(ctx = {}) {
  const T = ctx.THREE;
  if (!T) throw new Error('buildVillageDetailPack requires ctx.THREE');
  const parentGroup = ctx.parentGroup || null;
  const groundY = typeof ctx.groundY === 'function' ? ctx.groundY : () => 0;
  const toonGrad = ctx.toonGrad || null;
  const STATIC_COLS = Array.isArray(ctx.STATIC_COLS) ? ctx.STATIC_COLS : null;

  const buildingsMeta = Array.isArray(ctx.buildingsMeta) && ctx.buildingsMeta.length > 0
    ? ctx.buildingsMeta.slice()
    : makeFallbackBuildings(groundY);

  // Append Sakura Shrine Pavilion (built in buildSanctuary at (11.8, -16.8), rotY = -0.52)
  const hasShrine = buildingsMeta.some((b) => b.kind === 'shrine');
  if (!hasShrine) {
    buildingsMeta.push({
      name: 'Sakura Shrine',
      kind: 'shrine',
      x: 11.8,
      z: -16.8,
      baseY: groundY(11.8, -16.8),
      rotY: -0.52,
      w: 5.2,
      d: 4.4,
      verandaD: 0,
      deckY: 0.72,
      floor1LocalY: 0.72,
      wallH1: 3.15,
      topRoofBaseY: 4.25,
      topW: 3.85,
      topD: 3.8,
      topZOff: 0,
      roofRise: 1.56,
      curveLift: 0.25,
      extClosedGroup: null,
      interior1F: null,
    });
  }

  const root = new T.Group();
  root.name = 'villageDetailPack';
  root.userData.dynamic = true; // Keep isolated from village.js batch pass

  const disposableGeos = [];
  const disposableMats = [];
  const disposableTex = [];

  const trackGeo = (g) => { if (g) { sanitizeGeo(g); disposableGeos.push(g); } return g; };
  const trackMat = (m) => { if (m) disposableMats.push(m); return m; };
  const trackTex = (tx) => { if (tx) disposableTex.push(tx); return tx; };

  // Scratch primitive geometries (disposed cleanly at end of build!)
  const tmpPrims = {
    box: new T.BoxGeometry(1, 1, 1),
    cyl8: new T.CylinderGeometry(0.5, 0.5, 1, 8),
    cyl6: new T.CylinderGeometry(0.5, 0.5, 1, 6),
    cyl12: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    cyl16: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    cone4: new T.ConeGeometry(0.5, 1, 4),
    cone6: new T.ConeGeometry(0.5, 1, 6),
    cone12: new T.ConeGeometry(0.5, 1, 12),
    sph8: new T.SphereGeometry(0.5, 8, 6),
    octa: new T.OctahedronGeometry(0.5, 0),
    dodec: new T.DodecahedronGeometry(0.5, 0),
    torus: new T.TorusGeometry(0.5, 0.08, 6, 16),
  };

  // Shared Vertex-Colored Materials with Subtle Weathered Stone & Cedar Grain (Zero custom GLSL, 0 extra DC!)
  const stoneTex = trackTex(createWeatheredStoneTexture(T));
  const cedarTex = trackTex(createCedarGrainTexture(T));
  const matStone = trackMat(new T.MeshToonMaterial({ color: 0xffffff, map: stoneTex, vertexColors: true, gradientMap: toonGrad }));
  const matCedar = trackMat(new T.MeshToonMaterial({ color: 0xffffff, map: cedarTex, vertexColors: true, gradientMap: toonGrad }));
  const matGold = trackMat(new T.MeshToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new T.Color(0x5a3e0a),
    emissiveIntensity: 0.28,
    gradientMap: toonGrad,
  }));
  const matBrightDS = trackMat(new T.MeshToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: T.DoubleSide,
    gradientMap: toonGrad,
  }));
  const matGlow = trackMat(new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }));

  // Accumulators for static merged meshes (5 Draw Calls total!)
  const accStone = createGeoAccumulator(T);
  const accCedar = createGeoAccumulator(T);
  const accGold = createGeoAccumulator(T);
  const accBright = createGeoAccumulator(T);
  const accGlow = createGeoAccumulator(T);

  const _wMat = new T.Matrix4();
  const _wPos = new T.Vector3();
  const _wQuat = new T.Quaternion();
  const _wScale = new T.Vector3(1, 1, 1);
  const _wEuler = new T.Euler();

  function makeWorldMatrix(x, y, z, rotY = 0) {
    _wPos.set(x, y, z);
    _wEuler.set(0, rotY, 0);
    _wQuat.setFromEuler(_wEuler);
    _wScale.set(1, 1, 1);
    return new T.Matrix4().compose(_wPos, _wQuat, _wScale);
  }

  /* ==========================================================================
   * 1. CENTERPIECE: STATUE OF THE SEVEN — ASTRAL DEITY STATUE at (4.4, -5.6)
   * ========================================================================== */
  const statueY = groundY(STATUE_X, STATUE_Z);
  const statuePos = { x: STATUE_X, y: statueY, z: STATUE_Z };
  const statueM = makeWorldMatrix(STATUE_X, statueY, STATUE_Z, -0.35);

  if (STATIC_COLS) {
    STATIC_COLS.push(STATUE_X, STATUE_Z, 1.32);
  }

  {
    // Deep slope-proof foundation skirt (-0.95m into ground)
    accStone.add(tmpPrims.cyl12, 0x676f84, 0, -0.42, 0, 3.76, 1.05, 3.76, 0, 0, 0, statueM);
    // Tier 1: Wide carved circular granite lotus plinth (r = 1.84m)
    accStone.add(tmpPrims.cyl16, 0xb8c0d4, 0, 0.14, 0, 3.68, 0.24, 3.68, 0, 0, 0, statueM);
    accGold.add(tmpPrims.torus, 0xffd778, 0, 0.26, 0, 3.44, 3.44, 0.72, Math.PI * 0.5, 0, 0, statueM);
    // Tier 2: Stepped carved stone drum (r = 1.46m)
    accStone.add(tmpPrims.cyl16, 0xcad2e4, 0, 0.38, 0, 2.92, 0.24, 2.92, 0, 0, 0, statueM);
    accStone.add(tmpPrims.cyl16, 0x7b839a, 0, 0.54, 0, 2.52, 0.14, 2.52, 0, 0, 0, statueM);
    // Tier 3: 12 Sculpted Stone & Gold-Tipped Lotus Petals crowning plinth!
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const px = Math.cos(a) * 1.18;
      const pz = Math.sin(a) * 1.18;
      accStone.add(tmpPrims.box, 0xdce4f4, px, 0.68, pz, 0.34, 0.42, 0.14, 0.34, -a + Math.PI * 0.5, 0, statueM);
      accGold.add(tmpPrims.octa, 0xffe082, Math.cos(a) * 1.28, 0.86, Math.sin(a) * 1.28, 0.14, 0.18, 0.14, 0, a, 0, statueM);
    }

    // Ornate Fluted Granite & Gold Pedestal Column (y = 0.60 .. 2.75)
    accStone.add(tmpPrims.cyl12, 0xc2cae0, 0, 1.56, 0, 1.16, 1.92, 1.16, 0, 0, 0, statueM);
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2;
      accStone.add(tmpPrims.cyl8, 0x8d96b0, Math.cos(a) * 0.56, 1.56, Math.sin(a) * 0.56, 0.14, 1.80, 0.14, 0, 0, 0, statueM);
    }
    // Gilded pedestal rings, carved altar tray & front offering emblem
    accGold.add(tmpPrims.torus, 0xffd770, 0, 0.86, 0, 1.32, 1.32, 1.15, Math.PI * 0.5, 0, 0, statueM);
    accGold.add(tmpPrims.torus, 0xffd770, 0, 2.34, 0, 1.36, 1.36, 1.25, Math.PI * 0.5, 0, 0, statueM);
    accStone.add(tmpPrims.cyl12, 0xd4dcf0, 0, 2.54, 0, 1.62, 0.22, 1.62, 0, 0, 0, statueM);
    accGold.add(tmpPrims.box, 0xffe088, 0, 1.62, 0.62, 0.34, 0.52, 0.10, 0, 0, Math.PI * 0.25, statueM);
    accGlow.add(tmpPrims.octa, 0x7ef6ff, 0, 1.62, 0.68, 0.16, 0.24, 0.10, 0, 0, 0, statueM);

    // Sculpted Wing-Frame Arch framing the floating Aether crystal (y = 2.5 .. 5.55)
    for (const side of [-1, 1]) {
      // Sweeping twin wing struts & tiered celestial feather blades
      for (let w = 0; w < 6; w++) {
        const u = w / 5;
        const wx = side * (0.95 + Math.sin(u * Math.PI) * 0.82 - u * 0.32);
        const wy = 2.75 + u * 2.45;
        const wz = -0.35 - Math.sin(u * Math.PI) * 0.18;
        const tilt = side * (0.55 - u * 0.92);
        const len = 0.72 + (1 - Math.abs(u - 0.45)) * 0.68;
        accStone.add(tmpPrims.box, 0xd8e0f4, wx, wy, wz, len, 0.22, 0.16, 0.08, side * -0.18, tilt, statueM);
        accGold.add(tmpPrims.box, 0xffd870, wx + side * 0.10, wy + 0.09, wz + 0.06, len * 0.85, 0.06, 0.08, 0.08, side * -0.18, tilt, statueM);
      }
      // Curved granite arch rib
      accStone.add(tmpPrims.cyl8, 0xa8b2cc, side * 1.18, 3.82, -0.28, 0.22, 2.35, 0.22, 0, 0, side * 0.18, statueM);
    }
    // Crown Celestial Crest at apex of Wing-Frame Arch
    accGold.add(tmpPrims.octa, 0xffe27a, 0, 5.56, -0.34, 0.42, 0.74, 0.24, 0, 0, 0, statueM);
    accGold.add(tmpPrims.torus, 0xffd770, 0, 5.42, -0.34, 0.86, 0.86, 0.72, 0, 0, 0, statueM);
    accGlow.add(tmpPrims.octa, 0x9cfaff, 0, 5.56, -0.26, 0.18, 0.34, 0.18, 0, 0, 0, statueM);
  }

  // Animated Statue Components (4 lean DC: crystal core, 2 counter-rotating astrolabe rings, ground halo)
  const crystalAcc = createGeoAccumulator(T);
  crystalAcc.add(tmpPrims.octa, 0x62f0ff, 0, 0, 0, 0.78, 1.52, 0.78);
  crystalAcc.add(tmpPrims.octa, 0xfff0a8, 0, 0, 0, 0.48, 0.86, 0.48, 0, Math.PI * 0.25, 0);
  crystalAcc.add(tmpPrims.octa, 0x9efaff, 0, 0.88, 0, 0.22, 0.34, 0.22);
  crystalAcc.add(tmpPrims.octa, 0x9efaff, 0, -0.88, 0, 0.22, 0.34, 0.22);
  const statueCrystalGeo = trackGeo(crystalAcc.build());
  const statueCrystalMat = trackMat(new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }));
  const statueCrystalMesh = new T.Mesh(statueCrystalGeo, statueCrystalMat);
  statueCrystalMesh.position.set(STATUE_X, statueY + 3.92, STATUE_Z);
  statueCrystalMesh.castShadow = false;
  root.add(statueCrystalMesh);

  // Outer Golden Celestial Astrolabe Ring
  const ring1Acc = createGeoAccumulator(T);
  ring1Acc.add(tmpPrims.torus, 0xffd86e, 0, 0, 0, 2.52, 2.52, 0.95);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ring1Acc.add(tmpPrims.box, 0xffe696, Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0, 0.14, 0.08, 0.10, 0, 0, a);
    if (i % 2 === 0) {
      ring1Acc.add(tmpPrims.octa, 0x76f2ff, Math.cos(a) * 1.38, Math.sin(a) * 1.38, 0, 0.14, 0.14, 0.14);
    }
  }
  const statueRing1Geo = trackGeo(ring1Acc.build());
  const statueRing1Mesh = new T.Mesh(statueRing1Geo, matGold);
  statueRing1Mesh.position.set(STATUE_X, statueY + 3.92, STATUE_Z);
  statueRing1Mesh.castShadow = false;
  root.add(statueRing1Mesh);

  // Inner Counter-Rotating Celestial Astrolabe Ring
  const ring2Acc = createGeoAccumulator(T);
  ring2Acc.add(tmpPrims.torus, 0xffe692, 0, 0, 0, 1.82, 1.82, 0.85);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ring2Acc.add(tmpPrims.octa, 0x7cf6ff, Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0, 0.16, 0.16, 0.16);
  }
  const statueRing2Geo = trackGeo(ring2Acc.build());
  const statueRing2Mesh = new T.Mesh(statueRing2Geo, matGold);
  statueRing2Mesh.position.set(STATUE_X, statueY + 3.92, STATUE_Z);
  statueRing2Mesh.castShadow = false;
  root.add(statueRing2Mesh);

  // Glowing Ground Halo Disc (Procedural Rune CanvasTexture, 0 GLSL pow!)
  const haloTex = trackTex(createStatueHaloTexture(T));
  const statueHaloGeo = trackGeo(new T.PlaneGeometry(4.9, 4.9));
  statueHaloGeo.rotateX(-Math.PI * 0.5);
  const statueHaloMat = trackMat(new T.MeshBasicMaterial({
    map: haloTex,
    color: 0xb8fbff,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: T.DoubleSide,
  }));
  const statueHaloMesh = new T.Mesh(statueHaloGeo, statueHaloMat);
  statueHaloMesh.position.set(STATUE_X, statueY + 0.055, STATUE_Z);
  statueHaloMesh.renderOrder = 2;
  root.add(statueHaloMesh);

  /* ==========================================================================
   * 2. ORNATE INAZUMA ROOF & EAVES CRAFTSMANSHIP ON ALL VILLAGE BUILDINGS
   *    (Cutaway-Aware InstancedMeshes for Enterable Buildings!)
   * ========================================================================== */

  // Build 5 reusable sculpted prototype geometries for InstancedMeshes:
  // (A) Sculpted Golden Onigawara / Shachihoko curved ridge end-finial
  const onigawaraGeo = (() => {
    const acc = createGeoAccumulator(T);
    acc.add(tmpPrims.box, 0xffd770, 0, 0.14, 0, 0.24, 0.32, 0.34);
    acc.add(tmpPrims.cone4, 0xffe48c, 0.06, 0.44, 0, 0.24, 0.44, 0.26, 0, Math.PI * 0.25, -0.34);
    acc.add(tmpPrims.cyl8, 0xfff0b2, 0.14, 0.16, 0, 0.22, 0.08, 0.22, 0, 0, Math.PI * 0.5);
    acc.add(tmpPrims.octa, 0xffb84d, -0.04, 0.56, 0, 0.14, 0.18, 0.14);
    return trackGeo(acc.build());
  })();

  // (B) Gilded Central Ridge Crest Medallion
  const ridgeCrestGeo = (() => {
    const acc = createGeoAccumulator(T);
    acc.add(tmpPrims.box, 0xc98a2e, 0, 0.08, 0, 0.62, 0.16, 0.34);
    acc.add(tmpPrims.cyl12, 0xffd970, 0, 0.34, 0, 0.52, 0.09, 0.52, Math.PI * 0.5, 0, 0);
    acc.add(tmpPrims.torus, 0xfff0b0, 0, 0.34, 0, 0.54, 0.54, 0.90);
    acc.add(tmpPrims.octa, 0xfff4c4, 0, 0.66, 0, 0.16, 0.22, 0.16);
    for (const sx of [-1, 1]) {
      acc.add(tmpPrims.box, 0xffd264, sx * 0.38, 0.24, 0, 0.30, 0.08, 0.12, 0, 0, sx * 0.45);
    }
    return trackGeo(acc.build());
  })();

  // (C) Carved Dark-Cedar Eaves Rafters & Dou Gong Stepped Corbel Bracket Cluster
  const douGongGeo = (() => {
    const acc = createGeoAccumulator(T);
    // Stepped corbel arms (dou & gong) + vermilion/gold bearing block + protruding rafters
    acc.add(tmpPrims.box, 0x4f3036, 0, 0.0, 0, 0.22, 0.12, 0.26);
    acc.add(tmpPrims.box, 0xb83842, 0, 0.10, 0.04, 0.44, 0.09, 0.32);
    acc.add(tmpPrims.box, 0x623b42, 0, 0.19, 0.08, 0.68, 0.10, 0.40);
    acc.add(tmpPrims.box, 0xffd778, 0, 0.10, 0.21, 0.12, 0.08, 0.04);
    for (const rx of [-0.26, 0, 0.26]) {
      acc.add(tmpPrims.box, 0x8e5940, rx, 0.28, 0.14, 0.07, 0.08, 0.54, 0.18, 0, 0);
    }
    return trackGeo(acc.build());
  })();

  // (D) Wooden Lattice Window Shutters (Kōshi) + Hanging Wooden Flower Planter Box
  const shutterPlanterGeo = (() => {
    const acc = createGeoAccumulator(T);
    // Left & right open louvered wooden shutters framing a ~0.98m wide shoji window
    for (const sx of [-1, 1]) {
      const cx = sx * 0.64;
      acc.add(tmpPrims.box, 0x523238, cx, 0.0, 0.02, 0.28, 1.18, 0.055);
      for (let s = -2; s <= 2; s++) {
        acc.add(tmpPrims.box, 0x8c5740, cx, s * 0.20, 0.045, 0.22, 0.04, 0.03);
      }
      acc.add(tmpPrims.box, 0xffd778, cx - sx * 0.11, 0.38, 0.055, 0.05, 0.08, 0.02);
      acc.add(tmpPrims.box, 0xffd778, cx - sx * 0.11, -0.38, 0.055, 0.05, 0.08, 0.02);
    }
    // Hanging cedar flower planter box tucked cleanly beneath window sill
    acc.add(tmpPrims.box, 0x9c6142, 0, -0.74, 0.18, 1.12, 0.24, 0.30);
    acc.add(tmpPrims.box, 0x523238, 0, -0.61, 0.18, 1.18, 0.05, 0.34);
    acc.add(tmpPrims.box, 0x3b2626, 0, -0.63, 0.18, 1.04, 0.04, 0.24); // Soil bed
    for (const bx of [-0.42, 0.42]) {
      acc.add(tmpPrims.box, 0x523238, bx, -0.88, 0.10, 0.07, 0.18, 0.24, -0.35, 0, 0);
    }
    // Lush emerald-green foliage & trailing ivy leaves overflowing planter rim (untinted!)
    for (let i = 0; i < 6; i++) {
      const lx = -0.44 + i * 0.176;
      acc.add(tmpPrims.dodec, i % 2 === 0 ? 0x4ea858 : 0x62bd66, lx, -0.58, 0.22 + (i % 2) * 0.05, 0.23, 0.19, 0.21);
      if (i % 2 === 0) {
        acc.add(tmpPrims.dodec, 0x3b8f48, lx, -0.70, 0.32, 0.16, 0.19, 0.15);
      }
    }
    return trackGeo(acc.build());
  })();

  // (E) Overflowing Multi-Blossom Window Planter Flower Cluster (pure white -> crisp instanceColor tint!)
  const windowBlossomGeo = (() => {
    const acc = createGeoAccumulator(T);
    // Multi-layered vibrant blossom crowns (tinted sakura-pink, marigold-gold, or luminous cyan via setColorAt!)
    for (let i = 0; i < 9; i++) {
      const fx = -0.44 + i * 0.11;
      const fy = 0.05 + (i % 2) * 0.075 + (i % 3 === 1 ? 0.03 : 0);
      const fz = 0.02 + ((i * 7) % 3 - 1) * 0.08;
      acc.add(tmpPrims.dodec, 0xffffff, fx, fy, fz, 0.17, 0.15, 0.17, i * 0.4, i * 0.7, 0);
    }
    // Delicate warm cream-white highlight buds
    for (let i = 0; i < 4; i++) {
      const fx = -0.33 + i * 0.22;
      acc.add(tmpPrims.sph8, 0xfffaf0, fx, 0.13, 0.08, 0.10, 0.10, 0.10);
    }
    return trackGeo(acc.build());
  })();

  // (F) Cozy Interior Accent (Miniature Sakura Bonsai Table + Gold Screen Accent + Mini Lantern)
  const interiorAccentGeo = (() => {
    const acc = createGeoAccumulator(T);
    // Low dark lacquer bonsai stand
    acc.add(tmpPrims.box, 0x5a3228, 0, 0.22, 0, 0.44, 0.05, 0.36);
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.14, 0.14]) {
        acc.add(tmpPrims.box, 0x452620, lx, 0.11, lz, 0.045, 0.22, 0.045);
      }
    }
    // Celadon bonsai tray + gnarled trunk + sakura-pink & green canopy
    acc.add(tmpPrims.box, 0x568496, 0, 0.29, 0, 0.28, 0.09, 0.20);
    acc.add(tmpPrims.cyl6, 0x52342c, -0.03, 0.44, 0, 0.06, 0.26, 0.06, 0, 0, -0.28);
    acc.add(tmpPrims.dodec, 0xff9ec2, 0.05, 0.58, 0.02, 0.24, 0.18, 0.20);
    acc.add(tmpPrims.dodec, 0xffb8d4, -0.07, 0.52, -0.03, 0.18, 0.14, 0.16);
    acc.add(tmpPrims.dodec, 0x62ab60, 0.02, 0.46, 0.05, 0.14, 0.10, 0.14);
    // Miniature painted gold-leaf accent folding screen behind bonsai
    acc.add(tmpPrims.box, 0x4a2c2a, 0, 0.44, -0.17, 0.48, 0.44, 0.025);
    acc.add(tmpPrims.box, 0xf6d884, 0, 0.44, -0.155, 0.43, 0.38, 0.018);
    acc.add(tmpPrims.dodec, 0x467452, 0.08, 0.42, -0.14, 0.14, 0.12, 0.02);
    // Warm mini candle lantern sitting on corner of stand
    acc.add(tmpPrims.box, 0xffe49c, 0.16, 0.33, 0.09, 0.09, 0.14, 0.09);
    acc.add(tmpPrims.box, 0x4a2c2a, 0.16, 0.41, 0.09, 0.11, 0.02, 0.11);
    return trackGeo(acc.build());
  })();

  // Collect per-building ornament instance records (with ownerGroup reference for cutaway sync!)
  const oniList = [];
  const crestList = [];
  const douGongList = [];
  const shutterList = [];
  const blossomList = [];
  const interiorList = [];
  const clothSpecs = []; // For batched wind-swaying Noren & Nobori

  const flowerTints = [0xff86b4, 0xffc84a, 0x6eeaff, 0xff92c4, 0xffd258];

  function addBldgInstance(list, bMat, ownerGroup, lx, ly, lz, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, colorHex = 0xffffff) {
    const lm = new T.Matrix4().compose(
      new T.Vector3(lx, ly, lz),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
      new T.Vector3(sx, sy, sz)
    );
    const wm = new T.Matrix4().multiplyMatrices(bMat, lm);
    list.push({ mat: wm, ownerGroup: ownerGroup || null, colorHex });
  }

  for (let bi = 0; bi < buildingsMeta.length; bi++) {
    const b = buildingsMeta[bi];
    const bMat = makeWorldMatrix(b.x, b.baseY, b.z, b.rotY);
    const roofOwner = b.extClosedGroup || null;
    const ridgeY = b.topRoofBaseY + b.roofRise + 0.22;
    const halfSpan = b.topW * 0.5;
    const zOff = b.topZOff || 0;
    const finScale = b.kind === 'hall' ? 1.35 : (b.kind === 'watchtower' ? 0.92 : 1.05);

    // 1. Twin Golden Onigawara Curved Ridge End-Finials + Central Gilded Crest Medallion
    addBldgInstance(oniList, bMat, roofOwner, -halfSpan, ridgeY, zOff, finScale, finScale, finScale, 0, Math.PI, 0);
    addBldgInstance(oniList, bMat, roofOwner, halfSpan, ridgeY, zOff, finScale, finScale, finScale, 0, 0, 0);
    addBldgInstance(crestList, bMat, roofOwner, 0, ridgeY + 0.04, zOff, finScale * 1.1, finScale * 1.1, finScale * 1.1, 0, 0, 0);

    // Extra lower-tier roof accents on Elder Hall!
    if (b.kind === 'hall' && b.lowerRoofY != null) {
      const lrY = b.lowerRoofY + 1.45 + 0.20;
      const lrHalfW = (b.w + 2.2) * 0.5;
      const lrZ = (b.verandaD || 1.45) * 0.3;
      addBldgInstance(oniList, bMat, roofOwner, -lrHalfW, lrY, lrZ, 1.05, 1.05, 1.05, 0, Math.PI, 0);
      addBldgInstance(oniList, bMat, roofOwner, lrHalfW, lrY, lrZ, 1.05, 1.05, 1.05, 0, 0, 0);
    }

    // 2. Carved Dark-Cedar Eaves Rafters & Dou Gong Brackets along Front Eaves
    const frontEaveZ = b.kind === 'house'
      ? (b.d * 0.5 + (b.verandaD || 1.18) - 0.14)
      : (b.kind === 'hall'
        ? (b.d * 0.5 + (b.verandaD || 1.45) - 0.12)
        : (b.d * 0.5 + 0.06));
    const frontEaveY = b.kind === 'watchtower'
      ? (b.topRoofBaseY - 0.34)
      : (b.floor1LocalY + b.wallH1 - 0.32);

    const nBrackets = b.kind === 'hall' ? 5 : (b.kind === 'watchtower' ? 3 : 4);
    const bSpan = b.w * 0.84;
    for (let k = 0; k < nBrackets; k++) {
      const bx = nBrackets === 1 ? 0 : (-bSpan * 0.5 + (k / (nBrackets - 1)) * bSpan);
      addBldgInstance(douGongList, bMat, roofOwner, bx, frontEaveY, frontEaveZ, 1.0, 1.0, 1.0, 0, 0, 0);
    }

    // 3. Wooden Lattice Window Shutters (Kōshi) + Overflowing Window Flower Planter Boxes
    if (b.kind === 'house') {
      const tintA = flowerTints[bi % flowerTints.length];
      const tintB = flowerTints[(bi + 2) % flowerTints.length];
      // Front flanking shoji windows
      for (const sx of [-1, 1]) {
        const wx = sx * (b.w * 0.34);
        const wy = b.deckY + 1.48;
        const wz = b.d * 0.5 + 0.05;
        addBldgInstance(shutterList, bMat, roofOwner, wx, wy, wz, 1.0, 1.0, 1.0, 0, 0, 0);
        addBldgInstance(blossomList, bMat, roofOwner, wx, wy - 0.56, wz + 0.18, 1.0, 1.0, 1.0, 0, 0, 0, sx < 0 ? tintA : tintB);
      }
      // Side shoji windows (-X and +X)
      for (const sx of [-1, 1]) {
        const wx = sx * (b.w * 0.5 + 0.05);
        const wy = b.deckY + 1.52;
        const ry = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        addBldgInstance(shutterList, bMat, roofOwner, wx, wy, 0, 1.15, 1.02, 1.0, 0, ry, 0);
        addBldgInstance(blossomList, bMat, roofOwner, wx + sx * 0.18, wy - 0.56, 0, 1.15, 1.0, 1.0, 0, ry, 0, tintB);
      }
      // 2-Story Machiya upper balcony shutters
      if (b.twoStory) {
        const w2 = b.w * 0.84;
        const d2 = b.d * 0.82;
        const y2 = b.deckY + b.wallH1 + 0.14 + 2.15 * 0.5 + 0.05;
        const z2 = -0.10 + d2 * 0.5 + 0.03;
        for (const sx of [-1, 1]) {
          addBldgInstance(shutterList, bMat, roofOwner, sx * (w2 * 0.25), y2, z2, 0.96, 0.92, 0.88, 0, 0, 0);
          addBldgInstance(blossomList, bMat, roofOwner, sx * (w2 * 0.25), y2 - 0.52, z2 + 0.16, 0.96, 0.95, 0.88, 0, 0, 0, tintA);
        }
      }

      // 4. Inner Doorway-Lintel Wind-Swaying Noren Valance (strictly y >= 2.26m above floor!)
      const norenTile = bi % 2 === 0 ? { col: 3, row: 0 } : { col: 0, row: 1 };
      const topY = b.floor1LocalY + 2.74; // panel height 0.46 -> bottom at floor1LocalY + 2.28m >= 2.25m!
      for (let p = 0; p < 3; p++) {
        const lx = (p - 1) * 0.54;
        const [wx, wz] = localToWorldXZ(b.x, b.z, b.rotY, lx, b.d * 0.5 + 0.12);
        clothSpecs.push({
          x: wx, y: b.baseY + topY, z: wz, rotY: b.rotY,
          w: 0.48, h: 0.46, col: norenTile.col, row: norenTile.row,
          ph: bi * 1.3 + p * 0.7, amp: 0.10, ownerGroup: roofOwner,
        });
      }

      // 5. Cozy Interior Bonsai & Gold-Screen Accent (verified 100% clear of existing furniture & doorway!)
      const intOwner = b.interior1F || null;
      const inY = b.floor1LocalY + 0.04;
      if (b.twoStory) {
        addBldgInstance(interiorList, bMat, intOwner, -2.78, inY, 1.46, 1.0, 1.0, 1.0, 0, Math.PI * 0.5, 0);
      } else {
        addBldgInstance(interiorList, bMat, intOwner, -2.74, inY, 1.40, 1.0, 1.0, 1.0, 0, Math.PI * 0.5, 0);
      }
    } else if (b.kind === 'hall') {
      // Elder Hall front & side window shutters + overflowing sakura/gold blossoms
      for (const sx of [-1, 1]) {
        const wy = b.floor1LocalY + 1.56;
        addBldgInstance(shutterList, bMat, roofOwner, sx * 3.35, wy, b.d * 0.5 + 0.06, 1.18, 1.08, 1.0, 0, 0, 0);
        addBldgInstance(blossomList, bMat, roofOwner, sx * 3.35, wy - 0.60, b.d * 0.5 + 0.24, 1.18, 1.0, 1.0, 0, 0, 0, 0xffd258);
        for (const wz of [-1.45, 1.45]) {
          const ry = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
          addBldgInstance(shutterList, bMat, roofOwner, sx * (b.w * 0.5 + 0.06), b.floor1LocalY + 1.62, wz, 1.32, 1.12, 1.0, 0, ry, 0);
          addBldgInstance(blossomList, bMat, roofOwner, sx * (b.w * 0.5 + 0.24), b.floor1LocalY + 1.00, wz, 1.32, 1.0, 1.0, 0, ry, 0, 0xff86b4);
        }
      }
      // Grand Royal Navy-Gold Crest Noren hung across Elder Hall Veranda Entrance (bottom at floorE1 + 2.40m >= 2.25m!)
      const topY = b.floor1LocalY + 3.04; // height 0.64 -> bottom at floorE1 + 2.40m!
      for (let p = 0; p < 4; p++) {
        const lx = (p - 1.5) * 0.56;
        const [wx, wz] = localToWorldXZ(b.x, b.z, b.rotY, lx, b.d * 0.5 + (b.verandaD || 1.45) - 0.08);
        clothSpecs.push({
          x: wx, y: b.baseY + topY, z: wz, rotY: b.rotY,
          w: 0.50, h: 0.64, col: 2, row: 0,
          ph: 4.1 + p * 0.65, amp: 0.11, ownerGroup: null,
        });
      }
      // Twin Cozy Interior Sakura Bonsai & Gold-Screen Accents flanking Elder Hall Entry (clear of doorway ±1.12 & Getabako ±2.25!)
      const intOwner = b.interior1F || null;
      for (const sx of [-1, 1]) {
        addBldgInstance(interiorList, bMat, intOwner, sx * 1.44, b.floor1LocalY + 0.04, 2.98, 1.05, 1.05, 1.05, 0, Math.PI, 0);
      }
    } else if (b.kind === 'teahouse') {
      // Indigo-Pink Seigaiha Wave Motif Noren spanning Tea House central walk-in arch (bottom at floorTeaY + 2.34m!)
      const topY = b.floor1LocalY + 2.86; // height 0.52 -> bottom at floorTeaY + 2.34m >= 2.25m!
      for (let p = 0; p < 3; p++) {
        const lx = (p - 1) * 0.46;
        const [wx, wz] = localToWorldXZ(b.x, b.z, b.rotY, lx, b.d * 0.46 + 0.04);
        clothSpecs.push({
          x: wx, y: b.baseY + topY, z: wz, rotY: b.rotY,
          w: 0.42, h: 0.52, col: 0, row: 0,
          ph: 1.7 + p * 0.55, amp: 0.12, ownerGroup: null,
        });
      }
    } else if (b.kind === 'forge') {
      // Crimson-Gold Flame Motif Noren framing Forge side-front arch (clear of existing noren, bottom at deckY + 2.42m!)
      const topY = b.deckY + b.wallH1 - 0.22; // 3.03 - 0.58 = 2.45m >= 2.25m!
      for (let p = 0; p < 3; p++) {
        const lx = -2.18 + (p - 1) * 0.48;
        const [wx, wz] = localToWorldXZ(b.x, b.z, b.rotY, lx, b.d * 0.44 + 0.04);
        clothSpecs.push({
          x: wx, y: b.baseY + topY, z: wz, rotY: b.rotY,
          w: 0.44, h: 0.58, col: 1, row: 0,
          ph: 2.8 + p * 0.6, amp: 0.11, ownerGroup: null,
        });
      }
    }
  }

  // Helper to compile cutaway-aware InstancedMeshes
  const cutawayIMTrackers = [];
  function compileBldgIM(geo, mat, list, useColor = false) {
    if (!list.length) return null;
    const im = new T.InstancedMesh(geo, mat, list.length);
    im.castShadow = false;
    im.receiveShadow = true;
    const _c = new T.Color();
    for (let i = 0; i < list.length; i++) {
      im.setMatrixAt(i, list[i].mat);
      if (useColor) {
        _c.setHex(list[i].colorHex);
        im.setColorAt(i, _c);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (useColor && im.instanceColor) im.instanceColor.needsUpdate = true;
    root.add(im);
    const hasOwners = list.some((it) => it.ownerGroup !== null);
    if (hasOwners) {
      cutawayIMTrackers.push({
        im,
        items: list,
        lastVis: list.map(() => true),
      });
    }
    return im;
  }

  const imOnigawara = compileBldgIM(onigawaraGeo, matGold, oniList, false);
  const imRidgeCrest = compileBldgIM(ridgeCrestGeo, matGold, crestList, false);
  const imDouGong = compileBldgIM(douGongGeo, matCedar, douGongList, false);
  const imShutters = compileBldgIM(shutterPlanterGeo, matCedar, shutterList, false);
  const imBlossoms = compileBldgIM(windowBlossomGeo, matBrightDS, blossomList, true);
  const imInteriors = compileBldgIM(interiorAccentGeo, matCedar, interiorList, false);

  /* ==========================================================================
   * 3. 12 GLOWING CARVED STONE LANTERNS (TŌRŌ) LINING PLAZA & COBBLESTONE PATHS
   *    (2 InstancedMeshes Total: Carved Stone Frame + Auto-Brightening Core!)
   * ========================================================================== */
  const toroPositions = [
    [-2.8, -3.8, 0.25],   // Plaza NW entry
    [2.6, -3.2, -0.35],   // Plaza NE toward Statue
    [-6.4, 2.2, 0.72],    // Plaza SW toward Hana & Well
    [3.4, 2.8, -0.58],    // Plaza SE lane entry
    [-13.8, -1.2, 0.15],  // Forge North lane
    [-13.8, -8.4, 0.60],  // Forge-to-Elder lane
    [-11.2, -18.8, 0.85], // Elder Hall lane
    [10.2, -0.8, -0.42],  // Tea & Alchemy North entry
    [9.8, 9.8, -0.92],    // Tea Garden corner
    [-7.4, 10.6, 0.35],   // Old Stone Well frame
    [-2.6, -22.8, 0.05],  // North Avenue West
    [2.6, -22.8, -0.05],  // North Avenue East
  ];

  const toroStoneGeo = (() => {
    const acc = createGeoAccumulator(T);
    // Deep footing + stepped weathered hexagonal lotus base + carved waisted shaft + moss patches
    acc.add(tmpPrims.cyl6, 0x626a7c, 0, -0.18, 0, 1.00, 0.45, 1.00);
    acc.add(tmpPrims.cyl6, 0x767f92, 0, 0.14, 0, 0.90, 0.24, 0.90);
    acc.add(tmpPrims.cyl6, 0x8e96a8, 0, 0.30, 0, 0.66, 0.12, 0.66); // carved base lotus collar
    acc.add(tmpPrims.cyl6, 0xb2b9c8, 0, 0.78, 0, 0.34, 1.02, 0.34);
    acc.add(tmpPrims.cyl6, 0x9aa2b4, 0, 0.78, 0, 0.42, 0.14, 0.42); // carved shaft waist ring
    acc.add(tmpPrims.cyl6, 0xbfc6d4, 0, 1.32, 0, 0.62, 0.14, 0.62); // lower lotus petal cradle
    acc.add(tmpPrims.cyl6, 0xcad0de, 0, 1.43, 0, 0.78, 0.16, 0.78); // firebox table
    // 6 carved corner firebox mullions framing the glowing core
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      acc.add(tmpPrims.box, 0x6c7488, Math.cos(a) * 0.24, 1.70, Math.sin(a) * 0.24, 0.055, 0.44, 0.055);
      // Subtle weathered moss tufts tucked on base ledges & eaves corners
      if (k % 2 === 0) {
        acc.add(tmpPrims.dodec, 0x5c8052, Math.cos(a) * 0.38, 0.27, Math.sin(a) * 0.38, 0.16, 0.08, 0.15, 0.2, a, 0);
        acc.add(tmpPrims.dodec, 0x6a8e5c, Math.cos(a + 0.3) * 0.44, 1.98, Math.sin(a + 0.3) * 0.44, 0.18, 0.09, 0.16, 0, a, 0.2);
      }
    }
    // Sweeping hexagonal pagoda roof cap with upturned corner ridges + golden jewel finial (hōju)
    acc.add(tmpPrims.cyl6, 0x7e879c, 0, 1.93, 0, 1.08, 0.08, 1.08);
    acc.add(tmpPrims.cone6, 0x6d758b, 0, 2.12, 0, 1.28, 0.42, 1.28);
    acc.add(tmpPrims.cyl6, 0x9aa2b6, 0, 2.31, 0, 0.34, 0.08, 0.34);
    acc.add(tmpPrims.octa, 0xffd778, 0, 2.44, 0, 0.18, 0.24, 0.18);
    return trackGeo(acc.build());
  })();

  const toroCoreGeo = (() => {
    const g = new T.CylinderGeometry(0.18, 0.18, 0.38, 6);
    g.translate(0, 1.68, 0);
    return trackGeo(g);
  })();
  const toroCoreMat = trackMat(new T.MeshBasicMaterial({ color: 0xffe4a0 }));

  const toroStoneIM = new T.InstancedMesh(toroStoneGeo, matStone, toroPositions.length);
  toroStoneIM.castShadow = true;
  toroStoneIM.receiveShadow = true;
  const toroCoreIM = new T.InstancedMesh(toroCoreGeo, toroCoreMat, toroPositions.length);
  toroCoreIM.castShadow = false;
  toroCoreIM.receiveShadow = false;
  toroCoreIM.instanceMatrix = toroStoneIM.instanceMatrix;

  for (let i = 0; i < toroPositions.length; i++) {
    const [tx, tz, ry] = toroPositions[i];
    const ty = groundY(tx, tz);
    toroStoneIM.setMatrixAt(i, makeWorldMatrix(tx, ty, tz, ry));
    if (STATIC_COLS) STATIC_COLS.push(tx, tz, 0.44);
  }
  toroStoneIM.instanceMatrix.needsUpdate = true;
  root.add(toroStoneIM, toroCoreIM);

  /* ==========================================================================
   * 4. SHRINE APPROACH NOBORI BANNERS + WOODEN EMA WISH-PLAQUE RACK
   * ========================================================================== */
  const noboriSpots = [
    [-3.2, -12.0, 0.12, 1],   // West Torii-to-Shrine approach (Vermilion-Gold)
    [3.2, -12.0, -0.12, 2],   // East Torii-to-Shrine approach (Ivory-Sakura)
    [8.6, -15.2, -0.45, 1],   // Shrine Pavilion West flank
    [13.2, -13.0, -0.58, 2],  // Shrine Pavilion East flank
  ];
  for (let i = 0; i < noboriSpots.length; i++) {
    const [nx, nz, ry, tileCol] = noboriSpots[i];
    const ny = groundY(nx, nz);
    const nm = makeWorldMatrix(nx, ny, nz, ry);
    // Stone collar + lacquered tall banner mast + golden finial + horizontal top arm
    accStone.add(tmpPrims.cyl8, 0x6c7388, 0, 0.08, 0, 0.42, 0.55, 0.42, 0, 0, 0, nm);
    accCedar.add(tmpPrims.cyl8, 0x522e30, 0, 2.05, 0, 0.09, 4.10, 0.09, 0, 0, 0, nm);
    accCedar.add(tmpPrims.box, 0x522e30, 0.36, 3.92, 0, 0.72, 0.055, 0.055, 0, 0, 0, nm);
    accGold.add(tmpPrims.sph8, 0xffd770, 0, 4.16, 0, 0.16, 0.16, 0.16, 0, 0, 0, nm);
    if (STATIC_COLS) STATIC_COLS.push(nx, nz, 0.28);

    const [bx, bz] = localToWorldXZ(nx, nz, ry, 0.36, 0);
    clothSpecs.push({
      x: bx, y: ny + 3.88, z: bz, rotY: ry,
      w: 0.66, h: 2.15, col: tileCol, row: 1,
      ph: i * 1.45, amp: 0.13, ownerGroup: null,
    });
  }

  // Wooden Ema Wish-Plaque Rack at (-5.8, -14.8) facing SE near Ayaka & Sacred Sakura
  {
    const ex = -5.8, ez = -14.8, eRot = 0.65;
    const ey = groundY(ex, ez);
    const em = makeWorldMatrix(ex, ey, ez, eRot);
    if (STATIC_COLS) STATIC_COLS.push(ex, ez, 0.95);

    // Stone base shoes & twin vermilion/cedar frame uprights
    for (const sx of [-1.05, 1.05]) {
      accStone.add(tmpPrims.box, 0x70778e, sx, 0.02, 0, 0.32, 0.52, 0.36, 0, 0, 0, em);
      accCedar.add(tmpPrims.box, 0x5a3438, sx, 1.18, 0, 0.12, 2.20, 0.12, 0, 0, 0, em);
    }
    // 3 Horizontal plaque hanging rails + curved cedar shingle shelter roof
    for (const ry of [0.85, 1.24, 1.63]) {
      accCedar.add(tmpPrims.box, 0x9c6442, 0, ry, 0, 2.04, 0.06, 0.06, 0, 0, 0, em);
    }
    accCedar.add(tmpPrims.box, 0x523036, 0, 2.12, 0, 2.45, 0.10, 0.24, 0, 0, 0, em);
    accCedar.add(tmpPrims.box, 0x465878, 0, 2.28, -0.22, 2.68, 0.10, 0.56, 0.34, 0, 0, em);
    accCedar.add(tmpPrims.box, 0x465878, 0, 2.28, 0.22, 2.68, 0.10, 0.56, -0.34, 0, 0, em);
    accGold.add(tmpPrims.box, 0xffd770, 0, 2.40, 0, 2.74, 0.10, 0.14, 0, 0, 0, em);

    // 36 Tiny Colorful Hanging Wooden Ema Prayer Tablets with Red Silk Ties!
    const emaPalette = [0xf7dfb4, 0xffa6c4, 0xffe27a, 0x98e6ff, 0xf2e8d4, 0xff9284];
    for (let row = 0; row < 3; row++) {
      const py = 0.85 + row * 0.39;
      for (let col = 0; col < 12; col++) {
        const px = -0.88 + col * 0.16;
        const tilt = ((row * 13 + col * 7) % 5 - 2) * 0.055;
        const pz = ((row + col) % 2 === 0) ? 0.04 : -0.04;
        const cHex = emaPalette[(row * 5 + col) % emaPalette.length];
        accBright.add(tmpPrims.box, cHex, px, py - 0.14, pz, 0.125, 0.15, 0.02, 0, 0, tilt, em);
        accBright.add(tmpPrims.box, 0xd83244, px, py - 0.05, pz, 0.025, 0.06, 0.025, 0, 0, 0, em);
      }
    }
  }

  /* ==========================================================================
   * 5. ROCKING BAMBOO WATER FOUNTAIN (SHISHI-ODOSHI) + OUTDOOR LACQUERED TEA DECK
   * ========================================================================== */
  // 5A. Shishi-odoshi Bamboo Fountain at (16.2, 9.2) beside Sora & Mei's Tea House
  const shishiX = 16.2;
  const shishiZ = 9.2;
  const shishiY = groundY(shishiX, shishiZ);
  const shishiRot = -1.72; // Faces West-SW toward Tea Terrace
  const shishiM = makeWorldMatrix(shishiX, shishiY, shishiZ, shishiRot);
  if (STATIC_COLS) STATIC_COLS.push(shishiX, shishiZ, 0.92);

  {
    // Carved mossy Tsukubai stone basin & surrounding river boulders
    accStone.add(tmpPrims.cyl12, 0x6d7584, 0, -0.10, 0, 1.48, 0.56, 1.48, 0, 0, 0, shishiM);
    accStone.add(tmpPrims.cyl12, 0x859c7e, 0, 0.32, 0, 1.18, 0.44, 1.18, 0, 0, 0, shishiM);
    accStone.add(tmpPrims.torus, 0x9aa4b4, 0, 0.52, 0, 1.08, 1.08, 1.15, Math.PI * 0.5, 0, 0, shishiM);
    // Shimmering turquoise water surface inside basin + falling stream ribbon
    accGlow.add(tmpPrims.cyl12, 0x56def8, 0, 0.48, 0, 0.92, 0.04, 0.92, 0, 0, 0, shishiM);
    accGlow.add(tmpPrims.cyl6, 0xa2f4ff, 0, 0.88, -0.20, 0.05, 0.46, 0.05, 0, 0, 0, shishiM);

    // Moss boulders & bamboo privacy screen framing the rear
    for (const [rx, rz, rs] of [[-0.68, -0.32, 0.52], [0.66, -0.26, 0.46], [-0.52, 0.48, 0.38]]) {
      accStone.add(tmpPrims.dodec, 0x7e967a, rx, 0.16, rz, rs, rs * 0.72, rs, 0.2, rx, 0, shishiM);
    }
    // Upright bamboo feed pipe & twin fulcrum posts
    accCedar.add(tmpPrims.cyl8, 0x78a24e, 0, 0.64, -0.58, 0.11, 1.28, 0.11, 0, 0, 0, shishiM);
    accCedar.add(tmpPrims.cyl8, 0x88b25a, 0, 1.14, -0.38, 0.075, 0.46, 0.075, Math.PI * 0.44, 0, 0, shishiM);
    for (const sx of [-0.24, 0.24]) {
      accCedar.add(tmpPrims.cyl8, 0x6e9448, sx, 0.42, 0.12, 0.07, 0.84, 0.07, 0, 0, 0, shishiM);
    }
    // Striking knock-stone under rear end of rocking bamboo arm
    accStone.add(tmpPrims.dodec, 0x5d6472, 0, 0.22, 0.54, 0.32, 0.28, 0.28, 0, 0.3, 0, shishiM);
    // Decorative bamboo privacy fence & blossoming water irises behind fountain
    for (let b = -3; b <= 3; b++) {
      accCedar.add(tmpPrims.cyl6, b % 2 === 0 ? 0x7ea652 : 0x698f44, b * 0.24, 0.68, -0.78, 0.07, 1.38, 0.07, 0, 0, 0, shishiM);
    }
    accCedar.add(tmpPrims.box, 0x52342c, 0, 1.05, -0.78, 1.65, 0.06, 0.08, 0, 0, 0, shishiM);
    accBright.add(tmpPrims.dodec, 0xff8ab8, -0.58, 0.48, -0.32, 0.22, 0.22, 0.22, 0, 0, 0, shishiM);
    accBright.add(tmpPrims.dodec, 0x78e6ff, 0.58, 0.44, -0.26, 0.20, 0.20, 0.20, 0, 0, 0, shishiM);
  }

  // Animated Rocking Bamboo Tube Pivot (1 DC)
  const shishiArmAcc = createGeoAccumulator(T);
  shishiArmAcc.add(tmpPrims.cyl8, 0x8eba5e, 0, 0, 0.04, 0.11, 0.96, 0.11, Math.PI * 0.5, 0, 0);
  shishiArmAcc.add(tmpPrims.cyl8, 0x5a7a3a, 0, 0, -0.44, 0.115, 0.08, 0.115, Math.PI * 0.5, 0, 0);
  shishiArmAcc.add(tmpPrims.cyl6, 0x52342c, 0, 0, 0, 0.04, 0.52, 0.04, 0, 0, Math.PI * 0.5);
  const shishiArmGeo = trackGeo(shishiArmAcc.build());
  const shishiArmMesh = new T.Mesh(shishiArmGeo, matCedar);
  const [saWX, saWZ] = localToWorldXZ(shishiX, shishiZ, shishiRot, 0, 0.12);
  shishiArmMesh.position.set(saWX, shishiY + 0.72, saWZ);
  shishiArmMesh.rotation.order = 'YXZ';
  shishiArmMesh.rotation.y = shishiRot;
  shishiArmMesh.castShadow = true;
  root.add(shishiArmMesh);

  // 5B. Outdoor Lacquered Tea Deck at (18.2, 10.6) with Red Umbrella, Cushions, Teapot & Cups
  {
    const tx = 18.2, tz = 10.6, tRot = -1.95;
    const ty = groundY(tx, tz);
    const tm = makeWorldMatrix(tx, ty, tz, tRot);
    if (STATIC_COLS) STATIC_COLS.push(tx, tz, 1.35);

    // Deep slope-proof timber base + lacquered engawa garden deck
    accStone.add(tmpPrims.box, 0x6b7286, 0, -0.28, 0, 3.20, 0.85, 2.75, 0, 0, 0, tm);
    accCedar.add(tmpPrims.box, 0x6b3228, 0, 0.22, 0, 3.32, 0.16, 2.86, 0, 0, 0, tm);
    accCedar.add(tmpPrims.box, 0xb82c38, 0, 0.31, 0, 3.04, 0.04, 2.58, 0, 0, 0, tm);
    // Corner lacquered low rails
    for (const sx of [-1.54, 1.54]) {
      accCedar.add(tmpPrims.box, 0x4e2924, sx, 0.44, -1.30, 0.10, 0.38, 0.10, 0, 0, 0, tm);
      accCedar.add(tmpPrims.box, 0x4e2924, sx, 0.44, 1.30, 0.10, 0.38, 0.10, 0, 0, 0, tm);
    }
    accCedar.add(tmpPrims.box, 0xb82c38, 0, 0.56, -1.30, 3.12, 0.07, 0.08, 0, 0, 0, tm);

    // Low Lacquered Tea Table + Ceramic Teapot + 3 Matcha Cups + Wagashi Plate
    accCedar.add(tmpPrims.box, 0x48221e, 0, 0.64, 0, 1.24, 0.06, 0.86, 0, 0, 0, tm);
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.34, 0.34]) {
        accCedar.add(tmpPrims.box, 0x3b1d1a, lx, 0.48, lz, 0.07, 0.32, 0.07, 0, 0, 0, tm);
      }
    }
    // Ceramic kyūsu teapot (celadon blue) + 3 cream teacups + dango sweets
    accGold.add(tmpPrims.sph8, 0x5288a8, -0.14, 0.76, -0.04, 0.24, 0.18, 0.24, 0, 0, 0, tm);
    accGold.add(tmpPrims.cyl8, 0xf6edd8, 0.18, 0.72, -0.14, 0.10, 0.09, 0.10, 0, 0, 0, tm);
    accGold.add(tmpPrims.cyl8, 0xf6edd8, 0.28, 0.72, 0.04, 0.10, 0.09, 0.10, 0, 0, 0, tm);
    accGold.add(tmpPrims.cyl8, 0xf6edd8, 0.12, 0.72, 0.16, 0.10, 0.09, 0.10, 0, 0, 0, tm);
    accBright.add(tmpPrims.sph8, 0xff9ec4, -0.40, 0.71, 0.12, 0.09, 0.09, 0.09, 0, 0, 0, tm);
    accBright.add(tmpPrims.sph8, 0xfff8ea, -0.31, 0.71, 0.12, 0.09, 0.09, 0.09, 0, 0, 0, tm);
    accBright.add(tmpPrims.sph8, 0x86d272, -0.22, 0.71, 0.12, 0.09, 0.09, 0.09, 0, 0, 0, tm);

    // 3 Plush Red & Gold-Trimmed Silk Zabuton Cushions around table
    for (const [zx, zz, col] of [[0, 0.84, 0xd4384e], [-0.98, 0.02, 0xd4384e], [0.98, 0.02, 0x3b5888]]) {
      accBright.add(tmpPrims.box, col, zx, 0.38, zz, 0.60, 0.10, 0.60, 0, 0.08, 0, tm);
      accGold.add(tmpPrims.box, 0xffd770, zx, 0.435, zz, 0.16, 0.02, 0.16, 0, 0.08, 0, tm);
    }

    // Tall Red Japanese Wagasa Paper Umbrella shading the Tea Deck
    accCedar.add(tmpPrims.cyl8, 0x4b2a24, -0.78, 1.66, -0.68, 0.08, 2.74, 0.08, 0, 0, 0, tm);
    accBright.add(tmpPrims.cone12, 0xd62e42, -0.78, 2.98, -0.68, 3.35, 0.64, 3.35, 0, 0, 0, tm);
    accGold.add(tmpPrims.torus, 0xffd770, -0.78, 2.68, -0.68, 3.24, 3.24, 0.45, Math.PI * 0.5, 0, 0, tm);
    accGold.add(tmpPrims.sph8, 0xffd770, -0.78, 3.32, -0.68, 0.16, 0.16, 0.16, 0, 0, 0, tm);

    // Glowing mini garden table lantern on corner of deck
    accCedar.add(tmpPrims.box, 0x482622, 1.24, 0.56, -0.96, 0.24, 0.46, 0.24, 0, 0, 0, tm);
    accGlow.add(tmpPrims.box, 0xffe49c, 1.24, 0.56, -0.96, 0.18, 0.34, 0.18, 0, 0, 0, tm);
  }

  /* ==========================================================================
   * 6. RENJI'S FORGE CRAFTSMANSHIP (Anvil Embers, Quenched Katana Rack, Barrels)
   * ========================================================================== */
  const forgeMeta = buildingsMeta.find((b) => b.kind === 'forge');
  const forgeX = forgeMeta ? forgeMeta.x : -18.5;
  const forgeZ = forgeMeta ? forgeMeta.z : -4.0;
  const forgeRot = forgeMeta ? forgeMeta.rotY : Math.PI * 0.5;
  const forgeBaseY = forgeMeta ? forgeMeta.baseY : groundY(forgeX, forgeZ);
  const forgeDeckY = forgeMeta ? forgeMeta.deckY : 0.42;
  const forgeM = makeWorldMatrix(forgeX, forgeBaseY, forgeZ, forgeRot);

  // Anvil world anchor for rising ember particles (matches village.js local (0.30, deckY, 2.25))
  const [anvilWX, anvilWZ] = localToWorldXZ(forgeX, forgeZ, forgeRot, 0.30, 2.25);
  const anvilWY = forgeBaseY + forgeDeckY + 0.96;

  {
    // Glowing Forge Ember Tray & Dropped Hot Slag Coals beside Anvil base
    accStone.add(tmpPrims.cyl8, 0x464a56, 0.92, forgeDeckY + 0.08, 2.02, 0.56, 0.16, 0.56, 0, 0, 0, forgeM);
    accGlow.add(tmpPrims.dodec, 0xff5a18, 0.92, forgeDeckY + 0.17, 2.02, 0.34, 0.12, 0.34, 0, 0.4, 0, forgeM);
    accGlow.add(tmpPrims.dodec, 0xffaa32, 0.86, forgeDeckY + 0.20, 1.98, 0.18, 0.10, 0.18, 0, 0.9, 0, forgeM);

    // Glowing Quenched Katana Cooling Rack on Forge right-front bay (local (2.68, deckY, 1.55))
    const rkM = new T.Matrix4().multiplyMatrices(
      forgeM,
      makeWorldMatrix(2.68, forgeDeckY, 1.55, -0.35)
    );
    for (const rx of [-0.46, 0.46]) {
      accCedar.add(tmpPrims.box, 0x4c2c2e, rx, 0.54, 0, 0.09, 1.08, 0.10, 0, 0, 0, rkM);
      accCedar.add(tmpPrims.box, 0x4c2c2e, rx, 0.05, 0, 0.12, 0.10, 0.48, 0, 0, 0, rkM);
    }
    accCedar.add(tmpPrims.box, 0x6b4238, 0, 0.16, 0, 0.98, 0.07, 0.24, 0, 0, 0, rkM);
    // 3 Newly Quenched Katanas with glowing orange-white tempered steel edges & gold tsubas!
    for (let k = 0; k < 3; k++) {
      const ky = 0.38 + k * 0.28;
      accGold.add(tmpPrims.box, 0xeef5ff, 0.08, ky, 0.05, 0.96, 0.042, 0.02, 0, 0, 0.03, rkM);
      accGlow.add(tmpPrims.box, k === 2 ? 0xff9428 : 0x7ce8ff, 0.24, ky + 0.015, 0.065, 0.62, 0.018, 0.012, 0, 0, 0.03, rkM);
      accGold.add(tmpPrims.cyl8, 0xffd770, -0.38, ky - 0.01, 0.05, 0.11, 0.025, 0.11, 0, 0, Math.PI * 0.5, rkM);
      accCedar.add(tmpPrims.box, 0xb82c3a, -0.52, ky - 0.02, 0.05, 0.24, 0.042, 0.034, 0, 0, 0.03, rkM);
    }

    // Stacked Split Timber Logs & Iron-Bound Ore Barrels flanking Forge Exterior!
    // Cluster 1: South flank of Forge (local (-4.35, 0, 0.75) -> clear of lane & Renji)
    const [t1x, t1z] = localToWorldXZ(forgeX, forgeZ, forgeRot, -4.35, 0.75);
    const t1m = makeWorldMatrix(t1x, groundY(t1x, t1z), t1z, forgeRot + 0.22);
    for (let row = 0; row < 3; row++) {
      const nLogs = 3 - row;
      for (let i = 0; i < nLogs; i++) {
        const lx = (i - (nLogs - 1) * 0.5) * 0.26;
        accCedar.add(tmpPrims.cyl8, row % 2 === 0 ? 0x8f593c : 0x6c402c, lx, 0.14 + row * 0.21, 0, 0.24, 1.05, 0.24, Math.PI * 0.5, 0, 0, t1m);
      }
    }
    // Iron-bound ore barrel brimming with glowing cyan-gold ore nuggets beside logs
    accCedar.add(tmpPrims.cyl12, 0x8a583e, 0.76, 0.38, 0.15, 0.64, 0.76, 0.64, 0, 0, 0, t1m);
    accGold.add(tmpPrims.torus, 0x454a58, 0.76, 0.22, 0.15, 0.66, 0.66, 0.55, Math.PI * 0.5, 0, 0, t1m);
    accGold.add(tmpPrims.torus, 0x454a58, 0.76, 0.58, 0.15, 0.66, 0.66, 0.55, Math.PI * 0.5, 0, 0, t1m);
    for (const [ox, oz, oc] of [[-0.10, -0.06, 0x5c6678], [0.10, 0.08, 0x72ecff], [0.02, -0.10, 0xffc852]]) {
      accGlow.add(tmpPrims.dodec, oc, 0.76 + ox, 0.78, 0.15 + oz, 0.20, 0.18, 0.20, ox * 4, oz * 4, 0, t1m);
    }
    if (STATIC_COLS) STATIC_COLS.push(t1x, t1z, 0.82);

    // Cluster 2: North flank ore barrels (local (4.35, 0, -0.65))
    const [t2x, t2z] = localToWorldXZ(forgeX, forgeZ, forgeRot, 4.35, -0.65);
    const t2m = makeWorldMatrix(t2x, groundY(t2x, t2z), t2z, forgeRot - 0.18);
    for (const [bx, bz, bh] of [[0, 0, 0.78], [0.68, 0.22, 0.68]]) {
      accCedar.add(tmpPrims.cyl12, 0x7e4e38, bx, bh * 0.5, bz, 0.62, bh, 0.62, 0, 0, 0, t2m);
      accGold.add(tmpPrims.torus, 0x424754, bx, bh * 0.3, bz, 0.64, 0.64, 0.55, Math.PI * 0.5, 0, 0, t2m);
      accGold.add(tmpPrims.torus, 0x424754, bx, bh * 0.75, bz, 0.64, 0.64, 0.55, Math.PI * 0.5, 0, 0, t2m);
      accGlow.add(tmpPrims.dodec, 0xffaa44, bx, bh + 0.04, bz, 0.24, 0.18, 0.24, 0.3, bx, 0, t2m);
    }
    if (STATIC_COLS) STATIC_COLS.push(t2x, t2z, 0.78);
  }

  /* ==========================================================================
   * 6B. EVERYDAY REAL-LIFE SAKURA VILLAGE CLUTTER (MERGED INTO EXISTING 5 ACCUMULATORS -> 0 EXTRA DC!)
   *     - Bamboo laundry/kimono drying racks beside cottages
   *     - Cooped wooden rain barrels under eaves + split-firewood shelters
   *     - Raised kitchen vegetable garden beds (trellises, cabbages, pumpkins)
   *     - Weathered mossy stone Jizō roadside shrines with red cloth bibs
   *     - Woven harvest baskets, stacked sake/tea crates & mossy cobble edging stones
   * ========================================================================== */
  {
    // Helper: add a cooped wooden rain barrel with iron hoops, water mirror & bamboo eave spout
    function addRainBarrel(wx, wz, rotY) {
      const wy = groundY(wx, wz);
      const bm = makeWorldMatrix(wx, wy, wz, rotY);
      accStone.add(tmpPrims.cyl8, 0x6c7384, 0, -0.08, 0, 0.78, 0.26, 0.78, 0, 0, 0, bm);
      accCedar.add(tmpPrims.cyl12, 0x7e5038, 0, 0.42, 0, 0.64, 0.78, 0.64, 0, 0, 0, bm);
      accCedar.add(tmpPrims.cyl12, 0x643d2a, 0, 0.81, 0, 0.66, 0.05, 0.66, 0, 0, 0, bm);
      accGold.add(tmpPrims.torus, 0x444a58, 0, 0.22, 0, 0.66, 0.66, 0.48, Math.PI * 0.5, 0, 0, bm);
      accGold.add(tmpPrims.torus, 0x444a58, 0, 0.64, 0, 0.66, 0.66, 0.48, Math.PI * 0.5, 0, 0, bm);
      // Shimmering collected rainwater inside barrel + bamboo downspout chute
      accGlow.add(tmpPrims.cyl12, 0x56c6e4, 0, 0.78, 0, 0.54, 0.03, 0.54, 0, 0, 0, bm);
      accCedar.add(tmpPrims.cyl6, 0x7a9e52, 0, 1.38, -0.24, 0.075, 1.24, 0.075, 0.14, 0, 0, bm);
      if (STATIC_COLS) STATIC_COLS.push(wx, wz, 0.44);
    }

    // Helper: bamboo laundry / kimono drying rack with draped colorful linen & woven laundry basket
    function addLaundryRack(wx, wz, rotY, palette) {
      const wy = groundY(wx, wz);
      const lm = makeWorldMatrix(wx, wy, wz, rotY);
      // Paired crossed bamboo A-frame uprights & horizontal drying pole
      for (const sx of [-1.18, 1.18]) {
        accStone.add(tmpPrims.cyl6, 0x6f7788, sx, -0.06, 0, 0.34, 0.22, 0.34, 0, 0, 0, lm);
        accCedar.add(tmpPrims.cyl6, 0x789e4e, sx, 0.86, -0.24, 0.065, 1.88, 0.065, 0.24, 0, 0, lm);
        accCedar.add(tmpPrims.cyl6, 0x6c9044, sx, 0.86,  0.24, 0.065, 1.88, 0.065, -0.24, 0, 0, lm);
        accCedar.add(tmpPrims.box, 0x4a2e26, sx, 1.66, 0, 0.12, 0.10, 0.14, 0, 0, 0, lm);
      }
      accCedar.add(tmpPrims.cyl6, 0x86ad58, 0, 1.66, 0, 0.06, 2.74, 0.06, 0, 0, Math.PI * 0.5, lm);
      // Draped colorful kimono & linen sheets hanging over the bamboo pole
      // Item 1: Draped Kimono with open hanging sleeves
      accBright.add(tmpPrims.box, palette[0], -0.58, 1.18, 0, 0.58, 0.96, 0.06, 0.04, 0, 0, lm);
      accBright.add(tmpPrims.box, palette[0], -0.96, 1.38, 0, 0.24, 0.52, 0.055, 0.04, 0, 0.08, lm);
      accBright.add(tmpPrims.box, palette[0], -0.20, 1.38, 0, 0.24, 0.52, 0.055, 0.04, 0, -0.08, lm);
      accBright.add(tmpPrims.box, palette[3], -0.58, 0.78, 0, 0.60, 0.11, 0.068, 0.04, 0, 0, lm);
      // Item 2: Cream woven linen cloth & indigo hand towel
      accBright.add(tmpPrims.box, palette[1], 0.18, 1.24, 0, 0.44, 0.82, 0.055, -0.05, 0, 0, lm);
      accBright.add(tmpPrims.box, palette[2], 0.74, 1.32, 0, 0.48, 0.66, 0.055, 0.06, 0, 0, lm);
      accBright.add(tmpPrims.box, 0xfaf2e2,   0.74, 1.04, 0, 0.50, 0.08, 0.062, 0.06, 0, 0, lm);
      // Woven reed laundry basket tucked beneath the rack
      accCedar.add(tmpPrims.cyl12, 0xb88c58, 0.22, 0.18, 0.36, 0.56, 0.34, 0.48, 0, 0.25, 0, lm);
      accBright.add(tmpPrims.dodec, 0xf8f0e2, 0.22, 0.36, 0.36, 0.36, 0.16, 0.30, 0, 0.2, 0, lm);
      if (STATIC_COLS) STATIC_COLS.push(wx, wz, 0.88);
    }

    // Helper: roofed split-firewood shelter with stacked logs, chopping stump & iron hatchet
    function addFirewoodShelter(wx, wz, rotY) {
      const wy = groundY(wx, wz);
      const fm = makeWorldMatrix(wx, wy, wz, rotY);
      // Stone pad & sturdy timber lean-to frame + pitched cedar shingle roof
      accStone.add(tmpPrims.box, 0x6e7688, 0, -0.04, 0, 2.24, 0.22, 1.05, 0, 0, 0, fm);
      for (const sx of [-0.98, 0.98]) {
        accCedar.add(tmpPrims.box, 0x52322c, sx, 0.74, -0.34, 0.10, 1.44, 0.10, 0, 0, 0, fm);
        accCedar.add(tmpPrims.box, 0x52322c, sx, 0.62,  0.34, 0.10, 1.20, 0.10, 0, 0, 0, fm);
      }
      accCedar.add(tmpPrims.box, 0x5e3b32, 0, 0.12, 0, 2.02, 0.08, 0.78, 0, 0, 0, fm);
      accCedar.add(tmpPrims.box, 0x455674, 0, 1.38, 0, 2.34, 0.09, 1.12, 0.26, 0, 0, fm);
      accCedar.add(tmpPrims.box, 0x6b4234, 0, 1.44, -0.44, 2.36, 0.08, 0.12, 0, 0, 0, fm);
      // Neatly stacked split-firewood rows (dark bark + pale cut log faces)
      for (let row = 0; row < 4; row++) {
        const y = 0.24 + row * 0.19;
        for (let col = 0; col < 7; col++) {
          const lx = -0.78 + col * 0.255 + (row % 2) * 0.06;
          if (Math.abs(lx) > 0.86) continue;
          const bark = (row + col) % 2 === 0 ? 0x6d422e : 0x86543a;
          accCedar.add(tmpPrims.cyl6, bark, lx, y, 0, 0.18, 0.74, 0.18, Math.PI * 0.5, 0, 0, fm);
          accBright.add(tmpPrims.cyl6, 0xe8cca0, lx, y, 0.375, 0.145, 0.02, 0.145, Math.PI * 0.5, 0, 0, fm);
        }
      }
      // Chopping stump + embedded iron hatchet beside shelter
      accCedar.add(tmpPrims.cyl8, 0x6b432e, 1.36, 0.24, 0.16, 0.46, 0.48, 0.46, 0, 0, 0, fm);
      accBright.add(tmpPrims.cyl8, 0xe6c89a, 1.36, 0.485, 0.16, 0.40, 0.02, 0.40, 0, 0, 0, fm);
      accGold.add(tmpPrims.box, 0x5c6472, 1.38, 0.56, 0.16, 0.04, 0.18, 0.14, 0, 0.35, -0.45, fm);
      accCedar.add(tmpPrims.cyl6, 0x9b6642, 1.54, 0.72, 0.22, 0.045, 0.46, 0.045, 0, 0.35, -0.95, fm);
      if (STATIC_COLS) STATIC_COLS.push(wx, wz, 0.92);
    }

    // Helper: raised kitchen vegetable garden bed (dark rich soil, bamboo bean trellis, cabbages, pumpkins)
    function addKitchenGarden(wx, wz, rotY) {
      const wy = groundY(wx, wz);
      const gm = makeWorldMatrix(wx, wy, wz, rotY);
      // Timber-framed raised garden bed (3.2m x 2.2m) + dark tilled soil rows
      accCedar.add(tmpPrims.box, 0x6a4130, 0, 0.12, -1.06, 3.24, 0.34, 0.12, 0, 0, 0, gm);
      accCedar.add(tmpPrims.box, 0x6a4130, 0, 0.12,  1.06, 3.24, 0.34, 0.12, 0, 0, 0, gm);
      accCedar.add(tmpPrims.box, 0x6a4130, -1.56, 0.12, 0, 0.12, 0.34, 2.24, 0, 0, 0, gm);
      accCedar.add(tmpPrims.box, 0x6a4130,  1.56, 0.12, 0, 0.12, 0.34, 2.24, 0, 0, 0, gm);
      accStone.add(tmpPrims.box, 0x443228, 0, 0.12, 0, 3.04, 0.24, 2.04, 0, 0, 0, gm);
      // Raised tilled soil ridges
      for (const rz of [-0.56, 0.04, 0.62]) {
        accStone.add(tmpPrims.box, 0x382820, 0, 0.25, rz, 2.86, 0.10, 0.36, 0, 0, 0, gm);
      }
      // Rear bamboo A-frame bean trellis with climbing emerald vines & white blossoms
      for (let i = 0; i < 4; i++) {
        const bx = -1.15 + i * 0.76;
        accCedar.add(tmpPrims.cyl6, 0x7ca250, bx, 0.96, -0.72, 0.045, 1.56, 0.045, 0.18, 0, 0, gm);
        accCedar.add(tmpPrims.cyl6, 0x6f9546, bx, 0.96, -0.38, 0.045, 1.56, 0.045, -0.18, 0, 0, gm);
        accBright.add(tmpPrims.dodec, 0x4ca454, bx + 0.08, 0.85 + (i % 2) * 0.28, -0.56, 0.26, 0.32, 0.22, 0.3, i, 0, gm);
        accBright.add(tmpPrims.dodec, 0x66be66, bx - 0.10, 1.24, -0.56, 0.22, 0.24, 0.20, 0, i * 1.4, 0, gm);
      }
      accCedar.add(tmpPrims.cyl6, 0x86ad58, 0, 1.62, -0.55, 0.045, 2.55, 0.045, 0, 0, Math.PI * 0.5, gm);
      accCedar.add(tmpPrims.cyl6, 0x7ca250, 0, 1.08, -0.55, 0.038, 2.48, 0.038, 0, 0, Math.PI * 0.5, gm);
      // Middle row: lush layered green village cabbages & daikon leafy tops
      for (let c = 0; c < 5; c++) {
        const cx = -1.16 + c * 0.58;
        accBright.add(tmpPrims.dodec, c % 2 === 0 ? 0x54a858 : 0x6fc46c, cx, 0.38, 0.04, 0.36, 0.28, 0.36, 0.2, c * 0.9, 0, gm);
        accBright.add(tmpPrims.sph8, 0xa8e096, cx, 0.44, 0.04, 0.20, 0.18, 0.20, 0, 0, 0, gm);
      }
      // Front row: plump golden-orange village pumpkins + broad vine leaves
      for (const [px, ps] of [[-0.95, 0.42], [-0.15, 0.48], [0.68, 0.38], [1.18, 0.34]]) {
        accBright.add(tmpPrims.sph8, 0xe8802c, px, 0.30 + ps * 0.34, 0.62, ps, ps * 0.78, ps, 0, px, 0, gm);
        accCedar.add(tmpPrims.cyl6, 0x526e32, px, 0.34 + ps * 0.72, 0.62, 0.05, 0.12, 0.05, 0.2, 0, 0, gm);
        accBright.add(tmpPrims.dodec, 0x4a984e, px + 0.22, 0.34, 0.54, 0.24, 0.12, 0.22, 0, px, 0, gm);
      }
      // Terracotta watering jar & leaning wooden hoe at corner of garden bed
      accCedar.add(tmpPrims.cyl8, 0xb86240, 1.84, 0.24, 0.62, 0.34, 0.46, 0.34, 0, 0, 0, gm);
      accCedar.add(tmpPrims.cyl6, 0x94623e, -1.72, 0.64, 0.35, 0.04, 1.38, 0.04, 0.12, 0, -0.32, gm);
      accGold.add(tmpPrims.box, 0x525a68, -1.94, 0.10, 0.42, 0.22, 0.04, 0.14, 0.12, 0, -0.32, gm);
      if (STATIC_COLS) STATIC_COLS.push(wx, wz, 1.25);
    }

    // Helper: weathered mossy stone Jizō roadside shrine with red cloth bib & clay offering bowls
    function addJizoShrine(wx, wz, rotY) {
      const wy = groundY(wx, wz);
      const jm = makeWorldMatrix(wx, wy, wz, rotY);
      // Mossy stepped carved stone dais
      accStone.add(tmpPrims.box, 0x6c7484, 0, -0.06, 0, 1.18, 0.36, 0.98, 0, 0, 0, jm);
      accStone.add(tmpPrims.box, 0x8690a0, 0, 0.20, 0, 0.98, 0.18, 0.80, 0, 0, 0, jm);
      accStone.add(tmpPrims.dodec, 0x5b7e50, -0.44, 0.26, 0.32, 0.24, 0.12, 0.20, 0, 0.4, 0, jm);
      accStone.add(tmpPrims.dodec, 0x678a58,  0.42, 0.25, -0.26, 0.22, 0.12, 0.22, 0, 1.1, 0, jm);
      // Miniature cedar timber rain-canopy shelter framing the Jizō
      for (const sx of [-0.46, 0.46]) {
        accCedar.add(tmpPrims.box, 0x583630, sx, 0.78, -0.28, 0.08, 1.06, 0.08, 0, 0, 0, jm);
        accCedar.add(tmpPrims.box, 0x583630, sx, 0.78,  0.24, 0.08, 1.06, 0.08, 0, 0, 0, jm);
      }
      accCedar.add(tmpPrims.box, 0x455674, -0.28, 1.38, -0.02, 0.68, 0.07, 0.88, 0, 0, 0.36, jm);
      accCedar.add(tmpPrims.box, 0x455674,  0.28, 1.38, -0.02, 0.68, 0.07, 0.88, 0, 0, -0.36, jm);
      accCedar.add(tmpPrims.box, 0x52322c, 0, 1.50, -0.02, 0.12, 0.10, 0.92, 0, 0, 0, jm);
      // Sculpted serene mossy stone Jizō figure + lotus halo backing
      accStone.add(tmpPrims.cyl8, 0x9aa4b4, 0, 0.68, -0.14, 0.46, 0.76, 0.14, 0, 0, 0, jm);
      accStone.add(tmpPrims.cyl8, 0xb8c0ce, 0, 0.56, 0.0, 0.34, 0.54, 0.30, 0, 0, 0, jm);
      accStone.add(tmpPrims.sph8, 0xc4ccd8, 0, 0.94, 0.01, 0.24, 0.26, 0.24, 0, 0, 0, jm);
      // Signature vermilion-red cloth bib (yodarekake) & woven red cap!
      accBright.add(tmpPrims.cone4, 0xd82c3a, 0, 0.72, 0.14, 0.28, 0.26, 0.14, Math.PI, Math.PI * 0.25, 0, jm);
      accBright.add(tmpPrims.sph8,  0xd82c3a, 0, 1.02, 0.00, 0.24, 0.14, 0.24, 0, 0, 0, jm);
      // Clay offering bowls, twin bamboo sakura vases & warm tiny devotional candle
      accStone.add(tmpPrims.cyl8, 0xe8dfd0, -0.20, 0.33, 0.28, 0.14, 0.08, 0.14, 0, 0, 0, jm);
      accStone.add(tmpPrims.cyl8, 0xe8dfd0,  0.20, 0.33, 0.28, 0.14, 0.08, 0.14, 0, 0, 0, jm);
      accCedar.add(tmpPrims.cyl6, 0x7ea252, -0.34, 0.42, 0.22, 0.07, 0.26, 0.07, 0, 0, 0, jm);
      accCedar.add(tmpPrims.cyl6, 0x7ea252,  0.34, 0.42, 0.22, 0.07, 0.26, 0.07, 0, 0, 0, jm);
      accBright.add(tmpPrims.dodec, 0xff9ec2, -0.34, 0.58, 0.22, 0.14, 0.14, 0.14, 0, 0, 0, jm);
      accBright.add(tmpPrims.dodec, 0xffb8d4,  0.34, 0.58, 0.22, 0.14, 0.14, 0.14, 0, 0, 0, jm);
      accGlow.add(tmpPrims.octa, 0xffd878, 0, 0.38, 0.29, 0.06, 0.11, 0.06, 0, 0, 0, jm);
      if (STATIC_COLS) STATIC_COLS.push(wx, wz, 0.62);
    }

    // Helper: woven harvest baskets & stacked sake/tea crates cluster
    function addHarvestSakeCluster(wx, wz, rotY) {
      const wy = groundY(wx, wz);
      const hm = makeWorldMatrix(wx, wy, wz, rotY);
      // Stacked tea/produce wooden crates
      accCedar.add(tmpPrims.box, 0x986442, -0.44, 0.28, 0, 0.68, 0.54, 0.56, 0, 0.12, 0, hm);
      accCedar.add(tmpPrims.box, 0x7c4e34, -0.42, 0.78, -0.02, 0.56, 0.46, 0.48, 0, -0.18, 0, hm);
      // Braided-straw sake barrel (komodaru) with red sash cord
      accBright.add(tmpPrims.cyl12, 0xe8d9b8, 0.36, 0.34, -0.16, 0.58, 0.68, 0.58, 0, 0, 0, hm);
      accBright.add(tmpPrims.torus, 0xc82e3c, 0.36, 0.34, -0.16, 0.60, 0.60, 0.52, Math.PI * 0.5, 0, 0, hm);
      accCedar.add(tmpPrims.cyl12, 0x6c422c, 0.36, 0.69, -0.16, 0.52, 0.04, 0.52, 0, 0, 0, hm);
      // Two woven harvest baskets brimming with crimson apples, golden persimmons & tea greens
      for (const [bx, bz, fruitHex] of [[0.24, 0.48, 0xd83a44], [-0.42, 0.58, 0xf29a2e]]) {
        accCedar.add(tmpPrims.cyl12, 0xb68a54, bx, 0.18, bz, 0.50, 0.34, 0.50, 0, 0, 0, hm);
        for (let f = 0; f < 4; f++) {
          const fa = (f / 4) * Math.PI * 2 + bx;
          accBright.add(tmpPrims.sph8, fruitHex, bx + Math.cos(fa) * 0.11, 0.37 + (f % 2) * 0.05, bz + Math.sin(fa) * 0.11, 0.14, 0.13, 0.14, 0, 0, 0, hm);
        }
      }
      if (STATIC_COLS) STATIC_COLS.push(wx, wz, 0.82);
    }

    // Place rain barrels under house eaves, laundry racks beside 3 cottages, and firewood sheds beside 3 cottages
    const laundryPalettes = [
      [0xe66a8c, 0xfbf4e4, 0x2e4a7d, 0xffd274], // Sakura kimono + cream linen + indigo towel
      [0x3a648c, 0xfaefe0, 0xc84654, 0x9cdcf2], // Indigo yukata + cream + vermilion towel
      [0x508462, 0xf8f0dc, 0xe8a448, 0xf5d488], // Matcha kimono + cream + marigold linen
    ];
    let laundryIdx = 0;
    let houseIdx = 0;
    for (let bi = 0; bi < buildingsMeta.length; bi++) {
      const b = buildingsMeta[bi];
      if (b.kind === 'house') {
        const side = houseIdx % 2 === 0 ? 1 : -1;
        // Cooped wooden rain barrel tucked snugly under back-side eave corner
        const [rx, rz] = localToWorldXZ(b.x, b.z, b.rotY, side * (b.w * 0.5 + 0.46), -b.d * 0.36);
        addRainBarrel(rx, rz, b.rotY + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5));

        // Bamboo laundry/kimono drying rack in sunny side yard of Houses 0, 1, 4
        if (houseIdx === 0 || houseIdx === 1 || houseIdx === 4) {
          const [lx, lz] = localToWorldXZ(b.x, b.z, b.rotY, side * (b.w * 0.5 + 1.75), -0.35);
          addLaundryRack(lx, lz, b.rotY + Math.PI * 0.5, laundryPalettes[laundryIdx % laundryPalettes.length]);
          laundryIdx++;
        }
        // Roofed split-firewood shelter on opposite rear-side yard of Houses 0, 2, 3
        if (houseIdx === 0 || houseIdx === 2 || houseIdx === 3) {
          const [fx, fz] = localToWorldXZ(b.x, b.z, b.rotY, -side * (b.w * 0.5 + 1.48), -b.d * 0.38);
          addFirewoodShelter(fx, fz, b.rotY + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5));
        }
        houseIdx++;
      } else if (b.kind === 'teahouse' || b.kind === 'hall') {
        const side = b.kind === 'teahouse' ? 1 : -1;
        const [rx, rz] = localToWorldXZ(b.x, b.z, b.rotY, side * (b.w * 0.5 + 0.48), -b.d * 0.36);
        addRainBarrel(rx, rz, b.rotY + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5));
      }
    }
    // 4th split-firewood shelter near Daiki's woodcutter yard (clear of Daiki (9.4,-30.5) & North Ave)
    addFirewoodShelter(8.6, -26.4, -0.45);

    // 3 Raised Kitchen Vegetable Garden Beds (verified clear of doors, lanes & NPCs)
    addKitchenGarden(-17.8, 16.4, 0.48);
    addKitchenGarden(24.2, -15.2, -1.25);
    addKitchenGarden(14.2, 19.6, -0.58);

    // 3 Weathered Mossy Stone Jizō Roadside Shrines
    addJizoShrine(-11.6, 18.2, -1.25);
    addJizoShrine(4.2, -26.8, -1.55);
    addJizoShrine(16.8, -11.8, -2.18);

    // 3 Woven Harvest Basket & Stacked Sake/Tea Crate Clusters
    addHarvestSakeCluster(19.4, -0.4, -0.92);
    addHarvestSakeCluster(-10.8, 5.6, 0.72);
    addHarvestSakeCluster(-12.2, -21.8, 0.55);

    // Mossy Cobble Edging Stones along village lane borders, well apron & Tea Garden edges (0 collider obstruction!)
    const edgingAnchors = [
      // Around plaza & stone-path shoulders (strictly clear of Statue, Kaito, Ayaka, Hana, campfire)
      [-8.8, -0.6], [-10.4, -1.0], [-12.2, -1.6], [-8.4, -5.8], [-10.2, -6.4],
      [7.8, -1.2], [9.4, -0.4], [11.2, 0.2], [8.0, 2.6], [9.6, 4.2],
      [-5.2, -15.8], [-3.8, -16.8], [3.6, -16.6], [5.4, -15.8],
      [-2.4, -20.2], [-2.4, -24.8], [-2.4, -28.4], [2.4, -20.2], [2.4, -24.8], [2.4, -28.4],
      [-5.8, 6.2], [-7.6, 8.6], [-12.6, 9.4], [-14.2, 11.4],
      [6.4, 8.4], [8.8, 10.6], [11.6, 12.2], [14.2, 13.6],
      [-13.0, 14.2], [-14.8, 19.8], [-16.8, 25.4], [-18.4, 31.2],
    ];
    for (let i = 0; i < edgingAnchors.length; i++) {
      const [ex, ez] = edgingAnchors[i];
      const ey = groundY(ex, ez);
      const rot = (i * 1.17) % Math.PI;
      const sx = 0.52 + (i % 3) * 0.14;
      const sz = 0.34 + (i % 2) * 0.10;
      const stoneCol = i % 3 === 0 ? 0x8a929e : (i % 3 === 1 ? 0x7a8584 : 0x9a9ea6);
      const em = makeWorldMatrix(ex, ey, ez, rot);
      accStone.add(tmpPrims.dodec, stoneCol, 0, 0.03, 0, sx, 0.14, sz, 0, 0, 0, em);
      accStone.add(tmpPrims.dodec, 0x628656, sx * 0.32, 0.05, sz * 0.22, 0.22, 0.09, 0.18, 0, 0.5, 0, em);
      accStone.add(tmpPrims.dodec, 0x949aa4, -sx * 0.42, 0.02, -sz * 0.15, 0.28, 0.11, 0.24, 0, 0.8, 0, em);
    }
  }

  /* ==========================================================================
   * 7. COMPILE 5 STATIC MERGED MESHES + 1 BATCHED SWAYING CLOTH MESH + PARTICLES
   * ========================================================================== */
  function finalizeMerged(acc, mat, castShadow = true) {
    const g = acc.build();
    if (!g) return null;
    trackGeo(g);
    const m = new T.Mesh(g, mat);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    root.add(m);
    return m;
  }

  finalizeMerged(accStone, matStone, true);
  finalizeMerged(accCedar, matCedar, true);
  finalizeMerged(accGold, matGold, false);
  finalizeMerged(accBright, matBrightDS, false);
  finalizeMerged(accGlow, matGlow, false);

  // Compile all custom Noren Curtains & Shrine Nobori Banners into 1 dynamic swaying mesh!
  const fabricTex = trackTex(createFabricAtlasTexture(T));
  const fabricMat = trackMat(new T.MeshToonMaterial({
    color: 0xffffff,
    map: fabricTex,
    side: T.DoubleSide,
    gradientMap: toonGrad,
  }));

  const clothPanels = [];
  let clothVertCount = 0;
  const basePanelGeo = new T.PlaneGeometry(1, 1, 1, 3);
  basePanelGeo.translate(0, -0.5, 0); // Top edge anchored at y = 0
  const baseNonIdx = basePanelGeo.toNonIndexed();
  const basePos = baseNonIdx.attributes.position;
  const baseUV = baseNonIdx.attributes.uv;
  const vertsPerPanel = basePos.count;

  for (let i = 0; i < clothSpecs.length; i++) {
    const sp = clothSpecs[i];
    const localXY = new Float32Array(vertsPerPanel * 2);
    const uvs = new Float32Array(vertsPerPanel * 2);
    const u0 = sp.col * 0.25;
    const v0 = (1 - sp.row) * 0.5;
    for (let k = 0; k < vertsPerPanel; k++) {
      localXY[k * 2] = basePos.getX(k) * sp.w;
      localXY[k * 2 + 1] = basePos.getY(k) * sp.h;
      uvs[k * 2] = u0 + (0.01 + baseUV.getX(k) * 0.98) * 0.25;
      uvs[k * 2 + 1] = v0 + (0.01 + baseUV.getY(k) * 0.98) * 0.5;
    }
    clothPanels.push({
      start: clothVertCount,
      count: vertsPerPanel,
      localXY,
      uvs,
      px: sp.x, py: sp.y, pz: sp.z,
      cR: Math.cos(sp.rotY),
      sR: Math.sin(sp.rotY),
      ph: sp.ph,
      amp: sp.amp,
      ownerGroup: sp.ownerGroup || null,
    });
    clothVertCount += vertsPerPanel;
  }
  basePanelGeo.dispose();
  baseNonIdx.dispose();

  let clothMesh = null;
  let clothPosArr = null;
  let clothNormArr = null;
  let clothGeo = null;
  if (clothVertCount > 0) {
    clothPosArr = new Float32Array(clothVertCount * 3);
    clothNormArr = new Float32Array(clothVertCount * 3);
    const clothUVArr = new Float32Array(clothVertCount * 2);
    for (let i = 0; i < clothPanels.length; i++) {
      clothUVArr.set(clothPanels[i].uvs, clothPanels[i].start * 2);
      clothPanels[i].uvs = null;
    }
    clothGeo = new T.BufferGeometry();
    clothGeo.setAttribute('position', new T.BufferAttribute(clothPosArr, 3));
    clothGeo.setAttribute('normal', new T.BufferAttribute(clothNormArr, 3));
    clothGeo.setAttribute('uv', new T.BufferAttribute(clothUVArr, 2));
    disposableGeos.push(clothGeo);

    clothMesh = new T.Mesh(clothGeo, fabricMat);
    clothMesh.castShadow = false;
    clothMesh.receiveShadow = true;
    clothMesh.frustumCulled = false;
    root.add(clothMesh);
  }

  // Rising Celestial Aether Motes (around Statue) + Warm Flickering Forge Anvil Embers (1 DC Points!)
  const MOTE_N = 32; // 20 Statue Aether motes + 12 Anvil embers
  const motePos = new Float32Array(MOTE_N * 3);
  const moteCol = new Float32Array(MOTE_N * 3);
  const moteState = [];
  for (let i = 0; i < MOTE_N; i++) {
    const isStatue = i < 20;
    const h = ((i * 2654435761) >>> 0) / 4294967296;
    moteState.push({
      isStatue,
      age: h * 3.0,
      maxAge: isStatue ? (2.2 + (i % 5) * 0.45) : (0.9 + (i % 4) * 0.35),
      ang: (i * 2.39996) % (Math.PI * 2),
      rad: isStatue ? (0.85 + (i % 6) * 0.22) : (0.14 + (i % 4) * 0.14),
      spd: isStatue ? (1.1 + (i % 3) * 0.28) : (1.25 + (i % 3) * 0.42),
    });
  }
  const moteGeo = new T.BufferGeometry();
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new T.BufferAttribute(moteCol, 3));
  disposableGeos.push(moteGeo);
  const moteTex = trackTex(createSoftMoteTexture(T));
  const moteMat = trackMat(new T.PointsMaterial({
    size: 0.26,
    map: moteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  }));
  const motePoints = new T.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  root.add(motePoints);

  // Dispose temporary construction primitives
  for (const k in tmpPrims) tmpPrims[k].dispose();

  if (parentGroup && typeof parentGroup.add === 'function') {
    parentGroup.add(root);
  }

  /* ==========================================================================
   * 8. PER-FRAME ANIMATION UPDATE (Zero Allocation, Zero NaN!)
   * ========================================================================== */
  const _zeroMat = new T.Matrix4().makeScale(0, 0, 0);
  const _toroDayCol = new T.Color(0xfff0c4);
  const _toroNightCol = new T.Color(0xff9c34);
  const _haloDayCol = new T.Color(0x88f4ff);
  const _haloNightCol = new T.Color(0x62e8ff);

  function update(dt, t, night) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    const safeT = Number.isFinite(t) ? t : 0;
    const nf = clamp(Number.isFinite(night) ? night : 0, 0, 1);

    // 1. Statue of the Seven: Levitating Crystal, Counter-Rotating Astrolabe Rings & Pulsing Ground Halo
    const bob = Math.sin(safeT * 1.9) * 0.16;
    statueCrystalMesh.position.y = statueY + 3.92 + bob;
    statueCrystalMesh.rotation.y = safeT * 0.72;

    statueRing1Mesh.position.y = statueY + 3.92 + bob * 0.65;
    statueRing1Mesh.rotation.set(0.42 + Math.sin(safeT * 0.7) * 0.16, safeT * 0.58, safeT * 0.28);

    statueRing2Mesh.position.y = statueY + 3.92 + bob * 0.65;
    statueRing2Mesh.rotation.set(-0.55 + Math.cos(safeT * 0.85) * 0.18, -safeT * 0.92, -safeT * 0.36);

    const haloPulse = 0.92 + 0.08 * Math.sin(safeT * 2.4);
    statueHaloMesh.rotation.z = safeT * 0.16;
    statueHaloMesh.scale.setScalar(haloPulse);
    statueHaloMat.opacity = lerp(0.42, 0.82, nf) * haloPulse;
    statueHaloMat.color.copy(_haloDayCol).lerp(_haloNightCol, nf);

    // 2. Auto-Brightening Carved Stone Lanterns (Tōrō) at Dusk/Night
    const lanPulse = 0.95 + 0.05 * Math.sin(safeT * 4.2);
    toroCoreMat.color.copy(_toroDayCol).lerp(_toroNightCol, nf * 0.72).multiplyScalar(lerp(0.92, 1.38, nf) * lanPulse);

    // 3. Rocking Bamboo Water Fountain (Shishi-odoshi) rhythmic fill -> tip -> knock -> spring cycle!
    // Cycle length = 4.8s: [0..3.6] slowly filling & tilting forward; [3.6..3.95] crisp pour tip; [3.95..4.35] bounce back & knock!
    const cyc = (safeT % 4.8) / 4.8;
    let tipAngle = -0.24; // Resting tilted up at spout
    if (cyc < 0.75) {
      const u = cyc / 0.75;
      tipAngle = lerp(-0.24, -0.05, u * u);
    } else if (cyc < 0.83) {
      const u = (cyc - 0.75) / 0.08;
      tipAngle = lerp(-0.05, 0.44, u * u * (3 - 2 * u));
    } else if (cyc < 0.92) {
      const u = (cyc - 0.83) / 0.09;
      tipAngle = lerp(0.44, -0.26, u);
    } else {
      const u = (cyc - 0.92) / 0.08;
      tipAngle = -0.24 - Math.sin(u * Math.PI) * 0.05; // Subtle wood-on-stone bounce!
    }
    shishiArmMesh.rotation.x = tipAngle;

    // 4. Sync Cutaway-Aware Building Ornaments (zero per-frame cost unless visibility flips!)
    for (let ti = 0; ti < cutawayIMTrackers.length; ti++) {
      const tr = cutawayIMTrackers[ti];
      let dirty = false;
      for (let i = 0; i < tr.items.length; i++) {
        const og = tr.items[i].ownerGroup;
        const vis = og ? !!og.visible : true;
        if (tr.lastVis[i] !== vis) {
          tr.lastVis[i] = vis;
          tr.im.setMatrixAt(i, vis ? tr.items[i].mat : _zeroMat);
          dirty = true;
        }
      }
      if (dirty) tr.im.instanceMatrix.needsUpdate = true;
    }

    // 5. Batched Wind-Swaying Noren Curtains & Shrine Nobori Banners
    if (clothGeo && clothPosArr && clothNormArr) {
      for (let i = 0; i < clothPanels.length; i++) {
        const p = clothPanels[i];
        const vis = !p.ownerGroup || !!p.ownerGroup.visible;
        const start = p.start;
        const count = p.count;
        if (!vis) {
          for (let k = 0; k < count; k++) {
            const o = (start + k) * 3;
            clothPosArr[o] = p.px;
            clothPosArr[o + 1] = p.py - 20;
            clothPosArr[o + 2] = p.pz;
            clothNormArr[o] = 0; clothNormArr[o + 1] = 1; clothNormArr[o + 2] = 0;
          }
          continue;
        }
        const breeze = Math.sin(safeT * 2.45 + p.ph) * 0.68 + Math.sin(safeT * 4.3 + p.ph * 1.6) * 0.32;
        const rx = 0.04 + breeze * p.amp;
        const rz = Math.cos(safeT * 1.75 + p.ph) * (p.amp * 0.38);
        const cx = Math.cos(rx), sx = Math.sin(rx);
        const cz = Math.cos(rz), sz = Math.sin(rz);

        // Rotate rest normal (0, 0, 1) -> (0, -sx, cx) then by rotY
        const nx = p.sR * cx;
        const ny = -sx;
        const nz = p.cR * cx;
        const xy = p.localXY;
        for (let k = 0; k < count; k++) {
          const lx = xy[k * 2];
          const ly = xy[k * 2 + 1];
          const x1 = lx * cz - ly * sz;
          const y1 = lx * sz + ly * cz;
          const y2 = y1 * cx;
          const z2 = y1 * sx;
          const o = (start + k) * 3;
          clothPosArr[o] = p.px + x1 * p.cR + z2 * p.sR;
          clothPosArr[o + 1] = p.py + y2;
          clothPosArr[o + 2] = p.pz - x1 * p.sR + z2 * p.cR;
          clothNormArr[o] = nx;
          clothNormArr[o + 1] = ny;
          clothNormArr[o + 2] = nz;
        }
      }
      clothGeo.attributes.position.needsUpdate = true;
      clothGeo.attributes.normal.needsUpdate = true;
    }

    // 6. Rising Celestial Aether Motes (Statue) & Warm Flickering Anvil Embers (Forge)
    for (let i = 0; i < MOTE_N; i++) {
      const m = moteState[i];
      m.age += safeDt;
      if (m.age >= m.maxAge) {
        m.age = 0;
        m.ang = (i * 1.618 + safeT * 1.7) % (Math.PI * 2);
      }
      const u = m.age / m.maxAge;
      const fade = Math.sin(u * Math.PI);
      const k = i * 3;
      if (m.isStatue) {
        const sw = m.ang + u * 2.4;
        const rad = m.rad * (1.0 - u * 0.25);
        motePos[k] = STATUE_X + Math.cos(sw) * rad;
        motePos[k + 1] = statueY + 0.65 + u * m.spd * 3.8;
        motePos[k + 2] = STATUE_Z + Math.sin(sw) * rad;
        const isGold = (i % 3) === 0;
        const bright = fade * lerp(0.82, 1.15, nf);
        moteCol[k] = (isGold ? 1.0 : 0.45) * bright;
        moteCol[k + 1] = (isGold ? 0.88 : 0.96) * bright;
        moteCol[k + 2] = (isGold ? 0.42 : 1.0) * bright;
      } else {
        const sw = m.ang + u * 3.5;
        motePos[k] = anvilWX + Math.cos(sw) * m.rad * (0.6 + u);
        motePos[k + 1] = anvilWY + u * m.spd * 1.35;
        motePos[k + 2] = anvilWZ + Math.sin(sw) * m.rad * (0.6 + u);
        moteCol[k] = 1.0 * fade;
        moteCol[k + 1] = lerp(0.72, 0.24, u) * fade;
        moteCol[k + 2] = 0.14 * fade;
      }
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteGeo.attributes.color.needsUpdate = true;
  }

  // Initialize frame-0 state & bounds
  update(0.016, 0, 0);
  if (clothGeo) {
    clothGeo.computeBoundingBox();
    clothGeo.computeBoundingSphere();
  }
  moteGeo.computeBoundingBox();
  moteGeo.computeBoundingSphere();

  function getStats() {
    let meshCount = 0;
    let instancedCount = 0;
    root.traverse((o) => {
      if (o.isInstancedMesh) instancedCount++;
      else if (o.isMesh || o.isPoints) meshCount++;
    });
    return {
      meshCount,
      instancedCount,
      totalDrawCalls: meshCount + instancedCount,
      statuePos: { x: statuePos.x, y: statuePos.y, z: statuePos.z },
    };
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const tx of disposableTex) tx.dispose();
  }

  return {
    root,
    statuePos,
    update,
    getStats,
    dispose,
  };
}
