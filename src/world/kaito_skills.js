/* ===== KAITO 5 ANIME SAKUGA SKILLS, CONTINUOUS BLADE RIBBON & POSE SOLVER =====
 * Genshin Impact / Demon Slayer (ufotable) grade combat VFX & skeletal choreography
 * for Aether Hunters (Three.js r170).
 *
 * 100% self-contained ES module — zero external dependencies beyond `ctx.THREE`.
 *
 * Locked Export Contract:
 *   export const KAITO_EXTRA_SKILLS = [ ...5 skills (slots 6..10, keys 5..9/G)... ];
 *   export const KAITO_EXTRA_SKILL_MAP = Object.fromEntries(...);
 *   export function sampleKaitoSkillPose(P, t, outPose) { ... }
 *   export function createKaitoSkills(ctx) { ... }
 *
 * Engineering Guarantees:
 *   - 0 draw calls when idle (all 14 pooled meshes/InstancedMeshes visible=false, PointLight off)
 *   - Peak <= 14 draw calls (strictly <= 18 DC even if all 7 triggers + BladeRibbon overlap!)
 *   - 100% pre-allocated pools & scratch math objects (ZERO per-frame GC allocations)
 *   - Windows ANGLE/D3D11 WebGL2 safe: 0 unguarded GLSL pow() (every pow goes through safePow),
 *     sub-bloom cel-ink RGB clamp (<= 1.62) with midnight-indigo/crimson cel-ink contours
 *   - Flat horizontal ground rings/mandalas (baked -PI/2 X rotation + pure Y-yaw spin — never tilted!)
 *   - `burst(...)` ALWAYS called with EXACT 7 finite numeric arguments: burst(x, y, z, n, hex, spd, up)
 *   - Safe in headless Node Three.js & cleanly disposable via `dispose()`
 */

const PI = Math.PI;
const TAU = Math.PI * 2;
const RIBBON_SAMPLES = 28;
const RIBBON_VERTS = RIBBON_SAMPLES * 2; // 56 vertices
const RIBBON_LIFETIME = 0.24;

const AFTERIMAGE_MAX = 6;
const LIGHTNING_MAX = 24;
const SPATIAL_TEAR_MAX = 28;
const CRESCENT_MAX = 24;
const MANDALA_MAX = 12;
const PHANTOM_KATANA_MAX = 16;
const PILLAR_MAX = 14;
const SHARD_MAX = 140;

const SHARD_IDLE = 0;
const SHARD_VORTEX = 1;
const SHARD_BURST = 2;
const SHARD_FLOAT = 3;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const safeNum = (v, fb = 0) => (Number.isFinite(v) ? v : fb);

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================================
 * 1. LOCKED SKILL METADATA EXPORTS
 * ============================================================================ */

export const KAITO_EXTRA_SKILLS = [
  { id: 'blinkSlash',  slot: 6,  key: '5',   name: 'Flash Step Slash',       icon: '⚡', color: '#5ef4ff', cost: 26, cd: 7.0,  dur: 0.76, hitTimes: [0.20, 0.48] },
  { id: 'phoenixSpin', slot: 7,  key: '6',   name: 'Phoenix Flame Dance',    icon: '🔥', color: '#ff6e3a', cost: 32, cd: 8.5,  dur: 0.92, hitTimes: [0.22, 0.50, 0.78] },
  { id: 'frostLotus',  slot: 8,  key: '7',   name: 'Frost Moon Waltz',       icon: '❄️', color: '#8ce8ff', cost: 30, cd: 9.0,  dur: 1.06, hitTimes: [0.28, 0.64] },
  { id: 'swordRain',   slot: 9,  key: '8',   name: 'Myriad Sword Rain',      icon: '⚔️', color: '#ffe078', cost: 38, cd: 11.0, dur: 1.18, hitTimes: [0.46, 0.68, 0.92] },
  { id: 'astralCut',   slot: 10, key: '9/G', name: 'Astral Dimension Cleave', icon: '🌌', color: '#b488ff', cost: 52, cd: 16.0, dur: 1.48, hitTimes: [0.36, 0.68, 1.06] },
];

export const KAITO_EXTRA_SKILL_MAP = Object.fromEntries(KAITO_EXTRA_SKILLS.map(s => [s.id, s]));

/* ============================================================================
 * 2. MULTI-PHASE ANIME SKELETAL POSE SAMPLER (ZERO-GC, ALL AP CHANNELS)
 * ============================================================================ */

// Pre-allocated return struct (ZERO per-frame object allocations!)
const _poseResult = {
  active: false,
  weight: 0,
  lookH: 1.22,
  blink: 0,
  angry: 0,
  joy: 0,
  shout: 0,
  camDistAdd: 0,
  camFovAdd: 0,
  liftY: 0,
  spinYawAdd: 0,
  bladeColor: '#5ef4ff',
};

function resetOutPose(out) {
  if (!out) return;
  out.hipY = 0;
  out.hipRx = 0; out.hipRy = 0; out.hipRz = 0;
  out.spRx = 0;  out.spRz = 0;
  out.chRx = 0;  out.chRy = 0;  out.chRz = 0;
  out.hdRx = 0;  out.hdRy = 0;  out.hdRz = 0;
  out.rShZ = -0.04; out.lShZ = 0.04;
  out.rArmX = 0;     out.rArmY = 0;    out.rArmZ = -1.24;
  out.rElX = 0;      out.rElY = 0.38;
  out.rHandY = 0;    out.rHandZ = 0;
  out.lArmX = -0.06; out.lArmY = 0.06; out.lArmZ = 1.08;
  out.lElX = 0;      out.lElY = -0.22;
  out.lHandY = 0;    out.lHandZ = 0;
  out.rLegX = 0;     out.rLegY = -0.08; out.rLegZ = 0.075;
  out.rKnee = 0;     out.rFoot = 0;
  out.lLegX = 0;     out.lLegY = 0.08;  out.lLegZ = -0.075;
  out.lKnee = 0;     out.lFoot = 0;
}

function resetPoseResult() {
  _poseResult.active = false;
  _poseResult.weight = 0;
  _poseResult.lookH = 1.22;
  _poseResult.blink = 0;
  _poseResult.angry = 0;
  _poseResult.joy = 0;
  _poseResult.shout = 0;
  _poseResult.camDistAdd = 0;
  _poseResult.camFovAdd = 0;
  _poseResult.liftY = 0;
  _poseResult.spinYawAdd = 0;
  _poseResult.bladeColor = '#5ef4ff';
}

/**
 * Pure zero-GC multi-phase anime skeletal pose sampler for Kaito's 5 extra skills.
 * Writes all AP bone channels into `outPose` and returns a pre-allocated result struct.
 *
 * Sign conventions strictly verified against src/world/locomotion.js & src/world/kaito_actions.js:
 *   hipY < 0 lowers hips; hipRx/spRx/chRx < 0 pitches FORWARD, > 0 pitches BACKWARD;
 *   hdRx > 0 lifts chin UP; hipRy/chRy > 0 twists LEFT (right shoulder forward);
 *   rArmX/lArmX > 0 lifts arm FORWARD/UP; rArmZ=-1.24 / lArmZ=+1.08 relaxed at sides (0=T-pose);
 *   rElY > 0 bends right elbow, lElY < 0 bends left elbow;
 *   rLegX/lLegX > 0 thigh FORWARD; rKnee/lKnee <= 0 anatomical knee bend; rFoot/lFoot < 0 plantarflexion.
 */
export function sampleKaitoSkillPose(P, t, outPose) {
  resetPoseResult();
  if (!P || !P.exSkill || !(P.exSkillT > 0)) {
    return _poseResult;
  }

  const id = P.exSkill;
  const meta = KAITO_EXTRA_SKILL_MAP[id];
  if (!meta) {
    return _poseResult;
  }

  const safeT = Number.isFinite(t) ? t : 0;
  const dur = Math.max(0.01, Number.isFinite(P.exSkillDur) && P.exSkillDur > 0 ? P.exSkillDur : meta.dur);
  const rem = clamp(Number.isFinite(P.exSkillT) ? P.exSkillT : 0, 0, dur);
  const u = clamp(1 - rem / dur, 0, 1);

  if (outPose) resetOutPose(outPose);

  // Full immediate attack responsiveness with silky tail release (last 12%)
  const weight = 1 - smoothstep(0.88, 1.0, u);
  _poseResult.active = true;
  _poseResult.weight = weight;
  _poseResult.bladeColor = meta.color;

  if (id === 'blinkSlash') {
    // ⚡ FLASH STEP SLASH (0.76s):
    // Phase 1 (0.00..0.24): Deep low Thunderclap Iaijutsu crouch coil (right hand on left-hip hilt)
    // Phase 2 (0.24..0.58): Lightning forward lunge full-arm flash slash + FOV speed kick
    // Phase 3 (0.58..1.00): Cool stoic low Zanshin follow-through + crisp sword snap at u=0.64
    const pFlash = smoothstep(0.20, 0.34, u);
    const pFollow = smoothstep(0.54, 0.70, u);
    const pRecover = smoothstep(0.82, 1.00, u);
    const vib = (1 - pFlash) * Math.sin(safeT * 72.0) * 0.018;
    const snapFlick = u > 0.60 && u < 0.78 ? Math.sin(((u - 0.60) / 0.18) * PI) : 0;
    const speedEnv = smoothstep(0.18, 0.30, u) * (1 - smoothstep(0.56, 0.86, u));

    if (outPose) {
      outPose.hipY = lerp(lerp(-0.34, -0.26, pFlash), lerp(-0.22, -0.04, pRecover), pFollow);
      outPose.hipRx = lerp(lerp(-0.44, -0.34, pFlash), lerp(-0.22, -0.04, pRecover), pFollow);
      outPose.hipRy = lerp(lerp(-0.20, 0.44, pFlash), lerp(0.26, 0.06, pRecover), pFollow);
      outPose.hipRz = lerp(0.06, -0.10, pFlash) * (1 - pRecover);

      outPose.spRx = lerp(lerp(-0.26, -0.18, pFlash), lerp(-0.14, -0.02, pRecover), pFollow);
      outPose.spRz = lerp(-0.05, 0.08, pFlash) * (1 - pRecover);
      outPose.chRx = lerp(lerp(-0.24, -0.22, pFlash), lerp(-0.14, 0.0, pRecover), pFollow);
      outPose.chRy = lerp(lerp(0.36 + vib, -0.92, pFlash), lerp(-0.56 - snapFlick * 0.14, -0.12, pRecover), pFollow);
      outPose.chRz = lerp(-0.04, 0.08, pFlash) * (1 - pRecover);

      outPose.hdRx = lerp(lerp(0.62, 0.42, pFlash), lerp(0.26, 0.04, pRecover), pFollow);
      outPose.hdRy = -outPose.chRy * 0.72;
      outPose.hdRz = lerp(0.06, -0.08, pFlash) * (1 - pRecover);

      outPose.rShZ = lerp(lerp(-0.08, 0.14, pFlash), lerp(-0.02, -0.04, pRecover), pFollow);
      outPose.lShZ = lerp(0.04, -0.08, pFlash) * (1 - pRecover) + 0.04 * pRecover;

      // Right sword arm: left-hip hilt coil -> blazing full-arm horizontal flash slash -> stoic low trailing Zanshin
      outPose.rArmX = lerp(lerp(0.32 + vib, 1.18, pFlash), lerp(0.26 + snapFlick * 0.22, 0.10, pRecover), pFollow);
      outPose.rArmY = lerp(lerp(1.08, -0.88, pFlash), lerp(-0.62 - snapFlick * 0.18, -0.16, pRecover), pFollow);
      outPose.rArmZ = lerp(lerp(-1.10, -0.18, pFlash), lerp(-0.74 + snapFlick * 0.16, -1.12, pRecover), pFollow);
      outPose.rElX = lerp(0.12, 0.22, pFlash) * (1 - pRecover);
      outPose.rElY = lerp(lerp(1.24, 0.08, pFlash), lerp(0.28 + snapFlick * 0.14, 0.36, pRecover), pFollow);
      outPose.rHandY = lerp(0.18, -0.24, pFlash) * (1 - pRecover);
      outPose.rHandZ = lerp(lerp(-0.24, -0.34, pFlash), lerp(-0.42 - snapFlick * 0.26, -0.10, pRecover), pFollow);

      // Left off-hand: scabbard grip -> kinetic sweep backward -> calm waist poise
      outPose.lArmX = lerp(lerp(0.24, -0.78, pFlash), lerp(-0.34, -0.06, pRecover), pFollow);
      outPose.lArmY = lerp(lerp(-0.22, 0.32, pFlash), lerp(0.16, 0.06, pRecover), pFollow);
      outPose.lArmZ = lerp(lerp(1.06, 0.86, pFlash), lerp(0.98, 1.08, pRecover), pFollow);
      outPose.lElY = lerp(lerp(-0.84, -0.52, pFlash), lerp(-0.56, -0.24, pRecover), pFollow);

      // Deep sprinter crouch -> driving lunge -> kneeling/low Zanshin follow-through
      outPose.rLegX = lerp(lerp(0.88, 0.72, pFlash), lerp(0.66, 0.10, pRecover), pFollow);
      outPose.rLegZ = lerp(0.16, 0.14, pFollow);
      outPose.rKnee = lerp(lerp(-1.28, -0.94, pFlash), lerp(-0.86, -0.12, pRecover), pFollow);
      outPose.rFoot = lerp(lerp(0.16, -0.14, pFlash), lerp(0.06, 0.0, pRecover), pFollow);

      outPose.lLegX = lerp(lerp(-0.58, -0.66, pFlash), lerp(-0.52, -0.06, pRecover), pFollow);
      outPose.lLegZ = lerp(-0.14, -0.12, pFollow);
      outPose.lKnee = lerp(lerp(-0.68, -0.48, pFlash), lerp(-0.64, -0.10, pRecover), pFollow);
      outPose.lFoot = lerp(lerp(-0.42, -0.38, pFlash), lerp(-0.28, 0.0, pRecover), pFollow);
    }

    _poseResult.lookH = lerp(0.92, 1.16, pRecover);
    _poseResult.angry = 0.92 * (1 - pRecover * 0.5);
    _poseResult.shout = speedEnv * 0.78;
    _poseResult.camDistAdd = 1.45 * speedEnv - 0.35 * (1 - pFlash);
    _poseResult.camFovAdd = 10.5 * speedEnv - 2.0 * (1 - pFlash);
    return _poseResult;
  }

  if (id === 'phoenixSpin') {
    // 🔥 PHOENIX FLAME DANCE (0.92s):
    // Phase 1 (0.00..0.16): Deep coiled launch crouch
    // Phase 2 (0.16..0.74): Dramatic rising acrobatic corkscrew spin (liftY peak +2.2m, spinYawAdd 0->4*PI)
    // Phase 3 (0.74..1.00): Elastic cushioned landing magma slam
    const pLaunch = smoothstep(0.10, 0.24, u);
    const pLand = smoothstep(0.70, 0.80, u);
    const pRecover = smoothstep(0.86, 1.00, u);

    const airU = clamp((u - 0.14) / 0.62, 0, 1);
    const airArc = airU > 0 && airU < 1 ? Math.pow(Math.sin(airU * PI), 0.85) : 0;
    const spinU = clamp((u - 0.14) / 0.62, 0, 1);
    const spinEase = lerp(spinU, smoothstep(0, 1, spinU), 0.42);
    const slamDip = u > 0.72 && u < 0.94 ? Math.sin(((u - 0.72) / 0.22) * PI) : 0;
    const airEnv = pLaunch * (1 - pLand);

    if (outPose) {
      outPose.hipY = lerp(lerp(-0.32, 0.06, pLaunch), lerp(-0.34 * (0.45 + 0.55 * slamDip), -0.02, pRecover), pLand);
      outPose.hipRx = lerp(lerp(-0.32, 0.12, pLaunch), lerp(-0.30, -0.04, pRecover), pLand);
      outPose.hipRy = lerp(lerp(-0.28, 0.32, pLaunch), lerp(-0.32, 0.0, pRecover), pLand);
      outPose.hipRz = lerp(0.0, 0.18, airEnv);

      outPose.spRx = lerp(lerp(-0.20, 0.14, pLaunch), lerp(-0.26, 0.0, pRecover), pLand);
      outPose.spRz = lerp(0.0, -0.10, airEnv);
      outPose.chRx = lerp(lerp(-0.24, 0.20, pLaunch), lerp(-0.38, 0.0, pRecover), pLand);
      outPose.chRy = lerp(lerp(0.46, -0.58, pLaunch), lerp(0.64, 0.06, pRecover), pLand);
      outPose.chRz = lerp(0.0, -0.10, airEnv);

      outPose.hdRx = lerp(lerp(0.36, -0.16, pLaunch), lerp(0.34, 0.02, pRecover), pLand);
      outPose.hdRy = -outPose.chRy * 0.62;

      outPose.rShZ = lerp(lerp(-0.06, 0.22, pLaunch), lerp(-0.04, -0.04, pRecover), pLand);
      outPose.lShZ = lerp(lerp(0.04, -0.16, pLaunch), 0.04, pLand);

      // Right katana arm: coiled low -> soaring high flaming phoenix-wing arc -> downward magma slam
      const wingWave = Math.sin(airU * TAU) * 0.22 * airEnv;
      outPose.rArmX = lerp(lerp(0.44, 2.08 + wingWave, pLaunch), lerp(0.30, 0.12, pRecover), pLand);
      outPose.rArmY = lerp(lerp(0.84, -0.56, pLaunch), lerp(0.48, -0.10, pRecover), pLand);
      outPose.rArmZ = lerp(lerp(-0.92, -0.14, pLaunch), lerp(-0.84, -1.16, pRecover), pLand);
      outPose.rElX = lerp(0.10, 0.18, airEnv);
      outPose.rElY = lerp(lerp(1.05, 0.14, pLaunch), lerp(0.24, 0.36, pRecover), pLand);
      outPose.rHandZ = lerp(lerp(-0.18, -0.24, pLaunch), lerp(-0.42, -0.08, pRecover), pLand);

      // Left arm: sweeping phoenix wing counterbalance -> elastic landing brace
      outPose.lArmX = lerp(lerp(0.34, 1.24 - wingWave, pLaunch), lerp(-0.56, -0.06, pRecover), pLand);
      outPose.lArmY = lerp(lerp(-0.24, 0.44, pLaunch), lerp(0.22, 0.06, pRecover), pLand);
      outPose.lArmZ = lerp(lerp(0.96, 0.24, pLaunch), lerp(0.94, 1.08, pRecover), pLand);
      outPose.lElY = lerp(lerp(-0.78, -0.28, pLaunch), lerp(-0.62, -0.22, pRecover), pLand);

      // Coiled launch legs -> tucked aerial corkscrew -> cushioned elastic landing squat
      outPose.rLegX = lerp(lerp(0.72, 0.68, pLaunch), lerp(0.68, 0.08, pRecover), pLand);
      outPose.rLegZ = lerp(0.14, 0.16, pLand);
      outPose.rKnee = lerp(lerp(-1.16, -1.18, pLaunch), lerp(-1.16, -0.12, pRecover), pLand);
      outPose.rFoot = lerp(lerp(0.12, -0.52, pLaunch), lerp(0.10, 0.0, pRecover), pLand);

      outPose.lLegX = lerp(lerp(-0.34, -0.28, pLaunch), lerp(-0.48, -0.06, pRecover), pLand);
      outPose.lLegZ = lerp(-0.14, -0.16, pLand);
      outPose.lKnee = lerp(lerp(-1.08, -0.38, pLaunch), lerp(-0.96, -0.10, pRecover), pLand);
      outPose.lFoot = lerp(lerp(-0.20, -0.54, pLaunch), lerp(-0.16, 0.0, pRecover), pLand);
    }

    _poseResult.liftY = airArc * 2.20;
    _poseResult.spinYawAdd = spinEase * 4.0 * PI;
    _poseResult.lookH = lerp(1.12, 1.38, airArc);
    _poseResult.angry = 0.88 * (1 - pRecover * 0.45);
    _poseResult.shout = clamp(airEnv * 0.82 + slamDip * 0.86, 0, 0.92);
    _poseResult.camDistAdd = 1.95 * airArc + 0.65 * slamDip;
    _poseResult.camFovAdd = 7.8 * airArc + 4.2 * slamDip;
    return _poseResult;
  }

  if (id === 'frostLotus') {
    // ❄️ FROST MOON WALTZ (1.06s):
    // Phase 1 (0.00..0.60): Balletic ice-dancer pirouette (spinYawAdd 0->3*PI, graceful arched left hand)
    // Phase 2 (0.60..1.00): Crisp blade-snap frost shatter flourish (joy / poised focus)
    const pSpinOut = smoothstep(0.56, 0.70, u);
    const pRecover = smoothstep(0.86, 1.00, u);
    const spinU = clamp((u - 0.04) / 0.58, 0, 1);
    const spinEase = smoothstep(0, 1, spinU);
    const danceEnv = smoothstep(0.0, 0.12, u) * (1 - pSpinOut);
    const snapPulse = u > 0.56 && u < 0.78 ? Math.sin(((u - 0.56) / 0.22) * PI) : 0;

    if (outPose) {
      outPose.hipY = lerp(-0.06 + Math.sin(u * PI * 3.0) * 0.04 * danceEnv, lerp(-0.12, -0.02, pRecover), pSpinOut);
      outPose.hipRx = lerp(0.04, -0.06 * (1 - pRecover), pSpinOut);
      outPose.hipRy = lerp(-0.24, 0.26 * (1 - pRecover), pSpinOut);
      outPose.hipRz = lerp(-0.12 * danceEnv, 0.05 * (1 - pRecover), pSpinOut);

      outPose.spRx = lerp(0.08 * danceEnv, 0.04 * (1 - pRecover), pSpinOut);
      outPose.spRz = lerp(0.14 * danceEnv, -0.04 * (1 - pRecover), pSpinOut);
      outPose.chRx = lerp(0.14 * danceEnv, 0.06 * (1 - pRecover), pSpinOut);
      outPose.chRy = lerp(0.38 * danceEnv, lerp(-0.46 - snapPulse * 0.16, -0.08, pRecover), pSpinOut);
      outPose.chRz = lerp(0.10 * danceEnv, -0.04 * (1 - pRecover), pSpinOut);

      outPose.hdRx = lerp(0.06, 0.10 * (1 - pRecover), pSpinOut);
      outPose.hdRy = -outPose.chRy * 0.65;
      outPose.hdRz = lerp(-0.10 * danceEnv, 0.06 * (1 - pRecover), pSpinOut);

      outPose.rShZ = lerp(0.12 * danceEnv, 0.08 * (1 - pRecover) - 0.04 * pRecover, pSpinOut);
      outPose.lShZ = lerp(-0.14 * danceEnv, 0.04, pSpinOut);

      // Sweeping horizontal frost-katana flourish -> crisp outward blade-snap pose
      outPose.rArmX = lerp(1.18 + Math.sin(u * 14.0) * 0.24 * danceEnv, lerp(1.56 + snapPulse * 0.18, 0.12, pRecover), pSpinOut);
      outPose.rArmY = lerp(-0.42 + Math.cos(u * 11.0) * 0.30 * danceEnv, lerp(-0.68 - snapPulse * 0.18, -0.10, pRecover), pSpinOut);
      outPose.rArmZ = lerp(-0.16, lerp(-0.34, -1.16, pRecover), pSpinOut);
      outPose.rElY = lerp(0.18, lerp(0.14, 0.36, pRecover), pSpinOut);
      outPose.rHandZ = lerp(-0.18, lerp(-0.28 - snapPulse * 0.18, -0.08, pRecover), pSpinOut);

      // Graceful arched balletic left hand -> poised frost-seal gesture near chest
      outPose.lArmX = lerp(2.08, lerp(0.92, -0.04, pRecover), pSpinOut);
      outPose.lArmY = lerp(-0.24, lerp(-0.48, 0.06, pRecover), pSpinOut);
      outPose.lArmZ = lerp(0.32, lerp(0.72, 1.08, pRecover), pSpinOut);
      outPose.lElY = lerp(-0.68, lerp(-1.24, -0.22, pRecover), pSpinOut);
      outPose.lHandZ = lerp(0.28, 0.16 * (1 - pRecover), pSpinOut);

      // Balletic pirouette glide legs -> poised wide ice-dancer finish
      outPose.rLegX = lerp(0.14, lerp(0.32, 0.04, pRecover), pSpinOut);
      outPose.rLegY = lerp(-0.14, -0.08, pSpinOut);
      outPose.rLegZ = lerp(0.08, 0.14 * (1 - pRecover) + 0.075 * pRecover, pSpinOut);
      outPose.rKnee = lerp(-0.24, lerp(-0.38, -0.06, pRecover), pSpinOut);
      outPose.rFoot = lerp(-0.26, -0.04 * (1 - pRecover), pSpinOut);

      outPose.lLegX = lerp(0.62, lerp(-0.24, -0.04, pRecover), pSpinOut);
      outPose.lLegY = lerp(0.24, 0.08, pSpinOut);
      outPose.lLegZ = lerp(-0.18, -0.12 * (1 - pRecover) - 0.075 * pRecover, pSpinOut);
      outPose.lKnee = lerp(-1.04, lerp(-0.26, -0.06, pRecover), pSpinOut);
      outPose.lFoot = lerp(-0.58, -0.14 * (1 - pRecover), pSpinOut);
    }

    _poseResult.liftY = Math.sin(clamp(u / 0.62, 0, 1) * PI) * 0.22;
    _poseResult.spinYawAdd = spinEase * 3.0 * PI;
    _poseResult.lookH = 1.24;
    _poseResult.joy = 0.52 * (1 - pRecover * 0.6);
    _poseResult.angry = 0.38 * (1 - pRecover * 0.6);
    _poseResult.shout = snapPulse * 0.45;
    _poseResult.camDistAdd = 1.45 * (danceEnv * 0.75 + snapPulse);
    _poseResult.camFovAdd = 4.8 * snapPulse + 1.8 * danceEnv;
    return _poseResult;
  }

  if (id === 'swordRain') {
    // ⚔️ MYRIAD SWORD RAIN (1.18s):
    // Phase 1 (0.00..0.42): Heroic levitation backstep-hover (liftY peak +0.95m, left hand raised commanding halo)
    // Phase 2 (0.42..1.00): Sharp downward command slash firing staggered sonic sword volleys (shout = 0.85)
    const pHover = smoothstep(0.04, 0.26, u);
    const pCmd = smoothstep(0.36, 0.50, u);
    const pTouch = smoothstep(0.76, 0.96, u);
    const hoverEnv = pHover * (1 - pTouch);
    const cmdPulse = u > 0.38 && u < 0.76 ? Math.sin(((u - 0.38) / 0.38) * PI) : 0;

    if (outPose) {
      outPose.hipY = lerp(-0.10, 0.04 * hoverEnv - 0.14 * pTouch * (1 - smoothstep(0.92, 1.0, u)), pHover);
      outPose.hipRx = lerp(0.08 * pHover, -0.18 * (1 - pTouch), pCmd);
      outPose.hipRy = lerp(0.18 * pHover, -0.26 * (1 - pTouch), pCmd);

      outPose.spRx = lerp(0.14 * pHover, -0.22 * (1 - pTouch), pCmd);
      outPose.chRx = lerp(0.20 * pHover, -0.32 * (1 - pTouch), pCmd);
      outPose.chRy = lerp(-0.34 * pHover, 0.62 * (1 - pTouch), pCmd);

      outPose.hdRx = lerp(-0.08 * pHover, 0.20 * (1 - pTouch), pCmd);
      outPose.hdRy = -outPose.chRy * 0.72;

      outPose.rShZ = lerp(0.14 * pHover, -0.02, pCmd);
      outPose.lShZ = lerp(-0.20 * pHover, -0.08 * (1 - pTouch) + 0.04 * pTouch, pCmd);

      // Right katana: held poised overhead/diagonal -> sharp downward command cleave
      outPose.rArmX = lerp(lerp(0.85, 2.28, pHover), lerp(0.56, 0.12, pTouch), pCmd);
      outPose.rArmY = lerp(0.24, lerp(0.46, -0.08, pTouch), pCmd);
      outPose.rArmZ = lerp(-0.24, lerp(-0.68, -1.16, pTouch), pCmd);
      outPose.rElY = lerp(0.62, lerp(0.16, 0.36, pTouch), pCmd);
      outPose.rHandZ = lerp(-0.10, lerp(-0.38, -0.08, pTouch), pCmd);

      // Left hand: raised HIGH commanding celestial halo -> sharp downward sword-finger command thrust
      outPose.lArmX = lerp(2.48 * pHover, lerp(1.36, -0.04, pTouch), pCmd);
      outPose.lArmY = lerp(0.16, lerp(-0.18, 0.06, pTouch), pCmd);
      outPose.lArmZ = lerp(0.26, lerp(0.44, 1.08, pTouch), pCmd);
      outPose.lElY = lerp(-0.22, lerp(-0.18, -0.22, pTouch), pCmd);
      outPose.lHandZ = lerp(0.18, -0.14 * (1 - pTouch), pCmd);

      // Regal airborne hover legs -> cushioned landing settle
      outPose.rLegX = lerp(0.44 * pHover, lerp(0.52, 0.08, pTouch), pCmd);
      outPose.rLegZ = 0.12;
      outPose.rKnee = lerp(-0.76 * pHover, lerp(-0.66, -0.12, pTouch), pCmd);
      outPose.rFoot = lerp(-0.48 * pHover, -0.34 * (1 - pTouch), pCmd);

      outPose.lLegX = lerp(-0.18 * pHover, lerp(-0.36, -0.06, pTouch), pCmd);
      outPose.lLegZ = -0.12;
      outPose.lKnee = lerp(-0.24 * pHover, lerp(-0.44, -0.10, pTouch), pCmd);
      outPose.lFoot = lerp(-0.52 * pHover, -0.36 * (1 - pTouch), pCmd);
    }

    _poseResult.liftY = hoverEnv * 0.95 + Math.sin(safeT * 5.2) * 0.035 * hoverEnv;
    _poseResult.lookH = lerp(1.22, 1.38, hoverEnv);
    _poseResult.angry = 0.90 * (1 - pTouch * 0.5);
    _poseResult.shout = cmdPulse * 0.85;
    _poseResult.camDistAdd = 2.15 * hoverEnv;
    _poseResult.camFovAdd = 5.4 * cmdPulse + 2.2 * hoverEnv;
    return _poseResult;
  }

  // id === 'astralCut' — 🌌 ASTRAL DIMENSION CLEAVE (1.48s):
  // Phase 1 (0.00..0.24): Focused anime iaido stance (camDistAdd = -1.1, camFovAdd = -5.5)
  // Phase 2 (0.24..0.68): Rapid lightning draw-twitch micro-bursts across dimensional dome
  // Phase 3 (0.68..1.00): Dramatic final katana snap ("shing!" at u=0.72, shout=0.95, camDistAdd release!)
  const pStance = smoothstep(0.0, 0.14, u);
  const pBarrage = smoothstep(0.22, 0.28, u) * (1 - smoothstep(0.64, 0.70, u));
  const pSnap = smoothstep(0.68, 0.74, u);
  const pRecover = smoothstep(0.88, 1.00, u);

  const twitchA = Math.sin(u * 44.0) * pBarrage;
  const twitchB = Math.cos(u * 29.0) * pBarrage;
  const shingPulse = u > 0.68 && u < 0.88 ? Math.sin(((u - 0.68) / 0.20) * PI) : 0;

  if (outPose) {
    outPose.hipY = lerp(-0.18 * pStance - 0.04 * pBarrage + Math.abs(twitchB) * 0.035, lerp(-0.14, -0.02, pRecover), pSnap);
    outPose.hipRx = lerp(-0.12 * pStance - 0.10 * pBarrage, lerp(-0.04, 0.0, pRecover), pSnap);
    outPose.hipRy = lerp(-0.18 * pStance - twitchB * 0.26, lerp(-0.16, 0.0, pRecover), pSnap);

    outPose.spRx = lerp(-0.08 * pStance - 0.08 * pBarrage, lerp(0.04, 0.0, pRecover), pSnap);
    outPose.chRx = lerp(-0.06 * pStance - 0.08 * pBarrage, lerp(0.06, 0.0, pRecover), pSnap);
    outPose.chRy = lerp(0.36 * pStance + twitchB * 0.68, lerp(0.30 + shingPulse * 0.16, 0.04, pRecover), pSnap);
    outPose.chRz = twitchA * 0.10;

    outPose.hdRx = lerp(0.08 * pStance + 0.08 * pBarrage, lerp(0.04, 0.0, pRecover), pSnap);
    outPose.hdRy = -outPose.chRy * 0.76;

    outPose.rShZ = lerp(-0.06 + twitchA * 0.14, -0.04, pSnap);
    outPose.lShZ = 0.04;

    // Iaido hilt lock -> rapid lightning draw-twitch micro-cuts -> decisive SHING! sheath-snap
    outPose.rArmX = lerp(0.36 + Math.abs(twitchA) * 0.92, lerp(0.34 - shingPulse * 0.08, 0.06, pRecover), pSnap);
    outPose.rArmY = lerp(0.96 - twitchB * 1.18, lerp(1.06 + shingPulse * 0.10, 0.06, pRecover), pSnap);
    outPose.rArmZ = lerp(-1.04 + Math.abs(twitchA) * 0.68, lerp(-1.14, -1.22, pRecover), pSnap);
    outPose.rElX = 0.14 * pBarrage;
    outPose.rElY = lerp(1.18 - Math.abs(twitchB) * 0.82, lerp(1.26, 0.38, pRecover), pSnap);
    outPose.rHandZ = lerp(-0.16 - twitchA * 0.24, lerp(-0.20, -0.06, pRecover), pSnap);

    // Left hand braced firmly on saya throughout, snapping thumb lock at u=0.72!
    outPose.lArmX = lerp(0.22 - twitchA * 0.12, lerp(0.24, -0.06, pRecover), pSnap);
    outPose.lArmY = lerp(-0.20, lerp(-0.22, 0.06, pRecover), pSnap);
    outPose.lArmZ = lerp(1.04, lerp(1.06, 1.08, pRecover), pSnap);
    outPose.lElY = lerp(-0.78, lerp(-0.84, -0.22, pRecover), pSnap);

    // Planted martial iaido stance
    outPose.rLegX = lerp(0.42 * pStance, lerp(0.38, 0.04, pRecover), pSnap);
    outPose.rLegZ = 0.14 * (1 - pRecover) + 0.075 * pRecover;
    outPose.rKnee = lerp(-0.58 * pStance, lerp(-0.46, -0.06, pRecover), pSnap);
    outPose.rFoot = 0.06 * (1 - pRecover);

    outPose.lLegX = lerp(-0.34 * pStance, lerp(-0.30, -0.04, pRecover), pSnap);
    outPose.lLegZ = -0.14 * (1 - pRecover) - 0.075 * pRecover;
    outPose.lKnee = lerp(-0.44 * pStance, lerp(-0.38, -0.06, pRecover), pSnap);
    outPose.lFoot = -0.18 * (1 - pRecover);
  }

  const tightEnv = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.66, 0.73, u));
  const detRelease = smoothstep(0.70, 0.75, u) * (1 - smoothstep(0.84, 1.00, u));
  _poseResult.lookH = lerp(1.12, 1.24, pSnap);
  _poseResult.blink = 0;
  _poseResult.angry = 0.94 * (1 - pRecover * 0.45);
  _poseResult.shout = clamp(shingPulse * 0.95 + pBarrage * 0.35, 0, 0.95);
  _poseResult.camDistAdd = -1.10 * tightEnv + 2.35 * detRelease;
  _poseResult.camFovAdd = -5.5 * tightEnv + 11.0 * detRelease;
  return _poseResult;
}

