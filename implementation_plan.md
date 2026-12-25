# Implementation Plan

[Overview]
Add a new high-density modern district — **THÀNH PHỐ AETHER (Aether Metropolis)** — to the Aether Hunters Three.js open world: a raised island plateau in the Azure Lagoon with glass skyscrapers, a street grid with live traffic, a central park, a waterfront promenade, fast travel, collision, and a cinematic "ray-traced glass" look built from PMREM sky reflections, emissive window maps, neon, light shafts and the existing bloom/ACES pipeline.

**Why a district, not a biome.** The world is generated from a fixed 6-biome weight function (`computeBiomeWeights` writes into `Float32Array(6)`, `expandedZoneAt` scans 0..5, and `ZN`, terrain colors, decoration tables and monster spawn tables all index by 0..5). Adding a 7th biome would touch every one of those and re-risk the whole world. The repo already has the correct precedent: `PORT_CITY` in `src/world/world_map.js` is a flattened plateau plus `src/world/city_port.js`, a self-contained district builder with its own culling, night lighting and disposal. The metropolis follows that exact pattern and stays inside biome 2 (Azure Lagoon), so terrain, minimap colors, spawn tables, fog and story zone checks need no re-indexing; the city is an island landmark reached by a causeway, a road and a fast-travel shrine; and all new geometry lives in one new module with one new import line in the page.

**Placement (final numbers).**
```
METROPOLIS = {
  id: 'aether_metro',
  name: 'THÀNH PHỐ AETHER',
  x: -120, z: 240,      // island centre, Azure Lagoon mid-ring (r ≈ 271 from spawn)
  r: 54,                // walled city radius (walkable core is flat to r = 48)
  y: 2.0,               // plateau height
  gate: { x: -66, z: 240 },                 // east gate facing Starlight Port
  roadFrom: [-8, 296],  // port west quay (PORT_CITY.y = 1.2)
  roadTo: [-62, 240],   // island landing beside the waypoint
  roadStartY: 1.2,
  plazaR: 16, aveHalfW: 7, blvdHalfW: 6
}
```
Distance to `PORT_CITY` centre (52, 290) is ≈ 179 m, so the cores are 63 m apart with open water between; the port plateau falloff ends at 84 m and the metropolis falloff ends at 72 m, so a real strait survives and the causeway reads as a bridge. Distance to the Leviathan moat centre (245, 185) is ≈ 369 m, so no arena interaction. The zone at the centre resolves to biome 2 (`proj12 ≈ 0.465`) — turquoise fog, coral-sand terrain edge, lagoon monster table.

**Visual target vs engine reality.** The prompt ("Unreal Engine 5, 8k, ray tracing, photorealistic") cannot be literal in a WebGL2/Three.js cel-shaded game at a 60 fps budget. The plan delivers the *read* of that image with no new render pipeline: `MeshPhysicalMaterial` glass (metalness ≈ 0.55, roughness ≈ 0.06) lit by three pre-baked `PMREMGenerator` sky environments (day, dusk, night) swapped with hysteresis — the honest stand-in for ray-traced reflections, and free per frame; procedurally generated window emissive maps plus neon signage that bloom through the existing `UnrealBloomPass`; additive light-shaft cones under key lamps and mirrored sign decals on the street for the wet-reflective look; and the existing 78–260 m distance fog softening the skyline like an atmospheric aerial shot. Deliberately excluded: SSR/GTAO/ray-tracing passes, 8K textures, and transparency-sorted glass (sorting artefacts across overlapping towers). All glass is opaque and mirrored via env map only.

**Scope.** New module (~1000–1200 lines), one exported config + helper from `world_map.js`, one new waypoint, terrain flattening + causeway, HTML wiring (build, update, collision, vegetation exclusion, atmosphere tint, monster guard), tooling lists in `play.mjs`/`test-watch.mjs`, README. No changes to biomes, bosses, story, VRM/NPC or skill systems.

[Types]
The project is plain ES modules (the `*.ts` files in `src/game/systems/` and `shooter3d/` are empty placeholders and are not built). The types below are JSDoc typedefs that live at the top of `src/world/city_metropolis.js`, matching the comment style already used by `city_port.js`.

