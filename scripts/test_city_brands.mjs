// node scripts/test_city_brands.mjs — Headless ESM verification for Aether Metropolis unique brands,
// true floor-count geometry, 4 HD brand sign atlases, category 3D storefronts, and multi-storey interiors.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dir, '..');

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url).href;
const addonsBase = new URL('../src/vendor/three/examples/jsm/', import.meta.url).href;

const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (id === 'three') return { url: threeUrl, shortCircuit: true };
    if (id.startsWith('three/addons/')) {
      return { url: addonsBase + id.slice('three/addons/'.length), shortCircuit: true };
    }
    return next(id, ctx);
  },
});

const THREE = await import('three');
const { METROPOLIS } = await import('../src/world/world_map.js');
const { CYBERPUNK_CITY } = await import('../src/world/cyberpunk_city.js');
const {
  PODIUM_1F_H,
  PODIUM_2F_H,
  UPPER_FLOOR_H,
  BRAND_CATEGORIES,
  HERO_PLAZA_BRANDS,
} = await import('../src/world/city_brands.js');
const { buildMetropolis } = await import('../src/world/city_metropolis.js');
const { buildAnimeVillage } = await import('../src/world/village.js');
hooks.deregister();

const scene = new THREE.Scene();
const toon = (c, o) => new THREE.MeshToonMaterial(Object.assign({ color: c }, o || {}));

const metro = buildMetropolis({
  THREE,
  scene,
  groundY: () => METROPOLIS.y,
  toon,
  city: METROPOLIS,
  quality: 2,
  extraKeeps: [{ x: CYBERPUNK_CITY.x, z: CYBERPUNK_CITY.z, r: CYBERPUNK_CITY.keepR }],
});

const { towers, bridges, stats } = metro;

