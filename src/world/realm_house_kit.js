// Shared low-draw-call enterable house, animated door, solid 4-wall/octagonal OBB collider,
// Sims-style roof cutaway, camera constraint, and lush themed interior streaming kit
// for all 7 dry outer realms (Snow, Rice, Pirate, Forest, Meadow, Celestia, Egypt).
// Designed to keep every realm strictly within the <= 75 draw-call budget (typically +3..+5 DCs).

/* ===== MATH & GEOMETRY UTILITIES ===== */

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function sanitizeGeometry(THREE, geo) {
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
        nor.setXYZ(i, 0, 1, 0);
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

export function paintSolidColor(THREE, geo, hex, shadeY = false) {
  const c = new THREE.Color(hex);
  const pos = geo.attributes.position;
  const count = pos.count;
  const arr = new Float32Array(count * 3);
  let yMin = Infinity;
  let yMax = -Infinity;
  if (shadeY) {
    for (let i = 0; i < count; i++) {
      const y = pos.getY(i);
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
  }
  const span = Math.max(1e-4, yMax - yMin);
  for (let i = 0; i < count; i++) {
    const k = shadeY ? (0.82 + 0.24 * clamp((pos.getY(i) - yMin) / span, 0, 1)) : 1.0;
    arr[i * 3] = clamp(c.r * k, 0, 1);
    arr[i * 3 + 1] = clamp(c.g * k, 0, 1);
    arr[i * 3 + 2] = clamp(c.b * k, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function mergeColoredGeometries(THREE, parts) {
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
  if (totalVerts === 0) {
    const empty = new THREE.BufferGeometry();
    empty.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0]), 3));
    empty.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    empty.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2));
    empty.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]), 3));
    return sanitizeGeometry(THREE, empty);
  }
  const posArr = new Float32Array(totalVerts * 3);
  const norArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const colArr = new Float32Array(totalVerts * 3);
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
    offset += c;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return sanitizeGeometry(THREE, merged);
}

const _tmpMat = { m: null, p: null, q: null, e: null, s: null };
function getScratch(THREE) {
  if (!_tmpMat.m) {
    _tmpMat.m = new THREE.Matrix4();
    _tmpMat.p = new THREE.Vector3();
    _tmpMat.q = new THREE.Quaternion();
    _tmpMat.e = new THREE.Euler(0, 0, 0, 'XYZ');
    _tmpMat.s = new THREE.Vector3(1, 1, 1);
  }
  return _tmpMat;
}

export function pushColoredPart(THREE, list, geo, opts = {}) {
  const g = geo.clone();
  if (opts.color !== undefined) {
    paintSolidColor(THREE, g, opts.color, Boolean(opts.shadeY));
  }
  const sc = getScratch(THREE);
  sc.p.set(opts.x || 0, opts.y || 0, opts.z || 0);
  sc.e.set(opts.rx || 0, opts.ry || 0, opts.rz || 0, 'XYZ');
  sc.q.setFromEuler(sc.e);
  sc.s.set(
    opts.sx != null ? opts.sx : 1,
    opts.sy != null ? opts.sy : 1,
    opts.sz != null ? opts.sz : 1
  );
  sc.m.compose(sc.p, sc.q, sc.s);
  g.applyMatrix4(sc.m);
  list.push(g);
}

function addBox(THREE, list, w, h, d, opts) {
  const g = new THREE.BoxGeometry(w, h, d);
  pushColoredPart(THREE, list, g, opts);
  g.dispose();
}

function addCyl(THREE, list, rt, rb, h, segs, opts) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  pushColoredPart(THREE, list, g, opts);
  g.dispose();
}

function addCone(THREE, list, r, h, segs, opts) {
  const g = new THREE.ConeGeometry(r, h, segs);
  pushColoredPart(THREE, list, g, opts);
  g.dispose();
}

function addOcta(THREE, list, r, opts) {
  const g = new THREE.OctahedronGeometry(r, 0);
  pushColoredPart(THREE, list, g, opts);
  g.dispose();
}

function addTorus(THREE, list, r, tube, rSegs, tSegs, opts) {
  const g = new THREE.TorusGeometry(r, tube, rSegs, tSegs);
  pushColoredPart(THREE, list, g, opts);
  g.dispose();
}

function addSphere(THREE, list, r, wSegs, hSegs, opts) {
  const g = new THREE.SphereGeometry(r, wSegs, hSegs);
  pushColoredPart(THREE, list, g, opts);
  g.dispose();
}

/* ===== REUSABLE HOLLOW WALL BUILDER FOR REALMS ===== */

/**
 * Emits hollow 4-wall architectural box parts (with front doorway cutout on local +Z
 * or specified doorFace) into an existing uncolored part list, transformed by (ox, oy, oz, yaw, sc).
 */
export function appendHollowWallBoxParts(THREE, list, cfg) {
  const {
    w, h, d,
    wallT = 0.42,
    doorW = 1.9,
    doorH = 2.85,
    doorFace = '+z', // '+z' | '-x' | '+x' | '-z'
    doorOffset = 0,
    localX = 0,
    localY = 0, // bottom of walls in local building space
    localZ = 0,
    ox = 0, oy = 0, oz = 0,
    yaw = 0,
    sc = 1,
    color = undefined,
    includeFloor = false,
    floorT = 0.16,
  } = cfg;

  const parts = [];
  const hx = w * 0.5;
  const hz = d * 0.5;
  const ht = wallT * 0.5;

  function emitWall(cx, cy, cz, sx, sy, sz) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    g.translate(cx, cy, cz);
    parts.push(g);
  }

  function emitSlottedFaceZ(zPos) {
    const leftEnd = doorOffset - doorW * 0.5;
    const rightStart = doorOffset + doorW * 0.5;
    const leftW = leftEnd - (-hx);
    const rightW = hx - rightStart;
    if (leftW > 0.05) emitWall(-hx + leftW * 0.5, h * 0.5, zPos, leftW, h, wallT);
    if (rightW > 0.05) emitWall(rightStart + rightW * 0.5, h * 0.5, zPos, rightW, h, wallT);
    const lintelH = h - doorH;
    if (lintelH > 0.05) emitWall(doorOffset, doorH + lintelH * 0.5, zPos, doorW + 0.04, lintelH, wallT);
  }

  function emitSlottedFaceX(xPos) {
    const leftEnd = doorOffset - doorW * 0.5;
    const rightStart = doorOffset + doorW * 0.5;
    const leftW = leftEnd - (-hz);
    const rightW = hz - rightStart;
    if (leftW > 0.05) emitWall(xPos, h * 0.5, -hz + leftW * 0.5, wallT, h, leftW);
    if (rightW > 0.05) emitWall(xPos, h * 0.5, rightStart + rightW * 0.5, wallT, h, rightW);
    const lintelH = h - doorH;
    if (lintelH > 0.05) emitWall(xPos, doorH + lintelH * 0.5, doorOffset, wallT, lintelH, doorW + 0.04);
  }

  // +Z wall
  if (doorFace === '+z') emitSlottedFaceZ(hz - ht);
  else emitWall(0, h * 0.5, hz - ht, w, h, wallT);

  // -Z wall
  if (doorFace === '-z') emitSlottedFaceZ(-hz + ht);
  else emitWall(0, h * 0.5, -hz + ht, w, h, wallT);

  // +X wall
  if (doorFace === '+x') emitSlottedFaceX(hx - ht);
  else emitWall(hx - ht, h * 0.5, 0, wallT, h, d - wallT * 2 + 0.04);

  // -X wall
  if (doorFace === '-x') emitSlottedFaceX(-hx + ht);
  else emitWall(-hx + ht, h * 0.5, 0, wallT, h, d - wallT * 2 + 0.04);

  if (includeFloor) {
    emitWall(0, floorT * 0.5, 0, w - 0.12, floorT, d - 0.12);
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'XYZ'));
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const lxS = localX * sc;
  const lzS = localZ * sc;
  const wx = ox + lxS * cosY + lzS * sinY;
  const wz = oz - lxS * sinY + lzS * cosY;
  const wy = oy + localY * sc;
  m.compose(new THREE.Vector3(wx, wy, wz), q, new THREE.Vector3(sc, sc, sc));

  for (let i = 0; i < parts.length; i++) {
    const g = parts[i];
    if (color !== undefined) paintSolidColor(THREE, g, color, false);
    g.applyMatrix4(m);
    list.push(g);
  }
}

/* ===== DOOR LEAF GEOMETRY BUILDER (1 DRAW CALL PER REALM VIA INSTANCEDMESH) ===== */

