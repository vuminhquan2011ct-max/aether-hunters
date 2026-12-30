// Aether Hunters — Wave 47 Commerce HUD, 20-Category Vietnamese Storefront Drawer & [I] Backpack Modal.
// Genshin Impact / Makoto Shinkai gold-glass aesthetic · 100% headless Node safe · zero overlap with existing HUD.

import { CHARM_SLOTS, CATEGORY_META } from './economy_inventory.js';

const STYLE_ID = 'aw-commerce-style';
const HUD_ID = 'awCommerceHud';
const SHOP_ID = 'awShopModal';
const BAG_ID = 'awBackpackModal';

const TYPE_LABELS = {
  food: 'Món ăn',
  drink: 'Đồ uống',
  potion: 'Dược phẩm',
  charm: 'Bùa hộ mệnh',
  service: 'Dịch vụ VIP',
};

const RARITY_LABELS = {
  common: 'Phổ thông',
  rare: 'Tinh anh',
  epic: 'Sử thi',
  legendary: 'Huyền thoại',
};

const FILTER_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'consumable', label: 'Ẩm thực & Thuốc' },
  { id: 'charm', label: 'Bùa hộ mệnh' },
];

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAccentCss(brandData, fallback = '#e8d4a2') {
  if (brandData) {
    if (Number.isFinite(brandData.accentHex)) {
      return '#' + ((brandData.accentHex >>> 0) & 0xffffff).toString(16).padStart(6, '0');
    }
    if (typeof brandData.accent === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(brandData.accent.trim())) {
      return brandData.accent.trim();
    }
  }
  return fallback;
}

function formatStatChips(item) {
  if (!item) return [];
  const chips = [];
  if (item.healPct > 0) {
    chips.push({ label: `Hồi ${Math.round(item.healPct * 100)}% HP`, tone: 'heal' });
  }
  if (item.staminaPct > 0) {
    chips.push({ label: `+${Math.round(item.staminaPct * 100)}% Thể lực`, tone: 'stam' });
  }
  if (item.advanceTimeTo != null) {
    const hh = String(Math.floor(item.advanceTimeTo)).padStart(2, '0');
    chips.push({ label: `Sáng ${hh}:00`, tone: 'service' });
  }
  if (item.potionsGrant > 0) {
    chips.push({ label: `+${item.potionsGrant}× Thuốc HP`, tone: 'heal' });
  }
  if (item.cashbackCoins > 0) {
    chips.push({ label: `Cổ tức +${item.cashbackCoins}🪙`, tone: 'gold' });
  }
  const st = item.stats || {};
  if (st.atkMult > 0) chips.push({ label: `+${Math.round(st.atkMult * 100)}% ATK`, tone: 'atk' });
  if (st.speedMult > 0) chips.push({ label: `+${Math.round(st.speedMult * 100)}% Tốc`, tone: 'spd' });
  if (st.critBonus > 0) chips.push({ label: `+${Math.round(st.critBonus * 100)}% Bạo kích`, tone: 'crit' });
  if (st.defMult > 0) chips.push({ label: `+${Math.round(st.defMult * 100)}% Giáp`, tone: 'def' });
  if (st.maxHpBonus > 0) chips.push({ label: `+${Math.round(st.maxHpBonus)} Max HP`, tone: 'heal' });
  if (st.staminaMult > 0) chips.push({ label: `+${Math.round(st.staminaMult * 100)}% Hồi TL`, tone: 'stam' });
  if (item.duration > 0) {
    chips.push({ label: `${Math.round(item.duration)}s`, tone: 'time' });
  }
  return chips;
}

function formatShortBuffTag(buff) {
  const st = buff?.stats || {};
  const parts = [];
  if (st.atkMult > 0) parts.push(`+${Math.round(st.atkMult * 100)}% ATK`);
  if (st.speedMult > 0) parts.push(`+${Math.round(st.speedMult * 100)}% Tốc`);
  if (st.critBonus > 0) parts.push(`+${Math.round(st.critBonus * 100)}% Crit`);
  if (st.defMult > 0) parts.push(`+${Math.round(st.defMult * 100)}% Giáp`);
  if (st.maxHpBonus > 0) parts.push(`+${Math.round(st.maxHpBonus)} HP`);
  if (st.staminaMult > 0) parts.push(`+${Math.round(st.staminaMult * 100)}% TL`);
  return parts.slice(0, 2).join(' · ') || buff?.name || 'Buff';
}

function formatCoins(n) {
  const v = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  return v.toLocaleString('en-US');
}

