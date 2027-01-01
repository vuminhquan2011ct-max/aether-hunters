/* ============================================================================
 * AETHER HUNTERS — Studio Photo Mode ([O])
 *   - Cleanly pauses gameplay world simulation while keeping WebGL live @ 60 FPS
 *   - Hides gameplay HUD & unlocks smooth WASD / Q-E / Mouse Free-Cam
 *   - Live Time-of-Day slider, 5 Weather presets, FOV (25-90°), Roll (-30..+30°)
 *   - 5 Cinematic Color Filters (Natural, Shinkai, Golden, Cyber, Noir)
 *   - 1-Click PNG Capture (bakes active filter & triggers fresh frame before read)
 *   - Strictly 0 raw pow(, 0 Math.pow(, 100% headless Node safe, clean dispose()
 * ============================================================================ */

export const PHOTO_FILTERS = [
  { id: 'natural', label: 'Natural',     css: 'none' },
  { id: 'shinkai', label: 'Shinkai',     css: 'saturate(1.24) contrast(1.08) brightness(1.04) hue-rotate(-4deg)' },
  { id: 'golden',  label: 'Golden Hour', css: 'sepia(0.22) saturate(1.28) contrast(1.06) brightness(1.04)' },
  { id: 'cyber',   label: 'Cyber Neon',  css: 'contrast(1.18) saturate(1.38) hue-rotate(12deg) brightness(1.02)' },
  { id: 'noir',    label: 'Film Noir',   css: 'grayscale(1) contrast(1.28) brightness(0.98)' },
];

const WEATHER_PRESETS = [
  { id: 'clear',       label: '☀ Sunny' },
  { id: 'golden_mist', label: '🌅 Mist' },
  { id: 'overcast',    label: '☁ Cloudy' },
  { id: 'light_rain',  label: '🌦 Light Rain' },
  { id: 'rain_shower', label: '🌧 Rain Shower' },
];

const FILTER_MAP = Object.fromEntries(PHOTO_FILTERS.map((f) => [f.id, f]));
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const FOV_MIN = 25;
const FOV_MAX = 90;
const ROLL_MIN = -30;
const ROLL_MAX = 30;
const MAX_FREE_RADIUS = 180;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

function formatClock(hours) {
  const hNorm = ((finiteOr(hours, 10) % 24) + 24) % 24;
  const hh = Math.floor(hNorm);
  const mm = Math.floor((hNorm - hh) * 60);
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}

function makePhotoFilename() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    'aether_hunters_' +
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '_' +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds()) +
    '.png'
  );
}

