// A checkpoint contains earned progress, not a running combat/animation frame.
// Keep test flags and their free levels completely separate from normal play.
const PLAYER_FIELDS = ['lvl', 'xp', 'xpNext', 'maxHp', 'hp', 'st', 'atkBonus', 'face'];
const COUNTERS = ['kills', 'wood', 'crystals', 'bossKills', 'dragonKills', 'qr'];
const pick = (source, keys) => Object.fromEntries(keys.map(key => [key, source[key]]));
const count = n => Number.isSafeInteger(n) && n >= 0;
const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const killList = a => Array.isArray(a) && a.length === 4 && a.every(count);

export function createAdventureSave({
  P, G, CAM, storySys, bossSys, groundY, loco, updateTerrain, metroCity,
  readExtra, validateExtra, restoreExtra, checkpoint, testMode = false
}) {
  const key = testMode ? 'aw_adventure_test' : 'aw_adventure';
  let delay = 0;
  let lastStep;
  let message = 'Auto-saves after the prologue';

  function valid(data) {
    if (data?.version !== 1 || !inRange(data.time, 1, 8.64e15)) return false;
    const { player: p, game: g, bosses } = data;
    if (!p || !count(p.lvl) || p.lvl < 1 || !count(p.xpNext) || !count(p.xp) || p.xp >= p.xpNext ||
        !count(p.maxHp) || !inRange(p.hp, 0, p.maxHp) || p.hp <= 0 || !inRange(p.st, 0, 100) ||
        !count(p.atkBonus) || !Number.isFinite(p.face) ||
        !inRange(p.x, -1e6, 1e6) || !inRange(p.z, -1e6, 1e6)) return false;
    if (!g || !COUNTERS.every(k => count(g[k])) || !g.qr || !Number.isFinite(g.score) || g.score < 0 ||
        !killList(g.kk) || !killList(g.qBase) || g.qBase.some((n, i) => n > g.kk[i])) return false;
    if (!Array.isArray(bosses) || bosses.length !== bossSys.bosses.length ||
        !bossSys.bosses.every(b => bosses.some(saved => saved?.id === b.id &&
          count(saved.defeatedCount) && saved.blessingGranted === (saved.defeatedCount > 0)))) return false;
    return storySys.canRestore(data.story) && validateExtra(data.extra, p.lvl);
  }

  function read() {
    try {
      const raw = globalThis.localStorage.getItem(key);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (valid(data)) return data;
      message = 'Invalid save file';
    } catch (error) {
      message = error instanceof SyntaxError ? 'Invalid save file' : 'Unable to read browser storage';
    }
    return null;
  }

  function info() {
    const data = read();
    return data && {
      level: data.player.lvl, chapter: data.story.chapter,
      time: data.time, seals: data.extra.claimed.length
    };
  }

  function save() {
    if (!G.run || P.dead) return false;
    const story = storySys.snapshot();
    if (!story) {
      message = 'Wait until dialogue finishes to save';
      return false;
    }
    const data = {
      version: 1, time: Date.now(), story, extra: readExtra(),
      player: { ...pick(P, PLAYER_FIELDS), x: P.pos.x, z: P.pos.z,
        ...(checkpoint?.() ?? (!P.flying && metroCity?.checkpoint(P.pos))) },
      game: { ...pick(G, COUNTERS), score: G.score, kk: G.kk, qBase: G.qBase },
      bosses: bossSys.bosses.map(b => pick(b, ['id', 'defeatedCount', 'blessingGranted']))
    };
    // An invalid frame or failed write must not destroy the last good save.
    if (!valid(data)) {
      message = 'Cannot save right now';
      return false;
    }
    try {
      globalThis.localStorage.setItem(key, JSON.stringify(data));
    } catch {
      message = 'Unable to save · Check browser storage';
      return false;
    }
    lastStep = storySys.checkpointStep;
    delay = 10;
    message = 'Saved at ' + new Date(data.time).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    return true;
  }

  function restore() {
    const data = read();
    if (!data || storySys.isDialogueOpen() || storySys.isCutsceneActive()) return false;
    const { player, game, story, extra, bosses } = data;
    const { x, z } = player;
    // Recompute height on current terrain. A mid-flight or crater save must
    // not reopen in free fall or below the newly generated ground.
    const floor = metroCity?.restoreFloor(x, z, player.storey) ?? groundY(x, z);
    if (!Number.isFinite(floor)) return false;
    Object.assign(P, pick(player, PLAYER_FIELDS), {
      faceT: player.face, inv: 2, vy: 0, speed: 0, grounded: true, dead: false,
      swimming: false, wading: false, flying: false, flyBoost: false, flyAlt: 0
    });
    Object.assign(G, pick(game, COUNTERS), { score: game.score, kk: game.kk, qBase: game.qBase });
    for (const b of bossSys.bosses) {
      const saved = bosses.find(s => s.id === b.id);
      b.defeatedCount = saved.defeatedCount;
      b.blessingGranted = saved.blessingGranted;
    }
    P.pos.set(x, floor + 0.05, z);
    P.vel.set(0, 0, 0);
    updateTerrain(x, z, true);
    CAM.yaw = P.face + Math.PI;
    CAM.look.set(x, P.pos.y + 1.22, z);
    loco.reset();
    // These use the same preflight checks as valid(), and expect P/G ready.
    restoreExtra(extra);
    storySys.restore(story);
    lastStep = storySys.checkpointStep;
    delay = 10;
    message = 'Journey loaded';
    return true;
  }

  function update(dt) {
    if (dt <= 0 || !G.run || P.dead || storySys.isDialogueOpen()) return;
    // Save the first playable frame of each objective. Otherwise entering
    // another cinematic before the next timed save can roll back a reward.
    const step = storySys.checkpointStep;
    if (step !== lastStep) {
      lastStep = step;
      delay = 0;
    }
    delay -= dt;
    if (delay <= 0 && !save()) delay = 1;
  }

  globalThis.addEventListener?.('pagehide', save);
  return { info, save, restore, update, status: () => message };
}
