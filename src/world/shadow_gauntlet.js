// Shadow Gauntlet — Endless Boss Rush Pocket Dimension & Elite Bosses
// Owns:
//  - Overworld Shadow Gauntlet Archway at PORTAL_POS = { x: -54, z: 42 } (obsidian-crimson rune gate)
//  - Isolated Shadow Citadel Arena at ARENA_POS = { x: 6400, y: 120, z: -2400 } (r = 38m, 0 DC when inactive!)
//  - Endless Boss Rush Waves alternating:
//      * Odd waves  (1, 3, 5...): Huyết Ma Nữ Elaina (crimson_witch.glb)  — hovering glide, homing hex orbs, arcane rings, blinks
//      * Even waves (2, 4, 6...): Ngưu Ma Vương Vực Thẳm (abyssal_minotaur.glb) — 20-bone stride, bull-rush charge, leaping axe slam
//  - Dedicated top-center Boss HP / Wave / Best-Wave HUD (auto-hidden outside arena, headless-safe)
//  - Pure multiplication math/shaders (zero exponentiation), 0 NaN, zero edits to bosses.js / boss_portals.js, full dispose().

export const PORTAL_POS = Object.freeze({ x: -54, z: 42 });
export const ARENA_POS = Object.freeze({ x: 6400, y: 120, z: -2400 });
export const ARENA_RADIUS = 38;

const PORTAL_INTERACT_RADIUS = 5.4;
const RETURN_OFFSET_Z = 31.5;
const PLAYER_SPAWN_OFFSET_Z = 22.0;
const BOSS_SPAWN_OFFSET_Z = -11.5;
const WAVE_INTERMISSION_SEC = 2.0;

const BOSS_DEFS = Object.freeze({
  crimson_witch: {
    id: 'crimson_witch',
    url: './models/monsters/crimson_witch.glb',
    name: 'Huyết Ma Nữ Elaina',
    title: 'PHÙ THỦY HUYẾT NGUYỆT',
    baseHp: 460,
    baseAtk: 18,
    baseSpeed: 6.4,
    hitRadius: 2.1,
    scale: 1.38,
    hoverHeight: 0.34,
    accentHex: 0xff2b6a,
    accentCss: '#ff3878',
    secondaryHex: 0xb94cff,
  },
  abyssal_minotaur: {
    id: 'abyssal_minotaur',
    url: './models/monsters/abyssal_minotaur.glb',
    name: 'Ngưu Ma Vương Vực Thẳm',
    title: 'CHIẾN THẦN BÒ TÓT VỰC THẲM',
    baseHp: 640,
    baseAtk: 24,
    baseSpeed: 5.5,
    hitRadius: 2.7,
    scale: 1.22,
    hoverHeight: 0.0,
    accentHex: 0xff4b1f,
    accentCss: '#ff5e2b',
    secondaryHex: 0xffb830,
  },
});

/* ===== PURE MULTIPLICATION MATH & SANITIZERS (ZERO EXPONENTIATION) ===== */

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(current, target, rate, dt) {
  return lerp(current, target, -Math.expm1(-rate * dt));
}

function smoothstep(e0, e1, x) {
  const d = e1 - e0;
  if (Math.abs(d) < 1e-9) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / d, 0, 1);
  return t * t * (3 - 2 * t);
}

function finite(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function turnToward(cur, tgt, maxStep) {
  const diff = wrapAngle(tgt - cur);
  if (Math.abs(diff) <= maxStep) return tgt;
  return cur + Math.sign(diff) * maxStep;
}

function sanitizeGeometry(THREE, geo) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, finite(pos.getX(i), 0), finite(pos.getY(i), 0), finite(pos.getZ(i), 0));
  }
  pos.needsUpdate = true;

  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  if (nor) {
    for (let i = 0; i < nor.count; i++) {
      const nx = finite(nor.getX(i), 0);
      const ny = finite(nor.getY(i), 1);
      const nz = finite(nor.getZ(i), 0);
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-4) nor.setXYZ(i, 0, 1, 0);
      else nor.setXYZ(i, nx / l, ny / l, nz / l);
    }
    nor.needsUpdate = true;
  }

  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function mergeGeometries(THREE, parts) {
  const expanded = [];
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i].index ? parts[i].toNonIndexed() : parts[i].clone();
    sanitizeGeometry(THREE, g);
    expanded.push(g);
    totalVerts += g.attributes.position.count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const norArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let off = 0;
  for (let i = 0; i < expanded.length; i++) {
    const g = expanded[i];
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const o3 = (off + k) * 3;
      const o2 = (off + k) * 2;
      posArr[o3] = p.getX(k);
      posArr[o3 + 1] = p.getY(k);
      posArr[o3 + 2] = p.getZ(k);
      norArr[o3] = n.getX(k);
      norArr[o3 + 1] = n.getY(k);
      norArr[o3 + 2] = n.getZ(k);
      uvArr[o2] = u.getX(k);
      uvArr[o2 + 1] = u.getY(k);
    }
    off += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return sanitizeGeometry(THREE, merged);
}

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

function makeDataFallbackTexture(THREE, hexColor) {
  const col = new THREE.Color(hexColor);
  const data = new Uint8Array([
    Math.round(col.r * 255),
    Math.round(col.g * 255),
    Math.round(col.b * 255),
    255,
  ]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function createArenaFloorTexture(THREE) {
  const ctx = makeCanvas2D(512, 512);
  if (!ctx) return makeDataFallbackTexture(THREE, 0x1a0e24);
  const { canvas, g } = ctx;

  // Obsidian carved stone base
  const rad = g.createRadialGradient(256, 256, 12, 256, 256, 256);
  rad.addColorStop(0, '#271432');
  rad.addColorStop(0.55, '#190e24');
  rad.addColorStop(0.88, '#130b1c');
  rad.addColorStop(1, '#0b0612');
  g.fillStyle = rad;
  g.fillRect(0, 0, 512, 512);

  // Radial masonry slabs
  g.strokeStyle = 'rgba(130, 58, 148, 0.36)';
  g.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 52, 256 + Math.sin(a) * 52);
    g.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250);
    g.stroke();
  }

  // Concentric glowing crimson runic circles
  const rings = [
    { r: 236, w: 4, c: '#ff2b6a' },
    { r: 214, w: 2, c: '#b84dff' },
    { r: 162, w: 3, c: '#ff3666' },
    { r: 112, w: 2, c: '#ff8a3d' },
    { r: 54,  w: 3, c: '#ff2b6a' },
  ];
  for (const rg of rings) {
    g.beginPath();
    g.arc(256, 256, rg.r, 0, Math.PI * 2);
    g.strokeStyle = rg.c;
    g.lineWidth = rg.w;
    g.stroke();
  }

  // Runic hexagram star inside center seal
  g.strokeStyle = 'rgba(255, 68, 120, 0.72)';
  g.lineWidth = 2.5;
  for (let rot = 0; rot < 2; rot++) {
    g.beginPath();
    for (let k = 0; k <= 3; k++) {
      const a = (k / 3) * Math.PI * 2 + rot * (Math.PI / 3);
      const x = 256 + Math.cos(a) * 158;
      const y = 256 + Math.sin(a) * 158;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  // Carved arcane rune ticks along outer band
  g.fillStyle = 'rgba(255, 92, 140, 0.85)';
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    g.save();
    g.translate(256 + Math.cos(a) * 225, 256 + Math.sin(a) * 225);
    g.rotate(a + Math.PI * 0.5);
    g.fillRect(-3, -6, 6, 12);
    g.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBannerTexture(THREE, header, title, subline, primaryCss = '#ff3b74', secCss = '#ffd26b') {
  const ctx = makeCanvas2D(512, 160);
  if (!ctx) return makeDataFallbackTexture(THREE, 0x220c2c);
  const { canvas, g } = ctx;

  g.clearRect(0, 0, 512, 160);
  const bg = g.createLinearGradient(0, 0, 512, 160);
  bg.addColorStop(0, 'rgba(18, 6, 26, 0.92)');
  bg.addColorStop(0.5, 'rgba(42, 10, 38, 0.94)');
  bg.addColorStop(1, 'rgba(18, 6, 26, 0.92)');
  g.fillStyle = bg;
  g.fillRect(10, 12, 492, 136);

  g.strokeStyle = primaryCss;
  g.lineWidth = 3;
  g.strokeRect(12, 14, 488, 132);
  g.strokeStyle = secCss;
  g.lineWidth = 1.5;
  g.strokeRect(18, 20, 476, 120);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 17px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = secCss;
  g.fillText(header, 256, 42);

  g.font = '800 26px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = '#06030a';
  g.fillText(title, 258, 82);
  g.fillStyle = '#ffffff';
  g.fillText(title, 256, 80);

  g.font = '700 18px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = primaryCss;
  g.fillText(subline, 256, 120);

  const tex = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ===== NAN-SAFE GLSL SHADERS (PURE MULTIPLICATION, ZERO EXPONENTIATION) ===== */

function createVortexShader(THREE, colAHex, colBHex, coreHex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(colAHex) },
      uColB: { value: new THREE.Color(colBHex) },
      uCore: { value: new THREE.Color(coreHex) },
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
        float r = length(p);
        if (r > 1.0) discard;
        float angle = (r > 0.0002) ? atan(p.y, p.x) : 0.0;
        float sw1 = sin(angle * 3.0 - r * 12.0 + uTime * 3.0) * 0.5 + 0.5;
        float sw2 = sin(angle * 5.0 + r * 15.0 - uTime * 3.8) * 0.5 + 0.5;
        float ring = sin(r * 20.0 - uTime * 4.6) * 0.5 + 0.5;
        float sw1Sq = sw1 * sw1;
        float sw2Sq = sw2 * sw2;
        float ringSq = ring * ring;
        float coreMask = smoothstep(0.06, 0.56, r);
        float rim = smoothstep(0.58, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float edge = 1.0 - smoothstep(0.84, 1.0, r);
        vec3 swirl = mix(uColA, uColB, sw2Sq * 0.65 + ringSq * 0.35);
        vec3 col = mix(uCore, swirl, coreMask * (0.55 + 0.45 * sw1Sq));
        col += uColB * (rim * 1.25 + ringSq * 0.22 * coreMask);
        float alpha = (0.78 + 0.20 * rim) * edge;
        gl_FragColor = vec4(min(col, vec3(1.5)), clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

function createDomeShader(THREE) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x090314) },
      uMid: { value: new THREE.Color(0x280d3a) },
      uBot: { value: new THREE.Color(0x5e1232) },
      uAccent: { value: new THREE.Color(0xff2c68) },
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
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      uniform vec3 uAccent;
      varying vec3 vDir;
      void main() {
        float l = length(vDir);
        vec3 d = (l > 0.0001) ? (vDir / l) : vec3(0.0, 1.0, 0.0);
        float h = clamp(d.y, -1.0, 1.0);
        vec3 col = mix(uBot * 0.55, uBot, smoothstep(-0.42, 0.08, h));
        col = mix(col, uMid, smoothstep(-0.02, 0.28, h));
        col = mix(col, uTop, smoothstep(0.10, 0.78, h));
        float hBand = 1.0 - clamp(abs(h - 0.02) * 3.6, 0.0, 1.0);
        col += uAccent * (hBand * hBand * 0.32);
        float az = (length(d.xz) > 0.0002) ? atan(d.z, d.x) : 0.0;
        float r1 = sin(az * 4.0 + h * 8.0 + uTime * 0.35) * 0.5 + 0.5;
        float r2 = cos(az * 6.0 - h * 11.0 - uTime * 0.28) * 0.5 + 0.5;
        float mask = smoothstep(0.04, 0.44, h) * (1.0 - smoothstep(0.58, 0.94, h));
        col += uAccent * (r1 * r1 * r2 * mask * 0.36);
        float st = sin(az * 39.0 + h * 51.0) * sin(az * 27.0 - h * 43.0);
        float star = smoothstep(0.92, 0.99, st) * smoothstep(0.18, 0.65, h);
        col += vec3(1.0, 0.90, 0.96) * (star * 0.72);
        gl_FragColor = vec4(min(col, vec3(1.35)), 1.0);
      }
    `,
  });
}

function createBarrierShader(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xff2662) },
      uColB: { value: new THREE.Color(0x9a3bff) },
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
        float invY = clamp(1.0 - vUv.y, 0.0, 1.0);
        float bot = invY * invY * invY;
        float w1 = sin(vUv.x * 68.0 + uTime * 1.5) * 0.5 + 0.5;
        float w2 = sin(vUv.y * 15.0 - uTime * 2.4) * 0.5 + 0.5;
        float lat = smoothstep(0.64, 0.96, w1 * w2);
        float rim = smoothstep(0.88, 0.96, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
        vec3 col = mix(uColA, uColB, lat * 0.68 + rim * 0.75);
        float a = 0.06 + 0.24 * bot + 0.16 * lat + 0.20 * rim;
        gl_FragColor = vec4(min(col, vec3(1.4)), clamp(a, 0.0, 0.46));
      }
    `,
  });
}

