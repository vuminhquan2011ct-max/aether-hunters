/* ===== ZONE-AWARE WORLD GLB NPC ENGINE & 30-NPC ROSTER =====
 * Self-contained ES module (`src/world/world_glb_npcs.js`) for Aether Hunters.
 *
 * Owns:
 *  - Locked 30-NPC world roster across 6 thematic region groups & 9 zones
 *    (10 featured hero GLBs + 20 split low-poly citizen GLBs, 100% English).
 *  - Strict zero-download gate before `allowLoad === true` (0 fetches on Title Screen).
 *  - Zone-gated visibility, proximity lazy-loading (< 95m), distance hide (> 75m),
 *    and 15Hz animation throttling (42m-75m), with zero per-frame GC allocations.
 *  - Auto-normalize safety net on load (static & SkinnedMesh bounds with joint-box
 *    fallback, safe scale clamp to targetHeight, X/Z centering, minY = 0 grounding).
 *  - Universal bind-space quaternion Rig Relaxer & Smooth Alive Animator supporting
 *    UE Mannequin, 3dsMax Biped (space/hyphen/sanitized), and Blender rigs
 *    (natural ~15 deg A-angle arms, ~14 deg elbow flex, breathing, torso sway,
 *    smooth head look-at < 8m, and friendly greeting wave/nod on approach or [E]).
 *  - Dynamic Cyberpunk District grounding (`cyberOffset` snapped once `cyberCity` is ready).
 *  - Soft shared contact shadow disc, anisotropy polish, pooled nameplate targets,
 *    [E] interaction dialogue cycling, stats telemetry, and full dispose().
 */

const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;

const LOAD_DIST = 95;
const LOAD_DIST_SQ = LOAD_DIST * LOAD_DIST;
const HIDE_DIST = 75;
const HIDE_DIST_SQ = HIDE_DIST * HIDE_DIST;
const FULL_ANIM_DIST = 42;
const FULL_ANIM_DIST_SQ = FULL_ANIM_DIST * FULL_ANIM_DIST;
const THROTTLE_STEP = 1 / 15;
const LOOK_DIST = 8.0;
const LOOK_DIST_SQ = LOOK_DIST * LOOK_DIST;
const GREET_DIST = 4.5;
const GREET_DIST_SQ = GREET_DIST * GREET_DIST;
const GREET_RESET_DIST_SQ = 6.5 * 6.5;
const GREET_COOLDOWN = 14.0;
const MAX_CONCURRENT_LOADS = 4;

const NATURAL_ARM_ANGLE = 15 * DEG2RAD;
const NATURAL_ELBOW_BEND = 14 * DEG2RAD;

const TEXTURE_SLOTS = Object.freeze([
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
]);

