// node scripts/test_economy_commerce.mjs (100% headless Node, no browser required)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CATEGORY_KEYS } from '../src/world/city_brands.js';
import {
  createEconomyInventory,
  SHOP_CATALOG,
  ITEMS_BY_ID,
  CHARM_SLOTS,
} from '../src/world/economy_inventory.js';
import { createCommerceUI } from '../src/world/commerce_ui.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function assertFiniteMultipliers(m, label = '') {
  const keys = ['atkMult', 'speedMult', 'critBonus', 'defMult', 'maxHpBonus', 'staminaMult'];
  for (const k of keys) {
    assert.ok(Number.isFinite(m[k]), `${label}: multiplier ${k} must be finite, got ${m[k]}`);
  }
  assert.ok(m.atkMult >= 1 && m.atkMult <= 2.5, `${label}: atkMult out of clamp (${m.atkMult})`);
  assert.ok(m.speedMult >= 1 && m.speedMult <= 1.85, `${label}: speedMult out of clamp (${m.speedMult})`);
  assert.ok(m.critBonus >= 0 && m.critBonus <= 0.75, `${label}: critBonus out of clamp (${m.critBonus})`);
  assert.ok(m.defMult >= 1 && m.defMult <= 2.2, `${label}: defMult out of clamp (${m.defMult})`);
  assert.ok(m.maxHpBonus >= 0 && m.maxHpBonus <= 500, `${label}: maxHpBonus out of clamp (${m.maxHpBonus})`);
  assert.ok(m.staminaMult >= 1 && m.staminaMult <= 2.5, `${label}: staminaMult out of clamp (${m.staminaMult})`);
}

// ============================================================================
// 1. STATIC SAFETY INVARIANTS (0 raw exponent calls across all Track 1 files)
// ============================================================================
{
  const ownedFiles = [
    'src/world/economy_inventory.js',
    'src/world/commerce_ui.js',
    'scripts/test_economy_commerce.mjs',
  ];
  const rawExpRegex = new RegExp('\\bp' + 'ow\\s*\\(', 'g');
  const mathExpRegex = new RegExp('Math\\.p' + 'ow\\s*\\(', 'g');

  for (const rel of ownedFiles) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    const rawHits = src.match(rawExpRegex) || [];
    const mathHits = src.match(mathExpRegex) || [];
    assert.equal(rawHits.length, 0, `${rel} must have 0 raw exponent calls`);
    assert.equal(mathHits.length, 0, `${rel} must have 0 Math exponent calls`);
  }
  assert.equal(CHARM_SLOTS, 3, 'CHARM_SLOTS must be 3');
}

// ============================================================================
// 2. ALL 20 CITY_BRANDS CATEGORIES (+ GENERAL FALLBACK) VALIDATION
// ============================================================================
{
  assert.equal(CATEGORY_KEYS.length, 20, 'city_brands.js must expose 20 categories');
  const expectedCategories = [...CATEGORY_KEYS, 'general'];
  const validTypes = new Set(['food', 'drink', 'potion', 'charm', 'service']);
  let totalItems = 0;

  for (const cat of expectedCategories) {
    const items = SHOP_CATALOG[cat];
    assert.ok(Array.isArray(items), `SHOP_CATALOG.${cat} must be an array`);
    assert.ok(items.length >= 2, `SHOP_CATALOG.${cat} must have >= 2 items (found ${items.length})`);
    for (const item of items) {
      totalItems += 1;
      assert.equal(typeof item.id, 'string');
      assert.ok(item.id.length > 0);
      assert.equal(ITEMS_BY_ID[item.id], item, `ITEMS_BY_ID must index ${item.id}`);
      assert.equal(item.category, cat, `Item ${item.id} category mismatch`);
      assert.ok(validTypes.has(item.type), `Invalid type ${item.type} on ${item.id}`);
      assert.ok(typeof item.name === 'string' && item.name.trim().length > 0);
      assert.ok(typeof item.icon === 'string' && item.icon.length > 0);
      assert.ok(typeof item.desc === 'string' && item.desc.length > 0);
      assert.ok(Number.isSafeInteger(item.price) && item.price > 0, `Invalid price on ${item.id}`);
      for (const [k, v] of Object.entries(item.stats)) {
        assert.ok(Number.isFinite(v) && v >= 0, `Invalid stat ${k}=${v} on ${item.id}`);
      }
    }
  }
  assert.ok(totalItems >= 42, `Expected rich catalog (>=42 items), got ${totalItems}`);

  const eco = createEconomyInventory();
  const fallback = eco.getShopCatalog('nonexistent_venue');
  assert.equal(fallback.category, 'general');
  assert.ok(fallback.items.length >= 2);
  const defaultFallback = eco.getShopCatalog();
  assert.equal(defaultFallback.category, 'general');
}

