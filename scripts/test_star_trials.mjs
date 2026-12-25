// node scripts/test_star_trials.mjs [path/to/node_modules/three]
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createStarTrials } from '../src/world/star_trials.js';
import { createAdventure, isNearRelic } from '../src/world/adventure.js';

const url = (process.argv[2]
  ? new URL('build/three.module.js', pathToFileURL(process.argv[2] + '/'))
  : new URL('../src/vendor/three/build/three.module.min.js', import.meta.url)).href;
const THREE = await import(url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url, shortCircuit: true } : next(specifier, ctx);
  },
});
const { expandedGroundY: groundY, expandedZoneAt, isInsideArena, isInsideMetropolis, WATER_Y } =
  await import('../src/world/world_map.js');
hooks.deregister();
const scene = new THREE.Scene();
const P = { pos: new THREE.Vector3(), lvl: 1, dead: false, flying: false };
const G = { crystals: 0 };
const noop = () => {};
const adventure = createAdventure({ P, G, groundY, addXp: noop, burst: noop, toast: noop, logMsg: noop });
const spawned = [];
let capacity = Infinity;
const trials = createStarTrials({
  THREE, scene, P, groundY, toast: noop, burst: noop,
  spawnGuardian(kind, x, z) {
    if (capacity-- <= 0) return null;
    assert.ok(!isInsideMetropolis(x, z) && !isInsideArena(x, z), 'guardian inside city or boss arena');
    assert.ok(isNearRelic(x, z) && groundY(x, z) > WATER_Y + 0.3, 'blocked guardian spawn');
    assert.equal(expandedZoneAt(x, z), expandedZoneAt(P.pos.x, P.pos.z), 'guardian in wrong biome');
    const mob = { k: kind, guardian: true, active: true, pos: new THREE.Vector3(x, groundY(x, z), z), hp: 10 };
    spawned.push(mob);
    return mob;
  },
  complete: id => assert.equal(adventure.claim(id), true, 'duplicate or locked reward'),
});
const step = () => trials.update(1 / 60);
const current = () => trials.getActive();
function start(id) {
  const site = adventure.sites.find(s => s.id === id);
  P.pos.copy(site);
  P.flying = false;
  return trials.start(site);
}
function clearWave(kinds) {
  const wave = spawned.filter(m => m.active && m.hp > 0);
  assert.deepEqual(wave.map(m => m.k), kinds);
  for (const [i, m] of wave.entries()) {
    assert.equal(scene.getObjectByName('star_guardians').count, wave.length - i);
    assert.ok(current());
    m.hp = 0;
    step();
  }
}
function fly(count) {
  const first = current().target;
  const normal = first.clone().sub(P.pos).setY(0).normalize();
  P.pos.copy(first);
  step();
  assert.ok(current().text.startsWith('F'), 'flight is required');
  P.flying = true;
  P.pos.copy(first).addScaledVector(normal, -2).setY(first.y + 7);
  step();
  assert.equal(current().target, first, 'missed above the gate');
  P.pos.y = first.y - 0.95;
  step();
  P.pos.addScaledVector(normal, 4);
  step();
  assert.notEqual(current().target, first, 'fast crossing between frames');
  for (let i = 1; i < count; i++) {
    P.pos.copy(current().target);
    step();
  }
  assert.equal(current(), null);
  assert.equal(scene.children.length, 0);
}

assert.ok(start('bloom'));
assert.equal(current(), null);
capacity = 2;
assert.equal(start('wolf'), false);
assert.ok(spawned.every(m => !m.active));
capacity = Infinity;
start('wolf');
P.dead = true;
step();
P.dead = false;
assert.equal(current(), null);
assert.ok(spawned.every(m => !m.active));
start('wolf');
const recycled = spawned.at(-1);
recycled.guardian = false;
step();
assert.equal(current(), null);
assert.ok(recycled.active, 'cancelling cannot hide a recycled wild monster');
assert.equal(scene.children.length, 0);
recycled.active = false;
start('wolf');
clearWave([1, 1, 1]);
start('tide');
const before = current().text;
trials.update(0);
assert.equal(current().text, before);
trials.update(51);
assert.equal(current(), null);
assert.equal(scene.children.length, 0);
start('tide');
for (let i = 0; i < 4; i++) {
  P.pos.copy(current().target);
  assert.ok(isNearRelic(P.pos.x, P.pos.z), 'unprotected ground pickup');
  P.pos.y = groundY(P.pos.x, P.pos.z);
  assert.ok(P.pos.y > WATER_Y, 'submerged ground pickup');
  step();
}
assert.equal(current(), null);
start('wind');
P.pos.x += 160;
step();
assert.equal(current(), null);
assert.equal(scene.children.length, 0);
start('wind');
fly(5);
start('ember');
clearWave([2, 3]);
clearWave([2, 3, 3]);
start('zenith');
clearWave([1, 2, 3]);
fly(3);
trials.dispose();
assert.equal(adventure.claimed.size, 6);
assert.equal(adventure.points, 6);
assert.equal(adventure.damageBonus, 6);
assert.equal(G.crystals, 27);
console.log('PASS: six star trials, retries, cleanup and unique rewards');