/* ===== PURE MATH HELPERS (MULTIPLICATION ONLY, ZERO GC) ===== */

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function finite(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function wrapAngle(a) {
  let r = finite(a, 0) % TAU;
  if (r > Math.PI) r -= TAU;
  if (r < -Math.PI) r += TAU;
  return r;
}

function damp(cur, tgt, rate, dt) {
  if (!Number.isFinite(cur)) return finite(tgt, 0);
  if (!Number.isFinite(tgt)) return cur;
  if (!Number.isFinite(dt) || dt <= 0) return cur;
  return cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
}

function dampAngle(cur, tgt, rate, dt) {
  const diff = wrapAngle(tgt - cur);
  if (!Number.isFinite(dt) || dt <= 0) return cur;
  return wrapAngle(cur + diff * (1 - Math.exp(-rate * dt)));
}

function smoothstep(e0, e1, x) {
  const span = e1 - e0;
  const t = Math.abs(span) < 1e-6 ? (x >= e1 ? 1 : 0) : clamp((x - e0) / span, 0, 1);
  return t * t * (3 - 2 * t);
}

/* ===== LOCKED 30-NPC WORLD ROSTER (100% ENGLISH, 0 VIETNAMESE DIACRITICS) ===== */

const RAW_ROSTER = [
  // A. Sakura Village & Shrine (zone: 'overworld', +3)
  {
    id: 'baelz_festival',
    name: 'Festival Dancer Baelz',
    title: 'Sakura Shrine Festival Keeper',
    url: './models/npcs/hakos_baelz.glb',
    zone: 'overworld',
    region: 'Sakura Village',
    featured: true,
    x: 9.2,
    z: -12.0,
    rotY: -0.75,
    targetHeight: 1.62,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Welcome to Sakura Shrine\'s lantern festival! Spin the wheel of fate under the blossoms and bring luck to your journey.',
      'The east shrine garden catches every drifting petal at dusk. Stay a moment and let the shrine bells steady your spirit.',
      'If you spot Shrine Maiden Ayaka across the terrace, tell her my next festival dance starts before moonrise!',
    ],
  },
  {
    id: 'pack_kenji',
    name: 'Orchard Keeper Kenji',
    title: 'Sakura Orchard Caretaker',
    url: './models/npcs/pack/npc_01.glb',
    zone: 'overworld',
    region: 'Sakura Village',
    featured: false,
    x: 15.5,
    z: 13.5,
    rotY: -2.2,
    targetHeight: 1.78,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'These southeast orchard trees have bloomed over Sakura Village for three generations. Good soil and calm winds keep them bright.',
      'Mind the blossom trail when you sprint past—fresh petals make the stone cobbles slicker than morning dew.',
      'Tea Master Mei always takes our sweetest spring buds for her teahouse infusions down the lane.',
    ],
  },
  {
    id: 'pack_yumi',
    name: 'Lantern Weaver Yumi',
    title: 'Village Lantern Artisan',
    url: './models/npcs/pack/npc_02.glb',
    zone: 'overworld',
    region: 'Sakura Village',
    featured: false,
    x: -16.5,
    z: 11.5,
    rotY: 0.9,
    targetHeight: 1.74,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Every paper lantern in this southwest courtyard is hand-brushed with warm wax so the breeze from the lake never dims the flame.',
      'Come back after sunset and watch the amber light reflect off the village well—it is the prettiest corner of Sakura Vale.',
      'I am weaving a fresh crimson pair for the shrine approach before the next wave of travelers arrives.',
    ],
  },

  // B. Starlight Port (zone: 'overworld', +5)
  {
    id: 'rowan_craftsman',
    name: 'Master Forger Rowan',
    title: 'Harbor Master Blacksmith',
    url: './models/npcs/noble_craftsman.glb',
    zone: 'overworld',
    region: 'Starlight Port',
    featured: true,
    x: 25.2,
    z: 292.0,
    rotY: 1.57,
    targetHeight: 1.84,
    keepFacing: true,
    idleStyle: 'forge',
    lines: [
      'Salt air rusts weak blades! Bring me starlight ingots and I will temper your steel on this harbor anvil.',
      'Hear that ring off the West Smithy iron? Three folds in the coal bed and a cold brine quench make an edge that never chips.',
      'Captains sail across the Azure Lagoon just to have their anchors and cutlasses reforged on my hearth.',
    ],
  },
  {
    id: 'dolly_innkeeper',
    name: 'Innkeeper Dolly',
    title: 'Starlight Tavern Hostess',
    url: './models/npcs/afk_journey_dolly.glb',
    zone: 'overworld',
    region: 'Starlight Port',
    featured: true,
    x: 71.5,
    z: 272.5,
    rotY: -2.35,
    targetHeight: 1.66,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Step inside the Starlight Inn, traveler! Fresh roasted fish, sea-captain gossip, and lucky draws await.',
      'Our fountain plaza stays lively from dawn till midnight—every merchant from the causeway stops here for warm spiced cider.',
      'If you are heading west toward Aether Metropolis, rest your boots here first; the lagoon breeze can chill you to the bone.',
    ],
  },
  {
    id: 'pack_cole',
    name: 'Harbor Quartermaster Cole',
    title: 'Dockside Cargo Master',
    url: './models/npcs/pack/npc_03.glb',
    zone: 'overworld',
    region: 'Starlight Port',
    featured: false,
    x: 47.2,
    z: 317.0,
    rotY: 0.1,
    targetHeight: 1.78,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Manifests checked, ropes coiled, and the south quay crane is running smooth. Starlight Port never misses a tide.',
      'Watch your footing near the timber hoist—three crates of skyline glass just came off the morning schooner.',
      'Guildmaster Aurel expects every shipment tallied before the harbor lanterns light up.',
    ],
  },
  {
    id: 'pack_mira',
    name: 'Spice Trader Mira',
    title: 'Starlight Market Merchant',
    url: './models/npcs/pack/npc_04.glb',
    zone: 'overworld',
    region: 'Starlight Port',
    featured: false,
    x: 67.2,
    z: 284.0,
    rotY: -1.57,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Golden saffron, coastal pepper, and dried starfruit—fresh off the east market stalls of Starlight Port!',
      'Innkeeper Dolly buys half my cinnamon stock every week for the harbor tavern kitchen.',
      'Follow the aroma along this promenade whenever you need supplies for a long expedition.',
    ],
  },
  {
    id: 'pack_finn',
    name: 'Pier Navigator Finn',
    title: 'Starlight Pier Lookout',
    url: './models/npcs/pack/npc_05.glb',
    zone: 'overworld',
    region: 'Starlight Port',
    featured: false,
    x: 53.4,
    z: 348.2,
    rotY: -0.4,
    targetHeight: 1.76,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Clear water off the pier head today! Both moored sailboats are rigged and ready if you feel like charting the Azure Lagoon.',
      'From the end of this timber pier you can watch the tides shift all the way to the coral shoals.',
      'Keep an eye on the horizon past the breakers—some nights the Sea King stirs deep beneath the bay.',
    ],
  },

  // C. Aether Metropolis (zone: 'overworld', +7)
  {
    id: 'ashley_inspector',
    name: 'Inspector Ashley',
    title: 'Silver Palace Relic Appraiser',
    url: './models/npcs/ashley_silver_palace.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: true,
    x: -1098.0,
    z: 242.0,
    rotY: 0.0,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Welcome to Aether Metropolis\'s Hero Plaza. If you have uncovered Silver Palace relics or luxury commissions, report them to me.',
      'North Boulevard leads straight past the Grand Hotel and the fine jewelry galleries—every artifact here is verified by seal.',
      'Stay sharp in the outer districts; counterfeit shards have been turning up near the neon sector lately.',
    ],
  },
  {
    id: 'rumi_idol',
    name: 'Starlight Idol Rumi',
    title: 'Pop Demon Hunter & Headliner',
    url: './models/npcs/rumi_idol.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: true,
    x: -1144.0,
    z: 290.0,
    rotY: 1.57,
    targetHeight: 1.70,
    keepFacing: false,
    idleStyle: 'idol',
    lines: [
      'Mic check! Even demons cannot resist an encore—catch my set on Music Avenue once you clear the Neon Circuit!',
      'The acoustics beside the Central Spire are unreal. Every beat bounces off the glass towers and lights up Hero Plaza!',
      'Keep your rhythm tight in battle, hunter—a clean dodge combo is basically choreography with blades.',
    ],
  },
  {
    id: 'alf_engineer',
    name: 'Chief Engineer Alf',
    title: 'Neon Circuit Pit Chief',
    url: './models/npcs/alf_silver_palace.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: true,
    x: -1078.0,
    z: 348.0,
    rotY: -0.65,
    targetHeight: 1.82,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Tuned the Aether-boost thrusters myself! Take the AMG GT3 through the Neon Circuit and watch those split times drop.',
      'The start beacon is right behind me on South Hero Plaza—hit your apexes cleanly and save nitro for the long straight.',
      'Nothing sings sweeter than a twin-turbo manifold echoing down Grand Boulevard at two hundred kilometers an hour.',
    ],
  },
  {
    id: 'pack_celine',
    name: 'Boutique Stylist Celine',
    title: 'Fashion Blvd Consultant',
    url: './models/npcs/pack/npc_06.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: false,
    x: -1073.0,
    z: 180.0,
    rotY: -1.57,
    targetHeight: 1.70,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'North Grand Boulevard sets the silhouette for the whole city—tailored silver trim is everywhere this season.',
      'Our window displays light up best right after dusk when the glass facade mirrors the hero spire.',
      'Even a seasoned hunter deserves crisp boots after trekking through shadow woods and desert ruins.',
    ],
  },
  {
    id: 'pack_leo',
    name: 'Cafe Barista Leo',
    title: 'Music Ave Roaster',
    url: './models/npcs/pack/npc_07.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: false,
    x: -1208.0,
    z: 265.0,
    rotY: 0.0,
    targetHeight: 1.74,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Fresh single-origin espresso on Music Avenue! Half the street musicians stop by my counter before soundcheck.',
      'Rumi always orders an iced honey latte right before she takes the west plaza stage.',
      'Follow the boulevard west and you will reach Central Park if you want a quiet bench under the skyline.',
    ],
  },
  {
    id: 'pack_hanae',
    name: 'Park Photographer Hanae',
    title: 'Central Park Chronicler',
    url: './models/npcs/pack/npc_08.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: false,
    x: -1386.0,
    z: 560.0,
    rotY: 0.3,
    targetHeight: 1.70,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Hold that angle—the way Central Park frames the glass skyline at golden hour is pure postcard magic!',
      'Press Photo Mode whenever you pass this promenade; the trees and reflection lanes line up from every corner.',
      'I have filled three albums documenting how the clouds drift across Aether Metropolis from morning to starlight.',
    ],
  },
  {
    id: 'pack_vance',
    name: 'Causeway Warden Vance',
    title: 'East Gate Sentinel',
    url: './models/npcs/pack/npc_09.glb',
    zone: 'overworld',
    region: 'Aether Metropolis',
    featured: false,
    x: -118.0,
    z: 272.0,
    rotY: -0.6,
    targetHeight: 1.80,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'East Gate stands clear! Follow Starlight Causeway straight west to Hero Plaza, or head east back toward Starlight Port.',
      'Every convoy and street racer crosses this bridge deck, so I keep the barrier beacons calibrated round the clock.',
      'When lagoon fog rolls over the arches, the causeway lamps guide travelers home from half a kilometer out.',
    ],
  },

  // D. Cyberpunk District (zone: 'overworld', cyberOffset snapped when cyberCity ready, +3)
  {
    id: 'nova_netrunner',
    name: 'Netrunner Nova',
    title: 'Neon Sector Holo-Broker',
    url: './models/npcs/scifi_girl.glb',
    zone: 'overworld',
    region: 'Cyberpunk District',
    featured: true,
    x: -1554.5,
    z: -166.0,
    cyberOffset: Object.freeze([3.5, 4.0]),
    rotY: -0.5,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Signal locked, runner. You are in the Neon Sector—keep your optics sharp and follow the cyan alleys to the skyline plaza.',
      'Every holo-sign above this street carries encrypted relay traffic if you know which frequency to tune.',
      'Stay off the high-voltage conduits unless your dash timing is clean; this block was built for speed.',
    ],
  },
  {
    id: 'pack_jax',
    name: 'Synth Mechanic Jax',
    title: 'Cyber Garage Tuner',
    url: './models/npcs/pack/npc_10.glb',
    zone: 'overworld',
    region: 'Cyberpunk District',
    featured: false,
    x: -1564.0,
    z: -162.5,
    cyberOffset: Object.freeze([-6.0, 7.5]),
    rotY: 0.8,
    targetHeight: 1.78,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Need your synth-drive recalibrated? My garage runs custom cooling coils that keep street cruisers humming through midnight.',
      'Chief Engineer Alf trades telemetry notes with us whenever he preps a new Neon Circuit tune.',
      'The neon glare down here hides oil slicks, so keep your boots steady around the corner ramps.',
    ],
  },
  {
    id: 'pack_kora',
    name: 'Nightmarket Fixer Kora',
    title: 'Neon Alley Information Broker',
    url: './models/npcs/pack/npc_11.glb',
    zone: 'overworld',
    region: 'Cyberpunk District',
    featured: false,
    x: -1549.5,
    z: -176.5,
    cyberOffset: Object.freeze([8.5, -6.5]),
    rotY: -2.1,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Every rumor in the Neon Alley passes through my datapad before sunrise—rare shards, secret shortcuts, you name it.',
      'If Netrunner Nova sent you over, tell her the skyline relay packet is clean and ready for handoff.',
      'Watch the holographic awnings above the alley; the best nightmarket deals only open when the rain hits the asphalt.',
    ],
  },

  // E. Training Arena & Portal Hub (+4)
  {
    id: 'varka_commander',
    name: 'Grand Master Varka',
    title: 'Colosseum Commander',
    url: './models/npcs/varka_knight.glb',
    zone: 'overworld',
    region: 'Training Portal Hub',
    featured: true,
    x: 42.8,
    z: -44.2,
    rotY: -0.75,
    targetHeight: 1.88,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Step through the Celestial Colosseum gate! Endless tiers of bosses await inside—prove your steel and break your DPS record.',
      'Every prestige cycle sharpens your parries and tests your burst rotation against fiercer challengers.',
      'Whether you spar in Immortal practice mode or climb for glory, never let your blade grow dull.',
    ],
  },
  {
    id: 'bentham_broker',
    name: 'Broker Bentham',
    title: 'Shadow Gauntlet Syndicate Handler',
    url: './models/npcs/bentham_silver_palace.glb',
    zone: 'overworld',
    region: 'Portal Hub',
    featured: true,
    x: -46.5,
    z: 45.5,
    rotY: 0.72,
    targetHeight: 1.84,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'High-threat contracts pay in gold and prestige. Open the Bounty Board, hunt the realm bosses, and collect your share.',
      'The Shadow Gauntlet portal beside me is strictly for hunters who can survive relentless waves without blinking.',
      'Keep your contract ledger tidy—the Syndicate remembers every hunter who delivers clean clears.',
    ],
  },
  {
    id: 'pack_galen',
    name: 'Arena Steward Galen',
    title: 'Colosseum Combat Recorder',
    url: './models/npcs/pack/npc_12.glb',
    zone: 'training',
    region: 'Celestial Colosseum',
    featured: false,
    x: 7614.0,
    z: -2376.0,
    y: 120.0,
    rotY: -2.4,
    targetHeight: 1.78,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Welcome to the Celestial Colosseum rim! Every strike, parry, and five-second DPS peak is logged on our marble slate.',
      'Use the perimeter challenge gates if you want to lock a specific boss tier for focused practice.',
      'Step onto the return sigil to the south whenever you are ready to head back to Sakura Vale.',
    ],
  },
  {
    id: 'pack_iris',
    name: 'Portal Scholar Iris',
    title: 'Shadow Woods Gate Researcher',
    url: './models/npcs/pack/npc_13.glb',
    zone: 'overworld',
    region: 'Shadow Woods',
    featured: false,
    x: -48.0,
    z: -280.0,
    rotY: 0.5,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'The twilight ley-lines around this Shadow Woods gate resonate directly with Darkblade Kurogane\'s sanctum.',
      'Watch the violet distortion rings before stepping through—his iai slashes punish hasty openings.',
      'My field measurements show the rift stabilizes fastest just after you clear the surrounding grove.',
    ],
  },

  // F. Outer Explorable Realms (+8, evenly covering all 7 dry realms)
  {
    id: 'elowen_elf',
    name: 'Sylvan Ranger Elowen',
    title: 'Primeval Forest Guardian',
    url: './models/npcs/odin_elf.glb',
    zone: 'forest',
    region: 'Primeval Forest',
    featured: true,
    x: -3997.5,
    z: -7176.5,
    rotY: 2.9,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Tread softly beneath the silver waterfalls. Follow the mossy stair east to the Mountain Pagoda if you seek ancient wisdom.',
      'The central bridge spans clear emerald waters fed by the upper canopy springs—listen closely and you will hear the woodland chorus.',
      'Respect the grove and the Primeval Forest will shelter your footsteps all the way to the stone shrine.',
    ],
  },
  {
    id: 'pack_taro',
    name: 'Shrine Hermit Taro',
    title: 'Woodland Shrine Keeper',
    url: './models/npcs/pack/npc_14.glb',
    zone: 'forest',
    region: 'Primeval Forest',
    featured: false,
    x: -3976.0,
    z: -7236.0,
    rotY: -2.2,
    targetHeight: 1.76,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Few travelers make it past the plunge pool to this Woodland Stone Shrine. Rest beside the moss-covered lanterns.',
      'Mist from the waterfalls keeps these ferns glistening through every hour of the day.',
      'Ranger Elowen watches the arrival trail while I tend the incense brazier here by the sanctuary steps.',
    ],
  },
  {
    id: 'pack_clara',
    name: 'Meadow Botanist Clara',
    title: 'Emerald Meadow Herbalist',
    url: './models/npcs/pack/npc_15.glb',
    zone: 'meadow',
    region: 'Emerald Meadow',
    featured: false,
    x: -10392.0,
    z: -7170.0,
    rotY: 2.7,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Look out across the Endless Emerald Meadow—every hillside blooms with sun-clover facing the Great Sacred Oak.',
      'I press rare blossom samples from this knoll for Alchemist Sora\'s restorative tinctures back in Sakura Village.',
      'Let the rolling wind carry your glider across the ridges; there is not a sharper horizon in any realm.',
    ],
  },
  {
    id: 'pack_soren',
    name: 'Frost Scout Soren',
    title: 'Frostveil Expedition Guide',
    url: './models/npcs/pack/npc_16.glb',
    zone: 'snow',
    region: 'Frostveil Snow Kingdom',
    featured: false,
    x: -3992.0,
    z: -3974.0,
    rotY: 2.7,
    targetHeight: 1.78,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Keep your cloak fastened on the Frostveil promenade! The frozen lake and glacial ice arch shine brightest in crisp air.',
      'Our expedition markers trace safe ice shelves all the way toward the northern snow village.',
      'When aurora ribbons sweep overhead, even the coldest ridge in Frostveil feels alive with starlight.',
    ],
  },
  {
    id: 'pack_tariq',
    name: 'Relic Archaeologist Tariq',
    title: 'Pharaoh\'s Tomb Historian',
    url: './models/npcs/pack/npc_17.glb',
    zone: 'egypt',
    region: 'Pharaoh\'s Desert',
    featured: false,
    x: -7191.0,
    z: -3968.0,
    rotY: 2.8,
    targetHeight: 1.78,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Walk the Giza avenue straight ahead and behold the Great Pyramid and the Sphinx—carved to outlast empires.',
      'Each sandstone obelisk aligns with the solstice sun; brush away the dune drift and you can still read the royal cartouches.',
      'Carry plenty of water if you climb the outer terraces—desert heat rises fast off the limestone steps.',
    ],
  },
  {
    id: 'pack_minh',
    name: 'Harvest Elder Minh',
    title: 'Golden Terraces Steward',
    url: './models/npcs/pack/npc_18.glb',
    zone: 'rice',
    region: 'Golden Rice Terraces',
    featured: false,
    x: -7192.0,
    z: -7170.0,
    rotY: 2.7,
    targetHeight: 1.74,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Listen to the bamboo waterwheel turning along the slope—our Golden Rice Terraces are ripe for the autumn harvest.',
      'Every stepped paddy mirrors the sky like a staircase of amber glass from the ridge down to the valley stream.',
      'Follow the footpath carefully between the irrigation channels and enjoy the fragrance of warm grain in the breeze.',
    ],
  },
  {
    id: 'pack_lyria',
    name: 'Sky Cartographer Lyria',
    title: 'Aetheria Star-Compass Keeper',
    url: './models/npcs/pack/npc_19.glb',
    zone: 'celestia',
    region: 'Aetheria Sky Isles',
    featured: false,
    x: -3990.0,
    z: -10382.0,
    rotY: 2.6,
    targetHeight: 1.72,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Welcome to Aetheria\'s ivory marble Star-Compass Plaza! Every floating island drifts on charted celestial currents.',
      'Sight along the brass astrolabe arcs before taking flight—updrafts between the outer spires can carry you miles.',
      'From this altitude you can trace the constellations reflected right across the cloud sea below.',
    ],
  },
  {
    id: 'pack_garrick',
    name: 'Port Bosun Garrick',
    title: 'Windchime Harbor Quartermaster',
    url: './models/npcs/pack/npc_20.glb',
    zone: 'pirate',
    region: 'Pirate Sea',
    featured: false,
    x: -7182.0,
    z: -10474.0,
    rotY: -2.5,
    targetHeight: 1.80,
    keepFacing: false,
    idleStyle: 'calm',
    lines: [
      'Ahoy, hunter! Windchime Port keeps the return gate clear and the rum barrels lashed tight against squalls.',
      'The pirate flagship anchored off the cove carries enough cannon brass to light up the whole archipelago.',
      'Check your rigging before swimming out past the breakwater—these southern currents pull lively!',
    ],
  },
];

