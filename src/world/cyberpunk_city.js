// Cyberpunk city block (models/cyberpunk_city.glb) inside the Aether Metropolis, scaled up ~6x.
// Collision: a 0.5 m walk grid baked once from the model's triangles. Street-level floors are
// walkable; any geometry at body height (walls, kerbs, posts) blocks; building footprints block.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { METROPOLIS } from './world_map.js';

const PLAYER_H = 1.74;                    // Kaito's VRM height (m)
const MODEL_STOREY = 1.0;                 // measured facade storey pitch (model units)
const STOREYS_PER_PLAYER = 1.9;           // 1x: one storey ≈ 3.3 m for a 1.74 m player
const SIZE_MUL = 6;                       // maximum that fits the free metro block
const MODEL_FOOTPRINT = [29.84, 15.74];   // measured model X/Z extents (model units)
const UNIT = (PLAYER_H * STOREYS_PER_PLAYER / MODEL_STOREY) * SIZE_MUL; // ≈ 19.8 m per model unit

// North-west outer ring of the metropolis: clear of the plaza, park, trafficked boulevards,
// the village keep-out and boss arenas, and fully inside the 996 m paving.
export const CYBERPUNK_CITY = {
  x: METROPOLIS.x - 460,
  z: METROPOLIS.z - 460,
  keepR: Math.ceil(Math.hypot(MODEL_FOOTPRINT[0], MODEL_FOOTPRINT[1]) * UNIT / 2) + 10,
  url: './models/cyberpunk_city.glb',
};

const DRACO_PATH = './src/vendor/three/examples/jsm/libs/draco/gltf/';
const LOAD_DIST = 420;  // Only fetch 69.56 MB GLB when player approaches Cyberpunk district border (keepR=345m) or teleports
const CELL = 0.5;      // walk-grid cell (m)
const STEP = 0.5;      // floors within ±STEP of the street are walkable
const BODY_HI = 1.8;   // geometry between STEP and BODY_HI above the street blocks
const LIFT = 0.1;      // model road sits 10 cm above the plateau
const MIN_CLEAR = 0.2; // every walkable floor ends up >= ground + 20 cm (no z-fighting with terrain)
const SHOW_DIST = 900;  // Cuts ~1.0M tris & eliminates Shadow Forest / East Metro background bleed
const HIDE_DIST = 925;  // Hysteresis band prevents boundary flicker when walking near 900m
const FADE_START = 760; // Smooth atmospheric fog-blend dissolve before cutoff

const tick = () => new Promise((r) => setTimeout(r, 0));

