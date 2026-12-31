// Use vendored Three.js by default, or pass a three@0.170.0 package directory:
// node scripts/test_dragon_motion.mjs /path/to/node_modules/three
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createCreatureSystem } from '../src/world/creatures.js';
import { createBossSystem } from '../src/world/bosses.js';

const threeDir = process.argv[2] ? pathToFileURL(process.argv[2] + '/') : new URL('../src/vendor/three/', import.meta.url);
const threeUrl = new URL(process.argv[2] ? 'build/three.module.js' : 'build/three.module.min.js', threeDir);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  }
});
const THREE = await import(threeUrl);
const { GLTFLoader } = await import(new URL('examples/jsm/loaders/GLTFLoader.js', threeDir));
hooks.deregister();

// Exercise the real rigs and skin weights without a WebGL context or browser
// image decoder. Strip only material textures from an in-memory copy.
class HeadlessLoader extends GLTFLoader {
  async loadAsync(path) {
    const bytes = await readFile(new URL('../' + path, import.meta.url));
    const end = 20 + bytes.readUInt32LE(12);
    const json = JSON.parse(bytes.subarray(20, end));
    json.materials = json.materials.map(() => ({}));
    const header = Buffer.from(JSON.stringify(json));
    assert.ok(header.length <= end - 20);
    bytes.fill(32, 20, end);
    header.copy(bytes, 20);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  }
}

// These vertex pairs sit on the outer rim of red_dragon_body. Tooth tips
// touch much earlier, and jawOpen === 0 alone doesn't prove a closed mouth.
const vertex = (mesh, index) => mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
function lipDistance(mesh) {
  return Math.max(...[[55, 1038], [46, 1032], [44, 1027]].map(([a, b]) =>
    vertex(mesh, a).distanceTo(vertex(mesh, b))));
}

let sanctuary = false;
const game = createCreatureSystem({
  THREE, GLTFLoader: HeadlessLoader, scene: new THREE.Scene(),
  isBlockedGround: (x, z, radius) => sanctuary && Math.hypot(x, z) < 22 + 0.6 * radius,
});
const { keyBones } = JSON.parse(await readFile(new URL('../models/dragons/manifest.json', import.meta.url)))
  .dragons.velkhana;
