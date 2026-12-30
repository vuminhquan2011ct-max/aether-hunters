import {
  CHARACTER_ROSTER,
  detectAvatarFormat,
  createCustomCharacterEntry,
  loadAvatarModel,
  applyPreviewPose,
  createPreviewPedestal,
  disposeAvatarHandle,
} from './character_roster.js';

const STYLE_ID = 'csStudioStyles';
const MODAL_ID = 'charSelectModal';

const VIEW_PRESETS = {
  full: { dist: 3.45, lookY: 0.96, label: 'Toàn thân' },
  portrait: { dist: 1.48, lookY: 1.48, label: 'Chân dung' },
};

const POSES = [
  { id: 'idle', label: 'Đứng' },
  { id: 'ready', label: 'Chiến đấu' },
  { id: 'wave', label: 'Vẫy tay' },
  { id: 'dance', label: 'Múa' },
];

const FILTER_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'featured', label: '★ Anime Huyền Thoại', featured: true },
  { id: 'vrm', label: 'Anime VRM' },
  { id: 'glb', label: 'Chiến Binh GLB' },
  { id: 'custom', label: 'Tải lên' },
];

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHex(hex, fallback = '#5ef4ff') {
  const s = String(hex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return fallback;
}

function hexToRgba(hex, alpha = 1) {
  const clean = sanitizeHex(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatTagLabel(entry) {
  const fmt = String(entry?.format || 'proc').toLowerCase();
  if (fmt === 'vrm') return 'VRM';
  if (fmt === 'glb') return 'GLB';
  return '3D ANIME';
}

function formatShortTag(entry) {
  const fmt = String(entry?.format || 'proc').toLowerCase();
  if (fmt === 'vrm') return 'VRM';
  if (fmt === 'glb') return 'GLB';
  return '3D';
}

function isCustomEntry(entry) {
  return Boolean(entry && (entry.isCustom || entry.custom || String(entry.id || '').startsWith('custom-')));
}

function isFeaturedEntry(entry) {
  return Boolean(entry && (entry.featured === true || Boolean(entry.skillProfile)));
}

function isForm2Entry(entry) {
  return Boolean(entry && entry.formTier === 2);
}

function isBrawlerEntry(entry) {
  return Boolean(entry && entry.combatStyle === 'brawler');
}

function getFormBadgeLabel(entry) {
  if (!entry) return '';
  if (entry.formTier === 2) return String(entry.formLabel || 'Dạng 2').toUpperCase();
  if (entry.formLabel) return String(entry.formLabel).toUpperCase();
  if (entry.formTier === 1) return 'DẠNG 1';
  return '';
}

function getSignatureMoves(entry) {
  if (!entry || !Array.isArray(entry.signatureMoves)) return [];
  return entry.signatureMoves
    .map((m) => String(m ?? '').trim())
    .filter((m) => m.length > 0);
}

function formatMoveChipLabel(move) {
  return String(move || '')
    .replace(/\s*\([^)]{1,24}\)\s*$/u, '')
    .trim() || String(move || '').trim();
}

/**
 * Resolve MAPPA Anime Studio hero-colored rim back-light & secondary hair/shoulder kicker colors.
 * Keeps Gojo electric glacial cyan, Sukuna fierce crimson, Shanks royal gold-crimson, and Kaito cyan-gold.
 */
function resolveStudioRimPalette(entry) {
  const id = String(entry?.id || '').toLowerCase();
  const profile = String(entry?.skillProfile || '').toLowerCase();
  if (profile === 'young_gojo' || id.startsWith('young-gojo')) {
    return {
      primary: '#68e2ff',
      secondary: '#ffe484',
      keyMul: 1.04,
      fillIntensity: 0.42,
      hemiIntensity: 0.62,
      rimMul: 1.06,
      accentMul: 1.08,
    };
  }
  if (profile === 'goku' || id.startsWith('goku')) {
    return {
      primary: '#ff9d2e',
      secondary: '#48e6ff',
      keyMul: 1.06,
      fillIntensity: 0.40,
      hemiIntensity: 0.60,
      rimMul: 1.08,
      accentMul: 1.06,
    };
  }
  if (profile === 'gojo' || id.startsWith('gojo')) {
    return { primary: '#5eeeff', secondary: '#38c8ff', keyMul: 1.0, fillIntensity: 0.34, hemiIntensity: 0.56, rimMul: 1.0, accentMul: 1.0 };
  }
  if (profile === 'sukuna' || id.startsWith('sukuna')) {
    return { primary: '#ff2a48', secondary: '#ff4a32', keyMul: 1.0, fillIntensity: 0.34, hemiIntensity: 0.56, rimMul: 1.0, accentMul: 1.0 };
  }
  if (profile === 'shanks' || id.startsWith('shanks')) {
    return { primary: '#ff304c', secondary: '#ffc85c', keyMul: 1.0, fillIntensity: 0.34, hemiIntensity: 0.56, rimMul: 1.0, accentMul: 1.0 };
  }
  if (id === 'kaito-vrm' || id === 'kaito-proc') {
    return { primary: '#5ef4ff', secondary: '#ffd982', keyMul: 1.0, fillIntensity: 0.34, hemiIntensity: 0.56, rimMul: 1.0, accentMul: 1.0 };
  }
  const base = sanitizeHex(entry?.accent, '#5ef4ff');
  return { primary: base, secondary: base, keyMul: 1.0, fillIntensity: 0.34, hemiIntensity: 0.56, rimMul: 1.0, accentMul: 1.0 };
}

function normalizeEntry(raw, forceCustom = false) {
  if (!raw) return null;
  const format = String(raw.format || detectAvatarFormat(raw.url || raw.name || '') || 'proc').toLowerCase();
  const accent = sanitizeHex(raw.accent, format === 'glb' ? '#ff6278' : '#5ef4ff');
  const stats = raw.stats || {};
  const customFlag = forceCustom || isCustomEntry(raw);
  const rawPairId = raw.formPairId != null ? String(raw.formPairId).trim() : '';
  const parsedTier = raw.formTier != null ? Number(raw.formTier) : NaN;
  const formTier = Number.isFinite(parsedTier) && parsedTier >= 1 ? Math.round(parsedTier) : null;
  const rawFormLabel = raw.formLabel != null ? String(raw.formLabel).trim() : '';
  const formLabel = rawFormLabel || (formTier === 2 ? 'Dạng 2' : (formTier === 1 ? 'Dạng 1' : null));
  const rawSkillProfile = raw.skillProfile != null ? String(raw.skillProfile).trim() : '';
  const rawCombatStyle = raw.combatStyle != null ? String(raw.combatStyle).trim() : '';
  const rawBasicOrbIcon = raw.basicOrbIcon != null ? String(raw.basicOrbIcon).trim() : '';
  const rawBasicOrbTitle = raw.basicOrbTitle != null ? String(raw.basicOrbTitle).trim() : '';
  const parsedHeight = raw.targetHeight != null ? Number(raw.targetHeight) : NaN;
  const targetHeight = Number.isFinite(parsedHeight) && parsedHeight > 0 ? parsedHeight : null;
  const signatureMoves = Array.isArray(raw.signatureMoves)
    ? raw.signatureMoves.map((m) => String(m ?? '').trim()).filter((m) => m.length > 0)
    : [];

  return {
    ...raw,
    id: String(raw.id || `char-${Date.now()}`),
    name: String(raw.name || 'Chiến Binh'),
    title: String(raw.title || (format === 'glb' ? 'Chiến Binh 3D' : format === 'vrm' ? 'Nhân Vật Anime' : 'Mô Hình 3D')),
    format,
    url: raw.url ?? null,
    element: String(raw.element || (customFlag ? 'Tùy Chỉnh' : 'Aether')),
    accent,
    badge: String(raw.badge || (format === 'glb' ? '⚔' : '✦')),
    stats: {
      atk: Math.max(0, Math.min(100, Number.isFinite(stats.atk) ? stats.atk : 88)),
      spd: Math.max(0, Math.min(100, Number.isFinite(stats.spd) ? stats.spd : 88)),
      mag: Math.max(0, Math.min(100, Number.isFinite(stats.mag) ? stats.mag : 86)),
    },
    desc: String(
      raw.desc ||
        (customFlag
          ? `Mô hình ${format.toUpperCase()} tùy chỉnh tải lên từ thiết bị của bạn.`
          : 'Lữ khách tinh tú mang nguồn sức mạnh Aether cổ đại.')
    ),
    formPairId: rawPairId || null,
    formTier,
    formLabel,
    rigifyRig: Boolean(raw.rigifyRig),
    youngGojoRig: Boolean(raw.youngGojoRig),
    gokuRig: Boolean(raw.gokuRig),
    igrisRig: Boolean(raw.igrisRig),
    autoRig: Boolean(raw.autoRig),
    shanksRig: Boolean(raw.shanksRig),
    winglessFlight: Boolean(raw.winglessFlight),
    skillProfile: rawSkillProfile || null,
    legendModule: raw.legendModule != null ? String(raw.legendModule).trim() || null : null,
    combatStyle: rawCombatStyle || null,
    basicOrbIcon: rawBasicOrbIcon || null,
    basicOrbTitle: rawBasicOrbTitle || null,
    hideKaitoGear: Boolean(raw.hideKaitoGear),
    signatureMoves,
    featured: Boolean(raw.featured),
    targetHeight,
    isCustom: customFlag,
    custom: customFlag,
  };
}

function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function countMeshes(root) {
  if (!root || typeof root.traverse !== 'function') return 0;
  let count = 0;
  root.traverse((obj) => {
    if (obj && (obj.isMesh || obj.isSkinnedMesh)) count += 1;
  });
  return count;
}

function disposeOwnedObject3D(root) {
  if (!root || typeof root.traverse !== 'function') return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  root.traverse((obj) => {
    if (!obj) return;
    if (obj.geometry && typeof obj.geometry.dispose === 'function') geos.add(obj.geometry);
    const matList = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of matList) {
      if (!m) continue;
      mats.add(m);
      for (const key of Object.keys(m)) {
        const val = m[key];
        if (val && val.isTexture && typeof val.dispose === 'function') texs.add(val);
      }
    }
  });
  texs.forEach((t) => { try { t.dispose(); } catch {} });
  mats.forEach((m) => { try { m.dispose(); } catch {} });
  geos.forEach((g) => { try { g.dispose(); } catch {} });
}

function buildFallbackHero(THREE, accentHex) {
  const root = new THREE.Group();
  root.name = 'csFallbackHero';
  const accentCol = new THREE.Color(sanitizeHex(accentHex, '#5ef4ff'));

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1b233b,
    metalness: 0.48,
    roughness: 0.36,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe8d4a2,
    metalness: 0.72,
    roughness: 0.28,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0x131930,
    metalness: 0.18,
    roughness: 0.62,
    side: THREE.DoubleSide,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    emissive: accentCol,
    emissiveIntensity: 1.35,
    metalness: 0.2,
    roughness: 0.2,
  });

  const addPart = (geo, mat, x, y, z, parent = root) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  root.add(hips);

  // Legs
  [-0.11, 0.11].forEach((lx) => {
    const leg = new THREE.Group();
    leg.position.set(lx, 0, 0);
    hips.add(leg);
    addPart(new THREE.CylinderGeometry(0.068, 0.052, 0.44, 12), armorMat, 0, -0.22, 0, leg);
    addPart(new THREE.CylinderGeometry(0.056, 0.044, 0.44, 12), armorMat, 0, -0.66, 0.01, leg);
    addPart(new THREE.BoxGeometry(0.11, 0.08, 0.21), trimMat, 0, -0.88, 0.04, leg);
  });

  // Torso & Chest
  const chest = new THREE.Group();
  chest.position.set(0, 0.08, 0);
  hips.add(chest);
  addPart(new THREE.CylinderGeometry(0.18, 0.13, 0.46, 14), armorMat, 0, 0.25, 0, chest);
  addPart(new THREE.TorusGeometry(0.145, 0.016, 8, 20), trimMat, 0, 0.04, 0, chest).rotation.x = Math.PI / 2;
  addPart(new THREE.OctahedronGeometry(0.055, 0), glowMat, 0, 0.31, 0.16, chest);

  // Pauldrons
  [-0.24, 0.24].forEach((sx) => {
    const pauldron = addPart(new THREE.SphereGeometry(0.095, 12, 10), trimMat, sx, 0.44, 0, chest);
    pauldron.scale.set(1.15, 0.72, 1.0);
  });

  // Cape
  const cape = addPart(new THREE.ConeGeometry(0.32, 0.88, 10, 1, true, -0.8, 1.6), capeMat, 0, 0.02, -0.14, chest);
  cape.rotation.y = Math.PI;
  cape.rotation.x = 0.14;

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.23, 0.42, 0);
  leftArm.rotation.z = 0.18;
  chest.add(leftArm);
  addPart(new THREE.CylinderGeometry(0.05, 0.042, 0.54, 10), armorMat, 0, -0.27, 0, leftArm);
  addPart(new THREE.SphereGeometry(0.048, 10, 8), trimMat, 0, -0.55, 0, leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.23, 0.42, 0);
  rightArm.rotation.z = -0.22;
  rightArm.rotation.x = -0.25;
  chest.add(rightArm);
  addPart(new THREE.CylinderGeometry(0.05, 0.042, 0.54, 10), armorMat, 0, -0.27, 0, rightArm);
  addPart(new THREE.SphereGeometry(0.048, 10, 8), trimMat, 0, -0.55, 0, rightArm);

  // Energy blade in right hand
  const bladeGrp = new THREE.Group();
  bladeGrp.position.set(0.02, -0.56, 0.06);
  bladeGrp.rotation.set(1.15, 0.12, -0.18);
  rightArm.add(bladeGrp);
  addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8), trimMat, 0, -0.05, 0, bladeGrp);
  addPart(new THREE.BoxGeometry(0.09, 0.02, 0.035), trimMat, 0, 0.06, 0, bladeGrp);
  addPart(new THREE.BoxGeometry(0.026, 0.86, 0.01), glowMat, 0, 0.50, 0, bladeGrp);

  // Head + Celestial Visor Halo
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  chest.add(head);
  addPart(new THREE.SphereGeometry(0.135, 16, 14), armorMat, 0, 0.10, 0, head);
  addPart(new THREE.BoxGeometry(0.16, 0.034, 0.05), glowMat, 0, 0.11, 0.115, head);
  const halo = addPart(new THREE.TorusGeometry(0.20, 0.009, 8, 28), glowMat, 0, 0.24, -0.04, head);
  halo.rotation.x = Math.PI * 0.42;

  return {
    kind: 'fallback',
    root,
    model: root,
    vrm: null,
    hb: { hips, chest, head, leftUpperArm: leftArm, rightUpperArm: rightArm },
    baseY: 0,
    height: 1.72,
    ownedResources: true,
    updateFallback(pose, t) {
      const breath = Math.sin(t * 2.1);
      hips.position.y = 0.92 + breath * 0.014;
      chest.rotation.x = 0.02 + breath * 0.02;
      halo.rotation.z = t * 0.85;
      if (pose === 'ready') {
        chest.rotation.y = -0.32;
        rightArm.rotation.set(-0.95 + Math.sin(t * 2.6) * 0.05, 0.2, -0.45);
        leftArm.rotation.set(-0.35, 0, 0.38);
        head.rotation.y = 0.28;
      } else if (pose === 'wave') {
        chest.rotation.y = 0.08;
        rightArm.rotation.set(-0.18, 0, -2.55 + Math.sin(t * 6.5) * 0.28);
        leftArm.rotation.set(0.05, 0, 0.18);
        head.rotation.y = Math.sin(t * 2.0) * 0.1;
      } else if (pose === 'dance') {
        hips.position.y = 0.92 + Math.abs(Math.sin(t * 4.2)) * 0.045;
        chest.rotation.y = Math.sin(t * 2.1) * 0.28;
        rightArm.rotation.set(-0.6 + Math.sin(t * 4.2) * 0.45, 0, -1.25 + Math.cos(t * 4.2) * 0.35);
        leftArm.rotation.set(-0.6 - Math.sin(t * 4.2) * 0.45, 0, 1.25 - Math.cos(t * 4.2) * 0.35);
        head.rotation.z = Math.sin(t * 2.1) * 0.12;
      } else {
        chest.rotation.y = Math.sin(t * 0.8) * 0.05;
        rightArm.rotation.set(-0.22 + breath * 0.03, 0, -0.22);
        leftArm.rotation.set(0.04 - breath * 0.02, 0, 0.18);
        head.rotation.set(0, Math.sin(t * 0.7) * 0.08, 0);
      }
    },
    dispose() {
      disposeOwnedObject3D(root);
    },
  };
}

function injectStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
#${MODAL_ID} {
  --cs-accent: #5ef4ff;
  --cs-accent-soft: rgba(94, 244, 255, 0.20);
  --cs-accent-glow: rgba(94, 244, 255, 0.42);
  --cs-gold: #e8d4a2;
  --cs-gold-bright: #fff2cc;
  --cs-gold-line: rgba(232, 212, 162, 0.30);
  --cs-ivory: #f7f1e1;
  --cs-muted: #a9b8d4;
  position: fixed;
  inset: 0;
  z-index: 140;
  display: none;
  align-items: stretch;
  justify-content: center;
  overflow: hidden;
  color: var(--cs-ivory);
  font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, Tahoma, sans-serif;
  background:
    radial-gradient(ellipse 68% 64% at 24% 46%, var(--cs-accent-soft), rgba(10, 14, 28, 0) 70%),
    radial-gradient(ellipse 52% 48% at 84% 12%, rgba(232, 212, 162, 0.12), rgba(10, 14, 28, 0) 64%),
    linear-gradient(135deg, rgba(8, 12, 25, 0.96) 0%, rgba(12, 17, 34, 0.95) 52%, rgba(9, 13, 27, 0.97) 100%);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  opacity: 0;
  transition: opacity 0.24s ease;
  user-select: none;
}
#${MODAL_ID}.open {
  display: flex;
  opacity: 1;
}
#${MODAL_ID} * {
  box-sizing: border-box;
}
#${MODAL_ID}::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(circle, rgba(255, 242, 204, 0.45) 0 1px, transparent 1.6px),
    radial-gradient(circle, rgba(130, 232, 255, 0.36) 0 1px, transparent 1.6px);
  background-size: 210px 190px, 290px 260px;
  background-position: 0 0, 95px 75px;
  opacity: 0.34;
}

.cs-shell {
  position: relative;
  width: 100%;
  height: 100%;
  max-width: 1920px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 52% 48%;
  overflow: hidden;
}

/* Gold filigree corner accents */
.cs-corner {
  position: absolute;
  width: 26px;
  height: 26px;
  pointer-events: none;
  z-index: 12;
  opacity: 0.72;
}
.cs-corner::before,
.cs-corner::after {
  content: '';
  position: absolute;
  background: linear-gradient(90deg, var(--cs-gold-bright), rgba(232, 212, 162, 0.15));
}
.cs-corner-tl { top: 8px; left: 8px; }
.cs-corner-tl::before { top: 0; left: 0; width: 22px; height: 1.5px; }
.cs-corner-tl::after { top: 0; left: 0; width: 1.5px; height: 22px; background: linear-gradient(180deg, var(--cs-gold-bright), rgba(232, 212, 162, 0.15)); }
.cs-corner-tr { top: 8px; right: 8px; transform: scaleX(-1); }
.cs-corner-tr::before { top: 0; left: 0; width: 22px; height: 1.5px; }
.cs-corner-tr::after { top: 0; left: 0; width: 1.5px; height: 22px; background: linear-gradient(180deg, var(--cs-gold-bright), rgba(232, 212, 162, 0.15)); }
.cs-corner-bl { bottom: 8px; left: 8px; transform: scaleY(-1); }
.cs-corner-bl::before { top: 0; left: 0; width: 22px; height: 1.5px; }
.cs-corner-bl::after { top: 0; left: 0; width: 1.5px; height: 22px; background: linear-gradient(180deg, var(--cs-gold-bright), rgba(232, 212, 162, 0.15)); }
.cs-corner-br { bottom: 8px; right: 8px; transform: scale(-1, -1); }
.cs-corner-br::before { top: 0; left: 0; width: 22px; height: 1.5px; }
.cs-corner-br::after { top: 0; left: 0; width: 1.5px; height: 22px; background: linear-gradient(180deg, var(--cs-gold-bright), rgba(232, 212, 162, 0.15)); }

/* ================= LEFT 3D PREVIEW STAGE ================= */
#csStageWrap {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(ellipse 56% 52% at 50% 48%, var(--cs-accent-soft) 0%, rgba(18, 28, 54, 0.22) 44%, rgba(7, 10, 22, 0.58) 82%),
    radial-gradient(circle at 50% 62%, rgba(28, 38, 64, 0.28) 0%, rgba(5, 8, 18, 0.65) 76%);
}

.cs-astrolabe {
  position: absolute;
  left: 50%;
  top: 47%;
  width: min(520px, 76%);
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  pointer-events: none;
  opacity: 0.15;
  color: var(--cs-gold);
  animation: csSlowSpin 56s linear infinite;
}
@keyframes csSlowSpin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}

#csPreviewCanvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  cursor: grab;
  touch-action: none;
  z-index: 2;
}
#csPreviewCanvas.dragging {
  cursor: grabbing;
}

/* Floating Control Pills (Top-Left Camera & Top-Right Poses) */
.cs-stage-top {
  position: relative;
  z-index: 6;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 15px 16px 0;
  pointer-events: none;
}

.cs-pill-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(11, 16, 32, 0.74);
  border: 1px solid rgba(232, 212, 162, 0.34);
  box-shadow: 0 6px 20px rgba(4, 8, 20, 0.48), inset 0 1px 0 rgba(255, 244, 214, 0.08);
  backdrop-filter: blur(10px);
  pointer-events: auto;
}

.cs-pill-divider {
  width: 1px;
  height: 16px;
  margin: 0 2px;
  background: rgba(232, 212, 162, 0.28);
}

.cs-pill-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: #d7e2f5;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  padding: 5px 10px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, transform 0.12s ease;
}
.cs-pill-btn:hover {
  color: #fff;
  background: rgba(232, 212, 162, 0.14);
}
.cs-pill-btn:active {
  transform: scale(0.96);
}
.cs-pill-btn.active {
  color: #141b2e;
  background: linear-gradient(180deg, #fff6de 0%, #e5c683 100%);
  border-color: #fff6dc;
  font-weight: 700;
  box-shadow: 0 2px 10px rgba(232, 212, 162, 0.36);
}
.cs-pill-btn.pose-active {
  color: #fff9e8;
  background: linear-gradient(135deg, rgba(232, 212, 162, 0.24), var(--cs-accent-soft));
  border-color: var(--cs-gold);
  box-shadow: 0 0 12px var(--cs-accent-soft), inset 0 0 8px rgba(255, 240, 198, 0.16);
}

/* Live Form 1 <-> Form 2 Toggle Bar on 3D Preview Stage */
.cs-stage-form-bar {
  position: relative;
  z-index: 6;
  display: flex;
  align-items: center;
  padding: 8px 16px 0;
  pointer-events: none;
}
.cs-form-switch-btn {
  appearance: none;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: transform 0.14s ease, box-shadow 0.18s ease, border-color 0.18s ease, background 0.18s ease, color 0.18s ease, filter 0.16s ease;
}
.cs-form-switch-btn[hidden] {
  display: none !important;
}
.cs-form-switch-btn.is-to-form2 {
  color: #fffef5;
  background: linear-gradient(135deg, rgba(16, 22, 42, 0.86) 0%, var(--pair-bg, var(--cs-accent-soft)) 65%, rgba(255, 214, 112, 0.28) 100%);
  border: 1.5px solid var(--pair-accent, var(--cs-accent));
  box-shadow:
    0 6px 20px rgba(4, 8, 22, 0.54),
    0 0 16px var(--pair-glow, var(--cs-accent-glow)),
    inset 0 1px 0 rgba(255, 248, 220, 0.34);
  text-shadow: 0 1px 6px rgba(6, 10, 24, 0.88);
}
.cs-form-switch-btn.is-to-form2:hover:not(:disabled) {
  transform: translateY(-1px);
  filter: brightness(1.08);
  border-color: #fff2c6;
  box-shadow:
    0 8px 24px rgba(4, 8, 22, 0.62),
    0 0 24px var(--pair-glow, var(--cs-accent-glow)),
    inset 0 1px 0 rgba(255, 250, 228, 0.48);
}
.cs-form-switch-btn.is-to-form1 {
  color: #fff7e2;
  background: linear-gradient(135deg, rgba(14, 20, 38, 0.84) 0%, rgba(232, 212, 162, 0.18) 100%);
  border: 1px solid rgba(242, 216, 154, 0.72);
  box-shadow:
    0 6px 18px rgba(4, 8, 22, 0.48),
    0 0 12px rgba(232, 212, 162, 0.22),
    inset 0 1px 0 rgba(255, 246, 218, 0.24);
  text-shadow: 0 1px 4px rgba(6, 10, 24, 0.82);
}
.cs-form-switch-btn.is-to-form1:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: #fff5d6;
  background: linear-gradient(135deg, rgba(22, 30, 54, 0.88) 0%, rgba(245, 214, 138, 0.28) 100%);
  box-shadow:
    0 8px 22px rgba(4, 8, 22, 0.56),
    0 0 18px rgba(245, 214, 138, 0.34);
}
.cs-form-switch-btn:active:not(:disabled) {
  transform: scale(0.96);
}
.cs-form-switch-btn:disabled {
  opacity: 0.58;
  cursor: not-allowed;
  transform: none;
}

/* Loading Shimmer Overlay (non-blocking) */
#csLoadingOverlay {
  position: absolute;
  left: 50%;
  top: 48%;
  transform: translate(-50%, -50%);
  z-index: 7;
  display: none;
  align-items: center;
  gap: 11px;
  padding: 10px 18px;
  border-radius: 999px;
  background: rgba(10, 15, 30, 0.86);
  border: 1px solid rgba(232, 212, 162, 0.56);
  box-shadow: 0 10px 30px rgba(3, 6, 18, 0.68), 0 0 24px var(--cs-accent-soft);
  backdrop-filter: blur(10px);
  pointer-events: none;
}
#csLoadingOverlay.show {
  display: inline-flex;
  animation: csFadeUp 0.18s ease-out;
}
.cs-spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgba(232, 212, 162, 0.22);
  border-top-color: var(--cs-gold-bright);
  border-right-color: var(--cs-accent);
  animation: csSpin 0.8s linear infinite;
  flex-shrink: 0;
}
@keyframes csSpin {
  to { transform: rotate(360deg); }
}
@keyframes csFadeUp {
  from { opacity: 0; transform: translate(-50%, -44%); }
  to { opacity: 1; transform: translate(-50%, -50%); }
}
.cs-loading-text {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--cs-gold-bright);
  white-space: nowrap;
}

/* Subtle Interactive Stage Hint */
.cs-stage-hint {
  position: absolute;
  right: 16px;
  bottom: 16px;
  z-index: 5;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(10, 15, 30, 0.54);
  border: 1px solid rgba(232, 212, 162, 0.20);
  color: rgba(215, 226, 245, 0.78);
  font-size: 10.5px;
  letter-spacing: 0.03em;
  pointer-events: none;
  backdrop-filter: blur(6px);
}

