// Training Arena HUD & Controls — Đấu Trường Huấn Luyện Thiên Võ
// Owns:
//  - Root container #training-arena-hud (cleanly hidden by Studio Photo Mode)
//  - Top-Center Boss Bar: Tier Badge, Stage/Prestige/PowerMult, Enemy Name, smooth HP + lag bar,
//    and glowing respawn countdown banner
//  - Compact Left-Edge Training Control Bar (tucked neatly below existing top-left pills,
//    never covering minimap or bottom-right skill orbs):
//      * Live DPS, Kill Streak, Best Stage readouts
//      * Quick controls: « Lùi, Tới », ↻ Hồi Sinh Ngay, 🛡️ Bất Tử: BẬT/TẮT, 🔁 Khóa 1 Boss,
//        roster selector, direct boss gates and Rời Võ Đài
//  - Strictly zero exponentiation, 100% headless Node safe, clean dispose().

import { TRAINING_ROSTER } from './training_roster.js';

const HUD_ID = 'training-arena-hud';
const STYLE_ID = 'training-arena-hud-style';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function finite(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function fmtNum(v) {
  const n = Math.max(0, Math.round(finite(v, 0)));
  return n.toLocaleString('en-US');
}

function buildRosterOptionsHtml(list) {
  const bands = [
    { band: 1, label: 'Bậc I · Quái Vật Khởi Động (1–4)' },
    { band: 2, label: 'Bậc II · Tinh Anh Đột Phá (5–7)' },
    { band: 3, label: 'Bậc III · Đại Boss Huyền Thoại (8–11)' },
    { band: 4, label: 'Bậc IV · Long Vương Tối Thượng (12–14)' },
    { band: 5, label: 'Bậc V · Chúa Tể (15–19)' },
  ];
  let html = '';
  for (let b = 0; b < bands.length; b++) {
    const info = bands[b];
    html += `<optgroup label="${info.label}">`;
    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      if (sp.tierBand !== info.band) continue;
      html += `<option value="${i}">#${sp.tier} · ${sp.name}</option>`;
    }
    html += '</optgroup>';
  }
  return html;
}