// Calls fn(ax,ay,az,bx,by,bz,cx,cy,cz) for every world-space triangle, yielding to the browser
// every ~60k triangles so the one-time bake never freezes a frame for long.
async function forTriangles(meshes, fn) {
  let budget = 0;
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position;
    const idx = mesh.geometry.index;
    const e = mesh.matrixWorld.elements;
    const w = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      w[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      w[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      w[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const a = (idx ? idx.getX(t) : t) * 3, b = (idx ? idx.getX(t + 1) : t + 1) * 3, c = (idx ? idx.getX(t + 2) : t + 2) * 3;
      fn(w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[c], w[c + 1], w[c + 2]);
      if (++budget >= 60000) { budget = 0; await tick(); }
    }
  }
}

// Samples a triangle on a lattice spaced <= h, anchored at an endpoint of its shortest edge so
// long thin slivers (clipped walls) cost O(length/h · width/h) instead of O((length/h)^2).
function sampleTri(p, q, r, h, fn) {
  const d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
  const pq = d(p, q), qr = d(q, r), rp = d(r, p);
  let o = p, s = q, l = r;
  if (qr <= pq && qr <= rp) { o = q; s = r; l = p; } else if (rp <= pq && rp <= qr) { o = r; s = p; l = q; }
  const nu = Math.max(1, Math.ceil(d(o, s) / h)), nv = Math.max(1, Math.ceil(d(o, l) / h));
  for (let u = 0; u <= nu; u++) {
    const a = u / nu;
    for (let v = 0; v <= nv; v++) {
      const b = v / nv;
      if (a + b > 1 + 1e-9) break;
      fn(o[0] + (s[0] - o[0]) * a + (l[0] - o[0]) * b, o[1] + (s[1] - o[1]) * a + (l[1] - o[1]) * b, o[2] + (s[2] - o[2]) * a + (l[2] - o[2]) * b);
    }
  }
}

// Clips a triangle to the horizontal slab lo <= y <= hi (Sutherland–Hodgman), fan-triangulates
// the result and samples it. Geometry far above the street (the 400 m skyline) is skipped cheaply.
function sampleInSlab(tri, lo, hi, h, fn) {
  let poly = tri;
  for (let side = 0; side < 2; side++) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ia = side === 0 ? a[1] >= lo : a[1] <= hi;
      const ib = side === 0 ? b[1] >= lo : b[1] <= hi;
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = ((side === 0 ? lo : hi) - a[1]) / (b[1] - a[1]);
        out.push([a[0] + (b[0] - a[0]) * t, side === 0 ? lo : hi, a[2] + (b[2] - a[2]) * t]);
      }
    }
    poly = out;
    if (poly.length < 3) return;
  }
  for (let i = 1; i + 1 < poly.length; i++) sampleTri(poly[0], poly[i], poly[i + 1], h, fn);
}

/**
 * Loads the block, scales it, sits its street flush on the metro paving and bakes a walk grid.
 * Returns at once; collide/floorAt are no-ops until `ready` resolves.
 * ctx: { scene, renderer, groundY }
 */