/* ============================================================================
 * 3. WINDOWS ANGLE/D3D11-SAFE ANIME CEL-INK GLSL SHADERS (0 UNGUARDED pow!)
 * ============================================================================ */

const GLSL_COMMON = `
float sq(float x) { return x * x; }
float safePow(float b, float e) { return pow(max(b, 0.0001), e); }

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.06 + vec2(13.3, 7.9);
    a *= 0.48;
  }
  return v;
}
`;

// 3A. Continuous World-Space Luminous BladeRibbon Shader
const RIBBON_VERT = `
attribute float aAge;
varying vec2 vUv;
varying float vAge;
void main() {
  vUv = uv;
  vAge = aAge;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RIBBON_FRAG = `
uniform float uTime;
uniform float uOpacity;
uniform vec3 uCoreCol;
uniform vec3 uMidCol;
uniform vec3 uEdgeCol;
varying vec2 vUv;
varying float vAge;
${GLSL_COMMON}

void main() {
  float age = clamp(vAge, 0.0, 1.0);
  if (age >= 0.995 || uOpacity < 0.01) discard;

  float u = clamp(vUv.x, 0.0, 1.0); // 0 = live blade head, 1 = fading tail
  float v = clamp(vUv.y, 0.0, 1.0); // 0 = hilt/base, 1 = razor katana tip

  float brush = fbm(vec2(u * 10.0 + uTime * 7.5, v * 5.2));
  float streaks = safePow(vnoise(vec2(u * 26.0 + uTime * 15.0, v * 3.0)), 1.75);

  // Smooth tip edge + painted sumi-e trailing dissolve
  float ageFade = 1.0 - smoothstep(0.18, 1.0, age);
  float tailDissolve = smoothstep(age * 0.92 - 0.16, age * 0.92 + 0.14, brush * 0.68 + v * 0.48);
  float baseFade = smoothstep(0.02, 0.34, v + (brush - 0.5) * 0.18);
  float tipMask = 1.0 - smoothstep(0.955, 1.0, v);

  // Razor-hot blade tip + vibrant cel mid-band + deep midnight-indigo cel-ink framing
  float razorTip = exp(-sq((v - 0.87) / 0.055)) * (1.0 - age * 0.55);
  float outerInk = smoothstep(0.89, 0.95, v) * tipMask;
  float innerInk = smoothstep(0.06, 0.22, v + (brush - 0.5) * 0.16) * (1.0 - smoothstep(0.24, 0.42, v + (brush - 0.5) * 0.14)) * 0.62;
  float celBand = smoothstep(0.32, 0.44, v + streaks * 0.16);

  vec3 inkCol = vec3(0.048, 0.062, 0.21);
  vec3 col = mix(uEdgeCol * 0.96, uMidCol * 1.16, celBand);
  col = mix(col, uCoreCol * 1.38, clamp(razorTip * 0.92 + streaks * 0.24 * (1.0 - age), 0.0, 1.0));
  col = mix(col, inkCol, clamp(max(outerInk * 0.88, innerInk * 0.75) * (1.0 - razorTip * 0.55), 0.0, 0.86));

  float alpha = max(baseFade * tipMask, outerInk * 0.85) * ageFade * tailDissolve * uOpacity * 0.88;
  alpha = clamp(alpha, 0.0, 0.90);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.56), alpha);
}
`;

// 3B. Speed Afterimage Anime Silhouettes (InstancedMesh)
const AFTERIMAGE_VERT = `
attribute vec4 aGhostParam; // (prog, seed, scanScale, intensity)
attribute vec3 aGhostColA;
attribute vec3 aGhostColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vParam = aGhostParam;
  vColA = aGhostColA;
  vColB = aGhostColB;
  vLocalPos = position;

  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const AFTERIMAGE_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float intensity = vParam.w;

  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);

  // Horizontal anime speed-line dissolve & electric Fresnel edge glow
  float scan = 0.65 + 0.35 * sin(vLocalPos.y * 42.0 - uTime * 28.0 + seed * 5.0);
  float n = fbm(vec2(vLocalPos.x * 4.5 + seed, vLocalPos.y * 3.8 - uTime * 6.0));
  float dissolve = smoothstep(prog * 1.15 - 0.18, prog * 1.15 + 0.14, n * 0.72 + fres * 0.55);
  float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.45, 1.0, prog));

  vec3 inkCol = vec3(0.055, 0.052, 0.22);
  float rim = safePow(fres, 1.45);
  vec3 col = mix(vColB * 0.92, vColA * 1.32, clamp(rim * 0.85 + scan * 0.22, 0.0, 1.0));
  col = mix(col, inkCol, smoothstep(0.74, 0.94, fres) * 0.68);

  float alpha = (0.24 + rim * 0.78) * scan * dissolve * env * intensity;
  alpha = clamp(alpha, 0.0, 0.84);
  if (alpha < 0.015) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.48), alpha);
}
`;

// 3C. BlinkSlash Electric Dash Ribbon Beam
const BLINK_BEAM_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BLINK_BEAM_FRAG = `
uniform float uProg;
uniform float uTime;
varying vec2 vUv;
${GLSL_COMMON}

void main() {
  float u = clamp(vUv.x, 0.0, 1.0); // 0 = startPos, 1 = endPos
  float v = clamp(vUv.y, 0.0, 1.0);
  float d = abs(v - 0.5) * 2.0;

  float reach = smoothstep(0.0, 0.22, uProg) * 1.15;
  float sweepMask = 1.0 - smoothstep(reach - 0.16, reach + 0.02, u);
  float ends = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.92, 1.0, u));

  float jag = fbm(vec2(u * 18.0 - uTime * 26.0, d * 4.5));
  float streaks = safePow(vnoise(vec2(u * 38.0 - uTime * 34.0, v * 5.0)), 1.6);

  float core = exp(-d * d * 12.0);
  float body = 1.0 - smoothstep(0.32, 0.96, d + (jag - 0.5) * 0.42);
  float inkEdge = smoothstep(0.46, 0.74, d + (jag - 0.5) * 0.30) * (1.0 - smoothstep(0.84, 1.0, d + (jag - 0.5) * 0.22));
  float fade = 1.0 - smoothstep(0.28, 1.0, uProg);

  vec3 cyanCol = vec3(0.22, 0.94, 1.00);
  vec3 violCol = vec3(0.48, 0.34, 1.00);
  vec3 inkCol  = vec3(0.048, 0.058, 0.22);

  vec3 col = mix(violCol * 1.10, cyanCol * 1.28, clamp(core * 0.85 + streaks * 0.45, 0.0, 1.0));
  col = mix(col, vec3(0.95, 0.99, 1.0), clamp(core * 0.72, 0.0, 0.78));
  col = mix(col, inkCol, clamp(inkEdge * 0.86 * (1.0 - core * 0.75), 0.0, 0.86));

  float alpha = max(body, inkEdge * 0.78) * sweepMask * ends * fade * 0.92;
  alpha = clamp(alpha, 0.0, 0.92);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.56), alpha);
}
`;

// 3D. 3D Jagged Crackling Lightning Bolts (InstancedMesh, 24Hz anime stepped jitter)
const LIGHTNING_VERT = `
uniform float uTime;
attribute vec4 aBoltParam; // (prog, seed, jitterAmp, intensity)
attribute vec3 aBoltColA;
attribute vec3 aBoltColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  vUv = uv;
  vParam = aBoltParam;
  vColA = aBoltColA;
  vColB = aBoltColB;

  float seed = aBoltParam.y;
  float jAmp = aBoltParam.z;
  float stepT = floor(uTime * 24.0 + seed * 17.0);
  float pinEnds = sin(clamp(uv.y, 0.0, 1.0) * 3.14159265);
  float seg = floor(uv.y * 10.0);
  float jx = (hash11(seg * 13.7 + stepT * 7.1 + seed) - 0.5) * 2.0;
  float jz = (hash11(seg * 29.3 + stepT * 11.3 + seed + 3.1) - 0.5) * 2.0;

  vec3 pos = position;
  pos.x += jx * jAmp * pinEnds;
  pos.z += jz * jAmp * pinEnds;

  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  #endif
}
`;

const LIGHTNING_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float intensity = vParam.w;

  float reach = smoothstep(0.0, 0.14, prog) * 1.16;
  float tipMask = 1.0 - smoothstep(reach - 0.12, reach + 0.02, vUv.y);
  float rootTaper = smoothstep(0.0, 0.05, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));

  float d = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-d * d * 12.0);
  float halo = safePow(max(0.0, 1.0 - d), 1.85);
  float strobe = 0.65 + 0.35 * sin(uTime * 64.0 + seed * 29.0 + vUv.y * 14.0);
  float lifeFade = 1.0 - smoothstep(0.32, 1.0, prog);

  vec3 col = mix(vColA, vColB, clamp(halo * 0.65 + vUv.y * 0.35, 0.0, 1.0));
  col = mix(col, vec3(0.95, 0.99, 1.0), clamp(core * 0.78, 0.0, 0.85));

  float alpha = (core * 1.05 + halo * 0.62) * tipMask * rootTaper * strobe * lifeFade * intensity;
  alpha = clamp(alpha, 0.0, 0.94);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col * alpha * 1.35, 0.0, 1.58), alpha);
}
`;

// 3E. Razor Spatial Reality-Tear Slash Ribbons (InstancedMesh: BlinkSlash X-crosses & AstralCut 18 tears!)
const SPATIAL_TEAR_VERT = `
attribute vec4 aTearParam; // (prog, mode, seed, intensity)
attribute vec3 aTearColA;
attribute vec3 aTearColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aTearParam;
  vColA = aTearColA;
  vColB = aTearColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const SPATIAL_TEAR_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0 = crimson-cyan Blink X-slash, 1 = cosmic reality-tear slit (dark void core!)
  float seed = vParam.z;
  float intensity = vParam.w;

  float u = clamp(vUv.x, 0.0, 1.0);
  float v = clamp(vUv.y, 0.0, 1.0);
  float d = abs(v - 0.5) * 2.0;

  // Razor whip-cut opening fast across length u (0 -> 1), pinching shut cleanly at end
  float cutHead = smoothstep(0.0, 0.18, prog) * 1.12;
  float headMask = 1.0 - smoothstep(cutHead - 0.12, cutHead + 0.02, u);
  float pinch = sin(u * 3.14159265);
  float widthProfile = safePow(max(0.0, pinch), 0.52) * (1.0 - smoothstep(0.55, 1.0, prog) * 0.72);
  float n = fbm(vec2(u * 14.0 + seed, d * 5.0 - uTime * 9.0));

  float edgeDist = d / max(0.06, widthProfile);
  float slitMask = 1.0 - smoothstep(0.68, 1.02, edgeDist + (n - 0.5) * 0.24);
  float rimGlow = exp(-sq((edgeDist - 0.56) / 0.20));
  float centerCore = exp(-edgeDist * edgeDist * 6.5);
  float outerInk = smoothstep(0.70, 0.94, edgeDist + (n - 0.5) * 0.18) * (1.0 - smoothstep(0.96, 1.12, edgeDist));

  vec3 col;
  vec3 inkCol = vec3(0.042, 0.048, 0.19);
  if (mode > 0.5) {
    // AstralCut reality-tear: dark starry cosmic rift slit in center framed by blazing violet-cyan rim!
    float stars = safePow(vnoise(vec2(u * 36.0 + seed, v * 12.0)), 4.5);
    vec3 voidCore = vec3(0.04, 0.028, 0.14) + vec3(0.75, 0.88, 1.0) * stars * 1.15;
    float flashSnap = exp(-sq((prog - 0.16) / 0.09));
    col = mix(vColB * 1.18, vColA * 1.38, clamp(rimGlow * 0.85, 0.0, 1.0));
    col = mix(col, voidCore, clamp(centerCore * (1.0 - flashSnap * 0.82) * 0.90, 0.0, 0.92));
    col += vec3(0.96, 0.94, 1.0) * (rimGlow * 0.35 + centerCore * flashSnap * 0.85);
    col = mix(col, inkCol, outerInk * 0.84);
  } else {
    // BlinkSlash dimensional crimson-cyan X-cross cut
    float flash = exp(-sq((prog - 0.14) / 0.10));
    col = mix(vColB * 1.08, vColA * 1.36, clamp(centerCore * 0.82 + rimGlow * 0.45, 0.0, 1.0));
    col += vec3(1.0, 0.96, 0.94) * (centerCore * (0.48 + 0.42 * flash));
    col = mix(col, inkCol, outerInk * 0.86);
  }

  float env = smoothstep(0.0, 0.06, prog) * (1.0 - smoothstep(0.66, 1.0, prog));
  float alpha = max(slitMask, outerInk * 0.82) * headMask * env * intensity;
  alpha = clamp(alpha, 0.0, 0.94);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.60), alpha);
}
`;

// 3F. Dual Helical Molten Phoenix Flame Ribbons (4.2m Vortex)
const PHOENIX_HELIX_VERT = `
attribute float aPart; // 0 = molten crimson-orange primary, 1 = solar gold counter-helix
uniform float uTime;
uniform float uProg;
varying vec2 vUv;
varying float vPart;

void main() {
  vUv = uv;
  vPart = aPart;
  vec3 pos = position;
  float rise = smoothstep(0.0, 0.24, uProg);
  float swell = 1.0 + smoothstep(0.18, 0.72, uProg) * 0.26;
  float flutter = sin(uv.x * 20.0 - uTime * 22.0 + aPart * 3.14) * 0.14 * sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
  pos.xz *= swell;
  pos.x += flutter;
  pos.y *= (0.28 + 0.72 * rise);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const PHOENIX_HELIX_FRAG = `
uniform float uTime;
uniform float uProg;
varying vec2 vUv;
varying float vPart;
${GLSL_COMMON}