const HUD_CSS = `
#${HUD_ID} {
  position: fixed;
  inset: 0;
  z-index: 940;
  pointer-events: none;
  user-select: none;
  display: none;
  font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
  color: #f6f2e8;
}
#${HUD_ID}.visible {
  display: block;
}

/* Top-Center Training Boss Bar (cleanly below #zone and #journeyHud) */
#${HUD_ID} .ta-boss-wrap {
  position: fixed;
  top: 40px;
  left: 50%;
  transform: translateX(-50%);
  width: min(470px, 46vw);
  pointer-events: none;
}
#${HUD_ID} .ta-boss-card {
  background: linear-gradient(155deg, rgba(12, 18, 36, 0.92), rgba(20, 28, 52, 0.88));
  border: 1.5px solid var(--ta-aura, #5ee87a);
  border-radius: 13px;
  padding: 9px 15px 11px;
  box-shadow: 0 8px 28px rgba(4, 8, 22, 0.62), inset 0 0 22px rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(10px);
}
#${HUD_ID} .ta-boss-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  flex-wrap: wrap;
}
#${HUD_ID} .ta-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #09101f;
  background: var(--ta-aura, #5ee87a);
  box-shadow: 0 0 12px rgba(255, 255, 255, 0.18);
  white-space: nowrap;
}
#${HUD_ID} .ta-meta {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #ffe299;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
}
#${HUD_ID} .ta-name-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}
#${HUD_ID} .ta-enemy-name {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0.03em;
  color: #ffffff;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.85);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#${HUD_ID} .ta-hp-num {
  font-size: 12.5px;
  font-weight: 700;
  color: #d6ecff;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
#${HUD_ID} .ta-hp-track {
  position: relative;
  height: 12px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(6, 10, 22, 0.88);
  border: 1px solid rgba(255, 255, 255, 0.24);
}
#${HUD_ID} .ta-hp-lag {
  position: absolute;
  inset: 0 auto 0 0;
  background: #fff0bc;
  transition: width 0.24s ease-out;
}
#${HUD_ID} .ta-hp-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.24), var(--ta-aura, #5ee87a) 22%, #fff3c4 100%);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.45);
}
#${HUD_ID} .ta-respawn-banner {
  margin-top: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--ta-aura, #5ee87a);
  background: linear-gradient(90deg, rgba(10, 18, 38, 0.86), rgba(24, 38, 68, 0.92), rgba(10, 18, 38, 0.86));
  text-align: center;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #fff3cc;
  box-shadow: 0 4px 16px rgba(4, 8, 22, 0.55);
  display: none;
}
#${HUD_ID} .ta-respawn-banner.show {
  display: block;
}

/* Compact Left-Edge Training Control Bar (Cleanly below existing top-left pills) */
#${HUD_ID} .ta-ctrl {
  position: fixed;
  left: 14px;
  top: 148px;
  width: 236px;
  max-height: calc(100vh - 216px);
  overflow-y: auto;
  pointer-events: auto;
  background: linear-gradient(166deg, rgba(12, 18, 36, 0.90), rgba(10, 14, 28, 0.94));
  border: 1.3px solid rgba(232, 212, 162, 0.58);
  border-radius: 12px;
  padding: 9px 10px 10px;
  box-shadow: 0 10px 28px rgba(4, 8, 22, 0.58), inset 0 0 0 1px rgba(232, 212, 162, 0.12);
  backdrop-filter: blur(10px);
}
#${HUD_ID} .ta-ctrl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 6px;
  margin-bottom: 7px;
  border-bottom: 1px solid rgba(232, 212, 162, 0.22);
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #f0d79a;
}
#${HUD_ID} .ta-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
  margin-bottom: 8px;
}
#${HUD_ID} .ta-stat {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(232, 212, 162, 0.22);
  border-radius: 7px;
  padding: 4px 5px;
  text-align: center;
}
#${HUD_ID} .ta-stat-lbl {
  display: block;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #a8bdd8;
  text-transform: uppercase;
}
#${HUD_ID} .ta-stat-val {
  display: block;
  margin-top: 1px;
  font-size: 12.5px;
  font-weight: 800;
  color: #78f2ff;
  font-variant-numeric: tabular-nums;
}
#${HUD_ID} .ta-stat-val.gold {
  color: #ffe28c;
}
#${HUD_ID} .ta-stat-val.mint {
  color: #6ef096;
}
#${HUD_ID} .ta-gates {
  display: grid;
  gap: 3px;
  margin-bottom: 9px;
}
#${HUD_ID} .ta-gates-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 2px;
  font-size: 10px;
  color: #b4c5df;
}
#${HUD_ID} .ta-gates-head strong {
  color: #f0d79a;
  letter-spacing: .09em;
}
#${HUD_ID} .ta-gate {
  display: grid;
  grid-template-columns: 28px 1fr auto;
  align-items: center;
  padding: 4px 8px;
  text-align: left;
  font: 650 11.5px/1.3 "Segoe UI", system-ui, sans-serif;
  color: #f0f4ff;
  background: linear-gradient(105deg, color-mix(in srgb, var(--gate) 15%, transparent), #ffffff04);
  border: 1px solid #b3c8ff26;
  border-left: 2px solid var(--gate);
  border-radius: 5px;
  cursor: pointer;
}
#${HUD_ID} .ta-gate b, #${HUD_ID} .ta-gate span { color: var(--gate); }
#${HUD_ID} .ta-gate span { font-size: 10px; }
#${HUD_ID} .ta-gate:hover, #${HUD_ID} .ta-gate:focus-visible, #${HUD_ID} .ta-gate[aria-pressed="true"] {
  border-color: var(--gate);
  background-color: color-mix(in srgb, var(--gate) 12%, transparent);
}
#${HUD_ID} .ta-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  margin-bottom: 6px;
}
#${HUD_ID} .ta-row.three {
  grid-template-columns: 1fr 1fr 1.35fr;
}
#${HUD_ID} .ta-btn {
  appearance: none;
  border: 1px solid rgba(232, 212, 162, 0.42);
  background: rgba(255, 255, 255, 0.07);
  color: #f6f1e4;
  border-radius: 7px;
  padding: 5px 6px;
  font: 700 10.5px/1.2 "Segoe UI", system-ui, sans-serif;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
  transition: background 0.14s, border-color 0.14s, transform 0.12s;
}
#${HUD_ID} .ta-btn:hover {
  background: rgba(232, 212, 162, 0.22);
  border-color: #ffefc2;
  color: #ffffff;
}
#${HUD_ID} .ta-btn:active {
  transform: scale(0.96);
}
#${HUD_ID} .ta-btn.full {
  width: 100%;
  margin-bottom: 6px;
}
#${HUD_ID} .ta-btn.on-immortal {
  background: linear-gradient(135deg, rgba(40, 148, 86, 0.44), rgba(22, 86, 62, 0.56));
  border-color: #6ef096;
  color: #dcffe6;
}
#${HUD_ID} .ta-btn.on-lock {
  background: linear-gradient(135deg, rgba(118, 66, 208, 0.46), rgba(46, 84, 168, 0.54));
  border-color: #c28eff;
  color: #f0e4ff;
}
#${HUD_ID} .ta-btn.exit {
  margin-top: 2px;
  background: linear-gradient(135deg, rgba(180, 42, 68, 0.36), rgba(92, 20, 38, 0.46));
  border-color: rgba(255, 110, 138, 0.65);
  color: #ffdce4;
}
#${HUD_ID} .ta-btn.exit:hover {
  background: linear-gradient(135deg, rgba(218, 52, 84, 0.58), rgba(124, 24, 48, 0.66));
  border-color: #ff9ab0;
}
#${HUD_ID} .ta-select-lbl {
  display: block;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #c4d4ea;
  margin-bottom: 3px;
}
#${HUD_ID} .ta-select {
  width: 100%;
  padding: 5px 7px;
  margin-bottom: 7px;
  border-radius: 7px;
  border: 1px solid rgba(118, 224, 255, 0.48);
  background: rgba(10, 16, 32, 0.94);
  color: #eef6ff;
  font: 600 11px/1.25 "Segoe UI", system-ui, sans-serif;
  cursor: pointer;
}
#${HUD_ID} .ta-select:focus {
  outline: none;
  border-color: #ffe299;
}
`;

