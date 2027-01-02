/**
 * Wave 51 — Universal 3D Hand-Gripping & Holdable Props System
 *
 * 10 richly crafted procedural low-DC 3D props (ZERO external GLB loads,
 * strictly 0 raw power calls, 0 DC when idle, 0 GC in update(), 0 NaN,
 * 100% headless Node safe, clean full GPU/DOM disposal):
 *   1. lantern     — Sakura Lantern (1H right, damped pendulum swing + night glow)
 *   2. coffee      — Aether Iced Coffee (1H right, smooth sip-to-mouth animation)
 *   3. croissant   — Golden Butter Croissant (1H right, sculpted crescent + bite arc)
 *   4. umbrella    — Sakura Wagasa Parasol (1H right, octagonal sakura parasol + twirl)
 *   5. torch       — Explorer Torch (1H right, animated layered flame + embers)
 *   6. bokken      — Martial Wooden Katana (1H right, curved oak katana + flourish)
 *   7. crate       — Wooden Supply Crate (2H both, chest-safe midpoint cradle + inertia)
 *   8. barrel      — Starlight Port Barrel (2H both, coopered oak cask + iron hoops)
 *   9. crystal_orb — Astral Crystal Orb (2H both, faceted crystal + orbiting halos)
 *
 * Coordinates seamlessly with:
 *   - Track 1 (character_roster.js): reads P.holdPose / P.handSignR / P.handSignL,
 *     exposes avatar.getHandSocket('right'|'left') & setWeaponHiddenForProp(hidden)
 *   - Track 2 (locomotion.js): VRM 30-finger cascade + Layer 4.95 holdPose upper-body blend
 *   - Track 3 (kaito_actions.js): 4th 'grip' drawer section routing via onAction
 *   - Track 4 (anime_open_world_rpg.html): zero-frame-lag update after avatar sync
 */

const PI = Math.PI;
const HALF_PI = PI * 0.5;
const TAU = PI * 2;

const EQUIP_DUR = 0.28;
const DROP_DUR = 0.22;
const YIELD_DUR = 0.14;
const HEAL_COOLDOWN = 4.0;

import { createLimbIK } from './limb_ik.js';
import { createWaterGlass, poseDrink } from './drink_motion.js';
import { ease } from './human_motion.js';

export const HOLDABLE_PROPS = Object.freeze([
  Object.freeze({
    id: 'lantern',
    name: 'Sakura Lantern',
    shortName: 'Lantern',
    icon: '🏮',
    hand: 'right',
    poseKind: 'lantern',
    gestureR: 'pinch',
    gestureL: 'relax',
    useKind: 'swing',
    useDur: 0.90,
    healRatio: 0,
    gripOffset: Object.freeze([0.0, -0.012, 0.012])
  }),
  Object.freeze({
    id: 'water', name: 'Glass of Water', shortName: 'Water', icon: '🥛',
    hand: 'right', poseKind: 'sip', gestureR: 'grip', gestureL: 'relax',
    useKind: 'sip', useDur: 1.72, healRatio: 0,
    gripOffset: Object.freeze([0, 0.008, 0.012])
  }),
  Object.freeze({
    id: 'coffee',
    name: 'Aether Iced Coffee',
    shortName: 'Iced Coffee',
    icon: '☕',
    hand: 'right',
    poseKind: 'sip',
    gestureR: 'pinch',
    gestureL: 'relax',
    useKind: 'sip',
    useDur: 1.15,
    healRatio: 0.08,
    gripOffset: Object.freeze([0.0, 0.008, 0.016])
  }),
  Object.freeze({
    id: 'croissant',
    name: 'Golden Butter Croissant',
    shortName: 'Croissant',
    icon: '🥐',
    hand: 'right',
    poseKind: 'sip',
    gestureR: 'pinch',
    gestureL: 'relax',
    useKind: 'bite',
    useDur: 1.12,
    healRatio: 0.10,
    gripOffset: Object.freeze([0.0, 0.010, 0.018])
  }),
  Object.freeze({
    id: 'umbrella',
    name: 'Sakura Wagasa Parasol',
    shortName: 'Parasol',
    icon: '☂️',
    hand: 'right',
    poseKind: 'umbrella',
    gestureR: 'grip',
    gestureL: 'relax',
    useKind: 'twirl',
    useDur: 0.95,
    healRatio: 0,
    gripOffset: Object.freeze([0.0, 0.0, 0.008])
  }),
  Object.freeze({
    id: 'torch',
    name: 'Explorer Torch',
    shortName: 'Torch',
    icon: '🔥',
    hand: 'right',
    poseKind: 'grip',
    gestureR: 'grip',
    gestureL: 'relax',
    useKind: 'flare',
    useDur: 0.85,
    healRatio: 0,
    gripOffset: Object.freeze([0.0, 0.004, 0.012])
  }),
  Object.freeze({
    id: 'bokken',
    name: 'Martial Wooden Katana',
    shortName: 'Bokken',
    icon: '🗡️',
    hand: 'right',
    poseKind: 'grip',
    gestureR: 'grip',
    gestureL: 'relax',
    useKind: 'flourish',
    useDur: 0.72,
    healRatio: 0,
    gripOffset: Object.freeze([0.0, 0.0, 0.010])
  }),
  Object.freeze({
    id: 'crate',
    name: 'Wooden Supply Crate',
    shortName: 'Crate',
    icon: '📦',
    hand: 'both',
    poseKind: 'carry',
    gestureR: 'carry',
    gestureL: 'carry',
    useKind: 'heft',
    useDur: 0.75,
    healRatio: 0,
    minFwd: 0.30,
    gripOffset: Object.freeze([0.0, 0.01, 0.02])
  }),
  Object.freeze({
    id: 'barrel',
    name: 'Starlight Port Barrel',
    shortName: 'Barrel',
    icon: '🛢️',
    hand: 'both',
    poseKind: 'carry',
    gestureR: 'carry',
    gestureL: 'carry',
    useKind: 'heft',
    useDur: 0.78,
    healRatio: 0,
    minFwd: 0.32,
    gripOffset: Object.freeze([0.0, 0.01, 0.02])
  }),
  Object.freeze({
    id: 'crystal_orb',
    name: 'Astral Crystal Orb',
    shortName: 'Crystal Orb',
    icon: '🔮',
    hand: 'both',
    poseKind: 'orb',
    gestureR: 'cup',
    gestureL: 'cup',
    useKind: 'pulse',
    useDur: 1.10,
    healRatio: 0,
    minFwd: 0.28,
    gripOffset: Object.freeze([0.0, 0.036, 0.01])
  })
]);

export const HAND_GESTURE_PRESETS = Object.freeze([
  'relax',
  'fist',
  'open',
  'spread',
  'point',
  'void'
]);

const PROP_MAP = new Map();
for (let i = 0; i < HOLDABLE_PROPS.length; i++) {
  PROP_MAP.set(HOLDABLE_PROPS[i].id, HOLDABLE_PROPS[i]);
}

const GESTURE_SET = new Set(HAND_GESTURE_PRESETS);

const GESTURE_LABELS = Object.freeze({
  relax: '✋ Relax',
  fist: '✊ Fist',
  open: '🖐️ Open Hand',
  spread: '🖖 Spread Fingers',
  point: '☝️ Point',
  void: '🤞 Unlimited Void'
});

/* ============================================================================
 * MATH UTILITIES (Zero GC, Strictly 0 Power Calls)
 * ============================================================================ */
function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function finiteOr(v, fallback) {
  return Number.isFinite(v) ? v : fallback;
}

function cubicEase(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function smoothBell(p) {
  const t = clamp(p, 0, 1);
  if (t <= 0 || t >= 1) return 0;
  const s = Math.sin(t * PI);
  return s * s;
}

/* ============================================================================
 * HEADLESS-SAFE PROCEDURAL CANVAS TEXTURES
 * ============================================================================ */
function makeCanvasTex(THREE, w, h, drawFn, disposablesTex) {
  if (!THREE || typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  drawFn(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  if (disposablesTex) disposablesTex.push(tex);
  return tex;
}

function makeLanternPaperTex(THREE, disposablesTex) {
  return makeCanvasTex(THREE, 256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#ffd8c4');
    grad.addColorStop(0.28, '#fff2df');
    grad.addColorStop(0.62, '#ffe6cc');
    grad.addColorStop(1.0, '#f9b9a6');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Subtle horizontal traditional bamboo lantern ribs
    g.strokeStyle = 'rgba(138, 68, 48, 0.28)';
    g.lineWidth = 2;
    for (let y = 24; y < h; y += 26) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }

    // Delicate painted sakura branch silhouette
    g.strokeStyle = 'rgba(84, 38, 40, 0.56)';
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(16, 178);
    g.quadraticCurveTo(96, 146, 168, 92);
    g.quadraticCurveTo(212, 68, 244, 58);
    g.stroke();

    // Soft pink sakura blossoms
    const petals = [
      [74, 152, 11], [122, 122, 13], [166, 94, 12],
      [204, 76, 10], [144, 146, 9], [48, 120, 8], [220, 128, 9]
    ];
    for (let i = 0; i < petals.length; i++) {
      const [px, py, pr] = petals[i];
      g.fillStyle = 'rgba(255, 134, 168, 0.72)';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        g.beginPath();
        g.ellipse(px + Math.cos(a) * pr * 0.55, py + Math.sin(a) * pr * 0.55, pr * 0.48, pr * 0.28, a, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#ffe588';
      g.beginPath();
      g.arc(px, py, pr * 0.22, 0, TAU);
      g.fill();
    }
  }, disposablesTex);
}

function makeCoffeeSwirlTex(THREE, disposablesTex) {
  return makeCanvasTex(THREE, 128, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#f5e8d4');
    grad.addColorStop(0.24, '#dfbf96');
    grad.addColorStop(0.55, '#9d663a');
    grad.addColorStop(1.0, '#4d2b16');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Creamy latte swirl ribbons
    g.strokeStyle = 'rgba(252, 240, 220, 0.45)';
    g.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      const y0 = 26 + i * 24;
      g.beginPath();
      g.moveTo(0, y0);
      g.bezierCurveTo(w * 0.3, y0 - 14, w * 0.65, y0 + 16, w, y0 - 4);
      g.stroke();
    }
  }, disposablesTex);
}