const PHOTO_CSS = `
body.aw-photo-mode #hud,
body.aw-photo-mode #gear,
body.aw-photo-mode #fpsBadge,
body.aw-photo-mode #doorPrompt,
body.aw-photo-mode #awStoryTracker,
body.aw-photo-mode #awChapterCard,
body.aw-photo-mode #awRealmExitBtn,
body.aw-photo-mode #awBossArenaExitBtn,
body.aw-photo-mode #awExpLauncher,
body.aw-photo-mode #awExpDrawer,
body.aw-photo-mode #awCommerceHud,
body.aw-photo-mode #awShopModal,
body.aw-photo-mode #awBackpackModal,
body.aw-photo-mode #supercarHud,
body.aw-photo-mode #streetRaceHud,
body.aw-photo-mode #awGauntletHud,
body.aw-photo-mode #shadowGauntletHud,
body.aw-photo-mode #shadow-gauntlet-hud,
body.aw-photo-mode #training-arena-hud,
body.aw-photo-mode #awBountyModal,
body.aw-photo-mode #bounty-board-modal,
body.aw-photo-mode #igrisAriseCallout,
body.aw-photo-mode #gripPropBtn,
body.aw-photo-mode .aw-npc-tag {
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: hidden !important;
}
#awPhotoPanel {
  position: fixed;
  right: 14px;
  top: 50%;
  transform: translateY(-50%) translateX(118%);
  width: min(278px, 88vw);
  max-height: calc(100vh - 28px);
  overflow-y: auto;
  z-index: 48;
  padding: 12px 13px 11px;
  border-radius: 14px;
  border: 1.4px solid rgba(232, 212, 162, 0.72);
  background: linear-gradient(168deg, rgba(16, 22, 40, 0.90), rgba(10, 14, 28, 0.94));
  color: #f7f1e1;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 34px rgba(4, 8, 22, 0.65), inset 0 0 0 1px rgba(232, 212, 162, 0.14);
  pointer-events: none;
  opacity: 0;
  transition: transform 0.24s cubic-bezier(.2,.8,.2,1), opacity 0.2s ease;
  user-select: none;
}
#awPhotoPanel.show {
  transform: translateY(-50%) translateX(0);
  pointer-events: auto;
  opacity: 1;
}
#awPhotoPanel.ui-hidden {
  transform: translateY(-50%) translateX(118%);
  pointer-events: none;
  opacity: 0;
}
.awp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid rgba(232, 212, 162, 0.26);
}
.awp-title {
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: #e8d4a2;
  display: flex;
  align-items: center;
  gap: 6px;
}
.awp-close {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(232, 212, 162, 0.56);
  background: rgba(232, 212, 162, 0.12);
  color: #f7f1e1;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}
.awp-close:hover { background: rgba(232, 212, 162, 0.28); color: #fff; }
.awp-sec {
  margin-top: 8px;
  margin-bottom: 4px;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: rgba(232, 212, 162, 0.88);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.awp-sec span.awp-val {
  color: #76f0ff;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}
.awp-range {
  width: 100%;
  accent-color: #e8d4a2;
  cursor: pointer;
  margin: 2px 0 4px;
}
.awp-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 3px;
}
.awp-pill {
  flex: 1 1 auto;
  min-width: 68px;
  padding: 4px 7px;
  border-radius: 7px;
  border: 1px solid rgba(232, 212, 162, 0.34);
  background: rgba(255, 255, 255, 0.06);
  color: #ebe4d4;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.awp-pill:hover { border-color: rgba(232, 212, 162, 0.72); background: rgba(232, 212, 162, 0.16); }
.awp-pill.active {
  background: linear-gradient(180deg, #f7ebd0, #d8ba78);
  color: #141a2b;
  border-color: #fff6dc;
  font-weight: 800;
}
.awp-actions {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 6px;
  margin-top: 11px;
}
.awp-snap {
  padding: 8px 12px;
  border-radius: 10px;
  border: 1.4px solid #fff3cf;
  background: linear-gradient(135deg, #ffe7a8 0%, #7ef2ff 100%);
  color: #10182a;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(118, 240, 255, 0.34);
  transition: transform 0.14s, filter 0.14s;
}
.awp-snap:hover { transform: translateY(-1px); filter: brightness(1.06); }
.awp-snap:active { transform: translateY(0) scale(0.97); }
.awp-reset {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid rgba(232, 212, 162, 0.5);
  background: rgba(255, 255, 255, 0.08);
  color: #f7f1e1;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
.awp-reset:hover { background: rgba(232, 212, 162, 0.22); }
.awp-help {
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid rgba(232, 212, 162, 0.18);
  font-size: 9.8px;
  line-height: 1.45;
  color: rgba(216, 228, 246, 0.82);
}
#awPhotoPeekBtn {
  position: fixed;
  right: 14px;
  top: 14px;
  z-index: 49;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid rgba(232, 212, 162, 0.65);
  background: rgba(14, 20, 36, 0.78);
  color: #f7f1e1;
  font: 700 11px/1.2 'Segoe UI', system-ui, sans-serif;
  cursor: pointer;
  display: none;
  backdrop-filter: blur(8px);
}
#awPhotoPeekBtn.show { display: inline-flex; align-items: center; gap: 6px; }
#awPhotoFlash {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: #ffffff;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.28s ease-out;
}
#awPhotoFlash.flash { opacity: 0.78; transition: none; }
`;