```js
/**
 * @typedef {Object} MetropolisConfig
 * @property {string} id
 * @property {string} name
 * @property {number} x            world X of the city centre
 * @property {number} z            world Z of the city centre
 * @property {number} r            walled city radius (54)
 * @property {number} y            plateau height (2.0)
 * @property {{x:number,z:number}} gate          east gate world position
 * @property {[number,number]} roadFrom          causeway start (port quay)
 * @property {[number,number]} roadTo            causeway landing
 * @property {number} roadStartY                 deck height at the port end
 * @property {number} plazaR                     central plaza radius
 * @property {number} aveHalfW                   main avenue half width (7)
 * @property {number} blvdHalfW                  cross boulevard half width (6)
 */

/**
 * @typedef {Object} MetropolisCtx
 * @property {any} THREE                          three module namespace
 * @property {any} renderer                       WebGLRenderer (needed by PMREMGenerator)
 * @property {any} scene
 * @property {(x:number,z:number)=>number} groundY
 * @property {(color:number, extra?:object)=>any} toon
 * @property {any} OUT_THIN                       thin outline material
 * @property {MetropolisConfig} city
 * @property {number} [quality]                   settings preset 0..4 (S.preset)
 */

/**
 * @typedef {Object} MetropolisHandle
 * @property {any} root                           near-detail THREE.Group
 * @property {any} far                            silhouette Group for >240 m
 * @property {(dt:number,t:number,playerPos:{x:number,z:number}|null,night?:number)=>void} update
 * @property {()=>void} dispose
 * @property {(pos:{x:number,z:number},rad?:number)=>void} collideWalls
 * @property {(x:number,z:number)=>boolean} isInside
 * @property {{x:number,z:number}} plazaPos
 * @property {number} colliderCount
 * @property {number} trafficCount
 */

/**
 * @typedef {Object} Collider                 oriented box on the XZ plane
 * @property {number} x
 * @property {number} z
 * @property {number} hw                      half width  (local X)
 * @property {number} hd                      half depth  (local Z)
 * @property {number} cos                     cos(ry)
 * @property {number} sin                     sin(ry)
 */

/**
 * @typedef {Object} CarState
 * @property {'ring_in'|'ring_out'|'ave_e'|'ave_w'} lane
 * @property {number} s                       distance travelled along the lane
 * @property {number} speed                   m/s (5.5..9.5)
 * @property {number} colorIdx                0..4
 * @property {number} laneOffset              lateral offset in m
 */

/**
 * @typedef {Object} MetropolisMaterials
 * @property {any} glassA @property {any} glassB @property {any} glassC
 * @property {any} spandrel @property {any} mullion @property {any} concrete
 * @property {any} concreteDark @property {any} asphalt @property {any} paving
 * @property {any} lanePaint @property {any} neonCyan @property {any} neonPink
 * @property {any} neonGold @property {any} neonWhite
 * @property {any} parkGrass @property {any} parkPath @property {any} pond
 * @property {any} foliage @property {any} trunk @property {any} rail
 * @property {any} carBody @property {any} carGlass @property {any} carLight
 */
```

Module-local constants (not exported except through the config):
```js
const FULL_DIST = 240;          // near/far cull radius (matches city_port.js)
const FALL_CULL = 700;          // camera far
const WINDOW_TEX_W = 256, WINDOW_TEX_H = 512;
const FLOOR_M = 3.6;            // one window row = one storey
const BAY_M = 6.0;              // one window column
const SEED = 90210;
```

[Files]
**New files**

1. `d:\Game xin\src\world\city_metropolis.js` — the whole district: materials, PMREM environments, merged tower/pavement/park/promenade geometry, traffic, night lighting, collision, culling, disposal. Mirrors `city_port.js` conventions exactly (factory function, `ctx` object, `root`/`far`, `FULL_DIST`, quantised glow, `track()` disposables).

**Modified files**