game.initDragons();
// The browser streams these on approach. Trigger that step in the headless scene.
await game.dragonMgr.ensureLoaded();
await game.dragonMgr.ready;
let time = 12345;
for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;
  const tick = () => game.updateDragons(dt, time += dt);
  for (const kind of ['slime', 'wolf', 'golem']) {
    const rig = game.buildHDMonsterRig(kind);
    const m = { rig, ph: 1.2, st: 3, t: 0 };
    game.animateHDMonster(m, true, dt, time);
    const runHeight = rig.body.position.y;
    m.st = 1;
    game.animateHDMonster(m, false, dt, time + dt);
    assert.ok(Math.abs(rig.body.position.y - runHeight) < 5 * dt, kind + ' snapped to idle');
    for (let i = 1; i <= fps / 2; i++) {
      m.t = i * dt;
      game.animateHDMonster(m, false, dt, time + m.t);
    }
    const sample = () => [rig.body.position.z, rig.body.scale.y, rig.body.rotation.x,
      rig.arms?.[0]?.sh.rotation.x ?? 0, rig.legs?.[0]?.hip.rotation.x ?? 0];
    const before = sample();
    m.st = 2;
    m.t = 0;
    game.animateHDMonster(m, false, 0, time + 0.5);
    assert.deepEqual(sample(), before, kind + ' pose jumped at damage tick');
  }
  const drake = { rig: game.buildHDMonsterRig('wyvern'), ph: 2 };
  let lastWing, maxGape = 0;
  for (const [st, duration] of [[0, 1], [3, 1], [1, 0.5], [2, 0.6]]) {
    drake.st = st;
    for (let i = 0; i < fps * duration; i++) {
      drake.t = i * dt;
      game.animateHDMonster(drake, st === 3, dt, time += dt);
      const wing = drake.rig.wings[0].sh.rotation.z;
      if (lastWing != null) assert.ok(Math.abs(wing - lastWing) < 6 * dt);
      lastWing = wing;
      maxGape = Math.max(maxGape, drake.rig.jaw.rotation.x);
      if (st === 2 && i === 0) assert.equal(drake.rig.jaw.rotation.x, 0);
    }
  }
  assert.ok(maxGape > 0.75);
  for (const d of game.dragons) {
    const rig = d.glbRig;
    assert.ok(rig && rig.meshes.some(m => m.isSkinnedMesh));
    const start = mode => game.forceDragonState(d.variant, mode);
    const body = rig.meshes.find(m => m.name.endsWith('_body'));
    const red = d.variant === 'crimson';
    const hind = red ? [] : ['hindLeft', 'hindRight'].map(key => {
      const links = keyBones.legs[key].slice(0, 4).map(name =>
        d.root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)));
      return { links, maxReach: 0, flex: 0 };
    });
    start('prowl');
    d.neckPh = Math.PI;
    let rest = 0;
    const steps = d.footstepsCount;
    const paws = Object.values(rig.getFootWorldPositions());
    for (let i = 0; i < fps * 2; i++) {
      tick();
      if (red && lipDistance(body) < 0.03) rest += dt;
      if (i >= fps) for (const leg of hind) {
        const pts = leg.links.map(b => b.getWorldPosition(new THREE.Vector3()));
        const length = pts.slice(1).reduce((sum, p, k) => sum + p.distanceTo(pts[k]), 0);
        leg.maxReach = Math.max(leg.maxReach, pts[0].distanceTo(pts[3]) / length);
        const hock = leg.links[2].quaternion;
        leg.initial ??= hock.clone();
        leg.flex = Math.max(leg.flex, leg.initial.angleTo(hock));
      }
      const next = Object.values(rig.getFootWorldPositions());
      for (let j = 0; j < paws.length; j++) {
        if (i) assert.ok(paws[j].distanceTo(next[j]) < 25 * dt, 'paw jumped mid-stride');
        paws[j].copy(next[j]);
      }
    }
    assert.ok(d.footstepsCount - steps >= 5, 'missing footfalls');
    if (red) assert.ok(rest >= 0.5, 'lips never rested together between breaths');
    for (const leg of hind) {
      assert.ok(leg.maxReach > 0.70, 'hind leg stayed crouched');
      assert.ok(leg.flex > 0.15, 'hock locked during stride');
    }

    start('bite');
    let peak = 0, prev = rig.getStats().jawOpen;
    while (!d.biteHitDone && d.state === 'bite') {
      tick();
      const open = rig.getStats().jawOpen;
      assert.ok(Math.abs(open - prev) <= 8 * dt, 'abrupt jaw movement');
      peak = Math.max(peak, open);
      prev = open;
    }
    assert.ok(d.biteHitDone && peak > 0.90 && prev === 0, 'jaw must close at impact');
    if (red) for (let i = 0; i < fps * 0.5; i++) {
      assert.ok(lipDistance(body) < 0.03, 'visible gap after bite');
      tick();
    }

    start('land_flare');
    d.hasLandedOnce = false;
    const initialV = d.vel.y;
    tick();
    assert.ok(Math.abs(d.vel.y - initialV) < 40 * dt, 'landing lost incoming momentum');
    while (d.state === 'land_flare' && d.stateT < 2) {
      tick();
      if (!red) for (const sole of [24371, 45357, 7681, 29141]) {
        assert.ok(vertex(body, sole).y > -0.09, 'extended paw sank through floor on approach');
      }
    }
    assert.equal(d.state, 'roar');
    assert.equal(d.pos.y, 0);
    for (let i = 0; i < fps; i++) tick();
    assert.ok(rig.getStats().jawOpen > 0.90, 'roar never reached full gape');
    if (red) assert.ok(lipDistance(body) > 0.9, 'roar lost its gape');
    const mouth = rig.getMouthWorldPos();
    game.updateDragons(0, time += 10);
    assert.ok(mouth.distanceTo(rig.getMouthWorldPos()) < 1e-6, 'pose moved during pause');

    for (const mode of ['takeoff', 'swoop', 'windup']) {
      start(mode);
      d.flapPh = 0;
      let last;
      for (let i = 0; i < fps * 3; i++) {
        tick();
        const tips = rig.getWingTipWorldPositions();
        for (const side of ['left', 'right']) {
          assert.ok(tips[side].y > 0, 'wing clipped the floor');
          if (last) assert.ok(tips[side].distanceTo(last[side]) < 130 * dt, 'wing jumped');
        }
        last = tips;
      }
      assert.equal(d.state, mode === 'windup' ? 'breath' : 'hover');
      if (mode === 'windup') assert.ok(rig.getStats().jawOpen > 0.88);
    }
    console.log('PASS', d.variant, fps, 'FPS');
  }
  // Reproduce the blocked first step near spawn: don't reverse the chosen
  // direction every frame while turning away from the sanctuary boundary.
  sanctuary = true;
  for (const dir of [-1, 1]) {
    const ice = game.forceDragonState('celestial', 'prowl');
    ice.prowlStrafeDir = dir;
    for (let i = 0; i < fps; i++) tick();
    const atEdge = ice.pos.clone();
    for (let i = 0; i < fps * 1.5; i++) tick();
    assert.ok(ice.state === 'prowl' && ice.pos.distanceTo(atEdge) > 4, 'stuck turning at sanctuary');
  }
  sanctuary = false;
}
game.dispose();

const P = { pos: new THREE.Vector3() };
const raid = createBossSystem({ THREE, scene: new THREE.Scene(), P, G: { run: false } });
raid.init();
for (const id of ['leviathan', 'aetherion']) {
  const boss = raid.bosses.find(b => b.id === id);
  const part = id === 'leviathan' ? boss.rig.spineSegs[0] : boss.rig.upperWings[0].sh;
  P.pos.copy(boss.pos);
  const prev = part.quaternion.clone();
  for (let i = 0; i < 180; i++) {
    boss.phase = 1 + Math.floor(i / 60);
    boss.staggeredT = i >= 130 && i < 150 ? 1 : 0;
    raid.update(1 / 60, time += 1 / 60);
    if (i) assert.ok(prev.angleTo(part.quaternion) < 0.15, id + ' pose snapped');
    prev.copy(part.quaternion);
  }
  assert.ok(!boss.culled && boss.rig.jaw.rotation.x > 0);
  console.log('PASS', id, 'phase changes');
}
raid.dispose();