// ============================================================================
// 3. COINS, BUYING, SPENDING & INSUFFICIENT-COIN REJECTION
// ============================================================================
{
  const coinEvents = [];
  const eco = createEconomyInventory({
    onCoinsChange: (ev) => coinEvents.push(ev),
  });
  assert.equal(eco.getCoins(), 350, 'Starter purse must be 350 Aether Coins');

  // Add valid & invalid coins
  assert.equal(eco.addCoins(150, 'monster_kill'), 500);
  assert.equal(eco.addCoins(NaN, 'bad'), 500);
  assert.equal(eco.addCoins(-100, 'bad'), 500);
  assert.equal(eco.addCoins(Infinity, 'bad'), 500);
  assert.equal(eco.getCoins(), 500);

  // Spend valid & invalid coins
  assert.equal(eco.spendCoins(100), true);
  assert.equal(eco.getCoins(), 400);
  assert.equal(eco.spendCoins(9999), false);
  assert.equal(eco.spendCoins(-50), false);
  assert.equal(eco.spendCoins(NaN), false);
  assert.equal(eco.getCoins(), 400);
  assert.ok(coinEvents.length >= 2);

  // Buy valid item from bakery
  const buy1 = eco.buyFromShop('bakery', 'bakery_croissant_bo');
  assert.equal(buy1.ok, true);
  assert.equal(eco.getCoins(), 360);
  assert.equal(buy1.ownedQty, 1);

  // Reject wrong category item
  const wrongCat = eco.buyFromShop('bakery', 'ramen_hoa_long');
  assert.equal(wrongCat.ok, false);
  assert.equal(wrongCat.reason, 'item_not_in_shop');
  assert.equal(eco.getCoins(), 360);

  // Reject insufficient coins
  assert.equal(eco.spendCoins(350), true);
  assert.equal(eco.getCoins(), 10);
  const poorBuy = eco.buyFromShop('jewelry', 'charm_vong_co_kim_cuong');
  assert.equal(poorBuy.ok, false);
  assert.equal(poorBuy.reason, 'insufficient_coins');
  assert.equal(eco.getCoins(), 10);
}

// ============================================================================
// 4. TIMED FOOD BUFFS, HEALING & EXPIRATION
// ============================================================================
{
  const eco = createEconomyInventory();
  const P = { hp: 40, maxHp: 200, st: 20, maxSt: 100 };

  assert.equal(eco.buyFromShop('ramen', 'ramen_hoa_long').ok, true);
  assert.equal(eco.buyFromShop('bakery', 'bakery_croissant_bo').ok, true);
  assert.equal(eco.buyFromShop('bakery', 'bakery_croissant_bo').ok, true);

  // Consume ramen + croissant
  const useRamen = eco.useItem('ramen_hoa_long', { P });
  assert.equal(useRamen.ok, true);
  assert.equal(P.hp, 150, '55% of 200 HP = +110 HP -> 150');
  assert.equal(useRamen.effects.hpRestored, 110);

  const useCroissant = eco.useItem('bakery_croissant_bo', { P });
  assert.equal(useCroissant.ok, true);
  assert.equal(P.hp, 200, 'HP capped at maxHp 200');
  assert.equal(P.st, 100, 'Stamina capped at 100');

  assert.equal(eco.getActiveBuffs().length, 2);
  const m1 = eco.getStatMultipliers();
  assertFiniteMultipliers(m1, 'food buffs');
  assert.equal(m1.atkMult, 1.22);
  assert.equal(m1.speedMult, 1.2);
  assert.equal(m1.staminaMult, 1.2);

  // Advance 50s -> buffs still active with 40s left
  eco.update(50);
  assert.equal(eco.getActiveBuffs().length, 2);
  assert.ok(Math.abs(eco.getActiveBuffs()[0].remaining - 40) < 0.01);

  // Re-eating same food refreshes timer instead of duplicating
  assert.equal(eco.useItem('bakery_croissant_bo', { P }).ok, true);
  assert.equal(eco.getActiveBuffs().length, 2);
  const croissantBuff = eco.getActiveBuffs().find((b) => b.itemId === 'bakery_croissant_bo');
  assert.equal(croissantBuff.remaining, 90);

  // Invalid dt values must not corrupt state
  eco.update(NaN);
  eco.update(-10);
  assert.equal(eco.getActiveBuffs().length, 2);

  // Advance 45s -> ramen expires (40 - 45 <= 0), croissant still has 45s
  const step1 = eco.update(45);
  assert.equal(step1.activeCount, 1);
  assert.deepEqual(step1.expired, ['ramen_hoa_long']);
  assert.equal(eco.getStatMultipliers().atkMult, 1.0);
  assert.equal(eco.getStatMultipliers().speedMult, 1.2);

  // Advance 50s -> all buffs expired
  const step2 = eco.update(50);
  assert.equal(step2.activeCount, 0);
  const baseM = eco.getStatMultipliers();
  assertFiniteMultipliers(baseM, 'expired buffs');
  assert.equal(baseM.atkMult, 1.0);
  assert.equal(baseM.speedMult, 1.0);
  assert.equal(baseM.staminaMult, 1.0);
}

