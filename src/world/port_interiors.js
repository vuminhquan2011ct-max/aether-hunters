// Starlight Port — Enterable Buildings, Animated Hinged Doors, Handcrafted Interiors,
// Sims-Style Roof/Wall Cutaway & Solid 3D Height-Aware Collisions (100% English, 0 NaN).

const FLOOR_H = 3.25;
const WALL_T = 0.38;
const PLAYER_H = 1.80;
const STEP_UP_MAX = 0.72;
const DOOR_ANIM_SPEED = 2.6; // smooth ~0.38s 102-degree swing
const DOOR_OPEN_ANGLE = (102 * Math.PI) / 180;
const DOOR_INTERACT_DIST = 2.55;
const STATION_INTERACT_DIST = 2.45;
const INTERIOR_PEEK_DIST_SQ = 44 * 44;

const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const lerp = (a, b, t) => a + (b - a) * t;
const safe = (v) => (Number.isFinite(v) ? v : 0);

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

/* ============================================================================
 * 1. BUILDING METADATA CATALOG (ALL 8 STARLIGHT PORT BUILDINGS)
 * ============================================================================ */

export const PORT_BUILDINGS = [
  {
    idx: 0,
    id: 'port_guild_hall',
    name: "Adventurers' Guild Hall",
    role: 'guild',
    lx: -26, lz: -24, w: 12, d: 9, floors: 3, roofKind: 0,
    doorW: 2.20, doorH: 2.46, doubleDoor: true, stairSide: 1,
    hasAwning: false, hasTiledPorch: false,
  },
  {
    idx: 1,
    id: 'port_harbor_inn',
    name: 'Harbor Inn & Tavern',
    role: 'inn',
    lx: 26, lz: -24, w: 10, d: 8, floors: 2, roofKind: 1,
    doorW: 1.88, doorH: 2.30, doubleDoor: true, stairSide: -1,
    hasAwning: true, hasTiledPorch: false,
  },
  {
    idx: 2,
    id: 'port_harbor_smithy',
    name: 'Harbor Smithy',
    role: 'smith',
    lx: -36, lz: 2, w: 9, d: 8, floors: 2, roofKind: 1,
    doorW: 1.84, doorH: 2.30, doubleDoor: true, stairSide: 1,
    hasAwning: true, hasTiledPorch: false,
  },
  {
    idx: 3,
    id: 'port_merchant_villa',
    name: 'East Merchant Villa',
    role: 'villa',
    lx: 36, lz: 2, w: 9, d: 8, floors: 2, roofKind: 0,
    doorW: 1.84, doorH: 2.30, doubleDoor: true, stairSide: -1,
    hasAwning: true, hasTiledPorch: false,
  },
  {
    idx: 4,
    id: 'port_mariners_house',
    name: "SW Mariner's House",
    role: 'mariner',
    lx: -30, lz: 22, w: 8, d: 7, floors: 2, roofKind: 0,
    doorW: 1.56, doorH: 2.26, doubleDoor: false, stairSide: 1,
    hasAwning: true, hasTiledPorch: false,
  },
  {
    idx: 5,
    id: 'port_navigators_townhouse',
    name: "SE Navigator's Townhouse",
    role: 'navigator',
    lx: 30, lz: 22, w: 8, d: 7, floors: 3, roofKind: 1,
    doorW: 1.56, doorH: 2.26, doubleDoor: false, stairSide: -1,
    hasAwning: false, hasTiledPorch: false,
  },
  {
    idx: 6,
    id: 'port_gatekeepers_cottage',
    name: "NW Gatekeeper's Cottage",
    role: 'cottage',
    lx: -14, lz: -38, w: 8, d: 7, floors: 2, roofKind: 1,
    doorW: 1.56, doorH: 2.26, doubleDoor: false, stairSide: 1,
    hasAwning: false, hasTiledPorch: true,
  },
  {
    idx: 7,
    id: 'port_starlight_boutique',
    name: 'NE Starlight Boutique',
    role: 'boutique',
    lx: 14, lz: -38, w: 8, d: 7, floors: 2, roofKind: 0,
    doorW: 1.80, doorH: 2.28, doubleDoor: true, stairSide: -1,
    hasAwning: true, hasTiledPorch: false,
  },
];

/* ============================================================================
 * 2. HAND-PAINTED PROCEDURAL INTERIOR TEXTURES (HEADLESS-SAFE)
 * ============================================================================ */

function buildInteriorTextures(T, track) {
  function makeTex(size, drawFn, repeat = true) {
    const c = makeCanvas(size, size);
    const g = get2d(c);
    if (g) drawFn(g, size);
    const tex = track(new T.CanvasTexture(c));
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // 1) Warm Honey-Oak Herringbone / Parquet Hardwood Floor
  const parquetFloor = makeTex(256, (g, S) => {
    const rnd = makeRng(4411);
    const cols = ['#b8824e', '#a97442', '#c48f5a', '#9e6a3a', '#b37d4a'];
    const rows = 8;
    const ph = S / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * ph;
      const segs = 3;
      const sw = S / segs;
      const off = (r % 2) * (sw * 0.5);
      for (let c = -1; c <= segs; c++) {
        const x = c * sw + off;
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        g.fillRect(x, y, sw, ph);
        // Subtle fine grain lines
        for (let k = 0; k < 4; k++) {
          g.fillStyle = rnd() > 0.5 ? 'rgba(255,232,190,0.14)' : 'rgba(66,38,16,0.16)';
          g.fillRect(x + 2, y + 3 + k * (ph / 4.2), sw - 4, 2);
        }
        // Crisp bevel plank grooves
        g.fillStyle = 'rgba(54,30,14,0.52)';
        g.fillRect(x, y + ph - 2, sw, 2);
        g.fillRect(x + sw - 2, y, 2, ph);
        g.fillStyle = 'rgba(255,235,198,0.22)';
        g.fillRect(x, y, sw, 1.5);
      }
    }
  }, true);

  // 2) Warm Cream Plaster + Dark Walnut Timber Wainscoted Interior Wall
  const interiorWall = makeTex(256, (g, S) => {
    const rnd = makeRng(4423);
    // Warm cream lime plaster on upper 68%
    const bg = g.createLinearGradient(0, 0, 0, S * 0.68);
    bg.addColorStop(0, '#f4e8d2');
    bg.addColorStop(0.5, '#fbf2e0');
    bg.addColorStop(1, '#ede0c6');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S * 0.68);

    // Painterly warm stucco variation
    for (let i = 0; i < 160; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,252,240,0.24)' : 'rgba(196,170,132,0.16)';
      g.fillRect(rnd() * S, rnd() * S * 0.64, 14 + rnd() * 34, 6 + rnd() * 14);
    }

    // Upper timber crown molding
    g.fillStyle = '#4e2f1d';
    g.fillRect(0, 0, S, 16);
    g.fillStyle = 'rgba(220,174,120,0.34)';
    g.fillRect(0, 14, S, 3);

    // Decorative gold-ochre stenciled frieze line
    g.fillStyle = 'rgba(196,148,74,0.36)';
    g.fillRect(0, 24, S, 6);

    // Dark walnut wainscoting lower dado (32% bottom)
    const dadoY = Math.floor(S * 0.68);
    g.fillStyle = '#5c3822';
    g.fillRect(0, dadoY, S, S - dadoY);
    // Carved dado rail cap
    g.fillStyle = '#74482c';
    g.fillRect(0, dadoY - 4, S, 10);
    g.fillStyle = 'rgba(232,188,132,0.42)';
    g.fillRect(0, dadoY - 4, S, 2.5);
    g.fillStyle = 'rgba(24,12,6,0.52)';
    g.fillRect(0, dadoY + 6, S, 3);

    // Recessed vertical wainscot panels
    const panels = 4;
    const pw = S / panels;
    for (let i = 0; i < panels; i++) {
      const px = i * pw + 8;
      const py = dadoY + 14;
      const bw = pw - 16;
      const bh = S - dadoY - 26;
      g.fillStyle = '#4b2c1a';
      g.fillRect(px, py, bw, bh);
      g.strokeStyle = 'rgba(208,158,106,0.32)';
      g.lineWidth = 2;
      g.strokeRect(px + 2, py + 2, bw - 4, bh - 4);
    }
    // Baseboard skirting
    g.fillStyle = '#3a2113';
    g.fillRect(0, S - 10, S, 10);
  }, true);

  // 3) Ornate Woven Harbor Carpet / Persian Rug (tintable via vertex color)
  const rugTex = makeTex(256, (g, S) => {
    g.fillStyle = '#e8e2d6';
    g.fillRect(0, 0, S, S);
    // Outer woven border bands
    g.strokeStyle = '#9a8052';
    g.lineWidth = 14;
    g.strokeRect(12, 12, S - 24, S - 24);
    g.strokeStyle = '#d9ba74';
    g.lineWidth = 5;
    g.strokeRect(24, 24, S - 48, S - 48);
    g.strokeStyle = '#8b6f42';
    g.lineWidth = 3;
    g.strokeRect(36, 36, S - 72, S - 72);

    // Inner damask weave & diamond trellis
    g.strokeStyle = 'rgba(130,104,68,0.28)';
    g.lineWidth = 2;
    for (let i = 44; i < S - 44; i += 24) {
      g.beginPath();
      g.moveTo(i, 40);
      g.lineTo(S - 40, S - i);
      g.moveTo(40, i);
      g.lineTo(S - i, S - 40);
      g.stroke();
    }

    // Center 8-point Starlight medallion
    const cx = S * 0.5;
    const cy = S * 0.5;
    g.fillStyle = '#f5e2b0';
    g.strokeStyle = '#8a6834';
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? 58 : 34;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#c89b4c';
    g.beginPath();
    g.arc(cx, cy, 16, 0, Math.PI * 2);
    g.fill();
  }, false);

  // 4) Framed Coastal Harbor Oil Painting & Sea Map Atlas (2x2 quadrants)
  const artAtlas = makeTex(256, (g, S) => {
    const H = S * 0.5;
    // Q0 (top-left): Golden Sunset Harbor & Sailboat
    const sky0 = g.createLinearGradient(0, 0, 0, H);
    sky0.addColorStop(0, '#5a7ec8');
    sky0.addColorStop(0.55, '#f6b26b');
    sky0.addColorStop(0.58, '#2d7a9c');
    sky0.addColorStop(1, '#1c4d6e');
    g.fillStyle = sky0;
    g.fillRect(0, 0, H, H);
    g.fillStyle = '#fff0b2';
    g.beginPath(); g.arc(H * 0.68, H * 0.42, 16, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5e3922';
    g.fillRect(30, H * 0.68, 44, 12);
    g.fillStyle = '#fbf3df';
    g.beginPath(); g.moveTo(52, H * 0.24); g.lineTo(74, H * 0.66); g.lineTo(36, H * 0.66); g.closePath(); g.fill();

    // Q1 (top-right): Starlight Sea Chart (Parchment & Compass Rose)
    g.fillStyle = '#ebd8ae';
    g.fillRect(H, 0, H, H);
    g.strokeStyle = '#7c5a32';
    g.lineWidth = 2;
    g.strokeRect(H + 8, 8, H - 16, H - 16);
    // Archipelago landmass
    g.fillStyle = '#89a870';
    g.beginPath(); g.arc(H + 46, 52, 22, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(H + 88, 84, 18, 0, Math.PI * 2); g.fill();
    // Dashed sea route & red X
    g.strokeStyle = '#b83c2c';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(H + 34, 96); g.quadraticCurveTo(H + 64, 70, H + 86, 42); g.stroke();
    // Compass rose
    g.fillStyle = '#c89232';
    g.beginPath(); g.arc(H + 92, 34, 12, 0, Math.PI * 2); g.fill();

    // Q2 (bottom-left): Emerald Windmill Cliffs
    const sky2 = g.createLinearGradient(0, H, 0, S);
    sky2.addColorStop(0, '#78c2f2');
    sky2.addColorStop(0.6, '#d8f0ff');
    sky2.addColorStop(1, '#589c54');
    g.fillStyle = sky2;
    g.fillRect(0, H, H, H);
    g.fillStyle = '#488844';
    g.beginPath(); g.moveTo(0, S); g.quadraticCurveTo(64, H + 46, H, S); g.closePath(); g.fill();
    g.fillStyle = '#efe5d0';
    g.fillRect(54, H + 34, 18, 42);
    g.fillStyle = '#c94c38';
    g.beginPath(); g.moveTo(50, H + 36); g.lineTo(63, H + 18); g.lineTo(76, H + 36); g.closePath(); g.fill();

    // Q3 (bottom-right): Celestial Night Constellation Map
    g.fillStyle = '#182442';
    g.fillRect(H, H, H, H);
    g.strokeStyle = 'rgba(244,210,122,0.55)';
    g.lineWidth = 1.6;
    g.beginPath(); g.arc(H + H * 0.5, H + H * 0.5, 44, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(H + H * 0.5, H + H * 0.5, 24, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffefaa';
    const stars = [[26, 26], [48, 38], [84, 30], [96, 62], [68, 86], [34, 92], [64, 60]];
    for (let i = 0; i < stars.length; i++) {
      g.beginPath(); g.arc(H + stars[i][0], H + stars[i][1], 3, 0, Math.PI * 2); g.fill();
    }
  }, false);

  return { parquetFloor, interiorWall, rugTex, artAtlas };
}

/* ============================================================================
 * 3. VERTEX-COLORED & TEXTURED GEOMETRY BUILDER (0 NaN, GUARANTEED OUTWARD NORMALS)
 * ============================================================================ */

function createColorGeoBuilder(T, track) {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const _va = new T.Vector3();
  const _vb = new T.Vector3();
  const _vc = new T.Vector3();
  const _vd = new T.Vector3();
  const _nh = new T.Vector3();
  const _nm = new T.Matrix3();
  const _tv = new T.Vector3();
  const _tn = new T.Vector3();
  const _c = new T.Color();

  function setHex(hex) {
    _c.setHex(hex);
    return [_c.r, _c.g, _c.b];
  }

  function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, hnx, hny, hnz, ua, va, ub, vb, uc, vc, rgb) {
    ax = safe(ax); ay = safe(ay); az = safe(az);
    bx = safe(bx); by = safe(by); bz = safe(bz);
    cx = safe(cx); cy = safe(cy); cz = safe(cz);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    if (nx * hnx + ny * hny + nz * hnz < 0) {
      const tx = bx, ty = by, tz = bz, tu = ub, tv = vb;
      bx = cx; by = cy; bz = cz; ub = uc; vb = vc;
      cx = tx; cy = ty; cz = tz; uc = tu; vc = tv;
      nx = -nx; ny = -ny; nz = -nz;
    }
    const inv = 1 / Math.sqrt(lenSq);
    nx *= inv; ny *= inv; nz *= inv;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(safe(ua), safe(va), safe(ub), safe(vb), safe(uc), safe(vc));
    col.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  }

  function pushQuad(p0, p1, p2, p3, hint, u0, v0, u1, v1, u2, v2, u3, v3, rgb) {
    pushTri(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, hint.x, hint.y, hint.z, u0, v0, u1, v1, u2, v2, rgb);
    pushTri(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z, hint.x, hint.y, hint.z, u0, v0, u2, v2, u3, v3, rgb);
  }

  function xformHint(m4, hx, hy, hz) {
    _nm.getNormalMatrix(m4);
    _nh.set(hx, hy, hz).applyMatrix3(_nm);
    const l = _nh.length();
    if (l > 1e-6) _nh.divideScalar(l); else _nh.set(0, 1, 0);
    return _nh;
  }

  function addBox(w, h, d, m4, hex = 0xffffff, uvTile = 0, uvRect = null) {
    const rgb = setHex(hex);
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const tU = Array.isArray(uvTile) ? uvTile[0] : uvTile;
    const tV = Array.isArray(uvTile) ? uvTile[1] : uvTile;
    const su = (len) => (tU > 0 ? len / tU : 1);
    const sv = (len) => (tV > 0 ? len / tV : 1);

    const faces = [
      [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [0, 0, 1], su(w), sv(h)],
      [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [0, 0, -1], su(w), sv(h)],
      [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [1, 0, 0], su(d), sv(h)],
      [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-1, 0, 0], su(d), sv(h)],
      [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd], [0, 1, 0], su(w), sv(d)],
      [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd], [0, -1, 0], su(w), sv(d)],
    ];
    for (let i = 0; i < 6; i++) {
      const f = faces[i];
      _va.set(f[0][0], f[0][1], f[0][2]).applyMatrix4(m4);
      _vb.set(f[1][0], f[1][1], f[1][2]).applyMatrix4(m4);
      _vc.set(f[2][0], f[2][1], f[2][2]).applyMatrix4(m4);
      _vd.set(f[3][0], f[3][1], f[3][2]).applyMatrix4(m4);
      const hint = xformHint(m4, f[4][0], f[4][1], f[4][2]);
      if (uvRect) {
        pushQuad(_va, _vb, _vc, _vd, hint, uvRect[0], uvRect[1], uvRect[2], uvRect[1], uvRect[2], uvRect[3], uvRect[0], uvRect[3], rgb);
      } else {
        pushQuad(_va, _vb, _vc, _vd, hint, 0, 0, f[5], 0, f[5], f[6], 0, f[6], rgb);
      }
    }
  }

  function addFrustum(wB, dB, wT, dT, h, m4, hex = 0xffffff, uvTile = 3.0) {
    const rgb = setHex(hex);
    const xb = wB * 0.5, zb = dB * 0.5, xt = wT * 0.5, zt = dT * 0.5;
    const su = (len) => (uvTile > 0 ? len / uvTile : 1);
    const faces = [
      [[-xb, 0, zb], [xb, 0, zb], [xt, h, zt], [-xt, h, zt], [0, 0.25, 1], su(wB), su(h)],
      [[xb, 0, -zb], [-xb, 0, -zb], [-xt, h, -zt], [xt, h, -zt], [0, 0.25, -1], su(wB), su(h)],
      [[xb, 0, zb], [xb, 0, -zb], [xt, h, -zt], [xt, h, zt], [1, 0.25, 0], su(dB), su(h)],
      [[-xb, 0, -zb], [-xb, 0, zb], [-xt, h, zt], [-xt, h, -zt], [-1, 0.25, 0], su(dB), su(h)],
      [[-xt, h, zt], [xt, h, zt], [xt, h, -zt], [-xt, h, -zt], [0, 1, 0], su(wT), su(dT)],
      [[-xb, 0, -zb], [xb, 0, -zb], [xb, 0, zb], [-xb, 0, zb], [0, -1, 0], su(wB), su(dB)],
    ];
    for (let i = 0; i < 6; i++) {
      const f = faces[i];
      _va.set(f[0][0], f[0][1], f[0][2]).applyMatrix4(m4);
      _vb.set(f[1][0], f[1][1], f[1][2]).applyMatrix4(m4);
      _vc.set(f[2][0], f[2][1], f[2][2]).applyMatrix4(m4);
      _vd.set(f[3][0], f[3][1], f[3][2]).applyMatrix4(m4);
      const hint = xformHint(m4, f[4][0], f[4][1], f[4][2]);
      pushQuad(_va, _vb, _vc, _vd, hint, 0, 0, f[5], 0, f[5], f[6], 0, f[6], rgb);
    }
  }

  function addGeo(srcGeo, m4, hex = 0xffffff, uvMul = null, disposeSrc = false) {
    const rgb = setHex(hex);
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    const gu = g.attributes.uv;
    _nm.getNormalMatrix(m4);
    const mu = uvMul ? uvMul[0] : 1;
    const mv = uvMul ? uvMul[1] : 1;

    for (let i = 0; i < gp.count; i++) {
      _tv.fromBufferAttribute(gp, i).applyMatrix4(m4);
      _tn.fromBufferAttribute(gn, i).applyMatrix3(_nm);
      const l = _tn.length();
      if (Number.isFinite(l) && l > 1e-6) _tn.divideScalar(l);
      else _tn.set(0, 1, 0);
      pos.push(safe(_tv.x), safe(_tv.y), safe(_tv.z));
      nor.push(safe(_tn.x), safe(_tn.y), safe(_tn.z));
      if (gu) uv.push(safe(gu.getX(i)) * mu, safe(gu.getY(i)) * mv);
      else uv.push(0, 0);
      col.push(rgb[0], rgb[1], rgb[2]);
    }
    if (g !== srcGeo) g.dispose();
    if (disposeSrc && srcGeo.dispose) srcGeo.dispose();
  }

  function build() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return track(geo);
  }

  return { addBox, addFrustum, addGeo, build, get count() { return pos.length / 3; } };
}

/* ============================================================================
 * 4. SHARED UNIT HINGED OAK DOOR LEAF GEOMETRIES (HINGE AT X = 0, LEAF 0..1)
 * ============================================================================ */

function buildUnitDoorGeos(T, track) {
  const woodB = createColorGeoBuilder(T, track);
  const trimB = createColorGeoBuilder(T, track);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const p = new T.Vector3();
  const s = new T.Vector3(1, 1, 1);
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    p.set(x, y, z); e.set(rx, ry, rz); q.setFromEuler(e); return m.compose(p, q, s);
  };

  // Main oak plank leaf body spanning x:[0..1], y:[0..1], z:[-0.5..0.5]
  woodB.addBox(1.0, 1.0, 0.72, mat(0.5, 0.5, 0), 0xb88656, 0.5);
  // Dark oak outer stiles & rails (proud both front +Z and back -Z for rich 3D depth)
  woodB.addBox(0.11, 1.0, 0.96, mat(0.055, 0.5, 0), 0x6a4126, 0.5);
  woodB.addBox(0.11, 1.0, 0.96, mat(0.945, 0.5, 0), 0x6a4126, 0.5);
  woodB.addBox(1.0, 0.08, 0.96, mat(0.5, 0.96, 0), 0x6a4126, 0.5);
  woodB.addBox(1.0, 0.09, 0.96, mat(0.5, 0.045, 0), 0x6a4126, 0.5);
  woodB.addBox(1.0, 0.07, 0.96, mat(0.5, 0.48, 0), 0x6a4126, 0.5);

  // Forged dark wrought-iron hinge straps & corner studs on both sides
  trimB.addBox(0.76, 0.042, 1.06, mat(0.38, 0.80, 0), 0x2b313e);
  trimB.addBox(0.76, 0.042, 1.06, mat(0.38, 0.22, 0), 0x2b313e);
  trimB.addBox(0.06, 0.09, 1.12, mat(0.03, 0.80, 0), 0x242934);
  trimB.addBox(0.06, 0.09, 1.12, mat(0.03, 0.22, 0), 0x242934);

  // Gleaming brass door pull ring & escutcheon near latch edge (x = 0.84)
  trimB.addBox(0.07, 0.10, 1.10, mat(0.84, 0.44, 0), 0xe6be5c);
  trimB.addBox(0.09, 0.03, 1.24, mat(0.84, 0.41, 0), 0xf6d374);

  return { woodGeo: woodB.build(), trimGeo: trimB.build() };
}