const COMMERCE_CSS = /* css */ `
/* Aether Hunters — Wave 47 Commerce HUD, Storefront Drawer & Backpack Modal */
#${HUD_ID}{
  position:fixed;
  left:14px;
  top:106px;
  z-index:24;
  display:flex;
  flex-direction:column;
  align-items:flex-start;
  gap:5px;
  pointer-events:none;
  transition:top .2s ease,opacity .2s ease;
  font-family:'Segoe UI',system-ui,-apple-system,Tahoma,sans-serif;
}
body:has(#awRealmExitBtn.show) #${HUD_ID},
body:has(#awBossArenaExitBtn.show) #${HUD_ID}{
  top:140px;
}
body.at-title #${HUD_ID},
body.aw-cinema-mode #${HUD_ID},
body.aw-skill-cinema #${HUD_ID},
body.aw-hero-cast #${HUD_ID},
body.on-sea #${HUD_ID},
body.aw-hud-zen #${HUD_ID},
body.aw-photo-mode #${HUD_ID}{
  display:none!important;
  opacity:0!important;
  pointer-events:none!important;
}
.aw-com-bar{
  display:inline-flex;
  align-items:center;
  gap:5px;
  pointer-events:auto;
}
.aw-coin-pill,
.aw-bag-btn{
  display:inline-flex;
  align-items:center;
  gap:5px;
  height:25px;
  padding:2px 9px;
  border-radius:13px;
  border:1px solid rgba(232,212,162,.54);
  background:linear-gradient(135deg,rgba(14,22,42,.80),rgba(22,32,56,.76));
  color:#fff4d6;
  font:700 11px/1.2 'Segoe UI',system-ui,sans-serif;
  letter-spacing:.02em;
  text-shadow:0 1px 2px rgba(4,8,20,.92);
  backdrop-filter:blur(8px);
  box-shadow:0 3px 10px rgba(6,10,24,.38),inset 0 0 0 1px rgba(255,240,196,.08);
  cursor:pointer;
  white-space:nowrap;
  transition:border-color .16s ease,background .16s ease,transform .14s ease,box-shadow .16s ease;
}
.aw-coin-pill:hover,
.aw-bag-btn:hover{
  border-color:#ffebae;
  background:linear-gradient(135deg,rgba(26,38,68,.92),rgba(34,48,80,.88));
  transform:translateY(-1px);
  box-shadow:0 4px 14px rgba(6,10,24,.48),0 0 12px rgba(232,212,162,.28);
}
.aw-coin-pill .aw-coin-ico{
  font-size:12px;
  line-height:1;
  filter:drop-shadow(0 0 5px rgba(255,214,102,.55));
}
.aw-coin-pill .aw-coin-val{
  color:#ffe394;
  font-variant-numeric:tabular-nums;
}
.aw-coin-delta{
  font-size:10px;
  font-weight:800;
  padding:1px 5px;
  border-radius:8px;
  opacity:0;
  transform:translateY(2px);
  transition:opacity .22s ease,transform .22s ease;
  pointer-events:none;
}
.aw-coin-delta.show{
  opacity:1;
  transform:translateY(0);
}
.aw-coin-delta.pos{
  color:#8ff8be;
  background:rgba(16,66,46,.78);
  border:1px solid rgba(114,242,174,.5);
}
.aw-coin-delta.neg{
  color:#ffd184;
  background:rgba(70,38,18,.78);
  border:1px solid rgba(255,196,106,.45);
}
.aw-bag-btn{
  border-color:rgba(118,240,255,.46);
  color:#e8f8ff;
}
.aw-bag-btn kbd{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  min-width:15px;
  height:15px;
  padding:0 3px;
  border-radius:3px;
  border:1px solid rgba(248,215,139,.66);
  background:rgba(251,229,178,.12);
  color:#ffe5b4;
  font:700 9.5px/1 'Segoe UI',sans-serif;
}
.aw-bag-badge{
  display:none;
  align-items:center;
  justify-content:center;
  padding:0 5px;
  height:15px;
  border-radius:8px;
  background:rgba(232,212,162,.22);
  border:1px solid rgba(232,212,162,.52);
  color:#ffe394;
  font-size:9.5px;
  font-weight:800;
}
.aw-bag-badge.show{display:inline-flex;}

/* Active Food Buff Countdown Strip (only visible when buffs active) */
.aw-buff-strip{
  display:none;
  flex-wrap:wrap;
  gap:4px;
  max-width:296px;
  pointer-events:auto;
}
.aw-buff-strip.has-buffs{display:flex;}
.aw-buff-chip{
  position:relative;
  display:inline-flex;
  align-items:center;
  gap:4px;
  padding:2px 7px 4px;
  border-radius:10px;
  background:rgba(12,20,38,.82);
  border:1px solid rgba(232,212,162,.42);
  color:#f7f1e1;
  font-size:10px;
  font-weight:600;
  line-height:1.15;
  overflow:hidden;
  cursor:pointer;
  backdrop-filter:blur(6px);
  box-shadow:0 2px 8px rgba(4,8,20,.38);
}
.aw-buff-chip:hover{border-color:#ffe8a6;}
.aw-buff-chip .aw-bf-stat{color:#c9f6ff;font-weight:700;}
.aw-buff-chip .aw-bf-sec{color:#ffe08e;font-variant-numeric:tabular-nums;font-weight:700;}
.aw-buff-chip .aw-bf-bar{
  position:absolute;
  left:0;
  bottom:0;
  height:2px;
  background:linear-gradient(90deg,#76f0ff,#ffd982);
  transition:width .16s linear;
}

/* Shared Overlay Backdrop & Genshin Gold-Glass Shell */
.aw-com-overlay{
  position:fixed;
  inset:0;
  z-index:45;
  display:none;
  align-items:center;
  justify-content:center;
  padding:16px;
  background:radial-gradient(circle at 50% 35%,rgba(14,24,48,.58),rgba(5,9,20,.80));
  backdrop-filter:blur(7px);
  font-family:'Segoe UI',system-ui,-apple-system,Tahoma,sans-serif;
  color:#f7f1e1;
}
.aw-com-overlay.open{display:flex;}
.aw-com-panel{
  --aw-shop-accent:#e8d4a2;
  position:relative;
  width:min(860px,95vw);
  max-height:min(86vh,720px);
  display:flex;
  flex-direction:column;
  border-radius:14px;
  border:1.5px solid rgba(232,212,162,.62);
  background:
    radial-gradient(ellipse at 92% -10%,color-mix(in srgb,var(--aw-shop-accent) 20%,transparent),transparent 54%),
    linear-gradient(155deg,rgba(22,33,58,.96) 0%,rgba(12,19,36,.97) 58%,rgba(10,15,28,.98) 100%);
  box-shadow:0 24px 72px rgba(2,6,18,.78),inset 0 0 0 1px rgba(255,244,210,.12);
  overflow:hidden;
  animation:awComPop .18s cubic-bezier(.2,.85,.3,1);
}
@keyframes awComPop{
  from{opacity:0;transform:translateY(10px) scale(.98);}
  to{opacity:1;transform:translateY(0) scale(1);}
}
.aw-com-header{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:12px;
  padding:15px 20px 13px;
  border-bottom:1px solid rgba(232,212,162,.24);
  background:linear-gradient(90deg,rgba(232,212,162,.08),rgba(118,240,255,.04) 60%,transparent);
}
.aw-com-title-wrap{
  display:flex;
  align-items:center;
  gap:12px;
  min-width:0;
}
.aw-com-emblem{
  width:42px;
  height:42px;
  border-radius:11px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:21px;
  flex-shrink:0;
  background:linear-gradient(145deg,rgba(255,244,214,.15),rgba(12,18,34,.78));
  border:1px solid var(--aw-shop-accent);
  box-shadow:0 0 16px color-mix(in srgb,var(--aw-shop-accent) 32%,transparent);
}
.aw-com-kicker{
  display:flex;
  align-items:center;
  gap:7px;
  flex-wrap:wrap;
  font-size:10.5px;
  font-weight:700;
  letter-spacing:.14em;
  text-transform:uppercase;
  color:var(--aw-shop-accent);
}
.aw-com-jptag{
  padding:1px 6px;
  border-radius:4px;
  background:rgba(255,255,255,.08);
  border:1px solid rgba(232,212,162,.32);
  color:#f7f1e1;
  font-size:10px;
  letter-spacing:.08em;
}
.aw-com-title{
  margin:2px 0 0;
  font:700 clamp(17px,2vw,23px)/1.2 Georgia,'Times New Roman',serif;
  color:#fff8e6;
  text-shadow:0 2px 10px rgba(4,8,22,.82);
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}
.aw-com-sub{
  margin-top:2px;
  font-size:11.5px;
  color:#c0d0e6;
}
.aw-com-head-right{
  display:flex;
  align-items:center;
  gap:10px;
  flex-shrink:0;
}
.aw-com-wallet{
  display:inline-flex;
  align-items:center;
  gap:6px;
  padding:6px 12px;
  border-radius:999px;
  background:rgba(8,14,28,.82);
  border:1px solid rgba(246,216,136,.62);
  color:#ffe394;
  font-size:13px;
  font-weight:800;
  font-variant-numeric:tabular-nums;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.12);
}
.aw-com-close{
  width:34px;
  height:34px;
  border-radius:50%;
  border:1px solid rgba(232,212,162,.48);
  background:rgba(255,255,255,.06);
  color:#fff4d8;
  font:400 22px/1 Georgia,serif;
  cursor:pointer;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  transition:background .15s ease,border-color .15s ease,transform .15s ease;
}
.aw-com-close:hover{
  background:rgba(232,212,162,.22);
  border-color:#ffefc0;
  transform:rotate(90deg);
}

.aw-com-body{
  flex:1;
  overflow-y:auto;
  padding:16px 20px 18px;
  scrollbar-color:rgba(232,212,162,.45) rgba(10,16,30,.6);
}
.aw-com-footer{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:10px;
  padding:10px 20px;
  border-top:1px solid rgba(232,212,162,.22);
  background:rgba(8,13,26,.68);
  font-size:11.5px;
  color:#b8c8df;
  flex-wrap:wrap;
}

/* Storefront Item Grid */
.aw-shop-grid{
  display:grid;
  grid-template-columns:repeat(auto-fill,minmax(246px,1fr));
  gap:12px;
}
.aw-item-card{
  display:flex;
  flex-direction:column;
  gap:8px;
  padding:13px 14px;
  border-radius:11px;
  border:1px solid rgba(232,212,162,.26);
  background:linear-gradient(150deg,rgba(26,38,66,.74),rgba(12,19,36,.84));
  box-shadow:0 6px 18px rgba(4,8,20,.34);
  transition:border-color .16s ease,transform .14s ease,box-shadow .16s ease;
}
.aw-item-card:hover{
  border-color:rgba(246,220,152,.72);
  transform:translateY(-2px);
  box-shadow:0 10px 24px rgba(4,8,20,.48);
}
.aw-item-card.rarity-epic{border-color:rgba(196,144,255,.45);}
.aw-item-card.rarity-legendary{border-color:rgba(255,212,110,.62);}
.aw-card-top{
  display:flex;
  align-items:flex-start;
  gap:10px;
}
.aw-card-ico{
  width:40px;
  height:40px;
  border-radius:10px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:21px;
  flex-shrink:0;
  background:rgba(10,16,32,.78);
  border:1px solid rgba(232,212,162,.36);
}
.aw-card-meta{flex:1;min-width:0;}
.aw-card-name{
  font-size:13.5px;
  font-weight:700;
  color:#fff8e8;
  line-height:1.25;
}
.aw-card-badges{
  display:flex;
  align-items:center;
  gap:5px;
  flex-wrap:wrap;
  margin-top:3px;
}
.aw-type-tag{
  font-size:9.5px;
  font-weight:700;
  letter-spacing:.06em;
  text-transform:uppercase;
  padding:1px 6px;
  border-radius:4px;
  background:rgba(118,240,255,.12);
  border:1px solid rgba(118,240,255,.32);
  color:#9ef6ff;
}
.aw-type-tag.t-charm{background:rgba(248,212,116,.14);border-color:rgba(248,212,116,.44);color:#ffe498;}
.aw-type-tag.t-service{background:rgba(216,144,255,.14);border-color:rgba(216,144,255,.44);color:#e4baff;}
.aw-owned-tag{
  font-size:10px;
  font-weight:700;
  color:#9ef2b8;
}
.aw-card-desc{
  font-size:11.5px;
  line-height:1.45;
  color:#c2d2e8;
}
.aw-stat-chips{
  display:flex;
  flex-wrap:wrap;
  gap:4px;
}
.aw-chip{
  font-size:10px;
  font-weight:700;
  padding:2px 6px;
  border-radius:5px;
  background:rgba(255,255,255,.07);
  border:1px solid rgba(255,255,255,.14);
  color:#edf5ff;
}
.aw-chip.c-atk{color:#ffb499;border-color:rgba(255,132,96,.38);background:rgba(255,112,72,.12);}
.aw-chip.c-spd{color:#9cf4ff;border-color:rgba(118,240,255,.36);background:rgba(82,226,255,.12);}
.aw-chip.c-crit{color:#ffe694;border-color:rgba(255,214,102,.4);background:rgba(255,204,88,.12);}
.aw-chip.c-def{color:#b6d4ff;border-color:rgba(136,184,255,.38);background:rgba(104,162,255,.12);}
.aw-chip.c-heal{color:#9cf5b8;border-color:rgba(104,234,152,.38);background:rgba(76,214,132,.12);}
.aw-chip.c-stam{color:#ffe8a8;border-color:rgba(242,204,104,.38);background:rgba(232,190,82,.11);}
.aw-chip.c-service{color:#e6bcff;border-color:rgba(202,138,255,.42);background:rgba(182,112,255,.12);}
.aw-chip.c-gold{color:#ffe492;border-color:rgba(246,208,104,.46);background:rgba(246,208,104,.14);}
.aw-chip.c-time{color:#cbd8ea;}

.aw-card-actions{
  margin-top:auto;
  padding-top:6px;
  display:flex;
  align-items:center;
  gap:6px;
}
.aw-btn{
  appearance:none;
  border-radius:7px;
  border:1px solid rgba(232,212,162,.48);
  background:rgba(255,255,255,.08);
  color:#fff6df;
  padding:6px 10px;
  font:700 11.5px/1.2 'Segoe UI',system-ui,sans-serif;
  cursor:pointer;
  transition:background .15s ease,border-color .15s ease,transform .12s ease,filter .15s ease;
  white-space:nowrap;
}
.aw-btn:hover:not(:disabled){
  background:rgba(232,212,162,.22);
  border-color:#ffefc0;
  transform:translateY(-1px);
}
.aw-btn:active:not(:disabled){transform:translateY(0) scale(.97);}
.aw-btn:disabled{opacity:.42;cursor:not-allowed;}
.aw-btn-gold{
  flex:1;
  background:linear-gradient(180deg,#fae8bc,#deb972);
  border-color:#fff2cc;
  color:#151d30;
  box-shadow:0 3px 12px rgba(232,192,102,.24);
}
.aw-btn-gold:hover:not(:disabled){
  background:linear-gradient(180deg,#fff3d2,#ebd08c);
  color:#111828;
  filter:brightness(1.04);
}
.aw-btn-cyan{
  background:linear-gradient(135deg,rgba(28,88,118,.88),rgba(20,56,88,.88));
  border-color:rgba(118,240,255,.68);
  color:#e4fbff;
}
.aw-btn-cyan:hover:not(:disabled){
  background:linear-gradient(135deg,rgba(40,116,152,.95),rgba(26,76,114,.95));
  border-color:#a8f8ff;
}
.aw-btn-danger{
  background:rgba(128,36,48,.48);
  border-color:rgba(255,122,138,.48);
  color:#ffd8de;
}
.aw-btn-danger:hover:not(:disabled){
  background:rgba(164,46,62,.68);
  border-color:#ff9aa8;
}

/* Backpack 2-Column Layout */
.aw-bag-layout{
  display:grid;
  grid-template-columns:minmax(265px,38%) 1fr;
  gap:16px;
}
.aw-bag-col{
  display:flex;
  flex-direction:column;
  gap:12px;
  min-width:0;
}
.aw-section-box{
  padding:13px 14px;
  border-radius:11px;
  border:1px solid rgba(232,212,162,.24);
  background:linear-gradient(155deg,rgba(22,34,60,.66),rgba(10,16,32,.78));
}
.aw-sec-head{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  margin-bottom:9px;
  font-size:11px;
  font-weight:800;
  letter-spacing:.14em;
  text-transform:uppercase;
  color:#e8d4a2;
}
.aw-charm-slots{
  display:flex;
  flex-direction:column;
  gap:7px;
}
.aw-charm-slot{
  display:flex;
  align-items:center;
  gap:10px;
  padding:8px 10px;
  border-radius:9px;
  border:1px solid rgba(232,212,162,.28);
  background:rgba(10,16,30,.72);
  cursor:pointer;
  transition:border-color .15s ease,background .15s ease,box-shadow .15s ease;
}
.aw-charm-slot.selected{
  border-color:#76f0ff;
  box-shadow:0 0 0 1px rgba(118,240,255,.35),0 0 14px rgba(118,240,255,.18);
  background:rgba(16,30,54,.84);
}
.aw-charm-slot.filled{
  border-color:rgba(246,216,136,.58);
}
.aw-slot-num{
  width:34px;
  height:34px;
  border-radius:8px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:17px;
  flex-shrink:0;
  background:rgba(255,244,212,.08);
  border:1px dashed rgba(232,212,162,.42);
  color:#e8d4a2;
}
.aw-charm-slot.filled .aw-slot-num{
  border-style:solid;
  border-color:#ffe092;
  background:linear-gradient(145deg,rgba(255,222,130,.20),rgba(18,26,48,.82));
}
.aw-slot-info{flex:1;min-width:0;}
.aw-slot-name{
  font-size:12.5px;
  font-weight:700;
  color:#fff8e6;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}
.aw-slot-sub{
  font-size:10.5px;
  color:#b6c8e0;
  margin-top:2px;
}

/* Stat Summary Grid */
.aw-stats-grid{
  display:grid;
  grid-template-columns:1fr 1fr;
  gap:6px;
}
.aw-stat-row{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:6px;
  padding:6px 9px;
  border-radius:7px;
  background:rgba(8,14,26,.68);
  border:1px solid rgba(232,212,162,.16);
  font-size:11.5px;
  color:#cfe0f5;
}
.aw-stat-row b{
  color:#ffe394;
  font-variant-numeric:tabular-nums;
}
.aw-stat-row.boosted{
  border-color:rgba(118,240,255,.42);
  background:rgba(16,38,58,.58);
}
.aw-stat-row.boosted b{color:#94f8ff;}

/* Inventory Filter Tabs & List */
.aw-filter-bar{
  display:flex;
  align-items:center;
  gap:6px;
  flex-wrap:wrap;
  margin-bottom:10px;
}
.aw-tab-btn{
  padding:5px 11px;
  border-radius:999px;
  border:1px solid rgba(232,212,162,.3);
  background:rgba(10,16,30,.64);
  color:#c2d2e8;
  font:700 11px/1.2 'Segoe UI',sans-serif;
  cursor:pointer;
  transition:all .15s ease;
}
.aw-tab-btn.active{
  background:linear-gradient(180deg,#f6e2b2,#d8b36a);
  border-color:#fff2cc;
  color:#151d30;
}
.aw-inv-list{
  display:flex;
  flex-direction:column;
  gap:8px;
}
.aw-inv-row{
  display:flex;
  align-items:center;
  gap:10px;
  padding:10px 12px;
  border-radius:10px;
  border:1px solid rgba(232,212,162,.22);
  background:rgba(12,20,38,.78);
}
.aw-inv-row:hover{border-color:rgba(232,212,162,.52);}
.aw-inv-info{flex:1;min-width:0;}
.aw-inv-head{
  display:flex;
  align-items:center;
  gap:6px;
  flex-wrap:wrap;
}
.aw-inv-qty{
  padding:1px 6px;
  border-radius:999px;
  background:rgba(232,212,162,.16);
  border:1px solid rgba(232,212,162,.42);
  color:#ffe49c;
  font-size:10.5px;
  font-weight:800;
}
.aw-empty-box{
  padding:28px 18px;
  text-align:center;
  border-radius:10px;
  border:1px dashed rgba(232,212,162,.28);
  background:rgba(8,14,28,.45);
  color:#b6c6de;
  font-size:12.5px;
  line-height:1.6;
}
.aw-active-buff-list{
  display:flex;
  flex-direction:column;
  gap:5px;
}
.aw-active-buff-row{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  padding:5px 8px;
  border-radius:7px;
  background:rgba(12,24,44,.72);
  border:1px solid rgba(118,240,255,.28);
  font-size:11px;
}
@media(max-width:860px){
  #${HUD_ID}{left:12px;top:130px;}
  body:has(#awRealmExitBtn.show) #${HUD_ID},
  body:has(#awBossArenaExitBtn.show) #${HUD_ID}{top:162px;}
  .aw-bag-layout{grid-template-columns:1fr;}
}
@media(max-width:600px){
  .aw-com-panel{width:98vw;max-height:92vh;border-radius:10px;}
  .aw-com-header{padding:12px 14px;}
  .aw-com-body{padding:12px 14px;}
  .aw-shop-grid{grid-template-columns:1fr;}
}
`;