// ============================================================================
// 5. INSTANT VENUE SERVICES (HOTEL, CLINIC, KARAOKE, ARCADE, CINEMA, BANK)
// ============================================================================
{
  const eco = createEconomyInventory({ startingCoins: 1500 });
  const P = { hp: 30, maxHp: 200, st: 10, maxSt: 100 };
  let advancedHour = null;

  // Hotel VIP: full heal + advance time to 08:00
  const hotel = eco.buyFromShop('hotel', 'service_hotel_vip', {
    P,
    onAdvanceTime: (h) => { advancedHour = h; },
  });
  assert.equal(hotel.ok, true);
  assert.equal(P.hp, 200);
  assert.equal(P.st, 100);
  assert.equal(advancedHour, 8);
  assert.equal(hotel.effects.advanceTimeTo, 8);

  // Clinic: full heal + 2x HP potion added to inventory
  P.hp = 50;
  const clinic = eco.buyFromShop('clinic', 'service_clinic_bach_lien', { P });
  assert.equal(clinic.ok, true);
  assert.equal(P.hp, 200);
  assert.equal(clinic.effects.potionsAdded, 2);
  const invPot = eco.getInventory().find((e) => e.itemId === 'clinic_thuoc_bach_lien');
  assert.equal(invPot?.qty, 2);

  // Karaoke: grants 120s Hưng Phấn (+15% ATK, +12% Speed)
  const karaoke = eco.buyFromShop('karaoke', 'service_karaoke_ngan_ha', { P });
  assert.equal(karaoke.ok, true);
  assert.equal(karaoke.effects.buffApplied.duration, 120);
  assert.ok(eco.getStatMultipliers().atkMult >= 1.15);
  assert.ok(eco.getStatMultipliers().speedMult >= 1.12);

  // Bank: net positive cost (no infinite money glitch!), grants Lucky Coin Charm + dividend
  const coinsBeforeBank = eco.getCoins();
  const bank1 = eco.buyFromShop('bank', 'service_bank_quy_dau_tu');
  assert.equal(bank1.ok, true);
  assert.equal(bank1.effects.coinBonus, 60);
  assert.equal(bank1.effects.grantedItem?.id, 'charm_dong_xu_may_man');
  assert.equal(eco.getCoins(), coinsBeforeBank - 180 + 60);
  // Second bank investment grants higher cashback (+100), still net cost 80
  const coinsBeforeBank2 = eco.getCoins();
  const bank2 = eco.buyFromShop('bank', 'service_bank_quy_dau_tu');
  assert.equal(bank2.ok, true);
  assert.equal(bank2.effects.coinBonus, 100);
  assert.equal(eco.getCoins(), coinsBeforeBank2 - 180 + 100);
}

