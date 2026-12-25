// node scripts/test_adventure_save.mjs (no network or browser required)
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three/build/three.module.min.js';
import { createAdventure } from '../src/world/adventure.js';
import { createAdventureSave } from '../src/world/adventure_save.js';
import { createStorySystem } from '../src/world/story.js';

const slots = new Map();
let full = false, onHide;
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: key => slots.get(key) ?? null,
  setItem(key, value) {
    if (full) throw new Error('quota');
    slots.set(key, value);
  },
}});
globalThis.addEventListener = (event, fn) => { if (event === 'pagehide') onHide = fn; };

function fixture(testMode = false) {
  const vec = () => new THREE.Vector3();
  const P = { lvl: 1, xp: 0, xpNext: 60, maxHp: 120, hp: 120, st: 100, atkBonus: 0, face: 1, pos: vec(), vel: vec() };
  const G = { run: false, score: 0, kills: 0, wood: 0, crystals: 0, bossKills: 0, dragonKills: 0,
    qr: 1, kk: [0, 0, 0, 0], qBase: [0, 0, 0, 0] };
  const boss = { id: 'titan', blessingGranted: false, defeatedCount: 0 };
  const groundY = () => 25;
  const npcSys = { companion: false, setCompanionActive(active) { this.companion = active; } };
  const dragon = { variant: 'celestial', active: false, maxHp: 520, pos: vec() };
  const storySys = createStorySystem({
    THREE, P, G, groundY, npcSys, dragons: [dragon],
    spawnDragonNearPlayer() {
      dragon.active = true;
      dragon.hp = dragon.maxHp;
      return dragon;
    },
  });
  const extra = createAdventure({ P, G, groundY, addXp() {}, logMsg() {}, burst() {}, toast() {} });
  const save = createAdventureSave({
    P, G, CAM: { look: vec() }, storySys, bossSys: { bosses: [boss] }, groundY,
    loco: { reset() {} }, updateTerrain() {}, testMode,
    readExtra: extra.snapshot, validateExtra: extra.validate, restoreExtra: extra.restore,
  });
  return { P, G, save, storySys, extra, boss, npcSys, dragon };
}

const a = fixture();
assert.equal(a.save.info(), null);
a.G.run = true;
a.storySys.startPrologue();
a.save.update(1);
assert.equal(slots.size, 0, 'must not save an unfinished prologue');
a.storySys.skipCutscene();
a.P.pos.set(30, 400, -43);
Object.assign(a.P, { lvl: 3, xpNext: 109, xp: 52, hp: 135, maxHp: 160, atkBonus: 8 });
Object.assign(a.boss, { blessingGranted: true, defeatedCount: 1 });
a.G.kk[1] = 6;
a.G.qBase[1] = 4;
a.extra.claim('bloom');
assert.ok(a.extra.invest(0) && a.extra.invest(1));
a.save.update(1 / 60);
assert.equal(slots.size, 1);
const [key, checkpoint] = [...slots][0];
a.P.dead = true;
onHide();
assert.equal(slots.get(key), checkpoint);
a.P.dead = false;
a.G.wood = 7;
full = true;
assert.equal(a.save.save(), false);
assert.equal(slots.get(key), checkpoint, 'preserve the last good checkpoint when storage is full');
full = false;
onHide();

assert.equal(fixture(true).save.info(), null, 'test mode must use a separate slot');
const b = fixture();
assert.equal(b.save.info().seals, 1);
assert.equal(b.save.info().level, 3);
assert.equal(b.P.lvl, 1, 'title preview cannot affect the player');
assert.ok(b.save.restore());
assert.deepEqual(b.extra.snapshot(), a.extra.snapshot());
assert.deepEqual(b.boss, a.boss);
assert.deepEqual(b.storySys.snapshot(), a.storySys.snapshot());
assert.equal(b.P.atkBonus, 8);
assert.deepEqual([b.P.pos.x, b.P.pos.y, b.P.pos.z], [30, 25.05, -43]);
assert.equal(b.G.wood, 7);
assert.deepEqual(b.G.qBase, a.G.qBase);

// Resume a real playthrough through the shop, companion quest and finale.
b.G.run = true;
function talk(session, npc) {
  assert.ok(session.storySys.interactWithNPC(npc));
  session.storySys.skipCutscene();
  session.save.update(1 / 60);
}
talk(b, 'ayaka');
b.storySys.onWoodChopped(2);
for (let i = 0; i < 3; i++) b.storySys.onMonsterKill(0);
talk(b, 'renji');
assert.equal(JSON.parse(slots.get(key)).story.step, 'meet_sora');
b.storySys.interactWithNPC('sora');
onHide();
assert.equal(JSON.parse(slots.get(key)).story.step, 'meet_sora', 'do not save mid-dialogue');
b.storySys.skipCutscene();
b.storySys.openSoraShop();
assert.ok(b.storySys.buySoraUpgrade('atk').ok);
onHide();
const forest = fixture();
forest.G.run = true;
assert.ok(forest.save.restore());
assert.equal(forest.storySys.getState().shopUpgrades.atk, 1);
assert.equal(forest.G.crystals, b.G.crystals);
assert.equal(forest.P.atkBonus, b.P.atkBonus);
assert.equal(forest.storySys.isDialogueOpen(), false);
talk(forest, 'haku');
for (let i = 0; i < 3; i++) forest.storySys.onMonsterKill(1);
talk(forest, 'elder');
forest.storySys.skipCutscene(); // Dragon introduction.
forest.dragon.hp = 137;
forest.save.update(1 / 60);
const finale = fixture();
finale.G.run = true;
assert.ok(finale.save.restore());
assert.equal(finale.npcSys.companion, true);
assert.equal(finale.dragon.active, true);
assert.equal(finale.dragon.hp, 137);
assert.equal(finale.P.maxHp, forest.P.maxHp, 'do not grant the blessing twice');
finale.storySys.onDragonPurified('celestial');
finale.storySys.skipCutscene();
finale.save.update(1 / 60);
const epilogue = fixture();
assert.ok(epilogue.save.restore());
assert.equal(epilogue.storySys.getState().titleUnlocked, true);
assert.equal(epilogue.dragon.active, false);
assert.equal(epilogue.P.maxHp, finale.P.maxHp);
assert.equal(epilogue.P.atkBonus, finale.P.atkBonus);

for (const corrupt of [
  d => { d.player.hp = -3; }, d => { d.game.qBase[0] = 999; }, d => { d.version++; },
  d => { d.bosses[0].id = 'other'; }, d => { d.story.step = 'prologue'; },
  d => { d.story.shopUpgrades.atk = 99; }, d => { d.story.bossHp = 130; },
  d => { d.extra.ranks = [4, 4, 4]; }, d => { d.player.x = null; },
]) {
  const data = JSON.parse(checkpoint);
  corrupt(data);
  slots.set(key, JSON.stringify(data));
  const c = fixture();
  assert.equal(c.save.info(), null);
  assert.equal(c.save.restore(), false);
  assert.equal(c.P.lvl, 1);
  assert.equal(c.boss.blessingGranted, false);
}
slots.set(key, '{not JSON');
assert.equal(fixture().save.restore(), false);
console.log('PASS autosave, slot isolation, shop, dragon battle, finale, invalid data and quota recovery');