export const WORLD_GLB_NPC_ROSTER = Object.freeze(
  RAW_ROSTER.map((item) =>
    Object.freeze({
      ...item,
      lines: Object.freeze(item.lines.slice()),
    })
  )
);

/* ===== UNIVERSAL RIG BONE MATCHER (UE, 3DSMAX BIPED, BLENDER) ===== */

function normalizeBoneName(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function boneDepth(bone) {
  let d = 0;
  let cur = bone ? bone.parent : null;
  while (cur) {
    d++;
    cur = cur.parent;
  }
  return d;
}

function isDescendantOf(node, ancestor) {
  if (!node || !ancestor) return false;
  let cur = node.parent;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

const RE_PELVIS = /^(?:bip0*1_)?(?:pelvis|hips)(?:_\d+)*$/;
const RE_SPINE_ANY = /^(?:bip0*1_)?(?:spine(?:_?0?[123])?|chest)(?:_\d+)*$/;
const RE_NECK = /^(?:bip0*1_)?(?:neck|neack)(?:_0?1)?(?:_\d+)*$/;
const RE_HEAD = /^(?:bip0*1_)?head(?:_\d+)*$/;

const RE_CLAVICLE_L = /^(?:bip0*1_l_(?:clavicle|shoulder)|(?:l|left)_(?:clavicle|shoulder)|(?:clavicle|shoulder)_(?:l|left))(?:_\d+)*$/;
const RE_CLAVICLE_R = /^(?:bip0*1_r_(?:clavicle|shoulder)|(?:r|right)_(?:clavicle|shoulder)|(?:clavicle|shoulder)_(?:r|right))(?:_\d+)*$/;

const RE_UPPERARM_L = /^(?:bip0*1_l_upper_?arm|(?:l|left)_upper_?arm|upper_?arm_(?:l|left)|arm_(?:l|left))(?:_\d+)*$/;
const RE_UPPERARM_R = /^(?:bip0*1_r_upper_?arm|(?:r|right)_upper_?arm|upper_?arm_(?:r|right)|arm_(?:r|right))(?:_\d+)*$/;

const RE_LOWERARM_L = /^(?:bip0*1_l_(?:fore_?arm|lower_?arm)|(?:l|left)_(?:fore_?arm|lower_?arm|elbow)|(?:fore_?arm|lower_?arm|elbow)_(?:l|left))(?:_\d+)*$/;
const RE_LOWERARM_R = /^(?:bip0*1_r_(?:fore_?arm|lower_?arm)|(?:r|right)_(?:fore_?arm|lower_?arm|elbow)|(?:fore_?arm|lower_?arm|elbow)_(?:r|right))(?:_\d+)*$/;
const RE_LOWERARM_L_ALT = /^arm_(?:l|left)\.?002(?:_\d+)*$/;
const RE_LOWERARM_R_ALT = /^arm_(?:r|right)\.?002(?:_\d+)*$/;

const RE_HAND_L = /^(?:bip0*1_l_(?:hand|wrist)|(?:l|left)_(?:hand|wrist)|(?:hand|wrist)_(?:l|left))(?:_\d+)*$/;
const RE_HAND_R = /^(?:bip0*1_r_(?:hand|wrist)|(?:r|right)_(?:hand|wrist)|(?:hand|wrist)_(?:r|right))(?:_\d+)*$/;
const RE_HAND_L_ALT = /^arm_(?:l|left)\.?003(?:_\d+)*$/;
const RE_HAND_R_ALT = /^arm_(?:r|right)\.?003(?:_\d+)*$/;

function pickBestBone(candidates, preferredAncestor) {
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  if (preferredAncestor) {
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].parent === preferredAncestor) return candidates[i];
    }
    for (let i = 0; i < candidates.length; i++) {
      if (isDescendantOf(candidates[i], preferredAncestor)) return candidates[i];
    }
  }
  candidates.sort((a, b) => boneDepth(a) - boneDepth(b));
  return candidates[0];
}