// ============================================================================
// 6. 3-SLOT RELIC CHARM EQUIP / UNEQUIP & STAT STACKING
// ============================================================================
{
  const eco = createEconomyInventory({ startingCoins: 2000 });
  assert.equal(eco.buyFromShop('jewelry', 'charm_nhan_ngoc_bao').ok, true);       // +16% ATK, +8% Crit
  assert.equal(eco.buyFromShop('tech', 'charm_loi_cyber_overclock').ok, true);    // +15% Speed, +12% Crit
  assert.equal(eco.buyFromShop('florist', 'charm_tram_hoa_anh_dao').ok, true);    // +35 MaxHP, +15% DEF
  assert.equal(eco.buyFromShop('ramen', 'ramen_hoa_long', { autoUse: true }).ok, true); // +22% ATK buff

  // Reject invalid slot / unowned / non-charm
  assert.equal(eco.equipCharm(-1, 'charm_nhan_ngoc_bao').ok, false);
  assert.equal(eco.equipCharm(3, 'charm_nhan_ngoc_bao').ok, false);
  assert.equal(eco.equipCharm(0, 'charm_ho_phu_kiem_dao').ok, false); // not owned
  assert.equal(eco.equipCharm(0, 'ramen_hoa_long').ok, false);        // not a charm
  assert.equal(eco.useItem('charm_nhan_ngoc_bao').ok, false);         // cannot consume a charm

  // Equip all 3 slots
  assert.equal(eco.equipCharm(0, 'charm_nhan_ngoc_bao').ok, true);
  assert.equal(eco.equipCharm(1, 'charm_loi_cyber_overclock').ok, true);
  assert.equal(eco.equipCharm(2, 'charm_tram_hoa_anh_dao').ok, true);

  const eq = eco.getEquippedCharms();
  assert.equal(eq.length, 3);
  assert.equal(eq[0].itemId, 'charm_nhan_ngoc_bao');
  assert.equal(eq[1].itemId, 'charm_loi_cyber_overclock');
  assert.equal(eq[2].itemId, 'charm_tram_hoa_anh_dao');

  const stacked = eco.getStatMultipliers();
  assertFiniteMultipliers(stacked, '3 charms + food buff');
  assert.equal(stacked.atkMult, 1.38);     // 1 + 0.16 (ring) + 0.22 (ramen)
  assert.equal(stacked.speedMult, 1.15);   // 1 + 0.15 (overclock)
  assert.equal(stacked.critBonus, 0.2);    // 0.08 + 0.12
  assert.equal(stacked.defMult, 1.15);     // 1 + 0.15 (pin)
  assert.equal(stacked.maxHpBonus, 35);    // 35 (pin)

  // Moving same charm to another slot must not duplicate stats
  assert.equal(eco.equipCharm(2, 'charm_nhan_ngoc_bao').ok, true);
  assert.equal(eco.getEquippedCharms()[0], null);
  assert.equal(eco.getEquippedCharms()[2].itemId, 'charm_nhan_ngoc_bao');
  assert.equal(eco.getStatMultipliers().atkMult, 1.38);

  // Unequip slot 1
  assert.equal(eco.unequipCharm(1).ok, true);
  assert.equal(eco.unequipCharm(1).ok, false, 'Unequipping empty slot returns false');
  assert.equal(eco.getStatMultipliers().speedMult, 1.0);
  assert.equal(eco.getStatMultipliers().critBonus, 0.08);
}