/* Bottom-Left Floating Character Info Plaque */
#csInfoPlaque {
  position: absolute;
  left: 16px;
  bottom: 16px;
  z-index: 6;
  width: min(352px, calc(100% - 32px));
  max-width: 390px;
  max-height: calc(100% - 132px);
  overflow-y: auto;
  padding: 13px 15px 12px;
  border-radius: 12px;
  background: linear-gradient(155deg, rgba(13, 20, 38, 0.84) 0%, rgba(9, 13, 26, 0.88) 100%);
  border: 1px solid rgba(232, 212, 162, 0.34);
  border-left: 3px solid var(--cs-accent);
  box-shadow: 0 12px 32px rgba(4, 8, 22, 0.62), inset 0 1px 0 rgba(255, 246, 220, 0.08);
  backdrop-filter: blur(12px);
  pointer-events: auto;
}
#csInfoPlaque.cs-plaque-featured {
  width: min(374px, calc(100% - 32px));
  max-width: 396px;
  padding: 9px 12px 8px;
  border-color: rgba(255, 224, 140, 0.48);
  box-shadow:
    0 12px 34px rgba(4, 8, 22, 0.68),
    0 0 22px var(--cs-accent-soft),
    inset 0 1px 0 rgba(255, 246, 214, 0.16);
}
.cs-plaque-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.cs-elem-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #fff;
  background: var(--cs-accent-soft);
  border: 1px solid var(--cs-accent-glow);
  box-shadow: 0 0 10px var(--cs-accent-soft);
}
.cs-fmt-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
  flex-shrink: 0;
  border: 1px solid rgba(232, 212, 162, 0.42);
  background: rgba(232, 212, 162, 0.10);
  color: var(--cs-gold-bright);
}
.cs-card .cs-fmt-pill {
  padding: 1.5px 5.5px;
  font-size: 9px;
  letter-spacing: 0.06em;
}
.cs-fmt-pill.fmt-vrm {
  border-color: rgba(94, 244, 255, 0.46);
  background: rgba(94, 244, 255, 0.12);
  color: #9bf6ff;
}
.cs-fmt-pill.fmt-glb {
  border-color: rgba(255, 118, 128, 0.50);
  background: rgba(255, 92, 110, 0.14);
  color: #ffadb6;
}
.cs-fmt-pill.fmt-proc {
  border-color: rgba(132, 240, 196, 0.46);
  background: rgba(98, 242, 166, 0.12);
  color: #a9fbd0;
}
.cs-fmt-pill.fmt-custom {
  border-color: rgba(255, 218, 122, 0.72);
  background: rgba(255, 206, 94, 0.18);
  color: #ffe9a3;
}
.cs-fmt-pill.fmt-active {
  border-color: rgba(124, 240, 152, 0.65);
  background: rgba(74, 204, 114, 0.18);
  color: #b5ffc8;
}

.cs-plaque-head {
  display: flex;
  align-items: baseline;
  gap: 9px;
  flex-wrap: wrap;
}
.cs-plaque-name {
  font-family: Georgia, 'Segoe UI', serif;
  font-size: clamp(21px, 2.1vw, 28px);
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: 0.04em;
  background: linear-gradient(180deg, #fffdf6 0%, #f5e2b5 62%, #d8b56c 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 2px 6px rgba(4, 8, 20, 0.85));
}
.cs-plaque-sub {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--cs-gold);
  opacity: 0.92;
}
.cs-plaque-desc {
  margin-top: 5px;
  font-size: 11.5px;
  line-height: 1.42;
  color: #ced9ee;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
#csInfoPlaque.cs-plaque-featured .cs-plaque-tags {
  margin-bottom: 4px;
}
#csInfoPlaque.cs-plaque-featured .cs-plaque-name {
  font-size: clamp(19px, 1.9vw, 24px);
}
#csInfoPlaque.cs-plaque-featured .cs-plaque-sub {
  font-size: 10px;
  letter-spacing: 0.11em;
}
#csInfoPlaque.cs-plaque-featured .cs-plaque-desc {
  margin-top: 3px;
  font-size: 10.5px;
  line-height: 1.32;
}

.cs-moves-wrap {
  margin-top: 5px;
  padding-top: 5px;
  border-top: 1px solid rgba(232, 212, 162, 0.20);
}
.cs-moves-label {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 3.5px;
  font-size: 8.8px;
  font-weight: 800;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--cs-gold-bright);
  text-shadow: 0 1px 4px rgba(4, 8, 20, 0.8);
}
.cs-moves-list {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 4px;
}
.cs-moves-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px 4px;
}
.cs-move-chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
  padding: 1.5px 6px;
  border-radius: 999px;
  font-size: 9.2px;
  font-weight: 600;
  line-height: 1.24;
  color: #f9f3e3;
  white-space: nowrap;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.07) 0%, var(--cs-accent-soft) 100%);
  border: 1px solid var(--cs-accent-glow);
  box-shadow: inset 0 1px 0 rgba(255, 248, 224, 0.12);
}
.cs-moves-grid .cs-move-chip {
  width: 100%;
  justify-content: flex-start;
}

.cs-stats {
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px solid rgba(232, 212, 162, 0.18);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
#csInfoPlaque.cs-plaque-featured .cs-stats {
  margin-top: 6px;
  padding-top: 6px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
#csInfoPlaque.cs-plaque-featured .cs-stat-row {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-rows: auto auto;
  gap: 3px 4px;
  font-size: 10px;
}
#csInfoPlaque.cs-plaque-featured .cs-stat-track {
  grid-column: 1 / -1;
  grid-row: 2;
  height: 5px;
}
#csInfoPlaque.cs-plaque-featured .cs-stat-val {
  grid-column: 2;
  grid-row: 1;
  font-size: 10px;
}
.cs-stat-row {
  display: grid;
  grid-template-columns: 76px 1fr 28px;
  align-items: center;
  gap: 8px;
  font-size: 11px;
}
.cs-stat-lbl {
  color: #b9c8e3;
  font-weight: 600;
  letter-spacing: 0.02em;
}
.cs-stat-track {
  position: relative;
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.09);
  border: 1px solid rgba(232, 212, 162, 0.20);
  overflow: hidden;
}
.cs-stat-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--cs-accent), #f5e2b2);
  box-shadow: 0 0 8px var(--cs-accent-glow);
  transition: width 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}
.cs-stat-val {
  text-align: right;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--cs-gold-bright);
}

/* ================= RIGHT ROSTER & UPLOAD STUDIO ================= */
#csPanel {
  position: relative;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: linear-gradient(180deg, rgba(13, 19, 36, 0.90) 0%, rgba(9, 13, 26, 0.96) 100%);
  border-left: 1px solid rgba(232, 212, 162, 0.28);
  box-shadow: -12px 0 36px rgba(3, 6, 18, 0.45);
}

.cs-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 18px 10px;
  border-bottom: 1px solid rgba(232, 212, 162, 0.20);
}
.cs-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.cs-title {
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--cs-gold-bright);
  text-shadow: 0 1px 6px rgba(232, 212, 162, 0.32);
  white-space: nowrap;
}
.cs-count-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--cs-gold);
  background: rgba(232, 212, 162, 0.11);
  border: 1px solid rgba(232, 212, 162, 0.34);
  white-space: nowrap;
}
.cs-close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(232, 212, 162, 0.46);
  background: rgba(232, 212, 162, 0.08);
  color: var(--cs-ivory);
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.16s, border-color 0.16s, transform 0.16s;
}
.cs-close-btn:hover {
  background: rgba(232, 212, 162, 0.24);
  border-color: var(--cs-gold-bright);
  transform: rotate(90deg);
}

/* Filter Tabs */
.cs-tabs {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 8px 14px;
  border-bottom: 1px solid rgba(232, 212, 162, 0.14);
  background: rgba(8, 12, 24, 0.38);
  overflow-x: auto;
  scrollbar-width: none;
}
.cs-tabs::-webkit-scrollbar { display: none; }
.cs-tab-btn {
  appearance: none;
  border: 1px solid rgba(232, 212, 162, 0.20);
  background: rgba(255, 255, 255, 0.03);
  color: #b7c6e0;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  padding: 5px 9px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: all 0.16s ease;
}
.cs-tab-btn:hover {
  color: #fff;
  border-color: rgba(232, 212, 162, 0.48);
  background: rgba(232, 212, 162, 0.10);
}
.cs-tab-btn.cs-tab-featured {
  color: #ffe8a8;
  border-color: rgba(255, 214, 112, 0.44);
  background: linear-gradient(135deg, rgba(255, 212, 102, 0.13) 0%, rgba(232, 164, 68, 0.06) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 245, 204, 0.14);
}
.cs-tab-btn.cs-tab-featured:hover {
  color: #fff8de;
  border-color: rgba(255, 228, 146, 0.78);
  background: linear-gradient(135deg, rgba(255, 216, 114, 0.22) 0%, rgba(232, 164, 68, 0.12) 100%);
  box-shadow: 0 0 12px rgba(255, 210, 102, 0.22);
}
.cs-tab-btn.active {
  color: #141b2e;
  background: linear-gradient(180deg, #fff5da 0%, #e5c480 100%);
  border-color: #fff5da;
  font-weight: 700;
  box-shadow: 0 2px 12px rgba(232, 212, 162, 0.30);
}
.cs-tab-btn.cs-tab-featured.active {
  color: #16140c;
  background: linear-gradient(180deg, #fff8df 0%, #f0c462 100%);
  border-color: #fff7d8;
  box-shadow: 0 2px 14px rgba(255, 212, 106, 0.46);
}
.cs-tab-cnt {
  font-size: 9.8px;
  opacity: 0.78;
}

/* Upload Dropzone */
.cs-upload-wrap {
  flex-shrink: 0;
  padding: 10px 18px 6px;
}
#csUploadZone {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 11px;
  border: 1.5px dashed rgba(232, 212, 162, 0.56);
  background: linear-gradient(135deg, rgba(232, 212, 162, 0.08) 0%, rgba(94, 244, 255, 0.05) 100%);
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, transform 0.14s ease;
}
#csUploadZone:hover {
  border-color: var(--cs-gold-bright);
  background: linear-gradient(135deg, rgba(232, 212, 162, 0.15) 0%, rgba(94, 244, 255, 0.09) 100%);
  box-shadow: 0 6px 20px rgba(4, 8, 22, 0.36), 0 0 18px rgba(232, 212, 162, 0.18);
  transform: translateY(-1px);
}
#csUploadZone.dragover {
  border-style: solid;
  border-color: #9bf6ff;
  background: linear-gradient(135deg, rgba(94, 244, 255, 0.20) 0%, rgba(232, 212, 162, 0.18) 100%);
  box-shadow: 0 0 0 2px rgba(94, 244, 255, 0.32), 0 8px 26px rgba(94, 244, 255, 0.24);
  transform: scale(1.01);
}
.cs-upload-ico {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: var(--cs-gold-bright);
  background: radial-gradient(circle at 35% 25%, rgba(232, 212, 162, 0.28), rgba(20, 30, 56, 0.72));
  border: 1px solid rgba(232, 212, 162, 0.50);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
}
.cs-upload-copy {
  flex: 1;
  min-width: 0;
}
.cs-upload-main {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--cs-gold-bright);
  line-height: 1.25;
}
.cs-upload-sub {
  margin-top: 2px;
  font-size: 11px;
  color: #bccbe5;
  line-height: 1.3;
}
.cs-upload-ext {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex-shrink: 0;
}
.cs-upload-ext span {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-align: center;
  border: 1px solid rgba(232, 212, 162, 0.36);
  background: rgba(10, 15, 30, 0.72);
  color: var(--cs-gold);
}
#csFileInput {
  display: none;
}

/* Inline Upload / Status Toast */
#csUploadToast {
  display: none;
  margin-top: 7px;
  padding: 6px 11px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.35;
}
#csUploadToast.show {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
#csUploadToast.error {
  background: rgba(140, 26, 44, 0.36);
  border: 1px solid rgba(255, 108, 126, 0.65);
  color: #ffd0d6;
}
#csUploadToast.success {
  background: rgba(24, 112, 74, 0.34);
  border: 1px solid rgba(106, 240, 168, 0.58);
  color: #c8ffe0;
}

/* Scrollable 2-Column Character Grid */
.cs-grid-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 6px 18px 14px;
  scrollbar-width: thin;
  scrollbar-color: rgba(232, 212, 162, 0.42) rgba(10, 15, 30, 0.3);
}
.cs-grid-scroll::-webkit-scrollbar {
  width: 6px;
}
.cs-grid-scroll::-webkit-scrollbar-track {
  background: rgba(10, 15, 30, 0.3);
}
.cs-grid-scroll::-webkit-scrollbar-thumb {
  background: rgba(232, 212, 162, 0.42);
  border-radius: 999px;
}
#csGrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

/* Individual Character Card */
.cs-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border-radius: 11px;
  border: 1px solid rgba(232, 212, 162, 0.20);
  background: linear-gradient(145deg, rgba(22, 31, 56, 0.72) 0%, rgba(12, 17, 34, 0.84) 100%);
  cursor: pointer;
  overflow: hidden;
  transition: transform 0.16s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}