2. `d:\Game xin\src\world\world_map.js`
   - line ~279, after `PORT_CITY`: add `export const METROPOLIS = {...}` (exact object in Overview).
   - line ~489, next to `isInsideArena`: add `export function isInsideMetropolis(wx, wz)` returning `true` within `r + 4`.
   - line ~629, after the `PORT_CITY` plateau block inside `expandedHeightAt`: add the metropolis plateau + causeway block (code in [Functions]).
   - line ~1052: change `function mergeStaticParts(` to `export function mergeStaticParts(` so the new module reuses the merge logic instead of duplicating it.
   - line ~1052 merge routine: add per-part `uvMul` support — after `const scUv = it.uvScale;` read `const uvMul = it.uvMul || null;`, and inside the loop multiply the copied `uv[uo]` / `uv[uo + 1]` by `uvMul[0]` / `uvMul[1]` when present. This is what gives each tower physically sized window rows from one tiling texture.
   - line ~365 `WAYPOINTS`: insert `wp_metro` after `wp_port` (see [Functions]).
   - line ~1900 HTML string `⚡ DỊCH CHUYỂN NHANH (6 CỔNG)` → template literal using `${WAYPOINTS.length}` so the count never desyncs again.
   - line ~2340 map render: after the Sakura Village crest block, draw the metropolis crest (rounded cyan square + three tower bars + label `AETHER`) at `worldToMapPx(METROPOLIS.x, METROPOLIS.z)`; the dashed trail loop already iterates `WAYPOINTS`, so `wp_metro` joins automatically.
   - header comment lines 3–7: mention the 7th fast-travel shrine and the metropolis district.

3. `d:\Game xin\anime_open_world_rpg.html`
   - line 182 import list: add `METROPOLIS, isInsideMetropolis`.
   - after line 183: `import { buildMetropolis } from './src/world/city_metropolis.js';`
   - after line 1016 (`portCity` build): build `metroCity` in the same guarded style, passing `renderer` and `quality: S.preset`.
   - line 1024 area: `if(metroCity)metroCity.update(dt,t,P.pos,su.night.value);`
   - line 652 `decorate()` skip test: add `||isInsideMetropolis(wx,wz)`.
   - line 782 `collideTrees`: add `if(metroCity&&metroCity.collideWalls)metroCity.collideWalls(p,rad);`
   - line 2461 `spawnMon` blocked test: add `||isInsideMetropolis(x,z)`; line 2497 roam guard: require `!isInsideMetropolis(nx,nz)`.
   - lines 2865–2888 atmosphere: add a `cityBlend` value computed in `updateBiomeAtmosphere` from the player's distance to `METROPOLIS` (1 inside `r + 10`, 0 beyond `r + 70`), then in `applyBiomeTintToAtmosphere` lerp fog/sky toward the city palette (`0x9fd4e8` fog, `0x8fc8ff` sky) by `cityBlend` after the biome lerp.

4. `d:\Game xin\play.mjs`
   - `checkAllSyntax()` target array: append `path.join(dir, 'src', 'world', 'city_metropolis.js')`.
   - the injected `window.__aw` string: add `tpMetro:()=>window.__aw.tp(-120,240),`.
   - test toolbar button list: add `['TP Aether',()=>{prep();window.__aw.tp(-120,240);}],`.

5. `d:\Game xin\test-watch.mjs`
   - `requiredMods` array: add `'city_metropolis.js'`.
   - HTTP route list: add `'/src/world/city_metropolis.js'`.

6. `d:\Game xin\README.md`
   - add the metropolis to "Thế giới và quái thú" (island district, glass skyline, park, traffic, causeway from Starlight Port) and note the seventh fast-travel shrine.

**Deleted/moved files**: none.

[Functions]

### A. `src/world/world_map.js` (exported helpers)

**New: `METROPOLIS` (const, line ~279)**
```js
// Thành Phố Aether (Aether Metropolis): walled island district in the Azure Lagoon
export const METROPOLIS = {
  id: 'aether_metro',
  name: 'THÀNH PHỐ AETHER',
  x: -120, z: 240, r: 54, y: 2.0,
  gate: { x: -66, z: 240 },
  roadFrom: [-8, 296], roadTo: [-62, 240], roadStartY: 1.2,
  plazaR: 16, aveHalfW: 7, blvdHalfW: 6,
};
```

**New: `isInsideMetropolis(wx, wz) -> boolean` (line ~489)**
```js
export function isInsideMetropolis(wx, wz) {
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  const dx = wx - METROPOLIS.x;
  const dz = wz - METROPOLIS.z;
  const rr = METROPOLIS.r + 4;
  return dx * dx + dz * dz <= rr * rr;
}
```
Purpose: vegetation exclusion in `decorate()`, monster spawn/roam guard in the page. Deliberately separate from `isInsideArena` so arena and shrine rules stay untouched.