/* ============================================================================
 * 5. MAIN PORT INTERIORS & COLLISION SYSTEM FACTORY
 * ============================================================================ */

export function buildPortInteriors(ctx) {
  const {
    THREE: T,
    root,
    city: C,
    baseY,
    toon,
    tex,
    M: portM,
    track,
    createGeoBuilder,
    worldM,
    localM,
    tmpFinial,
    tmpSpireRoof,
    addWavingBanner,
    weathervaneItems,
    addWallLanternGeo,
    buildingAnchors,
    staticColliders, // exterior world colliders collected by city_port.js (walls, gate, fountain, stalls, cargo)
  } = ctx;

  const intTex = buildInteriorTextures(T, track);

  // Shared materials for all 8 interiors + consolidated per-building exteriors
  const IM = {
    parquet: track(toon(0xffffff, { map: intTex.parquetFloor })),
    intWall: track(toon(0xffffff, { map: intTex.interiorWall })),
    rug: track(toon(0xffffff, { map: intTex.rugTex, vertexColors: true })),
    art: track(toon(0xffffff, { map: intTex.artAtlas, vertexColors: true })),
    vcToon: track(toon(0xffffff, { vertexColors: true })),
    vcWood: track(toon(0xffffff, { map: tex.woodPlank, vertexColors: true })),
    vcStone: track(toon(0xffffff, { map: tex.limestone, vertexColors: true })),
    emissive: track(new T.MeshBasicMaterial({ vertexColors: true })),
    doorWood: track(toon(0xffffff, { map: tex.woodPlank, vertexColors: true })),
    doorTrim: track(toon(0xffffff, { vertexColors: true })),
  };

  // Single budgeted warm interior accent PointLight moved into whichever building the player enters
  const indoorLight = track(new T.PointLight(0xffcf82, 0, 18, 1.5));
  indoorLight.name = 'port_indoor_accent_light';
  indoorLight.castShadow = false;
  root.add(indoorLight);

  // Shared low-poly source primitives (disposed at end of build)
  const tmpCyl8 = new T.CylinderGeometry(0.5, 0.5, 1, 8);
  const tmpCyl10 = new T.CylinderGeometry(0.5, 0.5, 1, 10);
  const tmpCone8 = new T.ConeGeometry(0.5, 1, 8);
  const tmpOct = new T.OctahedronGeometry(0.5, 0);
  const tmpIco = new T.IcosahedronGeometry(0.5, 0);
  const tmpTorus = new T.TorusGeometry(0.5, 0.12, 6, 14);
  const tmpSphere = new T.SphereGeometry(0.5, 8, 6);
  const tmpBarrel = (() => {
    const pts = [
      new T.Vector2(0.01, 0),
      new T.Vector2(0.32, 0.02),
      new T.Vector2(0.40, 0.44),
      new T.Vector2(0.32, 0.88),
      new T.Vector2(0.01, 0.90),
    ];
    const g = new T.LatheGeometry(pts, 10);
    g.computeVertexNormals();
    return g;
  })();

  const houses = [];
  const allDoorLeaves = [];
  const _wPos = new T.Vector3();

  // Helper: add a framed coastal painting on an interior wall (local +Z faces into room)
  function addWallPainting(artB, vcB, bm, lx, ly, lz, rotY, pw, ph, quadIdx) {
    const pm = localM(bm, lx, ly, lz, 0, rotY, 0);
    vcB.addBox(pw + 0.14, ph + 0.14, 0.06, localM(pm, 0, 0, 0.02), 0x4b2c1a);
    vcB.addBox(pw + 0.06, ph + 0.06, 0.07, localM(pm, 0, 0, 0.025), 0xdcb358);
    const qx = (quadIdx % 2) * 0.5;
    const qy = quadIdx < 2 ? 0.5 : 0.0;
    artB.addBox(pw, ph, 0.04, localM(pm, 0, 0, 0.048), 0xffffff, 0, [qx + 0.02, qy + 0.02, qx + 0.48, qy + 0.48]);
  }

  // Helper: hanging brass candle chandelier / pendant lamp
  function addChandelier(vcB, emB, bm, lx, ly, lz, radius = 0.72, nCandles = 6) {
    const cm = localM(bm, lx, ly, lz);
    vcB.addGeo(tmpCyl8, localM(cm, 0, 0.35, 0, 0, 0, 0, 0.06, 0.72, 0.06), 0x303642);
    vcB.addGeo(tmpTorus, localM(cm, 0, 0, 0, Math.PI * 0.5, 0, 0, radius * 2, radius * 2, 0.42), 0xdcb152);
    vcB.addGeo(tmpCyl8, localM(cm, 0, 0, 0, 0, 0, 0, 0.18, 0.14, 0.18), 0xe6be5c);
    for (let i = 0; i < nCandles; i++) {
      const a = (i / nCandles) * Math.PI * 2;
      const cx = Math.cos(a) * radius;
      const cz = Math.sin(a) * radius;
      // Spoke arm
      vcB.addBox(radius, 0.03, 0.03, localM(cm, cx * 0.5, 0, cz * 0.5, 0, -a, 0), 0xcfa448);
      // Wax candle + warm glowing flame orb
      vcB.addGeo(tmpCyl8, localM(cm, cx, 0.11, cz, 0, 0, 0, 0.075, 0.18, 0.075), 0xf8f0dc);
      emB.addGeo(tmpOct, localM(cm, cx, 0.24, cz, 0, 0, 0, 0.11, 0.17, 0.11), 0xffe494);
    }
  }

  // Helper: warm glowing wall sconce lantern (local +Z faces into room)
  function addInteriorSconce(vcB, emB, bm, lx, ly, lz, rotY = 0) {
    const sm = localM(bm, lx, ly, lz, 0, rotY, 0);
    vcB.addBox(0.10, 0.28, 0.04, localM(sm, 0, 0, 0.02), 0x323846);
    vcB.addBox(0.04, 0.04, 0.22, localM(sm, 0, 0.04, 0.12), 0x323846);
    vcB.addGeo(tmpCone8, localM(sm, 0, 0.08, 0.22, 0, 0, 0, 0.22, 0.12, 0.22), 0xd8ad4e);
    emB.addGeo(tmpOct, localM(sm, 0, -0.04, 0.22, 0, 0, 0, 0.16, 0.22, 0.16), 0xffe18a);
  }

  // Helper: roaring stone fireplace hearth (with animated flame anchor + collider!)
  function addStoneFireplace(h, vcB, stB, emB, bm, lx, ly, lz, rotY, fw = 1.9, fd = 0.85, floorBaseY) {
    const fm = localM(bm, lx, ly, lz, 0, rotY, 0);
    // Stone hearth slab + flanking stone piers + corbeled chimney breast + timber mantle
    stB.addBox(fw + 0.28, 0.14, fd + 0.22, localM(fm, 0, 0.07, 0.06), 0xd2c7b4, 2.0);
    for (const s of [-1, 1]) {
      stB.addBox(0.38, 1.35, fd, localM(fm, s * (fw * 0.5 - 0.19), 0.78, 0), 0xded4c2, 2.0);
    }
    stB.addBox(fw, 0.34, fd, localM(fm, 0, 1.56, 0), 0xdad0be, 2.0);
    stB.addFrustum(fw * 0.92, fd * 0.92, fw * 0.68, fd * 0.72, 1.32, localM(fm, 0, 1.72, -0.04), 0xd8cebc, 2.0);
    vcB.addBox(fw + 0.24, 0.14, fd + 0.18, localM(fm, 0, 1.74, 0.05), 0x583622); // dark oak mantle
    // Dark soot firebox back + charred oak logs
    vcB.addBox(fw - 0.72, 1.24, 0.14, localM(fm, 0, 0.76, -fd * 0.38), 0x262220);
    vcB.addGeo(tmpCyl8, localM(fm, -0.14, 0.24, 0.04, 0, 0.28, Math.PI * 0.5, 0.16, 0.78, 0.16), 0x3f2516);
    vcB.addGeo(tmpCyl8, localM(fm, 0.12, 0.26, -0.04, 0, -0.35, Math.PI * 0.5, 0.15, 0.74, 0.15), 0x4c2d1b);
    // Glowing ember bed + bright flickering flame core
    emB.addBox(fw - 0.88, 0.12, 0.44, localM(fm, 0, 0.18, 0.02), 0xff5a1f);
    emB.addGeo(tmpCone8, localM(fm, -0.16, 0.48, 0.02, 0, 0, 0.12, 0.32, 0.56, 0.30), 0xff9a28);
    emB.addGeo(tmpCone8, localM(fm, 0.14, 0.44, 0.04, 0, 0, -0.14, 0.28, 0.48, 0.26), 0xffbe3e);
    emB.addGeo(tmpOct, localM(fm, 0, 0.42, 0.05, 0, 0, 0, 0.34, 0.46, 0.30), 0xffe88c);
    // Mantle decor (candle + brass mug/vase)
    vcB.addGeo(tmpCyl8, localM(fm, -fw * 0.32, 1.94, 0.08, 0, 0, 0, 0.09, 0.24, 0.09), 0xf6eed8);
    emB.addGeo(tmpOct, localM(fm, -fw * 0.32, 2.09, 0.08, 0, 0, 0, 0.08, 0.12, 0.08), 0xffe48c);
    vcB.addGeo(tmpCyl8, localM(fm, fw * 0.30, 1.96, 0.06, 0, 0, 0, 0.16, 0.30, 0.16), 0xd9ad52);

    // Collider in house-local space (rotY = 0 or PI keeps X/Z axes aligned)
    const swapXZ = Math.abs(Math.sin(rotY)) > 0.7;
    h.colliders.push({
      cx: lx,
      cz: lz,
      hx: (swapXZ ? fd : fw) * 0.5 + 0.08,
      hz: (swapXZ ? fw : fd) * 0.5 + 0.08,
      minY: floorBaseY,
      maxY: floorBaseY + 2.8,
    });
  }

  // Helper: oak bookshelf packed with multi-colored bound tomes
  function addBookshelf(h, vcB, woodB, bm, lx, ly, lz, rotY, bw = 1.65, bh = 2.25, bd = 0.46, floorBaseY, addCol = true) {
    const sm = localM(bm, lx, ly, lz, 0, rotY, 0);
    woodB.addBox(bw, bh, 0.06, localM(sm, 0, bh * 0.5, -bd * 0.44), 0x6b4328, 1.5);
    for (const s of [-1, 1]) {
      woodB.addBox(0.08, bh, bd, localM(sm, s * (bw * 0.5 - 0.04), bh * 0.5, 0), 0x5c3820, 1.5);
    }
    const shelves = 4;
    const bookPalette = [0xa83834, 0x2c688c, 0x3b7a4c, 0xc89238, 0x6b3f7a, 0x8c5230];
    for (let r = 0; r <= shelves; r++) {
      const sy = 0.08 + (r / shelves) * (bh - 0.14);
      woodB.addBox(bw, 0.06, bd, localM(sm, 0, sy, 0), 0x6e462a, 1.5);
      if (r < shelves) {
        const nBooks = Math.max(5, Math.floor((bw - 0.24) / 0.14));
        for (let b = 0; b < nBooks; b++) {
          const bx = -bw * 0.5 + 0.16 + b * ((bw - 0.30) / nBooks);
          const bookH = 0.28 + ((r * 7 + b * 3) % 4) * 0.035;
          const col = bookPalette[(r * 5 + b * 3) % bookPalette.length];
          vcB.addBox(0.095, bookH, bd * 0.62, localM(sm, bx, sy + 0.03 + bookH * 0.5, 0.02), col);
        }
      }
    }
    if (addCol) {
      const swapXZ = Math.abs(Math.sin(rotY)) > 0.7;
      h.colliders.push({
        cx: lx,
        cz: lz,
        hx: (swapXZ ? bd : bw) * 0.5 + 0.04,
        hz: (swapXZ ? bw : bd) * 0.5 + 0.04,
        minY: floorBaseY,
        maxY: floorBaseY + bh,
      });
    }
  }

  // Helper: draped cozy bed with headboard, mattress, quilt & pillows
  function addBed(h, vcB, woodB, bm, lx, ly, lz, rotY, bw = 1.48, bl = 2.08, quiltHex = 0x3b6f8c, floorBaseY) {
    const fm = localM(bm, lx, ly, lz, 0, rotY, 0);
    // Timber frame + corner posts + headboard
    woodB.addBox(bw, 0.36, bl, localM(fm, 0, 0.22, 0), 0x6b4328, 1.6);
    woodB.addBox(bw + 0.08, 1.08, 0.12, localM(fm, 0, 0.54, -bl * 0.5 + 0.04), 0x56331e, 1.6);
    woodB.addBox(bw + 0.06, 0.56, 0.10, localM(fm, 0, 0.28, bl * 0.5 - 0.04), 0x56331e, 1.6);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        vcB.addGeo(tmpSphere, localM(fm, sx * (bw * 0.5), sz < 0 ? 1.12 : 0.60, sz * (bl * 0.5 - 0.04), 0, 0, 0, 0.12, 0.12, 0.12), 0xdcb358);
      }
    }
    // Crisp linen mattress + colorful folded quilt + twin pillows
    vcB.addBox(bw - 0.14, 0.22, bl - 0.18, localM(fm, 0, 0.48, 0), 0xf4ecdc);
    vcB.addBox(bw - 0.08, 0.20, bl * 0.64, localM(fm, 0, 0.54, bl * 0.14), quiltHex);
    vcB.addBox(bw - 0.06, 0.08, 0.26, localM(fm, 0, 0.62, -bl * 0.16), 0xf7e7be);
    vcB.addBox(bw * 0.38, 0.14, 0.36, localM(fm, -bw * 0.22, 0.64, -bl * 0.34, 0.16, 0, 0), 0xfcf8ee);
    vcB.addBox(bw * 0.38, 0.14, 0.36, localM(fm,  bw * 0.22, 0.64, -bl * 0.34, 0.16, 0, 0), 0xfcf8ee);

    const swapXZ = Math.abs(Math.sin(rotY)) > 0.7;
    h.colliders.push({
      cx: lx,
      cz: lz,
      hx: (swapXZ ? bl : bw) * 0.5 + 0.04,
      hz: (swapXZ ? bw : bl) * 0.5 + 0.04,
      minY: floorBaseY,
      maxY: floorBaseY + 1.1,
    });
  }

  // Helper: wooden table + optional props + chairs
  function addTable(h, vcB, woodB, bm, lx, ly, lz, rotY, tw, td, th, clothHex, floorBaseY, addCol = true) {
    const tm = localM(bm, lx, ly, lz, 0, rotY, 0);
    woodB.addBox(tw, 0.09, td, localM(tm, 0, th, 0), 0x8a5b38, 1.8);
    if (clothHex) {
      vcB.addBox(tw * 0.86, 0.025, td * 0.86, localM(tm, 0, th + 0.052, 0), clothHex);
    }
    const lxOff = tw * 0.5 - 0.12;
    const lzOff = td * 0.5 - 0.12;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        woodB.addBox(0.09, th, 0.09, localM(tm, sx * lxOff, th * 0.5, sz * lzOff), 0x5c3820, 1.5);
      }
    }
    if (addCol) {
      const swapXZ = Math.abs(Math.sin(rotY)) > 0.7;
      h.colliders.push({
        cx: lx,
        cz: lz,
        hx: (swapXZ ? td : tw) * 0.5 + 0.04,
        hz: (swapXZ ? tw : td) * 0.5 + 0.04,
        minY: floorBaseY,
        maxY: floorBaseY + th + 0.25,
      });
    }
    return tm;
  }

  // Helper: wooden dining chair or velvet armchair
  function addChair(vcB, woodB, bm, lx, ly, lz, rotY, cushionHex = 0x9c3234, plush = false) {
    const cm = localM(bm, lx, ly, lz, 0, rotY, 0);
    const cw = plush ? 0.72 : 0.48;
    const cd = plush ? 0.68 : 0.46;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        woodB.addBox(0.06, 0.46, 0.06, localM(cm, sx * (cw * 0.42), 0.23, sz * (cd * 0.42)), 0x583620, 1.4);
      }
    }
    woodB.addBox(cw, 0.07, cd, localM(cm, 0, 0.46, 0), 0x7d5131, 1.4);
    vcB.addBox(cw - 0.06, plush ? 0.12 : 0.06, cd - 0.06, localM(cm, 0, plush ? 0.54 : 0.51, 0), cushionHex);
    woodB.addBox(cw, plush ? 0.62 : 0.52, 0.08, localM(cm, 0, plush ? 0.80 : 0.74, -cd * 0.46), 0x613c24, 1.4);
    if (plush) {
      vcB.addBox(cw - 0.10, 0.52, 0.09, localM(cm, 0, 0.82, -cd * 0.40), cushionHex);
      for (const sx of [-1, 1]) {
        vcB.addBox(0.10, 0.22, cd - 0.08, localM(cm, sx * (cw * 0.46), 0.64, 0), cushionHex);
      }
    }
  }

  // Helper: oak nightstand + warm bedside lamp
  function addNightstandLamp(vcB, woodB, emB, bm, lx, ly, lz, rotY = 0) {
    const nm = localM(bm, lx, ly, lz, 0, rotY, 0);
    woodB.addBox(0.52, 0.56, 0.46, localM(nm, 0, 0.28, 0), 0x6d452a, 1.4);
    vcB.addBox(0.38, 0.16, 0.04, localM(nm, 0, 0.36, 0.23), 0x52311c);
    vcB.addGeo(tmpSphere, localM(nm, 0, 0.36, 0.26, 0, 0, 0, 0.06, 0.06, 0.06), 0xe6be5c);
    // Warm bedside glass lamp
    vcB.addGeo(tmpCyl8, localM(nm, 0, 0.64, 0, 0, 0, 0, 0.14, 0.16, 0.14), 0xd8ad4e);
    emB.addGeo(tmpCone8, localM(nm, 0, 0.82, 0, 0, 0, 0, 0.30, 0.26, 0.30), 0xffe498);
  }

  // Helper: woven floor rug
  function addRug(rugB, bm, lx, ly, lz, rw, rd, tintHex) {
    rugB.addBox(rw, 0.025, rd, localM(bm, lx, ly + 0.015, lz), tintHex, 0, [0, 0, 1, 1]);
  }

  /* ==========================================================================
   * 6. BUILD ALL 8 ENTERABLE STARLIGHT PORT BUILDINGS (EXTERIOR + CUTAWAY + 1F/2F)
   * ========================================================================== */

  PORT_BUILDINGS.forEach((def) => {
    const { idx, id, name, role, lx, lz, w, d, floors, roofKind, doorW, doorH, doubleDoor, stairSide, hasAwning, hasTiledPorch } = def;
    const worldX = C.x + lx;
    const worldZ = C.z + lz;
    const rotY = Math.atan2(-lx, -(lz + 6));
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);

    const terrace = Math.max(0, (Math.hypot(lx, lz + 6) - 22) * 0.06);
    const yPlinthTop = baseY + terrace + 0.85;
    const plinthH = terrace + 0.85 + 0.65;
    const floor1Y = yPlinthTop + 0.04;
    const floor2Y = floor1Y + FLOOR_H;
    const topY = yPlinthTop + floors * FLOOR_H;
    const topW = floors >= 3 ? w - 0.22 : (floors === 2 ? w + 0.36 : w);
    const topD = floors >= 3 ? d - 0.22 : (floors === 2 ? d + 0.36 : d);
    const roofH = Math.max(3.35, topD * 0.46 + (role === 'guild' ? 0.65 : 0));
    const roofPeakY = topY + roofH;

    const bm = worldM(worldX, yPlinthTop, worldZ, 0, rotY, 0);
    const hw = w * 0.5;
    const hd = d * 0.5;
    const inHW = hw - WALL_T;
    const inHD = hd - WALL_T;

    // Record exact world-space eave anchor points for festive maritime pennant garlands
    const eaveAnchorY = floors >= 3 ? FLOOR_H * 2.02 : FLOOR_H * 1.94;
    const anchorW = (w + 0.36) * 0.5;
    const anchorD = (d + 0.36) * 0.5;
    const mkAnchor = (ax, ay, az) => {
      const v = new T.Vector3(ax, ay, az).applyMatrix4(bm);
      return { x: v.x, y: v.y, z: v.z };
    };
    buildingAnchors[idx] = {
      fl: mkAnchor(-anchorW, eaveAnchorY, anchorD),
      fr: mkAnchor( anchorW, eaveAnchorY, anchorD),
      fc: mkAnchor(0, eaveAnchorY, anchorD + 0.12),
      bl: mkAnchor(-anchorW, eaveAnchorY, -anchorD),
      br: mkAnchor( anchorW, eaveAnchorY, -anchorD),
    };

    const localToWorld = (x, y, z) => ({
      x: worldX + x * cosR + z * sinR,
      y: yPlinthTop + y,
      z: worldZ - x * sinR + z * cosR,
    });

    const doorCenterWorld = localToWorld(0, 0.04, hd);

    // Building runtime object
    const h = {
      idx,
      id,
      name,
      role,
      worldX,
      worldZ,
      rotY,
      cosR,
      sinR,
      w,
      d,
      floors,
      yPlinthTop,
      floor1Y,
      floor2Y,
      topY,
      roofPeakY,
      boundR: Math.hypot(hw, hd) + 3.8,
      boundRSq: 0,
      insideBounds: {
        minX: -inHW - 0.18,
        maxX: inHW + 0.18,
        minZ: -inHD - 0.18,
        maxZ: hd + 0.16,
      },
      colliders: [],
      surfaces: [],
      stations: [],
      door: {
        houseIdx: idx,
        houseName: name,
        isOpen: false,
        openT: 0,
        targetOpen: 0,
        hiddenByCutaway: false,
        worldX: doorCenterWorld.x,
        worldY: floor1Y,
        worldZ: doorCenterWorld.z,
        doorW,
        doorH,
        doubleDoor,
        leaves: [],
      },
      extClosedGroup: new T.Group(),
      cutaway1FGroup: new T.Group(),
      cutWalls1F: {},
      interior1FGroup: new T.Group(),
      interior2FGroup: new T.Group(),
      cutWalls2F: {},
      meta: null,
    };
    h.boundRSq = h.boundR * h.boundR;
    h.extClosedGroup.name = `${id}_ext_closed`;
    h.cutaway1FGroup.name = `${id}_cutaway_1f`;
    h.cutaway1FGroup.visible = false;
    h.interior1FGroup.name = `${id}_interior_1f`;
    h.interior1FGroup.visible = false;
    h.interior2FGroup.name = `${id}_interior_2f`;
    h.interior2FGroup.visible = false;

    root.add(h.extClosedGroup, h.cutaway1FGroup, h.interior1FGroup, h.interior2FGroup);

    // Register hinged door leaves (pivot flush at door jambs, swing 102 deg INWARD toward -Z!)
    const doorZLocal = hd - WALL_T * 0.45;
    if (doubleDoor) {
      const leafW = doorW * 0.5 - 0.015;
      // Left leaf: hinge at -doorW/2, points +X when closed; swings inward (+102 deg around Y -> points toward -Z!)
      h.door.leaves.push({
        hingeLx: -doorW * 0.5,
        hingeLz: doorZLocal,
        leafW,
        leafH: doorH - 0.04,
        baseRotY: 0,
        swingDir: 1, // rotates +102 deg around Y (local +X swings toward -Z!)
      });
      // Right leaf: hinge at +doorW/2, points -X when closed (baseRotY = PI); swings inward (-102 deg -> points toward -Z!)
      h.door.leaves.push({
        hingeLx: doorW * 0.5,
        hingeLz: doorZLocal,
        leafW,
        leafH: doorH - 0.04,
        baseRotY: Math.PI,
        swingDir: -1,
      });
    } else {
      const leafW = doorW - 0.03;
      // Single cottage door: hinge on right jamb (+doorW/2), swings cleanly inward toward right wall
      h.door.leaves.push({
        hingeLx: doorW * 0.5,
        hingeLz: doorZLocal,
        leafW,
        leafH: doorH - 0.04,
        baseRotY: Math.PI,
        swingDir: -1,
      });
    }
    for (let li = 0; li < h.door.leaves.length; li++) {
      allDoorLeaves.push({ house: h, door: h.door, leaf: h.door.leaves[li] });
    }

    /* ------------------------------------------------------------------------
     * 6A. WALKABLE SURFACES (ENTRANCE STEPS + 1F FLOOR + STAIRS + 2F FLOOR)
     * ------------------------------------------------------------------------ */
    const stepCount = Math.max(3, Math.ceil((terrace + 0.9) / 0.32));
    const stepW = role === 'guild' ? 3.5 : 2.6;
    const stepRun = 0.42;
    const stairLen = stepCount * stepRun + 0.25;

    // Exterior entrance steps ramp (smooth climb from street baseY+0.08 up to top tread at floor1Y)
    h.surfaces.push({
      kind: 'rampZ',
      minX: -stepW * 0.5 - 0.08,
      maxX: stepW * 0.5 + 0.08,
      z0: hd + 0.28 + stepCount * stepRun + 0.25,
      z1: hd + 0.42,
      y0: baseY + 0.08,
      y1: floor1Y,
      storey: 1,
    });
    // Threshold bridge through top tread & doorway wall thickness
    h.surfaces.push({
      kind: 'flat',
      minX: -stepW * 0.5 - 0.04,
      maxX: stepW * 0.5 + 0.04,
      minZ: inHD - 0.15,
      maxZ: hd + 0.50,
      y: floor1Y,
      storey: 1,
    });
    // Full 1F interior hardwood floor
    h.surfaces.push({
      kind: 'flat',
      minX: -inHW - 0.12,
      maxX: inHW + 0.12,
      minZ: -inHD - 0.12,
      maxZ: inHD + 0.12,
      y: floor1Y,
      storey: 1,
    });

    // Standardized interior wooden staircase parameters (along left or right wall, climbing front -> back!)
    const stairW = 1.24;
    const stairMinX = stairSide > 0 ? (inHW - stairW - 0.04) : (-inHW + 0.04);
    const stairMaxX = stairMinX + stairW;
    const stairCenterX = (stairMinX + stairMaxX) * 0.5;
    const stairInnerX = stairSide > 0 ? stairMinX : stairMaxX;
    const stairZBot = Math.min(inHD - 1.55, 1.55);
    const stairZTop = -inHD + 1.12;

    // Smooth interior staircase ramp surface (1F -> 2F)
    h.surfaces.push({
      kind: 'rampZ',
      minX: stairMinX - 0.06,
      maxX: stairMaxX + 0.06,
      z0: stairZBot + 0.12,
      z1: stairZTop,
      y0: floor1Y,
      y1: floor2Y,
      storey: 1.5,
    });

    // Full 2F hardwood floor with exact stairwell cutout
    const wellMinX = stairMinX - 0.06;
    const wellMaxX = stairMaxX + 0.06;
    const wellMinZ = stairZTop + 0.02;
    const wellMaxZ = stairZBot + 0.24;
    h.surfaces.push({
      kind: 'flat',
      minX: -inHW - 0.08,
      maxX: inHW + 0.08,
      minZ: -inHD - 0.08,
      maxZ: inHD + 0.08,
      cutMinX: wellMinX,
      cutMaxX: wellMaxX,
      cutMinZ: wellMinZ,
      cutMaxZ: wellMaxZ,
      y: floor2Y,
      storey: 2,
    });

    /* ------------------------------------------------------------------------
     * 6B. SOLID WALL, PLINTH, DOOR, CHEEK-WALL, 2F & ROOF ENVELOPE COLLIDERS
     * ------------------------------------------------------------------------ */
    // Plinth side blockers (front stair corridor |x| < stepW/2 carved cleanly back to z = hd - 0.60 so walking up stairs NEVER hits a lip!)
    const wingW = Math.max(0.2, hw + 0.38 - stepW * 0.5);
    h.colliders.push(
      // Back & sides of plinth strictly behind doorway threshold (front edge at z = hd - 0.60)
      { cx: 0, cz: -0.45, hx: hw + 0.38, hz: hd - 0.15, minY: baseY - 1.0, maxY: floor1Y - 0.18 },
      // Front-left & front-right plinth wings flanking the open entrance stairs (z from hd - 0.60 to hd + 0.40)
      {
        cx: -(stepW * 0.5 + wingW * 0.5),
        cz: hd - 0.10,
        hx: wingW * 0.5,
        hz: 0.50,
        minY: baseY - 1.0,
        maxY: floor1Y - 0.12,
      },
      {
        cx: +(stepW * 0.5 + wingW * 0.5),
        cz: hd - 0.10,
        hx: wingW * 0.5,
        hz: 0.50,
        minY: baseY - 1.0,
        maxY: floor1Y - 0.12,
      }
    );
    // Entrance stair cheek-walls
    for (const s of [-1, 1]) {
      h.colliders.push({
        cx: s * (stepW * 0.5 + 0.18),
        cz: hd + 0.25 + stairLen * 0.5,
        hx: 0.18,
        hz: stairLen * 0.5,
        minY: baseY - 0.5,
        maxY: floor1Y + 0.32,
      });
    }

    // 1F Perimeter Solid Walls (0.38m thick with overlapping corners & exact doorway cutout!)
    const pierW = Math.max(0.2, hw - doorW * 0.5);
    h.colliders.push(
      // Back wall (-Z)
      { cx: 0, cz: -(hd - WALL_T * 0.5), hx: hw + 0.08, hz: WALL_T * 0.5, minY: floor1Y - 0.25, maxY: floor2Y + 0.12, isWall: true },
      // Left wall (-X)
      { cx: -(hw - WALL_T * 0.5), cz: 0, hx: WALL_T * 0.5, hz: hd + 0.08, minY: floor1Y - 0.25, maxY: floor2Y + 0.12, isWall: true },
      // Right wall (+X)
      { cx: +(hw - WALL_T * 0.5), cz: 0, hx: WALL_T * 0.5, hz: hd + 0.08, minY: floor1Y - 0.25, maxY: floor2Y + 0.12, isWall: true },
      // Front-left wall pier
      { cx: -(doorW * 0.5 + pierW * 0.5), cz: +(hd - WALL_T * 0.5), hx: pierW * 0.5 + 0.06, hz: WALL_T * 0.5, minY: floor1Y - 0.25, maxY: floor2Y + 0.12, isWall: true, isFront: true },
      // Front-right wall pier
      { cx: +(doorW * 0.5 + pierW * 0.5), cz: +(hd - WALL_T * 0.5), hx: pierW * 0.5 + 0.06, hz: WALL_T * 0.5, minY: floor1Y - 0.25, maxY: floor2Y + 0.12, isWall: true, isFront: true },
      // Front doorway lintel header above open door
      { cx: 0, cz: +(hd - WALL_T * 0.5), hx: doorW * 0.5 + 0.06, hz: WALL_T * 0.5, minY: floor1Y + doorH, maxY: floor2Y + 0.12, isWall: true, isFront: true },
      // Dynamic closed-door solid collider (disabled when door.openT >= 0.55)
      { cx: 0, cz: +(hd - WALL_T * 0.5), hx: doorW * 0.5 + 0.06, hz: WALL_T * 0.5, minY: floor1Y - 0.12, maxY: floor1Y + doorH + 0.06, doorRef: h.door, isWall: true, isFront: true }
    );

    // 2F Perimeter Solid Walls (all 4 sides solid at 2F jetty footprint so players can't clip/fall out 2F)
    const hw2 = hw + 0.18;
    const hd2 = hd + 0.18;
    h.colliders.push(
      { cx: 0, cz: -(hd2 - WALL_T * 0.5), hx: hw2 + 0.08, hz: WALL_T * 0.5, minY: floor2Y - 0.12, maxY: floor2Y + FLOOR_H + 0.12, isWall: true },
      { cx: 0, cz: +(hd2 - WALL_T * 0.5), hx: hw2 + 0.08, hz: WALL_T * 0.5, minY: floor2Y - 0.12, maxY: floor2Y + FLOOR_H + 0.12, isWall: true, isFront: true },
      { cx: -(hw2 - WALL_T * 0.5), cz: 0, hx: WALL_T * 0.5, hz: hd2 + 0.08, minY: floor2Y - 0.12, maxY: floor2Y + FLOOR_H + 0.12, isWall: true },
      { cx: +(hw2 - WALL_T * 0.5), cz: 0, hx: WALL_T * 0.5, hz: hd2 + 0.08, minY: floor2Y - 0.12, maxY: floor2Y + FLOOR_H + 0.12, isWall: true }
    );

    // 2F Stairwell safety railings + 1F under-stair cupboard wall (clears climbing feet smoothly!)
    const underLen = Math.max(0.85, (stairZBot - stairZTop) * 0.36);
    h.colliders.push(
      // 1F under-stair enclosure tucked cleanly beneath the topmost 36% of stairs (climbing feet >= +1.68m clear maxY +1.25m!)
      { cx: stairCenterX, cz: stairZTop + underLen * 0.5, hx: stairW * 0.5 - 0.04, hz: underLen * 0.5, minY: floor1Y, maxY: floor1Y + 1.25 },
      // 1F thin stringer railing separating stair inner side from room (upper 75% of run)
      { cx: stairInnerX - stairSide * 0.03, cz: stairZTop + (stairZBot - stairZTop) * 0.40, hx: 0.07, hz: (stairZBot - stairZTop) * 0.40, minY: floor1Y, maxY: floor2Y - 0.15 },
      // 2F stairwell inner balustrade railing
      { cx: stairInnerX - stairSide * 0.06, cz: (wellMinZ + wellMaxZ) * 0.5, hx: 0.09, hz: (wellMaxZ - wellMinZ) * 0.5, minY: floor2Y, maxY: floor2Y + 1.05 },
      // 2F stairwell front balustrade railing
      { cx: stairCenterX, cz: wellMaxZ + 0.06, hx: stairW * 0.5 + 0.08, hz: 0.09, minY: floor2Y, maxY: floor2Y + 1.05 }
    );

    // 3F & Roof Solid Envelope (blocks flying INTO 3F/roof while allowing flying OVER roofPeakY!)
    h.colliders.push({
      cx: 0,
      cz: 0,
      hx: Math.max(hw2, topW * 0.5) + 0.25,
      hz: Math.max(hd2, topD * 0.5) + 0.25,
      minY: floor2Y + FLOOR_H - 0.04,
      maxY: roofPeakY + 0.35,
      isRoof: true,
    });

    /* ------------------------------------------------------------------------
     * 6C. EXTERIOR CLOSED SHELL (HOLLOW 1F DOORWAY + 2F + 3F + ROOF + DETAILS)
     *     Merged into ~6 meshes per building so exterior DC stays ultra-low!
     * ------------------------------------------------------------------------ */
    const extPlaster = createGeoBuilder(T, track);
    const extRoof = createGeoBuilder(T, track);
    const extWin = createGeoBuilder(T, track);
    const extWood = createColorGeoBuilder(T, track);
    const extStone = createColorGeoBuilder(T, track);
    const extVC = createColorGeoBuilder(T, track);
    const extAwn = hasAwning ? createGeoBuilder(T, track) : null;
    const roofMat = roofKind === 0 ? portM.roofTeal : portM.roofTerra;
    const awnMat = role === 'inn' ? portM.awnGold : (roofKind === 0 ? portM.awnSea : portM.awnWarm);

    // Helper: add exterior timber corbel into extWood
    function addExtCorbel(parentM, cx, cy, cz, ryC = 0, sc = 1) {
      const cm = localM(parentM, cx, cy, cz, 0, ryC, 0, sc, sc, sc);
      extWood.addBox(0.18, 0.64, 0.12, localM(cm, 0, -0.28, 0.05), 0x583825, 2.0);
      extWood.addBox(0.20, 0.18, 0.80, localM(cm, 0, 0.02, 0.40), 0x583825, 2.0);
      extWood.addBox(0.17, 0.15, 0.52, localM(cm, 0, -0.13, 0.28), 0x583825, 2.0);
      extWood.addBox(0.15, 0.60, 0.15, localM(cm, 0, -0.32, 0.28, 0.82, 0, 0), 0x583825, 2.0);
      extWood.addBox(0.16, 0.18, 0.16, localM(cm, 0, -0.09, 0.72), 0x583825, 2.0);
    }

    // Helper: exterior wall lantern merged into building exterior (hides cleanly on cutaway!)
    function addExtLantern(parentM, lxW, lyW, lzW, ryL = 0, sc = 1) {
      const lm = localM(parentM, lxW, lyW, lzW, 0, ryL, 0, sc, sc, sc);
      if (addWallLanternGeo) {
        extVC.addGeo(addWallLanternGeo, lm, 0x2f3542);
      }
      extVC.addGeo(tmpOct, localM(lm, 0, -0.15, 0.44, 0, 0, 0, 0.24, 0.30, 0.24), 0xffe494);
    }

    // Helper: exterior detailed window + shutters + flower box merged into building exterior
    const flCols = [0xff6f9f, 0xffe55c, 0x63c8ff];
    function addExtWindow(wx, wy, wz, faceRy, winW, winH, withShutters, withFlowerBox, seed) {
      const wm = localM(bm, wx, wy, wz, 0, faceRy, 0);
      extWin.addBox(winW, winH, 0.08, localM(wm, 0, 0, 0.05), 0);
      const fw = 0.14;
      extWood.addBox(winW + 0.36, fw * 1.1, 0.24, localM(wm, 0, winH * 0.5 + fw * 0.52, 0.10), 0x583825, 2.5);
      extStone.addBox(winW + 0.44, 0.11, 0.28, localM(wm, 0, winH * 0.5 + fw * 1.25, 0.12), 0xede6d8, 2.2);
      extWood.addBox(winW + 0.44, fw * 1.2, 0.30, localM(wm, 0, -(winH * 0.5 + fw * 0.55), 0.12), 0x583825, 2.5);
      extWood.addBox(fw, winH + 0.06, 0.19, localM(wm, -(winW * 0.5 + fw * 0.5), 0, 0.08), 0x583825, 2.5);
      extWood.addBox(fw, winH + 0.06, 0.19, localM(wm, winW * 0.5 + fw * 0.5, 0, 0.08), 0x583825, 2.5);
      if (withShutters) {
        const shW = winW * 0.46;
        for (const s of [-1, 1]) {
          extVC.addBox(shW, winH + 0.04, 0.07, localM(wm, s * (winW * 0.5 + fw + shW * 0.45), 0, 0.12, 0, -s * 0.26, 0), 0x3a7a88);
        }
      }
      if (withFlowerBox) {
        const boxY = -(winH * 0.5 + 0.30);
        const boxW = winW + 0.36;
        extWood.addFrustum(boxW * 0.88, 0.28, boxW, 0.38, 0.28, localM(wm, 0, boxY - 0.14, 0.25), 0xc89566, 1.8);
        extWood.addBox(boxW + 0.06, 0.07, 0.42, localM(wm, 0, boxY + 0.13, 0.25), 0x583825, 2.0);
        for (let k = -1; k <= 1; k++) {
          extVC.addGeo(tmpIco, localM(wm, k * winW * 0.30, boxY + 0.22, 0.28, 0, 0, 0, 0.38, 0.30, 0.36), 0x46a356);
          extVC.addGeo(tmpIco, localM(wm, k * winW * 0.28, boxY + 0.36, 0.33, 0, 0, 0, 0.25, 0.22, 0.25), flCols[(seed + k + 9) % 3]);
        }
      }
    }

    function addExtBalcony(bx, by, bz, balW, balD, seed) {
      const m = localM(bm, bx, by, bz);
      extWood.addBox(balW, 0.18, balD, localM(m, 0, 0, balD * 0.5), 0x583825, 2.2);
      const nCorb = Math.max(3, Math.round(balW / 1.35));
      for (let i = 0; i < nCorb; i++) {
        addExtCorbel(m, (i / (nCorb - 1) - 0.5) * (balW - 0.42), -0.08, 0, 0, 0.95);
      }
      const railH = 0.92;
      const nPost = Math.max(4, Math.round(balW / 0.72));
      for (let i = 0; i < nPost; i++) {
        const px = (i / (nPost - 1) - 0.5) * (balW - 0.18);
        const isCorner = i === 0 || i === nPost - 1;
        extWood.addBox(isCorner ? 0.15 : 0.08, railH, isCorner ? 0.15 : 0.08, localM(m, px, railH * 0.5 + 0.06, balD - 0.08), 0x583825, 2.0);
        if (isCorner) extVC.addGeo(tmpOct, localM(m, px, railH + 0.18, balD - 0.08, 0, 0, 0, 0.18, 0.18, 0.18), 0xf2ca6c);
      }
      for (const s of [-1, 1]) {
        const sx = s * (balW * 0.5 - 0.09);
        extWood.addBox(0.13, 0.10, balD, localM(m, sx, railH + 0.08, balD * 0.5), 0x583825, 2.0);
        extWood.addBox(0.09, 0.08, balD, localM(m, sx, railH * 0.42, balD * 0.5), 0x583825, 2.0);
      }
      extWood.addBox(balW + 0.12, 0.11, 0.14, localM(m, 0, railH + 0.08, balD - 0.08), 0x583825, 2.0);
      extWood.addBox(balW, 0.08, 0.09, localM(m, 0, railH * 0.42, balD - 0.08), 0x583825, 2.0);
      for (const s of [-1, 1]) {
        const px = s * (balW * 0.28);
        extWood.addFrustum(0.86, 0.24, 0.96, 0.30, 0.22, localM(m, px, railH - 0.04, balD + 0.10), 0xc89566, 1.6);
        extVC.addGeo(tmpIco, localM(m, px, railH + 0.22, balD + 0.10, 0, 0, 0, 0.55, 0.30, 0.34), 0x46a356);
        extVC.addGeo(tmpIco, localM(m, px, railH + 0.35, balD + 0.13, 0, 0, 0, 0.30, 0.24, 0.26), flCols[(seed + (s > 0 ? 1 : 0)) % 3]);
      }
    }

    function addExtDormer(dx, dy, dz, dw, dh, dd, faceRy = 0, seed = 0) {
      const dm = localM(bm, dx, dy, dz, 0, faceRy, 0);
      const bodyD = dd + 0.65;
      const bodyZ = -0.32;
      const frontZ = bodyZ + bodyD * 0.5;
      const gH = dh * 0.72;
      extPlaster.addBox(dw, dh, bodyD, localM(dm, 0, dh * 0.5, bodyZ), 3.0);
      extPlaster.addGableWall(bodyD - 0.06, dw - 0.06, gH, localM(dm, 0, dh, bodyZ, 0, Math.PI * 0.5, 0), 2.6);
      extRoof.addGabledRoof(bodyD + 0.58, dw, gH, 0.36, 0.38, localM(dm, 0, dh, bodyZ - 0.10, 0, Math.PI * 0.5, 0), 2.0, 0.13);
      extVC.addGeo(tmpFinial, localM(dm, 0, dh + gH + 0.02, frontZ + 0.20, 0, 0, 0, 0.42, 0.48, 0.42), 0xf2ca6c);
      const winW = dw * 0.56, winH = dh * 0.62, winY = dh * 0.54;
      extWin.addBox(winW, winH, 0.08, localM(dm, 0, winY, frontZ + 0.04), 0);
      extWood.addBox(winW + 0.24, 0.11, 0.18, localM(dm, 0, winY + winH * 0.5 + 0.05, frontZ + 0.08), 0x583825, 2.0);
      extWood.addBox(winW + 0.30, 0.13, 0.24, localM(dm, 0, winY - winH * 0.5 - 0.06, frontZ + 0.10), 0x583825, 2.0);
      for (const s of [-1, 1]) {
        extVC.addBox(winW * 0.34, winH, 0.06, localM(dm, s * (winW * 0.5 + 0.10 + winW * 0.16), winY, frontZ + 0.11, 0, -s * 0.28, 0), 0x3a7a88);
      }
      extVC.addGeo(tmpIco, localM(dm, 0, winY - winH * 0.5 - 0.08, frontZ + 0.20, 0, 0, 0, 0.34, 0.24, 0.26), flCols[seed % 3]);
    }

    function addExtChimney(cx, cy, cz, cw, cd, ch, useBrick = true) {
      const cm = localM(bm, cx, cy, cz);
      const cCol = useBrick ? 0xb4553e : 0xe4dccb;
      extStone.addFrustum(cw, cd, cw * 0.80, cd * 0.80, ch, cm, cCol, 2.2);
      const topW = cw * 0.80, topD = cd * 0.80;
      extStone.addBox(topW + 0.36, 0.20, topD + 0.36, localM(cm, 0, ch + 0.18, 0), 0xe6dfd0, 2.2);
      extVC.addBox(topW + 0.16, 0.12, topD + 0.16, localM(cm, 0, ch + 0.34, 0), 0x454958);
      extStone.addGeo(tmpCyl8, localM(cm, 0, ch + 0.62, 0, 0, 0, 0, 0.34, 0.44, 0.34), 0xb85942);
      extVC.addBox(topW + 0.24, 0.08, topD + 0.22, localM(cm, 0, ch + 0.94, 0), 0x3a3e4c);
    }

    // Corner raised carved stone quoins on 1F
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (let qk = 0; qk < 6; qk++) {
          const longX = qk % 2 === 0;
          const qW = longX ? 0.68 : 0.42;
          const qD = longX ? 0.42 : 0.68;
          const qY = 0.25 + qk * 0.51;
          extStone.addBox(qW, 0.44, qD, localM(bm, sx * (hw - qW * 0.5 + 0.09), qY, sz * (hd - qD * 0.5 + 0.09)), 0xf2ece0, 2.2);
        }
      }
    }

    // 1F HOLLOW EXTERIOR SHELL (4 walls of thickness WALL_T with REAL OPEN DOORWAY!)
    // Back wall (-Z)
    extPlaster.addBox(w, FLOOR_H, WALL_T, localM(bm, 0, FLOOR_H * 0.5, -(hd - WALL_T * 0.5)), [3.3, FLOOR_H]);
    // Left & Right walls (-X / +X)
    extPlaster.addBox(WALL_T, FLOOR_H, d - WALL_T * 2, localM(bm, -(hw - WALL_T * 0.5), FLOOR_H * 0.5, 0), [3.3, FLOOR_H]);
    extPlaster.addBox(WALL_T, FLOOR_H, d - WALL_T * 2, localM(bm, +(hw - WALL_T * 0.5), FLOOR_H * 0.5, 0), [3.3, FLOOR_H]);
    // Front wall LEFT & RIGHT piers + doorway lintel header (leaving real open door!)
    extPlaster.addBox(pierW, FLOOR_H, WALL_T, localM(bm, -(doorW * 0.5 + pierW * 0.5), FLOOR_H * 0.5, +(hd - WALL_T * 0.5)), [3.3, FLOOR_H]);
    extPlaster.addBox(pierW, FLOOR_H, WALL_T, localM(bm, +(doorW * 0.5 + pierW * 0.5), FLOOR_H * 0.5, +(hd - WALL_T * 0.5)), [3.3, FLOOR_H]);
    const headerH = Math.max(0.25, FLOOR_H - doorH);
    extPlaster.addBox(doorW + 0.04, headerH, WALL_T, localM(bm, 0, doorH + headerH * 0.5, +(hd - WALL_T * 0.5)), [3.3, headerH]);
    // Doorway dark oak inner jamb reveal liner (clean 3D framed recess!)
    extWood.addBox(0.10, doorH, WALL_T + 0.06, localM(bm, -doorW * 0.5 + 0.03, doorH * 0.5, hd - WALL_T * 0.5), 0x4b2c1a, 2.0);
    extWood.addBox(0.10, doorH, WALL_T + 0.06, localM(bm, +doorW * 0.5 - 0.03, doorH * 0.5, hd - WALL_T * 0.5), 0x4b2c1a, 2.0);
    extWood.addBox(doorW + 0.06, 0.10, WALL_T + 0.06, localM(bm, 0, doorH - 0.02, hd - WALL_T * 0.5), 0x4b2c1a, 2.0);
    // 1F ceiling slab (part of extClosed so peeking in through open door shows warm timber ceiling!)
    extWood.addBox(w - 0.1, 0.16, d - 0.1, localM(bm, 0, FLOOR_H - 0.04, 0), 0x6b4528, 2.2);

    // Stories loop (2F & 3F exterior shells + all exterior trim, beams, corbels, windows & balconies)
    for (let f = 0; f < floors; f++) {
      const fw = f === 0 ? w : (f === 1 ? w + 0.36 : w - 0.22);
      const fd = f === 0 ? d : (f === 1 ? d + 0.36 : d - 0.22);
      const fy = f * FLOOR_H;

      // Upper stories solid outer stucco box
      if (f >= 1) {
        extPlaster.addBox(fw, FLOOR_H, fd, localM(bm, 0, fy + FLOOR_H * 0.5, 0), [3.3, FLOOR_H]);
      }
      // Horizontal projecting floor stringcourse timber beam
      extWood.addBox(fw + 0.42, 0.28, fd + 0.42, localM(bm, 0, fy + FLOOR_H - 0.02, 0), 0x583825, 2.4);

      if (f === 1) {
        const nCF = Math.max(4, Math.floor(fw / 2.0));
        for (let k = 0; k < nCF; k++) {
          const cx = (k / (nCF - 1) - 0.5) * (fw - 1.1);
          addExtCorbel(bm, cx, fy - 0.08,  (hd - 0.06), 0, 0.76);
          addExtCorbel(bm, cx, fy - 0.08, -(hd - 0.06), Math.PI, 0.76);
        }
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            extWood.addBox(0.28, FLOOR_H + 0.06, 0.28, localM(bm, sx * (fw * 0.5), fy + FLOOR_H * 0.5, sz * (fd * 0.5)), 0x583825, 2.2);
          }
        }
      }

      // Vertical timber studs & diagonal knee-braces
      const nBays = Math.max(2, Math.round(fw / 3.1));
      for (const sz of [-1, 1]) {
        const faceZ = sz * (fd * 0.5 + 0.03);
        for (let bIdx = 1; bIdx < nBays; bIdx++) {
          const bx = (bIdx / nBays - 0.5) * fw;
          if (f === 0 && sz > 0 && Math.abs(bx) < doorW * 0.5 + 0.55) continue;
          extWood.addBox(0.20, FLOOR_H, 0.14, localM(bm, bx, fy + FLOOR_H * 0.5, faceZ), 0x583825, 2.2);
        }
        if (f >= 1) {
          for (const sx of [-1, 1]) {
            extWood.addBox(0.16, 1.35, 0.14, localM(bm, sx * (fw * 0.5 - 0.52), fy + FLOOR_H - 0.62, faceZ, 0, 0, sx * 0.72), 0x583825, 2.2);
          }
        }
      }
      for (const sx of [-1, 1]) {
        extWood.addBox(0.14, FLOOR_H, 0.20, localM(bm, sx * (fw * 0.5 + 0.03), fy + FLOOR_H * 0.5, 0), 0x583825, 2.2);
      }

      // Exterior windows on ALL 4 facades
      const nFrontW = fw >= 10.5 ? 4 : (fw >= 8.5 ? 3 : 2);
      for (let k = 0; k < nFrontW; k++) {
        const wx = (k - (nFrontW - 1) * 0.5) * (fw / nFrontW);
        if (f === 0 && Math.abs(wx) < doorW * 0.5 + 0.62) continue;
        addExtWindow(wx, fy + FLOOR_H * 0.54, fd * 0.5, 0, 1.02, 1.38, f >= 1 || role !== 'smith', true, idx * 17 + f * 7 + k);
      }
      const nBackW = Math.max(2, nFrontW - 1);
      for (let k = 0; k < nBackW; k++) {
        const wx = (k - (nBackW - 1) * 0.5) * (fw / nBackW);
        addExtWindow(wx, fy + FLOOR_H * 0.54, -fd * 0.5, Math.PI, 0.96, 1.32, true, f === 1, idx * 23 + f * 5 + k);
      }
      const nSideW = fd >= 8 ? 2 : 1;
      for (const sx of [-1, 1]) {
        for (let k = 0; k < nSideW; k++) {
          const wz = nSideW === 1 ? 0 : (k === 0 ? -fd * 0.24 : fd * 0.24);
          addExtWindow(sx * (fw * 0.5), fy + FLOOR_H * 0.54, wz, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0.94, 1.30, true, f === 1, idx * 31 + k + (sx > 0 ? 1 : 0));
        }
      }

      // Upper Balconies
      if (f === 1 && (role === 'guild' || role === 'inn' || role === 'boutique' || idx % 2 === 1)) {
        const balW = Math.min(fw * 0.52, role === 'guild' ? 5.4 : 4.0);
        addExtBalcony(0, fy + 0.02, fd * 0.5 + 0.04, balW, 1.28, idx * 11 + f);
        if (role === 'guild' || role === 'inn') {
          for (const s of [-1, 1]) addExtLantern(bm, s * (balW * 0.36), fy + 2.05, fd * 0.5 + 0.04, 0, 0.92);
        }
      }
      if (f === 2) {
        addExtBalcony(0, fy + 0.02, fd * 0.5 + 0.04, fw * 0.44, 1.18, idx * 13 + f);
      }
    }

    // Sculpted Arched Stone Doorway Surround, Awning, Hanging Shop Sign & Flanking Lanterns
    const springY = doorH - 0.14;
    for (const s of [-1, 1]) {
      const px = s * (doorW * 0.5 + 0.18);
      extStone.addBox(0.42, 0.28, 0.38, localM(bm, px, 0.14, hd + 0.15), 0xf0e9da, 2.2);
      extStone.addBox(0.32, springY - 0.16, 0.30, localM(bm, px, 0.22 + (springY - 0.16) * 0.5, hd + 0.14), 0xede5d4, 2.2);
      extStone.addBox(0.44, 0.18, 0.38, localM(bm, px, springY + 0.04, hd + 0.16), 0xf2ece0, 2.2);
    }
    const vCount = 7;
    const vRadX = doorW * 0.5 + 0.16;
    const vRadY = 0.46;
    for (let k = 0; k < vCount; k++) {
      const a = ((k + 0.5) / vCount) * Math.PI;
      const isKey = k === 3;
      extStone.addBox(
        isKey ? 0.42 : 0.36, isKey ? 0.44 : 0.30, isKey ? 0.40 : 0.32,
        localM(bm, Math.cos(a) * vRadX, springY + Math.sin(a) * vRadY, hd + 0.16, 0, 0, a - Math.PI * 0.5),
        0xf0e8d8, 2.2
      );
      if (isKey) extVC.addBox(0.22, 0.22, 0.44, localM(bm, 0, springY + vRadY + 0.02, hd + 0.18, 0, 0, Math.PI * 0.25), 0xf2ca6c);
    }
    const lintelY = springY + vRadY + 0.18;
    extStone.addBox(doorW + 0.96, 0.18, 0.40, localM(bm, 0, lintelY, hd + 0.18), 0xf0e8d8, 2.2);

    if (!hasAwning && !hasTiledPorch) {
      const pedW = (doorW + 0.96) * 0.54;
      for (const s of [-1, 1]) {
        extStone.addBox(pedW, 0.14, 0.36, localM(bm, s * (pedW * 0.44), lintelY + 0.24, hd + 0.18, 0, 0, -s * 0.32), 0xf0e8d8, 2.2);
      }
      extVC.addGeo(tmpOct, localM(bm, 0, lintelY + 0.50, hd + 0.22, 0, 0, 0, 0.32, 0.32, 0.32), 0xf2ca6c);
    } else if (hasTiledPorch) {
      for (const s of [-1, 1]) addExtCorbel(bm, s * (doorW * 0.5 + 0.22), lintelY - 0.02, hd + 0.06, 0, 0.85);
      extRoof.addGabledRoof(1.15, doorW + 0.90, 0.72, 0.22, 0.28, localM(bm, 0, lintelY + 0.08, hd + 0.56, 0, Math.PI * 0.5, 0), 1.8, 0.11);
      extVC.addGeo(tmpFinial, localM(bm, 0, lintelY + 0.82, hd + 1.18, 0, 0, 0, 0.34, 0.38, 0.34), 0xf2ca6c);
    }
    if (extAwn) {
      const awW = role === 'inn' ? 4.4 : (role === 'boutique' ? 4.0 : 3.3);
      const awY = Math.min(FLOOR_H - 0.32, lintelY + 0.08);
      extAwn.addAwning(awW, 1.58, 0.54, localM(bm, 0, awY, hd + 0.14));
      for (const s of [-1, 1]) extVC.addBox(0.06, 0.06, 1.48, localM(bm, s * (awW * 0.46), awY - 0.32, hd + 0.78, 0.30, 0, 0), 0x3b404e);
    }
    if (role === 'guild' || role === 'inn' || role === 'smith' || role === 'boutique') {
      const sgX = doorW * 0.5 + 1.15;
      const sgY = doorH + 0.34;
      extVC.addBox(0.08, 0.08, 1.35, localM(bm, sgX, sgY, hd + 0.68), 0x383d4a);
      extWood.addBox(0.10, 0.68, 0.92, localM(bm, sgX, sgY - 0.48, hd + 0.82), 0xa8764a, 1.4);
      extVC.addBox(0.13, 0.24, 0.24, localM(bm, sgX, sgY - 0.48, hd + 0.82, Math.PI * 0.25, 0, 0), 0xf2ca6c);
    }
    for (const s of [-1, 1]) {
      addExtLantern(bm, s * (doorW * 0.5 + 0.58), doorH * 0.82, hd + 0.02, 0, role === 'guild' ? 1.10 : 0.96);
    }

    // Steep Curved-Eave Gabled Roof, Gable Ends, Corbels, Ridge Finials, Dormers & Chimneys
    const topYLocal = floors * FLOOR_H;
    const overX = 0.88;
    const overZ = 0.95;
    const roofM = localM(bm, 0, topYLocal, 0);
    extRoof.addGabledRoof(topW, topD, roofH, overX, overZ, roofM, 2.35, 0.22);
    extPlaster.addGableWall(topW, topD, roofH, roofM, 3.0);
    extWood.addBox(topW + overX * 2 + 0.22, 0.28, 0.28, localM(roofM, 0, roofH + 0.04, 0), 0x583825, 2.2);
    for (const sx of [-1, 1]) {
      const gx = sx * (topW * 0.5 + 0.04);
      extWood.addBox(0.16, roofH * 0.9, 0.22, localM(roofM, gx, roofH * 0.44, 0), 0x583825, 2.2);
      extWood.addBox(0.16, 0.20, topD * 0.62, localM(roofM, gx, roofH * 0.42, 0), 0x583825, 2.2);
      extVC.addGeo(tmpFinial, localM(roofM, sx * (topW * 0.5 + overX * 0.85), roofH + 0.14, 0, 0, 0, 0, 0.84, 0.98, 0.84), 0xf2ca6c);
    }
    const nEaveC = Math.max(4, Math.floor((topW + 0.4) / 2.2));
    for (let r = 0; r < nEaveC; r++) {
      const rx = (r / (nEaveC - 1) - 0.5) * (topW - 0.9);
      addExtCorbel(roofM, rx, -0.18,  topD * 0.5 - 0.05, 0, 0.96);
      addExtCorbel(roofM, rx, -0.18, -(topD * 0.5 - 0.05), Math.PI, 0.96);
    }

    // Dormers, Chimneys & Hero Roof Accents
    if (role === 'guild') {
      addExtDormer(-topW * 0.30, topYLocal + 0.42,  topD * 0.26, 2.05, 1.55, 2.0, 0, idx * 11 + 1);
      addExtDormer( topW * 0.30, topYLocal + 0.42,  topD * 0.26, 2.05, 1.55, 2.0, 0, idx * 11 + 2);
      addExtDormer(-topW * 0.24, topYLocal + 0.42, -topD * 0.26, 1.85, 1.45, 1.85, Math.PI, idx * 11 + 3);
      addExtDormer( topW * 0.24, topYLocal + 0.42, -topD * 0.26, 1.85, 1.45, 1.85, Math.PI, idx * 11 + 4);
      addExtChimney(-topW * 0.36, topYLocal + 0.4, -topD * 0.20, 1.38, 1.38, roofH + 1.15, true);
      // Central Clock-Gable Pediment + Belfry Spirelet
      const clkY = topYLocal + 0.5;
      const clkZ = topD * 0.5 + 0.08;
      extPlaster.addBox(3.4, 2.35, 1.4, localM(bm, 0, clkY + 0.9, clkZ - 0.55), 3.0);
      extPlaster.addGableWall(1.36, 3.36, 2.1, localM(bm, 0, clkY + 2.05, clkZ - 0.55, 0, Math.PI * 0.5, 0), 2.8);
      extRoof.addGabledRoof(2.2, 3.6, 2.15, 0.38, 0.42, localM(bm, 0, clkY + 2.05, clkZ - 0.45, 0, Math.PI * 0.5, 0), 2.1, 0.16);
      extVC.addGeo(tmpFinial, localM(bm, 0, clkY + 4.25, clkZ + 0.95, 0, 0, 0, 0.65, 0.75, 0.65), 0xf2ca6c);
      extVC.addGeo(tmpCyl10, localM(bm, 0, clkY + 1.35, clkZ + 0.2, Math.PI * 0.5, 0, 0, 2.12, 0.24, 2.12), 0xf2ca6c);
      extWin.addGeo(tmpCyl10, localM(bm, 0, clkY + 1.35, clkZ + 0.22, Math.PI * 0.5, 0, 0, 1.72, 0.28, 1.72));
      extVC.addBox(0.10, 0.68, 0.10, localM(bm, 0, clkY + 1.58, clkZ + 0.38), 0xf2ca6c);
      extVC.addBox(0.54, 0.09, 0.10, localM(bm, 0.22, clkY + 1.35, clkZ + 0.38), 0xf2ca6c);
      const spY = topYLocal + roofH - 0.25;
      extStone.addGeo(tmpCyl8, localM(bm, 0, spY + 0.45, 0, 0, 0, 0, 2.2, 1.1, 2.2), 0xeae2d2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        extVC.addBox(0.14, 1.45, 0.14, localM(bm, Math.cos(a) * 0.85, spY + 1.65, Math.sin(a) * 0.85), 0xf2ca6c);
      }
      extVC.addGeo(tmpCone8, localM(bm, 0, spY + 1.68, 0, 0, 0, 0, 0.84, 0.62, 0.84), 0xf2ca6c);
      extRoof.addGeo(tmpSpireRoof, localM(bm, 0, spY + 2.45, 0), [2.5, 1.6]);
      extVC.addGeo(tmpFinial, localM(bm, 0, spY + 5.15, 0, 0, 0, 0, 1.35, 1.55, 1.35), 0xf2ca6c);
      if (addWavingBanner) {
        _wPos.set(-topW * 0.34, FLOOR_H * 2.55, topD * 0.5 + 0.68).applyMatrix4(bm);
        addWavingBanner(h.extClosedGroup, _wPos.x, _wPos.y, _wPos.z, rotY, 1.45, 3.85, portM.bannerBlue, 0.4, false);
      }
    } else if (role === 'inn') {
      addExtDormer(-topW * 0.28, topYLocal + 0.38,  topD * 0.24, 1.85, 1.45, 1.85, 0, idx * 11 + 1);
      addExtDormer( topW * 0.28, topYLocal + 0.38,  topD * 0.24, 1.85, 1.45, 1.85, 0, idx * 11 + 2);
      addExtDormer(0,            topYLocal + 0.38, -topD * 0.24, 1.85, 1.42, 1.85, Math.PI, idx * 11 + 3);
      addExtChimney(topW * 0.34, topYLocal + 0.4, -topD * 0.22, 1.36, 1.36, roofH + 1.05, true);
      const gY = topYLocal + 0.65, gZ = topD * 0.5 + 0.12;
      extWood.addBox(2.45, 0.22, 0.24, localM(bm, 0, gY + 1.8, gZ + 0.35), 0x583825, 2.0);
      for (const s of [-1, 1]) extWood.addBox(0.20, 1.95, 0.22, localM(bm, s * 1.02, gY + 0.9, gZ + 0.35), 0x583825, 2.0);
      extRoof.addGabledRoof(1.5, 2.55, 1.45, 0.32, 0.32, localM(bm, 0, gY + 1.85, gZ + 0.12, 0, Math.PI * 0.5, 0), 2.0, 0.14);
      extVC.addGeo(tmpCone8, localM(bm, 0, gY + 1.28, gZ + 0.35, 0, 0, 0, 0.84, 0.58, 0.84), 0xf2ca6c);
      extVC.addGeo(tmpFinial, localM(bm, 0, gY + 3.32, gZ + 0.55, 0, 0, 0, 0.95, 1.1, 0.95), 0xf2ca6c);
      if (addWavingBanner) {
        _wPos.set(topW * 0.34, FLOOR_H * 1.92, topD * 0.5 + 0.68).applyMatrix4(bm);
        addWavingBanner(h.extClosedGroup, _wPos.x, _wPos.y, _wPos.z, rotY, 1.35, 3.4, portM.bannerGold, 2.2, false);
      }
    } else if (role === 'smith') {
      addExtDormer(0.4, topYLocal + 0.38,  topD * 0.24, 1.85, 1.42, 1.85, 0, idx * 11 + 1);
      addExtDormer(0.4, topYLocal + 0.38, -topD * 0.24, 1.75, 1.36, 1.75, Math.PI, idx * 11 + 2);
      addExtChimney(-topW * 0.48, -plinthH, -topD * 0.14, 2.1, 1.85, plinthH + topYLocal + roofH + 1.35, false);
    } else {
      addExtDormer(0, topYLocal + 0.38, topD * 0.23, 1.78, 1.38, 1.78, 0, idx * 11 + 1);
      if (floors >= 3 || role === 'boutique' || role === 'villa') {
        addExtDormer(0, topYLocal + 0.38, -topD * 0.23, 1.68, 1.34, 1.68, Math.PI, idx * 11 + 2);
      }
      addExtChimney((idx % 2 === 0 ? -1 : 1) * topW * 0.32, topYLocal + 0.35, -topD * 0.20, 1.16, 1.16, roofH + 0.92, idx % 2 === 1);
    }

    // Add exterior weathervane pointer record (attached to closed shell visibility via houseIdx!)
    if (weathervaneItems && (role === 'guild' || role === 'inn' || role === 'smith' || role === 'boutique' || role === 'mariner' || role === 'navigator')) {
      const wvx = role === 'guild' ? topW * 0.44 : (role === 'inn' ? -topW * 0.40 : (role === 'boutique' ? 0 : (idx % 2 === 0 ? 1 : -1) * topW * 0.32));
      extVC.addGeo(tmpCyl8, localM(roofM, wvx, roofH + 0.72, 0, 0, 0, 0, 0.08, 1.36, 0.08), 0x383e4c);
      _wPos.set(wvx, roofH + 1.44, 0).applyMatrix4(roofM);
      weathervaneItems.push({
        x: _wPos.x, y: _wPos.y, z: _wPos.z,
        sc: 0.98, baseRy: idx * 1.15, ph: idx * 0.9,
        sx: 0.98, sy: 0.98, sz: 0.98, ry: idx * 1.15,
        houseIdx: idx,
      });
    }

    // Finalize h.extClosedGroup (~6 meshes per building)
    const extMeshes = [
      [extPlaster, portM.plaster, true, true],
      [extRoof, roofMat, true, true],
      [extWin, portM.window, false, false],
      [extWood, IM.vcWood, true, true],
      [extStone, IM.vcStone, true, true],
      [extVC, IM.vcToon, false, true],
    ];
    if (extAwn) extMeshes.push([extAwn, awnMat, true, true]);
    for (let mi = 0; mi < extMeshes.length; mi++) {
      const [bldr, mat, castS, recvS] = extMeshes[mi];
      if (!bldr || bldr.count === 0) continue;
      const mesh = new T.Mesh(bldr.build(), mat);
      mesh.castShadow = castS;
      mesh.receiveShadow = recvS;
      h.extClosedGroup.add(mesh);
    }

    /* ------------------------------------------------------------------------
     * 6D. SIMS-STYLE CUTAWAY WALL PANELS (1F & 2F: F / B / L / R)
     *     Only visible when the player is INSIDE this specific building!
     * ------------------------------------------------------------------------ */
    function buildCutWall(parent, wallKey, storeyY, wallW, wallD, wallH, cx, cz, hasDoorGap) {
      const grp = new T.Group();
      const wallB = createGeoBuilder(T, track);
      const trimB = createColorGeoBuilder(T, track);
      if (hasDoorGap) {
        wallB.addBox(pierW, wallH, wallD, localM(bm, -(doorW * 0.5 + pierW * 0.5), storeyY + wallH * 0.5, cz), [3.0, wallH]);
        wallB.addBox(pierW, wallH, wallD, localM(bm, +(doorW * 0.5 + pierW * 0.5), storeyY + wallH * 0.5, cz), [3.0, wallH]);
        const hdrH = Math.max(0.22, wallH - doorH);
        wallB.addBox(doorW + 0.04, hdrH, wallD, localM(bm, 0, storeyY + doorH + hdrH * 0.5, cz), [3.0, hdrH]);
        trimB.addBox(0.10, doorH, wallD + 0.05, localM(bm, -doorW * 0.5 + 0.03, storeyY + doorH * 0.5, cz), 0x4b2c1a);
        trimB.addBox(0.10, doorH, wallD + 0.05, localM(bm, +doorW * 0.5 - 0.03, storeyY + doorH * 0.5, cz), 0x4b2c1a);
        trimB.addBox(doorW + 0.06, 0.10, wallD + 0.05, localM(bm, 0, storeyY + doorH - 0.02, cz), 0x4b2c1a);
      } else {
        wallB.addBox(wallW, wallH, wallD, localM(bm, cx, storeyY + wallH * 0.5, cz), [3.0, wallH]);
      }
      // Crisp dark oak cap along top of cutaway wall so cross-section looks polished!
      trimB.addBox(hasDoorGap ? w : wallW + 0.02, 0.08, wallD + 0.02, localM(bm, cx, storeyY + wallH, cz), 0x422616);
      if (wallB.count > 0) {
        const mW = new T.Mesh(wallB.build(), IM.intWall);
        mW.receiveShadow = true;
        grp.add(mW);
      }
      if (trimB.count > 0) {
        const mT = new T.Mesh(trimB.build(), IM.vcToon);
        grp.add(mT);
      }
      parent.add(grp);
      return grp;
    }

    h.cutWalls1F.F = buildCutWall(h.cutaway1FGroup, 'F', 0.04, w, WALL_T, FLOOR_H - 0.08, 0, +(hd - WALL_T * 0.5), true);
    h.cutWalls1F.B = buildCutWall(h.cutaway1FGroup, 'B', 0.04, w, WALL_T, FLOOR_H - 0.08, 0, -(hd - WALL_T * 0.5), false);
    h.cutWalls1F.L = buildCutWall(h.cutaway1FGroup, 'L', 0.04, WALL_T, d - WALL_T * 2, FLOOR_H - 0.08, -(hw - WALL_T * 0.5), 0, false);
    h.cutWalls1F.R = buildCutWall(h.cutaway1FGroup, 'R', 0.04, WALL_T, d - WALL_T * 2, FLOOR_H - 0.08, +(hw - WALL_T * 0.5), 0, false);

    // Low 0.34m Sims-style perimeter baseboard curb that stays visible even when front/side walls cut away
    const curbB = createColorGeoBuilder(T, track);
    curbB.addBox(w, 0.32, WALL_T, localM(bm, 0, 0.20, -(hd - WALL_T * 0.5)), 0x52311d);
    curbB.addBox(WALL_T, 0.32, d - WALL_T * 2, localM(bm, -(hw - WALL_T * 0.5), 0.20, 0), 0x52311d);
    curbB.addBox(WALL_T, 0.32, d - WALL_T * 2, localM(bm, +(hw - WALL_T * 0.5), 0.20, 0), 0x52311d);
    curbB.addBox(pierW, 0.32, WALL_T, localM(bm, -(doorW * 0.5 + pierW * 0.5), 0.20, +(hd - WALL_T * 0.5)), 0x52311d);
    curbB.addBox(pierW, 0.32, WALL_T, localM(bm, +(doorW * 0.5 + pierW * 0.5), 0.20, +(hd - WALL_T * 0.5)), 0x52311d);
    h.cutaway1FGroup.add(new T.Mesh(curbB.build(), IM.vcToon));

    // 2F cutaway walls (shown when player climbs stairs to 2F)
    h.cutWalls2F.F = buildCutWall(h.interior2FGroup, 'F2', FLOOR_H + 0.04, w, WALL_T, FLOOR_H - 0.25, 0, +(hd - WALL_T * 0.5), false);
    h.cutWalls2F.B = buildCutWall(h.interior2FGroup, 'B2', FLOOR_H + 0.04, w, WALL_T, FLOOR_H - 0.25, 0, -(hd - WALL_T * 0.5), false);
    h.cutWalls2F.L = buildCutWall(h.interior2FGroup, 'L2', FLOOR_H + 0.04, WALL_T, d - WALL_T * 2, FLOOR_H - 0.25, -(hw - WALL_T * 0.5), 0, false);
    h.cutWalls2F.R = buildCutWall(h.interior2FGroup, 'R2', FLOOR_H + 0.04, WALL_T, d - WALL_T * 2, FLOOR_H - 0.25, +(hw - WALL_T * 0.5), 0, false);

    /* ------------------------------------------------------------------------
     * 6E. HANDCRAFTED 1F INTERIOR (FLOOR + STAIRCASE + BESPOKE FURNISHINGS)
     * ------------------------------------------------------------------------ */
    const f1Parquet = createGeoBuilder(T, track);
    const f1Wood = createColorGeoBuilder(T, track);
    const f1Stone = createColorGeoBuilder(T, track);
    const f1VC = createColorGeoBuilder(T, track);
    const f1Rug = createColorGeoBuilder(T, track);
    const f1Art = createColorGeoBuilder(T, track);
    const f1Em = createColorGeoBuilder(T, track);

    // 1F Floor slab (stone flags in Harbor Smithy, honey-oak parquet in the other 7 buildings!)
    if (role === 'smith') {
      f1Stone.addBox(inHW * 2 + 0.16, 0.08, inHD * 2 + 0.16, localM(bm, 0, 0.0, 0), 0xc8bfb0, 2.2);
    } else {
      f1Parquet.addBox(inHW * 2 + 0.16, 0.08, inHD * 2 + 0.16, localM(bm, 0, 0.0, 0), 2.2);
    }
    // Threshold sill plate
    f1Wood.addBox(doorW, 0.06, WALL_T + 0.12, localM(bm, 0, 0.02, hd - WALL_T * 0.5), 0x6b4328, 1.5);

    // Build crisp 12-step walkable wooden staircase (1F -> 2F) + under-stair oak storage cabinet + handrails
    {
      const nSteps = 12;
      const runTotal = stairZBot - stairZTop;
      const stepD = runTotal / nSteps;
      const stepH = FLOOR_H / nSteps;
      for (let s = 0; s < nSteps; s++) {
        const sy = 0.04 + (s + 0.5) * stepH;
        const sz = stairZBot - (s + 0.5) * stepD;
        f1Wood.addBox(stairW - 0.06, stepH, stepD + 0.04, localM(bm, stairCenterX, sy, sz), s % 2 === 0 ? 0x9c6b42 : 0x92633c, 1.6);
        f1VC.addBox(stairW, 0.04, stepD + 0.07, localM(bm, stairCenterX, 0.04 + (s + 1) * stepH - 0.015, sz), 0x653f24);
      }
      // Under-stair oak storage cabinet paneling (upper half)
      f1Wood.addBox(stairW - 0.08, 1.52, underLen, localM(bm, stairCenterX, 0.80, stairZTop + underLen * 0.5), 0x5c3822, 1.8);
      // Angled inner wooden handrail + vertical balusters
      const railLen = Math.hypot(runTotal, FLOOR_H);
      const railAng = Math.atan2(FLOOR_H, runTotal);
      f1Wood.addBox(0.08, 0.10, railLen, localM(bm, stairInnerX, FLOOR_H * 0.5 + 0.92, (stairZBot + stairZTop) * 0.5, railAng, 0, 0), 0x4f2f1c, 2.0);
      for (let p = 0; p <= 4; p++) {
        const u = p / 4;
        const pz = lerp(stairZBot, stairZTop, u);
        const py = 0.04 + u * FLOOR_H;
        f1Wood.addBox(0.07, 0.92, 0.07, localM(bm, stairInnerX, py + 0.46, pz), 0x583620, 1.5);
      }
      // Brass newel orb at stair foot
      f1VC.addGeo(tmpSphere, localM(bm, stairInnerX, 1.04, stairZBot, 0, 0, 0, 0.14, 0.14, 0.14), 0xe8c264);
    }

    // Interior wall sconces on back/side walls so every room glows warmly
    addInteriorSconce(f1VC, f1Em, bm, -inHW + 0.06, 2.05, 0.2, Math.PI * 0.5);
    addInteriorSconce(f1VC, f1Em, bm, +inHW - 0.06, 2.05, 0.2, -Math.PI * 0.5);
    addInteriorSconce(f1VC, f1Em, bm, 0, 2.15, -inHD + 0.06, 0);

    // Helper to register an [E] interactive station inside building h
    function addStation(stId, label, type, lxS, lyS, lzS, message, hpDelta = 0, stDelta = 0) {
      const wp = localToWorld(lxS, lyS, lzS);
      h.stations.push({
        id: stId,
        houseId: id,
        houseName: name,
        label,
        type,
        lx: lxS,
        ly: lyS,
        lz: lzS,
        worldX: wp.x,
        worldY: wp.y,
        worldZ: wp.z,
        message,
        hpDelta,
        stDelta,
      });
    }

    // ----- BESPOKE 1F INTERIOR PER BUILDING (ALL 8 BUILDINGS!) -----
    if (role === 'guild') {
      // 1. ADVENTURERS' GUILD HALL (12x9, stairSide = +1 right)
      // Sweeping navy & gold guild hall runner carpet (doorway -> center -> war table)
      addRug(f1Rug, bm, -0.35, 0.04, 0.2, 4.4, 5.8, 0x35588c);
      // Central Oak War-Strategy Table at (0, -1.75) leaving center (0, 0) & aisle 100% open!
      const wtM = addTable(h, f1VC, f1Wood, bm, -0.2, 0.04, -1.85, 0, 2.55, 1.48, 0.86, 0x224b6e, floor1Y);
      // Detailed Starlit Sea Map spread atop war table + miniature wooden ships & brass compass
      f1Art.addBox(2.08, 0.03, 1.12, localM(wtM, 0, 0.92, 0), 0xffffff, 0, [0.52, 0.52, 0.98, 0.98]);
      f1VC.addGeo(tmpCone8, localM(wtM, -0.45, 0.99, 0.12, 0, 0.4, 0, 0.14, 0.14, 0.24), 0xe84b44);
      f1VC.addGeo(tmpCone8, localM(wtM, 0.38, 0.99, -0.18, 0, -0.5, 0, 0.14, 0.14, 0.24), 0x4ca6e8);
      f1VC.addGeo(tmpCyl8, localM(wtM, 0.72, 0.96, 0.28, 0, 0, 0, 0.20, 0.05, 0.20), 0xf0c75e);
      f1Em.addGeo(tmpOct, localM(wtM, -0.78, 1.06, -0.28, 0, 0, 0, 0.14, 0.22, 0.14), 0xffe494);
      addStation('guild_war_map', 'Inspect Guild War Map', 'inspect', -0.2, 0.95, -1.85,
        'Guild War Map: Sea King sightings reported south of Azure Lagoon. Windchime trade lanes remain open!');

      // Grand Guild Reception Counter (left side x = -3.45, z = -1.2) with brass call bell & ledger
      f1Wood.addBox(1.15, 1.08, 2.85, localM(bm, -3.55, 0.58, -1.25), 0x6b4228, 1.8);
      f1Wood.addBox(1.32, 0.10, 3.02, localM(bm, -3.55, 1.15, -1.25), 0x8d5b38, 1.8);
      f1VC.addGeo(tmpCone8, localM(bm, -3.22, 1.26, -0.45, 0, 0, 0, 0.18, 0.12, 0.18), 0xf0c860);
      f1VC.addBox(0.38, 0.06, 0.52, localM(bm, -3.35, 1.24, -1.40, 0, 0.15, 0), 0xf4ebd2);
      h.colliders.push({ cx: -3.55, cz: -1.25, hx: 0.70, hz: 1.54, minY: floor1Y, maxY: floor1Y + 1.25 });

      // Commission Noticeboard with pinned bounty flyers on left-front wall
      const nbM = localM(bm, -inHW + 0.12, 1.65, 1.85, 0, Math.PI * 0.5, 0);
      f1Wood.addBox(2.25, 1.48, 0.10, nbM, 0x5c3720, 1.5);
      f1VC.addBox(2.05, 1.28, 0.08, localM(nbM, 0, 0, 0.03), 0x9c7248);
      const flyerPos = [[-0.65, 0.25, 0xfaf2dc], [-0.10, 0.30, 0xffe4b8], [0.55, 0.22, 0xf5ecd2], [-0.45, -0.26, 0xf8eed6], [0.22, -0.22, 0xffe6cc], [0.68, -0.30, 0xf4ebd4]];
      for (let k = 0; k < flyerPos.length; k++) {
        f1VC.addBox(0.34, 0.42, 0.03, localM(nbM, flyerPos[k][0], flyerPos[k][1], 0.08, 0, 0, (k % 2 ? 0.06 : -0.05)), flyerPos[k][2]);
        f1VC.addGeo(tmpSphere, localM(nbM, flyerPos[k][0], flyerPos[k][1] + 0.16, 0.10, 0, 0, 0, 0.06, 0.06, 0.06), 0xc83832);
      }

      // Tall Bookshelves along back wall + Velvet Armchairs flanking lounge
      addBookshelf(h, f1VC, f1Wood, bm, -2.55, 0.04, -inHD + 0.26, 0, 1.85, 2.45, 0.48, floor1Y);
      addBookshelf(h, f1VC, f1Wood, bm,  1.65, 0.04, -inHD + 0.26, 0, 1.85, 2.45, 0.48, floor1Y);
      addChair(f1VC, f1Wood, bm, -2.65, 0.04, 1.75,  0.55, 0xa83238, true);
      addChair(f1VC, f1Wood, bm,  2.55, 0.04, 1.95, -0.65, 0xa83238, true);
      h.colliders.push({ cx: -2.65, cz: 1.75, hx: 0.42, hz: 0.42, minY: floor1Y, maxY: floor1Y + 1.1 });
      h.colliders.push({ cx:  2.55, cz: 1.95, hx: 0.42, hz: 0.42, minY: floor1Y, maxY: floor1Y + 1.1 });

      // Grand hanging brass chandelier + framed harbor art
      addChandelier(f1VC, f1Em, bm, -0.2, FLOOR_H - 0.82, -0.3, 0.92, 8);
      addWallPainting(f1Art, f1VC, bm, -0.45, 1.92, -inHD + 0.04, 0, 1.38, 0.92, 0);
      addWallPainting(f1Art, f1VC, bm, -inHW + 0.04, 1.92, -1.25, Math.PI * 0.5, 1.25, 0.86, 3);

    } else if (role === 'inn') {
      // 2. HARBOR INN & TAVERN (10x8, stairSide = -1 left)
      addRug(f1Rug, bm, 0.2, 0.04, 0.1, 3.8, 4.6, 0xa84632);
      // Roaring Stone Fireplace Hearth (back-left, clear of stairs)
      addStoneFireplace(h, f1VC, f1Stone, f1Em, bm, -1.45, 0.04, -inHD + 0.48, 0, 1.95, 0.86, floor1Y);
      addStation('inn_tavern_hearth', 'Rest by Tavern Hearth (+35 HP)', 'rest', -1.45, 0.85, -inHD + 1.05,
        'You warm up beside the crackling tavern hearth with spiced harbor cider. (+35 HP, +25 Stamina)', 35, 25);

      // Mondstadt/Liyue Tavern Bar Counter (back-right x = +2.35, z = -1.75) + glowing bottles & oak ale barrels!
      f1Wood.addBox(2.95, 1.08, 0.82, localM(bm, 2.35, 0.58, -1.45), 0x6b4125, 1.8);
      f1Wood.addBox(3.12, 0.10, 0.98, localM(bm, 2.35, 1.15, -1.45), 0x8e5d3a, 1.8);
      h.colliders.push({ cx: 2.35, cz: -1.45, hx: 1.58, hz: 0.52, minY: floor1Y, maxY: floor1Y + 1.25 });
      // Back bar bottle shelf + stacked oak ale barrels
      f1Wood.addBox(2.75, 0.08, 0.36, localM(bm, 2.35, 1.68, -inHD + 0.22), 0x5c361e, 1.6);
      const bottleCols = [0xffb838, 0x4cd47a, 0xff7848, 0xffe066, 0x52c8ff, 0xff9f38];
      for (let k = 0; k < 6; k++) {
        const bx = 1.25 + k * 0.44;
        f1Em.addGeo(tmpCyl8, localM(bm, bx, 1.86, -inHD + 0.22, 0, 0, 0, 0.14, 0.28, 0.14), bottleCols[k]);
        f1VC.addGeo(tmpCyl8, localM(bm, bx, 2.02, -inHD + 0.22, 0, 0, 0, 0.06, 0.10, 0.06), 0x4b2c1a);
      }
      for (let k = 0; k < 3; k++) {
        f1Wood.addGeo(tmpBarrel, localM(bm, 1.55 + k * 0.82, 0.04, -inHD + 0.46, 0, k * 0.5, 0, 0.92, 0.92, 0.92), 0x8c5b38);
      }
      // Tavern mugs on bar top
      for (let k = 0; k < 3; k++) {
        f1VC.addGeo(tmpCyl8, localM(bm, 1.5 + k * 0.72, 1.30, -1.40, 0, 0, 0, 0.14, 0.20, 0.14), 0xcfa44e);
        f1VC.addGeo(tmpSphere, localM(bm, 1.5 + k * 0.72, 1.41, -1.40, 0, 0, 0, 0.15, 0.08, 0.15), 0xfff8e6);
      }

      // Checkered Dining Tables & Chairs (flanking central walkway cleanly)
      for (const [tx, tz] of [[-1.95, 1.25], [2.45, 0.95]]) {
        const tm = addTable(h, f1VC, f1Wood, bm, tx, 0.04, tz, 0, 1.38, 1.15, 0.78, 0xd94b3e, floor1Y);
        f1VC.addGeo(tmpCyl8, localM(tm, -0.26, 0.84, 0.12, 0, 0, 0, 0.30, 0.04, 0.30), 0xf6f0e4);
        f1VC.addGeo(tmpCyl8, localM(tm,  0.28, 0.90, -0.14, 0, 0, 0, 0.13, 0.18, 0.13), 0xd8a846);
        f1Em.addGeo(tmpOct, localM(tm, 0, 0.96, 0, 0, 0, 0, 0.10, 0.15, 0.10), 0xffe490);
        addChair(f1VC, f1Wood, bm, tx, 0.04, tz + 0.78, Math.PI, 0x8f3a2e, false);
        addChair(f1VC, f1Wood, bm, tx, 0.04, tz - 0.78, 0, 0x8f3a2e, false);
      }

      // Cozy Stage Lute Nook (front-right corner)
      f1Wood.addBox(1.55, 0.18, 1.35, localM(bm, 3.65, 0.13, 2.75), 0x74472a, 1.6);
      f1VC.addGeo(tmpCyl8, localM(bm, 3.65, 0.48, 2.75, 0, 0, 0, 0.34, 0.48, 0.34), 0x623b22); // bard stool
      // Acoustic wooden lute resting on stand
      f1VC.addGeo(tmpSphere, localM(bm, 4.10, 0.56, 2.48, 0, -0.4, 0.25, 0.32, 0.42, 0.22), 0xc98444);
      f1Wood.addBox(0.06, 0.58, 0.05, localM(bm, 4.16, 0.96, 2.46, 0, -0.4, -0.15), 0x4e2d1a, 1.0);

      addChandelier(f1VC, f1Em, bm, 0.25, FLOOR_H - 0.80, 0.0, 0.82, 6);
      addWallPainting(f1Art, f1VC, bm, inHW - 0.04, 1.92, 0.4, -Math.PI * 0.5, 1.25, 0.85, 2);

    } else if (role === 'smith') {
      // 3. HARBOR SMITHY (9x8, stairSide = +1 right)
      // Glowing Brick Forge Furnace with Bellows & Ember Bed (back-left)
      const fgM = localM(bm, -2.25, 0.04, -2.35);
      f1Stone.addBox(2.25, 1.08, 1.48, localM(fgM, 0, 0.54, 0), 0x9c5540, 1.8);
      f1Stone.addFrustum(2.05, 1.25, 1.15, 0.85, 1.95, localM(fgM, 0, 1.28, -0.12), 0x686a76, 2.0);
      // Glowing ember bed + roaring forge fire
      f1Em.addBox(1.48, 0.18, 0.86, localM(fgM, 0, 1.10, 0.10), 0xff4c12);
      f1Em.addGeo(tmpCone8, localM(fgM, -0.22, 1.42, 0.10, 0, 0, 0.12, 0.44, 0.62, 0.40), 0xff9220);
      f1Em.addGeo(tmpCone8, localM(fgM, 0.22, 1.38, 0.12, 0, 0, -0.14, 0.36, 0.54, 0.34), 0xffcf42);
      // Leather bellows beside furnace
      f1Wood.addBox(0.75, 0.10, 0.52, localM(fgM, 1.48, 0.88, -0.10, 0, 0, -0.24), 0x6a4126, 1.2);
      f1VC.addBox(0.68, 0.24, 0.44, localM(fgM, 1.48, 0.72, -0.10), 0x7c4632);
      h.colliders.push({ cx: -2.05, cz: -2.35, hx: 1.45, hz: 0.80, minY: floor1Y, maxY: floor1Y + 2.8 });

      // Heavy Iron Anvil on Oak Stump (-1.55, -0.45) + Water Quenching Trough (-2.85, 0.25)
      f1Wood.addGeo(tmpCyl8, localM(bm, -1.55, 0.36, -0.45, 0, 0, 0, 0.64, 0.64, 0.64), 0x6a4227);
      f1VC.addBox(0.86, 0.24, 0.36, localM(bm, -1.55, 0.80, -0.45), 0x3b404e);
      f1VC.addGeo(tmpCone8, localM(bm, -1.04, 0.82, -0.45, 0, 0, -Math.PI * 0.5, 0.26, 0.42, 0.26), 0x454b5c);
      h.colliders.push({ cx: -1.55, cz: -0.45, hx: 0.52, hz: 0.36, minY: floor1Y, maxY: floor1Y + 1.1 });

      // Water quenching trough
      f1Wood.addBox(0.68, 0.64, 1.22, localM(bm, -3.15, 0.36, 0.35), 0x5c3922, 1.4);
      f1VC.addBox(0.54, 0.08, 1.08, localM(bm, -3.15, 0.66, 0.35), 0x3ba8c9);
      h.colliders.push({ cx: -3.15, cz: 0.35, hx: 0.38, hz: 0.64, minY: floor1Y, maxY: floor1Y + 0.85 });

      addStation('smith_master_forge', 'Inspect Master Forge', 'inspect', -1.85, 0.95, -1.15,
        'Master Forge: Starlight ingots glow white-hot in the coal bed, ready to temper coastal steel.');

      // Weapon Racks (swords, spears, shields) along left wall
      const wrM = localM(bm, -inHW + 0.24, 0.04, 2.05, 0, Math.PI * 0.5, 0);
      f1Wood.addBox(1.85, 1.65, 0.32, localM(wrM, 0, 0.82, 0), 0x5c3820, 1.4);
      for (let k = -2; k <= 2; k++) {
        f1VC.addBox(0.07, 1.22, 0.04, localM(wrM, k * 0.32, 0.98, 0.14), 0xc8d4e4); // forged blades
        f1VC.addBox(0.24, 0.06, 0.06, localM(wrM, k * 0.32, 0.52, 0.15), 0xdcb358); // crossguards
      }
      // Round steel shield mounted above rack
      f1VC.addGeo(tmpCyl10, localM(wrM, 0, 1.98, 0.06, Math.PI * 0.5, 0, 0, 0.72, 0.08, 0.72), 0x4c6b8c);
      f1VC.addGeo(tmpSphere, localM(wrM, 0, 1.98, 0.11, 0, 0, 0, 0.20, 0.20, 0.14), 0xf0c75e);

      // Armor Stand & Ingot Shelves along back-right wall
      const asM = localM(bm, 1.35, 0.04, -inHD + 0.55);
      f1Wood.addGeo(tmpCyl8, localM(asM, 0, 0.92, 0, 0, 0, 0, 0.12, 1.84, 0.12), 0x5c3820);
      f1VC.addBox(0.62, 0.68, 0.34, localM(asM, 0, 1.24, 0), 0x9aa6b8); // breastplate
      f1VC.addGeo(tmpSphere, localM(asM, 0, 1.78, 0, 0, 0, 0, 0.34, 0.36, 0.34), 0xa8b4c6); // helm
      for (const s of [-1, 1]) f1VC.addGeo(tmpSphere, localM(asM, s * 0.38, 1.48, 0, 0, 0, 0, 0.26, 0.22, 0.26), 0x8694a8);
      h.colliders.push({ cx: 1.35, cz: -inHD + 0.55, hx: 0.42, hz: 0.36, minY: floor1Y, maxY: floor1Y + 2.0 });

      // Ingot shelf
      f1Wood.addBox(1.55, 1.22, 0.42, localM(bm, 0.05, 0.65, -inHD + 0.28), 0x5c3820, 1.6);
      for (let k = -2; k <= 2; k++) {
        f1VC.addBox(0.22, 0.10, 0.14, localM(bm, 0.05 + k * 0.26, 1.32, -inHD + 0.28), k % 2 === 0 ? 0xf2ca64 : 0xb4c2d4);
      }
      addChandelier(f1VC, f1Em, bm, -0.2, FLOOR_H - 0.78, 0.2, 0.68, 4);

    } else if (role === 'villa') {
      // 4. EAST MERCHANT VILLA (9x8, stairSide = -1 left)
      // Opulent woven Persian-style carpet in center
      addRug(f1Rug, bm, 0.35, 0.04, 0.15, 4.2, 4.8, 0xa83842);
      // Carved Tea Tasting Table at (0.15, -1.75) with porcelain teapot & teacups
      const ttM = addTable(h, f1VC, f1Wood, bm, 0.15, 0.04, -1.75, 0, 1.72, 1.15, 0.68, 0xe8c878, floor1Y);
      f1VC.addGeo(tmpSphere, localM(ttM, 0, 0.84, 0, 0, 0, 0, 0.30, 0.24, 0.30), 0x3b86a8); // azure porcelain teapot
      f1VC.addGeo(tmpSphere, localM(ttM, 0, 0.98, 0, 0, 0, 0, 0.10, 0.08, 0.10), 0xf0c75e);
      for (const [cx, cz] of [[-0.42, 0.18], [0.42, 0.18], [-0.36, -0.22], [0.36, -0.22]]) {
        f1VC.addGeo(tmpCyl8, localM(ttM, cx, 0.78, cz, 0, 0, 0, 0.12, 0.11, 0.12), 0xf4efe4);
      }
      addChair(f1VC, f1Wood, bm, -1.05, 0.04, -1.75, Math.PI * 0.5, 0x2c6f82, true);
      addChair(f1VC, f1Wood, bm,  1.35, 0.04, -1.75, -Math.PI * 0.5, 0x2c6f82, true);
      addStation('villa_starlight_tea', 'Sample Starlight Tea (+25 HP)', 'rest', 0.15, 0.80, -1.75,
        'You savor fragrant Starlight Oolong steeped with coastal jasmine. (+25 HP, +20 Stamina)', 25, 20);

      // Gilded Display Cabinets with Porcelain Vases & Colorful Spice Jars (right wall & back wall)
      const cabM = localM(bm, inHW - 0.32, 0.04, -0.65, 0, -Math.PI * 0.5, 0);
      f1Wood.addBox(2.35, 2.25, 0.52, localM(cabM, 0, 1.12, 0), 0x613b22, 1.6);
      f1VC.addBox(2.42, 0.10, 0.58, localM(cabM, 0, 2.26, 0), 0xe6be5c);
      const spiceCols = [0xf2b838, 0xd84638, 0x4ca866, 0x4698cc, 0xd87832, 0x9c56b8];
      for (let k = 0; k < 6; k++) {
        f1VC.addGeo(tmpCyl8, localM(cabM, -0.88 + k * 0.35, 1.48, 0.08, 0, 0, 0, 0.16, 0.28, 0.16), spiceCols[k]);
        f1VC.addGeo(tmpSphere, localM(cabM, -0.88 + k * 0.35, 0.84, 0.08, 0, 0, 0, 0.24, 0.34, 0.24), k % 2 ? 0x3b86a8 : 0xf4f0e4);
      }
      h.colliders.push({ cx: inHW - 0.32, cz: -0.65, hx: 0.32, hz: 1.22, minY: floor1Y, maxY: floor1Y + 2.3 });

      // Merchant Counting Desk with Open Ledger & Brass Abacus (front-right)
      const dkM = addTable(h, f1VC, f1Wood, bm, 2.35, 0.04, 1.65, -0.35, 1.45, 0.76, 0.82, null, floor1Y);
      f1VC.addBox(0.46, 0.05, 0.36, localM(dkM, -0.25, 0.88, 0), 0xf8f0dc); // open ledger
      f1VC.addBox(0.38, 0.06, 0.26, localM(dkM, 0.32, 0.89, 0.04), 0xd8a846); // brass abacus
      addChandelier(f1VC, f1Em, bm, 0.35, FLOOR_H - 0.80, -0.25, 0.78, 6);
      addWallPainting(f1Art, f1VC, bm, 0.25, 1.92, -inHD + 0.04, 0, 1.32, 0.88, 0);

    } else if (role === 'mariner') {
      // 5. SW MARINER'S HOUSE (8x7, stairSide = +1 right)
      addRug(f1Rug, bm, -0.35, 0.04, 0.15, 3.4, 3.8, 0x357496);
      // Stone Kitchen Hearth & Hanging Copper Pots (back-left)
      addStoneFireplace(h, f1VC, f1Stone, f1Em, bm, -1.55, 0.04, -inHD + 0.48, 0, 1.72, 0.82, floor1Y);
      // Hanging copper pots beside hearth
      for (let k = 0; k < 3; k++) {
        f1VC.addGeo(tmpSphere, localM(bm, -0.30 + k * 0.28, 1.56, -inHD + 0.14, 0, 0, 0, 0.20, 0.18, 0.12), 0xd47a42);
      }
      // Rustic Dining Table + Chairs + Sea Lantern (left-front)
      const dtM = addTable(h, f1VC, f1Wood, bm, -1.95, 0.04, 0.65, 0, 1.35, 1.05, 0.76, 0x4288a8, floor1Y);
      f1Em.addGeo(tmpOct, localM(dtM, 0, 0.94, 0, 0, 0, 0, 0.14, 0.20, 0.14), 0xffe492);
      addChair(f1VC, f1Wood, bm, -1.95, 0.04, 1.38, Math.PI, 0x356888, false);
      addChair(f1VC, f1Wood, bm, -1.95, 0.04, -0.08, 0, 0x356888, false);

      // Ship-in-a-Bottle Shelf & Draped Fishing Net Wall Decor along left wall
      f1Wood.addBox(0.32, 0.08, 1.55, localM(bm, -inHW + 0.18, 1.48, -0.45), 0x6b4328, 1.4);
      f1VC.addGeo(tmpCyl8, localM(bm, -inHW + 0.18, 1.62, -0.45, Math.PI * 0.5, 0, 0, 0.22, 0.56, 0.22), 0x9ce2f0); // glass bottle
      f1VC.addBox(0.08, 0.12, 0.24, localM(bm, -inHW + 0.18, 1.62, -0.45), 0x6b4024); // mini ship hull inside
      f1VC.addBox(0.04, 0.95, 1.45, localM(bm, -inHW + 0.06, 2.25, 1.15), 0x2f8899); // draped coastal fishing net
      for (let k = -2; k <= 2; k++) {
        f1VC.addGeo(tmpSphere, localM(bm, -inHW + 0.10, 1.82, 1.15 + k * 0.26, 0, 0, 0, 0.10, 0.10, 0.10), 0x70d8c8);
      }
      addStation('mariner_ship_bottle', 'Admire Ship in a Bottle', 'inspect', -2.4, 1.15, -0.45,
        'A painstakingly rigged Starlight Brigantine rests inside hand-blown coastal glass.');
      addChandelier(f1VC, f1Em, bm, -0.35, FLOOR_H - 0.78, 0.0, 0.62, 4);
      addWallPainting(f1Art, f1VC, bm, 0.25, 1.92, -inHD + 0.04, 0, 1.15, 0.80, 0);

    } else if (role === 'navigator') {
      // 6. SE NAVIGATOR'S TOWNHOUSE (8x7, stairSide = -1 left)
      addRug(f1Rug, bm, 0.35, 0.04, 0.10, 3.4, 3.8, 0x2c4878);
      // Broad Oak Chart Table with Compasses & Star Map at (0.35, -1.65)
      const ctM = addTable(h, f1VC, f1Wood, bm, 0.35, 0.04, -1.65, 0, 1.85, 1.15, 0.84, 0x2a4d6e, floor1Y);
      f1Art.addBox(1.48, 0.03, 0.88, localM(ctM, 0, 0.90, 0), 0xffffff, 0, [0.52, 0.52, 0.98, 0.98]);
      f1VC.addGeo(tmpCyl8, localM(ctM, 0.52, 0.94, 0.24, 0, 0, 0, 0.20, 0.06, 0.20), 0xf0c75e); // brass compass
      addStation('navigator_sea_charts', 'Study Sea Charts', 'inspect', 0.35, 0.95, -1.65,
        'Sea Charts: Equatorial currents sweep cleanly from Starlight Port toward Pirate Lagoon and Celestia.');

      // Gleaming Brass Astrolabe & Celestial Globe on Carved Pedestal (back-right)
      const glM = localM(bm, 2.25, 0.04, -1.75);
      f1Wood.addGeo(tmpCyl8, localM(glM, 0, 0.52, 0, 0, 0, 0, 0.42, 1.04, 0.42), 0x5c3820);
      f1VC.addGeo(tmpSphere, localM(glM, 0, 1.38, 0, 0, 0, 0, 0.64, 0.64, 0.64), 0x29568a); // celestial globe
      f1VC.addGeo(tmpTorus, localM(glM, 0, 1.38, 0, 0.45, 0.3, 0, 0.82, 0.82, 0.25), 0xf2ca64); // brass astrolabe ring 1
      f1VC.addGeo(tmpTorus, localM(glM, 0, 1.38, 0, -0.55, 1.2, 0, 0.86, 0.86, 0.25), 0xe6b84c); // brass astrolabe ring 2
      h.colliders.push({ cx: 2.25, cz: -1.75, hx: 0.44, hz: 0.44, minY: floor1Y, maxY: floor1Y + 1.85 });

      // Tall Map Scroll Racks along right wall + Cozy Armchair Reading Corner (front-right)
      addBookshelf(h, f1VC, f1Wood, bm, inHW - 0.28, 0.04, -0.25, -Math.PI * 0.5, 1.65, 2.25, 0.46, floor1Y);
      addChair(f1VC, f1Wood, bm, 2.15, 0.04, 1.55, -2.35, 0x7c3244, true);
      h.colliders.push({ cx: 2.15, cz: 1.55, hx: 0.42, hz: 0.42, minY: floor1Y, maxY: floor1Y + 1.1 });
      addNightstandLamp(f1VC, f1Wood, f1Em, bm, 2.75, 0.04, 2.15, -Math.PI * 0.5);
      addChandelier(f1VC, f1Em, bm, 0.35, FLOOR_H - 0.78, 0.0, 0.68, 5);
      addWallPainting(f1Art, f1VC, bm, 0.45, 1.92, -inHD + 0.04, 0, 1.28, 0.86, 3);

    } else if (role === 'cottage') {
      // 7. NW GATEKEEPER'S COTTAGE (8x7, stairSide = +1 right)
      addRug(f1Rug, bm, -0.35, 0.04, 0.15, 3.2, 3.6, 0x8f4e32);
      // Warm Watch Captain's Stone Fireplace Hearth (back-left)
      addStoneFireplace(h, f1VC, f1Stone, f1Em, bm, -1.55, 0.04, -inHD + 0.48, 0, 1.74, 0.82, floor1Y);
      addStation('cottage_hearth', 'Warm by Cottage Hearth (+20 HP)', 'rest', -1.55, 0.85, -inHD + 1.05,
        'The watch captain\'s crackling hearth drives away the coastal chill. (+20 HP, +20 Stamina)', 20, 20);

      // Round Oak Tea Table + Two Stools (left-front)
      f1Wood.addGeo(tmpCyl10, localM(bm, -1.85, 0.76, 0.75, 0, 0, 0, 1.16, 0.08, 1.16), 0x885836);
      f1Wood.addGeo(tmpCyl8, localM(bm, -1.85, 0.38, 0.75, 0, 0, 0, 0.22, 0.74, 0.22), 0x5c3820);
      f1VC.addGeo(tmpSphere, localM(bm, -1.85, 0.90, 0.75, 0, 0, 0, 0.24, 0.20, 0.24), 0xc46b38); // copper kettle
      h.colliders.push({ cx: -1.85, cz: 0.75, hx: 0.60, hz: 0.60, minY: floor1Y, maxY: floor1Y + 0.95 });
      addChair(f1VC, f1Wood, bm, -1.85, 0.04, 1.62, Math.PI, 0x6b4a34, false);

      // Guard Armor Rack & Halberd Stand along left wall
      f1Wood.addBox(0.38, 1.85, 1.32, localM(bm, -inHW + 0.24, 0.96, -0.45), 0x583620, 1.4);
      for (let k = -1; k <= 1; k++) {
        f1Wood.addGeo(tmpCyl8, localM(bm, -inHW + 0.30, 1.18, -0.45 + k * 0.34, 0, 0, 0, 0.06, 2.25, 0.06), 0x6b4328); // halberd shafts
        f1VC.addBox(0.05, 0.38, 0.22, localM(bm, -inHW + 0.30, 2.15, -0.45 + k * 0.34), 0xc2cedc); // halberd blades
      }
      // Lantern Shelf on back-right
      f1Wood.addBox(1.35, 1.05, 0.42, localM(bm, 0.45, 0.56, -inHD + 0.26), 0x633d24, 1.4);
      for (let k = -1; k <= 1; k++) {
        f1Em.addGeo(tmpOct, localM(bm, 0.45 + k * 0.38, 1.24, -inHD + 0.26, 0, 0, 0, 0.16, 0.22, 0.16), 0xffe28a);
      }
      h.colliders.push({ cx: 0.45, cz: -inHD + 0.26, hx: 0.72, hz: 0.26, minY: floor1Y, maxY: floor1Y + 1.35 });
      addChandelier(f1VC, f1Em, bm, -0.35, FLOOR_H - 0.78, 0.0, 0.60, 4);
      addWallPainting(f1Art, f1VC, bm, 0.45, 1.92, -inHD + 0.04, 0, 1.12, 0.78, 2);

    } else if (role === 'boutique') {
      // 8. NE STARLIGHT BOUTIQUE (8x7, stairSide = -1 left)
      // Plush plum & gold central boutique carpet
      addRug(f1Rug, bm, 0.35, 0.04, 0.12, 3.6, 4.2, 0x7c3a6e);
      // Velvet-Draped Jewelry & Potion Display Cases (back-center & right-center)
      const dc1 = localM(bm, 0.45, 0.04, -1.72);
      f1Wood.addBox(1.88, 0.88, 0.78, localM(dc1, 0, 0.44, 0), 0x5c3624, 1.5);
      f1VC.addBox(1.80, 0.08, 0.72, localM(dc1, 0, 0.90, 0), 0x722254); // velvet drape
      f1VC.addBox(1.84, 0.44, 0.74, localM(dc1, 0, 1.14, 0), 0xc8eef8); // display case rim/glass
      // Gleaming gold/sapphire jewelry & luminous crystal potion flasks
      const curioCols = [0x4cc8ff, 0xff62a4, 0xf6cf58, 0x6ef0b4, 0xc278ff];
      for (let k = 0; k < 5; k++) {
        f1Em.addGeo(tmpOct, localM(dc1, -0.64 + k * 0.32, 1.10, 0, 0, k * 0.4, 0, 0.16, 0.24, 0.16), curioCols[k]);
      }
      h.colliders.push({ cx: 0.45, cz: -1.72, hx: 0.98, hz: 0.44, minY: floor1Y, maxY: floor1Y + 1.4 });
      addStation('boutique_curios', 'Admire Starlight Curios', 'inspect', 0.45, 1.05, -1.72,
        'Starlight Curios: Faceted lagoon sapphires, gilded hairpins, and luminous star-dew elixirs.');

      // Ornate Gold-Framed Standing Vanity Mirror (back-right)
      const mrM = localM(bm, 2.38, 0.04, -2.35, 0, -0.45, 0);
      f1VC.addBox(0.96, 2.05, 0.10, localM(mrM, 0, 1.08, 0), 0xf0c75e);
      f1VC.addBox(0.76, 1.82, 0.12, localM(mrM, 0, 1.08, 0.02), 0xb8e6f8);
      h.colliders.push({ cx: 2.38, cz: -2.35, hx: 0.48, hz: 0.32, minY: floor1Y, maxY: floor1Y + 2.1 });

      // Silk Garment Racks draped with colorful coastal coats along right wall
      const grM = localM(bm, inHW - 0.36, 0.04, 0.65, 0, -Math.PI * 0.5, 0);
      f1VC.addBox(1.85, 0.06, 0.06, localM(grM, 0, 1.72, 0), 0xe6be5c);
      for (const s of [-1, 1]) f1VC.addBox(0.06, 1.74, 0.44, localM(grM, s * 0.90, 0.87, 0), 0xd8ad4e);
      const coatCols = [0x2e86a8, 0xc83c4c, 0xf2c24c, 0x8e4ca8, 0x3aa884];
      for (let k = 0; k < 5; k++) {
        f1VC.addBox(0.28, 1.18, 0.24, localM(grM, -0.66 + k * 0.33, 1.12, 0), coatCols[k]);
      }
      h.colliders.push({ cx: inHW - 0.36, cz: 0.65, hx: 0.32, hz: 0.96, minY: floor1Y, maxY: floor1Y + 1.8 });

      // Warm glass pendant lamps overhead
      for (const [px, pz] of [[-0.2, -0.4], [1.4, 0.8], [0.6, -1.6]]) {
        f1VC.addGeo(tmpCyl8, localM(bm, px, FLOOR_H - 0.35, pz, 0, 0, 0, 0.04, 0.62, 0.04), 0xd8ad4e);
        f1Em.addGeo(tmpSphere, localM(bm, px, FLOOR_H - 0.72, pz, 0, 0, 0, 0.34, 0.38, 0.34), 0xffe49e);
      }
      addWallPainting(f1Art, f1VC, bm, 0.35, 1.92, -inHD + 0.04, 0, 1.18, 0.82, 0);
    }

    // Finalize 1F Interior Group (~5 batched meshes!)
    const f1List = [
      [f1Parquet, IM.parquet, false, true],
      [f1Wood, IM.vcWood, false, true],
      [f1Stone, IM.vcStone, false, true],
      [f1VC, IM.vcToon, false, true],
      [f1Rug, IM.rug, false, true],
      [f1Art, IM.art, false, false],
      [f1Em, IM.emissive, false, false],
    ];
    for (let mi = 0; mi < f1List.length; mi++) {
      const [bldr, mat, castS, recvS] = f1List[mi];
      if (!bldr || bldr.count === 0) continue;
      const msh = new T.Mesh(bldr.build(), mat);
      msh.castShadow = castS;
      msh.receiveShadow = recvS;
      h.interior1FGroup.add(msh);
    }

    /* ------------------------------------------------------------------------
     * 6F. HANDCRAFTED 2F INTERIOR (FLOOR DECK WITH STAIRWELL + RAILINGS + ROOM)
     * ------------------------------------------------------------------------ */
    const f2Parquet = createGeoBuilder(T, track);
    const f2Wood = createColorGeoBuilder(T, track);
    const f2VC = createColorGeoBuilder(T, track);
    const f2Rug = createColorGeoBuilder(T, track);
    const f2Art = createColorGeoBuilder(T, track);
    const f2Em = createColorGeoBuilder(T, track);

    // 2F Parquet floor split cleanly into 3 rectangles around the stairwell cutout!
    const f2Y = FLOOR_H;
    // Strip 1: main room side opposite the stairwell
    if (stairSide > 0) {
      const mainW = wellMinX - (-inHW);
      f2Parquet.addBox(mainW + 0.04, 0.14, inHD * 2 + 0.12, localM(bm, -inHW + mainW * 0.5, f2Y - 0.03, 0), 2.2);
    } else {
      const mainW = inHW - wellMaxX;
      f2Parquet.addBox(mainW + 0.04, 0.14, inHD * 2 + 0.12, localM(bm, wellMaxX + mainW * 0.5, f2Y - 0.03, 0), 2.2);
    }
    // Strip 2: rear landing at top of stairs (z from -inHD to wellMinZ)
    const rearD = wellMinZ - (-inHD);
    if (rearD > 0.1) {
      f2Parquet.addBox(wellMaxX - wellMinX + 0.08, 0.14, rearD + 0.06, localM(bm, (wellMinX + wellMaxX) * 0.5, f2Y - 0.03, -inHD + rearD * 0.5), 2.2);
    }
    // Strip 3: front landing ahead of stairwell (z from wellMaxZ to +inHD)
    const frontD = inHD - wellMaxZ;
    if (frontD > 0.1) {
      f2Parquet.addBox(wellMaxX - wellMinX + 0.08, 0.14, frontD + 0.06, localM(bm, (wellMinX + wellMaxX) * 0.5, f2Y - 0.03, wellMaxZ + frontD * 0.5), 2.2);
    }

    // 2F Carved Stairwell Balustrade Railings (inner side & front edge, leaving back landing wide open!)
    const wellLen = wellMaxZ - wellMinZ;
    f2Wood.addBox(0.10, 0.10, wellLen + 0.12, localM(bm, stairInnerX - stairSide * 0.05, f2Y + 0.96, (wellMinZ + wellMaxZ) * 0.5), 0x4f2f1c, 1.8);
    f2Wood.addBox(stairW + 0.16, 0.10, 0.10, localM(bm, stairCenterX, f2Y + 0.96, wellMaxZ + 0.05), 0x4f2f1c, 1.8);
    for (let k = 0; k <= 5; k++) {
      const bz = lerp(wellMinZ, wellMaxZ, k / 5);
      f2Wood.addBox(0.06, 0.92, 0.06, localM(bm, stairInnerX - stairSide * 0.05, f2Y + 0.48, bz), 0x5c3820, 1.4);
    }
    for (let k = 0; k <= 2; k++) {
      const bx = lerp(wellMinX, wellMaxX, k / 2);
      f2Wood.addBox(0.06, 0.92, 0.06, localM(bm, bx, f2Y + 0.48, wellMaxZ + 0.05), 0x5c3820, 1.4);
    }

    // 2F Wall Sconces
    addInteriorSconce(f2VC, f2Em, bm, 0, f2Y + 1.85, -inHD + 0.06, 0);
    addInteriorSconce(f2VC, f2Em, bm, -stairSide * (inHW - 0.06), f2Y + 1.85, 0.2, stairSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);

    // ----- BESPOKE 2F ROOMS PER BUILDING -----
    const mainSign = -stairSide; // side away from stairwell has generous open floor area!
    const roomCX = mainSign * (inHW * 0.34);

    if (role === 'guild') {
      // 2F Guild Library & Balcony Lounge
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.2, 4.4, 4.8, 0x2c4e82);
      addBookshelf(h, f2VC, f2Wood, bm, -inHW + 0.28, f2Y + 0.04, -1.6, Math.PI * 0.5, 2.2, 2.35, 0.48, floor2Y);
      addBookshelf(h, f2VC, f2Wood, bm, -inHW + 0.28, f2Y + 0.04,  1.2, Math.PI * 0.5, 2.2, 2.35, 0.48, floor2Y);
      addBookshelf(h, f2VC, f2Wood, bm, -1.8, f2Y + 0.04, -inHD + 0.28, 0, 2.4, 2.35, 0.48, floor2Y);
      const sdM = addTable(h, f2VC, f2Wood, bm, -1.4, f2Y + 0.04, 0.2, 0, 1.85, 1.05, 0.80, 0x2c5678, floor2Y);
      f2VC.addGeo(tmpSphere, localM(sdM, 0.52, 1.08, 0, 0, 0, 0, 0.42, 0.42, 0.42), 0x3578a8);
      f2Em.addGeo(tmpOct, localM(sdM, -0.58, 1.00, 0, 0, 0, 0, 0.14, 0.22, 0.14), 0xffe494);
      addChair(f2VC, f2Wood, bm, -1.4, f2Y + 0.04, 1.35, Math.PI, 0xa83238, true);
      addChair(f2VC, f2Wood, bm,  0.8, f2Y + 0.04, 2.15, -2.5, 0xa83238, true);
      addWallPainting(f2Art, f2VC, bm, 0.4, f2Y + 1.85, -inHD + 0.04, 0, 1.35, 0.88, 3);

    } else if (role === 'inn') {
      // 2F Cozy Guest Bedrooms (2 draped beds + nightstands & warm bedside lamps!)
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.15, 4.2, 4.4, 0xa64e38);
      addBed(h, f2VC, f2Wood, bm,  2.55, f2Y + 0.04, -1.65, 0, 1.55, 2.10, 0xb84038, floor2Y);
      addBed(h, f2VC, f2Wood, bm,  2.55, f2Y + 0.04,  1.65, Math.PI, 1.55, 2.10, 0x387892, floor2Y);
      addNightstandLamp(f2VC, f2Wood, f2Em, bm, 1.35, f2Y + 0.04, -2.15, 0);
      addNightstandLamp(f2VC, f2Wood, f2Em, bm, 1.35, f2Y + 0.04,  2.15, Math.PI);
      addBookshelf(h, f2VC, f2Wood, bm, -0.35, f2Y + 0.04, -inHD + 0.28, 0, 1.45, 2.15, 0.46, floor2Y);
      addWallPainting(f2Art, f2VC, bm, inHW - 0.04, f2Y + 1.85, 0, -Math.PI * 0.5, 1.20, 0.82, 0);

    } else if (role === 'smith') {
      // 2F Smith's Quarters (blueprint drafting desk + cozy timber bed)
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.15, 3.6, 4.0, 0x7a4c32);
      addBed(h, f2VC, f2Wood, bm, -2.45, f2Y + 0.04, -1.65, 0, 1.48, 2.05, 0x8f462c, floor2Y);
      addNightstandLamp(f2VC, f2Wood, f2Em, bm, -1.30, f2Y + 0.04, -2.15, 0);
      const ddM = addTable(h, f2VC, f2Wood, bm, -2.15, f2Y + 0.04, 1.55, 0, 1.68, 0.92, 0.82, 0x325e86, floor2Y);
      f2VC.addBox(1.15, 0.03, 0.66, localM(ddM, 0, 0.88, 0), 0x4888c2); // weapon blueprint sheet
      f2Em.addGeo(tmpOct, localM(ddM, 0.62, 1.00, -0.22, 0, 0, 0, 0.14, 0.22, 0.14), 0xffe28c);
      addChair(f2VC, f2Wood, bm, -2.15, f2Y + 0.04, 2.28, Math.PI, 0x6b4328, false);
      addWallPainting(f2Art, f2VC, bm, -inHW + 0.04, f2Y + 1.85, 0.2, Math.PI * 0.5, 1.15, 0.80, 1);

    } else if (role === 'villa') {
      // 2F Master Bedroom & Merchant Study
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.10, 3.8, 4.2, 0x9e3844);
      addBed(h, f2VC, f2Wood, bm, 2.45, f2Y + 0.04, -1.55, 0, 1.65, 2.12, 0x9c2c42, floor2Y);
      addNightstandLamp(f2VC, f2Wood, f2Em, bm, 1.22, f2Y + 0.04, -2.08, 0);
      const stM = addTable(h, f2VC, f2Wood, bm, 2.05, f2Y + 0.04, 1.65, 0, 1.58, 0.88, 0.80, 0xe8c878, floor2Y);
      f2Em.addGeo(tmpOct, localM(stM, -0.52, 0.98, 0, 0, 0, 0, 0.14, 0.20, 0.14), 0xffe492);
      addChair(f2VC, f2Wood, bm, 2.05, f2Y + 0.04, 2.38, Math.PI, 0x2c6f82, true);
      addBookshelf(h, f2VC, f2Wood, bm, 0.15, f2Y + 0.04, -inHD + 0.28, 0, 1.55, 2.15, 0.46, floor2Y);

    } else if (role === 'mariner') {
      // 2F Bunk Bedroom & Maritime Desk + [E] Rest in Mariner's Bed (+30 HP)!
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.10, 3.0, 3.4, 0x2f6c8e);
      addBed(h, f2VC, f2Wood, bm, -2.05, f2Y + 0.04, -1.25, 0, 1.38, 1.98, 0x2b5d84, floor2Y);
      // Upper bunk frame rails (nautical bunk bedroom charm!)
      for (const sx of [-0.66, 0.66]) {
        for (const sz of [-0.96, 0.96]) {
          f2Wood.addBox(0.08, 1.92, 0.08, localM(bm, -2.05 + sx, f2Y + 1.00, -1.25 + sz), 0x5c3820, 1.5);
        }
      }
      f2Wood.addBox(1.40, 0.12, 2.00, localM(bm, -2.05, f2Y + 1.66, -1.25), 0x6b4328, 1.6);
      f2VC.addBox(1.26, 0.16, 1.84, localM(bm, -2.05, f2Y + 1.80, -1.25), 0x3b769e);
      addStation('mariner_bed', "Rest in Mariner's Bed (+30 HP)", 'rest', -1.85, f2Y + 0.72, -1.25,
        'You take a restful nap in the sea-scented mariner\'s bunk. (+30 HP, +30 Stamina)', 30, 30);

      addNightstandLamp(f2VC, f2Wood, f2Em, bm, -0.98, f2Y + 0.04, -1.75, 0);
      const mdM = addTable(h, f2VC, f2Wood, bm, -1.85, f2Y + 0.04, 1.48, 0, 1.42, 0.80, 0.78, null, floor2Y);
      f2Art.addBox(0.95, 0.03, 0.58, localM(mdM, 0, 0.84, 0), 0xffffff, 0, [0.52, 0.52, 0.98, 0.98]);
      addChair(f2VC, f2Wood, bm, -1.85, f2Y + 0.04, 2.15, Math.PI, 0x356888, false);

    } else if (role === 'navigator') {
      // 2F Navigator's Bedroom & Star Telescope
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.10, 3.0, 3.4, 0x2c4878);
      addBed(h, f2VC, f2Wood, bm, 2.05, f2Y + 0.04, -1.25, 0, 1.42, 2.02, 0x324e88, floor2Y);
      addNightstandLamp(f2VC, f2Wood, f2Em, bm, 0.95, f2Y + 0.04, -1.75, 0);
      addBookshelf(h, f2VC, f2Wood, bm, inHW - 0.28, f2Y + 0.04, 1.15, -Math.PI * 0.5, 1.45, 2.15, 0.44, floor2Y);
      // Brass tripod telescope near front window
      f2Wood.addGeo(tmpCyl8, localM(bm, 1.25, f2Y + 0.56, 1.85, 0, 0, 0, 0.10, 1.05, 0.10), 0x5c3820);
      f2VC.addGeo(tmpCyl8, localM(bm, 1.25, f2Y + 1.18, 1.92, Math.PI * 0.38, 0.2, 0, 0.16, 0.92, 0.16), 0xf0c75e);

    } else if (role === 'cottage') {
      // 2F Watch Captain's Bunk Loft
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.10, 3.0, 3.4, 0x8a5234);
      addBed(h, f2VC, f2Wood, bm, -2.05, f2Y + 0.04, -1.25, 0, 1.40, 1.98, 0x8f3a2e, floor2Y);
      addNightstandLamp(f2VC, f2Wood, f2Em, bm, -0.95, f2Y + 0.04, -1.75, 0);
      // Gear footlocker chest + writing table
      f2Wood.addBox(1.15, 0.56, 0.56, localM(bm, -2.05, f2Y + 0.32, 0.55), 0x623b22, 1.4);
      f2VC.addBox(1.18, 0.08, 0.58, localM(bm, -2.05, f2Y + 0.56, 0.55), 0x3b404e);
      h.colliders.push({ cx: -2.05, cz: 0.55, hx: 0.62, hz: 0.32, minY: floor2Y, maxY: floor2Y + 0.72 });
      addTable(h, f2VC, f2Wood, bm, -1.85, f2Y + 0.04, 1.75, 0, 1.25, 0.74, 0.76, null, floor2Y);

    } else if (role === 'boutique') {
      // 2F Atelier & Fitting Lounge
      addRug(f2Rug, bm, roomCX, f2Y + 0.04, 0.10, 3.2, 3.6, 0x823872);
      // Plush velvet chaise lounge + cutting table + tailor's mannequin
      f2Wood.addBox(1.72, 0.42, 0.76, localM(bm, 1.85, f2Y + 0.25, -1.65), 0x5c3620, 1.4);
      f2VC.addBox(1.66, 0.18, 0.72, localM(bm, 1.85, f2Y + 0.52, -1.65), 0x882c64);
      f2VC.addBox(0.32, 0.46, 0.72, localM(bm, 2.58, f2Y + 0.72, -1.65), 0x882c64);
      h.colliders.push({ cx: 1.85, cz: -1.65, hx: 0.90, hz: 0.42, minY: floor2Y, maxY: floor2Y + 0.95 });

      const atM = addTable(h, f2VC, f2Wood, bm, 1.75, f2Y + 0.04, 1.35, 0, 1.52, 0.88, 0.80, 0xd8a8c8, floor2Y);
      f2Em.addGeo(tmpSphere, localM(atM, -0.45, 0.98, 0, 0, 0, 0, 0.22, 0.28, 0.22), 0xffe49e);
      // Tailor's mannequin stand with royal azure gown
      f2Wood.addGeo(tmpCyl8, localM(bm, 2.55, f2Y + 0.48, 0.15, 0, 0, 0, 0.10, 0.92, 0.10), 0x5c3820);
      f2VC.addGeo(tmpCone8, localM(bm, 2.55, f2Y + 1.18, 0.15, 0, 0, 0, 0.52, 0.96, 0.52), 0x3582a8);
      h.colliders.push({ cx: 2.55, cz: 0.15, hx: 0.34, hz: 0.34, minY: floor2Y, maxY: floor2Y + 1.75 });
    }

    // Finalize 2F Interior Group (~5 batched meshes!)
    const f2List = [
      [f2Parquet, IM.parquet, false, true],
      [f2Wood, IM.vcWood, false, true],
      [f2VC, IM.vcToon, false, true],
      [f2Rug, IM.rug, false, true],
      [f2Art, IM.art, false, false],
      [f2Em, IM.emissive, false, false],
    ];
    for (let mi = 0; mi < f2List.length; mi++) {
      const [bldr, mat, castS, recvS] = f2List[mi];
      if (!bldr || bldr.count === 0) continue;
      const msh = new T.Mesh(bldr.build(), mat);
      msh.castShadow = castS;
      msh.receiveShadow = recvS;
      h.interior2FGroup.add(msh);
    }

    // Public enterableHouses metadata entry with live doorOpen property!
    h.meta = {
      id,
      idx,
      name,
      role,
      worldX,
      worldZ,
      x: worldX,
      z: worldZ,
      rotY,
      width: w,
      depth: d,
      floors,
      floorY: floor1Y,
      floor1Y,
      floor2Y,
      doorWorldPos: { x: doorCenterWorld.x, y: floor1Y, z: doorCenterWorld.z },
      stairWorldBottom: localToWorld(stairCenterX, 0.04, stairZBot),
      stairWorldTop: localToWorld(stairCenterX, FLOOR_H + 0.04, stairZTop),
      get doorOpen() { return h.door.isOpen; },
      set doorOpen(v) {
        h.door.isOpen = !!v;
        h.door.targetOpen = h.door.isOpen ? 1 : 0;
        doorsDirty = true;
      },
    };

    houses.push(h);
  });

  // Dispose temporary build primitives
  [tmpCyl8, tmpCyl10, tmpCone8, tmpOct, tmpIco, tmpTorus, tmpSphere, tmpBarrel].forEach((g) => g.dispose());

  /* ==========================================================================
   * 7. SHARED INSTANCED ANIMATED HINGED OAK DOORS (2 DRAW CALLS FOR ALL 8 BUILDINGS!)
   * ========================================================================== */
  const doorGeos = buildUnitDoorGeos(T, track);
  const nLeaves = allDoorLeaves.length;
  const doorWoodIM = nLeaves > 0 ? track(new T.InstancedMesh(doorGeos.woodGeo, IM.doorWood, nLeaves)) : null;
  const doorTrimIM = nLeaves > 0 ? track(new T.InstancedMesh(doorGeos.trimGeo, IM.doorTrim, nLeaves)) : null;
  if (doorWoodIM && doorTrimIM) {
    doorWoodIM.name = 'port_hinged_doors_oak';
    doorTrimIM.name = 'port_hinged_doors_trim';
    doorWoodIM.castShadow = true;
    doorWoodIM.receiveShadow = true;
    doorTrimIM.castShadow = false;
    doorTrimIM.receiveShadow = true;
    doorWoodIM.frustumCulled = false;
    doorTrimIM.frustumCulled = false;
    doorTrimIM.instanceMatrix = doorWoodIM.instanceMatrix;
    root.add(doorWoodIM, doorTrimIM);
  }

  let doorsDirty = true;
  const _doorM = new T.Matrix4();
  const _doorP = new T.Vector3();
  const _doorQ = new T.Quaternion();
  const _doorS = new T.Vector3();
  const _upAxis = new T.Vector3(0, 1, 0);

  function updateDoorInstances() {
    if (!doorWoodIM) return;
    for (let i = 0; i < nLeaves; i++) {
      const rec = allDoorLeaves[i];
      const h = rec.house;
      const d = rec.door;
      const lf = rec.leaf;
      if (d.hiddenByCutaway) {
        _doorP.set(d.worldX, d.worldY - 12, d.worldZ);
        _doorQ.identity();
        _doorS.set(0, 0, 0);
      } else {
        const t = d.openT;
        const ease = t * t * (3 - 2 * t);
        const angle = h.rotY + lf.baseRotY + lf.swingDir * DOOR_OPEN_ANGLE * ease;
        const wx = h.worldX + lf.hingeLx * h.cosR + lf.hingeLz * h.sinR;
        const wz = h.worldZ - lf.hingeLx * h.sinR + lf.hingeLz * h.cosR;
        _doorP.set(wx, h.floor1Y, wz);
        _doorQ.setFromAxisAngle(_upAxis, angle);
        _doorS.set(lf.leafW, lf.leafH, 0.11);
      }
      _doorM.compose(_doorP, _doorQ, _doorS);
      doorWoodIM.setMatrixAt(i, _doorM);
    }
    doorWoodIM.instanceMatrix.needsUpdate = true;
    doorsDirty = false;
  }

  /* ==========================================================================
   * 8. PHYSICS, COLLISIONS, FLOOR HEIGHTS, INTERACTION & CAMERA API (0 GC!)
   * ========================================================================== */

  const PORT_BOUND_R = (C.r || 58) + 22;
  const PORT_BOUND_RSQ = PORT_BOUND_R * PORT_BOUND_R;
  const lastPlayerPos = new T.Vector3(NaN, NaN, NaN);
  const lastCamPos = new T.Vector3(NaN, NaN, NaN);
  let activeHouseIdx = -1;

  /**
   * Resolves 2D circle vs oriented-box or cylinder colliders across ALL 8 Starlight Port buildings
   * AND ALL exterior Port structures (City Wall Ring, North Gatehouse, West Postern, Fountain,
   * 6 Market Stalls, Plaza Planters, Quay Hoist & Cargo), using full capsule [p.y, p.y + 1.8] checks.
   * Returns true if p was pushed by any solid obstacle.
   */
  function collideWalls(p, rad = 0.42) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
    const cdx = p.x - C.x;
    const cdz = p.z - C.z;
    if (cdx * cdx + cdz * cdz > PORT_BOUND_RSQ) return false;

    const r = (Number.isFinite(rad) && rad > 0) ? rad : 0.42;
    const r2 = r * r;
    const py = Number.isFinite(p.y) ? p.y : null;
    let anyHit = false;

    for (let pass = 0; pass < 2; pass++) {
      let passMoved = false;

      // 1) All 8 Enterable Buildings (oriented local boxes: walls, closed doors, plinth, furniture, roof)
      for (let i = 0; i < houses.length; i++) {
        const h = houses[i];
        const dx = p.x - h.worldX;
        const dz = p.z - h.worldZ;
        const br = h.boundR + r;
        if (dx * dx + dz * dz > br * br) continue;

        let lx = dx * h.cosR - dz * h.sinR;
        let lz = dx * h.sinR + dz * h.cosR;
        let localMoved = false;
        const cols = h.colliders;

        for (let j = 0; j < cols.length; j++) {
          const c = cols[j];
          if (c.doorRef && c.doorRef.openT >= 0.55) continue;
          if (py !== null) {
            if (py >= c.maxY || py + PLAYER_H <= c.minY) continue;
          } else {
            if (c.minY > h.floor1Y + 2.0) continue;
          }

          const minX = c.cx - c.hx;
          const maxX = c.cx + c.hx;
          const minZ = c.cz - c.hz;
          const maxZ = c.cz + c.hz;
          const qx = lx < minX ? minX : (lx > maxX ? maxX : lx);
          const qz = lz < minZ ? minZ : (lz > maxZ ? maxZ : lz);
          const ox = lx - qx;
          const oz = lz - qz;
          const d2 = ox * ox + oz * oz;

          if (d2 < r2) {
            if (d2 > 1e-10) {
              const dist = Math.sqrt(d2);
              const push = r - dist;
              lx += (ox / dist) * push;
              lz += (oz / dist) * push;
            } else {
              const penX = c.hx - Math.abs(lx - c.cx);
              const penZ = c.hz - Math.abs(lz - c.cz);
              if (penX < penZ) lx += (lx >= c.cx ? 1 : -1) * (penX + r);
              else lz += (lz >= c.cz ? 1 : -1) * (penZ + r);
            }
            localMoved = true;
          }
        }

        if (localMoved) {
          p.x = h.worldX + lx * h.cosR + lz * h.sinR;
          p.z = h.worldZ - lx * h.sinR + lz * h.cosR;
          passMoved = true;
          anyHit = true;
        }
      }

      // 2) Exterior Starlight Port Colliders (City Wall Ring, Gatehouse, West Postern, Fountain, Stalls, Hoist)
      if (staticColliders && staticColliders.length > 0) {
        for (let i = 0; i < staticColliders.length; i++) {
          const c = staticColliders[i];
          if (py !== null) {
            if (py >= c.maxY || py + PLAYER_H <= c.minY) continue;
          } else {
            if (c.minY > baseY + 2.5) continue;
          }

          if (c.kind === 'cyl') {
            const dx = p.x - c.x;
            const dz = p.z - c.z;
            const m = c.r + r;
            const d2 = dx * dx + dz * dz;
            if (d2 < m * m) {
              if (d2 > 1e-10) {
                const dist = Math.sqrt(d2);
                p.x = c.x + (dx / dist) * m;
                p.z = c.z + (dz / dist) * m;
              } else {
                p.x = c.x + m;
              }
              passMoved = true;
              anyHit = true;
            }
          } else {
            // Oriented box in world space
            const dx = p.x - c.x;
            const dz = p.z - c.z;
            const br = c.boundR + r;
            if (dx * dx + dz * dz > br * br) continue;
            let lx = dx * c.cosR - dz * c.sinR;
            let lz = dx * c.sinR + dz * c.cosR;
            const qx = lx < -c.hx ? -c.hx : (lx > c.hx ? c.hx : lx);
            const qz = lz < -c.hz ? -c.hz : (lz > c.hz ? c.hz : lz);
            const ox = lx - qx;
            const oz = lz - qz;
            const d2 = ox * ox + oz * oz;
            if (d2 < r2) {
              if (d2 > 1e-10) {
                const dist = Math.sqrt(d2);
                const push = r - dist;
                lx += (ox / dist) * push;
                lz += (oz / dist) * push;
              } else {
                const penX = c.hx - Math.abs(lx);
                const penZ = c.hz - Math.abs(lz);
                if (penX < penZ) lx += (lx >= 0 ? 1 : -1) * (penX + r);
                else lz += (lz >= 0 ? 1 : -1) * (penZ + r);
              }
              p.x = c.x + lx * c.cosR + lz * c.sinR;
              p.z = c.z - lx * c.sinR + lz * c.cosR;
              passMoved = true;
              anyHit = true;
            }
          }
        }
      }

      if (!passMoved) break;
    }
    return anyHit;
  }

  /**
   * Returns highest walkable floor elevation at world (x, z) reachable from feetY:
   * handles 1F/2F hardwood floors, interior staircases, exterior stone entrance steps,
   * Central Plaza inlaid disc, Harbor Quay stone apron & South Timber Pier!
   */
  function floorHeightAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const plx = x - C.x;
    const plz = z - C.z;
    if (plx * plx + plz * plz > (PORT_BOUND_R + 12) * (PORT_BOUND_R + 12)) return null;

    const hasFeetY = Number.isFinite(feetY);
    let bestY = -Infinity;

    // 1) All 8 Enterable Buildings (steps, 1F floor, stairs, 2F floor)
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const dx = x - h.worldX;
      const dz = z - h.worldZ;
      if (dx * dx + dz * dz > h.boundRSq) continue;

      const maxY = hasFeetY ? (feetY + STEP_UP_MAX) : (h.floor1Y + 1.0);
      const lx = dx * h.cosR - dz * h.sinR;
      const lz = dx * h.sinR + dz * h.cosR;
      const surfs = h.surfaces;

      for (let j = 0; j < surfs.length; j++) {
        const s = surfs[j];
        let y = NaN;
        if (s.kind === 'flat') {
          if (lx < s.minX || lx > s.maxX || lz < s.minZ || lz > s.maxZ) continue;
          if (s.cutMinX !== undefined && lx >= s.cutMinX && lx <= s.cutMaxX && lz >= s.cutMinZ && lz <= s.cutMaxZ) continue;
          y = s.y;
        } else if (s.kind === 'rampZ') {
          if (lx < s.minX || lx > s.maxX) continue;
          const zMin = s.z0 < s.z1 ? s.z0 : s.z1;
          const zMax = s.z0 < s.z1 ? s.z1 : s.z0;
          if (lz < zMin || lz > zMax) continue;
          const denom = s.z1 - s.z0;
          const u = Math.abs(denom) > 1e-5 ? clamp((lz - s.z0) / denom, 0, 1) : 0;
          y = s.y0 + (s.y1 - s.y0) * u;
        }
        if (Number.isFinite(y) && y <= maxY && y > bestY) {
          bestY = y;
        }
      }
    }

    // 2) Central Plaza inlaid octagonal stone paving disc (around local (0, -6))
    const pzd = Math.hypot(plx, plz + 6);
    if (pzd <= 16.6) {
      const py = pzd <= 15.6 ? (baseY + 0.22) : (baseY + 0.14);
      if ((!hasFeetY || py <= feetY + STEP_UP_MAX) && py > bestY) bestY = py;
    }

    // 3) South Harbor Quay apron & Timber Pier + T-head platform
    if (plz >= 29.5 && plz <= 61.0) {
      if ((plz <= 57.4 && Math.abs(plx) <= 2.35) || (plz > 57.4 && Math.abs(plx) <= 4.35)) {
        const py = plz > 57.4 ? (baseY + 0.36) : (baseY + 0.35);
        if ((!hasFeetY || py <= feetY + STEP_UP_MAX) && py > bestY) bestY = py;
      }
    } else if (plz >= 25.5 && plz < 29.5 && Math.abs(plx) <= 10.5) {
      const py = baseY + 0.22;
      if ((!hasFeetY || py <= feetY + STEP_UP_MAX) && py > bestY) bestY = py;
    }

    return bestY > -1e8 ? bestY : null;
  }

  function findHouseInternal(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const hasY = Number.isFinite(feetY);
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const dx = x - h.worldX;
      const dz = z - h.worldZ;
      if (dx * dx + dz * dz > h.boundRSq) continue;
      if (hasY && (feetY < h.floor1Y - 0.55 || feetY > h.floor2Y + FLOOR_H + 0.25)) continue;

      const lx = dx * h.cosR - dz * h.sinR;
      const lz = dx * h.sinR + dz * h.cosR;
      const ib = h.insideBounds;
      const maxZ = h.door.openT > 0.35 ? ib.maxZ : (h.d * 0.5 - WALL_T + 0.12);
      if (lx >= ib.minX && lx <= ib.maxX && lz >= ib.minZ && lz <= maxZ) {
        return h;
      }
    }
    return null;
  }

  /**
   * Returns the house descriptor object if (x, z, feetY) is inside one of the 8 Starlight Port
   * buildings, else null.
   */
  function houseAt(x, z, feetY) {
    if (x && typeof x === 'object') {
      const h = findHouseInternal(x.x, x.z, x.y);
      return h ? h.meta : null;
    }
    const h = findHouseInternal(x, z, feetY);
    return h ? h.meta : null;
  }

  function isIndoor(pos) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    return findHouseInternal(pos.x, pos.z, pos.y) !== null;
  }

  function findNearestInteractable(pos, faceYaw) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return null;
    const cdx = pos.x - C.x;
    const cdz = pos.z - C.z;
    if (cdx * cdx + cdz * cdz > PORT_BOUND_RSQ) return null;

    const hasFace = Number.isFinite(faceYaw);
    const fx = hasFace ? Math.sin(faceYaw) : 0;
    const fz = hasFace ? Math.cos(faceYaw) : 0;
    const py = Number.isFinite(pos.y) ? pos.y : null;

    let best = null;
    let bestScore = Infinity;

    // 1) All 8 Building Hinged Doors
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const d = h.door;
      const dx = d.worldX - pos.x;
      const dz = d.worldZ - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > DOOR_INTERACT_DIST) continue;
      if (py !== null && Math.abs(py - d.worldY) > 2.2) continue;

      let score = dist;
      if (hasFace && dist > 1e-4) score -= ((dx * fx + dz * fz) / dist) * 0.65;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'door', house: h, door: d };
      }
    }

    // 2) Interior [E] Interactive Stations (checked when player is inside that building!)
    const inHouse = findHouseInternal(pos.x, pos.z, py);
    if (inHouse) {
      for (let j = 0; j < inHouse.stations.length; j++) {
        const st = inHouse.stations[j];
        const dx = st.worldX - pos.x;
        const dz = st.worldZ - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > STATION_INTERACT_DIST) continue;
        if (py !== null && Math.abs(py - (st.worldY - 0.8)) > 2.0) continue;

        let score = dist - 0.15; // slight priority for interior station when standing right at it
        if (hasFace && dist > 1e-4) score -= ((dx * fx + dz * fz) / dist) * 0.55;
        if (score < bestScore) {
          bestScore = score;
          best = { kind: 'station', house: inHouse, station: st };
        }
      }
    }

    return best;
  }

  function getInteractPrompt(pos, faceYaw) {
    const found = findNearestInteractable(pos, faceYaw);
    if (!found) return null;
    if (found.kind === 'door') {
      const action = found.door.isOpen ? 'Close Door' : 'Open Door';
      return {
        prompt: `[E] ${action} \u00b7 ${found.house.name}`,
        type: 'door',
        target: found.house.meta,
      };
    }
    const st = found.station;
    return {
      prompt: `[E] ${st.label}`,
      type: st.type,
      target: st,
    };
  }

  function interact(pos, faceYaw) {
    const found = findNearestInteractable(pos, faceYaw);
    if (!found) return null;
    if (found.kind === 'door') {
      const d = found.door;
      d.isOpen = !d.isOpen;
      d.targetOpen = d.isOpen ? 1 : 0;
      doorsDirty = true;
      return {
        handled: true,
        message: d.isOpen
          ? `Opened ${found.house.name} door.`
          : `Closed ${found.house.name} door.`,
        type: 'door',
      };
    }
    const st = found.station;
    const res = {
      handled: true,
      message: st.message,
      type: st.type,
    };
    if (st.hpDelta > 0) res.hpDelta = st.hpDelta;
    if (st.stDelta > 0) res.stDelta = st.stDelta;
    return res;
  }

  /* ==========================================================================
   * 9. CAMERA WALL-CLAMP CONSTRAINT (SUPPORTS BOTH (lookPos, camPos) & (eye, focus, dt, player))
   * ========================================================================== */
  const _camRay = new T.Ray();
  const _camBox = new T.Box3();
  const _camHit = new T.Vector3();
  let camBoomLimit = Infinity;

  function constrainCamera(arg0, arg1, dt, playerArg) {
    if (!arg0 || !arg1 || !Number.isFinite(arg0.x) || !Number.isFinite(arg1.x)) return;

    // Disambiguate calling convention:
    //   Convention A (brief contract): constrainCamera(lookPos, camPos)
    //   Convention B (village style):  constrainCamera(eye, focus, dt, player)
    let focus = arg0;
    let eye = arg1;
    const refPlayer = (playerArg && Number.isFinite(playerArg.x))
      ? playerArg
      : (Number.isFinite(lastPlayerPos.x) ? lastPlayerPos : null);

    if (typeof dt === 'number') {
      if (refPlayer) {
        const d0 = Math.hypot(arg0.x - refPlayer.x, arg0.z - refPlayer.z);
        const d1 = Math.hypot(arg1.x - refPlayer.x, arg1.z - refPlayer.z);
        if (d0 > d1 + 0.35) {
          eye = arg0;
          focus = arg1;
        }
      } else {
        eye = arg0;
        focus = arg1;
      }
    } else if (refPlayer) {
      const d0 = Math.hypot(arg0.x - refPlayer.x, arg0.z - refPlayer.z);
      const d1 = Math.hypot(arg1.x - refPlayer.x, arg1.z - refPlayer.z);
      if (d0 > d1 + 0.75) {
        eye = arg0;
        focus = arg1;
      }
    }

    lastCamPos.copy(eye);

    const cdx = focus.x - C.x;
    const cdz = focus.z - C.z;
    if (cdx * cdx + cdz * cdz > (PORT_BOUND_R + 18) * (PORT_BOUND_R + 18)) {
      camBoomLimit = Infinity;
      return;
    }

    const length = eye.distanceTo(focus);
    if (length < 0.12) return;

    const vx = (eye.x - focus.x) / length;
    const vy = (eye.y - focus.y) / length;
    const vz = (eye.z - focus.z) / length;
    const pRef = refPlayer || focus;
    const activeH = findHouseInternal(pRef.x, pRef.z, pRef.y);

    let limit = length;

    // 1) Test against solid building walls (skip walls cut away for active indoor house!)
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const dx = focus.x - h.worldX;
      const dz = focus.z - h.worldZ;
      const maxR = length + h.boundR;
      if (dx * dx + dz * dz > maxR * maxR) continue;

      const isActive = activeH && activeH.idx === h.idx;
      _camRay.origin.set(dx * h.cosR - dz * h.sinR, focus.y, dx * h.sinR + dz * h.cosR);
      _camRay.direction.set(vx * h.cosR - vz * h.sinR, vy, vx * h.sinR + vz * h.cosR);

      for (let j = 0; j < h.colliders.length; j++) {
        const b = h.colliders[j];
        if (!b.isWall && !b.isRoof) continue;
        if (b.doorRef && b.doorRef.openT > 0.65) continue;
        // Skip roof & front wall of active house (they are smoothly cut away!)
        if (isActive && (b.isRoof || b.isFront)) continue;
        _camBox.min.set(b.cx - b.hx - 0.10, b.minY, b.cz - b.hz - 0.10);
        _camBox.max.set(b.cx + b.hx + 0.10, b.maxY + 0.10, b.cz + b.hz + 0.10);
        if (_camRay.intersectBox(_camBox, _camHit)) {
          const hitDist = _camHit.distanceTo(_camRay.origin);
          if (hitDist > 0.15 && hitDist < limit) {
            limit = Math.max(0.35, hitDist - 0.12);
          }
        }
      }
    }

    // 2) Test against exterior city walls & gatehouse
    if (staticColliders && staticColliders.length > 0) {
      for (let i = 0; i < staticColliders.length; i++) {
        const c = staticColliders[i];
        if (c.kind !== 'obb' || !c.isWall) continue;
        const dx = focus.x - c.x;
        const dz = focus.z - c.z;
        const maxR = length + c.boundR;
        if (dx * dx + dz * dz > maxR * maxR) continue;
        _camRay.origin.set(dx * c.cosR - dz * c.sinR, focus.y, dx * c.sinR + dz * c.cosR);
        _camRay.direction.set(vx * c.cosR - vz * c.sinR, vy, vx * c.sinR + vz * c.cosR);
        _camBox.min.set(-c.hx - 0.10, c.minY, -c.hz - 0.10);
        _camBox.max.set( c.hx + 0.10, c.maxY + 0.10, c.hz + 0.10);
        if (_camRay.intersectBox(_camBox, _camHit)) {
          const hitDist = _camHit.distanceTo(_camRay.origin);
          if (hitDist > 0.15 && hitDist < limit) {
            limit = Math.max(0.40, hitDist - 0.12);
          }
        }
      }
    }

    if (typeof dt === 'number' && Number.isFinite(dt) && dt > 0) {
      if (limit < length) camBoomLimit = Math.min(camBoomLimit, limit);
      if (camBoomLimit < limit) camBoomLimit = lerp(camBoomLimit, limit, 1 - Math.exp(-12 * dt));
      if (camBoomLimit >= length - 0.005) {
        camBoomLimit = Infinity;
      } else {
        eye.lerp(focus, 1 - camBoomLimit / length);
      }
    } else if (limit < length - 0.005) {
      eye.lerp(focus, 1 - limit / length);
    }
  }

  /* ==========================================================================
   * 10. PER-FRAME UPDATE (DOOR SWING, SIMS-STYLE CUTAWAY & WARM INDOOR LIGHT)
   * ========================================================================== */

  function update(dt, t, playerPos, night = 0) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    const safeT = Number.isFinite(t) ? t : 0;
    const hasPlayer = !!(playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z));
    if (hasPlayer) {
      lastPlayerPos.set(playerPos.x, Number.isFinite(playerPos.y) ? playerPos.y : baseY, playerPos.z);
    }

    // 1) Advance hinged door swing animations smoothly (0 -> 1 -> 102 deg inward)
    for (let i = 0; i < houses.length; i++) {
      const d = houses[i].door;
      if (d.openT !== d.targetOpen) {
        const step = safeDt * DOOR_ANIM_SPEED;
        if (d.openT < d.targetOpen) d.openT = Math.min(d.targetOpen, d.openT + step);
        else d.openT = Math.max(d.targetOpen, d.openT - step);
        doorsDirty = true;
      }
    }

    // 2) Sims-Style Automatic Roof, Upper-Floor & Camera-Facing Front-Wall Cutaway
    const activeH = hasPlayer ? findHouseInternal(playerPos.x, playerPos.z, playerPos.y) : null;
    activeHouseIdx = activeH ? activeH.idx : -1;
    const hasCam = Number.isFinite(lastCamPos.x) && Number.isFinite(lastCamPos.z);

    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const isActive = (i === activeHouseIdx);

      let intNear = true;
      if (hasPlayer) {
        const dx = playerPos.x - h.worldX;
        const dz = playerPos.z - h.worldZ;
        intNear = (dx * dx + dz * dz) <= INTERIOR_PEEK_DIST_SQ;
      }

      if (isActive) {
        // Player is INSIDE this building: hide full roof/upper shell, reveal cutaway + interior!
        if (h.extClosedGroup.visible) h.extClosedGroup.visible = false;
        if (!h.cutaway1FGroup.visible) h.cutaway1FGroup.visible = true;
        if (!h.interior1FGroup.visible) h.interior1FGroup.visible = true;

        // Camera-aware cutaway (defaults to hiding front wall when camera hasn't registered yet)
        let hideF = true, hideB = false, hideL = false, hideR = false;
        if (hasCam) {
          const pDx = playerPos.x - h.worldX;
          const pDz = playerPos.z - h.worldZ;
          const plyLX = pDx * h.cosR - pDz * h.sinR;
          const plyLZ = pDx * h.sinR + pDz * h.cosR;
          const cDx = lastCamPos.x - h.worldX;
          const cDz = lastCamPos.z - h.worldZ;
          const camLX = cDx * h.cosR - cDz * h.sinR;
          const camLZ = cDx * h.sinR + cDz * h.cosR;
          const vx = camLX - plyLX;
          const vz = camLZ - plyLZ;
          hideF = (vz > 0.15) || (camLZ > h.d * 0.5 - 0.35);
          hideB = (vz < -0.15) || (camLZ < -h.d * 0.5 + 0.35);
          hideL = (vx < -0.15) || (camLX < -h.w * 0.5 + 0.35);
          hideR = (vx > 0.15) || (camLX > h.w * 0.5 - 0.35);
        }

        h.cutWalls1F.F.visible = !hideF;
        h.cutWalls1F.B.visible = !hideB;
        h.cutWalls1F.L.visible = !hideL;
        h.cutWalls1F.R.visible = !hideR;

        if (h.door.hiddenByCutaway !== hideF) {
          h.door.hiddenByCutaway = hideF;
          doorsDirty = true;
        }

        // Reveal 2F floor & 2F furnishings once player climbs the interior staircase!
        const show2F = Number.isFinite(playerPos.y) && (playerPos.y >= h.floor1Y + 1.35);
        if (h.interior2FGroup.visible !== show2F) h.interior2FGroup.visible = show2F;
        if (show2F) {
          h.cutWalls2F.F.visible = !hideF;
          h.cutWalls2F.B.visible = !hideB;
          h.cutWalls2F.L.visible = !hideL;
          h.cutWalls2F.R.visible = !hideR;
        }
      } else {
        // Player is OUTSIDE: full exterior shell visible; peek 1F interior cleanly through open doorway!
        if (!h.extClosedGroup.visible) h.extClosedGroup.visible = true;
        if (h.cutaway1FGroup.visible) h.cutaway1FGroup.visible = false;
        if (h.interior2FGroup.visible) h.interior2FGroup.visible = false;

        const showPeek1F = intNear && h.door.openT > 0.01;
        if (h.interior1FGroup.visible !== showPeek1F) h.interior1FGroup.visible = showPeek1F;

        if (h.door.hiddenByCutaway) {
          h.door.hiddenByCutaway = false;
          doorsDirty = true;
        }
      }
    }

    if (doorsDirty) updateDoorInstances();

    // 3) Single budgeted warm interior lantern PointLight tracks the active building
    if (activeH) {
      const on2F = Number.isFinite(playerPos.y) && (playerPos.y >= activeH.floor1Y + 1.35);
      const lightY = (on2F ? activeH.floor2Y : activeH.floor1Y) + 2.35;
      indoorLight.position.set(activeH.worldX, lightY, activeH.worldZ);
      const flick = 0.94 + 0.06 * Math.sin(safeT * 6.4);
      const nf = clamp(Number.isFinite(night) ? night : 0, 0, 1);
      indoorLight.intensity = lerp(1.55, 2.35, nf) * flick;
    } else if (indoorLight.intensity !== 0) {
      indoorLight.intensity = 0;
    }

    // Return activeHouseIdx so city_port.js can hide the active building's weathervane during cutaway
    return activeHouseIdx;
  }

  // Initialize door instances on frame 0
  updateDoorInstances();

  const enterableHouses = houses.map((h) => h.meta);

  return {
    enterableHouses,
    collideWalls,
    floorHeightAt,
    floorAt: floorHeightAt,
    houseAt,
    isIndoor,
    getInteractPrompt,
    interact,
    constrainCamera,
    update,
    get activeHouseIdx() { return activeHouseIdx; },
  };
}