.cs-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 14% 50%, var(--card-glow, rgba(94, 244, 255, 0.14)), transparent 62%);
  pointer-events: none;
  opacity: 0.75;
}
.cs-card:hover {
  transform: translateY(-1px);
  border-color: rgba(232, 212, 162, 0.56);
  background: linear-gradient(145deg, rgba(30, 42, 72, 0.82) 0%, rgba(16, 22, 42, 0.90) 100%);
  box-shadow: 0 6px 18px rgba(4, 8, 22, 0.45);
}
.cs-card:focus-visible {
  outline: 2px solid var(--cs-gold-bright);
  outline-offset: 2px;
}
.cs-card.selected {
  border-color: #f3d796;
  background: linear-gradient(145deg, rgba(44, 48, 72, 0.88) 0%, rgba(18, 24, 44, 0.94) 100%);
  box-shadow:
    0 0 0 1px rgba(255, 236, 178, 0.52),
    0 8px 22px rgba(4, 8, 22, 0.54),
    0 0 18px rgba(232, 212, 162, 0.22);
}
.cs-card.cs-card-custom {
  padding-right: 30px;
}
.cs-card.cs-card-featured {
  border-color: rgba(245, 214, 134, 0.44);
  background: linear-gradient(142deg, rgba(30, 38, 66, 0.84) 0%, rgba(14, 19, 38, 0.90) 64%, rgba(24, 22, 44, 0.92) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 242, 200, 0.22),
    inset 0 0 16px var(--card-glow, rgba(245, 214, 134, 0.16)),
    0 4px 16px rgba(4, 8, 22, 0.42);
}
.cs-card.cs-card-featured::after {
  content: '';
  position: absolute;
  top: 0;
  left: 10%;
  right: 10%;
  height: 1.5px;
  pointer-events: none;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 238, 178, 0.72) 38%, var(--card-accent, #5ef4ff) 66%, transparent 100%);
  opacity: 0.82;
}
.cs-card.cs-card-featured:hover {
  border-color: rgba(255, 232, 164, 0.76);
  box-shadow:
    inset 0 1px 0 rgba(255, 246, 214, 0.30),
    0 6px 20px rgba(4, 8, 22, 0.50),
    0 0 18px var(--card-glow, rgba(255, 214, 114, 0.24));
}
.cs-card.cs-card-featured.selected {
  border-color: #ffe299;
  box-shadow:
    0 0 0 1px rgba(255, 236, 178, 0.62),
    0 8px 24px rgba(4, 8, 22, 0.58),
    0 0 22px var(--card-glow, rgba(255, 214, 114, 0.32));
}
.cs-card.cs-card-form2 {
  border-color: var(--card-accent-line, rgba(255, 224, 132, 0.56));
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 220, 0.28),
    inset 0 0 20px var(--card-glow, rgba(94, 244, 255, 0.22)),
    0 4px 18px rgba(4, 8, 22, 0.48),
    0 0 14px var(--card-glow-soft, rgba(94, 244, 255, 0.16));
}
.cs-card.cs-card-form2::after {
  background: linear-gradient(90deg, transparent 0%, var(--card-accent, #5ef4ff) 32%, #fff2c2 52%, var(--card-accent, #5ef4ff) 72%, transparent 100%);
  opacity: 0.95;
}
.cs-card-legend-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 5px;
  margin-top: 2px;
  min-width: 0;
}
.cs-form-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1.5px 7px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  line-height: 1.25;
  white-space: nowrap;
  flex-shrink: 0;
}
.cs-form-pill.cs-form-tier2 {
  color: #fffef5;
  background: linear-gradient(135deg, var(--form-bg, var(--cs-accent-glow)) 0%, rgba(255, 214, 102, 0.34) 100%);
  border: 1px solid var(--form-accent, var(--cs-accent));
  box-shadow:
    0 0 10px var(--form-glow, var(--cs-accent-glow)),
    inset 0 1px 0 rgba(255, 250, 224, 0.42);
  text-shadow: 0 1px 4px rgba(6, 10, 22, 0.9);
}
.cs-form-pill.cs-form-tier1 {
  color: #dce9ff;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(232, 212, 162, 0.38);
}
.cs-legend-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1.5px 7px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  line-height: 1.25;
  white-space: nowrap;
  flex-shrink: 0;
  color: #fff6d6;
  background: linear-gradient(135deg, rgba(255, 216, 108, 0.26) 0%, rgba(228, 166, 62, 0.14) 100%);
  border: 1px solid rgba(255, 224, 132, 0.72);
  box-shadow: 0 0 10px rgba(255, 210, 96, 0.26), inset 0 1px 0 rgba(255, 248, 216, 0.28);
  text-shadow: 0 1px 3px rgba(10, 8, 2, 0.72);
}
.cs-brawler-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1.5px 7px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  line-height: 1.25;
  white-space: nowrap;
  flex-shrink: 0;
  color: #ffeae2;
  background: linear-gradient(135deg, rgba(255, 102, 72, 0.28) 0%, rgba(196, 42, 86, 0.20) 100%);
  border: 1px solid rgba(255, 148, 108, 0.76);
  box-shadow: 0 0 10px rgba(255, 94, 72, 0.28), inset 0 1px 0 rgba(255, 232, 220, 0.28);
  text-shadow: 0 1px 3px rgba(14, 4, 8, 0.78);
}

.cs-crest {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 38% 30%, var(--card-glow, rgba(94, 244, 255, 0.24)), rgba(10, 15, 30, 0.94));
  border: 1.5px solid var(--card-accent, #5ef4ff);
  box-shadow: 0 0 14px var(--card-glow, rgba(94, 244, 255, 0.24)), inset 0 0 8px var(--card-glow, rgba(94, 244, 255, 0.16));
  font-size: 18px;
  z-index: 1;
}
.cs-crest::after {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1px dashed rgba(232, 212, 162, 0.34);
  pointer-events: none;
}
.cs-card.selected .cs-crest::after {
  border-color: rgba(255, 238, 186, 0.78);
}

