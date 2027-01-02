// node scripts/test_metro.mjs — no renderer, network or external dependencies.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const url = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url).href;
const hooks = registerHooks({
  resolve(id, ctx, next) {
    return id === 'three' ? { url, shortCircuit: true } : next(id, ctx);
  },
});
const THREE = await import('three');
const { buildMetropolis } = await import('../src/world/city_metropolis.js');
const { METROPOLIS: city } = await import('../src/world/world_map.js');
hooks.deregister();

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff, 54, 155);
const metro = buildMetropolis({ THREE, scene, city, quality: 0, groundY: () => city.y,
  extraKeeps: [{ x: city.x - 460, z: city.z - 460, r: 345 }] });
assert.equal(metro.entrances.length, metro.stats.towers * 2);
assert.equal(new Set(metro.entrances.map(d => d.name)).size, metro.stats.towers);
const p = new THREE.Vector3();
const tick = () => metro.update(0.5, 0, p);
// Count the actual window rows sent to the GPU, including the distant shopfront.
// This must run before streaming hides the near podium instances.
const visibleRows = new Map();
let blockMap;
for (const mesh of metro.root.children) {
  const meta = mesh.geometry?.getAttribute('aFacadeMeta');
  if (!meta) continue;
  const shader = { vertexShader: '', fragmentShader: '', uniforms: {} };
  mesh.material.onBeforeCompile(shader);
  blockMap ??= shader.uniforms.uBlocks.value;
  assert.equal(shader.uniforms.uBlocks.value, blockMap, 'one shared map for all tower types');
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const m = matrix.elements;
    const tower = metro.getBuildingAt(city.x + m[12], city.z + m[14]);
    assert.ok(tower);
    const rows = meta.getX(i);
    if (m[13] === 0) assert.equal(rows, Math.min(2, tower.floors));
    else {
      assert.equal(m[13], 11);
      assert.equal(m[5], rows * 4);
      assert.equal(m[13] + m[5], tower.h);
      for (const fraction of tower.setbacks || []) {
        assert.ok(Math.abs(rows * fraction - Math.round(rows * fraction)) < 1e-5);
      }
    }
    visibleRows.set(tower, (visibleRows.get(tower) || 0) + rows);
  }
}
for (const t of metro.towers) assert.equal(visibleRows.get(t), t.floors, t.brand.name);
const lots = blockMap.image.data;
assert.equal(lots.filter((h, i) => i % 8 === 7 && h > 0).length, metro.towers.length);
for (const t of metro.towers) {
  const i = ((Math.floor(t.z / 64) + 16) * 32 + Math.floor(t.x / 64) + 16) * 8;
  assert.equal(lots[i + 7], Math.fround(t.h));
  assert.equal(lots[i + 2], Math.fround(t.pw / 2));
  assert.equal(lots[i + 3], Math.fround(t.pd / 2));
  for (const b of t.balconies ?? []) {
    assert.ok(b.y > 15 && b.y < t.h && b.width > 3 && b.depth >= 1.35);
    assert.ok(Number.isFinite(b.x + b.z + b.yaw));
  }
}
let disposed = 0;
blockMap.addEventListener('dispose', () => disposed++);
console.log('PASS: exterior window rows, setbacks and roof elevations');
const facades = metro.root.children.filter(m => m.geometry?.getAttribute('aFacadeMeta'));
const facadeCount = () => facades.reduce((n,m) => n + m.count, 0);
const totalFacades = facadeCount();
tick();
assert.ok(facadeCount() < totalFacades * 0.1, 'distant city culled from spawn');
const nearSpawn = facadeCount();
scene.fog.far = 2600;
tick();
assert.equal(facadeCount(), totalFacades, 'wide skyline restored after changing fog distance');
scene.fog.far = 155;
tick();
assert.equal(facadeCount(), nearSpawn);
for (const mesh of facades) {
  const meta = mesh.geometry.getAttribute('aFacadeMeta');
  for (let i = 0; i < mesh.count; i++) {
    const m = mesh.instanceMatrix.array, at = i * 16;
    const tower = metro.getBuildingAt(city.x + m[at + 12], city.z + m[at + 14]);
    assert.equal(meta.getX(i), m[at + 13] === 0 ? Math.min(2, tower.floors) : tower.upperFloors);
  }
}
console.log('PASS: tower batches shrink and restore with matching facade data');
for (const door of metro.entrances) {
  const { x, z, side } = door;
  p.set(x, city.y, z + 2 * side);
  tick();
  assert.match(metro.getInteractPrompt(p), /^Open Door/);
  for (let i = 0; i < 20; i++) {
    p.z -= 0.15 * side;
    metro.collideWalls(p);
  }
  assert.ok((p.z - z) * side > 0.5, 'closed door blocks entry');
  assert.ok(metro.interact(p));
  tick();
  assert.equal(door.progress, 1);
  const { meshes } = metro.getBuildingAt(x,z).room;
  assert.equal(door.moving.filter(m => m.style === 'window').length, 2);
  for (const { style, i } of door.moving) {
    const data = meshes[style].instanceMatrix.array;
    const clearance = Math.abs(data[i*16+12]) - data[i*16]/2;
    assert.ok(clearance >= 2, 'both handles, glass and markings clear the opening');
  }
  assert.ok(!metro.isIndoor(p));
  p.z = z;
  assert.ok(!metro.interact(p), 'no closing on an occupied threshold');
  for (let i = 0; i < 20; i++) {
    p.z -= 0.1 * side;
    metro.collideWalls(p);
  }
  assert.ok(metro.isIndoor(p));
  assert.ok(metro.floorAt(p.x, p.z) > city.y);
  assert.match(metro.getInteractPrompt(p), /^Close Door/);
  const focus = p.clone();
  focus.y += 1.4;
  const eye = focus.clone();
  eye.z += side * 5;
  metro.constrainCamera(eye, focus, 1);
  assert.ok((eye.z - z) * side > 2, 'open doorway clears camera');
  assert.ok(metro.interact(p));
  tick();
  metro.constrainCamera(eye, focus, 1);
  assert.ok((eye.z - z) * side < 0, 'closed door stops camera');
  for (let i = 0; i < 20; i++) {
    p.z += 0.15 * side;
    metro.collideWalls(p);
  }
  assert.ok((p.z - z) * side < -0.5, 'closed door blocks exit');
  assert.ok(metro.interact(p));
  tick();
  for (let i = 0; i < 25; i++) {
    p.z += 0.1 * side;
    metro.collideWalls(p);
  }
  assert.ok(!metro.isIndoor(p));
  assert.ok(metro.interact(p));
  tick();
  assert.equal(door.progress, 0);
}
// Verify two independent vertical routes and the empty-shaft barrier in every lot.
const upstairs = new Set();
let served = 0;
for (let i = 0; i < metro.entrances.length; i += 2) {
  const { x, z, floors } = metro.entrances[i];
  const tower = metro.towers[i / 2];
  const center = (z + metro.entrances[i + 1].z) / 2;
  const base = metro.floorAt(x, center);
  p.set(x - 6.4, base, center + 6);
  tick();
  assert.equal(tower.brand.floorDirectory.length, floors);
  served++;
  if (floors === 1) {
    assert.equal(tower.room.lift, null);
    assert.equal(metro.floorAt(x - 6.4, center, base), base);
    continue;
  }
  assert.equal(tower.room.lift.stops.length, floors);
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 120; j++) {
      p.z += dir * 0.1;
      metro.collideWalls(p);
      const y = metro.floorAt(p.x, p.z, p.y);
      assert.ok(Math.abs(p.y - y) < 0.07, 'continuous rise at stair landing');
      p.y = y;
    }
    assert.ok(Math.abs(p.y - base - (dir < 0 ? 4.8 : 0)) < 1e-5);
    if (dir < 0) {
      upstairs.add(metro.shopAt(p));
      assert.equal(metro.restoreFloor(p.x, p.z, metro.checkpoint(p).storey), p.y);
    }
  }
  // Leave the cabin downstairs and call it from above.
  p.set(x + 2.5, base + 4.8, center);
  for (let j = 0; j < 25; j++) { p.x += 0.1; metro.collideWalls(p); }
  assert.ok(p.x < x + 4);
  assert.match(metro.getInteractPrompt(p), /Call Elevator · Floor 2/);
  assert.ok(metro.interact(p));
  for (let j = 0; j < 7; j++) tick();
  for (let j = 0; j < 26; j++) { p.x += 0.1; metro.collideWalls(p); }
  assert.ok(metro.inLift(p));
  assert.match(metro.getInteractPrompt(p), floors > 2 ? /Select Floor/ : /Go down to Floor 1/);
  assert.ok(metro.interact(p, null, 1));
  assert.ok(!metro.interact(p), 'busy lift ignores duplicate input');
  let prev = p.y;
  for (let j = 0; j < 37; j++) {
    metro.update(0.1, j / 10, p);
    assert.ok(p.y <= prev && prev - p.y < 0.36, 'cabin motion is continuous');
    assert.equal(metro.floorAt(p.x, p.z, p.y), p.y);
    prev = p.y;
  }
  assert.equal(p.y, base);
  const cp = metro.checkpoint(p);
  assert.ok(cp.x < x + 4 && cp.storey === 1, 'resume safely outside cabin');
  assert.match(metro.getInteractPrompt(p), floors > 2 ? /Select Floor/ : /Go up to Floor 2/);
  served++;
  if (floors === 2) continue;
  const panel = metro.liftPanelAt(p);
  assert.equal(panel.current, 1);
  for (const invalid of [0, 1, 2.5, floors + 1]) assert.equal(metro.interact(p, null, invalid), false);
  for (let f = 3; f <= floors; f++) {
    const expected = base + 11 + (f - 3) * 4;
    assert.equal(panel.stops[f - 1].label, tower.brand.floorDirectory[f - 1].label);
    assert.ok(metro.interact(p, null, f));
    assert.equal(metro.checkpoint(p).storey, f);
    for (let j = 0; j < 12; j++) tick();
    assert.equal(metro.liftPanelAt(p).current, f);
    assert.ok(Math.abs(p.y - expected) < 1e-6);
    for (let j = 0; j < 38; j++) { p.x -= 0.1; metro.collideWalls(p); }
    assert.ok(!metro.inLift(p) && metro.isIndoor(p));
    assert.ok(metro.shopAt(p).startsWith(`Floor ${f}/${floors}`));
    assert.equal(metro.floorAt(p.x, p.z, p.y + 1.8), p.y);
    assert.equal(metro.checkpoint(p).storey, f);
    assert.equal(metro.restoreFloor(p.x, p.z, f), p.y);
    if (f < floors) {
      assert.equal(tower.room.middle.level.floor, f);
      assert.ok(tower.room.stations.some(st => st.floor === f));
      assert.ok(tower.room.middle.group.children.length > 5);
      const level = tower.room.middle.level;
      const probe = new THREE.Vector3(x + level.xMin + .15, p.y, center + 1.1);
      metro.collideWalls(probe);
      assert.ok(probe.x - x > level.xMin + .4,
        `glass wall on ${tower.brand.name} ${f}F, minX=${level.xMin}, got ${probe.x - x}, ${probe.z - center}`);
    }
    for (let j = 0; j < 38; j++) { p.x += 0.1; metro.collideWalls(p); }
    assert.ok(metro.inLift(p));
    served++;
  }
}
assert.equal(upstairs.size, metro.towers.filter(t => t.floors >= 2).length);
assert.equal(served, metro.towers.reduce((n, t) => n + t.floors, 0));
console.log('PASS:', served, 'floors served and identified');
console.log('PASS: staircases, lift calls, rides and floor checkpoints');
// A fresh restore must work before a frame update, with a newly streamed lift.
const highRise = metro.towers.find(t => t.floors === 26);
const hx = city.x + highRise.x + 2.7, hz = city.z + highRise.z;
p.set(hx, metro.restoreFloor(hx, hz, 14), hz);
const saved = metro.checkpoint(p);
assert.equal(saved.storey, 14);
p.set(0, 0, 0);
tick();
assert.equal(highRise.room, null);
assert.equal(metro.restoreFloor(saved.x, saved.z, saved.storey), city.y + .085 + 55);
assert.equal(highRise.room.middle.level.floor, 14);
assert.equal(highRise.room.lift.currentFloor, 14);
p.set(hx, city.y + .085 + 55, hz);
tick();
p.set(0, 0, 0);
tick();
assert.equal(metro.root.children.length, metro.stats.meshes);
const hotel = metro.towers.findIndex(t => t.brand.category === 'hotel');
const door = metro.entrances[hotel * 2];
p.set(door.x, city.y + 0.085, (door.z + metro.entrances[hotel * 2 + 1].z) / 2);
tick();
const hotelRoom = metro.towers[hotel].room;
for (const kind of ['bed', 'seat']) {
  const st = hotelRoom.stations.find(s => s.rest?.kind === kind);
  const o = hotelRoom.origin;
  const player = { hp: 25, maxHp: 100 };
  p.set(o.x + st.x, o.y + st.y, o.z + st.z);
  metro.collideWalls(p);
  assert.equal(metro.getInteractPrompt(p), st.prompt);
  let target;
  assert.ok(metro.interact(p, player, undefined, value => { target = value; return true; }));
  assert.equal(target.kind, kind);
  assert.equal(target.x, o.x + st.rest.x);
  assert.equal(target.y, o.y + st.y + st.rest.height);
  assert.equal(target.z, o.z + st.rest.z);
  assert.equal(player.hp, 25 + (st.heal || 0));
}
console.log('PASS: indoor sofa and hotel bed interaction at correct floor heights');
metro.dispose();
assert.equal(disposed, 1, 'shared reflection map released once');
console.log('PASS:', metro.stats.towers, 'towers,', metro.entrances.length, 'two-way entrances');