function makeWagasaCanopyTex(THREE, disposablesTex) {
  return makeCanvasTex(THREE, 256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#fff4e6');
    grad.addColorStop(0.18, '#f7a2b8');
    grad.addColorStop(0.55, '#d13654');
    grad.addColorStop(0.88, '#9d1d3a');
    grad.addColorStop(0.94, '#f0cb78');
    grad.addColorStop(1.0, '#801730');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Radial bamboo rib lines mapped along U
    g.strokeStyle = 'rgba(72, 24, 30, 0.42)';
    g.lineWidth = 2;
    const ribs = 16;
    for (let i = 0; i < ribs; i++) {
      const x = (i / ribs) * w;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h);
      g.stroke();
    }

    // Golden-ivory sakura petals scattered around the canopy band
    for (let i = 0; i < 14; i++) {
      const x = ((i * 53 + 17) % 236) + 10;
      const y = 62 + ((i * 37) % 136);
      const r = 6 + (i % 3) * 2.5;
      g.fillStyle = i % 3 === 0 ? 'rgba(255, 232, 168, 0.80)' : 'rgba(255, 224, 236, 0.85)';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + i * 0.4;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52, r * 0.46, r * 0.25, a, 0, TAU);
        g.fill();
      }
    }
  }, disposablesTex);
}

function makeTimberPlankTex(THREE, baseHex, darkHex, accentHex, disposablesTex) {
  return makeCanvasTex(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = baseHex;
    g.fillRect(0, 0, w, h);

    // Plank seams
    g.fillStyle = darkHex;
    for (let i = 1; i < 6; i++) {
      const y = Math.round((i / 6) * h);
      g.fillRect(0, y - 2, w, 4);
    }

    // Wood grain streaks
    g.strokeStyle = 'rgba(42, 22, 10, 0.22)';
    g.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const y = (i * 19 + 7) % h;
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(w * 0.5, y + ((i % 2 === 0) ? 5 : -5), w, y + 2);
      g.stroke();
    }

    // Subtle harbor crest diamond stamp
    if (accentHex) {
      g.strokeStyle = accentHex;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w * 0.5, h * 0.28);
      g.lineTo(w * 0.68, h * 0.5);
      g.lineTo(w * 0.5, h * 0.72);
      g.lineTo(w * 0.32, h * 0.5);
      g.closePath();
      g.stroke();
    }
  }, disposablesTex);
}

function makeSoftGlowSpriteTex(THREE, innerRGBA, midRGBA, outerRGBA, disposablesTex) {
  return makeCanvasTex(THREE, 64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rad = g.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.48);
    rad.addColorStop(0.0, innerRGBA);
    rad.addColorStop(0.45, midRGBA);
    rad.addColorStop(1.0, outerRGBA);
    g.fillStyle = rad;
    g.fillRect(0, 0, w, h);
  }, disposablesTex);
}

/* ============================================================================
 * CUSTOM LOW-DC PROCEDURAL GEOMETRIES (Croissant, Bokken Blade, Wagasa Ribs)
 * ============================================================================ */
