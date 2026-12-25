// node scripts/test_adventure.mjs [path/to/node_modules/three]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createAdventure, isNearRelic } from '../src/world/adventure.js';

function fixture(level = 1, groundY = () => 12) {
  const P = { lvl: level, hp: 120, maxHp: 120, st: 100, pos: { x: 0, y: 0, z: 0 }, dead: false };
  const G = { run: true, wood: 0, crystals: 0 };
  // Record XP separately so we can distinguish exploration and level-up points.
  const rewards = [];
  const game = createAdventure({
    P, G, groundY, addXp: xp => rewards.push(xp),
    toast() {}, logMsg() {}, burst() {},
  });
  return { game, P, G, rewards };
}

const ids = ['bloom', 'wolf', 'tide', 'wind', 'ember', 'zenith'];
{
  const { game, rewards, P, G } = fixture();
  assert.deepEqual(game.sites.map(site => site.id), ids);
  assert.equal(game.points, 0);
  assert.equal(game.tracked, 'bloom');
  assert.equal(game.track('missing'), false);
  assert.equal(game.tracked, 'bloom');
  game.track('wolf');
  assert.equal(game.tracked, 'wolf');
  game.track('wolf');
  assert.equal(game.tracked, null);
  game.claim('zenith');
  assert.equal(game.claimed.size, 0, 'the last seal requires the first five');
  assert.equal(rewards.length, 0);
  game.invest(0);
  assert.equal(game.ranks[0], 0, 'cannot spend unearned points');
  for (const id of ids) {
    const count = game.claimed.size;
    const crystals = G.crystals;
    const site = game.sites[count];
    assert.equal(game.claim(id), true);
    assert.ok(game.claimed.has(id));
    assert.equal(game.claimed.size, count + 1);
    assert.equal(game.points, count + 1);
    assert.equal(game.tracked, ids[count + 1] ?? null);
    const after = game.snapshot();
    assert.equal(game.claim(id), false);
    assert.deepEqual(game.snapshot(), after, 'seal collected twice');
    assert.equal(rewards.length, count + 1, 'duplicate XP from a seal');
    assert.equal(rewards.at(-1), site.xp);
    assert.equal(G.crystals, crystals + site.crystals);
  }
  assert.equal(game.tracked, null);
  assert.equal(game.damageBonus, 6, 'the final title should empower the sword');
  P.lvl = 2;
  assert.equal(game.points, 6);
  P.lvl = 3;
  assert.equal(game.points, 7);
  const damage = game.damageBonus;
  for (let i = 0; i < 5; i++) game.invest(0);
  assert.equal(game.ranks[0], 4);
  assert.equal(game.damageBonus, damage + 12);
  assert.equal(game.points, 3, 'max rank must not consume another point');
  const defense = game.damageFactor;
  game.invest(1);
  assert.equal(game.damageFactor, defense - 0.05);
  game.invest(2);
  assert.equal(game.points, 1);
  for (const fps of [30, 60, 120]) {
    P.st = 40;
    for (let i = 0; i < fps; i++) game.update(1 / fps);
    assert.ok(Math.abs(P.st - 42) < 1e-8, 'stamina recovery depends on frame rate');
  }

  const saved = JSON.parse(JSON.stringify(game.snapshot()));
  const resumed = fixture(P.lvl);
  assert.ok(resumed.game.validate(saved));
  resumed.game.restore(saved);
  assert.deepEqual(resumed.game.snapshot(), saved);
  assert.equal(resumed.game.damageBonus, game.damageBonus);
  assert.equal(resumed.game.damageFactor, game.damageFactor);
  assert.equal(resumed.rewards.length, 0, 'restoring must not award XP');
  saved.ranks[0] = 0;
  saved.claimed.length = 0;
  assert.deepEqual(resumed.game.snapshot(), game.snapshot(), 'save references leaked into state');
  console.log('PASS seal progression, tracking, talents and resume');
}