export function createCommerceUI(opts = {}) {
  const {
    economy = null,
    onUseEffect = null,
    onPurchase = null,
    onToast = null,
    onAdvanceTime = null,
    onOpenChange = null,
  } = opts || {};

  const hasDom = typeof document !== 'undefined' && Boolean(document.body) && Boolean(document.head);

  let shopOpen = false;
  let backpackOpen = false;
  let currentShop = {
    category: 'general',
    brandName: '',
    brandData: null,
  };
  let bagFilter = 'all';
  let selectedSlot = 0;
  let disposed = false;

  let styleEl = null;
  let hudEl = null;
  let coinValEl = null;
  let coinDeltaEl = null;
  let bagBadgeEl = null;
  let buffStripEl = null;
  let shopOverlayEl = null;
  let bagOverlayEl = null;

  let lastCoinsShown = economy ? economy.getCoins() : 0;
  let deltaTimer = 0;
  let hudRefreshAccum = 0;
  let lastBuffSignature = '';
  let lastEquippedShown = -1;
  let audioCtx = null;

  function playChime(notes) {
    if (!hasDom || typeof window === 'undefined') return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      audioCtx = audioCtx || new Ctor();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      notes.forEach((hz, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const t = audioCtx.currentTime + idx * 0.08;
        osc.type = 'triangle';
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.038, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    } catch {
      // Headless or autoplay-restricted audio safely ignored
    }
  }

  function isOpen() {
    return shopOpen || backpackOpen;
  }

  function notifyOpenState(wasOpen) {
    const nowOpen = isOpen();
    if (nowOpen !== wasOpen && typeof onOpenChange === 'function') {
      try {
        onOpenChange(nowOpen);
      } catch {
        // Ignore callback errors
      }
    }
  }

  function emitToast(msg) {
    if (msg && typeof onToast === 'function') {
      try {
        onToast(msg);
      } catch {
        // Ignore callback errors
      }
    }
  }

  function emitUseEffect(payload) {
    if (payload && typeof onUseEffect === 'function') {
      try {
        onUseEffect(payload);
      } catch {
        // Ignore callback errors
      }
    }
  }

  function stopEvt(e) {
    e.stopPropagation();
  }

  function showCoinDelta(delta) {
    if (!coinDeltaEl || !Number.isFinite(delta) || delta === 0) return;
    coinDeltaEl.textContent = delta > 0 ? `+${formatCoins(delta)}` : `−${formatCoins(Math.abs(delta))}`;
    coinDeltaEl.classList.remove('pos', 'neg');
    coinDeltaEl.classList.add(delta > 0 ? 'pos' : 'neg', 'show');
    deltaTimer = 2.0;
  }

  function syncHud(force = false) {
    if (!hasDom || disposed || !economy) return;

    const coins = economy.getCoins();
    if (force || coins !== lastCoinsShown) {
      if (!force && coins !== lastCoinsShown) {
        showCoinDelta(coins - lastCoinsShown);
      }
      lastCoinsShown = coins;
      if (coinValEl) coinValEl.textContent = formatCoins(coins);
    }

    const equipped = economy.getEquippedCharms();
    const eqCount = equipped.filter(Boolean).length;
    if (force || eqCount !== lastEquippedShown) {
      lastEquippedShown = eqCount;
      if (bagBadgeEl) {
        bagBadgeEl.textContent = `${eqCount}/${CHARM_SLOTS}`;
        bagBadgeEl.classList.toggle('show', eqCount > 0);
      }
    }

    const buffs = economy.getActiveBuffs();
    const sig = buffs.map((b) => `${b.itemId}:${Math.ceil(b.remaining)}`).join('|');
    if (force || sig !== lastBuffSignature) {
      lastBuffSignature = sig;
      if (buffStripEl) {
        buffStripEl.classList.toggle('has-buffs', buffs.length > 0);
        if (buffs.length === 0) {
          buffStripEl.innerHTML = '';
        } else {
          buffStripEl.innerHTML = buffs.map((b) => {
            const pct = b.duration > 0 ? Math.max(0, Math.min(100, (b.remaining / b.duration) * 100)) : 0;
            const secs = Math.max(1, Math.ceil(b.remaining));
            return `<div class="aw-buff-chip" title="${escHtml(b.name)} (${secs}s)">` +
              `<span>${escHtml(b.icon)}</span>` +
              `<span class="aw-bf-stat">${escHtml(formatShortBuffTag(b))}</span>` +
              `<span class="aw-bf-sec">${secs}s</span>` +
              `<span class="aw-bf-bar" style="width:${pct.toFixed(1)}%"></span>` +
              `</div>`;
          }).join('');
        }
      }
    }
  }

  function renderShop() {
    if (!hasDom || !shopOverlayEl || !economy) return;
    const catalog = economy.getShopCatalog(currentShop.category);
    const coins = economy.getCoins();
    const accent = resolveAccentCss(currentShop.brandData, catalog.accent);
    const heading = currentShop.brandName && String(currentShop.brandName).trim()
      ? String(currentShop.brandName).trim()
      : catalog.labelVN;
    const sub = (currentShop.brandData && currentShop.brandData.sub)
      ? String(currentShop.brandData.sub)
      : catalog.subtitle;

    const cardsHtml = catalog.items.map((item) => {
      const canAfford = coins >= item.price;
      const chipsHtml = formatStatChips(item)
        .map((c) => `<span class="aw-chip c-${c.tone}">${escHtml(c.label)}</span>`)
        .join('');
      const typeLabel = TYPE_LABELS[item.type] || item.type;
      const rarityLabel = RARITY_LABELS[item.rarity] || '';

      let ownedBadge = '';
      if (item.type === 'charm' && item.equippedSlot >= 0) {
        ownedBadge = `<span class="aw-owned-tag">✦ Đang đeo (Ô ${item.equippedSlot + 1})</span>`;
      } else if (item.ownedQty > 0) {
        ownedBadge = `<span class="aw-owned-tag">Đang có: ×${item.ownedQty}</span>`;
      }

      let actionButtons = '';
      if (item.type === 'service') {
        actionButtons = `<button type="button" class="aw-btn aw-btn-gold" data-shop-act="buy" data-item-id="${escHtml(item.id)}" ${canAfford ? '' : 'disabled'}>✨ Sử dụng · 🪙 ${formatCoins(item.price)}</button>`;
      } else if (item.type === 'charm') {
        const equipBtn = item.ownedQty > 0 && item.equippedSlot < 0
          ? `<button type="button" class="aw-btn aw-btn-cyan" data-shop-act="equip" data-item-id="${escHtml(item.id)}">Trang bị</button>`
          : '';
        actionButtons =
          `<button type="button" class="aw-btn aw-btn-gold" data-shop-act="buy" data-item-id="${escHtml(item.id)}" ${canAfford ? '' : 'disabled'}>Mua · 🪙 ${formatCoins(item.price)}</button>` +
          equipBtn;
      } else {
        actionButtons =
          `<button type="button" class="aw-btn aw-btn-gold" data-shop-act="buy" data-item-id="${escHtml(item.id)}" ${canAfford ? '' : 'disabled'}>Mua · 🪙 ${formatCoins(item.price)}</button>` +
          `<button type="button" class="aw-btn aw-btn-cyan" data-shop-act="buy-use" data-item-id="${escHtml(item.id)}" ${canAfford ? '' : 'disabled'} title="Mua và dùng ngay">Dùng ngay</button>`;
      }

      return `<article class="aw-item-card rarity-${escHtml(item.rarity)}">` +
        `<div class="aw-card-top">` +
          `<div class="aw-card-ico">${escHtml(item.icon)}</div>` +
          `<div class="aw-card-meta">` +
            `<div class="aw-card-name">${escHtml(item.name)}</div>` +
            `<div class="aw-card-badges">` +
              `<span class="aw-type-tag t-${escHtml(item.type)}">${escHtml(typeLabel)}</span>` +
              (rarityLabel ? `<span class="aw-chip">${escHtml(rarityLabel)}</span>` : '') +
              ownedBadge +
            `</div>` +
          `</div>` +
        `</div>` +
        `<div class="aw-card-desc">${escHtml(item.desc)}</div>` +
        `<div class="aw-stat-chips">${chipsHtml}</div>` +
        `<div class="aw-card-actions">${actionButtons}</div>` +
      `</article>`;
    }).join('');

    shopOverlayEl.innerHTML =
      `<div class="aw-com-panel" style="--aw-shop-accent:${escHtml(accent)}">` +
        `<header class="aw-com-header">` +
          `<div class="aw-com-title-wrap">` +
            `<div class="aw-com-emblem">${escHtml(catalog.icon)}</div>` +
            `<div style="min-width:0">` +
              `<div class="aw-com-kicker">` +
                `<span>${escHtml(catalog.labelVN)}</span>` +
                `<span class="aw-com-jptag">${escHtml(catalog.jpTag)}</span>` +
              `</div>` +
              `<h2 class="aw-com-title">${escHtml(heading)}</h2>` +
              `<div class="aw-com-sub">${escHtml(sub)}</div>` +
            `</div>` +
          `</div>` +
          `<div class="aw-com-head-right">` +
            `<div class="aw-com-wallet" title="Xu Aether hiện có">🪙 ${formatCoins(coins)}</div>` +
            `<button type="button" class="aw-com-close" data-shop-act="close" aria-label="Đóng cửa hàng">×</button>` +
          `</div>` +
        `</header>` +
        `<div class="aw-com-body">` +
          `<div class="aw-shop-grid">${cardsHtml}</div>` +
        `</div>` +
        `<footer class="aw-com-footer">` +
          `<span>✦ Kiếm thêm Xu Aether khi hạ quái, mở rương, săn Boss hoặc đua xe phố đêm.</span>` +
          `<div style="display:flex;gap:8px;align-items:center">` +
            `<button type="button" class="aw-btn aw-btn-cyan" data-shop-act="open-bag">🎒 Hành Trang [I]</button>` +
            `<button type="button" class="aw-btn" data-shop-act="close">Đóng [Esc]</button>` +
          `</div>` +
        `</footer>` +
      `</div>`;
  }

  function renderBackpack() {
    if (!hasDom || !bagOverlayEl || !economy) return;
    const coins = economy.getCoins();
    const equipped = economy.getEquippedCharms();
    const mult = economy.getStatMultipliers();
    const buffs = economy.getActiveBuffs();
    const inv = economy.getInventory();

    const filteredInv = inv.filter((entry) => {
      if (bagFilter === 'charm') return entry.item.type === 'charm';
      if (bagFilter === 'consumable') {
        return entry.item.type === 'food' || entry.item.type === 'drink' || entry.item.type === 'potion';
      }
      return true;
    });

    const roman = ['I', 'II', 'III'];
    const slotsHtml = equipped.map((slot, idx) => {
      const isSelected = idx === selectedSlot;
      if (slot && slot.item) {
        const statTxt = formatStatChips(slot.item).map((c) => c.label).join(' · ');
        return `<div class="aw-charm-slot filled ${isSelected ? 'selected' : ''}" data-bag-act="select-slot" data-slot="${idx}">` +
          `<div class="aw-slot-num">${escHtml(slot.item.icon)}</div>` +
          `<div class="aw-slot-info">` +
            `<div class="aw-slot-name">Ô ${roman[idx] || idx + 1} · ${escHtml(slot.item.name)}</div>` +
            `<div class="aw-slot-sub">${escHtml(statTxt)}</div>` +
          `</div>` +
          `<button type="button" class="aw-btn aw-btn-danger" data-bag-act="unequip" data-slot="${idx}">Tháo</button>` +
        `</div>`;
      }
      return `<div class="aw-charm-slot ${isSelected ? 'selected' : ''}" data-bag-act="select-slot" data-slot="${idx}">` +
        `<div class="aw-slot-num">${roman[idx] || idx + 1}</div>` +
        `<div class="aw-slot-info">` +
          `<div class="aw-slot-name" style="color:#a8bad4">Ô Bùa ${roman[idx] || idx + 1} · Trống</div>` +
          `<div class="aw-slot-sub">Chọn Bùa Hộ Mệnh bên phải để trang bị</div>` +
        `</div>` +
      `</div>`;
    }).join('');

    const statRows = [
      { label: '⚔️ ATK', val: `×${mult.atkMult.toFixed(2)}`, boosted: mult.atkMult > 1 },
      { label: '💨 Tốc độ', val: `×${mult.speedMult.toFixed(2)}`, boosted: mult.speedMult > 1 },
      { label: '🎯 Bạo kích', val: `+${Math.round(mult.critBonus * 100)}%`, boosted: mult.critBonus > 0 },
      { label: '🛡️ Giáp', val: `×${mult.defMult.toFixed(2)}`, boosted: mult.defMult > 1 },
      { label: '❤️ HP tối đa', val: `+${mult.maxHpBonus}`, boosted: mult.maxHpBonus > 0 },
      { label: '⚡ Thể lực', val: `×${mult.staminaMult.toFixed(2)}`, boosted: mult.staminaMult > 1 },
    ].map((r) =>
      `<div class="aw-stat-row ${r.boosted ? 'boosted' : ''}"><span>${r.label}</span><b>${r.val}</b></div>`
    ).join('');

    const activeBuffsHtml = buffs.length > 0
      ? `<div class="aw-section-box">` +
          `<div class="aw-sec-head"><span>✦ Hiệu ứng đang kích hoạt</span><span>${buffs.length}</span></div>` +
          `<div class="aw-active-buff-list">` +
            buffs.map((b) =>
              `<div class="aw-active-buff-row">` +
                `<span>${escHtml(b.icon)} <b>${escHtml(b.name)}</b> · ${escHtml(formatShortBuffTag(b))}</span>` +
                `<b style="color:#ffe292">${Math.max(1, Math.ceil(b.remaining))}s</b>` +
              `</div>`
            ).join('') +
          `</div>` +
        `</div>`
      : '';

    const tabsHtml = FILTER_TABS.map((t) =>
      `<button type="button" class="aw-tab-btn ${bagFilter === t.id ? 'active' : ''}" data-bag-act="filter" data-filter="${t.id}">${escHtml(t.label)}</button>`
    ).join('');

    const invHtml = filteredInv.length > 0
      ? `<div class="aw-inv-list">` +
          filteredInv.map((entry) => {
            const item = entry.item;
            const chipsHtml = formatStatChips(item)
              .map((c) => `<span class="aw-chip c-${c.tone}">${escHtml(c.label)}</span>`)
              .join('');
            let btnHtml = '';
            if (item.type === 'charm') {
              if (entry.equippedSlot >= 0) {
                btnHtml = `<button type="button" class="aw-btn aw-btn-danger" data-bag-act="unequip" data-slot="${entry.equippedSlot}">Tháo (Ô ${entry.equippedSlot + 1})</button>`;
              } else {
                btnHtml = `<button type="button" class="aw-btn aw-btn-gold" data-bag-act="equip" data-item-id="${escHtml(item.id)}">Trang bị</button>`;
              }
            } else {
              btnHtml = `<button type="button" class="aw-btn aw-btn-cyan" data-bag-act="use" data-item-id="${escHtml(item.id)}">Dùng</button>`;
            }
            return `<div class="aw-inv-row">` +
              `<div class="aw-card-ico">${escHtml(item.icon)}</div>` +
              `<div class="aw-inv-info">` +
                `<div class="aw-inv-head">` +
                  `<span class="aw-card-name">${escHtml(item.name)}</span>` +
                  `<span class="aw-inv-qty">×${entry.qty}</span>` +
                  `<span class="aw-type-tag t-${escHtml(item.type)}">${escHtml(TYPE_LABELS[item.type] || item.type)}</span>` +
                `</div>` +
                `<div class="aw-stat-chips" style="margin-top:4px">${chipsHtml}</div>` +
              `</div>` +
              `<div>${btnHtml}</div>` +
            `</div>`;
          }).join('') +
        `</div>`
      : `<div class="aw-empty-box">` +
          `<div style="font-size:24px;margin-bottom:6px">🛍️</div>` +
          `<div>Chưa có vật phẩm nào trong mục này.</div>` +
          `<div style="margin-top:4px;color:#8fa6c8">Ghé thăm các cửa hàng tại <b>Thành Phố Aether</b> để mua Ẩm thực tăng lực &amp; Bùa Hộ Mệnh!</div>` +
        `</div>`;

    bagOverlayEl.innerHTML =
      `<div class="aw-com-panel" style="--aw-shop-accent:#76f0ff">` +
        `<header class="aw-com-header">` +
          `<div class="aw-com-title-wrap">` +
            `<div class="aw-com-emblem">🎒</div>` +
            `<div>` +
              `<div class="aw-com-kicker"><span>HÀNH TRANG &amp; TRANG BỊ</span><span class="aw-com-jptag">装備</span></div>` +
              `<h2 class="aw-com-title">Túi Đồ &amp; Bùa Hộ Mệnh Aether</h2>` +
            `</div>` +
          `</div>` +
          `<div class="aw-com-head-right">` +
            `<div class="aw-com-wallet">🪙 ${formatCoins(coins)}</div>` +
            `<button type="button" class="aw-com-close" data-bag-act="close" aria-label="Đóng hành trang">×</button>` +
          `</div>` +
        `</header>` +
        `<div class="aw-com-body">` +
          `<div class="aw-bag-layout">` +
            `<div class="aw-bag-col">` +
              `<div class="aw-section-box">` +
                `<div class="aw-sec-head"><span>✦ Bùa Hộ Mệnh (${equipped.filter(Boolean).length}/${CHARM_SLOTS})</span><span style="font-size:10px;color:#9edfff">Ô đang chọn: ${roman[selectedSlot] || selectedSlot + 1}</span></div>` +
                `<div class="aw-charm-slots">${slotsHtml}</div>` +
              `</div>` +
              `<div class="aw-section-box">` +
                `<div class="aw-sec-head"><span>✦ Chỉ số cộng thêm</span></div>` +
                `<div class="aw-stats-grid">${statRows}</div>` +
              `</div>` +
              activeBuffsHtml +
            `</div>` +
            `<div class="aw-bag-col">` +
              `<div class="aw-section-box" style="flex:1">` +
                `<div class="aw-sec-head"><span>✦ Vật phẩm sở hữu (${inv.length})</span></div>` +
                `<div class="aw-filter-bar">${tabsHtml}</div>` +
                invHtml +
              `</div>` +
            `</div>` +
          `</div>` +
        `</div>` +
        `<footer class="aw-com-footer">` +
          `<span>Nhấn <b>[I]</b> bất cứ lúc nào để mở nhanh Hành Trang · Trang bị tối đa 3 Bùa Hộ Mệnh cộng dồn cùng Buff ẩm thực.</span>` +
          `<button type="button" class="aw-btn" data-bag-act="close">Đóng [Esc]</button>` +
        `</footer>` +
      `</div>`;
  }

  function pickTargetEquipSlot() {
    if (!economy) return 0;
    const eq = economy.getEquippedCharms();
    if (selectedSlot >= 0 && selectedSlot < CHARM_SLOTS && !eq[selectedSlot]) {
      return selectedSlot;
    }
    const firstEmpty = eq.findIndex((s) => !s);
    if (firstEmpty >= 0) return firstEmpty;
    return selectedSlot >= 0 && selectedSlot < CHARM_SLOTS ? selectedSlot : 0;
  }

  function handleShopClick(e) {
    e.stopPropagation();
    if (e.target === shopOverlayEl) {
      closeShop();
      return;
    }
    const btn = e.target.closest('[data-shop-act]');
    if (!btn || !economy) return;
    const act = btn.dataset.shopAct;
    const itemId = btn.dataset.itemId || '';

    if (act === 'close') {
      closeShop();
      return;
    }
    if (act === 'open-bag') {
      toggleBackpack(true);
      return;
    }
    if (act === 'buy' || act === 'buy-use') {
      const res = economy.buyFromShop(currentShop.category, itemId, {
        autoUse: act === 'buy-use',
        autoEquip: false,
        onAdvanceTime,
      });
      if (res.ok) {
        playChime(res.autoApplied ? [523.25, 659.26, 783.99] : [493.88, 659.26]);
        if (typeof onPurchase === 'function') {
          try {
            onPurchase({
              category: res.category,
              item: res.item,
              spent: res.spent,
              coins: res.coins,
              effects: res.effects,
            });
          } catch {
            // Ignore callback errors
          }
        }
        if (res.effects) {
          emitUseEffect({
            item: res.item,
            effects: res.effects,
            multipliers: res.multipliers,
            source: 'shop',
          });
        }
        emitToast(res.message);
      } else {
        playChime([220, 196]);
        emitToast(res.message);
      }
      syncHud(false);
      renderShop();
      return;
    }
    if (act === 'equip') {
      const slotIdx = pickTargetEquipSlot();
      const res = economy.equipCharm(slotIdx, itemId);
      if (res.ok) {
        playChime([587.33, 880]);
        emitToast(res.message);
      } else {
        emitToast(res.message);
      }
      syncHud(false);
      renderShop();
    }
  }

  function handleBagClick(e) {
    e.stopPropagation();
    if (e.target === bagOverlayEl) {
      toggleBackpack(false);
      return;
    }
    const el = e.target.closest('[data-bag-act]');
    if (!el || !economy) return;
    const act = el.dataset.bagAct;

    if (act === 'close') {
      toggleBackpack(false);
      return;
    }
    if (act === 'filter') {
      bagFilter = el.dataset.filter || 'all';
      renderBackpack();
      return;
    }
    if (act === 'select-slot') {
      const idx = Number(el.dataset.slot);
      if (Number.isInteger(idx) && idx >= 0 && idx < CHARM_SLOTS) {
        selectedSlot = idx;
        renderBackpack();
      }
      return;
    }
    if (act === 'use') {
      const itemId = el.dataset.itemId || '';
      const res = economy.useItem(itemId, { onAdvanceTime });
      if (res.ok) {
        playChime([523.25, 659.26, 783.99]);
        emitUseEffect({
          item: res.item,
          effects: res.effects,
          multipliers: res.multipliers,
          source: 'backpack',
        });
        emitToast(res.message);
      } else {
        emitToast(res.message);
      }
      syncHud(false);
      renderBackpack();
      return;
    }
    if (act === 'equip') {
      const itemId = el.dataset.itemId || '';
      const slotIdx = pickTargetEquipSlot();
      const res = economy.equipCharm(slotIdx, itemId);
      if (res.ok) {
        selectedSlot = slotIdx;
        playChime([587.33, 880]);
        emitToast(res.message);
      } else {
        emitToast(res.message);
      }
      syncHud(false);
      renderBackpack();
      return;
    }
    if (act === 'unequip') {
      const idx = Number(el.dataset.slot);
      const res = economy.unequipCharm(idx);
      if (res.ok) {
        selectedSlot = idx;
        playChime([440, 349.23]);
        emitToast(res.message);
      } else {
        emitToast(res.message);
      }
      syncHud(false);
      renderBackpack();
    }
  }

  function onWindowKeyDown(e) {
    if (!isOpen()) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) closeAll();
    } else if (e.code === 'KeyI' && backpackOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) toggleBackpack(false);
    }
  }

  function mountDom() {
    if (!hasDom) return;

    // Clean any stale nodes if re-initialized
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(HUD_ID)?.remove();
    document.getElementById(SHOP_ID)?.remove();
    document.getElementById(BAG_ID)?.remove();

    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = COMMERCE_CSS;
    document.head.appendChild(styleEl);

    hudEl = document.createElement('div');
    hudEl.id = HUD_ID;
    hudEl.innerHTML =
      `<div class="aw-com-bar">` +
        `<button type="button" class="aw-coin-pill" id="awCoinPill" title="Xu Aether hiện có · Nhấn để mở Hành Trang (I)">` +
          `<span class="aw-coin-ico">🪙</span>` +
          `<span class="aw-coin-val" id="awCoinVal">${formatCoins(lastCoinsShown)}</span>` +
          `<span class="aw-coin-delta" id="awCoinDelta"></span>` +
        `</button>` +
        `<button type="button" class="aw-bag-btn" id="awBagBtn" title="Mở Hành Trang & Bùa Hộ Mệnh (I)">` +
          `<span>🎒 Hành Trang</span>` +
          `<kbd>I</kbd>` +
          `<span class="aw-bag-badge" id="awBagBadge"></span>` +
        `</button>` +
      `</div>` +
      `<div class="aw-buff-strip" id="awBuffStrip" aria-live="polite"></div>`;
    const hudHost = document.getElementById('hud') || document.body;
    hudHost.appendChild(hudEl);

    coinValEl = hudEl.querySelector('#awCoinVal');
    coinDeltaEl = hudEl.querySelector('#awCoinDelta');
    bagBadgeEl = hudEl.querySelector('#awBagBadge');
    buffStripEl = hudEl.querySelector('#awBuffStrip');

    const openBagFromHud = (e) => {
      e.stopPropagation();
      toggleBackpack();
    };
    hudEl.querySelector('#awCoinPill')?.addEventListener('click', openBagFromHud);
    hudEl.querySelector('#awBagBtn')?.addEventListener('click', openBagFromHud);
    buffStripEl?.addEventListener('click', openBagFromHud);

    for (const evt of ['mousedown', 'mouseup', 'pointerdown', 'wheel']) {
      hudEl.addEventListener(evt, stopEvt, { passive: true });
    }

    shopOverlayEl = document.createElement('div');
    shopOverlayEl.id = SHOP_ID;
    shopOverlayEl.className = 'aw-com-overlay';
    shopOverlayEl.setAttribute('role', 'dialog');
    shopOverlayEl.setAttribute('aria-modal', 'true');
    shopOverlayEl.addEventListener('click', handleShopClick);
    for (const evt of ['mousedown', 'mouseup', 'pointerdown', 'wheel']) {
      shopOverlayEl.addEventListener(evt, stopEvt, { passive: true });
    }
    document.body.appendChild(shopOverlayEl);

    bagOverlayEl = document.createElement('div');
    bagOverlayEl.id = BAG_ID;
    bagOverlayEl.className = 'aw-com-overlay';
    bagOverlayEl.setAttribute('role', 'dialog');
    bagOverlayEl.setAttribute('aria-modal', 'true');
    bagOverlayEl.addEventListener('click', handleBagClick);
    for (const evt of ['mousedown', 'mouseup', 'pointerdown', 'wheel']) {
      bagOverlayEl.addEventListener(evt, stopEvt, { passive: true });
    }
    document.body.appendChild(bagOverlayEl);

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', onWindowKeyDown, true);
    }

    syncHud(true);
  }

  function openShop(category, brandName = '', brandData = null) {
    if (disposed) return false;
    const wasOpen = isOpen();
    const resolvedCat = (typeof category === 'string' && Object.prototype.hasOwnProperty.call(CATEGORY_META, category.trim().toLowerCase()))
      ? category.trim().toLowerCase()
      : 'general';

    currentShop = {
      category: resolvedCat,
      brandName: brandName || (brandData && brandData.name) || '',
      brandData: brandData || null,
    };

    backpackOpen = false;
    shopOpen = true;

    if (hasDom) {
      bagOverlayEl?.classList.remove('open');
      renderShop();
      shopOverlayEl?.classList.add('open');
      syncHud(true);
    }

    notifyOpenState(wasOpen);
    return true;
  }

  function closeShop() {
    if (!shopOpen) return false;
    const wasOpen = isOpen();
    shopOpen = false;
    if (hasDom) {
      shopOverlayEl?.classList.remove('open');
    }
    notifyOpenState(wasOpen);
    return true;
  }

  function toggleBackpack(force) {
    if (disposed) return false;
    const wasOpen = isOpen();
    const nextOpen = typeof force === 'boolean' ? force : !backpackOpen;

    if (nextOpen) {
      shopOpen = false;
      backpackOpen = true;
      if (hasDom) {
        shopOverlayEl?.classList.remove('open');
        renderBackpack();
        bagOverlayEl?.classList.add('open');
        syncHud(true);
      }
    } else {
      backpackOpen = false;
      if (hasDom) {
        bagOverlayEl?.classList.remove('open');
      }
    }

    notifyOpenState(wasOpen);
    return backpackOpen;
  }

  function closeAll() {
    const wasOpen = isOpen();
    shopOpen = false;
    backpackOpen = false;
    if (hasDom) {
      shopOverlayEl?.classList.remove('open');
      bagOverlayEl?.classList.remove('open');
    }
    notifyOpenState(wasOpen);
    return wasOpen;
  }

  function update(dt) {
    if (disposed) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    if (deltaTimer > 0) {
      deltaTimer -= safeDt;
      if (deltaTimer <= 0 && coinDeltaEl) {
        deltaTimer = 0;
        coinDeltaEl.classList.remove('show');
      }
    }

    if (!hasDom) return;

    hudRefreshAccum += safeDt;
    if (hudRefreshAccum >= 0.14 || safeDt === 0) {
      hudRefreshAccum = 0;
      const prevBuffSig = lastBuffSignature;
      const prevCoins = lastCoinsShown;
      syncHud(false);
      if (shopOpen && prevCoins !== lastCoinsShown) {
        renderShop();
      } else if (backpackOpen && (prevBuffSig !== lastBuffSignature || prevCoins !== lastCoinsShown)) {
        renderBackpack();
      }
    }
  }

  function dispose() {
    if (disposed) return;
    closeAll();
    disposed = true;
    if (hasDom) {
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('keydown', onWindowKeyDown, true);
      }
      styleEl?.remove();
      hudEl?.remove();
      shopOverlayEl?.remove();
      bagOverlayEl?.remove();
    }
    styleEl = null;
    hudEl = null;
    coinValEl = null;
    coinDeltaEl = null;
    bagBadgeEl = null;
    buffStripEl = null;
    shopOverlayEl = null;
    bagOverlayEl = null;
    if (audioCtx && typeof audioCtx.close === 'function') {
      try {
        audioCtx.close().catch(() => {});
      } catch {
        // Ignore audio close errors
      }
    }
    audioCtx = null;
  }

  if (hasDom) {
    mountDom();
  }

  return {
    openShop,
    closeShop,
    toggleBackpack,
    isOpen,
    closeAll,
    update,
    dispose,
  };
}
