/* ===== REALISTIC 3D DESTRUCTIBLE EARTH FRACTURE & WALKABLE CRATER ENGINE =====
 * Self-contained ES module for Aether Hunters (Three.js r170).
 * Exported API: createEarthShatter(ctx)
 *   ctx = {
 *     THREE, scene, camera, groundY, terrainColor, isInsideMetropolis, zoneAt, S, renderer,
 *     canDeformTerrain, onTerrainDeform
 *   }
 *   returns {
 *     shatter(x, z, opts),
 *     triggerSlabQuake(x, z, radius, energyHex, opts),
 *     triggerSlashGouge(x, z, face, range, energyHex, opts),
 *     triggerLevitationRocks(x, z, radius, dur, energyHex, opts),
 *     getCraterOffset(wx, wz),
 *     getCraterScore(wx, wz),
 *     update(dt, t),
 *     dispose(),
 *     getActiveStats()
 *   }
 *
 * Engineering guarantees:
 *   - Real walkable 3D terrain crater carving pool (up to 4 active physical depressed holes,
 *     raised torn-earth berm lips, 14–18s solid linger + 3s smooth re-heal synced via onTerrainDeform)
 *   - Surface-aware dual-tone materials (top turf/asphalt/snow vs fractured soil/granite/concrete underside)
 *   - Procedural 512x512 rock albedo, rock bump & soft billowing dust textures (SRGBColorSpace, anisotropy 8, headless-safe)
 *   - 3 pooled sculpted 3D concave rock-pit liner meshes (plunging down to -depth with terraced fractured walls,
 *     falling back to crisp flat-surface parallax Voronoi cavity on non-deformable plazas) + 84 3D rim slabs
 *   - 96 multi-bounce 3D boulders (with gravitational levitation mode) + 80 pebbles + 48 NormalBlending dust plumes + 40 crack embers
 *   - 0 draw calls when idle; <= 10 draw calls peak even with 3 simultaneous craters
 *   - 100% pre-allocated pools & scratch math (ZERO per-frame GC allocations)
 *   - Windows ANGLE/D3D11 safe: EVERY GLSL pow() uses safePow(max(base, 0.0001), exp); clamped outputs; zero NaNs
 */

const TAU = Math.PI * 2;
const GRAVITY = -25.0; // Heavy anime-realistic rock gravity (m/s^2)

const MAX_HOLES = 4;    // Up to 4 simultaneous real walkable terrain-carved crater holes
const MAX_CRATERS = 3;
const MAX_SLABS_A = 48; // Wide polygonal fractured ground plates
const MAX_SLABS_B = 36; // Sharp upturned wedge / rock-tooth slabs
const MAX_SLABS = MAX_SLABS_A + MAX_SLABS_B; // 84 total across 3 craters
const MAX_ROCKS_A = 56; // Angular fractured boulders
const MAX_ROCKS_B = 40; // Flat-sheared slab chunks
const MAX_ROCKS = MAX_ROCKS_A + MAX_ROCKS_B; // 96 total
const MAX_PEBBLES = 80; // High-speed gravel & dirt clod spray
const MAX_DUST = 48;    // Soft NormalBlending billowing dust clouds
const MAX_EMBERS = 40;  // Rising glowing fissure sparks

const ROCK_IDLE = 0;
const ROCK_FLYING = 1;
const ROCK_LEVITATE = 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/* ============================================================================
 * 1. HEADLESS-SAFE PROCEDURAL 512x512 TEXTURES (ROCK ALBEDO, ROCK BUMP, DUST)
 * ============================================================================ */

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
  return null;
}

function get2d(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try {
    const g = canvas.getContext('2d');
    if (g && typeof g.fillRect === 'function') return g;
  } catch (_) {
    // Headless fallback
  }
  return null;
}

function resolveAnisotropy(renderer) {
  if (renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function') {
    return clamp(Math.floor(renderer.capabilities.getMaxAnisotropy()), 1, 8);
  }
  return 8;
}