{
  const { game, G, P } = fixture();
  const count = () => game.snapshot().potions;
  game.drink();
  assert.equal(count(), 2, 'full HP should not waste a potion');
  P.hp = 20;
  P.dead = true;
  assert.equal(game.drink(), false);
  P.dead = false;
  game.drink();
  assert.equal(P.hp, 74);
  game.drink();
  assert.equal(count(), 1, 'cooldown must block a second drink');
  game.update(0);
  assert.equal(game.cooldown, 12);
  const resumed = fixture();
  resumed.P.hp = P.hp;
  assert.ok(resumed.game.restore(game.snapshot()));
  assert.equal(resumed.game.drink(), false, 'reloading cannot skip the potion cooldown');
  const oldSave = game.snapshot();
  delete oldSave.cooldown;
  assert.ok(resumed.game.restore(oldSave), 'legacy saves have no cooldown');
  assert.equal(resumed.game.cooldown, 0);
  for (let i = 0; i < 730; i++) game.update(1 / 60);
  game.drink();
  assert.equal(P.hp, P.maxHp);
  assert.equal(count(), 0);
  G.wood = 1;
  G.crystals = 1;
  game.craft();
  assert.deepEqual([G.wood, G.crystals, count()], [1, 1, 0]);
  G.wood = 12;
  G.crystals = 6;
  for (let i = 0; i < 6; i++) game.craft();
  assert.deepEqual([G.wood, G.crystals, count()], [2, 1, 5], 'crafting past capacity spent materials');
  console.log('PASS healing, cooldown, materials and bag capacity');
}

{
  const { game } = fixture();
  const saved = game.snapshot();
  assert.ok(game.validate(saved));
  assert.ok(game.validate({ ...saved, ranks: [1, 0, 0] }, 3), 'preflight must use the saved level');
  for (const bad of [
    { claimed: ['bloom', 'bloom'] }, { claimed: ['zenith'] }, { claimed: ['missing'] },
    { tracked: 'missing' }, { cooldown: 13 }, { cooldown: -1 }, { cooldown: null },
    { ranks: [1, 0, 0] }, { ranks: [0, -1, 0] },
    { ranks: [0, 0.5, 0] }, { ranks: null }, { potions: 6 }, { potions: -1 },
  ]) {
    const data = { ...saved, ...bad };
    assert.equal(game.validate(data), false, JSON.stringify(bad));
    assert.equal(game.restore(data), false, JSON.stringify(bad));
  }
  assert.deepEqual(game.snapshot(), saved);
  console.log('PASS invalid save rejection');
}

