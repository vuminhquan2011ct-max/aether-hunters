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

const metro = buildMetropolis({ THREE, city, quality: 0, groundY: () => city.y,
  extraKeeps: [{ x: city.x - 460, z: city.z - 460, r: 345 }] });
assert.equal(metro.entrances.length, metro.stats.towers * 2);
assert.equal(new Set(metro.entrances.map(d => d.name)).size, 4);
const p = new THREE.Vector3();
const tick = () => metro.update(0.5, 0, p);
for (const door of metro.entrances) {
  const { x, z, side } = door;
  p.set(x, city.y, z + 2 * side);
  tick();
  assert.match(metro.getInteractPrompt(p), /^Mở cửa/);
  for (let i = 0; i < 20; i++) {
    p.z -= 0.15 * side;
    metro.collideWalls(p);
  }
  assert.ok((p.z - z) * side > 0.5, 'closed door blocks entry');
  assert.ok(metro.interact(p));
  tick();
  assert.equal(door.progress, 1);
  assert.ok(!metro.isIndoor(p));
  p.z = z;
  assert.ok(!metro.interact(p), 'no closing on an occupied threshold');
  for (let i = 0; i < 20; i++) {
    p.z -= 0.1 * side;
    metro.collideWalls(p);
  }
  assert.ok(metro.isIndoor(p));
  assert.ok(metro.floorAt(p.x, p.z) > city.y);
  assert.match(metro.getInteractPrompt(p), /^Đóng cửa/);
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
for (let i = 0; i < metro.entrances.length; i += 2) {
  const { x, z } = metro.entrances[i];
  const center = (z + metro.entrances[i + 1].z) / 2;
  const base = metro.floorAt(x, center);
  p.set(x - 6.4, base, center + 6);
  tick();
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
  assert.match(metro.getInteractPrompt(p), /Gọi thang máy · Tầng 2/);
  assert.ok(metro.interact(p));
  for (let j = 0; j < 7; j++) tick();
  for (let j = 0; j < 26; j++) { p.x += 0.1; metro.collideWalls(p); }
  assert.ok(metro.inLift(p));
  assert.match(metro.getInteractPrompt(p), /Xuống tầng 1/);
  assert.ok(metro.interact(p));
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
  assert.match(metro.getInteractPrompt(p), /Lên tầng 2/);
}
assert.equal(upstairs.size, 4);
console.log('PASS: staircases, lift calls, rides and floor checkpoints');
p.set(0, 0, 0);
tick();
assert.equal(metro.root.children.length, metro.stats.meshes);
metro.dispose();
console.log('PASS:', metro.stats.towers, 'towers,', metro.entrances.length, 'two-way entrances');