// ============================================================================
// 7. SNAPSHOT / RESTORE ROUND-TRIP, LEGACY UNDEFINED & CORRUPTED DATA
// ============================================================================
{
  const ecoA = createEconomyInventory({ startingCoins: 1000 });
  ecoA.buyFromShop('dojo', 'charm_ho_phu_kiem_dao', { autoEquip: true });
  ecoA.buyFromShop('izakaya', 'izakaya_sushi_ca_hoi', { autoUse: true });
  ecoA.buyFromShop('cafe', 'cafe_espresso_moc');
  ecoA.update(15);

  const rawJson = JSON.stringify(ecoA.snapshot());
  const parsed = JSON.parse(rawJson);

  const ecoB = createEconomyInventory();
  assert.equal(ecoB.validate(parsed), true);
  assert.equal(ecoB.restore(parsed), true);
  assert.deepEqual(ecoB.snapshot(), ecoA.snapshot());
  assert.deepEqual(ecoB.getStatMultipliers(), ecoA.getStatMultipliers());

  // Legacy save compatibility: undefined & null must validate and restore cleanly
  assert.equal(ecoB.validate(undefined), true);
  assert.equal(ecoB.validate(null), true);
  assert.equal(ecoB.restore(undefined), true);
  assert.equal(ecoB.getCoins(), 350);
  assert.equal(ecoB.getInventory().length, 0);
  assert.equal(ecoB.getActiveBuffs().length, 0);
  assertFiniteMultipliers(ecoB.getStatMultipliers(), 'legacy undefined');

  // Corrupted / hostile save data must sanitize with 0 NaN and 0 crashes
  const corrupted = {
    version: 99,
    coins: NaN,
    inventory: {
      nonexistent_item: 50,
      ramen_hoa_long: -5,
      bakery_croissant_bo: 9999,
      cafe_espresso_moc: 'bad',
    },
    equippedCharms: ['ramen_hoa_long', 'fake_charm', 'charm_ho_phu_kiem_dao', 'charm_nhan_ngoc_bao'],
    activeBuffs: [
      { itemId: 'ramen_hoa_long', remaining: Infinity },
      { itemId: 'bakery_croissant_bo', remaining: -20 },
      { itemId: 'ghost_food', remaining: 50 },
      { itemId: 'cafe_espresso_moc', remaining: 33.5 },
    ],
    stats: { totalEarned: NaN, totalSpent: -99 },
  };
  assert.equal(ecoB.restore(corrupted), true);
  assert.equal(ecoB.getCoins(), 350, 'NaN coins fall back to starter 350');
  const invB = ecoB.getInventory();
  const croissantEntry = invB.find((e) => e.itemId === 'bakery_croissant_bo');
  assert.equal(croissantEntry?.qty, 99, 'Stack clamped to 99');
  assert.equal(ecoB.getEquippedCharms()[0], null);
  assert.equal(ecoB.getEquippedCharms()[1], null);
  assert.equal(ecoB.getEquippedCharms()[2]?.itemId, 'charm_ho_phu_kiem_dao');
  assert.equal(ecoB.getActiveBuffs().length, 1);
  assert.equal(ecoB.getActiveBuffs()[0].itemId, 'cafe_espresso_moc');
  assertFiniteMultipliers(ecoB.getStatMultipliers(), 'corrupted restore');
  const st = ecoB.getStats();
  assert.ok(Number.isFinite(st.coins) && Number.isFinite(st.totalEarned) && Number.isFinite(st.totalSpent));
}

// ============================================================================
// 8. HEADLESS createCommerceUI SMOKE SAFETY (typeof document === 'undefined')
// ============================================================================
{
  assert.equal(typeof document, 'undefined', 'Test must run in headless Node without DOM');
  const eco = createEconomyInventory();
  const openTransitions = [];

  const ui = createCommerceUI({
    economy: eco,
    onUseEffect: () => {},
    onToast: () => {},
    onAdvanceTime: () => {},
    onOpenChange: (isOpen) => openTransitions.push(isOpen),
  });

  assert.equal(ui.isOpen(), false);
  assert.equal(ui.openShop('bakery', 'Tiệm Bánh Bơ Vàng', { accentHex: 0xffcb52 }), true);
  assert.equal(ui.isOpen(), true);
  assert.equal(ui.closeShop(), true);
  assert.equal(ui.isOpen(), false);

  assert.equal(ui.toggleBackpack(), true);
  assert.equal(ui.isOpen(), true);
  assert.equal(ui.toggleBackpack(false), false);
  assert.equal(ui.isOpen(), false);

  assert.equal(ui.openShop('unknown_category', 'Cửa Hàng Bí Ẩn'), true);
  assert.equal(ui.closeAll(), true);
  assert.equal(ui.isOpen(), false);

  ui.update(0.016);
  ui.update(NaN);
  ui.dispose();
  assert.equal(ui.openShop('cafe', 'Closed'), false, 'Disposed UI ignores openShop');
  assert.deepEqual(openTransitions, [true, false, true, false, true, false]);

  // Zero-argument resilience
  const bareUi = createCommerceUI();
  assert.equal(bareUi.isOpen(), false);
  bareUi.update(0.016);
  bareUi.dispose();
}