{
  // Resolve the same local Three.js build as the game's browser import map.
  const { registerHooks } = await import('node:module');
  const url = process.argv[2]
    ? pathToFileURL(process.argv[2] + '/build/three.module.js').href
    : new URL('../src/vendor/three/build/three.module.min.js', import.meta.url).href;
  const hooks = registerHooks({
    resolve(specifier, ctx, next) {
      return specifier === 'three' ? { url, shortCircuit: true } : next(specifier, ctx);
    },
  });
  const THREE = await import(url);
  const { expandedGroundY, expandedZoneAt, WATER_Y } = await import('../src/world/world_map.js');
  const { createRelicSites } = await import('../src/world/relic_sites.js');
  const { createStorySystem } = await import('../src/world/story.js');
  hooks.deregister();
  const { game } = fixture(1, expandedGroundY);
  const scene = new THREE.Scene();
  const ruins = new THREE.Group();
  const bloom = game.sites[0];
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1,5,1), new THREE.MeshBasicMaterial());
  pillar.position.set(bloom.x, bloom.y + 2, bloom.z + 4);
  ruins.add(pillar);
  ruins.updateMatrixWorld(true);
  const shrines = createRelicSites({ THREE, scene, sites: game.sites, ruins });
  const focus = new THREE.Vector3(bloom.x,bloom.y + 2,bloom.z);
  const eye = focus.clone();
  eye.z += 8;
  shrines.constrainCamera(eye,focus,1/60);
  assert.ok(eye.z < pillar.position.z - 0.5 && eye.z > focus.z + 2, 'camera clipped into the column');
  const previous = eye.z - focus.z;
  eye.copy(focus).x += 8;
  shrines.constrainCamera(eye,focus,1/60);
  assert.ok(eye.x - focus.x > previous && eye.x - focus.x < 8, 'camera should ease back out');
  assert.equal(shrines.floorAt(bloom.x, bloom.z, bloom.y), bloom.y + 0.69);
  assert.equal(shrines.floorAt(bloom.x + 5, bloom.z, bloom.y), bloom.y + 0.36);
  assert.equal(shrines.floorAt(0,0,-2), -2);
  pillar.geometry.dispose();
  pillar.material.dispose();
  assert.ok(!isNearRelic(0, 0));
  for (const [i, site] of game.sites.entries()) {
    assert.ok(isNearRelic(site.x + 3, site.z));
    assert.ok(isNearRelic(site.x + 12, site.z, 10), 'crater overlaps the shrine');
    assert.equal(expandedZoneAt(site.x, site.z), i, 'wrong biome: ' + site.id);
    assert.ok(site.y > WATER_Y && Math.abs(site.y - expandedGroundY(site.x, site.z)) < 0.5);
    const shrine = scene.getObjectByName('relic_' + site.id);
    shrines.update(1 / 60, site, game.claimed, site.id);
    assert.ok(shrine.visible);
    game.claim(site.id);
    shrines.activate(site.id);
    shrines.update(1 / 60, site, game.claimed, game.tracked);
    scene.updateMatrixWorld(true);
    shrine.traverse(obj => assert.ok(obj.matrixWorld.elements.every(Number.isFinite)));
  }
  shrines.dispose();
  assert.equal(scene.children.length, 0);
  const story = createStorySystem({ THREE, scene });
  story.startPrologue();
  assert.equal(story.snapshot(), null, 'cinematic must not overwrite a checkpoint');
  story.skipCutscene();
  story.interactWithNPC('ayaka');
  story.skipCutscene();
  story.onMonsterKill(0, 'Slime');
  story.onWoodChopped(1);
  const checkpoint = story.snapshot();
  assert.equal(checkpoint.step, 'purify_gather');
  story.dispose();
  const sequel = createStorySystem({ THREE, scene });
  assert.ok(sequel.restore(checkpoint));
  assert.deepEqual(sequel.snapshot(), checkpoint);
  assert.equal(sequel.startPrologue(), false, 'resume must not reset the story');
  sequel.onMonsterKill(0, 'Slime');
  sequel.onMonsterKill(0, 'Slime');
  sequel.onWoodChopped(1);
  assert.equal(sequel.getState().chapter, 2, 'restored quest did not advance');
  for (const [npc, step] of [['renji', 'meet_sora'], ['sora', 'meet_haku'],
    ['haku', 'hunt_corrupted'], ['elder', 'boss_fight']]) {
    sequel.interactWithNPC(npc);
    sequel.skipCutscene();
    if (npc === 'elder') sequel.skipCutscene(); // Dragon introduction.
    assert.equal(sequel.snapshot()?.step, step);
    if (npc === 'haku') for (let i = 0; i < 3; i++) sequel.onMonsterKill(1, 'Wolf');
  }
  sequel.onDragonPurified('celestial');
  assert.equal(sequel.snapshot(), null);
  sequel.skipCutscene();
  const ending = sequel.snapshot();
  assert.equal(ending.step, 'completed');
  sequel.dispose();
  const epilogue = createStorySystem({ THREE, scene, addXp() { assert.fail('re-granted ending XP'); } });
  assert.ok(epilogue.restore(ending));
  assert.ok(epilogue.getState().titleUnlocked);
  epilogue.dispose();
  console.log('PASS terrain placement, 3D shrines, story checkpoints and finale');
}
