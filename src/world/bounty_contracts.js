// Adventurer Guild Rotating 3-Slot Bounty Contracts Board
// Owns:
//  - Rotating 3-slot Bounty Board covering 6 contract archetypes:
//      slay_monsters, slay_boss, clear_gauntlet, win_race, shop_visit, slay_elite
//  - Progress tracking (progress / target), instant payout via onReward({ contractId, type, title, rank, coins, xp, relic }),
//    auto-refill of claimed slots with fresh non-duplicate contracts, and clean snapshot()/restore(data) persistence.
//  - Sleek Genshin-gold Vietnamese modal UI (100% headless-safe in Node, full cleanup on dispose()).
//  - Pure arithmetic only (zero exponentiation).

const BOUNTY_SLOT_COUNT = 3;

export const BOUNTY_CONTRACT_POOL = Object.freeze([
  {
    templateId: 'hunt_wild_monsters',
    type: 'slay_monsters',
    rank: 'B',
    title: 'Tiễu Trừ Quái Vật Hoang Dã',
    description: 'Hạ gục 5 quái vật đang lộng hành tại đồng bằng và Rừng Bóng Đêm.',
    location: 'Đồng Bằng & Rừng Bóng Đêm',
    target: 5,
    targetPos: { x: -45, z: -120, label: 'Khu Săn Quái Hoang Dã' },
    rewards: { coins: 180, xp: 220, relic: null },
  },
  {
    templateId: 'gauntlet_blood_trial',
    type: 'clear_gauntlet',
    rank: 'S',
    title: 'Thử Thách Hầm Ngục Bóng Tối',
    description: 'Vượt qua 2 đợt boss trong Đấu Trường Bóng Tối.',
    location: 'Hầm Ngục Bóng Tối (-54, 42)',
    target: 2,
    targetPos: { x: -54, z: 42, label: 'Cổng Hầm Ngục Bóng Tối' },
    rewards: { coins: 420, xp: 480, relic: 'Ấn Ký Huyết Nguyệt' },
  },
  {
    templateId: 'city_aether_supply',
    type: 'shop_visit',
    rank: 'B',
    title: 'Tiếp Tế Đặc Sản Thành Phố Aether',
    description: 'Mua hàng 2 lần tại các cửa hiệu ở thành phố Aether.',
    location: 'Thành Phố Aether',
    target: 2,
    targetPos: { x: -1098, z: 344, label: 'Quảng Trường Anh Hùng · Thành Phố Aether' },
    rewards: { coins: 160, xp: 180, relic: 'Bùa Thương Nhân Vàng' },
  },
  {
    templateId: 'raid_boss_subjugation',
    type: 'slay_boss',
    rank: 'SS',
    title: 'Truy Nã Raid Boss Cổ Đại',
    description: 'Hạ một boss thế giới hoặc thanh tẩy một con rồng.',
    location: 'Cổng Đấu Trường Boss',
    target: 1,
    targetPos: { x: -60, z: -290, label: 'Cổng Huyết Nguyệt Cổ Điện' },
    rewards: { coins: 520, xp: 600, relic: 'Mảnh Thánh Tích Cổ Long' },
  },
  {
    templateId: 'neon_circuit_champion',
    type: 'win_race',
    rank: 'A',
    title: 'Vô Địch Đường Đua Neon',
    description: 'Về đích ở một chặng đua siêu xe. Chọn đường đua trong Mở Rộng.',
    location: 'Đại Lộ Siêu Xe Aether',
    target: 1,
    targetPos: { x: -1098, z: 355, label: 'Điểm Xuất Phát Đường Đua Neon' },
    rewards: { coins: 340, xp: 360, relic: 'Huy Hiệu Tốc Độ Đỏ' },
  },
  {
    templateId: 'elite_forest_warden',
    type: 'slay_elite',
    rank: 'A',
    title: 'Săn Quái Tinh Anh Rừng Cổ Thụ',
    description: 'Hạ 2 quái tinh anh trong rừng hoặc boss ở Đấu Trường Bóng Tối.',
    location: 'Rừng Cổ Thụ & Hầm Ngục',
    target: 2,
    targetPos: { x: -95, z: -200, label: 'Lãnh Địa Quái Tinh Anh' },
    rewards: { coins: 360, xp: 400, relic: 'Nhẫn Liệp Ma Bạc' },
  },
  {
    templateId: 'gauntlet_endless_breaker',
    type: 'clear_gauntlet',
    rank: 'SS',
    title: 'Phá Đảo Đấu Trường Vô Tận',
    description: 'Vượt qua 3 đợt Boss trong Hầm Ngục Bóng Tối để chứng tỏ bản lĩnh Thợ Săn.',
    location: 'Hầm Ngục Bóng Tối (-54, 42)',
    target: 3,
    targetPos: { x: -54, z: 42, label: 'Cổng Hầm Ngục Bóng Tối' },
    rewards: { coins: 600, xp: 680, relic: 'Vương Miện Vực Thẳm' },
  },
  {
    templateId: 'port_monster_patrol',
    type: 'slay_monsters',
    rank: 'B',
    title: 'Tuần Tra Hộ Tống Cảng Tinh Quang',
    description: 'Đánh bại 8 quái vật dọc tuyến đường ven biển và thảo nguyên.',
    location: 'Cảng Tinh Quang & Thảo Nguyên',
    target: 8,
    targetPos: { x: 165, z: 120, label: 'Tuyến Tuần Tra Cảng' },
    rewards: { coins: 240, xp: 290, relic: null },
  },
  {
    templateId: 'elite_night_stalkers',
    type: 'slay_elite',
    rank: 'S',
    title: 'Truy Quét Thống Lĩnh Bóng Đêm',
    description: 'Hạ gục 3 mục tiêu Tinh Anh trên khắp lục địa Aether.',
    location: 'Lục Địa Aether',
    target: 3,
    targetPos: { x: -54, z: 42, label: 'Khu Vực Nguy Hiểm' },
    rewards: { coins: 460, xp: 520, relic: 'Lông Vũ Hắc Ma' },
  },
]);