function buildDoorLeafGeometry(THREE, theme) {
  const parts = [];
  // Unit door leaf: width = 1.0 (x in [0, 1] so pivot is right at x = 0 hinge edge!),
  // height = 1.0 (y in [0, 1]), thickness = 0.12 (z centered at 0).
  const isShoji = theme === 'rice' || theme === 'forest';
  const isCrystal = theme === 'celestia';

  if (isShoji) {
    const frameCol = theme === 'rice' ? 0x5c361c : 0x3b2618;
    const paperCol = theme === 'rice' ? 0xf6e7c4 : 0xf2f0df;
    const kickCol = theme === 'rice' ? 0x7b4c28 : 0x4e3522;
    // Outer stile & rail frame
    addBox(THREE, parts, 0.10, 1.0, 0.10, { x: 0.05, y: 0.5, color: frameCol });
    addBox(THREE, parts, 0.10, 1.0, 0.10, { x: 0.95, y: 0.5, color: frameCol });
    addBox(THREE, parts, 1.0, 0.08, 0.10, { x: 0.5, y: 0.96, color: frameCol });
    addBox(THREE, parts, 1.0, 0.24, 0.10, { x: 0.5, y: 0.12, color: kickCol });
    // Paper screen backing
    addBox(THREE, parts, 0.84, 0.72, 0.04, { x: 0.5, y: 0.58, color: paperCol });
    // Delicate kumiko lattice bars
    for (let i = 1; i <= 3; i++) {
      addBox(THREE, parts, 0.84, 0.025, 0.075, { x: 0.5, y: 0.24 + i * 0.18, color: frameCol });
    }
    addBox(THREE, parts, 0.03, 0.72, 0.075, { x: 0.36, y: 0.58, color: frameCol });
    addBox(THREE, parts, 0.03, 0.72, 0.075, { x: 0.64, y: 0.58, color: frameCol });
    // Dark recessed pull handle
    addBox(THREE, parts, 0.07, 0.11, 0.12, { x: 0.84, y: 0.44, color: 0x261a12 });
  } else if (isCrystal) {
    // Gilded ivory-and-sapphire Celestia sanctuary leaf
    addBox(THREE, parts, 1.0, 1.0, 0.11, { x: 0.5, y: 0.5, color: 0xf4ede0, shadeY: true });
    addBox(THREE, parts, 0.09, 1.0, 0.14, { x: 0.045, y: 0.5, color: 0xffd56c });
    addBox(THREE, parts, 0.09, 1.0, 0.14, { x: 0.955, y: 0.5, color: 0xffd56c });
    addBox(THREE, parts, 1.0, 0.08, 0.14, { x: 0.5, y: 0.96, color: 0xffd56c });
    addBox(THREE, parts, 1.0, 0.09, 0.14, { x: 0.5, y: 0.045, color: 0xffd56c });
    // Starlight glass inlay panels
    addBox(THREE, parts, 0.66, 0.42, 0.13, { x: 0.5, y: 0.68, color: 0x62d8ff });
    addBox(THREE, parts, 0.66, 0.28, 0.13, { x: 0.5, y: 0.25, color: 0x3b589c });
    addOcta(THREE, parts, 0.036, { x: 0.86, y: 0.46, z: 0.075, sx: 0.85, sy: 0.55, sz: 0.72, color: 0xffe488 });
    addOcta(THREE, parts, 0.036, { x: 0.86, y: 0.46, z: -0.075, sx: 0.85, sy: 0.55, sz: 0.72, color: 0xffe488 });
  } else {
    // Heavy plank timber door (Snow Nordic pine / Pirate oak / Meadow millhouse oak)
    const plankA = theme === 'snow' ? 0x613d26 : theme === 'meadow' ? 0x7a4e2b : 0x763b24;
    const plankB = theme === 'snow' ? 0x4f301d : theme === 'meadow' ? 0x694222 : 0x612f1d;
    const strapCol = theme === 'pirate' ? 0x263248 : 0x2d323a;
    const handleCol = 0xf4c44e;
    for (let i = 0; i < 4; i++) {
      addBox(THREE, parts, 0.245, 0.98, 0.10, {
        x: 0.125 + i * 0.25,
        y: 0.5,
        color: i % 2 === 0 ? plankA : plankB,
        shadeY: true,
      });
    }
    // Crossbrace & iron hinge straps
    addBox(THREE, parts, 0.98, 0.08, 0.13, { x: 0.5, y: 0.82, color: strapCol });
    addBox(THREE, parts, 0.98, 0.08, 0.13, { x: 0.5, y: 0.22, color: strapCol });
    addBox(THREE, parts, 0.09, 1.0, 0.12, { x: 0.045, y: 0.5, color: plankB });
    addBox(THREE, parts, 0.09, 1.0, 0.12, { x: 0.955, y: 0.5, color: plankB });
    // Slim proportional brass doorknob on both sides (never oversized when scaled to leafW x leafH!)
    addSphere(THREE, parts, 0.032, 6, 5, { x: 0.87, y: 0.45, z: 0.075, sx: 0.82, sy: 0.54, sz: 0.72, color: handleCol });
    addSphere(THREE, parts, 0.032, 6, 5, { x: 0.87, y: 0.45, z: -0.075, sx: 0.82, sy: 0.54, sz: 0.72, color: handleCol });
  }

  const merged = mergeColoredGeometries(THREE, parts);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

/* ===== LUSH THEMED INTERIOR BUILDERS (2 MESHES PER THEME: SOLID + GLOW!) ===== */

function buildSnowChaletInterior(THREE) {
  const solid = [];
  const glow = [];

  // Normalized for ~8.4m (X) x 7.8m (Z) interior (door on +Z at z = +3.9, hearth on back -Z at z = -3.4)
  // 1. Warm honey-oak floorboards + flush Nordic rug + flush fur hearth rug (aligned to floorAt!)
  addBox(THREE, solid, 8.6, 0.10, 8.0, { y: 0.05, color: 0x7c5030 });
  addBox(THREE, solid, 4.8, 0.02, 4.2, { x: 0, y: 0.11, z: 0.2, color: 0x8f282a });
  addBox(THREE, solid, 4.2, 0.022, 3.6, { x: 0, y: 0.114, z: 0.2, color: 0xe7d2a8 });
  addBox(THREE, solid, 3.4, 0.024, 2.8, { x: 0, y: 0.118, z: 0.2, color: 0x9c2e30 });
  // Fur hearth pelt rug near fireplace (ultra-flush so shoes sit crisply on top!)
  addCyl(THREE, solid, 1.45, 1.55, 0.02, 10, { x: 0, y: 0.116, z: -2.0, sx: 1.35, sz: 0.85, color: 0xdcd7cf });
  addCyl(THREE, solid, 1.05, 1.15, 0.022, 10, { x: 0, y: 0.120, z: -2.0, sx: 1.25, sz: 0.78, color: 0xefeae2 });

  // 2. Blazing Cobblestone Nordic Hearth (back -Z wall)
  addBox(THREE, solid, 2.9, 0.34, 1.35, { x: 0, y: 0.17, z: -3.15, color: 0x626b78, shadeY: true });
  addBox(THREE, solid, 0.65, 2.45, 1.15, { x: -1.12, y: 1.38, z: -3.22, color: 0x6d7786, shadeY: true });
  addBox(THREE, solid, 0.65, 2.45, 1.15, { x: 1.12, y: 1.38, z: -3.22, color: 0x6d7786, shadeY: true });
  addBox(THREE, solid, 2.9, 1.35, 1.15, { x: 0, y: 2.95, z: -3.22, color: 0x5d6776, shadeY: true });
  addBox(THREE, solid, 1.85, 2.1, 0.32, { x: 0, y: 1.2, z: -3.65, color: 0x2c2725 });
  // Heavy carved oak mantel beam
  addBox(THREE, solid, 3.25, 0.24, 1.38, { x: 0, y: 2.52, z: -3.15, color: 0x4b2c19 });
  // Stacked firewood logs in hearth
  addCyl(THREE, solid, 0.13, 0.15, 1.05, 6, { x: 0, y: 0.44, z: -3.18, rz: Math.PI * 0.5, color: 0x4a2a16 });
  addCyl(THREE, solid, 0.12, 0.13, 0.95, 6, { x: 0.08, y: 0.56, z: -3.26, ry: 0.35, rz: Math.PI * 0.5, color: 0x3b2112 });
  // Crackling glowing hearth fire & embers!
  addOcta(THREE, glow, 0.48, { x: 0, y: 0.88, z: -3.16, sy: 1.55, color: 0xff6e1a });
  addOcta(THREE, glow, 0.34, { x: -0.26, y: 0.78, z: -3.12, sy: 1.45, color: 0xffaa28 });
  addOcta(THREE, glow, 0.32, { x: 0.26, y: 0.80, z: -3.14, sy: 1.4, color: 0xffd24a });
  addBox(THREE, glow, 1.15, 0.14, 0.55, { x: 0, y: 0.38, z: -3.16, color: 0xff4c12 });
  // Mantel candlesticks & shield crest
  for (const sx of [-1.05, 1.05]) {
    addCyl(THREE, solid, 0.07, 0.11, 0.30, 6, { x: sx, y: 2.78, z: -2.92, color: 0xc89a3c });
    addOcta(THREE, glow, 0.08, { x: sx, y: 3.04, z: -2.92, sy: 1.7, color: 0xffe478 });
  }
  addCyl(THREE, solid, 0.62, 0.62, 0.10, 10, { x: 0, y: 3.25, z: -2.62, rx: Math.PI * 0.5, color: 0x8f282a });
  addCyl(THREE, solid, 0.22, 0.22, 0.13, 8, { x: 0, y: 3.25, z: -2.60, rx: Math.PI * 0.5, color: 0xdca84a });

  // 3. Carved Oak Mead Banquet Table & Benches (center)
  addBox(THREE, solid, 2.35, 0.14, 1.35, { x: 0, y: 0.88, z: 0.25, color: 0x6b4124, shadeY: true });
  for (const sx of [-0.95, 0.95]) {
    addBox(THREE, solid, 0.18, 0.84, 1.05, { x: sx, y: 0.44, z: 0.25, color: 0x4f2e18 });
  }
  // Wooden benches flanking the banquet table
  addBox(THREE, solid, 2.05, 0.10, 0.38, { x: 0, y: 0.48, z: -0.68, color: 0x633c20 });
  addBox(THREE, solid, 2.05, 0.10, 0.38, { x: 0, y: 0.48, z: 1.18, color: 0x633c20 });
  // Pewter mead tankards, wooden platter & table candelabra
  for (const [tx, tz] of [[-0.72, 0.0], [0.68, 0.45], [-0.45, 0.55]]) {
    addCyl(THREE, solid, 0.09, 0.11, 0.22, 7, { x: tx, y: 1.06, z: tz, color: 0xaab4c0 });
  }
  addCyl(THREE, solid, 0.32, 0.28, 0.06, 10, { x: 0.12, y: 0.98, z: 0.22, color: 0xc29258 });
  addCyl(THREE, solid, 0.06, 0.08, 0.22, 6, { x: -0.15, y: 1.06, z: 0.25, color: 0xf6eed6 });
  addOcta(THREE, glow, 0.065, { x: -0.15, y: 1.24, z: 0.25, sy: 1.6, color: 0xffe478 });

  // 4. Carved Nordic Timber Bed (right +X wall)
  addBox(THREE, solid, 1.65, 0.48, 2.45, { x: 2.95, y: 0.34, z: -1.45, color: 0x56331c, shadeY: true });
  addBox(THREE, solid, 1.72, 1.18, 0.18, { x: 2.95, y: 0.68, z: -2.65, color: 0x472916 });
  addBox(THREE, solid, 1.48, 0.26, 2.22, { x: 2.95, y: 0.68, z: -1.45, color: 0xefe6d4 });
  addBox(THREE, solid, 1.52, 0.22, 1.55, { x: 2.95, y: 0.76, z: -1.10, color: 0x9b2c2e });
  addBox(THREE, solid, 1.48, 0.08, 0.55, { x: 2.95, y: 0.88, z: -0.75, color: 0xd9d1c2 }); // fur throw
  addBox(THREE, solid, 0.62, 0.18, 0.42, { x: 2.62, y: 0.88, z: -2.25, color: 0xf8f3e8 });
  addBox(THREE, solid, 0.62, 0.18, 0.42, { x: 3.28, y: 0.88, z: -2.25, color: 0xf8f3e8 });

  // 5. Mead Kegs, Timber Shelving & Fur Pelts (left -X wall)
  addBox(THREE, solid, 0.62, 2.2, 2.25, { x: -3.55, y: 1.15, z: -1.4, color: 0x55341d, shadeY: true });
  for (let s = 0; s < 3; s++) {
    addBox(THREE, solid, 0.56, 0.08, 2.1, { x: -3.50, y: 0.65 + s * 0.62, z: -1.4, color: 0x6f4628 });
    addBox(THREE, solid, 0.26, 0.34, 0.28, { x: -3.45, y: 0.88 + s * 0.62, z: -1.9 + s * 0.45, color: s === 1 ? 0x2d6896 : 0xb84038 });
  }
  for (const kz of [0.85, 1.75]) {
    addCyl(THREE, solid, 0.42, 0.42, 0.96, 9, { x: -3.35, y: 0.58, z: kz, color: 0x6e4324, shadeY: true });
    addTorus(THREE, solid, 0.43, 0.04, 5, 12, { x: -3.35, y: 0.35, z: kz, rx: Math.PI * 0.5, color: 0x343a44 });
    addTorus(THREE, solid, 0.43, 0.04, 5, 12, { x: -3.35, y: 0.82, z: kz, rx: Math.PI * 0.5, color: 0x343a44 });
  }
  // Wall tapestries
  addBox(THREE, solid, 0.06, 1.75, 1.25, { x: 3.92, y: 2.35, z: 1.2, color: 0x295682 });
  addBox(THREE, solid, 0.08, 1.35, 0.85, { x: 3.90, y: 2.35, z: 1.2, color: 0xdca84a });

  // 6. Hanging Iron & Candle Chandelier Overhead
  addTorus(THREE, solid, 1.05, 0.06, 6, 16, { x: 0, y: 3.25, z: 0.2, rx: Math.PI * 0.5, color: 0x2c323c });
  addCyl(THREE, solid, 0.04, 0.04, 1.1, 6, { x: 0, y: 3.85, z: 0.2, color: 0x2c323c });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.cos(a) * 1.05;
    const cz = 0.2 + Math.sin(a) * 1.05;
    addCyl(THREE, solid, 0.045, 0.055, 0.22, 6, { x: cx, y: 3.40, z: cz, color: 0xf8f0da });
    addOcta(THREE, glow, 0.085, { x: cx, y: 3.58, z: cz, sy: 1.5, color: 0xffe27a });
  }

  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildSnowTowerInterior(THREE) {
  const solid = [];
  const glow = [];
  // Compact 4.2m x 4.2m guardroom
  addBox(THREE, solid, 4.1, 0.10, 4.1, { y: 0.05, color: 0x5d6774 });
  addCyl(THREE, solid, 1.25, 1.35, 0.05, 10, { x: 0, y: 0.11, z: 0, color: 0x8e2e30 });
  // Iron watch brazier stove (back -Z)
  addCyl(THREE, solid, 0.55, 0.68, 0.72, 8, { x: 0, y: 0.42, z: -1.25, color: 0x303640, shadeY: true });
  addOcta(THREE, glow, 0.36, { x: 0, y: 0.96, z: -1.25, sy: 1.5, color: 0xff8c28 });
  // Guard cot (right +X)
  addBox(THREE, solid, 0.95, 0.42, 1.95, { x: 1.38, y: 0.28, z: -0.35, color: 0x5c3a21 });
  addBox(THREE, solid, 0.86, 0.18, 1.45, { x: 1.38, y: 0.56, z: -0.15, color: 0x36648b });
  addBox(THREE, solid, 0.65, 0.14, 0.36, { x: 1.38, y: 0.56, z: -1.05, color: 0xf4eee0 });
  // Map desk & weapon rack (left -X)
  addBox(THREE, solid, 0.82, 0.78, 1.45, { x: -1.42, y: 0.44, z: -0.35, color: 0x623e23 });
  addBox(THREE, solid, 0.62, 0.03, 1.05, { x: -1.42, y: 0.85, z: -0.35, color: 0xead8b0 });
  addOcta(THREE, glow, 0.14, { x: -1.35, y: 1.05, z: -0.75, sy: 1.3, color: 0xffe07a });
  // Hanging lantern
  addOcta(THREE, glow, 0.22, { x: 0, y: 2.75, z: 0, sy: 1.35, color: 0xffd66e });
  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildRiceFarmhouseInterior(THREE) {
  const solid = [];
  const glow = [];
  // Normalized for ~9.2m (X) x 6.0m (Z) interior (door on +Z at z = +3.0)
  // 1. Warm terracotta earth floor + woven reed sedge mats
  addBox(THREE, solid, 9.0, 0.10, 5.8, { y: 0.05, color: 0x9b7752 });
  addBox(THREE, solid, 3.8, 0.04, 2.8, { x: 0, y: 0.11, z: 0.25, color: 0xd9be74 });
  addBox(THREE, solid, 3.9, 0.03, 2.9, { x: 0, y: 0.105, z: 0.25, color: 0x9a2c24 });

  // 2. Carved Ancestral Wood Altar (center back -Z wall)
  addBox(THREE, solid, 2.75, 1.12, 0.88, { x: 0, y: 0.62, z: -2.28, color: 0x562814, shadeY: true });
  addBox(THREE, solid, 2.95, 0.12, 0.98, { x: 0, y: 1.22, z: -2.28, color: 0x74361a });
  // Red-and-gold ancestral wall scroll
  addBox(THREE, solid, 1.35, 1.65, 0.06, { x: 0, y: 2.35, z: -2.72, color: 0xa62620 });
  addBox(THREE, solid, 0.96, 1.28, 0.07, { x: 0, y: 2.35, z: -2.70, color: 0xf4cf64 });
  // Brass incense urn + glowing incense sticks + candles + fruit bowls
  addCyl(THREE, solid, 0.22, 0.17, 0.28, 10, { x: 0, y: 1.42, z: -2.18, color: 0xdba43a });
  for (const ix of [-0.05, 0, 0.05]) {
    addCyl(THREE, solid, 0.015, 0.015, 0.28, 4, { x: ix, y: 1.64, z: -2.18, color: 0x7a381e });
    addOcta(THREE, glow, 0.038, { x: ix, y: 1.80, z: -2.18, color: 0xff6228 });
  }
  for (const cx of [-0.85, 0.85]) {
    addCyl(THREE, solid, 0.07, 0.10, 0.24, 6, { x: cx, y: 1.40, z: -2.22, color: 0xdba43a });
    addOcta(THREE, glow, 0.07, { x: cx, y: 1.62, z: -2.22, sy: 1.6, color: 0xffe478 });
  }
  addCyl(THREE, solid, 0.26, 0.18, 0.10, 8, { x: -0.45, y: 1.33, z: -2.12, color: 0x3b8c6e });
  addSphere(THREE, solid, 0.12, 6, 5, { x: -0.45, y: 1.44, z: -2.12, color: 0xf6b832 });
  addCyl(THREE, solid, 0.26, 0.18, 0.10, 8, { x: 0.45, y: 1.33, z: -2.12, color: 0x3b8c6e });
  addSphere(THREE, solid, 0.12, 6, 5, { x: 0.45, y: 1.44, z: -2.12, color: 0xe64834 });

  // 3. Woven Bamboo Bed (left -X side)
  addBox(THREE, solid, 1.85, 0.44, 2.55, { x: -3.25, y: 0.28, z: -0.95, color: 0x9c7b3e, shadeY: true });
  addBox(THREE, solid, 1.72, 0.08, 2.42, { x: -3.25, y: 0.54, z: -0.95, color: 0xe6cc86 });
  addBox(THREE, solid, 1.65, 0.16, 1.52, { x: -3.25, y: 0.64, z: -0.58, color: 0x325e84 });
  addCyl(THREE, solid, 0.18, 0.18, 1.25, 8, { x: -3.25, y: 0.68, z: -1.88, rz: Math.PI * 0.5, color: 0xf5ebd2 });

  // 4. Clay Cooking Hearth & Kettle (right +X back corner)
  addBox(THREE, solid, 1.45, 0.85, 1.15, { x: 3.35, y: 0.46, z: -1.95, color: 0xb55e3c, shadeY: true });
  addBox(THREE, solid, 0.68, 0.44, 0.35, { x: 3.35, y: 0.30, z: -1.42, color: 0x261a14 });
  addOcta(THREE, glow, 0.26, { x: 3.35, y: 0.34, z: -1.46, sx: 1.3, color: 0xff6e1c });
  addSphere(THREE, solid, 0.28, 8, 6, { x: 3.12, y: 1.02, z: -1.95, sy: 0.78, color: 0x2c2e34 });
  addCyl(THREE, solid, 0.22, 0.26, 0.34, 8, { x: 3.68, y: 1.05, z: -1.95, color: 0x9c4c2c });

  // 5. Low Wooden Tea Table + Ceramic Tea Set + Cushions (center)
  addBox(THREE, solid, 1.68, 0.10, 1.05, { x: 0, y: 0.44, z: 0.35, color: 0x6b3a1e });
  for (const [lx, lz] of [[-0.68, -0.38], [0.68, -0.38], [-0.68, 0.38], [0.68, 0.38]]) {
    addBox(THREE, solid, 0.12, 0.40, 0.12, { x: lx, y: 0.22, z: 0.35 + lz, color: 0x542c16 });
  }
  // Ceramic teapot & cups
  addSphere(THREE, solid, 0.16, 8, 6, { x: -0.15, y: 0.60, z: 0.32, sy: 0.82, color: 0x66b29a });
  for (const [tx, tz] of [[0.28, 0.15], [0.32, 0.52], [-0.45, 0.52], [-0.45, 0.16]]) {
    addCyl(THREE, solid, 0.06, 0.05, 0.09, 7, { x: tx, y: 0.54, z: tz, color: 0x82cbb4 });
  }
  // Floor cushions
  for (const [cx, cz] of [[0, -0.52], [0, 1.22], [-1.18, 0.35], [1.18, 0.35]]) {
    addBox(THREE, solid, 0.58, 0.12, 0.58, { x: cx, y: 0.18, z: cz, color: 0xb63a2e });
  }

  // 6. Woven Harvest Rice Baskets (right +X front & left front)
  for (const [bx, bz, r] of [[3.45, 1.25, 0.54], [2.65, 1.85, 0.42], [-3.45, 1.55, 0.48]]) {
    addCyl(THREE, solid, r, r * 0.78, 0.56, 10, { x: bx, y: 0.34, z: bz, color: 0xc29248, shadeY: true });
    addCone(THREE, solid, r * 0.92, 0.24, 10, { x: bx, y: 0.72, z: bz, color: 0xf4c842 }); // golden paddy grain!
  }

  // 7. Hanging Warm Silk Paper Lantern Overhead
  addCyl(THREE, solid, 0.03, 0.03, 0.85, 5, { x: 0, y: 3.35, z: 0.25, color: 0x422212 });
  addSphere(THREE, glow, 0.38, 10, 8, { x: 0, y: 2.75, z: 0.25, sy: 1.15, color: 0xffd26a });
  addCyl(THREE, solid, 0.24, 0.24, 0.08, 10, { x: 0, y: 3.16, z: 0.25, color: 0x8f241c });
  addCyl(THREE, solid, 0.22, 0.22, 0.08, 10, { x: 0, y: 2.34, z: 0.25, color: 0x8f241c });

  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildPirateCabinInterior(THREE) {
  const solid = [];
  const glow = [];
  // Normalized for ~7.2m (X) x 6.0m (Z) nautical harbor cabin (door on +Z at z = +3.0)
  // 1. Teak ship-plank flooring extended +0.35m into walls (zero corner gap!) + Navy & Gold Compass Rose Rug
  addBox(THREE, solid, 7.85, 0.12, 6.55, { y: 0.06, color: 0x8d5732 });
  addCyl(THREE, solid, 1.95, 1.95, 0.018, 16, { x: 0, y: 0.124, z: 0.2, color: 0x18345e });
  addCyl(THREE, solid, 1.55, 1.55, 0.020, 16, { x: 0, y: 0.127, z: 0.2, color: 0xdfa63c });
  addCyl(THREE, solid, 1.25, 1.25, 0.022, 8, { x: 0, y: 0.130, z: 0.2, color: 0x1f477a });
  addCyl(THREE, solid, 0.45, 0.45, 0.024, 8, { x: 0, y: 0.132, z: 0.2, color: 0xf4dca0 });

  // 2. Captain's Chart Desk (back -Z wall)
  addBox(THREE, solid, 2.35, 0.12, 1.15, { x: 0, y: 0.86, z: -2.05, color: 0x62311d, shadeY: true });
  addBox(THREE, solid, 0.62, 0.80, 1.02, { x: -0.82, y: 0.42, z: -2.05, color: 0x4b2416 });
  addBox(THREE, solid, 0.62, 0.80, 1.02, { x: 0.82, y: 0.42, z: -2.05, color: 0x4b2416 });
  // Unrolled nautical parchment sea chart + brass lantern + astrolabe
  addBox(THREE, solid, 1.28, 0.03, 0.78, { x: -0.10, y: 0.94, z: -2.02, color: 0xf2dfb4 });
  addBox(THREE, solid, 0.72, 0.035, 0.44, { x: -0.10, y: 0.945, z: -2.02, color: 0x3b86a8 });
  addCyl(THREE, solid, 0.14, 0.18, 0.28, 8, { x: 0.78, y: 1.06, z: -2.18, color: 0xd49630 });
  addOcta(THREE, glow, 0.14, { x: 0.78, y: 1.28, z: -2.18, sy: 1.35, color: 0xffe274 });
  // Captain's wooden chair
  addBox(THREE, solid, 0.64, 0.10, 0.60, { x: 0, y: 0.50, z: -1.18, color: 0x5c2f1b });
  addBox(THREE, solid, 0.64, 0.68, 0.10, { x: 0, y: 0.86, z: -0.92, color: 0x8c282a });

  // 3. Tavern Rum Barrels, Crates & Bottle Shelf (left -X wall)
  for (const [bx, bz, y] of [[-2.75, -1.65, 0.54], [-2.75, -0.58, 0.54], [-2.75, 0.48, 0.54], [-2.75, -1.12, 1.52]]) {
    addCyl(THREE, solid, 0.44, 0.44, 0.96, 10, { x: bx, y, z: bz, color: 0x7c4424, shadeY: true });
    addTorus(THREE, solid, 0.45, 0.04, 5, 12, { x: bx, y: y - 0.26, z: bz, rx: Math.PI * 0.5, color: 0x263448 });
    addTorus(THREE, solid, 0.45, 0.04, 5, 12, { x: bx, y: y + 0.26, z: bz, rx: Math.PI * 0.5, color: 0x263448 });
  }
  addBox(THREE, solid, 0.85, 0.72, 0.85, { x: -2.65, y: 0.42, z: 1.55, color: 0x9b6434, shadeY: true });
  // Bottle rack & maritime painting on left wall
  addBox(THREE, solid, 0.36, 0.08, 1.65, { x: -3.22, y: 1.85, z: 0.65, color: 0x5c301c });
  for (let i = 0; i < 4; i++) {
    addCyl(THREE, solid, 0.07, 0.08, 0.32, 6, {
      x: -3.18,
      y: 2.05,
      z: 0.10 + i * 0.36,
      color: i % 2 === 0 ? 0x28844c : 0xc46e24,
    });
  }

  // 4. Sailor's Bunk Berth / Hammock Bed & Sea Chest (right +X wall)
  addBox(THREE, solid, 1.38, 0.52, 2.38, { x: 2.55, y: 0.34, z: -0.95, color: 0x61331e, shadeY: true });
  addBox(THREE, solid, 1.24, 0.22, 2.18, { x: 2.55, y: 0.68, z: -0.95, color: 0xf4ecd8 });
  addBox(THREE, solid, 1.28, 0.18, 1.48, { x: 2.55, y: 0.76, z: -0.62, color: 0xc82b34 });
  addBox(THREE, solid, 0.96, 0.16, 0.42, { x: 2.55, y: 0.84, z: -1.78, color: 0xfff8e6 });
  // Brass-bound sea chest at foot of bunk
  addBox(THREE, solid, 1.15, 0.58, 0.68, { x: 2.55, y: 0.36, z: 1.15, color: 0x6b3820 });
  addBox(THREE, solid, 1.19, 0.10, 0.72, { x: 2.55, y: 0.58, z: 1.15, color: 0xe6ab32 });

  // 5. Framed Maritime Ship Paintings & Hanging Brass Ship Lantern
  addBox(THREE, solid, 1.55, 1.05, 0.08, { x: 0, y: 2.15, z: -2.88, color: 0xdca236 });
  addBox(THREE, solid, 1.32, 0.82, 0.09, { x: 0, y: 2.15, z: -2.86, color: 0x246fa4 });
  addBox(THREE, solid, 0.48, 0.44, 0.10, { x: 0.08, y: 2.22, z: -2.84, color: 0xfff2d2 }); // white ship sail
  addBox(THREE, solid, 0.08, 1.05, 1.45, { x: 3.44, y: 2.12, z: -0.85, color: 0xdca236 });
  addBox(THREE, solid, 0.09, 0.82, 1.22, { x: 3.42, y: 2.12, z: -0.85, color: 0x1e6094 });
  // Hanging brass lantern
  addCyl(THREE, solid, 0.04, 0.04, 0.75, 6, { x: 0, y: 3.15, z: 0.25, color: 0xc88428 });
  addCyl(THREE, glow, 0.22, 0.18, 0.44, 8, { x: 0, y: 2.62, z: 0.25, color: 0xffd966 });
  addCone(THREE, solid, 0.34, 0.22, 8, { x: 0, y: 2.94, z: 0.25, color: 0x182848 });

  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildPirateTowerInterior(THREE) {
  const solid = [];
  const glow = [];
  // Circular harbor lighthouse/windmill interior (radius ~4.0m)
  addCyl(THREE, solid, 3.9, 3.9, 0.10, 14, { y: 0.05, color: 0x7b5638 });
  addCyl(THREE, solid, 1.65, 1.65, 0.04, 14, { y: 0.11, color: 0x1b3c6b });
  addCyl(THREE, solid, 1.20, 1.20, 0.045, 8, { y: 0.115, color: 0xe6ae3a });
  // Central spiral stair timber column + steps (back-left)
  addCyl(THREE, solid, 0.46, 0.54, 4.0, 10, { x: -1.4, y: 2.0, z: -1.35, color: 0x62351e });
  for (let s = 0; s < 8; s++) {
    const a = s * 0.62;
    addBox(THREE, solid, 1.1, 0.12, 0.42, {
      x: -1.4 + Math.cos(a) * 0.72,
      y: 0.35 + s * 0.42,
      z: -1.35 + Math.sin(a) * 0.72,
      ry: -a,
      color: 0x8d5730,
    });
  }
  // Harbor master's log desk & glowing beacon lantern (back-right)
  addBox(THREE, solid, 1.55, 0.82, 0.85, { x: 1.35, y: 0.46, z: -1.55, ry: -0.42, color: 0x64341e });
  addBox(THREE, solid, 0.92, 0.04, 0.58, { x: 1.35, y: 0.90, z: -1.55, ry: -0.42, color: 0xf4e2b8 });
  addOcta(THREE, glow, 0.18, { x: 1.65, y: 1.15, z: -1.72, sy: 1.4, color: 0xffe478 });
  // Oil casks & coiled rope
  addCyl(THREE, solid, 0.44, 0.44, 0.94, 10, { x: 2.45, y: 0.54, z: 0.25, color: 0x7c4424 });
  addTorus(THREE, solid, 0.45, 0.14, 6, 12, { x: -2.25, y: 0.22, z: 0.85, rx: Math.PI * 0.5, color: 0xd4b274 });
  addOcta(THREE, glow, 0.28, { x: 0, y: 3.15, z: 0, sy: 1.35, color: 0xffe074 });
  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildForestSanctuaryInterior(THREE) {
  const solid = [];
  const glow = [];
  // Normalized for ~7.6m circular/octagonal forest spirit sanctuary (door on +Z at z = +3.8)
  // 1. Tatami flooring with emerald silk brocade borders
  addCyl(THREE, solid, 3.75, 3.75, 0.10, 8, { y: 0.05, color: 0x423020 });
  for (const [tx, tz, sx, sz] of [
    [-1.15, -0.65, 2.1, 1.45],
    [1.15, -0.65, 2.1, 1.45],
    [-1.15, 0.95, 2.1, 1.45],
    [1.15, 0.95, 2.1, 1.45],
  ]) {
    addBox(THREE, solid, sx + 0.14, 0.04, sz + 0.14, { x: tx, y: 0.11, z: tz, color: 0x1e6b46 });
    addBox(THREE, solid, sx, 0.048, sz, { x: tx, y: 0.115, z: tz, color: 0xd8cb8a });
  }

  // 2. Sacred Carved Spirit Altar & Floating Emerald-Gold Relic Orb (back -Z)
  addBox(THREE, solid, 2.55, 0.72, 1.05, { x: 0, y: 0.42, z: -2.25, color: 0x4c2d1c, shadeY: true });
  addBox(THREE, solid, 2.75, 0.14, 1.18, { x: 0, y: 0.84, z: -2.25, color: 0x6b3f26 });
  addBox(THREE, solid, 1.45, 0.34, 0.72, { x: 0, y: 1.06, z: -2.35, color: 0x3b2214 });
  addCyl(THREE, solid, 0.42, 0.56, 0.24, 8, { x: 0, y: 1.34, z: -2.35, color: 0x76857d });
  addOcta(THREE, glow, 0.42, { x: 0, y: 1.98, z: -2.35, sy: 1.38, color: 0x52ffa6 });
  addTorus(THREE, glow, 0.62, 0.045, 6, 16, { x: 0, y: 1.98, z: -2.35, rx: 0.4, color: 0xffe27a });

  // 3. Bronze Incense Brazier with Glowing Embers (center-back)
  addCyl(THREE, solid, 0.36, 0.28, 0.42, 10, { x: 0, y: 0.44, z: -0.95, color: 0x4a6b5c, shadeY: true });
  addCyl(THREE, solid, 0.42, 0.42, 0.08, 10, { x: 0, y: 0.66, z: -0.95, color: 0xc89a42 });
  addOcta(THREE, glow, 0.22, { x: 0, y: 0.76, z: -0.95, sy: 0.75, color: 0xffa842 });

  // 4. Zabuton Meditation Cushions (4 serene floor cushions)
  for (const [cx, cz, col] of [
    [-1.05, 0.45, 0x26744e],
    [1.05, 0.45, 0x26744e],
    [-0.95, 1.45, 0x9b3634],
    [0.95, 1.45, 0x9b3634],
  ]) {
    addBox(THREE, solid, 0.76, 0.14, 0.76, { x: cx, y: 0.20, z: cz, color: col });
    addBox(THREE, solid, 0.60, 0.15, 0.60, { x: cx, y: 0.21, z: cz, color: 0xe6c86e });
  }

  // 5. Scroll Rack (left -X) & Bamboo Blossom Vase (right +X)
  addBox(THREE, solid, 0.56, 1.65, 1.65, { x: -2.65, y: 0.90, z: -0.45, ry: 0.35, color: 0x4d2e1c, shadeY: true });
  for (let i = 0; i < 3; i++) {
    addCyl(THREE, solid, 0.09, 0.09, 1.25, 8, {
      x: -2.55,
      y: 0.68 + i * 0.42,
      z: -0.45,
      rx: Math.PI * 0.5,
      rz: -0.35,
      color: i % 2 === 0 ? 0xf2e8c8 : 0xdbe8d2,
    });
  }
  addCyl(THREE, solid, 0.26, 0.34, 0.85, 8, { x: 2.55, y: 0.50, z: -0.55, color: 0x3b6e58 });
  addCone(THREE, solid, 0.48, 0.95, 7, { x: 2.55, y: 1.35, z: -0.55, color: 0x52a85a });

  // 6. Four Glowing Floating Paper Sanctuary Lanterns
  for (const [lx, lz] of [[-1.75, -1.65], [1.75, -1.65], [-1.75, 1.55], [1.75, 1.55]]) {
    addCyl(THREE, glow, 0.24, 0.20, 0.56, 8, { x: lx, y: 2.75, z: lz, color: 0xffe48c });
    addCyl(THREE, solid, 0.27, 0.27, 0.07, 8, { x: lx, y: 3.06, z: lz, color: 0x462a18 });
    addCyl(THREE, solid, 0.22, 0.22, 0.07, 8, { x: lx, y: 2.44, z: lz, color: 0x462a18 });
  }

  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildMeadowMillhouseInterior(THREE) {
  const solid = [];
  const glow = [];
  // Circular rustic millhouse interior (radius ~4.2m, door on +Z at z = +4.2)
  // 1. Honey-pine circular floorboards + braided sage & cream rug
  addCyl(THREE, solid, 4.15, 4.15, 0.10, 14, { y: 0.05, color: 0x9c6d42 });
  addCyl(THREE, solid, 1.95, 1.95, 0.04, 16, { x: 0.2, y: 0.11, z: 0.4, sx: 1.15, sz: 0.88, color: 0x528f5a });
  addCyl(THREE, solid, 1.45, 1.45, 0.045, 16, { x: 0.2, y: 0.115, z: 0.4, sx: 1.15, sz: 0.88, color: 0xf4ead2 });
  addCyl(THREE, solid, 0.92, 0.92, 0.05, 16, { x: 0.2, y: 0.12, z: 0.4, sx: 1.15, sz: 0.88, color: 0xd9a844 });

  // 2. Central Carved Granite Millstone & Timber Grinding Hopper (left-center)
  addCyl(THREE, solid, 1.05, 1.12, 0.56, 12, { x: -1.15, y: 0.36, z: -0.45, color: 0x9d998f, shadeY: true });
  addCyl(THREE, solid, 0.92, 0.96, 0.28, 12, { x: -1.15, y: 0.78, z: -0.45, color: 0xb8b2a6 });
  addCyl(THREE, solid, 0.24, 0.24, 3.2, 8, { x: -1.15, y: 2.35, z: -0.45, color: 0x6b4322 }); // main mill shaft!
  addCone(THREE, solid, 0.52, 0.65, 4, { x: -1.15, y: 1.32, z: -0.45, rx: Math.PI, ry: Math.PI * 0.25, color: 0x8a5b32 });

  // 3. Plump Tied Burlap Flour Sacks (clustered along left & back-left)
  for (const [sx, sz, sc] of [[-2.65, 0.65, 1.0], [-2.25, 1.42, 0.86], [-2.78, -0.55, 0.94], [-2.10, -2.05, 0.92]]) {
    addSphere(THREE, solid, 0.42 * sc, 8, 6, { x: sx, y: 0.44 * sc, z: sz, sy: 1.25, color: 0xebdcb8, shadeY: true });
    addTorus(THREE, solid, 0.22 * sc, 0.04, 5, 10, { x: sx, y: 0.86 * sc, z: sz, rx: Math.PI * 0.5, color: 0x8f6036 });
  }

  // 4. Warm Iron Stove Hearth with Glowing Coals (back -Z)
  addCyl(THREE, solid, 0.56, 0.62, 1.15, 10, { x: 0.35, y: 0.64, z: -2.75, color: 0x353942, shadeY: true });
  addCyl(THREE, solid, 0.16, 0.16, 2.5, 8, { x: 0.35, y: 2.45, z: -2.75, color: 0x2c3038 });
  addBox(THREE, glow, 0.46, 0.34, 0.16, { x: 0.35, y: 0.58, z: -2.18, color: 0xff7824 });
  addSphere(THREE, solid, 0.22, 8, 6, { x: 0.35, y: 1.32, z: -2.75, sy: 0.82, color: 0xc26e32 }); // copper kettle

  // 5. Cozy Timber Cot with Patchwork Quilt (right +X)
  addBox(THREE, solid, 1.28, 0.44, 2.18, { x: 2.25, y: 0.28, z: -0.65, ry: -0.22, color: 0x764c28, shadeY: true });
  addBox(THREE, solid, 1.15, 0.18, 1.98, { x: 2.25, y: 0.56, z: -0.65, ry: -0.22, color: 0xf8f3e4 });
  addBox(THREE, solid, 1.18, 0.16, 1.32, { x: 2.25, y: 0.64, z: -0.35, ry: -0.22, color: 0x52a65c });
  addBox(THREE, solid, 0.82, 0.16, 0.38, { x: 2.15, y: 0.70, z: -1.42, ry: -0.22, color: 0xffdf6b });

  // 6. Hanging Warm Barn Lantern Overhead
  addCyl(THREE, solid, 0.04, 0.04, 0.8, 6, { x: 0.2, y: 3.35, z: 0.35, color: 0x3b3026 });
  addOcta(THREE, glow, 0.28, { x: 0.2, y: 2.82, z: 0.35, sy: 1.35, color: 0xffe27a });

  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

function buildCelestiaObservatoryInterior(THREE) {
  const solid = [];
  const glow = [];
  // Normalized for ~11.0m circular/octagonal Celestia pavilion/observatory (door on +Z at z = +5.5)
  // 1. Inlaid ivory-and-gold marble floor + royal star-map sapphire carpet
  addCyl(THREE, solid, 5.4, 5.4, 0.12, 12, { y: 0.06, color: 0xf5efe2 });
  addCyl(THREE, solid, 3.2, 3.2, 0.04, 16, { x: 0, y: 0.13, z: 0.2, color: 0x22387c });
  addTorus(THREE, solid, 3.05, 0.06, 5, 24, { x: 0, y: 0.14, z: 0.2, rx: Math.PI * 0.5, color: 0xffd76e });
  addTorus(THREE, solid, 1.85, 0.04, 5, 24, { x: 0, y: 0.14, z: 0.2, rx: Math.PI * 0.5, color: 0x7cf0ff });

  // 2. Golden Celestial Orrery Pedestal (center-back)
  addCyl(THREE, solid, 0.95, 1.25, 1.15, 10, { x: 0, y: 0.65, z: -1.45, color: 0xf7f2e6, shadeY: true });
  addTorus(THREE, solid, 1.02, 0.08, 6, 16, { x: 0, y: 1.24, z: -1.45, rx: Math.PI * 0.5, color: 0xffd464 });
  addOcta(THREE, glow, 0.44, { x: 0, y: 2.35, z: -1.45, color: 0xffe47c }); // golden sun core
  addTorus(THREE, glow, 1.25, 0.045, 6, 20, { x: 0, y: 2.35, z: -1.45, rx: 1.18, ry: 0.3, color: 0xffd86e });
  addTorus(THREE, glow, 0.88, 0.04, 6, 18, { x: 0, y: 2.35, z: -1.45, rx: 0.55, rz: 0.45, color: 0x72f2ff });
  addSphere(THREE, glow, 0.16, 8, 6, { x: 1.12, y: 2.55, z: -1.15, color: 0x62e8ff });
  addSphere(THREE, glow, 0.14, 8, 6, { x: -0.78, y: 2.22, z: -2.05, color: 0xff9ed6 });

  // 3. Brass Refractor Telescope on Rosewood Tripod (front-right)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    addCyl(THREE, solid, 0.05, 0.06, 1.65, 6, {
      x: 2.35 + Math.cos(a) * 0.34,
      y: 0.80,
      z: 0.85 + Math.sin(a) * 0.34,
      rx: Math.sin(a) * 0.32,
      rz: -Math.cos(a) * 0.32,
      color: 0x5c2b22,
    });
  }
  addCyl(THREE, solid, 0.18, 0.11, 2.15, 10, {
    x: 2.35,
    y: 1.95,
    z: 0.85,
    rx: 1.05,
    ry: -0.45,
    color: 0xe6b644,
    shadeY: true,
  });
  addSphere(THREE, glow, 0.16, 8, 6, { x: 2.75, y: 2.48, z: 1.55, color: 0x8cf4ff });

  // 4. Curved Ivory Bookshelves packed with Starlight Tomes (left -X wall)
  for (let i = 0; i < 2; i++) {
    const ang = -0.32 + i * 0.64;
    const bx = -3.85 * Math.cos(ang);
    const bz = -0.6 + 2.6 * Math.sin(ang);
    addBox(THREE, solid, 0.68, 2.85, 1.95, { x: bx, y: 1.50, z: bz, ry: -ang, color: 0xf4ece0, shadeY: true });
    for (let r = 0; r < 4; r++) {
      addBox(THREE, solid, 0.42, 0.34, 1.68, {
        x: bx + 0.18,
        y: 0.56 + r * 0.64,
        z: bz,
        ry: -ang,
        color: r % 3 === 0 ? 0x2c4e9a : r % 3 === 1 ? 0xb43c5c : 0xd89f38,
      });
    }
  }

  // 5. Blossom Tea Table & Royal Velvet Cushions (right-back)
  addCyl(THREE, solid, 0.92, 0.78, 0.56, 10, { x: 2.55, y: 0.36, z: -1.85, color: 0xf7f2e8 });
  addCyl(THREE, solid, 0.24, 0.20, 0.18, 8, { x: 2.55, y: 0.74, z: -1.85, color: 0xffb2d4 }); // blossom bowl
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    addCyl(THREE, solid, 0.42, 0.46, 0.16, 10, {
      x: 2.55 + Math.cos(a) * 1.45,
      y: 0.20,
      z: -1.85 + Math.sin(a) * 1.45,
      color: i % 2 === 0 ? 0x3a529c : 0xd65e84,
    });
  }

  // 6. Floating Starlight Crystal Chandeliers
  for (const [lx, lz] of [[-2.0, -2.0], [2.0, -2.0], [-2.2, 2.0], [2.2, 2.0]]) {
    addOcta(THREE, glow, 0.26, { x: lx, y: 3.45, z: lz, sy: 1.45, color: 0xffe896 });
    addTorus(THREE, solid, 0.34, 0.04, 6, 12, { x: lx, y: 3.45, z: lz, rx: Math.PI * 0.5, color: 0xffd76e });
  }

  return { solidGeo: mergeColoredGeometries(THREE, solid), glowGeo: mergeColoredGeometries(THREE, glow) };
}

/**
 * Appends lush Arabian Bedouin Pavilion interior parts directly into world/realm merged buffers
 * so all 8 Egypt Oasis Pavilions are simultaneously furnished in just 2 draw calls total!
 */
export function appendEgyptPavilionInterior(THREE, solidList, glowList, tx, ty, tz, yaw) {
  const localSolid = [];
  const localGlow = [];

  // 1. Layered Persian Carpets (crimson, royal lapis, turquoise & gold borders)
  addBox(THREE, localSolid, 5.2, 0.08, 5.2, { y: 0.14, color: 0x9b242c });
  addBox(THREE, localSolid, 4.3, 0.09, 4.3, { y: 0.15, color: 0xe6b440 });
  addBox(THREE, localSolid, 3.7, 0.10, 3.7, { y: 0.16, color: 0x1e3f7a });
  addBox(THREE, localSolid, 2.4, 0.11, 2.4, { y: 0.17, color: 0xb63238 });
  addBox(THREE, localSolid, 1.5, 0.12, 1.5, { y: 0.18, ry: Math.PI * 0.25, color: 0x26929c });

  // 2. Low Carved Cedar Banquet Table with Golden Fruit Platter & Goblets
  addBox(THREE, localSolid, 1.55, 0.10, 1.15, { y: 0.50, color: 0x6b3a1e });
  for (const [lx, lz] of [[-0.64, -0.44], [0.64, -0.44], [-0.64, 0.44], [0.64, 0.44]]) {
    addBox(THREE, localSolid, 0.11, 0.34, 0.11, { x: lx, y: 0.30, z: lz, color: 0x4f2814 });
  }
  // Golden fruit platter & fruits (figs, pomegranates, dates, emerald grapes)
  addCyl(THREE, localSolid, 0.36, 0.28, 0.06, 10, { x: 0, y: 0.58, z: 0, color: 0xf4c442 });
  addSphere(THREE, localSolid, 0.11, 6, 5, { x: -0.10, y: 0.68, z: 0.06, color: 0xd63238 });
  addSphere(THREE, localSolid, 0.10, 6, 5, { x: 0.12, y: 0.68, z: -0.05, color: 0x6eb838 });
  addSphere(THREE, localSolid, 0.10, 6, 5, { x: 0.02, y: 0.72, z: -0.12, color: 0xf29c26 });
  for (const gx of [-0.52, 0.52]) {
    addCyl(THREE, localSolid, 0.08, 0.06, 0.18, 7, { x: gx, y: 0.64, z: 0.24, color: 0xe6b438 });
  }

  // 3. Six Plump Silk Floor Cushions arranged around the banquet table
  const cushions = [
    [-1.35, -0.25, 0xd4383a],
    [-1.35, 0.55, 0x24949c],
    [1.35, -0.25, 0xe8a828],
    [1.35, 0.55, 0x7c368c],
    [-0.35, -1.22, 0x26949c],
    [0.45, -1.22, 0xd4383a],
  ];
  for (let i = 0; i < cushions.length; i++) {
    const [cx, cz, col] = cushions[i];
    addCyl(THREE, localSolid, 0.42, 0.46, 0.20, 10, { x: cx, y: 0.28, z: cz, sx: 1.15, sz: 0.88, color: col });
    addBox(THREE, localSolid, 0.26, 0.22, 0.26, { x: cx, y: 0.29, z: cz, ry: Math.PI * 0.25, color: 0xf2ca52 });
  }

  // 4. Painted Terracotta Spice Amphorae near rear corner poles
  for (const [ax, az, col] of [[-1.95, -1.85, 0xc8643c], [-1.52, -2.05, 0x287696], [1.92, -1.82, 0xd67c3c]]) {
    addCyl(THREE, localSolid, 0.18, 0.26, 0.68, 8, { x: ax, y: 0.48, z: az, color: col, shadeY: true });
    addCyl(THREE, localSolid, 0.12, 0.10, 0.22, 8, { x: ax, y: 0.90, z: az, color: 0xe6b440 });
  }

  // 5. Glowing Hanging Center Brass Lantern + 2 Corner Pedestal Lanterns
  addCyl(THREE, localSolid, 0.03, 0.03, 0.95, 5, { x: 0, y: 3.15, z: 0, color: 0xd49a30 });
  addOcta(THREE, localGlow, 0.26, { x: 0, y: 2.52, z: 0, sy: 1.45, color: 0xffd86a });
  addCone(THREE, localSolid, 0.26, 0.18, 6, { x: 0, y: 2.86, z: 0, color: 0xc28626 });
  for (const [lx, lz] of [[-1.75, 1.75], [1.75, 1.75]]) {
    addCyl(THREE, localSolid, 0.16, 0.22, 0.34, 6, { x: lx, y: 0.32, z: lz, color: 0xb88024 });
    addOcta(THREE, localGlow, 0.16, { x: lx, y: 0.62, z: lz, sy: 1.4, color: 0xffd462 });
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'XYZ'));
  m.compose(new THREE.Vector3(tx, ty, tz), q, new THREE.Vector3(1, 1, 1));
  for (let i = 0; i < localSolid.length; i++) {
    localSolid[i].applyMatrix4(m);
    solidList.push(localSolid[i]);
  }
  for (let i = 0; i < localGlow.length; i++) {
    localGlow[i].applyMatrix4(m);
    glowList.push(localGlow[i]);
  }
}

function buildInteriorVariant(THREE, theme) {
  switch (theme) {
    case 'snow': return buildSnowChaletInterior(THREE);
    case 'snow_tower': return buildSnowTowerInterior(THREE);
    case 'rice': return buildRiceFarmhouseInterior(THREE);
    case 'pirate': return buildPirateCabinInterior(THREE);
    case 'pirate_tower': return buildPirateTowerInterior(THREE);
    case 'forest': return buildForestSanctuaryInterior(THREE);
    case 'meadow': return buildMeadowMillhouseInterior(THREE);
    case 'celestia': return buildCelestiaObservatoryInterior(THREE);
    default: return null;
  }
}

function getDefaultStation(theme) {
  switch (theme) {
    case 'snow':
      return { x: 0, z: -2.0, radius: 3.1, prompt: '[E] Warm by Alpine Hearth (+30 HP)', message: 'Warmed by the blazing alpine hearth! (+30 HP)', hpDelta: 30, stDelta: 25 };
    case 'snow_tower':
      return { x: 0, z: -0.9, radius: 2.6, prompt: '[E] Warm by Watchtower Brazier (+30 HP)', message: 'Warmed beside the frost watchtower brazier! (+30 HP)', hpDelta: 30, stDelta: 25 };
    case 'rice':
      return { x: 0, z: 1.05, radius: 3.4, prompt: '[E] Rest in Harvest Farmhouse (+25 HP)', message: 'Rested peacefully with warm harvest tea! (+25 HP)', hpDelta: 25, stDelta: 25 };
    case 'pirate':
      return { x: 0, z: -0.8, radius: 3.0, prompt: '[E] Rest in Harbor Cabin (+25 HP)', message: 'Rested inside the cozy harbor cabin! (+25 HP)', hpDelta: 25, stDelta: 25 };
    case 'pirate_tower':
      return { x: 0.8, z: -0.8, radius: 2.9, prompt: '[E] Rest in Harbor Cabin (+25 HP)', message: 'Rested inside the harbor lookout tower! (+25 HP)', hpDelta: 25, stDelta: 25 };
    case 'forest':
      return { x: 0, z: -0.6, radius: 3.4, prompt: '[E] Meditate at Forest Sanctuary (+35 HP)', message: 'Meditated in serenity at the forest sanctuary! (+35 HP)', hpDelta: 35, stDelta: 35 };
    case 'meadow':
      return { x: 0.2, z: -1.4, radius: 3.0, prompt: '[E] Rest in Meadow Millhouse (+25 HP)', message: 'Rested by the warm meadow millhouse hearth! (+25 HP)', hpDelta: 25, stDelta: 25 };
    case 'celestia':
      return { x: 0, z: -0.6, radius: 3.8, prompt: '[E] Gaze Through Celestial Orrery (+25 HP)', message: 'Starlight from the celestial orrery restores your spirit! (+25 HP)', hpDelta: 25, stDelta: 30 };
    case 'egypt':
      return { x: 0, z: 0, radius: 3.4, prompt: '[E] Rest at Oasis Pavilion (+25 HP)', message: 'Refreshed in the cool shade of the oasis pavilion! (+25 HP)', hpDelta: 25, stDelta: 25 };
    default:
      return null;
  }
}

function getDefaultFurnitureColliders(theme, iScale, worldFloorY) {
  const sx = iScale[0] || 1;
  const sy = iScale[1] || 1;
  const sz = iScale[2] || 1;
  const box = (cx, cz, hx, hz, h = 1.4) => ({
    kind: 'box',
    cx: cx * sx,
    cz: cz * sz,
    hx: hx * sx,
    hz: hz * sz,
    minY: worldFloorY - 0.5,
    maxY: worldFloorY + h * sy,
    isFurniture: true,
  });
  const cyl = (cx, cz, r, h = 1.6) => ({
    kind: 'cyl',
    cx: cx * sx,
    cz: cz * sz,
    r: r * Math.max(sx, sz),
    minY: worldFloorY - 0.5,
    maxY: worldFloorY + h * sy,
    isFurniture: true,
  });

  switch (theme) {
    case 'pirate':
      // Map desk + chair, stacked rum barrels + crate (left), bunk bed + sea chest (right)
      // Keeps >= 3.8m wide central compass-rug aisle completely clear from doorway!
      return [
        box(0, -1.85, 1.18, 0.72, 1.35),
        box(-2.72, -0.15, 0.54, 2.05, 1.95),
        box(2.55, -0.10, 0.70, 1.98, 1.25),
      ];
    case 'pirate_tower':
      return [
        cyl(-1.4, -1.35, 0.82, 3.8),
        box(1.35, -1.55, 0.78, 0.55, 1.2),
      ];
    case 'snow':
      return [
        box(0, -3.22, 1.45, 0.62, 3.4),
        box(2.95, -1.45, 0.82, 1.22, 1.25),
        box(-3.45, -0.35, 0.50, 2.40, 2.2),
      ];
    case 'snow_tower':
      return [
        cyl(0, -1.25, 0.58, 1.3),
        box(1.38, -0.35, 0.48, 0.96, 1.1),
        box(-1.42, -0.35, 0.42, 0.72, 1.2),
      ];
    case 'rice':
      return [
        box(0, -2.28, 1.42, 0.48, 1.5),
        box(-3.25, -0.95, 0.90, 1.26, 1.1),
        box(3.35, -1.95, 0.72, 0.58, 1.25),
        box(0, 0.35, 0.72, 0.44, 0.85),
      ];
    case 'forest':
      return [
        box(0, -2.25, 1.32, 0.56, 2.2),
        box(-2.65, -0.45, 0.42, 0.82, 1.7),
      ];
    case 'meadow':
      return [
        cyl(-1.15, -0.45, 1.02, 1.6),
        cyl(0.35, -2.75, 0.60, 2.6),
        box(2.25, -0.65, 0.64, 1.06, 1.1),
      ];
    case 'celestia':
      return [
        cyl(0, -1.45, 1.12, 2.8),
        box(-3.75, -0.5, 0.55, 2.1, 2.9),
        cyl(2.55, -1.85, 0.88, 1.1),
      ];
    default:
      return [];
  }
}

/* ===== MAIN ENTERABLE REALM HOUSE SYSTEM ===== */

export function createRealmHouseSystem(opts) {
  const {
    THREE,
    realmId,
    realmGroup,
    centerX,
    centerZ,
    floorY,
    doorTheme = 'snow',
    streamThemes = [], // e.g. ['snow', 'snow_tower'] — each adds only 2 meshes!
    lightColor = 0xffba5c,
    lightIntensity = 2.6,
    lightRange = 22,
  } = opts;

  const ownedGeos = [];
  const ownedMats = [];
  const houses = [];
  const doors = [];

  const solidMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  ownedMats.push(solidMat, glowMat);

  // Build streamed interior groups (ONCE per theme variant: only 2 draw calls each!)
  const interiorGroups = new Map();
  const interiorLights = new Map();
  for (let i = 0; i < streamThemes.length; i++) {
    const th = streamThemes[i];
    if (interiorGroups.has(th)) continue;
    const built = buildInteriorVariant(THREE, th);
    if (!built) continue;
    ownedGeos.push(built.solidGeo, built.glowGeo);
    const grp = new THREE.Group();
    grp.name = `RealmInterior_${realmId}_${th}`;
    const sMesh = new THREE.Mesh(built.solidGeo, solidMat);
    sMesh.name = `RealmInteriorSolid_${realmId}_${th}`;
    const gMesh = new THREE.Mesh(built.glowGeo, glowMat);
    gMesh.name = `RealmInteriorGlow_${realmId}_${th}`;
    grp.add(sMesh, gMesh);
    const ptLight = new THREE.PointLight(lightColor, lightIntensity, lightRange, 1.5);
    ptLight.position.set(0, 2.75, 0);
    grp.add(ptLight);
    grp.visible = true;
    realmGroup.add(grp);
    interiorGroups.set(th, grp);
    interiorLights.set(th, ptLight);
  }

  // Reusable scratch objects (zero per-frame heap allocations)
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler(0, 0, 0, 'XYZ');
  const _s = new THREE.Vector3();
  const _ray = new THREE.Ray();
  const _box = new THREE.Box3();
  const _hit = new THREE.Vector3();

  let doorIM = null;
  let doorsDirty = true;
  let finalized = false;
  let activeCutawayIdx = -1;
  const streamedHouseByTheme = new Map();
  let boomLimit = Infinity;
  const stationCooldowns = new Map();

  function addHouse(spec) {
    const idx = houses.length;
    const yaw = Number.isFinite(spec.yaw) ? spec.yaw : 0;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const baseY = Number.isFinite(spec.baseY) ? spec.baseY : 0;
    const floorOffsetY = Number.isFinite(spec.floorOffsetY) ? spec.floorOffsetY : 0.22;
    const localFloorY = baseY + floorOffsetY;
    const worldX = centerX + spec.x;
    const worldZ = centerZ + spec.z;
    const worldBaseY = floorY + baseY;
    const worldFloorY = floorY + localFloorY;
    const wallHeight = Number.isFinite(spec.wallHeight) ? spec.wallHeight : 4.2;
    const roofHeight = Number.isFinite(spec.roofHeight) ? spec.roofHeight : 2.8;
    const wallThick = Math.max(0.38, Number.isFinite(spec.wallThick) ? spec.wallThick : 0.42);
    const shape = spec.shape === 'oct' ? 'oct' : 'rect';
    const openPavilion = Boolean(spec.openPavilion);
    const width = Number.isFinite(spec.width) ? spec.width : (spec.radius ? spec.radius * 2 : 8.0);
    const depth = Number.isFinite(spec.depth) ? spec.depth : (spec.radius ? spec.radius * 2 : 7.0);
    const radius = Number.isFinite(spec.radius) ? spec.radius : Math.max(width, depth) * 0.5;
    const doorWidth = Number.isFinite(spec.doorWidth) ? spec.doorWidth : 1.95;
    const doorHeight = Number.isFinite(spec.doorHeight) ? spec.doorHeight : 2.85;
    const doorOffsetX = Number.isFinite(spec.doorOffsetX) ? spec.doorOffsetX : 0;
    const doorStyle = spec.doorStyle || (openPavilion ? 'none' : 'swing');

    const wallMinY = worldBaseY - 1.4;
    const wallMaxY = worldFloorY + wallHeight + roofHeight * 0.65;
    const colliders = [];
    const doorRefs = [];

    if (openPavilion) {
      // 4 solid corner-pole cylinder colliders (Egypt Bedouin Nomad Pavilions!)
      const poleR = Number.isFinite(spec.poleRadius) ? spec.poleRadius : 0.26;
      const poleD = Number.isFinite(spec.poleDist) ? spec.poleDist : 2.95;
      for (let c = 0; c < 4; c++) {
        const a = Math.PI * 0.25 + c * Math.PI * 0.5;
        colliders.push({
          kind: 'cyl',
          cx: Math.cos(a) * poleD,
          cz: Math.sin(a) * poleD,
          r: poleR,
          minY: worldBaseY - 0.8,
          maxY: worldBaseY + 4.4,
        });
      }
      // Solid low central banquet table
      colliders.push({
        kind: 'box',
        cx: 0,
        cz: 0,
        hx: 0.78,
        hz: 0.58,
        minY: worldFloorY - 0.2,
        maxY: worldFloorY + 0.85,
      });
    } else if (shape === 'rect') {
      const hx = width * 0.5;
      const hz = depth * 0.5;
      const ht = wallThick * 0.5;

      // Back (-Z), Left (-X), Right (+X) solid walls
      colliders.push({ kind: 'box', cx: 0, cz: -hz + ht, hx: hx + 0.04, hz: ht, minY: wallMinY, maxY: wallMaxY });
      colliders.push({ kind: 'box', cx: -hx + ht, cz: 0, hx: ht, hz: hz + 0.04, minY: wallMinY, maxY: wallMaxY });
      colliders.push({ kind: 'box', cx: hx - ht, cz: 0, hx: ht, hz: hz + 0.04, minY: wallMinY, maxY: wallMaxY });

      // Front (+Z) wall split cleanly around doorway
      const doorLeft = doorOffsetX - doorWidth * 0.5;
      const doorRight = doorOffsetX + doorWidth * 0.5;
      const leftSpan = doorLeft - (-hx);
      const rightSpan = hx - doorRight;
      if (leftSpan > 0.06) {
        colliders.push({
          kind: 'box',
          cx: -hx + leftSpan * 0.5,
          cz: hz - ht,
          hx: leftSpan * 0.5 + 0.02,
          hz: ht,
          minY: wallMinY,
          maxY: wallMaxY,
        });
      }
      if (rightSpan > 0.06) {
        colliders.push({
          kind: 'box',
          cx: doorRight + rightSpan * 0.5,
          cz: hz - ht,
          hx: rightSpan * 0.5 + 0.02,
          hz: ht,
          minY: wallMinY,
          maxY: wallMaxY,
        });
      }
      // Doorway lintel above doorHeight
      colliders.push({
        kind: 'box',
        cx: doorOffsetX,
        cz: hz - ht,
        hx: doorWidth * 0.5 + 0.04,
        hz: ht,
        minY: worldFloorY + doorHeight,
        maxY: wallMaxY,
      });
    } else {
      // Octagonal/cylindrical hollow shell (7 solid oriented wall slabs + split front +Z face)
      const rOuter = radius;
      const apothem = rOuter * Math.cos(Math.PI / 8);
      const ht = wallThick * 0.5;
      const rMid = apothem - ht;
      const sideHalf = rOuter * Math.sin(Math.PI / 8) + 0.16;

      // Sides k = 1..7 solid wall segments
      for (let k = 1; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const sa = Math.sin(ang);
        const ca = Math.cos(ang);
        colliders.push({
          kind: 'obox',
          cx: sa * rMid,
          cz: ca * rMid,
          hx: sideHalf,
          hz: ht,
          cosA: ca,
          sinA: sa,
          minY: wallMinY,
          maxY: wallMaxY,
        });
      }
      // Front side k = 0 at cz = +rMid, split around doorWidth
      const frontHalf = rOuter * Math.sin(Math.PI / 8) + 0.12;
      const doorLeft = doorOffsetX - doorWidth * 0.5;
      const doorRight = doorOffsetX + doorWidth * 0.5;
      const leftSpan = doorLeft - (-frontHalf);
      const rightSpan = frontHalf - doorRight;
      if (leftSpan > 0.06) {
        colliders.push({
          kind: 'box',
          cx: -frontHalf + leftSpan * 0.5,
          cz: rMid,
          hx: leftSpan * 0.5 + 0.04,
          hz: ht,
          minY: wallMinY,
          maxY: wallMaxY,
        });
      }
      if (rightSpan > 0.06) {
        colliders.push({
          kind: 'box',
          cx: doorRight + rightSpan * 0.5,
          cz: rMid,
          hx: rightSpan * 0.5 + 0.04,
          hz: ht,
          minY: wallMinY,
          maxY: wallMaxY,
        });
      }
      colliders.push({
        kind: 'box',
        cx: doorOffsetX,
        cz: rMid,
        hx: doorWidth * 0.5 + 0.04,
        hz: ht,
        minY: worldFloorY + doorHeight,
        maxY: wallMaxY,
      });
    }

    const iScale = Array.isArray(spec.interiorScale) ? spec.interiorScale : [1, 1, 1];

    // Add default themed furniture colliders (desk, bed, barrels, hearth, altar, millstone, orrery)
    if (!openPavilion) {
      const autoFurn = getDefaultFurnitureColliders(spec.theme || doorTheme, iScale, worldFloorY);
      for (let i = 0; i < autoFurn.length; i++) colliders.push(autoFurn[i]);
    }

    // Add any custom furniture colliders (e.g. Snow chalet central banquet table)
    if (Array.isArray(spec.furnitureCols)) {
      for (let i = 0; i < spec.furnitureCols.length; i++) {
        const fc = spec.furnitureCols[i];
        colliders.push({
          kind: fc.kind || 'box',
          cx: fc.cx || 0,
          cz: fc.cz || 0,
          hx: fc.hx || 0.6,
          hz: fc.hz || 0.6,
          r: fc.r || 0.5,
          minY: fc.minY != null ? fc.minY : worldFloorY - 0.5,
          maxY: fc.maxY != null ? fc.maxY : worldFloorY + 1.6,
          isFurniture: true,
        });
      }
    }

    // Register dynamic animated door leaf(s) & closed-door OBB
    const doorZLocal = shape === 'oct'
      ? (radius * Math.cos(Math.PI / 8) - wallThick * 0.5)
      : (depth * 0.5 - wallThick * 0.5);

    if (doorStyle !== 'none') {
      const isDouble = doorStyle === 'double_swing' || doorStyle === 'double_slide';
      const isSlide = doorStyle === 'slide' || doorStyle === 'double_slide';
      const doorObj = {
        houseIdx: idx,
        houseName: spec.name || 'House',
        localX: doorOffsetX,
        localZ: doorZLocal,
        worldX: worldX + doorOffsetX * cosY + doorZLocal * sinY,
        worldZ: worldZ - doorOffsetX * sinY + doorZLocal * cosY,
        worldY: worldFloorY,
        width: doorWidth,
        height: doorHeight,
        isDouble,
        isSlide,
        isOpen: false,
        openT: 0,
        targetOpen: 0,
        leafIndices: [],
      };
      // Closed-door OBB (0.40m thick, blocks when openT < 0.68)
      colliders.push({
        kind: 'box',
        cx: doorOffsetX,
        cz: doorZLocal,
        hx: doorWidth * 0.5 + 0.08,
        hz: Math.max(0.20, wallThick * 0.5),
        minY: worldFloorY - 0.6,
        maxY: worldFloorY + doorHeight + 0.2,
        doorRef: doorObj,
      });
      doorRefs.push(doorObj);
      doors.push(doorObj);
    }

    const insideHalfX = shape === 'oct' ? radius * 0.88 : (width * 0.5 - wallThick * 0.5);
    const insideHalfZ = shape === 'oct' ? radius * 0.88 : (depth * 0.5 - wallThick * 0.5);
    const boundR = Math.hypot(width * 0.5, depth * 0.5) + 4.5;

    const rawStation = spec.station !== undefined ? spec.station : getDefaultStation(spec.theme);
    let station = null;
    if (rawStation) {
      const slx = (rawStation.x || 0) * iScale[0];
      const slz = (rawStation.z || 0) * iScale[2];
      station = {
        ...rawStation,
        localX: slx,
        localZ: slz,
        worldX: worldX + slx * cosY + slz * sinY,
        worldZ: worldZ - slx * sinY + slz * cosY,
        worldY: worldFloorY,
      };
    }

    const cutawayTargets = [];
    if (spec.cutawayTarget) cutawayTargets.push(spec.cutawayTarget);
    if (Array.isArray(spec.cutawayTargets)) {
      for (let i = 0; i < spec.cutawayTargets.length; i++) {
        if (spec.cutawayTargets[i]) cutawayTargets.push(spec.cutawayTargets[i]);
      }
    }

    const house = {
      idx,
      realmId,
      id: spec.id || `${realmId}_house_${idx}`,
      name: spec.name || `House ${idx + 1}`,
      theme: spec.theme || doorTheme,
      x: spec.x,
      z: spec.z,
      baseY,
      localFloorY,
      worldX,
      worldZ,
      worldBaseY,
      worldFloorY,
      ceilingWorldY: worldFloorY + wallHeight + 0.5,
      roofTopWorldY: worldFloorY + wallHeight + roofHeight,
      yaw,
      cosY,
      sinY,
      shape,
      openPavilion,
      width,
      depth,
      radius,
      wallHeight,
      insideHalfX,
      insideHalfZ,
      boundR,
      boundRSq: boundR * boundR,
      doorZLocal,
      doorRefs,
      colliders,
      porchBounds: spec.porchBounds || null,
      interiorScale: iScale,
      interiorOffsetY: Number.isFinite(spec.interiorOffsetY) ? spec.interiorOffsetY : 0,
      station,
      cutawayTargets,
    };
    houses.push(house);
    return house;
  }

  function updateDoorMatrices() {
    if (!doorIM) return;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const h = houses[d.houseIdx];
      const openT = clamp(d.openT, 0, 1);
      const leafW = d.isDouble ? d.width * 0.5 : d.width;
      const leafH = d.height;
      const floorLocalY = h.localFloorY;

      if (d.isDouble) {
        for (let side = 0; side < 2; side++) {
          const leafIdx = d.leafIndices[side];
          const isLeft = side === 0;
          let lx, lz, rotY;
          if (d.isSlide) {
            const slide = openT * (leafW * 0.90);
            lx = isLeft ? (d.localX - leafW - slide) : (d.localX + slide);
            lz = d.localZ + (isLeft ? 0.04 : -0.04);
            rotY = 0;
          } else {
            // Double swinging leaves fold cleanly OUTWARD (+Z, 113 deg) clear of the indoor camera!
            const swing = openT * 1.98;
            if (isLeft) {
              lx = d.localX - leafW;
              lz = d.localZ + 0.06;
              rotY = -swing;
            } else {
              lx = d.localX + leafW;
              lz = d.localZ + 0.06;
              rotY = Math.PI + swing;
            }
          }
          const wx = h.x + lx * h.cosY + lz * h.sinY;
          const wz = h.z - lx * h.sinY + lz * h.cosY;
          _p.set(wx, floorLocalY, wz);
          _e.set(0, h.yaw + rotY, 0, 'XYZ');
          _q.setFromEuler(_e);
          _s.set(leafW, leafH, 1.0);
          _m.compose(_p, _q, _s);
          doorIM.setMatrixAt(leafIdx, _m);
        }
      } else {
        const leafIdx = d.leafIndices[0];
        let lx, lz, rotY;
        if (d.isSlide) {
          lx = d.localX - leafW * 0.5 + openT * (leafW * 0.90);
          lz = d.localZ + 0.04;
          rotY = 0;
        } else {
          // Hinge at left jamb, swings OUTWARD (-113 deg toward +Z) flush against exterior wall!
          lx = d.localX - leafW * 0.5;
          lz = d.localZ + 0.06;
          rotY = -openT * 1.98;
        }
        const wx = h.x + lx * h.cosY + lz * h.sinY;
        const wz = h.z - lx * h.sinY + lz * h.cosY;
        _p.set(wx, floorLocalY, wz);
        _e.set(0, h.yaw + rotY, 0, 'XYZ');
        _q.setFromEuler(_e);
        _s.set(leafW, leafH, 1.0);
        _m.compose(_p, _q, _s);
        doorIM.setMatrixAt(leafIdx, _m);
      }
    }
    doorIM.instanceMatrix.needsUpdate = true;
    doorsDirty = false;
  }

  function anchorInteriorToHouse(house) {
    if (!house) return;
    const grp = interiorGroups.get(house.theme);
    if (!grp) return;
    if (streamedHouseByTheme.get(house.theme) === house.idx) return;
    streamedHouseByTheme.set(house.theme, house.idx);
    // Offset -0.125m so floorboard + rug surfaces sit flush at house.localFloorY (zero sunken soles!)
    grp.position.set(house.x, house.localFloorY + house.interiorOffsetY - 0.125, house.z);
    grp.rotation.set(0, house.yaw, 0);
    grp.scale.set(house.interiorScale[0], house.interiorScale[1], house.interiorScale[2]);
    grp.visible = true;
  }

  function finalize() {
    if (finalized) return;
    finalized = true;

    let totalLeaves = 0;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (d.isDouble) {
        d.leafIndices.push(totalLeaves++, totalLeaves++);
      } else {
        d.leafIndices.push(totalLeaves++);
      }
    }

    if (totalLeaves > 0) {
      const leafGeo = buildDoorLeafGeometry(THREE, doorTheme);
      ownedGeos.push(leafGeo);
      doorIM = new THREE.InstancedMesh(leafGeo, solidMat, totalLeaves);
      doorIM.name = `RealmDoors_${realmId}`;
      doorIM.frustumCulled = false;
      realmGroup.add(doorIM);
      updateDoorMatrices();
    }

    // Anchor each interior variant to its first matching house so matrices start 100% finite
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      if (interiorGroups.has(h.theme) && !streamedHouseByTheme.has(h.theme)) {
        anchorInteriorToHouse(h);
      }
    }
  }

  function applyCutawayTarget(target, hidden, house) {
    if (!target) return;
    if (target.type === 'instanced' && target.mesh) {
      if (hidden) {
        _p.set(house.x, house.baseY - 4.0, house.z);
        _q.identity();
        _s.set(0.0001, 0.0001, 0.0001);
        _m.compose(_p, _q, _s);
        target.mesh.setMatrixAt(target.index, _m);
      } else if (target.matrix) {
        target.mesh.setMatrixAt(target.index, target.matrix);
      }
      target.mesh.instanceMatrix.needsUpdate = true;
    } else if (target.type === 'meshes' && Array.isArray(target.list)) {
      for (let i = 0; i < target.list.length; i++) {
        if (target.list[i]) target.list[i].visible = !hidden;
      }
    }
  }

  function setCutawayHouse(newIdx) {
    if (newIdx === activeCutawayIdx) return;
    if (activeCutawayIdx >= 0 && activeCutawayIdx < houses.length) {
      const prevH = houses[activeCutawayIdx];
      for (let i = 0; i < prevH.cutawayTargets.length; i++) {
        applyCutawayTarget(prevH.cutawayTargets[i], false, prevH);
      }
    }
    activeCutawayIdx = newIdx;
    if (activeCutawayIdx >= 0 && activeCutawayIdx < houses.length) {
      const curH = houses[activeCutawayIdx];
      for (let i = 0; i < curH.cutawayTargets.length; i++) {
        applyCutawayTarget(curH.cutawayTargets[i], true, curH);
      }
    }
  }

  /* ===== FLOOR, INDOOR & COLLISION QUERIES ===== */

  function houseAt(x, z, y) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const hasY = Number.isFinite(y);
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const dx = x - h.worldX;
      const dz = z - h.worldZ;
      if (dx * dx + dz * dz > h.boundRSq) continue;
      if (hasY && (y < h.worldFloorY - 0.85 || y > h.ceilingWorldY + 0.4)) continue;
      const lx = dx * h.cosY - dz * h.sinY;
      const lz = dx * h.sinY + dz * h.cosY;
      if (h.shape === 'oct') {
        if (lx * lx + lz * lz <= h.insideHalfX * h.insideHalfX) return h;
      } else {
        if (Math.abs(lx) <= h.insideHalfX && Math.abs(lz) <= h.insideHalfZ) return h;
      }
    }
    return null;
  }

  function isIndoor(pos) {
    if (!pos) return false;
    return houseAt(pos.x, pos.z, pos.y) !== null;
  }

  function floorAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const maxStepY = Number.isFinite(feetY) ? feetY + 1.85 : Infinity;
    let best = null;
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      const dx = x - h.worldX;
      const dz = z - h.worldZ;
      if (dx * dx + dz * dz > h.boundRSq) continue;
      const lx = dx * h.cosY - dz * h.sinY;
      const lz = dx * h.sinY + dz * h.cosY;

      // Interior slab + doorway threshold
      let onFloor = false;
      if (h.shape === 'oct') {
        onFloor = (lx * lx + lz * lz <= (h.radius + 0.25) * (h.radius + 0.25));
      } else {
        onFloor = Math.abs(lx) <= h.width * 0.5 + 0.15 && Math.abs(lz) <= h.depth * 0.5 + 0.15;
      }
      if (onFloor && h.worldFloorY <= maxStepY) {
        if (best === null || h.worldFloorY > best) best = h.worldFloorY;
      }

      // Optional porch / front stairs ramp
      if (h.porchBounds) {
        const pb = h.porchBounds;
        if (lx >= pb.minX && lx <= pb.maxX && lz >= pb.minZ && lz <= pb.maxZ) {
          let py = h.worldBaseY + (pb.y != null ? pb.y : (h.localFloorY - h.baseY));
          if (pb.rampZ0 != null && pb.rampZ1 != null) {
            const u = clamp((lz - pb.rampZ0) / (pb.rampZ1 - pb.rampZ0), 0, 1);
            py = h.worldBaseY + lerp(pb.y0, pb.y1, u);
          }
          if (py <= maxStepY && (best === null || py > best)) best = py;
        }
      }
    }
    return best;
  }

  function collide(pos, rad = 0.45) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return false;
    const safeRad = Number.isFinite(rad) ? clamp(rad, 0.12, 2.5) : 0.45;
    const py = Number.isFinite(pos.y) ? pos.y : null;
    let hit = false;

    for (let pass = 0; pass < 2; pass++) {
      let passHit = false;
      for (let i = 0; i < houses.length; i++) {
        const h = houses[i];
        const dx = pos.x - h.worldX;
        const dz = pos.z - h.worldZ;
        if (dx * dx + dz * dz > h.boundRSq) continue;

        let lx = dx * h.cosY - dz * h.sinY;
        let lz = dx * h.sinY + dz * h.cosY;
        let localChanged = false;

        const cols = h.colliders;
        for (let j = 0; j < cols.length; j++) {
          const c = cols[j];
          if (c.doorRef && c.doorRef.openT >= 0.68) continue;
          if (py !== null && (py >= c.maxY || py + 1.8 <= c.minY)) continue;

          if (c.kind === 'cyl') {
            const cdx = lx - c.cx;
            const cdz = lz - c.cz;
            const minD = c.r + safeRad;
            const d2 = cdx * cdx + cdz * cdz;
            if (d2 < minD * minD) {
              const d = Math.sqrt(d2);
              if (d > 1e-5) {
                lx = c.cx + (cdx / d) * minD;
                lz = c.cz + (cdz / d) * minD;
              } else {
                lz = c.cz + minD;
              }
              localChanged = true;
            }
          } else if (c.kind === 'box') {
            const bx = lx - c.cx;
            const bz = lz - c.cz;
            const ex = c.hx + safeRad;
            const ez = c.hz + safeRad;
            if (Math.abs(bx) < ex && Math.abs(bz) < ez) {
              const penX = ex - Math.abs(bx);
              const penZ = ez - Math.abs(bz);
              if (penX < penZ) lx = c.cx + (bx >= 0 ? ex : -ex);
              else lz = c.cz + (bz >= 0 ? ez : -ez);
              localChanged = true;
            }
          } else if (c.kind === 'obox') {
            const bx = lx - c.cx;
            const bz = lz - c.cz;
            let sx = bx * c.cosA - bz * c.sinA;
            let sz = bx * c.sinA + bz * c.cosA;
            const ex = c.hx + safeRad;
            const ez = c.hz + safeRad;
            if (Math.abs(sx) < ex && Math.abs(sz) < ez) {
              const penX = ex - Math.abs(sx);
              const penZ = ez - Math.abs(sz);
              if (penX < penZ) sx = sx >= 0 ? ex : -ex;
              else sz = sz >= 0 ? ez : -ez;
              lx = c.cx + sx * c.cosA + sz * c.sinA;
              lz = c.cz - sx * c.sinA + sz * c.cosA;
              localChanged = true;
            }
          }
        }

        if (localChanged) {
          pos.x = h.worldX + lx * h.cosY + lz * h.sinY;
          pos.z = h.worldZ - lx * h.sinY + lz * h.cosY;
          hit = true;
          passHit = true;
        }
      }
      if (!passHit) break;
    }
    return hit;
  }

  /* ===== INTERACTION: DOORS & INTERIOR HEALING STATIONS ===== */

  function findNearestInteraction(pos) {
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return null;
    const py = Number.isFinite(pos.y) ? pos.y : null;

    // 1. Check nearest door within 3.2m
    let bestDoor = null;
    let bestDoorD = 3.25;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (py !== null && Math.abs(py - d.worldY) > 3.2) continue;
      const dist = Math.hypot(pos.x - d.worldX, pos.z - d.worldZ);
      if (dist < bestDoorD) {
        bestDoorD = dist;
        bestDoor = d;
      }
    }

    // 2. Check nearest interior station (only when inside or for open pavilions within station.radius)
    let bestStationHouse = null;
    let bestStationD = Infinity;
    const insideH = houseAt(pos.x, pos.z, py);
    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      if (!h.station) continue;
      if (!h.openPavilion && insideH !== h) continue;
      if (py !== null && Math.abs(py - h.station.worldY) > 3.2) continue;
      const dist = Math.hypot(pos.x - h.station.worldX, pos.z - h.station.worldZ);
      const maxR = h.station.radius || 3.2;
      if (dist <= maxR && dist < bestStationD) {
        bestStationD = dist;
        bestStationHouse = h;
      }
    }

    // Prioritize station when clearly indoors and closer to station than door
    if (bestStationHouse && (!bestDoor || bestStationD < bestDoorD)) {
      return { kind: 'station', house: bestStationHouse, station: bestStationHouse.station };
    }
    if (bestDoor) {
      return { kind: 'door', door: bestDoor, house: houses[bestDoor.houseIdx] };
    }
    return null;
  }

  function getInteractPrompt(pos) {
    const found = findNearestInteraction(pos);
    if (!found) return null;
    if (found.kind === 'door') {
      const d = found.door;
      return d.isOpen
        ? `[E] Close Door · ${d.houseName}`
        : `[E] Open Door · ${d.houseName}`;
    }
    return found.station.prompt || `[E] Rest · ${found.house.name}`;
  }

  function interact(pos) {
    const found = findNearestInteraction(pos);
    if (!found) return null;
    if (found.kind === 'door') {
      const d = found.door;
      d.isOpen = !d.isOpen;
      d.targetOpen = d.isOpen ? 1 : 0;
      doorsDirty = true;
      anchorInteriorToHouse(found.house);
      return {
        handled: true,
        kind: 'door',
        open: d.isOpen,
        houseId: found.house.id,
        message: d.isOpen ? `Opened ${d.houseName}` : `Closed ${d.houseName}`,
      };
    }
    const st = found.station;
    const cd = stationCooldowns.get(found.house.id) || 0;
    if (cd > 0) {
      return {
        handled: true,
        kind: 'station',
        houseId: found.house.id,
        message: `You already rested here recently (${Math.ceil(cd)}s).`,
        hpDelta: 0,
        stDelta: 0,
      };
    }
    stationCooldowns.set(found.house.id, 6.0);
    return {
      handled: true,
      kind: 'station',
      houseId: found.house.id,
      message: st.message || `Rested at ${found.house.name}!`,
      hpDelta: Number.isFinite(st.hpDelta) ? st.hpDelta : 25,
      stDelta: Number.isFinite(st.stDelta) ? st.stDelta : 20,
    };
  }

  /* ===== CAMERA CONSTRAINT (PREVENTS WALL CLIPPING, PRESERVES CUTAWAY) ===== */

  function constrainCamera(eye, focus, dt = 0.016, playerPos = null) {
    if (!eye || !focus) return;
    const length = eye.distanceTo(focus);
    if (!Number.isFinite(length) || length < 0.1) {
      boomLimit = Infinity;
      return;
    }
    const activeH = playerPos ? houseAt(playerPos.x, playerPos.z, playerPos.y) : houseAt(focus.x, focus.z, focus.y);
    const vx = (eye.x - focus.x) / length;
    const vy = (eye.y - focus.y) / length;
    const vz = (eye.z - focus.z) / length;
    let limit = length;

    for (let i = 0; i < houses.length; i++) {
      const h = houses[i];
      if (h.openPavilion) continue;
      const dx = focus.x - h.worldX;
      const dz = focus.z - h.worldZ;
      const maxD = length + h.boundR;
      if (dx * dx + dz * dz > maxD * maxD) continue;

      const isActive = h === activeH;
      const wallMargin = isActive ? 0.28 : 0.14;
      const padBox = isActive ? 0.04 : 0.12;
      _ray.origin.set(dx * h.cosY - dz * h.sinY, focus.y, dx * h.sinY + dz * h.cosY);
      _ray.direction.set(vx * h.cosY - vz * h.sinY, vy, vx * h.sinY + vz * h.cosY);

      const cols = h.colliders;
      for (let j = 0; j < cols.length; j++) {
        const c = cols[j];
        if (c.isFurniture) continue;
        if (c.doorRef && c.doorRef.openT > 0.65) continue;
        // For the active house whose roof is cut away, cap wall height at ceilingWorldY so overhead camera views stay open
        // while low/horizontal orbiting cameras clamp cleanly inside all 4/8 solid vertical walls!
        const cMaxY = isActive ? Math.min(c.maxY, h.ceilingWorldY - 0.15) : (c.maxY + 0.12);
        if (cMaxY <= c.minY + 0.1) continue;
        if (c.kind === 'box') {
          _box.min.set(c.cx - c.hx - padBox, c.minY, c.cz - c.hz - padBox);
          _box.max.set(c.cx + c.hx + padBox, cMaxY, c.cz + c.hz + padBox);
          if (_ray.intersectBox(_box, _hit)) {
            const dist = _hit.distanceTo(_ray.origin);
            if (dist < limit) limit = Math.max(0.32, dist - wallMargin);
          }
        } else if (c.kind === 'obox') {
          const r = Math.hypot(c.hx, c.hz) * 0.78;
          _box.min.set(c.cx - r, c.minY, c.cz - r);
          _box.max.set(c.cx + r, cMaxY, c.cz + r);
          if (_ray.intersectBox(_box, _hit)) {
            const dist = _hit.distanceTo(_ray.origin);
            if (dist < limit) limit = Math.max(0.32, dist - wallMargin);
          }
        }
      }
    }

    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    if (limit < length) boomLimit = Math.min(boomLimit, limit);
    if (boomLimit < limit) boomLimit = lerp(boomLimit, limit, 1 - Math.exp(-12 * safeDt));
    if (boomLimit >= length - 0.005) boomLimit = Infinity;
    else eye.lerp(focus, 1 - boomLimit / length);
  }

  /* ===== PER-FRAME UPDATE (DOOR SWING, INTERIOR STREAMING, CUTAWAY, HEARTH FLICKER) ===== */

  function update(dt, t, playerPos) {
    if (!finalized) finalize();
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;

    // Tick station cooldowns
    if (stationCooldowns.size > 0 && safeDt > 0) {
      for (const [k, v] of stationCooldowns) {
        const next = v - safeDt;
        if (next <= 0) stationCooldowns.delete(k);
        else stationCooldowns.set(k, next);
      }
    }

    // Animate doors & gentle auto-close when player walks > 26m away
    let anyDoorMoved = false;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (d.isOpen && playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
        if (Math.hypot(playerPos.x - d.worldX, playerPos.z - d.worldZ) > 26.0) {
          d.isOpen = false;
          d.targetOpen = 0;
        }
      }
      if (Math.abs(d.openT - d.targetOpen) > 1e-4) {
        const spd = 2.4;
        if (d.targetOpen > d.openT) d.openT = Math.min(d.targetOpen, d.openT + safeDt * spd);
        else d.openT = Math.max(d.targetOpen, d.openT - safeDt * spd);
        anyDoorMoved = true;
      }
    }
    if (anyDoorMoved || doorsDirty) {
      updateDoorMatrices();
    }

    // Stream active interior detail to the nearest house per theme (dist < 42m)
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      const nearestByTheme = new Map();
      const nearestDistByTheme = new Map();
      for (let i = 0; i < houses.length; i++) {
        const h = houses[i];
        if (!interiorGroups.has(h.theme)) continue;
        const dist = Math.hypot(playerPos.x - h.worldX, playerPos.z - h.worldZ);
        if (dist < 46.0 && dist < (nearestDistByTheme.get(h.theme) ?? Infinity)) {
          nearestDistByTheme.set(h.theme, dist);
          nearestByTheme.set(h.theme, h);
        }
      }
      for (const [, h] of nearestByTheme) {
        anchorInteriorToHouse(h);
      }

      // Roof cutaway when player is inside OR standing right in front of an open doorway looking in
      let cutIdx = -1;
      const inH = houseAt(playerPos.x, playerPos.z, playerPos.y);
      if (inH) {
        cutIdx = inH.idx;
      } else {
        for (let i = 0; i < doors.length; i++) {
          const d = doors[i];
          if (d.openT > 0.45 && Math.hypot(playerPos.x - d.worldX, playerPos.z - d.worldZ) < 3.4) {
            cutIdx = d.houseIdx;
            break;
          }
        }
      }
      setCutawayHouse(cutIdx);
    }

    // Cozy warm interior light breathing
    for (const [, pt] of interiorLights) {
      pt.intensity = lightIntensity + Math.sin(safeT * 4.6) * 0.22 + Math.cos(safeT * 7.8) * 0.10;
    }
  }

  function getHouses() {
    return houses.map((h) => ({
      id: h.id,
      realmId: h.realmId,
      name: h.name,
      theme: h.theme,
      x: h.worldX,
      y: h.worldFloorY,
      z: h.worldZ,
      yaw: h.yaw,
      width: h.width,
      depth: h.depth,
      openPavilion: h.openPavilion,
      hasDoor: h.doorRefs.length > 0,
    }));
  }

  function dispose() {
    setCutawayHouse(-1);
    if (doorIM) {
      if (doorIM.parent) doorIM.parent.remove(doorIM);
      try { doorIM.dispose(); } catch (_) {}
      doorIM = null;
    }
    for (const [, grp] of interiorGroups) {
      if (grp.parent) grp.parent.remove(grp);
    }
    interiorGroups.clear();
    interiorLights.clear();
    for (let i = 0; i < ownedGeos.length; i++) {
      try { ownedGeos[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < ownedMats.length; i++) {
      try { ownedMats[i].dispose(); } catch (_) {}
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    houses.length = 0;
    doors.length = 0;
    stationCooldowns.clear();
  }

  return {
    addHouse,
    finalize,
    houses,
    doors,
    houseAt,
    isIndoor,
    floorAt,
    collide,
    getInteractPrompt,
    interact,
    constrainCamera,
    update,
    getHouses,
    dispose,
  };
}