void main() {
  float u = clamp(vUv.x, 0.0, 1.0); // 0 = base, 1 = 4.2m apex
  float v = clamp(vUv.y, 0.0, 1.0);
  float d = abs(v - 0.5) * 2.0;

  float flame = fbm(vec2(u * 12.0 - uTime * 14.0 + vPart * 4.7, d * 4.2));
  float tongues = safePow(vnoise(vec2(u * 26.0 - uTime * 22.0, v * 5.5 + vPart * 3.1)), 1.65);

  float spanMask = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.84, 1.0, u));
  float edgePerturb = (flame - 0.5) * 0.44 + (tongues - 0.5) * 0.18;
  float body = 1.0 - smoothstep(0.42, 0.98, d + edgePerturb);
  float core = exp(-d * d * 5.8);
  float inkRim = smoothstep(0.48, 0.74, d + edgePerturb * 0.75) * (1.0 - smoothstep(0.86, 1.04, d + edgePerturb * 0.65));

  float envIn = smoothstep(0.0, 0.10, uProg);
  float envOut = 1.0 - smoothstep(0.62, 1.0, uProg);
  float dissolve = smoothstep(uProg * 0.85 - 0.16, uProg * 0.85 + 0.16, flame * 0.68 + (1.0 - d) * 0.46);

  vec3 crimson = vec3(0.92, 0.16, 0.06);
  vec3 orange  = vec3(1.00, 0.44, 0.10);
  vec3 gold    = vec3(1.00, 0.82, 0.28);
  vec3 inkCol  = vec3(0.14, 0.035, 0.06);

  vec3 col = vPart < 0.5
    ? mix(crimson * 1.08, orange * 1.24, clamp(core * 0.75 + tongues * 0.45, 0.0, 1.0))
    : mix(orange * 1.12, gold * 1.32, clamp(core * 0.82 + tongues * 0.35, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.94, 0.72), clamp(core * 0.55 * (1.0 - u * 0.35), 0.0, 0.62));
  col = mix(col, inkCol, clamp(inkRim * 0.88 * (1.0 - core * 0.68), 0.0, 0.88));

  float alpha = max(body, inkRim * 0.82) * spanMask * envIn * envOut * dissolve * 0.88;
  alpha = clamp(alpha, 0.0, 0.90);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.56), alpha);
}
`;

// 3G. Multi-Use Cel-Ink Sweeping Crescent Blades/Arcs (InstancedMesh: Phoenix Wings, FrostLotus 8 Ice-Moons, Combo 3/4, ChiWave!)
const CRESCENT_VERT = `
attribute vec4 aCrescParam; // (prog, dirOrMode, seed, intensity)
attribute vec3 aCoreCol;
attribute vec3 aMidCol;
attribute vec3 aEdgeCol;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCoreCol;
varying vec3 vMidCol;
varying vec3 vEdgeCol;

void main() {
  vUv = uv;
  vParam = aCrescParam;
  vCoreCol = aCoreCol;
  vMidCol = aMidCol;
  vEdgeCol = aEdgeCol;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const CRESCENT_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vCoreCol;
varying vec3 vMidCol;
varying vec3 vEdgeCol;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float dir = vParam.y; // > 0 = forward sweep, < 0 = reverse sweep, abs > 1.5 = persistent frost moon blade
  float seed = vParam.z;
  float intensity = vParam.w;

  bool isMoonBlade = abs(dir) > 1.5;
  float u = dir >= 0.0 ? vUv.x : (1.0 - vUv.x);
  float v = clamp(vUv.y, 0.0, 1.0);

  float sweep = 1.0;
  if (!isMoonBlade) {
    float head = smoothstep(0.0, 0.28, prog) * 1.24;
    float tail = smoothstep(0.16, 0.96, prog) * 1.14;
    sweep = (1.0 - smoothstep(head - 0.14, head + 0.02, u)) * smoothstep(tail - 0.28, tail + 0.06, u);
  }

  float tipTaper = safePow(sin(clamp(u, 0.0, 1.0) * 3.14159265), isMoonBlade ? 0.58 : 0.44);
  float n = fbm(vec2(u * 10.5 - uTime * 6.5 + seed, v * 5.2 + seed * 0.7));
  float streaks = safePow(vnoise(vec2(u * 32.0 - uTime * 14.0, v * 3.0 + seed)), 1.7);

  float jag = (n - 0.5) * (isMoonBlade ? 0.16 : 0.34);
  float innerStart = isMoonBlade ? 0.24 : (0.04 + prog * 0.28);
  float auraInner = smoothstep(innerStart, innerStart + 0.22, v + jag);
  float auraOuter = 1.0 - smoothstep(0.91, 0.98, v);
  float body = auraInner * auraOuter * tipTaper;

  float outerInk = smoothstep(0.84, 0.92, v) * (1.0 - smoothstep(0.94, 0.99, v));
  float innerInk = smoothstep(innerStart - 0.02, innerStart + 0.08, v + jag) * (1.0 - smoothstep(innerStart + 0.12, innerStart + 0.25, v + jag));
  float inkStroke = clamp(max(outerInk * 0.92, innerInk * 0.78), 0.0, 1.0);

  float coreBand = smoothstep(0.56, 0.78, v + jag * 0.35) * (1.0 - smoothstep(0.85, 0.93, v));
  float razorRim = exp(-sq((v - 0.85) / 0.036)) * tipTaper;
  float celStep = smoothstep(0.28, 0.42, v + streaks * 0.18);

  vec3 inkCol = vec3(0.052, 0.065, 0.215);
  vec3 col = mix(vEdgeCol * 0.95, vMidCol * 1.18, celStep);
  col = mix(col, vCoreCol * 1.40, clamp(coreBand * 0.88 + razorRim * 0.55, 0.0, 1.0));
  col = mix(col, inkCol, clamp(inkStroke * (1.0 - coreBand * 0.65), 0.0, 0.88));

  float fade = isMoonBlade
    ? (smoothstep(0.0, 0.12, prog) * (1.0 - smoothstep(0.86, 1.0, prog)))
    : (1.0 - smoothstep(0.70, 1.0, prog));
  float alpha = max(body, outerInk * 0.86 * tipTaper) * sweep * fade * clamp(intensity, 0.5, 1.35) * 0.90;
  alpha = clamp(alpha, 0.0, 0.92);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.58), alpha);
}
`;

// 3H. 100% FLAT Horizontal Ground Mandalas & Shockwave Rings (InstancedMesh, baked -PI/2 X rotation!)
const MANDALA_VERT = `
attribute vec4 aMandParam; // (prog, mode, seed, intensity)
attribute vec3 aMandColA;
attribute vec3 aMandColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aMandParam;
  vColA = aMandColA;
  vColB = aMandColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const MANDALA_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float mode = vParam.y; // 0 = 6-petal Snowflake, 1 = Magma Lotus, 2 = Shockwave Ring, 3 = Celestial Seal
  float seed = vParam.z;
  float intensity = vParam.w;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x + 0.00001);

  vec3 inkCol = vec3(0.052, 0.068, 0.215);
  vec3 col = vColA;
  float alpha = 0.0;
  float inkAmt = 0.0;

  if (mode < 0.5) {
    // MODE 0: 6-Petal Crystalline Snowflake Mandala (FrostLotus)
    float sector = mod(ang + 3.14159265, 1.04719755) - 0.52359878; // 6-fold symmetry (PI/3)
    float aAbs = abs(sector);
    float petalEdge = 0.52 + 0.34 * cos(aAbs * 3.0) + 0.08 * cos(aAbs * 12.0);
    float petalOutline = exp(-sq((r - petalEdge) / 0.024));
    float petalFill = (1.0 - smoothstep(petalEdge - 0.02, petalEdge + 0.02, r)) * smoothstep(0.14, 0.52, r) * 0.34;
    float spine = exp(-sq(aAbs / max(0.02, 0.045 / max(r, 0.15)))) * smoothstep(0.08, 0.88, r) * (1.0 - smoothstep(0.86, 0.96, r));
    float branch1 = exp(-sq((aAbs - abs(r - 0.48) * 1.15) / 0.032)) * smoothstep(0.36, 0.72, r) * (1.0 - smoothstep(0.68, 0.78, r));
    float hexRing = exp(-sq((r * cos(aAbs) - 0.34) / 0.018));
    float outerRing = exp(-sq((r - 0.91) / 0.020));
    float runeTicks = smoothstep(0.55, 0.90, sin(ang * 18.0 + uTime * 2.5)) * smoothstep(0.76, 0.82, r) * (1.0 - smoothstep(0.86, 0.90, r));

    float shape = clamp(petalOutline * 0.95 + petalFill + spine * 0.90 + branch1 * 0.75 + hexRing * 0.85 + outerRing * 0.90 + runeTicks * 0.55, 0.0, 1.3);
    inkAmt = exp(-sq((r - 0.95) / 0.022)) * 0.82 + exp(-sq((r - (petalEdge + 0.032)) / 0.018)) * 0.58;
    float env = smoothstep(0.0, 0.10, prog) * (1.0 - smoothstep(0.72, 1.0, prog));
    col = mix(vColB, vColA, clamp(spine * 0.65 + petalOutline * 0.70 + hexRing * 0.55, 0.0, 1.0));
    col += vec3(0.92, 0.98, 1.0) * clamp((spine * hexRing) + outerRing * 0.35, 0.0, 0.55);
    col = mix(col, inkCol, clamp(inkAmt, 0.0, 0.84));
    alpha = clamp(max(shape * 0.82, inkAmt * 0.75) * env * intensity, 0.0, 0.90);
  } else if (mode < 1.5) {
    // MODE 1: Blooming 8-Petal Magma-Lotus Ground Ring (PhoenixSpin Touchdown)
    float sector = mod(ang + 3.14159265, 0.78539816) - 0.39269908; // 8-fold lotus
    float aAbs = abs(sector);
    float n = fbm(vec2(ang * 4.0 + uTime * 2.2, r * 6.0 - prog * 3.5));
    float lotusEdge = 0.44 + 0.42 * cos(aAbs * 2.4) + (n - 0.5) * 0.10;
    float petalRim = exp(-sq((r - lotusEdge) / 0.035));
    float innerRing = exp(-sq((r - 0.36) / 0.026));
    float blaze = smoothstep(0.20, 0.86, r) * (1.0 - smoothstep(lotusEdge - 0.02, lotusEdge + 0.05, r)) * (0.45 + 0.55 * n);
    float shockRim = exp(-sq((r - 0.90) / 0.028));

    float shape = clamp(petalRim * 1.05 + innerRing * 0.85 + blaze * 0.62 + shockRim * 0.90, 0.0, 1.35);
    inkAmt = exp(-sq((r - (lotusEdge + 0.045)) / 0.024)) * 0.82;
    vec3 magmaInk = vec3(0.15, 0.035, 0.05);
    float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.58, 1.0, prog));
    col = mix(vColB * 1.05, vColA * 1.28, clamp(petalRim * 0.80 + innerRing * 0.70 + shockRim * 0.65, 0.0, 1.0));
    col = mix(col, magmaInk, clamp(inkAmt * (1.0 - petalRim * 0.5), 0.0, 0.85));
    alpha = clamp(max(shape * 0.84, inkAmt * 0.72) * env * intensity, 0.0, 0.92);
  } else if (mode < 2.5) {
    // MODE 2: Razor Expanding Shockwave Ring with Radial Spokes
    float jag = fbm(vec2(ang * 5.0 + seed, r * 6.5 - prog * 4.5));
    float ringPos = 0.74 + (jag - 0.5) * 0.12;
    float ringW = mix(0.20, 0.065, prog);
    float ring = exp(-sq((r - ringPos) / max(0.02, ringW)));
    float razor = exp(-sq((r - (ringPos + 0.045)) / 0.024));
    float spSin = abs(sin(ang * 14.0 + jag * 4.0 + seed));
    float spokes = (spSin * spSin * spSin) * smoothstep(0.26, 0.82, r) * (1.0 - smoothstep(0.84, 1.0, r));
    inkAmt = exp(-sq((r - (ringPos + 0.09)) / 0.022)) * 0.75;

    float fade = smoothstep(0.0, 0.06, prog) * (1.0 - smoothstep(0.42, 1.0, prog));
    col = mix(vColB * 1.05, vColA * 1.32, clamp(razor * 0.85 + spokes * 0.55, 0.0, 1.0));
    col = mix(col, inkCol, clamp(inkAmt * (1.0 - razor * 0.6), 0.0, 0.82));
    alpha = clamp((ring * 0.68 + razor * 0.86 + spokes * 0.36 + inkAmt * 0.45) * fade * smoothstep(1.0, 0.88, r) * intensity, 0.0, 0.90);
  } else {
    // MODE 3: Celestial Octagram Target Seal (SwordRain / AstralCut Floor)
    float rOut = exp(-sq((r - 0.92) / 0.020));
    float rMid = exp(-sq((r - 0.66) / 0.016));
    float rIn  = exp(-sq((r - 0.32) / 0.018));
    float a1 = ang + uTime * 1.4;
    float a2 = ang - uTime * 1.4 + 0.785398;
    vec2 q1 = abs(vec2(cos(a1), sin(a1))) * r;
    vec2 q2 = abs(vec2(cos(a2), sin(a2))) * r;
    float sq1 = exp(-sq((max(q1.x, q1.y) - 0.56) / 0.015));
    float sq2 = exp(-sq((max(q2.x, q2.y) - 0.56) / 0.015));
    float ticks = smoothstep(0.60, 0.92, sin(ang * 24.0 - uTime * 3.0)) * smoothstep(0.70, 0.76, r) * (1.0 - smoothstep(0.86, 0.90, r));

    float pat = clamp(rOut + rMid * 0.85 + rIn * 0.85 + (sq1 + sq2) * 0.78 + ticks * 0.60, 0.0, 1.3);
    inkAmt = exp(-sq((r - 0.96) / 0.018)) * 0.82;
    float env = smoothstep(0.0, 0.12, prog) * (1.0 - smoothstep(0.74, 1.0, prog));
    col = mix(vColB * 1.05, vColA * 1.28, clamp(rOut * 0.65 + sq1 * 0.55 + rIn * 0.5, 0.0, 1.0));
    col = mix(col, inkCol, clamp(inkAmt, 0.0, 0.84));
    alpha = clamp(max(pat * 0.82, inkAmt * 0.74) * env * intensity, 0.0, 0.88);
  }

  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.54), alpha);
}
`;

// 3I. 12 Luminous Aether Phantom Katanas (InstancedMesh, custom sculpted katana geometry!)
const PHANTOM_KATANA_VERT = `
attribute float aPart; // 0 = blade, 1 = winged guard & hilt, 2 = trailing sonic fin
attribute vec4 aKatParam; // (prog, seed, dissolve, trailBoost)
attribute vec3 aKatColA;
attribute vec3 aKatColB;
varying vec2 vUv;
varying float vPart;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vUv = uv;
  vPart = aPart;
  vParam = aKatParam;
  vColA = aKatColA;
  vColB = aKatColB;
  vLocalPos = position;

  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const PHANTOM_KATANA_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying float vPart;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float dissolve = clamp(vParam.z, 0.0, 1.0);
  float trailBoost = clamp(vParam.w, 0.0, 1.0);

  float envIn = smoothstep(0.0, 0.14, prog);
  if (envIn < 0.01 || dissolve >= 0.99) discard;

  vec3 inkCol = vec3(0.052, 0.068, 0.22);

  if (vPart < 1.5) {
    if (dissolve > 0.01) {
      float dn = vnoise(vec2(vLocalPos.x * 14.0 + seed, vLocalPos.y * 7.0 - uTime * 5.0));
      if (dn < dissolve * 1.12) discard;
    }
    vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
    vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
    float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
    float tipGlow = smoothstep(0.75, 1.35, vLocalPos.y);
    float runePulse = 0.72 + 0.28 * sin(vLocalPos.y * 12.0 - uTime * 14.0 + seed);

    vec3 col = vPart < 0.5
      ? mix(vColB * 1.08, vColA * 1.34, clamp(tipGlow * 0.72 + runePulse * 0.38, 0.0, 1.0))
      : mix(vec3(0.88, 0.68, 0.20), vec3(1.00, 0.88, 0.44), clamp(fres * 0.65 + 0.35, 0.0, 1.0));
    col = mix(col, vec3(0.98, 0.99, 1.0), clamp(tipGlow * 0.45, 0.0, 0.55));
    col = mix(col, inkCol, smoothstep(0.64, 0.88, fres) * 0.86);

    float alpha = clamp(envIn * (1.0 - smoothstep(0.82, 1.0, dissolve)) * 0.95, 0.0, 0.95);
    gl_FragColor = vec4(clamp(col, 0.0, 1.56), alpha);
    return;
  }

  // Part 2: Blazing trailing sonic wake fin (illuminates during volley plunge!)
  if (trailBoost < 0.04) discard;
  float u = clamp(vUv.x, 0.0, 1.0); // 0 = near hilt, 1 = tail tip
  float edge = abs(vUv.y - 0.5) * 2.0;
  float flame = fbm(vec2(u * 8.0 - uTime * 22.0 + seed, edge * 4.0));
  float spine = exp(-edge * edge * 5.2);
  float tailFade = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.35, 1.0, u + (flame - 0.5) * 0.25));
  float inkRim = smoothstep(0.55, 0.86, edge + (flame - 0.5) * 0.20);

  vec3 col = mix(vColB * 1.08, vColA * 1.32, clamp(spine * 0.72 + (1.0 - u) * 0.40, 0.0, 1.0));
  col = mix(col, inkCol, inkRim * 0.82 * (1.0 - spine * 0.65));

  float alpha = clamp((spine * 0.86 + (1.0 - edge) * 0.42) * tailFade * trailBoost * (1.0 - dissolve) * 0.84, 0.0, 0.86);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.54), alpha);
}
`;

// 3J. Impact Energy Pillars (InstancedMesh: SwordRain ground plunges & Finisher slams)
const PILLAR_VERT = `
attribute vec4 aPilParam; // (prog, seed, heightScale, intensity)
attribute vec3 aPilColA;
attribute vec3 aPilColB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;

void main() {
  vUv = uv;
  vParam = aPilParam;
  vColA = aPilColA;
  vColB = aPilColB;
  #ifdef USE_INSTANCING
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  #else
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #endif
}
`;

const PILLAR_FRAG = `
uniform float uTime;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColA;
varying vec3 vColB;
${GLSL_COMMON}

void main() {
  float prog = clamp(vParam.x, 0.0, 1.0);
  float seed = vParam.y;
  float intensity = vParam.w;
  float u = vUv.x;
  float v = clamp(vUv.y, 0.0, 1.0);

  float n = fbm(vec2(u * 10.0 + seed, v * 5.0 - uTime * 13.0));
  float helix = 0.50 + 0.50 * sin(u * 18.8495 + v * 8.0 - uTime * 16.0 + seed);
  float vFade = smoothstep(0.0, 0.08, v) * safePow(1.0 - v, 1.35);
  float baseFlare = exp(-v * 7.5) * 0.55;
  float env = smoothstep(0.0, 0.08, prog) * (1.0 - smoothstep(0.36, 1.0, prog));

  vec3 col = mix(vColB * 1.04, vColA * 1.30, clamp((1.0 - v) * 0.58 + n * 0.45, 0.0, 1.0));
  col += vec3(0.98, 0.97, 0.90) * clamp(baseFlare * 0.35 + smoothstep(0.72, 0.96, n * helix) * (1.0 - v) * 0.25, 0.0, 0.45);

  float alpha = (vFade * (0.42 + 0.52 * n) * (0.55 + 0.45 * helix) + baseFlare * 0.25) * env * intensity;
  alpha = clamp(alpha, 0.0, 0.84);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.52), alpha);
}
`;

// 3K. AstralCut Midnight-Indigo & Starlight Dimensional Sphere Dome (r ≈ 7.2m)
const ASTRAL_DOME_VERT = `
uniform float uTime;
uniform float uProg;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  float ripple = sin(position.y * 12.0 - uTime * 18.0 + uProg * 10.0) * 0.016 * (1.0 - uProg);
  vec3 displaced = position + normal * ripple;
  vec4 mv = modelViewMatrix * vec4(displaced, 1.0);
  vViewPos = -mv.xyz;
  vNormalV = normalMatrix * normal;
  gl_Position = projectionMatrix * mv;
}
`;

const ASTRAL_DOME_FRAG = `
uniform float uTime;
uniform float uProg;
uniform float uShatter;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${GLSL_COMMON}

void main() {
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresRaw = 1.0 - ndv;
  float fres = safePow(fresRaw, 1.85);

  float ang = atan(vLocalPos.z, vLocalPos.x + 0.00001);
  float lat = clamp(vLocalPos.y, -1.0, 1.0);

  // Shattering faceted prism dissolve on final blade snap (uShatter 0 -> 1)
  float shardNoise = vnoise(vec2(ang * 9.0, lat * 9.0));
  if (uShatter > 0.001) {
    if (shardNoise < uShatter * 1.15) discard;
  }

  // Deep starry indigo cosmos + constellation geometric veins + crisp grazing rim
  float neb = fbm(vec2(ang * 3.8 + uTime * 0.65, lat * 5.2 - uTime * 0.45));
  float stars = safePow(vnoise(vec2(ang * 24.0 + uTime * 0.3, lat * 28.0)), 6.2);
  float gridA = exp(-sq(abs(fract(ang * 2.864 + lat * 2.5 - uTime * 0.5) - 0.5) / 0.032));
  float gridB = exp(-sq(abs(fract(ang * 2.864 - lat * 2.5 + uTime * 0.4) - 0.5) / 0.032));
  float lattice = clamp((gridA + gridB) * 0.55, 0.0, 1.0) * fres;
  float groundSkirt = exp(-sq((lat + 0.14) / 0.22));
  float topClip = smoothstep(-0.55, -0.14, lat);

  vec3 deepIndigo = vec3(0.055, 0.048, 0.21);
  vec3 astralViol = vec3(0.56, 0.34, 0.98);
  vec3 starCyan   = vec3(0.32, 0.88, 1.00);
  vec3 inkCol     = vec3(0.038, 0.035, 0.16);

  vec3 col = mix(deepIndigo, astralViol * 1.12, clamp(fres * 0.82 + neb * 0.28, 0.0, 1.0));
  col = mix(col, starCyan * 1.24, clamp(lattice * 0.78 + groundSkirt * fres * 0.42, 0.0, 1.0));
  col += vec3(0.88, 0.92, 1.0) * stars * (0.65 + fres * 0.85);
  // Glowing shatter-crack highlight along dissolving glass edges
  if (uShatter > 0.001) {
    float crackEdge = 1.0 - smoothstep(0.0, 0.14, shardNoise - uShatter * 1.15);
    col = mix(col, vec3(0.88, 0.76, 1.0) * 1.38, clamp(crackEdge, 0.0, 1.0));
  }
  col = mix(col, inkCol, smoothstep(0.74, 0.94, fresRaw) * 0.78);

  float envIn = smoothstep(0.0, 0.10, uProg);
  float envOut = 1.0 - smoothstep(0.78, 1.0, uProg);
  // Keep center softly translucent so Kaito + all 18 reality-tear cuts remain razor-readable!
  float alpha = (0.10 + fres * 0.62 + lattice * 0.34 + stars * 0.38 + groundSkirt * 0.16) * envIn * envOut * topClip;
  alpha = clamp(alpha, 0.0, 0.76);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.46), alpha);
}
`;

// 3L. Subtle AstralCut Prism Starburst Flash & Detonation Lens Flare
const ASTRAL_FLASH_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const ASTRAL_FLASH_FRAG = `
uniform float uProg;
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
varying vec2 vUv;
${GLSL_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float env = smoothstep(0.0, 0.08, uProg) * (1.0 - smoothstep(0.28, 1.0, uProg));
  float anamorphic = exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 2.4);
  float vSpike = exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 4.2);
  vec2 dp = vec2(p.x + p.y, p.x - p.y) * 0.70710678;
  float diag = (exp(-abs(dp.x) * 40.0 - abs(dp.y) * 6.0) + exp(-abs(dp.y) * 40.0 - abs(dp.x) * 6.0)) * 0.55;
  float ringR = mix(0.12, 0.88, safePow(uProg, 0.52));
  float prismRing = exp(-sq((r - ringR) / 0.036));
  float core = exp(-r * r * 18.0);

  vec3 col = mix(uColB, uColA, clamp(p.x * 0.5 + 0.5, 0.0, 1.0));
  col = mix(col, vec3(0.96, 0.94, 1.0), clamp(core * 0.72 + anamorphic * 0.35, 0.0, 0.80));

  float shape = (anamorphic * 0.95 + vSpike * 0.72 + diag + prismRing * 0.85 + core * 0.75) * env;
  float alpha = clamp(shape * 0.88, 0.0, 0.88);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col * alpha * 1.32, 0.0, 1.48), alpha);
}
`;

// 3M. Instanced Crystalline / Ember / Prism Vortex Shards (140 max)
const SHARD_VERT = `
attribute vec4 aShardCol; // (r, g, b, alpha)
attribute float aShardPhase;
varying vec4 vCol;
varying float vPhase;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  vCol = aShardCol;
  vPhase = aShardPhase;
  #ifdef USE_INSTANCING
    vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 instNorm = c0 * (normal.x / max(dot(c0, c0), 0.0001))
                  + c1 * (normal.y / max(dot(c1, c1), 0.0001))
                  + c2 * (normal.z / max(dot(c2, c2), 0.0001));
    vNormalV = normalMatrix * instNorm;
  #else
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalMatrix * normal;
  #endif
  vViewPos = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const SHARD_FRAG = `
uniform float uTime;
varying vec4 vCol;
varying float vPhase;
varying vec3 vNormalV;
varying vec3 vViewPos;

void main() {
  if (vCol.a < 0.015) discard;
  vec3 N = normalize(vNormalV + vec3(0.0, 0.0, 0.0001));
  vec3 V = normalize(vViewPos + vec3(0.0, 0.0, 0.0001));
  float fres = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
  float glint = 0.72 + 0.28 * sin(uTime * 18.0 + vPhase);

  vec3 inkCol = vec3(0.052, 0.062, 0.20);
  vec3 col = vCol.rgb * (0.95 + 0.35 * glint);
  col = mix(col, vec3(0.98, 0.99, 1.0), clamp(glint * 0.28 * (1.0 - fres), 0.0, 0.35));
  col = mix(col, inkCol, smoothstep(0.64, 0.90, fres) * 0.76);

  gl_FragColor = vec4(clamp(col, 0.0, 1.54), clamp(vCol.a, 0.0, 0.94));
}
`;