**Modified: `expandedHeightAt` — insert after the `PORT_CITY` block (line ~629)**
```js
  // Aether Metropolis plateau + causeway from the west quay of Starlight Port
  {
    const mc = METROPOLIS;
    const d = Math.hypot(x - mc.x, (z - mc.z) * 0.94);
    if (d < mc.r + 18) {
      const w = 1 - smoothstep(mc.r - 6, mc.r + 18, d);
      h = lerp(h, mc.y, w);
    }
    const rd = distToSegment(x, z, mc.roadFrom[0], mc.roadFrom[1], mc.roadTo[0], mc.roadTo[1]);
    if (rd < 7) {
      const vx = mc.roadTo[0] - mc.roadFrom[0];
      const vz = mc.roadTo[1] - mc.roadFrom[1];
      const t = clamp(((x - mc.roadFrom[0]) * vx + (z - mc.roadFrom[1]) * vz) / (vx * vx + vz * vz), 0, 1);
      const ramp = lerp(mc.roadStartY, mc.y, smoothstep(0.62, 0.95, t));
      const rb = 1 - smoothstep(2.2, 7, rd);
      h = Math.max(h, lerp(h, ramp, rb));
    }
  }
```
Notes: `d < r - 6 = 48` is dead flat at exactly `2.0`, so every tower/pavement plot inside `r ≤ 47` is level; the elliptical `0.94` on Z prevents a perfect circle reading from the air. Causeway uses `distToSegment` (already in the file), starts at the port plateau height, ends at `mc.y`, and `Math.max` guarantees it never digs into the plateau. Placed after the port block because both falloffs meet in the strait.

**New: `wp_metro` entry in `WAYPOINTS` (after `wp_port`, line ~365)**
```js
  {
    id: 'wp_metro',
    name: 'Cổng Thành Phố Aether',
    shortName: 'TP Aether',
    biome: 2,
    x: -62,
    z: 240,
    spawnX: -59.5,
    spawnZ: 240,
    padY: 2.0,
    color: 0x86f7ff,
    hexStr: '#86f7ff',
    bossId: null,
  },
```
The shrine (floating obelisk) is generated automatically by the existing `for (let i = 1; i < WAYPOINTS.length; i++)` loop in `buildExpandedLandmarks`, the fast-travel button and map diamond are generated from `WAYPOINTS`, and `padY` flattens the landing pad.

**Modified: `mergeStaticParts(T, parts, withColor)`**
- Add `export`.
- Support `it.uvMul = [u, v]`: after the UV copy in the loop, if `uvMul` is set, do `uv[uo] *= uvMul[0]; uv[uo + 1] *= uvMul[1];`. Every existing caller omits `uvMul` and is unaffected.

### B. `src/world/city_metropolis.js` — build internals (1/2)

**`export function buildMetropolis(ctx) -> MetropolisHandle`**
Entry point, shaped like `buildPortCity`. Resolves `T`, `C = ctx.city`, `toon`, tracks disposables, builds:
`root` (near), `far` (silhouette), colliders array, traffic, materials, env maps, then returns the handle. Wrapped caller-side in `try/catch` exactly like `portCity`.

**`makeRng(seed) -> () => number`** — mulberry32 clone of the page's `rng()` (the page one is not exported). Deterministic layout, no `Math.random()` in geometry.

**`makeWindowTexture(T, opts) -> { map, emissiveMap }`**
Draws on a 256×512 canvas: near-black glass base with a subtle vertical gradient, a mullion grid (`BAY_M` wide, `FLOOR_M` tall → 4 columns × ~24 rows), spandrel bands, and ~22% randomly lit cells (warm 0xffd9a0 / cool 0xbfe9ff mix). Returns the same canvas as `map` (base color) and `emissiveMap` (only the lit cells), both `RepeatWrapping`, `SRGBColorSpace`, `anisotropy = renderer.capabilities.getMaxAnisotropy()` capped at 8. One texture set shared by all three glass materials.

**`makeSignTexture(T, text, fg, bg) -> CanvasTexture`** — 512×256 canvas, bold lettering, glow rim, transparent edges. Used for 6 billboards + 8 vertical blade signs (`MeshBasicMaterial({map, transparent:true, emissive})`-equivalent brightness via `color`).

**`makeSkyEnv(T, renderer, kind) -> Texture`**
`new T.PMREMGenerator(renderer)`, a 12 m sphere with a 3-stop gradient `ShaderMaterial` (`BackSide`) plus one bright emissive disc placed at the sun angle, `pmrem.fromScene(scene, 0.02).texture`. Three variants:
- `day`: 0x2284ee → 0x9fd8ff → 0xfff4de, bright white sun;
- `dusk`: 0x2f4da2 → 0xff9468 → 0xffd296, warm low sun;
- `night`: 0x06102c → 0x12224d → 0x2d3268, moon + a few bright city glow patches.
Generator is disposed immediately after each bake. All three are built once at load (~3 × few ms).