function makeFallbackTexture(THREE, rVal, gVal, bVal, aVal, srgb, repeat, aniso) {
  const size = 4;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = rVal;
    data[i * 4 + 1] = gVal;
    data[i * 4 + 2] = bVal;
    data[i * 4 + 3] = aVal;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function wrapOffsets(x, y, margin, size) {
  const xs = [0];
  const ys = [0];
  if (x < margin) xs.push(size);
  else if (x > size - margin) xs.push(-size);
  if (y < margin) ys.push(size);
  else if (y > size - margin) ys.push(-size);
  return { xs, ys };
}

function buildProceduralTextures(THREE, renderer) {
  const aniso = resolveAnisotropy(renderer);
  const S = 512;

  // --- 1A. Fractured Stratified Rock / Soil / Aggregate Albedo + Bump (512x512 seamless) ---
  const rockColCanvas = makeCanvas(S, S);
  const rockBumpCanvas = makeCanvas(S, S);
  const cg = get2d(rockColCanvas);
  const bg = get2d(rockBumpCanvas);

  let rockColorTex;
  let rockBumpTex;

  if (cg && bg) {
    const rnd = makeRng(9187);

    // High-key neutral geological base so per-instance turf/asphalt/soil/snow colors stay rich & accurate
    cg.fillStyle = '#e2dfd8';
    cg.fillRect(0, 0, S, S);
    bg.fillStyle = '#848484';
    bg.fillRect(0, 0, S, S);

    // Layer 1: Stratified horizontal sedimentary / fractured rock bands (wrapped cleanly)
    for (let i = 0; i < 64; i++) {
      const y = rnd() * S;
      const h = 4 + rnd() * 18;
      const bright = rnd() > 0.45;
      const tone = Math.floor(bright ? 215 + rnd() * 35 : 162 + rnd() * 36);
      const bTone = Math.floor(bright ? 148 + rnd() * 48 : 82 + rnd() * 40);
      cg.fillStyle = `rgba(${tone},${tone - 2},${tone - 6},0.22)`;
      bg.fillStyle = `rgba(${bTone},${bTone},${bTone},0.25)`;
      const yOffs = y < h ? [0, S] : y > S - h ? [0, -S] : [0];
      for (let oi = 0; oi < yOffs.length; oi++) {
        cg.fillRect(0, y + yOffs[oi], S, h);
        bg.fillRect(0, y + yOffs[oi], S, h);
      }
    }

    // Layer 2: Angular mineral cleavage facets (polygonal chipped stone planes)
    for (let i = 0; i < 240; i++) {
      const cx = rnd() * S;
      const cy = rnd() * S;
      const rad = 10 + rnd() * 30;
      const sides = 4 + Math.floor(rnd() * 3);
      const baseA = rnd() * TAU;
      const light = rnd() > 0.48;
      const cVal = Math.floor(light ? 220 + rnd() * 32 : 142 + rnd() * 44);
      const bVal = Math.floor(light ? 164 + rnd() * 64 : 52 + rnd() * 54);
      const cFill = `rgba(${cVal},${cVal - 2},${cVal - 5},0.24)`;
      const bFill = `rgba(${bVal},${bVal},${bVal},0.28)`;
      const pts = [];
      for (let k = 0; k < sides; k++) {
        const a = baseA + (k / sides) * TAU + (rnd() - 0.5) * 0.42;
        const rr = rad * (0.62 + rnd() * 0.52);
        pts.push(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      const { xs, ys } = wrapOffsets(cx, cy, rad * 1.4, S);
      for (let ix = 0; ix < xs.length; ix++) {
        for (let iy = 0; iy < ys.length; iy++) {
          const ox = cx + xs[ix];
          const oy = cy + ys[iy];
          cg.fillStyle = cFill;
          cg.beginPath();
          cg.moveTo(ox + pts[0], oy + pts[1]);
          for (let k = 2; k < pts.length; k += 2) cg.lineTo(ox + pts[k], oy + pts[k + 1]);
          cg.closePath();
          cg.fill();

          bg.fillStyle = bFill;
          bg.beginPath();
          bg.moveTo(ox + pts[0], oy + pts[1]);
          for (let k = 2; k < pts.length; k += 2) bg.lineTo(ox + pts[k], oy + pts[k + 1]);
          bg.closePath();
          bg.fill();
        }
      }
    }

    // Layer 3: Razor-sharp dark fracture cracks & micro-crevices + raised bevel highlights
    for (let i = 0; i < 115; i++) {
      let px = rnd() * S;
      let py = rnd() * S;
      let ang = rnd() * TAU;
      const segs = 4 + Math.floor(rnd() * 6);
      const lw = 1.0 + rnd() * 2.1;
      for (let s = 0; s < segs; s++) {
        const step = 10 + rnd() * 24;
        const nx = px + Math.cos(ang) * step;
        const ny = py + Math.sin(ang) * step;
        const { xs, ys } = wrapOffsets(px, py, step + 6, S);
        for (let ix = 0; ix < xs.length; ix++) {
          for (let iy = 0; iy < ys.length; iy++) {
            const ox = xs[ix], oy = ys[iy];
            // Deep dark recessed rock fracture trough
            cg.strokeStyle = 'rgba(38,34,32,0.58)';
            cg.lineWidth = lw;
            cg.lineCap = 'round';
            cg.beginPath();
            cg.moveTo(px + ox, py + oy);
            cg.lineTo(nx + ox, ny + oy);
            cg.stroke();

            bg.strokeStyle = 'rgba(12,12,12,0.82)';
            bg.lineWidth = lw + 0.8;
            bg.lineCap = 'round';
            bg.beginPath();
            bg.moveTo(px + ox, py + oy);
            bg.lineTo(nx + ox, ny + oy);
            bg.stroke();

            // Crisp sunlit fracture lip adjacent to crack
            cg.strokeStyle = 'rgba(255,253,246,0.38)';
            cg.lineWidth = lw * 0.7;
            cg.beginPath();
            cg.moveTo(px + ox + 1.4, py + oy - 1.4);
            cg.lineTo(nx + ox + 1.4, ny + oy - 1.4);
            cg.stroke();

            bg.strokeStyle = 'rgba(242,242,242,0.58)';
            bg.lineWidth = lw * 0.8;
            bg.beginPath();
            bg.moveTo(px + ox + 1.5, py + oy - 1.5);
            bg.lineTo(nx + ox + 1.5, ny + oy - 1.5);
            bg.stroke();
          }
        }
        px = ((nx % S) + S) % S;
        py = ((ny % S) + S) % S;
        ang += (rnd() - 0.5) * 1.15;
      }
    }

    // Layer 4: Coarse broken aggregate speckles, pebbles & root/soil grit
    for (let i = 0; i < 1250; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const r = 0.9 + rnd() * 2.9;
      const hi = rnd() > 0.46;
      cg.fillStyle = hi ? 'rgba(255,252,244,0.40)' : 'rgba(68,62,56,0.42)';
      cg.beginPath();
      cg.arc(x, y, r, 0, TAU);
      cg.fill();

      bg.fillStyle = hi ? 'rgba(242,242,242,0.50)' : 'rgba(26,26,26,0.48)';
      bg.beginPath();
      bg.arc(x, y, r, 0, TAU);
      bg.fill();
    }

    rockColorTex = new THREE.CanvasTexture(rockColCanvas);
    rockColorTex.wrapS = rockColorTex.wrapT = THREE.RepeatWrapping;
    rockColorTex.colorSpace = THREE.SRGBColorSpace;
    rockColorTex.generateMipmaps = true;
    rockColorTex.minFilter = THREE.LinearMipmapLinearFilter;
    rockColorTex.magFilter = THREE.LinearFilter;
    rockColorTex.anisotropy = aniso;
    rockColorTex.needsUpdate = true;

    rockBumpTex = new THREE.CanvasTexture(rockBumpCanvas);
    rockBumpTex.wrapS = rockBumpTex.wrapT = THREE.RepeatWrapping;
    rockBumpTex.colorSpace = THREE.NoColorSpace;
    rockBumpTex.generateMipmaps = true;
    rockBumpTex.minFilter = THREE.LinearMipmapLinearFilter;
    rockBumpTex.magFilter = THREE.LinearFilter;
    rockBumpTex.anisotropy = aniso;
    rockBumpTex.needsUpdate = true;
  } else {
    rockColorTex = makeFallbackTexture(THREE, 224, 220, 214, 255, true, true, aniso);
    rockBumpTex = makeFallbackTexture(THREE, 128, 128, 128, 255, false, true, aniso);
  }

  // --- 1B. Soft Painterly Volumetric Billowing Dust Puff Texture (512x512, zero hard edges) ---
  const dustCanvas = makeCanvas(S, S);
  const dg = get2d(dustCanvas);
  let dustTex;

  if (dg) {
    const rnd = makeRng(4411);
    dg.clearRect(0, 0, S, S);
    const half = S * 0.5;

    // Outer broad dusty haze body (kept strictly inside radius 0.44 * S so quad borders are invisible)
    const baseGrad = dg.createRadialGradient(half, half, S * 0.04, half, half, S * 0.44);
    baseGrad.addColorStop(0.0, 'rgba(232,226,216,0.52)');
    baseGrad.addColorStop(0.45, 'rgba(210,202,192,0.34)');
    baseGrad.addColorStop(0.78, 'rgba(186,178,168,0.12)');
    baseGrad.addColorStop(1.0, 'rgba(180,172,162,0.0)');
    dg.fillStyle = baseGrad;
    dg.beginPath();
    dg.arc(half, half, S * 0.44, 0, TAU);
    dg.fill();

    // 18 overlapping cauliflower smoke/dust lobes (darker shaded underside + bright sunlit upper crests)
    const lobes = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + (rnd() - 0.5) * 0.35;
      const dist = (0.06 + rnd() * 0.22) * S;
      const lx = half + Math.cos(a) * dist;
      const ly = half + Math.sin(a) * dist;
      const lr = (0.11 + rnd() * 0.12) * S;
      // Keep entire radial lobe comfortably within canvas bounds
      const maxR = Math.min(lr, half - Math.hypot(lx - half, ly - half) - 8);
      if (maxR > 16) lobes.push({ lx, ly, r: maxR, shade: (half - ly) / (S * 0.35) });
    }
    // Sort bottom-to-top so sunlit upper billows overlap shaded lower billows naturally
    lobes.sort((a, b) => b.ly - a.ly);

    for (let i = 0; i < lobes.length; i++) {
      const lb = lobes[i];
      const lit = clamp(0.54 + lb.shade * 0.36 + (rnd() - 0.5) * 0.08, 0.25, 1.0);
      const rC = Math.round(lerp(174, 252, lit));
      const gC = Math.round(lerp(164, 248, lit));
      const bC = Math.round(lerp(154, 240, lit));
      const grd = dg.createRadialGradient(lb.lx - lb.r * 0.16, lb.ly - lb.r * 0.20, lb.r * 0.06, lb.lx, lb.ly, lb.r);
      grd.addColorStop(0.0, `rgba(${rC},${gC},${bC},0.56)`);
      grd.addColorStop(0.48, `rgba(${rC - 12},${gC - 14},${bC - 16},0.30)`);
      grd.addColorStop(0.82, `rgba(${rC - 26},${gC - 28},${bC - 30},0.08)`);
      grd.addColorStop(1.0, `rgba(${rC - 30},${gC - 32},${bC - 34},0.0)`);
      dg.fillStyle = grd;
      dg.beginPath();
      dg.arc(lb.lx, lb.ly, lb.r, 0, TAU);
      dg.fill();
    }

    // Soft bright core puff highlight
    const coreG = dg.createRadialGradient(half - 16, half - 22, 8, half, half, S * 0.24);
    coreG.addColorStop(0.0, 'rgba(255,252,246,0.42)');
    coreG.addColorStop(0.6, 'rgba(234,228,218,0.16)');
    coreG.addColorStop(1.0, 'rgba(220,214,204,0.0)');
    dg.fillStyle = coreG;
    dg.beginPath();
    dg.arc(half, half, S * 0.24, 0, TAU);
    dg.fill();

    dustTex = new THREE.CanvasTexture(dustCanvas);
    dustTex.wrapS = dustTex.wrapT = THREE.ClampToEdgeWrapping;
    dustTex.colorSpace = THREE.SRGBColorSpace;
    dustTex.generateMipmaps = true;
    dustTex.minFilter = THREE.LinearMipmapLinearFilter;
    dustTex.magFilter = THREE.LinearFilter;
    dustTex.anisotropy = Math.min(4, aniso);
    dustTex.needsUpdate = true;
  } else {
    dustTex = makeFallbackTexture(THREE, 224, 216, 204, 180, true, false, Math.min(4, aniso));
  }

  return { rockColorTex, rockBumpTex, dustTex };
}

/* ============================================================================
 * 2. CUSTOM GLSL SHADERS (PARALLAX CRATER CAVITY, NORMAL-BLENDED DUST, EMBERS)
 *    Windows ANGLE/D3D11 strict: EVERY pow() uses safePow(max(b, 0.0001), e)
 * ============================================================================ */

const GLSL_UTILS = `
float safePow(float b, float e) { return pow(max(b, 0.0001), e); }
float sq(float x) { return x * x; }
float safeAtan(float y, float x) { return atan(y, x + (x >= 0.0 ? 0.0001 : -0.0001)); }
float hash21(vec2 p) {
  p = fract(p * vec2(127.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.08 + vec2(11.3, 7.1);
    a *= 0.48;
  }
  return v;
}
`;

// 2A. Sculpted 3D Concave Rock-Pit Liner & Parallax Branching Fissures
const CRATER_VERT = `
attribute float aPitDepth;
varying vec2 vDisc;
varying vec3 vViewLocal;
varying vec3 vWorldNorm;
varying float vPitDepth;
void main() {
  vDisc = uv * 2.0 - 1.0;
  vPitDepth = aPitDepth;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 viewWorld = cameraPosition - wp.xyz;
  // Approximate crater-local view direction (crater only rotates around Y)
  vViewLocal = (vec4(viewWorld, 0.0) * modelMatrix).xyz;
  vec3 wn = mat3(modelMatrix) * normal;
  float wnLen = length(wn);
  vWorldNorm = wnLen > 0.0001 ? (wn / wnLen) : vec3(0.0, 1.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CRATER_FRAG = `
uniform float uProg;
uniform float uAge;
uniform float uSeed;
uniform float uMode; // 0 = radial crater, 1 = trench slash gouge, 2 = spin ring collar
uniform float uIntensity;
uniform float uHasHole;  // 1.0 when real walkable 3D hole is carved, 0.0 for flat-surface plaza/concrete
uniform float uHoleFade; // 1.0 solid -> 0.0 during smooth heal / fade-out
uniform float uPitRatio; // carveR / discR so pit-wall shading aligns tightly with carved rim
uniform vec3 uSurfCol;
uniform vec3 uSubCol;
uniform vec3 uEnergyCol;
uniform vec3 uCoreCol;
varying vec2 vDisc;
varying vec3 vViewLocal;
varying vec3 vWorldNorm;
varying float vPitDepth;
${GLSL_UTILS}

// Cellular 2D Voronoi returning vec3(edgeDist = F2 - F1, F1, cellId) for true polygonal shattered rock plates!
vec3 voronoiShatter(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 cell = n + g;
      vec2 o = vec2(
        hash21(cell + vec2(17.1, 31.7)),
        hash21(cell + vec2(59.3, 11.9))
      );
      vec2 diff = g + (0.12 + 0.76 * o) - f;
      float d = sqrt(max(dot(diff, diff), 0.00001));
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash21(cell + vec2(3.7, 91.2));
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return vec3(max(d2 - d1, 0.0), d1, id);
}

// Evaluates realistic polygonal Voronoi earth fractures + jagged branching tectonic splits
vec4 evalCracks(vec2 p, float r, float ang, float seed) {
  vec2 warp = vec2(
    fbm(p * 5.2 + vec2(seed, seed * 1.4)) - 0.5,
    fbm(p * 5.2 + vec2(-seed * 1.2, seed * 0.7)) - 0.5
  );
  vec2 pw = p + warp * 0.14;

  // Primary shattered polygonal rock/concrete plates (true Voronoi cleavage seams!)
  vec3 vBig = voronoiShatter(pw * 3.7 + vec2(seed * 0.9, -seed * 0.6));
  vec3 vSub = voronoiShatter(pw * 7.6 + vec2(-seed * 1.3, seed * 1.1));

  // Tapered fracture seam widths: wide jagged tears in crater pit -> razor hairlines at rim
  float wPlate = mix(0.115, 0.024, smoothstep(0.12, 0.88, r));
  float wMicro = mix(0.085, 0.018, smoothstep(0.20, 0.92, r));
  float plateCrack = 1.0 - smoothstep(0.0, wPlate, vBig.x);
  float subPlateCrack = (1.0 - smoothstep(0.0, wMicro, vSub.x)) * (0.45 + 0.55 * (1.0 - smoothstep(0.18, 0.80, r)));

  // Jagged brittle radial lightning-like earth splits (heavily domain-warped, never smooth sine!)
  float jag1 = fbm(vec2(ang * 3.2 + seed, r * 6.5 - seed * 0.5)) - 0.5;
  float jag2 = vnoise(vec2(ang * 11.0 - seed, r * 14.0)) - 0.5;
  float radSpokeA = abs(sin(ang * 4.0 + jag1 * 3.8 + jag2 * 1.25));
  float radSpokeB = abs(sin(ang * 6.5 - jag1 * 3.1 + jag2 * 1.05 + 1.4));
  float wRad = mix(0.11, 0.018, smoothstep(0.06, 0.92, r));
  float radCrack = max(
    1.0 - smoothstep(0.0, wRad, radSpokeA),
    (1.0 - smoothstep(0.0, wRad * 0.72, radSpokeB)) * smoothstep(0.14, 0.40, r)
  );

  // Irregular jagged outer shatter cutoff
  float jaggedCut = 1.0 - smoothstep(0.42, 0.95, r + warp.x * 0.24 + (vBig.z - 0.5) * 0.16);
  float deepSeam = clamp(max(max(plateCrack, subPlateCrack * 0.82), radCrack * 0.92), 0.0, 1.0) * jaggedCut;
  float wideRim = clamp(max(1.0 - smoothstep(0.0, wPlate * 2.2, vBig.x), 1.0 - smoothstep(0.0, wRad * 2.1, radSpokeA)), 0.0, 1.0) * jaggedCut;
  return vec4(deepSeam, wideRim, vBig.z, vSub.z);
}

void main() {
  vec2 p = vDisc;
  float r = length(p);
  if (r > 0.99) discard;

  // Parallax tangent offset for realistic recessed depth inside crater & fracture seams
  float vLen = length(vViewLocal);
  vec3 vDir = vLen > 0.0001 ? (vViewLocal / vLen) : vec3(0.0, 1.0, 0.0);
  vec2 paraOff = clamp(vDir.xz / max(abs(vDir.y) + 0.42, 0.42), vec2(-0.85), vec2(0.85)) * 0.058;

  // Multi-scale gritty pulverized dirt, gravel & rubble fields
  float roughN = fbm(p * 8.5 + vec2(uSeed * 1.4, -uSeed * 0.8));
  float gritN = vnoise(p * 26.0 + vec2(uSeed * 2.3, -uSeed * 1.1));
  float fineGrit = vnoise(p * 62.0 - vec2(uSeed * 0.7, uSeed * 3.1));
  float rubbleH = roughN * 0.50 + gritN * 0.34 + fineGrit * 0.16;

  // Cheap 2-tap height gradient for crisp directional sunlight micro-relief across pulverized dirt & rubble!
  float rubbleHx = fbm((p + vec2(0.018, 0.0)) * 8.5 + vec2(uSeed * 1.4, -uSeed * 0.8)) * 0.55 + vnoise((p + vec2(0.018, 0.0)) * 26.0 + vec2(uSeed * 2.3, -uSeed * 1.1)) * 0.45;
  float rubbleHz = fbm((p + vec2(0.0, 0.018)) * 8.5 + vec2(uSeed * 1.4, -uSeed * 0.8)) * 0.55 + vnoise((p + vec2(0.0, 0.018)) * 26.0 + vec2(uSeed * 2.3, -uSeed * 1.1)) * 0.45;
  vec2 rubbleGrad = vec2(rubbleHx - (roughN * 0.55 + gritN * 0.45), rubbleHz - (roughN * 0.55 + gritN * 0.45));
  vec3 rubbleNorm = normalize(vec3(-rubbleGrad.x * 9.5, 1.0, -rubbleGrad.y * 9.5));
  vec3 sun3 = normalize(vec3(0.52, 0.72, 0.36));
  float rubbleLit = clamp(dot(rubbleNorm, sun3) * 0.85 + 0.28, 0.35, 1.30);

  float cavity = 0.0;
  float deepCrack = 0.0;
  float scorchHalo = 0.0;
  float plateTone = 0.5;
  float rubblePebble = 0.5;

  if (uMode > 0.5 && uMode < 1.5) {
    // MODE 1: Directional Slash Gouge Trench (along local Z = p.y, width = p.x)
    float along = clamp(p.y * 0.5 + 0.5, 0.0, 1.0);
    float bend = (fbm(vec2(along * 5.2 + uSeed, uSeed * 0.6)) - 0.5) * 0.28;
    float dCenter = abs(p.x + bend);
    float dDeep = abs(p.x - paraOff.x * 0.85 + bend);

    float taper = smoothstep(0.02, 0.14, along) * (1.0 - smoothstep(0.74, 0.98, along));
    float trenchW = mix(0.25, 0.08, along) * (0.72 + 0.56 * roughN);
    cavity = (1.0 - smoothstep(trenchW * 0.32, trenchW * 1.65, dCenter + (gritN - 0.5) * 0.09)) * taper;

    // Brutal jagged central cleave + Voronoi broken shoulder fractures
    vec3 vTrench = voronoiShatter(p * vec2(5.5, 6.5) + vec2(uSeed, -uSeed * 0.7));
    float cleft = (1.0 - smoothstep(0.0, trenchW * 0.42, dDeep)) * taper;
    float shoulderCrack = (1.0 - smoothstep(0.0, 0.075, vTrench.x)) * (1.0 - smoothstep(0.04, 0.80, dCenter)) * taper;
    deepCrack = clamp(max(cleft, shoulderCrack * 0.85), 0.0, 1.0);
    scorchHalo = (1.0 - smoothstep(trenchW * 0.45, trenchW * 2.5, dCenter + (roughN - 0.5) * 0.14)) * taper;
    plateTone = vTrench.z;
    rubblePebble = smoothstep(0.32, 0.68, vTrench.y);
  } else if (uMode >= 1.5) {
    // MODE 2: Swirling Cyclone Torn-Turf Collar (Skill 1 Spin)
    float ang = safeAtan(p.y, p.x);
    float jagR = r + (roughN - 0.5) * 0.22 + (gritN - 0.5) * 0.08;
    float ringBand = exp(-sq((jagR - 0.56) / 0.23));
    float innerScuff = (1.0 - smoothstep(0.08, 0.54, jagR)) * 0.42;
    cavity = clamp(ringBand * (0.58 + 0.42 * roughN) + innerScuff, 0.0, 1.0) * (1.0 - smoothstep(0.78, 0.98, jagR));

    vec2 pDeep = p - paraOff * 0.65 * cavity;
    vec4 cr = evalCracks(pDeep, length(pDeep), safeAtan(pDeep.y, pDeep.x), uSeed);
    deepCrack = clamp(cr.x * 0.95, 0.0, 1.0);
    scorchHalo = clamp(ringBand * 0.82 + cr.y * 0.72, 0.0, 1.0);
    plateTone = cr.z;
    rubblePebble = cr.w;
  } else {
    // MODE 0: Full Monumental 3D Shattered Crater (Skill 2 Wave & Skill 3 Ultimate)
    float ang = safeAtan(p.y, p.x);
    // Parallax-shifted Voronoi & radial fracture evaluation (minus view offset = true recessed pit!)
    vec2 pDeep = p - paraOff * (0.52 + 0.68 * (1.0 - smoothstep(0.15, 0.75, r)));
    vec4 cr = evalCracks(pDeep, length(pDeep), safeAtan(pDeep.y, pDeep.x), uSeed);
    vec4 crSurf = evalCracks(p, r, ang, uSeed);

    // Jagged asymmetric polygonal crater cavity outline (NO smooth circle!)
    float rimJag = (roughN - 0.5) * 0.26 + (crSurf.z - 0.5) * 0.16 + (gritN - 0.5) * 0.08;
    float pitR = r + rimJag;
    cavity = 1.0 - smoothstep(0.18, 0.66, pitR);

    deepCrack = clamp(max(cr.x, crSurf.x * 0.58), 0.0, 1.0);
    scorchHalo = clamp(max(1.0 - smoothstep(0.26, 0.88, pitR), crSurf.y * 0.88), 0.0, 1.0);
    plateTone = crSurf.z;
    rubblePebble = crSurf.w;
  }

  // Shockwave outward fracture reveal over initial 0.22s
  float revealFront = clamp(uAge * 6.8, 0.0, 1.45);
  float reveal = (uMode > 0.5 && uMode < 1.5)
    ? (1.0 - smoothstep(revealFront - 0.22, revealFront + 0.05, p.y * 0.5 + 0.5))
    : (1.0 - smoothstep(revealFront - 0.24, revealFront + 0.06, r));

  // Smooth fade-out synced with physical hole heal (or final 24% on flat non-deformed plazas)
  float lifeFade = clamp(uHoleFade, 0.0, 1.0);

  vec3 earthCol;
  float pitFillAlpha = 0.0;

  if (uHasHole > 0.5) {
    // TRUE 3D SCULPTED CONCAVE ROCK-PIT LINER:
    // Real directional lighting on steep depressed walls + terraced fractured-stone shelves + dark torn soil & bedrock floor!
    float pd = clamp(vPitDepth, 0.0, 1.0);
    float wallBand = smoothstep(0.06, 0.26, pd) * (1.0 - smoothstep(0.76, 0.98, pd));
    float floorMask = smoothstep(0.62, 0.95, pd);
    float rimBerm = smoothstep(-0.22, -0.02, vPitDepth) * (1.0 - smoothstep(0.02, 0.24, vPitDepth));

    // Horizontal geological rock strata & terraced broken stone shelves etched into pit walls
    float strataNoise = sin(pd * 23.0 + roughN * 5.2 + uSeed * 1.4);
    float strataFine = sin(pd * 48.0 - gritN * 4.0 + uSeed * 2.1);
    float shelfStep = smoothstep(0.12, 0.78, strataNoise * 0.72 + strataFine * 0.28) * wallBand;

    // Combine real 3D concave vertex normal with rubble & rock-shelf micro-relief normals
    vec3 pertN = vWorldNorm + vec3(-rubbleGrad.x * 7.5, shelfStep * 0.24, -rubbleGrad.y * 7.5);
    float pLen = length(pertN);
    vec3 wallNorm = pLen > 0.0001 ? (pertN / pLen) : vec3(0.0, 1.0, 0.0);
    float ndl = clamp(dot(wallNorm, sun3), 0.0, 1.0);
    // Sunlit far inner wall vs deeply occluded near pit wall & pit floor crevices!
    float wallAO = mix(1.0, 0.68, pd * (1.0 - ndl * 0.52));
    float wallShade = mix(0.28, 1.24, ndl) * wallAO;

    float plateShade = 0.78 + 0.40 * plateTone;
    float pebbleHighlight = smoothstep(0.58, 0.88, rubbleH * 0.62 + rubblePebble * 0.38);

    // Rich torn topsoil near upper rim -> exposed grey-brown stratified bedrock on walls -> shattered stone floor!
    vec3 tornSoil = uSubCol * (0.48 + 0.48 * rubbleH) * wallShade * plateShade;
    vec3 bedrockBase = mix(uSubCol * 0.84, vec3(0.32, 0.29, 0.27), 0.52) * (0.56 + 0.44 * rubbleH) * plateShade;
    vec3 bedrockShelf = (bedrockBase * 1.38 + vec3(0.055, 0.052, 0.048)) * wallShade;
    vec3 pitWallCol = mix(tornSoil, bedrockBase * wallShade, smoothstep(0.10, 0.52, pd));
    pitWallCol = mix(pitWallCol, bedrockShelf, shelfStep * 0.56);
    // Crushed gravel & angular broken rock chunks scattered along pit floor & shelves
    pitWallCol = mix(pitWallCol, (bedrockBase * 1.32 + vec3(0.06)) * wallShade, pebbleHighlight * (0.34 + 0.28 * floorMask));

    // Deep charred pulverized bedrock floor at very bottom of crater basin
    vec3 pitBottom = mix(bedrockBase * 0.56 * wallShade, vec3(0.048, 0.042, 0.044), 0.46);
    pitWallCol = mix(pitWallCol, pitBottom, floorMask * 0.55);

    // Outer raised berm lip blends torn turf shards & kicked-up earth smoothly onto meadow
    vec3 brokenRimCrust = mix(uSurfCol * 0.64, uSubCol * 0.72, 0.52 + 0.26 * roughN) * rubbleLit * plateShade;
    brokenRimCrust = mix(brokenRimCrust, tornSoil, rimBerm * 0.45);
    earthCol = mix(brokenRimCrust, pitWallCol, smoothstep(0.02, 0.24, pd));

    // Crisp dark jagged fracture seams & tectonic bedrock splits across walls and pit bottom
    earthCol = mix(earthCol, vec3(0.015, 0.013, 0.017), smoothstep(0.16, 0.66, deepCrack) * 0.92);

    // Solid pit-liner coverage inside the real depressed hole + subtle berm rim coverage aligned to uPitRatio!
    float rimFade = 1.0 - smoothstep(uPitRatio * 0.88, min(0.98, uPitRatio * 1.24), r + (roughN - 0.5) * 0.12);
    pitFillAlpha = max(smoothstep(0.015, 0.16, pd) * 0.96, rimFade * 0.58 * (0.45 + 0.55 * roughN));
  } else {
    // FLAT-SURFACE MODE (Metropolis asphalt/concrete plaza, port stone, building floors — zero depression!)
    vec2 sun2 = normalize(vec2(0.55, 0.38));
    float wallLit = clamp(dot(p, sun2) * 1.45 + 0.36, 0.0, 1.0);
    float pitDepthShadow = mix(0.32, 0.92, wallLit * (1.0 - cavity * 0.45));

    float plateShade = 0.78 + 0.40 * plateTone;
    float pebbleHighlight = smoothstep(0.62, 0.90, rubbleH * 0.65 + rubblePebble * 0.35);
    vec3 pulverizedDirt = uSubCol * (0.48 + 0.52 * rubbleH) * rubbleLit * pitDepthShadow * plateShade;
    pulverizedDirt = mix(pulverizedDirt, (uSubCol * 1.28 + vec3(0.06)) * rubbleLit, pebbleHighlight * 0.46);
    vec3 darkPitCore = mix(vec3(0.028, 0.024, 0.026), uSubCol * 0.24 * rubbleLit, 0.68);

    vec3 brokenCrust = mix(uSurfCol * 0.68, uSubCol * 0.74, 0.48 + 0.26 * roughN) * rubbleLit * plateShade;
    earthCol = mix(brokenCrust, pulverizedDirt, smoothstep(0.06, 0.58, cavity));
    earthCol = mix(earthCol, darkPitCore, smoothstep(0.46, 0.95, cavity) * 0.72);
    earthCol = mix(earthCol, vec3(0.016, 0.014, 0.018), smoothstep(0.18, 0.68, deepCrack) * 0.90);
  }

  // Cooling energy veins strictly inside razor-thin deep fracture clefts (blazing on impact -> cooling embers -> dark cracked rock!)
  float coolRadial = 1.0 - smoothstep(0.14, 0.90, r * 0.85 + clamp(uAge * 0.12, 0.0, 0.72));
  float bottomHeat = uHasHole > 0.5 ? (0.35 + 0.65 * smoothstep(0.25, 0.92, clamp(vPitDepth, 0.0, 1.0))) : 1.0;
  float heatEnv = exp(-uAge * 0.78) * (0.40 + 0.60 * coolRadial) * bottomHeat * lifeFade;
  // Faint residual ember smolder deep in pit floor cracks during first few seconds
  float smolder = uHasHole > 0.5 ? (exp(-uAge * 0.24) * 0.16 * smoothstep(0.55, 0.95, clamp(vPitDepth, 0.0, 1.0)) * lifeFade) : 0.0;
  float emberPulse = 0.86 + 0.14 * sin(uAge * 7.2 - r * 8.5 + uSeed * 4.0);
  float veinMask = safePow(clamp(deepCrack, 0.0, 1.0), 2.1) * clamp((heatEnv + smolder) * uIntensity * 1.25, 0.0, 1.5);
  float coreMask = safePow(clamp(deepCrack, 0.0, 1.0), 4.0) * exp(-uAge * 1.85) * clamp(uIntensity, 0.45, 1.35);

  vec3 glowCol = uEnergyCol * veinMask * emberPulse * 1.25 + uCoreCol * coreMask * 1.45;
  vec3 finalCol = clamp(earthCol + glowCol, vec3(0.0), vec3(2.15));

  float edgeSoft = 1.0 - smoothstep(0.80, 0.98, r + (roughN - 0.5) * 0.14);
  float rawAlpha = max(max(max(cavity * 0.96, pitFillAlpha), deepCrack * 0.98), scorchHalo * 0.68);
  float alpha = clamp(rawAlpha * edgeSoft * reveal * lifeFade, 0.0, 0.97);
  if (alpha < 0.012) discard;

  gl_FragColor = vec4(finalCol, alpha);
}
`;

// 2B. Soft Billowing Earth Dust Billboard Shader (NormalBlending — ZERO additive whiteout!)
const DUST_VERT = `
attribute vec4 aColorAlpha;
attribute float aSpin;
varying vec2 vUv;
varying vec4 vColorAlpha;
void main() {
  // Rotate UV around center per instance for organic swirling billows
  float c = cos(aSpin);
  float s = sin(aSpin);
  vec2 centered = uv - 0.5;
  vUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
  vColorAlpha = aColorAlpha;

  // World position & scale from instanceMatrix (billboarded cleanly in view space!)
  vec3 worldCenter = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float scaleX = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
  float scaleY = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 worldPos = worldCenter + camRight * (position.x * scaleX) + camUp * (position.y * scaleY);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const DUST_FRAG = `
uniform sampler2D uDustMap;
varying vec2 vUv;
varying vec4 vColorAlpha;
void main() {
  vec4 tex = texture2D(uDustMap, clamp(vUv, vec2(0.0), vec2(1.0)));
  float alpha = clamp(tex.a * vColorAlpha.a, 0.0, 0.88);
  if (alpha < 0.01) discard;
  // Soft atmospheric earthy dust (strictly bloom-safe <= 1.05!)
  vec3 col = clamp(tex.rgb * vColorAlpha.rgb, vec3(0.0), vec3(1.05));
  gl_FragColor = vec4(col, alpha);
}
`;

// 2C. Rising Hot Fracture Embers (Additive spark motes drifting up from broken seams)
const EMBER_VERT = `
attribute vec4 aColorAlpha;
varying vec2 vUv;
varying vec4 vColorAlpha;
void main() {
  vUv = uv;
  vColorAlpha = aColorAlpha;
  vec3 worldCenter = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float scaleX = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
  float scaleY = length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2]));
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 worldPos = worldCenter + camRight * (position.x * scaleX) + camUp * (position.y * scaleY);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const EMBER_FRAG = `
varying vec2 vUv;
varying vec4 vColorAlpha;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.2);
  float alpha = clamp(core * vColorAlpha.a, 0.0, 1.0);
  if (alpha < 0.015) discard;
  vec3 col = clamp(vColorAlpha.rgb * (0.9 + core * 0.95) * alpha, vec3(0.0), vec3(2.0));
  gl_FragColor = vec4(col, alpha);
}
`;

/* ============================================================================
 * 3. SCULPTED 3D FRACTURED EARTH & ROCK GEOMETRY BUILDERS
 *    All non-indexed faceted fractured stone with vertex colors + aTopMask!
 * ============================================================================ */

function sanitizeGeometry(geo) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      pos.setXYZ(i, 0, 0, 0);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  for (let i = 0; i < nor.count; i++) {
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 1e-4) {
      nor.setXYZ(i, 0, pos.getY(i) < 0 ? -1 : 1, 0);
    } else if (Math.abs(len - 1) > 1e-3) {
      nor.setXYZ(i, nx / len, ny / len, nz / len);
    }
  }
  nor.needsUpdate = true;
  return geo;
}

/**
 * Stamps vertex colors (default meadow turf top vs dark torn soil/granite underside),
 * aTopMask (1.0 on top crust where normal.y > 0.45, 0.0 on sheared rock walls/keel),
 * aFacetShade (per-triangle geological facet shading & underside AO), and clean planar/box UVs.
 */
function finalizeFracturedGeo(THREE, rawGeo, seed, topNormMin) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
  if (rawGeo.index) rawGeo.dispose();

  sanitizeGeometry(geo);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const count = pos.count;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const vy = pos.getY(i);
    if (vy < minY) minY = vy;
    if (vy > maxY) maxY = vy;
  }
  const spanY = Math.max(0.001, maxY - minY);

  const colors = new Float32Array(count * 3);
  const topMask = new Float32Array(count);
  const yNormArr = new Float32Array(count);
  const facetShade = new Float32Array(count);
  const uvs = new Float32Array(count * 2);

  // Default vertex color palette (meadow turf top vs torn soil/granite underside)
  const topR = 0.34, topG = 0.62, topB = 0.28;
  const subR = 0.32, subG = 0.24, subB = 0.19;

  for (let i = 0; i < count; i += 3) {
    // Per-face normal & centroid for bold faceted rock cleavage contrast
    const fnx = (nor.getX(i) + nor.getX(i + 1) + nor.getX(i + 2)) / 3;
    const fny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    const fnz = (nor.getZ(i) + nor.getZ(i + 1) + nor.getZ(i + 2)) / 3;
    const fcx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const fcy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const fcz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;

    const faceJitter = (hash2D(fcx * 7.1 + seed, fcz * 7.1 - fcy * 5.3) - 0.5) * 0.34;

    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      const vx = pos.getX(idx), vy = pos.getY(idx), vz = pos.getZ(idx);
      const ny = nor.getY(idx);
      const yNorm = clamp((vy - minY) / spanY, 0, 1);
      yNormArr[idx] = yNorm;

      // Top crust mask: normal.y > 0.45 AND on upper surface cap
      const upFactor = smoothstep(0.42, 0.68, ny);
      const heightFactor = smoothstep(topNormMin, Math.min(0.98, topNormMin + 0.26), yNorm);
      const mask = clamp(upFactor * (0.20 + 0.80 * heightFactor), 0, 1);
      topMask[idx] = mask;

      // Bold geological strata & underside occlusion variation for crisp chiseled rock relief
      const strata = 0.90 + 0.15 * Math.sin(yNorm * 13.0 + vx * 4.2 + seed);
      const underAO = lerp(0.72, 1.06, yNorm);
      const shade = clamp((0.96 + faceJitter) * strata * underAO, 0.58, 1.26);
      facetShade[idx] = shade;

      // Standard Three.js vertex colors separating top surface vs fractured stone/soil underside
      colors[idx * 3] = lerp(subR, topR, mask) * shade;
      colors[idx * 3 + 1] = lerp(subG, topG, mask) * shade;
      colors[idx * 3 + 2] = lerp(subB, topB, mask) * shade;

      // Triplanar-style box UV projection so 512x512 rock texture maps with zero stretch
      const ax = Math.abs(fnx), ay = Math.abs(fny), az = Math.abs(fnz);
      if (ay >= ax && ay >= az) {
        uvs[idx * 2] = vx * 0.85 + 0.5;
        uvs[idx * 2 + 1] = vz * 0.85 + 0.5;
      } else if (ax >= az) {
        uvs[idx * 2] = vz * 0.85 + 0.5;
        uvs[idx * 2 + 1] = vy * 0.95 + 0.5;
      } else {
        uvs[idx * 2] = vx * 0.85 + 0.5;
        uvs[idx * 2 + 1] = vy * 0.95 + 0.5;
      }
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aTopMask', new THREE.BufferAttribute(topMask, 1));
  geo.setAttribute('aYNorm', new THREE.BufferAttribute(yNormArr, 1));
  geo.setAttribute('aFacetShade', new THREE.BufferAttribute(facetShade, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Sculpts an irregular jagged polygonal 3D fractured ground-slab plate!
 * Local +Z points radially OUTWARD from crater center; local -Z points INWARD.
 * Pivot sits slightly toward outer hinge (+Z) so positive rotation.x tilts the
 * jagged inner fracture edge VIOLENTLY UPWARD, exposing torn dark soil & rock underneath!
 */
function buildGroundSlabGeo(THREE, variant) {
  const rnd = makeRng(variant === 0 ? 3107 : 6247);
  const sides = variant === 0 ? 7 : 6;
  const rxBase = variant === 0 ? 0.68 : 0.50;
  const rzBase = variant === 0 ? 0.56 : 0.64;
  const zOffset = variant === 0 ? -0.18 : -0.22; // shifts mass inward toward -Z so +rotX lifts cleanly!
  const yTopBase = variant === 0 ? 0.16 : 0.19;
  const yMidBase = variant === 0 ? -0.04 : -0.06;
  const yBotBase = variant === 0 ? -0.34 : -0.44;

  // Generate irregular polygonal perimeter vertices across 3 vertical cleavage tiers
  const topRing = [];
  const midRing = [];
  const botRing = [];

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU + (rnd() - 0.5) * 0.28 + (variant === 0 ? 0.15 : -0.25);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Sharper broken tooth pointing inward (-Z)
    const inwardTooth = sa < -0.2 ? (variant === 1 ? 1.24 : 1.12) : 1.0;
    const radJitter = (0.76 + rnd() * 0.42) * inwardTooth;

    const tx = ca * rxBase * radJitter;
    const tz = sa * rzBase * radJitter + zOffset;
    const ty = yTopBase + (rnd() - 0.5) * 0.05;

    // Stepped jagged rock cleavage shoulder slightly jutting out or undercut
    const midScale = 0.94 + rnd() * 0.16;
    const mx = tx * midScale + (rnd() - 0.5) * 0.06;
    const mz = tz * midScale + (rnd() - 0.5) * 0.06;
    const my = yMidBase + (rnd() - 0.5) * 0.07;

    // Tapered ragged bedrock underside keel
    const botScale = 0.58 + rnd() * 0.24;
    const bx = tx * botScale + (rnd() - 0.5) * 0.08;
    const bz = tz * botScale + (rnd() - 0.5) * 0.08;
    const by = yBotBase + (rnd() - 0.5) * 0.10;

    topRing.push([tx, ty, tz]);
    midRing.push([mx, my, mz]);
    botRing.push([bx, by, bz]);
  }

  // Slightly uneven top center & rugged bottom bedrock keel apex
  const topCenter = [(rnd() - 0.5) * 0.08, yTopBase + 0.035, zOffset + (rnd() - 0.5) * 0.06];
  const botCenter = [(rnd() - 0.5) * 0.10, yBotBase - 0.12, zOffset + (rnd() - 0.5) * 0.08];

  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const t0 = topRing[i], t1 = topRing[j];
    const m0 = midRing[i], m1 = midRing[j];
    const b0 = botRing[i], b1 = botRing[j];

    // Top turf/asphalt cap (CCW looking from +Y -> normal +Y!)
    pushTri(topCenter, t1, t0);

    // Upper fractured shear face (top -> mid cleavage shelf)
    pushTri(t0, t1, m1);
    pushTri(t0, m1, m0);

    // Lower fractured bedrock face (mid -> rugged keel)
    pushTri(m0, m1, b1);
    pushTri(m0, b1, b0);

    // Rugged underside cap (CCW looking from -Y -> normal -Y!)
    pushTri(botCenter, b0, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts), 3));
  return finalizeFracturedGeo(THREE, geo, variant === 0 ? 11.4 : 29.7, 0.64);
}

/**
 * Sculpts jagged fractured 3D boulders by slicing an icosahedron along random
 * geological cleavage planes (so rocks look authentically broken, never lumpy balls!).
 */
function buildFracturedRockGeo(THREE, variant) {
  const rnd = makeRng(variant === 0 ? 5519 : variant === 1 ? 8821 : 1933);
  const detail = variant === 2 ? 0 : 1;
  const raw = new THREE.IcosahedronGeometry(variant === 2 ? 0.14 : 0.36, detail);
  const geo = raw.index ? raw.toNonIndexed() : raw;
  if (raw.index) raw.dispose();

  // Generate 5–6 random cleavage planes to chisel flat angular fractured stone faces
  const planes = [];
  const numPlanes = variant === 2 ? 3 : 6;
  for (let p = 0; p < numPlanes; p++) {
    let nx = rnd() * 2 - 1;
    let ny = rnd() * 2 - 1;
    let nz = rnd() * 2 - 1;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const dist = (variant === 2 ? 0.085 : 0.21) + rnd() * (variant === 2 ? 0.045 : 0.11);
    planes.push({ nx, ny, nz, dist });
  }

  // Variant 1 = flatter broken slab-chunk (great for broken pavement/crust chunks!)
  const sx = variant === 1 ? 1.28 : variant === 0 ? 1.05 : 1.15;
  const sy = variant === 1 ? 0.62 : variant === 0 ? 0.92 : 0.78;
  const sz = variant === 1 ? 1.08 : variant === 0 ? 0.98 : 0.92;

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Deterministic radial angular perturbation (keyed by original direction so vertices stay watertight!)
    const angNoise = Math.sin(x * 13.7 + variant * 3.1) * Math.cos(y * 11.9 - variant * 1.7) * Math.sin(z * 14.3 + variant * 2.3);
    const f = 0.84 + angNoise * 0.24;
    x *= f; y *= f; z *= f;

    // Flatten vertices protruding past cleavage planes -> authentic chiseled rock faces!
    for (let p = 0; p < planes.length; p++) {
      const pl = planes[p];
      const d = x * pl.nx + y * pl.ny + z * pl.nz;
      if (d > pl.dist) {
        const push = (d - pl.dist) * 0.78;
        x -= pl.nx * push;
        y -= pl.ny * push;
        z -= pl.nz * push;
      }
    }

    pos.setXYZ(i, x * sx, y * sy, z * sz);
  }
  pos.needsUpdate = true;

  const topNormMin = variant === 1 ? 0.52 : variant === 2 ? 0.48 : 0.56;
  return finalizeFracturedGeo(THREE, geo, 41.3 + variant * 17.9, topNormMin);
}

/**
 * Builds a high-resolution subdivided polar disc geometry + unit-disc reference arrays
 * + pre-allocated normal & aPitDepth buffers so each crater slot can sculpt directly
 * down into a real 3D concave rock pit (or drape flat plazas) with zero allocations!
 */
function buildCraterDiscGeo(THREE, rings = 14, segs = 36) {
  const vertCount = 1 + rings * segs;
  const pos = new Float32Array(vertCount * 3);
  const nor = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const pitDepth = new Float32Array(vertCount);
  const unitX = new Float32Array(vertCount);
  const unitZ = new Float32Array(vertCount);

  // Center vertex
  pos[0] = 0; pos[1] = 0; pos[2] = 0;
  nor[0] = 0; nor[1] = 1; nor[2] = 0;
  uvs[0] = 0.5; uvs[1] = 0.5;
  pitDepth[0] = 0;
  unitX[0] = 0; unitZ[0] = 0;

  let ptr = 1;
  for (let r = 1; r <= rings; r++) {
    // Smooth polar ring spacing with strong resolution across pit walls & raised berm rim
    const rn = Math.pow(r / rings, 1.08);
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * TAU;
      const ux = Math.cos(a) * rn;
      const uz = Math.sin(a) * rn;
      unitX[ptr] = ux;
      unitZ[ptr] = uz;
      pos[ptr * 3] = ux;
      pos[ptr * 3 + 1] = 0;
      pos[ptr * 3 + 2] = uz;
      nor[ptr * 3] = 0;
      nor[ptr * 3 + 1] = 1;
      nor[ptr * 3 + 2] = 0;
      uvs[ptr * 2] = ux * 0.5 + 0.5;
      uvs[ptr * 2 + 1] = uz * 0.5 + 0.5;
      pitDepth[ptr] = 0;
      ptr++;
    }
  }

  const indices = [];
  // Center fan (CCW looking from +Y -> normal +Y)
  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    indices.push(0, 1 + next, 1 + s);
  }
  // Concentric quad rings
  for (let r = 1; r < rings; r++) {
    const base0 = 1 + (r - 1) * segs;
    const base1 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      const a = base0 + s;
      const b = base0 + next;
      const c = base1 + s;
      const d = base1 + next;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aPitDepth', new THREE.BufferAttribute(pitDepth, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, unitX, unitZ, vertCount };
}

/* ============================================================================
 * 4. MAIN FACTORY: createEarthShatter(ctx)
 * ============================================================================ */

export function createEarthShatter(ctx = {}) {
  const {
    THREE,
    scene,
    camera,
    groundY,
    terrainColor,
    isInsideMetropolis,
    zoneAt,
    S,
    renderer,
    canDeformTerrain,
    onTerrainDeform
  } = ctx;

  if (!THREE || !scene) {
    return {
      shatter() {},
      triggerSlabQuake() {},
      triggerSlashGouge() {},
      triggerLevitationRocks() {},
      getCraterOffset() { return 0; },
      getCraterScore() { return 0; },
      update() {},
      dispose() {},
      getActiveStats() {
        return {
          activeHoles: 0, activeCraters: 0, activeSlabs: 0, activeRocks: 0, activeLevitating: 0,
          activePebbles: 0, activeDust: 0, activeEmbers: 0, visibleMeshes: 0, drawCalls: 0
        };
      }
    };
  }

  const root = new THREE.Group();
  root.name = 'EarthShatterRoot';
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const disposableTex = [];
  const trackGeo = (g) => { disposableGeos.push(g); return g; };
  const trackMat = (m) => { disposableMats.push(m); return m; };
  const trackTex = (tx) => { disposableTex.push(tx); return tx; };

  function getQuality() {
    const p = S && typeof S.preset === 'number' ? S.preset : 3;
    if (p <= 0) return 0;
    if (p === 1) return 1;
    return 2;
  }

  function safeGroundY(x, z) {
    if (typeof groundY === 'function') {
      const gy = groundY(x, z);
      if (Number.isFinite(gy)) return gy;
    }
    return 0;
  }

  function safeZoneAt(x, z) {
    if (typeof zoneAt === 'function') {
      const zn = zoneAt(x, z);
      if (Number.isFinite(zn)) return zn;
    }
    return 0;
  }

  function safeIsMetro(x, z) {
    if (typeof isInsideMetropolis === 'function') {
      return !!isInsideMetropolis(x, z);
    }
    return false;
  }

  function safeCanDeform(x, z, r) {
    if (typeof canDeformTerrain === 'function') {
      try {
        return !!canDeformTerrain(x, z, r);
      } catch (_) {
        return false;
      }
    }
    return !safeIsMetro(x, z);
  }

  function notifyTerrainDeform(x, z, r) {
    if (typeof onTerrainDeform === 'function' && Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(r) && r > 0) {
      try {
        onTerrainDeform(x, z, r);
      } catch (_) {
        // Guard caller callback errors cleanly
      }
    }
  }

  /* ---- 4.0 Real Walkable Terrain Hole Carving Pool (up to MAX_HOLES = 4, Zero GC!) ---- */
  const craterHoles = [];
  for (let i = 0; i < MAX_HOLES; i++) {
    craterHoles.push({
      active: false,
      id: 0,
      mode: 0,          // 0 = radial crater pit, 1 = directional trench gouge, 2 = spin scuff ring
      x: 0,
      z: 0,
      cosY: 1,
      sinY: 0,
      radius: 5.4,      // carve radius (or trench half-length)
      halfWidth: 1.8,   // trench lateral half-width
      boundR: 6.75,     // outer influence radius (radius * 1.25)
      boundR2: 45.5625, // squared outer bounding radius for fast early-out
      depth: 1.35,      // positive depth (pit plunges to -depth)
      bermHeight: 0.28, // positive raised rim berm lip (+0.20..+0.42m)
      seed: 1.0 + i * 2.7,
      age: 0,
      holdDur: 16.0,    // solid linger duration (14..18s)
      healDur: 3.0,     // smooth re-heal duration (3s)
      strength: 0,      // 1.0 during hold -> 0.0 during heal
      lastNotifiedStrength: 0,
      healAccum: 0
    });
  }
  let activeHoleCount = 0;
  let holeSeq = 1;
  // Auto-detected flag: true if ctx.groundY already incorporates getCraterOffset(x, z)
  let groundYIncludesCrater = false;

  // Scratch scalars for zero-GC single-hole evaluation
  let _holePit = 0;
  let _holeBerm = 0;
  let _holeScore = 0;

  function evalHoleAt(h, wx, wz) {
    const dx = wx - h.x;
    const dz = wz - h.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= h.boundR2) {
      _holePit = 0;
      _holeBerm = 0;
      _holeScore = 0;
      return false;
    }

    const str = h.strength;
    if (str <= 0.0001) {
      _holePit = 0;
      _holeBerm = 0;
      _holeScore = 0;
      return false;
    }

    if (h.mode === 1) {
      // MODE 1: Directional Slash Gouge Trench (Combo 3 / Counter)
      const lx = dx * h.cosY - dz * h.sinY;
      const lz = dx * h.sinY + dz * h.cosY;
      const invLen = 1.0 / Math.max(0.5, h.radius);
      const invW = 1.0 / Math.max(0.5, h.halfWidth);
      const uLen = Math.abs(lz) * invLen;
      const uLat = Math.abs(lx) * invW;
      if (uLen >= 1.25 || uLat >= 1.25) {
        _holePit = 0;
        _holeBerm = 0;
        _holeScore = 0;
        return false;
      }

      const bendMask = smoothstep(0.06, 0.28, uLen) * (1.0 - smoothstep(0.85, 1.20, uLen));
      const bend = Math.sin(lz * 1.15 + h.seed * 2.3) * 0.14 * bendMask;
      const latEff = Math.abs(lx + bend) * invW;
      const lenEnv = 1.0 - smoothstep(0.62, 1.22, uLen);

      let pitFrac = 0;
      if (latEff < 0.78) {
        const u = latEff / 0.78;
        pitFrac = (1.0 - smoothstep(0.0, 1.0, u * u)) * lenEnv;
      }

      const bermRise = smoothstep(0.68, 0.90, latEff);
      const bermFall = 1.0 - smoothstep(0.96, 1.24, latEff);
      const berm = bermRise * bermFall * h.bermHeight * lenEnv;

      const innerScore = (1.0 - smoothstep(0.62, 0.96, latEff)) * lenEnv;
      const lipScore = (1.0 - smoothstep(0.82, 1.20, latEff)) * lenEnv * 0.48;

      _holePit = -pitFrac * h.depth * str;
      _holeBerm = berm * str;
      _holeScore = clamp(Math.max(innerScore, lipScore), 0, 1) * str;
      return true;
    }

    const dist = Math.sqrt(d2);
    const rn = dist / Math.max(0.5, h.radius);
    if (rn >= 1.25) {
      _holePit = 0;
      _holeBerm = 0;
      _holeScore = 0;
      return false;
    }

    const ang = dist > 1e-4 ? Math.atan2(dz, dx) : 0;
    // Multi-harmonic jagged rock-fracture rim wobble (strictly 0 at pit center & at outer bound 1.25!)
    const jagFade = smoothstep(0.08, 0.30, rn) * (1.0 - smoothstep(1.04, 1.22, rn));
    const angJag = (
      Math.sin(ang * 3.0 + h.seed * 1.7) * 0.44 +
      Math.sin(ang * 5.0 - h.seed * 2.9) * 0.32 +
      Math.cos(ang * 8.0 + h.seed * 4.3) * 0.24
    ) * 0.082 * jagFade;
    const rEff = clamp(rn + angJag, 0, 1.25);

    if (h.mode === 2) {
      // MODE 2: Skill 1 Spin Torn-Turf Collar (subtle walkable circular groove + rim scuff)
      const dRing = (rEff - 0.56) / 0.24;
      const ringPit = Math.exp(-(dRing * dRing)) * (1.0 - smoothstep(0.82, 1.15, rEff));
      const centerBowl = (1.0 - smoothstep(0.0, 0.55, rEff)) * 0.35;
      const pitFrac = clamp(Math.max(ringPit, centerBowl), 0, 1);

      const bermRise = smoothstep(0.76, 0.94, rEff);
      const bermFall = 1.0 - smoothstep(0.98, 1.24, rEff);
      const berm = bermRise * bermFall * h.bermHeight;

      _holePit = -pitFrac * h.depth * str;
      _holeBerm = berm * str;
      _holeScore = clamp(pitFrac * 0.78 + bermRise * bermFall * 0.40, 0, 1) * str;
      return true;
    }

    // MODE 0: Full Walkable Blasted 3D Crater Pit (Skill 2 Wave & Skill 3 Ultimate!)
    // Inside r < radius * 0.78: genuine smooth-yet-jagged concave depressed pit down to -depth
    let pitFrac = 0;
    if (rEff < 0.78) {
      const u = rEff / 0.78;
      const bowl = 1.0 - smoothstep(0.0, 1.0, u * u);
      const shelf = Math.sin(u * Math.PI * 3.0) * 0.042 * smoothstep(0.18, 0.38, u) * (1.0 - smoothstep(0.76, 0.96, u));
      pitFrac = clamp(bowl + shelf, 0, 1);
    }

    // Along r ≈ radius * 0.80 .. 1.12: subtle raised torn-earth crater berm lip (+0.20m..+0.42m)
    const bermRise = smoothstep(0.70, 0.90, rEff);
    const bermFall = 1.0 - smoothstep(0.96, 1.24, rEff);
    const bermBump = 0.88 + 0.12 * Math.sin(ang * 7.0 + h.seed * 3.1);
    const berm = bermRise * bermFall * h.bermHeight * bermBump;

    // High pit scorch score (>0.85 throughout pit floor & steep walls) transitioning smoothly over berm lip
    const innerScore = 1.0 - smoothstep(0.68, 0.96, rEff);
    const lipScore = (1.0 - smoothstep(0.84, 1.20, rEff)) * 0.52;

    _holePit = -pitFrac * h.depth * str;
    _holeBerm = berm * str;
    _holeScore = clamp(Math.max(innerScore, lipScore), 0, 1) * str;
    return true;
  }

  /** Signed terrain Y offset (meters) from active physical crater holes. Zero GC, fast early-out! */
  function getCraterOffset(wx, wz) {
    if (activeHoleCount === 0 || !Number.isFinite(wx) || !Number.isFinite(wz)) return 0;
    let minPit = 0;
    let sumPit = 0;
    let maxBerm = 0;
    let maxPitNorm = 0;

    for (let i = 0; i < MAX_HOLES; i++) {
      const h = craterHoles[i];
      if (!h.active) continue;
      if (!evalHoleAt(h, wx, wz)) continue;
      if (_holePit < 0) {
        if (_holePit < minPit) minPit = _holePit;
        sumPit += _holePit;
        const pNorm = clamp(-_holePit / Math.max(0.2, h.depth), 0, 1);
        if (pNorm > maxPitNorm) maxPitNorm = pNorm;
      }
      if (_holeBerm > maxBerm) maxBerm = _holeBerm;
    }

    const pitTotal = Math.max(-3.25, minPit + (sumPit - minPit) * 0.35);
    const bermEff = maxBerm * (1.0 - smoothstep(0.15, 0.72, maxPitNorm));
    const out = pitTotal + bermEff;
    return Number.isFinite(out) ? out : 0;
  }

  /** Returns 0..1 crater scorch/bedrock exposure score for terrain chunk vertex coloring. Zero GC! */
  function getCraterScore(wx, wz) {
    if (activeHoleCount === 0 || !Number.isFinite(wx) || !Number.isFinite(wz)) return 0;
    let maxScore = 0;
    for (let i = 0; i < MAX_HOLES; i++) {
      const h = craterHoles[i];
      if (!h.active) continue;
      if (!evalHoleAt(h, wx, wz)) continue;
      if (_holeScore > maxScore) maxScore = _holeScore;
    }
    return clamp(maxScore, 0, 1);
  }

  /** Always returns the TRUE deformed ground Y regardless of whether ctx.groundY already includes getCraterOffset. */
  function deformedGroundY(wx, wz) {
    const gy = safeGroundY(wx, wz);
    return groundYIncludesCrater ? gy : (gy + getCraterOffset(wx, wz));
  }

  /** Always returns the UNDEFORMED base ground Y for accurate biome surface-color sampling. */
  function undeformedGroundY(wx, wz) {
    const gy = safeGroundY(wx, wz);
    return groundYIncludesCrater ? (gy - getCraterOffset(wx, wz)) : gy;
  }

  /**
   * Samples the piecewise-linear 2m terrain chunk mesh surface at (wx, wz) and returns
   * max(exact deformed height, both quad triangulations) so the sculpted 3D concave rock-pit
   * liner never clips beneath a 2m terrain triangle chord inside the depressed basin!
   */
  function sampleTerrainSurface2m(wx, wz) {
    const hExact = deformedGroundY(wx, wz);
    const gx = Math.floor(wx * 0.5) * 2.0;
    const gz = Math.floor(wz * 0.5) * 2.0;
    const fx = (wx - gx) * 0.5;
    const fz = (wz - gz) * 0.5;
    const h00 = deformedGroundY(gx, gz);
    const h10 = deformedGroundY(gx + 2.0, gz);
    const h01 = deformedGroundY(gx, gz + 2.0);
    const h11 = deformedGroundY(gx + 2.0, gz + 2.0);

    const tri1 = fx >= fz
      ? (h00 + (h10 - h00) * fx + (h11 - h10) * fz)
      : (h00 + (h01 - h00) * fz + (h11 - h01) * fx);
    const tri2 = (fx + fz) <= 1.0
      ? (h00 + (h10 - h00) * fx + (h01 - h00) * fz)
      : (h11 + (h01 - h11) * (1.0 - fx) + (h10 - h11) * (1.0 - fz));
    return Math.max(hExact, tri1, tri2);
  }

  function recountActiveHoles() {
    let n = 0;
    for (let i = 0; i < MAX_HOLES; i++) {
      if (craterHoles[i].active) n++;
    }
    activeHoleCount = n;
  }

  function findHoleById(id) {
    if (!id) return null;
    for (let i = 0; i < MAX_HOLES; i++) {
      if (craterHoles[i].active && craterHoles[i].id === id) return craterHoles[i];
    }
    return null;
  }

  function allocateHoleSlot() {
    let oldest = craterHoles[0];
    for (let i = 0; i < MAX_HOLES; i++) {
      if (!craterHoles[i].active) return craterHoles[i];
      if (craterHoles[i].age > oldest.age) oldest = craterHoles[i];
    }
    // Cleanly restore terrain chunks of the evicted oldest hole before reusing its slot!
    const oldX = oldest.x;
    const oldZ = oldest.z;
    const oldNotifyR = Math.max(oldest.radius, oldest.boundR) * 1.12;
    oldest.active = false;
    oldest.strength = 0;
    recountActiveHoles();
    notifyTerrainDeform(oldX, oldZ, oldNotifyR);
    return oldest;
  }

  // Pre-allocated scratch math objects (ZERO per-frame GC!)
  const _pos = new THREE.Vector3();
  const _scale = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _mat4 = new THREE.Matrix4();
  const _cTop = new THREE.Color();
  const _cSub = new THREE.Color();
  const _cDust = new THREE.Color();
  const _cEnergy = new THREE.Color();
  const _cCore = new THREE.Color();
  const _cTmp = new THREE.Color();
  const _cHsl = { h: 0, s: 0, l: 0 };

  let simTime = 0;
  let craterSeq = 1;
  let randSeed = 20261214;
  const nextRand = () => {
    randSeed = (randSeed + 0x6d2b79f5) | 0;
    let t = Math.imul(randSeed ^ (randSeed >>> 15), 1 | randSeed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randRange = (a, b) => a + nextRand() * (b - a);

  /* ---- 4.1 Surface-Aware Biome Palette Sampler (Zero GC!) ---- */
  function sampleSurfacePalette(x, z, outTop, outSub, outDust) {
    const h = undeformedGroundY(x, z);
    const inMetro = safeIsMetro(x, z);

    if (inMetro) {
      // Aether Metropolis: dark charcoal asphalt / granite plaza slabs + CRISP PALE broken concrete aggregate!
      const plazaPick = hash2D(Math.floor(x * 0.12), Math.floor(z * 0.12));
      outTop.setHex(plazaPick > 0.68 ? 0x525d6f : 0x323948); // Slate granite or dark tarmac asphalt
      outSub.setHex(plazaPick > 0.68 ? 0x9aa4b2 : 0xa8b2be); // Crisp pale broken concrete & aggregate!
      outDust.setHex(0xb2bac6); // Pulverized concrete-gray dust plume
      return;
    }

    // Approximate undeformed terrain normal Y via cheap finite differences
    const hx = undeformedGroundY(x + 0.6, z) - undeformedGroundY(x - 0.6, z);
    const hz = undeformedGroundY(x, z + 0.6) - undeformedGroundY(x, z - 0.6);
    const ny = 1.2 / Math.hypot(hx, 1.2, hz);
    const zn = safeZoneAt(x, z);

    let gotTerrainCol = false;
    if (typeof terrainColor === 'function') {
      try {
        const res = terrainColor(x, z, h, ny, outTop);
        if (res && res.isColor) outTop.copy(res);
        else if (typeof res === 'number' && Number.isFinite(res)) outTop.setHex(res);
        if (Number.isFinite(outTop.r) && Number.isFinite(outTop.g) && Number.isFinite(outTop.b)) {
          gotTerrainCol = true;
        }
      } catch (_) {
        gotTerrainCol = false;
      }
    }

    if (!gotTerrainCol) {
      // Biome fallback palette
      if (zn === 1) outTop.setHex(0x3f8a74);
      else if (zn === 2) outTop.setHex(h < 0.8 ? 0xebd8a8 : 0x56b676);
      else if (zn === 3) outTop.setHex(h > 24 ? 0xedf4ff : 0x8ea882);
      else if (zn === 4) outTop.setHex(0x3d2c3a);
      else if (zn === 5) outTop.setHex(0x372a60);
      else outTop.setHex(0x64b05c);
    }

    outTop.getHSL(_cHsl);

    // Match fractured soil/bedrock underside & dust plume realistically to biome + surface luminance
    if (zn === 3 || (_cHsl.l > 0.78 && _cHsl.s < 0.35)) {
      // Snow peaks / alpine stone: crisp snow cap + dark alpine slate-granite bedrock!
      outSub.setHex(0x4d5872);
      outDust.setHex(0xd2def0);
    } else if (zn === 4) {
      // Obsidian Volcanic Caldera: dark plum-basalt + jagged charred obsidian bedrock + smoky ash
      outSub.setHex(0x281c26);
      outDust.setHex(0x5c4a50);
    } else if (zn === 5) {
      // Abyssal Celestial Citadel: deep twilight granite + dark indigo bedrock
      outSub.setHex(0x2a2248);
      outDust.setHex(0x665b8c);
    } else if (zn === 1) {
      // Shadow Forest: mossy teal-jade top + damp dark forest loam & slate rock
      outSub.setHex(0x373a4a);
      outDust.setHex(0x6c747e);
    } else if (h < 0.35 || (_cHsl.h > 0.08 && _cHsl.h < 0.16 && _cHsl.l > 0.62)) {
      // Coral beaches & sunlit footpaths: warm sandstone/compacted ochre earth + pale sandy dust
      outSub.setHex(0x786246);
      outDust.setHex(0xd6c096);
    } else if (ny < 0.76 || _cHsl.s < 0.16) {
      // Steep cliffs / stone ground: darker quarry slate granite
      outSub.copy(outTop).multiplyScalar(0.56);
      outDust.setHex(0x9a9ea8);
    } else {
      // Lush Sakura Meadow & tropical grass: rich dark torn topsoil & stratified warm granite!
      outSub.setHex(0x5a4331);
      outDust.setHex(0x9c8262);
    }
  }

  /* ---- 4.2 Procedural Textures & Shared Dual-Tone PBR Rock Material ---- */
  const { rockColorTex, rockBumpTex, dustTex } = buildProceduralTextures(THREE, renderer);
  trackTex(rockColorTex);
  trackTex(rockBumpTex);
  trackTex(dustTex);

  // Shared surface-aware MeshStandardMaterial for ALL 5 rock/slab/pebble InstancedMeshes!
  // 100% realistic PBR-lit earth/stone/concrete on all faces; any energy heat is strictly
  // restricted to razor-thin dark texture crevices & bottom fracture keel (never floods sides!).
  const earthPbrMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rockColorTex,
    bumpMap: rockBumpTex,
    bumpScale: 0.25,
    roughness: 0.90,
    metalness: 0.02,
    vertexColors: false
  }));

  earthPbrMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aTopMask;
        attribute float aYNorm;
        attribute float aFacetShade;
        attribute vec3 aTopCol;
        attribute vec3 aSubCol;
        attribute vec4 aEdgeGlow;
        varying float vEsTopMask;
        varying float vEsYNorm;
        varying float vEsFacet;
        varying vec3 vEsTopCol;
        varying vec3 vEsSubCol;
        varying vec4 vEsEdgeGlow;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vEsTopMask = aTopMask;
        vEsYNorm = aYNorm;
        vEsFacet = aFacetShade;
        vEsTopCol = aTopCol;
        vEsSubCol = aSubCol;
        vEsEdgeGlow = aEdgeGlow;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vEsTopMask;
        varying float vEsYNorm;
        varying float vEsFacet;
        varying vec3 vEsTopCol;
        varying vec3 vEsSubCol;
        varying vec4 vEsEdgeGlow;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float esMask = clamp(vEsTopMask, 0.0, 1.0);
        float esY = clamp(vEsYNorm, 0.0, 1.0);
        // Measure raw rock texture brightness BEFORE tinting so dark fracture lines become crisp rock crevices
        float esTexRawL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        // Stratified shear wall: darker organic topsoil/tar sub-layer under crust -> lighter stratified bedrock/aggregate below
        float esSoilBand = smoothstep(0.38, 0.80, esY) * (1.0 - esMask);
        vec3 esBedrock = mix(vEsSubCol, vEsSubCol * 1.22 + vec3(0.045, 0.044, 0.048), (1.0 - esY) * 0.58);
        vec3 esWallCol = mix(esBedrock, vEsSubCol * 0.72, esSoilBand * 0.52);
        vec3 esSurf = mix(esWallCol, vEsTopCol, esMask);
        // Crisp snapped crust bevel lip separating turf/asphalt cap from broken rock/concrete wall
        float esLip = smoothstep(0.22, 0.50, esMask) * (1.0 - smoothstep(0.56, 0.86, esMask));
        vec3 esLipCol = mix(vEsSubCol * 1.12, vec3(0.76, 0.74, 0.70), 0.22);
        esSurf = mix(esSurf, esLipCol, esLip * 0.34);
        // Deepen painted fracture crevices in rockColorTex for tactile stone/concrete grit
        float esGrit = mix(0.62, 1.12, smoothstep(0.18, 0.82, esTexRawL));
        diffuseColor.rgb *= esSurf * clamp(vEsFacet, 0.56, 1.32) * esGrit;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(0.84, 0.95, clamp(vEsTopMask, 0.0, 1.0)), 0.2, 1.0);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Strictly restrict residual energy glint to razor-thin dark rock crevices near bottom keel only!
        float esCrevice = 1.0 - smoothstep(0.18, 0.42, esTexRawL);
        float esKeel = (1.0 - smoothstep(0.0, 0.30, esY)) * (1.0 - esMask);
        float esHeatMask = clamp(esKeel * (0.35 + 0.65 * esCrevice) + esCrevice * (1.0 - esMask) * 0.25, 0.0, 1.0);
        totalEmissiveRadiance += clamp(vEsEdgeGlow.rgb * esHeatMask * clamp(vEsEdgeGlow.a, 0.0, 0.22), vec3(0.0), vec3(0.28));`
      );
  };
  earthPbrMat.customProgramCacheKey = () => 'earth_shatter_pbr_v2';

  /* ---- 4.3 Sculpted Geometries & InstancedMesh Pools ---- */
  function attachInstRockAttrs(geo, maxCount) {
    const topArr = new Float32Array(maxCount * 3);
    const subArr = new Float32Array(maxCount * 3);
    const glowArr = new Float32Array(maxCount * 4);
    for (let i = 0; i < maxCount; i++) {
      topArr[i * 3] = 0.4; topArr[i * 3 + 1] = 0.6; topArr[i * 3 + 2] = 0.3;
      subArr[i * 3] = 0.3; subArr[i * 3 + 1] = 0.25; subArr[i * 3 + 2] = 0.2;
      glowArr[i * 4 + 3] = 0;
    }
    const aTopCol = new THREE.InstancedBufferAttribute(topArr, 3);
    const aSubCol = new THREE.InstancedBufferAttribute(subArr, 3);
    const aEdgeGlow = new THREE.InstancedBufferAttribute(glowArr, 4);
    if (THREE.DynamicDrawUsage !== undefined) {
      aTopCol.setUsage(THREE.DynamicDrawUsage);
      aSubCol.setUsage(THREE.DynamicDrawUsage);
      aEdgeGlow.setUsage(THREE.DynamicDrawUsage);
    }
    geo.setAttribute('aTopCol', aTopCol);
    geo.setAttribute('aSubCol', aSubCol);
    geo.setAttribute('aEdgeGlow', aEdgeGlow);
    return { aTopCol, aSubCol, aEdgeGlow };
  }

  function createEarthInstMesh(geo, maxCount, name, allowCastShadow) {
    const attrs = attachInstRockAttrs(geo, maxCount);
    const im = new THREE.InstancedMesh(geo, earthPbrMat, maxCount);
    im.name = name;
    im.count = 0;
    im.visible = false;
    im.frustumCulled = false;
    im.receiveShadow = true;
    im.castShadow = allowCastShadow && getQuality() >= 2;
    if (im.instanceMatrix && THREE.DynamicDrawUsage !== undefined) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    root.add(im);
    return { im, attrs, maxCount };
  }

  const slabGeoA = trackGeo(buildGroundSlabGeo(THREE, 0));
  const slabGeoB = trackGeo(buildGroundSlabGeo(THREE, 1));
  const rockGeoA = trackGeo(buildFracturedRockGeo(THREE, 0));
  const rockGeoB = trackGeo(buildFracturedRockGeo(THREE, 1));
  const pebbleGeo = trackGeo(buildFracturedRockGeo(THREE, 2));

  const slabPoolA = createEarthInstMesh(slabGeoA, MAX_SLABS_A, 'EarthSlabsA', true);
  const slabPoolB = createEarthInstMesh(slabGeoB, MAX_SLABS_B, 'EarthSlabsB', true);
  const rockPoolA = createEarthInstMesh(rockGeoA, MAX_ROCKS_A, 'EarthRocksA', false);
  const rockPoolB = createEarthInstMesh(rockGeoB, MAX_ROCKS_B, 'EarthRocksB', false);
  const pebblePool = createEarthInstMesh(pebbleGeo, MAX_PEBBLES, 'EarthPebbles', false);

  // Dust Billows InstancedMesh (48 soft NormalBlending billboards)
  const dustGeo = trackGeo(new THREE.PlaneGeometry(1, 1, 1, 1));
  const dustColAlphaArr = new Float32Array(MAX_DUST * 4);
  const dustSpinArr = new Float32Array(MAX_DUST);
  const dustColAlphaAttr = new THREE.InstancedBufferAttribute(dustColAlphaArr, 4);
  const dustSpinAttr = new THREE.InstancedBufferAttribute(dustSpinArr, 1);
  if (THREE.DynamicDrawUsage !== undefined) {
    dustColAlphaAttr.setUsage(THREE.DynamicDrawUsage);
    dustSpinAttr.setUsage(THREE.DynamicDrawUsage);
  }
  dustGeo.setAttribute('aColorAlpha', dustColAlphaAttr);
  dustGeo.setAttribute('aSpin', dustSpinAttr);

  const dustMat = trackMat(new THREE.ShaderMaterial({
    uniforms: { uDustMap: { value: dustTex } },
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  }));
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, MAX_DUST);
  dustInst.name = 'EarthDustBillows';
  dustInst.count = 0;
  dustInst.visible = false;
  dustInst.frustumCulled = false;
  dustInst.renderOrder = 26;
  if (dustInst.instanceMatrix && THREE.DynamicDrawUsage !== undefined) {
    dustInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  root.add(dustInst);

  // Rising Crack Embers InstancedMesh (40 subtle glowing mineral sparks)
  const emberGeo = trackGeo(new THREE.PlaneGeometry(1, 1, 1, 1));
  const emberColAlphaArr = new Float32Array(MAX_EMBERS * 4);
  const emberColAlphaAttr = new THREE.InstancedBufferAttribute(emberColAlphaArr, 4);
  if (THREE.DynamicDrawUsage !== undefined) {
    emberColAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  }
  emberGeo.setAttribute('aColorAlpha', emberColAlphaAttr);

  const emberMat = trackMat(new THREE.ShaderMaterial({
    vertexShader: EMBER_VERT,
    fragmentShader: EMBER_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  }));
  const emberInst = new THREE.InstancedMesh(emberGeo, emberMat, MAX_EMBERS);
  emberInst.name = 'EarthCrackEmbers';
  emberInst.count = 0;
  emberInst.visible = false;
  emberInst.frustumCulled = false;
  emberInst.renderOrder = 27;
  if (emberInst.instanceMatrix && THREE.DynamicDrawUsage !== undefined) {
    emberInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  root.add(emberInst);

  /* ---- 4.4 Pooled Sculpted 3D Concave Rock-Pit Liner Meshes (x3) ---- */
  const craters = [];
  for (let i = 0; i < MAX_CRATERS; i++) {
    const disc = buildCraterDiscGeo(THREE, 14, 36);
    trackGeo(disc.geo);
    const mat = trackMat(new THREE.ShaderMaterial({
      uniforms: {
        uProg: { value: 0 },
        uAge: { value: 0 },
        uSeed: { value: 1.7 + i * 3.1 },
        uMode: { value: 0 },
        uIntensity: { value: 1 },
        uHasHole: { value: 0 },
        uHoleFade: { value: 1 },
        uPitRatio: { value: 0.72 },
        uSurfCol: { value: new THREE.Color(0x5da85c) },
        uSubCol: { value: new THREE.Color(0x4b382a) },
        uEnergyCol: { value: new THREE.Color(0x52e4ff) },
        uCoreCol: { value: new THREE.Color(0xfff0a8) }
      },
      vertexShader: CRATER_VERT,
      fragmentShader: CRATER_FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      blending: THREE.NormalBlending
    }));
    const mesh = new THREE.Mesh(disc.geo, mat);
    mesh.name = 'EarthCrater_' + i;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 22; // Renders cleanly above Metropolis asphalt (4) / paint (6) / terrain!
    root.add(mesh);

    craters.push({
      slot: i,
      id: 0,
      holeId: 0,
      hasHole: false,
      active: false,
      age: 0,
      dur: 6.5,
      x: 0,
      y: 0,
      z: 0,
      radius: 7.5,
      discRx: 8.5,
      discRz: 8.5,
      mode: 0,
      dirYaw: 0,
      mesh,
      mat,
      geo: disc.geo,
      unitX: disc.unitX,
      unitZ: disc.unitZ,
      vertCount: disc.vertCount
    });
  }

  /* ---- 4.5 Pre-Allocated Simulation State Pools (Zero GC!) ---- */
  const slabs = [];
  for (let i = 0; i < MAX_SLABS; i++) {
    slabs.push({
      active: false,
      variant: i < MAX_SLABS_A ? 0 : 1,
      craterId: 0,
      age: 0,
      delay: 0,
      dur: 6.5,
      x: 0, y: 0, z: 0,
      yaw: 0, roll: 0,
      targetTilt: 0.7,
      heaveKick: 0.5,
      sx: 1, sy: 1, sz: 1,
      topR: 0.4, topG: 0.6, topB: 0.3,
      subR: 0.3, subG: 0.25, subB: 0.2,
      eR: 0.3, eG: 0.8, eB: 1.0,
      ePeak: 1.0
    });
  }

  const rocks = [];
  for (let i = 0; i < MAX_ROCKS; i++) {
    rocks.push({
      state: ROCK_IDLE,
      variant: i < MAX_ROCKS_A ? 0 : 1,
      age: 0,
      dur: 4.5,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      wx: 0, wy: 0, wz: 0,
      sx: 0.5, sy: 0.5, sz: 0.5,
      radiusY: 0.16,
      restitution: 0.36,
      bounces: 0,
      settled: false,
      // Levitation parameters (used when state === ROCK_LEVITATE)
      levCx: 0, levCz: 0, levR: 4.0, levAng: 0, levAngVel: 0.8,
      levBaseY: 0, levTargetH: 2.5, levDur: 0.78, levPhase: 0,
      // Colors & fracture glow
      topR: 0.4, topG: 0.6, topB: 0.3,
      subR: 0.3, subG: 0.25, subB: 0.2,
      dustR: 0.6, dustG: 0.5, dustB: 0.4,
      eR: 0.3, eG: 0.8, eB: 1.0,
      ePeak: 0.8
    });
  }

  const pebbles = [];
  for (let i = 0; i < MAX_PEBBLES; i++) {
    pebbles.push({
      active: false,
      age: 0,
      dur: 1.8,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      wx: 0, wy: 0, wz: 0,
      scale: 0.6,
      radiusY: 0.06,
      restitution: 0.30,
      bounces: 0,
      topR: 0.4, topG: 0.6, topB: 0.3,
      subR: 0.3, subG: 0.25, subB: 0.2
    });
  }

  const dusts = [];
  for (let i = 0; i < MAX_DUST; i++) {
    dusts.push({
      active: false,
      age: 0,
      dur: 1.8,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      s0: 0.9, s1: 3.2,
      spin: 0, spinVel: 0.5,
      r: 0.62, g: 0.54, b: 0.44,
      alphaPeak: 0.62
    });
  }

  const embers = [];
  for (let i = 0; i < MAX_EMBERS; i++) {
    embers.push({
      active: false,
      age: 0,
      dur: 1.8,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      scale: 0.16,
      phase: 0,
      r: 0.3, g: 0.9, b: 1.0
    });
  }

  let rockHeadA = 0;
  let rockHeadB = MAX_ROCKS_A;
  let pebbleHead = 0;
  let dustHead = 0;
  let emberHead = 0;
  let slabHeadA = 0;
  let slabHeadB = MAX_SLABS_A;

  /* ---- 4.6 Pool Spawners (Zero Allocations!) ---- */

  function spawnDust(x, y, z, vx, vy, vz, s0, s1, dur, r, g, b, alphaPeak) {
    const d = dusts[dustHead];
    dustHead = (dustHead + 1) % MAX_DUST;
    d.active = true;
    d.age = 0;
    d.dur = dur;
    d.x = x; d.y = y; d.z = z;
    d.vx = vx; d.vy = vy; d.vz = vz;
    d.s0 = s0; d.s1 = s1;
    d.spin = randRange(0, TAU);
    d.spinVel = randRange(-1.15, 1.15);
    d.r = r; d.g = g; d.b = b;
    d.alphaPeak = clamp(alphaPeak, 0.12, 0.78);
  }

  function spawnEmber(x, y, z, vx, vy, vz, scale, dur, r, g, b) {
    const em = embers[emberHead];
    emberHead = (emberHead + 1) % MAX_EMBERS;
    em.active = true;
    em.age = 0;
    em.dur = dur;
    em.x = x; em.y = y; em.z = z;
    em.vx = vx; em.vy = vy; em.vz = vz;
    em.scale = scale;
    em.phase = randRange(0, TAU);
    em.r = r; em.g = g; em.b = b;
  }

  function claimRockSlot(wantVariant) {
    const start = wantVariant === 0 ? 0 : MAX_ROCKS_A;
    const len = wantVariant === 0 ? MAX_ROCKS_A : MAX_ROCKS_B;
    let head = wantVariant === 0 ? rockHeadA : rockHeadB;

    // Prefer an idle slot first so we never steal a currently levitating boulder
    for (let k = 0; k < len; k++) {
      const idx = start + ((head - start + k) % len);
      if (rocks[idx].state === ROCK_IDLE) {
        if (wantVariant === 0) rockHeadA = start + ((idx - start + 1) % len);
        else rockHeadB = start + ((idx - start + 1) % len);
        return rocks[idx];
      }
    }
    // Otherwise reuse oldest non-levitating slot, or wrap cleanly
    for (let k = 0; k < len; k++) {
      const idx = start + ((head - start + k) % len);
      if (rocks[idx].state !== ROCK_LEVITATE) {
        if (wantVariant === 0) rockHeadA = start + ((idx - start + 1) % len);
        else rockHeadB = start + ((idx - start + 1) % len);
        return rocks[idx];
      }
    }
    const fallback = rocks[head];
    if (wantVariant === 0) rockHeadA = start + ((head - start + 1) % len);
    else rockHeadB = start + ((head - start + 1) % len);
    return fallback;
  }

  function claimSlabSlot(wantVariant) {
    const start = wantVariant === 0 ? 0 : MAX_SLABS_A;
    const len = wantVariant === 0 ? MAX_SLABS_A : MAX_SLABS_B;
    let head = wantVariant === 0 ? slabHeadA : slabHeadB;

    for (let k = 0; k < len; k++) {
      const idx = start + ((head - start + k) % len);
      if (!slabs[idx].active) {
        if (wantVariant === 0) slabHeadA = start + ((idx - start + 1) % len);
        else slabHeadB = start + ((idx - start + 1) % len);
        return slabs[idx];
      }
    }
    const chosen = slabs[head];
    if (wantVariant === 0) slabHeadA = start + ((head - start + 1) % len);
    else slabHeadB = start + ((head - start + 1) % len);
    return chosen;
  }

  function spawnFlyingRock(
    variant, x, y, z, vx, vy, vz, scaleBase, dur,
    topC, subC, dustC, energyC, ePeak
  ) {
    const r = claimRockSlot(variant);
    r.state = ROCK_FLYING;
    r.age = 0;
    r.dur = dur;
    r.x = x; r.y = y; r.z = z;
    r.vx = vx; r.vy = vy; r.vz = vz;
    r.rx = randRange(0, TAU);
    r.ry = randRange(0, TAU);
    r.rz = randRange(0, TAU);
    r.wx = randRange(-9.5, 9.5);
    r.wy = randRange(-8.5, 8.5);
    r.wz = randRange(-9.5, 9.5);
    r.sx = scaleBase * randRange(0.78, 1.32);
    r.sy = scaleBase * randRange(0.72, 1.24);
    r.sz = scaleBase * randRange(0.78, 1.30);
    r.radiusY = (variant === 1 ? 0.16 : 0.23) * r.sy;
    r.restitution = randRange(0.28, 0.44);
    r.bounces = 0;
    r.settled = false;

    // Slight organic per-rock granite/soil tone variation so boulders never look cloned
    const rockVar = randRange(0.84, 1.16);
    const stoneShift = randRange(0.0, 0.35);
    r.topR = clamp(topC.r * rockVar, 0.02, 1.0);
    r.topG = clamp(topC.g * rockVar, 0.02, 1.0);
    r.topB = clamp(topC.b * rockVar, 0.02, 1.0);
    r.subR = clamp(lerp(subC.r, subC.r * 0.85 + 0.12, stoneShift) * rockVar, 0.02, 1.0);
    r.subG = clamp(lerp(subC.g, subC.g * 0.85 + 0.12, stoneShift) * rockVar, 0.02, 1.0);
    r.subB = clamp(lerp(subC.b, subC.b * 0.85 + 0.13, stoneShift) * rockVar, 0.02, 1.0);
    r.dustR = dustC.r; r.dustG = dustC.g; r.dustB = dustC.b;
    r.eR = energyC.r; r.eG = energyC.g; r.eB = energyC.b;
    r.ePeak = ePeak;
  }

  function spawnPebble(x, y, z, vx, vy, vz, scale, dur, topC, subC) {
    const p = pebbles[pebbleHead];
    pebbleHead = (pebbleHead + 1) % MAX_PEBBLES;
    p.active = true;
    p.age = 0;
    p.dur = dur;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.rx = randRange(0, TAU);
    p.ry = randRange(0, TAU);
    p.rz = randRange(0, TAU);
    p.wx = randRange(-14, 14);
    p.wy = randRange(-14, 14);
    p.wz = randRange(-14, 14);
    p.scale = scale;
    p.radiusY = 0.08 * scale;
    p.restitution = randRange(0.24, 0.38);
    p.bounces = 0;
    const tone = randRange(0.82, 1.15);
    p.topR = clamp(topC.r * tone, 0.02, 1.0);
    p.topG = clamp(topC.g * tone, 0.02, 1.0);
    p.topB = clamp(topC.b * tone, 0.02, 1.0);
    p.subR = clamp(subC.r * tone, 0.02, 1.0);
    p.subG = clamp(subC.g * tone, 0.02, 1.0);
    p.subB = clamp(subC.b * tone, 0.02, 1.0);
  }

  function spawnSlab(
    variant, craterId, x, y, z, yaw, roll, targetTilt, heaveKick,
    sx, sy, sz, delay, dur, topC, subC, energyC, ePeak
  ) {
    const sl = claimSlabSlot(variant);
    sl.active = true;
    sl.craterId = craterId;
    sl.age = 0;
    sl.delay = delay;
    sl.dur = dur;
    sl.x = x; sl.y = y; sl.z = z;
    sl.yaw = yaw; sl.roll = roll;
    sl.targetTilt = targetTilt;
    sl.heaveKick = heaveKick;
    sl.sx = sx; sl.sy = sy; sl.sz = sz;

    const shade = randRange(0.88, 1.12);
    const graniteMix = randRange(0.0, 0.32);
    sl.topR = clamp(topC.r * shade, 0.02, 1.0);
    sl.topG = clamp(topC.g * shade, 0.02, 1.0);
    sl.topB = clamp(topC.b * shade, 0.02, 1.0);
    // Mix torn dark soil toward stratified granite rock slightly across slabs for rich natural variety
    sl.subR = clamp(lerp(subC.r, subC.r * 0.78 + 0.14, graniteMix) * shade, 0.02, 1.0);
    sl.subG = clamp(lerp(subC.g, subC.g * 0.78 + 0.14, graniteMix) * shade, 0.02, 1.0);
    sl.subB = clamp(lerp(subC.b, subC.b * 0.78 + 0.16, graniteMix) * shade, 0.02, 1.0);
    sl.eR = energyC.r; sl.eG = energyC.g; sl.eB = energyC.b;
    sl.ePeak = ePeak;
  }

  /* ---- 4.7 Crater Slot Allocation & Terrain-Slope Conforming ---- */
  function allocateCraterSlot() {
    let chosen = craters[0];
    for (let i = 0; i < MAX_CRATERS; i++) {
      if (!craters[i].active) return craters[i];
      if (craters[i].age > chosen.age) chosen = craters[i];
    }
    // Release slabs owned by the recycled oldest crater slot cleanly
    const oldId = chosen.id;
    for (let i = 0; i < MAX_SLABS; i++) {
      if (slabs[i].active && slabs[i].craterId === oldId) {
        slabs[i].active = false;
      }
    }
    return chosen;
  }

  function conformCraterToTerrain(cr, cx, cy, cz, rx, rz, dirYaw, hole) {
    const cosY = Math.cos(dirYaw);
    const sinY = Math.sin(dirYaw);
    const posAttr = cr.geo.attributes.position;
    const depthAttr = cr.geo.attributes.aPitDepth;
    const arr = posAttr.array;
    const depthArr = depthAttr.array;
    const uX = cr.unitX;
    const uZ = cr.unitZ;
    const n = cr.vertCount;

    const sculpted = !!(hole && hole.active && hole.strength > 0.001);
    const maxD = sculpted ? Math.max(0.25, hole.depth * hole.strength) : 1.0;
    const holeSeed = sculpted ? hole.seed : 1.0;
    const holeStr = sculpted ? hole.strength : 0.0;

    for (let i = 0; i < n; i++) {
      const lx = uX[i] * rx;
      const lz = uZ[i] * rz;
      // Three.js Ry(dirYaw): wx = cx + lx*cosY + lz*sinY, wz = cz - lx*sinY + lz*cosY
      const wx = cx + lx * cosY + lz * sinY;
      const wz = cz - lx * sinY + lz * cosY;

      if (sculpted) {
        const wySurf = sampleTerrainSurface2m(wx, wz);
        const off = getCraterOffset(wx, wz);
        const normDepth = clamp(-off / maxD, -0.35, 1.05);
        depthArr[i] = normDepth;

        // Subtle sculpted jagged rock-shelf relief along steep depressed inner pit walls (always above terrain!)
        const wallMask = smoothstep(0.08, 0.28, normDepth) * (1.0 - smoothstep(0.82, 1.0, normDepth));
        const rockJag = hash2D(Math.floor(wx * 2.5 + holeSeed * 7.0), Math.floor(wz * 2.5 - holeSeed * 5.0));
        const terraceStep = (Math.sin(normDepth * 15.0 + rockJag * 2.2) * 0.5 + 0.5) * 0.065 * wallMask * holeStr;
        const lift = 0.042 + terraceStep + clamp(normDepth, 0, 1) * 0.014;

        arr[i * 3] = lx;
        arr[i * 3 + 1] = (wySurf - cy) + lift;
        arr[i * 3 + 2] = lz;
      } else {
        const wy = safeGroundY(wx, wz);
        const r2 = uX[i] * uX[i] + uZ[i] * uZ[i];
        const lift = 0.052 + (1.0 - clamp(r2, 0, 1)) * 0.016;
        arr[i * 3] = lx;
        arr[i * 3 + 1] = (wy - cy) + lift;
        arr[i * 3 + 2] = lz;
        depthArr[i] = 0;
      }
    }

    posAttr.needsUpdate = true;
    depthAttr.needsUpdate = true;
    cr.geo.computeVertexNormals();
    const norAttr = cr.geo.attributes.normal;
    if (norAttr) {
      const nArr = norAttr.array;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        const nx = nArr[o], ny = nArr[o + 1], nz = nArr[o + 2];
        const len = Math.hypot(nx, ny, nz);
        if (!Number.isFinite(len) || len < 1e-4) {
          nArr[o] = 0; nArr[o + 1] = 1; nArr[o + 2] = 0;
        } else if (Math.abs(len - 1) > 1e-3) {
          nArr[o] = nx / len; nArr[o + 1] = ny / len; nArr[o + 2] = nz / len;
        }
      }
      norAttr.needsUpdate = true;
    }
    cr.geo.computeBoundingSphere();
  }

  /** Blasts any currently levitating rocks outward when detonation strikes nearby! */
  function detonateLevitatingRocks(cx, cz, blastRadius, intensity) {
    const maxDist2 = (blastRadius + 10.0) * (blastRadius + 10.0);
    for (let i = 0; i < MAX_ROCKS; i++) {
      const r = rocks[i];
      if (r.state !== ROCK_LEVITATE) continue;
      const dx = r.x - cx;
      const dz = r.z - cz;
      if (dx * dx + dz * dz > maxDist2) continue;
      const dist = Math.hypot(dx, dz) || 0.01;
      const nx = dx / dist;
      const nz = dz / dist;
      const spd = randRange(10.5, 19.5) * clamp(intensity, 0.7, 1.5);
      r.state = ROCK_FLYING;
      r.age = 0;
      r.dur = randRange(4.2, 5.8);
      r.vx = nx * spd + randRange(-2.5, 2.5);
      r.vy = randRange(4.5, 11.5) * clamp(intensity, 0.75, 1.4);
      r.vz = nz * spd + randRange(-2.5, 2.5);
      r.wx = randRange(-10.5, 10.5);
      r.wy = randRange(-9.5, 9.5);
      r.wz = randRange(-10.5, 10.5);
      r.bounces = 0;
      r.settled = false;
      r.ePeak = 1.15;
    }
  }

  /* ============================================================================
   * 5. PUBLIC TRIGGERS: shatter, triggerSlabQuake, triggerSlashGouge, triggerLevitationRocks
   * ============================================================================ */

  function shatter(rawX, rawZ, opts = {}) {
    if (opts && opts.skipGround) return;

    const x = Number.isFinite(rawX) ? rawX : 0;
    const z = Number.isFinite(rawZ) ? rawZ : 0;
    const q = getQuality();

    const modeStr = typeof opts.mode === 'string' ? opts.mode : 'radial';
    const modeIdx = modeStr === 'trench' ? 1 : modeStr === 'ring' ? 2 : 0;
    const radius = clamp(Number.isFinite(opts.radius) ? opts.radius : 7.5, 1.4, 22.0);
    const intensity = clamp(Number.isFinite(opts.intensity) ? opts.intensity : 1.0, 0.25, 2.0);
    const dirYaw = Number.isFinite(opts.dirYaw) ? opts.dirYaw : 0;
    const baseDuration = clamp(Number.isFinite(opts.duration) ? opts.duration : 6.5, 2.5, 12.0);

    _cEnergy.setHex(opts.energyHex != null ? opts.energyHex : 0x52e4ff);
    _cCore.setHex(opts.coreHex != null ? opts.coreHex : 0xfff0a8);

    // Sample undeformed surface palette BEFORE carving so meadow grass slabs keep vibrant turf on top!
    const baseCy = undeformedGroundY(x, z);
    sampleSurfacePalette(x, z, _cTop, _cSub, _cDust);

    // 0. Carve Real Walkable 3D Depressed Crater Hole into Terrain (when surface is deformable!)
    let carveR;
    let carveHalfW = 1.8;
    let carveDepth;
    let bermHeight;
    let holeHoldDur;
    let holeHealDur = clamp(Number.isFinite(opts.holeHealDur) ? opts.holeHealDur : 3.0, 0.8, 8.0);

    if (modeIdx === 1) {
      // Combo 3 / Counter directional slash gouge (-0.48m default)
      carveR = clamp(Number.isFinite(opts.carveRadius) ? opts.carveRadius : clamp(radius * 0.62, 2.4, 8.5), 1.8, 10.0);
      carveHalfW = clamp(radius * 0.34, 1.35, 3.2);
      carveDepth = opts.depth != null && Number.isFinite(opts.depth) ? clamp(opts.depth, 0, 2.0) : 0.48;
      bermHeight = clamp(0.08 + carveDepth * 0.17, 0.10, 0.26);
      holeHoldDur = clamp(Number.isFinite(opts.holeHoldDur) ? opts.holeHoldDur : 14.0, 4.0, 30.0);
    } else if (modeIdx === 2) {
      // Skill 1 Spin swirling torn-turf collar (subtle walkable scuff groove)
      carveR = clamp(Number.isFinite(opts.carveRadius) ? opts.carveRadius : clamp(radius * 0.68, 2.6, 5.2), 1.8, 8.0);
      carveDepth = opts.depth != null && Number.isFinite(opts.depth) ? clamp(opts.depth, 0, 1.5) : 0.26;
      bermHeight = clamp(0.08 + carveDepth * 0.22, 0.10, 0.20);
      holeHoldDur = clamp(Number.isFinite(opts.holeHoldDur) ? opts.holeHoldDur : 12.0, 4.0, 24.0);
    } else {
      // Radial heavy impact: Skill 2 Wave (r=9.5 -> carveR=5.4m, depth=1.35m), Ult (r=13.5 -> carveR=7.8m, depth=2.35m)
      const autoCarveR = clamp(0.60 * radius - 0.30, Math.min(radius * 0.85, 2.6), 11.5);
      carveR = opts.carveRadius != null && Number.isFinite(opts.carveRadius)
        ? clamp(opts.carveRadius, 1.8, 12.0)
        : autoCarveR;
      const autoDepth = clamp(1.35 + (radius - 9.5) * 0.25, 0.55, 2.95);
      carveDepth = opts.depth != null && Number.isFinite(opts.depth)
        ? clamp(opts.depth, 0, 3.25)
        : autoDepth;
      bermHeight = clamp(0.10 + carveDepth * 0.135, 0.20, 0.42);
      const defaultHold = carveDepth >= 1.9 ? 18.0 : 15.0;
      holeHoldDur = clamp(Number.isFinite(opts.holeHoldDur) ? opts.holeHoldDur : defaultHold, 4.0, 32.0);
    }

    const canCarve = carveDepth > 0.04 && !opts.noDeform && safeCanDeform(x, z, carveR);
    let activeHole = null;

    if (canCarve) {
      // Auto-detect whether ctx.groundY already incorporates getCraterOffset(x, z)
      const offBefore = getCraterOffset(x, z);
      const gyBefore = safeGroundY(x, z);

      const h = allocateHoleSlot();
      h.active = true;
      h.id = holeSeq++;
      h.mode = modeIdx;
      h.x = x;
      h.z = z;
      h.cosY = Math.cos(dirYaw);
      h.sinY = Math.sin(dirYaw);
      h.radius = carveR;
      h.halfWidth = carveHalfW;
      const maxExtent = modeIdx === 1 ? Math.hypot(carveR, carveHalfW) : carveR;
      h.boundR = maxExtent * 1.25;
      h.boundR2 = h.boundR * h.boundR;
      h.depth = carveDepth;
      h.bermHeight = bermHeight;
      h.seed = randRange(1.0, 48.0);
      h.age = 0;
      h.holdDur = holeHoldDur;
      h.healDur = holeHealDur;
      h.strength = 1.0;
      h.lastNotifiedStrength = 1.0;
      h.healAccum = 0;
      recountActiveHoles();
      activeHole = h;

      const offAfter = getCraterOffset(x, z);
      const gyAfter = safeGroundY(x, z);
      const deltaOff = offAfter - offBefore;
      if (deltaOff < -0.10) {
        groundYIncludesCrater = Math.abs((gyAfter - gyBefore) - deltaOff) < Math.abs(deltaOff) * 0.40;
      }

      // Notify terrain engine immediately to deform overlapping chunk meshes!
      notifyTerrainDeform(x, z, carveR * 1.3);
    }

    const hasHole = activeHole !== null;
    // Sync visual pit liner & rim slabs with physical hole lifespan when carved; keep crisp Round 2 duration on flat plazas
    const visualDur = hasHole ? (activeHole.holdDur + activeHole.healDur) : baseDuration;

    // 1. Activate & conform sculpted 3D concave rock-pit liner mesh (or flat parallax Voronoi disc on plazas)
    const cr = allocateCraterSlot();
    cr.id = craterSeq++;
    cr.holeId = hasHole ? activeHole.id : 0;
    cr.hasHole = hasHole;
    cr.active = true;
    cr.age = 0;
    cr.dur = visualDur;
    cr.x = x; cr.y = baseCy; cr.z = z;
    cr.radius = radius;
    cr.mode = modeIdx;
    cr.dirYaw = dirYaw;

    const discRx = modeIdx === 1
      ? (hasHole ? Math.max(carveHalfW * 1.48, 2.2) : clamp(radius * 0.44, 1.85, 4.4))
      : (hasHole ? carveR * 1.36 : radius * 1.16);
    const discRz = modeIdx === 1
      ? (hasHole ? Math.max(carveR * 1.34, 3.2) : clamp(radius * 0.62, 3.0, 9.5))
      : (hasHole ? carveR * 1.36 : radius * 1.16);
    cr.discRx = discRx;
    cr.discRz = discRz;
    cr.mesh.position.set(x, baseCy, z);
    cr.mesh.rotation.set(0, dirYaw, 0);
    cr.mesh.scale.set(1, 1, 1);
    conformCraterToTerrain(cr, x, baseCy, z, discRx, discRz, dirYaw, activeHole);

    cr.mat.uniforms.uProg.value = 0;
    cr.mat.uniforms.uAge.value = 0;
    cr.mat.uniforms.uSeed.value = hasHole ? activeHole.seed : randRange(1.0, 48.0);
    cr.mat.uniforms.uMode.value = modeIdx;
    cr.mat.uniforms.uIntensity.value = intensity;
    cr.mat.uniforms.uHasHole.value = hasHole ? 1.0 : 0.0;
    cr.mat.uniforms.uHoleFade.value = 1.0;
    cr.mat.uniforms.uPitRatio.value = hasHole ? clamp(carveR / Math.max(1.0, discRx), 0.45, 0.92) : 0.65;
    cr.mat.uniforms.uSurfCol.value.copy(_cTop);
    cr.mat.uniforms.uSubCol.value.copy(_cSub);
    cr.mat.uniforms.uEnergyCol.value.copy(_cEnergy);
    cr.mat.uniforms.uCoreCol.value.copy(_cCore);
    cr.mesh.visible = true;

    // Detonate any nearby levitating rocks (Ultimate Phase 1 -> Phase 3 seamless handoff!)
    if (modeIdx === 0) {
      detonateLevitatingRocks(x, z, radius, intensity);
    }

    const qScale = q === 2 ? 1.0 : q === 1 ? 0.78 : 0.55;
    const fx = Math.sin(dirYaw);
    const fz = Math.cos(dirYaw);
    const rgtX = Math.cos(dirYaw);
    const rgtZ = -Math.sin(dirYaw);

    // 2. Spawn Ring / Trench of 18–26 Real 3D Heaved Fractured Slabs!
    //    When a real walkable hole is carved, position slabs tightly around the RAISED JAGGED RIM
    //    so the depressed pit interior stays wide open for Kaito to walk down into!
    const sizeScale = clamp(Math.sqrt(radius / 7.5), 0.68, 1.65) * clamp(0.84 + intensity * 0.18, 0.75, 1.35);

    if (modeIdx === 1) {
      // TRENCH MODE: two jagged opposing rows of upturned fractured earth shoulders along slash banks!
      const defaultPairs = Math.round(clamp(radius * 1.65, 6, 10) * qScale);
      const pairs = opts.slabCount != null ? Math.max(4, Math.floor(opts.slabCount * 0.5)) : defaultPairs;
      const halfLen = (hasHole ? carveR : discRz) * 0.88;
      const bankHalfW = hasHole ? (carveHalfW * 0.96) : clamp(radius * 0.17, 0.65, 1.65);

      for (let i = 0; i < pairs; i++) {
        const u = (i + 0.35 + randRange(-0.18, 0.18)) / pairs; // 0 = near Kaito, 1 = far end
        const along = lerp(-halfLen * 0.88, halfLen * 0.92, u);
        const waveDelay = u * 0.14;
        const taper = 0.72 + 0.42 * Math.sin(clamp(u, 0.05, 0.95) * Math.PI);

        for (let side = -1; side <= 1; side += 2) {
          const lat = side * (bankHalfW * randRange(0.80, 1.22));
          const sxPos = x + fx * along + rgtX * lat;
          const szPos = z + fz * along + rgtZ * lat;
          const syPos = deformedGroundY(sxPos, szPos);
          // Outward normal points perpendicular away from trench center (+side * right)
          const outYaw = Math.atan2(rgtX * side, rgtZ * side) + randRange(-0.24, 0.24);
          const tilt = randRange(0.56, 1.02) * clamp(0.8 + intensity * 0.2, 0.75, 1.15);
          const kick = randRange(0.28, 0.58) * intensity * taper;
          const variant = ((i + (side > 0 ? 1 : 0)) % 3 === 0) ? 1 : 0;
          const w = randRange(0.72, 1.15) * sizeScale * taper;
          const th = randRange(0.55, 0.95) * sizeScale * taper;
          const d = randRange(0.68, 1.08) * sizeScale * taper;

          spawnSlab(
            variant, cr.id, sxPos, syPos, szPos,
            outYaw, randRange(-0.18, 0.18), tilt, kick,
            w, th, d, waveDelay + randRange(0, 0.025), visualDur * randRange(0.93, 1.0),
            _cTop, _cSub, _cEnergy, 0.95 * intensity
          );
        }
      }
    } else if (modeIdx === 2) {
      // RING MODE: swirling torn-up turf & flagstone collar around Skill 1 Spin!
      const count = opts.slabCount != null
        ? clamp(Math.round(opts.slabCount), 8, 24)
        : Math.round(clamp(18 * qScale, 10, 20));
      const angStart = randRange(0, TAU);
      for (let i = 0; i < count; i++) {
        const a = angStart + (i / count) * TAU + randRange(-0.14, 0.14);
        const rad = hasHole ? carveR * randRange(0.76, 1.08) : radius * randRange(0.46, 0.86);
        const sxPos = x + Math.sin(a) * rad;
        const szPos = z + Math.cos(a) * rad;
        const syPos = deformedGroundY(sxPos, szPos);
        // Swirled outward yaw so torn turf curves tangentially with the cyclone!
        const outYaw = a + randRange(0.18, 0.42);
        const tilt = randRange(0.36, 0.78);
        const kick = randRange(0.24, 0.54) * intensity;
        const variant = (i % 2 === 0) ? 0 : 1;
        const w = randRange(0.76, 1.24) * sizeScale;
        const th = randRange(0.50, 0.88) * sizeScale;
        const d = randRange(0.66, 1.05) * sizeScale;
        spawnSlab(
          variant, cr.id, sxPos, syPos, szPos,
          outYaw, randRange(-0.22, 0.22), tilt, kick,
          w, th, d, (i / count) * 0.10, visualDur * randRange(0.92, 1.0),
          _cTop, _cSub, _cEnergy, 0.88 * intensity
        );
      }
    } else {
      // RADIAL MODE: Inner steep jagged rim wall (38-68 deg) + Outer stepped fracture collar (14-32 deg)!
      const totalTarget = opts.slabCount != null
        ? clamp(Math.round(opts.slabCount), 10, 28)
        : Math.round(clamp((radius > 10.5 ? 26 : 22) * qScale, 12, 26));
      const innerCount = Math.ceil(totalTarget * 0.54);
      const outerCount = totalTarget - innerCount;

      // Inner jagged steep crater wall: hugs the RAISED JAGGED RIM of the carved hole (leaves pit center walkable!)
      const ang0 = randRange(0, TAU);
      for (let i = 0; i < innerCount; i++) {
        const a = ang0 + (i / innerCount) * TAU + randRange(-0.12, 0.12);
        const rad = hasHole ? carveR * randRange(0.78, 0.96) : radius * randRange(0.34, 0.56);
        const sxPos = x + Math.sin(a) * rad;
        const szPos = z + Math.cos(a) * rad;
        const syPos = deformedGroundY(sxPos, szPos);
        const outYaw = a + randRange(-0.20, 0.20);
        // 38° (0.66 rad) to 68° (1.19 rad) dramatic upward crater rim crown!
        const tilt = randRange(0.66, 1.19) * clamp(0.88 + intensity * 0.12, 0.85, 1.08);
        const kick = randRange(0.48, 0.98) * intensity * clamp(radius / 8.5, 0.75, 1.45);
        const variant = (i % 3 === 1) ? 1 : 0;
        const w = randRange(1.12, 1.72) * sizeScale;
        const th = randRange(0.80, 1.28) * sizeScale;
        const d = randRange(0.95, 1.52) * sizeScale;
        spawnSlab(
          variant, cr.id, sxPos, syPos, szPos,
          outYaw, randRange(-0.18, 0.18), tilt, kick,
          w, th, d, randRange(0.0, 0.05), visualDur * randRange(0.94, 1.0),
          _cTop, _cSub, _cEnergy, 1.05 * intensity
        );
      }

      // Outer stepped fractured ground berm (heaves SECOND: delay 0.06..0.15s, tilt 14°..32°)
      const ang1 = ang0 + Math.PI / Math.max(1, outerCount);
      for (let i = 0; i < outerCount; i++) {
        const a = ang1 + (i / outerCount) * TAU + randRange(-0.15, 0.15);
        const rad = hasHole ? carveR * randRange(0.98, 1.24) : radius * randRange(0.62, 0.90);
        const sxPos = x + Math.sin(a) * rad;
        const szPos = z + Math.cos(a) * rad;
        const syPos = deformedGroundY(sxPos, szPos);
        const outYaw = a + randRange(-0.24, 0.24);
        // 14° (0.24 rad) to 32° (0.56 rad) stepped broken crust!
        const tilt = randRange(0.24, 0.56);
        const kick = randRange(0.20, 0.46) * intensity;
        const variant = (i % 3 === 0) ? 1 : 0;
        const w = randRange(1.12, 1.74) * sizeScale;
        const th = randRange(0.58, 0.96) * sizeScale;
        const d = randRange(0.96, 1.54) * sizeScale;
        spawnSlab(
          variant, cr.id, sxPos, syPos, szPos,
          outYaw, randRange(-0.14, 0.14), tilt, kick,
          w, th, d, randRange(0.06, 0.15), visualDur * randRange(0.90, 0.98),
          _cTop, _cSub, _cEnergy, 0.72 * intensity
        );
      }
    }

    // 3. Erupt Multi-Bounce 3D Shattering Boulders (`rockPoolA` + `rockPoolB`)
    const defaultRocks = modeIdx === 0
      ? Math.round((radius > 10.5 ? 42 : 30) * qScale)
      : modeIdx === 2
        ? Math.round(22 * qScale)
        : Math.round(16 * qScale);
    const rockCount = opts.rockCount != null ? clamp(Math.round(opts.rockCount), 4, 52) : defaultRocks;

    for (let i = 0; i < rockCount; i++) {
      const variant = (i % 5 < 3) ? 0 : 1;
      let rxPos, rzPos, vx, vy, vz;

      if (modeIdx === 1) {
        // Trench: forward & lateral spray along blade gouge!
        const along = randRange(-discRz * 0.65, discRz * 0.75);
        const lat = randRange(-0.65, 0.65);
        const sideSign = lat >= 0 ? 1 : -1;
        rxPos = x + fx * along + rgtX * lat;
        rzPos = z + fz * along + rgtZ * lat;
        const fwdSpd = randRange(3.5, 9.5) * intensity;
        const sideSpd = randRange(2.4, 6.8) * sideSign * intensity;
        vx = fx * fwdSpd + rgtX * sideSpd;
        vz = fz * fwdSpd + rgtZ * sideSpd;
        vy = randRange(5.8, 11.2) * clamp(intensity, 0.75, 1.35);
      } else if (modeIdx === 2) {
        // Ring: swirling tangential + outward rock spray!
        const a = randRange(0, TAU);
        const rad = randRange(radius * 0.25, radius * 0.75);
        rxPos = x + Math.sin(a) * rad;
        rzPos = z + Math.cos(a) * rad;
        const outSpd = randRange(4.2, 8.8) * intensity;
        const tanSpd = randRange(3.8, 7.6) * intensity;
        vx = Math.sin(a) * outSpd + Math.cos(a) * tanSpd;
        vz = Math.cos(a) * outSpd - Math.sin(a) * tanSpd;
        vy = randRange(6.2, 11.8) * clamp(intensity, 0.75, 1.35);
      } else {
        // Radial crater: dramatic ballistic eruption cone blasting OUT of the carved pit!
        const a = randRange(0, TAU);
        const rad = randRange(0.25, (hasHole ? carveR : radius) * 0.66);
        rxPos = x + Math.sin(a) * rad;
        rzPos = z + Math.cos(a) * rad;
        const outSpd = randRange(4.2, 13.8) * clamp(intensity, 0.75, 1.45);
        vx = Math.sin(a) * outSpd;
        vz = Math.cos(a) * outSpd;
        vy = randRange(7.4, 16.2) * clamp(0.82 + intensity * 0.22, 0.8, 1.45);
      }

      const ryPos = deformedGroundY(rxPos, rzPos) + randRange(0.20, 0.55);
      const bScale = randRange(0.48, 1.48) * clamp(sizeScale * 0.92, 0.72, 1.42);
      const rDur = randRange(4.2, Math.min(baseDuration * 0.96, 6.4));
      spawnFlyingRock(
        variant, rxPos, ryPos, rzPos, vx, vy, vz, bScale, rDur,
        _cTop, _cSub, _cDust, _cEnergy, 0.85 * intensity
      );
    }

    // 4. High-Speed Gravel & Dirt Clod Spray (`pebblePool`)
    const pebCount = Math.round((modeIdx === 0 ? (radius > 10.5 ? 58 : 42) : 26) * qScale);
    for (let i = 0; i < pebCount; i++) {
      let px, pz, vx, vy, vz;
      if (modeIdx === 1) {
        const along = randRange(-discRz * 0.7, discRz * 0.7);
        px = x + fx * along + rgtX * randRange(-0.5, 0.5);
        pz = z + fz * along + rgtZ * randRange(-0.5, 0.5);
        const fSpd = randRange(6.0, 14.5) * intensity;
        const sSpd = randRange(-6.5, 6.5) * intensity;
        vx = fx * fSpd + rgtX * sSpd;
        vz = fz * fSpd + rgtZ * sSpd;
        vy = randRange(4.8, 11.5);
      } else {
        const a = randRange(0, TAU);
        const rad = randRange(0.2, (hasHole ? carveR : radius) * 0.62);
        px = x + Math.sin(a) * rad;
        pz = z + Math.cos(a) * rad;
        const spd = randRange(6.5, 17.5) * clamp(intensity, 0.75, 1.4);
        vx = Math.sin(a) * spd;
        vz = Math.cos(a) * spd;
        vy = randRange(5.2, 14.5);
      }
      const py = deformedGroundY(px, pz) + 0.16;
      spawnPebble(px, py, pz, vx, vy, vz, randRange(0.52, 1.35), randRange(1.5, 2.8), _cTop, _cSub);
    }

    // 5. Thick Billowing Earthen / Concrete Dust Plumes (`dustInst`, NormalBlending!)
    const dustCount = Math.round((modeIdx === 0 ? (radius > 10.5 ? 28 : 22) : 14) * qScale);
    for (let i = 0; i < dustCount; i++) {
      let dx, dz, vx, vy, vz;
      if (modeIdx === 1) {
        const along = randRange(-discRz * 0.75, discRz * 0.78);
        const side = randRange(-1, 1);
        dx = x + fx * along + rgtX * side * 0.9;
        dz = z + fz * along + rgtZ * side * 0.9;
        vx = fx * randRange(2.2, 5.5) + rgtX * side * randRange(1.4, 3.8);
        vz = fz * randRange(2.2, 5.5) + rgtZ * side * randRange(1.4, 3.8);
        vy = randRange(0.9, 2.1);
      } else {
        const a = (i / Math.max(1, dustCount)) * TAU + randRange(-0.22, 0.22);
        const rad = randRange((hasHole ? carveR : radius) * 0.22, (hasHole ? carveR : radius) * 0.88);
        dx = x + Math.sin(a) * rad;
        dz = z + Math.cos(a) * rad;
        const spd = randRange(2.8, 7.6) * clamp(intensity, 0.75, 1.35);
        const swirl = modeIdx === 2 ? randRange(2.2, 4.4) : 0;
        vx = Math.sin(a) * spd + Math.cos(a) * swirl;
        vz = Math.cos(a) * spd - Math.sin(a) * swirl;
        vy = randRange(1.1, 2.9);
      }
      const dy = deformedGroundY(dx, dz) + randRange(0.45, 1.15);
      const tone = randRange(0.86, 1.12);
      const s0 = randRange(0.85, 1.45) * clamp(sizeScale, 0.75, 1.35);
      const s1 = s0 * randRange(2.4, 3.4);
      spawnDust(
        dx, dy, dz, vx, vy, vz, s0, s1, randRange(1.45, 2.55),
        clamp(_cDust.r * tone, 0.08, 0.95),
        clamp(_cDust.g * tone, 0.08, 0.95),
        clamp(_cDust.b * tone, 0.08, 0.95),
        randRange(0.46, 0.68)
      );
    }

    // 6. Subtle Rising Glowing Mineral Embers from Hot Fractured Pit Seams (`emberInst`)
    const embCount = Math.round((modeIdx === 0 ? 24 : 12) * qScale);
    for (let i = 0; i < embCount; i++) {
      const a = randRange(0, TAU);
      const rad = modeIdx === 1 ? randRange(0.1, discRx * 0.5) : randRange(0.2, (hasHole ? carveR : radius) * 0.72);
      const ex = modeIdx === 1
        ? x + fx * randRange(-discRz * 0.7, discRz * 0.7) + rgtX * randRange(-0.6, 0.6)
        : x + Math.sin(a) * rad;
      const ez = modeIdx === 1
        ? z + fz * randRange(-discRz * 0.7, discRz * 0.7) + rgtZ * randRange(-0.6, 0.6)
        : z + Math.cos(a) * rad;
      const ey = deformedGroundY(ex, ez) + randRange(0.12, 0.40);
      const useCore = nextRand() > 0.62;
      const ec = useCore ? _cCore : _cEnergy;
      spawnEmber(
        ex, ey, ez,
        randRange(-0.6, 0.6), randRange(1.2, 3.1), randRange(-0.6, 0.6),
        randRange(0.11, 0.24), randRange(1.3, 2.5),
        ec.r, ec.g, ec.b
      );
    }
  }

  /** Skill 1 Spin / Tremor: swirling torn-turf collar + dirt clods & dust vortex! */
  function triggerSlabQuake(x, z, radius = 5.2, energyHex = 0xff4fa0, opts = null) {
    if (opts && opts.skipGround) return;
    shatter(x, z, {
      radius: Number.isFinite(radius) ? radius : 5.2,
      intensity: 0.92,
      mode: 'ring',
      dirYaw: 0,
      energyHex: energyHex != null ? energyHex : 0xff4fa0,
      coreHex: 0xffd8ec,
      duration: 5.6,
      depth: opts && Number.isFinite(opts.depth) ? opts.depth : 0.26,
      noDeform: !!(opts && opts.noDeform)
    });
  }

  /** Combo Hit 3 / Counter Slash: directional earth cleave furrow ripping forward along `face`! */
  function triggerSlashGouge(x, z, face = 0, range = 5.0, energyHex = 0x3cecff, opts = null) {
    if (opts && opts.skipGround) return;
    const px = Number.isFinite(x) ? x : 0;
    const pz = Number.isFinite(z) ? z : 0;
    const yaw = Number.isFinite(face) ? face : 0;
    const rng = clamp(Number.isFinite(range) ? range : 5.0, 2.5, 14.0);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // Center the gouge trench cleanly ahead of Kaito's blade cleave
    const cx = px + fx * (0.85 + rng * 0.46);
    const cz = pz + fz * (0.85 + rng * 0.46);
    shatter(cx, cz, {
      radius: rng,
      intensity: rng > 5.5 ? 1.08 : 0.88,
      mode: 'trench',
      dirYaw: yaw,
      energyHex: energyHex != null ? energyHex : 0x3cecff,
      coreHex: 0xfff2b8,
      duration: 5.8,
      depth: opts && Number.isFinite(opts.depth) ? opts.depth : 0.48,
      noDeform: !!(opts && opts.noDeform)
    });
  }

  /** Ultimate Charge Phase: rips 16–24 fractured stones from the ground to hover & tremble in midair! */
  function triggerLevitationRocks(rawX, rawZ, rawRadius = 8.5, rawDur = 0.78, energyHex = 0x48eeff, opts = null) {
    if (opts && opts.skipGround) return;
    const x = Number.isFinite(rawX) ? rawX : 0;
    const z = Number.isFinite(rawZ) ? rawZ : 0;
    const radius = clamp(Number.isFinite(rawRadius) ? rawRadius : 8.5, 2.5, 18.0);
    const dur = clamp(Number.isFinite(rawDur) ? rawDur : 0.78, 0.25, 3.0);
    const q = getQuality();
    const count = q === 2 ? 22 : q === 1 ? 16 : 10;

    sampleSurfacePalette(x, z, _cTop, _cSub, _cDust);
    _cEnergy.setHex(energyHex != null ? energyHex : 0x48eeff);

    for (let i = 0; i < count; i++) {
      const variant = (i % 5 < 3) ? 0 : 1;
      const r = claimRockSlot(variant);
      const a = (i / count) * TAU + randRange(-0.22, 0.22);
      const dist = radius * randRange(0.28, 0.94);
      const rxPos = x + Math.sin(a) * dist;
      const rzPos = z + Math.cos(a) * dist;
      const baseY = deformedGroundY(rxPos, rzPos);
      const bScale = randRange(0.65, 1.55);

      r.state = ROCK_LEVITATE;
      r.age = 0;
      r.dur = dur;
      r.levCx = x;
      r.levCz = z;
      r.levR = dist;
      r.levAng = a;
      r.levAngVel = randRange(0.65, 1.55) * (i % 2 === 0 ? 1 : -1);
      r.levBaseY = baseY;
      r.levTargetH = randRange(1.45, 4.65);
      r.levDur = dur;
      r.levPhase = randRange(0, TAU);

      r.x = rxPos;
      r.y = baseY - 0.10;
      r.z = rzPos;
      r.vx = 0; r.vy = 0; r.vz = 0;
      r.rx = randRange(0, TAU);
      r.ry = randRange(0, TAU);
      r.rz = randRange(0, TAU);
      r.wx = randRange(-2.6, 2.6);
      r.wy = randRange(-2.2, 2.2);
      r.wz = randRange(-2.6, 2.6);
      r.sx = bScale * randRange(0.82, 1.28);
      r.sy = bScale * randRange(0.75, 1.20);
      r.sz = bScale * randRange(0.82, 1.26);
      r.radiusY = (variant === 1 ? 0.16 : 0.23) * r.sy;
      r.restitution = randRange(0.28, 0.44);
      r.bounces = 0;
      r.settled = false;

      const shade = randRange(0.85, 1.14);
      r.topR = clamp(_cTop.r * shade, 0.02, 1.0);
      r.topG = clamp(_cTop.g * shade, 0.02, 1.0);
      r.topB = clamp(_cTop.b * shade, 0.02, 1.0);
      r.subR = clamp(_cSub.r * shade, 0.02, 1.0);
      r.subG = clamp(_cSub.g * shade, 0.02, 1.0);
      r.subB = clamp(_cSub.b * shade, 0.02, 1.0);
      r.dustR = _cDust.r; r.dustG = _cDust.g; r.dustB = _cDust.b;
      r.eR = _cEnergy.r; r.eG = _cEnergy.g; r.eB = _cEnergy.b;
      r.ePeak = 1.15;

      // Subtle rising earthen dust wisp where each rock tears loose from the ground!
      if (i % 2 === 0) {
        spawnDust(
          rxPos, baseY + 0.22, rzPos,
          Math.sin(a) * 0.6, randRange(1.1, 2.1), Math.cos(a) * 0.6,
          0.55, 1.65, randRange(0.95, 1.45),
          _cDust.r, _cDust.g, _cDust.b, 0.42
        );
      }
    }
  }

  /* ============================================================================
   * 6. ZERO-GC PER-FRAME PHYSICS & RENDER BUFFER UPDATE
   * ============================================================================ */

  function writeEarthInstance(pool, idx, x, y, z, rx, ry, rz, sx, sy, sz, tR, tG, tB, sR, sG, sB, eR, eG, eB, eA) {
    _pos.set(x, y, z);
    _euler.set(rx, ry, rz, 'YXZ');
    _quat.setFromEuler(_euler);
    _scale.set(sx, sy, sz);
    _mat4.compose(_pos, _quat, _scale);
    pool.im.setMatrixAt(idx, _mat4);

    const o3 = idx * 3;
    const topArr = pool.attrs.aTopCol.array;
    const subArr = pool.attrs.aSubCol.array;
    topArr[o3] = tR; topArr[o3 + 1] = tG; topArr[o3 + 2] = tB;
    subArr[o3] = sR; subArr[o3 + 1] = sG; subArr[o3 + 2] = sB;

    const o4 = idx * 4;
    const glowArr = pool.attrs.aEdgeGlow.array;
    glowArr[o4] = eR; glowArr[o4 + 1] = eG; glowArr[o4 + 2] = eB; glowArr[o4 + 3] = eA;
  }

  function stepSimulation(dt) {
    simTime += dt;

    // 0. Update real walkable terrain crater holes (solid hold 14..18s -> gentle 3s heal synced via onTerrainDeform!)
    if (activeHoleCount > 0) {
      let holesChanged = false;
      for (let i = 0; i < MAX_HOLES; i++) {
        const h = craterHoles[i];
        if (!h.active) continue;
        h.age += dt;
        if (h.age <= h.holdDur) {
          h.strength = 1.0;
          continue;
        }
        const healU = clamp((h.age - h.holdDur) / Math.max(0.1, h.healDur), 0, 1);
        const nextStr = 1.0 - smoothstep(0.0, 1.0, healU);
        if (healU >= 1.0 || nextStr <= 0.001) {
          h.strength = 0;
          h.active = false;
          h.lastNotifiedStrength = 0;
          holesChanged = true;
          recountActiveHoles();
          notifyTerrainDeform(h.x, h.z, h.radius * 1.3);
        } else {
          h.strength = nextStr;
          h.healAccum += dt;
          if (h.healAccum >= 0.055 || Math.abs(h.strength - h.lastNotifiedStrength) >= 0.045) {
            h.healAccum = 0;
            h.lastNotifiedStrength = h.strength;
            notifyTerrainDeform(h.x, h.z, h.radius * 1.3);
            // Keep linked & nearby overlapping 3D concave rock-pit liners rising in lockstep with healing ground!
            for (let ci = 0; ci < MAX_CRATERS; ci++) {
              const cr = craters[ci];
              if (!cr.active || !cr.hasHole) continue;
              const overlapD = Math.hypot(cr.x - h.x, cr.z - h.z);
              if (cr.holeId === h.id || overlapD < Math.max(cr.discRx, cr.discRz) + h.boundR) {
                const targetHole = cr.holeId === h.id ? h : findHoleById(cr.holeId);
                conformCraterToTerrain(cr, cr.x, cr.y, cr.z, cr.discRx, cr.discRz, cr.dirYaw, targetHole);
              }
            }
          }
        }
      }
      if (holesChanged) recountActiveHoles();
    }

    // 1. Update pooled sculpted rock-pit liner / crater shaders
    for (let i = 0; i < MAX_CRATERS; i++) {
      const cr = craters[i];
      if (!cr.active) continue;
      cr.age += dt;
      if (cr.hasHole && cr.holeId > 0) {
        const linkedHole = findHoleById(cr.holeId);
        if (!linkedHole || cr.age >= cr.dur) {
          cr.active = false;
          cr.mesh.visible = false;
          continue;
        }
        cr.mat.uniforms.uHoleFade.value = linkedHole.strength;
      } else {
        if (cr.age >= cr.dur) {
          cr.active = false;
          cr.mesh.visible = false;
          continue;
        }
        cr.mat.uniforms.uHoleFade.value = 1.0 - smoothstep(0.76, 1.0, clamp(cr.age / cr.dur, 0, 1));
      }
      cr.mat.uniforms.uAge.value = cr.age;
      cr.mat.uniforms.uProg.value = clamp(cr.age / Math.max(0.1, cr.dur), 0, 1);
      cr.mesh.visible = true;
    }

    // 2. Update 3D heaved ground slabs (shockwave delay -> violent kick -> slam settle -> linger -> sink underground)
    for (let i = 0; i < MAX_SLABS; i++) {
      const sl = slabs[i];
      if (!sl.active) continue;
      sl.age += dt;
      if (sl.age >= sl.dur + sl.delay) {
        sl.active = false;
      }
    }

    // 3. Update multi-bounce boulders + gravitational levitating rocks
    for (let i = 0; i < MAX_ROCKS; i++) {
      const r = rocks[i];
      if (r.state === ROCK_IDLE) continue;
      r.age += dt;

      if (r.state === ROCK_LEVITATE) {
        if (r.age >= r.levDur) {
          // Auto-release outward if detonation didn't already trigger it
          const dx = r.x - r.levCx;
          const dz = r.z - r.levCz;
          const dist = Math.hypot(dx, dz) || 0.01;
          const spd = randRange(8.5, 14.5);
          r.state = ROCK_FLYING;
          r.age = 0;
          r.dur = randRange(3.8, 5.2);
          r.vx = (dx / dist) * spd;
          r.vy = randRange(3.5, 7.5);
          r.vz = (dz / dist) * spd;
          r.wx = randRange(-9, 9);
          r.wy = randRange(-9, 9);
          r.wz = randRange(-9, 9);
          r.bounces = 0;
          r.settled = false;
          continue;
        }
        const u = clamp(r.age / Math.max(0.05, r.levDur), 0, 1);
        const rise = 1.0 - (1.0 - u) * (1.0 - u) * (1.0 - u); // smooth cubic tear-up ease-out
        r.levAng += r.levAngVel * dt * (0.4 + 0.9 * u);
        // Slight inward gravitational pull near detonation peak
        const curR = r.levR * (1.0 - 0.14 * u * u);
        const tremor = 0.048 * (0.35 + 0.65 * u);
        r.x = r.levCx + Math.sin(r.levAng) * curR + Math.sin(simTime * 29.0 + r.levPhase) * tremor;
        r.z = r.levCz + Math.cos(r.levAng) * curR + Math.cos(simTime * 26.0 - r.levPhase) * tremor;
        r.y = r.levBaseY - 0.10 + rise * r.levTargetH + Math.sin(simTime * 22.0 + r.levPhase * 1.7) * tremor;
        r.rx += r.wx * dt;
        r.ry += r.wy * dt;
        r.rz += r.wz * dt;
        continue;
      }

      // ROCK_FLYING: real gravity (-25 m/s^2) + real groundY(rx, rz) multi-bounce + impact dust puffs!
      if (r.age >= r.dur) {
        r.state = ROCK_IDLE;
        continue;
      }

      if (!r.settled) {
        r.vy += GRAVITY * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;
        r.rx += r.wx * dt;
        r.ry += r.wy * dt;
        r.rz += r.wz * dt;

        const floorY = deformedGroundY(r.x, r.z) + r.radiusY;
        if (r.y <= floorY) {
          r.y = floorY;
          if (r.vy < -1.25 && r.bounces < 3) {
            // Spawn realistic impact dust puff right where heavy boulder slams into earth!
            if (r.vy < -3.5 && r.bounces < 2) {
              const pScale = clamp(Math.abs(r.vy) * 0.085 * r.sx, 0.42, 1.25);
              spawnDust(
                r.x, floorY + 0.12, r.z,
                r.vx * 0.18 + randRange(-0.8, 0.8),
                randRange(0.75, 1.55),
                r.vz * 0.18 + randRange(-0.8, 0.8),
                pScale * 0.72, pScale * 2.35, randRange(0.85, 1.35),
                r.dustR, r.dustG, r.dustB, 0.48
              );
            }
            r.vy = -r.vy * r.restitution;
            r.vx *= 0.62;
            r.vz *= 0.62;
            r.wx *= 0.56;
            r.wy *= 0.56;
            r.wz *= 0.56;
            r.bounces++;
          } else {
            r.vy = 0;
            r.settled = true;
          }
        }
      } else {
        // Settled boulder rolls gently to a full natural stop on ground
        const drag = Math.exp(-8.5 * dt);
        r.vx *= drag;
        r.vz *= drag;
        r.wx *= drag;
        r.wy *= drag;
        r.wz *= drag;
        if (Math.abs(r.vx) > 0.02 || Math.abs(r.vz) > 0.02) {
          r.x += r.vx * dt;
          r.z += r.vz * dt;
          r.y = deformedGroundY(r.x, r.z) + r.radiusY;
          r.rx += r.wx * dt;
          r.ry += r.wy * dt;
          r.rz += r.wz * dt;
        }
      }
    }

    // 4. Update high-speed gravel spray (`pebblePool`)
    for (let i = 0; i < MAX_PEBBLES; i++) {
      const p = pebbles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.dur) {
        p.active = false;
        continue;
      }
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.wx * dt;
      p.ry += p.wy * dt;
      p.rz += p.wz * dt;

      const floorY = deformedGroundY(p.x, p.z) + p.radiusY;
      if (p.y <= floorY) {
        p.y = floorY;
        if (p.vy < -1.4 && p.bounces < 2) {
          p.vy = -p.vy * p.restitution;
          p.vx *= 0.55;
          p.vz *= 0.55;
          p.wx *= 0.5;
          p.wy *= 0.5;
          p.wz *= 0.5;
          p.bounces++;
        } else {
          p.vy = 0;
          const d = Math.exp(-10.0 * dt);
          p.vx *= d; p.vz *= d;
          p.wx *= d; p.wy *= d; p.wz *= d;
        }
      }
    }

    // 5. Update billowing earth dust clouds (`dustInst`)
    const dustDrag = Math.exp(-2.35 * dt);
    for (let i = 0; i < MAX_DUST; i++) {
      const d = dusts[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.dur) {
        d.active = false;
        continue;
      }
      d.vx *= dustDrag;
      d.vz *= dustDrag;
      d.vy = lerp(d.vy, 0.65, 1.0 - Math.exp(-1.8 * dt)); // warm gentle buoyant rise
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.spin += d.spinVel * dt;
    }

    // 6. Update rising crack embers (`emberInst`)
    for (let i = 0; i < MAX_EMBERS; i++) {
      const em = embers[i];
      if (!em.active) continue;
      em.age += dt;
      if (em.age >= em.dur) {
        em.active = false;
        continue;
      }
      em.x += (em.vx + Math.sin(simTime * 5.2 + em.phase) * 0.45) * dt;
      em.y += em.vy * dt;
      em.z += (em.vz + Math.cos(simTime * 4.7 - em.phase) * 0.45) * dt;
      em.vy *= Math.exp(-0.55 * dt);
    }
  }

  function flushInstancesToGPU() {
    const canShadow = getQuality() >= 2;

    // A. Slabs (slabPoolA + slabPoolB)
    let cntSA = 0;
    let cntSB = 0;
    for (let i = 0; i < MAX_SLABS; i++) {
      const sl = slabs[i];
      if (!sl.active) continue;
      const tLocal = sl.age - sl.delay;
      if (tLocal < 0) continue; // Waiting for outward shockwave arrival!

      const u = clamp(tLocal / Math.max(0.1, sl.dur), 0, 1);

      // Phase 1 (0..0.14s): Violent upward burst + overshoot tilt
      // Phase 2 (0.14..0.34s): Heavy damped thud settling firmly into jagged resting crater geometry
      // Phase 3 (0.34s..82%): Solid lingering 3D fractured wall
      // Phase 4 (82%..100%): Smooth sink back underground cleanly!
      let yOff = 0;
      let tilt = sl.targetTilt;
      let scMul = 1.0;

      if (tLocal < 0.14) {
        const k = tLocal / 0.14;
        const burstUp = Math.sin(k * Math.PI * 0.5);
        yOff = burstUp * sl.heaveKick;
        tilt = sl.targetTilt * (burstUp * 1.14);
        scMul = smoothstep(0.0, 0.25, k);
      } else if (tLocal < 0.36) {
        const k = (tLocal - 0.14) / 0.22;
        const settle = 1.0 - smoothstep(0.0, 1.0, k);
        const microThud = Math.sin(k * Math.PI) * 0.08 * sl.heaveKick;
        yOff = settle * sl.heaveKick + microThud;
        tilt = sl.targetTilt * (1.0 + 0.14 * settle);
      }

      // Sink smoothly back underground during final 18% of lifetime
      if (u > 0.82) {
        const sinkT = smoothstep(0.82, 1.0, u);
        yOff -= sinkT * (0.95 * sl.sy + 0.45);
        tilt *= (1.0 - sinkT * 0.48);
        scMul *= (1.0 - sinkT * 0.35);
      }

      // Subtle residual energy glint strictly in dark keel crevices (<= 0.16, cools quickly -> pure PBR stone!)
      const glowA = Math.min(0.16, sl.ePeak * 0.14) * Math.exp(-tLocal * 1.85) * (1.0 - smoothstep(0.32, 0.62, u));
      // Slight ground embed so outer hinge stays solidly rooted in earth
      const posY = sl.y + yOff - 0.04 * sl.sy;

      const pool = sl.variant === 0 ? slabPoolA : slabPoolB;
      const idx = sl.variant === 0 ? cntSA++ : cntSB++;
      if (idx < pool.maxCount) {
        writeEarthInstance(
          pool, idx,
          sl.x, posY, sl.z,
          tilt, sl.yaw, sl.roll,
          sl.sx * scMul, sl.sy * scMul, sl.sz * scMul,
          sl.topR, sl.topG, sl.topB,
          sl.subR, sl.subG, sl.subB,
          sl.eR, sl.eG, sl.eB, glowA
        );
      }
    }

    slabPoolA.im.count = cntSA;
    slabPoolA.im.visible = cntSA > 0;
    slabPoolA.im.castShadow = canShadow && cntSA > 0;
    if (cntSA > 0) {
      slabPoolA.im.instanceMatrix.needsUpdate = true;
      slabPoolA.attrs.aTopCol.needsUpdate = true;
      slabPoolA.attrs.aSubCol.needsUpdate = true;
      slabPoolA.attrs.aEdgeGlow.needsUpdate = true;
    }

    slabPoolB.im.count = cntSB;
    slabPoolB.im.visible = cntSB > 0;
    slabPoolB.im.castShadow = canShadow && cntSB > 0;
    if (cntSB > 0) {
      slabPoolB.im.instanceMatrix.needsUpdate = true;
      slabPoolB.attrs.aTopCol.needsUpdate = true;
      slabPoolB.attrs.aSubCol.needsUpdate = true;
      slabPoolB.attrs.aEdgeGlow.needsUpdate = true;
    }

    // B. Multi-Bounce & Levitating Boulders (rockPoolA + rockPoolB)
    let cntRA = 0;
    let cntRB = 0;
    for (let i = 0; i < MAX_ROCKS; i++) {
      const r = rocks[i];
      if (r.state === ROCK_IDLE) continue;

      let scMul = 1.0;
      let glowA = 0.0;
      if (r.state === ROCK_LEVITATE) {
        const u = clamp(r.age / Math.max(0.05, r.levDur), 0, 1);
        scMul = smoothstep(0.0, 0.16, u);
        glowA = Math.min(0.20, r.ePeak * 0.17) * (0.45 + 0.55 * u);
      } else {
        const rem = r.dur - r.age;
        if (rem < 0.65) scMul = clamp(rem / 0.65, 0, 1);
        glowA = Math.min(0.06, r.ePeak * 0.055) * Math.exp(-r.age * 2.4);
      }

      if (scMul <= 0.005) continue;
      const pool = r.variant === 0 ? rockPoolA : rockPoolB;
      const idx = r.variant === 0 ? cntRA++ : cntRB++;
      if (idx < pool.maxCount) {
        writeEarthInstance(
          pool, idx,
          r.x, r.y, r.z,
          r.rx, r.ry, r.rz,
          r.sx * scMul, r.sy * scMul, r.sz * scMul,
          r.topR, r.topG, r.topB,
          r.subR, r.subG, r.subB,
          r.eR, r.eG, r.eB, glowA
        );
      }
    }

    rockPoolA.im.count = cntRA;
    rockPoolA.im.visible = cntRA > 0;
    if (cntRA > 0) {
      rockPoolA.im.instanceMatrix.needsUpdate = true;
      rockPoolA.attrs.aTopCol.needsUpdate = true;
      rockPoolA.attrs.aSubCol.needsUpdate = true;
      rockPoolA.attrs.aEdgeGlow.needsUpdate = true;
    }

    rockPoolB.im.count = cntRB;
    rockPoolB.im.visible = cntRB > 0;
    if (cntRB > 0) {
      rockPoolB.im.instanceMatrix.needsUpdate = true;
      rockPoolB.attrs.aTopCol.needsUpdate = true;
      rockPoolB.attrs.aSubCol.needsUpdate = true;
      rockPoolB.attrs.aEdgeGlow.needsUpdate = true;
    }

    // C. High-Speed Gravel Spray (pebblePool)
    let cntP = 0;
    for (let i = 0; i < MAX_PEBBLES; i++) {
      const p = pebbles[i];
      if (!p.active) continue;
      const rem = p.dur - p.age;
      const scMul = rem < 0.35 ? clamp(rem / 0.35, 0, 1) : 1.0;
      if (scMul <= 0.01) continue;
      const s = p.scale * scMul;
      writeEarthInstance(
        pebblePool, cntP++,
        p.x, p.y, p.z,
        p.rx, p.ry, p.rz,
        s, s * 0.85, s,
        p.topR, p.topG, p.topB,
        p.subR, p.subG, p.subB,
        0, 0, 0, 0
      );
    }
    pebblePool.im.count = cntP;
    pebblePool.im.visible = cntP > 0;
    if (cntP > 0) {
      pebblePool.im.instanceMatrix.needsUpdate = true;
      pebblePool.attrs.aTopCol.needsUpdate = true;
      pebblePool.attrs.aSubCol.needsUpdate = true;
      pebblePool.attrs.aEdgeGlow.needsUpdate = true;
    }

    // D. Billowing Earth Dust Clouds (dustInst, NormalBlending)
    let cntD = 0;
    const dArr = dustInst.instanceMatrix.array;
    for (let i = 0; i < MAX_DUST; i++) {
      const d = dusts[i];
      if (!d.active) continue;
      const u = clamp(d.age / Math.max(0.1, d.dur), 0, 1);
      // Fast dramatic expansion on impact -> lazy billowing curl
      const expand = 1.0 - (1.0 - u) * (1.0 - u);
      const sz = lerp(d.s0, d.s1, expand);
      const fadeIn = smoothstep(0.0, 0.12, u);
      const fadeOut = 1.0 - smoothstep(0.28, 1.0, u);
      const alpha = d.alphaPeak * fadeIn * fadeOut * fadeOut;
      if (alpha <= 0.008) continue;

      const idx = cntD++;
      const o16 = idx * 16;
      dArr[o16] = sz;  dArr[o16 + 1] = 0;  dArr[o16 + 2] = 0;  dArr[o16 + 3] = 0;
      dArr[o16 + 4] = 0;  dArr[o16 + 5] = sz; dArr[o16 + 6] = 0;  dArr[o16 + 7] = 0;
      dArr[o16 + 8] = 0;  dArr[o16 + 9] = 0;  dArr[o16 + 10] = 1; dArr[o16 + 11] = 0;
      dArr[o16 + 12] = d.x; dArr[o16 + 13] = d.y; dArr[o16 + 14] = d.z; dArr[o16 + 15] = 1;

      const o4 = idx * 4;
      dustColAlphaArr[o4] = d.r;
      dustColAlphaArr[o4 + 1] = d.g;
      dustColAlphaArr[o4 + 2] = d.b;
      dustColAlphaArr[o4 + 3] = alpha;
      dustSpinArr[idx] = d.spin;
    }
    dustInst.count = cntD;
    dustInst.visible = cntD > 0;
    if (cntD > 0) {
      dustInst.instanceMatrix.needsUpdate = true;
      dustColAlphaAttr.needsUpdate = true;
      dustSpinAttr.needsUpdate = true;
    }

    // E. Rising Crack Embers (emberInst)
    let cntE = 0;
    const eArr = emberInst.instanceMatrix.array;
    for (let i = 0; i < MAX_EMBERS; i++) {
      const em = embers[i];
      if (!em.active) continue;
      const u = clamp(em.age / Math.max(0.1, em.dur), 0, 1);
      const fade = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.55, 1.0, u));
      const flicker = 0.65 + 0.35 * Math.sin(simTime * 16.0 + em.phase);
      const alpha = fade * flicker * 0.92;
      if (alpha <= 0.01) continue;

      const idx = cntE++;
      const scX = em.scale * (1.0 - u * 0.45);
      const scY = scX * 1.65;
      const o16 = idx * 16;
      eArr[o16] = scX; eArr[o16 + 1] = 0;   eArr[o16 + 2] = 0; eArr[o16 + 3] = 0;
      eArr[o16 + 4] = 0;   eArr[o16 + 5] = scY; eArr[o16 + 6] = 0; eArr[o16 + 7] = 0;
      eArr[o16 + 8] = 0;   eArr[o16 + 9] = 0;   eArr[o16 + 10] = 1; eArr[o16 + 11] = 0;
      eArr[o16 + 12] = em.x; eArr[o16 + 13] = em.y; eArr[o16 + 14] = em.z; eArr[o16 + 15] = 1;

      const o4 = idx * 4;
      emberColAlphaArr[o4] = em.r;
      emberColAlphaArr[o4 + 1] = em.g;
      emberColAlphaArr[o4 + 2] = em.b;
      emberColAlphaArr[o4 + 3] = alpha;
    }
    emberInst.count = cntE;
    emberInst.visible = cntE > 0;
    if (cntE > 0) {
      emberInst.instanceMatrix.needsUpdate = true;
      emberColAlphaAttr.needsUpdate = true;
    }
  }

  function update(rawDt, _t) {
    if (!Number.isFinite(rawDt) || rawDt <= 0) return;

    // Early out with guaranteed 0 draw calls when completely idle!
    let anyActive = activeHoleCount > 0;
    if (!anyActive) for (let i = 0; i < MAX_CRATERS; i++) if (craters[i].active) { anyActive = true; break; }
    if (!anyActive) for (let i = 0; i < MAX_SLABS; i++) if (slabs[i].active) { anyActive = true; break; }
    if (!anyActive) for (let i = 0; i < MAX_ROCKS; i++) if (rocks[i].state !== ROCK_IDLE) { anyActive = true; break; }
    if (!anyActive) for (let i = 0; i < MAX_PEBBLES; i++) if (pebbles[i].active) { anyActive = true; break; }
    if (!anyActive) for (let i = 0; i < MAX_DUST; i++) if (dusts[i].active) { anyActive = true; break; }
    if (!anyActive) for (let i = 0; i < MAX_EMBERS; i++) if (embers[i].active) { anyActive = true; break; }

    if (!anyActive) {
      // Ensure every mesh stays strictly hidden when idle
      for (let i = 0; i < MAX_CRATERS; i++) craters[i].mesh.visible = false;
      slabPoolA.im.visible = false;
      slabPoolB.im.visible = false;
      rockPoolA.im.visible = false;
      rockPoolB.im.visible = false;
      pebblePool.im.visible = false;
      dustInst.visible = false;
      emberInst.visible = false;
      return;
    }

    // Substep coarse frame deltas so rock bounce physics never tunnel through groundY!
    const totalDt = Math.min(rawDt, 0.5);
    const steps = totalDt > 0.035 ? Math.ceil(totalDt / 0.033) : 1;
    const subDt = totalDt / steps;
    for (let s = 0; s < steps; s++) {
      stepSimulation(subDt);
    }

    flushInstancesToGPU();
  }

  function getActiveStats() {
    let activeCraters = 0;
    let visibleMeshes = 0;
    for (let i = 0; i < MAX_CRATERS; i++) {
      if (craters[i].active) activeCraters++;
      if (craters[i].mesh.visible) visibleMeshes++;
    }
    let activeSlabs = 0;
    for (let i = 0; i < MAX_SLABS; i++) if (slabs[i].active) activeSlabs++;
    let activeRocks = 0;
    let activeLevitating = 0;
    for (let i = 0; i < MAX_ROCKS; i++) {
      if (rocks[i].state === ROCK_FLYING) activeRocks++;
      else if (rocks[i].state === ROCK_LEVITATE) activeLevitating++;
    }
    let activePebbles = 0;
    for (let i = 0; i < MAX_PEBBLES; i++) if (pebbles[i].active) activePebbles++;
    let activeDust = 0;
    for (let i = 0; i < MAX_DUST; i++) if (dusts[i].active) activeDust++;
    let activeEmbers = 0;
    for (let i = 0; i < MAX_EMBERS; i++) if (embers[i].active) activeEmbers++;

    if (slabPoolA.im.visible) visibleMeshes++;
    if (slabPoolB.im.visible) visibleMeshes++;
    if (rockPoolA.im.visible) visibleMeshes++;
    if (rockPoolB.im.visible) visibleMeshes++;
    if (pebblePool.im.visible) visibleMeshes++;
    if (dustInst.visible) visibleMeshes++;
    if (emberInst.visible) visibleMeshes++;

    return {
      activeHoles: activeHoleCount,
      activeCraters,
      activeSlabs,
      activeRocks,
      activeLevitating,
      activePebbles,
      activeDust,
      activeEmbers,
      visibleMeshes,
      drawCalls: visibleMeshes
    };
  }

  function dispose() {
    // Cleanly restore terrain chunks for any active carved holes before releasing GPU resources
    for (let i = 0; i < MAX_HOLES; i++) {
      const h = craterHoles[i];
      if (h.active) {
        const hx = h.x, hz = h.z, hr = h.radius * 1.3;
        h.active = false;
        h.strength = 0;
        recountActiveHoles();
        notifyTerrainDeform(hx, hz, hr);
      }
    }
    for (let i = 0; i < MAX_CRATERS; i++) {
      craters[i].active = false;
      craters[i].holeId = 0;
      craters[i].hasHole = false;
      craters[i].mesh.visible = false;
    }
    for (let i = 0; i < MAX_SLABS; i++) slabs[i].active = false;
    for (let i = 0; i < MAX_ROCKS; i++) rocks[i].state = ROCK_IDLE;
    for (let i = 0; i < MAX_PEBBLES; i++) pebbles[i].active = false;
    for (let i = 0; i < MAX_DUST; i++) dusts[i].active = false;
    for (let i = 0; i < MAX_EMBERS; i++) embers[i].active = false;

    if (root.parent) root.parent.remove(root);
    for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
    for (let i = 0; i < disposableTex.length; i++) disposableTex[i].dispose();
  }

  // Keep reference to camera optional (billboarding is handled GPU-side via viewMatrix)
  void camera;
  void _cTmp;

  return {
    shatter,
    triggerSlabQuake,
    triggerSlashGouge,
    triggerLevitationRocks,
    getCraterOffset,
    getCraterScore,
    update,
    dispose,
    getActiveStats
  };
}