const RANK_COLORS = Object.freeze({
  B: '#6be0b8',
  A: '#68b8ff',
  S: '#f5c451',
  SS: '#ff5d8f',
});

const TYPE_LABELS = Object.freeze({
  slay_monsters: 'Săn Quái',
  slay_boss: 'Raid Boss',
  clear_gauntlet: 'Hầm Ngục',
  win_race: 'Đua Xe',
  shop_visit: 'Thương Hội',
  slay_elite: 'Tinh Anh',
});

function cloneContract(c) {
  return {
    id: c.id,
    templateId: c.templateId,
    type: c.type,
    rank: c.rank,
    title: c.title,
    description: c.description,
    location: c.location,
    targetPos: c.targetPos ? { ...c.targetPos } : null,
    progress: c.progress,
    target: c.target,
    status: c.status,
    rewards: { ...c.rewards },
  };
}

export function createBountyContracts({ onReward, onToast, onTrackTarget, getTrackedId, onOpenChange } = {}) {
  let nextSeq = 1;
  let poolCursor = 0;
  let completedCount = 0;
  let totalCoinsEarned = 0;
  let totalXpEarned = 0;
  const relicsEarned = [];
  let boardOpen = false;
  let disposed = false;

  const contracts = [];

  function pickNextTemplate(excludeTypes, excludeTemplateIds) {
    const len = BOUNTY_CONTRACT_POOL.length;
    // Pass 1: prefer unique type and unique templateId
    for (let i = 0; i < len; i++) {
      const idx = (poolCursor + i) % len;
      const tpl = BOUNTY_CONTRACT_POOL[idx];
      if (!excludeTypes.has(tpl.type) && !excludeTemplateIds.has(tpl.templateId)) {
        poolCursor = (idx + 1) % len;
        return tpl;
      }
    }
    // Pass 2: prefer unique templateId
    for (let i = 0; i < len; i++) {
      const idx = (poolCursor + i) % len;
      const tpl = BOUNTY_CONTRACT_POOL[idx];
      if (!excludeTemplateIds.has(tpl.templateId)) {
        poolCursor = (idx + 1) % len;
        return tpl;
      }
    }
    const tpl = BOUNTY_CONTRACT_POOL[poolCursor % len];
    poolCursor = (poolCursor + 1) % len;
    return tpl;
  }

  function instantiateContract(tpl) {
    const id = `bounty_${nextSeq++}`;
    return {
      id,
      templateId: tpl.templateId,
      type: tpl.type,
      rank: tpl.rank,
      title: tpl.title,
      description: tpl.description,
      location: tpl.location,
      targetPos: tpl.targetPos ? { ...tpl.targetPos } : null,
      progress: 0,
      target: tpl.target,
      status: 'available', // 'available' | 'accepted' | 'ready'
      rewards: { ...tpl.rewards },
    };
  }

  function fillBoardSlots() {
    while (contracts.length < BOUNTY_SLOT_COUNT) {
      const usedTypes = new Set(contracts.map((c) => c.type));
      const usedTemplates = new Set(contracts.map((c) => c.templateId));
      const tpl = pickNextTemplate(usedTypes, usedTemplates);
      contracts.push(instantiateContract(tpl));
    }
  }

  fillBoardSlots();

  /* ===== CORE CONTRACT API ===== */

  function getContracts() {
    return contracts.map(cloneContract);
  }

  function acceptContract(id) {
    if (disposed || !id) return false;
    const c = contracts.find((item) => item.id === id);
    if (!c || c.status !== 'available') return false;
    c.status = c.progress >= c.target ? 'ready' : 'accepted';
    if (typeof onToast === 'function') {
      onToast(`📜 Đã nhận ủy thác [${c.rank}]: ${c.title}`);
    }
    renderModal();
    return true;
  }

  function reportEvent(type, payload = {}) {
    if (disposed || !type) return 0;
    const rawCount = Number(payload?.count);
    const inc = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 1;
    let updated = 0;

    for (const c of contracts) {
      if (c.status !== 'accepted') continue;
      if (c.type !== type) continue;

      const prev = c.progress;
      c.progress = Math.min(c.target, c.progress + inc);
      if (c.progress !== prev) {
        updated++;
        if (c.progress >= c.target) {
          c.status = 'ready';
          if (typeof onToast === 'function') {
            onToast(`✨ Hoàn thành ủy thác [${c.rank}]: ${c.title} · Mở Bảng Truy Nã để nhận thưởng!`);
          }
        }
      }
    }

    if (updated > 0) renderModal();
    return updated;
  }

  function claimContract(id) {
    if (disposed || !id) return null;
    const idx = contracts.findIndex((item) => item.id === id);
    if (idx < 0) return null;
    const c = contracts[idx];
    const readyToClaim = c.status === 'ready' || (c.status === 'accepted' && c.progress >= c.target);
    if (!readyToClaim) return null;

    const reward = {
      contractId: c.id,
      templateId: c.templateId,
      type: c.type,
      rank: c.rank,
      title: c.title,
      coins: c.rewards.coins,
      xp: c.rewards.xp,
      relic: c.rewards.relic || null,
    };

    completedCount++;
    totalCoinsEarned += reward.coins;
    totalXpEarned += reward.xp;
    if (reward.relic) relicsEarned.push(reward.relic);

    // Replace claimed slot with a fresh non-duplicate contract
    const remaining = contracts.filter((_, i) => i !== idx);
    const usedTypes = new Set(remaining.map((x) => x.type));
    const usedTemplates = new Set(remaining.map((x) => x.templateId));
    usedTemplates.add(c.templateId);
    const nextTpl = pickNextTemplate(usedTypes, usedTemplates);
    contracts[idx] = instantiateContract(nextTpl);

    if (typeof onReward === 'function') {
      onReward(reward);
    }
    if (typeof onToast === 'function') {
      const relicTxt = reward.relic ? ` + 🏺 ${reward.relic}` : '';
      onToast(`🏆 Nhận thưởng ủy thác: +${reward.coins}🪙 +${reward.xp} XP${relicTxt}`);
    }

    renderModal();
    return reward;
  }

  // The board is also usable in headless gameplay tests.
  let modalEl = null;
  let receipt = '';
  const artwork = { slay_monsters:'0 0', slay_boss:'50% 0', clear_gauntlet:'100% 0',
    win_race:'0 100%', shop_visit:'50% 100%', slay_elite:'100% 100%' };
  const escape = value => String(value).replace(/[&<>"']/g, s => '&#' + s.charCodeAt(0) + ';');

  function ensureDom() {
    if (modalEl || typeof document === 'undefined') return;
    modalEl = document.createElement('dialog');
    modalEl.id = 'bounty-board-modal';
    modalEl.setAttribute('aria-labelledby','bbHeading');
    modalEl.addEventListener('cancel', e => { e.preventDefault(); closeBoard(); });
    modalEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-bb-act]');
      if (e.target === modalEl || btn?.dataset.bbAct === 'close') { closeBoard(); return; }
      if (!btn) return;
      const id = btn.dataset.bbId;
      receipt = '';
      switch (btn.dataset.bbAct) {
        case 'claim': {
          const rw = claimContract(id);
          if (rw) {
            receipt = `Đã nhận ${rw.coins} xu · ${rw.xp} XP` + (rw.relic ? ' · ' + rw.relic : '');
            modalEl.querySelector('.bb-message').textContent = receipt;
          }
          break;
        }
        case 'accept': acceptContract(id); break;
        case 'track': trackContract(id); break;
      }
    });
    document.body.appendChild(modalEl);
  }

  function trackContract(id) {
    const found = contracts.find(c => c.id === id);
    if (disposed || !found?.targetPos || found.status === 'ready' || !onTrackTarget) return false;
    if (found.status === 'available') acceptContract(id);
    const clear = getTrackedId?.() === id;
    onTrackTarget(clear ? null : { ...cloneContract(found), ...found.targetPos });
    closeBoard();
    return true;
  }

  function renderModal() {
    if (!boardOpen || !modalEl) return;
    const cards = contracts.map(c => {
      const color = RANK_COLORS[c.rank] || '#f5c451';
      const tracked = getTrackedId?.() === c.id;
      const ready = c.status === 'ready', available = c.status === 'available';
      const id = escape(c.id);
      const button = (act, text, gold = false) =>
        `<button type="button" class="bb-btn ${gold?'gold':''}" data-bb-act="${act}" data-bb-id="${id}">${text}</button>`;
      return `<article class="bb-card ${ready?'ready':tracked?'tracked':''}" style="--rank:${color}">
        <div class="bb-art" style="background-position:${artwork[c.type] || '0 0'}">
          <strong>${escape(c.rank)}</strong><span>${escape(TYPE_LABELS[c.type] || c.type)}</span>
        </div>
        <div class="bb-body">
          <h3>${escape(c.title)}</h3>
          <p>${escape(c.description)}</p>
          <small>◇ &nbsp;${escape(c.location)}</small>
          <div class="bb-progress">
            <div>${ready?'Hoàn thành':available?'Chưa nhận':tracked?'Đang dẫn đường':'Đang thực hiện'}
            <b>${c.progress} / ${c.target}</b></div>
            <progress value="${c.progress}" max="${c.target}" aria-label="Tiến độ"></progress>
          </div>
          <div class="bb-loot"><b>◈ &nbsp;${c.rewards.coins} xu</b> <b>✦ &nbsp;${c.rewards.xp} XP</b></div>
          <div class="bb-relic">${c.rewards.relic ? escape(c.rewards.relic) : ''}</div>
          <div class="bb-actions">${ready ? button('claim','Nhận thưởng',true)
            : (available ? button('accept','Nhận') : '') + button('track', available ? 'Nhận và dẫn đường' : tracked ? 'Bỏ dẫn đường' : 'Dẫn đường', !tracked)}
          </div>
        </div>
      </article>`;
    }).join('');
    const collection = [...new Set(relicsEarned)];
    modalEl.innerHTML = `<section class="bb-panel">
      <header>
        <div><small>HỘI THỢ SĂN AETHER</small><h2 id="bbHeading">Bảng săn thưởng</h2></div>
        <div class="bb-tally"><b>${completedCount}</b> hoàn thành　·　<b>${totalCoinsEarned}</b> xu</div>
        <button type="button" data-bb-act="close" aria-label="Đóng bảng săn thưởng">×</button>
      </header>
      <div class="bb-grid">${cards}</div>
      <footer>
        <span class="bb-message" role="status">${escape(receipt || 'Theo mũi tên xanh đến khu vực nhiệm vụ. Nhấn F2 để mở lại bảng.')}</span>
        ${collection.length ? `<details><summary>Kỷ vật · ${collection.length}</summary><p>${collection.map(escape).join('　✧　')}</p></details>` : ''}
      </footer>
    </section>`;
  }

  function openBoard() {
    if (disposed || boardOpen) return false;
    ensureDom();
    receipt = '';
    boardOpen = true;
    renderModal();
    modalEl?.showModal();
    modalEl?.focus({preventScroll:true});
    onOpenChange?.(true);
    return true;
  }

  function closeBoard() {
    if (!boardOpen) return false;
    boardOpen = false;
    modalEl?.close();
    onOpenChange?.(false);
    return true;
  }

  function toggleBoard(force) {
    if (disposed) return false;
    const next = typeof force === 'boolean' ? force : !boardOpen;
    return next ? openBoard() : closeBoard();
  }

  function isOpen() {
    return boardOpen;
  }

  /* ===== PERSISTENCE & STATS ===== */

  function snapshot() {
    return {
      nextSeq,
      poolCursor,
      completedCount,
      totalCoinsEarned,
      totalXpEarned,
      relicsEarned: relicsEarned.slice(),
      contracts: contracts.map(cloneContract),
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') return false;
    if (Array.isArray(data.contracts) && data.contracts.length > 0) {
      const validList = [];
      for (const item of data.contracts.slice(0, BOUNTY_SLOT_COUNT)) {
        if (!item || typeof item.id !== 'string' || typeof item.type !== 'string') continue;
        const tpl = BOUNTY_CONTRACT_POOL.find((t) => t.templateId === item.templateId) ||
                    BOUNTY_CONTRACT_POOL.find((t) => t.type === item.type);
        const target = Number.isSafeInteger(item.target) && item.target > 0 ? item.target : (tpl?.target || 1);
        const progress = Number.isSafeInteger(item.progress) && item.progress >= 0 ? Math.min(target, item.progress) : 0;
        const status = item.status === 'ready' || item.status === 'accepted' || item.status === 'available'
          ? item.status
          : 'available';
        validList.push({
          id: item.id,
          templateId: item.templateId || tpl?.templateId || 'restored',
          type: item.type,
          rank: item.rank || tpl?.rank || 'B',
          title: tpl?.title || item.title || 'Ủy Thác Truy Nã',
          description: tpl?.description || item.description || '',
          location: item.location || tpl?.location || 'Lục Địa Aether',
          targetPos: tpl?.targetPos ? { ...tpl.targetPos } : null,
          progress,
          target,
          status: progress >= target && status === 'accepted' ? 'ready' : status,
          rewards: item.rewards && Number.isFinite(item.rewards.coins)
            ? { coins: item.rewards.coins, xp: Number.isFinite(item.rewards.xp) ? item.rewards.xp : 0, relic: item.rewards.relic || null }
            : { ...(tpl?.rewards || { coins: 150, xp: 150, relic: null }) },
        });
      }
      if (validList.length > 0) {
        contracts.length = 0;
        contracts.push(...validList);
        fillBoardSlots();
      }
    }
    if (Number.isSafeInteger(data.nextSeq) && data.nextSeq > nextSeq) nextSeq = data.nextSeq;
    if (Number.isSafeInteger(data.poolCursor) && data.poolCursor >= 0) poolCursor = data.poolCursor % BOUNTY_CONTRACT_POOL.length;
    if (Number.isSafeInteger(data.completedCount) && data.completedCount >= 0) completedCount = data.completedCount;
    if (Number.isSafeInteger(data.totalCoinsEarned) && data.totalCoinsEarned >= 0) totalCoinsEarned = data.totalCoinsEarned;
    if (Number.isSafeInteger(data.totalXpEarned) && data.totalXpEarned >= 0) totalXpEarned = data.totalXpEarned;
    if (Array.isArray(data.relicsEarned)) {
      relicsEarned.length = 0;
      for (const r of data.relicsEarned) if (typeof r === 'string') relicsEarned.push(r);
    }
    renderModal();
    return true;
  }

  function getStats() {
    return {
      slots: contracts.length,
      acceptedCount: contracts.filter((c) => c.status === 'accepted').length,
      readyCount: contracts.filter((c) => c.status === 'ready').length,
      completedCount,
      totalCoinsEarned,
      totalXpEarned,
      relicsEarned: relicsEarned.slice(),
      open: boardOpen,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    closeBoard();
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }

  return {
    getContracts,
    getContract(id) {
      const c = contracts.find(item => item.id === id);
      return c ? cloneContract(c) : null;
    },
    hasReward: () => contracts.some(c => c.status === 'ready'),
    trackContract,
    acceptContract,
    claimContract,
    reportEvent,
    openBoard,
    closeBoard,
    toggleBoard,
    isOpen,
    snapshot,
    restore,
    getStats,
    dispose,
  };
}