**`makeMaterials(T, toon, env, winTex) -> MetropolisMaterials`**
- `glassA/B/C`: `T.MeshPhysicalMaterial({ color: 0x9fd8e8 / 0xa8c8ff / 0xd8e6c8, metalness: 0.55, roughness: 0.06, envMap: env.day, envMapIntensity: 1.35, emissive: 0xffffff, emissiveMap: winTex.emissiveMap, emissiveIntensity: 0, transparent: false })`. Opaque on purpose (sorting).
- `spandrel`, `mullion`, `rail`: `toon(0x2a3346)`, `toon(0x1c2333)`, `toon(0x8fa6b8)` with `_gKind: 'plain'`.
- `concrete` 0xdfe6ec, `concreteDark` 0x9aa6b2, `asphalt` 0x2a2f3a, `paving` 0xc8d2dc, `lanePaint` 0xe8f0f8 (toon, no emissive).
- `neonCyan/Pink/Gold/White`: `T.MeshBasicMaterial({ color })`, kept for additive-free bright signage.
- `parkGrass` 0x6fbf6a, `parkPath` 0xe4d9bd, `pond` 0x7fe3ff transparent 0.72, `foliage` 0x4f9e57, `trunk` 0x8a5a3c.
- `carBody`: toon(0xffffff, {vertexColors:true}) so `instanceColor` tints one batch; `carGlass` 0x2b3a4a; `carLight` `MeshBasicMaterial(0xfff4c8)`.
Every material is `track()`-ed for `dispose()`.

**`generatePlots(C, rand) -> Plot[]`**
Grid sweep `gx, gz = -48..48 step 12`, keep a candidate when: `hypot(gx,gz) ≤ 47`, `|gx| ≥ 10`, `|gz| ≥ 9`, not inside the park rect (`gx ∈ [-31,-7] && gz ∈ [7,31]`), not within 12 m of an accepted plot. Deterministic class from `rand()`: 20% podium (h 8–14), 40% mid-rise (h 18–32), 40% tower (h 36–64). Footprint `w = 9..15`, `d = 9..15`, `ry` snapped to the nearest avenue (`0`, `π/2` or ±`π/4`). Yields ~20 plots. Each plot stores `{x, z, w, d, h, ry, tint: 0|1|2, tiers: [0.62, 0.26, 0.12], crown: bool, antenna: bool}`.

**`buildTowerParts(plot) -> { glass: Part[], spandrel: Part[], mullion: Part[], detail: Part[], neon: Part[] }`**
A `Part` is `{geo, pos, rot, scale, color, uvMul}` accepted by `mergeStaticParts`. Per tower:
- podium `w+4 × 6 × d+4` (concrete) with a 0.2 m storefront band;
- shaft tier 1 `w × 0.62h × d`, tier 2 `(w-2) × 0.26h × (d-2)` offset by `0.2h`, tier 3 `(w-4.5) × 0.12h × (d-4.5)` — all glass, `uvMul = [round(w/BAY_M), round(h/FLOOR_M)]`;
- 4 corner mullions per tier (`0.28 × tierH × 0.28`, `mullion`);
- parapet ring + mechanical penthouse + roof vents (`detail`), antenna cylinder 6–14 m + red beacon box on tall plots, helipad disc on 2 plots;
- optional neon blade sign on the avenue-facing face (`neon`), optional sky bridge box between the two tallest adjacent towers at 34% height (explicit pair by index, not automatic).

**`buildPavementParts(C) -> buckets`**
Plaza disc (`CylinderGeometry(plazaR, plazaR+0.4, 0.3, 32)`, paving + dark inlay ring), main avenue `140 × 0.16 × 14` box at y `+0.02`, cross boulevard `12 × 0.16 × 96`, 4 secondary streets (`8` wide) with a gap left in the park quadrant, sidewalks (0.25 m raised strips along every road edge), curbs, 4 crosswalks (8 white bars each) and 60 lane dashes (3 × 0.9 boxes). No ring road: the grid replaced it. Wall ring: 28 segments at `r = 54`, 1.5 m tall, with gaps at 0°, 90°, 180°, 270° (east gap 22°, others 8°); 8 tower piers at the quadrants. All merged per material into ≤ 6 meshes.

