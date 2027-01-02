// Unified manager for the dimensional portals & explorable realms
// Pocket realms (radius 650m, Celestia 900m; min separation >= 3,200m):
//   1. 'snow'     — Frostveil Snow Kingdom                (Overworld Gate: (76, -62))
//   2. 'egypt'    — Pharaoh's Pyramid Desert              (Overworld Gate: (-76, 48))
//   3. 'ocean'    — Atlantis Ocean Depths                 (Overworld Gate: (135, 165))
//   4. 'forest'   — Ancient Primeval Forest & Crags       (Overworld Gate: (-68, -92))
//   5. 'rice'     — Golden Rice Terraces                  (Overworld Gate: (112, 24))
//   6. 'meadow'   — Endless Emerald Meadow                (Overworld Gate: (-118, -8))
//   7. 'celestia' — Aetheria Floating Sky Isles           (Overworld Door: (42, 56), interactive double-leaf door)
//   8. 'pirate'   — Sea of a Thousand Sails               (Overworld Gate: (-64, 144))
// Owns: realm lifecycle, walk-in & [E] portal / interactive physical door flow, dimensional transition FX,
//       top-left exit button, floor/collision/atmosphere routing, minimap markers & clean disposal.

import { SNOW_REALM_DEF, createSnowRealm } from './realm_snow.js';
import { EGYPT_REALM_DEF, createEgyptRealm } from './realm_egypt.js';
import { OCEAN_REALM_DEF, createOceanRealm } from './realm_ocean.js';
import { FOREST_REALM_DEF, createForestRealm } from './realm_forest.js';
import { RICE_REALM_DEF, createRiceRealm } from './realm_rice.js';
import { MEADOW_REALM_DEF, createMeadowRealm } from './realm_meadow.js';
import { CELESTIA_REALM_DEF, createCelestiaRealm } from './realm_celestia.js';
import { PIRATE_REALM_DEF, createPirateRealm } from './realm_pirate.js';

export const DIMENSIONAL_REALMS = {
  snow: SNOW_REALM_DEF,
  egypt: EGYPT_REALM_DEF,
  ocean: OCEAN_REALM_DEF,
  forest: FOREST_REALM_DEF,
  rice: RICE_REALM_DEF,
  meadow: MEADOW_REALM_DEF,
  celestia: CELESTIA_REALM_DEF,
  pirate: PIRATE_REALM_DEF,
};

export const REALM_ORDER = Object.keys(DIMENSIONAL_REALMS);

const DEFAULT_MAP_LABELS = {
  snow: 'SNOW',
  egypt: 'EGYPT',
  ocean: 'OCEAN',
  forest: 'FOREST',
  rice: 'RICE',
  meadow: 'MEADOW',
  celestia: 'CELESTIA',
  pirate: 'PIRATE',
};

/**
 * Pure static clearance check usable even before createRealmPortalSystem() is instantiated
 * (e.g. initial terrain chunk tree/prop placement & crater deformation guards).
 */
export function isNearOverworldRealmPortal(x, z, pad = 16) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const p = Number.isFinite(pad) ? Math.max(0, pad) : 16;
  const clearR = 24 + p;
  const clearR2 = clearR * clearR;
  const corrHalfW = 16 + p * 0.5;
  const corrMaxZ = 44 + p * 0.5;
  for (let i = 0; i < REALM_ORDER.length; i++) {
    const def = DIMENSIONAL_REALMS[REALM_ORDER[i]];
    if (!def) continue;
    const dx = x - def.overworldX;
    const dz = z - def.overworldZ;
    if (dx * dx + dz * dz <= clearR2) return true;
    // Ceremonial southern (+Z) viewing & approach corridor for all colossal portals
    if (Math.abs(dx) <= corrHalfW && dz >= -6 && dz <= corrMaxZ) return true;
  }
  return false;
}