function matchRigBones(bones) {
  const pelvisC = [];
  const spineC = [];
  const neckC = [];
  const headC = [];
  const clavLC = [];
  const clavRC = [];
  const upLC = [];
  const upRC = [];
  const loLC = [];
  const loRC = [];
  const loLAltC = [];
  const loRAltC = [];
  const handLC = [];
  const handRC = [];
  const handLAltC = [];
  const handRAltC = [];

  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    if (!b || !b.name) continue;
    const n = normalizeBoneName(b.name);
    if (!n) continue;
    if (RE_PELVIS.test(n)) pelvisC.push(b);
    else if (RE_SPINE_ANY.test(n)) spineC.push(b);
    else if (RE_NECK.test(n)) neckC.push(b);
    else if (RE_HEAD.test(n)) headC.push(b);
    else if (RE_CLAVICLE_L.test(n)) clavLC.push(b);
    else if (RE_CLAVICLE_R.test(n)) clavRC.push(b);
    else if (RE_UPPERARM_L.test(n)) upLC.push(b);
    else if (RE_UPPERARM_R.test(n)) upRC.push(b);
    else if (RE_LOWERARM_L.test(n)) loLC.push(b);
    else if (RE_LOWERARM_R.test(n)) loRC.push(b);
    else if (RE_LOWERARM_L_ALT.test(n)) loLAltC.push(b);
    else if (RE_LOWERARM_R_ALT.test(n)) loRAltC.push(b);
    else if (RE_HAND_L.test(n)) handLC.push(b);
    else if (RE_HAND_R.test(n)) handRC.push(b);
    else if (RE_HAND_L_ALT.test(n)) handLAltC.push(b);
    else if (RE_HAND_R_ALT.test(n)) handRAltC.push(b);
  }

  const pelvis = pickBestBone(pelvisC, null);
  const head = pickBestBone(headC, pelvis);
  const neck = pickBestBone(neckC, pelvis);

  // Order spine chain by depth from pelvis upward (handles UE spine_01..03, Biped Spine..Spine2, Blender Spine/Chest)
  const filteredSpines = pelvis
    ? spineC.filter((b) => isDescendantOf(b, pelvis))
    : spineC.slice();
  const spinePool = filteredSpines.length > 0 ? filteredSpines : spineC.slice();
  spinePool.sort((a, b) => boneDepth(a) - boneDepth(b));
  const spines = spinePool.slice(0, 3);

  const torsoTop = spines.length > 0 ? spines[spines.length - 1] : pelvis;
  const clavicleL = pickBestBone(clavLC, torsoTop);
  const clavicleR = pickBestBone(clavRC, torsoTop);
  const upperArmL = pickBestBone(upLC, clavicleL || torsoTop);
  const upperArmR = pickBestBone(upRC, clavicleR || torsoTop);
  const lowerArmL = pickBestBone(loLC.length > 0 ? loLC : loLAltC, upperArmL);
  const lowerArmR = pickBestBone(loRC.length > 0 ? loRC : loRAltC, upperArmR);
  const handL = pickBestBone(handLC.length > 0 ? handLC : handLAltC, lowerArmL);
  const handR = pickBestBone(handRC.length > 0 ? handRC : handRAltC, lowerArmR);

  return {
    pelvis,
    spines,
    neck,
    head,
    clavicleL,
    clavicleR,
    upperArmL,
    upperArmR,
    lowerArmL,
    lowerArmR,
    handL,
    handR,
  };
}

/* ===== SHARED SOFT CONTACT SHADOW DISC FACTORY (HEADLESS-SAFE) ===== */

function createContactShadowAssets(THREE) {
  let tex = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const g = canvas.getContext && canvas.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 3, 32, 32, 30);
      grad.addColorStop(0.0, 'rgba(10, 12, 22, 0.72)');
      grad.addColorStop(0.48, 'rgba(10, 12, 22, 0.36)');
      grad.addColorStop(0.82, 'rgba(10, 12, 22, 0.10)');
      grad.addColorStop(1.0, 'rgba(10, 12, 22, 0.0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
    }
  }
  if (!tex) {
    const size = 16;
    const data = new Uint8Array(size * size * 4);
    const half = (size - 1) * 0.5;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x - half) / half;
        const ny = (y - half) / half;
        const r = Math.min(1, Math.hypot(nx, ny));
        const a = Math.max(0, 1 - r * r);
        const idx = (y * size + x) * 4;
        data[idx] = 12;
        data[idx + 1] = 14;
        data[idx + 2] = 24;
        data[idx + 3] = Math.round(a * a * 185);
      }
    }
    tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.needsUpdate = true;
  }

  const geo = new THREE.CircleGeometry(0.48, 20);
  geo.rotateX(-Math.PI * 0.5);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  return { geo, mat, tex };
}

/* ===== MAIN WORLD GLB NPC ENGINE FACTORY ===== */