**`buildCausewayParts(C, groundY)`**
26 deck segments sampled from `groundY` along `roadFrom → roadTo` (`0.06` above terrain so it hugs the ramp), 12 pairs of railing posts + 2 rails, 6 support pillars where the deck is above water, plus a `AETHER METROPOLIS` gateway arch (two 1.2 m pylons + 3 m crossbeam, neon edge) at the landing.

### C. `src/world/city_metropolis.js` — build internals (2/2)

**`buildParkParts(C) -> buckets`**
Park rect centre `(-19, 19)`, extents `x -30..-8`, `z 8..30`: grass plane at `+0.03`, 3 m curved path loop (plaza sector → pond → gate), elliptical pond `rx 6.5, rz 4.2` with `pond` material and a 0.4 m stone rim, 14 trees (trunk cylinder + 2 icosahedron canopies, instanced per part), 6 hedge boxes, 3 flower planters, 4 benches, 2 pergolas (4 posts + slat roof), 2 modern lamp posts, and a small fountain. Merged into grass / path / foliage / trunk / stone buckets.

**`buildPromenadeParts(C)`**
East waterfront (`x 42..50`, `z -46..46`): paving strip, 16 railing posts + 2 rails, 5 benches, 6 palm-like trees, 2 kiosks, an observation deck disc at `(48, 0)` and a small pier through the east gate gap. Kept inside `r ≤ 50` so it stays on the dead-flat core.

**`buildFurnitureParts(C, rand) -> { parts, neon, lights }`**
Street lamps every 12 m along both avenue edges and every 14 m along the four secondary streets (~24), each `pole 0.16 × 4.2` + arm + head (`lampGlow` material); 8 traffic-light clusters at the four avenue intersections (pole + 3 lamp boxes, two of which are neon materials swapped at runtime); 6 billboards on podium roofs facing avenues (sign textures); 8 vertical blade signs; 12 planters; 4 kiosks; 3 bus shelters; 10 manhole covers; 2 holographic ad pillars on the plaza; the plaza centrepiece: a 12 m additive hologram cone + rotating torus + 8 floating cubes.

**`createTraffic(T, C, mats) -> { group, update(dt, t, night, near) }`**
- Lanes: `ring_out` radius 42 clockwise (8 cars), `ring_in` radius 26 counter-clockwise (6), `ave_e` straight lane `z = -3.2` eastbound (3), `ave_w` straight lane `z = +3.2` westbound (3) → 20 cars.
- Three `InstancedMesh` batches: body (`4.4 × 1.15 × 2.0` with `instanceColor` from `0xff5a3c / 0x3ca8ff / 0xe8e8ec / 0xffc94a / 0x8a5aff`), cabin (`2.2 × 0.65 × 1.7`), light bar (`0.9 × 0.22 × 0.35` front + rear in one merged geo).
- `update` advances `s` (wrap at lane length) and composes matrices with the lane tangent as heading; all work is skipped when `!near`. `MeshBasicMaterial` has no `emissive`, so the light bars use one shared material whose `color` is lerped between `0x2a2f38` (day) and `0xfff4c8` (night) when the quantised night step changes.

**`createColliders() / collideWalls(pos, rad = 0.45)`**
Pushes registered OBBs out of the player circle using the minimal-penetration axis:
```js
const dx = pos.x - c.x, dz = pos.z - c.z;
const lx =  dx * c.cos + dz * c.sin;
const lz = -dx * c.sin + dz * c.cos;   // local box space
const hx = c.hw + rad, hz = c.hd + rad;
if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
if (px < pz) pos.x += (lx < 0 ? -px : px) * c.cos, pos.z += (lx < 0 ? -px : px) * c.sin;
else         pos.x += (lz < 0 ? -pz : pz) * -c.sin, pos.z += (lz < 0 ? -pz : pz) * c.cos;
```
Colliders: every tower podium (`hw = w/2 + 0.6`, `hd = d/2 + 0.6`, rotated), the 28 wall segments, the 8 wall piers, billboards, kiosks and planters (`hw ≈ 0.7`). ~55 entries, branch-cheap. The gate gaps have no collider so the causeway is walkable.