export function createRealmPortalSystem(ctx = {}) {
  const THREE = ctx.THREE;
  if (!THREE) throw new Error('createRealmPortalSystem requires ctx.THREE');

  const scene = ctx.scene || null;
  const P = ctx.P || null;
  const G = ctx.G || null;
  const CAM = ctx.CAM || null;
  const loco = ctx.loco || null;
  const toon = typeof ctx.toon === 'function' ? ctx.toon : null;
  const OUT_THIN = ctx.OUT_THIN || null;
  const groundY = typeof ctx.groundY === 'function' ? ctx.groundY : null;
  const WATER_Y = Number.isFinite(ctx.WATER_Y) ? ctx.WATER_Y : -1.2;
  const updateTerrain = typeof ctx.updateTerrain === 'function' ? ctx.updateTerrain : null;
  const burst = typeof ctx.burst === 'function' ? ctx.burst : null;
  const toast = typeof ctx.toast === 'function' ? ctx.toast : null;
  const logMsg = typeof ctx.logMsg === 'function' ? ctx.logMsg : null;
  const addShake = typeof ctx.addShake === 'function' ? ctx.addShake : null;
  const onBeforeTeleportToPortal = typeof ctx.onBeforeTeleportToPortal === 'function' ? ctx.onBeforeTeleportToPortal : null;
  const onEnterRealm = typeof ctx.onEnterRealm === 'function' ? ctx.onEnterRealm : null;
  const onExitRealm = typeof ctx.onExitRealm === 'function' ? ctx.onExitRealm : null;

  const realmCtx = { THREE, scene, groundY, WATER_Y, toon, OUT_THIN };

  const snowRealm = createSnowRealm({ ...realmCtx, GLTFLoader: ctx.GLTFLoader });
  const egyptRealm = createEgyptRealm(realmCtx);
  const oceanRealm = createOceanRealm(realmCtx);
  const vegetationCtx = {
    ...realmCtx, GLTFLoader: ctx.GLTFLoader,
    grassModels: ctx.grassModels, makeGrassMaterial: ctx.makeGrassMaterial,
  };
  const forestRealm = createForestRealm(vegetationCtx);
  const riceRealm = createRiceRealm(realmCtx);
  const meadowRealm = createMeadowRealm(vegetationCtx);
  const celestiaRealm = createCelestiaRealm({ ...realmCtx, GLTFLoader: ctx.GLTFLoader });
  const pirateRealm = createPirateRealm({ ...realmCtx, P, G, CAM, loco, toast, burst,
    keys: ctx.keys, addXp: ctx.addXp, onTreasure: ctx.onTreasure });

  const realms = [snowRealm, egyptRealm, oceanRealm, forestRealm, riceRealm, meadowRealm, celestiaRealm, pirateRealm];
  const realmMap = new Map();
  for (let i = 0; i < realms.length; i++) {
    const r = realms[i];
    if (r && r.def && r.def.id) {
      realmMap.set(r.def.id, r);
      if (r.portalGroup) r.portalGroup.visible = true;
      if (r.realmGroup) r.realmGroup.visible = false;
    }
  }

  /* ===== DOM TRANSITION OVERLAY & COMPACT EXIT BUTTON (GUARDED FOR HEADLESS) ===== */

  const pendingTimers = new Set();
  let styleEl = null;
  let flashEl = null;
  let bannerTagEl = null;
  let bannerTitleEl = null;
  let bannerSubEl = null;
  let exitBtnEl = null;

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers.delete(id);
      fn();
    }, ms);
    pendingTimers.add(id);
    return id;
  }

  function initDomOverlay() {
    if (typeof document === 'undefined' || !document.head || !document.body) return;
    if (document.getElementById('awRealmPortalStyle')) document.getElementById('awRealmPortalStyle').remove();
    if (document.getElementById('awRealmPortalFlash')) document.getElementById('awRealmPortalFlash').remove();
    if (document.getElementById('awRealmExitBtn')) document.getElementById('awRealmExitBtn').remove();

    styleEl = document.createElement('style');
    styleEl.id = 'awRealmPortalStyle';
    styleEl.textContent = `
      #awRealmPortalFlash {
        position: fixed;
        inset: 0;
        z-index: 985;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        opacity: 0;
        background: radial-gradient(circle at 50% 50%, rgba(98,232,255,0.44) 0%, rgba(8,14,32,0.92) 78%);
        transition: opacity 0.52s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #awRealmPortalFlash.active {
        opacity: 1;
      }
      #awRealmPortalFlash .rp-tag {
        font: 700 13px/1.2 "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.28em;
        text-transform: uppercase;
        color: #fff2be;
        text-shadow: 0 2px 12px rgba(0,0,0,0.88);
        margin-bottom: 10px;
      }
      #awRealmPortalFlash .rp-title {
        font: 800 40px/1.15 "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.06em;
        color: #ffffff;
        text-shadow: 0 4px 24px rgba(0,0,0,0.92), 0 0 28px var(--rp-glow, #62e8ff);
        text-align: center;
        padding: 0 24px;
      }
      #awRealmPortalFlash .rp-sub {
        font: 600 17px/1.3 "Segoe UI", system-ui, sans-serif;
        color: #eef9ff;
        text-shadow: 0 2px 10px rgba(0,0,0,0.9);
        margin-top: 10px;
      }
      #awRealmExitBtn {
        position: fixed;
        left: 14px;
        top: 78px;
        z-index: 862;
        display: none;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        border: 1.3px solid rgba(114, 244, 255, 0.74);
        background: linear-gradient(135deg, rgba(10, 22, 40, 0.84) 0%, rgba(16, 48, 68, 0.84) 100%);
        backdrop-filter: blur(8px);
        color: #e4fbff;
        font: 700 11.5px/1.2 "Segoe UI", system-ui, sans-serif;
        letter-spacing: 0.03em;
        cursor: pointer;
        box-shadow: 0 3px 14px rgba(0, 0, 0, 0.44), 0 0 12px rgba(98, 232, 255, 0.24);
        transition: transform 0.16s ease, background 0.18s ease, box-shadow 0.18s ease, top 0.18s ease;
      }
      body.aw-hud-zen #awRealmExitBtn {
        top: 48px;
      }
      #awRealmExitBtn:hover {
        transform: translateY(-1px);
        background: linear-gradient(135deg, rgba(16, 38, 64, 0.94) 0%, rgba(24, 78, 98, 0.94) 100%);
        box-shadow: 0 5px 18px rgba(0, 0, 0, 0.54), 0 0 18px rgba(114, 244, 255, 0.46);
      }
      #awRealmExitBtn.show {
        display: inline-flex;
      }
    `;
    document.head.appendChild(styleEl);

    flashEl = document.createElement('div');
    flashEl.id = 'awRealmPortalFlash';
    bannerTagEl = document.createElement('div');
    bannerTagEl.className = 'rp-tag';
    bannerTitleEl = document.createElement('div');
    bannerTitleEl.className = 'rp-title';
    bannerSubEl = document.createElement('div');
    bannerSubEl.className = 'rp-sub';
    flashEl.appendChild(bannerTagEl);
    flashEl.appendChild(bannerTitleEl);
    flashEl.appendChild(bannerSubEl);
    document.body.appendChild(flashEl);

    exitBtnEl = document.createElement('button');
    exitBtnEl.id = 'awRealmExitBtn';
    exitBtnEl.type = 'button';
    exitBtnEl.textContent = '↩ Leave Realm';
    exitBtnEl.title = 'Leave the current realm and return to the Overworld';
    exitBtnEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      exitRealm();
    });
    document.body.appendChild(exitBtnEl);
  }

  initDomOverlay();

  function triggerDimensionalFlash(tag, title, sub, glowCss) {
    if (!flashEl) return;
    const glow = glowCss || '#62e8ff';
    flashEl.style.setProperty('--rp-glow', glow);
    flashEl.style.background = `radial-gradient(circle at 50% 50%, ${glow}68 0%, rgba(8,12,28,0.92) 78%)`;
    bannerTagEl.textContent = tag || '';
    bannerTitleEl.textContent = title || '';
    bannerSubEl.textContent = sub || '';
    flashEl.classList.add('active');
    scheduleTimer(() => {
      if (flashEl) flashEl.classList.remove('active');
    }, 1150);
  }

  /* ===== STATE & RUNTIME API ===== */

  let activeRealmId = null;
  let portalCooldown = 0;
  let lastRoof = null;
  let checkpoint = null;

  function hasDoor(r) {
    return Boolean(r && r.def && r.def.requiresDoorOpen === true);
  }

  function isRealmDoorOpen(r, side) {
    if (!hasDoor(r)) return true;
    if (typeof r.isDoorOpen === 'function') return Boolean(r.isDoorOpen(side));
    return false;
  }

  function resolveDoorTarget(realmId = 'celestia', which) {
    const id = realmId || 'celestia';
    const r = realmMap.get(id);
    if (!r || !hasDoor(r)) return null;
    const side = (which === 'overworld' || which === 'return')
      ? which
      : (activeRealmId === id ? 'return' : 'overworld');
    return { id, r, side };
  }

  function formatDoorState(id, r, side) {
    const raw = typeof r.getDoorState === 'function' ? r.getDoorState(side) : null;
    if (!raw) {
      const open = isRealmDoorOpen(r, side);
      return {
        realmId: id,
        which: side,
        open,
        opening: false,
        progress: open ? 1 : 0,
        target: open ? 1 : 0,
      };
    }
    return {
      realmId: id,
      which: raw.which || side,
      open: Boolean(raw.open),
      opening: Boolean(raw.opening),
      progress: Number.isFinite(raw.progress) ? raw.progress : 0,
      target: Number.isFinite(raw.target) ? raw.target : 0,
    };
  }

  function openRealmDoor(realmId = 'celestia', which) {
    const info = resolveDoorTarget(realmId, which);
    if (!info) return null;
    if (typeof info.r.openDoor === 'function') info.r.openDoor(info.side);
    return formatDoorState(info.id, info.r, info.side);
  }

  function closeRealmDoor(realmId = 'celestia', which) {
    const info = resolveDoorTarget(realmId, which);
    if (!info) return null;
    if (typeof info.r.closeDoor === 'function') info.r.closeDoor(info.side);
    return formatDoorState(info.id, info.r, info.side);
  }

  function getRealmDoorState(realmId = 'celestia', which) {
    const info = resolveDoorTarget(realmId, which);
    if (!info) return null;
    return formatDoorState(info.id, info.r, info.side);
  }

  function syncExitButton() {
    if (!exitBtnEl) return;
    const show = activeRealmId !== null && (!G || G.run !== false);
    exitBtnEl.classList.toggle('show', show);
    if (show) {
      const r = realmMap.get(activeRealmId);
      const label = r && r.def ? `↩ Leave ${r.def.shortName}` : '↩ Leave Realm';
      if (exitBtnEl.textContent !== label) exitBtnEl.textContent = label;
    }
  }

  function getRealmDef(id) {
    const r = id ? realmMap.get(id) : null;
    return r ? r.def : (id && DIMENSIONAL_REALMS[id] ? DIMENSIONAL_REALMS[id] : null);
  }

  function getPortalPos(id) {
    const r = id ? realmMap.get(id) : null;
    if (!r || !r.overworldPos) return null;
    return { x: r.overworldPos.x, y: r.overworldPos.y, z: r.overworldPos.z };
  }

  function isInRealm() {
    return activeRealmId !== null;
  }

  function getActiveRealm() {
    if (!activeRealmId) return null;
    const r = realmMap.get(activeRealmId);
    return r ? r.def : null;
  }

  function getAtmosphereOverride() {
    if (!activeRealmId) return null;
    const r = realmMap.get(activeRealmId);
    if (!r || !r.def || !r.def.atmosphere) return null;
    return r.def.atmosphere;
  }

  function floorAt(x, z, feetY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (activeRealmId) {
      const r = realmMap.get(activeRealmId);
      if (r && typeof r.floorAt === 'function') {
        const y = r.floorAt(x, z, feetY);
        if (Number.isFinite(y)) return y;
      }
      return null;
    }
    // Pocket-dimension coordinate band (x < -2000) fallback query across all mega-realms
    if (x < -2000) {
      for (let i = 0; i < realms.length; i++) {
        const r = realms[i];
        const d = r.def;
        if (Math.hypot(x - d.centerX, z - d.centerZ) <= d.radius + 80) {
          const y = typeof r.floorAt === 'function' ? r.floorAt(x, z, feetY) : null;
          if (Number.isFinite(y)) return y;
        }
      }
      return null;
    }
    if (Number.isFinite(feetY)) {
      const skyY = celestiaRealm.skyFloorAt(x, z, feetY);
      if (skyY != null) return skyY;
    }
    // Overworld portal terraces, steps & Ocean Portal marble sea-dais/pier
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      if (typeof r.overworldFloorAt === 'function') {
        const y = r.overworldFloorAt(x, z);
        if (Number.isFinite(y)) return y;
      }
    }
    return null;
  }

  function isNearOverworldPortal(x, z, pad = 16) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const p = Number.isFinite(pad) ? Math.max(0, pad) : 16;
    const clearR = 24 + p;
    const clearR2 = clearR * clearR;
    const corrHalfW = 16 + p * 0.5;
    const corrMaxZ = 44 + p * 0.5;
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      const ox = r.overworldPos ? r.overworldPos.x : r.def.overworldX;
      const oz = r.overworldPos ? r.overworldPos.z : r.def.overworldZ;
      const dx = x - ox;
      const dz = z - oz;
      if (dx * dx + dz * dz <= clearR2) return true;
      if (Math.abs(dx) <= corrHalfW && dz >= -6 && dz <= corrMaxZ) return true;
    }
    return false;
  }

  function collide(pos, rad = 0.45) {
    if (!activeRealmId || !pos) return false;
    const r = realmMap.get(activeRealmId);
    if (!r || typeof r.collide !== 'function') return false;
    const px = pos.x, py = pos.y, pz = pos.z;
    const res = r.collide(pos, rad);
    return Boolean(res) || Math.abs(pos.x - px) > 1e-6 || Math.abs(pos.y - py) > 1e-6 || Math.abs(pos.z - pz) > 1e-6;
  }

  function collideOverworld(pos, rad = 0.45) {
    if (activeRealmId || !pos) return false;
    if (pos === P?.pos && P.climbing) return false;
    let hit = false;
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      if (!r || typeof r.collideOverworld !== 'function') continue;
      const px = pos.x, py = pos.y, pz = pos.z;
      const res = r.collideOverworld(pos, rad);
      if (Boolean(res) || Math.abs(pos.x - px) > 1e-6 || Math.abs(pos.y - py) > 1e-6 || Math.abs(pos.z - pz) > 1e-6) {
        hit = true;
      }
    }
    return hit;
  }

  function resetPlayerPose(tx, ty, tz, faceAng, camPitch) {
    lastRoof = checkpoint = null;
    if (P) {
      if (P.pos && P.pos.set) P.pos.set(tx, ty, tz);
      else if (P.pos) { P.pos.x = tx; P.pos.y = ty; P.pos.z = tz; }
      if (P.vel && P.vel.set) P.vel.set(0, 0, 0);
      P.vy = 0;
      P.grounded = true;
      P.flying = false;
      P.flyBoost = false;
      P.flyAlt = 0;
      P.swimming = false;
      P.wading = false;
      P.swimFast = false;
      P.waterDepth = 0;
      P.face = faceAng;
      P.faceT = faceAng;
    }
    if (CAM) {
      CAM.yaw = faceAng + Math.PI;
      CAM.pitch = camPitch;
      if (CAM.look && CAM.look.set) CAM.look.set(tx, ty + 1.45, tz);
    }
    if (loco && typeof loco.reset === 'function') loco.reset();
  }

  function teleportToPortal(realmId) {
    const r = realmMap.get(realmId);
    if (!r) return null;

    if (activeRealmId !== null) {
      exitRealm({ keepPosition: true, silent: true });
    }
    if (onBeforeTeleportToPortal) onBeforeTeleportToPortal(realmId);

    const ap = r.approachPos || { x: r.overworldPos.x, y: r.overworldPos.y, z: r.overworldPos.z + 18, face: Math.PI };
    const tx = ap.x;
    const tz = ap.z;
    if (updateTerrain) updateTerrain(tx, tz, true);

    const owFloor = typeof r.overworldFloorAt === 'function' ? r.overworldFloorAt(tx, tz) : null;
    const rawGy = Number.isFinite(owFloor)
      ? owFloor
      : (Number.isFinite(ap.y) ? ap.y : (groundY ? groundY(tx, tz) : r.overworldPos.y));
    const ty = Number.isFinite(rawGy) ? Math.max(rawGy, WATER_Y - 0.1) : r.overworldPos.y;
    const faceAng = Number.isFinite(ap.face) ? ap.face : Math.atan2(r.overworldPos.x - tx, r.overworldPos.z - tz);

    resetPlayerPose(tx, ty, tz, faceAng, 0.14);

    portalCooldown = 1.4;
    if (burst) {
      burst(tx, ty + 1.3, tz, 38, r.def.color, 7.2, 2.4);
      burst(r.overworldPos.x, r.overworldPos.y + 6.0, r.overworldPos.z, 32, r.def.secondary, 6.2, 2.2);
    }
    if (toast) {
      if (r === celestiaRealm) {
        toast('✦ CELESTIA · Door [E] ahead · Parkour [Space] to the right →');
      } else if (hasDoor(r) && !isRealmDoorOpen(r, 'overworld')) {
        toast(`✦ ${r.def.portalTitle} — Press [E] to open the door!`);
      } else {
        toast(`✦ ${r.def.portalTitle} — Press [E] or step into the portal!`);
      }
    }
    if (logMsg) logMsg(`Teleported to ${r.def.portalTitle} (${r.def.name})`);

    return r;
  }

  function enterRealm(realmId, arrival = null) {
    const r = realmMap.get(realmId);
    if (!r) return null;
    if (activeRealmId) exitRealm({ keepPosition: true, silent: true });
    const d = r.def;
    if (typeof r.closeDoor === 'function') r.closeDoor('return');

    activeRealmId = d.id;
    for (let i = 0; i < realms.length; i++) {
      const item = realms[i];
      const isTarget = item.def.id === activeRealmId;
      if (item.realmGroup) item.realmGroup.visible = isTarget;
      if (item.portalGroup) item.portalGroup.visible = false;
    }

    const sp = arrival || r.spawnPos || {
      x: d.centerX + (d.spawnOffset ? d.spawnOffset[0] : 0),
      y: d.floorY,
      z: d.centerZ + (d.spawnOffset ? d.spawnOffset[1] : 34),
      face: Math.PI,
    };
    const sx = sp.x;
    const sz = sp.z;
    const sampledFloor = typeof r.floorAt === 'function' ? r.floorAt(sx, sz) : null;
    const sy = Number.isFinite(sampledFloor) ? sampledFloor : (Number.isFinite(sp.y) ? sp.y : d.floorY);
    const face = Number.isFinite(sp.face) ? sp.face : Math.PI;

    if (arrival) {
      // Already standing on the island. Keep the camera, heading and stride.
      lastRoof = checkpoint = null;
      P.pos.set(sx, sy, sz);
      CAM?.look?.set(sx, sy + 1.45, sz);
      loco?.reset?.();
    } else {
      resetPlayerPose(sx, sy, sz, face, 0.16);
    }
    r.enter?.();

    portalCooldown = 2.0;
    syncExitButton();

    if (!arrival) triggerDimensionalFlash(
      '✦ ENTERING NEW REALM ✦',
      d.name,
      d.subtitle,
      d.hexCss
    );
    if (burst) burst(sx, sy + 1.5, sz, 56, d.color, 8.6, 2.8);
    if (!arrival && addShake) addShake(0.32);
    if (toast) toast(`✦ ${d.shortName.toUpperCase()} · ${d.name}`);
    if (logMsg) logMsg(`Entered ${d.shortName}: ${d.name}`);
    if (onEnterRealm) onEnterRealm(d.id, d);

    return d;
  }

  function exitRealm(opts = {}) {
    const prevId = activeRealmId;
    realmMap.get(prevId)?.leave?.();
    for (let i = 0; i < realms.length; i++) {
      const item = realms[i];
      if (item.realmGroup) item.realmGroup.visible = false;
      if (item.portalGroup) item.portalGroup.visible = true;
    }
    activeRealmId = null;
    syncExitButton();

    if (!prevId) return null;
    const r = realmMap.get(prevId);

    if (!opts.keepPosition && r) {
      const ap = r.approachPos || { x: r.overworldPos.x, y: r.overworldPos.y, z: r.overworldPos.z + 18, face: Math.PI };
      const tx = opts.toVillage ? 0 : ap.x;
      const tz = opts.toVillage ? 0 : ap.z;
      if (updateTerrain) updateTerrain(tx, tz, true);

      let ty;
      if (opts.toVillage) {
        const vGy = groundY ? groundY(0, 0) : 1.5;
        ty = Number.isFinite(vGy) ? vGy : 1.5;
      } else {
        const owFloor = typeof r.overworldFloorAt === 'function' ? r.overworldFloorAt(tx, tz) : null;
        const rawGy = Number.isFinite(owFloor)
          ? owFloor
          : (Number.isFinite(ap.y) ? ap.y : (groundY ? groundY(tx, tz) : r.overworldPos.y));
        ty = Number.isFinite(rawGy) ? Math.max(rawGy, WATER_Y - 0.1) : r.overworldPos.y;
      }
      const faceAng = opts.toVillage ? 0 : (Number.isFinite(ap.face) ? ap.face : Math.PI);
      resetPlayerPose(tx, ty, tz, faceAng, 0.18);

      if (!opts.silent) {
        triggerDimensionalFlash(
          '✦ RETURN TO OVERWORLD ✦',
          opts.toVillage ? 'Sakura Village' : 'Aether Overworld',
          `Safely left ${r.def.shortName}`,
          '#42f8cc'
        );
        if (burst) burst(tx, ty + 1.3, tz, 42, 0x42f8cc, 7.6, 2.5);
        if (toast) toast(`✦ LEFT ${r.def.shortName.toUpperCase()} · RETURNED TO OVERWORLD`);
        if (logMsg) logMsg(`Left ${r.def.shortName}, returned to the Overworld.`);
      }
    }

    portalCooldown = 2.0;
    if (onExitRealm) onExitRealm(prevId, opts);
    return prevId;
  }

  function syncExternalTeleport(pos) {
    if (!activeRealmId || !pos) return false;
    const r = realmMap.get(activeRealmId);
    if (!r) return false;
    const d = r.def;
    const dist = Math.hypot((pos.x || 0) - d.centerX, (pos.z || 0) - d.centerZ);
    if (!Number.isFinite(dist) || dist > d.radius + 80) {
      exitRealm({ keepPosition: true, silent: true });
      return true;
    }
    return false;
  }

  function getInteractPrompt(pos) {
    if (!pos) return null;
    if (activeRealmId) {
      const r = realmMap.get(activeRealmId);
      if (!r || !r.returnPos) return null;
      const d = Math.hypot(pos.x - r.returnPos.x, pos.z - r.returnPos.z);
      if (hasDoor(r)) {
        if (d <= 8.5) {
          if (!isRealmDoorOpen(r, 'return')) {
            return '[E] Open Door · Return to Overworld';
          }
          return '[E] Step Through Door · Return to Overworld';
        }
        return r.getInteractPrompt?.(pos) ?? null;
      }
      if (d <= 7.5) return `[E] Leave ${r.def.shortName} · Return to Overworld`;
      return r.getInteractPrompt?.(pos) ?? null;
    }
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      const op = r.overworldPos;
      if (!op) continue;
      const maxRange = hasDoor(r) ? 9.0 : 8.5;
      const d = Math.hypot(pos.x - op.x, pos.z - op.z);
      const dy = Math.abs((pos.y || 0) - op.y);
      if (d <= maxRange && d < bestD && dy < 10.0) {
        bestD = d;
        best = r;
      }
    }
    if (!best) return null;
    if (hasDoor(best)) {
      if (!isRealmDoorOpen(best, 'overworld')) {
        return `[E] Open Door · ${best.def.shortName} (${best.def.name})`;
      }
      return `[E] Step Through Door · ${best.def.shortName}`;
    }
    return `[E] Enter ${best.def.shortName} · ${best.def.name}`;
  }

  function interact(pos) {
    if (!pos) return false;
    if (activeRealmId) {
      const r = realmMap.get(activeRealmId);
      if (!r || !r.returnPos) return false;
      const d = Math.hypot(pos.x - r.returnPos.x, pos.z - r.returnPos.z);
      const maxRange = hasDoor(r) ? 8.5 : 7.5;
      if (d <= maxRange) {
        if (hasDoor(r) && !isRealmDoorOpen(r, 'return')) {
          const stBefore = typeof r.getDoorState === 'function' ? r.getDoorState('return') : null;
          const alreadyOpening = Boolean(stBefore && (stBefore.opening || stBefore.target >= 0.5));
          if (typeof r.openDoor === 'function') r.openDoor('return');
          if (!alreadyOpening) {
            const rp = r.returnPos;
            if (burst) burst(rp.x, rp.y + 3.6, rp.z, 48, r.def.secondary || r.def.color, 7.6, 2.4);
            if (addShake) addShake(0.20);
            if (toast) toast('🚪 RETURN DOOR OPENED — STEP THROUGH TO RETURN TO OVERWORLD!');
            if (logMsg) logMsg(`Opened return door from ${r.def.shortName}`);
          }
          return true;
        }
        exitRealm();
        return true;
      }
      const subRes = r.interact?.(pos);
      if (!subRes) return false;
      if (subRes === true) return true;
      if (typeof subRes === 'object' && subRes.handled) {
        if (P) {
          if (Number.isFinite(subRes.hpDelta) && subRes.hpDelta !== 0) {
            const maxHp = Number.isFinite(P.maxHp) ? P.maxHp : 200;
            P.hp = Math.min(maxHp, Math.max(0, (P.hp || 0) + subRes.hpDelta));
          }
          if (Number.isFinite(subRes.stDelta) && subRes.stDelta !== 0 && Number.isFinite(P.st)) {
            const maxSt = Number.isFinite(P.maxSt) ? P.maxSt : 100;
            P.st = Math.min(maxSt, Math.max(0, P.st + subRes.stDelta));
          }
        }
        if (subRes.message && toast) toast(subRes.message);
        if (subRes.kind === 'station' && (subRes.hpDelta || 0) > 0 && burst) {
          burst(pos.x, (pos.y || 0) + 1.2, pos.z, 26, r.def.color, 5.4, 1.8);
        }
        return { ...subRes, applied: true };
      }
      return Boolean(subRes);
    }
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      const op = r.overworldPos;
      if (!op) continue;
      const maxRange = hasDoor(r) ? 9.0 : 8.5;
      const d = Math.hypot(pos.x - op.x, pos.z - op.z);
      const dy = Math.abs((pos.y || 0) - op.y);
      if (d <= maxRange && d < bestD && dy < 10.0) {
        bestD = d;
        best = r;
      }
    }
    if (best) {
      if (hasDoor(best) && !isRealmDoorOpen(best, 'overworld')) {
        const stBefore = typeof best.getDoorState === 'function' ? best.getDoorState('overworld') : null;
        const alreadyOpening = Boolean(stBefore && (stBefore.opening || stBefore.target >= 0.5));
        if (typeof best.openDoor === 'function') best.openDoor('overworld');
        if (!alreadyOpening) {
          const op = best.overworldPos;
          if (burst && op) burst(op.x, op.y + 3.6, op.z, 48, best.def.color, 7.6, 2.4);
          if (addShake) addShake(0.20);
          if (toast) toast(`🚪 ${best.def.shortName.toUpperCase()} DOOR OPENED — STEP THROUGH TO ENTER NEW REALM!`);
          if (logMsg) logMsg(`Opened ${best.def.shortName} door (${best.def.name})`);
        }
        return true;
      }
      enterRealm(best.def.id);
      return true;
    }
    return false;
  }

  function updateAscent(pos) {
    if (!P || !pos || P.dead || P.flying || P.gliding || P.plunging || P.skyUlt > 0) {
      lastRoof = checkpoint = null;
      return;
    }
    const { ascent } = celestiaRealm;
    if (P.grounded) {
      const arrival = celestiaRealm.islandArrival(pos);
      if (arrival) {
        enterRealm('celestia', arrival);
        return;
      }
      const roof = ascent.supportAt(pos.x, pos.z, pos.y);
      if (!roof || Math.abs(pos.y - roof.y) > 0.12) {
        lastRoof = checkpoint = null;
        return;
      }
      if (roof.checkpoint && roof !== checkpoint) {
        checkpoint = roof;
        toast?.(roof === ascent.dock ? '✦ Celestia · Walk onto the island' :
          roof.i ? '✦ Checkpoint · ' + roof.i + ' / ' + ascent.dock.i : '✦ Parkour · Jump with [Space] and follow the arrows');
      }
      lastRoof = roof;
    } else if (lastRoof && checkpoint && pos.y < lastRoof.y - 6) {
      // Recover only a local missed jump, never an external teleport.
      if (P.vy < 0 && Math.hypot(pos.x - lastRoof.x, pos.z - lastRoof.z) < 18) {
        const s = checkpoint;
        resetPlayerPose(s.x, s.y, s.z, s.yaw, 0.28);
        lastRoof = checkpoint = s;
        toast?.('✦ Back at checkpoint · ' + s.i + ' / ' + ascent.dock.i);
      } else {
        lastRoof = checkpoint = null;
      }
    }
  }

  function update(dt, t, playerPos) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    const safeT = Number.isFinite(t) ? t : 0;
    if (portalCooldown > 0) portalCooldown = Math.max(0, portalCooldown - safeDt);

    if (playerPos) syncExternalTeleport(playerPos);
    if (!activeRealmId && safeDt > 0) updateAscent(playerPos);
    syncExitButton();

    if (activeRealmId) {
      const r = realmMap.get(activeRealmId);
      if (r && typeof r.update === 'function') {
        r.update(safeDt, safeT, playerPos, true);
      }
    } else {
      for (let i = 0; i < realms.length; i++) {
        const r = realms[i];
        if (typeof r.update === 'function') {
          r.update(safeDt, safeT, playerPos, false);
        }
      }
    }

    // Walk-in Auto-Portal when on foot & cooldown elapsed
    const canAutoPortal = portalCooldown <= 0 && playerPos && (!P || (!P.dead && !P.flying));
    if (canAutoPortal) {
      if (activeRealmId) {
        const r = realmMap.get(activeRealmId);
        if (r && r.returnPos) {
          const doorRealm = hasDoor(r);
          if (!doorRealm || isRealmDoorOpen(r, 'return')) {
            const triggerR = doorRealm ? 3.6 : 3.8;
            if (Math.hypot(playerPos.x - r.returnPos.x, playerPos.z - r.returnPos.z) < triggerR) {
              exitRealm();
            }
          }
        }
      } else {
        for (let i = 0; i < realms.length; i++) {
          const r = realms[i];
          const op = r.overworldPos;
          if (!op) continue;
          const doorRealm = hasDoor(r);
          if (doorRealm && !isRealmDoorOpen(r, 'overworld')) continue;
          const triggerR = doorRealm ? 3.6 : 4.2;
          const d = Math.hypot(playerPos.x - op.x, playerPos.z - op.z);
          const dy = Math.abs((playerPos.y || 0) - op.y);
          if (d < triggerR && dy < 5.5) {
            enterRealm(r.def.id);
            break;
          }
        }
      }
    }
  }

  function isIndoor(pos) {
    if (!activeRealmId || !pos) return false;
    const r = realmMap.get(activeRealmId);
    return r && typeof r.isIndoor === 'function' ? Boolean(r.isIndoor(pos)) : false;
  }

  function houseAt(x, z, y) {
    if (!activeRealmId) return null;
    const r = realmMap.get(activeRealmId);
    if (!r || typeof r.houseAt !== 'function') return null;
    const h = r.houseAt(x, z, y);
    return h ? { realmId: activeRealmId, id: h.id, name: h.name, index: h.idx } : null;
  }

  function constrainCamera(a, b, dt, player) {
    if (!activeRealmId || !a || !b) return;
    const r = realmMap.get(activeRealmId);
    if (!r || typeof r.constrainCamera !== 'function') return;
    // Supports standard (eye, focus, dt, player) AND 2-arg (lookPos, camPos) callers seamlessly!
    let eye = a;
    let focus = b;
    let safeDt = dt;
    let safePlayer = player ?? P?.pos ?? null;
    if (dt === undefined && player === undefined && P?.pos && a.distanceToSquared && b.distanceToSquared) {
      if (a.distanceToSquared(P.pos) < b.distanceToSquared(P.pos)) {
        focus = a;
        eye = b;
      }
      safeDt = 0.016;
    }
    r.constrainCamera(eye, focus, safeDt ?? 0.016, safePlayer);
  }

  function getEnterableHouses(realmId) {
    if (realmId) {
      const r = realmMap.get(realmId);
      return r && typeof r.getEnterableHouses === 'function' ? r.getEnterableHouses() : [];
    }
    if (activeRealmId) {
      const r = realmMap.get(activeRealmId);
      return r && typeof r.getEnterableHouses === 'function' ? r.getEnterableHouses() : [];
    }
    const all = [];
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      if (r && typeof r.getEnterableHouses === 'function') {
        const list = r.getEnterableHouses();
        for (let j = 0; j < list.length; j++) all.push(list[j]);
      }
    }
    return all;
  }

  function getMinimapMarkers() {
    const out = [];
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      const d = r.def;
      const op = r.overworldPos;
      out.push({
        id: d.id,
        name: d.name,
        shortName: d.shortName,
        mapLabel: d.mapLabel || DEFAULT_MAP_LABELS[d.id] || (d.shortName || d.id).toUpperCase(),
        subtitle: d.subtitle,
        portalTitle: d.portalTitle,
        x: op ? op.x : d.overworldX,
        z: op ? op.z : d.overworldZ,
        hexCss: d.hexCss,
        secCss: d.secCss,
      });
    }
    return out;
  }

  function getStats() {
    const byRealm = {};
    let minRadius = Infinity;
    let maxRadius = 0;
    let minCenterSeparation = Infinity;
    for (let i = 0; i < realms.length; i++) {
      const r = realms[i];
      const d = r.def;
      byRealm[d.id] = typeof r.getStats === 'function' ? r.getStats() : null;
      if (Number.isFinite(d.radius)) {
        if (d.radius < minRadius) minRadius = d.radius;
        if (d.radius > maxRadius) maxRadius = d.radius;
      }
      for (let j = i + 1; j < realms.length; j++) {
        const o = realms[j].def;
        const sep = Math.hypot(d.centerX - o.centerX, d.centerZ - o.centerZ);
        if (sep < minCenterSeparation) minCenterSeparation = sep;
      }
    }
    return {
      activeRealmId,
      realmCount: realms.length,
      minRadius: Number.isFinite(minRadius) ? minRadius : 0,
      maxRadius,
      minCenterSeparation: Number.isFinite(minCenterSeparation) ? Math.round(minCenterSeparation) : 0,
      byRealm,
    };
  }

  function dispose() {
    for (const id of pendingTimers) clearTimeout(id);
    pendingTimers.clear();

    for (let i = 0; i < realms.length; i++) {
      if (realms[i] && typeof realms[i].dispose === 'function') {
        realms[i].dispose();
      }
    }

    if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    if (flashEl && flashEl.parentNode) flashEl.parentNode.removeChild(flashEl);
    if (exitBtnEl && exitBtnEl.parentNode) exitBtnEl.parentNode.removeChild(exitBtnEl);
    styleEl = null;
    flashEl = null;
    bannerTagEl = null;
    bannerTitleEl = null;
    bannerSubEl = null;
    exitBtnEl = null;
    activeRealmId = null;
  }

  return {
    realms,
    pirateRealm,
    getRealmDef,
    getPortalPos,
    isInRealm,
    getActiveRealm,
    getAtmosphereOverride,
    floorAt,
    isIndoor,
    houseAt,
    constrainCamera,
    getEnterableHouses,
    findLedge: (pos, face, launchY) => activeRealmId ? null : celestiaRealm.ascent.findLedge(pos, face, launchY),
    isNearOverworldPortal,
    collide,
    collideOverworld,
    openRealmDoor,
    closeRealmDoor,
    getRealmDoorState,
    teleportToPortal,
    enterRealm,
    exitRealm,
    syncExternalTeleport,
    getInteractPrompt,
    interact,
    update,
    getMinimapMarkers,
    getStats,
    dispose,
  };
}