export function createTrainingArenaUI({
  roster,
  gates = [],
  onEnterGate,
  onSkipStage,
  onSelectRoster,
  onToggleLock,
  onToggleImmortal,
  onRespawnNow,
  onExit,
} = {}) {
  const rosterList = Array.isArray(roster) && roster.length > 0 ? roster : TRAINING_ROSTER;
  // 100% headless Node safe: return clean no-op handle when DOM is unavailable
  if (typeof document === 'undefined' || !document.body || !document.head) {
    return {
      setVisible() {},
      update() {},
      dispose() {},
    };
  }

  // Remove any stale duplicate instances cleanly
  const prevRoot = document.getElementById(HUD_ID);
  if (prevRoot && prevRoot.parentNode) prevRoot.parentNode.removeChild(prevRoot);
  const prevStyle = document.getElementById(STYLE_ID);
  if (prevStyle && prevStyle.parentNode) prevStyle.parentNode.removeChild(prevStyle);

  const styleEl = document.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.textContent = HUD_CSS;
  document.head.appendChild(styleEl);

  const rootEl = document.createElement('div');
  rootEl.id = HUD_ID;
  rootEl.innerHTML = `
    <div class="ta-boss-wrap">
      <div class="ta-boss-card">
        <div class="ta-boss-top">
          <span class="ta-badge">BẬC I · QUÁI VẬT</span>
          <span class="ta-meta">Tầng 1 · Vòng 1 · Sức Mạnh ×1.00</span>
        </div>
        <div class="ta-name-row">
          <span class="ta-enemy-name">Dị Nhân Rừng Thẳm</span>
          <span class="ta-hp-num">320 / 320</span>
        </div>
        <div class="ta-hp-track">
          <div class="ta-hp-lag" style="width:100%"></div>
          <div class="ta-hp-fill" style="width:100%"></div>
        </div>
      </div>
      <div class="ta-respawn-banner">Đang hồi sinh sau 1.2s...</div>
    </div>

    <div class="ta-ctrl">
      <div class="ta-ctrl-head">
        <span>⚔️ VÕ ĐÀI HUẤN LUYỆN</span>
        <span class="ta-peak-dps">Peak 0</span>
      </div>
      <div class="ta-stats">
        <div class="ta-stat">
          <span class="ta-stat-lbl">DPS</span>
          <span class="ta-stat-val ta-val-dps">0</span>
        </div>
        <div class="ta-stat">
          <span class="ta-stat-lbl">Chuỗi Hạ</span>
          <span class="ta-stat-val mint ta-val-streak">0</span>
        </div>
        <div class="ta-stat">
          <span class="ta-stat-lbl">Kỷ Lục</span>
          <span class="ta-stat-val gold ta-val-best">T0</span>
        </div>
      </div>
      ${gates.length ? `
        <div class="ta-gates" role="group" aria-label="Cổng boss">
          <div class="ta-gates-head"><strong>CỔNG BOSS</strong><span>Chọn tại đây hoặc E tại cổng</span></div>
          ${gates.map(gate => `
            <button class="ta-gate" type="button" data-gate="${gate.id}" style="--gate:${gate.aura}"
              aria-pressed="false" title="Thách đấu và khóa ${gate.name}">
              <b>${gate.tier}</b>${gate.name}<span>${rosterList[gate.tier - 1]?.finalBoss ? 'Mạnh nhất' : '›'}</span>
            </button>`).join('')}
        </div>` : ''}
      <div class="ta-row three">
        <button type="button" class="ta-btn ta-act-prev">« Lùi</button>
        <button type="button" class="ta-btn ta-act-next">Tới »</button>
        <button type="button" class="ta-btn ta-act-respawn">↻ Hồi Sinh Ngay</button>
      </div>
      <button type="button" class="ta-btn full on-immortal ta-act-immortal">🛡️ Bất Tử: BẬT</button>
      <button type="button" class="ta-btn full ta-act-lock">🔁 Khóa 1 Boss: TẮT</button>
      <label class="ta-select-lbl" for="ta-roster-select">Danh sách đối thủ (${rosterList.length})</label>
      <select id="ta-roster-select" class="ta-select ta-act-select">
        ${buildRosterOptionsHtml(rosterList)}
      </select>
      <button type="button" class="ta-btn full exit ta-act-exit">🚪 Rời Võ Đài</button>
    </div>
  `;
  document.body.appendChild(rootEl);

  const $ = (sel) => rootEl.querySelector(sel);
  const ctrlEl = $('.ta-ctrl');
  const badgeEl = $('.ta-badge');
  const metaEl = $('.ta-meta');
  const nameEl = $('.ta-enemy-name');
  const hpNumEl = $('.ta-hp-num');
  const hpFillEl = $('.ta-hp-fill');
  const hpLagEl = $('.ta-hp-lag');
  const respawnBannerEl = $('.ta-respawn-banner');
  const dpsEl = $('.ta-val-dps');
  const peakDpsEl = $('.ta-peak-dps');
  const streakEl = $('.ta-val-streak');
  const bestEl = $('.ta-val-best');
  const btnPrev = $('.ta-act-prev');
  const btnNext = $('.ta-act-next');
  const btnRespawn = $('.ta-act-respawn');
  const btnImmortal = $('.ta-act-immortal');
  const btnLock = $('.ta-act-lock');
  const selectEl = $('.ta-act-select');
  const gatesEl = $('.ta-gates');
  const btnExit = $('.ta-act-exit');

  // Prevent pointer clicks on control panel from triggering world attack or camera drag
  const stopEvt = (e) => e.stopPropagation();
  if (ctrlEl) {
    ctrlEl.addEventListener('pointerdown', stopEvt);
    ctrlEl.addEventListener('mousedown', stopEvt);
    ctrlEl.addEventListener('wheel', stopEvt);
  }

  let disposed = false;
  let lastSelectIdx = -1;
  const cache = {
    vis: null,
    aura: '',
    badge: '',
    meta: '',
    name: '',
    hpText: '',
    hpPct: '',
    lagPct: '',
    showRespawn: null,
    respawnText: '',
    dps: '',
    peak: '',
    streak: '',
    best: '',
    imm: null,
    lockText: '',
    lockOn: null,
  };

  const handlePrev = () => { if (!disposed && typeof onSkipStage === 'function') onSkipStage(-1); };
  const handleNext = () => { if (!disposed && typeof onSkipStage === 'function') onSkipStage(1); };
  const handleRespawn = () => { if (!disposed && typeof onRespawnNow === 'function') onRespawnNow(); };
  const handleImmortal = () => { if (!disposed && typeof onToggleImmortal === 'function') onToggleImmortal(); };
  const handleLock = () => { if (!disposed && typeof onToggleLock === 'function') onToggleLock(); };
  const handleExit = () => { if (!disposed && typeof onExit === 'function') onExit(); };
  const handleGate = (event) => {
    const button = event.target.closest('[data-gate]');
    if (!disposed && button) onEnterGate?.(button.dataset.gate);
  };
  const handleSelect = () => {
    if (disposed || !selectEl) return;
    const idx = Number(selectEl.value);
    if (Number.isInteger(idx) && idx >= 0 && idx < rosterList.length) {
      lastSelectIdx = idx;
      if (typeof onSelectRoster === 'function') onSelectRoster(idx);
    }
  };

  btnPrev?.addEventListener('click', handlePrev);
  btnNext?.addEventListener('click', handleNext);
  btnRespawn?.addEventListener('click', handleRespawn);
  btnImmortal?.addEventListener('click', handleImmortal);
  btnLock?.addEventListener('click', handleLock);
  gatesEl?.addEventListener('click', handleGate);
  selectEl?.addEventListener('change', handleSelect);
  btnExit?.addEventListener('click', handleExit);

  function setVisible(v) {
    if (disposed) return;
    const vis = !!v;
    if (cache.vis !== vis) {
      cache.vis = vis;
      rootEl.classList.toggle('visible', vis);
    }
  }

  function update(state) {
    if (disposed || !state) return;
    const vis = !!state.active;
    if (cache.vis !== vis) {
      cache.vis = vis;
      rootEl.classList.toggle('visible', vis);
    }
    if (!vis) return;

    const e = state.enemy;
    const aura = (e && e.aura) || state.nextEnemyAura || '#5ee87a';
    if (cache.aura !== aura) {
      cache.aura = aura;
      rootEl.style.setProperty('--ta-aura', aura);
    }

    const stage = Math.max(1, Math.floor(finite(state.stage, 1)));
    const prestige = Math.max(1, Math.floor(finite(state.prestige, 1)));
    const pMult = finite(e ? e.powerMult : state.powerMult, 1);

    const badgeText = e?.eclipse ? 'BẬC V · NHẬT THỰC' : e
      ? (e.tierLabel || `BẬC ${e.tierBand || 1} · ${e.badge || 'QUÁI VẬT'}`)
      : (state.nextEnemyBadge || 'VÕ ĐÀI');
    if (badgeEl && cache.badge !== badgeText) {
      cache.badge = badgeText;
      badgeEl.textContent = badgeText;
    }

    const lockSuffix = state.lockMode && state.killStreakInLock > 0
      ? ` · Khóa +${state.killStreakInLock}`
      : '';
    const metaText = `Tầng ${stage} · Vòng ${prestige} · Sức Mạnh ×${pMult.toFixed(2)}${lockSuffix}`;
    if (metaEl && cache.meta !== metaText) {
      cache.meta = metaText;
      metaEl.textContent = metaText;
    }

    let nameText;
    let hpText;
    let pctStr;
    let lagStr;
    if (e) {
      const maxHp = Math.max(1, finite(e.maxHp, 1));
      const hp = clamp(finite(e.hp, 0), 0, maxHp);
      const dispHp = clamp(finite(e.displayHp, hp), 0, maxHp);
      nameText = e.alive ? e.name : `${e.name} — ĐÃ HẠ GỤC!`;
      hpText = `${fmtNum(Math.ceil(hp))} / ${fmtNum(maxHp)}`;
      pctStr = `${((hp / maxHp) * 100).toFixed(1)}%`;
      lagStr = `${((dispHp / maxHp) * 100).toFixed(1)}%`;
    } else {
      nameText = state.nextEnemyName || 'Đang triệu hồi...';
      hpText = '0 / 0';
      pctStr = '0%';
      lagStr = '0%';
    }
    if (nameEl && cache.name !== nameText) { cache.name = nameText; nameEl.textContent = nameText; }
    if (hpNumEl && cache.hpText !== hpText) { cache.hpText = hpText; hpNumEl.textContent = hpText; }
    if (hpFillEl && cache.hpPct !== pctStr) { cache.hpPct = pctStr; hpFillEl.style.width = pctStr; }
    if (hpLagEl && cache.lagPct !== lagStr) { cache.lagPct = lagStr; hpLagEl.style.width = lagStr; }

    if (respawnBannerEl) {
      const showRespawn = !!state.respawning && finite(state.respawnTimer, 0) > 0;
      if (cache.showRespawn !== showRespawn) {
        cache.showRespawn = showRespawn;
        respawnBannerEl.classList.toggle('show', showRespawn);
      }
      if (showRespawn) {
        const sec = Math.max(0.1, finite(state.respawnTimer, 0)).toFixed(1);
        const nextLabel = state.nextEnemyName ? ` · ${state.nextEnemyName}` : '';
        const txt = `Đang hồi sinh sau ${sec}s...${nextLabel}`;
        if (cache.respawnText !== txt) {
          cache.respawnText = txt;
          respawnBannerEl.textContent = txt;
        }
      }
    }

    const dpsText = fmtNum(state.dps);
    if (dpsEl && cache.dps !== dpsText) { cache.dps = dpsText; dpsEl.textContent = dpsText; }
    const peakText = `Peak ${fmtNum(state.peakDps)}`;
    if (peakDpsEl && cache.peak !== peakText) { cache.peak = peakText; peakDpsEl.textContent = peakText; }
    const streakText = fmtNum(state.killStreak);
    if (streakEl && cache.streak !== streakText) { cache.streak = streakText; streakEl.textContent = streakText; }
    const bestText = `T${Math.max(0, Math.floor(finite(state.bestStage, 0)))}`;
    if (bestEl && cache.best !== bestText) { cache.best = bestText; bestEl.textContent = bestText; }

    const imm = !!state.immortal;
    if (btnImmortal && cache.imm !== imm) {
      cache.imm = imm;
      btnImmortal.classList.toggle('on-immortal', imm);
      btnImmortal.textContent = imm ? '🛡️ Bất Tử: BẬT' : '🛡️ Bất Tử: TẮT';
    }

    const lk = !!state.lockMode;
    const selectedGate = lk ? rosterList[state.rosterIdx]?.id : null;
    if (gatesEl && cache.selectedGate !== selectedGate) {
      cache.selectedGate = selectedGate;
      for (const button of gatesEl.querySelectorAll('[data-gate]')) {
        button.setAttribute('aria-pressed', String(button.dataset.gate === selectedGate));
      }
    }
    const lvl = state.killStreakInLock > 0 ? ` (+${state.killStreakInLock})` : '';
    const lockText = lk ? `🔁 Khóa 1 Boss: BẬT${lvl}` : '🔁 Khóa 1 Boss: TẮT';
    if (btnLock && (cache.lockOn !== lk || cache.lockText !== lockText)) {
      cache.lockOn = lk;
      cache.lockText = lockText;
      btnLock.classList.toggle('on-lock', lk);
      btnLock.textContent = lockText;
    }

    if (selectEl && Number.isInteger(state.rosterIdx) && state.rosterIdx !== lastSelectIdx) {
      if (typeof document.activeElement === 'undefined' || document.activeElement !== selectEl) {
        selectEl.value = String(state.rosterIdx);
        lastSelectIdx = state.rosterIdx;
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (ctrlEl) {
      ctrlEl.removeEventListener('pointerdown', stopEvt);
      ctrlEl.removeEventListener('mousedown', stopEvt);
      ctrlEl.removeEventListener('wheel', stopEvt);
    }
    btnPrev?.removeEventListener('click', handlePrev);
    btnNext?.removeEventListener('click', handleNext);
    btnRespawn?.removeEventListener('click', handleRespawn);
    btnImmortal?.removeEventListener('click', handleImmortal);
    btnLock?.removeEventListener('click', handleLock);
    gatesEl?.removeEventListener('click', handleGate);
    selectEl?.removeEventListener('change', handleSelect);
    btnExit?.removeEventListener('click', handleExit);

    if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
  }

  return {
    setVisible,
    update,
    dispose,
  };
}