export function createWorldGlbNpcs(ctx = {}) {
  const {
    THREE,
    scene,
    GLTFLoader,
    renderer,
    groundY,
    getFloorY,
    cyberCity,
    realmPortals,
    trainingArena,
    hudShowToast,
  } = ctx;

  if (!THREE) {
    throw new Error('createWorldGlbNpcs requires ctx.THREE');
  }

  const group = new THREE.Group();
  group.name = 'world_glb_npcs';
  group.visible = false;
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  const maxAniso = Math.min(
    8,
    Math.max(1, finite(renderer?.capabilities?.getMaxAnisotropy?.(), 4))
  );

  const shadowAssets = createContactShadowAssets(THREE);

  // Reusable zero-GC scratch math objects
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _v3 = new THREE.Vector3();
  const _v4 = new THREE.Vector3();
  const _q1 = new THREE.Quaternion();
  const _q2 = new THREE.Quaternion();
  const _q3 = new THREE.Quaternion();
  const _q4 = new THREE.Quaternion();
  const _tmpCyberPos = new THREE.Vector3();

  // Reusable pooled return containers (zero per-frame allocations)
  const _nearestResult = { npc: null, dist: 0, prompt: '' };
  const _nameplateSlots = WORLD_GLB_NPC_ROSTER.map(() => ({
    npc: null,
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    dist: 0,
  }));
  const _nameplateOut = [];
  const _loadCandidates = [];

  let disposed = false;
  let gltfLoaderInstance = null;
  let activeLoadCount = 0;
  let lastActiveZone = 'overworld';
  let lastInSubZone = false;

  // Observe cyberCity.ready Promise non-invasively (NEVER touch cyberCity.spawn until loaded!)
  let cyberPromiseResolved = false;
  let cyberResolvedSpawn = null;
  if (cyberCity && cyberCity.ready && typeof cyberCity.ready.then === 'function') {
    cyberCity.ready.then(
      (summary) => {
        if (disposed) return;
        cyberPromiseResolved = true;
        if (summary && summary.spawn && Number.isFinite(summary.spawn.x) && Number.isFinite(summary.spawn.z)) {
          cyberResolvedSpawn = summary.spawn;
        }
      },
      () => {
        // Ignore rejection; fallback remains safely gated until ready
      }
    );
  }

  function isCyberReady() {
    if (!cyberCity) return false;
    if (typeof cyberCity.isLoaded === 'function') {
      if (cyberCity.isLoaded()) return true;
      return cyberPromiseResolved;
    }
    if (cyberCity.ready === true) return true;
    if (cyberCity.ready && typeof cyberCity.ready.then === 'function') {
      return cyberPromiseResolved;
    }
    return false;
  }

  function resolveFloorY(x, z, zone, fallbackY) {
    if (typeof getFloorY === 'function') {
      const fy = getFloorY(x, z, zone);
      if (typeof fy === 'number' && Number.isFinite(fy)) return fy;
    }
    if (zone === 'training') {
      const ty = trainingArena?.floorAt?.(x, z);
      if (typeof ty === 'number' && Number.isFinite(ty)) return ty;
      if (typeof fallbackY === 'number' && Number.isFinite(fallbackY)) return fallbackY;
      return 120.0;
    }
    if (zone !== 'overworld') {
      const ry = realmPortals?.floorAt?.(x, z);
      if (typeof ry === 'number' && Number.isFinite(ry)) return ry;
    }
    if (typeof fallbackY === 'number' && Number.isFinite(fallbackY)) return fallbackY;
    if (typeof groundY === 'function') {
      const gy = groundY(x, z);
      if (typeof gy === 'number' && Number.isFinite(gy)) return gy;
    }
    return 0;
  }

  function snapCyberEntry(entry) {
    if (!entry.cyberOffset) return true;
    if (!cyberCity) {
      if (!entry.cyberSnapped) {
        entry.x = entry.baseX;
        entry.z = entry.baseZ;
        entry.y = resolveFloorY(entry.x, entry.z, entry.zone, entry.def.y);
        entry.root.position.set(entry.x, entry.y, entry.z);
        entry.cyberSnapped = true;
        entry.grounded = true;
      }
      return true;
    }
    if (!isCyberReady()) return false;
    if (entry.cyberSnapped) return true;

    const sp = cyberResolvedSpawn || cyberCity.spawn;
    const ox = entry.cyberOffset[0];
    const oz = entry.cyberOffset[1];
    const sx = sp && Number.isFinite(sp.x) ? sp.x + ox : entry.baseX;
    const sz = sp && Number.isFinite(sp.z) ? sp.z + oz : entry.baseZ;
    _tmpCyberPos.set(sx, 0, sz);
    if (typeof cyberCity.collide === 'function') {
      cyberCity.collide(_tmpCyberPos, 0.55);
    }
    const cx = finite(_tmpCyberPos.x, sx);
    const cz = finite(_tmpCyberPos.z, sz);
    let cy = typeof cyberCity.floorAt === 'function' ? cyberCity.floorAt(cx, cz) : null;
    if (typeof cy !== 'number' || !Number.isFinite(cy)) {
      cy = resolveFloorY(cx, cz, entry.zone, entry.def.y);
    }
    entry.x = cx;
    entry.z = cz;
    entry.y = finite(cy, 0);
    entry.root.position.set(entry.x, entry.y, entry.z);
    entry.cyberSnapped = true;
    entry.grounded = true;
    return true;
  }

  function groundEntry(entry) {
    if (entry.cyberOffset) {
      return snapCyberEntry(entry);
    }
    const fy = resolveFloorY(entry.x, entry.z, entry.zone, entry.def.y);
    entry.y = finite(fy, 0);
    entry.root.position.set(entry.x, entry.y, entry.z);
    entry.grounded = true;
    return true;
  }

  function disposeObjectTree(rootObj) {
    if (!rootObj) return;
    const seenGeo = new Set();
    const seenMat = new Set();
    const seenTex = new Set();
    rootObj.traverse((o) => {
      if (o.geometry && !seenGeo.has(o.geometry)) {
        seenGeo.add(o.geometry);
        if (typeof o.geometry.dispose === 'function') o.geometry.dispose();
      }
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || seenMat.has(m)) continue;
        seenMat.add(m);
        for (let k = 0; k < TEXTURE_SLOTS.length; k++) {
          const tex = m[TEXTURE_SLOTS[k]];
          if (tex && tex.isTexture && !seenTex.has(tex)) {
            seenTex.add(tex);
            if (typeof tex.dispose === 'function') tex.dispose();
          }
        }
        if (typeof m.dispose === 'function') m.dispose();
      }
    });
  }

  function createBoneRecord(bone, charLeft, charUp, charFwd) {
    if (!bone || !bone.parent) return null;
    bone.parent.getWorldQuaternion(_q1);
    _q1.invert();
    const axisPitch = charLeft.clone().applyQuaternion(_q1);
    const axisYaw = charUp.clone().applyQuaternion(_q1);
    const axisRoll = charFwd.clone().applyQuaternion(_q1);
    if (axisPitch.lengthSq() > 1e-6) axisPitch.normalize();
    else axisPitch.set(1, 0, 0);
    if (axisYaw.lengthSq() > 1e-6) axisYaw.normalize();
    else axisYaw.set(0, 1, 0);
    if (axisRoll.lengthSq() > 1e-6) axisRoll.normalize();
    else axisRoll.set(0, 0, 1);

    return {
      bone,
      baseQuat: bone.quaternion.clone(),
      axisPitch,
      axisYaw,
      axisRoll,
      elbowFlexAxis: null,
    };
  }

  function findChildEndPosition(bone, outVec) {
    if (!bone || !bone.children || bone.children.length === 0) return false;
    bone.getWorldPosition(_v3);
    let bestD2 = 1e-6;
    let found = false;
    for (let i = 0; i < bone.children.length; i++) {
      const ch = bone.children[i];
      if (!ch) continue;
      ch.getWorldPosition(_v4);
      const d2 = _v4.distanceToSquared(_v3);
      if (d2 > bestD2 && Number.isFinite(d2)) {
        bestD2 = d2;
        outVec.copy(_v4);
        found = true;
      }
    }
    return found;
  }

  function relaxUpperArm(upperArm, lowerArm, clavicle, outDir, downDir, charFwd, normWrap) {
    if (!upperArm || !lowerArm || !upperArm.parent) return false;

    normWrap.updateMatrixWorld(true);
    upperArm.getWorldPosition(_v1);
    lowerArm.getWorldPosition(_v2);
    _v3.subVectors(_v2, _v1);
    const armLen = _v3.length();
    if (!Number.isFinite(armLen) || armLen < 1e-5) return false;
    _v3.multiplyScalar(1 / armLen);

    // Only relax if bind arm is raised higher than natural ~15 deg A-angle
    const cosTarget = Math.cos(NATURAL_ARM_ANGLE);
    const curDownDot = _v3.dot(downDir);
    if (curDownDot >= cosTarget - 0.01) return false;

    const sinTarget = Math.sin(NATURAL_ARM_ANGLE);
    const targetDir = _v4
      .copy(downDir)
      .multiplyScalar(cosTarget)
      .addScaledVector(outDir, sinTarget)
      .addScaledVector(charFwd, 0.05)
      .normalize();

    // Gentle 12% shoulder clavicle drop first if clavicle exists and arms are raised > 30 deg
    if (clavicle && clavicle.parent && curDownDot < 0.86) {
      clavicle.parent.getWorldQuaternion(_q1).invert();
      const curClav = _v1.copy(_v3).applyQuaternion(_q1).normalize();
      const tgtClav = _v2.copy(targetDir).applyQuaternion(_q1).normalize();
      _q2.setFromUnitVectors(curClav, tgtClav);
      _q3.identity().slerp(_q2, 0.12);
      clavicle.quaternion.premultiply(_q3).normalize();
      normWrap.updateMatrixWorld(true);

      // Re-measure upperArm -> lowerArm after clavicle drop
      upperArm.getWorldPosition(_v1);
      lowerArm.getWorldPosition(_v2);
      _v3.subVectors(_v2, _v1);
      if (_v3.lengthSq() > 1e-8) _v3.normalize();
    }

    // Exact bind-space swing in upperArm.parent space (zero axial twist!)
    upperArm.parent.getWorldQuaternion(_q1).invert();
    const curLocal = _v1.copy(_v3).applyQuaternion(_q1).normalize();
    const tgtLocal = _v2.copy(targetDir).applyQuaternion(_q1).normalize();
    _q2.setFromUnitVectors(curLocal, tgtLocal);
    upperArm.quaternion.premultiply(_q2).normalize();
    return true;
  }

  function relaxLowerArm(lowerArm, hand, outDir, charFwd, normWrap) {
    if (!lowerArm || !lowerArm.parent) return null;

    normWrap.updateMatrixWorld(true);
    lowerArm.getWorldPosition(_v1);
    let hasEnd = false;
    if (hand) {
      hand.getWorldPosition(_v2);
      if (_v2.distanceToSquared(_v1) > 1e-8) hasEnd = true;
    }
    if (!hasEnd) {
      hasEnd = findChildEndPosition(lowerArm, _v2);
    }
    if (!hasEnd) return null;

    const foreDir = _v3.subVectors(_v2, _v1).normalize();
    // Bend forearm smoothly forward & gently inward
    const bendGoal = _v4
      .copy(charFwd)
      .multiplyScalar(0.90)
      .addScaledVector(outDir, -0.42);
    const proj = bendGoal.dot(foreDir);
    bendGoal.addScaledVector(foreDir, -proj);
    if (bendGoal.lengthSq() < 1e-6) return null;
    bendGoal.normalize();

    const targetFore = _v1
      .copy(foreDir)
      .multiplyScalar(Math.cos(NATURAL_ELBOW_BEND))
      .addScaledVector(bendGoal, Math.sin(NATURAL_ELBOW_BEND))
      .normalize();

    lowerArm.parent.getWorldQuaternion(_q1).invert();
    const foreLocal = _v2.copy(foreDir).applyQuaternion(_q1).normalize();
    const tgtLocal = _v3.copy(targetFore).applyQuaternion(_q1).normalize();
    const bendOrthoLocal = _v4.copy(bendGoal).applyQuaternion(_q1).normalize();

    _q2.setFromUnitVectors(foreLocal, tgtLocal);
    lowerArm.quaternion.premultiply(_q2).normalize();

    // Anatomical hinge axis in lowerArm.parent space for smooth runtime flex/wave
    const flexAxis = new THREE.Vector3().crossVectors(foreLocal, bendOrthoLocal);
    if (flexAxis.lengthSq() > 1e-6) flexAxis.normalize();
    else flexAxis.set(1, 0, 0);
    return flexAxis;
  }

  function setupRigAndRelax(entry, normWrap, skinnedMeshes) {
    const boneSet = new Set();
    for (let i = 0; i < skinnedMeshes.length; i++) {
      const skel = skinnedMeshes[i].skeleton;
      if (!skel || !skel.bones) continue;
      for (let j = 0; j < skel.bones.length; j++) {
        if (skel.bones[j]) boneSet.add(skel.bones[j]);
      }
    }
    normWrap.traverse((o) => {
      if (o && o.isBone) boneSet.add(o);
    });
    if (boneSet.size === 0) return null;

    const bones = Array.from(boneSet);
    const matched = matchRigBones(bones);
    const hasCoreRig = !!(
      matched.upperArmL ||
      matched.upperArmR ||
      matched.head ||
      matched.spines.length > 0
    );
    if (!hasCoreRig) return null;

    normWrap.updateMatrixWorld(true);

    // Derive coordinate-invariant character frame from shoulder bone world positions
    const charUp = new THREE.Vector3(0, 1, 0);
    const charDown = new THREE.Vector3(0, -1, 0);
    const charLeft = new THREE.Vector3(1, 0, 0);
    if (matched.upperArmL && matched.upperArmR) {
      matched.upperArmL.getWorldPosition(_v1);
      matched.upperArmR.getWorldPosition(_v2);
      _v3.set(_v1.x - _v2.x, 0, _v1.z - _v2.z);
      if (_v3.lengthSq() > 1e-5) {
        charLeft.copy(_v3).normalize();
      }
    }
    const charRight = charLeft.clone().negate();
    const charFwd = new THREE.Vector3().crossVectors(charLeft, charUp);
    if (charFwd.lengthSq() > 1e-5) charFwd.normalize();
    else charFwd.set(0, 0, 1);

    // Relax outstretched T/A-pose arms cleanly down to ~15 deg natural A-angle
    const relaxedL = relaxUpperArm(
      matched.upperArmL,
      matched.lowerArmL,
      matched.clavicleL,
      charLeft,
      charDown,
      charFwd,
      normWrap
    );
    const relaxedR = relaxUpperArm(
      matched.upperArmR,
      matched.lowerArmR,
      matched.clavicleR,
      charRight,
      charDown,
      charFwd,
      normWrap
    );

    // Subtle 14 deg natural elbow bend (after upperArm relaxation)
    const elbowFlexAxisL = relaxLowerArm(
      matched.lowerArmL,
      matched.handL,
      charLeft,
      charFwd,
      normWrap
    );
    const elbowFlexAxisR = relaxLowerArm(
      matched.lowerArmR,
      matched.handR,
      charRight,
      charFwd,
      normWrap
    );

    normWrap.updateMatrixWorld(true);

    // Capture relaxed bind records and parent-space canonical axes once at load time
    const spineRecs = [];
    for (let i = 0; i < matched.spines.length; i++) {
      const rec = createBoneRecord(matched.spines[i], charLeft, charUp, charFwd);
      if (rec) spineRecs.push(rec);
    }
    const neckRec = createBoneRecord(matched.neck, charLeft, charUp, charFwd);
    const headRec = createBoneRecord(matched.head, charLeft, charUp, charFwd);
    const clavLRec = createBoneRecord(matched.clavicleL, charLeft, charUp, charFwd);
    const clavRRec = createBoneRecord(matched.clavicleR, charLeft, charUp, charFwd);
    const upLRec = createBoneRecord(matched.upperArmL, charLeft, charUp, charFwd);
    const upRRec = createBoneRecord(matched.upperArmR, charLeft, charUp, charFwd);
    const loLRec = createBoneRecord(matched.lowerArmL, charLeft, charUp, charFwd);
    const loRRec = createBoneRecord(matched.lowerArmR, charLeft, charUp, charFwd);
    if (loLRec && elbowFlexAxisL) loLRec.elbowFlexAxis = elbowFlexAxisL;
    if (loRRec && elbowFlexAxisR) loRRec.elbowFlexAxis = elbowFlexAxisR;

    return {
      bonesCount: bones.length,
      relaxedArms: relaxedL || relaxedR,
      spines: spineRecs,
      neck: neckRec,
      head: headRec,
      clavicleL: clavLRec,
      clavicleR: clavRRec,
      upperArmL: upLRec,
      upperArmR: upRRec,
      lowerArmL: loLRec,
      lowerArmR: loRRec,
    };
  }

  function applyBoneDelta(rec, pitch, yaw, roll) {
    if (!rec || !rec.bone) return;
    _q1.setFromAxisAngle(rec.axisYaw, yaw);
    _q2.setFromAxisAngle(rec.axisPitch, pitch);
    _q3.setFromAxisAngle(rec.axisRoll, roll);
    rec.bone.quaternion
      .copy(_q1)
      .multiply(_q2)
      .multiply(_q3)
      .multiply(rec.baseQuat);
  }

  function applyNormalizedModel(entry, gltf) {
    const model = gltf && (gltf.scene || (gltf.scenes && gltf.scenes[0]));
    if (!model) {
      throw new Error('GLB scene missing for ' + entry.id);
    }

    const normWrap = new THREE.Group();
    normWrap.name = 'npc_norm_' + entry.id;
    normWrap.add(model);

    const skinnedMeshes = [];
    const skeletons = new Set();

    model.traverse((obj) => {
      if (!obj) return;
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.castShadow = false;
        obj.receiveShadow = true;
        if (obj.isSkinnedMesh) {
          obj.frustumCulled = false;
          skinnedMeshes.push(obj);
          if (obj.skeleton) skeletons.add(obj.skeleton);
        } else {
          obj.frustumCulled = true;
          if (obj.geometry && !obj.geometry.boundingSphere && typeof obj.geometry.computeBoundingSphere === 'function') {
            obj.geometry.computeBoundingSphere();
          }
        }
        const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i];
          if (!mat) continue;
          for (let k = 0; k < TEXTURE_SLOTS.length; k++) {
            const tex = mat[TEXTURE_SLOTS[k]];
            if (tex && tex.isTexture) {
              tex.anisotropy = maxAniso;
            }
          }
        }
      }
    });

    normWrap.updateMatrixWorld(true);
    skeletons.forEach((skel) => {
      if (typeof skel.update === 'function') skel.update();
    });

    // Measure accurate bounds (precise SkinnedMesh/Mesh Box3 with fast Box3 + joint bounds fallbacks)
    const box = new THREE.Box3().setFromObject(normWrap, true);
    let minX = box.min.x;
    let maxX = box.max.x;
    let minY = box.min.y;
    let maxY = box.max.y;
    let minZ = box.min.z;
    let maxZ = box.max.z;
    let rawH = maxY - minY;
    let boxValid =
      !box.isEmpty() &&
      Number.isFinite(minX) &&
      Number.isFinite(maxX) &&
      Number.isFinite(minY) &&
      Number.isFinite(maxY) &&
      Number.isFinite(minZ) &&
      Number.isFinite(maxZ) &&
      rawH > 1e-4 &&
      rawH < 1e6;

    if (!boxValid) {
      const fastBox = new THREE.Box3().setFromObject(normWrap, false);
      const fastH = fastBox.max.y - fastBox.min.y;
      if (
        !fastBox.isEmpty() &&
        Number.isFinite(fastBox.min.y) &&
        Number.isFinite(fastBox.max.y) &&
        fastH > 1e-4 &&
        fastH < 1e6
      ) {
        minX = fastBox.min.x;
        maxX = fastBox.max.x;
        minY = fastBox.min.y;
        maxY = fastBox.max.y;
        minZ = fastBox.min.z;
        maxZ = fastBox.max.z;
        rawH = fastH;
        boxValid = true;
      }
    }

    if (!boxValid && skeletons.size > 0) {
      const jointBox = new THREE.Box3();
      skeletons.forEach((skel) => {
        if (!skel.bones) return;
        for (let i = 0; i < skel.bones.length; i++) {
          const b = skel.bones[i];
          if (!b) continue;
          b.getWorldPosition(_v1);
          if (Number.isFinite(_v1.x) && Number.isFinite(_v1.y) && Number.isFinite(_v1.z)) {
            jointBox.expandByPoint(_v1);
          }
        }
      });
      const jH = jointBox.max.y - jointBox.min.y;
      if (!jointBox.isEmpty() && Number.isFinite(jH) && jH > 1e-4 && jH < 1e6) {
        minX = jointBox.min.x;
        maxX = jointBox.max.x;
        minY = jointBox.min.y - jH * 0.06;
        maxY = jointBox.max.y + jH * 0.08;
        minZ = jointBox.min.z;
        maxZ = jointBox.max.z;
        rawH = maxY - minY;
        boxValid = true;
      }
    }

    const targetH = clamp(finite(entry.targetHeight, 1.75), 1.4, 2.2);
    if (boxValid && rawH > 1e-4) {
      const scale = clamp(targetH / rawH, 0.0005, 500);
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      normWrap.scale.setScalar(scale);
      normWrap.position.set(-cx * scale, -minY * scale, -cz * scale);
      entry.appliedScale = scale;
      entry.normalizedHeight = rawH * scale;
    } else {
      entry.appliedScale = 1;
      entry.normalizedHeight = targetH;
    }

    normWrap.updateMatrixWorld(true);
    skeletons.forEach((skel) => {
      if (typeof skel.update === 'function') skel.update();
    });

    // Build universal rig & relax T/A-pose arms while normWrap is in clean identity-rotation space
    const rig = setupRigAndRelax(entry, normWrap, skinnedMeshes);
    entry.rig = rig;
    entry.isSkinned = skinnedMeshes.length > 0 || !!rig;
    entry.skeletons = Array.from(skeletons);

    // Mount into animWrap inside entry.root
    if (entry.normWrap && entry.normWrap.parent) {
      entry.normWrap.parent.remove(entry.normWrap);
      disposeObjectTree(entry.normWrap);
    }
    entry.normWrap = normWrap;
    entry.animWrap.add(normWrap);
    groundEntry(entry);
    entry.root.rotation.y = entry.currentYaw;
    entry.root.updateMatrixWorld(true);
  }

  function getLoaderInstance() {
    if (!GLTFLoader) return null;
    if (!gltfLoaderInstance) {
      gltfLoaderInstance = typeof GLTFLoader === 'function' ? new GLTFLoader() : GLTFLoader;
    }
    return gltfLoaderInstance;
  }

  function startLoadEntry(entry, forceRetry = false) {
    if (disposed || !entry) return Promise.resolve(null);
    if (entry.state === 'loaded') return Promise.resolve(entry);
    if (entry.state === 'loading' && entry.loadPromise) return entry.loadPromise;
    if (entry.state === 'failed' && !forceRetry) return Promise.resolve(null);

    const loader = getLoaderInstance();
    if (!loader) return Promise.resolve(null);

    entry.state = 'loading';
    activeLoadCount++;

    const loadOp = (async () => {
      try {
        const gltf =
          typeof loader.loadAsync === 'function'
            ? await loader.loadAsync(entry.url)
            : await new Promise((res, rej) => loader.load(entry.url, res, undefined, rej));

        if (disposed) {
          if (gltf && gltf.scene) disposeObjectTree(gltf.scene);
          return null;
        }
        applyNormalizedModel(entry, gltf);
        entry.state = 'loaded';
        entry.loaded = true;
        return entry;
      } catch (err) {
        if (!disposed) {
          entry.state = 'failed';
          entry.loaded = false;
          entry.lastError = err;
        }
        return null;
      } finally {
        activeLoadCount = Math.max(0, activeLoadCount - 1);
        entry.loadPromise = null;
      }
    })();

    entry.loadPromise = loadOp;
    return loadOp;
  }

  // Create runtime NPC entries
  const npcs = [];
  const npcById = new Map();

  for (let i = 0; i < WORLD_GLB_NPC_ROSTER.length; i++) {
    const def = WORLD_GLB_NPC_ROSTER[i];
    const root = new THREE.Group();
    root.name = 'world_npc_' + def.id;
    root.visible = false;

    const animWrap = new THREE.Group();
    animWrap.name = 'npc_anim_' + def.id;
    root.add(animWrap);

    const shadowDisc = new THREE.Mesh(shadowAssets.geo, shadowAssets.mat);
    shadowDisc.name = 'npc_shadow_' + def.id;
    shadowDisc.position.set(0, 0.018, 0);
    shadowDisc.castShadow = false;
    shadowDisc.receiveShadow = false;
    if (def.id === 'rowan_craftsman') {
      shadowDisc.scale.set(1.48, 1, 1.48);
    }
    root.add(shadowDisc);

    group.add(root);

    const entry = {
      id: def.id,
      name: def.name,
      title: def.title,
      url: def.url,
      zone: def.zone,
      region: def.region,
      featured: !!def.featured,
      x: def.x,
      y: typeof def.y === 'number' ? def.y : 0,
      z: def.z,
      baseX: def.x,
      baseZ: def.z,
      cyberOffset: def.cyberOffset || null,
      cyberSnapped: !def.cyberOffset,
      rotY: def.rotY,
      currentYaw: def.rotY,
      targetHeight: def.targetHeight,
      normalizedHeight: def.targetHeight,
      appliedScale: 1,
      keepFacing: !!def.keepFacing,
      idleStyle: def.idleStyle || 'calm',
      lines: def.lines,
      lineIndex: 0,
      state: 'idle',
      loaded: false,
      visible: false,
      grounded: false,
      nearGrounded: false,
      isSkinned: false,
      root,
      animWrap,
      normWrap: null,
      shadowDisc,
      rig: null,
      skeletons: null,
      loadPromise: null,
      lastError: null,
      def,
      // Smooth runtime animation state
      phaseOffset: i * 1.17 + 0.35,
      animAccum: 0,
      animSteps: 0,
      headYaw: 0,
      headPitch: 0,
      waveW: 0,
      waveTimer: 0,
      nodTimer: 0,
      greetAge: 0,
      greetCooldown: 0,
      playerWasInGreet: false,
    };

    if (!entry.cyberOffset) {
      groundEntry(entry);
    } else if (!cyberCity) {
      snapCyberEntry(entry);
    } else {
      entry.root.position.set(entry.x, entry.y, entry.z);
    }
    entry.root.rotation.y = entry.currentYaw;

    npcs.push(entry);
    npcById.set(entry.id, entry);
  }

  function animateEntry(entry, stepDt, t, playerPos, distSq) {
    const phase = t + entry.phaseOffset;
    entry.animSteps++;

    // Update greeting & nod timers
    entry.greetAge += stepDt;
    if (entry.waveTimer > 0) entry.waveTimer = Math.max(0, entry.waveTimer - stepDt);
    if (entry.nodTimer > 0) entry.nodTimer = Math.max(0, entry.nodTimer - stepDt);
    if (entry.greetCooldown > 0) entry.greetCooldown = Math.max(0, entry.greetCooldown - stepDt);

    // Friendly approach greeting wave (< 4.5m) with hysteresis & cooldown
    if (playerPos && distSq < GREET_DIST_SQ) {
      if (!entry.playerWasInGreet && entry.greetCooldown <= 0 && entry.waveTimer <= 0) {
        entry.greetAge = 0;
        entry.waveTimer = 1.85;
        entry.nodTimer = 1.1;
        entry.greetCooldown = GREET_COOLDOWN;
      }
      entry.playerWasInGreet = true;
    } else if (!playerPos || distSq > GREET_RESET_DIST_SQ) {
      entry.playerWasInGreet = false;
    }

    const waveTarget = smoothstep(0.03, 0.34, entry.greetAge) * smoothstep(0, 0.38, entry.waveTimer);
    entry.waveW = damp(entry.waveW, waveTarget, 7.5, stepDt);

    // Compute player relative look angles when < 8m
    let targetHeadYaw = 0;
    let targetHeadPitch = 0;
    let targetBodyYaw = entry.rotY;

    if (playerPos && distSq < LOOK_DIST_SQ && distSq > 0.0225) {
      const dx = playerPos.x - entry.x;
      const dz = playerPos.z - entry.z;
      const distXZ = Math.sqrt(distSq);
      const toPlayerYaw = Math.atan2(dx, dz);

      if (!entry.keepFacing && (!entry.rig || entry.waveTimer > 0)) {
        const relFromRest = wrapAngle(toPlayerYaw - entry.rotY);
        if (Math.abs(relFromRest) < 2.2) {
          if (entry.rig) {
            // Natural contrapposto: torso turns partway so head & neck lead the gaze
            targetBodyYaw = wrapAngle(entry.rotY + clamp(relFromRest * 0.45, -0.55, 0.55));
          } else {
            targetBodyYaw = wrapAngle(entry.rotY + clamp(relFromRest, -1.15, 1.15));
          }
        }
      }

      const relToFacing = wrapAngle(toPlayerYaw - entry.currentYaw);
      const frontFade = 1 - smoothstep(1.35, 1.95, Math.abs(relToFacing));
      const distFade = 1 - smoothstep(5.5, LOOK_DIST, distXZ);
      const lookWeight = frontFade * distFade;

      targetHeadYaw = clamp(relToFacing, -0.68, 0.68) * lookWeight;
      const playerEyeY = finite(playerPos.y, entry.y) + 1.55;
      const npcHeadY = entry.y + entry.targetHeight * 0.90;
      const dy = playerEyeY - npcHeadY;
      targetHeadPitch = clamp(-Math.atan2(dy, Math.max(1.0, distXZ)), -0.28, 0.26) * lookWeight;
    }

    entry.currentYaw = entry.keepFacing
      ? entry.rotY
      : dampAngle(entry.currentYaw, targetBodyYaw, 4.2, stepDt);
    entry.root.rotation.y = entry.currentYaw;

    entry.headYaw = damp(entry.headYaw, targetHeadYaw, 6.2, stepDt);
    entry.headPitch = damp(entry.headPitch, targetHeadPitch, 6.2, stepDt);

    const handWave = Math.sin(entry.greetAge * 6.8 - 0.62);
    const nodPulse =
      entry.nodTimer > 0
        ? Math.sin(entry.greetAge * 7.2) * 0.14 * smoothstep(0, 0.16, entry.greetAge) * smoothstep(0, 0.45, entry.nodTimer)
        : 0;

    if (entry.rig) {
      const rig = entry.rig;
      const breath = Math.sin(phase * 1.95);
      const sway = Math.sin(phase * 0.82);
      const sway2 = Math.cos(phase * 0.61);

      // Subtle torso breathing & weight sway across spine chain
      const spCount = rig.spines.length;
      if (spCount > 0) {
        const invN = 1 / spCount;
        const totalPitch = breath * 0.028 + entry.waveW * -0.04;
        const totalYaw = sway2 * 0.032 + entry.headYaw * 0.12 - entry.waveW * 0.085;
        const totalRoll = sway * 0.022 + entry.waveW * 0.035;
        for (let i = 0; i < spCount; i++) {
          applyBoneDelta(
            rig.spines[i],
            totalPitch * invN,
            totalYaw * invN,
            totalRoll * invN
          );
        }
      }

      // Smooth head & neck look-at + friendly nod
      if (rig.neck) {
        applyBoneDelta(
          rig.neck,
          entry.headPitch * 0.35 + nodPulse * 0.35,
          entry.headYaw * 0.35,
          sway * 0.015
        );
      }
      if (rig.head) {
        applyBoneDelta(
          rig.head,
          entry.headPitch * 0.65 + nodPulse * 0.65 - breath * 0.015,
          entry.headYaw * 0.65,
          -sway * 0.02
        );
      }

      // Natural relaxed arm idle motion + cheerful right-arm greeting wave
      if (rig.clavicleL) {
        applyBoneDelta(rig.clavicleL, 0, 0, breath * 0.024);
      }
      if (rig.clavicleR) {
        applyBoneDelta(rig.clavicleR, 0, 0, -breath * 0.024 - entry.waveW * 0.05);
      }
      if (rig.upperArmL) {
        applyBoneDelta(
          rig.upperArmL,
          sway * 0.026 + breath * 0.014,
          0,
          breath * 0.028
        );
      }
      if (rig.lowerArmL) {
        const flexL = breath * 0.035 + sway2 * 0.02;
        if (rig.lowerArmL.elbowFlexAxis) {
          _q1.setFromAxisAngle(rig.lowerArmL.elbowFlexAxis, flexL);
          rig.lowerArmL.bone.quaternion.copy(_q1).multiply(rig.lowerArmL.baseQuat);
        } else {
          applyBoneDelta(rig.lowerArmL, -flexL, 0, 0);
        }
      }

      if (rig.upperArmR) {
        const w = entry.waveW;
        // Graceful greeting lift (max ~0.42 rad outward) so wide kimono/coat sleeves drape naturally
        const wavePitch = -0.46 * w + sway * 0.026 * (1 - w);
        const waveRoll = -0.42 * w - breath * 0.028 * (1 - w) + Math.sin(phase * 6.4) * 0.04 * w;
        const waveYaw = 0.08 * w;
        applyBoneDelta(rig.upperArmR, wavePitch, waveYaw, waveRoll);
      }
      if (rig.lowerArmR) {
        const w = entry.waveW;
        const waveFlex = (1.32 + handWave * 0.22) * w + breath * 0.035 * (1 - w);
        if (rig.lowerArmR.elbowFlexAxis) {
          _q1.setFromAxisAngle(rig.lowerArmR.elbowFlexAxis, waveFlex);
          _q2.setFromAxisAngle(rig.lowerArmR.axisRoll, handWave * 0.18 * w);
          rig.lowerArmR.bone.quaternion
            .copy(_q2)
            .multiply(_q1)
            .multiply(rig.lowerArmR.baseQuat);
        } else {
          applyBoneDelta(rig.lowerArmR, -waveFlex, 0, handWave * 0.18 * w);
        }
      }

      // Reset animWrap cleanly for rigged NPCs (root holds position & yaw)
      entry.animWrap.position.set(0, 0, 0);
      entry.animWrap.rotation.set(0, 0, 0);
      entry.animWrap.scale.set(1, 1, 1);
    } else {
      // Unrigged NPC smooth alive breathing, sway & style-specific motion
      if (entry.idleStyle === 'idol') {
        // Upbeat Starlight Idol rhythm
        const beat = Math.sin(phase * 3.1);
        const halfBeat = Math.sin(phase * 1.55);
        const bounce = Math.sin(phase * 3.1) ** 2 * 0.018 + entry.waveW * Math.sin(phase * 5.8) ** 2 * 0.024;
        const sy = 1 + beat * 0.011 + entry.waveW * 0.012;
        const sxz = 1 - beat * 0.0045;
        entry.animWrap.position.set(0, bounce, 0);
        entry.animWrap.rotation.set(
          Math.sin(phase * 1.55 + 0.5) * 0.022 + nodPulse * 0.45,
          halfBeat * 0.075,
          halfBeat * 0.042 + Math.sin(phase * 6.2) * 0.032 * entry.waveW
        );
        entry.animWrap.scale.set(sxz, sy, sxz);
      } else if (entry.idleStyle === 'forge') {
        // Steady Master Blacksmith cadence (keeps anvil rock-solid)
        const stroke = Math.sin(phase * 2.25);
        const strike = stroke * stroke * stroke;
        const sy = 1 + strike * 0.0055;
        const sxz = 1 - strike * 0.002;
        entry.animWrap.position.set(0, 0, 0);
        entry.animWrap.rotation.set(
          strike * 0.012 + nodPulse * 0.2,
          0,
          Math.sin(phase * 1.12) * 0.006
        );
        entry.animWrap.scale.set(sxz, sy, sxz);
      } else {
        // Calm living citizen breathing & gentle greeting nod/sway
        const breath = Math.sin(phase * 1.85);
        const sway = Math.sin(phase * 0.78);
        const greetBounce = entry.waveW * Math.sin(phase * 4.8) ** 2 * 0.012;
        const sy = 1 + breath * 0.0085 + entry.waveW * 0.006;
        const sxz = 1 - breath * 0.0032;
        entry.animWrap.position.set(0, greetBounce, 0);
        entry.animWrap.rotation.set(
          Math.sin(phase * 0.92) * 0.012 + nodPulse * 0.55,
          sway * 0.018,
          sway * 0.018 + Math.sin(phase * 5.2) * 0.022 * entry.waveW
        );
        entry.animWrap.scale.set(sxz, sy, sxz);
      }
    }
  }

  function isZoneActiveForEntry(entry, activeZone, inSubZone) {
    if (entry.zone !== activeZone) return false;
    if (entry.zone === 'overworld' && inSubZone) return false;
    return true;
  }

  function update(dt, t, playerPos, camera, activeZone = 'overworld', inSubZone = false, allowLoad = false) {
    if (disposed) return;

    const safeDt = clamp(finite(dt, 0), 0, 0.1);
    const safeT = finite(t, 0);
    lastActiveZone = activeZone || 'overworld';
    lastInSubZone = !!inSubZone;

    const hasPlayer = !!(
      playerPos &&
      Number.isFinite(playerPos.x) &&
      Number.isFinite(playerPos.z)
    );
    const px = hasPlayer ? playerPos.x : 0;
    const pz = hasPlayer ? playerPos.z : 0;

    let anyVisible = false;
    _loadCandidates.length = 0;

    for (let i = 0; i < npcs.length; i++) {
      const entry = npcs[i];
      const zoneOk = isZoneActiveForEntry(entry, lastActiveZone, lastInSubZone);

      if (!zoneOk) {
        if (entry.visible) {
          entry.visible = false;
          entry.root.visible = false;
        }
        entry.nearGrounded = false;
        continue;
      }

      // Dynamic Cyberpunk District snapping waits cleanly for cyberCity readiness
      if (entry.cyberOffset && !entry.cyberSnapped) {
        const snapped = snapCyberEntry(entry);
        if (!snapped) {
          if (entry.visible) {
            entry.visible = false;
            entry.root.visible = false;
          }
          continue;
        }
      }

      const dx = hasPlayer ? px - entry.x : 1e9;
      const dz = hasPlayer ? pz - entry.z : 1e9;
      const distSq = dx * dx + dz * dz;

      // Lazy-load trigger: strictly gated on allowLoad === true and < 95m
      if (allowLoad === true && entry.state === 'idle' && distSq < LOAD_DIST_SQ) {
        _loadCandidates.push(entry);
        entry._tmpDistSq = distSq;
      }

      // Visibility: only show loaded NPCs within <= 75m in matching zone
      const shouldShow = entry.loaded && distSq <= HIDE_DIST_SQ;
      if (entry.visible !== shouldShow) {
        entry.visible = shouldShow;
        entry.root.visible = shouldShow;
      }
      if (!shouldShow) continue;

      anyVisible = true;

      // Refresh floor grounding once when player enters visible range (catches dynamic piers/realms)
      if (!entry.nearGrounded) {
        groundEntry(entry);
        entry.nearGrounded = true;
      }

      // Animation LOD: full rate <= 42m, 15Hz throttle 42m-75m
      if (distSq <= FULL_ANIM_DIST_SQ) {
        entry.animAccum = 0;
        animateEntry(entry, safeDt, safeT, hasPlayer ? playerPos : null, distSq);
      } else {
        entry.animAccum += safeDt;
        if (entry.animAccum >= THROTTLE_STEP) {
          const stepDt = entry.animAccum;
          entry.animAccum = 0;
          animateEntry(entry, stepDt, safeT, hasPlayer ? playerPos : null, distSq);
        }
      }
    }

    // Start proximity loads closest-first within concurrency cap
    if (allowLoad === true && _loadCandidates.length > 0 && activeLoadCount < MAX_CONCURRENT_LOADS) {
      // In-place insertion sort (small array, zero allocations)
      for (let i = 1; i < _loadCandidates.length; i++) {
        const cur = _loadCandidates[i];
        let j = i - 1;
        while (j >= 0 && _loadCandidates[j]._tmpDistSq > cur._tmpDistSq) {
          _loadCandidates[j + 1] = _loadCandidates[j];
          j--;
        }
        _loadCandidates[j + 1] = cur;
      }
      for (let i = 0; i < _loadCandidates.length && activeLoadCount < MAX_CONCURRENT_LOADS; i++) {
        startLoadEntry(_loadCandidates[i], false);
      }
    }

    if (group.visible !== anyVisible) {
      group.visible = anyVisible;
    }
  }

  function getNearestInteractable(playerPos, activeZone = lastActiveZone, maxDist = 3.8) {
    if (disposed || !playerPos || !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.z)) {
      return null;
    }
    const zone = activeZone || 'overworld';
    const maxD = Math.max(0.1, finite(maxDist, 3.8));
    const maxD2 = maxD * maxD;
    let bestEntry = null;
    let bestD2 = maxD2;

    for (let i = 0; i < npcs.length; i++) {
      const entry = npcs[i];
      if (!entry.loaded || !entry.visible) continue;
      if (entry.zone !== zone) continue;
      const dx = playerPos.x - entry.x;
      const dz = playerPos.z - entry.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestD2) {
        bestD2 = d2;
        bestEntry = entry;
      }
    }

    if (!bestEntry) return null;
    _nearestResult.npc = bestEntry;
    _nearestResult.dist = Math.sqrt(bestD2);
    _nearestResult.prompt = '[E] Talk to ' + bestEntry.name + ' \u00b7 ' + bestEntry.title;
    return _nearestResult;
  }

  function interactWith(npcOrId) {
    if (disposed || !npcOrId) return null;
    const entry = typeof npcOrId === 'string' ? npcById.get(npcOrId) : npcOrId;
    if (!entry || !entry.lines || entry.lines.length === 0) return null;

    const index = entry.lineIndex % entry.lines.length;
    const line = entry.lines[index];
    entry.lineIndex = (index + 1) % entry.lines.length;

    // Trigger warm greeting wave & nod on interaction
    entry.greetAge = 0;
    entry.waveTimer = 2.6;
    entry.nodTimer = 1.4;

    if (typeof hudShowToast === 'function' && entry.state === 'failed') {
      hudShowToast(entry.name + ' is unavailable right now.');
    }

    return {
      id: entry.id,
      name: entry.name,
      title: entry.title,
      line,
      index,
      total: entry.lines.length,
    };
  }

  function getNameplateTargets(playerPos, activeZone = lastActiveZone, maxDist = 22) {
    _nameplateOut.length = 0;
    if (disposed || !playerPos || !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.z)) {
      return _nameplateOut;
    }
    const zone = activeZone || 'overworld';
    const maxD = Math.max(0.1, finite(maxDist, 22));
    const maxD2 = maxD * maxD;
    let count = 0;

    for (let i = 0; i < npcs.length; i++) {
      const entry = npcs[i];
      if (!entry.loaded || !entry.visible) continue;
      if (entry.zone !== zone) continue;
      const dx = playerPos.x - entry.x;
      const dz = playerPos.z - entry.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxD2) continue;

      const slot = _nameplateSlots[count];
      slot.npc = entry;
      slot.worldX = entry.x;
      slot.worldY = entry.y + entry.targetHeight + 0.24;
      slot.worldZ = entry.z;
      slot.dist = Math.sqrt(d2);
      _nameplateOut[count] = slot;
      count++;
    }

    // Closest-first in-place insertion sort (zero heap allocations)
    for (let i = 1; i < count; i++) {
      const cur = _nameplateOut[i];
      let j = i - 1;
      while (j >= 0 && _nameplateOut[j].dist > cur.dist) {
        _nameplateOut[j + 1] = _nameplateOut[j];
        j--;
      }
      _nameplateOut[j + 1] = cur;
    }
    _nameplateOut.length = count;
    return _nameplateOut;
  }

  function getNpc(id) {
    if (!id) return null;
    return npcById.get(String(id)) || null;
  }

  function ensureLoaded(id) {
    const entry = getNpc(id);
    if (!entry) return Promise.resolve(null);
    if (entry.cyberOffset && isCyberReady() && !entry.cyberSnapped) {
      snapCyberEntry(entry);
    }
    return startLoadEntry(entry, true);
  }

  function getStats() {
    let loadedCount = 0;
    let loadingCount = 0;
    let failedCount = 0;
    let visibleCount = 0;
    const byZone = {};

    for (let i = 0; i < npcs.length; i++) {
      const entry = npcs[i];
      if (!byZone[entry.zone]) {
        byZone[entry.zone] = { total: 0, loaded: 0, visible: 0 };
      }
      byZone[entry.zone].total++;
      if (entry.state === 'loaded') {
        loadedCount++;
        byZone[entry.zone].loaded++;
      } else if (entry.state === 'loading') {
        loadingCount++;
      } else if (entry.state === 'failed') {
        failedCount++;
      }
      if (entry.visible) {
        visibleCount++;
        byZone[entry.zone].visible++;
      }
    }

    return {
      total: npcs.length,
      loadedCount,
      loadingCount,
      failedCount,
      visibleCount,
      byZone,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.visible = false;
    if (group.parent && typeof group.parent.remove === 'function') {
      group.parent.remove(group);
    }
    for (let i = 0; i < npcs.length; i++) {
      const entry = npcs[i];
      if (entry.normWrap) {
        disposeObjectTree(entry.normWrap);
        entry.normWrap = null;
      }
      entry.visible = false;
      entry.loaded = false;
      entry.rig = null;
      entry.skeletons = null;
    }
    if (shadowAssets.geo && typeof shadowAssets.geo.dispose === 'function') shadowAssets.geo.dispose();
    if (shadowAssets.mat && typeof shadowAssets.mat.dispose === 'function') shadowAssets.mat.dispose();
    if (shadowAssets.tex && typeof shadowAssets.tex.dispose === 'function') shadowAssets.tex.dispose();
    _nameplateOut.length = 0;
    _loadCandidates.length = 0;
  }

  return {
    group,
    npcs,
    update,
    getNearestInteractable,
    interactWith,
    getNameplateTargets,
    getNpc,
    ensureLoaded,
    getStats,
    dispose,
  };
}