function buildCroissantGeometry(THREE) {
  const segsU = 22;
  const segsV = 12;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU; // 0..1 from horn to horn
    const s = u * 2 - 1;  // -1..1
    const angle = s * 1.16; // Graceful French crescent bend
    const arcR = 0.088;
    const cx = Math.sin(angle) * arcR;
    const cz = (Math.cos(angle) - 1) * arcR * 0.85;
    const cy = Math.cos(s * HALF_PI) * 0.008;

    // Tangent along crescent
    const tx = Math.cos(angle);
    const tz = -Math.sin(angle) * 0.85;
    const tLen = Math.hypot(tx, tz) || 1;
    const nX = -tz / tLen;
    const nZ = tx / tLen;

    // Taper smoothly toward both curled horns + flaky layered pastry ridges
    const env = Math.max(0.04, 1 - s * s * 0.88);
    const ridgeWave = 1 + 0.13 * Math.abs(Math.sin(u * PI * 5.0));
    const radW = 0.032 * env * ridgeWave;
    const radH = 0.025 * env * ridgeWave;

    // Golden-butter to toasted-caramel ridge color
    const toast = 0.5 + 0.5 * Math.sin(u * PI * 10.0);
    const baseR = 0.90 - toast * 0.14;
    const baseG = 0.65 - toast * 0.18;
    const baseB = 0.27 - toast * 0.12;

    for (let iv = 0; iv <= segsV; iv++) {
      const v = (iv / segsV) * TAU;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const px = cx + nX * cv * radW;
      const py = cy + sv * radH;
      const pz = cz + nZ * cv * radW;
      positions.push(px, py, pz);

      const topShade = 0.86 + 0.14 * sv;
      colors.push(
        clamp(baseR * topShade, 0, 1),
        clamp(baseG * topShade, 0, 1),
        clamp(baseB * topShade, 0, 1)
      );
    }
  }

  const ring = segsV + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * ring + iv;
      const b = a + ring;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBokkenBladeGeometry(THREE) {
  // Authentic diamond-section wooden katana blade with gentle sori curvature & kissaki tip
  const segs = 14;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 = habaki base (y=0.14), 1 = tip (y=0.95)
    const y = 0.14 + t * 0.81;
    const sori = t * t * 0.036; // Graceful slight backward curve along -Z
    const tipTaper = t > 0.84 ? Math.max(0.05, 1 - (t - 0.84) / 0.16) : 1.0;
    const halfThick = (0.011 - t * 0.003) * tipTaper;
    const halfWidth = (0.019 - t * 0.004) * tipTaper;

    // 4 diamond cross-section vertices: leading edge (+Z), right ridge (+X), spine (-Z), left ridge (-X)
    positions.push(
      0, y, sori + halfWidth,
      halfThick, y, sori,
      0, y, sori - halfWidth,
      -halfThick, y, sori
    );
  }

  for (let i = 0; i < segs; i++) {
    const row = i * 4;
    const next = row + 4;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      indices.push(row + k, next + k, next + kn, row + k, next + kn, row + kn);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ============================================================================
 * COMPACT GLASS HUD PILL STYLES (Zero Overlap with #actionToggleBtn & Minimap)
 * ============================================================================ */
const GRIP_HUD_CSS = `
#gripPropBtn{
  position:absolute;right:294px;bottom:122px;height:26px;max-width:176px;
  display:flex;align-items:center;gap:5px;padding:4px 10px;
  border-radius:999px;border:1.3px solid rgba(255,194,218,.56);
  background:linear-gradient(135deg,rgba(22,22,46,.84),rgba(32,22,48,.78));
  backdrop-filter:blur(8px);color:#ffeef5;font-family:inherit;
  font-size:10px;font-weight:700;letter-spacing:.06em;line-height:1;
  text-shadow:0 1px 2px rgba(6,10,22,.92);
  box-shadow:0 3px 11px rgba(6,10,24,.44),0 0 10px rgba(255,168,204,.16),inset 0 0 0 1px rgba(255,214,232,.16);
  pointer-events:auto;cursor:pointer;user-select:none;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis;
  transition:transform .16s ease,border-color .2s ease,background .2s ease,box-shadow .22s ease,color .2s ease,opacity .18s ease;
  z-index:12;
}
#gripPropBtn:hover{
  transform:translateY(-1px) scale(1.025);
  border-color:rgba(255,218,162,.92);
  box-shadow:0 5px 14px rgba(6,10,24,.52),0 0 16px rgba(255,194,132,.36),inset 0 0 0 1px rgba(255,255,255,.24);
}
#gripPropBtn:active{transform:translateY(0) scale(.97)}
#gripPropBtn .gp-ico{font-size:11.5px;line-height:1;flex-shrink:0}
#gripPropBtn .gp-lbl{overflow:hidden;text-overflow:ellipsis}
#gripPropBtn kbd{
  display:inline-flex;align-items:center;justify-content:center;
  min-width:16px;height:16px;padding:0 4px;border-radius:4px;
  border:1px solid rgba(255,196,218,.68);background:rgba(14,16,32,.92);
  color:#ffd4e6;font-size:9px;font-weight:800;letter-spacing:0;text-shadow:none;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.16);flex-shrink:0;
}
#gripPropBtn.holding{
  border-color:rgba(244,214,136,.92);
  background:linear-gradient(135deg,rgba(54,38,20,.90),rgba(28,24,46,.86));
  color:#fff6dc;
  box-shadow:0 3px 14px rgba(6,10,24,.52),0 0 14px rgba(244,206,112,.38),inset 0 0 0 1px rgba(255,238,184,.24);
}
#gripPropBtn.holding kbd{
  border-color:#e8d4a2;background:linear-gradient(180deg,#f7ebd0,#dcc084);color:#151a2a;
}
#gripPropBtn.gp-hidden,
body.at-title #gripPropBtn,
body.aw-cinema-mode #gripPropBtn,
body.aw-skill-cinema #gripPropBtn,
body.aw-hero-cast #gripPropBtn,
body.aw-hud-zen #gripPropBtn,
body.on-sea #gripPropBtn,
body.at-helm #gripPropBtn,
body.on-deck #gripPropBtn,
body.driving-car #gripPropBtn,
body.aw-photo-mode #gripPropBtn{
  opacity:0!important;pointer-events:none!important;visibility:hidden!important;
}
@media(max-width:860px){
  #gripPropBtn{right:288px;max-width:132px;padding:3px 7px;font-size:9.5px}
}
`;

/* ============================================================================
 * FACTORY: createHandGripSystem({ THREE, scene, P, onToast, onHeal })
 * ============================================================================ */
export function createHandGripSystem(opts = {}) {
  const { THREE, scene, P, onToast, onHeal } = opts;

  let disposed = false;

  const disposablesGeo = [];
  const disposablesMat = [];
  const disposablesTex = [];

  function trackGeo(g) { disposablesGeo.push(g); return g; }
  function trackMat(m) { disposablesMat.push(m); return m; }

  // Root container — strictly invisible (0 DC!) whenever idle
  const root = THREE ? new THREE.Group() : null;
  if (root) {
    root.name = 'handGripPropsRoot';
    root.visible = false;
    if (scene && typeof scene.add === 'function') {
      scene.add(root);
    }
  }

  /* --------------------------------------------------------------------------
   * 1. BUILD ALL 10 LOW-DC PROCEDURAL 3D PROPS (Headless Safe)
   * -------------------------------------------------------------------------- */
  const propNodes = new Map();

  if (THREE && root) {
    const warmGlowTex = makeSoftGlowSpriteTex(
      THREE,
      'rgba(255,244,205,0.92)',
      'rgba(255,172,96,0.42)',
      'rgba(255,120,64,0)',
      disposablesTex
    );
    const cyanGlowTex = makeSoftGlowSpriteTex(
      THREE,
      'rgba(220,255,255,0.95)',
      'rgba(94,234,255,0.46)',
      'rgba(60,170,255,0)',
      disposablesTex
    );

    // 1. LANTERN — Sakura Lantern (carved wood cap/base, glowing sakura paper, brass ring, pendulum group)
    {
      const g = new THREE.Group();
      g.name = 'prop_lantern';
      g.visible = false;

      const brassMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xd8b25c, roughness: 0.34, metalness: 0.72
      }));
      const woodMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x3b1f18, roughness: 0.62, metalness: 0.12
      }));
      const paperTex = makeLanternPaperTex(THREE, disposablesTex);
      const paperMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffe8d8,
        map: paperTex,
        emissive: new THREE.Color(0xff9a58),
        emissiveIntensity: 0.75,
        roughness: 0.72,
        metalness: 0.02
      }));
      const candleMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0xfff0b0, transparent: true, opacity: 0.92
      }));
      const tasselMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xc93048, roughness: 0.78, metalness: 0.04
      }));

      // Top brass handle ring sits directly at (0,0,0) inside the right fingers
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.026, 0.0048, 8, 18)), brassMat);
      ring.rotation.y = HALF_PI;
      g.add(ring);

      const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0035, 0.0035, 0.044, 6)), brassMat);
      cord.position.y = -0.026;
      g.add(cord);

      // Pendulum pivot directly beneath carrying cord
      const swingGroup = new THREE.Group();
      swingGroup.name = 'lantern_pendulum';
      swingGroup.position.y = -0.048;
      g.add(swingGroup);

      const topCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.040, 0.064, 0.024, 12)), woodMat);
      topCap.position.y = -0.014;
      swingGroup.add(topCap);

      const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.062, 0.0042, 6, 16)), brassMat);
      collar.rotation.x = HALF_PI;
      collar.position.y = -0.026;
      swingGroup.add(collar);

      // Classic chochin bulbous paper profile via LatheGeometry
      const pts = [
        new THREE.Vector2(0.058, -0.228),
        new THREE.Vector2(0.084, -0.186),
        new THREE.Vector2(0.094, -0.128),
        new THREE.Vector2(0.086, -0.070),
        new THREE.Vector2(0.060, -0.026)
      ];
      const bodyGeo = trackGeo(new THREE.LatheGeometry(pts, 14));
      const body = new THREE.Mesh(bodyGeo, paperMat);
      swingGroup.add(body);

      const candle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.026, 8, 6)), candleMat);
      candle.position.y = -0.132;
      swingGroup.add(candle);

      const botCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.060, 0.036, 0.022, 12)), woodMat);
      botCap.position.y = -0.238;
      swingGroup.add(botCap);

      const tassel = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.014, 0.062, 8)), tasselMat);
      tassel.position.y = -0.278;
      swingGroup.add(tassel);

      const glowMat = trackMat(new THREE.SpriteMaterial({
        color: 0xffb86c,
        map: warmGlowTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.position.y = -0.13;
      glowSprite.scale.set(0.36, 0.36, 1);
      swingGroup.add(glowSprite);

      root.add(g);
      propNodes.set('lantern', {
        group: g,
        swingGroup,
        paperMat,
        glowMat,
        glowSprite
      });
    }

    // 2. COFFEE — Aether Iced Coffee (frosted iced latte cup, swirl, sleeve, domed lid & straw)
    {
      const g = new THREE.Group();
      g.name = 'prop_coffee';
      g.visible = false;

      const swirlTex = makeCoffeeSwirlTex(THREE, disposablesTex);
      const drinkMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff, map: swirlTex, roughness: 0.35, metalness: 0.02
      }));
      const cupMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xe6f8ff, roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0.38
      }));
      const sleeveMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xc99c68, roughness: 0.84, metalness: 0.04
      }));
      const lidMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xf4fbff, roughness: 0.20, metalness: 0.08, transparent: true, opacity: 0.56
      }));
      const strawMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x4de6d8, emissive: new THREE.Color(0x165e64), emissiveIntensity: 0.32, roughness: 0.32
      }));

      const drink = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.028, 0.122, 14)), drinkMat);
      drink.position.y = -0.004;
      g.add(drink);

      const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.031, 0.142, 14)), cupMat);
      cup.position.y = 0.0;
      g.add(cup);

      // Textured grip sleeve centered at y = 0 where fingers hold
      const sleeve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0405, 0.0365, 0.048, 14, 1, true)), sleeveMat);
      sleeve.position.y = -0.004;
      g.add(sleeve);

      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.042, 0.0032, 6, 16)), lidMat);
      rim.rotation.x = HALF_PI;
      rim.position.y = 0.071;
      g.add(rim);

      const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 12, 8, 0, TAU, 0, HALF_PI)), lidMat);
      dome.position.y = 0.071;
      dome.scale.y = 0.72;
      g.add(dome);

      const straw = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0036, 0.0036, 0.135, 8)), strawMat);
      straw.position.set(0.004, 0.095, 0.004);
      straw.rotation.z = -0.14;
      g.add(straw);

      root.add(g);
      propNodes.set('coffee', { group: g });
    }

    // Thin tumbler with a separate meniscus and polished rim.
    {
      const glass = createWaterGlass(THREE, trackGeo, trackMat);
      root.add(glass.group);
      propNodes.set('water', glass);
    }

    // 3. CROISSANT — Golden Butter Croissant (sculpted layered golden French crescent + napkin wrap)
    {
      const g = new THREE.Group();
      g.name = 'prop_croissant';
      g.visible = false;

      const pastryMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, roughness: 0.56, metalness: 0.04
      }));
      const napkinMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xf7efe0, roughness: 0.90, metalness: 0.0
      }));

      const crescent = new THREE.Mesh(trackGeo(buildCroissantGeometry(THREE)), pastryMat);
      crescent.rotation.set(0.16, 0.25, -0.18);
      g.add(crescent);

      // Crisp bakery parchment wrap around gripped base
      const napkin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.033, 0.046, 10, 1, true)), napkinMat);
      napkin.rotation.z = HALF_PI - 0.18;
      napkin.position.set(0.0, -0.002, 0.0);
      g.add(napkin);

      root.add(g);
      propNodes.set('croissant', { group: g });
    }

    // 4. UMBRELLA — Sakura Wagasa Parasol (bamboo pole + ribbed crimson-sakura-gold octagonal parasol)
    {
      const g = new THREE.Group();
      g.name = 'prop_umbrella';
      g.visible = false;

      const spinGroup = new THREE.Group();
      spinGroup.name = 'umbrella_spin';
      g.add(spinGroup);

      const bambooMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xc99c58, roughness: 0.52, metalness: 0.06
      }));
      const gripMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x2c1b1d, roughness: 0.72, metalness: 0.10
      }));
      const goldMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xe6be68, roughness: 0.34, metalness: 0.65
      }));
      const canopyTex = makeWagasaCanopyTex(THREE, disposablesTex);
      const canopyMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: canopyTex,
        roughness: 0.64,
        metalness: 0.04,
        side: THREE.DoubleSide
      }));

      // Bamboo pole (grip sits cleanly at y = 0)
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.010, 0.011, 1.06, 10)), bambooMat);
      pole.position.y = 0.39;
      spinGroup.add(pole);

      const gripWrap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0135, 0.0135, 0.14, 10)), gripMat);
      gripWrap.position.y = 0.0;
      spinGroup.add(gripWrap);

      const pommel = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.015, 8, 6)), goldMat);
      pommel.position.y = -0.14;
      spinGroup.add(pommel);

      // Octagonal/16-ribbed sakura canopy poised cleanly above character's head
      const canopy = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.58, 0.165, 16, 1, true)), canopyMat);
      canopy.position.y = 0.84;
      spinGroup.add(canopy);

      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.020, 0.046, 10)), gripMat);
      hub.position.y = 0.77;
      spinGroup.add(hub);

      const finial = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.026, 0.052, 8)), goldMat);
      finial.position.y = 0.945;
      spinGroup.add(finial);

      root.add(g);
      propNodes.set('umbrella', { group: g, spinGroup });
    }

    // 5. TORCH — Explorer Torch (iron-banded torch + flickering layered flame & rising embers)
    {
      const g = new THREE.Group();
      g.name = 'prop_torch';
      g.visible = false;

      const woodMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x5c3822, roughness: 0.78, metalness: 0.05
      }));
      const ironMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x383c44, roughness: 0.48, metalness: 0.72
      }));
      const coalMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x3a180d, emissive: new THREE.Color(0xff5214), emissiveIntensity: 1.4, roughness: 0.82
      }));
      const flameOuterMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0xff5a18, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      const flameMidMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0xffb636, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      const flameCoreMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0xfff6c8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
      }));

      const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.027, 0.017, 0.50, 10)), woodMat);
      handle.position.y = 0.10;
      g.add(handle);

      const gripBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.021, 0.12, 10)), ironMat);
      gripBand.position.y = 0.0;
      g.add(gripBand);

      const brazier = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.030, 0.092, 8)), ironMat);
      brazier.position.y = 0.34;
      g.add(brazier);

      const coal = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.036, 0)), coalMat);
      coal.position.y = 0.39;
      g.add(coal);

      const flameGroup = new THREE.Group();
      flameGroup.position.y = 0.405;
      g.add(flameGroup);

      const flameOuter = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.048, 0.175, 8)), flameOuterMat);
      flameOuter.position.y = 0.075;
      flameGroup.add(flameOuter);

      const flameMid = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.034, 0.132, 8)), flameMidMat);
      flameMid.position.y = 0.056;
      flameGroup.add(flameMid);

      const flameCore = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.022, 8, 6)), flameCoreMat);
      flameCore.position.y = 0.032;
      flameCore.scale.y = 1.6;
      flameGroup.add(flameCore);

      const haloMat = trackMat(new THREE.SpriteMaterial({
        color: 0xff9d44,
        map: warmGlowTex,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.position.y = 0.08;
      haloSprite.scale.set(0.42, 0.42, 1);
      flameGroup.add(haloSprite);

      // 4 pooled floating ember motes (zero GC!)
      const emberGeo = trackGeo(new THREE.OctahedronGeometry(0.0065, 0));
      const embers = [];
      for (let i = 0; i < 4; i++) {
        const emMat = trackMat(new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xffd268 : 0xff6e28,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        const em = new THREE.Mesh(emberGeo, emMat);
        flameGroup.add(em);
        embers.push({ mesh: em, mat: emMat, phase: i * 0.25 });
      }

      root.add(g);
      propNodes.set('torch', {
        group: g,
        flameGroup,
        flameOuter,
        flameMid,
        haloMat,
        haloSprite,
        embers
      });
    }

    // 6. BOKKEN — Martial Wooden Katana (carved oak wooden katana, cord tsuka & tsuba)
    {
      const g = new THREE.Group();
      g.name = 'prop_bokken';
      g.visible = false;

      const oakMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xc8955c, roughness: 0.46, metalness: 0.06
      }));
      const tsukaMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x222638, roughness: 0.82, metalness: 0.08
      }));
      const tsubaMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x4b2e1b, roughness: 0.54, metalness: 0.16
      }));
      const brassMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xdab45c, roughness: 0.34, metalness: 0.68
      }));

      // Cord-wrapped grip centered at (0,0,0)
      const tsuka = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0155, 0.0145, 0.24, 10)), tsukaMat);
      tsuka.scale.set(0.82, 1.0, 1.14);
      tsuka.position.y = 0.005;
      g.add(tsuka);

      const pommel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.015, 0.018, 10)), brassMat);
      pommel.scale.set(0.82, 1.0, 1.14);
      pommel.position.y = -0.118;
      g.add(pommel);

      const tsuba = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.011, 14)), tsubaMat);
      tsuba.scale.set(0.88, 1.0, 1.12);
      tsuba.position.y = 0.132;
      g.add(tsuba);

      const habaki = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.024, 0.036)), brassMat);
      habaki.position.y = 0.148;
      g.add(habaki);

      const blade = new THREE.Mesh(trackGeo(buildBokkenBladeGeometry(THREE)), oakMat);
      g.add(blade);

      root.add(g);
      propNodes.set('bokken', { group: g });
    }

    // 7. CRATE — Wooden Supply Crate (2H banded timber supply crate)
    {
      const g = new THREE.Group();
      g.name = 'prop_crate';
      g.visible = false;

      const plankTex = makeTimberPlankTex(THREE, '#a87644', '#5c3a1d', 'rgba(242,216,158,0.58)', disposablesTex);
      const plankMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff, map: plankTex, roughness: 0.78, metalness: 0.04
      }));
      const trimMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x764c27, roughness: 0.80, metalness: 0.05
      }));
      const ironMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x3b414c, roughness: 0.44, metalness: 0.72
      }));

      // Main plank body (0.36W x 0.28H x 0.30D)
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.356, 0.276, 0.296)), plankMat);
      g.add(body);

      // Top & bottom perimeter wood collars
      const topFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.382, 0.036, 0.322)), trimMat);
      topFrame.position.y = 0.128;
      g.add(topFrame);

      const botFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.382, 0.036, 0.322)), trimMat);
      botFrame.position.y = -0.128;
      g.add(botFrame);

      // Iron corner straps (2 crossed reinforcement bands)
      const bandA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.388, 0.024, 0.328)), ironMat);
      bandA.position.y = 0.072;
      g.add(bandA);

      const bandB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.388, 0.024, 0.328)), ironMat);
      bandB.position.y = -0.072;
      g.add(bandB);

      root.add(g);
      propNodes.set('crate', { group: g });
    }

    // 8. BARREL — Starlight Port Barrel (2H curved coopered oak barrel + iron hoops)
    {
      const g = new THREE.Group();
      g.name = 'prop_barrel';
      g.visible = false;

      const staveTex = makeTimberPlankTex(THREE, '#8d5b32', '#472a13', 'rgba(130,224,255,0.45)', disposablesTex);
      const oakMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff, map: staveTex, roughness: 0.72, metalness: 0.05
      }));
      const ironMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x353a44, roughness: 0.42, metalness: 0.76
      }));
      const brassMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xdcb45c, roughness: 0.34, metalness: 0.72
      }));

      // Coopered bulging cask via LatheGeometry
      const caskPts = [
        new THREE.Vector2(0.0, -0.185),
        new THREE.Vector2(0.142, -0.185),
        new THREE.Vector2(0.168, -0.112),
        new THREE.Vector2(0.184, 0.0),
        new THREE.Vector2(0.168, 0.112),
        new THREE.Vector2(0.142, 0.185),
        new THREE.Vector2(0.0, 0.185)
      ];
      const cask = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(caskPts, 16)), oakMat);
      g.add(cask);

      // 4 forged iron hoops hugging the curved barrel belly
      const hoopSpecs = [
        [0.149, 0.148],
        [0.179, 0.062],
        [0.179, -0.062],
        [0.149, -0.148]
      ];
      for (let i = 0; i < hoopSpecs.length; i++) {
        const [r, hy] = hoopSpecs[i];
        const hoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(r, 0.0075, 6, 20)), ironMat);
        hoop.rotation.x = HALF_PI;
        hoop.position.y = hy;
        g.add(hoop);
      }

      // Brass harbor tap plug on front
      const bung = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.011, 0.028, 8)), brassMat);
      bung.rotation.x = HALF_PI;
      bung.position.set(0, 0.015, 0.184);
      g.add(bung);

      root.add(g);
      propNodes.set('barrel', { group: g });
    }

    // 9. CRYSTAL ORB — Astral Crystal Orb (2H luminous cyan-gold Aether orb + orbiting starlight halo)
    {
      const g = new THREE.Group();
      g.name = 'prop_crystal_orb';
      g.visible = false;

      const shellMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x62eeff,
        emissive: new THREE.Color(0x1db8e8),
        emissiveIntensity: 0.92,
        roughness: 0.16,
        metalness: 0.18,
        flatShading: true,
        transparent: true,
        opacity: 0.84
      }));
      const coreMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0xfff0b4
      }));
      const ringGoldMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xf4cf76,
        emissive: new THREE.Color(0xe0a238),
        emissiveIntensity: 0.65,
        roughness: 0.24,
        metalness: 0.82
      }));
      const ringCyanMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0x9cf6ff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));

      const shell = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.112, 1)), shellMat);
      g.add(shell);

      const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.052, 0)), coreMat);
      g.add(core);

      const ringA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.158, 0.0042, 8, 32)), ringGoldMat);
      ringA.rotation.x = 1.08;
      g.add(ringA);

      const ringB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.188, 0.0032, 6, 32)), ringCyanMat);
      ringB.rotation.set(0.54, 0.42, 0.86);
      g.add(ringB);

      const starGroup = new THREE.Group();
      const starGeo = trackGeo(new THREE.OctahedronGeometry(0.011, 0));
      const starMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff6d2 }));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        const st = new THREE.Mesh(starGeo, starMat);
        st.position.set(Math.cos(a) * 0.172, Math.sin(a * 2) * 0.045, Math.sin(a) * 0.172);
        starGroup.add(st);
      }
      g.add(starGroup);

      const auraMat = trackMat(new THREE.SpriteMaterial({
        color: 0x76f2ff,
        map: cyanGlowTex,
        transparent: true,
        opacity: 0.50,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const auraSprite = new THREE.Sprite(auraMat);
      auraSprite.scale.set(0.46, 0.46, 1);
      g.add(auraSprite);

      root.add(g);
      propNodes.set('crystal_orb', {
        group: g,
        shell,
        shellMat,
        core,
        ringA,
        ringB,
        starGroup,
        auraMat,
        auraSprite
      });
    }
  }

  /* --------------------------------------------------------------------------
   * 2. PRE-ALLOCATED STATE & SCRATCH VECTORS (ZERO GC IN update()!)
   * -------------------------------------------------------------------------- */
  const holdPose = {
    active: false,
    propId: null,
    kind: null,
    hand: null,
    blend: 0,
    reachT: 0,
    useT: 0,
    swayX: 0,
    swayZ: 0,
    gestureR: 'relax',
    gestureL: 'relax'
  };

  if (P && typeof P === 'object') {
    P.holdPose = holdPose;
  }

  let selectedProp = null;   // Prop the player wants held (preserved across combatBusy yield)
  let visualProp = null;     // Prop currently visible (stays set during smooth drop ease-out)
  let rawBlend = 0;          // Linear 0..1 transition progress
  let dropping = false;
  let yielded = false;
  let hiddenByCtx = false;
  let posInitialized = false;

  // Use-prop animation state
  let useActive = false;
  let useTimer = 0, walkPhase = 0;
  const drinkIK = THREE ? createLimbIK(THREE) : null;
  let useDur = 0;
  let lastHealT = -99;
  let clockT = 0;

  // Manual hand gesture state
  let manualGesture = null;
  let manualGestureTimer = 0;
  let ownedSignR = false;
  let ownedSignL = false;

  // Avatar weapon-hide coordination
  let lastAvatar = null;
  let weaponHiddenByUs = false;

  // Real damped pendulum physics for lantern & locomotion sway inertia
  let pendPitch = 0;
  let pendRoll = 0;
  let pendVelPitch = 0;
  let pendVelRoll = 0;
  let prevPosX = 0;
  let prevPosZ = 0;
  let prevVelX = 0;
  let prevVelZ = 0;
  let hasPrevPos = false;
  let swayX = 0;
  let swayZ = 0;
  let umbrellaSpin = 0;

  // Scratch Three.js math objects (pre-allocated once — ZERO runtime GC!)
  const _posR = THREE ? new THREE.Vector3() : null;
  const _posL = THREE ? new THREE.Vector3() : null;
  const _targetPos = THREE ? new THREE.Vector3() : null;
  const _curPos = THREE ? new THREE.Vector3() : null;
  const _offsetVec = THREE ? new THREE.Vector3() : null;
  const _targetQuat = THREE ? new THREE.Quaternion() : null;
  const _curQuat = THREE ? new THREE.Quaternion() : null;
  const _socketQuat = THREE ? new THREE.Quaternion() : null;
  const _euler = THREE ? new THREE.Euler(0, 0, 0, 'YXZ') : null;

  /* --------------------------------------------------------------------------
   * 3. COMPACT NON-OVERLAPPING HUD PILL (#gripPropBtn, Headless Safe!)
   * -------------------------------------------------------------------------- */
  let styleEl = null;
  let pillBtn = null;
  let pillIcoEl = null;
  let pillLblEl = null;
  let uiDirty = true;
  const domCleanups = [];

  function syncPillUI() {
    if (!pillBtn) return;
    uiDirty = false;
    const isHeld = Boolean(selectedProp);
    pillBtn.classList.toggle('holding', isHeld);
    pillBtn.classList.toggle('gp-hidden', hiddenByCtx);
    if (pillIcoEl) {
      pillIcoEl.textContent = isHeld ? selectedProp.icon : '✋';
    }
    if (pillLblEl) {
      pillLblEl.textContent = isHeld ? selectedProp.shortName : 'Hold Prop';
    }
    pillBtn.title = isHeld
      ? `${selectedProp.name} — Click / [\`] cycle prop · Right-click / [0] drop`
      : 'Hold Props & Gestures (` / [ / ] cycle · 0 drop)';
  }

  if (typeof document !== 'undefined' && document.body) {
    styleEl = document.getElementById('handGripStyles');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'handGripStyles';
      styleEl.textContent = GRIP_HUD_CSS;
      (document.head || document.body).appendChild(styleEl);
    }

    const mountHost = document.getElementById('hud') || document.body;
    pillBtn = document.createElement('button');
    pillBtn.type = 'button';
    pillBtn.id = 'gripPropBtn';
    pillBtn.setAttribute('aria-label', 'Hold 3D prop');

    pillIcoEl = document.createElement('span');
    pillIcoEl.className = 'gp-ico';
    pillIcoEl.textContent = '✋';

    pillLblEl = document.createElement('span');
    pillLblEl.className = 'gp-lbl';
    pillLblEl.textContent = 'Hold Prop';

    const kbdEl = document.createElement('kbd');
    kbdEl.textContent = '`';

    pillBtn.appendChild(pillIcoEl);
    pillBtn.appendChild(pillLblEl);
    pillBtn.appendChild(kbdEl);

    const stopEvt = (e) => e.stopPropagation();
    const onPillClick = (e) => {
      e.stopPropagation();
      cycleProp(1);
      pillBtn.blur();
    };
    const onPillContext = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (selectedProp) dropProp();
      pillBtn.blur();
    };

    pillBtn.addEventListener('mousedown', stopEvt);
    pillBtn.addEventListener('mouseup', stopEvt);
    pillBtn.addEventListener('click', onPillClick);
    pillBtn.addEventListener('contextmenu', onPillContext);
    domCleanups.push(() => {
      pillBtn.removeEventListener('mousedown', stopEvt);
      pillBtn.removeEventListener('mouseup', stopEvt);
      pillBtn.removeEventListener('click', onPillClick);
      pillBtn.removeEventListener('contextmenu', onPillContext);
    });

    mountHost.appendChild(pillBtn);
    syncPillUI();
  }

  /* --------------------------------------------------------------------------
   * 4. INTERNAL VISIBILITY, SIGN & WEAPON COORDINATION HELPERS
   * -------------------------------------------------------------------------- */
  function showOnlyProp(propId) {
    if (!root) return;
    if (!propId) {
      root.visible = false;
      propNodes.forEach((n) => { n.group.visible = false; });
      return;
    }
    let found = false;
    propNodes.forEach((n, id) => {
      const match = id === propId;
      n.group.visible = match;
      if (match) found = true;
    });
    root.visible = found && !hiddenByCtx;
  }

  function releaseOwnedSigns() {
    if (!P) return;
    if (ownedSignR) {
      P.handSignR = null;
      ownedSignR = false;
    }
    if (ownedSignL) {
      P.handSignL = null;
      ownedSignL = false;
    }
  }

  function syncPlayerHandSigns(activeProp, isDropping, curBlend, isYielded) {
    if (!P) return;
    if (isYielded) {
      releaseOwnedSigns();
      return;
    }

    if (activeProp && curBlend > 0.01) {
      if (isDropping) {
        const dropSign = curBlend > 0.35 ? 'open' : 'relax';
        P.handSignR = dropSign;
        ownedSignR = true;
        if (activeProp.hand === 'both') {
          P.handSignL = dropSign;
          ownedSignL = true;
        } else if (manualGesture) {
          P.handSignL = manualGesture;
          ownedSignL = true;
        } else if (ownedSignL) {
          P.handSignL = null;
          ownedSignL = false;
        }
        holdPose.gestureR = dropSign;
        holdPose.gestureL = activeProp.hand === 'both' ? dropSign : (manualGesture || 'relax');
      } else {
        // Reach -> open/pinch -> settle into target grip smoothly
        const gR = curBlend < 0.25 ? 'open' : activeProp.gestureR;
        const gL = activeProp.hand === 'both'
          ? (curBlend < 0.25 ? 'open' : activeProp.gestureL)
          : (manualGesture || activeProp.gestureL);

        P.handSignR = gR;
        ownedSignR = true;
        if (activeProp.hand === 'both' || manualGesture) {
          P.handSignL = gL;
          ownedSignL = true;
        } else if (ownedSignL) {
          P.handSignL = null;
          ownedSignL = false;
        }
        holdPose.gestureR = gR;
        holdPose.gestureL = gL;
      }
      return;
    }

    if (manualGesture) {
      P.handSignR = manualGesture;
      ownedSignR = true;
      const leftSign = (manualGesture === 'point' || manualGesture === 'void') ? 'relax' : manualGesture;
      P.handSignL = leftSign;
      ownedSignL = true;
      holdPose.gestureR = manualGesture;
      holdPose.gestureL = leftSign;
      return;
    }

    releaseOwnedSigns();
    holdPose.gestureR = 'relax';
    holdPose.gestureL = 'relax';
  }

  function clearHoldPoseToIdle() {
    holdPose.active = false;
    holdPose.propId = null;
    holdPose.kind = null;
    holdPose.hand = null;
    holdPose.blend = 0;
    holdPose.reachT = 0;
    holdPose.useT = 0;
    holdPose.swayX = 0;
    holdPose.swayZ = 0;
    holdPose.gestureR = manualGesture || 'relax';
    holdPose.gestureL = manualGesture && manualGesture !== 'point' && manualGesture !== 'void'
      ? manualGesture
      : 'relax';
  }

  function syncAvatarWeaponVisibility(avatar, shouldHide) {
    if (avatar !== lastAvatar) {
      if (lastAvatar && weaponHiddenByUs && typeof lastAvatar.setWeaponHiddenForProp === 'function') {
        try { lastAvatar.setWeaponHiddenForProp(false); } catch (_) {}
      }
      lastAvatar = avatar || null;
      weaponHiddenByUs = false;
      posInitialized = false;
    }
    if (lastAvatar && typeof lastAvatar.setWeaponHiddenForProp === 'function') {
      if (shouldHide && !weaponHiddenByUs) {
        try { lastAvatar.setWeaponHiddenForProp(true); } catch (_) {}
        weaponHiddenByUs = true;
      } else if (!shouldHide && weaponHiddenByUs) {
        try { lastAvatar.setWeaponHiddenForProp(false); } catch (_) {}
        weaponHiddenByUs = false;
      }
    }
  }

  function countVisibleMeshes() {
    if (!root || !root.visible) return 0;
    let count = 0;
    root.traverse((obj) => {
      if (obj === root) return;
      if ((obj.isMesh || obj.isSprite) && obj.visible) {
        let p = obj.parent;
        let vis = true;
        while (p && p !== root) {
          if (!p.visible) { vis = false; break; }
          p = p.parent;
        }
        if (vis) count++;
      }
    });
    return count;
  }

  /* --------------------------------------------------------------------------
   * 5. PUBLIC API METHODS
   * -------------------------------------------------------------------------- */
  function equipProp(propId) {
    if (disposed) return false;
    if (propId === null || propId === '' || propId === 'none') {
      dropProp();
      return true;
    }
    const def = PROP_MAP.get(propId);
    if (!def) return false;

    const wasSame = selectedProp && selectedProp.id === def.id && !dropping;
    selectedProp = def;
    visualProp = def;
    dropping = false;
    useActive = false;
    useTimer = 0;
    useDur = 0;

    if (!wasSame) {
      // Smooth reach-to-settle ramp from 0 (or quick dip when swapping props)
      rawBlend = rawBlend > 0.24 ? 0.20 : 0.0;
      posInitialized = false;
      pendPitch = 0;
      pendRoll = 0;
      pendVelPitch = 0;
      pendVelRoll = 0;
    }

    holdPose.active = true;
    holdPose.propId = def.id;
    holdPose.kind = def.poseKind;
    holdPose.hand = def.hand;
    holdPose.blend = cubicEase(Math.max(rawBlend, 0.02));
    holdPose.reachT = holdPose.blend;
    holdPose.useT = 0;
    holdPose.gestureR = def.gestureR;
    holdPose.gestureL = def.gestureL;
    if (P && typeof P === 'object') {
      P.holdPose = holdPose;
    }

    showOnlyProp(yielded || hiddenByCtx ? null : def.id);
    syncPlayerHandSigns(def, false, Math.max(rawBlend, 0.30), yielded);

    if (typeof onToast === 'function' && !wasSame) {
      onToast(`${def.icon} Equipped ${def.name}`);
    }

    uiDirty = true;
    syncPillUI();
    return true;
  }

  function cycleProp(dir = 1) {
    if (disposed) return null;
    const step = dir < 0 ? -1 : 1;
    const n = HOLDABLE_PROPS.length;
    let nextIdx = 0;
    if (!selectedProp) {
      nextIdx = step > 0 ? 0 : n - 1;
    } else {
      let curIdx = -1;
      for (let i = 0; i < n; i++) {
        if (HOLDABLE_PROPS[i].id === selectedProp.id) { curIdx = i; break; }
      }
      nextIdx = ((curIdx + step) % n + n) % n;
    }
    const target = HOLDABLE_PROPS[nextIdx];
    equipProp(target.id);
    return target;
  }

  function dropProp(dropOpts = {}) {
    if (disposed) return false;
    if (!selectedProp && !dropping) return false;

    const immediate = Boolean(dropOpts && (dropOpts.immediate || dropOpts.instant));
    const silent = Boolean(dropOpts && dropOpts.silent);

    selectedProp = null;
    useActive = false;
    useTimer = 0;
    useDur = 0;

    if (immediate || rawBlend <= 0.015 || yielded) {
      rawBlend = 0;
      dropping = false;
      visualProp = null;
      yielded = false;
      posInitialized = false;
      showOnlyProp(null);
      clearHoldPoseToIdle();
      syncPlayerHandSigns(null, false, 0, false);
      syncAvatarWeaponVisibility(lastAvatar, false);
    } else {
      dropping = true;
      syncPlayerHandSigns(visualProp, true, rawBlend, false);
    }

    if (typeof onToast === 'function' && !silent) {
      onToast('✋ Dropped prop');
    }

    uiDirty = true;
    syncPillUI();
    return true;
  }

  function useHeldProp() {
    if (disposed || !selectedProp || dropping || yielded) return false;
    if (useActive && (selectedProp.id === 'water' || selectedProp.id === 'coffee')) return false;

    useActive = true;
    useTimer = 0;
    useDur = selectedProp.useDur || 0.90;

    if (selectedProp.id === 'lantern') {
      pendVelRoll += 2.8;
      pendVelPitch += 1.6;
      if (typeof onToast === 'function') onToast('🏮 Swinging Sakura Lantern');
    } else if (selectedProp.id === 'water') {
      if (typeof onToast === 'function') onToast('Drinking water');
    } else if (selectedProp.id === 'coffee') {
      if (typeof onHeal === 'function' && (clockT - lastHealT) >= HEAL_COOLDOWN) {
        lastHealT = clockT;
        onHeal(selectedProp.healRatio || 0.08);
      }
      if (typeof onToast === 'function') onToast('☕ Sipping Aether Iced Coffee!');
    } else if (selectedProp.id === 'croissant') {
      if (typeof onHeal === 'function' && (clockT - lastHealT) >= HEAL_COOLDOWN) {
        lastHealT = clockT;
        onHeal(selectedProp.healRatio || 0.10);
      }
      if (typeof onToast === 'function') onToast('🥐 Enjoying Golden Butter Croissant!');
    } else if (selectedProp.id === 'umbrella') {
      if (typeof onToast === 'function') onToast('☂️ Twirling Sakura Wagasa Parasol');
    } else if (selectedProp.id === 'torch') {
      if (typeof onToast === 'function') onToast('🔥 Raising Explorer Torch high!');
    } else if (selectedProp.id === 'bokken') {
      if (typeof onToast === 'function') onToast('🗡️ Flourishing Martial Wooden Katana!');
    } else if (selectedProp.id === 'crystal_orb') {
      if (typeof onToast === 'function') onToast('🔮 Astral Crystal Orb resonates!');
    } else if (selectedProp.id === 'crate' || selectedProp.id === 'barrel') {
      if (typeof onToast === 'function') onToast(`${selectedProp.icon} Shifting ${selectedProp.shortName}`);
    }

    return true;
  }

  function setHandGesture(gestureInput, duration) {
    if (disposed) return false;
    const gestureId = typeof gestureInput === 'object' && gestureInput ? gestureInput.id : gestureInput;
    if (!gestureId || !GESTURE_SET.has(gestureId)) return false;

    const dur = (duration === undefined || duration === null)
      ? (gestureId === 'relax' ? 0.45 : 3.2)
      : (Number.isFinite(duration) ? Math.max(0, duration) : 3.2);

    if (gestureId === 'relax' && dur === 0) {
      manualGesture = null;
      manualGestureTimer = 0;
    } else {
      manualGesture = gestureId;
      manualGestureTimer = dur;
    }
    syncPlayerHandSigns(visualProp, dropping, cubicEase(rawBlend), yielded);

    if (typeof onToast === 'function' && GESTURE_LABELS[gestureId]) {
      onToast(`Hand gesture: ${GESTURE_LABELS[gestureId]}`);
    }
    return true;
  }

  function isHolding() {
    return Boolean(selectedProp);
  }

  function getHeldProp() {
    return selectedProp;
  }

  function getActiveHoldPose() {
    return holdPose.active ? holdPose : null;
  }

  function getState() {
    return {
      holding: Boolean(selectedProp),
      propId: selectedProp ? selectedProp.id : null,
      prop: selectedProp,
      poseKind: holdPose.active ? holdPose.kind : null,
      hand: holdPose.active ? holdPose.hand : null,
      blend: holdPose.blend,
      reachT: holdPose.reachT,
      useT: holdPose.useT,
      yielded,
      dropping,
      handGesture: manualGesture,
      gestureR: holdPose.gestureR,
      gestureL: holdPose.gestureL
    };
  }

  function getStats() {
    const visibleMeshes = countVisibleMeshes();
    return {
      holding: Boolean(selectedProp),
      propId: selectedProp ? selectedProp.id : null,
      propName: selectedProp ? selectedProp.name : null,
      poseKind: holdPose.active ? holdPose.kind : null,
      hand: holdPose.active ? holdPose.hand : null,
      blend: holdPose.blend,
      reachT: holdPose.reachT,
      useT: holdPose.useT,
      yielded,
      dropping,
      handGesture: manualGesture,
      visibleMeshes,
      drawCalls: visibleMeshes,
      rootVisible: Boolean(root && root.visible),
      propCount: HOLDABLE_PROPS.length,
      gestureCount: HAND_GESTURE_PRESETS.length,
      pendulumPitch: pendPitch,
      pendulumRoll: pendRoll,
      disposed
    };
  }

  /* --------------------------------------------------------------------------
   * 6. PER-FRAME ZERO-GC UPDATE (Palm Tracking, Pendulum Physics, Yield/Restore)
   * -------------------------------------------------------------------------- */
  function update(dt, t, ctx = {}) {
    if (disposed) return;

    const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.08) : 0;
    const safeT = Number.isFinite(t) ? t : (clockT + safeDt);
    clockT = safeT;

    const avatar = ctx.avatar || null;
    const hero = ctx.hero || null;
    const playerPos = ctx.playerPos || (P && P.pos) || null;
    const ppx = playerPos && Number.isFinite(playerPos.x) ? playerPos.x : 0;
    const ppy = playerPos && Number.isFinite(playerPos.y) ? playerPos.y : 0;
    const ppz = playerPos && Number.isFinite(playerPos.z) ? playerPos.z : 0;
    const face = finiteOr(ctx.playerFace, finiteOr(P && P.face, 0));
    const speed = Math.max(0, finiteOr(ctx.speed, finiteOr(P && P.speed, 0)));
    const turnRate = clamp(finiteOr(ctx.turnRate, 0), -12, 12);
    const night = clamp(finiteOr(ctx.night, 0), 0, 1);
    const nextHidden = Boolean(ctx.hidden);

    if (nextHidden !== hiddenByCtx) {
      hiddenByCtx = nextHidden;
      uiDirty = true;
    }

    const pCombatBusy = Boolean(
      P && (
        P.dead ||
        P.atk > 0 || P.spin > 0 || P.wave > 0 ||
        P.ult > 0 || P.skyUlt > 0 || P.exSkillT > 0 ||
        P.flying || P.swimming || P.gliding || P.climbing
      )
    );
    const combatBusy = Boolean(ctx.combatBusy) || pCombatBusy;

    // Step manual hand gesture timer
    if (manualGesture && manualGestureTimer > 0) {
      manualGestureTimer -= safeDt;
      if (manualGestureTimer <= 0) {
        manualGesture = null;
        manualGestureTimer = 0;
      }
    }

    // Track player horizontal velocity & acceleration (zero GC)
    const sinF = Math.sin(face);
    const cosF = Math.cos(face);
    let accFwd = 0;
    let accRight = 0;
    if (hasPrevPos && safeDt > 1e-4) {
      const vx = clamp((ppx - prevPosX) / safeDt, -25, 25);
      const vz = clamp((ppz - prevPosZ) / safeDt, -25, 25);
      const ax = clamp((vx - prevVelX) / safeDt, -30, 30);
      const az = clamp((vz - prevVelZ) / safeDt, -30, 30);
      // Forward = (sinF, 0, cosF); Character Right = (-cosF, 0, sinF)
      accFwd = ax * sinF + az * cosF;
      accRight = ax * (-cosF) + az * sinF;
      prevVelX = vx;
      prevVelZ = vz;
    }
    prevPosX = ppx;
    prevPosZ = ppz;
    hasPrevPos = true;

    // Determine target blend & yield state
    const wasYielded = yielded;
    if (selectedProp) {
      if (combatBusy) {
        yielded = true;
        useActive = false;
        useTimer = 0;
        rawBlend = clamp(rawBlend - safeDt / YIELD_DUR, 0, 1);
      } else {
        if (wasYielded) {
          posInitialized = false;
        }
        yielded = false;
        visualProp = selectedProp;
        dropping = false;
        rawBlend = clamp(rawBlend + safeDt / EQUIP_DUR, 0, 1);
      }
    } else if (dropping && visualProp) {
      yielded = false;
      rawBlend = clamp(rawBlend - safeDt / DROP_DUR, 0, 1);
      if (rawBlend <= 0.001) {
        rawBlend = 0;
        dropping = false;
        visualProp = null;
        posInitialized = false;
      }
    } else {
      yielded = false;
      rawBlend = 0;
      visualProp = null;
    }

    const blend = cubicEase(rawBlend);

    // Weapon hide coordination: keep weapon hidden through smooth drop fade-out,
    // and immediately restore on combatBusy or once prop finishes releasing
    const shouldHideWeapon = Boolean(
      (selectedProp || dropping) && !combatBusy && !hiddenByCtx && rawBlend > 0.08
    );
    syncAvatarWeaponVisibility(avatar, shouldHideWeapon);

    // If completely idle or fully yielded, enforce strictly 0 DC & clean state
    const activeProp = visualProp;
    if (!activeProp || blend <= 0.001) {
      showOnlyProp(null);
      clearHoldPoseToIdle();
      syncPlayerHandSigns(null, false, 0, combatBusy);
      if (uiDirty) syncPillUI();
      return;
    }

    // Step use-prop animation bell curve
    const drink = activeProp.id === 'water' || activeProp.id === 'coffee';
    let useT = 0, tilt = 0;
    if (useActive && useDur > 0 && !dropping && !yielded) {
      useTimer += safeDt;
      if (useTimer >= useDur) {
        useActive = false;
        useTimer = 0;
        useT = 0;
      } else {
        const phase = useTimer / useDur;
        useT = drink ? ease(0, 0.39, phase) * (1 - ease(0.64, 1, phase)) : smoothBell(phase);
        if (drink) tilt = ease(0.30, 0.52, phase) * (1 - ease(0.59, 0.78, phase));
      }
    }

    // Smooth locomotion sway inertia (feeds Track 1 & Track 2 carry/lantern wrist bounce!)
    walkPhase = (walkPhase + safeDt * (6.2 + 3.2 * ease(2.6, 6, speed))) % TAU;
    const walkAmp = clamp(speed / 7.2, 0, 1);
    const targetSwayX = clamp(
      -turnRate * 0.075 + Math.sin(walkPhase) * 0.08 * walkAmp,
      -0.45,
      0.45
    );
    const targetSwayZ = clamp(
      -accFwd * 0.022 + Math.cos(walkPhase * 2.0) * 0.055 * walkAmp,
      -0.45,
      0.45
    );
    const swayAlpha = 1 - Math.exp(-9.0 * safeDt);
    swayX += (targetSwayX - swayX) * swayAlpha;
    swayZ += (targetSwayZ - swayZ) * swayAlpha;

    // Populate pre-allocated P.holdPose in-place (ZERO GC!)
    holdPose.active = true;
    holdPose.propId = activeProp.id;
    holdPose.kind = activeProp.poseKind;
    holdPose.hand = activeProp.hand;
    holdPose.blend = blend;
    holdPose.reachT = blend;
    holdPose.useT = useT;
    holdPose.swayX = swayX;
    holdPose.swayZ = swayZ;
    if (P && typeof P === 'object') {
      P.holdPose = holdPose;
    }

    syncPlayerHandSigns(activeProp, dropping, blend, yielded);

    // Show ONLY the active prop (or hide all when ctx.hidden === true)
    if (hiddenByCtx) {
      showOnlyProp(null);
      if (uiDirty) syncPillUI();
      return;
    }
    showOnlyProp(activeProp.id);

    const node = propNodes.get(activeProp.id);
    if (!node || !THREE) {
      if (uiDirty) syncPillUI();
      return;
    }

    /* ------------------------------------------------------------------------
     * 6A. ZERO-LAG PALM SOCKET TRACKING (1H right palm / 2H midpoint cradle)
     * ------------------------------------------------------------------------ */
    const socketR = (avatar && typeof avatar.getHandSocket === 'function' && avatar.getHandSocket('right'))
      || (hero && typeof hero.getHandSocket === 'function' && hero.getHandSocket('right'))
      || null;
    const socketL = (avatar && typeof avatar.getHandSocket === 'function' && avatar.getHandSocket('left'))
      || (hero && typeof hero.getHandSocket === 'function' && hero.getHandSocket('left'))
      || null;

    // The palm socket is the end of the forearm + wrist chain. Solve
    // against the current head, so the rim follows seated and moving rigs.
    if (drink && socketR?.parent && drinkIK && blend > 0.001 && !yielded) {
      const bones = avatar?.hb;
      const head = bones ? bones.head : hero?.head;
      const upper = bones ? bones.rightUpperArm : hero?.arm?.[0]?.sh;
      const lower = bones ? bones.rightLowerArm : hero?.arm?.[0]?.el;
      if (head?.parent && upper?.parent && lower?.parent) {
        poseDrink(drinkIK, head, upper, lower, socketR, sinF, cosF, useT, tilt, blend, !!bones, activeProp.id === 'coffee');
        avatar?.vrm?.humanoid?.update?.();
      }
    }

    let hasR = false;
    let hasL = false;

    if (socketR && typeof socketR.getWorldPosition === 'function') {
      if (typeof socketR.updateWorldMatrix === 'function') {
        socketR.updateWorldMatrix(true, false);
      }
      socketR.getWorldPosition(_posR);
      if (Number.isFinite(_posR.x) && Number.isFinite(_posR.y) && Number.isFinite(_posR.z)) {
        hasR = true;
      }
    }
    if (socketL && typeof socketL.getWorldPosition === 'function') {
      if (typeof socketL.updateWorldMatrix === 'function') {
        socketL.updateWorldMatrix(true, false);
      }
      socketL.getWorldPosition(_posL);
      if (Number.isFinite(_posL.x) && Number.isFinite(_posL.y) && Number.isFinite(_posL.z)) {
        hasL = true;
      }
    }

    // Character-aligned basis vectors: forward = (sinF, 0, cosF), right = (-cosF, 0, sinF)
    const rightX = -cosF;
    const rightZ = sinF;

    if (activeProp.hand === 'both') {
      if (hasR && hasL) {
        _targetPos.set(
          (_posR.x + _posL.x) * 0.5,
          (_posR.y + _posL.y) * 0.5,
          (_posR.z + _posL.z) * 0.5
        );
      } else if (hasR) {
        _targetPos.set(_posR.x - rightX * 0.16, _posR.y, _posR.z - rightZ * 0.16);
      } else if (hasL) {
        _targetPos.set(_posL.x + rightX * 0.16, _posL.y, _posL.z + rightZ * 0.16);
      } else {
        // Clean anatomical chest-front fallback when no hand sockets exist
        const fbFwd = activeProp.minFwd || 0.32;
        const fbY = activeProp.poseKind === 'orb' ? 1.14 : 1.04;
        _targetPos.set(ppx + sinF * fbFwd, ppy + fbY, ppz + cosF * fbFwd);
      }

      // Chest-front safety clamp (prevents clipping into torso on avatars with short arms!)
      const relX = _targetPos.x - ppx;
      const relZ = _targetPos.z - ppz;
      const horizDistSq = relX * relX + relZ * relZ;
      const minFwd = activeProp.minFwd || 0.28;
      if (horizDistSq < 0.81) {
        const fwdProj = relX * sinF + relZ * cosF;
        if (fwdProj < minFwd) {
          const push = minFwd - fwdProj;
          _targetPos.x += sinF * push;
          _targetPos.z += cosF * push;
        }
      }

      // Compute natural dual-hand yaw + gentle lateral roll from R->L hand line
      let carryYaw = face;
      let carryRoll = swayX * 0.24;
      if (hasR && hasL) {
        const dx = _posL.x - _posR.x; // points character-left (+cosF, -sinF)
        const dy = _posL.y - _posR.y;
        const dz = _posL.z - _posR.z;
        const span = Math.hypot(dx, dz);
        if (span > 0.08) {
          // Cross(up, left) = forward -> (-dz, dx)
          carryYaw = Math.atan2(-dz, dx);
          carryRoll = clamp(Math.atan2(dy, span), -0.32, 0.32) + swayX * 0.18;
        }
      }

      // Per-2H-prop micro-motion (heft bounce or crystal hover)
      const gOff = activeProp.gripOffset;
      let extraY = gOff[1];
      let extraPitch = swayZ * 0.22;
      if (activeProp.poseKind === 'carry') {
        extraY += useT * 0.065 + Math.sin(walkPhase) ** 2 * 0.014 * walkAmp;
        extraPitch -= useT * 0.12;
      } else if (activeProp.poseKind === 'orb') {
        extraY += Math.sin(safeT * 3.1) * 0.014 + useT * 0.045;
      }

      _targetPos.x += sinF * gOff[2] + rightX * gOff[0];
      _targetPos.y += extraY;
      _targetPos.z += cosF * gOff[2] + rightZ * gOff[0];

      _euler.set(extraPitch, carryYaw, carryRoll, 'YXZ');
      _targetQuat.setFromEuler(_euler);
    } else {
      // 1H Right-Hand Prop
      if (hasR) {
        _targetPos.copy(_posR);
      } else {
        // Clean anatomical right-hand fallback when no socket is attached
        const fbFwd = activeProp.poseKind === 'lantern' ? 0.34 : (activeProp.poseKind === 'umbrella' ? 0.16 : 0.28);
        const fbRight = activeProp.poseKind === 'umbrella' ? 0.26 : 0.22;
        const fbY = activeProp.poseKind === 'lantern' ? 1.24 : (activeProp.poseKind === 'umbrella' ? 1.22 : 1.08);
        _targetPos.set(
          ppx + sinF * fbFwd + rightX * fbRight,
          ppy + fbY,
          ppz + cosF * fbFwd + rightZ * fbRight
        );
      }

      // Determine crisp character-upright + per-prop natural hold orientation
      let pitch = 0;
      let yaw = face;
      let roll = 0;

      if (activeProp.id === 'lantern') {
        // Handle ring stays level with gentle forearm turn sway; body hangs on pendulum below
        pitch = swayZ * 0.12;
        roll = swayX * 0.16;
      } else if (drink) {
        pitch = -0.02 - tilt * (activeProp.id === 'water' ? 0.60 : 0.22) + swayZ * 0.08;
        roll = 0.02 + swayX * 0.10;
        node.levelWater?.(pitch);
      } else if (activeProp.id === 'croissant') {
        pitch = 0.10 - useT * 0.42 + swayZ * 0.10;
        yaw = face - 0.24 + useT * 0.38;
        roll = -0.14 + useT * 0.18 + swayX * 0.12;
        if (useT > 0.001) {
          _targetPos.x -= rightX * (0.048 * useT) + sinF * (0.032 * useT);
          _targetPos.y += 0.058 * useT;
          _targetPos.z -= rightZ * (0.048 * useT) + cosF * (0.032 * useT);
        }
      } else if (activeProp.id === 'umbrella') {
        // Poised gently backward & outward over right shoulder so pole stays clear of face
        pitch = -0.18 + swayZ * 0.10 + Math.sin(safeT * 1.9) * 0.018;
        roll = 0.12 + swayX * 0.12;
      } else if (activeProp.id === 'torch') {
        // Adventurer's raised forward torch angle + flare raise on use
        pitch = 0.24 - useT * 0.22 + swayZ * 0.14;
        roll = -0.12 + swayX * 0.14;
        if (useT > 0.001) _targetPos.y += 0.06 * useT;
      } else if (activeProp.id === 'bokken') {
        // Crisp kenjutsu guard angle + smooth kendo wrist flourish on use
        pitch = 0.58 + Math.sin(useTimer * 12.5) * 0.42 * useT + swayZ * 0.16;
        yaw = face - 0.14 + useT * 0.26;
        roll = -0.16 + Math.cos(useTimer * 11.0) * 0.28 * useT + swayX * 0.16;
      }

      _euler.set(pitch, yaw, roll, 'YXZ');
      _targetQuat.setFromEuler(_euler);

      // Subtle palm-socket slerp blend when socket provides a finite orientation (keeps upright safe!)
      if (socketR && typeof socketR.getWorldQuaternion === 'function') {
        socketR.getWorldQuaternion(_socketQuat);
        if (
          Number.isFinite(_socketQuat.x) &&
          Number.isFinite(_socketQuat.y) &&
          Number.isFinite(_socketQuat.z) &&
          Number.isFinite(_socketQuat.w)
        ) {
          // Only apply tiny safe orientation alignment when socket aligns with upright frame
          const dot = Math.abs(_targetQuat.dot(_socketQuat));
          if (dot > 0.82) {
            _targetQuat.slerp(_socketQuat, 0.14);
          }
        }
      }

      // Apply exact per-prop grip offset rotated into palm frame so handle sits squarely inside fingers
      const gOff = activeProp.gripOffset;
      _offsetVec.set(gOff[0], gOff[1], gOff[2]).applyQuaternion(_targetQuat);
      _targetPos.add(_offsetVec);
    }

    // Zero-lag palm position lock + smooth slerped orientation
    if (!posInitialized) {
      _curPos.copy(_targetPos);
      _curQuat.copy(_targetQuat);
      posInitialized = true;
    } else {
      // Direct 1:1 palm tracking eliminates 1-frame lag on fast swings/turns!
      _curPos.copy(_targetPos);
      const qAlpha = 1 - Math.exp(-22.0 * safeDt);
      _curQuat.slerp(_targetQuat, qAlpha);
    }

    node.group.position.copy(_curPos);
    node.group.quaternion.copy(_curQuat);

    // Smooth materialization scale (0.62 -> 1.0 over equip/drop transition)
    const propScale = 0.62 + 0.38 * blend;
    node.group.scale.setScalar(propScale);

    /* ------------------------------------------------------------------------
     * 6B. PER-PROP LIVE PHYSICS & PROCEDURAL ANIMATION (ZERO GC!)
     * ------------------------------------------------------------------------ */
    if (activeProp.id === 'lantern') {
      // Real 2-axis damped pendulum spring driven by player acceleration, stride & turning!
      const omegaSq = 28.0; // Natural pendulum frequency^2 (g / L_eff)
      const damping = 5.4;
      const drivePitch = -accFwd * 0.24 - Math.sin(walkPhase) * 0.55 * walkAmp;
      const driveRoll = accRight * 0.24 + speed * turnRate * 0.14 + Math.cos(walkPhase) * 0.35 * walkAmp;

      const aPitch = -omegaSq * pendPitch - damping * pendVelPitch + drivePitch;
      const aRoll = -omegaSq * pendRoll - damping * pendVelRoll + driveRoll;
      pendVelPitch = clamp(pendVelPitch + aPitch * safeDt, -9, 9);
      pendVelRoll = clamp(pendVelRoll + aRoll * safeDt, -9, 9);
      pendPitch = clamp(pendPitch + pendVelPitch * safeDt, -0.68, 0.68);
      pendRoll = clamp(pendRoll + pendVelRoll * safeDt, -0.68, 0.68);

      node.swingGroup.rotation.set(pendPitch, 0, pendRoll);

      // Warm candle flicker + strong cozy glow boost at night!
      const flicker = 0.94 + Math.sin(safeT * 11.3) * 0.04 + Math.sin(safeT * 23.7) * 0.025;
      const nightBoost = 1.0 + night * 1.45 + useT * 0.65;
      node.paperMat.emissiveIntensity = 0.72 * nightBoost * flicker;
      node.glowMat.opacity = clamp((0.28 + night * 0.52 + useT * 0.22) * flicker, 0, 0.95);
      const glowSc = (0.34 + night * 0.22 + useT * 0.10) * flicker;
      node.glowSprite.scale.set(glowSc, glowSc, 1);
    } else if (activeProp.id === 'umbrella') {
      // Gentle idle breeze rotation + full anime twirl on useHeldProp()
      const spinRate = useActive && useDur > 0 ? (TAU / useDur) : (0.14 * walkAmp);
      umbrellaSpin = (umbrellaSpin + spinRate * safeDt) % TAU;
      node.spinGroup.rotation.y = umbrellaSpin;
    } else if (activeProp.id === 'torch') {
      // Multi-layered flickering adventure flame + pooled floating embers
      const f1 = Math.sin(safeT * 16.5);
      const f2 = Math.cos(safeT * 24.3);
      const flare = 1.0 + useT * 0.45 + night * 0.18;
      const leanBack = clamp(speed * 0.055, 0, 0.42);
      node.flameGroup.rotation.set(-leanBack + f2 * 0.08, 0, -turnRate * 0.04 + f1 * 0.09);
      node.flameOuter.scale.set((0.92 + f1 * 0.10) * flare, (0.96 + f2 * 0.16) * flare, (0.92 - f1 * 0.08) * flare);
      node.flameMid.scale.set((0.90 - f2 * 0.10) * flare, (0.95 + f1 * 0.18) * flare, (0.90 + f2 * 0.08) * flare);

      node.haloMat.opacity = clamp((0.40 + night * 0.38 + useT * 0.24) * (0.92 + f1 * 0.08), 0, 0.95);
      const hSc = (0.38 + night * 0.24 + useT * 0.16) * (0.94 + f2 * 0.06);
      node.haloSprite.scale.set(hSc, hSc, 1);

      for (let i = 0; i < node.embers.length; i++) {
        const e = node.embers[i];
        const cyc = (safeT * 1.15 + e.phase) % 1;
        const ang = safeT * 4.2 + i * 1.7;
        const rad = 0.022 + cyc * 0.048;
        e.mesh.position.set(
          Math.cos(ang) * rad,
          0.08 + cyc * 0.34,
          Math.sin(ang) * rad - leanBack * cyc * 0.18
        );
        const s = (1 - cyc) * (0.85 + 0.35 * flare);
        e.mesh.scale.setScalar(Math.max(0.01, s));
        e.mat.opacity = (1 - cyc) * 0.92;
      }
    } else if (activeProp.id === 'crystal_orb') {
      // Counter-rotating faceted crystal, star core, astrolabe rings & harmonic use pulse
      const spinMult = 1.0 + useT * 3.2;
      node.shell.rotation.y += safeDt * 0.72 * spinMult;
      node.shell.rotation.x = Math.sin(safeT * 1.4) * 0.18;
      node.core.rotation.y -= safeDt * 1.65 * spinMult;
      node.core.rotation.z += safeDt * 1.15 * spinMult;
      node.ringA.rotation.z += safeDt * 1.35 * spinMult;
      node.ringB.rotation.x -= safeDt * 1.10 * spinMult;
      node.ringB.rotation.y += safeDt * 0.85 * spinMult;
      node.starGroup.rotation.y += safeDt * 1.90 * spinMult;

      const ringSc = 1.0 + useT * 0.24 + Math.sin(safeT * 3.4) * 0.03;
      node.ringA.scale.setScalar(ringSc);
      node.ringB.scale.setScalar(ringSc);
      node.shellMat.emissiveIntensity = 0.85 + night * 0.75 + useT * 1.25 + Math.sin(safeT * 3.6) * 0.14;
      node.auraMat.opacity = clamp(0.36 + night * 0.34 + useT * 0.30, 0, 0.96);
      const aSc = 0.44 + night * 0.16 + useT * 0.24;
      node.auraSprite.scale.set(aSc, aSc, 1);
    }

    if (uiDirty) syncPillUI();
  }

  /* --------------------------------------------------------------------------
   * 7. CLEAN FULL DISPOSAL (0 Scene Children, 0 GPU Leaks, 0 DOM Nodes)
   * -------------------------------------------------------------------------- */
  function dispose() {
    if (disposed) return;
    disposed = true;

    selectedProp = null;
    visualProp = null;
    dropping = false;
    yielded = false;
    rawBlend = 0;
    manualGesture = null;
    manualGestureTimer = 0;

    syncAvatarWeaponVisibility(lastAvatar, false);
    lastAvatar = null;
    clearHoldPoseToIdle();
    releaseOwnedSigns();

    for (let i = 0; i < domCleanups.length; i++) {
      try { domCleanups[i](); } catch (_) {}
    }
    domCleanups.length = 0;

    if (pillBtn && pillBtn.parentNode) pillBtn.parentNode.removeChild(pillBtn);
    if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    pillBtn = null;
    pillIcoEl = null;
    pillLblEl = null;
    styleEl = null;

    if (root) {
      root.visible = false;
      if (root.parent) root.parent.remove(root);
      else if (scene && typeof scene.remove === 'function') scene.remove(root);
      while (root.children.length > 0) {
        root.remove(root.children[root.children.length - 1]);
      }
    }
    propNodes.clear();

    for (let i = 0; i < disposablesGeo.length; i++) {
      try { disposablesGeo[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < disposablesMat.length; i++) {
      try { disposablesMat[i].dispose(); } catch (_) {}
    }
    for (let i = 0; i < disposablesTex.length; i++) {
      try { disposablesTex[i].dispose(); } catch (_) {}
    }
    disposablesGeo.length = 0;
    disposablesMat.length = 0;
    disposablesTex.length = 0;
  }

  return {
    root,
    HOLDABLE_PROPS,
    HAND_GESTURE_PRESETS,
    equipProp,
    cycleProp,
    dropProp,
    useHeldProp,
    setHandGesture,
    isHolding,
    getHeldProp,
    getActiveHoldPose,
    getState,
    update,
    getStats,
    dispose
  };
}