// ============================================================================
// 9. SIMULATED DOM RENDER & LIFECYCLE CHECK (ALL 20 CATEGORIES + BACKPACK + DISPOSE)
// ============================================================================
{
  const nodesById = new Map();
  function makeMockEl(tag) {
    const classes = new Set();
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      textContent: '',
      _html: '',
      className: '',
      dataset: {},
      style: {},
      children,
      classList: {
        add: (...cls) => cls.forEach((c) => classes.add(c)),
        remove: (...cls) => cls.forEach((c) => classes.delete(c)),
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c),
      },
      setAttribute() {},
      addEventListener(ev, fn) { listeners.set(ev, fn); },
      removeEventListener(ev) { listeners.delete(ev); },
      appendChild(child) {
        children.push(child);
        if (child.id) nodesById.set(child.id, child);
        return child;
      },
      remove() {
        if (el.id) nodesById.delete(el.id);
      },
      querySelector(sel) {
        if (sel.startsWith('#')) {
          const id = sel.slice(1);
          if (!nodesById.has(id)) {
            const stub = makeMockEl('span');
            stub.id = id;
            nodesById.set(id, stub);
          }
          return nodesById.get(id);
        }
        return null;
      },
      get innerHTML() { return el._html; },
      set innerHTML(v) { el._html = String(v); },
    };
    return el;
  }

  const mockHead = makeMockEl('head');
  const mockBody = makeMockEl('body');
  let keyListenerCount = 0;
  globalThis.document = {
    head: mockHead,
    body: mockBody,
    createElement: (tag) => makeMockEl(tag),
    getElementById: (id) => nodesById.get(id) || null,
  };
  globalThis.window = {
    addEventListener: (ev) => { if (ev === 'keydown') keyListenerCount += 1; },
    removeEventListener: (ev) => { if (ev === 'keydown') keyListenerCount -= 1; },
  };

  try {
    const eco = createEconomyInventory({ startingCoins: 900 });
    eco.buyFromShop('jewelry', 'charm_nhan_ngoc_bao', { autoEquip: true });
    eco.buyFromShop('ramen', 'ramen_hoa_long', { autoUse: true });
    eco.buyFromShop('bakery', 'bakery_croissant_bo');

    const ui = createCommerceUI({ economy: eco, onToast: () => {}, onUseEffect: () => {} });
    assert.ok(nodesById.has('aw-commerce-style'), '#aw-commerce-style must be injected');
    assert.ok(nodesById.has('awCommerceHud'), '#awCommerceHud must be mounted');
    assert.equal(keyListenerCount, 1);

    // Render all 20 city categories + general without error
    for (const cat of [...CATEGORY_KEYS, 'general']) {
      assert.equal(ui.openShop(cat, `Thương Hiệu ${cat}`, { accentHex: 0xffcb52, sub: 'Mô tả' }), true);
      const shopHtml = nodesById.get('awShopModal').innerHTML;
      assert.ok(shopHtml.includes(`Thương Hiệu ${cat}`), `Shop HTML missing brand name for ${cat}`);
      assert.ok(shopHtml.includes('aw-item-card'), `Shop HTML missing item cards for ${cat}`);
    }

    // Render backpack with equipped charm + active buff + inventory item
    assert.equal(ui.toggleBackpack(true), true);
    const bagHtml = nodesById.get('awBackpackModal').innerHTML;
    assert.ok(bagHtml.includes('Nhẫn Ngọc Bảo Tinh Tú'), 'Backpack must show equipped charm');
    assert.ok(bagHtml.includes('Bánh Sừng Bò Bơ Vàng'), 'Backpack must show inventory food');
    assert.ok(bagHtml.includes('Hỏa Long Nộ Diễm'), 'Backpack must show active food buff');

    // External coin update refreshes HUD & open modal cleanly
    eco.addCoins(250, 'bounty');
    ui.update(0.2);
    assert.ok(nodesById.get('awBackpackModal').innerHTML.includes('1,150') || nodesById.get('awCoinVal').textContent.length > 0);

    // Dispose cleans up style, HUD, modals, and window listener
    ui.dispose();
    assert.equal(nodesById.has('aw-commerce-style'), false, '#aw-commerce-style must be removed on dispose');
    assert.equal(nodesById.has('awCommerceHud'), false, '#awCommerceHud must be removed on dispose');
    assert.equal(nodesById.has('awShopModal'), false, '#awShopModal must be removed on dispose');
    assert.equal(nodesById.has('awBackpackModal'), false, '#awBackpackModal must be removed on dispose');
    assert.equal(keyListenerCount, 0, 'window keydown listener must be removed on dispose');
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
}

const totalCatalogItems = Object.keys(ITEMS_BY_ID).length;
console.log(`PASS test_economy_commerce.mjs — 20 city categories + general, ${totalCatalogItems} items, 3-slot charms, timed buffs, save/restore, headless & DOM UI 100% OK.`);