**`update(dt, t, playerPos, night = 0)`**
1. `near = dx² + dz² < FULL_DIST²`; toggle `root.visible` / `far.visible` (same pattern as `city_port.js`).
2. If `!near` return (zero work).
3. Traffic update (skipped when `quality <= 2`).
4. Hologram spin/bob, plaza torus rotation, billboard flicker (one sign, `sin(t*17) > 0.9` dips opacity).
5. Quantised glow step `g = round(clamp(night,0,1) * 10) / 10`; on change:
   - `glassA/B/C.emissiveIntensity = g * 1.15`;
   - lamp head material `emissiveIntensity = 0.15 + g * 1.7`;
   - light-shaft material opacity `= g * 0.16`;
   - car light colour lerp;
   - env map selection: `g < 0.25 → day`, `< 0.72 → dusk`, else `night`, with the strict `>` rule so switching is stable at boundaries; assign `material.envMap` + `needsUpdate = true` only on change.
6. Pedestrians (optional phase 8): 12 instanced capsules walking two sidewalk loops, only when `near && quality >= 3`.

**`dispose()`**
Remove `root` and `far` from their parents, dispose every tracked geometry, material, and the three env textures + window/sign textures (all stored in the `disposables` array), clear colliders and traffic arrays. Mirrors `city_port.js` `dispose()`.

**`far` silhouette group**
3–4 boxes (`glassB` material, no shadow) forming a 60 m skyline + 10 emissive dots, visible only when `240 < dist < 700`; no collision, no update.

**Page wiring code (exact)**
```js
// build (after the portCity try/catch, line ~1016)
let metroCity = null;
try { metroCity = buildMetropolis({ THREE, renderer, scene, groundY, toon, OUT_THIN, city: METROPOLIS, quality: S.preset }); }
catch (e) { console.warn('[city_metropolis] build failed', e); }

// per-frame (line ~1024, next to portCity.update)
if (metroCity) metroCity.update(dt, t, P.pos, su.night.value);

// collideTrees (line ~782, after villageSys.collideWalls)
if (metroCity && metroCity.collideWalls) metroCity.collideWalls(p, rad);

// decorate() (line ~652)
if (isInsideVillage(wx, wz) || isInsideArena(wx, wz) || isInsideMetropolis(wx, wz)) continue;

// spawnMon blocked test (line ~2461)
const blocked = isInsideVillage(x, z) || isInsideArena(x, z) || isInsideMetropolis(x, z) || inHouse;

// monster roam guard (line ~2497) — add to the existing condition
!isInsideMetropolis(nx, nz)
```

[Classes]
No new classes. The module follows the codebase's functional-factory convention (`buildPortCity`, `createBossSystem`, `createWorldMapUI`): closure state, a returned handle object, no `this`. No inheritance, no subclassing of `Mesh`/`Material`. `InstancedMesh`, `MeshPhysicalMaterial`, `PMREMGenerator` and `CanvasTexture` are used as-is.

[Dependencies]
- No new packages and no `package.json` (the project is intentionally CDN/import-map based).
- Existing `three@0.170.0` core covers everything used: `MeshPhysicalMaterial`, `PMREMGenerator`, `InstancedMesh` + `instanceColor`, `CanvasTexture`, `CylinderGeometry`, `TorusGeometry`, `OctahedronGeometry`, `BoxGeometry`, `MeshBasicMaterial`, `MeshToonMaterial`, `MeshPhongMaterial` (env-map fallback only).
- No new `three/addons` imports, so the import map and the `test-watch.mjs` HTTP smoke test stay unchanged.
- `mergeStaticParts` becomes a named export of `world_map.js`; `test-watch.mjs` only checks names the page imports, so an extra export is safe.

[Testing]
**Static / tooling (all must pass)**
```
node --check src/world/city_metropolis.js
node --check src/world/world_map.js
node test-watch.mjs --once
```
`test-watch.mjs` covers syntax for every `src/world/*.js`, the page's inline module, the import/export contract (so a typo in the new import line or a missing `export` fails loudly), the VRM asset and the HTTP routes — including the new module once added to its route list.