.cs-card-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.cs-card-top {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.cs-card-name {
  font-size: 13.5px;
  font-weight: 700;
  color: #fffaf0;
  min-width: 0;
  flex: 0 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-card-title {
  font-size: 11px;
  color: #b7c6e0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-card-foot {
  margin-top: 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  min-height: 16px;
}
.cs-card-elem {
  font-size: 10px;
  font-weight: 600;
  color: var(--card-accent, #5ef4ff);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cs-selected-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #161d30;
  background: linear-gradient(180deg, #fff5d6, #e5c37b);
  box-shadow: 0 0 8px rgba(243, 215, 150, 0.45);
  white-space: nowrap;
  flex-shrink: 0;
}
.cs-inuse-tag {
  font-size: 9.5px;
  font-weight: 700;
  color: #9bf6bc;
  white-space: nowrap;
  flex-shrink: 0;
}

.cs-card-del {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 3;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid rgba(255, 140, 154, 0.48);
  background: rgba(34, 14, 24, 0.84);
  color: #ffb8c2;
  font-size: 10px;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background 0.14s, color 0.14s, transform 0.14s;
}
.cs-card-del:hover {
  background: rgba(210, 48, 72, 0.92);
  color: #fff;
  transform: scale(1.1);
}

.cs-empty-state {
  grid-column: 1 / -1;
  padding: 26px 18px;
  border-radius: 12px;
  border: 1px dashed rgba(232, 212, 162, 0.30);
  background: rgba(14, 20, 38, 0.56);
  text-align: center;
}
.cs-empty-state p {
  font-size: 12.5px;
  color: #c2d0ea;
  margin-bottom: 10px;
}
.cs-empty-btn {
  padding: 7px 14px;
  border-radius: 999px;
  border: 1px solid rgba(232, 212, 162, 0.58);
  background: rgba(232, 212, 162, 0.14);
  color: var(--cs-gold-bright);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.cs-empty-btn:hover {
  background: rgba(232, 212, 162, 0.26);
}

/* Sticky Footer CTA */
#csFooter {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 18px 13px;
  border-top: 1px solid rgba(232, 212, 162, 0.24);
  background: linear-gradient(180deg, rgba(12, 18, 35, 0.90) 0%, rgba(8, 12, 24, 0.98) 100%);
}
.cs-btn-secondary {
  padding: 11px 18px;
  border-radius: 999px;
  border: 1px solid rgba(232, 212, 162, 0.42);
  background: rgba(255, 255, 255, 0.05);
  color: var(--cs-ivory);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.16s, border-color 0.16s;
}
.cs-btn-secondary:hover:not(:disabled) {
  background: rgba(232, 212, 162, 0.16);
  border-color: var(--cs-gold-bright);
}
.cs-btn-primary {
  flex: 1;
  min-width: 0;
  padding: 11px 18px;
  border-radius: 999px;
  border: 1.5px solid #fff7e0;
  background: linear-gradient(100deg, #e4bf74 0%, #fff4d3 50%, #e4bf74 100%);
  color: #151c2e;
  font-family: inherit;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 6px 22px rgba(6, 10, 24, 0.56), 0 0 22px rgba(232, 212, 162, 0.36);
  transition: transform 0.15s ease, filter 0.16s ease, box-shadow 0.16s ease;
}
.cs-btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  filter: brightness(1.06);
  box-shadow: 0 8px 26px rgba(6, 10, 24, 0.62), 0 0 30px rgba(255, 224, 146, 0.54);
}
.cs-btn-primary:active:not(:disabled) {
  transform: translateY(0) scale(0.99);
}
.cs-btn-primary:disabled,
.cs-btn-secondary:disabled {
  opacity: 0.62;
  cursor: not-allowed;
  transform: none;
}

/* Responsive safeguards for 1280x720 and compact screens */
@media (max-width: 1240px) {
  .cs-stage-hint { display: none; }
}
@media (max-width: 1180px) {
  .cs-pill-btn { padding: 4px 8px; font-size: 11px; }
  .cs-form-switch-btn { padding: 5px 11px; font-size: 11px; }
  #csInfoPlaque,
  #csInfoPlaque.cs-plaque-featured { width: min(320px, calc(100% - 28px)); padding: 11px 13px; }
}
@media (max-width: 960px) {
  .cs-shell { grid-template-columns: 46% 54%; }
  #csGrid { grid-template-columns: 1fr; }
  .cs-stage-top { flex-direction: column; align-items: flex-start; gap: 6px; }
}
@media (max-height: 680px) {
  .cs-stage-form-bar { padding: 6px 14px 0; }
  .cs-header { padding: 9px 15px 8px; }
  .cs-tabs { padding: 6px 14px; }
  .cs-upload-wrap { padding: 7px 15px 4px; }
  #csUploadZone { padding: 8px 11px; }
  .cs-grid-scroll { padding: 5px 15px 10px; }
  #csFooter { padding: 8px 15px 10px; }
  .cs-btn-primary, .cs-btn-secondary { padding: 9px 14px; font-size: 12px; }
  #csInfoPlaque,
  #csInfoPlaque.cs-plaque-featured { padding: 8px 11px; left: 12px; bottom: 12px; }
  .cs-plaque-desc { -webkit-line-clamp: 1; }
  .cs-moves-wrap { margin-top: 4px; padding-top: 4px; }
  .cs-moves-grid { gap: 2.5px 3.5px; }
  .cs-move-chip { font-size: 8.8px; padding: 1px 5.5px; }
}
@media (prefers-reduced-motion: reduce) {
  .cs-astrolabe, .cs-spinner { animation: none; }
}
`;
  document.head.appendChild(style);
}

export function createCharacterSelectUI(ctx = {}) {
  const {
    THREE = null,
    GLTFLoader = null,
    importVRM = null,
    enhanceVRMTextures = null,
    buildProcPreview = null,
    getInitialId = null,
    onConfirm = null,
    onClose = null,
  } = ctx || {};

  const hasDOM = typeof document !== 'undefined' && typeof window !== 'undefined';

  // Roster state (clones built-in roster so each UI instance stays clean & mutable for custom uploads)
  const roster = (Array.isArray(CHARACTER_ROSTER) ? CHARACTER_ROSTER : [])
    .map((entry) => normalizeEntry(entry, false))
    .filter(Boolean);

  const trackedObjectUrls = new Set();

  function safeGetInitialId() {
    try {
      const id = typeof getInitialId === 'function' ? getInitialId() : null;
      return id ? String(id) : null;
    } catch {
      return null;
    }
  }

  function findById(id) {
    if (!id) return null;
    return roster.find((c) => c.id === id) || null;
  }

  function getPairedEntry(entry) {
    if (!entry || !entry.formPairId || entry.formPairId === entry.id) return null;
    return findById(entry.formPairId);
  }

  let opened = false;
  let disposed = false;
  let fromTitle = false;
  let activeGameId = safeGetInitialId() || roster[0]?.id || null;
  let selectedId = activeGameId;
  let previewEntry = findById(selectedId) || roster[0] || null;
  let activeFilter = 'all';
  let confirming = false;

  // Preview 3D studio state
  let loading = false;
  let loadSeq = 0;
  let loadedPreviewId = null;
  let previewKind = previewEntry ? previewEntry.format : null;
  let meshCount = 0;
  let currentPose = 'idle';
  let viewMode = 'full';
  let spinning = true;
  let lastDrawCalls = 0;

  // Camera & turntable state
  let yaw = -0.18;
  let yawVel = 0;
  let portraitFocusT = 0;
  let camDist = VIEW_PRESETS.full.dist;
  let targetDist = VIEW_PRESETS.full.dist;
  let camLookY = VIEW_PRESETS.full.lookY;
  let targetLookY = VIEW_PRESETS.full.lookY;
  let dragging = false;
  let dragLastX = 0;
  let dragLastTime = 0;
  let activePointerId = null;

  // Three.js lazy handles
  let renderer = null;
  let scene = null;
  let camera = null;
  let avatarHost = null;
  let pedestal = null;
  let previewEyeTarget = null;
  let hemiLight = null;
  let keyLight = null;
  let fillLight = null;
  let rimLight = null;
  let accentPoint = null;
  let uplightPoint = null;
  let currentAccentColor = null;
  let targetAccentColor = null;
  let currentSecondaryRimColor = null;
  let targetSecondaryRimColor = null;
  let currentAvatar = null;
  let cachedVRMMod = null;
  let rafId = 0;
  let lastFrameMs = 0;
  let studioElapsed = 0;
  let resizeObserver = null;
  let toastTimer = 0;

  // DOM refs
  let modalEl = null;
  let stageWrapEl = null;
  let canvasEl = null;
  let loadingOverlayEl = null;
  let infoPlaqueEl = null;
  let countPillEl = null;
  let tabsEl = null;
  let uploadZoneEl = null;
  let fileInputEl = null;
  let uploadToastEl = null;
  let gridEl = null;
  let confirmBtnEl = null;
  let cancelBtnEl = null;
  let closeBtnEl = null;
  let viewFullBtnEl = null;
  let viewPortraitBtnEl = null;
  let spinBtnEl = null;
  let formSwitchBtnEl = null;
  let poseBtns = [];
  let panelEl = null;

  async function resolveVRMModule() {
    if (cachedVRMMod) return cachedVRMMod;
    if (typeof importVRM === 'function') {
      cachedVRMMod = await importVRM();
      return cachedVRMMod;
    }
    return null;
  }

  function showInlineToast(message, type = 'error') {
    if (!hasDOM || !uploadToastEl) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = 0;
    }
    uploadToastEl.className = `show ${type}`;
    uploadToastEl.textContent = String(message || '');
    toastTimer = setTimeout(() => {
      if (uploadToastEl) {
        uploadToastEl.className = '';
        uploadToastEl.textContent = '';
      }
      toastTimer = 0;
    }, 4200);
  }

  function applyThemeAccent(entry) {
    const hex = sanitizeHex(entry?.accent, '#5ef4ff');
    const rimPalette = resolveStudioRimPalette(entry);
    if (hasDOM && modalEl) {
      modalEl.style.setProperty('--cs-accent', hex);
      modalEl.style.setProperty('--cs-accent-soft', hexToRgba(hex, 0.20));
      modalEl.style.setProperty('--cs-accent-glow', hexToRgba(hex, 0.44));
    }
    if (THREE && targetAccentColor) {
      targetAccentColor.set(rimPalette.primary);
    }
    if (THREE && targetSecondaryRimColor) {
      targetSecondaryRimColor.set(rimPalette.secondary);
    }
    if (pedestal && typeof pedestal.setAccent === 'function') {
      try { pedestal.setAccent(hex); } catch {}
    }
  }

  function updateInfoPlaque(entry) {
    if (!hasDOM || !infoPlaqueEl) return;
    const e = entry || findById(selectedId) || roster[0];
    if (!e) {
      infoPlaqueEl.innerHTML = '';
      return;
    }
    const fmt = String(e.format || 'proc').toLowerCase();
    const fmtCls = fmt === 'vrm' ? 'fmt-vrm' : fmt === 'glb' ? 'fmt-glb' : 'fmt-proc';
    const isCustom = isCustomEntry(e);
    const isFeatured = isFeaturedEntry(e);
    const isBrawler = isBrawlerEntry(e);
    const formBadge = getFormBadgeLabel(e);
    const isForm2 = isForm2Entry(e);
    const isInUse = e.id === activeGameId;
    const stats = e.stats || { atk: 88, spd: 88, mag: 86 };
    const signatureMoves = getSignatureMoves(e);
    const hasMoves = signatureMoves.length > 0;

    infoPlaqueEl.classList.toggle('cs-plaque-featured', isFeatured || hasMoves);

    const formPillHtml = formBadge
      ? `<span class="cs-form-pill ${isForm2 ? 'cs-form-tier2' : 'cs-form-tier1'}">${isForm2 ? '⚡ ' : ''}${escHtml(formBadge)}</span>`
      : '';
    const brawlerPillHtml = isBrawler
      ? `<span class="cs-brawler-pill" title="${escHtml(e.basicOrbTitle || 'Quyền cước cận chiến 6 đòn')}">👊 QUYỀN THUẬT</span>`
      : '';

    const movesHtml = hasMoves
      ? `
      <div class="cs-moves-wrap">
        <div class="cs-moves-label">✦ Chiêu thức độc quyền</div>
        <div class="cs-moves-list cs-moves-grid">
          ${signatureMoves.map((mv) => `<span class="cs-move-chip" title="${escHtml(mv)}">${escHtml(formatMoveChipLabel(mv))}</span>`).join('')}
        </div>
      </div>`
      : '';

    infoPlaqueEl.innerHTML = `
      <div class="cs-plaque-tags">
        <span class="cs-elem-pill"><span>${escHtml(e.badge)}</span><span>${escHtml(e.element)}</span></span>
        <span class="cs-fmt-pill ${fmtCls}">${escHtml(formatTagLabel(e))}</span>
        ${formPillHtml}
        ${brawlerPillHtml}
        ${isFeatured ? '<span class="cs-legend-pill">★ CHIÊU RIÊNG</span>' : ''}
        ${isCustom ? '<span class="cs-fmt-pill fmt-custom">TẢI LÊN</span>' : ''}
        ${isInUse ? '<span class="cs-fmt-pill fmt-active">★ ĐANG DÙNG</span>' : ''}
      </div>
      <div class="cs-plaque-head">
        <div class="cs-plaque-name">${escHtml(e.name)}</div>
        <div class="cs-plaque-sub">${escHtml(e.title)}</div>
      </div>
      <div class="cs-plaque-desc">${escHtml(e.desc)}</div>
      ${movesHtml}
      <div class="cs-stats">
        <div class="cs-stat-row">
          <span class="cs-stat-lbl">Kiếm thuật</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${Math.round(stats.atk)}%"></div></div>
          <span class="cs-stat-val">${Math.round(stats.atk)}</span>
        </div>
        <div class="cs-stat-row">
          <span class="cs-stat-lbl">Tốc độ</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${Math.round(stats.spd)}%"></div></div>
          <span class="cs-stat-val">${Math.round(stats.spd)}</span>
        </div>
        <div class="cs-stat-row">
          <span class="cs-stat-lbl">Aether</span>
          <div class="cs-stat-track"><div class="cs-stat-fill" style="width:${Math.round(stats.mag)}%"></div></div>
          <span class="cs-stat-val">${Math.round(stats.mag)}</span>
        </div>
      </div>
    `;
  }

  function updateFormSwitchButton(entry) {
    if (!hasDOM || !formSwitchBtnEl) return;
    const e = entry !== undefined ? entry : (findById(selectedId) || previewEntry || null);
    const pair = getPairedEntry(e);
    if (!e || !pair) {
      formSwitchBtnEl.hidden = true;
      formSwitchBtnEl.setAttribute('aria-hidden', 'true');
      formSwitchBtnEl.removeAttribute('data-target-id');
      formSwitchBtnEl.removeAttribute('data-target-tier');
      formSwitchBtnEl.classList.remove('is-to-form2', 'is-to-form1');
      formSwitchBtnEl.disabled = false;
      return;
    }

    const switchingToForm1 = isForm2Entry(e) || (pair.formTier === 1 && e.formTier !== 1);
    const pairAccent = sanitizeHex(pair.accent, sanitizeHex(e.accent, '#5ef4ff'));
    formSwitchBtnEl.hidden = false;
    formSwitchBtnEl.setAttribute('aria-hidden', 'false');
    formSwitchBtnEl.disabled = confirming;
    formSwitchBtnEl.dataset.targetId = pair.id;
    formSwitchBtnEl.dataset.targetTier = switchingToForm1 ? '1' : '2';
    formSwitchBtnEl.classList.toggle('is-to-form1', switchingToForm1);
    formSwitchBtnEl.classList.toggle('is-to-form2', !switchingToForm1);
    formSwitchBtnEl.style.setProperty('--pair-accent', pairAccent);
    formSwitchBtnEl.style.setProperty('--pair-bg', hexToRgba(pairAccent, 0.30));
    formSwitchBtnEl.style.setProperty('--pair-glow', hexToRgba(pairAccent, 0.46));
    formSwitchBtnEl.textContent = switchingToForm1 ? '✦ VỀ DẠNG 1' : '⚡ ĐỔI SANG DẠNG 2';
    formSwitchBtnEl.title = `Chuyển xem trước sang ${pair.name} (${pair.title})`;
    formSwitchBtnEl.setAttribute('aria-label', `${formSwitchBtnEl.textContent} — ${pair.name}`);
  }

  function updateFooterButtons() {
    if (!hasDOM || !confirmBtnEl || !cancelBtnEl) return;
    cancelBtnEl.textContent = fromTitle ? 'Quay lại' : 'Đóng';
    cancelBtnEl.disabled = confirming;
    confirmBtnEl.disabled = confirming || !findById(selectedId);
    if (formSwitchBtnEl && !formSwitchBtnEl.hidden) {
      formSwitchBtnEl.disabled = confirming;
    }
    if (confirming) {
      confirmBtnEl.textContent = '✦ Đang áp dụng...';
    } else {
      confirmBtnEl.textContent = fromTitle
        ? '✦ VÀO GAME VỚI NHÂN VẬT NÀY ✦'
        : '✓ ÁP DỤNG NHÂN VẬT';
    }
  }

  function updateControlButtons() {
    if (!hasDOM) return;
    if (viewFullBtnEl) viewFullBtnEl.classList.toggle('active', viewMode === 'full');
    if (viewPortraitBtnEl) viewPortraitBtnEl.classList.toggle('active', viewMode === 'portrait');
    if (spinBtnEl) {
      spinBtnEl.classList.toggle('active', spinning);
      spinBtnEl.setAttribute('aria-pressed', String(spinning));
    }
    for (const btn of poseBtns) {
      const isAct = btn.dataset.pose === currentPose;
      btn.classList.toggle('pose-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
  }

  function getFilteredRoster() {
    if (activeFilter === 'featured') return roster.filter((c) => isFeaturedEntry(c));
    if (activeFilter === 'vrm') return roster.filter((c) => c.format === 'vrm');
    if (activeFilter === 'glb') return roster.filter((c) => c.format === 'glb');
    if (activeFilter === 'custom') return roster.filter((c) => isCustomEntry(c));
    return roster;
  }

  function countForFilter(filterId) {
    if (filterId === 'featured') return roster.filter((c) => isFeaturedEntry(c)).length;
    if (filterId === 'vrm') return roster.filter((c) => c.format === 'vrm').length;
    if (filterId === 'glb') return roster.filter((c) => c.format === 'glb').length;
    if (filterId === 'custom') return roster.filter((c) => isCustomEntry(c)).length;
    return roster.length;
  }

  function renderTabs() {
    if (!hasDOM || !tabsEl) return;
    tabsEl.innerHTML = FILTER_TABS.map((t) => {
      const cnt = countForFilter(t.id);
      const act = activeFilter === t.id ? ' active' : '';
      const feat = t.featured ? ' cs-tab-featured' : '';
      return `<button type="button" class="cs-tab-btn${feat}${act}" data-filter="${t.id}" aria-pressed="${activeFilter === t.id}">${escHtml(t.label)} <span class="cs-tab-cnt">(${cnt})</span></button>`;
    }).join('');
  }

  function renderGrid() {
    if (!hasDOM || !gridEl) return;
    const list = getFilteredRoster();
    if (countPillEl) {
      countPillEl.textContent = `${roster.length} nhân vật`;
    }
    renderTabs();

    if (list.length === 0) {
      gridEl.innerHTML = `
        <div class="cs-empty-state">
          <p>${activeFilter === 'custom'
            ? 'Chưa có nhân vật tùy chỉnh nào. Hãy kéo thả tệp <strong>.VRM</strong> hoặc <strong>.GLB</strong> vào khung phía trên!'
            : 'Không tìm thấy nhân vật trong mục này.'}</p>
          ${activeFilter === 'custom'
            ? '<button type="button" class="cs-empty-btn" data-cs-trigger-upload="1">+ Chọn tệp .VRM / .GLB</button>'
            : ''}
        </div>
      `;
      return;
    }

    gridEl.innerHTML = list.map((entry) => {
      const isSelected = entry.id === selectedId;
      const isInUse = entry.id === activeGameId;
      const custom = isCustomEntry(entry);
      const featured = isFeaturedEntry(entry);
      const brawler = isBrawlerEntry(entry);
      const form2 = isForm2Entry(entry);
      const formBadge = getFormBadgeLabel(entry);
      const fmt = String(entry.format || 'proc').toLowerCase();
      const fmtCls = fmt === 'vrm' ? 'fmt-vrm' : fmt === 'glb' ? 'fmt-glb' : 'fmt-proc';
      const accent = sanitizeHex(entry.accent);
      const glow = hexToRgba(accent, form2 ? 0.34 : featured ? 0.30 : 0.24);
      const glowSoft = hexToRgba(accent, 0.20);
      const accentLine = hexToRgba(accent, 0.62);
      const formBg = hexToRgba(accent, 0.38);
      const formGlow = hexToRgba(accent, 0.48);
      const sizeStr = custom && entry.fileSize ? ` · ${formatFileSize(entry.fileSize)}` : '';
      const hasBadgeRow = featured || brawler || Boolean(formBadge);
      const formPillHtml = formBadge
        ? `<span class="cs-form-pill ${form2 ? 'cs-form-tier2' : 'cs-form-tier1'}" style="--form-accent:${accent};--form-bg:${formBg};--form-glow:${formGlow}">${form2 ? '⚡ ' : ''}${escHtml(formBadge)}</span>`
        : '';
      const brawlerPillHtml = brawler
        ? '<span class="cs-brawler-pill">👊 QUYỀN THUẬT</span>'
        : '';

      return `
        <div class="cs-card${isSelected ? ' selected' : ''}${featured ? ' cs-card-featured' : ''}${form2 ? ' cs-card-form2' : ''}${custom ? ' cs-card-custom' : ''}" role="button" tabindex="0"
             data-char-id="${escHtml(entry.id)}"
             aria-pressed="${isSelected}"
             style="--card-accent:${accent};--card-glow:${glow};--card-glow-soft:${glowSoft};--card-accent-line:${accentLine}">
          ${custom ? `<button type="button" class="cs-card-del" data-del-id="${escHtml(entry.id)}" title="Xóa nhân vật đã tải lên" aria-label="Xóa ${escHtml(entry.name)}">✕</button>` : ''}
          <div class="cs-crest" aria-hidden="true">${escHtml(entry.badge)}</div>
          <div class="cs-card-body">
            <div class="cs-card-top">
              <span class="cs-card-name" title="${escHtml(entry.name)}">${escHtml(entry.name)}</span>
              <span class="cs-fmt-pill ${fmtCls}">${escHtml(formatShortTag(entry))}</span>
              ${custom ? '<span class="cs-fmt-pill fmt-custom">TẢI LÊN</span>' : ''}
            </div>
            <div class="cs-card-title">${escHtml(entry.title)}${escHtml(sizeStr)}</div>
            ${hasBadgeRow ? `<div class="cs-card-legend-row">${formPillHtml}${brawlerPillHtml}${featured ? '<span class="cs-legend-pill">★ CHIÊU RIÊNG</span>' : ''}</div>` : ''}
            <div class="cs-card-foot">
              <span class="cs-card-elem">${escHtml(entry.element)}</span>
              ${isSelected
                ? '<span class="cs-selected-tag">✓ ĐANG CHỌN</span>'
                : isInUse
                  ? '<span class="cs-inuse-tag">★ ĐANG DÙNG</span>'
                  : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function setLoadingState(isLoading, entry) {
    loading = Boolean(isLoading);
    if (!hasDOM || !loadingOverlayEl) return;
    loadingOverlayEl.classList.toggle('show', loading);
    const txt = loadingOverlayEl.querySelector('.cs-loading-text');
    if (txt && entry) {
      txt.textContent = `✦ Đang tải mô hình 3D (${entry.name})...`;
    } else if (txt) {
      txt.textContent = '✦ Đang tải mô hình 3D...';
    }
  }

  function getTargetAvatarHeight(entry = previewEntry) {
    const useAvatarH = Boolean(currentAvatar && entry && loadedPreviewId === entry.id);
    const avatarH = useAvatarH && Number.isFinite(currentAvatar.height) && currentAvatar.height > 0.5
      ? currentAvatar.height
      : 0;
    const entryH = entry && Number.isFinite(entry.targetHeight) && entry.targetHeight > 0.5
      ? entry.targetHeight
      : 0;
    const rawH = avatarH || entryH || 1.74;
    return Math.max(1.35, Math.min(2.35, rawH));
  }

  function computeCameraFraming(mode, entry = previewEntry) {
    const h = getTargetAvatarHeight(entry);
    const dh = h - 1.74;
    if (mode === 'portrait') {
      return {
        dist: Math.max(1.36, Math.min(1.78, VIEW_PRESETS.portrait.dist + dh * 0.35)),
        lookY: Math.max(1.26, Math.min(1.88, VIEW_PRESETS.portrait.lookY + dh * 0.65)),
      };
    }
    return {
      dist: Math.max(3.15, Math.min(4.20, VIEW_PRESETS.full.dist + dh * 1.10)),
      lookY: Math.max(0.84, Math.min(1.24, VIEW_PRESETS.full.lookY + dh * 0.36)),
    };
  }

  function setViewPreset(mode, entry = previewEntry, snap = false) {
    const prevMode = viewMode;
    viewMode = mode === 'portrait' ? 'portrait' : 'full';
    const framing = computeCameraFraming(viewMode, entry);
    targetDist = framing.dist;
    targetLookY = framing.lookY;
    if (viewMode === 'portrait' && prevMode !== 'portrait' && !snap) {
      portraitFocusT = 0.45;
      yawVel = 0;
    } else if (viewMode !== 'portrait') {
      portraitFocusT = 0;
    }
    if (snap) {
      camDist = targetDist;
      camLookY = targetLookY;
    }
    updateControlButtons();
  }

  function syncCameraFramingForEntry(entry, snap = false) {
    if (viewMode === 'portrait' || viewMode === 'full') {
      setViewPreset(viewMode, entry, snap);
    }
  }

  function setPose(poseId) {
    const valid = POSES.some((p) => p.id === poseId) ? poseId : 'idle';
    currentPose = valid;
    if (currentAvatar) {
      if (currentAvatar.kind === 'fallback' && typeof currentAvatar.updateFallback === 'function') {
        try { currentAvatar.updateFallback(currentPose, studioElapsed); } catch {}
      } else if (typeof applyPreviewPose === 'function') {
        try { applyPreviewPose(currentAvatar, currentPose, studioElapsed, 0.016); } catch {}
      }
    }
    updateControlButtons();
  }

  function clearCurrentAvatar() {
    if (!currentAvatar) return;
    const prev = currentAvatar;
    currentAvatar = null;
    meshCount = 0;
    if (avatarHost && prev.root) {
      try { avatarHost.remove(prev.root); } catch {}
    }
    // IMPORTANT: Never dispose shared geometries/materials cloned from live hero.procRoot!
    if (prev.ownedResources === false) {
      return;
    }
    if (prev.kind === 'vrm' || prev.kind === 'glb') {
      try {
        disposeAvatarHandle(prev, cachedVRMMod?.VRMUtils);
      } catch {}
    } else if (typeof prev.dispose === 'function') {
      try { prev.dispose(); } catch {}
    }
  }

  function initRendererLazy() {
    if (renderer || !hasDOM || !canvasEl || !THREE) return Boolean(renderer);
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      if (THREE.ACESFilmicToneMapping !== undefined) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
      }
      // Calibrated ACES Filmic exposure preserves deep matte-black outfits (Gojo F2 Shinjuku shirt)
      // while keeping skin highlights luminous and hero-colored rim edges razor sharp.
      renderer.toneMappingExposure = 0.96;
      if (renderer.shadowMap) {
        renderer.shadowMap.enabled = true;
        if (THREE.PCFSoftShadowMap !== undefined) {
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }
      }
      renderer.setClearColor(0x000000, 0);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
      camera.position.set(0, 1.24, camDist);
      camera.lookAt(0, camLookY, 0);

      previewEyeTarget = new THREE.Object3D();
      previewEyeTarget.position.set(0, 1.52, 2.5);
      scene.add(previewEyeTarget);

      // MAPPA Anime 3-Point Portrait & Full-Body Lighting Rig:
      // 1) Cool Soft Hemisphere Bounce (gentle sky fill #c8dcff + rich cool slate-indigo ground #1c2640)
      //    so shadow sides keep rich anime chromatic depth instead of flat muddy grey!
      hemiLight = new THREE.HemisphereLight(0xc8dcff, 0x1c2640, 0.56);
      scene.add(hemiLight);

      // 2) Warm Key Light at ~38° off-front, slightly elevated (~30.5° above torso) for crisp
      //    cel-shaded jawline, collarbone, and muscle definition without washing out dark outfits!
      keyLight = new THREE.DirectionalLight(0xfff1dc, 1.88);
      keyLight.position.set(2.82, 3.85, 3.61);
      keyLight.target.position.set(0, 1.15, 0);
      keyLight.castShadow = true;
      if (keyLight.shadow) {
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 0.8;
        keyLight.shadow.camera.far = 11.5;
        keyLight.shadow.camera.left = -1.65;
        keyLight.shadow.camera.right = 1.65;
        keyLight.shadow.camera.top = 2.35;
        keyLight.shadow.camera.bottom = -0.45;
        keyLight.shadow.bias = -0.00035;
        if ('normalBias' in keyLight.shadow) keyLight.shadow.normalBias = 0.018;
        if ('radius' in keyLight.shadow) keyLight.shadow.radius = 2.5;
      }
      scene.add(keyLight);
      scene.add(keyLight.target);

      // Gentle cool side fill on shadow side so facial cel-shading stays sculpted & colorful
      fillLight = new THREE.DirectionalLight(0x8cb8ff, 0.34);
      fillLight.position.set(-3.1, 1.65, 1.95);
      fillLight.target.position.set(0, 1.15, 0);
      scene.add(fillLight);
      scene.add(fillLight.target);

      // 3) Dynamic Hero-Colored Rim Back-Light (behind & slightly above character, smoothly tinting per hero)
      const activeEntry = findById(selectedId) || roster[0];
      const initHex = sanitizeHex(activeEntry?.accent, '#5ef4ff');
      const initRim = resolveStudioRimPalette(activeEntry);
      currentAccentColor = new THREE.Color(initRim.primary);
      targetAccentColor = new THREE.Color(initRim.primary);
      currentSecondaryRimColor = new THREE.Color(initRim.secondary);
      targetSecondaryRimColor = new THREE.Color(initRim.secondary);

      rimLight = new THREE.DirectionalLight(currentAccentColor, 2.15);
      rimLight.position.set(-1.65, 3.15, -3.55);
      rimLight.target.position.set(0, 1.35, 0);
      scene.add(rimLight);
      scene.add(rimLight.target);

      // Secondary counter-side hair/shoulder rim kicker positioned strictly behind right shoulder
      // (zero front wash; creates royal gold-crimson on Shanks, cyan-gold on Kaito, glacial cyan on Gojo, fierce crimson on Sukuna!)
      accentPoint = new THREE.PointLight(currentSecondaryRimColor, 2.65, 5.8, 1.7);
      accentPoint.position.set(1.35, 2.25, -1.65);
      scene.add(accentPoint);

      // Whisper-subtle rear pedestal ground bounce (kept behind ankles so it never flattens front black shirts)
      uplightPoint = new THREE.PointLight(currentAccentColor, 0.42, 3.2, 2.2);
      uplightPoint.position.set(0, 0.24, -0.35);
      scene.add(uplightPoint);

      // Celestial pedestal & character turntable host
      if (typeof createPreviewPedestal === 'function') {
        pedestal = createPreviewPedestal(THREE, initHex);
        if (pedestal && pedestal.group) {
          scene.add(pedestal.group);
        }
      }

      avatarHost = new THREE.Group();
      avatarHost.name = 'csAvatarHost';
      avatarHost.rotation.y = yaw;
      scene.add(avatarHost);

      resizeCanvas();
      if (typeof ResizeObserver !== 'undefined' && stageWrapEl) {
        resizeObserver = new ResizeObserver(() => resizeCanvas());
        resizeObserver.observe(stageWrapEl);
      }
      return true;
    } catch (err) {
      console.warn('[CharacterSelect] WebGL preview init failed, falling back to 2D roster UI:', err);
      renderer = null;
      scene = null;
      camera = null;
      return false;
    }
  }

  function resizeCanvas() {
    if (!renderer || !camera || !stageWrapEl) return;
    const rect = stageWrapEl.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function mountProcOrFallback(entry) {
    if (typeof buildProcPreview === 'function') {
      try {
        const built = buildProcPreview();
        if (built) {
          const wrap = new THREE.Group();
          wrap.name = 'csProcPreviewWrap';
          built.visible = true;
          built.position.set(0, 0, 0);
          built.rotation.set(0, 0, 0);
          wrap.add(built);
          wrap.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(built);
          let height = 1.72;
          if (!box.isEmpty()) {
            const rawH = box.max.y - box.min.y;
            if (Number.isFinite(rawH) && rawH > 0.25) {
              const targetH = entry?.targetHeight || 1.74;
              const sc = targetH / rawH;
              if (Number.isFinite(sc) && sc > 0.05 && sc < 20) {
                built.scale.multiplyScalar(sc);
                wrap.updateMatrixWorld(true);
                const box2 = new THREE.Box3().setFromObject(built);
                if (!box2.isEmpty()) {
                  const cx = (box2.min.x + box2.max.x) * 0.5;
                  const cz = (box2.min.z + box2.max.z) * 0.5;
                  built.position.x -= cx;
                  built.position.z -= cz;
                  built.position.y -= box2.min.y;
                  height = Math.max(1.2, box2.max.y - box2.min.y);
                }
              }
            }
          }
          return {
            kind: 'proc',
            entry,
            root: wrap,
            model: built,
            vrm: null,
            hb: null,
            baseY: 0,
            height,
            ownedResources: false, // shares geometries/materials with live hero.procRoot!
          };
        }
      } catch (err) {
        console.warn('[CharacterSelect] buildProcPreview failed, using silhouette fallback:', err);
      }
    }
    return buildFallbackHero(THREE, entry?.accent);
  }

  async function loadPreviewForEntry(entry, forceReload = false, opts = null) {
    if (!entry) return false;
    const seq = ++loadSeq;
    const preserveYaw = Boolean(opts && opts.preserveYaw);

    applyThemeAccent(entry);
    updateInfoPlaque(entry);
    updateFormSwitchButton(entry);
    syncCameraFramingForEntry(entry);

    if (!opened || !scene || !THREE) {
      previewEntry = entry;
      previewKind = entry.format || 'proc';
      setLoadingState(false, entry);
      return true;
    }

    if (!forceReload && loadedPreviewId === entry.id && currentAvatar) {
      previewEntry = entry;
      previewKind = currentAvatar.kind || entry.format || 'proc';
      setLoadingState(false, entry);
      return true;
    }

    // Reset hero facing cleanly to front 3/4 showcase angle when switching unrelated models,
    // while keeping smooth turntable angle when toggling Form 1 <-> Form 2 of the same hero.
    if (!preserveYaw) {
      yaw = -0.18;
      yawVel = 0;
    }

    if (entry.format === 'proc' || !entry.url) {
      setLoadingState(false, entry);
      clearCurrentAvatar();
      const procHandle = mountProcOrFallback(entry);
      if (seq !== loadSeq || disposed) {
        if (procHandle && procHandle.ownedResources && typeof procHandle.dispose === 'function') {
          try { procHandle.dispose(); } catch {}
        }
        return false;
      }
      currentAvatar = procHandle;
      avatarHost.add(procHandle.root);
      avatarHost.rotation.y = yaw;
      loadedPreviewId = entry.id;
      previewEntry = entry;
      previewKind = procHandle.kind;
      meshCount = countMeshes(procHandle.root);
      syncCameraFramingForEntry(entry);
      return true;
    }

    setLoadingState(true, entry);
    try {
      await resolveVRMModule();
      const loaded = await loadAvatarModel(
        {
          THREE,
          GLTFLoader,
          importVRM: resolveVRMModule,
          enhanceVRMTextures,
          vrmEyeTarget: previewEyeTarget,
          forPreview: true,
        },
        entry
      );

      // Race-condition & lifecycle guard: immediately dispose stale loads!
      if (seq !== loadSeq || disposed) {
        try { disposeAvatarHandle(loaded, cachedVRMMod?.VRMUtils); } catch {}
        return false;
      }

      clearCurrentAvatar();
      loaded.ownedResources = true;
      currentAvatar = loaded;
      avatarHost.add(loaded.root);
      avatarHost.rotation.y = yaw;
      loadedPreviewId = entry.id;
      previewEntry = entry;
      previewKind = loaded.kind || entry.format;
      meshCount = countMeshes(loaded.root);
      if (typeof applyPreviewPose === 'function') {
        try {
          applyPreviewPose(loaded, currentPose, studioElapsed, 0);
          applyPreviewPose(loaded, currentPose, studioElapsed, 0.016);
        } catch {}
      }
      setLoadingState(false, entry);
      syncCameraFramingForEntry(entry);
      return true;
    } catch (err) {
      if (seq !== loadSeq || disposed) return false;
      console.warn(`[CharacterSelect] Failed to load preview for "${entry.name}":`, err);
      clearCurrentAvatar();
      const fallback = buildFallbackHero(THREE, entry.accent);
      currentAvatar = fallback;
      avatarHost.add(fallback.root);
      avatarHost.rotation.y = yaw;
      loadedPreviewId = entry.id;
      previewEntry = entry;
      previewKind = 'fallback';
      meshCount = countMeshes(fallback.root);
      setLoadingState(false, entry);
      syncCameraFramingForEntry(entry);
      showInlineToast(
        `Không thể tải mô hình "${entry.name}". Kiểm tra lại tệp .VRM / .GLB!`,
        'error'
      );
      return false;
    }
  }

  function stopLoop() {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = 0;
    lastDrawCalls = 0;
  }

  function renderFrame(nowMs) {
    if (!opened || disposed || !renderer || !scene || !camera) {
      rafId = 0;
      lastDrawCalls = 0;
      return;
    }
    rafId = requestAnimationFrame(renderFrame);

    const safeNow = Number.isFinite(nowMs) ? nowMs : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const rawDt = lastFrameMs > 0 ? (safeNow - lastFrameMs) * 0.001 : 0.016;
    lastFrameMs = safeNow;
    const dt = Math.min(Math.max(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001), 0.04);
    studioElapsed = Number.isFinite(studioElapsed) ? (studioElapsed + dt) : dt;

    // Smooth hero-colored MAPPA studio rim back-light & kicker color transition
    const kCol = 1 - Math.exp(-dt * 6.0);
    if (currentAccentColor && targetAccentColor) {
      currentAccentColor.lerp(targetAccentColor, kCol);
      if (rimLight) rimLight.color.copy(currentAccentColor);
      if (uplightPoint) uplightPoint.color.copy(currentAccentColor);
    }
    if (currentSecondaryRimColor && targetSecondaryRimColor) {
      currentSecondaryRimColor.lerp(targetSecondaryRimColor, kCol);
      if (accentPoint) accentPoint.color.copy(currentSecondaryRimColor);
    }

    // Smooth camera zoom & vertical framing
    const kCam = 1 - Math.exp(-dt * 8.5);
    camDist += (targetDist - camDist) * kCam;
    camLookY += (targetLookY - camLookY) * kCam;
    const zoomFrac = Math.max(0, Math.min(1, (camDist - 1.35) / 2.2));
    const activeRim = resolveStudioRimPalette(previewEntry || findById(selectedId));
    // Subtle Portrait <-> Full-Body + per-hero MAPPA lighting balance (crisp indigo/brass/eyes on Young Gojo, vibrant Gi/hair on Goku)
    if (keyLight) keyLight.intensity = (1.72 + zoomFrac * 0.16) * (activeRim.keyMul || 1.0);
    if (fillLight) fillLight.intensity += ((activeRim.fillIntensity || 0.34) - fillLight.intensity) * kCol;
    if (hemiLight) hemiLight.intensity += ((activeRim.hemiIntensity || 0.56) - hemiLight.intensity) * kCol;
    if (rimLight) rimLight.intensity = (1.98 + zoomFrac * 0.22) * (activeRim.rimMul || 1.0);
    if (accentPoint) accentPoint.intensity = (2.35 + zoomFrac * 0.32) * (activeRim.accentMul || 1.0);
    const camY = camLookY + 0.05 + zoomFrac * 0.25;
    camera.position.set(0, camY, camDist);
    camera.lookAt(0, camLookY, 0);
    if (previewEyeTarget) {
      const eyeOffset = 0.08 + zoomFrac * 0.34;
      previewEyeTarget.position.set(0, camLookY + eyeOffset, camDist);
    }

    // Turntable drag inertia, portrait face focus & auto-rotate
    if (!dragging) {
      if (portraitFocusT > 0) {
        portraitFocusT = Math.max(0, portraitFocusT - dt);
        let dYaw = (-0.14 - yaw) % (Math.PI * 2);
        if (dYaw > Math.PI) dYaw -= Math.PI * 2;
        if (dYaw < -Math.PI) dYaw += Math.PI * 2;
        yaw += dYaw * (1 - Math.exp(-dt * 9.5));
        yawVel = 0;
      } else if (Math.abs(yawVel) > 0.005) {
        yaw += yawVel * dt;
        yawVel *= Math.exp(-dt * 5.4);
      } else {
        yawVel = 0;
        if (spinning) {
          yaw += dt * (viewMode === 'portrait' ? 0.14 : 0.28);
        }
      }
    }
    if (avatarHost) {
      avatarHost.rotation.y = yaw;
    }

    // Pedestal rune rings & starlight motes
    if (pedestal && typeof pedestal.update === 'function') {
      try { pedestal.update(dt, studioElapsed); } catch {}
    }

    // Live 3D pose animation
    if (currentAvatar) {
      if (currentAvatar.kind === 'fallback' && typeof currentAvatar.updateFallback === 'function') {
        currentAvatar.updateFallback(currentPose, studioElapsed);
      } else if (typeof applyPreviewPose === 'function') {
        try {
          applyPreviewPose(currentAvatar, currentPose, studioElapsed, dt);
        } catch {}
      }
    }

    renderer.render(scene, camera);
    lastDrawCalls = renderer.info?.render?.calls ?? 0;
  }

  function startLoop() {
    if (!opened || disposed || !renderer || rafId) return;
    lastFrameMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    rafId = requestAnimationFrame(renderFrame);
  }

  async function selectById(id, opts = null) {
    const entry = findById(id);
    if (!entry) return false;
    selectedId = entry.id;
    if (opts && opts.ensureVisible) {
      const visible = getFilteredRoster().some((c) => c.id === entry.id);
      if (!visible) activeFilter = 'all';
    }
    renderGrid();
    updateFormSwitchButton(entry);
    updateFooterButtons();
    if (opts && opts.scrollIntoView && hasDOM && gridEl) {
      const cards = gridEl.querySelectorAll('[data-char-id]');
      for (let i = 0; i < cards.length; i += 1) {
        if (cards[i].dataset.charId === entry.id) {
          try { cards[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch {}
          break;
        }
      }
    }
    await loadPreviewForEntry(entry, false, opts);
    return true;
  }

  async function togglePairedForm() {
    if (confirming) return false;
    const current = findById(selectedId) || previewEntry || null;
    const pair = getPairedEntry(current);
    if (!pair) return false;
    return selectById(pair.id, {
      preserveYaw: true,
      ensureVisible: true,
      scrollIntoView: true,
    });
  }

  async function addCustomFile(file, customName) {
    if (!file || typeof file !== 'object') {
      const msg = 'Chưa chọn tệp mô hình (.VRM hoặc .GLB).';
      showInlineToast(msg, 'error');
      throw new Error(msg);
    }
    const rawName = String(file.name || '').trim();
    const extMatch = rawName.match(/\.([a-z0-9]+)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : '';
    if (ext !== 'vrm' && ext !== 'glb') {
      const msg = `Định dạng "${ext ? '.' + ext : 'không rõ'}" không hỗ trợ! Vui lòng chọn tệp .VRM hoặc .GLB.`;
      showInlineToast(msg, 'error');
      throw new Error(msg);
    }

    const detected = detectAvatarFormat(rawName);
    const format = detected === 'vrm' || detected === 'glb' ? detected : ext;
    const baseName = String(customName || rawName.replace(/\.(vrm|glb)$/i, '') || 'Custom Avatar')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 32) || 'Nhân Vật Tùy Chỉnh';

    let objectUrl = '';
    if (typeof Blob !== 'undefined' && file instanceof Blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(file);
      trackedObjectUrls.add(objectUrl);
    } else if (typeof file.url === 'string' && file.url) {
      objectUrl = file.url;
    } else {
      objectUrl = `blob:custom-${Date.now()}-${encodeURIComponent(rawName)}`;
    }

    const created = typeof createCustomCharacterEntry === 'function'
      ? createCustomCharacterEntry({
          name: baseName,
          url: objectUrl,
          format,
          fileSize: Number(file.size) || 0,
        })
      : {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: baseName,
          url: objectUrl,
          format,
          fileSize: Number(file.size) || 0,
        };

    const entry = normalizeEntry(
      {
        ...created,
        url: created?.url || objectUrl,
        format: created?.format || format,
        fileSize: Number(file.size) || created?.fileSize || 0,
      },
      true
    );

    roster.unshift(entry);
    if (activeFilter !== 'all' && activeFilter !== 'custom' && activeFilter !== entry.format) {
      activeFilter = 'all';
    }
    showInlineToast(`✦ Đã thêm "${entry.name}" (.${format.toUpperCase()}) · Đang hiển thị 3D!`, 'success');
    await selectById(entry.id);
    return entry;
  }

  function removeCustomById(id) {
    const idx = roster.findIndex((c) => c.id === id && isCustomEntry(c));
    if (idx < 0) return;
    const [removed] = roster.splice(idx, 1);
    if (removed.url && trackedObjectUrls.has(removed.url) && removed.id !== activeGameId) {
      try { URL.revokeObjectURL(removed.url); } catch {}
      trackedObjectUrls.delete(removed.url);
    }
    if (selectedId === removed.id) {
      const next = roster[0] || null;
      selectedId = next ? next.id : null;
      if (next) {
        selectById(next.id).catch(() => {});
      } else {
        clearCurrentAvatar();
        previewEntry = null;
        loadedPreviewId = null;
        renderGrid();
        updateInfoPlaque(null);
        updateFormSwitchButton(null);
        updateFooterButtons();
      }
    } else {
      renderGrid();
    }
    showInlineToast(`Đã xóa nhân vật tùy chỉnh "${removed.name}".`, 'success');
  }

  async function handleConfirmClick() {
    if (confirming) return;
    const entry = findById(selectedId);
    if (!entry) return;
    confirming = true;
    updateFooterButtons();
    try {
      if (typeof onConfirm === 'function') {
        await onConfirm(entry, { startGame: fromTitle });
      }
      activeGameId = entry.id;
      confirming = false;
      updateFooterButtons();
      close();
    } catch (err) {
      confirming = false;
      updateFooterButtons();
      console.error('[CharacterSelect] onConfirm failed:', err);
      showInlineToast(`Không thể áp dụng nhân vật "${entry.name}". Vui lòng thử lại!`, 'error');
    }
  }

  function onWindowKeyDown(e) {
    if (!opened) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (!confirming) close();
      return;
    }
    if (!fromTitle && e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      if (!confirming) close();
      return;
    }
    // Allow internal modal controls to handle Enter/Space/Tab; modal bubble listener stops leakage to game
    if (modalEl && modalEl.contains(e.target)) return;
    // Target is outside modal (e.g., document.body): block gameplay keys completely
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
  }

  function onWindowKeyUp(e) {
    if (!opened) return;
    if (modalEl && modalEl.contains(e.target)) return;
    e.stopPropagation();
  }

  function onWindowResize() {
    if (opened) resizeCanvas();
  }

  function buildDOMOnce() {
    if (!hasDOM || modalEl) return;
    injectStyles();

    const existing = document.getElementById(MODAL_ID);
    if (existing) existing.remove();

    modalEl = document.createElement('div');
    modalEl.id = MODAL_ID;
    modalEl.tabIndex = -1;
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Phòng Chọn Nhân Vật 3D');

    const poseBtnsHtml = POSES.map(
      (p) =>
        `<button type="button" class="cs-pill-btn${p.id === currentPose ? ' pose-active' : ''}" data-pose="${p.id}" aria-pressed="${p.id === currentPose}">${escHtml(p.label)}</button>`
    ).join('');

    modalEl.innerHTML = `
      <div class="cs-shell">
        <span class="cs-corner cs-corner-tl" aria-hidden="true"></span>
        <span class="cs-corner cs-corner-tr" aria-hidden="true"></span>
        <span class="cs-corner cs-corner-bl" aria-hidden="true"></span>
        <span class="cs-corner cs-corner-br" aria-hidden="true"></span>

        <section id="csStageWrap" aria-label="Xem trước nhân vật 3D">
          <svg class="cs-astrolabe" viewBox="0 0 320 320" fill="none" stroke="currentColor" stroke-width="0.9" aria-hidden="true">
            <circle cx="160" cy="160" r="144" stroke-dasharray="3 6"/>
            <circle cx="160" cy="160" r="120"/>
            <circle cx="160" cy="160" r="88" stroke-dasharray="1 5"/>
            <path d="M160 12 L176 144 L308 160 L176 176 L160 308 L144 176 L12 160 L144 144 Z" opacity="0.45"/>
            <circle cx="160" cy="160" r="24"/>
          </svg>
          <canvas id="csPreviewCanvas"></canvas>

          <div class="cs-stage-top">
            <div class="cs-pill-group" role="toolbar" aria-label="Góc nhìn 3D">
              <button type="button" class="cs-pill-btn active" id="csViewFull" data-view="full">Toàn thân</button>
              <button type="button" class="cs-pill-btn" id="csViewPortrait" data-view="portrait">Chân dung</button>
              <span class="cs-pill-divider" aria-hidden="true"></span>
              <button type="button" class="cs-pill-btn active" id="csSpinBtn" aria-pressed="true" title="Tự động xoay 360°">⟳ Xoay</button>
            </div>
            <div class="cs-pill-group" role="toolbar" aria-label="Tư thế xem trước">
              ${poseBtnsHtml}
            </div>
          </div>

          <div class="cs-stage-form-bar" id="csFormBar">
            <button type="button" class="cs-form-switch-btn" id="csFormSwitchBtn" hidden aria-hidden="true"></button>
          </div>

          <div id="csLoadingOverlay" role="status" aria-live="polite">
            <span class="cs-spinner" aria-hidden="true"></span>
            <span class="cs-loading-text">✦ Đang tải mô hình 3D...</span>
          </div>

          <div id="csInfoPlaque"></div>
          <div class="cs-stage-hint">Kéo để xoay 360° · Cuộn để thu phóng</div>
        </section>

        <aside id="csPanel" aria-label="Thư viện nhân vật và tải lên mô hình">
          <header class="cs-header">
            <div class="cs-header-left">
              <span class="cs-title">✦ THƯ VIỆN NHÂN VẬT ✦</span>
              <span class="cs-count-pill" id="csCountPill">${roster.length} nhân vật</span>
            </div>
            <button type="button" class="cs-close-btn" id="csCloseBtn" title="Đóng (Esc)" aria-label="Đóng">✕</button>
          </header>

          <nav class="cs-tabs" id="csTabs" aria-label="Lọc nhân vật"></nav>

          <div class="cs-upload-wrap">
            <div id="csUploadZone" role="button" tabindex="0" aria-label="Tải lên tệp .VRM hoặc .GLB">
              <div class="cs-upload-ico" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 16V4"/>
                  <path d="M7 9l5-5 5 5"/>
                  <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>
                </svg>
              </div>
              <div class="cs-upload-copy">
                <div class="cs-upload-main">+ Tải lên file .VRM hoặc .GLB của bạn</div>
                <div class="cs-upload-sub">Kéo thả hoặc bấm để chọn · Xem trước 3D trực tiếp!</div>
              </div>
              <div class="cs-upload-ext" aria-hidden="true">
                <span>.VRM</span>
                <span>.GLB</span>
              </div>
            </div>
            <input type="file" id="csFileInput" accept=".vrm,.glb">
            <div id="csUploadToast" role="alert"></div>
          </div>

          <div class="cs-grid-scroll">
            <div id="csGrid"></div>
          </div>

          <footer id="csFooter">
            <button type="button" class="cs-btn-secondary" id="csCancelBtn">Đóng</button>
            <button type="button" class="cs-btn-primary" id="csConfirmBtn">✓ ÁP DỤNG NHÂN VẬT</button>
          </footer>
        </aside>
      </div>
    `;

    document.body.appendChild(modalEl);

    stageWrapEl = modalEl.querySelector('#csStageWrap');
    canvasEl = modalEl.querySelector('#csPreviewCanvas');
    loadingOverlayEl = modalEl.querySelector('#csLoadingOverlay');
    infoPlaqueEl = modalEl.querySelector('#csInfoPlaque');
    countPillEl = modalEl.querySelector('#csCountPill');
    tabsEl = modalEl.querySelector('#csTabs');
    uploadZoneEl = modalEl.querySelector('#csUploadZone');
    fileInputEl = modalEl.querySelector('#csFileInput');
    uploadToastEl = modalEl.querySelector('#csUploadToast');
    gridEl = modalEl.querySelector('#csGrid');
    confirmBtnEl = modalEl.querySelector('#csConfirmBtn');
    cancelBtnEl = modalEl.querySelector('#csCancelBtn');
    closeBtnEl = modalEl.querySelector('#csCloseBtn');
    viewFullBtnEl = modalEl.querySelector('#csViewFull');
    viewPortraitBtnEl = modalEl.querySelector('#csViewPortrait');
    spinBtnEl = modalEl.querySelector('#csSpinBtn');
    formSwitchBtnEl = modalEl.querySelector('#csFormSwitchBtn');
    poseBtns = Array.from(modalEl.querySelectorAll('[data-pose]'));
    panelEl = modalEl.querySelector('#csPanel');

    // Interactive 3D Canvas Pointer Drag & Wheel Zoom
    canvasEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragging = true;
      portraitFocusT = 0;
      activePointerId = e.pointerId;
      dragLastX = e.clientX;
      dragLastTime = performance.now();
      yawVel = 0;
      canvasEl.classList.add('dragging');
      try { canvasEl.setPointerCapture(e.pointerId); } catch {}
    });

    canvasEl.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const now = performance.now();
      const dx = e.clientX - dragLastX;
      const dtSec = Math.max(0.004, (now - dragLastTime) * 0.001);
      dragLastX = e.clientX;
      dragLastTime = now;
      const dYaw = dx * 0.0105;
      yaw += dYaw;
      yawVel = Math.max(-7.5, Math.min(7.5, dYaw / dtSec));
    });

    const endDrag = (e) => {
      if (!dragging) return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      dragging = false;
      canvasEl.classList.remove('dragging');
      try { canvasEl.releasePointerCapture(activePointerId); } catch {}
      activePointerId = null;
    };
    canvasEl.addEventListener('pointerup', endDrag);
    canvasEl.addEventListener('pointercancel', endDrag);

    canvasEl.addEventListener('dblclick', () => {
      setViewPreset(viewMode === 'portrait' ? 'full' : 'portrait');
    });

    canvasEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = Math.sign(e.deltaY) * 0.24;
        const portraitFrame = computeCameraFraming('portrait', previewEntry);
        const fullFrame = computeCameraFraming('full', previewEntry);
        targetDist = Math.max(1.22, Math.min(5.2, targetDist + delta));
        const denom = Math.max(0.25, fullFrame.dist - portraitFrame.dist);
        const tZoom = Math.max(0, Math.min(1, (targetDist - portraitFrame.dist) / denom));
        targetLookY = portraitFrame.lookY + (fullFrame.lookY - portraitFrame.lookY) * tZoom;
        viewMode = targetDist <= portraitFrame.dist + 0.36 ? 'portrait' : targetDist >= fullFrame.dist - 0.55 ? 'full' : 'custom';
        updateControlButtons();
      },
      { passive: false }
    );

    // Quick view & auto-rotate controls
    viewFullBtnEl.addEventListener('click', () => setViewPreset('full'));
    viewPortraitBtnEl.addEventListener('click', () => setViewPreset('portrait'));
    spinBtnEl.addEventListener('click', () => {
      spinning = !spinning;
      updateControlButtons();
    });
    if (formSwitchBtnEl) {
      formSwitchBtnEl.addEventListener('click', () => {
        if (!confirming) togglePairedForm().catch(() => {});
      });
    }
    for (const btn of poseBtns) {
      btn.addEventListener('click', () => setPose(btn.dataset.pose));
    }

    // Filter tabs
    tabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      activeFilter = btn.dataset.filter || 'all';
      renderGrid();
    });

    // Character card click & keyboard selection + custom delete
    gridEl.addEventListener('click', (e) => {
      const triggerUpload = e.target.closest('[data-cs-trigger-upload]');
      if (triggerUpload) {
        fileInputEl.click();
        return;
      }
      const delBtn = e.target.closest('[data-del-id]');
      if (delBtn) {
        e.stopPropagation();
        if (!confirming) removeCustomById(delBtn.dataset.delId);
        return;
      }
      const card = e.target.closest('[data-char-id]');
      if (!card || confirming) return;
      selectById(card.dataset.charId).catch(() => {});
    });

    gridEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('[data-char-id]');
      if (!card || confirming) return;
      e.preventDefault();
      selectById(card.dataset.charId).catch(() => {});
    });

    // Upload click & Drag-and-Drop
    uploadZoneEl.addEventListener('click', (e) => {
      if (e.target === fileInputEl || confirming) return;
      fileInputEl.click();
    });
    uploadZoneEl.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && !confirming) {
        e.preventDefault();
        fileInputEl.click();
      }
    });
    // Stop keyboard events originating inside modal from bubbling up to gameplay window listeners
    modalEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
    });
    modalEl.addEventListener('keyup', (e) => {
      e.stopPropagation();
    });
    fileInputEl.addEventListener('change', () => {
      const file = fileInputEl.files && fileInputEl.files[0];
      fileInputEl.value = '';
      if (!file) return;
      addCustomFile(file).catch(() => {});
    });

    // Prevent stray file drops anywhere on modal from navigating browser tab
    modalEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });
    modalEl.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadZoneEl.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file && !confirming) {
        addCustomFile(file).catch(() => {});
      }
    });
    panelEl.addEventListener('dragenter', (e) => {
      e.preventDefault();
      uploadZoneEl.classList.add('dragover');
    });
    panelEl.addEventListener('dragleave', (e) => {
      if (!panelEl.contains(e.relatedTarget)) {
        uploadZoneEl.classList.remove('dragover');
      }
    });

    // Footer & Close buttons
    closeBtnEl.addEventListener('click', () => {
      if (!confirming) close();
    });
    cancelBtnEl.addEventListener('click', () => {
      if (!confirming) close();
    });
    confirmBtnEl.addEventListener('click', () => {
      handleConfirmClick();
    });

    window.addEventListener('keydown', onWindowKeyDown, { capture: true });
    window.addEventListener('keyup', onWindowKeyUp, { capture: true });
    window.addEventListener('resize', onWindowResize);
  }

  function open(opts = {}) {
    if (disposed) return;
    fromTitle = Boolean(opts?.fromTitle);
    const requestedId = opts?.activeId || safeGetInitialId() || selectedId || roster[0]?.id;
    if (opts?.activeId && findById(opts.activeId)) {
      activeGameId = opts.activeId;
    }
    const targetEntry = findById(requestedId) || findById(selectedId) || roster[0] || null;
    if (targetEntry) {
      selectedId = targetEntry.id;
      previewEntry = targetEntry;
    }

    opened = true;
    syncCameraFramingForEntry(targetEntry, true);

    if (hasDOM) {
      buildDOMOnce();
      modalEl.classList.add('open');
      try { modalEl.focus({ preventScroll: true }); } catch {}
      renderGrid();
      updateInfoPlaque(targetEntry);
      updateFormSwitchButton(targetEntry);
      updateFooterButtons();
      updateControlButtons();
      applyThemeAccent(targetEntry);

      // Lazy-initialize dedicated 3D renderer on first open
      initRendererLazy();
      resizeCanvas();
      startLoop();
    }

    if (targetEntry) {
      loadPreviewForEntry(targetEntry).catch(() => {});
    }
  }

  function close() {
    if (!opened) return;
    opened = false;
    dragging = false;
    portraitFocusT = 0;
    activePointerId = null;
    stopLoop();

    if (hasDOM && modalEl) {
      modalEl.classList.remove('open');
      if (canvasEl) canvasEl.classList.remove('dragging');
      if (uploadZoneEl) uploadZoneEl.classList.remove('dragover');
    }
    if (typeof onClose === 'function') {
      try { onClose(); } catch {}
    }
  }

  function isOpen() {
    return opened;
  }

  function getSelectedCharacter() {
    return findById(selectedId) || null;
  }

  function getPreviewCharacter() {
    return previewEntry || findById(selectedId) || null;
  }

  function getRoster() {
    return roster.slice();
  }

  function getPreviewStats() {
    const activePreview = previewEntry || findById(selectedId) || null;
    return {
      open: opened,
      loading,
      previewId: previewEntry?.id ?? null,
      previewKind: previewKind ?? null,
      combatStyle: activePreview?.combatStyle ?? null,
      formTier: activePreview?.formTier ?? null,
      formPairId: activePreview?.formPairId ?? null,
      hasFormPair: Boolean(getPairedEntry(activePreview)),
      meshCount,
      pose: currentPose,
      zoom: Number(targetDist.toFixed(2)),
      camDist: Number(camDist.toFixed(2)),
      viewMode,
      spinning,
      drawCalls: opened && renderer ? lastDrawCalls : 0,
      hasRenderer: Boolean(renderer),
      poseDebug: currentAvatar?.getPoseDebug?.() || null,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    loadSeq += 1;
    opened = false;
    stopLoop();

    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = 0;
    }

    clearCurrentAvatar();
    if (pedestal && typeof pedestal.dispose === 'function') {
      try { pedestal.dispose(); } catch {}
      pedestal = null;
    }
    if (resizeObserver) {
      try { resizeObserver.disconnect(); } catch {}
      resizeObserver = null;
    }
    if (renderer) {
      try { renderer.dispose(); } catch {}
      renderer = null;
    }
    scene = null;
    camera = null;
    avatarHost = null;
    previewEyeTarget = null;
    hemiLight = null;
    keyLight = null;
    fillLight = null;
    rimLight = null;
    accentPoint = null;
    uplightPoint = null;
    currentAccentColor = null;
    targetAccentColor = null;
    currentSecondaryRimColor = null;
    targetSecondaryRimColor = null;

    if (hasDOM) {
      window.removeEventListener('keydown', onWindowKeyDown, { capture: true });
      window.removeEventListener('keyup', onWindowKeyUp, { capture: true });
      window.removeEventListener('resize', onWindowResize);
      if (modalEl && modalEl.parentNode) {
        modalEl.parentNode.removeChild(modalEl);
      }
      modalEl = null;
      formSwitchBtnEl = null;
    }

    for (const url of trackedObjectUrls) {
      try { URL.revokeObjectURL(url); } catch {}
    }
    trackedObjectUrls.clear();
  }

  return {
    open,
    close,
    isOpen,
    getSelectedCharacter,
    getPreviewCharacter,
    getRoster,
    selectById,
    togglePairedForm,
    setView: (mode) => setViewPreset(mode),
    setPose,
    addCustomFile,
    getPreviewStats,
    dispose,
  };
}
