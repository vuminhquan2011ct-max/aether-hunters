// node scripts/test_celestia_ascent.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from '../src/vendor/three/build/three.module.min.js';
import { createLocomotionController } from '../src/world/locomotion.js';
import { createRealmPortalSystem } from '../src/world/realm_portals.js';

const hooks = registerHooks({
  resolve(s, ctx, next) {
    return s === 'three' ? { url: new URL('../src/vendor/three/build/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(s, ctx);
  },
});
const { expandedGroundY, WATER_Y } = await import('../src/world/world_map.js');
hooks.deregister();
const P = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: true, vy: 0, hp: 120, st: 100,
  atk: 0, spin: 0, wave: 0, ult: 0, skyUlt: 0, dash: 0, hurtT: 0, dashDir: new THREE.Vector3(),
};
const keys = {}, CAM = { yaw: 0, pitch: 0.2, look: new THREE.Vector3() }, G = { run: true };
// Use the same articulated chains and joint offsets as buildHero, without meshes.
function joint(parent, x, y, z = 0) {
  const bone = new THREE.Group();
  bone.position.set(x, y, z);
  parent.add(bone);
  return bone;
}
const hero = { root: new THREE.Group() };
hero.procRoot = joint(hero.root, 0, 0);
hero.hips = joint(hero.procRoot, 0, 0.96);
hero.spine = joint(hero.hips, 0, 0.09);
hero.chest = joint(hero.spine, 0, 0.18);
hero.arm = [-1, 1].map(side => {
  const sh = joint(hero.chest, side * 0.186, 0.232);
  const el = joint(sh, 0, -0.27);
  return { sh, el, hand: joint(el, 0, -0.26) };
});
hero.leg = [-1, 1].map(side => {
  const hip = joint(hero.hips, side * 0.09, -0.04);
  const knee = joint(hip, 0, -0.44);
  return { hip, knee, ankle: joint(knee, 0, -0.43) };
});
const AP = {};
let portals;
const floor = (x, z) => portals?.floorAt(x, z, P.pos.y) ?? expandedGroundY(x, z);
const loco = createLocomotionController({
  THREE, hero, P, keys, CAM, G, AP, S: {}, WATER_Y, heightAt: floor, groundY: floor,
  findLedge: (pos, face, launchY) => portals.findLedge(pos, face, launchY),
  collideTrees: (pos, r) => portals.isInRealm() ? portals.collide(pos, r) : portals.collideOverworld(pos, r),
});
portals = createRealmPortalSystem({ THREE, scene: new THREE.Scene(), P, G, CAM, keys, loco, WATER_Y, groundY: expandedGroundY });
const cel = portals.teleportToPortal('celestia');
const { steps, dock } = cel.ascent;
const landscape = cel.portalGroup.getObjectByName('celestia_archipelago');
assert.ok(landscape);
for (const s of steps) {
  assert.equal(portals.floorAt(s.x, s.z, s.y), s.y);
  assert.notEqual(portals.floorAt(s.x, s.z), s.y, 'terrain queries ignore hanging roofs');
  assert.notEqual(portals.floorAt(s.x, s.z, s.y - 0.6), s.y, 'no snapping up from below');
}

let time = 0;
function tick(dt) {
  loco.updateMove(dt, time += dt);
  portals.update(dt, time, P.pos);
  assert.ok(!P.flying && !P.gliding);
}
function run(dt, seconds) {
  for (let f = 0; f < Math.round(seconds / dt); f++) tick(dt);
}

// Approach from the door, then run and jump every gap. No teleport, flight,
// position correction or velocity overrides between the ground and the island.
for (const fps of [30, 60, 120]) {
  const dt = 1 / fps;
  portals.teleportToPortal('celestia');
  CAM.yaw = -Math.PI / 2;
  keys.KeyW = true;
  run(dt, 1.6);
  keys.KeyW = false;
  run(dt, 0.4);
  assert.ok(Math.abs(P.pos.y - steps[0].y) < 0.08, 'walk from approach onto start platform');
  for (const s of steps.slice(1)) {
    const tz = s === dock ? s.z + s.length / 2 - 1.8 : s.z;
    CAM.yaw = Math.atan2(P.pos.x - s.x, P.pos.z - tz);
    keys.KeyW = true;
    run(dt, 0.08);
    keys.Space = true;
    tick(dt);
    keys.Space = false;
    const started = time;
    while (!P.grounded && time - started < 1) {
      if (Math.hypot(P.pos.x - s.x, P.pos.z - tz) < 0.92) keys.KeyW = false;
      tick(dt);
      assert.ok(!P.climbing, 'a normal jump never needs a handhold');
    }
    keys.KeyW = false;
    run(dt, 0.38);
    assert.ok(P.grounded && Math.abs(P.pos.y - s.y) < 0.08,
      fps + ' FPS missed ' + s.i + ' at ' + JSON.stringify(P.pos) + ' target ' + JSON.stringify(s));
  }
  assert.equal(portals.isInRealm(), false);
  CAM.yaw = 0;
  keys.KeyW = true;
  run(dt, 2);
  keys.KeyW = false;
  assert.equal(portals.getActiveRealm()?.id, 'celestia');
  assert.equal(landscape.parent, cel.realmGroup);
  assert.ok(P.pos.z - cel.def.centerZ > 370, 'arrive at south island, away from door spawn');
  assert.equal(CAM.yaw, 0);
  portals.exitRealm();
  assert.equal(landscape.parent, cel.portalGroup);
  console.log('PASS', fps, 'FPS, approach +', dock.i, 'jumps to south island and return');
}
// Run sideways off a high landing. Let gravity and the checkpoint handler
// bring the player back without activating a portal down on the surface.
const checkpoint = steps[40];
P.pos.set(checkpoint.x, checkpoint.y, checkpoint.z);
loco.reset();
const dt = 1 / 60;
tick(dt);
CAM.yaw = checkpoint.yaw + Math.PI;
keys.KeyD = true;
run(dt, 0.6);
keys.KeyD = false;
assert.ok(!P.grounded && P.vy < 0);
run(dt, 0.8);
assert.ok(P.grounded && P.pos.distanceTo(checkpoint) < 0.05);
assert.equal(portals.isInRealm(), false);
assert.equal(cel.isDoorOpen(), false);
console.log('PASS fall recovery and closed door');

function shortJump(fps, holdTime) {
  const d = 1 / fps;
  const start = steps[0];
  P.pos.set(start.x, start.y, start.z);
  P.grounded = true;
  P.vel.set(0, 0, 0);
  P.vy = CAM.yaw = 0;
  P.face = P.faceT = Math.PI;
  loco.reset();
  loco.drawSword(true);
  for (let f = 0; f < 2 * fps; f++) {
    keys.Space = f === 0;
    keys.KeyW = f < Math.round(fps * holdTime);
    tick(d);
    loco.animateHero(d, time);
    if (f === Math.floor(fps / 3)) {
      assert.ok(Math.abs(AP.lLegX - AP.rLegX) > 0.4, 'one leading knee at the apex');
      assert.ok((AP.lLegX - AP.rLegX) * (AP.rArmX - AP.lArmX) > 0, 'opposite arm drives forward');
    }
    if (P.climbing || P.grounded) return;
  }
}
const roof = steps[1], lip = roof.z + roof.length / 2;
for (const fps of [30, 60, 120]) {
  shortJump(fps, 0.28);
  assert.ok(P.climbing && !P.grounded, 'catch near miss at ' + fps + ' FPS, ' + JSON.stringify(P.pos));
  assert.ok(!P.swordDrawn, 'free hands for the catch');
  const caught = time;
  while (P.climbing && time - caught < 1.3) {
    tick(1 / fps);
    loco.animateHero(1 / fps, time);
    if (time - caught > 0.17 && time - caught < 0.60) {
      for (const [i, arm] of hero.arm.entries()) {
        const hand = arm.hand.getWorldPosition(new THREE.Vector3());
        const target = new THREE.Vector3(roof.x + (i ? -0.23 : 0.23), roof.y + 0.045, lip + 0.025);
        assert.ok(hand.distanceTo(target) < 0.02, 'wrist ' + i + ' slipped ' + hand.distanceTo(target));
      }
    }
    for (const leg of hero.leg) {
      for (const joint of [leg.knee, leg.ankle]) {
        const p = joint.getWorldPosition(new THREE.Vector3());
        assert.ok(p.z >= lip || p.y >= roof.y, 'leg must clear the edge before crossing it');
      }
    }
  }
  assert.ok(time - caught > 1 && time - caught < 1.1);
  assert.ok(P.grounded && !P.climbing && Math.abs(P.pos.y - roof.y) < 0.01 && P.pos.z < lip - 0.6);
  console.log('PASS', fps, 'FPS, two-hand catch, pull-up and stable footing');
}
shortJump(60, 0.12);
assert.ok(!P.climbing && P.grounded && P.pos.y < roof.y, 'no pull when out of reach');
shortJump(60, 0.28);
assert.ok(P.climbing);
assert.equal(loco.triggerJump(), false);
assert.equal(loco.drawSword(true), false);
keys.Space = true;
tick(dt);
keys.Space = false;
tick(dt);
assert.ok(P.climbing, 'an extra Space does not accidentally trigger glide or flight');
portals.teleportToPortal('celestia');
run(dt, 1.2);
assert.ok(!P.climbing && P.pos.distanceTo(roof) > 5, 'teleport cancels the climb');
for (const s of steps.slice(1)) {
  const edge = new THREE.Vector3(s.x - s.sin * s.length / 2, s.y, s.z - s.cos * s.length / 2);
  const p = edge.clone().add(new THREE.Vector3(-0.43 * s.sin, -1.1, -0.43 * s.cos));
  const find = (yaw = s.yaw, startY = steps[s.i - 1].y) => portals.findLedge(p, yaw, startY);
  assert.ok(edge.distanceTo(find()) < 1e-6, 'correct grip on rotated roof ' + s.i);
  assert.equal(find(s.yaw + Math.PI), null, 'facing away');
  assert.equal(find(s.yaw, s.y), null, 'falling off the same platform');
  p.x += (s.w / 2 - 0.1) * s.cos;
  p.z -= (s.w / 2 - 0.1) * s.sin;
  assert.equal(find(), null, 'too little space for two hands');
}
console.log('PASS reach limits, facing, corners, rotated platforms and cancellation');
portals.dispose();