**Runtime smoke (`node play.mjs --test`)**
1. No console errors at boot; the build guard logs `[city_metropolis] build failed` only if the module throws.
2. `__aw.tp(-120,240)` lands the player at y ≈ 2.0 on the plaza — no fall-through, no jitter, no camera clipping under the paving.
3. `__aw.tp(-8,296)` then walk east across the causeway → continuous ramp 1.2 → 2.0; deck segments and rails hug the terrain with no floating or clipping; no invisible wall at the gate.
4. `M` map → `TP Aether` button present, fast travel lands at `(-59.5, 240)` at y ≈ 2.0; map shows the crest and the dashed trail to the new shrine; sidebar reads the correct waypoint count.
5. Walk into a tower from all four sides → blocked, slides along faces, never tunnels; rotated towers behave identically; wall arcs block except at the four gate gaps.
6. Plaza, park and promenade show no grass, flowers, rocks or pine trees poking through paving (decorate exclusion working).
7. Monsters do not spawn or roam inside `r + 4`, but still spawn on the island shore and in the lagoon around it.
8. `__aw.perfStats()` at the plaza on preset 3: added draw calls ≤ ~28, triangles ≤ ~180k, FPS ≥ 45 on a mid desktop GPU; on presets ≤ 2 traffic and light shafts are skipped and FPS recovers.
9. Night (`S.time = 22`): window grid, neon, lamp heads, car lights and shafts switch on; day (`S.time = 10`) returns them to zero; glass reflects day → dusk → night skies without popping at the thresholds.
10. Swim away from the island and back: `far` silhouette appears beyond 240 m, near detail restores inside it, nothing leaks through fog.

**Regression checks**
- Village, Starlight Port, all five boss arenas and the story intro still load; `wp_port` fast travel unchanged.
- `expandedHeightAt` remains bit-identical inside r ≤ 162 (new block only affects the island/causeway); existing waypoint pads at 15 m and arena flattening still win their regions.
- Minimap terrain for the lagoon still renders; the island appears as a cyan landmass with the new crest.
- Settings panel, quality presets, save/load of `aw_settings`, FPS overlay and photo-free camera all still work.

[Implementation Order]
1. **World data first** — `src/world/world_map.js`: `METROPOLIS`, `isInsideMetropolis`, plateau + causeway height block, `wp_metro`, `uvMul` + export of `mergeStaticParts`, map crest, dynamic waypoint count. Validate with `node --check`, then `__aw.tp(-62,240)` height read before any geometry exists.
2. **Module skeleton** — `city_metropolis.js` with `buildMetropolis`, `track()`, empty `root`/`far`, culling `update`, `dispose`, stub collision. Wire the page and confirm a clean boot with an invisible city.
3. **Ground work** — plaza, avenue, boulevard, secondary streets, sidewalks, curbs, crosswalks, lane paint, wall ring with gate gaps, causeway deck + rails + gateway arch. This locks the layout everything else snaps to.
4. **Towers** — plot generator, tier geometry, UV-scaled glass batches (via `uvMul`), spandrels, corner mullions, podiums, crowns, antennas, roof units; three glass materials + window texture + day env only.
5. **Park & promenade** — grass, paths, pond, trees, hedges, benches, pergolas; waterfront paving, railing, palms, view deck, pier.
6. **Street furniture** — lamps, traffic lights, billboards, blade signs, kiosks, shelters, planters, holographic spire.
7. **Traffic** — lanes, 20 cars, matrix updates, light bars, quality gate.
8. **Night & atmosphere** — quantised glow ramp, dusk/night env maps with hysteresis, light shafts, sign flicker, mirrored neon decals, HTML fog/sky `cityBlend`.
9. **Collision & gameplay guards** — `collideWalls`, colliders, decorate exclusion, monster spawn/roam guard, `tpMetro` test helper.
10. **Perf, polish, docs** — draw-call/triangle pass, preset degradation, README, green `test-watch`, visual check at dawn/noon/dusk/night.

## Risks and mitigations
- **PMREM cost at boot** (three bakes): keep them synchronous first and measure; if boot stutters, bake only `day` at load and lazily bake `dusk`/`night` on the first crossing of their thresholds.
- **Glass without env (PMREM failure)**: fall back to a `MeshPhongMaterial` with `shininess 120` and a fixed 0x9fd8ff specular so towers never render black.
- **Falloff overlap with the port**: verified 63 m core gap; if a future port resize closes it, the causeway still works because the height block uses `Math.max`.
- **Merged geometry culling**: one merged mesh per material means a single large bounding sphere; when the player is inside `FULL_DIST` the whole city draws. That is the same trade-off `city_port.js` already makes; draw calls stay ≤ ~28.
- **Collision vs. terrain**: city paving is flush (+0.02..0.06) and the plateau core is dead flat, so no `floorHeightAt` integration is needed — deliberately avoiding the village's elevated-floor subsystem.