/* ===== SELF-CONTAINED SKINNED MESH CLONER (THREE.JS r170) ===== */

function cloneSkinnedHierarchy(THREE, source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const clone = source.clone(true);

  const srcList = [];
  const clnList = [];
  source.traverse((o) => srcList.push(o));
  clone.traverse((o) => clnList.push(o));
  for (let i = 0; i < srcList.length; i++) {
    sourceLookup.set(clnList[i], srcList[i]);
    cloneLookup.set(srcList[i], clnList[i]);
  }
  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const srcMesh = sourceLookup.get(node);
    if (!srcMesh || !srcMesh.skeleton) return;
    const newBones = srcMesh.skeleton.bones.map((b) => cloneLookup.get(b) || b);
    const newInverses = srcMesh.skeleton.boneInverses.map((m) => m.clone());
    node.bind(new THREE.Skeleton(newBones, newInverses), srcMesh.bindMatrix.clone());
  });
  return clone;
}

/* ===== MAIN FACTORY ===== */

export function createShadowGauntlet({
  THREE,
  scene,
  GLTFLoader,
  groundY,
  P,
  burst,
  addShake,
  onToast,
  onReward,
  onPlayerHit,
  canAutoLoad = null,
} = {}) {
  if (!THREE) throw new Error('createShadowGauntlet requires THREE');

  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];
  const trackGeo = (g) => { if (g) ownedGeos.push(g); return g; };
  const trackMat = (m) => { if (m) ownedMats.push(m); return m; };
  const trackTex = (t) => { if (t) ownedTextures.push(t); return t; };

  const sampleGround = (x, z, fallback = 0) => {
    if (typeof groundY === 'function') {
      const y = groundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallback;
  };

  const portalY = sampleGround(PORTAL_POS.x, PORTAL_POS.z, 0);
  const portalPosFull = Object.freeze({ x: PORTAL_POS.x, y: portalY, z: PORTAL_POS.z });
  const returnPortalPos = { x: ARENA_POS.x, y: ARENA_POS.y, z: ARENA_POS.z + RETURN_OFFSET_Z };

  const root = new THREE.Group();
  root.name = 'ShadowGauntletRoot';
  if (scene) scene.add(root);

  /* ----- 1. OVERWORLD SHADOW GAUNTLET ARCHWAY (PORTAL_POS = { x: -54, z: 42 }) ----- */
  const portalGroup = new THREE.Group();
  portalGroup.name = 'ShadowGauntletOverworldPortal';
  portalGroup.position.set(PORTAL_POS.x, portalY, PORTAL_POS.z);
  root.add(portalGroup);

  const obsidianMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1b1126,
    roughness: 0.72,
    metalness: 0.28,
  }));
  const crimsonGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xff2b6a,
    emissive: 0xff225a,
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.3,
  }));
  const goldTrimMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    emissive: 0x5c360c,
    emissiveIntensity: 0.45,
    roughness: 0.34,
    metalness: 0.75,
  }));

  // Merged obsidian stone gateway (steps + twin gothic pillars + pointed lintel) -> 1 DC!
  const archParts = [];
  const stepA = new THREE.CylinderGeometry(3.8, 4.3, 0.35, 8);
  stepA.translate(0, 0.175, 0);
  archParts.push(stepA);
  const stepB = new THREE.CylinderGeometry(3.1, 3.5, 0.28, 8);
  stepB.translate(0, 0.46, 0);
  archParts.push(stepB);

  for (const s of [-1, 1]) {
    const base = new THREE.BoxGeometry(1.15, 0.9, 1.15);
    base.translate(s * 2.35, 0.85, 0);
    archParts.push(base);
    const col = new THREE.CylinderGeometry(0.42, 0.52, 5.2, 7);
    col.translate(s * 2.35, 3.85, 0);
    archParts.push(col);
    const cap = new THREE.BoxGeometry(1.1, 0.55, 1.1);
    cap.translate(s * 2.35, 6.55, 0);
    archParts.push(cap);
    const spire = new THREE.ConeGeometry(0.45, 1.4, 6);
    spire.translate(s * 2.35, 7.52, 0);
    archParts.push(spire);
  }
  const lintel = new THREE.BoxGeometry(6.1, 0.75, 1.05);
  lintel.translate(0, 6.85, 0);
  archParts.push(lintel);
  const crown = new THREE.ConeGeometry(1.05, 1.55, 4);
  crown.rotateY(Math.PI * 0.25);
  crown.translate(0, 7.95, 0);
  archParts.push(crown);

  const archMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, archParts)), obsidianMat);
  archMesh.name = 'ShadowGauntletArchStone';
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  portalGroup.add(archMesh);
  for (const p of archParts) p.dispose();

  // Spinning crimson-gold rune rings inside the archway
  const outerRuneRing = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(2.15, 0.08, 10, 36))),
    crimsonGlowMat
  );
  outerRuneRing.position.set(0, 3.65, 0);
  portalGroup.add(outerRuneRing);

  const innerRuneRing = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(1.68, 0.055, 8, 28))),
    goldTrimMat
  );
  innerRuneRing.position.set(0, 3.65, 0);
  portalGroup.add(innerRuneRing);

  // Swirling portal vortex disc
  const portalVortexMat = trackMat(createVortexShader(THREE, 0xff2266, 0xb84dff, 0x0d0418));
  const portalVortex = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(1.96, 32))),
    portalVortexMat
  );
  portalVortex.position.set(0, 3.65, 0);
  portalGroup.add(portalVortex);

  // Floating title banner
  const portalBannerTex = trackTex(createBannerTexture(
    THREE,
    '⚔️ ĐẤU TRƯỜNG BÓNG TỐI · ENDLESS BOSS RUSH',
    'HẦM NGỤC BÓNG TỐI',
    '[E] Bước Vào · Huyết Ma Nữ & Ngưu Ma Vương',
    '#ff447a',
    '#ffd66b'
  ));
  const portalBannerMat = trackMat(new THREE.MeshBasicMaterial({
    map: portalBannerTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const portalBanner = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(5.6, 1.75))),
    portalBannerMat
  );
  portalBanner.position.set(0, 9.35, 0);
  portalGroup.add(portalBanner);

  /* ----- 2. ISOLATED SHADOW CITADEL ARENA (ARENA_POS = { x: 6400, y: 120, z: -2400 }) ----- */
  const arenaGroup = new THREE.Group();
  arenaGroup.name = 'ShadowCitadelArena';
  arenaGroup.position.set(ARENA_POS.x, ARENA_POS.y, ARENA_POS.z);
  arenaGroup.visible = false; // 0 DC when inactive in overworld!
  root.add(arenaGroup);

  // Carved obsidian runic colosseum floor
  const floorTex = trackTex(createArenaFloorTexture(THREE));
  const floorMat = trackMat(new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.62,
    metalness: 0.24,
    emissive: 0x380c24,
    emissiveMap: floorTex,
    emissiveIntensity: 0.55,
  }));
  const floorMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 2.5, 2.4, 48))),
    floorMat
  );
  floorMesh.position.set(0, -1.2, 0);
  floorMesh.receiveShadow = true;
  arenaGroup.add(floorMesh);

  // Outer stone rim curb
  const rimMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(ARENA_RADIUS - 0.35, 0.55, 8, 48))),
    obsidianMat
  );
  rimMesh.rotation.x = Math.PI * 0.5;
  rimMesh.position.y = 0.25;
  arenaGroup.add(rimMesh);

  // 8 Shattered Gothic Monolith Pillars merged into 1 single basalt DC + 1 crimson rune crystal DC!
  const pillarParts = [];
  const crystalParts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * (ARENA_RADIUS - 3.4);
    const pz = Math.sin(a) * (ARENA_RADIUS - 3.4);
    const h = 11.5 + (i % 3) * 2.4;

    const plinth = new THREE.BoxGeometry(3.2, 1.4, 3.2);
    plinth.rotateY(-a);
    plinth.translate(px, 0.7, pz);
    pillarParts.push(plinth);

    const shaft = new THREE.CylinderGeometry(0.95, 1.32, h, 6);
    shaft.translate(px, 1.4 + h * 0.5, pz);
    pillarParts.push(shaft);

    // Floating shattered obsidian crown fragment above pillar
    const shard = new THREE.ConeGeometry(0.75, 2.2, 5);
    shard.rotateZ((i % 2 === 0 ? 1 : -1) * 0.16);
    shard.translate(px, h + 2.6, pz);
    pillarParts.push(shard);

    // Glowing crimson crystal core embedded in each monolith
    const cry = new THREE.OctahedronGeometry(0.65, 0);
    cry.scale(0.8, 1.9, 0.8);
    cry.translate(px * 0.94, 5.2, pz * 0.94);
    crystalParts.push(cry);
  }
  const pillarsMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, pillarParts)), obsidianMat);
  pillarsMesh.name = 'ShadowCitadelMonoliths';
  pillarsMesh.castShadow = true;
  pillarsMesh.receiveShadow = true;
  arenaGroup.add(pillarsMesh);
  for (const g of pillarParts) g.dispose();

  const crystalsMesh = new THREE.Mesh(trackGeo(mergeGeometries(THREE, crystalParts)), crimsonGlowMat);
  crystalsMesh.name = 'ShadowCitadelRuneCrystals';
  arenaGroup.add(crystalsMesh);
  for (const g of crystalParts) g.dispose();

  // Translucent perimeter energy barrier
  const barrierMat = trackMat(createBarrierShader(THREE));
  const barrierMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(ARENA_RADIUS - 0.3, ARENA_RADIUS - 0.3, 12.0, 48, 1, true))),
    barrierMat
  );
  barrierMesh.position.y = 6.0;
  arenaGroup.add(barrierMesh);

  // Ambient crimson-violet arena sky dome
  const domeMat = trackMat(createDomeShader(THREE));
  const domeMesh = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(165, 28, 18))),
    domeMat
  );
  arenaGroup.add(domeMesh);

  // Dedicated arena accent lighting (only active when arenaGroup.visible === true)
  const arenaLight = new THREE.PointLight(0xff4278, 2.4, 95, 1.3);
  arenaLight.position.set(0, 18, 0);
  arenaGroup.add(arenaLight);

  // Gleaming Return Portal at arena south edge
  const returnGroup = new THREE.Group();
  returnGroup.position.set(0, 0, RETURN_OFFSET_Z);
  arenaGroup.add(returnGroup);

  const returnRingMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x38f2c8,
    emissive: 0x16c79a,
    emissiveIntensity: 1.3,
    roughness: 0.25,
    metalness: 0.4,
  }));
  const returnRing = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.TorusGeometry(1.75, 0.10, 10, 32))),
    returnRingMat
  );
  returnRing.position.y = 2.4;
  returnGroup.add(returnRing);

  const returnVortexMat = trackMat(createVortexShader(THREE, 0x26e8b8, 0xffe07d, 0x05221e));
  const returnVortex = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(1.62, 28))),
    returnVortexMat
  );
  returnVortex.position.y = 2.4;
  returnGroup.add(returnVortex);

  const returnBannerTex = trackTex(createBannerTexture(
    THREE,
    'CỔNG HỒI QUY · RỜI ĐẤU TRƯỜNG',
    'TRỞ VỀ THẾ GIỚI MỞ',
    '[E] Thoát Hầm Ngục & Giữ Kỷ Lục',
    '#44ffd2',
    '#ffe082'
  ));
  const returnBannerMat = trackMat(new THREE.MeshBasicMaterial({
    map: returnBannerTex,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const returnBanner = new THREE.Mesh(
    trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(4.4, 1.38))),
    returnBannerMat
  );
  returnBanner.position.y = 5.15;
  returnGroup.add(returnBanner);

  /* ----- 3. BOSS VFX POOLS (PROJECTILES, TELEGRAPH RINGS, CHARGE LANE, SHOCKWAVE) ----- */
  const fxGroup = new THREE.Group();
  fxGroup.name = 'ShadowGauntletFX';
  arenaGroup.add(fxGroup);

  const orbGeo = trackGeo(sanitizeGeometry(THREE, new THREE.SphereGeometry(0.46, 12, 10)));
  const orbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2c72 }));
  const orbHaloGeo = trackGeo(sanitizeGeometry(THREE, new THREE.RingGeometry(0.55, 0.82, 16)));
  const orbHaloMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xd462ff,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));

  const MAX_ORBS = 8;
  const orbs = [];
  for (let i = 0; i < MAX_ORBS; i++) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(orbGeo, orbMat);
    const halo = new THREE.Mesh(orbHaloGeo, orbHaloMat);
    g.add(core, halo);
    g.visible = false;
    fxGroup.add(g);
    orbs.push({
      active: false,
      mesh: g,
      halo,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      dmg: 14,
      speed: 13.5,
    });
  }

  const ringGeo = trackGeo(sanitizeGeometry(THREE, new THREE.RingGeometry(0.62, 1.0, 28)));
  ringGeo.rotateX(-Math.PI * 0.5);
  const discGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CircleGeometry(1.0, 28)));
  discGeo.rotateX(-Math.PI * 0.5);
  const pillarGeo = trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(0.82, 0.95, 7.5, 16, 1, true)));
  pillarGeo.translate(0, 3.75, 0);

  const MAX_TELEGRAPHS = 5;
  const telegraphs = [];
  for (let i = 0; i < MAX_TELEGRAPHS; i++) {
    const g = new THREE.Group();
    const rMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xff2b6a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const dMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xb838ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const pMat = trackMat(new THREE.MeshBasicMaterial({
      color: 0xff4684,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    const ring = new THREE.Mesh(ringGeo, rMat);
    const disc = new THREE.Mesh(discGeo, dMat);
    const pillar = new THREE.Mesh(pillarGeo, pMat);
    pillar.visible = false;
    g.add(disc, ring, pillar);
    g.visible = false;
    fxGroup.add(g);
    telegraphs.push({
      active: false,
      mesh: g,
      ring,
      disc,
      pillar,
      rMat,
      dMat,
      pMat,
      lx: 0,
      lz: 0,
      radius: 4.0,
      t: 0,
      chargeDur: 1.05,
      blastDur: 0.45,
      detonated: false,
      dmg: 20,
      kind: 'arcane',
    });
  }

  // Bull-charge telegraphed lane (Minotaur)
  const laneGeo = trackGeo(sanitizeGeometry(THREE, new THREE.PlaneGeometry(4.2, 22.0)));
  laneGeo.rotateX(-Math.PI * 0.5);
  laneGeo.translate(0, 0.08, 11.0);
  const laneMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xff4018,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const chargeLane = new THREE.Mesh(laneGeo, laneMat);
  chargeLane.visible = false;
  fxGroup.add(chargeLane);

  // Expanding shockwave ring (Minotaur leap slam)
  const shockMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xff6222,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const shockMesh = new THREE.Mesh(ringGeo, shockMat);
  shockMesh.visible = false;
  fxGroup.add(shockMesh);
  const shockwave = { active: false, lx: 0, lz: 0, r: 1, maxR: 13.5, t: 0, hitDone: false, dmg: 24 };

  /* ----- 4. ASYNC GLB BOSS TEMPLATE LOADER + PROCEDURAL FALLBACK ----- */
  const templates = Object.create(null);
  let disposed = false;

  function buildAbyssalGreataxe() {
    const axe = new THREE.Group();
    axe.name = 'AbyssalMinotaurGreataxe';
    const haft = new THREE.Mesh(
      trackGeo(sanitizeGeometry(THREE, new THREE.CylinderGeometry(0.05, 0.06, 2.35, 8))),
      obsidianMat
    );
    haft.position.y = 0.45;
    axe.add(haft);

    const bladeMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x3b1820,
      emissive: 0xff3b18,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.85,
    }));
    const bladeL = new THREE.Mesh(
      trackGeo(sanitizeGeometry(THREE, new THREE.BoxGeometry(0.62, 0.78, 0.09))),
      bladeMat
    );
    bladeL.position.set(0.32, 1.32, 0);
    bladeL.rotation.z = -0.18;
    const bladeR = new THREE.Mesh(
      trackGeo(sanitizeGeometry(THREE, new THREE.BoxGeometry(0.54, 0.68, 0.09))),
      bladeMat
    );
    bladeR.position.set(-0.28, 1.32, 0);
    bladeR.rotation.z = 0.18;
    axe.add(bladeL, bladeR);
    axe.rotation.set(Math.PI * 0.42, 0, -0.2);
    return axe;
  }

  function buildFallbackModel(bossId) {
    const def = BOSS_DEFS[bossId];
    const g = new THREE.Group();
    g.name = `Fallback_${bossId}`;
    const mat = trackMat(new THREE.MeshStandardMaterial({
      color: def.accentHex,
      emissive: def.secondaryHex,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.3,
    }));
    const body = new THREE.Mesh(
      trackGeo(sanitizeGeometry(THREE, new THREE.CapsuleGeometry(0.55, bossId === 'crimson_witch' ? 1.1 : 1.9, 6, 12))),
      mat
    );
    body.position.y = bossId === 'crimson_witch' ? 1.15 : 1.75;
    g.add(body);
    return g;
  }

  function collectTemplateResources(tpl) {
    tpl.traverse((o) => {
      if (o.geometry) trackGeo(o.geometry);
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        if (!m) continue;
        trackMat(m);
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          if (m[k]) trackTex(m[k]);
        }
      }
    });
  }

  async function loadTemplate(bossId) {
    if (!GLTFLoader) return false;
    const def = BOSS_DEFS[bossId];
    const loader = typeof GLTFLoader === 'function' ? new GLTFLoader() : GLTFLoader;
    if (!loader) return false;
    try {
      const gltf = typeof loader.loadAsync === 'function'
        ? await loader.loadAsync(def.url)
        : await new Promise((res, rej) => loader.load(def.url, res, undefined, rej));
      if (disposed) return false;
      const tpl = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
      if (!tpl) return false;
      collectTemplateResources(tpl);
      templates[bossId] = tpl;
      if (activeBoss && activeBoss.id === bossId && !activeBoss.usingGlb) {
        attachBossVisual(activeBoss);
      }
      return true;
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn(`[shadow_gauntlet] Failed to load ${def.url}:`, err?.message || err);
      }
      return false;
    }
  }

  const templatePromises = Object.create(null);
  let resolveReady;
  let readyDone = false;
  const ready = new Promise((res) => { resolveReady = res; });

  function checkReadyResolved() {
    if (!readyDone && templates.crimson_witch && templates.abyssal_minotaur) {
      readyDone = true;
      resolveReady(true);
    }
  }

  function ensureTemplate(bossId) {
    if (disposed || !GLTFLoader || !BOSS_DEFS[bossId]) return Promise.resolve(false);
    if (templates[bossId]) return Promise.resolve(true);
    if (templatePromises[bossId]) return templatePromises[bossId];
    const p = loadTemplate(bossId).then((ok) => {
      if (!ok && templatePromises[bossId] === p) delete templatePromises[bossId];
      if (ok) checkReadyResolved();
      return ok;
    });
    templatePromises[bossId] = p;
    return p;
  }

  function ensureLoaded() {
    return Promise.allSettled([
      ensureTemplate('crimson_witch'),
      ensureTemplate('abyssal_minotaur'),
    ]).then(() => {
      if (!readyDone) { readyDone = true; resolveReady(true); }
      return Object.keys(templates);
    });
  }

  /* ----- 5. ACTIVE RUN & BOSS STATE ----- */
  let active = false;
  let wave = 0;
  let bestWave = 0;
  let totalWavesCleared = 0;
  let totalDamageDealt = 0;
  let totalCoinsEarned = 0;
  let waveElapsed = 0;
  let intermissionT = 0;
  let savedReturnPos = { x: PORTAL_POS.x, y: portalY, z: PORTAL_POS.z + 6.5 };
  let activeBoss = null;

  const bossContainer = new THREE.Group();
  bossContainer.name = 'ShadowGauntletBossContainer';
  arenaGroup.add(bossContainer);

  const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _tmpQuat = new THREE.Quaternion();

  function setBoneRot(b, name, rx, ry, rz) {
    const bone = b.bones[name];
    if (!bone) return;
    const baseQ = b.baseQuats[name];
    if (baseQ) bone.quaternion.copy(baseQ);
    else bone.quaternion.identity();
    _tmpEuler.set(finite(rx, 0), finite(ry, 0), finite(rz, 0), 'XYZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    bone.quaternion.multiply(_tmpQuat);
  }

  function setBonePosY(b, name, dy) {
    const bone = b.bones[name];
    const bp = b.basePos[name];
    if (!bone || !bp) return;
    bone.position.set(bp.x, bp.y + finite(dy, 0), bp.z);
  }

  function attachBossVisual(boss) {
    while (boss.visualRoot.children.length) {
      boss.visualRoot.remove(boss.visualRoot.children[0]);
    }
    boss.bones = Object.create(null);
    boss.baseQuats = Object.create(null);
    boss.basePos = Object.create(null);
    boss.materials = [];

    const tpl = templates[boss.id];
    const model = tpl ? cloneSkinnedHierarchy(THREE, tpl) : buildFallbackModel(boss.id);
    boss.usingGlb = !!tpl;
    model.scale.setScalar(boss.scale);

    model.traverse((obj) => {
      if (obj.isBone || obj.type === 'Bone') {
        boss.bones[obj.name] = obj;
        boss.baseQuats[obj.name] = obj.quaternion.clone();
        boss.basePos[obj.name] = obj.position.clone();
      }
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
        const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m) continue;
          // Clone material so hurt-flash never tints shared template
          const cm = m.clone();
          if (cm.emissive) cm.userData.baseEmissive = cm.emissive.clone();
          cm.userData.baseEmissiveIntensity = cm.emissiveIntensity ?? 1;
          trackMat(cm);
          boss.materials.push(cm);
          if (Array.isArray(obj.material)) obj.material[i] = cm;
          else obj.material = cm;
        }
      }
    });

    // Attach forged Abyssal Battle-Greataxe to Minotaur's right hand bone!
    if (boss.id === 'abyssal_minotaur' && boss.bones.handR) {
      boss.bones.handR.add(buildAbyssalGreataxe());
    }

    boss.visualRoot.add(model);
  }

  function clearArenaFX() {
    for (const o of orbs) {
      o.active = false;
      o.mesh.visible = false;
    }
    for (const tg of telegraphs) {
      tg.active = false;
      tg.mesh.visible = false;
      tg.pillar.visible = false;
    }
    chargeLane.visible = false;
    shockwave.active = false;
    shockMesh.visible = false;
  }

  function spawnWave(waveNum) {
    clearArenaFX();
    wave = waveNum;
    waveElapsed = 0;
    intermissionT = 0;

    const bossId = waveNum % 2 === 1 ? 'crimson_witch' : 'abyssal_minotaur';
    ensureTemplate(bossId);
    // Pre-warm the alternating boss once inside the gauntlet
    ensureTemplate(bossId === 'crimson_witch' ? 'abyssal_minotaur' : 'crimson_witch');
    const def = BOSS_DEFS[bossId];
    const wOff = Math.max(0, waveNum - 1);
    const hpMult = 1 + wOff * 0.32 + wOff * wOff * 0.04;
    const atkMult = 1 + wOff * 0.16;
    const maxHp = Math.round(def.baseHp * hpMult);
    const atk = Math.round(def.baseAtk * atkMult);

    while (bossContainer.children.length) {
      bossContainer.remove(bossContainer.children[0]);
    }
    const visualRoot = new THREE.Group();
    visualRoot.name = `GauntletBoss_${bossId}_W${waveNum}`;
    visualRoot.position.set(0, def.hoverHeight, BOSS_SPAWN_OFFSET_Z);
    bossContainer.add(visualRoot);

    activeBoss = {
      id: bossId,
      name: def.name,
      title: def.title,
      wave: waveNum,
      hp: maxHp,
      maxHp,
      displayHp: maxHp,
      atk,
      speed: def.baseSpeed * (1 + Math.min(0.35, wOff * 0.04)),
      hitRadius: def.hitRadius,
      scale: def.scale,
      hoverHeight: def.hoverHeight,
      accentHex: def.accentHex,
      accentCss: def.accentCss,
      lx: 0,
      ly: def.hoverHeight,
      lz: BOSS_SPAWN_OFFSET_Z,
      pos: new THREE.Vector3(ARENA_POS.x, ARENA_POS.y + def.hoverHeight, ARENA_POS.z + BOSS_SPAWN_OFFSET_Z),
      yaw: 0,
      alive: true,
      hurtFlash: 0,
      usingGlb: false,

      // AI state machine
      aiState: 'chase', // Witch: chase | hex_orbs | arcane_rings | blink; Minotaur: chase | bull_charge | leap_slam | cleave
      aiT: 0,
      aiCd: 1.15,
      attackIndex: 0,
      actionFired: false,
      chargeDirX: 0,
      chargeDirZ: 1,
      chargeHitDone: false,
      leapStartX: 0,
      leapStartZ: 0,
      leapTargetX: 0,
      leapTargetZ: 0,

      // Procedural rig animation phases
      recoil: 0,
      animPhase: 0,
      walkPhase: 0,
      moveBlend: 0,
      visualRoot,
      bones: Object.create(null),
      baseQuats: Object.create(null),
      basePos: Object.create(null),
      materials: [],
    };

    attachBossVisual(activeBoss);
    if (typeof burst === 'function') {
      burst(activeBoss.pos.x, activeBoss.pos.y + 1.5, activeBoss.pos.z, 26, def.accentHex, 8, 3);
    }
    if (typeof onToast === 'function') {
      onToast(`⚔️ Đợt ${waveNum} · ${def.name} xuất hiện!`);
    }
    updateHudDom();
  }

  /* ----- 6. TOP-CENTER BOSS HP / WAVE / BEST-WAVE HUD (HEADLESS SAFE) ----- */
  let hudEl = null;
  let hudStyleEl = null;

  function ensureHudDom() {
    if (typeof document === 'undefined' || !document.body) return null;
    if (hudEl) return hudEl;

    hudStyleEl = document.createElement('style');
    hudStyleEl.id = 'shadow-gauntlet-hud-style';
    hudStyleEl.textContent = `
      #shadow-gauntlet-hud {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        width: min(560px, 90vw); z-index: 950; display: none;
        font-family: "Segoe UI", system-ui, sans-serif; color: #fff5f8;
        pointer-events: none; user-select: none;
      }
      #shadow-gauntlet-hud.visible { display: block; }
      #shadow-gauntlet-hud .sg-card {
        background: linear-gradient(135deg, rgba(20, 8, 28, 0.90), rgba(46, 12, 36, 0.88));
        border: 1.5px solid rgba(255, 76, 128, 0.65);
        border-radius: 12px; padding: 10px 16px 12px;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), inset 0 0 18px rgba(255, 43, 106, 0.16);
        backdrop-filter: blur(8px);
      }
      #shadow-gauntlet-hud .sg-top {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 12px; letter-spacing: 0.08em; color: #ffd982; margin-bottom: 4px;
      }
      #shadow-gauntlet-hud .sg-exit {
        pointer-events: auto; cursor: pointer; background: rgba(255, 68, 120, 0.22);
        border: 1px solid rgba(255, 198, 110, 0.55); color: #ffe7b3;
        font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px;
      }
      #shadow-gauntlet-hud .sg-exit:hover { background: rgba(255, 68, 120, 0.45); }
      #shadow-gauntlet-hud .sg-name {
        display: flex; justify-content: space-between; align-items: baseline;
        font-size: 17px; font-weight: 800; margin-bottom: 6px;
        text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
      }
      #shadow-gauntlet-hud .sg-hp-txt { font-size: 13px; font-weight: 700; color: #ffc6d8; }
      #shadow-gauntlet-hud .sg-bar {
        position: relative; height: 12px; border-radius: 999px; overflow: hidden;
        background: rgba(8, 4, 14, 0.85); border: 1px solid rgba(255, 180, 200, 0.35);
      }
      #shadow-gauntlet-hud .sg-fill-lag {
        position: absolute; inset: 0 auto 0 0; background: #ffe4a8; transition: width 0.28s ease-out;
      }
      #shadow-gauntlet-hud .sg-fill {
        position: absolute; inset: 0 auto 0 0;
        background: linear-gradient(90deg, #b81242, #ff326e, #ff8f3c);
      }
    `;
    document.head.appendChild(hudStyleEl);

    hudEl = document.createElement('div');
    hudEl.id = 'shadow-gauntlet-hud';
    hudEl.innerHTML = `
      <div class="sg-card">
        <div class="sg-top">
          <span class="sg-wave">⚔️ HẦM NGỤC BÓNG TỐI · ĐỢT 1</span>
          <span class="sg-best">KỶ LỤC: 0</span>
          <button type="button" class="sg-exit">Rời Đấu Trường</button>
        </div>
        <div class="sg-name">
          <span class="sg-boss-title">Huyết Ma Nữ Elaina</span>
          <span class="sg-hp-txt">460 / 460</span>
        </div>
        <div class="sg-bar">
          <div class="sg-fill-lag" style="width:100%"></div>
          <div class="sg-fill" style="width:100%"></div>
        </div>
      </div>
    `;
    hudEl.querySelector('.sg-exit')?.addEventListener('click', () => {
      exitGauntlet(P?.pos);
    });
    document.body.appendChild(hudEl);
    return hudEl;
  }

  function updateHudDom() {
    if (typeof document === 'undefined') return;
    const el = active ? ensureHudDom() : hudEl;
    if (!el) return;
    el.classList.toggle('visible', active);
    if (!active) return;

    const wEl = el.querySelector('.sg-wave');
    const bEl = el.querySelector('.sg-best');
    const nEl = el.querySelector('.sg-boss-title');
    const hEl = el.querySelector('.sg-hp-txt');
    const fEl = el.querySelector('.sg-fill');
    const lEl = el.querySelector('.sg-fill-lag');

    if (wEl) wEl.textContent = `⚔️ HẦM NGỤC BÓNG TỐI · ĐỢT ${wave} · ${Math.floor(waveElapsed)}s`;
    if (bEl) bEl.textContent = `KỶ LỤC: ${bestWave}`;
    if (activeBoss) {
      const pct = clamp((activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100, 0, 100);
      const lagPct = clamp((activeBoss.displayHp / Math.max(1, activeBoss.maxHp)) * 100, 0, 100);
      if (nEl) nEl.textContent = activeBoss.alive ? activeBoss.name : `${activeBoss.name} — ĐÃ BỊ HẠ!`;
      if (hEl) hEl.textContent = `${Math.max(0, Math.ceil(activeBoss.hp))} / ${activeBoss.maxHp}`;
      if (fEl) fEl.style.width = `${pct.toFixed(1)}%`;
      if (lEl) lEl.style.width = `${lagPct.toFixed(1)}%`;
    }
  }

  /* ----- 7. FX SPAWNERS & PLAYER HIT HELPER ----- */

  function spawnHexOrb(lx, ly, lz, dirX, dirZ, dmg) {
    const slot = orbs.find((o) => !o.active);
    if (!slot) return;
    const len = Math.hypot(dirX, dirZ) || 1;
    slot.active = true;
    slot.pos.set(lx, ly, lz);
    slot.vel.set((dirX / len) * slot.speed, 0, (dirZ / len) * slot.speed);
    slot.life = 4.2;
    slot.dmg = dmg;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
  }

  function spawnTelegraphRing(lx, lz, radius, chargeDur, dmg, kind = 'arcane') {
    const slot = telegraphs.find((tg) => !tg.active);
    if (!slot) return;
    slot.active = true;
    slot.lx = lx;
    slot.lz = lz;
    slot.radius = radius;
    slot.t = 0;
    slot.chargeDur = chargeDur;
    slot.blastDur = 0.42;
    slot.detonated = false;
    slot.dmg = dmg;
    slot.kind = kind;
    const hex = kind === 'slam' ? 0xff4c1a : 0xff2b6a;
    slot.rMat.color.setHex(hex);
    slot.dMat.color.setHex(kind === 'slam' ? 0xff8a2b : 0xb838ff);
    slot.pMat.color.setHex(kind === 'slam' ? 0xff6b2b : 0xff4282);
    slot.mesh.position.set(lx, 0.06, lz);
    slot.ring.scale.setScalar(radius);
    slot.disc.scale.setScalar(0.1);
    slot.pillar.visible = false;
    slot.pillar.scale.set(radius * 0.72, 1, radius * 0.72);
    slot.mesh.visible = true;
  }

  function dealPlayerDamage(amount, sourceLabel) {
    if (!active || amount <= 0) return;
    if (typeof onPlayerHit === 'function') {
      onPlayerHit(amount, { source: sourceLabel, wave, bossId: activeBoss?.id });
    }
  }

  /* ----- 8. PROCEDURAL SKELETAL ANIMATORS ----- */

  function animateWitch(b, dt, t) {
    b.animPhase += dt * 3.1;
    const ph = b.animPhase;
    const castEnd = b.aiState === 'hex_orbs' ? 1.15 : b.aiState === 'arcane_rings' ? 1.25 : 0;
    const casting = castEnd ? smoothstep(0, 0.2, b.aiT) * (1 - smoothstep(castEnd - 0.3, castEnd, b.aiT)) : 0;
    const blinkP = b.aiState === 'blink' ? smoothstep(0, 0.22, b.aiT) * (1 - smoothstep(0.55, 0.85, b.aiT)) : 0;
    const hurt = b.recoil = damp(b.recoil, b.hurtFlash, 22, dt);

    // Graceful levitating hover & subtle dress/coat wind flutter
    const hoverBob = Math.sin(ph) * 0.14;
    b.ly = b.hoverHeight + hoverBob + casting * 0.18;
    setBonePosY(b, 'hips', Math.sin(ph * 1.1) * 0.03);
    setBoneRot(b, 'hips', 0.06 * b.moveBlend - hurt * 0.14, Math.sin(ph * 0.6) * 0.08, Math.cos(ph * 0.5) * 0.05);
    setBoneRot(b, 'spine', 0.08 * b.moveBlend + casting * 0.12, -Math.sin(ph * 0.6) * 0.06, 0);
    setBoneRot(b, 'chest', casting * 0.10 - hurt * 0.12, Math.sin(ph * 0.8) * 0.05, 0);
    setBoneRot(b, 'head', -0.05 + Math.sin(ph * 0.7) * 0.06 - hurt * 0.18, Math.sin(t * 1.3) * 0.12, 0);
    setBoneRot(b, 'hat', Math.sin(ph * 1.2) * 0.07, 0, Math.cos(ph * 0.9) * 0.06);
    setBoneRot(b, 'hair_back', 0.16 + Math.sin(ph * 1.6) * 0.14 + b.moveBlend * 0.22, Math.cos(ph * 1.1) * 0.08, 0);

    // Wand-casting right arm flourish + poised left arm
    const castWave = Math.sin(b.aiT * 7.5) * 0.26 * casting;
    setBoneRot(b, 'upperArmR', -0.22 - casting * 0.78 + castWave, -0.18, -0.25 - casting * 0.22);
    setBoneRot(b, 'lowerArmR', -0.35 - casting * 0.42 - castWave * 0.7, 0.12, 0);
    setBoneRot(b, 'handR', Math.sin(ph * 2.1) * 0.18 + castWave, 0, 0);

    setBoneRot(b, 'upperArmL', -0.12 - casting * 0.48 - blinkP * 0.6, 0.22, 0.28 + Math.sin(ph) * 0.08);
    setBoneRot(b, 'lowerArmL', -0.28 - casting * 0.35, -0.15, 0);

    // Dangling levitation legs
    setBoneRot(b, 'thighL', 0.18 + Math.sin(ph) * 0.08, 0, 0.04);
    setBoneRot(b, 'shinL', 0.26 + Math.cos(ph) * 0.08, 0, 0);
    setBoneRot(b, 'thighR', 0.10 - Math.sin(ph) * 0.08, 0, -0.04);
    setBoneRot(b, 'shinR', 0.32 - Math.cos(ph) * 0.08, 0, 0);

    // Flowing crimson cloak & skirt billow
    const billow = 0.18 + b.moveBlend * 0.24 + casting * 0.20;
    setBoneRot(b, 'coat_L', 0.05, 0, billow + Math.sin(ph * 1.5) * 0.12);
    setBoneRot(b, 'coat_R', 0.05, 0, -billow - Math.cos(ph * 1.5) * 0.12);
    setBoneRot(b, 'coat_back', billow * 1.2 + Math.sin(ph * 1.7) * 0.14, 0, 0);
    setBoneRot(b, 'skirt', Math.sin(ph * 1.3) * 0.08, 0, Math.cos(ph * 1.2) * 0.06);
  }

  function animateMinotaur(b, dt, t) {
    const charging = b.aiState === 'bull_charge';
    const leaping = b.aiState === 'leap_slam';
    const cleaving = b.aiState === 'cleave';
    const hurt = b.recoil = damp(b.recoil, b.hurtFlash, 22, dt);
    // Plant during the telegraph and accelerate into the actual charge at 0.88s.
    const rush = charging ? smoothstep(0.75, 0.92, b.aiT) * (1 - smoothstep(1.65, 1.82, b.aiT)) : 0;
    const brace = charging ? smoothstep(0, 0.24, b.aiT) * (1 - smoothstep(0.75, 0.92, b.aiT)) : 0;
    const strideRate = lerp(1.8 + b.moveBlend * 5.8, 11.5, rush);
    b.walkPhase += dt * strideRate;
    const g = b.walkPhase;
    const stride = lerp(0.44 * b.moveBlend, 0.68, rush);

    // Attack curves for slam / cleave
    let wind = 0;
    let strike = 0;
    if (leaping) {
      wind = smoothstep(0.0, 0.45, b.aiT) * (1 - smoothstep(0.55, 0.78, b.aiT));
      strike = smoothstep(0.75, 0.92, b.aiT) * (1 - smoothstep(1.10, 1.45, b.aiT));
    } else if (cleaving) {
      wind = smoothstep(0.0, 0.38, b.aiT) * (1 - smoothstep(0.40, 0.55, b.aiT));
      strike = smoothstep(0.45, 0.62, b.aiT) * (1 - smoothstep(0.75, 1.05, b.aiT));
    }
    const chargeLean = 0.38 * rush - 0.14 * brace;

    // Heavy stomping hips & torso sway
    const stomp = Math.abs(Math.sin(g)) * lerp(0.09 * b.moveBlend, 0.14, rush);
    setBonePosY(b, 'hips', stomp - strike * 0.22);
    setBoneRot(b, 'hips', 0.08 + chargeLean * 0.5 + strike * 0.22 - hurt * 0.12, Math.sin(g) * 0.12 * b.moveBlend, Math.cos(g) * 0.06 * b.moveBlend);
    setBoneRot(b, 'spine', 0.10 + chargeLean * 0.6 - wind * 0.26 + strike * 0.42, -Math.sin(g) * 0.14 * b.moveBlend + (cleaving ? (wind * -0.55 + strike * 0.75) : 0), 0);
    setBoneRot(b, 'chest', 0.06 + Math.sin(t * 2.2) * 0.04 - wind * 0.22 + strike * 0.32, cleaving ? (wind * -0.4 + strike * 0.65) : 0, 0);

    // Lowered charging horns or roaring head
    const roarPitch = -0.28 * brace + 0.48 * rush - wind * 0.24 + strike * 0.18 - hurt * 0.2;
    setBoneRot(b, 'neck', roarPitch * 0.55, Math.sin(t * 1.4) * 0.08, 0);
    setBoneRot(b, 'head', roarPitch * 0.65, Math.cos(t * 1.2) * 0.08, 0);

    // Arms & Greataxe (A-pose rest -> natural battle stance, overhead slam, wide cleave!)
    const armSw = Math.sin(g) * 0.46 * lerp(b.moveBlend, 1, rush);
    const slamRaise = wind * 1.45 - strike * 0.75;
    setBoneRot(b, 'shoulderL', 0, -armSw * 0.2, -0.06 + wind * 0.28 - strike * 0.2);
    setBoneRot(b, 'upperArmL', 0.12 - armSw * 0.5 - wind * 0.35 + strike * 0.5, -0.24 - armSw, -0.55 + slamRaise);
    setBoneRot(b, 'lowerArmL', -0.12, -0.45 - Math.max(0, armSw) * 0.3 - wind * 0.3, 0);
    setBoneRot(b, 'handL', 0, -0.15, 0);

    setBoneRot(b, 'shoulderR', 0, armSw * 0.2, 0.06 - wind * 0.28 + strike * 0.2);
    setBoneRot(b, 'upperArmR', 0.12 + armSw * 0.5 - wind * 0.45 + strike * 0.65, 0.24 + armSw + (cleaving ? (-wind * 0.9 + strike * 1.35) : 0), 0.55 - slamRaise);
    setBoneRot(b, 'lowerArmR', -0.18, 0.45 + Math.max(0, -armSw) * 0.3 + wind * 0.35, 0);
    setBoneRot(b, 'handR', strike * 0.35, 0.15, 0);

    // Powerful bipedal bull stride
    const legA = -Math.sin(g) * stride;
    const legB = -legA;
    setBoneRot(b, 'thighL', legA - strike * 0.16, 0, -0.04);
    setBoneRot(b, 'shinL', Math.max(0, Math.sin(g)) * stride * 1.05 + strike * 0.24, 0, 0);
    setBoneRot(b, 'footL', -legA * 0.32, 0, 0);
    setBoneRot(b, 'thighR', legB - strike * 0.16, 0, 0.04);
    setBoneRot(b, 'shinR', Math.max(0, -Math.sin(g)) * stride * 1.05 + strike * 0.24, 0, 0);
    setBoneRot(b, 'footR', -legB * 0.32, 0, 0);
  }

  /* ----- 9. BOSS AI STEPPERS ----- */

  function updateWitchAI(b, dt, plx, plz) {
    const dx = plx - b.lx;
    const dz = plz - b.lz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const aimYaw = Math.atan2(dx, dz);
    b.yaw = turnToward(b.yaw, aimYaw, dt * 5.2);

    b.aiT += dt;
    b.aiCd = Math.max(0, b.aiCd - dt);

    if (b.aiState === 'chase') {
      // Hovering ranged kiting: stay in 10..17m sweet spot while gliding laterally
      const orbDir = (b.attackIndex % 2 === 0 ? 1 : -1);
      let vx = 0, vz = 0;
      if (dist > 16.5) {
        vx = (dx / dist) * b.speed;
        vz = (dz / dist) * b.speed;
      } else if (dist < 8.0) {
        vx = -(dx / dist) * b.speed * 0.72;
        vz = -(dz / dist) * b.speed * 0.72;
      }
      // Graceful lateral strafe
      vx += (-dz / dist) * orbDir * b.speed * 0.52;
      vz += (dx / dist) * orbDir * b.speed * 0.52;
      b.lx += vx * dt;
      b.lz += vz * dt;
      b.moveBlend = damp(b.moveBlend, 1, 6, dt);

      if (b.aiCd <= 0) {
        const cycle = ['hex_orbs', 'arcane_rings', 'blink'][b.attackIndex % 3];
        b.attackIndex++;
        b.aiState = cycle;
        b.aiT = 0;
        b.actionFired = false;
      }
    } else if (b.aiState === 'hex_orbs') {
      b.moveBlend = damp(b.moveBlend, 0.25, 6, dt);
      if (!b.actionFired && b.aiT >= 0.42) {
        b.actionFired = true;
        const baseA = Math.atan2(dx, dz);
        for (const spread of [-0.34, 0, 0.34]) {
          const a = baseA + spread;
          spawnHexOrb(b.lx + Math.sin(a) * 1.4, 1.85, b.lz + Math.cos(a) * 1.4, Math.sin(a), Math.cos(a), b.atk);
        }
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + b.lx, ARENA_POS.y + 1.8, ARENA_POS.z + b.lz, 14, 0xff2b6a, 6, 2);
        }
      }
      if (b.aiT >= 1.15) {
        b.aiState = 'chase';
        b.aiT = 0;
        b.aiCd = 1.45;
      }
    } else if (b.aiState === 'arcane_rings') {
      b.moveBlend = damp(b.moveBlend, 0.15, 6, dt);
      if (!b.actionFired && b.aiT >= 0.35) {
        b.actionFired = true;
        spawnTelegraphRing(plx, plz, 4.4, 1.05, Math.round(b.atk * 1.25), 'arcane');
        const flankA = Math.atan2(dz, dx) + 1.15;
        spawnTelegraphRing(
          clamp(plx + Math.cos(flankA) * 5.8, -ARENA_RADIUS + 5, ARENA_RADIUS - 5),
          clamp(plz + Math.sin(flankA) * 5.8, -ARENA_RADIUS + 5, ARENA_RADIUS - 5),
          3.8,
          1.22,
          b.atk,
          'arcane'
        );
      }
      if (b.aiT >= 1.25) {
        b.aiState = 'chase';
        b.aiT = 0;
        b.aiCd = 1.55;
      }
    } else if (b.aiState === 'blink') {
      b.moveBlend = damp(b.moveBlend, 0.1, 8, dt);
      if (!b.actionFired && b.aiT >= 0.32) {
        b.actionFired = true;
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + b.lx, ARENA_POS.y + 1.5, ARENA_POS.z + b.lz, 18, 0xc84dff, 7, 2);
        }
        const angle = Math.atan2(b.lz - plz, b.lx - plx) + 1.75;
        const r = 13.5;
        b.lx = clamp(plx + Math.cos(angle) * r, -ARENA_RADIUS + 6, ARENA_RADIUS - 6);
        b.lz = clamp(plz + Math.sin(angle) * r, -ARENA_RADIUS + 6, ARENA_RADIUS - 6);
        const ndx = plx - b.lx, ndz = plz - b.lz;
        b.yaw = Math.atan2(ndx, ndz);
        // Immediate flank hex shot after blink
        spawnHexOrb(b.lx, 1.85, b.lz, ndx, ndz, b.atk);
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + b.lx, ARENA_POS.y + 1.5, ARENA_POS.z + b.lz, 20, 0xff2b6a, 8, 2);
        }
      }
      if (b.aiT >= 0.85) {
        b.aiState = 'chase';
        b.aiT = 0;
        b.aiCd = 1.2;
      }
    }
  }

  function updateMinotaurAI(b, dt, plx, plz) {
    const dx = plx - b.lx;
    const dz = plz - b.lz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const aimYaw = Math.atan2(dx, dz);

    b.aiT += dt;
    b.aiCd = Math.max(0, b.aiCd - dt);

    if (b.aiState === 'chase') {
      b.yaw = turnToward(b.yaw, aimYaw, dt * 4.2);
      b.ly = 0;
      if (dist > 3.9) {
        b.lx += (dx / dist) * b.speed * dt;
        b.lz += (dz / dist) * b.speed * dt;
        b.moveBlend = damp(b.moveBlend, 1, 6, dt);
      } else {
        b.moveBlend = damp(b.moveBlend, 0.1, 8, dt);
      }

      if (b.aiCd <= 0) {
        let next = 'cleave';
        if (dist > 7.0) {
          next = b.attackIndex % 2 === 0 ? 'bull_charge' : 'leap_slam';
        } else {
          next = b.attackIndex % 3 === 2 ? 'leap_slam' : 'cleave';
        }
        b.attackIndex++;
        b.aiState = next;
        b.aiT = 0;
        b.actionFired = false;
        b.chargeHitDone = false;
        b.chargeDirX = dx / dist;
        b.chargeDirZ = dz / dist;
        b.leapStartX = b.lx;
        b.leapStartZ = b.lz;
        b.leapTargetX = clamp(plx, -ARENA_RADIUS + 5, ARENA_RADIUS - 5);
        b.leapTargetZ = clamp(plz, -ARENA_RADIUS + 5, ARENA_RADIUS - 5);
      }
    } else if (b.aiState === 'bull_charge') {
      // Phase 1 (0..0.88s): plant hooves & telegraph blazing crimson charge lane
      if (b.aiT < 0.88) {
        b.moveBlend = damp(b.moveBlend, 0, 8, dt);
        b.yaw = turnToward(b.yaw, aimYaw, dt * 3.0);
        b.chargeDirX = Math.sin(b.yaw);
        b.chargeDirZ = Math.cos(b.yaw);
        chargeLane.visible = true;
        chargeLane.position.set(b.lx, 0.06, b.lz);
        chargeLane.rotation.y = b.yaw;
        laneMat.opacity = 0.24 + Math.sin(b.aiT * 18) * 0.14;
      } else if (b.aiT < 1.82) {
        // Phase 2: high-speed crimson bull-rush stampede!
        chargeLane.visible = false;
        b.moveBlend = damp(b.moveBlend, 1, 18, dt);
        const chargeSpeed = 23.0;
        b.lx += b.chargeDirX * chargeSpeed * dt;
        b.lz += b.chargeDirZ * chargeSpeed * dt;
        if (!b.chargeHitDone && Math.hypot(plx - b.lx, plz - b.lz) < 3.4) {
          b.chargeHitDone = true;
          dealPlayerDamage(Math.round(b.atk * 1.3), 'Ngưu Ma Vương · Húc Điên Cuồng');
          if (typeof addShake === 'function') addShake(0.55);
        }
      } else {
        chargeLane.visible = false;
        b.aiState = 'chase';
        b.aiT = 0;
        b.aiCd = 1.5;
      }
    } else if (b.aiState === 'leap_slam') {
      // Crouch and mark the landing before lift-off.
      b.moveBlend = damp(b.moveBlend, 0, 8, dt);
      if (!b.actionFired) {
        b.actionFired = true;
        spawnTelegraphRing(b.leapTargetX, b.leapTargetZ, 5.4, 0.85, Math.round(b.atk * 1.35), 'slam');
      }
      if (b.aiT - dt <= 0.86) {
        const u = clamp((b.aiT - 0.22) / 0.64, 0, 1);
        const travel = smoothstep(0, 1, u);
        b.lx = lerp(b.leapStartX, b.leapTargetX, travel);
        b.lz = lerp(b.leapStartZ, b.leapTargetZ, travel);
        b.ly = 4 * u * (1 - u) * 5.6;
        const yaw = Math.atan2(b.leapTargetX - b.leapStartX, b.leapTargetZ - b.leapStartZ);
        b.yaw = turnToward(b.yaw, yaw, dt * 6);
      }
      if (b.aiT > 0.86) {
        b.ly = 0;
        if (!shockwave.active && b.aiT < 1.0) {
          // Unleash expanding axe ground-slam shockwave!
          shockwave.active = true;
          shockwave.lx = b.lx;
          shockwave.lz = b.lz;
          shockwave.r = 1.5;
          shockwave.t = 0;
          shockwave.hitDone = false;
          shockwave.dmg = b.atk;
          shockMesh.position.set(b.lx, 0.14, b.lz);
          shockMesh.scale.setScalar(1.5);
          shockMesh.visible = true;
          if (typeof addShake === 'function') addShake(0.68);
          if (typeof burst === 'function') {
            burst(ARENA_POS.x + b.lx, ARENA_POS.y + 0.6, ARENA_POS.z + b.lz, 28, 0xff541f, 10, 3);
          }
        }
      }
      if (b.aiT >= 1.48) {
        b.ly = 0;
        b.aiState = 'chase';
        b.aiT = 0;
        b.aiCd = 1.6;
      }
    } else if (b.aiState === 'cleave') {
      b.moveBlend = damp(b.moveBlend, 0.1, 8, dt);
      b.yaw = turnToward(b.yaw, aimYaw, dt * 3.5);
      if (!b.actionFired && b.aiT >= 0.52) {
        b.actionFired = true;
        if (dist < 4.9) {
          dealPlayerDamage(b.atk, 'Ngưu Ma Vương · Trảm Rìu Vực Thẳm');
          if (typeof addShake === 'function') addShake(0.4);
        }
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + b.lx + Math.sin(b.yaw) * 2.2, ARENA_POS.y + 1.5, ARENA_POS.z + b.lz + Math.cos(b.yaw) * 2.2, 16, 0xff4b1f, 7, 2);
        }
      }
      if (b.aiT >= 1.1) {
        b.aiState = 'chase';
        b.aiT = 0;
        b.aiCd = 1.25;
      }
    }
  }

  /* ----- 10. PUBLIC METHODS ----- */

  function isActive() {
    return active;
  }

  function isNearPortal(pos) {
    if (!pos || active) return false;
    const dx = finite(pos.x, 99999) - PORTAL_POS.x;
    const dz = finite(pos.z, 99999) - PORTAL_POS.z;
    return Math.hypot(dx, dz) <= PORTAL_INTERACT_RADIUS;
  }

  function isNearReturnPortal(pos) {
    if (!pos || !active) return false;
    const dx = finite(pos.x, 0) - returnPortalPos.x;
    const dz = finite(pos.z, 0) - returnPortalPos.z;
    return Math.hypot(dx, dz) <= PORTAL_INTERACT_RADIUS;
  }

  function getInteractPrompt(pos) {
    if (!pos) return null;
    if (!active && isNearPortal(pos)) {
      return '[E] Bước vào Hầm Ngục Bóng Tối · Đấu Trường Boss Vô Tận';
    }
    if (active && isNearReturnPortal(pos)) {
      return '[E] Rời Hầm Ngục Bóng Tối · Trở Về Thế Giới Mở';
    }
    return null;
  }

  function enterGauntlet(playerPos) {
    if (disposed) return false;
    const targetPos = playerPos || P?.pos;
    if (!active && targetPos && Number.isFinite(targetPos.x) && Number.isFinite(targetPos.z)) {
      savedReturnPos = {
        x: targetPos.x,
        y: finite(targetPos.y, sampleGround(targetPos.x, targetPos.z, portalY)),
        z: targetPos.z,
      };
    } else if (!active) {
      savedReturnPos = { x: PORTAL_POS.x, y: portalY, z: PORTAL_POS.z + 6.5 };
    }

    active = true;
    arenaGroup.visible = true;

    const spawnX = ARENA_POS.x;
    const spawnY = ARENA_POS.y;
    const spawnZ = ARENA_POS.z + PLAYER_SPAWN_OFFSET_Z;
    if (targetPos && typeof targetPos.set === 'function') {
      targetPos.set(spawnX, spawnY, spawnZ);
    } else if (targetPos) {
      targetPos.x = spawnX;
      targetPos.y = spawnY;
      targetPos.z = spawnZ;
    }
    if (P && P.pos && P.pos !== targetPos) {
      P.pos.set(spawnX, spawnY, spawnZ);
    }
    if (P) {
      P.face = Math.PI;
      P.faceT = Math.PI;
      P.vy = 0;
      P.grounded = true;
    }

    spawnWave(1);
    return true;
  }

  function exitGauntlet(playerPos) {
    if (!active) return false;
    active = false;
    arenaGroup.visible = false;
    clearArenaFX();
    activeBoss = null;
    while (bossContainer.children.length) {
      bossContainer.remove(bossContainer.children[0]);
    }
    intermissionT = 0;

    const rx = finite(savedReturnPos.x, PORTAL_POS.x);
    const rz = finite(savedReturnPos.z, PORTAL_POS.z + 6.5);
    const ry = sampleGround(rx, rz, portalY);
    const targetPos = playerPos || P?.pos;
    if (targetPos && typeof targetPos.set === 'function') {
      targetPos.set(rx, ry, rz);
    } else if (targetPos) {
      targetPos.x = rx;
      targetPos.y = ry;
      targetPos.z = rz;
    }
    if (P && P.pos && P.pos !== targetPos) {
      P.pos.set(rx, ry, rz);
    }
    if (P) {
      P.vy = 0;
      P.grounded = true;
    }

    updateHudDom();
    if (typeof onToast === 'function') {
      onToast(`🚪 Đã rời Hầm Ngục Bóng Tối · Kỷ lục: Đợt ${bestWave}`);
    }
    return true;
  }

  function interact(playerPos) {
    if (!active && isNearPortal(playerPos)) return enterGauntlet(playerPos);
    if (active && isNearReturnPortal(playerPos)) return exitGauntlet(playerPos);
    return false;
  }

  function floorAt(x, z) {
    if (!active) return null;
    const dx = finite(x, 1e9) - ARENA_POS.x;
    const dz = finite(z, 1e9) - ARENA_POS.z;
    return Math.hypot(dx, dz) <= ARENA_RADIUS + 2.5 ? ARENA_POS.y : null;
  }

  function collide(pos, rad = 0.45) {
    if (!active || !pos) return false;
    let clamped = false;
    const maxR = ARENA_RADIUS - 1.15 - Math.max(0, rad);
    const dx = pos.x - ARENA_POS.x;
    const dz = pos.z - ARENA_POS.z;
    const d = Math.hypot(dx, dz);
    if (d > maxR && d > 1e-5) {
      const s = maxR / d;
      pos.x = ARENA_POS.x + dx * s;
      pos.z = ARENA_POS.z + dz * s;
      clamped = true;
    }
    if (pos.y < ARENA_POS.y) {
      pos.y = ARENA_POS.y;
      clamped = true;
    }
    return clamped;
  }

  function getAtmosphereOverride() {
    if (!active) return null;
    return {
      fogHex: 0x220c2c,
      skyTintHex: 0x3b1240,
      ambientHex: 0xd488ff,
      fogBlend: 0.56,
    };
  }

  function handleWaveCleared(boss) {
    boss.alive = false;
    boss.hp = 0;
    clearArenaFX();

    const clearedWave = wave;
    totalWavesCleared++;
    if (clearedWave > bestWave) bestWave = clearedWave;

    const coins = Math.round(160 + clearedWave * 85 + (clearedWave % 2 === 0 ? 40 : 0));
    const xp = Math.round(180 + clearedWave * 95);
    totalCoinsEarned += coins;

    if (typeof burst === 'function') {
      burst(boss.pos.x, boss.pos.y + 1.8, boss.pos.z, 36, 0xffd252, 11, 4);
    }
    if (typeof addShake === 'function') addShake(0.45);
    if (typeof onReward === 'function') {
      onReward({
        wave: clearedWave,
        bossId: boss.id,
        bossName: boss.name,
        coins,
        xp,
        bestWave,
      });
    }
    if (typeof onToast === 'function') {
      onToast(`🏆 Hạ gục ${boss.name} (Đợt ${clearedWave})! +${coins}🪙 +${xp} XP`);
    }

    intermissionT = WAVE_INTERMISSION_SEC;
    updateHudDom();
  }

  function damageActiveBoss(pos, face = 0, range = 4.2, arc = Math.PI * 0.85, dmg = 25) {
    if (!active || !activeBoss || !activeBoss.alive || !pos) return 0;
    const b = activeBoss;
    const dx = b.pos.x - finite(pos.x, 0);
    const dz = b.pos.z - finite(pos.z, 0);
    const dy = Math.abs(b.pos.y - finite(pos.y, ARENA_POS.y));
    const dist = Math.hypot(dx, dz);

    if (dist > finite(range, 4.2) + b.hitRadius || dy > 6.5) return 0;

    // Facing cone check: arc is a half-angle matching bosses.js (Math.PI = full 360° AoE)
    if (arc < Math.PI - 0.05 && dist > b.hitRadius + 1.1) {
      const toAngle = Math.atan2(dx, dz);
      const diff = Math.abs(wrapAngle(toAngle - finite(face, 0)));
      if (diff > arc + 0.25) return 0;
    }

    const deal = Math.max(1, Math.round(finite(dmg, 25)));
    b.hp = Math.max(0, b.hp - deal);
    b.hurtFlash = 1.0;
    totalDamageDealt += deal;

    // Subtle knockback impulse (clamped inside arena)
    if (dist > 0.01) {
      const kb = b.id === 'crimson_witch' ? 0.55 : 0.25;
      b.lx += (dx / dist) * kb;
      b.lz += (dz / dist) * kb;
    }

    if (typeof burst === 'function') {
      burst(b.pos.x, b.pos.y + 1.6, b.pos.z, 12, b.accentHex, 6, 2);
    }

    if (b.hp <= 0) {
      handleWaveCleared(b);
    } else {
      updateHudDom();
    }
    return 1;
  }

  function update(dt, t = 0, playerPos = null, night = 0) {
    if (disposed) return;
    const safeDt = clamp(finite(dt, 0), 0, 0.1);
    const safeT = finite(t, 0);
    const nightBoost = 1 + clamp(finite(night, 0), 0, 1) * 0.55;

    // 1. Overworld Archway idle animation (lightweight, always crisp)
    portalVortexMat.uniforms.uTime.value = safeT;
    outerRuneRing.rotation.z = safeT * 0.72;
    innerRuneRing.rotation.z = -safeT * 1.18;
    innerRuneRing.rotation.x = Math.sin(safeT * 1.4) * 0.22;
    crimsonGlowMat.emissiveIntensity = (1.25 + Math.sin(safeT * 2.8) * 0.25) * nightBoost;

    if (!active) {
      if (arenaGroup.visible) arenaGroup.visible = false;
      const pCheck = playerPos || P?.pos;
      if (pCheck && !templates.crimson_witch && !templatePromises.crimson_witch && (!canAutoLoad || canAutoLoad())) {
        const pdx = finite(pCheck.x, 99999) - PORTAL_POS.x;
        const pdz = finite(pCheck.z, 99999) - PORTAL_POS.z;
        if (Math.hypot(pdx, pdz) < 24) {
          ensureTemplate('crimson_witch');
        }
      }
      return;
    }

    // 2. Shadow Citadel Arena shaders & Return Portal animation
    domeMat.uniforms.uTime.value = safeT;
    barrierMat.uniforms.uTime.value = safeT;
    returnVortexMat.uniforms.uTime.value = safeT;
    returnRing.rotation.z = -safeT * 0.9;
    waveElapsed += safeDt;

    const pRef = playerPos || P?.pos;
    const plx = pRef ? clamp(finite(pRef.x, ARENA_POS.x) - ARENA_POS.x, -ARENA_RADIUS + 2, ARENA_RADIUS - 2) : 0;
    const plz = pRef ? clamp(finite(pRef.z, ARENA_POS.z + PLAYER_SPAWN_OFFSET_Z) - ARENA_POS.z, -ARENA_RADIUS + 2, ARENA_RADIUS - 2) : PLAYER_SPAWN_OFFSET_Z;

    // 3. Wave intermission -> auto-advance to next endless wave!
    if (intermissionT > 0) {
      intermissionT -= safeDt;
      if (activeBoss) {
        activeBoss.visualRoot.scale.multiplyScalar(Math.max(0.01, 1 - safeDt * 1.6));
      }
      if (intermissionT <= 0) {
        spawnWave(wave + 1);
      }
      updateHudDom();
      return;
    }

    // 4. Update active boss AI + procedural skeletal animation + hurt flash
    if (activeBoss && activeBoss.alive) {
      const b = activeBoss;
      if (b.id === 'crimson_witch') {
        updateWitchAI(b, safeDt, plx, plz);
        animateWitch(b, safeDt, safeT);
      } else {
        updateMinotaurAI(b, safeDt, plx, plz);
        animateMinotaur(b, safeDt, safeT);
      }

      // Clamp boss inside colosseum floor
      const br = Math.hypot(b.lx, b.lz);
      const maxBr = ARENA_RADIUS - 3.0;
      if (br > maxBr && br > 1e-4) {
        b.lx = (b.lx / br) * maxBr;
        b.lz = (b.lz / br) * maxBr;
      }

      b.visualRoot.position.set(b.lx, b.ly, b.lz);
      b.visualRoot.rotation.y = b.yaw;
      b.pos.set(ARENA_POS.x + b.lx, ARENA_POS.y + b.ly, ARENA_POS.z + b.lz);

      // Smooth HP bar trailing lag & material hurt flash
      b.displayHp = lerp(b.displayHp, b.hp, clamp(safeDt * 6.5, 0, 1));
      if (b.hurtFlash > 0) {
        b.hurtFlash = Math.max(0, b.hurtFlash - safeDt * 4.5);
        for (const m of b.materials) {
          if (m.emissive) {
            const baseE = m.userData.baseEmissive;
            if (b.hurtFlash > 0.02) {
              m.emissive.setHex(0xff5278);
              m.emissiveIntensity = 0.75 * b.hurtFlash;
            } else if (baseE) {
              m.emissive.copy(baseE);
              m.emissiveIntensity = m.userData.baseEmissiveIntensity;
            } else {
              m.emissive.setHex(0x000000);
              m.emissiveIntensity = 0;
            }
          }
        }
      }
    }

    // 5. Update homing crimson hex orbs
    for (const o of orbs) {
      if (!o.active) continue;
      o.life -= safeDt;
      if (o.life <= 0) {
        o.active = false;
        o.mesh.visible = false;
        continue;
      }
      // Gentle homing steering toward player
      const toX = plx - o.pos.x;
      const toZ = plz - o.pos.z;
      const d = Math.hypot(toX, toZ) || 0.001;
      const steer = clamp(safeDt * 2.2, 0, 1);
      o.vel.x = lerp(o.vel.x, (toX / d) * o.speed, steer);
      o.vel.z = lerp(o.vel.z, (toZ / d) * o.speed, steer);
      o.pos.x += o.vel.x * safeDt;
      o.pos.z += o.vel.z * safeDt;
      o.pos.y = 1.35 + Math.sin(safeT * 8 + o.life * 4) * 0.18;
      o.mesh.position.copy(o.pos);
      o.halo.rotation.z = safeT * 5.0;

      if (d < 1.35) {
        o.active = false;
        o.mesh.visible = false;
        dealPlayerDamage(o.dmg, 'Huyết Ma Nữ · Cầu Lời Nguyền');
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + o.pos.x, ARENA_POS.y + o.pos.y, ARENA_POS.z + o.pos.z, 14, 0xff2b6a, 6, 2);
        }
      } else if (Math.hypot(o.pos.x, o.pos.z) > ARENA_RADIUS) {
        o.active = false;
        o.mesh.visible = false;
      }
    }

    // 6. Update telegraphed arcane / slam floor rings
    for (const tg of telegraphs) {
      if (!tg.active) continue;
      tg.t += safeDt;
      if (tg.t < tg.chargeDur) {
        const u = clamp(tg.t / tg.chargeDur, 0, 1);
        tg.disc.scale.setScalar(Math.max(0.08, u * tg.radius));
        tg.rMat.opacity = 0.55 + u * 0.4;
      } else if (!tg.detonated) {
        tg.detonated = true;
        tg.pillar.visible = true;
        tg.pMat.opacity = 0.78;
        if (Math.hypot(plx - tg.lx, plz - tg.lz) <= tg.radius + 0.5) {
          dealPlayerDamage(tg.dmg, tg.kind === 'slam' ? 'Ngưu Ma Vương · Dậm Rìu Địa Chấn' : 'Huyết Ma Nữ · Vòng Ma Pháp Huyết');
        }
        if (typeof addShake === 'function') addShake(0.32);
        if (typeof burst === 'function') {
          burst(ARENA_POS.x + tg.lx, ARENA_POS.y + 0.8, ARENA_POS.z + tg.lz, 18, tg.kind === 'slam' ? 0xff5a1f : 0xff2b6a, 8, 3);
        }
      } else {
        const bt = clamp((tg.t - tg.chargeDur) / tg.blastDur, 0, 1);
        tg.pMat.opacity = (1 - bt) * 0.78;
        tg.rMat.opacity = (1 - bt) * 0.65;
        tg.dMat.opacity = (1 - bt) * 0.25;
        if (bt >= 1) {
          tg.active = false;
          tg.mesh.visible = false;
          tg.pillar.visible = false;
        }
      }
    }

    // 7. Update expanding leap-slam shockwave ring
    if (shockwave.active) {
      shockwave.t += safeDt;
      const u = clamp(shockwave.t / 0.65, 0, 1);
      shockwave.r = lerp(1.5, shockwave.maxR, u);
      shockMesh.scale.setScalar(shockwave.r);
      shockMat.opacity = (1 - u) * 0.88;
      const pd = Math.hypot(plx - shockwave.lx, plz - shockwave.lz);
      if (!shockwave.hitDone && Math.abs(pd - shockwave.r) < 1.35) {
        shockwave.hitDone = true;
        dealPlayerDamage(shockwave.dmg, 'Ngưu Ma Vương · Sóng Địa Chấn');
      }
      if (u >= 1) {
        shockwave.active = false;
        shockMesh.visible = false;
      }
    }

    updateHudDom();
  }

  function getState() {
    return {
      active,
      wave,
      bestWave,
      intermissionT: Math.max(0, intermissionT),
      waveElapsed,
      arenaVisible: arenaGroup.visible,
      boss: activeBoss
        ? {
            id: activeBoss.id,
            name: activeBoss.name,
            hp: activeBoss.hp,
            maxHp: activeBoss.maxHp,
            atk: activeBoss.atk,
            alive: activeBoss.alive,
            aiState: activeBoss.aiState,
            usingGlb: activeBoss.usingGlb,
            pos: { x: activeBoss.pos.x, y: activeBoss.pos.y, z: activeBoss.pos.z },
          }
        : null,
    };
  }

  function snapshot() {
    return {
      bestWave,
      totalWavesCleared,
      totalCoinsEarned,
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') return false;
    if (Number.isSafeInteger(data.bestWave) && data.bestWave >= 0) bestWave = data.bestWave;
    if (Number.isSafeInteger(data.totalWavesCleared) && data.totalWavesCleared >= 0) totalWavesCleared = data.totalWavesCleared;
    if (Number.isSafeInteger(data.totalCoinsEarned) && data.totalCoinsEarned >= 0) totalCoinsEarned = data.totalCoinsEarned;
    updateHudDom();
    return true;
  }

  function getStats() {
    let arenaVisibleMeshes = 0;
    if (arenaGroup.visible) {
      arenaGroup.traverse((o) => {
        if ((o.isMesh || o.isSkinnedMesh) && o.visible) arenaVisibleMeshes++;
      });
    }
    return {
      active,
      wave,
      bestWave,
      totalWavesCleared,
      totalDamageDealt,
      totalCoinsEarned,
      arenaVisible: arenaGroup.visible,
      arenaDrawCalls: arenaVisibleMeshes,
      loadedTemplates: Object.keys(templates),
      portalPos: portalPosFull,
      arenaPos: ARENA_POS,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    active = false;
    arenaGroup.visible = false;
    clearArenaFX();
    activeBoss = null;

    if (hudEl && hudEl.parentNode) hudEl.parentNode.removeChild(hudEl);
    if (hudStyleEl && hudStyleEl.parentNode) hudStyleEl.parentNode.removeChild(hudStyleEl);
    hudEl = null;
    hudStyleEl = null;

    if (root.parent) root.parent.remove(root);
    for (const g of ownedGeos) {
      if (g && typeof g.dispose === 'function') g.dispose();
    }
    for (const m of ownedMats) {
      if (m && typeof m.dispose === 'function') m.dispose();
    }
    for (const tex of ownedTextures) {
      if (tex && typeof tex.dispose === 'function') tex.dispose();
    }
    ownedGeos.length = 0;
    ownedMats.length = 0;
    ownedTextures.length = 0;
  }

  return {
    root,
    ARENA_POS,
    PORTAL_POS: portalPosFull,
    ready,
    ensureLoaded,
    ensureTemplate,
    isActive,
    isNearPortal,
    isNearReturnPortal,
    getInteractPrompt,
    interact,
    enterGauntlet,
    exitGauntlet,
    floorAt,
    collide,
    getAtmosphereOverride,
    damageActiveBoss,
    getState,
    update,
    snapshot,
    restore,
    getStats,
    dispose,
  };
}