// 1. Tower count & 100% unique brand names / shortNames
assert.ok(towers.length >= 380, `Expected >= 380 towers, got ${towers.length}`);
assert.equal(towers.length, stats.towers, 'stats.towers matches towers.length');
const nameSet = new Set(towers.map((t) => t.brand?.name));
const shortSet = new Set(towers.map((t) => t.brand?.shortName));
assert.equal(nameSet.size, towers.length, `Duplicate brand.name detected: ${nameSet.size}/${towers.length}`);
assert.equal(shortSet.size, towers.length, `Duplicate brand.shortName detected: ${shortSet.size}/${towers.length}`);
for (const t of towers) {
  assert.ok(t.brand && typeof t.brand.name === 'string' && t.brand.name.length > 2, 'valid brand.name');
  assert.ok(!/#\d+/.test(t.brand.name), `No lazy numeric suffix in brand name: ${t.brand.name}`);
}
assert.equal(stats.uniqueBrands, towers.length, 'stats.uniqueBrands equals towers.length');

// 2. All 20 categories represented (including jewelry & karaoke) & 12 nearest buildings to local (0, 40) are all 12 HERO_PLAZA_BRANDS
const allCatKeys = Object.keys(BRAND_CATEGORIES);
assert.equal(allCatKeys.length, 20, `Expected 20 brand categories, got ${allCatKeys.length}`);
assert.ok(allCatKeys.includes('jewelry'), "BRAND_CATEGORIES must include 'jewelry'");
assert.ok(allCatKeys.includes('karaoke'), "BRAND_CATEGORIES must include 'karaoke'");
const seenCats = new Map();
for (const t of towers) {
  seenCats.set(t.brand.category, (seenCats.get(t.brand.category) || 0) + 1);
}
for (const k of allCatKeys) {
  assert.ok((seenCats.get(k) || 0) >= 1, `Category '${k}' must appear at least once`);
}
assert.equal(stats.categories, 20, 'stats.categories === 20');

const nearest12 = [...towers]
  .sort((a, b) => Math.hypot(a.x - 0, a.z - 40) - Math.hypot(b.x - 0, b.z - 40))
  .slice(0, 12);
const heroNamesExpected = new Set(HERO_PLAZA_BRANDS.map((h) => h.name));
const heroNamesActual = new Set(nearest12.map((t) => t.brand.name));
assert.equal(heroNamesExpected.size, 12, '12 distinct HERO_PLAZA_BRANDS defined');
assert.equal(heroNamesActual.size, 12, '12 nearest plaza buildings have 12 distinct hero brands');
for (const hn of heroNamesExpected) {
  assert.ok(heroNamesActual.has(hn), `Hero brand '${hn}' missing from 12 nearest plaza buildings`);
}
const heroBakery = nearest12.find((t) => t.brand.name === 'Golden Butter Bakery');
const heroJewelry = nearest12.find((t) => t.brand.name === 'Emerald Crown Jewelry');
const heroKaraoke = nearest12.find((t) => t.brand.name === 'Galaxy VIP Karaoke');
const heroClinic = nearest12.find((t) => t.brand.name === 'White Lotus International Hospital');
const heroHotel = nearest12.find((t) => t.brand.name === 'Skycrest Grand Hotel');
const heroTech = nearest12.find((t) => t.brand.name === 'Aether Dynamics Corp');
assert.ok(heroBakery && heroBakery.floors === 1 && heroBakery.brand.category === 'bakery',
  `Expected Hero Bakery 'Golden Butter Bakery' (1F, bakery), got ${heroBakery?.brand?.name} (${heroBakery?.floors}F, ${heroBakery?.brand?.category})`);
assert.ok(heroJewelry && heroJewelry.floors === 2 && heroJewelry.brand.category === 'jewelry',
  `Expected Hero Jewelry 'Emerald Crown Jewelry' (2F, jewelry), got ${heroJewelry?.brand?.name} (${heroJewelry?.floors}F, ${heroJewelry?.brand?.category})`);
assert.ok(heroKaraoke && heroKaraoke.floors === 4 && heroKaraoke.brand.category === 'karaoke',
  `Expected Hero Karaoke 'Galaxy VIP Karaoke' (4F, karaoke), got ${heroKaraoke?.brand?.name} (${heroKaraoke?.floors}F, ${heroKaraoke?.brand?.category})`);
assert.ok(heroClinic && heroClinic.floors === 12 && heroClinic.brand.category === 'clinic',
  `Expected Hero Clinic 'White Lotus International Hospital' (12F, clinic), got ${heroClinic?.brand?.name} (${heroClinic?.floors}F, ${heroClinic?.brand?.category})`);
assert.ok(heroHotel && heroHotel.floors === 20 && heroHotel.brand.category === 'hotel',
  `Expected Hero Hotel 'Skycrest Grand Hotel' (20F, hotel), got ${heroHotel?.brand?.name} (${heroHotel?.floors}F, ${heroHotel?.brand?.category})`);
assert.ok(heroTech && heroTech.floors === 26 && heroTech.brand.category === 'tech',
  `Expected Hero Tech 'Aether Dynamics Corp' (26F, tech), got ${heroTech?.brand?.name} (${heroTech?.floors}F, ${heroTech?.brand?.category})`);
const heroFloors = nearest12.map((t) => t.floors);
assert.equal(Math.min(...heroFloors), 1, 'Hero plaza lineup starts at 1F');
assert.ok(Math.max(...heroFloors) >= 26, `Hero plaza lineup reaches >= 26F (got ${Math.max(...heroFloors)}F)`);

// 3. True floor-height math on 100% of buildings & exact floor-slab skybridge snapping
let count1F = 0, count2F = 0, count3Plus = 0;
for (const t of towers) {
  assert.ok(Number.isInteger(t.floors) && t.floors >= 1 && t.floors <= 28, `Invalid floors: ${t.floors}`);
  if (t.floors === 1) {
    count1F++;
    assert.equal(t.base, PODIUM_1F_H, '1F base === 5.6');
    assert.equal(t.upperFloors, 0, '1F upperFloors === 0');
    assert.equal(t.h, PODIUM_1F_H, '1F h === 5.6');
  } else if (t.floors === 2) {
    count2F++;
    assert.equal(t.base, PODIUM_2F_H, '2F base === 11.0');
    assert.equal(t.upperFloors, 0, '2F upperFloors === 0');
    assert.equal(t.h, PODIUM_2F_H, '2F h === 11.0');
  } else {
    count3Plus++;
    assert.equal(t.base, PODIUM_2F_H, '>=3F base === 11.0');
    assert.equal(t.upperFloors, t.floors - 2, '>=3F upperFloors === floors - 2');
    const expectedH = PODIUM_2F_H + t.upperFloors * UPPER_FLOOR_H;
    assert.ok(Math.abs(t.h - expectedH) < 1e-6, `Expected h=${expectedH}, got ${t.h}`);
  }
}
assert.ok(count1F > 0 && count2F > 0 && count3Plus > 0, `Floor mix expected: 1F=${count1F}, 2F=${count2F}, >=3F=${count3Plus}`);

for (const b of bridges) {
  const rem = Math.abs((b.y - PODIUM_2F_H) % UPPER_FLOOR_H);
  assert.ok(rem < 1e-5 || Math.abs(rem - UPPER_FLOOR_H) < 1e-5, `Skybridge y=${b.y} must snap to exact floor slab 11.0 + k*4.0`);
  assert.ok(b.y >= PODIUM_2F_H + UPPER_FLOOR_H * 4, `Skybridge y=${b.y} above podium`);
}

// 4. Verify helper APIs (getBrandStats & getBuildingAt)
const bStats = metro.getBrandStats();
assert.equal(bStats.uniqueNames, towers.length);
const sampleHero = nearest12[0];
const foundBld = metro.getBuildingAt(METROPOLIS.x + sampleHero.x, METROPOLIS.z + sampleHero.z);
assert.equal(foundBld?.brand?.name, sampleHero.brand.name, 'getBuildingAt resolves exact tower brand');

// 5. Verify storefronts stats & zero NaN matrices across entire scene graph
assert.equal(stats.storefrontDC, 10, `Expected storefrontDC === 10, got ${stats.storefrontDC}`);
assert.ok(stats.storefrontProps > 0, `storefrontProps > 0 (got ${stats.storefrontProps})`);

let totalDrawCalls = 0;
let nanCount = 0;
metro.root.traverse((obj) => {
  if (obj.isMesh) {
    totalDrawCalls++;
    if (obj.isInstancedMesh) {
      const arr = obj.instanceMatrix.array;
      const lim = obj.count * 16;
      for (let i = 0; i < lim; i++) {
        if (!Number.isFinite(arr[i])) nanCount++;
      }
    }
  }
});
assert.equal(nanCount, 0, `Found ${nanCount} NaN/Inf values in InstancedMesh matrices`);

// 6. Storeys streaming, unique shopAt, 1F-only hero bakery, and 26F hero express lift (1F -> 2F -> 26F -> 1F)
const hero1F = nearest12.find((t) => t.floors === 1);
const hero26F = nearest12.find((t) => t.floors >= 26) || nearest12.reduce((a, b) => (b.floors > a.floors ? b : a));
assert.ok(hero1F, 'Found 1F Hero building near plaza');
assert.ok(hero26F && hero26F.floors >= 12, 'Found tall Hero building near plaza');

const p = new THREE.Vector3();
const tickAt = (dt = 0.25, t = 1.0, night = 0.6) => metro.update(dt, t, p, night);

// Helper: find front entrance for a tower
function findFrontDoor(tower) {
  const wx = METROPOLIS.x + tower.x;
  const wz = METROPOLIS.z + tower.z + tower.pd / 2;
  let best = null, bestD = Infinity;
  for (const d of metro.entrances) {
    const dist = Math.hypot(d.x - wx, d.z - wz);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  assert.ok(best && bestD < 2.5, `Could not locate entrance for ${tower.brand.name} (dist=${bestD})`);
  return best;
}

// 6a. Test 1F Hero Bakery ('Golden Butter Bakery'): stream in, open door, enter, verify authentic screens/stations & bread heal!
const trackedCanvasTex = new Set();
const disposedCanvasTex = new Set();
function trackRoomTextures(tower) {
  const room = tower?.room;
  if (!room) return;
  for (const sc of room.featureScreens || []) {
    if (sc?.tex && !trackedCanvasTex.has(sc.tex)) {
      trackedCanvasTex.add(sc.tex);
      sc.tex.addEventListener('dispose', () => disposedCanvasTex.add(sc.tex));
    }
  }
  for (const mat of room.dynamicMats || []) {
    const tex = mat?.map;
    if (tex && tex.isCanvasTexture && !trackedCanvasTex.has(tex)) {
      trackedCanvasTex.add(tex);
      tex.addEventListener('dispose', () => disposedCanvasTex.add(tex));
    }
  }
}

function assertPointClear(wx, wy, wz, label) {
  const probe = new THREE.Vector3(wx, wy, wz);
  metro.collideWalls(probe, 0.38, false);
  const shift = Math.hypot(probe.x - wx, probe.z - wz);
  assert.ok(shift < 0.05, `${label} blocked by collider (pushed ${shift.toFixed(3)}m from (${wx.toFixed(2)}, ${wz.toFixed(2)}))`);
}

function assertTowerClearanceAndIntegrity(tower) {
  assert.ok(tower.room, `${tower.brand.name}: room must be loaded`);
  const { origin, group, sky, floors } = tower.room;
  let localNans = 0;
  group.traverse((obj) => {
    if (obj.isInstancedMesh) {
      const arr = obj.instanceMatrix.array;
      const lim = obj.count * 16;
      for (let i = 0; i < lim; i++) if (!Number.isFinite(arr[i])) localNans++;
    }
  });
  assert.equal(localNans, 0, `${tower.brand.name}: found ${localNans} NaN matrices`);

  // 1F doorway corridor & center clearance
  assertPointClear(origin.x, origin.y, origin.z, `${tower.brand.name} 1F center`);
  assertPointClear(origin.x, origin.y, origin.z + (tower.pd / 2 - 2.0), `${tower.brand.name} 1F front entry corridor`);
  assertPointClear(origin.x, origin.y, origin.z - (tower.pd / 2 - 2.0), `${tower.brand.name} 1F rear entry corridor`);
  if (floors >= 2) {
    // 1F & 2F stair/lift approach corridors
    assertPointClear(origin.x + 3.2, origin.y, origin.z, `${tower.brand.name} 1F lift approach`);
    assertPointClear(origin.x - 3.3, origin.y, origin.z, `${tower.brand.name} 1F stair approach`);
    assertPointClear(origin.x, origin.y + 4.8, origin.z, `${tower.brand.name} 2F center corridor`);
    assertPointClear(origin.x + 3.2, origin.y + 4.8, origin.z, `${tower.brand.name} 2F lift approach`);
    assertPointClear(origin.x - 3.3, origin.y + 4.8, origin.z, `${tower.brand.name} 2F stair approach`);
  }
  if (floors >= 3 && sky) {
    // Sky Floor lift landing approach must be 100% clear
    assertPointClear(origin.x + 3.2, origin.y + sky.y, origin.z, `${tower.brand.name} ${floors}F Sky lift landing`);
    // Every Sky Floor interior collider must stay inside sky bounds & outside lift landing approach
    for (const wall of tower.room.walls) {
      if (wall.min.y < sky.y - 0.05) continue;
      // Skip outer perimeter glass walls sitting on the slab edge
      const isPerimeter =
        wall.min.x <= sky.xMin + 0.05 || wall.max.x >= sky.xMax - 0.05 ||
        wall.min.z <= sky.zMin + 0.05 || wall.max.z >= sky.zMax - 0.05;
      if (isPerimeter) continue;
      const hitsLiftApproach =
        wall.min.x < 4.35 && wall.max.x > 1.95 && wall.min.z < 2.15 && wall.max.z > -2.15;
      assert.ok(!hitsLiftApproach, `${tower.brand.name} ${floors}F Sky solid overlaps lift approach`);
    }
  }
}

function streamTower(tower, tStamp = 1.0, night = 0.4) {
  const door = findFrontDoor(tower);
  p.set(door.x, METROPOLIS.y, door.z + 2.0 * door.side);
  tickAt(0.5, tStamp, night);
  assert.ok(tower.room, `${tower.brand.name} room failed to stream in`);
  trackRoomTextures(tower);
  return door;
}

{
  const door = findFrontDoor(heroBakery);
  p.set(door.x, METROPOLIS.y, door.z + 2.0 * door.side);
  tickAt(0.5, 1.0, 0.2);
  assert.ok(heroBakery.room, 'Hero Bakery room streamed in');
  trackRoomTextures(heroBakery);
  assert.ok(heroBakery.room.featureScreens.length >= 1, `Bakery must have >= 1 featureScreen (got ${heroBakery.room.featureScreens.length})`);
  assert.ok(heroBakery.room.stations.length >= 1, `Bakery must have >= 1 station (got ${heroBakery.room.stations.length})`);
  assert.ok(metro.interact(p), 'Open 1F bakery door');
  tickAt(0.5, 1.5, 0.2);
  // Walk into center of 1F shop
  p.set(METROPOLIS.x + heroBakery.x, METROPOLIS.y + 0.15, METROPOLIS.z + heroBakery.z);
  tickAt(0.2, 1.7, 0.2);
  assert.ok(metro.isIndoor(p), 'Player is indoor inside 1F Hero bakery');
  const f1Y = metro.floorAt(p.x, p.z, p.y);
  assert.ok(f1Y > METROPOLIS.y, `1F floorAt (${f1Y}) > METROPOLIS.y`);
  const shopName1F = metro.shopAt(p);
  assert.ok(shopName1F && shopName1F.includes(heroBakery.brand.name), `shopAt ('${shopName1F}') should contain '${heroBakery.brand.name}'`);
  assert.ok(!metro.inLift(p), '1F shop has no lift');

  // Trigger Bakery bread station -> verify prompt, toast string & HP heal!
  const healSt = heroBakery.room.stations.find((s) => s.heal > 0);
  assert.ok(healSt, 'Bakery must expose a healing bread station (heal > 0)');
  const bakeryOrigin = heroBakery.room.origin;
  p.set(bakeryOrigin.x + healSt.x, bakeryOrigin.y + healSt.y, bakeryOrigin.z + healSt.z);
  const bakeryPrompt = metro.getInteractPrompt(p);
  assert.ok(typeof bakeryPrompt === 'string' && bakeryPrompt.length > 0, `Bakery station prompt expected, got '${bakeryPrompt}'`);
  const mockPlayer = { hp: 60, maxHp: 100 };
  const bakeryToast = metro.interact(p, mockPlayer);
  assert.ok(typeof bakeryToast === 'string' && bakeryToast.length > 0, `Bakery interact should return toast string, got ${typeof bakeryToast}`);
  const expectedHp = Math.min(mockPlayer.maxHp, 60 + healSt.heal);
  assert.equal(mockPlayer.hp, expectedHp, `Bakery bread heal expected HP=${expectedHp}, got ${mockPlayer.hp}`);

  // Test rooftop collider clearance: flying above 5.6m should NOT collide with 1F building walls
  const flyP = new THREE.Vector3(METROPOLIS.x + heroBakery.x, METROPOLIS.y + PODIUM_1F_H + 1.2, METROPOLIS.z + heroBakery.z);
  const beforeX = flyP.x, beforeZ = flyP.z;
  metro.collideWalls(flyP, 0.45, true);
  assert.equal(flyP.x, beforeX, 'Flying above 1F roof (5.6m) clears X collider');
  assert.equal(flyP.z, beforeZ, 'Flying above 1F roof (5.6m) clears Z collider');
}

// 6a2. Test 2F Hero Jewelry ('Emerald Crown Jewelry'): stream in, verify authentic screens/stations & interact toast!
{
  const door = findFrontDoor(heroJewelry);
  p.set(door.x, METROPOLIS.y, door.z + 2.0 * door.side);
  tickAt(0.5, 1.8, 0.4);
  assert.ok(heroJewelry.room, 'Hero Jewelry room streamed in');
  trackRoomTextures(heroJewelry);
  assert.ok(heroJewelry.room.featureScreens.length >= 1, `Jewelry must have >= 1 featureScreen (got ${heroJewelry.room.featureScreens.length})`);
  assert.ok(heroJewelry.room.stations.length >= 1, `Jewelry must have >= 1 station (got ${heroJewelry.room.stations.length})`);
  const jewSt = heroJewelry.room.stations[0];
  const jOrigin = heroJewelry.room.origin;
  p.set(jOrigin.x + jewSt.x, jOrigin.y + jewSt.y, jOrigin.z + jewSt.z);
  assert.ok(metro.isIndoor(p), 'Player inside Hero Jewelry shop at station');
  const jewPrompt = metro.getInteractPrompt(p);
  assert.ok(typeof jewPrompt === 'string' && jewPrompt.length > 0, `Jewelry station prompt expected, got '${jewPrompt}'`);
  const jewToast = metro.interact(p, { hp: 100, maxHp: 100 });
  assert.ok(typeof jewToast === 'string' && jewToast.length > 0, `Jewelry station should return toast string, got ${typeof jewToast}`);
}

// 6a3. Test 4F Hero Karaoke ('Galaxy VIP Karaoke'): verify screens, stations, discoLights, song cycle & partyBoostT!
{
  const door = findFrontDoor(heroKaraoke);
  p.set(door.x, METROPOLIS.y, door.z + 2.0 * door.side);
  tickAt(0.5, 1.9, 0.85);
  assert.ok(heroKaraoke.room, 'Hero Karaoke room streamed in');
  trackRoomTextures(heroKaraoke);
  assert.ok(heroKaraoke.room.featureScreens.length >= 1, `Karaoke must have >= 1 featureScreen (got ${heroKaraoke.room.featureScreens.length})`);
  assert.ok(heroKaraoke.room.stations.length >= 1, `Karaoke must have >= 1 station (got ${heroKaraoke.room.stations.length})`);
  assert.ok(heroKaraoke.room.discoLights.length >= 1, `Karaoke must have >= 1 discoLight (got ${heroKaraoke.room.discoLights.length})`);

  const karaSt = heroKaraoke.room.stations.find((s) => s.screenRole && s.discoBoost)
    || heroKaraoke.room.stations.find((s) => s.screenRole || s.discoBoost)
    || heroKaraoke.room.stations[0];
  assert.ok(karaSt && karaSt.screenRole, 'Karaoke must have a station with screenRole');
  assert.ok(karaSt.discoBoost, 'Karaoke station must have discoBoost');
  const targetScreen = heroKaraoke.room.featureScreens.find((sc) => sc.role === karaSt.screenRole);
  assert.ok(targetScreen, `Karaoke must have a featureScreen matching role '${karaSt.screenRole}'`);

  const kOrigin = heroKaraoke.room.origin;
  p.set(kOrigin.x + karaSt.x, kOrigin.y + karaSt.y, kOrigin.z + karaSt.z);
  assert.ok(metro.isIndoor(p), 'Player inside Hero Karaoke room at station');
  const karaPrompt = metro.getInteractPrompt(p);
  assert.ok(typeof karaPrompt === 'string' && karaPrompt.length > 0, `Karaoke station prompt expected, got '${karaPrompt}'`);
  const beforeVariant = targetScreen.variant;
  const karaToast = metro.interact(p, { hp: 100, maxHp: 100 });
  assert.ok(typeof karaToast === 'string' && karaToast.length > 0, `Karaoke interact should return toast string, got ${typeof karaToast}`);
  assert.equal(targetScreen.variant, (beforeVariant + 1) % 5, 'Karaoke interact cycles featureScreen.variant');
  assert.ok(heroKaraoke.room.partyBoostT > 0, `Karaoke interact triggers partyBoostT > 0 (got ${heroKaraoke.room.partyBoostT})`);

  // Advance update loop while disco partyBoostT is active & verify 0 NaN matrices across loaded rooms!
  tickAt(0.25, 2.15, 0.9);
  tickAt(0.25, 2.4, 0.9);
  let roomNanCount = 0;
  metro.root.traverse((obj) => {
    if (obj.isInstancedMesh) {
      const arr = obj.instanceMatrix.array;
      const lim = obj.count * 16;
      for (let i = 0; i < lim; i++) if (!Number.isFinite(arr[i])) roomNanCount++;
    }
  });
  assert.equal(roomNanCount, 0, `Found ${roomNanCount} NaN matrices after loading Hero interiors & disco update`);

  // Verify Karaoke 4F Penthouse Sky Suite (screens, stations, discoLights, song cycle & partyBoostT!)
  assertTowerClearanceAndIntegrity(heroKaraoke);
  const kSkyY = heroKaraoke._spec.sky.y;
  const kSkyScreens = heroKaraoke.room.featureScreens.filter((sc) => sc.y >= kSkyY - 0.1);
  const kSkyStations = heroKaraoke.room.stations.filter((st) => st.floor === 4);
  const kSkyDisco = heroKaraoke.room.discoLights.filter((dl) => dl.y >= kSkyY - 0.1);
  assert.ok(kSkyScreens.length >= 1, `Karaoke 4F Penthouse must have >= 1 featureScreen (got ${kSkyScreens.length})`);
  assert.ok(kSkyStations.length >= 1, `Karaoke 4F Penthouse must have >= 1 station with floor===4 (got ${kSkyStations.length})`);
  assert.ok(kSkyDisco.length >= 1, `Karaoke 4F Penthouse must have >= 1 discoLight (got ${kSkyDisco.length})`);
  const kSkySt = kSkyStations.find((s) => s.discoBoost && s.screenRole) || kSkyStations[0];
  p.set(kOrigin.x + kSkySt.x, kOrigin.y + kSkySt.y, kOrigin.z + kSkySt.z);
  assert.ok(metro.isIndoor(p), 'Player indoor in Karaoke 4F Penthouse');
  const kSkyFloorY = metro.floorAt(p.x, p.z, p.y);
  assert.ok(Math.abs(kSkyFloorY - (kOrigin.y + kSkyY)) < 0.25, `Karaoke 4F floorAt mismatch: ${kSkyFloorY}`);
  const kSkyPrompt = metro.getInteractPrompt(p);
  assert.ok(typeof kSkyPrompt === 'string' && kSkyPrompt.length > 0, `Karaoke 4F prompt expected, got '${kSkyPrompt}'`);
  heroKaraoke.room.partyBoostT = 0;
  const kSkyToast = metro.interact(p, { hp: 100, maxHp: 100 });
  assert.ok(typeof kSkyToast === 'string' && kSkyToast.length > 0, 'Karaoke 4F interact returns toast');
  assert.ok(heroKaraoke.room.partyBoostT > 0, 'Karaoke 4F interact boosts disco partyBoostT');
}

// 6a4. Test 20F Hero Hotel ('Skycrest Grand Hotel'): 1F lobby + 2F Guest Bedrooms/Bathrooms + 20F Presidential Penthouse!
{
  streamTower(heroHotel, 2.5, 0.6);
  assertTowerClearanceAndIntegrity(heroHotel);
  const hOrigin = heroHotel.room.origin;
  const hSkyY = heroHotel._spec.sky.y;

  // 1F Lobby check
  p.set(hOrigin.x, hOrigin.y, hOrigin.z);
  assert.ok(metro.isIndoor(p), 'Player indoor in Hotel 1F lobby');
  assert.ok(metro.shopAt(p)?.includes('Skycrest Grand Hotel'), 'Hotel 1F shopAt matches brand');

  // 2F Guest Bedrooms & En-Suite Bathrooms check
  const h2FStations = heroHotel.room.stations.filter((st) => st.floor === 2);
  const h2FHeal = h2FStations.find((st) => st.heal > 0);
  assert.ok(h2FStations.length >= 1, `Hotel 2F must have >= 1 station (got ${h2FStations.length})`);
  assert.ok(h2FHeal, 'Hotel 2F Guest Bedroom Suite must have [E] Rest station with heal > 0');
  p.set(hOrigin.x + h2FHeal.x, hOrigin.y + h2FHeal.y, hOrigin.z + h2FHeal.z);
  assert.ok(metro.isIndoor(p), 'Player indoor at Hotel 2F Guest Bedroom Rest station');
  const h2FPrompt = metro.getInteractPrompt(p);
  assert.ok(typeof h2FPrompt === 'string' && h2FPrompt.length > 0, `Hotel 2F Rest prompt expected, got '${h2FPrompt}'`);
  const hp2F = { hp: 40, maxHp: 100 };
  const h2FToast = metro.interact(p, hp2F);
  assert.ok(typeof h2FToast === 'string' && h2FToast.length > 0, 'Hotel 2F Rest returns toast');
  assert.equal(hp2F.hp, Math.min(100, 40 + h2FHeal.heal), `Hotel 2F Rest healed HP to ${hp2F.hp}`);

  // 20F Presidential Penthouse Suite & Spa Bathroom check
  const h20Screens = heroHotel.room.featureScreens.filter((sc) => sc.y >= hSkyY - 0.1);
  const h20Stations = heroHotel.room.stations.filter((st) => st.floor === 20);
  const h20Heal = h20Stations.find((st) => st.heal >= 50);
  assert.ok(h20Screens.length >= 1, `Hotel 20F Penthouse must have >= 1 featureScreen (got ${h20Screens.length})`);
  assert.ok(h20Stations.length >= 1, `Hotel 20F Penthouse must have >= 1 station with floor===20 (got ${h20Stations.length})`);
  assert.ok(h20Heal, 'Hotel 20F Presidential Penthouse must have [E] Rest station with heal >= 50');

  const h20FloorY = metro.floorAt(hOrigin.x + h20Heal.x, hOrigin.z + h20Heal.z, hOrigin.y + hSkyY);
  assert.ok(Math.abs(h20FloorY - (hOrigin.y + hSkyY)) < 0.25, `Hotel 20F floorAt mismatch: ${h20FloorY} vs ${(hOrigin.y + hSkyY).toFixed(2)}`);
  p.set(hOrigin.x + h20Heal.x, h20FloorY, hOrigin.z + h20Heal.z);
  assert.ok(metro.isIndoor(p), 'Player indoor in Hotel 20F Presidential Penthouse');
  assert.ok(metro.shopAt(p)?.includes('Floor 20/20'), `Hotel 20F shopAt should show Floor 20/20, got '${metro.shopAt(p)}'`);
  const h20Prompt = metro.getInteractPrompt(p);
  assert.ok(typeof h20Prompt === 'string' && h20Prompt.length > 0, `Hotel 20F Penthouse prompt expected, got '${h20Prompt}'`);
  const hp20 = { hp: 30, maxHp: 100 };
  const h20Toast = metro.interact(p, hp20);
  assert.ok(typeof h20Toast === 'string' && h20Toast.length > 0, 'Hotel 20F Penthouse Rest returns toast');
  assert.equal(hp20.hp, Math.min(100, 30 + h20Heal.heal), `Hotel 20F Penthouse Rest healed HP to ${hp20.hp}`);
}

// 6a5. Test 12F Hero Clinic ('White Lotus International Hospital'): 2F Ward + 12F Sky Recovery Suite (+80 HP)!
{
  streamTower(heroClinic, 2.7, 0.3);
  assertTowerClearanceAndIntegrity(heroClinic);
  const cOrigin = heroClinic.room.origin;
  const cSkyY = heroClinic._spec.sky.y;
  const c2Heal = heroClinic.room.stations.find((st) => st.floor === 2 && st.heal > 0);
  const c12Heal = heroClinic.room.stations.find((st) => st.floor === 12 && st.heal >= 60);
  const c12Screens = heroClinic.room.featureScreens.filter((sc) => sc.y >= cSkyY - 0.1);
  assert.ok(c2Heal, 'Clinic 2F Ward must have [E] healing station');
  assert.ok(c12Heal, 'Clinic 12F Sky Recovery Suite must have [E] recovery station with heal >= 60');
  assert.ok(c12Screens.length >= 1, 'Clinic 12F Sky Recovery Suite must have >= 1 featureScreen');

  p.set(cOrigin.x + c2Heal.x, cOrigin.y + c2Heal.y, cOrigin.z + c2Heal.z);
  const hpC2 = { hp: 30, maxHp: 100 };
  assert.ok(typeof metro.interact(p, hpC2) === 'string', 'Clinic 2F Ward interact returns toast');
  assert.equal(hpC2.hp, Math.min(100, 30 + c2Heal.heal), 'Clinic 2F Ward heals HP');

  p.set(cOrigin.x + c12Heal.x, cOrigin.y + c12Heal.y, cOrigin.z + c12Heal.z);
  assert.ok(metro.isIndoor(p), 'Player indoor in Clinic 12F Sky Recovery Suite');
  const hpC12 = { hp: 15, maxHp: 100 };
  assert.ok(typeof metro.interact(p, hpC12) === 'string', 'Clinic 12F Recovery interact returns toast');
  assert.equal(hpC12.hp, Math.min(100, 15 + c12Heal.heal), 'Clinic 12F Recovery heals HP (+80)');
}

// 6a6. Test Fashion Flagship (Fitting Rooms + WC + Sky Runway): screens, stations & [E] interactions!
{
  const fashionTower = towers.find((t) => t.brand.category === 'fashion' && t.floors >= 3)
    || towers.find((t) => t.brand.category === 'fashion' && t.floors >= 2);
  assert.ok(fashionTower, 'Found multi-storey Fashion tower');
  streamTower(fashionTower, 2.9, 0.4);
  assertTowerClearanceAndIntegrity(fashionTower);
  const fOrigin = fashionTower.room.origin;
  assert.ok(fashionTower.room.featureScreens.length >= 1, 'Fashion must have >= 1 featureScreen');
  assert.ok(fashionTower.room.stations.length >= 2, `Fashion must have >= 2 stations (fitting room + boutique/sky), got ${fashionTower.room.stations.length}`);
  const fSt = fashionTower.room.stations.find((s) => s.prompt && /Try On|Outfit|Runway|Mirror|Couture/i.test(s.prompt))
    || fashionTower.room.stations[0];
  p.set(fOrigin.x + fSt.x, fOrigin.y + fSt.y, fOrigin.z + fSt.z);
  assert.ok(metro.isIndoor(p), 'Player indoor in Fashion boutique at station');
  assert.ok(typeof metro.getInteractPrompt(p) === 'string', 'Fashion station prompt present');
  assert.ok(typeof metro.interact(p, { hp: 80, maxHp: 100 }) === 'string', 'Fashion station interact returns toast');
}

// 6b. Test 26F Hero Tower: stream in, enter lobby, ride Express Lift 1F -> 2F -> Top N -> 1F!
{
  const door = findFrontDoor(hero26F);
  p.set(door.x, METROPOLIS.y, door.z + 2.0 * door.side);
  tickAt(0.5, 2.0, 0.8);
  assert.ok(metro.interact(p), 'Open 26F tower door');
  tickAt(0.5, 2.5, 0.8);

  const cx = METROPOLIS.x + hero26F.x;
  const cz = METROPOLIS.z + hero26F.z;
  const baseFloorY = metro.floorAt(cx, cz);
  assert.ok(baseFloorY > METROPOLIS.y, '26F lobby floorAt > METROPOLIS.y');

  p.set(cx, baseFloorY, cz);
  tickAt(0.1, 2.6, 0.8);
  assert.ok(metro.isIndoor(p), 'Player is indoor in 26F lobby');
  const shopName26 = metro.shopAt(p);
  assert.ok(shopName26 && shopName26.includes(hero26F.brand.name), `shopAt ('${shopName26}') should contain '${hero26F.brand.name}'`);

  // Call lift from lobby (doors start closed), wait for doors to slide open, then step inside cabin (x >= 5)
  p.set(cx + 3.2, baseFloorY, cz);
  const callPrompt = metro.getInteractPrompt(p);
  assert.ok(callPrompt && callPrompt.includes('Call Elevator'), `Expected lift call prompt, got '${callPrompt}'`);
  assert.ok(metro.interact(p), 'Call lift on 1F');
  for (let step = 0; step < 12; step++) metro.update(0.1, 2.7 + step * 0.1, p, 0.8);

  // Step inside the lift cabin (local x = 6.5 is dead center of cabin [4.4..8.76])
  p.set(cx + 6.5, baseFloorY, cz);
  assert.ok(metro.inLift(p), 'Player inside lift cabin of 26F Hero tower');

  const rideLiftOnce = (label) => {
    const startY = p.y;
    const prompt = metro.getInteractPrompt(p);
    assert.ok(prompt && prompt.includes('Elevator'), `Lift prompt present before ${label}: '${prompt}'`);
    assert.ok(metro.interact(p), `Trigger lift ride: ${label} (prompt='${prompt}')`);
    for (let step = 0; step < 90; step++) {
      metro.update(0.1, 4.0 + step * 0.1, p, 0.85);
    }
    assert.ok(Math.abs(p.y - startY) > 2.0, `Lift moved on ${label}: ${startY.toFixed(2)} -> ${p.y.toFixed(2)}`);
    return p.y;
  };

  // Ride 1F -> 2F
  const y2F = rideLiftOnce('1F -> 2F');
  assert.ok(Math.abs(y2F - (baseFloorY + 4.8)) < 0.25, `2F elevation expected ~${(baseFloorY + 4.8).toFixed(2)}, got ${y2F.toFixed(2)}`);
  assert.ok(metro.isIndoor(p), 'Still indoor on 2F');

  // Ride 2F -> Top Sky Floor (Floor N)
  const expectedTopY = baseFloorY + (hero26F.h - UPPER_FLOOR_H);
  const yTop = rideLiftOnce(`2F -> ${hero26F.floors}F`);
  assert.ok(Math.abs(yTop - expectedTopY) < 0.6, `Top floor (${hero26F.floors}F) elevation expected ~${expectedTopY.toFixed(2)}, got ${yTop.toFixed(2)}`);
  assert.ok(yTop - METROPOLIS.y > 45, `Top floor of ${hero26F.floors}F tower is > 45m above base (got ${(yTop - METROPOLIS.y).toFixed(1)}m)`);
  assert.ok(metro.isIndoor(p), `isIndoor(p) true at Floor ${hero26F.floors} (> 45m)!`);

  // Verify sky-floor wall collision keeps player inside panoramic lounge at > 45m
  const cpTop = metro.checkpoint(p);
  assert.equal(cpTop.storey, hero26F.floors, `checkpoint().storey === ${hero26F.floors}`);
  const restoredTopY = metro.restoreFloor(p.x, p.z, cpTop.storey);
  assert.ok(Math.abs(restoredTopY - yTop) < 0.6, 'restoreFloor restores exact top floor elevation');

  // Step out into sky lounge and push against wall to confirm collideWalls clamps cleanly
  const skyProbe = new THREE.Vector3(cx, yTop, cz);
  assert.ok(metro.isIndoor(skyProbe), 'Sky lounge center is indoor');
  assertTowerClearanceAndIntegrity(hero26F);
  trackRoomTextures(hero26F);

  // Verify 26F Tech Quantum Boardroom screen + [E] Quantum AI Core interaction!
  const t26SkyY = hero26F._spec.sky.y;
  const t26Screens = hero26F.room.featureScreens.filter((sc) => sc.y >= t26SkyY - 0.1);
  const t26Stations = hero26F.room.stations.filter((st) => st.floor === hero26F.floors);
  assert.ok(t26Screens.length >= 1, `Tech ${hero26F.floors}F Quantum Boardroom must have >= 1 featureScreen`);
  assert.ok(t26Stations.length >= 1, `Tech ${hero26F.floors}F Quantum Boardroom must have >= 1 station with floor===${hero26F.floors}`);
  const t26St = t26Stations[0];
  const t26Origin = hero26F.room.origin;
  const t26Probe = new THREE.Vector3(t26Origin.x + t26St.x, t26Origin.y + t26St.y, t26Origin.z + t26St.z);
  assert.ok(metro.isIndoor(t26Probe), `Player indoor at Tech ${hero26F.floors}F Quantum station`);
  const t26Prompt = metro.getInteractPrompt(t26Probe);
  assert.ok(typeof t26Prompt === 'string' && t26Prompt.length > 0, `Tech ${hero26F.floors}F prompt expected, got '${t26Prompt}'`);
  const t26Toast = metro.interact(t26Probe, { hp: 90, maxHp: 100 });
  assert.ok(typeof t26Toast === 'string' && t26Toast.length > 0, `Tech ${hero26F.floors}F Quantum station interact returns toast`);

  const wallProbe = new THREE.Vector3(cx, yTop, cz);
  for (let s = 0; s < 160; s++) {
    wallProbe.z += 0.2;
    metro.collideWalls(wallProbe, 0.45, false);
  }
  assert.ok(wallProbe.z - cz < hero26F.d * 0.5 + 1.0, `Sky lounge wall collision clamped player (dz=${(wallProbe.z - cz).toFixed(2)})`);

  // Ride Top N -> 1F
  const yBack1F = rideLiftOnce(`${hero26F.floors}F -> 1F`);
  assert.ok(Math.abs(yBack1F - baseFloorY) < 0.25, `Returned cleanly to 1F (${yBack1F.toFixed(2)} vs ${baseFloorY.toFixed(2)})`);
}

// 6c. Sweep ALL 20 Categories (1F, 2F, & Top Sky Floor N): screens, stations, sky floor tags, clearance & 0 NaN!
let verifiedSkyCategories = 0;
{
  let sweepT = 12.0;
  for (const catKey of allCatKeys) {
    // Prefer a >=3F tower so we verify 1F + 2F + Top Sky Floor N for every category that has >=3F buildings
    const rep = towers.find((t) => t.brand.category === catKey && t.floors >= 3)
      || towers.find((t) => t.brand.category === catKey && t.floors >= 2)
      || towers.find((t) => t.brand.category === catKey);
    assert.ok(rep, `Representative tower missing for category '${catKey}'`);
    sweepT += 0.35;
    streamTower(rep, sweepT, 0.5);
    assertTowerClearanceAndIntegrity(rep);
    assert.ok(rep.room.featureScreens.length >= 1, `[${catKey}] must have >= 1 featureScreen`);
    assert.ok(rep.room.stations.length >= 1, `[${catKey}] must have >= 1 station`);
    if (rep.floors >= 3 && rep._spec.sky) {
      verifiedSkyCategories++;
      const skyY = rep._spec.sky.y;
      const skySts = rep.room.stations.filter((st) => st.floor === rep.floors);
      const skyScs = rep.room.featureScreens.filter((sc) => sc.y >= skyY - 0.1);
      assert.ok(skySts.length >= 1, `[${catKey}] ${rep.floors}F Sky Floor must have >= 1 station tagged floor=${rep.floors}`);
      assert.ok(skyScs.length >= 1, `[${catKey}] ${rep.floors}F Sky Floor must have >= 1 featureScreen`);
    }
  }
  assert.equal(verifiedSkyCategories, 20, `Expected Sky Floor verified across all 20/20 categories, got ${verifiedSkyCategories}`);
}

// 6d. Village Houses Architectural Completeness (all 7 enterable Sakura Village buildings)
let villageHouseCount = 0;
{
  const vScene = new THREE.Scene();
  const village = buildAnimeVillage({
    THREE,
    scene: vScene,
    heightAt: () => 1.5,
    groundY: () => 1.5,
    WATER_Y: -1.2,
  });
  villageHouseCount = village.enterableHouses.length;
  assert.ok(villageHouseCount >= 7, `Expected >= 7 enterable village buildings, got ${villageHouseCount}`);

  let villageNan = 0;
  village.group.traverse((obj) => {
    if (obj.isInstancedMesh) {
      const arr = obj.instanceMatrix.array;
      const lim = obj.count * 16;
      for (let i = 0; i < lim; i++) if (!Number.isFinite(arr[i])) villageNan++;
    }
  });
  assert.equal(villageNan, 0, `Found ${villageNan} NaN matrices in Village scene`);

  let villageDoorsVerified = 0;
  for (const h of village.enterableHouses) {
    const fh1 = village.floorHeightAt(h.x, h.z, h.floor1Y);
    assert.ok(Number.isFinite(fh1) && Math.abs(fh1 - h.floor1Y) < 0.8, `Village house '${h.name}' 1F floorHeightAt invalid: ${fh1} vs ${h.floor1Y}`);
    const resolved = village.houseAt(h.x, h.z, h.floor1Y);
    assert.ok(resolved >= 0, `Village house '${h.name}' houseAt returned ${resolved}`);
    if (h.twoStory && Number.isFinite(h.floor2Y)) {
      const fh2 = village.floorHeightAt(h.x, h.z, h.floor2Y);
      assert.ok(Number.isFinite(fh2) && fh2 >= h.floor1Y, `Village house '${h.name}' 2F floorHeightAt invalid: ${fh2}`);
    }
    if (h.doorPos) {
      const doorVec = new THREE.Vector3(h.doorPos.x, h.doorPos.y, h.doorPos.z);
      const doorPrompt = village.getInteractPrompt(doorVec);
      assert.ok(typeof doorPrompt === 'string' && doorPrompt.length > 0, `Village house '${h.name}' door prompt missing`);
      assert.ok(village.interact(doorVec), `Village house '${h.name}' door interact failed`);
      villageDoorsVerified++;
    }
  }
  assert.ok(villageDoorsVerified >= 6, `Expected >= 6 sliding village house doors verified, got ${villageDoorsVerified}`);
  village.dispose();
}

// 7. Static Shader Safety Scan: ZERO unsafe pow( across city & village modules
const shaderFiles = [
  'src/world/city_metropolis.js',
  'src/world/city_brands.js',
  'src/world/city_storefronts.js',
  'src/world/metro_storeys.js',
  'src/world/metro_room_modules.js',
  'src/world/metro_shop_interiors.js',
  'src/world/village.js',
];
for (const rel of shaderFiles) {
  const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
  const re = /(?<!Math\.)\bpow\s*\(([^,]+)/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const arg = m[1].trim();
    assert.ok(
      arg.startsWith('max('),
      `Unsafe GLSL pow( detected in ${rel}: pow(${arg}, ...)`
    );
  }
}

// 8. Clean disposal & ZERO leaked CanvasTextures on unload/dispose
p.set(0, 0, 0);
metro.update(0.1, 20, p, 0);
metro.dispose();
assert.ok(trackedCanvasTex.size >= 3, `Expected >= 3 tracked feature CanvasTextures across Hero shops, got ${trackedCanvasTex.size}`);
assert.equal(
  disposedCanvasTex.size,
  trackedCanvasTex.size,
  `Leaked CanvasTextures detected on unload/dispose: disposed ${disposedCanvasTex.size}/${trackedCanvasTex.size}`
);

console.log(
  `PASS test_city_brands: ${towers.length} towers (${stats.uniqueBrands} unique brands, ` +
  `${stats.categories} categories, floors ${stats.floorRange[0]}F..${stats.floorRange[1]}F, ` +
  `1F=${count1F}/2F=${count2F}/>=3F=${count3Plus}), ${bridges.length} snapped skybridges, ` +
  `storefrontDC=${stats.storefrontDC} (${stats.storefrontProps} props), totalMetroDC=${totalDrawCalls}, ` +
  `0 NaN matrices, 0 unsafe pow(), ALL ${verifiedSkyCategories}/20 category Sky Floors + Hero Bakery/Jewelry/Karaoke(4F)/Clinic(2F+12F)/Fashion/Hotel(1F+2F+20F)/Tech(26F) verified, ` +
  `${villageHouseCount} enterable Village Houses verified, ` +
  `${disposedCanvasTex.size}/${trackedCanvasTex.size} CanvasTextures disposed (0 leaks)!`
);