// 3N. Forward-Traveling Unarmed 4th Punch Chi-Wave Pulse Cone + Sonic Ring
const CHI_RING_VERT = `
attribute float aPart; // 0 = expanding wind cone, 1 = blazing golden-cyan chi ring
varying vec2 vUv;
varying float vPart;
void main() {
  vUv = uv;
  vPart = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CHI_RING_FRAG = `
uniform float uProg;
uniform float uTime;
varying vec2 vUv;
varying float vPart;
${GLSL_COMMON}

void main() {
  float env = smoothstep(0.0, 0.08, uProg) * (1.0 - smoothstep(0.45, 1.0, uProg));
  vec3 goldCol = vec3(1.00, 0.84, 0.34);
  vec3 cyanCol = vec3(0.28, 0.94, 1.00);
  vec3 inkCol  = vec3(0.058, 0.072, 0.22);

  if (vPart < 0.5) {
    float u = vUv.x;
    float v = clamp(vUv.y, 0.0, 1.0);
    float streaks = safePow(vnoise(vec2(u * 22.0, v * 6.0 - uTime * 20.0)), 1.55);
    float mask = smoothstep(0.0, 0.16, v) * (1.0 - smoothstep(0.55, 1.0, v));
    vec3 col = mix(cyanCol * 1.15, goldCol * 1.28, clamp(v * 0.55 + streaks * 0.55, 0.0, 1.0));
    float alpha = mask * (0.34 + 0.58 * streaks) * env * 0.80;
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(clamp(col, 0.0, 1.50), clamp(alpha, 0.0, 0.84));
    return;
  }

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x + 0.00001);
  float ring = exp(-sq((r - 0.78) / 0.11));
  float razor = exp(-sq((r - 0.82) / 0.036));
  float spokes = safePow(abs(sin(ang * 10.0 + uTime * 6.0)), 3.0) * smoothstep(0.32, 0.84, r) * (1.0 - smoothstep(0.84, 0.98, r));
  float inkRim = exp(-sq((r - 0.92) / 0.032)) * 0.82;

  vec3 col = mix(cyanCol * 1.16, goldCol * 1.36, clamp(razor * 0.82 + spokes * 0.45, 0.0, 1.0));
  col = mix(col, inkCol, clamp(inkRim * (1.0 - razor * 0.55), 0.0, 0.84));

  float alpha = max(ring * 0.76 + razor * 0.88 + spokes * 0.42, inkRim * 0.72) * env;
  alpha = clamp(alpha, 0.0, 0.92);
  if (alpha < 0.012) discard;
  gl_FragColor = vec4(clamp(col, 0.0, 1.56), alpha);
}
`;

/* ============================================================================
 * 4. PROCEDURAL GEOMETRY BUILDERS (ZERO EXTERNAL ADDONS, SINGLE-DC MERGED)
 * ============================================================================ */

function mergePartGeometries(THREE, entries) {
  let totalVerts = 0;
  const expanded = [];
  for (let i = 0; i < entries.length; i++) {
    const src = entries[i].geo;
    const g = src.index ? src.toNonIndexed() : src;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    if (!pos || pos.count === 0) continue;
    expanded.push({ g, partId: entries[i].partId || 0, owned: g !== src });
    totalVerts += pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const parts = new Float32Array(totalVerts);

  let offset = 0;
  for (let i = 0; i < expanded.length; i++) {
    const { g, partId, owned } = expanded[i];
    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    const uAttr = g.attributes.uv;
    const cnt = pAttr.count;
    for (let k = 0; k < cnt; k++) {
      const idx = offset + k;
      positions[idx * 3]     = pAttr.getX(k);
      positions[idx * 3 + 1] = pAttr.getY(k);
      positions[idx * 3 + 2] = pAttr.getZ(k);
      if (nAttr) {
        normals[idx * 3]     = nAttr.getX(k);
        normals[idx * 3 + 1] = nAttr.getY(k);
        normals[idx * 3 + 2] = nAttr.getZ(k);
      } else {
        normals[idx * 3 + 1] = 1;
      }
      if (uAttr) {
        uvs[idx * 2]     = uAttr.getX(k);
        uvs[idx * 2 + 1] = uAttr.getY(k);
      }
      parts[idx] = partId;
    }
    offset += cnt;
    if (owned) g.dispose();
  }

  for (let i = 0; i < entries.length; i++) {
    entries[i].geo.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('aPart', new THREE.BufferAttribute(parts, 1));
  return out;
}

/** Stylized dashing anime swordsman silhouette facing +Z (for BlinkSlash speed afterimages). */
function makeAfterimageSilhouetteGeo(THREE) {
  const parts = [];
  const add = (geo, tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    m.compose(new THREE.Vector3(tx, ty, tz), q, new THREE.Vector3(sx, sy, sz));
    geo.applyMatrix4(m);
    parts.push({ geo, partId: 0 });
  };

  // Forward-leaning anime swordsman torso & coat skirt
  add(new THREE.CylinderGeometry(0.14, 0.11, 0.48, 8), 0, 1.06, 0.08, 0.34, 0, 0);
  add(new THREE.ConeGeometry(0.24, 0.44, 8, 1, true), 0, 0.72, -0.04, -0.35, 0, 0);
  // Head + sweeping anime ponytail
  add(new THREE.SphereGeometry(0.125, 10, 8), 0, 1.40, 0.20, 0, 0, 0, 0.96, 1.04, 1.0);
  add(new THREE.ConeGeometry(0.065, 0.46, 6), 0, 1.38, -0.06, -1.25, 0, 0);
  // Flowing scarf tail streaming back
  add(new THREE.BoxGeometry(0.09, 0.04, 0.68), 0.08, 1.24, -0.26, -0.14, 0.18, 0.12);
  add(new THREE.BoxGeometry(0.08, 0.035, 0.56), -0.07, 1.20, -0.22, -0.10, -0.15, -0.10);
  // Lunging legs (front bent stride, rear trailing kick)
  add(new THREE.CylinderGeometry(0.068, 0.052, 0.48, 6), -0.11, 0.62, 0.16, 0.65, 0, 0);
  add(new THREE.CylinderGeometry(0.050, 0.040, 0.46, 6), -0.11, 0.24, 0.24, -0.28, 0, 0);
  add(new THREE.CylinderGeometry(0.068, 0.052, 0.48, 6), 0.11, 0.60, -0.16, -0.78, 0, 0);
  add(new THREE.CylinderGeometry(0.050, 0.040, 0.46, 6), 0.11, 0.26, -0.42, -0.46, 0, 0);
  // Right arm slashing wide + extended luminous katana blade silhouette
  add(new THREE.CylinderGeometry(0.045, 0.038, 0.46, 6), -0.24, 1.14, 0.26, 0.92, -0.55, 0.42);
  add(new THREE.BoxGeometry(0.032, 0.06, 1.08), -0.44, 1.10, 0.68, -0.08, -0.34, 0.18);
  // Left arm swept back for kinetic balance
  add(new THREE.CylinderGeometry(0.045, 0.038, 0.46, 6), 0.22, 1.08, -0.16, -0.82, 0.22, -0.25);

  return mergePartGeometries(THREE, parts);
}

/** BlinkSlash corridor ribbon beam (crossed vertical + horizontal strips along +Z from 0..1). */
function makeBlinkBeamGeo(THREE) {
  const parts = [];
  const segs = 16;
  const g1 = new THREE.PlaneGeometry(1.0, 0.72, segs, 1);
  // Map plane X [-0.5..0.5] -> Z [0..1]
  const p1 = g1.attributes.position;
  for (let i = 0; i < p1.count; i++) {
    const x = p1.getX(i);
    const y = p1.getY(i);
    p1.setXYZ(i, 0, y, x + 0.5);
  }
  g1.computeVertexNormals();
  parts.push({ geo: g1, partId: 0 });

  const g2 = new THREE.PlaneGeometry(1.0, 0.96, segs, 1);
  const p2 = g2.attributes.position;
  for (let i = 0; i < p2.count; i++) {
    const x = p2.getX(i);
    const y = p2.getY(i);
    p2.setXYZ(i, y, 0, x + 0.5);
  }
  g2.computeVertexNormals();
  parts.push({ geo: g2, partId: 0 });

  return mergePartGeometries(THREE, parts);
}

/** 3D cross-quad segmented lightning bolt along +Y (0..1). */
function makeLightningBoltGeo(THREE) {
  const parts = [];
  const g1 = new THREE.PlaneGeometry(0.24, 1.0, 1, 10);
  g1.translate(0, 0.5, 0);
  parts.push({ geo: g1, partId: 0 });

  const g2 = new THREE.PlaneGeometry(0.24, 1.0, 1, 10);
  g2.rotateY(PI * 0.5);
  g2.translate(0, 0.5, 0);
  parts.push({ geo: g2, partId: 0 });

  return mergePartGeometries(THREE, parts);
}

/** Razor-sharp spatial reality-tear diamond slit (crossed ribbons along X [-2.3..+2.3]). */
function makeSpatialTearGeo(THREE) {
  const parts = [];
  const makeRibbon = (rotX) => {
    const g = new THREE.PlaneGeometry(4.6, 0.46, 12, 1);
    if (rotX !== 0) g.rotateX(rotX);
    return g;
  };
  parts.push({ geo: makeRibbon(0), partId: 0 });
  parts.push({ geo: makeRibbon(PI * 0.5), partId: 0 });
  return mergePartGeometries(THREE, parts);
}

/** Dual counter-wound 4.2m helical flame ribbons for PhoenixSpin. */
function makePhoenixHelixGeo(THREE) {
  const makeStrand = (phaseOffset, dir, rBot, rTop, width, turns) => {
    const segs = 44;
    const pos = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const idx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const y = u * 4.2;
      const ang = phaseOffset + dir * u * turns * TAU;
      const r = lerp(rBot, rTop, Math.pow(u, 0.78));
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const nx = Math.cos(ang);
      const nz = Math.sin(ang);
      const w = width * (0.45 + 0.55 * Math.sin(u * PI));

      const b = i * 2;
      pos[b * 3]     = cx - nx * w * 0.25;
      pos[b * 3 + 1] = y - w * 0.55;
      pos[b * 3 + 2] = cz - nz * w * 0.25;
      uvs[b * 2]     = u;
      uvs[b * 2 + 1] = 0;

      const t = b + 1;
      pos[t * 3]     = cx + nx * w * 0.45;
      pos[t * 3 + 1] = y + w * 0.55;
      pos[t * 3 + 2] = cz + nz * w * 0.45;
      uvs[t * 2]     = u;
      uvs[t * 2 + 1] = 1;

      if (i < segs) {
        idx.push(b, t, b + 2, t, t + 2, b + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  return mergePartGeometries(THREE, [
    { geo: makeStrand(0.0, 1, 1.05, 2.35, 0.68, 2.3), partId: 0 },
    { geo: makeStrand(PI, -1, 0.85, 1.95, 0.54, 2.1), partId: 1 },
  ]);
}

/** Sweeping 175-degree curved anime crescent blade arc in XZ plane. */
function makeCrescentArcGeo(THREE) {
  const segs = 26;
  const span = 3.05; // ~175 deg
  const rIn = 0.88;
  const rOut = 1.92;
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const idx = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = -span * 0.5 + u * span;
    const sa = Math.sin(ang);
    const ca = Math.cos(ang);
    const bow = Math.sin(u * PI);
    const ri = lerp(rIn + 0.26, rIn, bow);
    const ro = lerp(rOut - 0.34, rOut, Math.pow(bow, 0.55));
    const dish = bow * 0.08;

    const k0 = i * 2;
    pos[k0 * 3]     = sa * ri;
    pos[k0 * 3 + 1] = -dish;
    pos[k0 * 3 + 2] = ca * ri;
    uvs[k0 * 2]     = u;
    uvs[k0 * 2 + 1] = 0;

    const k1 = k0 + 1;
    pos[k1 * 3]     = sa * ro;
    pos[k1 * 3 + 1] = dish;
    pos[k1 * 3 + 2] = ca * ro;
    uvs[k1 * 2]     = u;
    uvs[k1 * 2 + 1] = 1;

    if (i < segs) {
      idx.push(k0, k1, k0 + 2, k1, k1 + 2, k0 + 2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Sleek 2.0m Aether Phantom Katana pointing along +Y (tip at y=+1.36, hilt y=-0.42, sonic fin y=-1.65..0). */
function makePhantomKatanaGeo(THREE) {
  const parts = [];
  // Part 0: Curved diamond-cross-section katana blade (y = 0.05..1.36)
  const segs = 8;
  const bPos = [];
  const bIdx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const y = 0.05 + u * 1.31;
    const sori = 0.055 * u * u;
    const wX = u < 0.86 ? lerp(0.055, 0.044, u / 0.86) : lerp(0.044, 0.002, (u - 0.86) / 0.14);
    const tZ = u < 0.86 ? lerp(0.018, 0.014, u / 0.86) : lerp(0.014, 0.002, (u - 0.86) / 0.14);
    // 4-point diamond ring around blade
    bPos.push(
      0,   y, sori + wX,   // razor edge
      tZ,  y, sori,        // right ridge
      0,   y, sori - wX * 0.85, // spine
      -tZ, y, sori         // left ridge
    );
    if (i < segs) {
      const a = i * 4;
      const b = (i + 1) * 4;
      for (let s = 0; s < 4; s++) {
        const sn = (s + 1) % 4;
        bIdx.push(a + s, a + sn, b + s, a + sn, b + sn, b + s);
      }
    }
  }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
  bladeGeo.setIndex(bIdx);
  bladeGeo.computeVertexNormals();
  parts.push({ geo: bladeGeo, partId: 0 });

  // Part 1: Winged tsuba handguard + diamond hilt + pommel crystal
  const guard = new THREE.BoxGeometry(0.06, 0.032, 0.24);
  guard.translate(0, 0.05, 0);
  parts.push({ geo: guard, partId: 1 });

  const hilt = new THREE.CylinderGeometry(0.022, 0.025, 0.40, 6);
  hilt.translate(0, -0.16, 0);
  parts.push({ geo: hilt, partId: 1 });

  const pommel = new THREE.OctahedronGeometry(0.038, 0);
  pommel.translate(0, -0.39, 0);
  parts.push({ geo: pommel, partId: 1 });

  // Part 2: Crossed trailing sonic comet wake fins behind hilt (y = -1.65..0.02)
  const makeFin = (rotY) => {
    const g = new THREE.PlaneGeometry(0.32, 1.65, 1, 4);
    // Remap uv so u = 0 near hilt (top) -> u = 1 at tail bottom, v = across width
    const uvAttr = g.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      const ox = uvAttr.getX(i);
      const oy = uvAttr.getY(i);
      uvAttr.setXY(i, 1.0 - oy, ox);
    }
    if (rotY !== 0) g.rotateY(rotY);
    g.translate(0, -0.82, 0);
    return g;
  };
  parts.push({ geo: makeFin(0), partId: 2 });
  parts.push({ geo: makeFin(PI * 0.5), partId: 2 });

  return mergePartGeometries(THREE, parts);
}

/** Forward-facing Chi-Wave pressure cone + shock ring facing +Z (Unarmed 4th punch finisher). */
function makeChiRingGeo(THREE) {
  const parts = [];
  const cone = new THREE.CylinderGeometry(0.92, 0.24, 1.35, 22, 1, true);
  cone.rotateX(PI * 0.5);
  cone.translate(0, 0, -0.58);
  parts.push({ geo: cone, partId: 0 });

  const disc = new THREE.PlaneGeometry(2.1, 2.1, 1, 1);
  disc.translate(0, 0, 0.06);
  parts.push({ geo: disc, partId: 1 });

  return mergePartGeometries(THREE, parts);
}

/** Dynamic 28-sample (56-vertex) BladeRibbon BufferGeometry. */
function makeBladeRibbonGeo(THREE) {
  const positions = new Float32Array(RIBBON_VERTS * 3);
  const uvs = new Float32Array(RIBBON_VERTS * 2);
  const ages = new Float32Array(RIBBON_VERTS);
  const indices = new Uint16Array((RIBBON_SAMPLES - 1) * 6);

  for (let i = 0; i < RIBBON_SAMPLES; i++) {
    const u = i / (RIBBON_SAMPLES - 1);
    const v0 = i * 2;
    const v1 = v0 + 1;
    uvs[v0 * 2]     = u; uvs[v0 * 2 + 1] = 0;
    uvs[v1 * 2]     = u; uvs[v1 * 2 + 1] = 1;
    ages[v0] = 1;
    ages[v1] = 1;
  }
  let ptr = 0;
  for (let i = 0; i < RIBBON_SAMPLES - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices[ptr++] = a; indices[ptr++] = b; indices[ptr++] = c;
    indices[ptr++] = b; indices[ptr++] = d; indices[ptr++] = c;
  }

  const g = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const ageAttr = new THREE.BufferAttribute(ages, 1);
  ageAttr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', posAttr);
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setAttribute('aAge', ageAttr);
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  return { geo: g, posAttr, ageAttr, positions, ages };
}

/* ============================================================================
 * 5. MAIN GPU-POOLED SAKUGA VFX + LIVE BLADE RIBBON ENGINE (`createKaitoSkills`)
 * ============================================================================ */

export function createKaitoSkills(ctx = {}) {
  const {
    THREE,
    scene,
    camera,
    hero,
    P,
    groundY,
    WATER_Y = -1.2,
    burst,
    addShake,
    addHitStop,
    getVRM,
  } = ctx;

  if (!THREE || !scene) {
    // Graceful no-op handle if constructed without Three.js scene
    return {
      triggerBlinkSlash() {},
      triggerPhoenixSpin() {},
      triggerFrostLotus() {},
      triggerSwordRain() {},
      triggerAstralCut() {},
      triggerComboSlashFX() {},
      triggerChiWaveFX() {},
      update() {},
      dispose() {},
      getActiveStats() {
        return { visibleMeshes: 0, drawCalls: 0, activeEffects: 0, ribbonActive: false, ribbonVerts: 0, naNCount: 0 };
      },
    };
  }

  let disposed = false;
  const rng = makeRng(0x5a70a1);
  const root = new THREE.Group();
  root.name = 'kaitoSkillsVFX';
  scene.add(root);

  const disposableGeos = [];
  const disposableMats = [];
  const pooledMeshes = [];

  // Pre-allocated scratch math objects (ZERO per-frame GC!)
  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _v3 = new THREE.Vector3();
  const _v4 = new THREE.Vector3();
  const _vUp = new THREE.Vector3(0, 1, 0);
  const _vZ = new THREE.Vector3(0, 0, 1);
  const _vDir = new THREE.Vector3();
  const _q0 = new THREE.Quaternion();
  const _q1 = new THREE.Quaternion();
  const _e0 = new THREE.Euler(0, 0, 0, 'YXZ');
  const _m0 = new THREE.Matrix4();
  const _s0 = new THREE.Vector3();
  const _c0 = new THREE.Color();

  function safeGroundY(x, z, fb = 0) {
    if (typeof groundY === 'function') {
      try {
        const y = groundY(x, z);
        if (Number.isFinite(y)) return Math.max(y, WATER_Y - 0.15);
      } catch (_) {
        // Fallback if groundY throws
      }
    }
    return Number.isFinite(fb) ? fb : 0;
  }

  /** STRICT 7-argument finite numeric burst wrapper — NEVER passes a Vector3! */
  function safeBurst(x, y, z, n, hex, spd, up) {
    if (typeof burst !== 'function') return;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const cnt = Math.max(1, Math.min(36, Math.round(Number.isFinite(n) ? n : 8)));
    const col = Number.isFinite(hex) ? (hex >>> 0) : 0x5ef4ff;
    const s = Number.isFinite(spd) ? clamp(spd, 0.2, 24.0) : 4.5;
    const u = Number.isFinite(up) ? clamp(up, -10.0, 18.0) : 1.5;
    try {
      burst(x, y, z, cnt, col, s, u);
    } catch (_) {
      // Safe guard for custom harnesses
    }
  }

  function registerMesh(m) {
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = 14;
    root.add(m);
    pooledMeshes.push(m);
    return m;
  }

  function initInstanced(inst) {
    _m0.identity();
    for (let i = 0; i < inst.count; i++) inst.setMatrixAt(i, _m0);
    inst.instanceMatrix.needsUpdate = true;
    inst.count = 0;
    return registerMesh(inst);
  }

  /* --------------------------------------------------------------------------
   * 5A. PRE-ALLOCATED GPU MESHES & INSTANCED POOLS (14 TOTAL, 0 DC WHEN IDLE!)
   * -------------------------------------------------------------------------- */

  // 1. Continuous World-Space Luminous BladeRibbon (28 samples = 56 verts, 1 DC)
  const ribbonData = makeBladeRibbonGeo(THREE);
  disposableGeos.push(ribbonData.geo);
  const ribbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uCoreCol: { value: new THREE.Color(0xc8ffff) },
      uMidCol: { value: new THREE.Color(0x5ef4ff) },
      uEdgeCol: { value: new THREE.Color(0x1f68ff) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  disposableMats.push(ribbonMat);
  const bladeRibbonMesh = registerMesh(new THREE.Mesh(ribbonData.geo, ribbonMat));
  bladeRibbonMesh.renderOrder = 16;

  // Pre-allocated ribbon sample ring storage
  const ribBaseX = new Float32Array(RIBBON_SAMPLES);
  const ribBaseY = new Float32Array(RIBBON_SAMPLES);
  const ribBaseZ = new Float32Array(RIBBON_SAMPLES);
  const ribTipX  = new Float32Array(RIBBON_SAMPLES);
  const ribTipY  = new Float32Array(RIBBON_SAMPLES);
  const ribTipZ  = new Float32Array(RIBBON_SAMPLES);
  const ribAge   = new Float32Array(RIBBON_SAMPLES);
  ribAge.fill(RIBBON_LIFETIME + 1);
  let ribbonActive = false;
  let ribbonInitialized = false;
  let ribbonLastKey = '';
  let ribbonSynthAngle = 0;
  let lastNaNCount = 0;

  // 2. Speed Afterimage Anime Silhouettes (InstancedMesh, max 6, 1 DC)
  const afterimageGeo = makeAfterimageSilhouetteGeo(THREE);
  disposableGeos.push(afterimageGeo);
  const ghostParamBuf = new Float32Array(AFTERIMAGE_MAX * 4);
  const ghostColABuf = new Float32Array(AFTERIMAGE_MAX * 3);
  const ghostColBBuf = new Float32Array(AFTERIMAGE_MAX * 3);
  const ghostParamAttr = new THREE.InstancedBufferAttribute(ghostParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const ghostColAAttr = new THREE.InstancedBufferAttribute(ghostColABuf, 3).setUsage(THREE.DynamicDrawUsage);
  const ghostColBAttr = new THREE.InstancedBufferAttribute(ghostColBBuf, 3).setUsage(THREE.DynamicDrawUsage);
  afterimageGeo.setAttribute('aGhostParam', ghostParamAttr);
  afterimageGeo.setAttribute('aGhostColA', ghostColAAttr);
  afterimageGeo.setAttribute('aGhostColB', ghostColBAttr);
  const afterimageMat = new THREE.ShaderMaterial({
    vertexShader: AFTERIMAGE_VERT,
    fragmentShader: AFTERIMAGE_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(afterimageMat);
  const afterimageInst = initInstanced(new THREE.InstancedMesh(afterimageGeo, afterimageMat, AFTERIMAGE_MAX));

  // 3. BlinkSlash Electric Dash Ribbon Beam (1 DC)
  const blinkBeamGeo = makeBlinkBeamGeo(THREE);
  disposableGeos.push(blinkBeamGeo);
  const blinkBeamMat = new THREE.ShaderMaterial({
    vertexShader: BLINK_BEAM_VERT,
    fragmentShader: BLINK_BEAM_FRAG,
    uniforms: { uProg: { value: 0 }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(blinkBeamMat);
  const blinkBeamMesh = registerMesh(new THREE.Mesh(blinkBeamGeo, blinkBeamMat));

  // 4. 3D Jagged Crackling Lightning Bolts (InstancedMesh, max 24, 1 DC)
  const lightningGeo = makeLightningBoltGeo(THREE);
  disposableGeos.push(lightningGeo);
  const boltParamBuf = new Float32Array(LIGHTNING_MAX * 4);
  const boltColABuf = new Float32Array(LIGHTNING_MAX * 3);
  const boltColBBuf = new Float32Array(LIGHTNING_MAX * 3);
  const boltParamAttr = new THREE.InstancedBufferAttribute(boltParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const boltColAAttr = new THREE.InstancedBufferAttribute(boltColABuf, 3).setUsage(THREE.DynamicDrawUsage);
  const boltColBAttr = new THREE.InstancedBufferAttribute(boltColBBuf, 3).setUsage(THREE.DynamicDrawUsage);
  lightningGeo.setAttribute('aBoltParam', boltParamAttr);
  lightningGeo.setAttribute('aBoltColA', boltColAAttr);
  lightningGeo.setAttribute('aBoltColB', boltColBAttr);
  const lightningMat = new THREE.ShaderMaterial({
    vertexShader: LIGHTNING_VERT,
    fragmentShader: LIGHTNING_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  disposableMats.push(lightningMat);
  const lightningInst = initInstanced(new THREE.InstancedMesh(lightningGeo, lightningMat, LIGHTNING_MAX));

  // 5. Razor Spatial Reality-Tear Slash Ribbons (InstancedMesh, max 28, 1 DC)
  const spatialTearGeo = makeSpatialTearGeo(THREE);
  disposableGeos.push(spatialTearGeo);
  const tearParamBuf = new Float32Array(SPATIAL_TEAR_MAX * 4);
  const tearColABuf = new Float32Array(SPATIAL_TEAR_MAX * 3);
  const tearColBBuf = new Float32Array(SPATIAL_TEAR_MAX * 3);
  const tearParamAttr = new THREE.InstancedBufferAttribute(tearParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const tearColAAttr = new THREE.InstancedBufferAttribute(tearColABuf, 3).setUsage(THREE.DynamicDrawUsage);
  const tearColBAttr = new THREE.InstancedBufferAttribute(tearColBBuf, 3).setUsage(THREE.DynamicDrawUsage);
  spatialTearGeo.setAttribute('aTearParam', tearParamAttr);
  spatialTearGeo.setAttribute('aTearColA', tearColAAttr);
  spatialTearGeo.setAttribute('aTearColB', tearColBAttr);
  const spatialTearMat = new THREE.ShaderMaterial({
    vertexShader: SPATIAL_TEAR_VERT,
    fragmentShader: SPATIAL_TEAR_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(spatialTearMat);
  const spatialTearInst = initInstanced(new THREE.InstancedMesh(spatialTearGeo, spatialTearMat, SPATIAL_TEAR_MAX));
  spatialTearInst.renderOrder = 17;

  // 6. Dual Helical Molten Phoenix Flame Ribbons (1 DC)
  const phoenixHelixGeo = makePhoenixHelixGeo(THREE);
  disposableGeos.push(phoenixHelixGeo);
  const phoenixHelixMat = new THREE.ShaderMaterial({
    vertexShader: PHOENIX_HELIX_VERT,
    fragmentShader: PHOENIX_HELIX_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(phoenixHelixMat);
  const phoenixHelixMesh = registerMesh(new THREE.Mesh(phoenixHelixGeo, phoenixHelixMat));

  // 7. Multi-Use Sweeping Anime Crescent Blades/Arcs (InstancedMesh, max 24, 1 DC)
  const crescentGeo = makeCrescentArcGeo(THREE);
  disposableGeos.push(crescentGeo);
  const crescParamBuf = new Float32Array(CRESCENT_MAX * 4);
  const crescCoreBuf = new Float32Array(CRESCENT_MAX * 3);
  const crescMidBuf = new Float32Array(CRESCENT_MAX * 3);
  const crescEdgeBuf = new Float32Array(CRESCENT_MAX * 3);
  const crescParamAttr = new THREE.InstancedBufferAttribute(crescParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const crescCoreAttr = new THREE.InstancedBufferAttribute(crescCoreBuf, 3).setUsage(THREE.DynamicDrawUsage);
  const crescMidAttr = new THREE.InstancedBufferAttribute(crescMidBuf, 3).setUsage(THREE.DynamicDrawUsage);
  const crescEdgeAttr = new THREE.InstancedBufferAttribute(crescEdgeBuf, 3).setUsage(THREE.DynamicDrawUsage);
  crescentGeo.setAttribute('aCrescParam', crescParamAttr);
  crescentGeo.setAttribute('aCoreCol', crescCoreAttr);
  crescentGeo.setAttribute('aMidCol', crescMidAttr);
  crescentGeo.setAttribute('aEdgeCol', crescEdgeAttr);
  const crescentMat = new THREE.ShaderMaterial({
    vertexShader: CRESCENT_VERT,
    fragmentShader: CRESCENT_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(crescentMat);
  const crescentInst = initInstanced(new THREE.InstancedMesh(crescentGeo, crescentMat, CRESCENT_MAX));

  // 8. 100% FLAT Horizontal Ground Mandalas & Shockwave Rings (InstancedMesh, max 12, 1 DC)
  const mandalaGeo = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
  mandalaGeo.rotateX(-PI * 0.5); // Baked flat into world XZ plane; pure Y-yaw spin never tilts!
  disposableGeos.push(mandalaGeo);
  const mandParamBuf = new Float32Array(MANDALA_MAX * 4);
  const mandColABuf = new Float32Array(MANDALA_MAX * 3);
  const mandColBBuf = new Float32Array(MANDALA_MAX * 3);
  const mandParamAttr = new THREE.InstancedBufferAttribute(mandParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const mandColAAttr = new THREE.InstancedBufferAttribute(mandColABuf, 3).setUsage(THREE.DynamicDrawUsage);
  const mandColBAttr = new THREE.InstancedBufferAttribute(mandColBBuf, 3).setUsage(THREE.DynamicDrawUsage);
  mandalaGeo.setAttribute('aMandParam', mandParamAttr);
  mandalaGeo.setAttribute('aMandColA', mandColAAttr);
  mandalaGeo.setAttribute('aMandColB', mandColBAttr);
  const mandalaMat = new THREE.ShaderMaterial({
    vertexShader: MANDALA_VERT,
    fragmentShader: MANDALA_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(mandalaMat);
  const mandalaInst = initInstanced(new THREE.InstancedMesh(mandalaGeo, mandalaMat, MANDALA_MAX));
  mandalaInst.renderOrder = 12;

  // 9. 12 Luminous Aether Phantom Katanas (InstancedMesh, max 16, 1 DC)
  const phantomKatanaGeo = makePhantomKatanaGeo(THREE);
  disposableGeos.push(phantomKatanaGeo);
  const katParamBuf = new Float32Array(PHANTOM_KATANA_MAX * 4);
  const katColABuf = new Float32Array(PHANTOM_KATANA_MAX * 3);
  const katColBBuf = new Float32Array(PHANTOM_KATANA_MAX * 3);
  const katParamAttr = new THREE.InstancedBufferAttribute(katParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const katColAAttr = new THREE.InstancedBufferAttribute(katColABuf, 3).setUsage(THREE.DynamicDrawUsage);
  const katColBAttr = new THREE.InstancedBufferAttribute(katColBBuf, 3).setUsage(THREE.DynamicDrawUsage);
  phantomKatanaGeo.setAttribute('aKatParam', katParamAttr);
  phantomKatanaGeo.setAttribute('aKatColA', katColAAttr);
  phantomKatanaGeo.setAttribute('aKatColB', katColBAttr);
  const phantomKatanaMat = new THREE.ShaderMaterial({
    vertexShader: PHANTOM_KATANA_VERT,
    fragmentShader: PHANTOM_KATANA_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(phantomKatanaMat);
  const phantomKatanaInst = initInstanced(new THREE.InstancedMesh(phantomKatanaGeo, phantomKatanaMat, PHANTOM_KATANA_MAX));
  phantomKatanaInst.renderOrder = 15;

  // 10. Impact Energy Pillars (InstancedMesh, max 14, 1 DC)
  const pillarGeo = new THREE.CylinderGeometry(0.24, 0.58, 1.0, 14, 1, true);
  pillarGeo.translate(0, 0.5, 0);
  disposableGeos.push(pillarGeo);
  const pilParamBuf = new Float32Array(PILLAR_MAX * 4);
  const pilColABuf = new Float32Array(PILLAR_MAX * 3);
  const pilColBBuf = new Float32Array(PILLAR_MAX * 3);
  const pilParamAttr = new THREE.InstancedBufferAttribute(pilParamBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const pilColAAttr = new THREE.InstancedBufferAttribute(pilColABuf, 3).setUsage(THREE.DynamicDrawUsage);
  const pilColBAttr = new THREE.InstancedBufferAttribute(pilColBBuf, 3).setUsage(THREE.DynamicDrawUsage);
  pillarGeo.setAttribute('aPilParam', pilParamAttr);
  pillarGeo.setAttribute('aPilColA', pilColAAttr);
  pillarGeo.setAttribute('aPilColB', pilColBAttr);
  const pillarMat = new THREE.ShaderMaterial({
    vertexShader: PILLAR_VERT,
    fragmentShader: PILLAR_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(pillarMat);
  const pillarInst = initInstanced(new THREE.InstancedMesh(pillarGeo, pillarMat, PILLAR_MAX));

  // 11. AstralCut Midnight-Indigo Dimensional Sphere Dome (r ≈ 7.2m, 1 DC)
  const astralDomeGeo = new THREE.SphereGeometry(1.0, 28, 20);
  disposableGeos.push(astralDomeGeo);
  const astralDomeMat = new THREE.ShaderMaterial({
    vertexShader: ASTRAL_DOME_VERT,
    fragmentShader: ASTRAL_DOME_FRAG,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uShatter: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(astralDomeMat);
  const astralDomeMesh = registerMesh(new THREE.Mesh(astralDomeGeo, astralDomeMat));
  astralDomeMesh.renderOrder = 15;

  // 12. Subtle Prism Starburst Flash & Detonation Flare (1 DC)
  const astralFlashGeo = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
  disposableGeos.push(astralFlashGeo);
  const astralFlashMat = new THREE.ShaderMaterial({
    vertexShader: ASTRAL_FLASH_VERT,
    fragmentShader: ASTRAL_FLASH_FRAG,
    uniforms: {
      uProg: { value: 0 },
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(0xb488ff) },
      uColB: { value: new THREE.Color(0x5ef4ff) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  disposableMats.push(astralFlashMat);
  const astralFlashMesh = registerMesh(new THREE.Mesh(astralFlashGeo, astralFlashMat));
  astralFlashMesh.renderOrder = 18;

  // 13. Crystalline / Ember / Prism Vortex Shards (InstancedMesh, max 140, 1 DC)
  const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
  shardGeo.scale(0.55, 1.9, 0.55);
  disposableGeos.push(shardGeo);
  const shardColBuf = new Float32Array(SHARD_MAX * 4);
  const shardPhaseBuf = new Float32Array(SHARD_MAX);
  const shardColAttr = new THREE.InstancedBufferAttribute(shardColBuf, 4).setUsage(THREE.DynamicDrawUsage);
  const shardPhaseAttr = new THREE.InstancedBufferAttribute(shardPhaseBuf, 1).setUsage(THREE.DynamicDrawUsage);
  shardGeo.setAttribute('aShardCol', shardColAttr);
  shardGeo.setAttribute('aShardPhase', shardPhaseAttr);
  const shardMat = new THREE.ShaderMaterial({
    vertexShader: SHARD_VERT,
    fragmentShader: SHARD_FRAG,
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
  });
  disposableMats.push(shardMat);
  const shardInst = initInstanced(new THREE.InstancedMesh(shardGeo, shardMat, SHARD_MAX));

  // 14. Unarmed 4th Punch Chi-Wave Pressure Cone + Ring (1 DC)
  const chiRingGeo = makeChiRingGeo(THREE);
  disposableGeos.push(chiRingGeo);
  const chiRingMat = new THREE.ShaderMaterial({
    vertexShader: CHI_RING_VERT,
    fragmentShader: CHI_RING_FRAG,
    uniforms: { uProg: { value: 0 }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposableMats.push(chiRingMat);
  const chiRingMesh = registerMesh(new THREE.Mesh(chiRingGeo, chiRingMat));

  // Optional Dynamic Bounce PointLight (0 DC; strictly intensity=0 & visible=false when idle!)
  const fxLight = new THREE.PointLight(0x5ef4ff, 0, 16, 1.8);
  fxLight.visible = false;
  root.add(fxLight);
  const lightState = { active: false, t: 0, dur: 0.4, peak: 0 };

  /* --------------------------------------------------------------------------
   * 5B. PRE-ALLOCATED EFFECT STATE POOLS (ZERO PER-FRAME ALLOCATIONS)
   * -------------------------------------------------------------------------- */

  const ghosts = Array.from({ length: AFTERIMAGE_MAX }, () => ({
    active: false, t: 0, dur: 0.55, delay: 0, seed: 0,
    x: 0, y: 0, z: 0, yaw: 0, scale: 1.0,
    rA: 0.35, gA: 0.95, bA: 1.0, rB: 0.55, gB: 0.32, bB: 1.0,
  }));
  let ghostHead = 0;

  const bolts = Array.from({ length: LIGHTNING_MAX }, () => ({
    active: false, t: 0, dur: 0.25, delay: 0, seed: 0,
    ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0,
    thickness: 1.0, jitter: 0.35, intensity: 1.0,
    rA: 0.3, gA: 0.92, bA: 1.0, rB: 0.55, gB: 0.35, bB: 1.0,
  }));
  let boltHead = 0;

  const tears = Array.from({ length: SPATIAL_TEAR_MAX }, () => ({
    active: false, t: 0, dur: 0.45, delay: 0, mode: 0, seed: 0, intensity: 1.0,
    x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scX: 1.0, scY: 1.0,
    rA: 1.0, gA: 0.28, bA: 0.52, rB: 0.28, gB: 0.94, bB: 1.0,
  }));
  let tearHead = 0;

  const crescents = Array.from({ length: CRESCENT_MAX }, () => ({
    active: false, t: 0, dur: 0.4, delay: 0, dir: 1, seed: 0, intensity: 1.0,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, spinY: 0, sc0: 1.0, sc1: 1.4,
    // FrostLotus orbiting ice-moon mode
    orbitMode: false, orbitCx: 0, orbitCy: 0, orbitCz: 0,
    orbitAng0: 0, orbitSpeed: 0, orbitR0: 1.2, orbitR1: 4.5,
    rCore: 1, gCore: 1, bCore: 1, rMid: 0.4, gMid: 0.9, bMid: 1, rEdge: 0.1, gEdge: 0.4, bEdge: 1,
  }));
  let crescentHead = 0;

  const mandalas = Array.from({ length: MANDALA_MAX }, () => ({
    active: false, t: 0, dur: 0.8, delay: 0, mode: 0, seed: 0, intensity: 1.0,
    x: 0, y: 0, z: 0, yaw: 0, spinRate: 0, sc0: 1.0, sc1: 4.0,
    rA: 0.55, gA: 0.92, bA: 1.0, rB: 0.18, gB: 0.55, bB: 1.0,
  }));
  let mandalaHead = 0;

  const katanas = Array.from({ length: PHANTOM_KATANA_MAX }, () => ({
    active: false, t: 0, seed: 0,
    spawnX: 0, spawnY: 0, spawnZ: 0,
    targetX: 0, targetY: 0, targetZ: 0,
    launchAt: 0.4, flightDur: 0.22, embedDur: 0.45,
    impacted: false, scale: 1.0,
    rA: 1.0, gA: 0.88, bA: 0.46, rB: 0.26, gB: 0.92, bB: 1.0,
  }));

  const pillars = Array.from({ length: PILLAR_MAX }, () => ({
    active: false, t: 0, dur: 0.45, seed: 0, intensity: 1.0,
    x: 0, y: 0, z: 0, rad0: 0.5, rad1: 1.1, height: 4.5,
    rA: 1.0, gA: 0.88, bA: 0.48, rB: 0.25, gB: 0.92, bB: 1.0,
  }));
  let pillarHead = 0;

  // Typed-array SOA pool for 140 shards
  const sState = new Uint8Array(SHARD_MAX);
  const sAge = new Float32Array(SHARD_MAX);
  const sDur = new Float32Array(SHARD_MAX);
  const sX = new Float32Array(SHARD_MAX);
  const sY = new Float32Array(SHARD_MAX);
  const sZ = new Float32Array(SHARD_MAX);
  const sVx = new Float32Array(SHARD_MAX);
  const sVy = new Float32Array(SHARD_MAX);
  const sVz = new Float32Array(SHARD_MAX);
  const sCx = new Float32Array(SHARD_MAX);
  const sCz = new Float32Array(SHARD_MAX);
  const sAng = new Float32Array(SHARD_MAX);
  const sRad = new Float32Array(SHARD_MAX);
  const sSize = new Float32Array(SHARD_MAX);
  const sFloorY = new Float32Array(SHARD_MAX);
  const sPhase = new Float32Array(SHARD_MAX);
  const sR = new Float32Array(SHARD_MAX);
  const sG = new Float32Array(SHARD_MAX);
  const sB = new Float32Array(SHARD_MAX);
  let shardHead = 0;

  // Dedicated orchestrator state for each of the 5 major skills + ChiWave + Flash
  const blinkState = {
    active: false, t: 0, dur: 0.62,
    sx: 0, sy: 0, sz: 0, ex: 0, ey: 0, ez: 0, face: 0, crossBurstFired: false,
  };
  const phoenixState = {
    active: false, t: 0, dur: 0.98,
    ox: 0, oy: 0, oz: 0, face: 0,
    touchdownFired: false, emberAccum: 0, followHero: false,
  };
  const frostState = {
    active: false, t: 0, dur: 1.15,
    ox: 0, oy: 0, oz: 0, face: 0, shatterFired: false,
  };
  const swordRainState = {
    active: false, t: 0, dur: 1.48,
    ox: 0, oy: 0, oz: 0, tx: 0, ty: 0, tz: 0, face: 0,
  };
  const astralState = {
    active: false, t: 0, dur: 1.56,
    ox: 0, oy: 0, oz: 0, face: 0,
    snapFired: false, tearSpawned: 0,
  };
  const chiState = {
    active: false, t: 0, dur: 0.44,
    ox: 0, oy: 0, oz: 0, fx: 0, fz: 1, face: 0,
  };
  const flashState = {
    active: false, t: 0, dur: 0.36,
    ox: 0, oy: 0, oz: 0, sc0: 1.0, sc1: 6.5,
  };

  /* --------------------------------------------------------------------------
   * 5C. INTERNAL POOL SPAWN HELPERS (ZERO ALLOCATIONS)
   * -------------------------------------------------------------------------- */

  function pulseLight(x, y, z, hex, peak, dur) {
    lightState.active = true;
    lightState.t = 0;
    lightState.dur = Math.max(0.15, dur);
    lightState.peak = clamp(peak, 0, 5.0);
    fxLight.color.setHex(hex);
    fxLight.position.set(x, y, z);
    fxLight.intensity = lightState.peak;
    fxLight.visible = true;
  }

  function spawnGhost(x, y, z, yaw, dur, delay, colAHex, colBHex) {
    const g = ghosts[ghostHead];
    ghostHead = (ghostHead + 1) % AFTERIMAGE_MAX;
    g.active = true;
    g.t = -Math.max(0, delay);
    g.dur = Math.max(0.18, dur);
    g.seed = rng() * 16.0;
    g.x = x; g.y = y; g.z = z; g.yaw = yaw;
    g.scale = 1.02;
    _c0.setHex(colAHex); g.rA = _c0.r; g.gA = _c0.g; g.bA = _c0.b;
    _c0.setHex(colBHex); g.rB = _c0.r; g.gB = _c0.g; g.bB = _c0.b;
  }

  function spawnBolt(ax, ay, az, bx, by, bz, dur, delay, thickness, jitter, colAHex, colBHex, intensity = 1.0) {
    const b = bolts[boltHead];
    boltHead = (boltHead + 1) % LIGHTNING_MAX;
    b.active = true;
    b.t = -Math.max(0, delay);
    b.dur = Math.max(0.12, dur);
    b.seed = rng() * 24.0;
    b.ax = ax; b.ay = ay; b.az = az;
    b.bx = bx; b.by = by; b.bz = bz;
    b.thickness = Math.max(0.25, thickness);
    b.jitter = Math.max(0.05, jitter);
    b.intensity = clamp(intensity, 0.3, 1.3);
    _c0.setHex(colAHex); b.rA = _c0.r; b.gA = _c0.g; b.bA = _c0.b;
    _c0.setHex(colBHex); b.rB = _c0.r; b.gB = _c0.g; b.bB = _c0.b;
  }

  function spawnTear(x, y, z, rx, ry, rz, scX, scY, dur, delay, mode, colAHex, colBHex, intensity = 1.0) {
    const tr = tears[tearHead];
    tearHead = (tearHead + 1) % SPATIAL_TEAR_MAX;
    tr.active = true;
    tr.t = -Math.max(0, delay);
    tr.dur = Math.max(0.16, dur);
    tr.mode = mode;
    tr.seed = rng() * 20.0;
    tr.intensity = clamp(intensity, 0.4, 1.3);
    tr.x = x; tr.y = y; tr.z = z;
    tr.rx = rx; tr.ry = ry; tr.rz = rz;
    tr.scX = scX; tr.scY = scY;
    _c0.setHex(colAHex); tr.rA = _c0.r; tr.gA = _c0.g; tr.bA = _c0.b;
    _c0.setHex(colBHex); tr.rB = _c0.r; tr.gB = _c0.g; tr.bB = _c0.b;
  }

  function spawnCrescent(x, y, z, rx, ry, rz, spinY, sc0, sc1, dur, delay, dir, coreHex, midHex, edgeHex, vx = 0, vy = 0, vz = 0, intensity = 1.0) {
    const c = crescents[crescentHead];
    crescentHead = (crescentHead + 1) % CRESCENT_MAX;
    c.active = true;
    c.orbitMode = false;
    c.t = -Math.max(0, delay);
    c.dur = Math.max(0.16, dur);
    c.dir = dir;
    c.seed = rng() * 18.0;
    c.intensity = clamp(intensity, 0.4, 1.35);
    c.x = x; c.y = y; c.z = z;
    c.vx = vx; c.vy = vy; c.vz = vz;
    c.rx = rx; c.ry = ry; c.rz = rz;
    c.spinY = spinY;
    c.sc0 = sc0; c.sc1 = sc1;
    _c0.setHex(coreHex); c.rCore = _c0.r; c.gCore = _c0.g; c.bCore = _c0.b;
    _c0.setHex(midHex);  c.rMid = _c0.r;  c.gMid = _c0.g;  c.bMid = _c0.b;
    _c0.setHex(edgeHex); c.rEdge = _c0.r; c.gEdge = _c0.g; c.bEdge = _c0.b;
    return c;
  }

  function spawnMandala(x, y, z, sc0, sc1, dur, delay, mode, spinRate, colAHex, colBHex, intensity = 1.0) {
    const m = mandalas[mandalaHead];
    mandalaHead = (mandalaHead + 1) % MANDALA_MAX;
    m.active = true;
    m.t = -Math.max(0, delay);
    m.dur = Math.max(0.18, dur);
    m.mode = mode;
    m.seed = rng() * 20.0;
    m.intensity = clamp(intensity, 0.4, 1.3);
    m.x = x; m.y = y; m.z = z;
    m.yaw = rng() * TAU;
    m.spinRate = spinRate;
    m.sc0 = sc0; m.sc1 = sc1;
    _c0.setHex(colAHex); m.rA = _c0.r; m.gA = _c0.g; m.bA = _c0.b;
    _c0.setHex(colBHex); m.rB = _c0.r; m.gB = _c0.g; m.bB = _c0.b;
  }

  function spawnPillar(x, y, z, rad0, rad1, height, dur, colAHex, colBHex, intensity = 1.0) {
    const p = pillars[pillarHead];
    pillarHead = (pillarHead + 1) % PILLAR_MAX;
    p.active = true;
    p.t = 0;
    p.dur = Math.max(0.18, dur);
    p.seed = rng() * 16.0;
    p.intensity = clamp(intensity, 0.4, 1.25);
    p.x = x; p.y = y; p.z = z;
    p.rad0 = rad0; p.rad1 = rad1; p.height = height;
    _c0.setHex(colAHex); p.rA = _c0.r; p.gA = _c0.g; p.bA = _c0.b;
    _c0.setHex(colBHex); p.rB = _c0.r; p.gB = _c0.g; p.bB = _c0.b;
  }

  function spawnShard(mode, x, y, z, vx, vy, vz, dur, size, floorY, hexCol, cx = 0, cz = 0, ang = 0, rad = 1) {
    const k = shardHead;
    shardHead = (shardHead + 1) % SHARD_MAX;
    sState[k] = mode;
    sAge[k] = 0;
    sDur[k] = Math.max(0.18, dur);
    sX[k] = x; sY[k] = y; sZ[k] = z;
    sVx[k] = vx; sVy[k] = vy; sVz[k] = vz;
    sCx[k] = cx; sCz[k] = cz;
    sAng[k] = ang; sRad[k] = rad;
    sSize[k] = size;
    sFloorY[k] = floorY;
    sPhase[k] = rng() * TAU;
    _c0.setHex(hexCol);
    sR[k] = _c0.r; sG[k] = _c0.g; sB[k] = _c0.b;
  }

  function spawnFlash(x, y, z, sc0, sc1, dur, colAHex, colBHex) {
    flashState.active = true;
    flashState.t = 0;
    flashState.dur = Math.max(0.16, dur);
    flashState.ox = x; flashState.oy = y; flashState.oz = z;
    flashState.sc0 = sc0; flashState.sc1 = sc1;
    astralFlashMat.uniforms.uColA.value.setHex(colAHex);
    astralFlashMat.uniforms.uColB.value.setHex(colBHex);
    astralFlashMat.uniforms.uProg.value = 0;
    astralFlashMesh.position.set(x, y, z);
    astralFlashMesh.scale.setScalar(sc0);
    astralFlashMesh.visible = true;
  }

  function readPos(pos, out) {
    const px = pos && Number.isFinite(pos.x) ? pos.x : (P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0);
    const pz = pos && Number.isFinite(pos.z) ? pos.z : (P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0);
    const py = pos && Number.isFinite(pos.y) ? pos.y : (P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : safeGroundY(px, pz, 0));
    out.set(px, py, pz);
    return out;
  }

  /* --------------------------------------------------------------------------
   * 5D. ALL 7 PUBLIC SAKUGA SKILL & COMBO VFX TRIGGERS
   * -------------------------------------------------------------------------- */

  /** 1. ⚡ Flash Step Slash — 4 Speed Afterimages + Electric Beam + Lightning + 3 X-Cross Slashes */
  function triggerBlinkSlash(startPos, face, endPos) {
    if (disposed) return;
    readPos(startPos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const fx = Math.sin(f);
    const fz = Math.cos(f);

    if (endPos && Number.isFinite(endPos.x) && Number.isFinite(endPos.z)) {
      _v1.set(endPos.x, Number.isFinite(endPos.y) ? endPos.y : safeGroundY(endPos.x, endPos.z, _v0.y), endPos.z);
    } else {
      const ex = _v0.x + fx * 9.5;
      const ez = _v0.z + fz * 9.5;
      _v1.set(ex, safeGroundY(ex, ez, _v0.y), ez);
    }

    const dx = _v1.x - _v0.x;
    const dy = _v1.y - _v0.y;
    const dz = _v1.z - _v0.z;
    const dist = Math.max(1.2, Math.hypot(dx, dy, dz));
    const dashYaw = Math.atan2(dx, dz);

    blinkState.active = true;
    blinkState.t = 0;
    blinkState.dur = 0.68;
    blinkState.sx = _v0.x; blinkState.sy = _v0.y; blinkState.sz = _v0.z;
    blinkState.ex = _v1.x; blinkState.ey = _v1.y; blinkState.ez = _v1.z;
    blinkState.face = dashYaw;
    blinkState.crossBurstFired = false;

    // 4 translucent cyan-violet speed-afterimage anime silhouettes spaced cleanly along startPos -> endPos
    for (let i = 0; i < 4; i++) {
      const frac = 0.08 + i * 0.24;
      const gx = lerp(_v0.x, _v1.x, frac);
      const gz = lerp(_v0.z, _v1.z, frac);
      const gy = Math.max(safeGroundY(gx, gz, lerp(_v0.y, _v1.y, frac)), lerp(_v0.y, _v1.y, frac));
      spawnGhost(gx, gy, gz, dashYaw, 0.56 - i * 0.04, i * 0.035, 0x5ef4ff, 0x7b4cff);
    }

    // Blazing electric katana ribbon beam connecting startPos -> endPos at waist height
    blinkBeamMesh.position.set(_v0.x, _v0.y + 1.12, _v0.z);
    _vDir.set(dx / dist, dy / dist, dz / dist);
    _q0.setFromUnitVectors(_vZ, _vDir);
    blinkBeamMesh.quaternion.copy(_q0);
    blinkBeamMesh.scale.set(1.0, 1.0, dist);
    blinkBeamMat.uniforms.uProg.value = 0;
    blinkBeamMesh.visible = true;

    // 6 jagged crackling cyan-violet lightning arcs along corridor
    for (let i = 0; i < 6; i++) {
      const t0 = i * 0.15;
      const t1 = Math.min(1.0, t0 + 0.34);
      const offX = (rng() - 0.5) * 1.1;
      const offY = 0.75 + rng() * 0.95;
      const offZ = (rng() - 0.5) * 1.1;
      spawnBolt(
        lerp(_v0.x, _v1.x, t0) + offX, lerp(_v0.y, _v1.y, t0) + offY, lerp(_v0.z, _v1.z, t0) + offZ,
        lerp(_v0.x, _v1.x, t1) - offX * 0.6, lerp(_v0.y, _v1.y, t1) + 0.65 + rng() * 0.9, lerp(_v0.z, _v1.z, t1) - offZ * 0.6,
        0.34, i * 0.025, 0.85, 0.36, 0x5ef4ff, 0x8f5cff, 1.05
      );
    }

    // 3 glowing crimson-cyan X-cross dimensional slashes detonating along the line!
    for (let i = 0; i < 3; i++) {
      const frac = 0.28 + i * 0.30;
      const cx = lerp(_v0.x, _v1.x, frac);
      const cz = lerp(_v0.z, _v1.z, frac);
      const cy = Math.max(safeGroundY(cx, cz, lerp(_v0.y, _v1.y, frac)), lerp(_v0.y, _v1.y, frac)) + 1.18;
      const dly = 0.16 + i * 0.085;
      spawnTear(cx, cy, cz, 0.18, dashYaw + 0.25,  0.74, 0.86, 1.15, 0.44, dly, 0, 0xff3b78, 0x5ef4ff, 1.18);
      spawnTear(cx, cy, cz, -0.18, dashYaw - 0.25, -0.74, 0.86, 1.15, 0.44, dly + 0.02, 0, 0x5ef4ff, 0xff3b78, 1.18);
    }

    // Departure & arrival flat ground shockwave rings
    spawnMandala(_v0.x, safeGroundY(_v0.x, _v0.z, _v0.y) + 0.06, _v0.z, 0.6, 2.8, 0.36, 0.0, 2, 1.8, 0x5ef4ff, 0x7b4cff, 0.95);
    spawnMandala(_v1.x, safeGroundY(_v1.x, _v1.z, _v1.y) + 0.06, _v1.z, 0.8, 4.2, 0.46, 0.24, 2, -2.4, 0xff4c88, 0x5ef4ff, 1.08);

    // Directional electric needles along the dash line
    for (let i = 0; i < 20; i++) {
      const frac = rng();
      const sx = lerp(_v0.x, _v1.x, frac) + (rng() - 0.5) * 0.9;
      const sz = lerp(_v0.z, _v1.z, frac) + (rng() - 0.5) * 0.9;
      const sy = lerp(_v0.y, _v1.y, frac) + 0.5 + rng() * 1.4;
      spawnShard(
        SHARD_BURST, sx, sy, sz,
        (dx / dist) * (5 + rng() * 6) + (rng() - 0.5) * 3,
        1.5 + rng() * 3.5,
        (dz / dist) * (5 + rng() * 6) + (rng() - 0.5) * 3,
        0.38 + rng() * 0.22, 0.45 + rng() * 0.35, safeGroundY(sx, sz, _v0.y) + 0.08,
        i % 3 === 0 ? 0xff4d88 : 0x5ef4ff
      );
    }

    pulseLight(_v1.x, _v1.y + 1.5, _v1.z, 0x5ef4ff, 3.6, 0.52);
    safeBurst(_v0.x, _v0.y + 1.0, _v0.z, 12, 0x5ef4ff, 6.2, 2.2);
    safeBurst(_v1.x, _v1.y + 1.1, _v1.z, 16, 0xff5a94, 7.2, 2.6);
  }

  /** 2. 🔥 Phoenix Flame Dance — Dual 4.2m Helical Flame Vortex + Phoenix Wing Arcs + Ember Shards + Magma Lotus */
  function triggerPhoenixSpin(pos, face) {
    if (disposed) return;
    readPos(pos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const gY = safeGroundY(_v0.x, _v0.z, _v0.y);

    phoenixState.active = true;
    phoenixState.t = 0;
    phoenixState.dur = 1.05;
    phoenixState.ox = _v0.x;
    phoenixState.oy = gY;
    phoenixState.oz = _v0.z;
    phoenixState.face = f;
    phoenixState.touchdownFired = false;
    phoenixState.emberAccum = 0;
    phoenixState.followHero = !!(P && P.pos && Number.isFinite(P.pos.x) && Math.hypot(_v0.x - P.pos.x, _v0.z - P.pos.z) < 3.5);

    phoenixHelixMesh.position.set(_v0.x, gY + 0.08, _v0.z);
    phoenixHelixMesh.rotation.set(0, f, 0);
    phoenixHelixMat.uniforms.uProg.value = 0;
    phoenixHelixMesh.visible = true;

    // 4 sweeping phoenix-wing fire arcs spiraling upward
    for (let i = 0; i < 4; i++) {
      const tilt = i % 2 === 0 ? 0.34 : -0.34;
      spawnCrescent(
        _v0.x, gY + 1.05 + i * 0.58, _v0.z,
        tilt, f + i * (PI * 0.5), (i % 2 ? 0.24 : -0.24),
        i % 2 === 0 ? 9.5 : -9.5,
        1.15 + i * 0.16, 2.15 + i * 0.22,
        0.52, 0.06 + i * 0.13, i % 2 === 0 ? 1 : -1,
        0xfff0a6, 0xff6e3a, 0xd81f18,
        0, 1.35, 0, 1.15
      );
    }

    // Launch ember vortex shards (36 initial helical embers!)
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * TAU * 2.0;
      const rad = 0.85 + rng() * 1.45;
      const sy = gY + 0.15 + rng() * 1.4;
      spawnShard(
        SHARD_VORTEX,
        _v0.x + Math.cos(ang) * rad, sy, _v0.z + Math.sin(ang) * rad,
        0, 3.8 + rng() * 4.2, 0,
        0.62 + rng() * 0.36, 0.45 + rng() * 0.42, gY + 0.08,
        i % 3 === 0 ? 0xffdf68 : (i % 3 === 1 ? 0xff6e3a : 0xff2f1a),
        _v0.x, _v0.z, ang, rad
      );
    }

    // Initial launch ground shockwave ring
    spawnMandala(_v0.x, gY + 0.055, _v0.z, 0.9, 3.4, 0.42, 0.0, 2, 2.2, 0xff8a3d, 0xd42218, 1.0);
    pulseLight(_v0.x, gY + 2.2, _v0.z, 0xff6e3a, 4.0, 0.88);
    safeBurst(_v0.x, gY + 1.2, _v0.z, 16, 0xff6e3a, 6.0, 3.8);
  }

  /** 3. ❄️ Frost Moon Waltz — Flat 6-Petal Snowflake Mandala + 8 Orbiting Ice-Moon Blades -> Shatter at t=0.62s! */
  function triggerFrostLotus(pos, face) {
    if (disposed) return;
    readPos(pos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const gY = safeGroundY(_v0.x, _v0.z, _v0.y);

    frostState.active = true;
    frostState.t = 0;
    frostState.dur = 1.18;
    frostState.ox = _v0.x;
    frostState.oy = gY;
    frostState.oz = _v0.z;
    frostState.face = f;
    frostState.shatterFired = false;

    // 100% FLAT rotating 6-petal crystalline snowflake mandala on grass!
    spawnMandala(_v0.x, gY + 0.055, _v0.z, 1.2, 5.4, 1.12, 0.0, 0, 1.35, 0x9ef0ff, 0x2a7cff, 1.12);

    // 8 orbiting glowing ice-moon crescent blades spiraling outward, shattering at t = 0.62s!
    for (let i = 0; i < 8; i++) {
      const ang0 = f + (i / 8) * TAU;
      const c = spawnCrescent(
        _v0.x, gY + 0.95 + (i % 2) * 0.42, _v0.z,
        (i % 2 ? 0.16 : -0.16), ang0, 0.08,
        0, 0.58, 0.88,
        0.66, 0.0, 2.0, // dir = 2.0 -> persistent ice-moon crescent blade mode!
        0xe8ffff, 0x8ce8ff, 0x2674ff,
        0, 0, 0, 1.15
      );
      c.orbitMode = true;
      c.orbitCx = _v0.x;
      c.orbitCy = gY + 0.95 + (i % 2) * 0.42;
      c.orbitCz = _v0.z;
      c.orbitAng0 = ang0;
      c.orbitSpeed = 6.4;
      c.orbitR0 = 1.15;
      c.orbitR1 = 4.65;
    }

    // Subtle rising frost sparkle motes
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const r = 1.0 + rng() * 2.2;
      spawnShard(
        SHARD_FLOAT,
        _v0.x + Math.cos(a) * r, gY + 0.25 + rng() * 0.6, _v0.z + Math.sin(a) * r,
        (rng() - 0.5) * 0.8, 1.4 + rng() * 1.6, (rng() - 0.5) * 0.8,
        0.65 + rng() * 0.35, 0.34 + rng() * 0.26, gY + 0.06,
        i % 2 === 0 ? 0xbef6ff : 0x52b8ff
      );
    }

    pulseLight(_v0.x, gY + 1.5, _v0.z, 0x8ce8ff, 3.2, 0.95);
    safeBurst(_v0.x, gY + 1.0, _v0.z, 12, 0x8ce8ff, 4.8, 2.0);
  }

  /** 4. ⚔️ Myriad Sword Rain — 12 Luminous Aether Phantom Katanas in Celestial Halo -> Staggered Volley Impacts! */
  function triggerSwordRain(pos, face, targetPos) {
    if (disposed) return;
    readPos(pos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const fx = Math.sin(f);
    const fz = Math.cos(f);
    const rx = -fz; // Right-side unit vector
    const rz = fx;

    if (targetPos && Number.isFinite(targetPos.x) && Number.isFinite(targetPos.z)) {
      _v1.set(targetPos.x, Number.isFinite(targetPos.y) ? targetPos.y : safeGroundY(targetPos.x, targetPos.z, _v0.y), targetPos.z);
    } else {
      const tx = _v0.x + fx * 7.5;
      const tz = _v0.z + fz * 7.5;
      _v1.set(tx, safeGroundY(tx, tz, _v0.y), tz);
    }

    swordRainState.active = true;
    swordRainState.t = 0;
    swordRainState.dur = 1.55;
    swordRainState.ox = _v0.x; swordRainState.oy = _v0.y; swordRainState.oz = _v0.z;
    swordRainState.tx = _v1.x; swordRainState.ty = _v1.y; swordRainState.tz = _v1.z;
    swordRainState.face = f;

    // Target zone celestial gold-cyan ground seal (100% flat!)
    const targetGnd = safeGroundY(_v1.x, _v1.z, _v1.y);
    spawnMandala(_v1.x, targetGnd + 0.055, _v1.z, 1.4, 5.2, 1.32, 0.04, 3, 1.25, 0xffe078, 0x4eeeff, 1.08);

    // 12 luminous Aether phantom katanas arranged in a majestic celestial halo arc behind/above Kaito
    const count = 12;
    for (let i = 0; i < count; i++) {
      const k = katanas[i];
      const frac = i / (count - 1); // 0..1 across fan arc
      const fanAng = lerp(-1.26, 1.26, frac); // ~145° royal fan halo
      const haloR = 2.35 + (i % 2) * 0.42;
      const side = Math.sin(fanAng) * haloR;
      const up = 2.55 + Math.cos(fanAng) * 1.65 + (i % 2) * 0.25;
      const back = -1.15 - (i % 2) * 0.35;

      const spX = _v0.x + fx * back + rx * side;
      const spY = _v0.y + up;
      const spZ = _v0.z + fz * back + rz * side;

      // Spread impact pattern cleanly across target zone (inner + outer celestial ring)
      const ringIdx = i < 4 ? 0 : 1;
      const impAng = ringIdx === 0 ? (i / 4) * TAU + f : ((i - 4) / 8) * TAU + f + 0.35;
      const impRad = ringIdx === 0 ? (0.65 + rng() * 0.55) : (1.85 + rng() * 1.15);
      const tx = _v1.x + Math.cos(impAng) * impRad;
      const tz = _v1.z + Math.sin(impAng) * impRad;
      const ty = safeGroundY(tx, tz, targetGnd);

      k.active = true;
      k.t = 0;
      k.seed = rng() * 20.0;
      k.spawnX = spX; k.spawnY = spY; k.spawnZ = spZ;
      k.targetX = tx; k.targetY = ty; k.targetZ = tz;
      // Materialize 0..0.38s, fire in staggered sonic volleys 0.38..0.82s, dive 0.16s -> land by 0.54..0.98s!
      k.launchAt = 0.38 + (i % 4) * 0.11 + Math.floor(i / 4) * 0.05;
      k.flightDur = 0.17;
      k.embedDur = 0.46;
      k.impacted = false;
      k.scale = 1.05 + (i % 3) * 0.10;
      _c0.setHex(i % 2 === 0 ? 0xffe078 : 0x76f6ff); k.rA = _c0.r; k.gA = _c0.g; k.bA = _c0.b;
      _c0.setHex(i % 2 === 0 ? 0x4eeeff : 0xffcc4c); k.rB = _c0.r; k.gB = _c0.g; k.bB = _c0.b;
    }

    pulseLight(_v0.x, _v0.y + 3.0, _v0.z, 0xffe078, 3.6, 0.90);
    safeBurst(_v0.x, _v0.y + 2.4, _v0.z, 14, 0xffe078, 5.2, 2.5);
  }

  /** 5. 🌌 Astral Dimension Cleave — Expanding 7.2m Dimensional Sphere Dome + 18 Crisscrossing Reality Tears + Prism Detonation! */
  function triggerAstralCut(pos, face) {
    if (disposed) return;
    readPos(pos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const gY = safeGroundY(_v0.x, _v0.z, _v0.y);

    astralState.active = true;
    astralState.t = 0;
    astralState.dur = 1.56;
    astralState.ox = _v0.x;
    astralState.oy = gY;
    astralState.oz = _v0.z;
    astralState.face = f;
    astralState.snapFired = false;
    astralState.tearSpawned = 0;

    // Expanding midnight-indigo & starlight dimensional sphere dome (r ≈ 7.2m)
    astralDomeMesh.position.set(_v0.x, gY + 1.25, _v0.z);
    astralDomeMesh.scale.setScalar(0.5);
    astralDomeMat.uniforms.uProg.value = 0;
    astralDomeMat.uniforms.uShatter.value = 0;
    astralDomeMesh.visible = true;

    // Domain floor celestial sigil (100% flat!)
    spawnMandala(_v0.x, gY + 0.055, _v0.z, 1.5, 7.0, 1.38, 0.0, 3, -0.85, 0xb488ff, 0x5ef4ff, 1.05);

    // Pre-schedule 18 crisscrossing razor-sharp spatial reality-tear slash ribbons across the dome (0.20..1.04s)!
    for (let i = 0; i < 18; i++) {
      const frac = i / 17;
      const dly = 0.20 + frac * 0.80;
      const phi = (i * 2.39996) % TAU; // Golden-angle spherical distribution
      const rad = 1.6 + (i % 5) * 0.92;
      const cy = gY + 1.15 + ((i * 7) % 5) * 0.72;
      const cx = _v0.x + Math.cos(phi) * rad;
      const cz = _v0.z + Math.sin(phi) * rad;
      const rx = (rng() - 0.5) * 1.45;
      const ry = phi + (rng() - 0.5) * 1.2;
      const rz = (rng() - 0.5) * 1.65;
      const colA = i % 3 === 0 ? 0x62f2ff : (i % 3 === 1 ? 0xb488ff : 0xff5ce6);
      const colB = i % 2 === 0 ? 0x5234ff : 0x3ec8ff;
      // Hold visible right through the blade snap at t = 1.05s!
      const life = Math.max(0.32, 1.16 - dly);
      spawnTear(cx, cy, cz, rx, ry, rz, 1.15 + rng() * 0.55, 1.05 + rng() * 0.45, life, dly, 1, colA, colB, 1.18);
    }

    pulseLight(_v0.x, gY + 2.2, _v0.z, 0xb488ff, 3.8, 1.25);
    safeBurst(_v0.x, gY + 1.4, _v0.z, 14, 0xb488ff, 5.4, 2.2);
  }

  /** 6A. Katana 5-Hit Combo Finisher FX (Hit 3 Rising Uppercut & Hit 4 Overhead Blazing Finisher Slam!) */
  function triggerComboSlashFX(comboIdx, pos, face, isCounter = false) {
    if (disposed) return;
    readPos(pos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const fx = Math.sin(f);
    const fz = Math.cos(f);
    const gY = safeGroundY(_v0.x, _v0.z, _v0.y);
    const idx = ((comboIdx | 0) % 5 + 5) % 5;

    if (idx === 4) {
      // Hit 4: Blazing Overhead Finisher Slam!
      const impX = _v0.x + fx * 2.2;
      const impZ = _v0.z + fz * 2.2;
      const impY = safeGroundY(impX, impZ, gY);

      // Vertical blazing overhead cleave crescent
      spawnCrescent(
        _v0.x + fx * 0.65, _v0.y + 1.38, _v0.z + fz * 0.65,
        0.16, f, PI * 0.5 - 0.14,
        0, 1.35, 2.05, 0.38, 0.0, 1,
        0xfff6c2, 0xff9a38, 0xd82a38,
        fx * 2.4, -0.4, fz * 2.4, isCounter ? 1.3 : 1.18
      );
      // Secondary horizontal shock crescent
      spawnCrescent(
        impX, impY + 0.55, impZ,
        0.08, f, 0.0,
        2.5, 1.05, 1.95, 0.34, 0.04, -1,
        0xc8ffff, 0xffb84c, 0xff4238,
        0, 0.3, 0, 1.05
      );
      // Flat ground slam shockwave + vertical blazing pillar
      spawnMandala(impX, impY + 0.055, impZ, 0.7, 4.4, 0.44, 0.02, 2, 2.4, 0xffb84c, 0xff3b3b, 1.15);
      spawnPillar(impX, impY, impZ, 0.55, 1.35, 5.2, 0.40, 0xffe484, 0xff5a2c, 1.1);
      // 3 crackling gold-crimson finisher arcs
      for (let i = 0; i < 3; i++) {
        const a = f + (i - 1) * 0.95;
        spawnBolt(
          impX, impY + 0.25, impZ,
          impX + Math.sin(a) * 2.4, impY + 1.4 + rng() * 1.4, impZ + Math.cos(a) * 2.4,
          0.26, 0.02, 0.75, 0.30, 0xffe078, 0xff4e2c, 1.05
        );
      }
      for (let i = 0; i < 16; i++) {
        const a = rng() * TAU;
        const spd = 3.5 + rng() * 5.0;
        spawnShard(
          SHARD_BURST, impX, impY + 0.35, impZ,
          Math.cos(a) * spd, 3.0 + rng() * 4.5, Math.sin(a) * spd,
          0.42 + rng() * 0.2, 0.44 + rng() * 0.32, impY + 0.06,
          i % 2 === 0 ? 0xffe078 : 0xff5a2c
        );
      }
      pulseLight(impX, impY + 1.4, impZ, 0xff9a38, 3.4, 0.38);
      safeBurst(impX, impY + 0.85, impZ, 18, 0xff9a38, 6.8, 3.2);
      if (typeof addShake === 'function') addShake(isCounter ? 0.55 : 0.38);
      return;
    }

    if (idx === 3) {
      // Hit 3: Acrobatic Rising Uppercut Cut!
      const sx = _v0.x + fx * 1.05;
      const sy = _v0.y + 1.15;
      const sz = _v0.z + fz * 1.05;
      spawnCrescent(
        sx, sy, sz,
        -0.46, f + 0.14, 1.18,
        0, 1.05, 1.65, 0.34, 0.0, 1,
        0xe8ffff, 0x62f4ff, 0x2a76ff,
        fx * 2.2, 2.2, fz * 2.2, isCounter ? 1.25 : 1.12
      );
      spawnCrescent(
        sx, sy + 0.30, sz,
        -0.38, f - 0.12, 1.30,
        0, 0.85, 1.45, 0.32, 0.04, -1,
        0xfff2b2, 0x5ef4ff, 0x6a54ff,
        fx * 2.6, 2.6, fz * 2.6, 0.96
      );
      for (let i = 0; i < 10; i++) {
        spawnShard(
          SHARD_BURST, sx + (rng() - 0.5) * 0.8, sy + rng() * 0.5, sz + (rng() - 0.5) * 0.8,
          fx * (2.5 + rng() * 3.5) + (rng() - 0.5) * 2.0, 3.8 + rng() * 4.2, fz * (2.5 + rng() * 3.5) + (rng() - 0.5) * 2.0,
          0.36 + rng() * 0.18, 0.38 + rng() * 0.25, gY + 0.06,
          i % 2 === 0 ? 0x62f4ff : 0xffe484
        );
      }
      pulseLight(sx, sy + 0.4, sz, 0x62f4ff, 2.4, 0.28);
      safeBurst(sx, sy + 0.2, sz, 12, 0x62f4ff, 5.2, 3.0);
      return;
    }

    // Fallback crisp crescent for hits 0..2 if explicitly invoked
    const dir = idx % 2 === 1 ? -1 : 1;
    spawnCrescent(
      _v0.x + fx * 0.85, _v0.y + 1.12, _v0.z + fz * 0.85,
      idx === 1 ? -0.22 : 0.18, f, idx === 0 ? 0.24 : -0.24,
      0, 0.95, 1.45, 0.28, 0.0, dir,
      0xe6ffff, 0x5ef4ff, 0x2668ff,
      fx * 1.4, 0, fz * 1.4, isCounter ? 1.2 : 1.0
    );
    safeBurst(_v0.x + fx * 1.1, _v0.y + 1.1, _v0.z + fz * 1.1, 8, 0x5ef4ff, 4.4, 1.4);
  }

  /** 6B. Unarmed 4th Punch Finisher Golden-Cyan Chi-Wave Pulse + Shockwave! */
  function triggerChiWaveFX(pos, face) {
    if (disposed) return;
    readPos(pos, _v0);
    const f = safeNum(face, P && Number.isFinite(P.face) ? P.face : 0);
    const fx = Math.sin(f);
    const fz = Math.cos(f);
    const gY = safeGroundY(_v0.x, _v0.z, _v0.y);

    const sx = _v0.x + fx * 1.05;
    const sy = _v0.y + 1.18;
    const sz = _v0.z + fz * 1.05;

    chiState.active = true;
    chiState.t = 0;
    chiState.dur = 0.42;
    chiState.ox = sx; chiState.oy = sy; chiState.oz = sz;
    chiState.fx = fx; chiState.fz = fz;
    chiState.face = f;

    chiRingMesh.position.set(sx, sy, sz);
    _e0.set(0, f, 0, 'YXZ');
    chiRingMesh.quaternion.setFromEuler(_e0);
    chiRingMesh.scale.setScalar(0.45);
    chiRingMat.uniforms.uProg.value = 0;
    chiRingMesh.visible = true;

    // Forward flying golden-cyan chi-wave palm crescent
    spawnCrescent(
      sx, sy, sz,
      0.0, f, 0.16,
      0, 0.72, 1.65, 0.36, 0.0, 1,
      0xfff8cc, 0xffd966, 0x36e4ff,
      fx * 7.8, 0.15, fz * 7.8, 1.16
    );
    // Flat ground impact shockwave under punch shock cone
    spawnMandala(_v0.x + fx * 1.5, gY + 0.055, _v0.z + fz * 1.5, 0.65, 3.6, 0.38, 0.0, 2, 2.2, 0xffe078, 0x4eeeff, 1.05);

    // 3 golden-cyan chi arcs snapping forward from fist
    for (let i = 0; i < 3; i++) {
      const a = f + (i - 1) * 0.42;
      spawnBolt(
        sx, sy, sz,
        sx + Math.sin(a) * 2.8, sy + (rng() - 0.5) * 1.0, sz + Math.cos(a) * 2.8,
        0.24, 0.0, 0.65, 0.25, 0xffe078, 0x4eeeff, 1.0
      );
    }

    // Directional golden-cyan chi needles shooting forward
    for (let i = 0; i < 14; i++) {
      const spread = (rng() - 0.5) * 0.75;
      const a = f + spread;
      const spd = 6.5 + rng() * 5.5;
      spawnShard(
        SHARD_BURST, sx, sy + (rng() - 0.5) * 0.4, sz,
        Math.sin(a) * spd, 0.6 + rng() * 2.4, Math.cos(a) * spd,
        0.34 + rng() * 0.18, 0.36 + rng() * 0.26, gY + 0.06,
        i % 2 === 0 ? 0xffe078 : 0x5ef4ff
      );
    }

    spawnFlash(sx, sy, sz, 0.6, 2.6, 0.24, 0xffe078, 0x5ef4ff);
    pulseLight(sx + fx * 0.8, sy, sz + fz * 0.8, 0xffe078, 3.0, 0.34);
    safeBurst(sx, sy, sz, 16, 0xffe078, 6.4, 1.8);
  }

  /* --------------------------------------------------------------------------
   * 5E. CONTINUOUS WORLD-SPACE LUMINOUS BLADE RIBBON UPDATER
   * -------------------------------------------------------------------------- */

  function selectRibbonColors() {
    let key = 'default';
    let core = 0xe8ffff;
    let mid = 0x5ef4ff;
    let edge = 0x2068ff;

    if (P && P.exSkill && P.exSkillT > 0) {
      key = P.exSkill;
      if (key === 'blinkSlash')       { core = 0xe8ffff; mid = 0x5ef4ff; edge = 0x7b4cff; }
      else if (key === 'phoenixSpin') { core = 0xfff2b0; mid = 0xff6e3a; edge = 0xc81a14; }
      else if (key === 'frostLotus')  { core = 0xf0ffff; mid = 0x8ce8ff; edge = 0x246eff; }
      else if (key === 'swordRain')   { core = 0xfff8cc; mid = 0xffe078; edge = 0x36dcff; }
      else if (key === 'astralCut')   { core = 0xf4e8ff; mid = 0xb488ff; edge = 0x4eeeff; }
    } else if (P && P.skyUlt > 0) {
      key = 'skyUlt'; core = 0xfff8d4; mid = 0xffe078; edge = 0x2cd8ff;
    } else if (P && P.ult > 0) {
      key = 'ult'; core = 0xeaffff; mid = 0x4eeeff; edge = 0xffc84a;
    } else if (P && P.wave > 0) {
      key = 'wave'; core = 0xe8ffff; mid = 0x44d4ff; edge = 0xffd25a;
    } else if (P && P.spin > 0) {
      key = 'spin'; core = 0xffe8f6; mid = 0xff5c9e; edge = 0x4eeeff;
    } else if (P && P.atk > 0 && !P.unarmedAtk) {
      const cIdx = P.combo | 0;
      if (cIdx === 4) {
        key = 'combo4'; core = 0xfff4c4; mid = 0xff8e36; edge = 0xd62432;
      } else if (cIdx === 3) {
        key = 'combo3'; core = 0xeaffff; mid = 0x62f4ff; edge = 0xffd262;
      } else {
        key = 'combo'; core = 0xe6ffff; mid = 0x5ef4ff; edge = 0x2472ff;
      }
    }

    if (key !== ribbonLastKey) {
      ribbonLastKey = key;
      ribbonMat.uniforms.uCoreCol.value.setHex(core);
      ribbonMat.uniforms.uMidCol.value.setHex(mid);
      ribbonMat.uniforms.uEdgeCol.value.setHex(edge);
    }
  }

  /** Sample Kaito's live katana base & tip world coords (hero.base/tip -> hero.sword -> VRM swordMount -> headless fallback). */
  function sampleBladeEndpoints(dt, outBase, outTip) {
    const px = P && P.pos && Number.isFinite(P.pos.x) ? P.pos.x : 0;
    const py = P && P.pos && Number.isFinite(P.pos.y) ? P.pos.y : 0;
    const pz = P && P.pos && Number.isFinite(P.pos.z) ? P.pos.z : 0;
    const face = P && Number.isFinite(P.face) ? P.face : 0;

    // 1. Live hero.base & hero.tip child joints on hero.sword (exact Kaito katana!)
    if (
      hero &&
      hero.base &&
      hero.tip &&
      typeof hero.base.getWorldPosition === 'function' &&
      typeof hero.tip.getWorldPosition === 'function'
    ) {
      if (hero.sword && typeof hero.sword.updateWorldMatrix === 'function') {
        hero.sword.updateWorldMatrix(true, true);
      } else if (hero.root && typeof hero.root.updateMatrixWorld === 'function') {
        hero.root.updateMatrixWorld(false);
      }
      hero.base.getWorldPosition(outBase);
      hero.tip.getWorldPosition(outTip);
      if (
        Number.isFinite(outBase.x) && Number.isFinite(outBase.y) && Number.isFinite(outBase.z) &&
        Number.isFinite(outTip.x) && Number.isFinite(outTip.y) && Number.isFinite(outTip.z)
      ) {
        const len = outBase.distanceTo(outTip);
        const distHero = Math.hypot(outBase.x - px, outBase.y - py, outBase.z - pz);
        if (len > 0.14 && len < 4.5 && distHero < 6.0) {
          // Extend luminous tip aura slightly past steel point for Demon-Slayer sakuga sweep!
          _vDir.subVectors(outTip, outBase).divideScalar(len);
          outTip.addScaledVector(_vDir, 0.16);
          return true;
        }
      }
    }

    // 2. Fallback: hero.sword or VRM swordMount localToWorld
    const vrmObj = typeof getVRM === 'function' ? getVRM() : null;
    const mount = (hero && hero.sword && typeof hero.sword.localToWorld === 'function')
      ? hero.sword
      : (vrmObj && vrmObj.swordMount && typeof vrmObj.swordMount.localToWorld === 'function' ? vrmObj.swordMount : null);
    if (mount) {
      if (typeof mount.updateWorldMatrix === 'function') mount.updateWorldMatrix(true, false);
      outBase.set(0, 0.13, 0.01);
      outTip.set(0, 1.18, 0.045);
      mount.localToWorld(outBase);
      mount.localToWorld(outTip);
      if (
        Number.isFinite(outBase.x) && Number.isFinite(outTip.x) &&
        outBase.distanceTo(outTip) > 0.14 &&
        Math.hypot(outBase.x - px, outBase.y - py, outBase.z - pz) < 6.0
      ) {
        return true;
      }
    }

    // 3. Safe synthetic sweeping blade arc along P.pos + P.face (headless Node & unattached rig fallback)
    ribbonSynthAngle += dt * 14.5;
    const sweepAng = face + Math.sin(ribbonSynthAngle) * 1.25;
    const fx = Math.sin(sweepAng);
    const fz = Math.cos(sweepAng);
    const rx = -Math.cos(face);
    const rz = Math.sin(face);
    const liftY = (P && P.exSkill === 'phoenixSpin') ? 1.45 : ((P && P.exSkill === 'swordRain') ? 0.85 : 0);
    outBase.set(px + rx * 0.34 + fx * 0.32, py + 1.12 + liftY, pz + rz * 0.34 + fz * 0.32);
    outTip.set(px + rx * 0.34 + fx * 1.42, py + 1.38 + liftY + Math.cos(ribbonSynthAngle) * 0.36, pz + rz * 0.34 + fz * 1.42);
    return true;
  }

  function updateBladeRibbon(dt, t) {
    const emitting = !!(
      P && !P.dead && (
        (P.atk > 0 && !P.unarmedAtk) ||
        P.spin > 0 ||
        P.wave > 0 ||
        P.ult > 0 ||
        P.skyUlt > 0 ||
        (P.exSkill && P.exSkillT > 0)
      )
    );

    if (emitting) {
      selectRibbonColors();
      sampleBladeEndpoints(dt, _v0, _v1);

      // Guard against huge world teleport smears (> 6.5m in one frame)
      const prevDist = ribbonInitialized
        ? Math.hypot(_v1.x - ribTipX[0], _v1.y - ribTipY[0], _v1.z - ribTipZ[0])
        : 0;

      if (!ribbonInitialized || prevDist > 6.5) {
        ribbonInitialized = true;
        for (let i = 0; i < RIBBON_SAMPLES; i++) {
          ribBaseX[i] = _v0.x; ribBaseY[i] = _v0.y; ribBaseZ[i] = _v0.z;
          ribTipX[i]  = _v1.x; ribTipY[i]  = _v1.y; ribTipZ[i]  = _v1.z;
          ribAge[i] = i === 0 ? 0 : RIBBON_LIFETIME + 1;
        }
      } else {
        for (let i = RIBBON_SAMPLES - 1; i > 0; i--) {
          ribBaseX[i] = ribBaseX[i - 1];
          ribBaseY[i] = ribBaseY[i - 1];
          ribBaseZ[i] = ribBaseZ[i - 1];
          ribTipX[i]  = ribTipX[i - 1];
          ribTipY[i]  = ribTipY[i - 1];
          ribTipZ[i]  = ribTipZ[i - 1];
          ribAge[i]   = ribAge[i - 1] + dt;
        }
        ribBaseX[0] = _v0.x; ribBaseY[0] = _v0.y; ribBaseZ[0] = _v0.z;
        ribTipX[0]  = _v1.x; ribTipY[0]  = _v1.y; ribTipZ[0]  = _v1.z;
        ribAge[0]   = 0;
      }
      ribbonActive = true;
    } else if (ribbonActive) {
      let anyAlive = false;
      for (let i = 0; i < RIBBON_SAMPLES; i++) {
        ribAge[i] += dt * 1.35;
        if (ribAge[i] < RIBBON_LIFETIME) anyAlive = true;
      }
      if (!anyAlive) {
        ribbonActive = false;
        ribbonInitialized = false;
        bladeRibbonMesh.visible = false;
        ribbonMat.uniforms.uOpacity.value = 0;
        return;
      }
    } else {
      bladeRibbonMesh.visible = false;
      return;
    }

    // Write 56 vertices directly into pre-allocated Float32Arrays (ZERO GC!)
    const pos = ribbonData.positions;
    const ages = ribbonData.ages;
    for (let i = 0; i < RIBBON_SAMPLES; i++) {
      const v0 = i * 2;
      const v1 = v0 + 1;
      const bx = Number.isFinite(ribBaseX[i]) ? ribBaseX[i] : 0;
      const by = Number.isFinite(ribBaseY[i]) ? ribBaseY[i] : 0;
      const bz = Number.isFinite(ribBaseZ[i]) ? ribBaseZ[i] : 0;
      const tx = Number.isFinite(ribTipX[i]) ? ribTipX[i] : 0;
      const ty = Number.isFinite(ribTipY[i]) ? ribTipY[i] : 0;
      const tz = Number.isFinite(ribTipZ[i]) ? ribTipZ[i] : 0;
      const nAge = clamp(ribAge[i] / RIBBON_LIFETIME, 0, 1);

      pos[v0 * 3]     = bx; pos[v0 * 3 + 1] = by; pos[v0 * 3 + 2] = bz;
      pos[v1 * 3]     = tx; pos[v1 * 3 + 1] = ty; pos[v1 * 3 + 2] = tz;
      ages[v0] = nAge;
      ages[v1] = nAge;
    }

    ribbonData.posAttr.needsUpdate = true;
    ribbonData.ageAttr.needsUpdate = true;
    ribbonMat.uniforms.uTime.value = t;
    ribbonMat.uniforms.uOpacity.value = emitting ? 1.0 : clamp(1.0 - ribAge[0] / RIBBON_LIFETIME, 0, 1);
    bladeRibbonMesh.visible = true;
  }

  /* --------------------------------------------------------------------------
   * 5F. PER-FRAME ZERO-GC UPDATE LOOP
   * -------------------------------------------------------------------------- */

  function update(rawDt, rawT) {
    if (disposed) return;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0.0005, 0.05) : 0.016;
    const t = Number.isFinite(rawT) ? rawT : 0;

    // 1. Live World-Space BladeRibbon
    updateBladeRibbon(dt, t);

    // 2. BlinkSlash Corridor Beam & Delayed Cross-Cut Detonation Sparks
    if (blinkState.active) {
      blinkState.t += dt;
      const bu = blinkState.t / blinkState.dur;
      if (!blinkState.crossBurstFired && blinkState.t >= 0.34) {
        blinkState.crossBurstFired = true;
        const mx = lerp(blinkState.sx, blinkState.ex, 0.56);
        const mz = lerp(blinkState.sz, blinkState.ez, 0.56);
        const my = safeGroundY(mx, mz, blinkState.ey) + 1.15;
        safeBurst(mx, my, mz, 14, 0xff4c88, 6.6, 2.2);
        spawnFlash(mx, my, mz, 0.7, 3.2, 0.24, 0xff4c88, 0x5ef4ff);
      }
      if (bu >= 1.0) {
        blinkState.active = false;
        blinkBeamMesh.visible = false;
      } else {
        blinkBeamMat.uniforms.uProg.value = clamp(bu, 0, 1);
        blinkBeamMat.uniforms.uTime.value = t;
        blinkBeamMesh.visible = true;
      }
    }

    // 3. PhoenixSpin Dual 4.2m Helical Flame Vortex + Touchdown Magma-Lotus Ring
    if (phoenixState.active) {
      phoenixState.t += dt;
      const pu = phoenixState.t / phoenixState.dur;
      if (phoenixState.followHero && P && P.pos && Number.isFinite(P.pos.x)) {
        phoenixState.ox = lerp(phoenixState.ox, P.pos.x, clamp(dt * 12, 0, 1));
        phoenixState.oz = lerp(phoenixState.oz, P.pos.z, clamp(dt * 12, 0, 1));
        phoenixState.oy = safeGroundY(phoenixState.ox, phoenixState.oz, phoenixState.oy);
      }
      // Emit continuous rising vortex embers during ascent
      if (phoenixState.t < 0.68) {
        phoenixState.emberAccum += dt;
        while (phoenixState.emberAccum >= 0.035) {
          phoenixState.emberAccum -= 0.035;
          const ang = rng() * TAU;
          const rad = 0.8 + rng() * 1.4;
          spawnShard(
            SHARD_VORTEX,
            phoenixState.ox + Math.cos(ang) * rad, phoenixState.oy + 0.2 + rng() * 1.2, phoenixState.oz + Math.sin(ang) * rad,
            0, 4.2 + rng() * 3.6, 0,
            0.55 + rng() * 0.25, 0.40 + rng() * 0.35, phoenixState.oy + 0.08,
            rng() < 0.4 ? 0xffe068 : 0xff5a22,
            phoenixState.ox, phoenixState.oz, ang, rad
          );
        }
      }
      // Touchdown magma-lotus bloom at t = 0.72s!
      if (!phoenixState.touchdownFired && phoenixState.t >= 0.72) {
        phoenixState.touchdownFired = true;
        const gx = phoenixState.ox;
        const gz = phoenixState.oz;
        const gy = safeGroundY(gx, gz, phoenixState.oy);
        spawnMandala(gx, gy + 0.055, gz, 1.0, 5.4, 0.68, 0.0, 1, 0.95, 0xffe068, 0xff4a1c, 1.18);
        spawnMandala(gx, gy + 0.065, gz, 1.2, 6.2, 0.44, 0.0, 2, -2.0, 0xff9a38, 0xd81f18, 1.05);
        spawnPillar(gx, gy, gz, 0.85, 1.85, 5.0, 0.38, 0xffe484, 0xff5a24, 1.0);
        pulseLight(gx, gy + 1.5, gz, 0xff6e3a, 4.4, 0.42);
        safeBurst(gx, gy + 0.8, gz, 20, 0xff6e3a, 7.6, 3.8);
      }
      if (pu >= 1.0) {
        phoenixState.active = false;
        phoenixHelixMesh.visible = false;
      } else {
        phoenixHelixMesh.position.set(phoenixState.ox, phoenixState.oy + 0.08, phoenixState.oz);
        phoenixHelixMesh.rotation.y = phoenixState.face + phoenixState.t * 6.8;
        phoenixHelixMat.uniforms.uProg.value = clamp(pu, 0, 1);
        phoenixHelixMat.uniforms.uTime.value = t;
        phoenixHelixMesh.visible = true;
      }
    }

    // 4. FrostLotus Shatter Detonation at t = 0.62s!
    if (frostState.active) {
      frostState.t += dt;
      if (!frostState.shatterFired && frostState.t >= 0.62) {
        frostState.shatterFired = true;
        const ox = frostState.ox;
        const oy = frostState.oy;
        const oz = frostState.oz;
        // Double expanding frost shockwave rings (strictly flat!)
        spawnMandala(ox, oy + 0.065, oz, 1.2, 6.8, 0.52, 0.0, 2, 1.8, 0xc8f8ff, 0x3a9cff, 1.16);
        spawnMandala(ox, oy + 0.070, oz, 0.8, 4.8, 0.44, 0.06, 2, -2.2, 0xe8ffff, 0x62d4ff, 1.02);
        // 56 glittering ice-crystal burst shards exploding from the 8 shattered ice-moon blades!
        for (let i = 0; i < 56; i++) {
          const bladeIdx = i % 8;
          const a = frostState.face + (bladeIdx / 8) * TAU + 0.62 * 6.4;
          const r = 4.4;
          const sx = ox + Math.cos(a) * r + (rng() - 0.5) * 0.5;
          const sz = oz + Math.sin(a) * r + (rng() - 0.5) * 0.5;
          const sy = oy + 0.95 + (bladeIdx % 2) * 0.42 + (rng() - 0.5) * 0.3;
          const outAng = a + (rng() - 0.5) * 1.1;
          const spd = 4.0 + rng() * 6.5;
          spawnShard(
            SHARD_BURST, sx, sy, sz,
            Math.cos(outAng) * spd, 2.2 + rng() * 4.8, Math.sin(outAng) * spd,
            0.48 + rng() * 0.28, 0.42 + rng() * 0.36, oy + 0.08,
            i % 3 === 0 ? 0xe8ffff : (i % 3 === 1 ? 0x8ce8ff : 0x3c9aff)
          );
        }
        spawnFlash(ox, oy + 1.35, oz, 0.8, 4.4, 0.28, 0xc8f8ff, 0x4ca6ff);
        pulseLight(ox, oy + 1.6, oz, 0x8ce8ff, 4.0, 0.44);
        safeBurst(ox, oy + 1.1, oz, 22, 0x8ce8ff, 7.2, 3.2);
      }
      if (frostState.t >= frostState.dur) {
        frostState.active = false;
      }
    }

    // 5. SwordRain 12 Luminous Aether Phantom Katanas (Materialize -> Aim -> Staggered Sonic Volley -> Impact Pillars!)
    let activeKatanas = 0;
    if (swordRainState.active) {
      swordRainState.t += dt;
      if (swordRainState.t >= swordRainState.dur) {
        swordRainState.active = false;
      }
    }
    for (let i = 0; i < PHANTOM_KATANA_MAX; i++) {
      const k = katanas[i];
      if (!k.active) continue;
      k.t += dt;
      const endT = k.launchAt + k.flightDur + k.embedDur;
      if (k.t >= endT) {
        k.active = false;
        continue;
      }

      const aimDx = k.targetX - k.spawnX;
      const aimDy = k.targetY - k.spawnY;
      const aimDz = k.targetZ - k.spawnZ;
      const aimLen = Math.max(0.1, Math.hypot(aimDx, aimDy, aimDz));
      _vDir.set(aimDx / aimLen, aimDy / aimLen, aimDz / aimLen);

      let px, py, pz, dissolve = 0, trailBoost = 0, prog = 1;
      if (k.t < k.launchAt) {
        // Phase A (0..launchAt): Materialize & levitate in celestial halo, gently pulsing & tracking target!
        const uMat = clamp(k.t / Math.max(0.08, k.launchAt), 0, 1);
        prog = uMat;
        const bob = Math.sin(t * 7.0 + k.seed) * 0.08;
        const pullBack = smoothstep(0.70, 1.0, uMat) * 0.42;
        px = k.spawnX - _vDir.x * pullBack;
        py = k.spawnY + bob - _vDir.y * pullBack;
        pz = k.spawnZ - _vDir.z * pullBack;
        trailBoost = smoothstep(0.65, 1.0, uMat) * 0.35;
      } else if (k.t < k.launchAt + k.flightDur) {
        // Phase B: Supersonic dive into targetPos!
        const uFly = clamp((k.t - k.launchAt) / k.flightDur, 0, 1);
        const ease = uFly * uFly;
        px = lerp(k.spawnX, k.targetX, ease);
        py = lerp(k.spawnY, k.targetY + 0.45, ease);
        pz = lerp(k.spawnZ, k.targetZ, ease);
        trailBoost = 1.0;
      } else {
        // Phase C: Embedded in ground -> starlight dissolve + impact pillar/shockwave on landing frame!
        if (!k.impacted) {
          k.impacted = true;
          spawnPillar(k.targetX, k.targetY, k.targetZ, 0.32, 0.92, 3.8 + rng() * 1.4, 0.38, 0xffe078, 0x4eeeff, 1.0);
          spawnMandala(k.targetX, k.targetY + 0.055, k.targetZ, 0.4, 2.3, 0.36, 0.0, 2, 2.2, 0xffe078, 0x4eeeff, 0.95);
          for (let s = 0; s < 3; s++) {
            const sa = rng() * TAU;
            spawnShard(
              SHARD_BURST, k.targetX, k.targetY + 0.25, k.targetZ,
              Math.cos(sa) * (2.5 + rng() * 3.5), 2.8 + rng() * 3.6, Math.sin(sa) * (2.5 + rng() * 3.5),
              0.38 + rng() * 0.2, 0.34 + rng() * 0.22, k.targetY + 0.06,
              s % 2 === 0 ? 0xffe078 : 0x5ef4ff
            );
          }
          safeBurst(k.targetX, k.targetY + 0.3, k.targetZ, 6, 0xffe078, 5.2, 2.6);
        }
        const uEmb = clamp((k.t - k.launchAt - k.flightDur) / k.embedDur, 0, 1);
        px = k.targetX;
        py = k.targetY + 0.36;
        pz = k.targetZ;
        dissolve = smoothstep(0.32, 1.0, uEmb);
        trailBoost = 1.0 - smoothstep(0.0, 0.22, uEmb);
      }

      _v0.set(px, py, pz);
      _q0.setFromUnitVectors(_vUp, _vDir);
      const sc = k.scale * lerp(0.55, 1.0, smoothstep(0.0, 0.16, prog));
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      phantomKatanaInst.setMatrixAt(activeKatanas, _m0);

      const p4 = activeKatanas * 4;
      katParamBuf[p4]     = prog;
      katParamBuf[p4 + 1] = k.seed;
      katParamBuf[p4 + 2] = dissolve;
      katParamBuf[p4 + 3] = trailBoost;

      const p3 = activeKatanas * 3;
      katColABuf[p3] = k.rA; katColABuf[p3 + 1] = k.gA; katColABuf[p3 + 2] = k.bA;
      katColBBuf[p3] = k.rB; katColBBuf[p3 + 1] = k.gB; katColBBuf[p3 + 2] = k.bB;
      activeKatanas++;
    }
    if (activeKatanas > 0) {
      phantomKatanaMat.uniforms.uTime.value = t;
      phantomKatanaInst.count = activeKatanas;
      phantomKatanaInst.instanceMatrix.needsUpdate = true;
      katParamAttr.needsUpdate = true;
      katColAAttr.needsUpdate = true;
      katColBAttr.needsUpdate = true;
      phantomKatanaInst.visible = true;
    } else {
      phantomKatanaInst.count = 0;
      phantomKatanaInst.visible = false;
    }

    // 6. AstralCut Dimensional Dome + Final Blade-Snap Prism Detonation at t = 1.05s!
    if (astralState.active) {
      astralState.t += dt;
      const au = astralState.t / astralState.dur;
      if (!astralState.snapFired && astralState.t >= 1.05) {
        astralState.snapFired = true;
        const ox = astralState.ox;
        const oy = astralState.oy;
        const oz = astralState.oz;
        // Brief subtle prism starburst flash + dual flat shockwaves + 44 shattered glass prism shards!
        spawnFlash(ox, oy + 1.55, oz, 1.2, 6.8, 0.34, 0xc89cff, 0x5ef4ff);
        spawnMandala(ox, oy + 0.065, oz, 1.5, 8.6, 0.50, 0.0, 2, 1.9, 0xc89cff, 0x5ef4ff, 1.22);
        spawnMandala(ox, oy + 0.072, oz, 1.0, 6.2, 0.42, 0.05, 2, -2.5, 0xff6ef0, 0x62d8ff, 1.05);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + rng() * 0.4;
          spawnBolt(
            ox, oy + 1.4, oz,
            ox + Math.cos(a) * 6.4, oy + 0.6 + rng() * 4.2, oz + Math.sin(a) * 6.4,
            0.30, 0.0, 0.9, 0.42, 0xc89cff, 0x5ef4ff, 1.1
          );
        }
        for (let i = 0; i < 44; i++) {
          const phi = rng() * TAU;
          const elev = (rng() - 0.15) * 1.1;
          const r = 2.0 + rng() * 4.8;
          const sx = ox + Math.cos(phi) * Math.cos(elev) * r;
          const sy = oy + 1.2 + Math.abs(Math.sin(elev)) * 4.4;
          const sz = oz + Math.sin(phi) * Math.cos(elev) * r;
          const spd = 5.0 + rng() * 7.5;
          spawnShard(
            SHARD_BURST, sx, sy, sz,
            Math.cos(phi) * spd, 2.2 + rng() * 5.0, Math.sin(phi) * spd,
            0.48 + rng() * 0.28, 0.48 + rng() * 0.40, oy + 0.08,
            i % 3 === 0 ? 0xb488ff : (i % 3 === 1 ? 0x5ef4ff : 0xff6ce8)
          );
        }
        pulseLight(ox, oy + 2.2, oz, 0xb488ff, 4.6, 0.46);
        safeBurst(ox, oy + 1.5, oz, 24, 0xb488ff, 8.2, 3.6);
        if (typeof addHitStop === 'function') addHitStop(55);
      }

      if (au >= 1.0) {
        astralState.active = false;
        astralDomeMesh.visible = false;
      } else {
        const expand = smoothstep(0.0, 0.16, au);
        const radius = lerp(1.6, 7.2, Math.pow(expand, 0.68)) + (astralState.snapFired ? smoothstep(0.68, 1.0, au) * 1.4 : 0);
        astralDomeMesh.scale.setScalar(radius);
        astralDomeMesh.rotation.y = astralState.face + astralState.t * 0.35;
        astralDomeMat.uniforms.uTime.value = t;
        astralDomeMat.uniforms.uProg.value = clamp(au, 0, 1);
        astralDomeMat.uniforms.uShatter.value = astralState.snapFired ? smoothstep(0.67, 0.98, au) : 0;
        astralDomeMesh.visible = true;
      }
    }

    // 7. ChiWave Expanding Forward Pressure Ring
    if (chiState.active) {
      chiState.t += dt;
      const cu = chiState.t / chiState.dur;
      if (cu >= 1.0) {
        chiState.active = false;
        chiRingMesh.visible = false;
      } else {
        const ease = 1 - Math.pow(1 - cu, 2.6);
        const dist = ease * 3.8;
        chiRingMesh.position.set(
          chiState.ox + chiState.fx * dist,
          chiState.oy + cu * 0.18,
          chiState.oz + chiState.fz * dist
        );
        const sc = lerp(0.55, 2.15, ease);
        chiRingMesh.scale.set(sc, sc, lerp(0.85, 1.45, ease));
        chiRingMat.uniforms.uProg.value = clamp(cu, 0, 1);
        chiRingMat.uniforms.uTime.value = t;
        chiRingMesh.visible = true;
      }
    }

    // 8. Camera-Facing Subtle Prism Flash Starburst
    if (flashState.active) {
      flashState.t += dt;
      const fu = flashState.t / flashState.dur;
      if (fu >= 1.0) {
        flashState.active = false;
        astralFlashMesh.visible = false;
      } else {
        const sc = lerp(flashState.sc0, flashState.sc1, smoothstep(0, 1, fu));
        astralFlashMesh.position.set(flashState.ox, flashState.oy, flashState.oz);
        if (camera && camera.quaternion && Number.isFinite(camera.quaternion.x)) {
          astralFlashMesh.quaternion.copy(camera.quaternion);
        }
        astralFlashMesh.scale.setScalar(sc);
        astralFlashMat.uniforms.uProg.value = clamp(fu, 0, 1);
        astralFlashMat.uniforms.uTime.value = t;
        astralFlashMesh.visible = true;
      }
    }

    // 9. Update Instanced Pool: Speed Afterimages
    let activeGhosts = 0;
    for (let i = 0; i < AFTERIMAGE_MAX; i++) {
      const g = ghosts[i];
      if (!g.active) continue;
      g.t += dt;
      if (g.t < 0) continue;
      const gu = g.t / g.dur;
      if (gu >= 1.0) {
        g.active = false;
        continue;
      }
      _v0.set(g.x, g.y, g.z);
      _e0.set(0, g.yaw, 0, 'YXZ');
      _q0.setFromEuler(_e0);
      const sc = g.scale * lerp(1.0, 1.08, gu);
      _s0.set(sc, sc, sc);
      _m0.compose(_v0, _q0, _s0);
      afterimageInst.setMatrixAt(activeGhosts, _m0);

      const p4 = activeGhosts * 4;
      ghostParamBuf[p4]     = gu;
      ghostParamBuf[p4 + 1] = g.seed;
      ghostParamBuf[p4 + 2] = 1.0;
      ghostParamBuf[p4 + 3] = 0.92;
      const p3 = activeGhosts * 3;
      ghostColABuf[p3] = g.rA; ghostColABuf[p3 + 1] = g.gA; ghostColABuf[p3 + 2] = g.bA;
      ghostColBBuf[p3] = g.rB; ghostColBBuf[p3 + 1] = g.gB; ghostColBBuf[p3 + 2] = g.bB;
      activeGhosts++;
    }
    if (activeGhosts > 0) {
      afterimageMat.uniforms.uTime.value = t;
      afterimageInst.count = activeGhosts;
      afterimageInst.instanceMatrix.needsUpdate = true;
      ghostParamAttr.needsUpdate = true;
      ghostColAAttr.needsUpdate = true;
      ghostColBAttr.needsUpdate = true;
      afterimageInst.visible = true;
    } else {
      afterimageInst.count = 0;
      afterimageInst.visible = false;
    }

    // 10. Update Instanced Pool: 3D Crackling Lightning Bolts
    let activeBolts = 0;
    for (let i = 0; i < LIGHTNING_MAX; i++) {
      const b = bolts[i];
      if (!b.active) continue;
      b.t += dt;
      if (b.t < 0) continue;
      const bu = b.t / b.dur;
      if (bu >= 1.0) {
        b.active = false;
        continue;
      }
      const dx = b.bx - b.ax;
      const dy = b.by - b.ay;
      const dz = b.bz - b.az;
      const len = Math.max(0.08, Math.hypot(dx, dy, dz));
      _v0.set(b.ax, b.ay, b.az);
      _vDir.set(dx / len, dy / len, dz / len);
      _q0.setFromUnitVectors(_vUp, _vDir);
      _s0.set(b.thickness, len, b.thickness);
      _m0.compose(_v0, _q0, _s0);
      lightningInst.setMatrixAt(activeBolts, _m0);

      const p4 = activeBolts * 4;
      boltParamBuf[p4]     = bu;
      boltParamBuf[p4 + 1] = b.seed;
      boltParamBuf[p4 + 2] = b.jitter;
      boltParamBuf[p4 + 3] = b.intensity;
      const p3 = activeBolts * 3;
      boltColABuf[p3] = b.rA; boltColABuf[p3 + 1] = b.gA; boltColABuf[p3 + 2] = b.bA;
      boltColBBuf[p3] = b.rB; boltColBBuf[p3 + 1] = b.gB; boltColBBuf[p3 + 2] = b.bB;
      activeBolts++;
    }
    if (activeBolts > 0) {
      lightningMat.uniforms.uTime.value = t;
      lightningInst.count = activeBolts;
      lightningInst.instanceMatrix.needsUpdate = true;
      boltParamAttr.needsUpdate = true;
      boltColAAttr.needsUpdate = true;
      boltColBAttr.needsUpdate = true;
      lightningInst.visible = true;
    } else {
      lightningInst.count = 0;
      lightningInst.visible = false;
    }

    // 11. Update Instanced Pool: Razor Spatial Reality-Tear Slashes
    let activeTears = 0;
    for (let i = 0; i < SPATIAL_TEAR_MAX; i++) {
      const tr = tears[i];
      if (!tr.active) continue;
      tr.t += dt;
      if (tr.t < 0) continue;
      const tu = tr.t / tr.dur;
      if (tu >= 1.0) {
        tr.active = false;
        continue;
      }
      _v0.set(tr.x, tr.y, tr.z);
      _e0.set(tr.rx, tr.ry, tr.rz, 'YXZ');
      _q0.setFromEuler(_e0);
      const pop = lerp(0.75, 1.12, smoothstep(0.0, 0.22, tu));
      _s0.set(tr.scX * pop, tr.scY * lerp(1.25, 0.72, tu), tr.scY);
      _m0.compose(_v0, _q0, _s0);
      spatialTearInst.setMatrixAt(activeTears, _m0);

      const p4 = activeTears * 4;
      tearParamBuf[p4]     = tu;
      tearParamBuf[p4 + 1] = tr.mode;
      tearParamBuf[p4 + 2] = tr.seed;
      tearParamBuf[p4 + 3] = tr.intensity;
      const p3 = activeTears * 3;
      tearColABuf[p3] = tr.rA; tearColABuf[p3 + 1] = tr.gA; tearColABuf[p3 + 2] = tr.bA;
      tearColBBuf[p3] = tr.rB; tearColBBuf[p3 + 1] = tr.gB; tearColBBuf[p3 + 2] = tr.bB;
      activeTears++;
    }
    if (activeTears > 0) {
      spatialTearMat.uniforms.uTime.value = t;
      spatialTearInst.count = activeTears;
      spatialTearInst.instanceMatrix.needsUpdate = true;
      tearParamAttr.needsUpdate = true;
      tearColAAttr.needsUpdate = true;
      tearColBAttr.needsUpdate = true;
      spatialTearInst.visible = true;
    } else {
      spatialTearInst.count = 0;
      spatialTearInst.visible = false;
    }

    // 12. Update Instanced Pool: Sweeping Crescents & Orbiting Ice-Moon Blades
    let activeCrescents = 0;
    for (let i = 0; i < CRESCENT_MAX; i++) {
      const c = crescents[i];
      if (!c.active) continue;
      c.t += dt;
      if (c.t < 0) continue;
      const cu = c.t / c.dur;
      if (cu >= 1.0) {
        c.active = false;
        continue;
      }

      if (c.orbitMode) {
        const ang = c.orbitAng0 + c.t * c.orbitSpeed;
        const rad = lerp(c.orbitR0, c.orbitR1, smoothstep(0.0, 0.92, cu));
        const px = c.orbitCx + Math.cos(ang) * rad;
        const pz = c.orbitCz + Math.sin(ang) * rad;
        const py = c.orbitCy + Math.sin(cu * PI) * 0.45;
        _v0.set(px, py, pz);
        _e0.set(c.rx, -ang + PI * 0.5, c.rz, 'YXZ');
        _q0.setFromEuler(_e0);
        const sc = lerp(c.sc0, c.sc1, smoothstep(0.0, 0.3, cu));
        _s0.set(sc, sc, sc);
      } else {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.ry += c.spinY * dt;
        _v0.set(c.x, c.y, c.z);
        _e0.set(c.rx, c.ry, c.rz, 'YXZ');
        _q0.setFromEuler(_e0);
        const sc = lerp(c.sc0, c.sc1, smoothstep(0.0, 0.75, cu));
        _s0.set(sc, sc, sc);
      }

      _m0.compose(_v0, _q0, _s0);
      crescentInst.setMatrixAt(activeCrescents, _m0);

      const p4 = activeCrescents * 4;
      crescParamBuf[p4]     = cu;
      crescParamBuf[p4 + 1] = c.dir;
      crescParamBuf[p4 + 2] = c.seed;
      crescParamBuf[p4 + 3] = c.intensity;
      const p3 = activeCrescents * 3;
      crescCoreBuf[p3] = c.rCore; crescCoreBuf[p3 + 1] = c.gCore; crescCoreBuf[p3 + 2] = c.bCore;
      crescMidBuf[p3]  = c.rMid;  crescMidBuf[p3 + 1]  = c.gMid;  crescMidBuf[p3 + 2]  = c.bMid;
      crescEdgeBuf[p3] = c.rEdge; crescEdgeBuf[p3 + 1] = c.gEdge; crescEdgeBuf[p3 + 2] = c.bEdge;
      activeCrescents++;
    }
    if (activeCrescents > 0) {
      crescentMat.uniforms.uTime.value = t;
      crescentInst.count = activeCrescents;
      crescentInst.instanceMatrix.needsUpdate = true;
      crescParamAttr.needsUpdate = true;
      crescCoreAttr.needsUpdate = true;
      crescMidAttr.needsUpdate = true;
      crescEdgeAttr.needsUpdate = true;
      crescentInst.visible = true;
    } else {
      crescentInst.count = 0;
      crescentInst.visible = false;
    }

    // 13. Update Instanced Pool: 100% FLAT Horizontal Ground Mandalas & Shockwave Rings!
    let activeMandalas = 0;
    for (let i = 0; i < MANDALA_MAX; i++) {
      const m = mandalas[i];
      if (!m.active) continue;
      m.t += dt;
      if (m.t < 0) continue;
      const mu = m.t / m.dur;
      if (mu >= 1.0) {
        m.active = false;
        continue;
      }
      m.yaw += m.spinRate * dt;
      _v0.set(m.x, m.y, m.z);
      // PURE world-Y yaw rotation on baked-flat XZ plane -> GUARANTEED 100% flat on grass!
      _e0.set(0, m.yaw, 0, 'YXZ');
      _q0.setFromEuler(_e0);
      const ease = m.mode === 2 ? (1 - Math.pow(1 - mu, 2.4)) : smoothstep(0.0, 0.24, mu);
      const sc = Math.max(0.1, lerp(m.sc0, m.sc1, ease));
      _s0.set(sc, 1.0, sc);
      _m0.compose(_v0, _q0, _s0);
      mandalaInst.setMatrixAt(activeMandalas, _m0);

      const p4 = activeMandalas * 4;
      mandParamBuf[p4]     = mu;
      mandParamBuf[p4 + 1] = m.mode;
      mandParamBuf[p4 + 2] = m.seed;
      mandParamBuf[p4 + 3] = m.intensity;
      const p3 = activeMandalas * 3;
      mandColABuf[p3] = m.rA; mandColABuf[p3 + 1] = m.gA; mandColABuf[p3 + 2] = m.bA;
      mandColBBuf[p3] = m.rB; mandColBBuf[p3 + 1] = m.gB; mandColBBuf[p3 + 2] = m.bB;
      activeMandalas++;
    }
    if (activeMandalas > 0) {
      mandalaMat.uniforms.uTime.value = t;
      mandalaInst.count = activeMandalas;
      mandalaInst.instanceMatrix.needsUpdate = true;
      mandParamAttr.needsUpdate = true;
      mandColAAttr.needsUpdate = true;
      mandColBAttr.needsUpdate = true;
      mandalaInst.visible = true;
    } else {
      mandalaInst.count = 0;
      mandalaInst.visible = false;
    }

    // 14. Update Instanced Pool: Impact Energy Pillars
    let activePillars = 0;
    for (let i = 0; i < PILLAR_MAX; i++) {
      const p = pillars[i];
      if (!p.active) continue;
      p.t += dt;
      const pu = p.t / p.dur;
      if (pu >= 1.0) {
        p.active = false;
        continue;
      }
      const rad = lerp(p.rad0, p.rad1, smoothstep(0.0, 0.35, pu));
      const h = p.height * lerp(0.35, 1.0, smoothstep(0.0, 0.16, pu));
      _v0.set(p.x, p.y, p.z);
      _e0.set(0, p.seed + p.t * 3.0, 0, 'YXZ');
      _q0.setFromEuler(_e0);
      _s0.set(rad, h, rad);
      _m0.compose(_v0, _q0, _s0);
      pillarInst.setMatrixAt(activePillars, _m0);

      const p4 = activePillars * 4;
      pilParamBuf[p4]     = pu;
      pilParamBuf[p4 + 1] = p.seed;
      pilParamBuf[p4 + 2] = h;
      pilParamBuf[p4 + 3] = p.intensity;
      const p3 = activePillars * 3;
      pilColABuf[p3] = p.rA; pilColABuf[p3 + 1] = p.gA; pilColABuf[p3 + 2] = p.bA;
      pilColBBuf[p3] = p.rB; pilColBBuf[p3 + 1] = p.gB; pilColBBuf[p3 + 2] = p.bB;
      activePillars++;
    }
    if (activePillars > 0) {
      pillarMat.uniforms.uTime.value = t;
      pillarInst.count = activePillars;
      pillarInst.instanceMatrix.needsUpdate = true;
      pilParamAttr.needsUpdate = true;
      pilColAAttr.needsUpdate = true;
      pilColBAttr.needsUpdate = true;
      pillarInst.visible = true;
    } else {
      pillarInst.count = 0;
      pillarInst.visible = false;
    }

    // 15. Update Instanced Pool: 140 Vortex / Crystal / Prism Shards
    let activeShards = 0;
    const burstDrag = Math.exp(-1.9 * dt);
    const floatDrag = Math.exp(-2.6 * dt);
    for (let i = 0; i < SHARD_MAX; i++) {
      const st = sState[i];
      if (st === SHARD_IDLE) continue;
      sAge[i] += dt;
      const su = sAge[i] / sDur[i];
      if (su >= 1.0) {
        sState[i] = SHARD_IDLE;
        continue;
      }

      if (st === SHARD_VORTEX) {
        sAng[i] += dt * 7.8;
        sRad[i] += dt * 0.95;
        sY[i] += sVy[i] * dt;
        const prevX = sX[i];
        const prevZ = sZ[i];
        sX[i] = sCx[i] + Math.cos(sAng[i]) * sRad[i];
        sZ[i] = sCz[i] + Math.sin(sAng[i]) * sRad[i];
        sVx[i] = (sX[i] - prevX) / dt;
        sVz[i] = (sZ[i] - prevZ) / dt;
      } else if (st === SHARD_BURST) {
        sVx[i] *= burstDrag;
        sVz[i] *= burstDrag;
        sVy[i] = sVy[i] * burstDrag - 14.5 * dt;
        sX[i] += sVx[i] * dt;
        sY[i] += sVy[i] * dt;
        sZ[i] += sVz[i] * dt;
        if (sY[i] < sFloorY[i]) {
          sY[i] = sFloorY[i];
          sVy[i] = Math.abs(sVy[i]) * 0.34;
          sVx[i] *= 0.62;
          sVz[i] *= 0.62;
        }
      } else {
        sVx[i] *= floatDrag;
        sVz[i] *= floatDrag;
        sX[i] += sVx[i] * dt;
        sY[i] += sVy[i] * dt;
        sZ[i] += sVz[i] * dt;
      }

      const spd = Math.hypot(sVx[i], sVy[i], sVz[i]);
      if (spd > 0.15) {
        _vDir.set(sVx[i] / spd, sVy[i] / spd, sVz[i] / spd);
        _q0.setFromUnitVectors(_vUp, _vDir);
      } else {
        _q0.identity();
      }
      const env = smoothstep(0.0, 0.08, su) * (1.0 - smoothstep(0.55, 1.0, su));
      const sz = Math.max(0.04, sSize[i] * (0.35 + 0.75 * env));
      const stretch = clamp(1.0 + spd * 0.10, 1.0, 2.8);

      _v0.set(sX[i], sY[i], sZ[i]);
      _s0.set(sz, sz * stretch, sz);
      _m0.compose(_v0, _q0, _s0);
      shardInst.setMatrixAt(activeShards, _m0);

      const c4 = activeShards * 4;
      shardColBuf[c4]     = sR[i];
      shardColBuf[c4 + 1] = sG[i];
      shardColBuf[c4 + 2] = sB[i];
      shardColBuf[c4 + 3] = env * 0.92;
      shardPhaseBuf[activeShards] = sPhase[i];
      activeShards++;
    }
    if (activeShards > 0) {
      shardMat.uniforms.uTime.value = t;
      shardInst.count = activeShards;
      shardInst.instanceMatrix.needsUpdate = true;
      shardColAttr.needsUpdate = true;
      shardPhaseAttr.needsUpdate = true;
      shardInst.visible = true;
    } else {
      shardInst.count = 0;
      shardInst.visible = false;
    }

    // 16. Dynamic Bounce PointLight (strictly off when idle!)
    if (lightState.active) {
      lightState.t += dt;
      const lu = lightState.t / lightState.dur;
      if (lu >= 1.0) {
        lightState.active = false;
        fxLight.intensity = 0;
        fxLight.visible = false;
      } else {
        fxLight.intensity = lightState.peak * Math.pow(1.0 - lu, 1.8);
        fxLight.visible = true;
      }
    }
  }

  function scanNaNCount() {
    let nans = 0;
    const pos = ribbonData.positions;
    for (let i = 0; i < pos.length; i++) {
      if (!Number.isFinite(pos[i])) nans++;
    }
    const ages = ribbonData.ages;
    for (let i = 0; i < ages.length; i++) {
      if (!Number.isFinite(ages[i])) nans++;
    }
    for (let i = 0; i < pooledMeshes.length; i++) {
      const m = pooledMeshes[i];
      if (!m.visible) continue;
      if (!Number.isFinite(m.position.x) || !Number.isFinite(m.position.y) || !Number.isFinite(m.position.z)) nans++;
      if (m.isInstancedMesh && m.count > 0 && m.instanceMatrix && m.instanceMatrix.array) {
        const arr = m.instanceMatrix.array;
        const lim = Math.min(arr.length, m.count * 16);
        for (let k = 0; k < lim; k++) {
          if (!Number.isFinite(arr[k])) nans++;
        }
      }
    }
    lastNaNCount = nans;
    return nans;
  }

  function getActiveStats() {
    let visibleMeshes = 0;
    for (let i = 0; i < pooledMeshes.length; i++) {
      if (pooledMeshes[i].visible) visibleMeshes++;
    }
    let activeEffects = 0;
    if (blinkState.active) activeEffects++;
    if (phoenixState.active) activeEffects++;
    if (frostState.active) activeEffects++;
    if (swordRainState.active) activeEffects++;
    if (astralState.active) activeEffects++;
    if (chiState.active) activeEffects++;
    if (flashState.active) activeEffects++;
    if (afterimageInst.visible) activeEffects++;
    if (crescentInst.visible) activeEffects++;
    if (mandalaInst.visible) activeEffects++;
    if (phantomKatanaInst.visible) activeEffects++;
    if (spatialTearInst.visible) activeEffects++;

    return {
      visibleMeshes,
      drawCalls: visibleMeshes,
      activeEffects,
      ribbonActive: bladeRibbonMesh.visible && ribbonActive,
      ribbonVerts: bladeRibbonMesh.visible ? RIBBON_VERTS : 0,
      naNCount: scanNaNCount(),
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < disposableGeos.length; i++) disposableGeos[i].dispose();
    for (let i = 0; i < disposableMats.length; i++) disposableMats[i].dispose();
    disposableGeos.length = 0;
    disposableMats.length = 0;
    pooledMeshes.length = 0;
    fxLight.intensity = 0;
    fxLight.visible = false;
    if (root.parent) root.parent.remove(root);
    blinkState.active = false;
    phoenixState.active = false;
    frostState.active = false;
    swordRainState.active = false;
    astralState.active = false;
    chiState.active = false;
    flashState.active = false;
    ribbonActive = false;
  }

  return {
    triggerBlinkSlash,
    triggerPhoenixSpin,
    triggerFrostLotus,
    triggerSwordRain,
    triggerAstralCut,
    triggerComboSlashFX,
    triggerChiWaveFX,
    update,
    dispose,
    getActiveStats,
  };
}