export function createPhotoMode({
  THREE,
  camera,
  renderer,
  S,
  applyTime,
  setWeather,
  getWeather,
  onToggle,
  renderFrame,
} = {}) {
  let active = false;
  let disposed = false;
  let uiHidden = false;
  let currentFilter = 'natural';
  let currentFov = clamp(finiteOr(camera?.fov, finiteOr(S?.fov, 50)), FOV_MIN, FOV_MAX);
  let currentRoll = 0; // degrees [-30..+30]
  let captures = 0;

  let yaw = 0;
  let pitch = 0;

  const hasThreeVec = !!(THREE && THREE.Vector3 && THREE.Euler && THREE.Quaternion);
  const anchorPos = hasThreeVec ? new THREE.Vector3() : { x: 0, y: 0, z: 0 };
  const savedPos = hasThreeVec ? new THREE.Vector3() : { x: 0, y: 0, z: 0 };
  const savedQuat = hasThreeVec ? new THREE.Quaternion() : { x: 0, y: 0, z: 0, w: 1 };
  const savedEuler = hasThreeVec ? new THREE.Euler(0, 0, 0, 'YXZ') : { x: 0, y: 0, z: 0, order: 'YXZ' };
  let savedFov = currentFov;
  let savedCanvasFilter = '';

  const tmpEuler = hasThreeVec ? new THREE.Euler(0, 0, 0, 'YXZ') : { x: 0, y: 0, z: 0, order: 'YXZ' };
  const tmpFwd = hasThreeVec ? new THREE.Vector3() : { x: 0, y: 0, z: -1 };
  const tmpRight = hasThreeVec ? new THREE.Vector3() : { x: 1, y: 0, z: 0 };
  const tmpMove = hasThreeVec ? new THREE.Vector3() : { x: 0, y: 0, z: 0 };

  const hasDom = typeof document !== 'undefined' && !!document.body;
  let styleEl = null;
  let panelEl = null;
  let peekBtn = null;
  let flashEl = null;
  let timeSlider = null;
  let timeValEl = null;
  let fovSlider = null;
  let fovValEl = null;
  let rollSlider = null;
  let rollValEl = null;
  const filterBtns = new Map();
  const weatherBtns = new Map();

  const drag = { active: false, pointerId: null, x: 0, y: 0 };

  function syncCameraOrientation() {
    if (!camera) return;
    if (camera.rotation) {
      if (camera.rotation.order !== 'YXZ') camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      camera.rotation.z = currentRoll * DEG2RAD;
    }
    if (hasThreeVec && camera.quaternion && camera.quaternion.setFromEuler) {
      tmpEuler.set(pitch, yaw, currentRoll * DEG2RAD, 'YXZ');
      camera.quaternion.setFromEuler(tmpEuler);
    }
  }

  function applyCanvasFilter() {
    const dom = renderer?.domElement;
    if (!dom || !dom.style) return;
    if (active) {
      const def = FILTER_MAP[currentFilter] || PHOTO_FILTERS[0];
      dom.style.filter = def.css;
    } else {
      dom.style.filter = savedCanvasFilter || '';
    }
  }

  function syncPanelUI() {
    if (!panelEl) return;
    panelEl.classList.toggle('show', active && !uiHidden);
    panelEl.classList.toggle('ui-hidden', active && uiHidden);
    if (peekBtn) peekBtn.classList.toggle('show', active && uiHidden);

    if (timeSlider && S && Number.isFinite(S.time)) {
      timeSlider.value = String(S.time);
    }
    if (timeValEl) {
      timeValEl.textContent = formatClock(S?.time ?? 10);
    }
    if (fovSlider) fovSlider.value = String(Math.round(currentFov));
    if (fovValEl) fovValEl.textContent = Math.round(currentFov) + '°';
    if (rollSlider) rollSlider.value = String(Math.round(currentRoll));
    if (rollValEl) rollValEl.textContent = (currentRoll > 0 ? '+' : '') + Math.round(currentRoll) + '°';

    for (const [id, btn] of filterBtns.entries()) {
      btn.classList.toggle('active', id === currentFilter);
    }
    const ws = typeof getWeather === 'function' ? getWeather() : null;
    const activeW = ws?.mode || ws?.preset || ws?.name || '';
    for (const [id, btn] of weatherBtns.entries()) {
      btn.classList.toggle('active', id === activeW);
    }
  }

  function resetCameraToEntry() {
    if (!active || !camera) return;
    if (camera.position && savedPos) {
      camera.position.x = savedPos.x;
      camera.position.y = savedPos.y;
      camera.position.z = savedPos.z;
    }
    if (hasThreeVec && camera.quaternion && savedQuat) {
      camera.quaternion.copy(savedQuat);
      tmpEuler.setFromQuaternion(savedQuat, 'YXZ');
      yaw = finiteOr(tmpEuler.y, 0);
      pitch = clamp(finiteOr(tmpEuler.x, 0), -1.42, 1.42);
    } else {
      yaw = finiteOr(savedEuler.y, 0);
      pitch = clamp(finiteOr(savedEuler.x, 0), -1.42, 1.42);
    }
    currentRoll = 0;
    currentFov = clamp(finiteOr(savedFov, 50), FOV_MIN, FOV_MAX);
    camera.fov = currentFov;
    camera.updateProjectionMatrix?.();
    syncCameraOrientation();
    syncPanelUI();
  }

  function setFilter(f) {
    if (typeof f !== 'string') return currentFilter;
    const key = f.trim().toLowerCase();
    if (!FILTER_MAP[key]) return currentFilter;
    currentFilter = key;
    if (active) applyCanvasFilter();
    syncPanelUI();
    return currentFilter;
  }

  function setFov(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return currentFov;
    currentFov = clamp(n, FOV_MIN, FOV_MAX);
    if (active && camera) {
      camera.fov = currentFov;
      camera.updateProjectionMatrix?.();
    }
    syncPanelUI();
    return currentFov;
  }

  function setRoll(r) {
    const n = Number(r);
    if (!Number.isFinite(n)) return currentRoll;
    currentRoll = clamp(n, ROLL_MIN, ROLL_MAX);
    if (active) syncCameraOrientation();
    syncPanelUI();
    return currentRoll;
  }

  function enter() {
    if (disposed || active) return active;
    active = true;
    uiHidden = false;

    if (camera) {
      if (camera.position) {
        savedPos.x = finiteOr(camera.position.x, 0);
        savedPos.y = finiteOr(camera.position.y, 2);
        savedPos.z = finiteOr(camera.position.z, 5);
        anchorPos.x = savedPos.x;
        anchorPos.y = savedPos.y;
        anchorPos.z = savedPos.z;
      }
      savedFov = clamp(finiteOr(camera.fov, finiteOr(S?.fov, 50)), FOV_MIN, FOV_MAX);
      currentFov = savedFov;
      currentRoll = 0;
      if (hasThreeVec && camera.quaternion) {
        savedQuat.copy(camera.quaternion);
        tmpEuler.setFromQuaternion(camera.quaternion, 'YXZ');
        yaw = finiteOr(tmpEuler.y, 0);
        pitch = clamp(finiteOr(tmpEuler.x, 0), -1.42, 1.42);
      } else if (camera.rotation) {
        savedEuler.x = finiteOr(camera.rotation.x, 0);
        savedEuler.y = finiteOr(camera.rotation.y, 0);
        savedEuler.z = finiteOr(camera.rotation.z, 0);
        yaw = savedEuler.y;
        pitch = clamp(savedEuler.x, -1.42, 1.42);
      }
      syncCameraOrientation();
    }

    const dom = renderer?.domElement;
    if (dom && dom.style) {
      savedCanvasFilter = dom.style.filter || '';
    }
    applyCanvasFilter();

    if (hasDom) {
      document.body.classList.add('aw-photo-mode');
    }
    syncPanelUI();
    if (typeof onToggle === 'function') onToggle(true);
    return true;
  }

  function exit() {
    if (!active) return false;
    active = false;
    uiHidden = false;
    drag.active = false;
    drag.pointerId = null;

    if (camera) {
      if (camera.position) {
        camera.position.x = savedPos.x;
        camera.position.y = savedPos.y;
        camera.position.z = savedPos.z;
      }
      if (hasThreeVec && camera.quaternion && savedQuat) {
        camera.quaternion.copy(savedQuat);
        if (camera.rotation) camera.rotation.setFromQuaternion(savedQuat, 'YXZ');
      } else if (camera.rotation) {
        camera.rotation.x = savedEuler.x;
        camera.rotation.y = savedEuler.y;
        camera.rotation.z = savedEuler.z;
      }
      camera.fov = savedFov;
      camera.updateProjectionMatrix?.();
    }
    currentRoll = 0;
    applyCanvasFilter();

    if (hasDom) {
      document.body.classList.remove('aw-photo-mode');
    }
    syncPanelUI();
    if (typeof onToggle === 'function') onToggle(false);
    return false;
  }

  function toggle(force) {
    if (disposed) return false;
    const next = force === undefined ? !active : !!force;
    return next ? enter() : exit();
  }

  function update(rawDt, keys) {
    if (disposed || !active || !camera || !camera.position) return;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0.0001, 0.08) : 0;
    if (dt <= 0) {
      syncCameraOrientation();
      return;
    }

    const k = keys || {};
    // Keyboard look support (Arrow keys) alongside mouse drag
    const turnSpeed = 1.65;
    if (k.ArrowLeft) yaw += turnSpeed * dt;
    if (k.ArrowRight) yaw -= turnSpeed * dt;
    if (k.ArrowUp) pitch = clamp(pitch + turnSpeed * 0.78 * dt, -1.42, 1.42);
    if (k.ArrowDown) pitch = clamp(pitch - turnSpeed * 0.78 * dt, -1.42, 1.42);

    syncCameraOrientation();

    const fwdInput = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    const rightInput = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const upInput = (k.KeyE || k.Space ? 1 : 0) - (k.KeyQ || k.KeyC || k.ControlLeft ? 1 : 0);

    if (fwdInput !== 0 || rightInput !== 0 || upInput !== 0) {
      const fast = !!(k.ShiftLeft || k.ShiftRight);
      const slow = !!(k.AltLeft || k.AltRight);
      const speed = fast ? 24.0 : slow ? 3.2 : 9.5;

      // Forward vector from yaw & pitch (camera looks down -Z in local space)
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      tmpFwd.x = -sinY * cosP;
      tmpFwd.y = sinP;
      tmpFwd.z = -cosY * cosP;

      tmpRight.x = cosY;
      tmpRight.y = 0;
      tmpRight.z = -sinY;

      tmpMove.x = tmpFwd.x * fwdInput + tmpRight.x * rightInput;
      tmpMove.y = tmpFwd.y * fwdInput + upInput;
      tmpMove.z = tmpFwd.z * fwdInput + tmpRight.z * rightInput;

      const len = Math.hypot(tmpMove.x, tmpMove.y, tmpMove.z);
      if (len > 1e-5) {
        const step = (speed * dt) / len;
        let nx = camera.position.x + tmpMove.x * step;
        let ny = camera.position.y + tmpMove.y * step;
        let nz = camera.position.z + tmpMove.z * step;

        // Soft spherical tether around entry anchor so free-cam stays within loaded world
        const dx = nx - anchorPos.x;
        const dy = ny - anchorPos.y;
        const dz = nz - anchorPos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > MAX_FREE_RADIUS) {
          const scale = MAX_FREE_RADIUS / dist;
          nx = anchorPos.x + dx * scale;
          ny = anchorPos.y + dy * scale;
          nz = anchorPos.z + dz * scale;
        }
        if (Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz)) {
          camera.position.x = nx;
          camera.position.y = ny;
          camera.position.z = nz;
        }
      }
    }
  }

  function triggerShutterFlash() {
    if (!flashEl) return;
    flashEl.classList.add('flash');
    // Force reflow so transition plays cleanly
    void flashEl.offsetWidth;
    setTimeout(() => {
      if (flashEl) flashEl.classList.remove('flash');
    }, 45);
  }

  function capturePng() {
    const filterDef = FILTER_MAP[currentFilter] || PHOTO_FILTERS[0];
    const filename = makePhotoFilename();
    const srcCanvas = renderer?.domElement;

    if (!hasDom || !srcCanvas || typeof srcCanvas.toDataURL !== 'function') {
      return {
        ok: false,
        reason: 'headless',
        filename,
        filter: currentFilter,
        fov: currentFov,
        roll: currentRoll,
      };
    }

    try {
      // Render a fresh frame immediately before reading pixels (preserveDrawingBuffer is false!)
      if (typeof renderFrame === 'function') {
        renderFrame();
      }
      const w = srcCanvas.width || 1280;
      const h = srcCanvas.height || 720;
      let dataUrl = '';

      const outCanvas = document.createElement('canvas');
      outCanvas.width = w;
      outCanvas.height = h;
      const ctx2d = outCanvas.getContext && outCanvas.getContext('2d');
      if (ctx2d) {
        ctx2d.filter = filterDef.css || 'none';
        ctx2d.drawImage(srcCanvas, 0, 0, w, h);
        dataUrl = outCanvas.toDataURL('image/png');
      } else {
        dataUrl = srcCanvas.toDataURL('image/png');
      }

      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      captures++;
      triggerShutterFlash();
      return {
        ok: true,
        filename,
        dataUrl,
        width: w,
        height: h,
        filter: currentFilter,
        fov: currentFov,
        roll: currentRoll,
      };
    } catch (err) {
      return {
        ok: false,
        reason: err?.message || 'capture_failed',
        filename,
        filter: currentFilter,
      };
    }
  }

  /* ---------- Pointer & Wheel Listeners on Canvas (Active Only in Photo Mode) ---------- */
  function onPointerDown(e) {
    if (!active || disposed) return;
    if (e.button !== 0 && e.button !== 2) return;
    if (panelEl && panelEl.contains(e.target)) return;
    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.x = e.clientX;
    drag.y = e.clientY;
    e.stopImmediatePropagation?.();
    if (e.button === 2) e.preventDefault?.();
    try { renderer?.domElement?.setPointerCapture?.(e.pointerId); } catch {}
  }

  function onPointerMove(e) {
    if (!active || !drag.active || e.pointerId !== drag.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const sens = finiteOr(S?.sens, 1);
    yaw -= dx * 0.0046 * sens;
    pitch = clamp(pitch - dy * 0.0040 * sens * (S?.invY ? -1 : 1), -1.42, 1.42);
    syncCameraOrientation();
    e.stopImmediatePropagation?.();
  }

  function onPointerUp(e) {
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    drag.active = false;
    const pid = drag.pointerId;
    drag.pointerId = null;
    try {
      if (renderer?.domElement?.hasPointerCapture?.(pid)) {
        renderer.domElement.releasePointerCapture(pid);
      }
    } catch {}
  }

  function onWheel(e) {
    if (!active || disposed) return;
    if (panelEl && panelEl.contains(e.target)) return;
    e.preventDefault?.();
    e.stopImmediatePropagation?.();
    const delta = e.deltaY > 0 ? 3 : -3;
    setFov(currentFov + delta);
  }

  function onPhotoKeyDown(e) {
    if (!active || disposed) return;
    if (e.code === 'KeyH' && !e.repeat) {
      e.preventDefault?.();
      e.stopImmediatePropagation?.();
      uiHidden = !uiHidden;
      syncPanelUI();
    }
  }

  function mountDOM() {
    if (!hasDom) return;

    styleEl = document.getElementById('aw-photo-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'aw-photo-style';
      styleEl.textContent = PHOTO_CSS;
      document.head.appendChild(styleEl);
    }

    panelEl = document.createElement('div');
    panelEl.id = 'awPhotoPanel';
    panelEl.innerHTML = [
      '<div class="awp-head">',
      '  <span class="awp-title">📸 PHOTO STUDIO</span>',
      '  <button type="button" class="awp-close" data-act="close">Close (O)</button>',
      '</div>',
      '<div class="awp-sec"><span>☀ TIME OF DAY</span><span class="awp-val" id="awpTimeVal">10:00</span></div>',
      '<input class="awp-range" id="awpTimeRange" type="range" min="0" max="24" step="0.1" value="10">',
      '<div class="awp-sec"><span>🌦 WEATHER</span></div>',
      '<div class="awp-pills" id="awpWeatherPills"></div>',
      '<div class="awp-sec"><span>🔭 FIELD OF VIEW (FOV)</span><span class="awp-val" id="awpFovVal">50°</span></div>',
      '<input class="awp-range" id="awpFovRange" type="range" min="25" max="90" step="1" value="50">',
      '<div class="awp-sec"><span>🎞 CAMERA ROLL</span><span class="awp-val" id="awpRollVal">0°</span></div>',
      '<input class="awp-range" id="awpRollRange" type="range" min="-30" max="30" step="1" value="0">',
      '<div class="awp-sec"><span>🎨 CINEMATIC FILTERS</span></div>',
      '<div class="awp-pills" id="awpFilterPills"></div>',
      '<div class="awp-actions">',
      '  <button type="button" class="awp-snap" data-act="snap">📸 Capture PNG</button>',
      '  <button type="button" class="awp-reset" data-act="reset" title="Reset camera angle">↺</button>',
      '</div>',
      '<div class="awp-help">WASD: Free Fly · Q/E: Up/Down · Shift: Fast · Drag: Rotate · Scroll: Zoom · H: Hide UI · O: Exit</div>',
    ].join('');

    const stopProp = (ev) => ev.stopPropagation();
    panelEl.addEventListener('pointerdown', stopProp);
    panelEl.addEventListener('mousedown', stopProp);
    panelEl.addEventListener('wheel', stopProp);

    timeSlider = panelEl.querySelector('#awpTimeRange');
    timeValEl = panelEl.querySelector('#awpTimeVal');
    fovSlider = panelEl.querySelector('#awpFovRange');
    fovValEl = panelEl.querySelector('#awpFovVal');
    rollSlider = panelEl.querySelector('#awpRollRange');
    rollValEl = panelEl.querySelector('#awpRollVal');

    timeSlider?.addEventListener('input', () => {
      const h = Number(timeSlider.value);
      if (Number.isFinite(h)) {
        if (S) S.time = h;
        if (typeof applyTime === 'function') applyTime(h);
        if (timeValEl) timeValEl.textContent = formatClock(h);
      }
    });
    fovSlider?.addEventListener('input', () => setFov(Number(fovSlider.value)));
    rollSlider?.addEventListener('input', () => setRoll(Number(rollSlider.value)));

    const wWrap = panelEl.querySelector('#awpWeatherPills');
    for (const wp of WEATHER_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'awp-pill';
      b.textContent = wp.label;
      b.addEventListener('click', () => {
        if (typeof setWeather === 'function') setWeather(wp.id);
        syncPanelUI();
      });
      wWrap?.appendChild(b);
      weatherBtns.set(wp.id, b);
    }

    const fWrap = panelEl.querySelector('#awpFilterPills');
    for (const fp of PHOTO_FILTERS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'awp-pill';
      b.textContent = fp.label;
      b.addEventListener('click', () => setFilter(fp.id));
      fWrap?.appendChild(b);
      filterBtns.set(fp.id, b);
    }

    panelEl.querySelector('[data-act="close"]')?.addEventListener('click', () => exit());
    panelEl.querySelector('[data-act="snap"]')?.addEventListener('click', () => capturePng());
    panelEl.querySelector('[data-act="reset"]')?.addEventListener('click', () => resetCameraToEntry());

    document.body.appendChild(panelEl);

    peekBtn = document.createElement('button');
    peekBtn.id = 'awPhotoPeekBtn';
    peekBtn.type = 'button';
    peekBtn.textContent = '📸 Show Panel (H)';
    peekBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      uiHidden = false;
      syncPanelUI();
    });
    document.body.appendChild(peekBtn);

    flashEl = document.createElement('div');
    flashEl.id = 'awPhotoFlash';
    document.body.appendChild(flashEl);

    const dom = renderer?.domElement;
    if (dom && dom.addEventListener) {
      dom.addEventListener('pointerdown', onPointerDown, true);
      dom.addEventListener('pointermove', onPointerMove, true);
      dom.addEventListener('pointerup', onPointerUp, true);
      dom.addEventListener('pointercancel', onPointerUp, true);
      dom.addEventListener('wheel', onWheel, { capture: true, passive: false });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', onPhotoKeyDown, true);
    }
  }

  mountDOM();

  function getStats() {
    return {
      active,
      filter: currentFilter,
      fov: currentFov,
      roll: currentRoll,
      captures,
      yaw,
      pitch,
      cameraPos: camera?.position
        ? { x: camera.position.x, y: camera.position.y, z: camera.position.z }
        : { x: 0, y: 0, z: 0 },
    };
  }

  function dispose() {
    if (disposed) return;
    if (active) exit();
    disposed = true;
    const dom = renderer?.domElement;
    if (dom && dom.removeEventListener) {
      dom.removeEventListener('pointerdown', onPointerDown, true);
      dom.removeEventListener('pointermove', onPointerMove, true);
      dom.removeEventListener('pointerup', onPointerUp, true);
      dom.removeEventListener('pointercancel', onPointerUp, true);
      dom.removeEventListener('wheel', onWheel, true);
    }
    if (typeof window !== 'undefined' && window.removeEventListener) {
      window.removeEventListener('keydown', onPhotoKeyDown, true);
    }
    panelEl?.remove?.();
    peekBtn?.remove?.();
    flashEl?.remove?.();
    styleEl?.remove?.();
    panelEl = null;
    peekBtn = null;
    flashEl = null;
    styleEl = null;
    filterBtns.clear();
    weatherBtns.clear();
  }

  return {
    isActive: () => active,
    toggle,
    enter,
    exit,
    setFilter,
    setFov,
    setRoll,
    update,
    capturePng,
    getStats,
    dispose,
  };
}