export function loadCyberpunkCity(ctx) {
  const cfg = CYBERPUNK_CITY;
  const root = new THREE.Group();
  root.name = 'cyberpunk_city';
  root.visible = false;
  if (ctx.scene) ctx.scene.add(root);
  let grid = null;
  let envTex = null;
  let disposed = false;
  let bakedSpawn = null;
  let loadState = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
  let loadPromise = null;
  let lastFailAt = 0;
  let resolveReady, rejectReady;
  let readySettled = false;
  const ready = new Promise((res, rej) => { resolveReady = res; rejectReady = rej; });
  const DEFAULT_SPAWN = Object.freeze({ x: cfg.x, z: cfg.z });
  const uCyberFade = { value: 0 };

  async function loadWithRetry(url, retries = 2) {
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (disposed) throw new Error('cyberpunk_city disposed');
      const draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
      const LoaderCtor = ctx.GLTFLoader || GLTFLoader;
      const loader = new LoaderCtor().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
      try {
        return await loader.loadAsync(url);
      } catch (err) {
        lastErr = err;
        const msg = String(err && err.message || err || '');
        if (/404|not found/i.test(msg) || attempt >= retries) throw err;
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
      } finally {
        draco.dispose();
      }
    }
    throw lastErr;
  }

  function ensureLoaded(opts = {}) {
    if (disposed) return Promise.resolve(null);
    if (loadState === 'ready' || loadState === 'loading') return loadPromise;
    // Brief cooldown after failure unless explicitly forced (e.g. teleport)
    if (loadState === 'failed' && !opts.force && (Date.now() - lastFailAt) < 12000) {
      return Promise.resolve(null);
    }
    loadState = 'loading';
    if (typeof ctx.onLoadStart === 'function') {
      try { ctx.onLoadStart(); } catch {}
    }
    loadPromise = (async () => {
      try {
        const gltf = await loadWithRetry(cfg.url, 2);
        if (disposed) return null;
        const model = gltf.scene;
        const meshes = [];
        model.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });

        // 1. Scale relative to the player (1 storey ≈ 1.9 player heights at 1x, times SIZE_MUL).
        model.scale.setScalar(UNIT);
        model.updateMatrixWorld(true);

        // 2. Box3: centre the footprint on the target and rest the bounding-box base on the ground.
        const gy = ctx.groundY ? ctx.groundY(cfg.x, cfg.z) : 0;
        const box = new THREE.Box3().setFromObject(model);
        const centre = box.getCenter(new THREE.Vector3());
        model.position.set(cfg.x - centre.x, gy - box.min.y, cfg.z - centre.z);
        model.updateMatrixWorld(true);

        // 3. The interior mesh dips below the road, so Box3.min is not the street. Take the street as
        //    the up-facing height with the most surface area near the base and make that flush instead.
        const BIN = 0.25;
        const lowCut = gy + 0.5 * UNIT;
        const area = new Map();
        await forTriangles(meshes, (ax, ay, az, bx, by, bz, cx, cy, cz) => {
          if (ay > lowCut && by > lowCut && cy > lowCut) return;
          const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const a2 = Math.hypot(nx, ny, nz);
          if (a2 < 1e-9 || Math.abs(ny) < 0.9 * a2) return;
          const key = Math.round((ay + by + cy) / 3 / BIN);
          const e = area.get(key);
          if (e) { e[0] += a2; e[1] += a2 * (ay + by + cy) / 3; } else area.set(key, [a2, a2 * (ay + by + cy) / 3]);
        });
        if (disposed) return null;
        // area-weighted mean height inside the winning bin = exact road surface
        let roadY = gy, best = -1;
        area.forEach((e) => { if (e[0] > best) { best = e[0]; roadY = e[1] / e[0]; } });
        model.position.y += gy + LIFT - roadY;
        model.updateMatrixWorld(true);
        let street = gy + LIFT;

        // 4. Walk grid over the final footprint (only the street-level slab is rasterised).
        const fb = new THREE.Box3().setFromObject(model);
        const x0 = fb.min.x, z0 = fb.min.z;
        const nx = Math.ceil((fb.max.x - x0) / CELL) + 1;
        const nz = Math.ceil((fb.max.z - z0) / CELL) + 1;
        const floor = new Float32Array(nx * nz).fill(NaN);
        const blocked = new Uint8Array(nx * nz);
        const lo = street - STEP, hi = street + BODY_HI;
        await forTriangles(meshes, (ax, ay, az, bx, by, bz, cx, cy, cz) => {
          if ((ay > hi && by > hi && cy > hi) || (ay < lo && by < lo && cy < lo)) return;
          const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
          const ny = uz * vx - ux * vz;
          const nl = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
          const up = nl > 1e-12 && Math.abs(ny) > 0.7 * nl;
          sampleInSlab([[ax, ay, az], [bx, by, bz], [cx, cy, cz]], lo, hi, CELL * 0.5, (x, y, z) => {
            const i = Math.floor((x - x0) / CELL), k = Math.floor((z - z0) / CELL);
            if (i < 0 || k < 0 || i >= nx || k >= nz) return;
            const id = k * nx + i;
            const rel = y - street;
            if (rel > STEP) blocked[id] = 1;
            else if (up && !(floor[id] >= rel)) floor[id] = rel;
          });
        });
        if (disposed) return null;
        // Cells with no street floor are either outside the model (reachable from the footprint border
        // through other floorless cells) or under a building / raised kerb. Block the enclosed ones.
        const outside = new Uint8Array(nx * nz);
        const queue = new Int32Array(nx * nz);
        let qh = 0, qt = 0;
        const seed = (id) => {
          if (outside[id] || blocked[id] || floor[id] === floor[id]) return;
          outside[id] = 1;
          queue[qt++] = id;
        };
        for (let i = 0; i < nx; i++) { seed(i); seed((nz - 1) * nx + i); }
        for (let k = 0; k < nz; k++) { seed(k * nx); seed(k * nx + nx - 1); }
        while (qh < qt) {
          const id = queue[qh++], i = id % nx;
          if (i > 0) seed(id - 1);
          if (i < nx - 1) seed(id + 1);
          if (id >= nx) seed(id - nx);
          if (id < (nz - 1) * nx) seed(id + nx);
        }
        let walk = 0, solid = 0, sx = 0, sz = 0, sBest = Infinity, minRel = Infinity;
        for (let id = 0; id < blocked.length; id++) {
          if (floor[id] !== floor[id] && !outside[id]) blocked[id] = 1;
          if (blocked[id]) { solid++; continue; }
          if (floor[id] !== floor[id]) continue;
          walk++;
          if (floor[id] < minRel) minRel = floor[id];
          const x = x0 + ((id % nx) + 0.5) * CELL, z = z0 + (Math.floor(id / nx) + 0.5) * CELL;
          const d = Math.hypot(x - cfg.x, z - cfg.z);
          if (d < sBest) { sBest = d; sx = x; sz = z; }
        }
        // The model's road is not perfectly flat: raise everything so even the lowest walkable floor
        // clears the ground by MIN_CLEAR. Floors are stored relative to `street`, so only it moves.
        if (minRel < Infinity && street + minRel < gy + MIN_CLEAR) {
          const dy = gy + MIN_CLEAR - (street + minRel);
          model.position.y += dy;
          model.updateMatrixWorld(true);
          street += dy;
        }

        // 5. Rendering: the model's metallic PBR materials need an environment map or they go black.
        if (ctx.renderer) {
          const pm = new THREE.PMREMGenerator(ctx.renderer);
          const room = new RoomEnvironment();
          envTex = pm.fromScene(room, 0.04).texture;
          if (room.dispose) room.dispose();
          pm.dispose();
        }
        for (const o of meshes) {
          o.castShadow = false; // ~1M triangles at 400 m tall: too costly for the shadow pass
          o.receiveShadow = true;
          o.frustumCulled = true;
          if (o.geometry && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
            if (!mat) continue;
            if (envTex && 'envMap' in mat) {
              mat.envMap = envTex;
              mat.envMapIntensity = 0.7;
            }
            if (!mat.userData._cyberFadePatched) {
              mat.userData._cyberFadePatched = true;
              const prevCompile = mat.onBeforeCompile;
              mat.onBeforeCompile = (shader, renderer) => {
                if (typeof prevCompile === 'function') prevCompile.call(mat, shader, renderer);
                shader.uniforms.uCyberFade = uCyberFade;
                if (
                  shader.fragmentShader.includes('#include <common>') &&
                  shader.fragmentShader.includes('#include <fog_fragment>') &&
                  !shader.fragmentShader.includes('uniform float uCyberFade;')
                ) {
                  shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', '#include <common>\nuniform float uCyberFade;')
                    .replace(
                      '#include <fog_fragment>',
                      `#include <fog_fragment>
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, uCyberFade);
#endif`
                    );
                }
              };
              const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null;
              mat.customProgramCacheKey = () => (prevKey ? prevKey() + '|' : '') + 'cyber-dist-fade-v1';
            }
            mat.needsUpdate = true;
          }
        }

        root.add(model);
        grid = { x0, z0, nx, nz, floor, blocked, street };
        bakedSpawn = { x: sx, z: sz };
        loadState = 'ready';
        const summary = {
          size: fb.getSize(new THREE.Vector3()),
          unit: UNIT,
          street,
          spawn: bakedSpawn,
          cells: { total: nx * nz, walkable: walk, blocked: solid },
        };
        if (!readySettled) { readySettled = true; resolveReady(summary); }
        if (typeof ctx.onLoadReady === 'function') {
          try { ctx.onLoadReady(summary); } catch {}
        }
        return summary;
      } catch (err) {
        loadState = 'failed';
        lastFailAt = Date.now();
        if (typeof ctx.onLoadError === 'function') {
          try { ctx.onLoadError(err); } catch {}
        }
        console.warn('[cyberpunk_city] load failed:', err);
        return null;
      }
    })();
    return loadPromise;
  }

  // Pushes a circle (pos.x/z, rad) out of blocked cells. Same contract as collideTrees.
  // Up to 3 passes: leaving one wall cell can land in the next cell of a thick wall.
  function collide(pos, rad = 0.45) {
    for (let pass = 0; pass < 3; pass++) if (!collideOnce(pos, rad)) return;
  }

  function collideOnce(pos, rad) {
    const g = grid;
    if (!g) return false;
    const lx = pos.x - g.x0, lz = pos.z - g.z0;
    if (lx < -rad || lz < -rad || lx > g.nx * CELL + rad || lz > g.nz * CELL + rad) return false;
    const i0 = Math.max(0, Math.floor((lx - rad) / CELL)), i1 = Math.min(g.nx - 1, Math.floor((lx + rad) / CELL));
    const k0 = Math.max(0, Math.floor((lz - rad) / CELL)), k1 = Math.min(g.nz - 1, Math.floor((lz + rad) / CELL));
    let moved = false;
    for (let k = k0; k <= k1; k++) {
      for (let i = i0; i <= i1; i++) {
        if (!g.blocked[k * g.nx + i]) continue;
        const cx = pos.x - g.x0, cz = pos.z - g.z0;
        const ax = i * CELL, az = k * CELL;
        const qx = Math.max(ax, Math.min(cx, ax + CELL)), qz = Math.max(az, Math.min(cz, az + CELL));
        const ex = cx - qx, ez = cz - qz, d2 = ex * ex + ez * ez;
        if (d2 >= rad * rad) continue;
        moved = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          pos.x += (ex / d) * (rad - d);
          pos.z += (ez / d) * (rad - d);
        } else {
          const l = cx - ax, r = ax + CELL - cx, b = cz - az, f = az + CELL - cz, m = Math.min(l, r, b, f);
          if (m === l) pos.x -= l + rad;
          else if (m === r) pos.x += r + rad;
          else if (m === b) pos.z -= b + rad;
          else pos.z += f + rad;
        }
      }
    }
    return moved;
  }

  // World height of the walkable street surface at x,z, or null where there is none.
  function floorAt(x, z) {
    const g = grid;
    if (!g) return null;
    const i = Math.floor((x - g.x0) / CELL), k = Math.floor((z - g.z0) / CELL);
    if (i < 0 || k < 0 || i >= g.nx || k >= g.nz) return null;
    const id = k * g.nx + i;
    const f = g.floor[id];
    return f === f && !g.blocked[id] ? g.street + f : null;
  }

  function update(playerPos) {
    if (disposed || !playerPos) return;
    const dx = playerPos.x - cfg.x;
    const dz = playerPos.z - cfg.z;
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) return;
    const dist = Math.hypot(dx, dz);
    if (!grid) {
      if (dist < LOAD_DIST && (!ctx.canAutoLoad || ctx.canAutoLoad())) {
        ensureLoaded();
      }
      return;
    }
    const limit = root.visible ? HIDE_DIST : SHOW_DIST;
    const show = dist < limit;
    if (root.visible !== show) root.visible = show;
    if (show) {
      const t = Math.max(0, Math.min(1, (dist - FADE_START) / (SHOW_DIST - FADE_START)));
      uCyberFade.value = t * t * (3 - 2 * t);
    } else {
      uCyberFade.value = 1;
    }
  }

  function dispose() {
    disposed = true;
    if (root.parent) root.parent.remove(root);
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const key in mat) if (mat[key] && mat[key].isTexture) mat[key].dispose();
        mat.dispose();
      }
    });
    if (envTex) envTex.dispose();
    grid = null;
  }

  const api = {
    root,
    ready,
    ensureLoaded,
    isLoaded: () => !!grid,
    isLoading: () => loadState === 'loading',
    collide,
    floorAt,
    update,
    dispose,
    get spawn() {
      ensureLoaded({ force: true });
      return bakedSpawn || DEFAULT_SPAWN;
    },
  };
  if (ctx.autoLoad !== false) {
    ensureLoaded();
  }
  return api;
}

