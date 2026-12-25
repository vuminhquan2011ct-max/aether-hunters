/* ===== KAITO SMOOTH LOCOMOTION, ANIMATION BLENDING, VRM SYNC & SWIMMING SYSTEM =====
 * Self-contained ES module for Aether Hunters open-world anime RPG.
 * Genshin Impact / Wuthering Waves grade silky movement & combat responsiveness:
 *   - Deterministic 120Hz fixed-timestep physics sub-stepping (STEP = 1/120, accum <= 0.05s)
 *     with clean prev/curr state alpha interpolation (visPos, visFace) across 60/90/120/144Hz
 *   - Camera look target (CAM.look) locked directly onto smoothly interpolated visPos
 *     (zero character-vs-camera micro-judder during sprinting, dashing, swimming, or turning)
 *   - 4-point foot footprint terrain smoothing (±0.22m, center-weighted) + critically-damped
 *     vertical slope tracking (zero triangle-edge micro-bounces)
 *   - Silky tangential collision sliding around trees, rocks, and village walls (zero snagging)
 *   - 0.13s Coyote Time + 0.14s Jump & Dash Input Buffering + Instant Dodge-Cancel
 *   - Perfect Dodge ("Né Hoàn Hảo") via triggerPerfectDodge(sourcePos) & ctx.checkPerfectDodge
 *   - Monotonic spike-protected VRM SpringBone stepping + zero per-frame GC allocations
 *   - Full realistic swimming & wading system with left-hip saya sheath & draw choreography
 *   - 3D Anime Free Flight ("Phi Thiên Aether"): 120Hz aerial flight physics, hover/cruise/boost
 *     pose blending, mid-air combat support, altitude-aware collision, and dynamic sky camera
 *   - Anime Katana Sheath/Draw ("Rút / Cất Kiếm"): Iaijutsu draw slide, Chiburi + Noto sheath,
 *     seamless sayaMount <-> swordMount handoff, and relaxed unarmed upper-body/finger posing
 */

import {
  sampleKaitoActionPose,
  sampleUnarmedPunchPose,
  KAITO_POSTURES,
  KAITO_EMOTES
} from './kaito_actions.js';
import {
  sampleKaitoSkillPose,
  KAITO_EXTRA_SKILL_MAP
} from './kaito_skills.js';

const TAU = Math.PI * 2;
const FIXED_STEP = 1 / 120;
const MAX_ACCUM = 0.05;
const MAX_SUBSTEPS = 6;
const FOOT_RADIUS = 0.22;
const COYOTE_TIME = 0.13;
const JUMP_BUFFER = 0.14;
const DASH_BUFFER = 0.14;
const DASH_DURATION = 0.24;
const PERFECT_DODGE_DUR = 3.0;
const PERFECT_DODGE_STAMINA = 35;
const PERFECT_DODGE_HITSTOP_MS = 45;
const ULT_DEFAULT_DUR = 1.45;
const SKY_ULT_DEFAULT_DUR = 2.05;
const ULT_DASH_CANCEL_MIN_P = 0.60; // Dash-cancel allowed only AFTER hit frame (u ≈ 0.55–0.58) lands!

// Lifelike human ground locomotion & 4-phase jump constants
const WALK_SPEED = 2.55;
const RUN_SPEED = 7.6;
const SPRINT_SPEED = 10.8;
const CRAWL_SPEED = 1.75;
const JUMP_TAKEOFF_DUR = 0.18;
const POSTURE_INPUT_GRACE = 0.12;

// Water thresholds (hysteresis prevents shoreline flickering)
const WADE_ENTER = 0.15;
const SWIM_ENTER = 0.85;
const SWIM_EXIT = 0.78;
const SWIM_FLOAT_OFFSET = 1.15; // Float around WATER_Y - 1.15 so head & shoulders stay above water

// 3D Anime Free Flight ("Phi Thiên Aether") & Wind Glider tuning constants
const DOUBLE_TAP_SPACE_WIN = 0.36;
const MAX_FLIGHT_ALT = 135;
const FLY_COLLIDE_ALT = 5.5;
const FLY_CRUISE_SPEED = 14.0;
const FLY_BOOST_SPEED = 25.0;
const FLY_ASCEND_SPEED = 10.5;
const FLY_BOOST_ASCEND_SPEED = 14.5;
const FLY_DESCEND_SPEED = 11.5;
const FLY_BOOST_DESCEND_SPEED = 15.5;
const FLY_TAKEOFF_VY = 7.8;
const FLY_MIN_HOVER_CLEARANCE = 0.9;
const GLIDE_SPEED = 8.4;
const GLIDE_SINK_VY = -2.15;
const PLUNGE_DIVE_VY = -22.0;

// Sword Sheath / Draw ("Rút / Cất Kiếm") choreography tuning constants
const SWORD_DRAW_DUR = 0.44;
const SWORD_SHEATH_DUR = 0.56;
const SWORD_DRAW_SLIDE_START = 0.28;
const SWORD_DRAW_GLINT_P = 0.44;
const SWORD_DRAW_TRANSFER_P = 0.52;
const SWORD_DRAW_SETTLE_END = 0.82;
const SWORD_SHEATH_CHIBURI_P = 0.14;
const SWORD_SHEATH_TRANSFER_P = 0.44;
const SWORD_SHEATH_LOCK_P = 0.88;
const SWORD_SLIDE_DIST = 0.58;
const SWORD_SHEATH_SLIDE_DIST = 0.74;

const DEFAULT_CLAMP = (v, a, b) => Math.max(a, Math.min(b, v));
const DEFAULT_LERP = (a, b, t) => a + (b - a) * t;
const DEFAULT_DAMP = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const DEFAULT_RAND = (a, b) => a + Math.random() * (b - a);
const DEFAULT_ANG_DIFF = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

// Pre-allocated static defaults & bone/expression key tables (ZERO per-frame GC!)
const AP_DEFAULTS = {
  hipY: 0, hipRx: 0, hipRy: 0, hipRz: 0,
  spRx: 0, spRz: 0,
  chRx: 0, chRy: 0, chRz: 0,
  hdRx: 0, hdRy: 0, hdRz: 0,
  rShZ: -0.04, lShZ: 0.04,
  rArmX: 0, rArmY: 0, rArmZ: -1.24, rElX: 0, rElY: 0.38, rHandY: 0, rHandZ: 0,
  lArmX: -0.06, lArmY: 0.06, lArmZ: 1.08, lElX: 0, lElY: -0.22, lHandY: 0, lHandZ: 0,
  rLegX: 0, rLegY: -0.08, rLegZ: 0.075, rKnee: 0, rFoot: 0,
  lLegX: 0, lLegY: 0.08, lLegZ: -0.075, lKnee: 0, lFoot: 0
};
const AP_KEYS = Object.keys(AP_DEFAULTS);

const R_FINGER_PROX = ['rightIndexProximal', 'rightMiddleProximal', 'rightRingProximal', 'rightLittleProximal'];
const R_FINGER_INT  = ['rightIndexIntermediate', 'rightMiddleIntermediate', 'rightRingIntermediate', 'rightLittleIntermediate'];
const R_FINGER_DIST = ['rightIndexDistal', 'rightMiddleDistal', 'rightRingDistal', 'rightLittleDistal'];
const L_FINGER_PROX = ['leftIndexProximal', 'leftMiddleProximal', 'leftRingProximal', 'leftLittleProximal'];
const L_FINGER_INT  = ['leftIndexIntermediate', 'leftMiddleIntermediate', 'leftRingIntermediate', 'leftLittleIntermediate'];
const L_FINGER_DIST = ['leftIndexDistal', 'leftMiddleDistal', 'leftRingDistal', 'leftLittleDistal'];

const EX_BLINK = ['blink'];
const EX_ANGRY = ['angry'];
const EX_AA    = ['aa', 'a'];
const EX_SAD   = ['sad', 'sorrow'];
const EX_JOY   = ['happy', 'joy'];

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = DEFAULT_CLAMP((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Critically-damped harmonic spring damper (Unity SmoothDamp / GPG4 formulation).
 * Unconditionally stable for any dt > 0, zero overshoot, C1 smooth velocity.
 */
function springDamp(current, target, velStore, key, smoothTime, dt) {
  if (!Number.isFinite(current)) current = Number.isFinite(target) ? target : 0;
  if (!Number.isFinite(target)) target = current;
  if (!Number.isFinite(dt) || dt <= 0) return current;
  const st = Math.max(0.0001, smoothTime);
  const omega = 2 / st;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const v = Number.isFinite(velStore[key]) ? velStore[key] : 0;
  const temp = (v + omega * change) * dt;
  const nextVel = (v - omega * temp) * exp;
  velStore[key] = Number.isFinite(nextVel) ? nextVel : 0;
  const out = target + (change + temp) * exp;
  return Number.isFinite(out) ? out : target;
}

/** Smooth 3-phase sword slash easing curve (deep anticipation coil -> whip snap -> resonant follow-through). */
function swingCurve(p) {
  const c = DEFAULT_CLAMP(p, 0, 1);
  if (c < 0.22) {
    const k = c / 0.22;
    return -1.12 * k * k * (3 - 2 * k);
  }
  if (c < 0.46) {
    const k = (c - 0.22) / 0.24;
    const inv = 1 - k;
    return -1.12 + 2.44 * (1 - inv * inv * inv * inv);
  }
  const k = (c - 0.46) / 0.54;
  return 1.32 * ((1 - k) ** 1.85) + 0.075 * Math.sin(k * 10.5) * (1 - k);
}

/** Ensure every pose channel exists and is finite. */
function ensureAPChannels(AP) {
  for (let i = 0; i < AP_KEYS.length; i++) {
    const k = AP_KEYS[i];
    if (typeof AP[k] !== 'number' || !Number.isFinite(AP[k])) AP[k] = AP_DEFAULTS[k];
  }
}

/** Module-level allocation-free bone rotation helper. */
function setBoneRot(b, sgn, rx, ry, rz) {
  if (b && b.rotation) {
    const x = Number.isFinite(rx) ? sgn * rx : 0;
    const y = Number.isFinite(ry) ? ry : 0;
    const z = Number.isFinite(rz) ? sgn * rz : 0;
    b.rotation.set(x, y, z);
  }
}

/** Module-level allocation-free VRM expression setter. */
function setVrmExpr(em, names, val) {
  const safeVal = Number.isFinite(val) ? DEFAULT_CLAMP(val, 0, 1) : 0;
  for (let i = 0; i < names.length; i++) {
    const nm = names[i];
    if (em.getExpression && em.getExpression(nm)) {
      em.setValue(nm, safeVal);
      return;
    }
  }
  em.setValue(names[0], safeVal);
}

/** Pose VRM fingers with smooth right-hand sword grip vs relaxed swimming hands (ZERO GC). */
function poseVRMFingers(h, sgn, fistL, fistR) {
  const fR = DEFAULT_CLAMP(fistR, 0, 1);
  const fL = DEFAULT_CLAMP(fistL, 0, 1);

  for (let i = 0; i < 4; i++) {
    const kR = 1 + i * 0.06;
    // Right hand: relaxed open paddle in water (fR ~ 0.08) -> firm anime hilt grip on land (fR = 1)
    const rProx = DEFAULT_LERP(-0.14 - i * 0.04, -1.08 * kR, fR);
    const rInt  = DEFAULT_LERP(-0.18 - i * 0.04, -1.28 * kR, fR);
    const rDist = DEFAULT_LERP(-0.10, -0.82, fR);
    setBoneRot(h[R_FINGER_PROX[i]], sgn, 0, 0, rProx);
    setBoneRot(h[R_FINGER_INT[i]],  sgn, 0, 0, rInt);
    setBoneRot(h[R_FINGER_DIST[i]], sgn, 0, 0, rDist);

    // Left hand: relaxed open paddle in water -> natural idle curl -> combat fist
    const lCurl = DEFAULT_LERP(0.10 + i * 0.04, 1.08 + i * 0.05, fL);
    setBoneRot(h[L_FINGER_PROX[i]], sgn, 0, 0, lCurl);
    setBoneRot(h[L_FINGER_INT[i]],  sgn, 0, 0, lCurl * 1.15);
    setBoneRot(h[L_FINGER_DIST[i]], sgn, 0, 0, lCurl * 0.65);
  }

  setBoneRot(h.rightThumbProximal, sgn, DEFAULT_LERP(0.10, 0.42, fR), DEFAULT_LERP(-0.10, -0.32, fR), DEFAULT_LERP(-0.12, -0.48, fR));
  setBoneRot(h.rightThumbIntermediate, sgn, 0, DEFAULT_LERP(-0.06, -0.22, fR), DEFAULT_LERP(-0.10, -0.45, fR));
  setBoneRot(h.rightThumbDistal, sgn, 0, 0, DEFAULT_LERP(-0.08, -0.48, fR));

  setBoneRot(h.leftThumbProximal, sgn, DEFAULT_LERP(0.10, 0.42, fL), DEFAULT_LERP(0.10, 0.32, fL), DEFAULT_LERP(0.12, 0.48, fL));
  setBoneRot(h.leftThumbIntermediate, sgn, 0, DEFAULT_LERP(0.06, 0.22, fL), DEFAULT_LERP(0.10, 0.45, fL));
  setBoneRot(h.leftThumbDistal, sgn, 0, 0, DEFAULT_LERP(0.08, 0.45, fL));
}

export function createLocomotionController(ctx) {
  const {
    THREE, P, hero, AP,
    WATER_Y = -1.2,
    heightAt,
    groundY,
    collideTrees,
    updateTerrain,
    keys = {},
    CAM, S, G, camera,
    sun, SUN_OFF, sky,
    nearestMon,
    vrmLookTarget,
    getVRM,
    getAvatar,
    drawAnimeFace,
    faceState,
    burst,
    onWaterSplash,
    onDash,
    onPerfectDodge,
    checkPerfectDodge,
    isIndoor,
    onFlightTakeoff,
    onFlightLand,
    onFlightBoost,
    onSwordEvent,
    getUpdraftForce,
    onPlungeImpact,
    onFootstep,
    toast,
    addHitStop,
    addShake
  } = ctx;

  const clamp = ctx.clamp || DEFAULT_CLAMP;
  const lerp = ctx.lerp || DEFAULT_LERP;
  const damp = ctx.damp || DEFAULT_DAMP;
  const rand = ctx.rand || DEFAULT_RAND;
  const angDiff = ctx.angDiff || DEFAULT_ANG_DIFF;

  // Ensure expected fields exist on P & AP without breaking existing structure
  ensureAPChannels(AP);
  if (typeof P.swimming !== 'boolean') P.swimming = false;
  if (typeof P.wading !== 'boolean') P.wading = false;
  if (typeof P.swimFast !== 'boolean') P.swimFast = false;
  if (typeof P.flying !== 'boolean') P.flying = false;
  if (typeof P.flyBoost !== 'boolean') P.flyBoost = false;
  if (typeof P.flyAlt !== 'number' || !Number.isFinite(P.flyAlt)) P.flyAlt = 0;
  if (typeof P.gliding !== 'boolean') P.gliding = false;
  if (typeof P.glideBlend !== 'number' || !Number.isFinite(P.glideBlend)) P.glideBlend = 0;
  if (typeof P.plunging !== 'boolean') P.plunging = false;
  if (typeof P.waterDepth !== 'number' || !Number.isFinite(P.waterDepth)) P.waterDepth = 0;
  if (typeof P.perfectDodgeT !== 'number' || !Number.isFinite(P.perfectDodgeT)) P.perfectDodgeT = 0;
  if (typeof P.counterReady !== 'boolean') P.counterReady = false;
  if (typeof P.ult !== 'number' || !Number.isFinite(P.ult)) P.ult = 0;
  if (typeof P.ultDur !== 'number' || !Number.isFinite(P.ultDur) || P.ultDur <= 0) P.ultDur = ULT_DEFAULT_DUR;
  if (typeof P.skyUlt !== 'number' || !Number.isFinite(P.skyUlt)) P.skyUlt = 0;
  if (typeof P.skyUltDur !== 'number' || !Number.isFinite(P.skyUltDur) || P.skyUltDur <= 0) P.skyUltDur = SKY_ULT_DEFAULT_DUR;
  if (!Number.isFinite(P.face)) P.face = 0;
  if (!Number.isFinite(P.faceT)) P.faceT = P.face;
  if (!Number.isFinite(P.vy)) P.vy = 0;
  if (!Number.isFinite(P.speed)) P.speed = 0;
  if (!Number.isFinite(P.runPh)) P.runPh = 0;
  if (typeof P.walkMode !== 'boolean') P.walkMode = false;
  if (typeof P.sprinting !== 'boolean') P.sprinting = false;
  if (typeof P.posture !== 'string' || KAITO_POSTURES.indexOf(P.posture) === -1) P.posture = 'stand';
  if (P.emote !== null && (typeof P.emote !== 'string' || KAITO_EMOTES.indexOf(P.emote) === -1)) P.emote = null;
  if (typeof P.emoteT !== 'number' || !Number.isFinite(P.emoteT)) P.emoteT = 0;
  if (typeof P.crawlPh !== 'number' || !Number.isFinite(P.crawlPh)) P.crawlPh = 0;
  if (typeof P.postureW !== 'number' || !Number.isFinite(P.postureW)) P.postureW = 0;
  if (typeof P.unarmedAtk !== 'boolean') P.unarmedAtk = false;
  if (P.exSkill === undefined) P.exSkill = null;
  if (typeof P.exSkillT !== 'number' || !Number.isFinite(P.exSkillT)) P.exSkillT = 0;
  if (typeof P.exSkillDur !== 'number' || !Number.isFinite(P.exSkillDur)) P.exSkillDur = 0;
  if (!P.exSkillStart) P.exSkillStart = THREE ? new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z) : { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  if (!P.exSkillEnd) P.exSkillEnd = THREE ? new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z) : { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  P.swordState = 'sheathed';
  P.swordDrawT = 0;
  P.swordDrawn = false;

  // Pre-allocated scratch pose buffers & state snapshots (ZERO per-frame GC!)
  const _actionPose = Object.assign({}, AP_DEFAULTS, {
    _fistL: 0.16,
    _fistR: 0.16,
    _expr: { blink: 0, joy: 0, angry: 0 },
    _camLookH: 1.22,
    _duration: null
  });
  const _punchPose = Object.assign({}, AP_DEFAULTS, {
    _fistL: 1.0,
    _fistR: 1.0,
    _expr: { blink: 0, joy: 0, angry: 0.72 }
  });
  const _exSkillPose = Object.assign({}, AP_DEFAULTS);
  const _locoState = {
    posture: 'stand',
    emote: null,
    emoteT: 0,
    postureW: 0,
    walkMode: false,
    sprinting: false,
    flying: false,
    gliding: false,
    glideBlend: 0,
    plunging: false,
    swimming: false,
    grounded: true,
    speed: 0,
    crawlPh: 0,
    unarmedAtk: false,
    swordDrawn: false,
    exSkill: null,
    exSkillT: 0,
    turnRate: 0,
    accelFwd: 0,
    brakeW: 0
  };

  // Pre-allocated scratch vectors & flight snapshot at closure scope (ZERO per-frame GC!)
  const baseVisPos = THREE ? new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z) : { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  const visPos = THREE ? new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z) : { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  const _lookV = THREE ? new THREE.Vector3() : { x: 0, y: 0, z: 0 };
  const _flyDir = THREE ? new THREE.Vector3(0, 0, 1) : { x: 0, y: 0, z: 1 };
  const _swordFxPos = THREE ? new THREE.Vector3() : { x: 0, y: 0, z: 0 };
  const _flightState = {
    flying: false,
    boost: false,
    alt: 0,
    speed: 0,
    climbRate: 0,
    turnRate: 0,
    wFly: 0,
    wFlyMove: 0,
    wFlyBoost: 0
  };

  // Deterministic fixed-timestep physics interpolation state
  let simTime = 0;
  let inputTime = 0;
  let physAccum = 0;
  let moveSteppedThisFrame = false;
  let justTeleported = false;

  const prevPhysPos = { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  const currPhysPos = { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  let prevPhysFace = P.face;
  let currPhysFace = P.face;
  let interpFace = P.face;
  let postMoveFace = P.face;
  let visFace = P.face;
  let prevFaceForTurn = visFace;
  let smoothTurn = 0;
  let turnRateSm = 0;
  const turnRateVel = { v: 0 };

  // Acceleration launch lean, deceleration braking settle & smooth head look-ahead state
  let prevFwdSpeed = 0;
  let accelFwdSm = 0;
  const accelFwdVel = { v: 0 };
  let recentFastT = 0;
  let brakeImpulse = 0;
  let brakeW = 0;
  const brakeVel = { v: 0 };
  let headLookYawSm = 0;
  const headLookVel = { y: 0 };

  // Anti-explosion VRM SpringBone root displacement tracker
  const prevVrmRootPos = { x: P.pos.x, y: P.pos.y, z: P.pos.z, init: false };

  // Extra Anime Sakuga Skills (P.exSkill) physics, visual lift/spin & camera dynamics state
  let exPrevSkillId = null;
  let exPrevSkillT = 0;
  let exElapsedSim = 0;
  let exBlinkHasPath = false;
  let exBlinkArrived = false;
  let exBlinkWaterSplashDone = false;
  const exStartCache = { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  const exEndCache = { x: P.pos.x, y: P.pos.y, z: P.pos.z };
  let exWasActiveAnim = false;
  let exLiftYSm = 0;
  const exLiftVel = { y: 0 };
  let peakExLiftY = 0;
  let exSpinYawSm = 0;
  let exCamDistTarget = 0;
  let exCamFovTarget = 0;
  let exCamDistOff = 0;
  let exCamFovOff = 0;
  const exCamVel = { dist: 0, fov: 0 };
  let exCamLookH = null;
  let exExprBlink = 0;
  let exExprAngry = 0;
  let exExprJoy = 0;
  let exExprShout = 0;
  const initialCameraFov = (camera && typeof camera.fov === 'number' && Number.isFinite(camera.fov)) ? camera.fov : 50;

  // Critically-damped vertical slope tracking & tangential wall slide state
  const groundYVel = { y: 0 };
  let slideNx = 0;
  let slideNz = 0;
  let slideContactT = 0;

  // Action-RPG input responsiveness: Coyote Time, Jump/Dash Buffers, Flight Triggers & Perfect Dodge
  let coyoteT = P.grounded ? COYOTE_TIME : 0;
  let jumpBuf = 0;
  let dashBuf = 0;
  let spaceWasDown = false;
  let shiftWasDown = false;
  let fWasDown = false;
  let lastSpaceTapT = -99;
  let flyBoostWasActive = false;
  let perfectDodgeCd = 0;
  let perfectDodgeFlash = 0;

  // Spike-protected monotonic VRM dt tracker
  let filtVrmDt = 1 / 60;

  // Blended locomotion state weights
  const W = {
    wIdle: 1,
    wWalk: 0,
    wRun: 0,
    wSprint: 0,
    wAir: 0,
    wLand: 0,
    wSwim: 0,
    wSwimMove: 0,
    wSwimFast: 0,
    wWade: 0,
    wFly: 0,
    wFlyMove: 0,
    wFlyBoost: 0,
    wGlide: 0,
    wPlunge: 0,
    wDash: 0,
    wAtk: 0,
    wSpin: 0,
    wWave: 0,
    wUlt: 0,
    wSkyUlt: 0,
    wExSkill: 0,
    wPosture: 0
  };

  // Sub-timers and motion phases
  let airTime = 0;
  let landImpulse = 0;
  let jumpTakeoffT = 0;
  let landImpactW = 0;
  let swimStrokePh = 0;
  let swimTreadPh = 0;
  let lastStrokeHalf = 0;
  let lastStrideHalf = 0;
  let strideDistance = 0;
  let treadSplashT = 0;
  let kickSplashT = 0;
  let waterHopCd = 0;
  let wasWaterSkill = false;
  let dashTotalDur = DASH_DURATION;

  // Posture / Emote & Unarmed Martial Punch tracking
  let postureHoldT = 0;
  let emoteHoldT = 0;
  let lastActionMode = null;
  let lastActionT = 0;
  let lastActionCrawlSpeed = 0;
  let actionCamLookH = 1.22;
  let actFistL = 0.16;
  let actFistR = 0.16;
  let actExprBlink = 0;
  let actExprJoy = 0;
  let actExprAngry = 0;

  // Combat blend memory (keeps combo/skill poses smooth during exit fade)
  let lastCombo = 0;
  let lastAtkCurve = 0;
  let lastAtkUnarmed = false;
  let lastAtkP = 1;
  let prevUnarmedAtkActive = false;
  let prevUnarmedCombo = -1;
  let unarmedStepT = 0;
  let unarmedStepSp = 0;
  let lastSpinP = 1;
  let lastWaveP = 1;
  let lastUltP = 1;
  let lastSkyUltP = 1;

  // Sky-Burst Ultimate ("Tinh Vân Thiên Giáng") 120Hz aerial trajectory state
  let skyUltActivePrev = false;
  let skyUltStartedFlying = false;
  let skyUltStartY = 0;
  let skyUltApexY = 0;
  let skyUltFromWater = false;

  // Pre-populated critically-damped spring velocity bank for all AP pose channels (monomorphic!)
  const poseVel = {};
  for (let i = 0; i < AP_KEYS.length; i++) {
    poseVel[AP_KEYS[i]] = 0;
  }

  // Sword Sheath/Draw state machine (default: 'sheathed' cleanly inside left-hip crafted saya)
  let swordState = 'sheathed';
  let swordT = 0;
  let swordDrawnW = 0;
  let swordMountedInHand = false;
  let swordSlideY = 0;
  let swordHandBlend = 0;
  let glintFired = false;
  let chiburiFired = false;
  let sheathLockFired = false;
  let waterCombatSwordOverride = false;

  // VRM finger smoothing
  let vrmFistL = 0;
  let vrmFistR = 0;

  // Smooth camera state (CAM.look locks directly onto visPos; dist & ground clearance stay smooth)
  const camLookVel = { x: 0, y: 0, z: 0 };
  const camDistVel = { d: 0 };
  let camYClearance = 0;
  let giantFrame = 0, giantClose = 0;
  const cameraFocus = new THREE.Vector3();
  const lightRight = new THREE.Vector3(), lightUp = new THREE.Vector3();
  let camShakeTime = 0;

  // Dynamic Sky-Camera offset during 3D Free Flight & Wind Gliding (critically-damped, zero-GC!)
  let flyCamDistOff = 0;
  const flyCamVel = { d: 0 };
  let glideCamDistOff = 0;
  const glideCamVel = { d: 0 };

  // Dynamic 5-Star Anime Burst Camera choreography offsets (non-destructive, zero-GC critically-damped!)
  let ultCamDistOff = 0;
  let ultCamYawOff = 0;
  let ultCamPitchOff = 0;
  let ultCamLookYOff = 0;
  const ultCamVel = { dist: 0, yaw: 0, pitch: 0, lookY: 0 };
  let cutInBlend = 0;
  let cutInOrbitSign = -1;
  let lastBurstWasSky = false;

  /**
   * 4-point center-weighted footprint terrain height sampler (±0.22m).
   * Eliminates triangle-edge vertical micro-bounces while staying 100% flush on flat ground/plazas
   * and clamping steep cliff neighbor drop-offs so Kaito never sinks near ledge edges.
   */
  function sampleSmoothTerrainH(x, z) {
    if (typeof heightAt === 'function') {
      const rawC = heightAt(x, z);
      const hc = Number.isFinite(rawC) ? rawC : 0;
      const r1 = heightAt(x + FOOT_RADIUS, z);
      const r2 = heightAt(x - FOOT_RADIUS, z);
      const r3 = heightAt(x, z + FOOT_RADIUS);
      const r4 = heightAt(x, z - FOOT_RADIUS);
      const h1 = Number.isFinite(r1) ? clamp(r1, hc - 0.35, hc + 0.35) : hc;
      const h2 = Number.isFinite(r2) ? clamp(r2, hc - 0.35, hc + 0.35) : hc;
      const h3 = Number.isFinite(r3) ? clamp(r3, hc - 0.35, hc + 0.35) : hc;
      const h4 = Number.isFinite(r4) ? clamp(r4, hc - 0.35, hc + 0.35) : hc;
      return hc * 0.50 + (h1 + h2 + h3 + h4) * 0.125;
    }
    if (typeof groundY === 'function') {
      const gy = groundY(x, z);
      return Number.isFinite(gy) ? gy : 0;
    }
    return 0;
  }

  let waterDepth = Math.max(0, WATER_Y - sampleSmoothTerrainH(P.pos.x, P.pos.z));
  P.waterDepth = waterDepth;

  function emitSplash(x, y, z, strength, isStroke = false) {
    const st = clamp(Number.isFinite(strength) ? strength : 0.6, 0.15, 2.0);
    if (typeof onWaterSplash === 'function') {
      onWaterSplash(x, y, z, st, !!isStroke);
    } else if (typeof burst === 'function') {
      burst(x, y + 0.05, z, Math.round(6 + st * 10), 0xc8f4ff, 2.5 + st * 2.5, 1.4 + st * 0.6);
    }
  }

  /**
   * Synchronize external changes to P.pos (Fast Travel, Respawn, Cutscene, or Boss Gravity Pull).
   * Teleports (> 1.8m) snap cleanly with SpringBone reset; small continuous pushes shift both
   * prev/curr/visPos in lockstep so gravity vortices feel 100% smooth without micro-jitter.
   */
  function syncExternalPosDelta() {
    const extDx = P.pos.x - currPhysPos.x;
    const extDy = P.pos.y - currPhysPos.y;
    const extDz = P.pos.z - currPhysPos.z;
    const extDistSq = extDx * extDx + extDy * extDy + extDz * extDz;
    if (extDistSq <= 1e-12) return;
    if (extDistSq > 3.24) {
      // Teleport / Fast Travel / Respawn (> 1.8m)
      prevPhysPos.x = currPhysPos.x = baseVisPos.x = visPos.x = P.pos.x;
      prevPhysPos.y = currPhysPos.y = baseVisPos.y = P.pos.y;
      prevPhysPos.z = currPhysPos.z = baseVisPos.z = visPos.z = P.pos.z;
      exLiftYSm = 0;
      exLiftVel.y = 0;
      peakExLiftY = 0;
      visPos.y = baseVisPos.y;
      physAccum = 0;
      groundYVel.y = 0;
      slideContactT = 0;
      justTeleported = true;
      prevVrmRootPos.init = false;
      if (Number.isFinite(P.face)) {
        prevPhysFace = currPhysFace = interpFace = postMoveFace = visFace = prevFaceForTurn = P.face;
      }
      if (CAM && CAM.look) {
        const landLookH = lerp(0.96, 1.42, clamp((CAM.dist - 2.0) / 4.5, 0, 1));
        const targetY = lerp(visPos.y + landLookH, WATER_Y + 0.36, W.wSwim);
        CAM.look.set(visPos.x, targetY, visPos.z);
        camLookVel.x = camLookVel.y = camLookVel.z = 0;
      }
    } else {
      // Continuous external nudge (e.g. Boss Gravity Vortex Pull or Cutscene motion)
      prevPhysPos.x += extDx;
      prevPhysPos.y += extDy;
      prevPhysPos.z += extDz;
      currPhysPos.x = P.pos.x;
      currPhysPos.y = P.pos.y;
      currPhysPos.z = P.pos.z;
      baseVisPos.x += extDx;
      baseVisPos.y += extDy;
      baseVisPos.z += extDz;
      visPos.x = baseVisPos.x;
      visPos.y = baseVisPos.y + exLiftYSm;
      visPos.z = baseVisPos.z;
    }
  }

  /**
   * Silky tangential collision sliding around trees, rocks, and village walls.
   * Detects the exact push-out normal from collideTrees(P.pos, 0.45) and projects P.vel
   * (and oblique dash momentum) onto the obstacle tangent plane so Kaito glides cleanly
   * around obstacles with zero snagging or wall-bounce stutter!
   */
  function resolveCollisionSlide() {
    if (typeof collideTrees !== 'function') {
      slideContactT = 0;
      return;
    }
    const preX = P.pos.x;
    const preZ = P.pos.z;
    collideTrees(P.pos, 0.45);
    const pushX = P.pos.x - preX;
    const pushZ = P.pos.z - preZ;
    const pushLenSq = pushX * pushX + pushZ * pushZ;

    if (pushLenSq > 1e-10) {
      const pushLen = Math.sqrt(pushLenSq);
      const nx = pushX / pushLen;
      const nz = pushZ / pushLen;
      slideNx = nx;
      slideNz = nz;
      slideContactT = 0.045;

      // Project P.vel onto tangent plane whenever moving into the obstacle
      const vn = P.vel.x * nx + P.vel.z * nz;
      if (vn < 0) {
        P.vel.x -= vn * nx;
        P.vel.z -= vn * nz;
      }

      // Smoothly deflect oblique dashes along the obstacle tangent so dashing past trees never snags!
      if (P.dash > 0 && P.dashDir) {
        const dn = P.dashDir.x * nx + P.dashDir.z * nz;
        if (dn < 0) {
          const tx = P.dashDir.x - dn * nx;
          const tz = P.dashDir.z - dn * nz;
          const tLen = Math.hypot(tx, tz);
          if (tLen > 0.16) {
            P.dashDir.x = tx / tLen;
            P.dashDir.z = tz / tLen;
          } else {
            // Head-on impact into thick obstacle: absorb inward speed cleanly
            P.vel.x = 0;
            P.vel.z = 0;
          }
        }
      }

      // Secondary corner-resolution pass prevents oscillation between two adjacent village wall colliders
      if (pushLen > 0.002) {
        const pre2X = P.pos.x;
        const pre2Z = P.pos.z;
        collideTrees(P.pos, 0.45);
        const p2x = P.pos.x - pre2X;
        const p2z = P.pos.z - pre2Z;
        const p2Sq = p2x * p2x + p2z * p2z;
        if (p2Sq > 1e-10) {
          const p2Len = Math.sqrt(p2Sq);
          const n2x = p2x / p2Len;
          const n2z = p2z / p2Len;
          const vn2 = P.vel.x * n2x + P.vel.z * n2z;
          if (vn2 < 0) {
            P.vel.x -= vn2 * n2x;
            P.vel.z -= vn2 * n2z;
          }
          // Combined outward corner normal for input projection
          const cx = nx + n2x;
          const cz = nz + n2z;
          const cLen = Math.hypot(cx, cz);
          if (cLen > 1e-4) {
            slideNx = cx / cLen;
            slideNz = cz / cLen;
          }
        }
      }

      P.speed = Math.hypot(P.vel.x, P.vel.z);
    }
  }

  /**
   * Trigger Perfect Dodge ("Né Hoàn Hảo"):
   * Grants 3.0s empowered Counter Ready (+2.2x crit counter slash), refills +35 stamina,
   * 45ms crisp highlight hit-stop, golden-cyan Aether burst, and Vietnamese combat toast!
   */
  function triggerPerfectDodge(sourcePos) {
    P.perfectDodgeT = PERFECT_DODGE_DUR;
    P.counterReady = true;
    P.st = Math.min(100, (Number.isFinite(P.st) ? P.st : 0) + PERFECT_DODGE_STAMINA);
    P.inv = Math.max(P.inv || 0, 0.75);
    if (P.cd && P.cd.length > 1 && P.cd[1] > 0.35) {
      P.cd[1] = 0.35; // Crisp reduced dash CD so skilled players can chain multi-hit boss dodges!
    }
    perfectDodgeCd = 0.45;
    perfectDodgeFlash = 1.0;

    // Brief crisp 45ms stylish highlight hit-stop
    if (typeof addHitStop === 'function') {
      addHitStop(PERFECT_DODGE_HITSTOP_MS);
    } else if (G && typeof G.hitStop === 'number') {
      G.hitStop = Math.max(G.hitStop, PERFECT_DODGE_HITSTOP_MS / 1000);
    }

    // Subtle stylish impact kick
    if (typeof addShake === 'function') {
      addShake(0.22);
    } else if (G && typeof G.shake === 'number') {
      G.shake = Math.min(1.2, G.shake + 0.22);
    }

    // Golden-cyan Aether burst around Kaito (and directional shimmer if sourcePos given)
    if (typeof burst === 'function') {
      const bx = Number.isFinite(visPos.x) ? visPos.x : P.pos.x;
      const by = (Number.isFinite(visPos.y) ? visPos.y : P.pos.y) + 1.05;
      const bz = Number.isFinite(visPos.z) ? visPos.z : P.pos.z;
      burst(bx, by, bz, 28, 0xffe478, 8.8, 2.2);
      burst(bx, by, bz, 22, 0x70f4ff, 10.6, 1.8);
      if (sourcePos && Number.isFinite(sourcePos.x) && Number.isFinite(sourcePos.z)) {
        const mx = (bx + sourcePos.x) * 0.5;
        const mz = (bz + sourcePos.z) * 0.5;
        burst(mx, by, mz, 12, 0xffe478, 6.2, 1.6);
      }
    }

    if (typeof onPerfectDodge === 'function') {
      onPerfectDodge(visPos, sourcePos);
    }

    if (typeof toast === 'function') {
      toast('⚡ NÉ HOÀN HẢO! (+2.2x Phản Công)');
    }
    return true;
  }

  /**
   * Initiate athletic Blitz Dash with Instant Dodge-Cancel & Perfect Dodge detection.
   * Cleanly cancels attack/spin/wave recovery with zero freeze and carries smooth forward burst momentum!
   * Ultimate ("Thiên Long Trảm") dash-cancel policy:
   *   - Locked during windup/leap/hit-frame (ultP < 0.60) to prevent accidental cancel before impact.
   *   - Allowed during post-hit-frame landing recovery (ultP >= 0.60) for snappy action-RPG flow.
   */
  function startDash(dx, dz) {
    if (P.flying) return false; // Shift in flight performs Sky-Boost instead of land dash
    if (P.gliding || P.plunging) return false; // Gliding/plunging cannot land-dash
    if (P.swimming) return false; // Shift in water performs Fast Swim instead of land dash
    if (P.cd && P.cd[1] > 0) return false;
    if (P.st < 18 || P.dash > 0) return false;

    if (P.ult > 0) {
      const ultP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
      if (ultP < ULT_DASH_CANCEL_MIN_P) return false;
      P.ult = 0;
    }

    if (P.skyUlt > 0) {
      const skyUltP = clamp(1 - P.skyUlt / Math.max(0.01, P.skyUltDur || SKY_ULT_DEFAULT_DUR), 0, 1);
      if (skyUltP < ULT_DASH_CANCEL_MIN_P) return false;
      P.skyUlt = 0;
      skyUltActivePrev = false;
    }

    if (isExSkillActive()) {
      const exMetaD = KAITO_EXTRA_SKILL_MAP ? KAITO_EXTRA_SKILL_MAP[P.exSkill] : null;
      const exDurD = Math.max(0.01, P.exSkillDur > 0 ? P.exSkillDur : (exMetaD ? exMetaD.dur : 0.85));
      const exProgD = clamp(1 - P.exSkillT / exDurD, 0, 1);
      if (exProgD < 0.78) return false;
      P.exSkill = null;
      P.exSkillT = 0;
      exPrevSkillId = null;
      exPrevSkillT = 0;
    }

    const len = Math.hypot(dx || 0, dz || 0);
    if (len > 0.01) {
      P.dashDir.set(dx / len, 0, dz / len);
    } else {
      P.dashDir.set(Math.sin(P.face), 0, Math.cos(P.face));
    }

    // Instant Dodge-Cancel: cleanly cancel attack & skill recovery with ZERO freeze!
    P.atk = 0;
    P.spin = 0;
    P.wave = 0;
    P.posture = 'stand';
    P.emote = null;
    P.emoteT = 0;
    postureHoldT = 0;
    emoteHoldT = 0;
    P.sprinting = false;
    if (P.cd && P.cd.length > 0) P.cd[0] = 0;

    dashTotalDur = DASH_DURATION;
    P.dash = DASH_DURATION;
    if (P.cd && P.cd.length > 1) P.cd[1] = 0.85;
    P.st = Math.max(0, P.st - 18);
    P.inv = Math.max(P.inv || 0, 0.34);

    if (typeof onDash === 'function') {
      onDash(visPos, P.dashDir);
    }

    // Carry immediate athletic forward burst momentum into P.vel
    const startDashSp = 21.5;
    P.vel.x = P.dashDir.x * startDashSp;
    P.vel.z = P.dashDir.z * startDashSp;
    P.speed = startDashSp;

    // Smooth turn target — NEVER hard-snap P.face!
    P.faceT = Math.atan2(P.dashDir.x, P.dashDir.z);

    // Check Perfect Dodge ("Né Hoàn Hảo") against incoming Raid Boss attacks or wild monster windups!
    if (perfectDodgeCd <= 0) {
      let pdHit = false;
      let pdSrc = null;
      if (typeof checkPerfectDodge === 'function') {
        const res = checkPerfectDodge(P.pos);
        if (res) {
          pdHit = true;
          if (typeof res === 'object') {
            if (Number.isFinite(res.x) && Number.isFinite(res.z)) {
              pdSrc = res;
            } else if (res.sourcePos && Number.isFinite(res.sourcePos.x) && Number.isFinite(res.sourcePos.z)) {
              pdSrc = res.sourcePos;
            }
          }
        }
      }
      if (!pdHit && typeof nearestMon === 'function') {
        const nm = nearestMon(5.2);
        if (nm && nm.st === 1 && nm.t >= 0.18 && nm.t <= 0.55 && nm.pos) {
          pdHit = true;
          pdSrc = nm.pos;
        }
      }
      if (pdHit) {
        triggerPerfectDodge(pdSrc);
      }
    }

    return true;
  }

  /**
   * Toggle 3D Anime Free Flight ("Phi Thiên Aether") cleanly from ground, mid-air, or swimming.
   * Respects optional ctx.isIndoor() check when taking off.
   */
  function toggleFlight(forceState) {
    if (P.skyUlt > 0 || isExSkillActive()) return !!P.flying;
    const wantFly = typeof forceState === 'boolean' ? forceState : !P.flying;
    if (wantFly === !!P.flying) return !!P.flying;

    if (wantFly) {
      if (typeof isIndoor === 'function' && isIndoor()) {
        if (typeof toast === 'function') toast('Ra ngoài trời để bay!');
        return false;
      }

      const terrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
      waterDepth = WATER_Y - terrH;
      P.waterDepth = Math.max(0, waterDepth);
      const fromWater = !!(P.swimming || P.wading || (waterDepth > WADE_ENTER && P.pos.y <= WATER_Y + 0.25));

      P.flying = true;
      P.flyBoost = false;
      P.gliding = false;
      P.plunging = false;
      P.grounded = false;
      P.swimming = false;
      P.swimFast = false;
      P.wading = false;
      P.sprinting = false;
      P.posture = 'stand';
      P.emote = null;
      P.emoteT = 0;
      postureHoldT = 0;
      emoteHoldT = 0;
      P.dash = 0;
      wasWaterSkill = false;
      flyBoostWasActive = false;
      coyoteT = 0;
      jumpBuf = 0;
      dashBuf = 0;
      airTime = 0;
      groundYVel.y = 0;
      slideContactT = 0;
      lastSpaceTapT = -99;

      P.vy = Math.max(Number.isFinite(P.vy) ? P.vy : 0, FLY_TAKEOFF_VY);
      if (fromWater) {
        emitSplash(P.pos.x, WATER_Y, P.pos.z, 1.35, false);
        P.pos.y = Math.max(P.pos.y, WATER_Y + 0.35);
      }
      P.flyAlt = Math.max(0, P.pos.y - Math.max(terrH, WATER_Y));

      if (typeof onFlightTakeoff === 'function') {
        onFlightTakeoff(P.pos);
      }
      return true;
    }

    // Graceful manual flight exit -> natural air fall
    P.flying = false;
    P.flyBoost = false;
    P.flyAlt = 0;
    flyBoostWasActive = false;
    jumpBuf = 0;
    lastSpaceTapT = -99;
    airTime = 0.08;
    groundYVel.y = 0;
    if (typeof onFlightLand === 'function') {
      onFlightLand(P.pos);
    }
    return false;
  }

  /**
   * Unfurl or fold the Genshin-style Wind Glider cleanly (`P.gliding`, `P.glideBlend`).
   * Passing `force = true` safely lifts Kaito if called from ground (useful for QA hooks!).
   */
  function startGlide(force) {
    const wantGlide = typeof force === 'boolean' ? force : !P.gliding;
    if (!wantGlide) {
      P.gliding = false;
      return false;
    }
    if (P.dead || P.swimming || P.skyUlt > 0 || isExSkillActive()) return false;
    if (typeof isIndoor === 'function' && isIndoor()) return false;

    const terrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
    const surfY = Math.max(terrH, WATER_Y);
    const alt = P.pos.y - surfY;

    if (P.flying) {
      P.flying = false;
      P.flyBoost = false;
      P.flyAlt = 0;
      flyBoostWasActive = false;
      if (typeof onFlightLand === 'function') onFlightLand(P.pos);
    }

    if (force === true) {
      if (P.grounded || alt < 1.5) {
        const lift = Math.max(2.6, 2.6 - alt);
        P.pos.y += lift;
        prevPhysPos.y = currPhysPos.y = baseVisPos.y = visPos.y = P.pos.y;
        P.grounded = false;
        P.vy = 1.0;
        airTime = Math.max(airTime, 0.42);
      }
    } else if (P.grounded || P.plunging || alt <= 1.35) {
      return false;
    }

    P.gliding = true;
    P.plunging = false;
    P.sprinting = false;
    P.dash = 0;
    P.posture = 'stand';
    P.emote = null;
    P.emoteT = 0;
    postureHoldT = 0;
    emoteHoldT = 0;
    coyoteT = 0;
    jumpBuf = 0;
    dashBuf = 0;
    groundYVel.y = 0;
    return true;
  }

  /**
   * Initiate Genshin Impact Plunge Attack (`P.plunging`) from Wind Gliding, Flight, or high air!
   * Cancels glider, draws katana, dives rapidly at -22 m/s, and triggers onPlungeImpact on landing.
   */
  function triggerPlunge() {
    if (P.dead || P.swimming || P.plunging || P.skyUlt > 0 || isExSkillActive()) return false;
    const terrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
    const surfY = Math.max(terrH, WATER_Y);
    const alt = P.pos.y - surfY;
    if (!P.gliding && !P.flying && (P.grounded || alt <= 1.2)) return false;

    if (P.flying) {
      P.flying = false;
      P.flyBoost = false;
      P.flyAlt = 0;
      flyBoostWasActive = false;
      if (typeof onFlightLand === 'function') onFlightLand(P.pos);
    }

    P.gliding = false;
    P.plunging = true;
    P.grounded = false;
    P.sprinting = false;
    P.dash = 0;
    P.atk = 0;
    P.spin = 0;
    P.wave = 0;
    P.posture = 'stand';
    P.emote = null;
    P.emoteT = 0;
    postureHoldT = 0;
    emoteHoldT = 0;
    coyoteT = 0;
    jumpBuf = 0;
    dashBuf = 0;
    groundYVel.y = 0;
    P.vy = PLUNGE_DIVE_VY;
    P.vel.x *= 0.35;
    P.vel.z *= 0.35;
    P.speed = Math.hypot(P.vel.x, P.vel.z);
    P.inv = Math.max(P.inv || 0, 0.45);
    if (swordState !== 'drawn') drawSword(true);
    return true;
  }

  function reset() {
    const wasFlying = !!P.flying;
    prevPhysPos.x = currPhysPos.x = baseVisPos.x = visPos.x = P.pos.x;
    prevPhysPos.y = currPhysPos.y = baseVisPos.y = visPos.y = P.pos.y;
    prevPhysPos.z = currPhysPos.z = baseVisPos.z = visPos.z = P.pos.z;
    physAccum = 0;
    inputTime = 0;
    moveSteppedThisFrame = false;
    strideDistance = 0;
    justTeleported = true;
    prevVrmRootPos.init = false;
    groundYVel.y = 0;
    slideNx = 0;
    slideNz = 0;
    slideContactT = 0;

    const safeFace = Number.isFinite(P.face) ? P.face : 0;
    P.face = safeFace;
    P.faceT = safeFace;
    prevPhysFace = currPhysFace = interpFace = postMoveFace = visFace = prevFaceForTurn = safeFace;
    smoothTurn = 0;
    turnRateSm = 0;
    turnRateVel.v = 0;
    prevFwdSpeed = 0;
    accelFwdSm = 0;
    accelFwdVel.v = 0;
    recentFastT = 0;
    brakeImpulse = 0;
    brakeW = 0;
    brakeVel.v = 0;
    headLookYawSm = 0;
    headLookVel.y = 0;

    exPrevSkillId = null;
    exPrevSkillT = 0;
    exElapsedSim = 0;
    exBlinkHasPath = false;
    exBlinkArrived = false;
    exBlinkWaterSplashDone = false;
    exWasActiveAnim = false;
    exLiftYSm = 0;
    exLiftVel.y = 0;
    peakExLiftY = 0;
    exSpinYawSm = 0;
    exCamDistTarget = 0;
    exCamFovTarget = 0;
    exCamDistOff = 0;
    exCamFovOff = 0;
    exCamVel.dist = 0;
    exCamVel.fov = 0;
    exCamLookH = null;
    exExprBlink = 0;
    exExprAngry = 0;
    exExprJoy = 0;
    exExprShout = 0;
    P.exSkill = null;
    P.exSkillT = 0;
    P.exSkillDur = 0;

    airTime = 0;
    landImpulse = 0;
    jumpTakeoffT = 0;
    landImpactW = 0;
    waterHopCd = 0;
    wasWaterSkill = false;
    coyoteT = 0;
    jumpBuf = 0;
    dashBuf = 0;
    postureHoldT = 0;
    emoteHoldT = 0;
    lastActionMode = null;
    lastActionT = 0;
    lastActionCrawlSpeed = 0;
    actionCamLookH = 1.22;
    actFistL = 0.16;
    actFistR = 0.16;
    actExprBlink = 0;
    actExprJoy = 0;
    actExprAngry = 0;
    lastAtkUnarmed = false;
    lastAtkP = 1;
    prevUnarmedAtkActive = false;
    prevUnarmedCombo = -1;
    unarmedStepT = 0;
    unarmedStepSp = 0;
    spaceWasDown = !!keys.Space;
    shiftWasDown = !!(keys.ShiftLeft || keys.ShiftRight);
    fWasDown = !!keys.KeyF;
    if (keys._fTap) keys._fTap = false;
    if (keys._spaceTap) keys._spaceTap = false;
    lastSpaceTapT = -99;
    flyBoostWasActive = false;
    perfectDodgeCd = 0;
    perfectDodgeFlash = 0;

    P.flying = false;
    P.flyBoost = false;
    P.flyAlt = 0;
    P.gliding = false;
    P.glideBlend = 0;
    P.plunging = false;
    P.sprinting = false;
    lastStrideHalf = 0;
    P.posture = 'stand';
    P.emote = null;
    P.emoteT = 0;
    P.crawlPh = 0;
    P.postureW = 0;
    P.unarmedAtk = false;
    if (wasFlying && typeof onFlightLand === 'function') {
      onFlightLand(P.pos);
    }

    const h = sampleSmoothTerrainH(P.pos.x, P.pos.z);
    waterDepth = WATER_Y - h;
    P.waterDepth = Math.max(0, waterDepth);
    if (waterDepth <= SWIM_EXIT) {
      P.swimming = false;
    } else if (waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y - 0.35) {
      P.swimming = true;
    }
    P.wading = !P.swimming && waterDepth > WADE_ENTER && waterDepth <= SWIM_ENTER && P.pos.y <= WATER_Y + 0.18;
    P.swimFast = false;
    coyoteT = (!P.swimming && P.grounded) ? COYOTE_TIME : 0;

    W.wIdle = P.swimming ? 0 : 1;
    W.wWalk = W.wRun = W.wSprint = W.wAir = W.wLand = 0;
    W.wSwim = P.swimming ? 1 : 0;
    W.wSwimMove = W.wSwimFast = W.wWade = 0;
    W.wFly = W.wFlyMove = W.wFlyBoost = W.wGlide = W.wPlunge = 0;
    W.wDash = W.wAtk = W.wSpin = W.wWave = W.wUlt = W.wSkyUlt = W.wExSkill = W.wPosture = 0;
    lastSpinP = 1;
    lastWaveP = 1;
    lastUltP = 1;
    lastSkyUltP = 1;
    skyUltActivePrev = false;
    skyUltStartedFlying = false;
    skyUltStartY = 0;
    skyUltApexY = 0;
    skyUltFromWater = false;

    for (let i = 0; i < AP_KEYS.length; i++) {
      poseVel[AP_KEYS[i]] = 0;
    }
    camLookVel.x = camLookVel.y = camLookVel.z = 0;
    camDistVel.d = 0;
    camYClearance = 0;
    giantFrame = giantClose = 0;
    flyCamDistOff = 0;
    flyCamVel.d = 0;
    glideCamDistOff = 0;
    glideCamVel.d = 0;
    ultCamDistOff = ultCamYawOff = ultCamPitchOff = ultCamLookYOff = 0;
    ultCamVel.dist = ultCamVel.yaw = ultCamVel.pitch = ultCamVel.lookY = 0;
    cutInBlend = 0;
    cutInOrbitSign = -1;
    lastBurstWasSky = false;

    if (hero && hero.glider && hero.glider.root) {
      hero.glider.root.visible = false;
    }

    if (hero && hero.root) {
      hero.root.position.set(visPos.x, visPos.y, visPos.z);
      hero.root.rotation.y = visFace;
    }
    if (CAM && CAM.look) {
      const landLookH = lerp(0.96, 1.42, clamp((CAM.dist - 2.0) / 4.5, 0, 1));
      const targetLookY = lerp(visPos.y + landLookH, WATER_Y + 0.36, W.wSwim);
      CAM.look.set(visPos.x, targetLookY, visPos.z);
    }

    waterCombatSwordOverride = false;
    if (isPlayerSwimming()) {
      sheathSword(true);
    } else {
      syncSwordPlayerFields();
      syncHeroMounts();
    }
  }

  /* ============================================================================
   * 0.5. SWORD SHEATH / DRAW ("RÚT / CẤT KIẾM") STATE MACHINE & SOCKET SYNC
   * ============================================================================ */
  function isPlayerSwimming() {
    return !!(P.swimming || P.swim);
  }

  function isExSkillActive() {
    return !!(P.exSkill && P.exSkillT > 0);
  }

  function isCombatSkillActive() {
    return (P.atk > 0) || (P.spin > 0) || (P.wave > 0) || (P.ult > 0) || (P.skyUlt > 0) || isExSkillActive();
  }
  const isCombatBusy = isCombatSkillActive;

  function isSwordCombatSkillActive() {
    return ((P.atk > 0) && !P.unarmedAtk) || (P.spin > 0) || (P.wave > 0) || (P.ult > 0) || (P.skyUlt > 0) || isExSkillActive();
  }
  const isSwordCombatBusy = isSwordCombatSkillActive;

  function setWalkMode(enabled) {
    P.walkMode = !!enabled;
    return P.walkMode;
  }

  function toggleWalkMode(force) {
    P.walkMode = typeof force === 'boolean' ? force : !P.walkMode;
    return P.walkMode;
  }

  function isWalkMode() {
    return !!P.walkMode;
  }

  function setPosture(name) {
    if (typeof name !== 'string' || KAITO_POSTURES.indexOf(name) === -1) return false;
    if (name === 'stand') {
      P.posture = 'stand';
      postureHoldT = 0;
      return true;
    }
    if (P.posture === name) {
      P.posture = 'stand';
      postureHoldT = 0;
      return true;
    }
    if (P.dead || P.flying || P.gliding || P.plunging || P.swimming || isCombatBusy() || P.dash > 0) {
      return false;
    }
    P.emote = null;
    P.emoteT = 0;
    emoteHoldT = 0;
    P.sprinting = false;
    P.posture = name;
    postureHoldT = 0;
    lastActionMode = name;
    lastActionT = 0;
    return true;
  }

  function getPosture() {
    return P.posture || 'stand';
  }

  function isPostureActive() {
    return (P.posture !== 'stand') || !!P.emote || (Number.isFinite(P.postureW) && P.postureW > 0.05);
  }

  function setEmote(name) {
    if (name === null || name === undefined || name === '') {
      P.emote = null;
      P.emoteT = 0;
      emoteHoldT = 0;
      return true;
    }
    if (typeof name !== 'string' || KAITO_EMOTES.indexOf(name) === -1) return false;
    if (P.dead || P.flying || P.gliding || P.plunging || P.swimming || isCombatBusy() || P.dash > 0) {
      return false;
    }
    P.posture = 'stand';
    postureHoldT = 0;
    P.sprinting = false;
    P.emote = name;
    P.emoteT = 0;
    emoteHoldT = 0;
    lastActionMode = name;
    lastActionT = 0;
    return true;
  }

  function getEmote() {
    return P.emote || null;
  }

  function triggerJump() {
    if (P.dead || P.flying || P.plunging || P.skyUlt > 0 || P.ult > 0 || isExSkillActive()) return false;
    if (P.gliding) {
      P.gliding = false;
      return true;
    }
    if (P.posture !== 'stand') {
      P.posture = 'stand';
      postureHoldT = 0;
    }
    if (P.emote) {
      P.emote = null;
      P.emoteT = 0;
      emoteHoldT = 0;
    }
    jumpBuf = JUMP_BUFFER;
    return true;
  }

  function getLocomotionState() {
    _locoState.posture = P.posture || 'stand';
    _locoState.emote = P.emote || null;
    _locoState.emoteT = Number.isFinite(P.emoteT) ? P.emoteT : 0;
    _locoState.postureW = Number.isFinite(P.postureW) ? P.postureW : 0;
    _locoState.walkMode = !!P.walkMode;
    _locoState.sprinting = !!P.sprinting;
    _locoState.flying = !!P.flying;
    _locoState.gliding = !!P.gliding;
    _locoState.glideBlend = Number.isFinite(P.glideBlend) ? P.glideBlend : 0;
    _locoState.plunging = !!P.plunging;
    _locoState.swimming = !!P.swimming;
    _locoState.grounded = !!P.grounded;
    _locoState.speed = Number.isFinite(P.speed) ? P.speed : 0;
    _locoState.crawlPh = Number.isFinite(P.crawlPh) ? P.crawlPh : 0;
    _locoState.unarmedAtk = !!P.unarmedAtk;
    _locoState.swordDrawn = !!P.swordDrawn;
    _locoState.exSkill = isExSkillActive() ? P.exSkill : null;
    _locoState.exSkillT = isExSkillActive() ? P.exSkillT : 0;
    _locoState.turnRate = Number.isFinite(turnRateSm) ? turnRateSm : 0;
    _locoState.accelFwd = Number.isFinite(accelFwdSm) ? accelFwdSm : 0;
    _locoState.brakeW = Number.isFinite(brakeW) ? brakeW : 0;
    return _locoState;
  }

  function syncSwordPlayerFields() {
    let drawT = 0;
    if (swordState === 'drawn') {
      drawT = 1;
    } else if (swordState === 'drawing') {
      drawT = clamp(swordT / SWORD_DRAW_DUR, 0, 1);
    } else if (swordState === 'sheathing') {
      drawT = 1 - clamp(swordT / SWORD_SHEATH_DUR, 0, 1);
    }
    P.swordState = swordState;
    P.swordDrawT = drawT;
    P.swordDrawn = (swordState === 'drawn') || (swordState === 'drawing' && swordMountedInHand);
  }

  const _activeMounts = { sayaMount: null, handMount: null };
  function resolveActiveMounts() {
    const V = typeof getVRM === 'function' ? getVRM() : null;
    const A = typeof getAvatar === 'function' ? getAvatar() : null;
    const M = V || A;
    const useModel = !!(M && hero && hero.vrmWrap && hero.vrmWrap.visible);
    _activeMounts.sayaMount = useModel ? (M.sayaMount || null) : (hero && hero.procSayaMount ? hero.procSayaMount : null);
    _activeMounts.handMount = useModel ? (M.swordMount || null) : (hero && hero.procSwordMount ? hero.procSwordMount : null);
    return _activeMounts;
  }

  function getSwordEventWorldPos(anchorKind) {
    let obj = null;
    if (anchorKind === 'tip') {
      obj = (hero && hero.tip) || (hero && hero.sword) || null;
    } else if (anchorKind === 'mouth') {
      const activeSaya = resolveActiveMounts().sayaMount;
      obj = (hero && hero.base) || activeSaya || (hero && hero.scabbard) || (hero && hero.sword) || null;
    } else {
      obj = (hero && hero.base) || (hero && hero.tip) || (hero && hero.sword) || null;
    }

    if (obj && typeof obj.getWorldPosition === 'function' && typeof _swordFxPos.set === 'function') {
      if (hero && hero.root && typeof hero.root.updateMatrixWorld === 'function') {
        hero.root.updateMatrixWorld(true);
      }
      obj.getWorldPosition(_swordFxPos);
      if (Number.isFinite(_swordFxPos.x) && Number.isFinite(_swordFxPos.y) && Number.isFinite(_swordFxPos.z)) {
        return _swordFxPos;
      }
    }

    const fx = Number.isFinite(visPos.x) ? visPos.x : (P.pos ? P.pos.x : 0);
    const fy = (Number.isFinite(visPos.y) ? visPos.y : (P.pos ? P.pos.y : 0)) + (anchorKind === 'tip' ? 1.18 : 1.02);
    const fz = Number.isFinite(visPos.z) ? visPos.z : (P.pos ? P.pos.z : 0);
    if (typeof _swordFxPos.set === 'function') {
      _swordFxPos.set(fx, fy, fz);
    } else {
      _swordFxPos.x = fx;
      _swordFxPos.y = fy;
      _swordFxPos.z = fz;
    }
    return _swordFxPos;
  }

  function fireSwordEvent(type, anchorKind) {
    if (typeof onSwordEvent !== 'function') return;
    onSwordEvent(type, getSwordEventWorldPos(anchorKind || 'base'));
  }

  /**
   * Immediately reconcile hero.scabbard onto active sayaMount AND hero.sword onto active
   * sayaMount or swordMount while preserving current slide/hand-lock offsets.
   * Called every frame AND externally by HTML on setHeroMode() / VRM load!
   */
  function syncHeroMounts() {
    if (!hero) return;
    const mounts = resolveActiveMounts();
    const activeSayaMount = mounts.sayaMount;
    const activeHandMount = mounts.handMount;

    // 1. Always keep crafted curved scabbard locked cleanly onto active left-hip sayaMount
    if (hero.scabbard && activeSayaMount && typeof activeSayaMount.add === 'function') {
      if (hero.scabbard.parent !== activeSayaMount) {
        activeSayaMount.add(hero.scabbard);
      }
      if (hero.scabbard.position && typeof hero.scabbard.position.set === 'function') {
        hero.scabbard.position.set(0, 0, 0);
      }
      if (hero.scabbard.rotation && typeof hero.scabbard.rotation.set === 'function') {
        hero.scabbard.rotation.set(0, 0, 0);
      }
      if (hero.scabbard.scale && typeof hero.scabbard.scale.set === 'function') {
        hero.scabbard.scale.set(1, 1, 1);
      }
    }

    // 2. Reconcile hero.sword between left-hip sayaMount and right-hand swordMount
    if (!hero.sword) return;
    const wantHand = !!(swordMountedInHand || waterCombatSwordOverride);
    const targetMount = wantHand
      ? (activeHandMount || activeSayaMount)
      : (activeSayaMount || activeHandMount);

    if (targetMount && hero.sword.parent !== targetMount && typeof targetMount.add === 'function') {
      targetMount.add(hero.sword);
    }

    if (hero.sword.position && typeof hero.sword.position.set === 'function') {
      if (!wantHand) {
        // Physically slides along local -Y inside curved saya
        const sy = Number.isFinite(swordSlideY) ? swordSlideY : 0;
        hero.sword.position.set(0, sy, 0);
      } else if (swordHandBlend > 0.0005) {
        // Smooth damped hilt-pull hand-lock settle (zero teleport pop on socket handoff!)
        const hb = clamp(swordHandBlend, 0, 1);
        hero.sword.position.set(-0.04 * hb, -0.10 * hb, 0.03 * hb);
      } else {
        hero.sword.position.set(0, 0, 0);
      }
    }

    if (hero.sword.rotation && typeof hero.sword.rotation.set === 'function') {
      if (wantHand && swordHandBlend > 0.0005) {
        const hb = clamp(swordHandBlend, 0, 1);
        hero.sword.rotation.set(0.12 * hb, -0.08 * hb, -0.14 * hb);
      } else {
        hero.sword.rotation.set(0, 0, 0);
      }
    }
  }

  function drawSword(instant = false) {
    if (P.dead || isPlayerSwimming()) return false;
    if (swordState === 'drawn') return false;

    if (instant) {
      const prevState = swordState;
      const shouldFireGlint = !glintFired;
      swordState = 'drawn';
      swordT = SWORD_DRAW_DUR;
      swordDrawnW = 1;
      swordMountedInHand = true;
      swordSlideY = 0;
      swordHandBlend = 0;
      glintFired = true;
      chiburiFired = false;
      sheathLockFired = false;
      syncSwordPlayerFields();
      syncHeroMounts();
      if (shouldFireGlint) fireSwordEvent('draw_glint', 'base');
      if (prevState !== 'drawn') fireSwordEvent('state_change', 'base');
      return true;
    }

    if (swordState === 'drawing') return false;

    // If cancelling sheathing while blade is still physically in right hand, swing straight back without teleporting to hip
    if (swordState === 'sheathing' && swordMountedInHand) {
      swordState = 'drawing';
      swordT = SWORD_DRAW_DUR * SWORD_DRAW_TRANSFER_P;
      swordMountedInHand = true;
      swordSlideY = 0;
      swordHandBlend = 0.25;
      glintFired = false;
      chiburiFired = false;
      sheathLockFired = false;
      syncSwordPlayerFields();
      syncHeroMounts();
      fireSwordEvent('state_change', 'base');
      return true;
    }

    swordState = 'drawing';
    swordT = 0;
    swordMountedInHand = false;
    swordSlideY = 0;
    swordHandBlend = 0;
    glintFired = false;
    chiburiFired = false;
    sheathLockFired = false;
    syncSwordPlayerFields();
    syncHeroMounts();
    fireSwordEvent('state_change', 'base');
    return true;
  }

  function sheathSword(instant = false) {
    if (swordState === 'sheathed') {
      swordMountedInHand = false;
      swordSlideY = 0;
      swordHandBlend = 0;
      syncSwordPlayerFields();
      syncHeroMounts();
      return false;
    }

    // Safely ignore manual sheath mid-attack/skill so player never breaks a combo or Wave 10 Ult!
    if (!instant && isCombatSkillActive()) return false;

    if (instant) {
      swordState = 'sheathed';
      swordT = 0;
      swordDrawnW = 0;
      swordMountedInHand = false;
      swordSlideY = 0;
      swordHandBlend = 0;
      glintFired = false;
      chiburiFired = false;
      sheathLockFired = false;
      waterCombatSwordOverride = false;
      syncSwordPlayerFields();
      syncHeroMounts();
      fireSwordEvent('state_change', 'mouth');
      return true;
    }

    if (swordState === 'sheathing') return false;

    // If cancelling draw before hand transfer (blade still sliding in saya), smoothly push back home
    if (swordState === 'drawing' && !swordMountedInHand) {
      const curSlideFrac = clamp(-swordSlideY / SWORD_SHEATH_SLIDE_DIST, 0, 1);
      const pMapped = lerp(SWORD_SHEATH_LOCK_P, SWORD_SHEATH_TRANSFER_P, curSlideFrac);
      swordState = 'sheathing';
      swordT = pMapped * SWORD_SHEATH_DUR;
      swordMountedInHand = false;
      swordHandBlend = 0;
      chiburiFired = true;
      sheathLockFired = false;
      glintFired = false;
      syncSwordPlayerFields();
      syncHeroMounts();
      fireSwordEvent('state_change', 'mouth');
      return true;
    }

    swordState = 'sheathing';
    swordT = 0;
    swordMountedInHand = true;
    swordSlideY = 0;
    swordHandBlend = 0;
    chiburiFired = false;
    sheathLockFired = false;
    glintFired = false;
    syncSwordPlayerFields();
    syncHeroMounts();
    fireSwordEvent('state_change', 'mouth');
    return true;
  }

  function toggleSword() {
    if (swordState === 'sheathed' || swordState === 'sheathing') {
      return drawSword(false);
    }
    return sheathSword(false);
  }

  function getSwordState() {
    let progress = 0;
    if (swordState === 'drawn') {
      progress = 1;
    } else if (swordState === 'drawing') {
      progress = clamp(swordT / SWORD_DRAW_DUR, 0, 1);
    } else if (swordState === 'sheathing') {
      progress = clamp(swordT / SWORD_SHEATH_DUR, 0, 1);
    }
    const inHand = !!(swordMountedInHand || waterCombatSwordOverride);
    return {
      state: swordState,
      drawn: (swordState === 'drawn') || (swordState === 'drawing' && swordMountedInHand),
      progress,
      mount: inHand ? 'hand' : 'saya',
      drawnWeight: swordDrawnW,
      hasScabbard: !!(hero && hero.scabbard)
    };
  }

  /** Advance sword draw/sheath state machine, handle swimming auto-sheath, and sync sockets. */
  function stepSwordState(dt) {
    const swimmingNow = isPlayerSwimming() && !P.flying && !(P.skyUlt > 0);
    const swordCombatNow = isSwordCombatSkillActive();

    // 1. Swimming auto-sheath into left-hip sayaMount (cleanly retires bare-blade backMount clipping!)
    if (swimmingNow) {
      if (!swordCombatNow) {
        waterCombatSwordOverride = false;
        if (swordState !== 'sheathed') {
          sheathSword(true);
        }
      } else {
        // Water-surface Hydro-Leap combat temporarily wields blade, returning cleanly to saya afterwards
        if (swordState !== 'sheathed') {
          sheathSword(true);
        }
        waterCombatSwordOverride = true;
      }
    } else {
      waterCombatSwordOverride = false;
      // Guarantee sword combat/Ult/Sky-Ult NEVER miss a frame, while unarmed punches keep sword cleanly sheathed in saya!
      if (swordCombatNow && !P.dead && swordState !== 'drawn') {
        drawSword(true);
      }
    }

    // 2. Step draw / sheath choreography & physical blade slide
    if (swordState === 'drawing') {
      if (dt > 0) swordT += dt;
      const p = clamp(swordT / SWORD_DRAW_DUR, 0, 1);

      if (p < SWORD_DRAW_TRANSFER_P) {
        swordMountedInHand = false;
        const slideU = smoothstep(SWORD_DRAW_SLIDE_START, SWORD_DRAW_TRANSFER_P, p);
        swordSlideY = -SWORD_SLIDE_DIST * slideU;
        swordHandBlend = 0;
        if (!glintFired && p >= SWORD_DRAW_GLINT_P) {
          glintFired = true;
          syncHeroMounts();
          fireSwordEvent('draw_glint', 'mouth');
        }
      } else {
        if (!glintFired) {
          glintFired = true;
          syncHeroMounts();
          fireSwordEvent('draw_glint', 'base');
        }
        swordMountedInHand = true;
        swordSlideY = 0;
        swordHandBlend = 1 - smoothstep(SWORD_DRAW_TRANSFER_P, SWORD_DRAW_SETTLE_END, p);
      }

      if (p >= 1) {
        swordState = 'drawn';
        swordT = SWORD_DRAW_DUR;
        swordMountedInHand = true;
        swordSlideY = 0;
        swordHandBlend = 0;
        syncSwordPlayerFields();
        syncHeroMounts();
        fireSwordEvent('state_change', 'base');
      }
    } else if (swordState === 'sheathing') {
      if (dt > 0) swordT += dt;
      const p = clamp(swordT / SWORD_SHEATH_DUR, 0, 1);

      if (p < SWORD_SHEATH_TRANSFER_P) {
        swordMountedInHand = true;
        swordSlideY = 0;
        swordHandBlend = 0;
        if (!chiburiFired && p >= SWORD_SHEATH_CHIBURI_P) {
          chiburiFired = true;
          syncHeroMounts();
          fireSwordEvent('chiburi', 'tip');
        }
      } else {
        if (!chiburiFired) {
          chiburiFired = true;
          syncHeroMounts();
          fireSwordEvent('chiburi', 'tip');
        }
        swordMountedInHand = false;
        swordHandBlend = 0;
        const insertU = smoothstep(SWORD_SHEATH_TRANSFER_P, SWORD_SHEATH_LOCK_P, p);
        swordSlideY = -SWORD_SHEATH_SLIDE_DIST * (1 - insertU);
        if (!sheathLockFired && p >= SWORD_SHEATH_LOCK_P) {
          sheathLockFired = true;
          swordSlideY = 0;
          syncHeroMounts();
          fireSwordEvent('sheath_lock', 'mouth');
        }
      }

      if (p >= 1) {
        swordState = 'sheathed';
        swordT = 0;
        swordMountedInHand = false;
        swordSlideY = 0;
        swordHandBlend = 0;
        syncSwordPlayerFields();
        syncHeroMounts();
        fireSwordEvent('state_change', 'mouth');
      }
    } else if (swordState === 'drawn') {
      swordMountedInHand = true;
      swordSlideY = 0;
      swordHandBlend = 0;
    } else {
      swordMountedInHand = false;
      swordSlideY = 0;
      swordHandBlend = 0;
    }

    // 3. Smoothly damp swordDrawnW (0 = relaxed unarmed right arm, 1 = combat-ready katana carry)
    let drawnTarget = 0;
    if (waterCombatSwordOverride || swordState === 'drawn') {
      drawnTarget = 1;
    } else if (swordState === 'drawing') {
      const p = clamp(swordT / SWORD_DRAW_DUR, 0, 1);
      drawnTarget = p > 0.25 ? 1 : 0;
    } else if (swordState === 'sheathing') {
      const p = clamp(swordT / SWORD_SHEATH_DUR, 0, 1);
      drawnTarget = p > 0.65 ? 0 : 1;
    }
    if (dt > 0) {
      swordDrawnW = clamp(damp(swordDrawnW, drawnTarget, 9, dt), 0, 1);
    } else {
      swordDrawnW = drawnTarget;
    }

    syncSwordPlayerFields();
    syncHeroMounts();
  }

  // Reconcile initial startup mounts immediately (sheathed cleanly in left-hip saya by default)
  syncSwordPlayerFields();
  syncHeroMounts();

  /**
   * Single deterministic 120Hz physics integration sub-step.
   */
  function stepPhysics(dt, t, rawDx, rawDz, ml, shiftDown, spaceDown, descendDown) {
    // Capture previous physics state before advancing for exact alpha interpolation
    prevPhysPos.x = P.pos.x;
    prevPhysPos.y = P.pos.y;
    prevPhysPos.z = P.pos.z;
    prevPhysFace = P.face;

    // Cooldowns & timers
    if (P.cd) {
      for (let i = 0; i < P.cd.length; i++) {
        if (P.cd[i] > 0) P.cd[i] = Math.max(0, P.cd[i] - dt);
      }
    }
    if (P.inv > 0) P.inv = Math.max(0, P.inv - dt);
    if (waterHopCd > 0) waterHopCd = Math.max(0, waterHopCd - dt);
    if (perfectDodgeCd > 0) perfectDodgeCd = Math.max(0, perfectDodgeCd - dt);
    if (P.perfectDodgeT > 0) {
      P.perfectDodgeT = Math.max(0, P.perfectDodgeT - dt);
      if (P.perfectDodgeT === 0) P.counterReady = false;
    }
    if (slideContactT > 0) slideContactT = Math.max(0, slideContactT - dt);
    if (jumpTakeoffT > 0) jumpTakeoffT = Math.max(0, jumpTakeoffT - dt);
    if (landImpactW > 0) landImpactW = Math.max(0, landImpactW - dt * 3.8);

    // Track posture / emote elapsed timers & responsive auto-cancel rules
    if (P.posture !== 'stand') {
      postureHoldT += dt;
    } else {
      postureHoldT = 0;
    }
    if (P.emote) {
      emoteHoldT += dt;
      P.emoteT += dt;
    } else {
      emoteHoldT = 0;
      P.emoteT = 0;
    }

    // Cancel posture/emote cleanly on combat, dash, flight, swimming, or death
    const exActiveNow = isExSkillActive();
    const exIdNow = exActiveNow ? P.exSkill : null;
    const exMetaNow = exIdNow && KAITO_EXTRA_SKILL_MAP ? KAITO_EXTRA_SKILL_MAP[exIdNow] : null;
    const exDurNow = Math.max(0.01, (P.exSkillDur > 0 ? P.exSkillDur : (exMetaNow ? exMetaNow.dur : 0.85)));
    if (exActiveNow) {
      exElapsedSim = clamp(exElapsedSim + dt, 0, exDurNow);
    }
    const exStepU = exActiveNow ? clamp(exElapsedSim / exDurNow, 0, 1) : 1;

    if (P.dead || P.flying || P.swimming || isCombatBusy() || P.dash > 0) {
      if (P.posture !== 'stand') {
        P.posture = 'stand';
        postureHoldT = 0;
      }
      if (P.emote) {
        P.emote = null;
        P.emoteT = 0;
        emoteHoldT = 0;
      }
    } else {
      // Pressing Space or Shift cancels crawl/sit/lie/sleep/emote smoothly back to stand
      if ((spaceDown || shiftDown) && (P.posture !== 'stand' || P.emote)) {
        P.posture = 'stand';
        postureHoldT = 0;
        P.emote = null;
        P.emoteT = 0;
        emoteHoldT = 0;
      }
      // Pressing WASD cancels sit/lie/sleep & emotes after 0.12s grace (crawl USES WASD to move!)
      if (ml > 0.1) {
        if ((P.posture === 'sit' || P.posture === 'lie' || P.posture === 'sleep') && postureHoldT >= POSTURE_INPUT_GRACE) {
          P.posture = 'stand';
          postureHoldT = 0;
        }
        if (P.emote && emoteHoldT >= POSTURE_INPUT_GRACE) {
          P.emote = null;
          P.emoteT = 0;
          emoteHoldT = 0;
        }
      }
    }

    // If actively sliding against a tree/wall and pushing into it, project desired move input onto tangent
    let dx = rawDx;
    let dz = rawDz;
    if (ml > 0.0001 && slideContactT > 0) {
      const inDot = dx * slideNx + dz * slideNz;
      if (inDot < 0) {
        const tx = dx - inDot * slideNx;
        const tz = dz - inDot * slideNz;
        const tLen = Math.hypot(tx, tz);
        if (tLen > 0.14) {
          // Maintain smooth tangential glide speed along curved trunks/walls
          const glideGain = clamp(1.0 / tLen, 1.0, 1.35);
          dx = tx * glideGain;
          dz = tz * glideGain;
          const nLen = Math.hypot(dx, dz);
          if (nLen > 1.0) {
            dx /= nLen;
            dz /= nLen;
          }
        } else {
          dx = tx;
          dz = tz;
        }
      }
    }

    // Evaluate smooth water depth at current position BEFORE motion
    const prevSwimming = P.swimming;
    const terrainH0 = sampleSmoothTerrainH(P.pos.x, P.pos.z);
    waterDepth = WATER_Y - terrainH0;
    P.waterDepth = Math.max(0, waterDepth);

    // Handle clean exit/landing on the exact sub-step P.skyUlt completes
    if (!(P.skyUlt > 0) && skyUltActivePrev) {
      skyUltActivePrev = false;
      const exitTerrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
      const exitWd = WATER_Y - exitTerrH;
      const exitSurfY = Math.max(exitTerrH, WATER_Y);
      waterDepth = exitWd;
      P.waterDepth = Math.max(0, exitWd);
      if (skyUltStartedFlying) {
        P.flying = true;
        P.flyBoost = false;
        P.grounded = false;
        P.swimming = false;
        P.wading = false;
        P.vy = clamp(P.vy, -4, 4);
        if (P.pos.y < exitSurfY + FLY_MIN_HOVER_CLEARANCE) {
          P.pos.y = exitSurfY + FLY_MIN_HOVER_CLEARANCE;
        }
        P.flyAlt = Math.max(0, P.pos.y - exitSurfY);
      } else {
        P.flying = false;
        P.flyBoost = false;
        P.flyAlt = 0;
        flyBoostWasActive = false;
        if (exitWd > SWIM_ENTER) {
          P.swimming = true;
          P.swimFast = false;
          P.grounded = false;
          P.wading = false;
          P.pos.y = Math.min(P.pos.y, WATER_Y - 0.35);
          P.vy = Math.min(0, P.vy * 0.25);
          coyoteT = 0;
          airTime = 0;
          groundYVel.y = 0;
          emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.95, false);
        } else if (P.pos.y <= exitTerrH + 0.95) {
          P.pos.y = exitTerrH;
          P.vy = 0;
          P.grounded = true;
          P.swimming = false;
          coyoteT = COYOTE_TIME;
          airTime = 0;
          groundYVel.y = 0;
          landImpulse = Math.max(landImpulse, 0.42);
          P.wading = exitWd > WADE_ENTER && exitWd <= SWIM_ENTER;
          if (P.wading) {
            emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.65, false);
          }
        } else {
          P.grounded = false;
          P.swimming = false;
          airTime = 0.10;
          groundYVel.y = 0;
        }
      }
    }

    // Swimming state transitions with clean shoreline hysteresis (enter > 0.85, exit <= 0.78)
    if (!P.flying && !(P.skyUlt > 0)) {
      if (!P.swimming) {
        if (waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y - 0.35 && P.vy <= 0.5) {
          P.swimming = true;
          P.grounded = false;
          P.dash = 0; // cancel land dash smoothly into water glide
          coyoteT = 0;
          dashBuf = 0;
          groundYVel.y = 0;
          const entryImpact = clamp(Math.abs(P.vy) / 10, 0.35, 1.45);
          emitSplash(P.pos.x, WATER_Y, P.pos.z, entryImpact, false);
          P.vy *= 0.32; // water entry drag cushions fall
        }
      } else if (waterDepth <= SWIM_EXIT) {
        P.swimming = false;
        P.swimFast = false;
        groundYVel.y = 0;
        emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.45, false);
      }
    }

    if (P.skyUlt > 0) {
      /* ---------- SKY-BURST ULTIMATE ("TINH VÂN THIÊN GIÁNG") 120Hz AERIAL PHYSICS ---------- */
      const skyDur = Math.max(0.01, P.skyUltDur || SKY_ULT_DEFAULT_DUR);
      const skyU = clamp(1 - P.skyUlt / skyDur, 0, 1);

      if (!skyUltActivePrev) {
        skyUltActivePrev = true;
        skyUltStartedFlying = !!P.flying;
        const startSurfY = Math.max(terrainH0, WATER_Y);
        skyUltFromWater = !!(P.swimming || P.wading || (waterDepth > WADE_ENTER && P.pos.y <= WATER_Y + 0.35));
        skyUltStartY = skyUltStartedFlying ? P.pos.y : Math.max(P.pos.y, startSurfY);
        const liftH = skyUltStartedFlying ? 4.5 : 13.0;
        skyUltApexY = Math.min(startSurfY + MAX_FLIGHT_ALT, skyUltStartY + liftH);
        if (skyUltFromWater) {
          emitSplash(P.pos.x, WATER_Y, P.pos.z, 1.55, false);
          P.pos.y = Math.max(P.pos.y, WATER_Y + 0.35);
        }
      }

      P.grounded = false;
      P.swimming = false;
      P.swimFast = false;
      P.wading = false;
      P.dash = 0;
      P.flyBoost = false;
      wasWaterSkill = false;
      coyoteT = 0;
      jumpBuf = 0;
      dashBuf = 0;
      airTime = 0;
      groundYVel.y = 0;

      // Gentle combat stamina regen while channeling celestial power
      P.st = Math.min(100, (Number.isFinite(P.st) ? P.st : 0) + dt * 4.0);

      // Horizontal lunge during Starfall Cleave (u = 0.50 -> 0.64), facing stays locked to P.face
      const skyLunge = skyU >= 0.50 && skyU <= 0.64 ? Math.sin(((skyU - 0.50) / 0.14) * Math.PI) : 0;
      const fxS = Math.sin(P.face);
      const fzS = Math.cos(P.face);
      const targetVx = fxS * skyLunge * 5.8 + dx * (skyU > 0.78 ? 3.5 : 0.45);
      const targetVz = fzS * skyLunge * 5.8 + dz * (skyU > 0.78 ? 3.5 : 0.45);
      P.vel.x = damp(P.vel.x, targetVx, 12.0, dt);
      P.vel.z = damp(P.vel.z, targetVz, 12.0, dt);
      P.pos.x += P.vel.x * dt;
      P.pos.z += P.vel.z * dt;
      P.speed = Math.hypot(P.vel.x, P.vel.z);

      // Altitude-aware collision: soar freely above trees/walls when > 5.5m
      const preAltS = Math.max(0, P.pos.y - Math.max(terrainH0, WATER_Y));
      if (preAltS <= FLY_COLLIDE_ALT) {
        resolveCollisionSlide();
      } else {
        slideContactT = 0;
      }

      // Sample terrain & surface at new XZ
      const terrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
      waterDepth = WATER_Y - terrH;
      P.waterDepth = Math.max(0, waterDepth);
      const surfaceY = Math.max(terrH, WATER_Y);
      const ceilingY = surfaceY + MAX_FLIGHT_ALT;
      const landTargetY = waterDepth > SWIM_ENTER ? (WATER_Y - 0.35) : terrH;

      // 3-Act Vertical Choreography:
      //   u = 0.00 -> 0.34: Punchy rocket ease-out ascent (+13m from ground / +4.5m if already flying; >= +6m by t = 0.34s!)
      //   u = 0.34 -> 0.64: Hover apex during Heaven-Pointing Sword Raise (+0.45m) -> Starfall Cleave dip (-1.25m)
      //   u = 0.64 -> 1.00: Stay hovering if already flying, OR smoothly descend to graceful touchdown (u = 0.70 -> 0.98)
      const launchN = clamp(skyU / 0.34, 0, 1);
      const riseT = 1.0 - ((1.0 - launchN) ** 2.35);
      const raiseLift = smoothstep(0.32, 0.48, skyU) * (1 - smoothstep(0.50, 0.60, skyU)) * 0.45;
      const cleaveDip = smoothstep(0.50, 0.62, skyU) * (1 - smoothstep(0.66, 0.76, skyU)) * (-1.25);
      const hoverApexY = Math.min(ceilingY, Math.max(skyUltApexY, surfaceY + 4.5));
      const ascentHoverY = lerp(skyUltStartY, hoverApexY, riseT) + raiseLift + cleaveDip;

      let targetY;
      if (skyUltStartedFlying) {
        const settleFlyY = clamp(hoverApexY - 1.2, surfaceY + 1.8, ceilingY);
        targetY = lerp(ascentHoverY, settleFlyY, smoothstep(0.74, 1.0, skyU));
      } else {
        const descendT = smoothstep(0.70, 0.98, skyU);
        targetY = lerp(ascentHoverY, landTargetY, descendT);
      }

      const prevY = P.pos.y;
      const minY = waterDepth > SWIM_ENTER ? (WATER_Y - SWIM_FLOAT_OFFSET) : terrH;
      const nextY = clamp(damp(prevY, targetY, 24.0, dt), minY, ceilingY);
      P.pos.y = nextY;
      P.vy = clamp((nextY - prevY) / dt, -34, 34);
      P.flyAlt = Math.max(0, P.pos.y - surfaceY);
    } else if (P.flying) {
      /* ---------- 3D ANIME FREE FLIGHT ("PHI THIÊN AETHER") MODE ---------- */
      P.swimming = false;
      P.swimFast = false;
      P.wading = false;
      P.grounded = false;
      P.dash = 0;
      wasWaterSkill = false;
      coyoteT = 0;
      dashBuf = 0;
      jumpBuf = 0;
      airTime = 0;

      const flySkillActive = P.atk > 0 || P.spin > 0 || P.wave > 0 || P.ult > 0 || exActiveNow;
      const wantsVert = (spaceDown ? 1 : 0) - (descendDown ? 1 : 0);

      // Sky-Boost (Shift) with low-stamina hysteresis; hovering & normal cruising cost 0 stamina and gently regen!
      const wantsBoost = !flySkillActive && shiftDown && (ml > 0.1 || wantsVert !== 0);
      const curSt = Number.isFinite(P.st) ? P.st : 0;
      if (wantsBoost && (P.flyBoost ? curSt > 1.5 : curSt > 10.0)) {
        P.flyBoost = true;
        P.st = Math.max(0, curSt - dt * 11.5);
      } else {
        P.flyBoost = false;
        const regenRate = flySkillActive ? 4.0 : 10.0;
        P.st = Math.min(100, curSt + dt * regenRate);
      }

      if (P.flyBoost && !flyBoostWasActive) {
        let dirX = ml > 0.1 ? rawDx : Math.sin(P.face);
        let dirZ = ml > 0.1 ? rawDz : Math.cos(P.face);
        let dirY = wantsVert > 0 ? 0.55 : wantsVert < 0 ? -0.55 : clamp((P.vy || 0) / FLY_BOOST_SPEED, -0.45, 0.45);
        if (ml <= 0.1 && wantsVert !== 0) {
          dirX *= 0.25;
          dirZ *= 0.25;
          dirY = wantsVert > 0 ? 1.0 : -1.0;
        }
        const dLen = Math.hypot(dirX, dirY, dirZ) || 1;
        _flyDir.x = dirX / dLen;
        _flyDir.y = dirY / dLen;
        _flyDir.z = dirZ / dLen;
        if (typeof onFlightBoost === 'function') {
          onFlightBoost(P.pos, _flyDir);
        }
      }
      flyBoostWasActive = P.flyBoost;

      // Silky 3D horizontal velocity relative to CAM.yaw (+ mid-air combat / Ult / Extra Skills support!)
      let blinkFlyWarping = false;
      if (exActiveNow && exIdNow === 'blinkSlash' && exBlinkHasPath && exStepU >= 0.16 && exStepU <= 0.38) {
        blinkFlyWarping = true;
        const bFrac = clamp((exStepU - 0.16) / 0.22, 0, 1);
        const bEase = bFrac * bFrac * (3 - 2 * bFrac);
        P.pos.x = lerp(exStartCache.x, exEndCache.x, bEase);
        P.pos.z = lerp(exStartCache.z, exEndCache.z, bEase);
        P.vel.x = (P.pos.x - prevPhysPos.x) / dt;
        P.vel.z = (P.pos.z - prevPhysPos.z) / dt;
      } else if (exActiveNow && exIdNow === 'blinkSlash' && exBlinkHasPath && exStepU > 0.38 && !exBlinkArrived) {
        exBlinkArrived = true;
        if (Math.hypot(exEndCache.x - P.pos.x, exEndCache.z - P.pos.z) < 0.85) {
          P.pos.x = exEndCache.x;
          P.pos.z = exEndCache.z;
        }
        P.vel.x = 0;
        P.vel.z = 0;
      } else if (exActiveNow) {
        const exFlySp = (exIdNow === 'phoenixSpin' || exIdNow === 'frostLotus') ? 3.2 : 1.0;
        P.vel.x = damp(P.vel.x, dx * exFlySp, 11.0, dt);
        P.vel.z = damp(P.vel.z, dz * exFlySp, 11.0, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      } else if (P.ult > 0) {
        const ultP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
        const lunge = ultP >= 0.42 && ultP <= 0.62 ? Math.sin(((ultP - 0.42) / 0.20) * Math.PI) : 0;
        const fxU = Math.sin(P.face);
        const fzU = Math.cos(P.face);
        const targetVx = fxU * lunge * 6.4 + dx * (ultP > 0.74 ? 4.5 : 0.85);
        const targetVz = fzU * lunge * 6.4 + dz * (ultP > 0.74 ? 4.5 : 0.85);
        P.vel.x = damp(P.vel.x, targetVx, 12.0, dt);
        P.vel.z = damp(P.vel.z, targetVz, 12.0, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      } else if (P.atk > 0 || P.spin > 0 || P.wave > 0) {
        const combatSp = P.atk > 0 ? 6.5 : 8.5;
        const accelK = ml > 0.1 ? 8.5 : 6.2;
        P.vel.x = damp(P.vel.x, dx * combatSp, accelK, dt);
        P.vel.z = damp(P.vel.z, dz * combatSp, accelK, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      } else {
        const maxFlySp = P.flyBoost ? FLY_BOOST_SPEED : FLY_CRUISE_SPEED;
        const flyAccelK = ml > 0.1 ? (P.flyBoost ? 8.8 : 7.2) : 4.8;
        P.vel.x = damp(P.vel.x, dx * maxFlySp, flyAccelK, dt);
        P.vel.z = damp(P.vel.z, dz * maxFlySp, flyAccelK, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      }
      P.speed = Math.hypot(P.vel.x, P.vel.z);

      // Smooth facing rotation along flight heading (locked cleanly during attacks, spin, ultimate & extra skills!)
      if (ml > 0.1 && P.atk <= 0 && P.spin <= 0 && !(P.ult > 0) && !exActiveNow) {
        P.faceT = Math.atan2(rawDx, rawDz);
        const flyTurnK = P.flyBoost ? 10.5 : 9.2;
        P.face += angDiff(P.face, P.faceT) * (1 - Math.exp(-flyTurnK * dt));
      }

      // Altitude-aware collision: skip ground trunks/walls above 5.5m so Kaito soars over roofs & canopies!
      const preAlt = Math.max(0, P.pos.y - Math.max(terrainH0, WATER_Y));
      if (preAlt <= FLY_COLLIDE_ALT) {
        resolveCollisionSlide();
      } else {
        slideContactT = 0;
      }

      // Re-sample smooth terrain at new horizontal position
      const terrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
      waterDepth = WATER_Y - terrH;
      P.waterDepth = Math.max(0, waterDepth);
      const floorY = waterDepth > SWIM_ENTER ? Math.max(terrH, WATER_Y - 1.55) : terrH;
      const surfaceY = Math.max(terrH, WATER_Y);
      const ceilingY = surfaceY + MAX_FLIGHT_ALT;

      // Smooth vertical controls: Space = Ascend, Ctrl/X = Descend, neither = critically-damped hover hold
      if (blinkFlyWarping) {
        const bFrac = clamp((exStepU - 0.16) / 0.22, 0, 1);
        const bEase = bFrac * bFrac * (3 - 2 * bFrac);
        const targetFlyY = clamp(lerp(exStartCache.y, exEndCache.y, bEase), surfaceY + 0.5, ceilingY);
        P.vy = (targetFlyY - P.pos.y) / dt;
        P.pos.y = targetFlyY;
      } else {
        if (spaceDown && !descendDown && !(P.ult > 0) && !exActiveNow) {
          const targetVy = P.flyBoost ? FLY_BOOST_ASCEND_SPEED : FLY_ASCEND_SPEED;
          P.vy = damp(P.vy, targetVy, 7.8, dt);
        } else if (descendDown && !spaceDown && !(P.ult > 0) && !exActiveNow) {
          const targetVy = P.flyBoost ? -FLY_BOOST_DESCEND_SPEED : -FLY_DESCEND_SPEED;
          P.vy = damp(P.vy, targetVy, 8.2, dt);
        } else {
          P.vy = damp(P.vy, 0, 7.5, dt);
        }

        // Gentle minimum clearance cushion (>= surfaceY + 0.9m) when NOT pressing Descend so Kaito glides over hills & lakes!
        const minHoverY = surfaceY + FLY_MIN_HOVER_CLEARANCE;
        if (!descendDown && P.pos.y < minHoverY) {
          const deficit = minHoverY - P.pos.y;
          const cushionVy = clamp(deficit * 7.5, 0, 10.5);
          if (P.vy < cushionVy) {
            P.vy = damp(P.vy, cushionVy, 10.0, dt);
          }
        }

        // Smooth ceiling approach near MAX_FLIGHT_ALT (135m above terrain/water)
        const headroom = ceilingY - P.pos.y;
        if (headroom < 4.0 && P.vy > 0) {
          const maxUpVy = Math.max(0, headroom * 3.0);
          if (P.vy > maxUpVy) {
            P.vy = damp(P.vy, maxUpVy, 12.0, dt);
          }
        }

        P.pos.y += P.vy * dt;
      }

      if (P.pos.y > ceilingY) {
        P.pos.y = ceilingY;
        if (P.vy > 0) P.vy = 0;
      }

      // Graceful Auto-Landing when holding Descend down into deep water or onto solid ground
      if (descendDown && waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y - 0.25) {
        P.flying = false;
        P.flyBoost = false;
        P.flyAlt = 0;
        flyBoostWasActive = false;
        P.swimming = true;
        P.grounded = false;
        P.wading = false;
        coyoteT = 0;
        airTime = 0;
        groundYVel.y = 0;
        const entryImpact = clamp(Math.abs(P.vy) / 10, 0.55, 1.5);
        emitSplash(P.pos.x, WATER_Y, P.pos.z, entryImpact, false);
        P.vy *= 0.35;
        if (typeof onFlightLand === 'function') onFlightLand(P.pos);
      } else if (descendDown && P.pos.y <= floorY + 0.16) {
        P.pos.y = floorY;
        P.flying = false;
        P.flyBoost = false;
        P.flyAlt = 0;
        flyBoostWasActive = false;
        P.grounded = true;
        P.vy = 0;
        coyoteT = COYOTE_TIME;
        airTime = 0;
        groundYVel.y = 0;
        landImpulse = Math.max(landImpulse, 0.45);
        if (waterDepth > WADE_ENTER && waterDepth <= SWIM_ENTER) {
          P.wading = true;
          emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.72, false);
        }
        if (typeof onFlightLand === 'function') onFlightLand(P.pos);
      } else {
        if (P.pos.y < floorY) {
          P.pos.y = floorY;
          if (P.vy < 0) P.vy = 0;
        }
        P.flyAlt = Math.max(0, P.pos.y - surfaceY);
      }
    } else if (P.swimming) {
      /* ---------- SWIMMING & WATER-SURFACE HYDRO-LEAP COMBAT MODE ---------- */
      P.flyBoost = false;
      P.flyAlt = 0;
      flyBoostWasActive = false;
      P.wading = false;
      coyoteT = 0;
      dashBuf = 0;

      const waterSkillActive = P.atk > 0 || P.spin > 0 || P.wave > 0 || P.ult > 0 || exActiveNow;
      if (waterSkillActive && !wasWaterSkill) {
        // Crisp hydro-leap launch splash & upward hydro-boost right onto/above the water surface!
        const leapStr = P.ult > 0 ? 1.45 : (exActiveNow ? 1.32 : (P.wave > 0 || P.spin > 0) ? 1.15 : 0.78);
        emitSplash(P.pos.x, WATER_Y, P.pos.z, leapStr, false);
        if (P.pos.y < WATER_Y + 0.15) {
          const boostVy = P.wave > 0 ? 11.8 : (exActiveNow ? 11.4 : P.spin > 0 ? 11.2 : P.ult > 0 ? 8.8 : 7.6);
          if (P.vy < boostVy) P.vy = boostVy;
        }
      } else if (!waterSkillActive && wasWaterSkill) {
        // Clean splash-down ripple as Kaito settles smoothly back into swimming!
        emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.82, false);
      }
      wasWaterSkill = waterSkillActive;

      // Fast Swim with Shift (smooth stamina drain with low-stamina hysteresis; paused during active skills)
      const wantsFast = !waterSkillActive && shiftDown && ml > 0.1;
      if (wantsFast && (P.swimFast ? P.st > 1.0 : P.st > 8.0)) {
        P.swimFast = true;
        P.st = Math.max(0, P.st - dt * 16);
      } else {
        P.swimFast = false;
        const regenRate = waterSkillActive ? 4 : (ml > 0.1 ? 11 : 16);
        P.st = Math.min(100, P.st + dt * regenRate);
      }

      // Smooth fluid swimming acceleration OR hydro-surface skill lunge / blinkSlash water-skim momentum
      if (exActiveNow && exIdNow === 'blinkSlash' && exBlinkHasPath && exStepU >= 0.16 && exStepU <= 0.38) {
        const bFrac = clamp((exStepU - 0.16) / 0.22, 0, 1);
        const bEase = bFrac * bFrac * (3 - 2 * bFrac);
        P.pos.x = lerp(exStartCache.x, exEndCache.x, bEase);
        P.pos.z = lerp(exStartCache.z, exEndCache.z, bEase);
        P.vel.x = (P.pos.x - prevPhysPos.x) / dt;
        P.vel.z = (P.pos.z - prevPhysPos.z) / dt;
        if (!exBlinkWaterSplashDone && exStepU >= 0.24) {
          exBlinkWaterSplashDone = true;
          emitSplash(P.pos.x, WATER_Y, P.pos.z, 1.25, false);
        }
      } else if (exActiveNow && exIdNow === 'blinkSlash' && exBlinkHasPath && exStepU > 0.38 && !exBlinkArrived) {
        exBlinkArrived = true;
        if (Math.hypot(exEndCache.x - P.pos.x, exEndCache.z - P.pos.z) < 0.85) {
          P.pos.x = exEndCache.x;
          P.pos.z = exEndCache.z;
        }
        P.vel.x = 0;
        P.vel.z = 0;
      } else if (exActiveNow) {
        const exWaterSp = (exIdNow === 'frostLotus' || exIdNow === 'phoenixSpin') ? 2.0 : 0.6;
        P.vel.x = damp(P.vel.x, dx * exWaterSp, 12.0, dt);
        P.vel.z = damp(P.vel.z, dz * exWaterSp, 12.0, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      } else if (P.ult > 0) {
        const ultP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
        const lunge = ultP >= 0.42 && ultP <= 0.62 ? Math.sin(((ultP - 0.42) / 0.20) * Math.PI) : 0;
        const fxU = Math.sin(P.face);
        const fzU = Math.cos(P.face);
        const targetVx = fxU * lunge * 5.4 + dx * (ultP > 0.74 ? 2.2 : 0.45);
        const targetVz = fzU * lunge * 5.4 + dz * (ultP > 0.74 ? 2.2 : 0.45);
        P.vel.x = damp(P.vel.x, targetVx, 13.5, dt);
        P.vel.z = damp(P.vel.z, targetVz, 13.5, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      } else {
        const baseSwimSp = P.swimFast ? 7.2 : 4.4;
        const targetSp = waterSkillActive ? baseSwimSp * 0.58 : baseSwimSp;
        const swimAccelK = waterSkillActive ? 9.5 : (ml > 0.1 ? (P.swimFast ? 6.8 : 5.4) : 3.2);
        P.vel.x = damp(P.vel.x, dx * targetSp, swimAccelK, dt);
        P.vel.z = damp(P.vel.z, dz * targetSp, swimAccelK, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
      }
      P.speed = Math.hypot(P.vel.x, P.vel.z);

      // Smooth facing rotation in water (locked cleanly during attacks, spin, ultimate & extra skills!)
      if (ml > 0.1 && P.atk <= 0 && P.spin <= 0 && !(P.ult > 0) && !exActiveNow) {
        P.faceT = Math.atan2(rawDx, rawDz);
        P.face += angDiff(P.face, P.faceT) * (1 - Math.exp(-7.8 * dt));
      }

      // Tangential collision sliding in water (lagoons, arches, shoreline trees)
      resolveCollisionSlide();

      // Re-sample smooth terrain depth after horizontal movement
      const terrainH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
      waterDepth = WATER_Y - terrainH;
      P.waterDepth = Math.max(0, waterDepth);

      // Exit swimming smoothly if horizontal movement brought Kaito onto shallow shore
      if (waterDepth <= SWIM_EXIT) {
        P.swimming = false;
        P.swimFast = false;
        wasWaterSkill = false;
        P.pos.y = Math.max(terrainH, P.pos.y);
        P.vy = Math.max(0, P.vy);
        P.grounded = P.pos.y <= terrainH + 0.15;
        coyoteT = P.grounded ? COYOTE_TIME : 0;
        groundYVel.y = 0;
        emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.45, false);
      } else {
        // Space (buffered!) = Jump / Climb out onto shore OR water splash hop (disabled mid-Ult / Extra Skill)
        if (jumpBuf > 0 && waterHopCd <= 0 && !(P.ult > 0) && !exActiveNow) {
          jumpBuf = 0;
          const dirX = ml > 0.1 ? rawDx : Math.sin(P.face);
          const dirZ = ml > 0.1 ? rawDz : Math.cos(P.face);
          const aheadH = sampleSmoothTerrainH(P.pos.x + dirX * 1.6, P.pos.z + dirZ * 1.6);
          const aheadDepth = WATER_Y - aheadH;
          const nearShore = waterDepth < 1.2 || aheadDepth <= SWIM_EXIT;
          if (nearShore) {
            // Crisp shore climb leap onto land!
            P.swimming = false;
            P.swimFast = false;
            wasWaterSkill = false;
            P.grounded = false;
            P.vy = 8.2;
            P.vel.x = dirX * 5.6;
            P.vel.z = dirZ * 5.6;
            P.pos.y = Math.max(P.pos.y + 0.12, WATER_Y - 0.95);
            waterHopCd = 0.55;
            groundYVel.y = 0;
            emitSplash(P.pos.x, WATER_Y, P.pos.z, 1.1, false);
          } else {
            // Playful splash hop in deep water
            P.vy = 5.4;
            waterHopCd = 0.72;
            emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.95, false);
          }
        }

        if (P.swimming) {
          // Buoyant elevation target: Hydro-Leap right onto/above WATER_Y during water skills,
          // or natural chest-high swimming buoyancy (WATER_Y - 1.15) when swimming normally!
          let floatTargetY;
          let springK;
          let springD;
          if (waterSkillActive) {
            if (exActiveNow) {
              // Extra Sakuga Skills float upright cleanly atop the water surface (visual liftY elevates phoenixSpin/swordRain!)
              floatTargetY = (exIdNow === 'phoenixSpin' || exIdNow === 'swordRain')
                ? (WATER_Y + 0.16)
                : (WATER_Y + 0.04);
            } else if (P.ult > 0) {
              const ultP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
              const rise = smoothstep(0.18, 0.36, ultP);
              const drop = 1 - smoothstep(0.50, 0.62, ultP);
              // Hydro-leaps smoothly from WATER_Y - 0.04 up to WATER_Y + 1.56 during hover apex!
              floatTargetY = WATER_Y - 0.04 + rise * drop * 1.60;
            } else if (P.wave > 0) {
              const waveP = clamp(1 - P.wave / 0.6, 0, 1);
              const hop = waveP < 0.46
                ? Math.sin(clamp(waveP / 0.46, 0, 1) * Math.PI)
                : 0;
              // Crisp hydro-hop cleanly above WATER_Y (+0.55..0.75m), slamming down to WATER_Y - 0.08!
              floatTargetY = WATER_Y - 0.08 + hop * 0.92;
            } else if (P.spin > 0) {
              // Spin Hydro-Leap: lift Kaito cleanly above WATER_Y (+0.28m) so full hero silhouette spins atop the waterspout!
              floatTargetY = WATER_Y + 0.28;
            } else {
              // Slashes: buoyant upright stance right atop the water surface (WATER_Y - 0.08)
              floatTargetY = WATER_Y - 0.08;
            }
            springK = 115.0;
            springD = 18.0;
          } else {
            const waveBob = Math.sin(t * 2.3 + P.pos.x * 0.35) * 0.032 +
                            Math.cos(t * 1.65 + P.pos.z * 0.3) * 0.018;
            floatTargetY = WATER_Y - SWIM_FLOAT_OFFSET + waveBob;
            springK = 24.0;
            springD = 8.2;
          }
          const dy = floatTargetY - P.pos.y;
          const buoyAcc = dy * springK - P.vy * springD;
          P.vy += buoyAcc * dt;
          P.vy = clamp(P.vy, -12, 14);
          P.pos.y += P.vy * dt;

          // Keep feet above lakebed so rising shore gently lifts Kaito before shore exit
          if (P.pos.y < terrainH) {
            P.pos.y = terrainH;
            if (P.vy < 0) P.vy = 0;
          }
          P.grounded = false;
          airTime = 0;

          // Treading idle ripples (skipped during active hydro-leap combat)
          if (!waterSkillActive) {
            if (P.speed < 0.75) {
              treadSplashT -= dt;
              if (treadSplashT <= 0) {
                treadSplashT = 0.85 + rand(0, 0.35);
                emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.34, false);
              }
            } else if (P.swimFast) {
              // Fast-swim trailing flutter-kick ripples behind Kaito
              kickSplashT -= dt;
              if (kickSplashT <= 0) {
                kickSplashT = 0.24;
                const bx = P.pos.x - Math.sin(P.face) * 0.95;
                const bz = P.pos.z - Math.cos(P.face) * 0.95;
                emitSplash(bx, WATER_Y, bz, 0.55, false);
              }
            }
          }
        }
      }
    } else {
      wasWaterSkill = false;
      /* ---------- LAND, WIND GLIDING, PLUNGE ATTACK & SHALLOW WADING MODE ---------- */
      P.swimFast = false;
      P.flyBoost = false;
      P.flyAlt = 0;
      flyBoostWasActive = false;

      // Query optional Updraft Wind Current boost at player position
      const updraftRaw = (!P.dead && !P.plunging && typeof getUpdraftForce === 'function')
        ? getUpdraftForce(P.pos)
        : 0;
      const updraftBoost = (Number.isFinite(updraftRaw) && updraftRaw > 0) ? clamp(updraftRaw, 0, 18) : 0;
      const indoorNow = typeof isIndoor === 'function' && isIndoor();

      // Cancel gliding cleanly if combat, dash, indoor, or dead
      if (P.gliding && (P.dead || indoorNow || P.dash > 0 || isCombatBusy())) {
        P.gliding = false;
      }
      if (P.plunging && (P.dead || exActiveNow)) {
        P.plunging = false;
      }

      // Auto-lift & auto-unfurl Wind Glider when entering a strong Updraft Wind Current!
      if (updraftBoost > 1.5 && !P.gliding && !P.plunging && !indoorNow && !P.dead && P.dash <= 0 && !isCombatBusy()) {
        if (P.grounded) {
          P.grounded = false;
          P.pos.y += 0.14;
          P.vy = Math.max(P.vy, 7.2);
          coyoteT = 0;
          airTime = Math.max(airTime, 0.20);
          P.posture = 'stand';
          P.emote = null;
          P.emoteT = 0;
        }
        const curAltUp = P.pos.y - Math.max(terrainH0, WATER_Y);
        if (!P.grounded && (curAltUp > 0.75 || updraftBoost > 3.0)) {
          P.gliding = true;
          P.sprinting = false;
          P.posture = 'stand';
          P.emote = null;
          P.emoteT = 0;
        }
      }

      // Update Coyote Time before evaluating buffered Jump
      if (P.grounded) {
        coyoteT = COYOTE_TIME;
      } else if (coyoteT > 0) {
        coyoteT = Math.max(0, coyoteT - dt);
      }

      // Trigger land dash on buffered Shift press (supports instant dodge-cancel & Perfect Dodge!)
      if (dashBuf > 0 && P.dash <= 0 && !P.gliding && !P.plunging) {
        if (startDash(rawDx, rawDz)) {
          dashBuf = 0;
        }
      }

      // Wading detection (0.15 < waterDepth <= 0.85)
      P.wading = !P.gliding && !P.plunging && waterDepth > WADE_ENTER && waterDepth <= SWIM_ENTER && P.pos.y <= WATER_Y + 0.18;

      // Smooth wading drag factor (1.0 at ankle -> 0.68 at waist/chest)
      let blinkLandWarping = false;
      if (P.plunging) {
        P.sprinting = false;
        P.gliding = false;
        P.vel.x = damp(P.vel.x, dx * 2.4, 6.5, dt);
        P.vel.z = damp(P.vel.z, dz * 2.4, 6.5, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
        P.speed = Math.hypot(P.vel.x, P.vel.z);
      } else if (P.gliding) {
        P.sprinting = false;
        const curGlSt = Number.isFinite(P.st) ? P.st : 0;
        if (updraftBoost > 0.2) {
          P.st = Math.min(100, curGlSt + dt * 6.5);
        } else {
          P.st = Math.max(0, curGlSt - dt * 3.2);
          if (P.st <= 0.05) P.gliding = false;
        }
        const glideAccelK = ml > 0.1 ? 6.8 : 3.2;
        P.vel.x = damp(P.vel.x, dx * GLIDE_SPEED, glideAccelK, dt);
        P.vel.z = damp(P.vel.z, dz * GLIDE_SPEED, glideAccelK, dt);
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
        P.speed = Math.hypot(P.vel.x, P.vel.z);
        if (ml > 0.1) {
          P.faceT = Math.atan2(rawDx, rawDz);
          P.face += angDiff(P.face, P.faceT) * (1 - Math.exp(-7.8 * dt));
        }
      } else if (P.dash > 0) {
        P.sprinting = false;
        P.st = Math.min(100, P.st + dt * 4);
        P.dash = Math.max(0, P.dash - dt);
        const dashProg = 1 - P.dash / Math.max(0.01, dashTotalDur);
        // Smooth ease-out burst (21.5 m/s -> 10.2 m/s) carrying silky momentum into run/sprint on exit!
        const easeOut = 1 - (clamp(dashProg, 0, 1) ** 2.2);
        const dashSp = lerp(10.2, 21.5, easeOut);
        P.vel.x = P.dashDir.x * dashSp;
        P.vel.z = P.dashDir.z * dashSp;
        P.pos.x += P.vel.x * dt;
        P.pos.z += P.vel.z * dt;
        P.speed = dashSp;
        // Smooth rapid turn toward dash direction (zero snap!)
        P.faceT = Math.atan2(P.dashDir.x, P.dashDir.z);
        P.face += angDiff(P.face, P.faceT) * (1 - Math.exp(-26 * dt));
      } else {
        const wadeT = P.wading ? clamp((waterDepth - WADE_ENTER) / (SWIM_ENTER - WADE_ENTER), 0, 1) : 0;
        const wetScale = lerp(1.0, 0.68, wadeT);

        // Sprint (Shift hold after dash / boost) with low-stamina hysteresis (guarded against combat & extra skills!)
        const wantsSprint = shiftDown && ml > 0.1 && P.atk <= 0 && P.spin <= 0 && P.wave <= 0 && !(P.ult > 0) && !exActiveNow && P.posture === 'stand' && !P.emote;
        const curLandSt = Number.isFinite(P.st) ? P.st : 0;
        if (wantsSprint && (P.sprinting ? curLandSt > 1.0 : curLandSt > 6.0)) {
          P.sprinting = true;
          P.st = Math.max(0, curLandSt - dt * 11.0);
        } else {
          P.sprinting = false;
          P.st = Math.min(100, curLandSt + dt * (P.atk > 0 || P.ult > 0 || exActiveNow ? 4 : 18));
        }

        // Detect newly launched unarmed punch step-in burst (3.3–4.8 m/s crisp boxing lunge!)
        if (P.atk > 0 && P.unarmedAtk) {
          const cIdx = P.combo || 0;
          if (!prevUnarmedAtkActive || prevUnarmedCombo !== cIdx) {
            prevUnarmedAtkActive = true;
            prevUnarmedCombo = cIdx;
            unarmedStepT = cIdx === 3 ? 0.16 : 0.12;
            unarmedStepSp = cIdx === 3 ? 4.8 : cIdx === 2 ? 3.8 : cIdx === 1 ? 4.1 : 3.3;
          }
        } else {
          prevUnarmedAtkActive = false;
          prevUnarmedCombo = -1;
          unarmedStepT = 0;
        }

        if (exActiveNow) {
          // 5 Anime Sakuga Extra Skills land physics (blinkSlash smooth eased warp u=0.16..0.38 + grounded control)
          if (exIdNow === 'blinkSlash' && exBlinkHasPath && exStepU >= 0.16 && exStepU <= 0.38) {
            blinkLandWarping = true;
            const bFrac = clamp((exStepU - 0.16) / 0.22, 0, 1);
            const bEase = bFrac * bFrac * (3 - 2 * bFrac);
            P.pos.x = lerp(exStartCache.x, exEndCache.x, bEase);
            P.pos.z = lerp(exStartCache.z, exEndCache.z, bEase);
            P.vel.x = (P.pos.x - prevPhysPos.x) / dt;
            P.vel.z = (P.pos.z - prevPhysPos.z) / dt;
          } else if (exIdNow === 'blinkSlash' && exBlinkHasPath && exStepU > 0.38 && !exBlinkArrived) {
            // Crisp Zanshin arrival right at exSkillEnd (zero residual warp velocity overshoot!)
            blinkLandWarping = true;
            exBlinkArrived = true;
            if (Math.hypot(exEndCache.x - P.pos.x, exEndCache.z - P.pos.z) < 0.85) {
              P.pos.x = exEndCache.x;
              P.pos.z = exEndCache.z;
            }
            P.vel.x = 0;
            P.vel.z = 0;
          } else {
            const exMoveSp = (exIdNow === 'frostLotus' || exIdNow === 'phoenixSpin') ? 1.85 * wetScale : 0;
            const exDampK = exIdNow === 'blinkSlash' ? 16.0 : 12.5;
            P.vel.x = damp(P.vel.x, dx * exMoveSp, exDampK, dt);
            P.vel.z = damp(P.vel.z, dz * exMoveSp, exDampK, dt);
            P.pos.x += P.vel.x * dt;
            P.pos.z += P.vel.z * dt;
          }
        } else if (P.ult > 0) {
          // Ultimate "Thiên Long Trảm": planted crouch charge -> forward aerial plunge surge -> landing settle
          const ultP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
          const lunge = ultP >= 0.42 && ultP <= 0.62 ? Math.sin(((ultP - 0.42) / 0.20) * Math.PI) : 0;
          const fxU = Math.sin(P.face);
          const fzU = Math.cos(P.face);
          const targetVx = fxU * lunge * 5.2 + dx * (ultP > 0.74 ? 2.4 : 0.45) * wetScale;
          const targetVz = fzU * lunge * 5.2 + dz * (ultP > 0.74 ? 2.4 : 0.45) * wetScale;
          P.vel.x = damp(P.vel.x, targetVx, 14.0, dt);
          P.vel.z = damp(P.vel.z, targetVz, 14.0, dt);
          P.pos.x += P.vel.x * dt;
          P.pos.z += P.vel.z * dt;
        } else if (P.posture === 'crawl') {
          // Smooth 4-limb crawling movement across terrain (1.75 m/s) with real displacement-synced crawlPh!
          const crawlMax = CRAWL_SPEED * wetScale;
          const crawlAccelK = ml > 0.1 ? 10.5 : 12.5;
          P.vel.x = damp(P.vel.x, dx * crawlMax, crawlAccelK, dt);
          P.vel.z = damp(P.vel.z, dz * crawlMax, crawlAccelK, dt);
          P.pos.x += P.vel.x * dt;
          P.pos.z += P.vel.z * dt;
        } else if (P.posture !== 'stand' || P.emote) {
          // Stationary seated / lying / sleeping / emote: settle horizontal speed cleanly to 0
          P.vel.x = damp(P.vel.x, 0, 14.0, dt);
          P.vel.z = damp(P.vel.z, 0, 14.0, dt);
          P.pos.x += P.vel.x * dt;
          P.pos.z += P.vel.z * dt;
        } else if (P.atk > 0 && P.unarmedAtk) {
          // Crisp forward boxing step-in impulse for 4-hit unarmed martial punch combo
          if (unarmedStepT > 0) {
            unarmedStepT = Math.max(0, unarmedStepT - dt);
            const fxP = Math.sin(P.face);
            const fzP = Math.cos(P.face);
            const stepRatio = clamp(unarmedStepT / 0.12, 0, 1);
            const targetVx = fxP * unarmedStepSp * stepRatio * wetScale + dx * 2.1 * wetScale;
            const targetVz = fzP * unarmedStepSp * stepRatio * wetScale + dz * 2.1 * wetScale;
            P.vel.x = damp(P.vel.x, targetVx, 16.0, dt);
            P.vel.z = damp(P.vel.z, targetVz, 16.0, dt);
          } else {
            P.vel.x = damp(P.vel.x, dx * 2.4 * wetScale, 12.0, dt);
            P.vel.z = damp(P.vel.z, dz * 2.4 * wetScale, 12.0, dt);
          }
          P.pos.x += P.vel.x * dt;
          P.pos.z += P.vel.z * dt;
        } else if (P.atk > 0 && !P.unarmedAtk) {
          // 5-Hit Flowing Katana Combo: subtle collision-safe forward step-in lunge during active swing window (0.08..0.38)
          const swDur = Math.max(0.05, P.atkDur || 0.38);
          const swP = clamp(1 - P.atk / swDur, 0, 1);
          if (P.grounded && swP >= 0.08 && swP <= 0.38) {
            const cIdx = P.combo || 0;
            const lungeEnv = Math.sin(((swP - 0.08) / 0.30) * Math.PI);
            const lungeSp = cIdx === 4 ? 5.2 : cIdx === 3 ? 4.5 : cIdx === 2 ? 4.1 : cIdx === 1 ? 3.6 : 3.3;
            const fxK = Math.sin(P.face);
            const fzK = Math.cos(P.face);
            const targetVx = fxK * lungeSp * lungeEnv * wetScale + dx * 2.2 * wetScale;
            const targetVz = fzK * lungeSp * lungeEnv * wetScale + dz * 2.2 * wetScale;
            P.vel.x = damp(P.vel.x, targetVx, 16.0, dt);
            P.vel.z = damp(P.vel.z, targetVz, 16.0, dt);
          } else {
            const followSp = P.grounded ? 2.6 * wetScale : 3.8 * wetScale;
            P.vel.x = damp(P.vel.x, dx * followSp, P.grounded ? 12.5 : 6.0, dt);
            P.vel.z = damp(P.vel.z, dz * followSp, P.grounded ? 12.5 : 6.0, dt);
          }
          P.pos.x += P.vel.x * dt;
          P.pos.z += P.vel.z * dt;
        } else {
          let baseSp = RUN_SPEED;
          if (P.sprinting) {
            baseSp = SPRINT_SPEED;
          } else if (P.walkMode && !shiftDown) {
            baseSp = WALK_SPEED;
          }
          const maxSp = baseSp * wetScale;
          const walkStyle = P.walkMode && !P.sprinting;
          // Brake harder against the old heading on a reversal. On shallow
          // turns retain momentum, and give the player precise stops at doors.
          const opposing = clamp(-(dx * P.vel.x + dz * P.vel.z) / maxSp, 0, 1);
          const accelK = !P.grounded ? 5.8 : ml > 0.1
            ? (walkStyle ? 13 : 16) + 13 * opposing
            : (walkStyle ? 16 : 20);
          P.vel.x = damp(P.vel.x, dx * maxSp, accelK, dt);
          P.vel.z = damp(P.vel.z, dz * maxSp, accelK, dt);
          if (P.grounded && ml === 0 && P.vel.x ** 2 + P.vel.z ** 2 < 0.0025) {
            P.vel.x = P.vel.z = 0;
          }
          P.pos.x += P.vel.x * dt;
          P.pos.z += P.vel.z * dt;
        }
        P.speed = Math.hypot(P.vel.x, P.vel.z);

        // Advance crawl phase cleanly from real ground displacement (ZERO sliding hands/knees!)
        if (P.posture === 'crawl' && P.speed > 0.05) {
          P.crawlPh += dt * P.speed * 2.9;
        }

        // Smooth turning while crawling, walking, running, or sprinting (never snap! Locked during attacks/spin/ult/extra skills)
        if (ml > 0.1 && P.atk <= 0 && P.spin <= 0 && !(P.ult > 0) && !exActiveNow && (P.posture === 'stand' || P.posture === 'crawl') && !P.emote) {
          P.faceT = Math.atan2(rawDx, rawDz);
          const turn = angDiff(P.face, P.faceT);
          const turnK = P.posture === 'crawl' ? 8.5 : !P.grounded ? 7.2 :
            (P.walkMode && !P.sprinting ? 11 : 16) + 7 * smoothstep(1, 2.8, Math.abs(turn));
          P.face += turn * (1 - Math.exp(-turnK * dt));
        }
      }

      // Ultra-responsive Jump with 0.13s Coyote Time, 0.14s Jump Input Buffering & 4-Phase Takeoff Launch
      const wantsJump = jumpBuf > 0;
      if (wantsJump && (P.grounded || coyoteT > 0) && !P.gliding && !P.plunging && P.dash <= 0 && !(P.ult > 0) && !exActiveNow && P.posture === 'stand' && !P.emote && !ctx.inLift?.()) {
        P.vy = P.wading ? 8.6 : 9.5;
        P.grounded = false;
        coyoteT = 0;
        jumpBuf = 0;
        airTime = 0;
        jumpTakeoffT = JUMP_TAKEOFF_DUR;
        groundYVel.y = 0;
        P.pos.y += 0.04;
        if (P.wading) {
          emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.72, false);
        }
      }

      // Tangential collision sliding (altitude-aware while gliding over rooftops & trees!)
      const preAltLand = P.pos.y - Math.max(terrainH0, WATER_Y);
      if (!P.gliding || preAltLand <= FLY_COLLIDE_ALT) {
        resolveCollisionSlide();
      } else {
        slideContactT = 0;
      }

      // Compute 4-point smoothed terrain floor (allow wading down to WATER_Y - 0.85 seamlessly!)
      const wasGrounded = P.grounded;
      const prevVy = P.vy;
      const terrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
      waterDepth = WATER_Y - terrH;
      P.waterDepth = Math.max(0, waterDepth);

      // Use true riverbed while wading; clamp deep floor only to prevent extreme falls before swim capture
      const floorY = waterDepth > SWIM_ENTER ? Math.max(terrH, WATER_Y - 1.55) : terrH;

      // During blinkSlash ground warp, glue cleanly to smoothed terrain height (or skim water surface) with zero bounce!
      if (blinkLandWarping) {
        P.pos.y = waterDepth > SWIM_ENTER ? Math.max(terrH, WATER_Y + 0.04) : terrH;
        P.vy = 0;
        P.grounded = waterDepth <= SWIM_ENTER;
        coyoteT = P.grounded ? COYOTE_TIME : 0;
        groundYVel.y = 0;
        airTime = 0;
      } else if (P.plunging) {
        // High-velocity Genshin Plunge Attack dive -> explosive cushioned impact on ground or water!
        P.vy = damp(P.vy, PLUNGE_DIVE_VY - 2.0, 14.0, dt);
        P.pos.y += P.vy * dt;
        const hitWater = waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y + 0.05;
        const hitGround = !hitWater && P.pos.y <= floorY + 0.08;
        if (hitWater || hitGround) {
          P.plunging = false;
          P.gliding = false;
          P.vel.x *= 0.25;
          P.vel.z *= 0.25;
          P.speed = Math.hypot(P.vel.x, P.vel.z);
          groundYVel.y = 0;
          airTime = 0;
          landImpactW = 0.95;
          landImpulse = 0.95;
          W.wLand = 0.95;
          if (hitWater) {
            P.pos.y = WATER_Y - 0.15;
            P.vy = -2.0;
            P.swimming = true;
            P.wading = false;
            P.grounded = false;
            coyoteT = 0;
            emitSplash(P.pos.x, WATER_Y, P.pos.z, 1.85, false);
          } else {
            P.pos.y = floorY;
            P.vy = 0;
            P.grounded = true;
            coyoteT = COYOTE_TIME;
          }
          if (typeof onPlungeImpact === 'function') {
            onPlungeImpact(P.pos);
          }
        } else {
          P.grounded = false;
          airTime += dt;
        }
      } else if (P.gliding) {
        // Silky Genshin Wind Glider aerodynamics: gentle -2.15 m/s descent + smooth Updraft lift!
        const targetGlideVy = GLIDE_SINK_VY + updraftBoost;
        P.vy = damp(P.vy, targetGlideVy, 6.0, dt);
        P.pos.y += P.vy * dt;
        const maxGlideY = Math.max(terrH, WATER_Y) + MAX_FLIGHT_ALT;
        if (P.pos.y > maxGlideY) {
          P.pos.y = maxGlideY;
          if (P.vy > 0) P.vy = 0;
        }
        if (waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y - 0.30 && P.vy <= 0.5) {
          P.gliding = false;
          P.swimming = true;
          P.wading = false;
          P.grounded = false;
          coyoteT = 0;
          groundYVel.y = 0;
          emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.65, false);
          P.vy *= 0.35;
          airTime = 0;
        } else if (P.vy <= 0 && P.pos.y <= floorY + 0.06) {
          P.pos.y = floorY;
          P.vy = 0;
          P.grounded = true;
          P.gliding = false;
          coyoteT = COYOTE_TIME;
          groundYVel.y = 0;
          landImpactW = Math.max(landImpactW, 0.56);
          landImpulse = Math.max(landImpulse, 0.56);
          if (waterDepth > WADE_ENTER) {
            emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.55, false);
          }
          airTime = 0;
        } else {
          P.grounded = false;
          airTime += dt;
        }
      } else {
        // Slope-glued critically-damped vertical tracking when already grounded vs ballistic arc when airborne
        const snapMargin = wasGrounded ? 0.34 : 0.04;
        if (wasGrounded && P.vy <= 0 && P.pos.y <= floorY + snapMargin) {
          // Check cliff-edge plunge into deep water while walking off a dock/ledge
          if (waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y - 0.35 && !exActiveNow) {
            P.swimming = true;
            P.wading = false;
            P.grounded = false;
            P.dash = 0;
            coyoteT = 0;
            groundYVel.y = 0;
            emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.55, false);
            airTime = 0;
          } else {
            // Critically-damped vertical slope tracking eliminates triangle-edge micro-bounces
            const trackedY = springDamp(P.pos.y, floorY, groundYVel, 'y', 0.022, dt);
            P.pos.y = clamp(trackedY, floorY - 0.03, floorY + 0.14);
            P.vy = 0;
            P.grounded = true;
            coyoteT = COYOTE_TIME;
            airTime = 0;
          }
        } else {
          if (updraftBoost > 0.2) {
            P.vy = damp(P.vy, updraftBoost, 5.5, dt);
          } else {
            P.vy -= 26 * dt;
          }
          P.pos.y += P.vy * dt;

          // Check water plunge entry mid-fall (e.g., jumping off a cliff into deep lake!)
          if (waterDepth > SWIM_ENTER && P.pos.y <= WATER_Y - 0.35 && P.vy <= 0.5 && !exActiveNow) {
            P.swimming = true;
            P.wading = false;
            P.grounded = false;
            P.dash = 0;
            coyoteT = 0;
            groundYVel.y = 0;
            const plungeStr = clamp(Math.abs(P.vy) / 9.0, 0.45, 1.7);
            emitSplash(P.pos.x, WATER_Y, P.pos.z, plungeStr, false);
            P.vy *= 0.32;
            airTime = 0;
          } else if (P.vy <= 0 && P.pos.y <= floorY + 0.04) {
            P.pos.y = floorY;
            P.vy = 0;
            P.grounded = true;
            coyoteT = COYOTE_TIME;
            groundYVel.y = 0;
            // Trigger elastic shock-absorbing landing compression + gentle footstep dust burst
            if (!wasGrounded && (airTime > 0.10 || prevVy < -3.0)) {
              const impact = clamp((-prevVy - 2.0) / 13.0, 0, 1);
              landImpactW = Math.max(landImpactW, 0.44 + impact * 0.56);
              landImpulse = Math.max(landImpulse, landImpactW);
              if (waterDepth > WADE_ENTER) {
                emitSplash(P.pos.x, WATER_Y, P.pos.z, 0.65 + impact * 0.6, false);
              } else if (typeof burst === 'function' && (airTime > 0.14 || prevVy < -4.2)) {
                burst(P.pos.x, floorY + 0.06, P.pos.z, Math.round(6 + impact * 8), 0xd8cdb8, 2.2 + impact * 2.0, 0.9 + impact * 0.5);
              }
            }
            airTime = 0;
          } else {
            P.grounded = false;
            airTime += dt;
          }
        }
      }

      // Refresh wading flag after Y update
      P.wading = !P.swimming && waterDepth > WADE_ENTER && P.pos.y <= WATER_Y + 0.18;
    }

    // Consume input buffers cleanly at fixed rate
    if (jumpBuf > 0) jumpBuf = Math.max(0, jumpBuf - dt);
    if (dashBuf > 0) dashBuf = Math.max(0, dashBuf - dt);

    // Track if swimming state just changed on this sub-step for stroke continuity
    if (prevSwimming !== P.swimming) {
      lastStrokeHalf = Math.floor(swimStrokePh / Math.PI);
    }

    // Commit current physics state
    currPhysPos.x = P.pos.x;
    currPhysPos.y = P.pos.y;
    currPhysPos.z = P.pos.z;
    currPhysFace = P.face;
  }

  /* ============================================================================
   * 1. FIXED-TIMESTEP MOVEMENT, COLLISION SLIDING, SWIMMING & FREE FLIGHT (120Hz)
   * ============================================================================ */
  function updateMove(rawDt, tArg) {
    if (!Number.isFinite(rawDt) || rawDt <= 0) return;

    // Sync any external teleports or continuous displacements (e.g. Boss Gravity Pull)
    syncExternalPosDelta();

    // Advance monotonic frame timer for double-tap Space detection (works cleanly even on 144Hz zero-step frames!)
    const frameDt = clamp(rawDt, 0.0001, MAX_ACCUM);
    inputTime += frameDt;

    // Capture edge-triggered Flight Toggle (F), Jump / Double-Tap Space & Dash presses BEFORE sub-stepping!
    const shiftDown = !!(keys.ShiftLeft || keys.ShiftRight);
    const shiftPressed = (shiftDown && !shiftWasDown) || !!keys._dashTap;
    keys._dashTap = false;
    shiftWasDown = shiftDown;
    if (shiftPressed && !P.flying) dashBuf = DASH_BUFFER;

    const fTap = !!keys._fTap;
    if (fTap) keys._fTap = false;
    const fDown = !!keys.KeyF;
    const fPressed = (fDown && !fWasDown) || fTap;
    fWasDown = fDown;

    const spaceTap = !!keys._spaceTap;
    if (spaceTap) keys._spaceTap = false;
    const spaceDown = !!keys.Space;
    const spacePressed = (spaceDown && !spaceWasDown) || spaceTap;
    spaceWasDown = spaceDown;

    const descendDown = !!(keys.ControlLeft || keys.ControlRight || keys.KeyX);

    let flightToggledThisFrame = false;
    if (fPressed) {
      if (P.posture !== 'stand') { P.posture = 'stand'; postureHoldT = 0; }
      if (P.emote) { P.emote = null; P.emoteT = 0; emoteHoldT = 0; }
      toggleFlight();
      flightToggledThisFrame = true;
    }

    if (spacePressed && !flightToggledThisFrame) {
      if (P.posture !== 'stand' || P.emote) {
        // Cleanly stand up from sit/crawl/lie/sleep/emote without launching accidental jump or double-tap flight
        P.posture = 'stand';
        postureHoldT = 0;
        P.emote = null;
        P.emoteT = 0;
        emoteHoldT = 0;
        lastSpaceTapT = -99;
        jumpBuf = 0;
      } else if (P.gliding) {
        // Pressing Space while gliding cleanly folds the Wind Glider!
        P.gliding = false;
        lastSpaceTapT = -99;
        jumpBuf = 0;
      } else if (!P.flying && !P.plunging && !(P.skyUlt > 0) && !isExSkillActive()) {
        const doubleTap = (inputTime - lastSpaceTapT) <= DOUBLE_TAP_SPACE_WIN;
        const curSurfY = Math.max(sampleSmoothTerrainH(P.pos.x, P.pos.z), WATER_Y);
        const curAlt = P.pos.y - curSurfY;
        const canUnfurlGlide = !doubleTap && !P.grounded && !P.swimming && !P.plunging &&
          P.vy < 1.8 && curAlt > 1.35 && (airTime > 0.38 || (airTime > 0.10 && (inputTime - lastSpaceTapT) > DOUBLE_TAP_SPACE_WIN));
        if (doubleTap) {
          lastSpaceTapT = -99;
          jumpBuf = 0;
          toggleFlight(true);
        } else if (canUnfurlGlide) {
          lastSpaceTapT = -99;
          jumpBuf = 0;
          startGlide(true);
        } else {
          lastSpaceTapT = inputTime;
          jumpBuf = JUMP_BUFFER;
        }
      }
    }

    // Read movement input relative to camera yaw
    let mf = 0;
    let mx = 0;
    if (keys.KeyW) mf++;
    if (keys.KeyS) mf--;
    if (keys.KeyD) mx++;
    if (keys.KeyA) mx--;
    const camYaw = CAM ? CAM.yaw : 0;
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    let dx = fx * mf + rx * mx;
    let dz = fz * mf + rz * mx;
    const ml = Math.hypot(dx, dz);
    if (ml > 0.0001) {
      dx /= ml;
      dz /= ml;
    }

    // Reconcile 120Hz extra-skill sub-step timer & blinkSlash path endpoints cleanly at start of frame
    if (isExSkillActive()) {
      const exMetaU = KAITO_EXTRA_SKILL_MAP ? KAITO_EXTRA_SKILL_MAP[P.exSkill] : null;
      const exDurU = Math.max(0.01, (P.exSkillDur > 0 ? P.exSkillDur : (exMetaU ? exMetaU.dur : 0.85)));
      const authElapsed = clamp(exDurU - P.exSkillT, 0, exDurU);
      const isNewCast = (exPrevSkillId !== P.exSkill) || (P.exSkillT > exPrevSkillT + 0.04);
      if (isNewCast) {
        exPrevSkillId = P.exSkill;
        exElapsedSim = authElapsed;
        exBlinkArrived = false;
        exBlinkWaterSplashDone = false;
        const hasStart = !!(P.exSkillStart && Number.isFinite(P.exSkillStart.x) && Number.isFinite(P.exSkillStart.z));
        const hasEnd = !!(P.exSkillEnd && Number.isFinite(P.exSkillEnd.x) && Number.isFinite(P.exSkillEnd.z));
        if (hasStart && hasEnd && Math.hypot(P.exSkillEnd.x - P.exSkillStart.x, P.exSkillEnd.z - P.exSkillStart.z) > 0.05) {
          exStartCache.x = P.exSkillStart.x;
          exStartCache.y = Number.isFinite(P.exSkillStart.y) ? P.exSkillStart.y : P.pos.y;
          exStartCache.z = P.exSkillStart.z;
          exEndCache.x = P.exSkillEnd.x;
          exEndCache.y = Number.isFinite(P.exSkillEnd.y) ? P.exSkillEnd.y : P.pos.y;
          exEndCache.z = P.exSkillEnd.z;
          exBlinkHasPath = true;
        } else {
          exBlinkHasPath = false;
        }
      } else if (Math.abs(exElapsedSim - authElapsed) > 0.025) {
        exElapsedSim = authElapsed;
      }
      exPrevSkillT = P.exSkillT;
    } else {
      exPrevSkillId = null;
      exPrevSkillT = 0;
      exElapsedSim = 0;
      exBlinkHasPath = false;
      exBlinkArrived = false;
      exBlinkWaterSplashDone = false;
    }

    // frameDt is already capped. Preserve the fractional step across hitches.
    physAccum += frameDt;

    // Sync simTime anchor smoothly without snapping wave phases
    if (Number.isFinite(tArg) && Math.abs(tArg - simTime) > 0.5) {
      simTime = tArg;
    }

    let steps = 0;
    while (physAccum + 1e-10 >= FIXED_STEP && steps < MAX_SUBSTEPS) {
      simTime += FIXED_STEP;
      stepPhysics(FIXED_STEP, simTime, dx, dz, ml, shiftDown, spaceDown, descendDown);
      physAccum = Math.max(0, physAccum - FIXED_STEP);
      steps++;
    }

    // Update terrain streaming once per frame (time-sliced in engine, saves 6x redundant chunk lookups)
    if (typeof updateTerrain === 'function') {
      updateTerrain(P.pos.x, P.pos.z, false);
    }

    // Exact render-time interpolation between previous and current 120Hz physics states
    const alpha = clamp(physAccum / FIXED_STEP, 0, 1);
    const fromX = baseVisPos.x, fromZ = baseVisPos.z;
    baseVisPos.x = prevPhysPos.x + (currPhysPos.x - prevPhysPos.x) * alpha;
    baseVisPos.y = prevPhysPos.y + (currPhysPos.y - prevPhysPos.y) * alpha;
    baseVisPos.z = prevPhysPos.z + (currPhysPos.z - prevPhysPos.z) * alpha;
    strideDistance = Math.hypot(baseVisPos.x - fromX, baseVisPos.z - fromZ);
    visPos.x = baseVisPos.x;
    visPos.y = baseVisPos.y + exLiftYSm;
    visPos.z = baseVisPos.z;
    interpFace = prevPhysFace + angDiff(prevPhysFace, currPhysFace) * alpha;
    postMoveFace = P.face;
    moveSteppedThisFrame = true;
  }

  /* ============================================================================
   * 2. SMOOTH BLENDED LOCOMOTION, SWIMMING & FREE FLIGHT ANIMATION ENGINE
   * ============================================================================ */
  function animateScarfTail(tail, ti, t, locSp, sway, dt) {
    if (!tail) return;
    const freq = 3.6 + locSp * 4.8 + W.wSwimMove * 2.4 + W.wFlyMove * 5.2 + W.wFlyBoost * 9.6 + W.wSkyUlt * 8.2 + W.wExSkill * 6.5;
    const amp = 0.035 + locSp * 0.13 + W.wSwim * 0.08 + W.wFly * 0.055 + W.wFlyBoost * 0.095 + W.wSkyUlt * 0.095 + W.wExSkill * 0.08;
    const zBase = ti ? -0.05 : 0.05;
    for (let i = 0; i < tail.length; i++) {
      const seg = tail[i];
      const wave = Math.sin(t * freq - i * 1.15 - ti * 1.3) * amp;
      const tx = (i ? 0.05 : 0.09) + sway * (0.72 - i * 0.08) + wave;
      const tz = zBase - AP.chRy * 0.30 * (i + 1) * 0.45 + Math.cos(t * 2.8 + i + ti) * 0.035;
      seg.rotation.x = damp(seg.rotation.x, tx, Math.max(4, 10 - i), dt);
      seg.rotation.z = damp(seg.rotation.z, tz, 7, dt);
    }
  }

  function animateHero(rawDt, tArg) {
    const R = hero;
    if (!R || !R.root) return;

    const dt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0.0001, 0.05) : 0;
    const t = Number.isFinite(tArg) ? tArg : simTime;

    // Sync any external P.pos changes (teleport, respawn, cutscene, or Boss Gravity Vortex Pull)
    syncExternalPosDelta();

    // Update combo/expression/visual highlight timers safely
    if (dt > 0) {
      if (P.comboT > 0) P.comboT = Math.max(0, P.comboT - dt);
      else if (P.atk <= 0) P.combo = 0;
      if (P.hurtT > 0) P.hurtT = Math.max(0, P.hurtT - dt);
      if (P.joyT > 0) P.joyT = Math.max(0, P.joyT - dt);
      if (perfectDodgeFlash > 0) perfectDodgeFlash = Math.max(0, perfectDodgeFlash - dt * 2.2);
    }

    // Refresh water depth & flight altitude (handles title screen or external P.pos placement cleanly)
    const curTerrH = sampleSmoothTerrainH(P.pos.x, P.pos.z);
    waterDepth = WATER_Y - curTerrH;
    P.waterDepth = Math.max(0, waterDepth);
    if (P.flying || P.skyUlt > 0) {
      P.flyAlt = Math.max(0, P.pos.y - Math.max(curTerrH, WATER_Y));
    }

    // Smooth visual facing:
    //   - Spin skill follows exact P.face tornado rotation
    //   - External combat snaps (e.g. startAttack snapping P.face toward enemy) blend smoothly at k=24
    //   - Normal locomotion locks directly onto exact 120Hz interpolated interpFace (ZERO jitter!)
    const safePFace = Number.isFinite(P.face) ? P.face : visFace;
    if (P.spin > 0) {
      visFace = safePFace;
      prevPhysFace = currPhysFace = interpFace = postMoveFace = safePFace;
    } else if (Math.abs(angDiff(postMoveFace, safePFace)) > 0.0005) {
      prevPhysFace = currPhysFace = interpFace = postMoveFace = safePFace;
      if (dt > 0) {
        visFace += angDiff(visFace, safePFace) * (1 - Math.exp(-24 * dt));
      } else {
        visFace = safePFace;
      }
    } else if (moveSteppedThisFrame) {
      const remFace = angDiff(visFace, interpFace);
      if (Math.abs(remFace) > 0.002 && dt > 0) {
        visFace += remFace * (1 - Math.exp(-22 * dt));
      } else {
        visFace = interpFace;
      }
    } else if (dt > 0) {
      const faceK = (P.atk > 0 || P.dash > 0) ? 22 : (P.swimming ? 9.5 : 15);
      visFace += angDiff(visFace, safePFace) * (1 - Math.exp(-faceK * dt));
    } else {
      visFace = safePFace;
    }
    const steppedThisFrame = moveSteppedThisFrame;
    moveSteppedThisFrame = false;

    // If caller drives animateHero without updateMove (e.g. cutscenes or headless pose tests), keep emote timer advancing
    if (!steppedThisFrame && dt > 0 && P.emote) {
      P.emoteT += dt;
      emoteHoldT += dt;
    }

    // Sample 5 Anime Sakuga Extra Skills (P.exSkill) via locked sampleKaitoSkillPose contract
    const exActiveAnim = isExSkillActive();
    let exSkillSample = null;
    if (exActiveAnim && typeof sampleKaitoSkillPose === 'function') {
      for (let i = 0; i < AP_KEYS.length; i++) {
        const k = AP_KEYS[i];
        _exSkillPose[k] = AP_DEFAULTS[k];
      }
      exSkillSample = sampleKaitoSkillPose(P, t, _exSkillPose) || null;
    }

    const exSampleActive = !!(exActiveAnim && exSkillSample && exSkillSample.active);
    const targetExW = exSampleActive
      ? (Number.isFinite(exSkillSample.weight) ? clamp(exSkillSample.weight, 0, 1) : 1)
      : 0;
    const targetExLiftY = exSampleActive && Number.isFinite(exSkillSample.liftY)
      ? Math.max(0, exSkillSample.liftY)
      : 0;
    const targetExSpinYaw = exSampleActive && Number.isFinite(exSkillSample.spinYawAdd)
      ? exSkillSample.spinYawAdd
      : 0;

    if (exSampleActive) {
      exCamDistTarget = Number.isFinite(exSkillSample.camDistAdd) ? clamp(exSkillSample.camDistAdd, -2.5, 5.0) : 0;
      exCamFovTarget = Number.isFinite(exSkillSample.camFovAdd) ? clamp(exSkillSample.camFovAdd, -14.0, 16.0) : 0;
      exCamLookH = Number.isFinite(exSkillSample.lookH) ? clamp(exSkillSample.lookH, 0.45, 2.2) : null;
      exExprBlink = Number.isFinite(exSkillSample.blink) ? clamp(exSkillSample.blink, 0, 1) : 0;
      exExprAngry = Number.isFinite(exSkillSample.angry) ? clamp(exSkillSample.angry, 0, 1) : 0;
      exExprJoy = Number.isFinite(exSkillSample.joy) ? clamp(exSkillSample.joy, 0, 1) : 0;
      exExprShout = Number.isFinite(exSkillSample.shout) ? clamp(exSkillSample.shout, 0, 1) : 0;
      if (targetExLiftY > peakExLiftY) peakExLiftY = targetExLiftY;
    } else {
      exCamDistTarget = 0;
      exCamFovTarget = 0;
      exCamLookH = null;
      if (W.wExSkill <= 0.005) {
        exExprBlink = 0;
        exExprAngry = 0;
        exExprJoy = 0;
        exExprShout = 0;
      }
    }

    if (dt > 0) {
      // Smooth acrobatic vertical lift (phoenixSpin / swordRain) & elastic landing knee compression on descent
      const liftSt = targetExLiftY >= exLiftYSm ? 0.044 : 0.052;
      exLiftYSm = Math.max(0, springDamp(exLiftYSm, targetExLiftY, exLiftVel, 'y', liftSt, dt));
      if (peakExLiftY > 0.35 && targetExLiftY < 0.14 && exLiftYSm < 0.18 && !P.flying && !P.swimming) {
        const exLandBoost = clamp(0.46 + peakExLiftY * 0.22, 0.46, 0.92);
        landImpactW = Math.max(landImpactW, exLandBoost);
        landImpulse = Math.max(landImpulse, exLandBoost);
        peakExLiftY = 0;
      } else if (!exSampleActive && exLiftYSm < 0.02) {
        peakExLiftY = 0;
      }

      // Smooth visual spinYawAdd (wraps cleanly on skill exit so 4*PI never unwinds backwards!)
      if (exSampleActive) {
        if (!exWasActiveAnim) {
          exSpinYawSm = targetExSpinYaw;
        } else {
          exSpinYawSm = damp(exSpinYawSm, targetExSpinYaw, 28, dt);
        }
      } else {
        if (exWasActiveAnim) {
          exSpinYawSm = angDiff(0, exSpinYawSm);
        }
        exSpinYawSm = damp(exSpinYawSm, 0, 14, dt);
        if (Math.abs(exSpinYawSm) < 0.0005) exSpinYawSm = 0;
      }
    } else {
      exLiftYSm = targetExLiftY;
      exLiftVel.y = 0;
      exSpinYawSm = exSampleActive ? targetExSpinYaw : 0;
      if (!exSampleActive) peakExLiftY = 0;
    }
    exWasActiveAnim = exSampleActive;

    // Combine 120Hz interpolated baseVisPos with acrobatic skill liftY cleanly (zero drift/double-add!)
    visPos.x = baseVisPos.x;
    visPos.y = baseVisPos.y + exLiftYSm;
    visPos.z = baseVisPos.z;

    // Compute critically-damped angular turning velocity (turnRateSm) for silky velocity-driven cornering bank
    if (dt > 0.0005 && P.spin <= 0 && !exSampleActive) {
      const rawTurnRate = clamp(angDiff(prevFaceForTurn, visFace) / dt, -7.5, 7.5);
      turnRateSm = clamp(springDamp(turnRateSm, rawTurnRate, turnRateVel, 'v', 0.075, dt), -7.5, 7.5);
    } else if (dt > 0) {
      turnRateSm = springDamp(turnRateSm, 0, turnRateVel, 'v', 0.075, dt);
    } else {
      turnRateSm = 0;
      turnRateVel.v = 0;
    }
    smoothTurn = turnRateSm;
    prevFaceForTurn = visFace;

    // Track smoothed forward acceleration (accelFwdSm) & deceleration braking settle (brakeW)
    const sp = P.speed || 0;
    const spNorm = clamp(sp / RUN_SPEED, 0, 1.8);
    const fwdSp = P.vel
      ? (P.vel.x * Math.sin(visFace) + P.vel.z * Math.cos(visFace))
      : sp;
    const canTrackLandAccel = !P.flying && !P.swimming && !(P.skyUlt > 0) && P.grounded &&
      P.posture === 'stand' && !P.emote && P.dash <= 0 && !isCombatBusy();
    if (dt > 0.0005) {
      if (canTrackLandAccel) {
        if (sp > 4.0) recentFastT = 0.38;
        else if (recentFastT > 0) recentFastT = Math.max(0, recentFastT - dt);

        const rawAccel = clamp((fwdSp - prevFwdSpeed) / dt, -26, 26);
        accelFwdSm = clamp(springDamp(accelFwdSm, rawAccel, accelFwdVel, 'v', 0.085, dt), -18, 18);

        if (recentFastT > 0 && accelFwdSm < -2.0 && fwdSp < prevFwdSpeed + 0.05) {
          const brakeRaw = clamp((-accelFwdSm - 2.0) / 11.0, 0, 1) * clamp(recentFastT / 0.25, 0, 1);
          brakeImpulse = Math.max(brakeImpulse, brakeRaw * 0.96);
        } else if (accelFwdSm > 2.2) {
          brakeImpulse = Math.max(0, brakeImpulse - dt * 10.0);
        } else {
          brakeImpulse = Math.max(0, brakeImpulse - dt * 3.5);
        }
      } else {
        recentFastT = 0;
        accelFwdSm = springDamp(accelFwdSm, 0, accelFwdVel, 'v', 0.075, dt);
        brakeImpulse = Math.max(0, brakeImpulse - dt * 9.0);
      }
      brakeW = clamp(springDamp(brakeW, canTrackLandAccel ? brakeImpulse : 0, brakeVel, 'v', 0.062, dt), 0, 1);
    } else {
      accelFwdSm = 0;
      accelFwdVel.v = 0;
      brakeImpulse = 0;
      brakeW = 0;
      brakeVel.v = 0;
    }
    prevFwdSpeed = Number.isFinite(fwdSp) ? fwdSp : 0;

    // Smooth head look-ahead into active turns and nearby threat/target direction
    let targetHeadLookYaw = 0;
    if (!P.dead && P.spin <= 0 && !exSampleActive && P.posture === 'stand' && !P.emote) {
      const turnLead = clamp(turnRateSm * 0.115 + angDiff(visFace, P.faceT) * 0.28, -0.34, 0.34);
      targetHeadLookYaw = turnLead;
      if (G && G.run && typeof nearestMon === 'function' && sp < SPRINT_SPEED * 0.9) {
        const nearLook = nearestMon(10);
        if (nearLook && nearLook.pos) {
          const toTargetYaw = Math.atan2(nearLook.pos.x - visPos.x, nearLook.pos.z - visPos.z);
          const relYaw = angDiff(visFace, toTargetYaw);
          if (Math.abs(relYaw) < 1.35) {
            const targetBias = clamp(relYaw, -0.38, 0.38) * (sp < 0.8 ? 0.52 : 0.28);
            targetHeadLookYaw = clamp(turnLead * 0.72 + targetBias, -0.38, 0.38);
          }
        }
      }
    }
    if (dt > 0) {
      headLookYawSm = clamp(springDamp(headLookYawSm, targetHeadLookYaw, headLookVel, 'y', 0.135, dt), -0.40, 0.40);
    } else {
      headLookYawSm = targetHeadLookYaw;
      headLookVel.y = 0;
    }

    // Decay landing absorption cushion smoothly
    if (dt > 0) {
      landImpulse = Math.max(0, landImpulse - dt * 3.8);
    }

    /* ---------- UPDATE SMOOTH BLENDED LOCOMOTION WEIGHTS ---------- */
    const inAir = !P.flying && !P.gliding && !P.plunging && !(P.skyUlt > 0) && !P.swimming && !P.grounded && (airTime > 0.07 || P.vy > 1.2 || P.vy < -3.0);
    const combatSkillNow = P.atk > 0 || P.spin > 0 || P.wave > 0 || P.ult > 0 || P.skyUlt > 0 || exActiveAnim;
    const activeActionMode = P.emote || (P.posture !== 'stand' ? P.posture : null);
    const targetPostureW = (activeActionMode && !P.flying && !P.gliding && !P.plunging && !P.swimming && !(P.skyUlt > 0) && !combatSkillNow && P.dash <= 0) ? 1 : 0;

    if (dt > 0) {
      // Water-surface Hydro-Leap: W.wSwim temporarily yields to upright combat stance during water skills!
      const swimPoseTarget = (P.swimming && !combatSkillNow) ? 1 : 0;
      const swimPoseK = combatSkillNow ? 22.0 : (P.swimming ? 8.5 : 10.5);
      W.wSwim = damp(W.wSwim, swimPoseTarget, swimPoseK, dt);
      const swimMoveTarget = (P.swimming && !combatSkillNow) ? clamp(sp / 3.8, 0, 1) : 0;
      W.wSwimMove = damp(W.wSwimMove, swimMoveTarget, combatSkillNow ? 18.0 : 7.2, dt);
      W.wSwimFast = damp(W.wSwimFast, (P.swimming && P.swimFast && !combatSkillNow) ? 1 : 0, combatSkillNow ? 18.0 : 6.8, dt);
      const wadeTarget = (!P.swimming && !P.flying && !P.gliding && !P.plunging && !(P.skyUlt > 0) && P.wading) ? clamp((waterDepth - WADE_ENTER) / (SWIM_ENTER - WADE_ENTER), 0, 1) : 0;
      W.wWade = damp(W.wWade, wadeTarget, 8.0, dt);

      // 3D Anime Free Flight, Wind Glider & Plunge Attack weights
      W.wFly = damp(W.wFly, P.flying ? 1 : 0, P.flying ? 10.5 : 11.5, dt);
      const flyMoveTarget = P.flying ? clamp(sp / 8.5, 0, 1) : 0;
      W.wFlyMove = damp(W.wFlyMove, flyMoveTarget, P.flying ? 7.0 : 10.0, dt);
      W.wFlyBoost = damp(W.wFlyBoost, (P.flying && P.flyBoost) ? 1 : 0, (P.flying && P.flyBoost) ? 7.5 : 8.5, dt);
      W.wGlide = damp(W.wGlide, P.gliding ? 1 : 0, P.gliding ? 11.5 : 14.0, dt);
      P.glideBlend = clamp(W.wGlide, 0, 1);
      W.wPlunge = damp(W.wPlunge, P.plunging ? 1 : 0, P.plunging ? 26.0 : 12.0, dt);

      W.wAir = damp(W.wAir, inAir ? 1 : 0, inAir ? 13 : 17, dt);
      W.wLand = damp(W.wLand, landImpulse, 24, dt);
      W.wDash = damp(W.wDash, P.dash > 0 ? 1 : 0, P.dash > 0 ? 26 : 11, dt);
      // Fast dodge-cancel fade when P.dash > 0 so Kaito snaps smoothly into dash pose
      const combatFadeOut = P.dash > 0 ? 28 : 11;
      W.wAtk = damp(W.wAtk, P.atk > 0 ? 1 : 0, P.atk > 0 ? 28 : combatFadeOut, dt);
      W.wSpin = damp(W.wSpin, P.spin > 0 ? 1 : 0, P.spin > 0 ? 26 : combatFadeOut, dt);
      W.wWave = damp(W.wWave, P.wave > 0 ? 1 : 0, P.wave > 0 ? 26 : combatFadeOut, dt);
      W.wUlt = damp(W.wUlt, P.ult > 0 ? 1 : 0, P.ult > 0 ? 26 : (P.dash > 0 ? 28 : 10), dt);
      W.wSkyUlt = damp(W.wSkyUlt, P.skyUlt > 0 ? 1 : 0, P.skyUlt > 0 ? 28 : (P.dash > 0 ? 28 : 9.5), dt);
      W.wExSkill = damp(W.wExSkill, targetExW, targetExW > W.wExSkill ? 26 : combatFadeOut, dt);

      // Smooth posture / emote blend weight (0..1)
      const postK = targetPostureW > 0.5 ? 8.5 : 11.0;
      P.postureW = clamp(damp(P.postureW, targetPostureW, postK, dt), 0, 1);
      W.wPosture = P.postureW;

      // Ground locomotion regime weights (Idle / Walk / Run / Sprint)
      // Walk mode cleanly ramps wWalk -> 1.0 while keeping wRun = 0!
      const landFactor = clamp((1 - W.wSwim) * (1 - W.wAir) * (1 - W.wFly) * (1 - W.wGlide) * (1 - W.wPlunge) * (1 - W.wSkyUlt), 0, 1);
      let rIdle, rWalk, rRun, rSprint;
      if (P.walkMode && !P.sprinting && P.dash <= 0 && P.posture === 'stand') {
        const walkNorm = clamp(sp / WALK_SPEED, 0, 1);
        rIdle = smoothstep(0.36, 0.04, walkNorm);
        rWalk = smoothstep(0.04, 0.36, walkNorm);
        rRun = 0;
        rSprint = 0;
      } else {
        rIdle = smoothstep(0.85, 0.12, sp);
        rWalk = smoothstep(0.10, 1.40, sp) * smoothstep(4.60, 2.80, sp);
        rRun = smoothstep(2.60, 5.20, sp) * smoothstep(10.20, 8.20, sp);
        rSprint = smoothstep(8.00, 10.10, sp);
      }
      const rSum = rIdle + rWalk + rRun + rSprint || 1;
      rIdle = (rIdle / rSum) * landFactor;
      rWalk = (rWalk / rSum) * landFactor;
      rRun = (rRun / rSum) * landFactor;
      rSprint = (rSprint / rSum) * landFactor;

      W.wIdle = damp(W.wIdle, rIdle, 11, dt);
      W.wWalk = damp(W.wWalk, rWalk, 12, dt);
      W.wRun = damp(W.wRun, rRun, 12, dt);
      W.wSprint = damp(W.wSprint, rSprint, 12, dt);
    } else {
      W.wGlide = P.gliding ? 1 : 0;
      P.glideBlend = W.wGlide;
      W.wPlunge = P.plunging ? 1 : 0;
      W.wExSkill = targetExW;
      P.postureW = targetPostureW;
      W.wPosture = P.postureW;
    }

    // Smooth stride phase (advances smoothly with speed; settles gently to neutral when stopping — NEVER freezes mid-stride!)
    const strideBlend = clamp(W.wWalk * 0.58 + W.wRun * 1.0 + W.wSprint * 1.22, 0, 1.25);
    if (dt > 0) {
      if (sp > 0.18 && !P.flying && !P.gliding && !P.plunging && !(P.skyUlt > 0) && !P.swimming && P.grounded && P.posture === 'stand' && !P.emote) {
        // Drive the gait from the distance actually covered after collisions.
        // A stride lengthens from 2.5m walking to 4.35m running, 5.2m sprinting.
        const stride = 2.5 + 1.85 * smoothstep(WALK_SPEED, RUN_SPEED, sp)
          + 0.85 * smoothstep(RUN_SPEED, SPRINT_SPEED, sp);
        if (steppedThisFrame) P.runPh += TAU * Math.min(strideDistance, dt * 12) / stride;
        // Exact walk/run stride foot-plant phase crossings (sin(runPh) zero-crossings!)
        const strideHalf = Math.floor(P.runPh / Math.PI);
        if (strideHalf !== lastStrideHalf) {
          lastStrideHalf = strideHalf;
          if (P.wading && sp > 0.75) {
            const side = (strideHalf % 2 === 0) ? 1 : -1;
            const fx = visPos.x + Math.cos(visFace) * (side * 0.16);
            const fz = visPos.z - Math.sin(visFace) * (side * 0.16);
            const wadeStrength = clamp(0.28 + waterDepth * 0.55 + spNorm * 0.25, 0.25, 0.95);
            emitSplash(fx, WATER_Y, fz, wadeStrength, false);
          } else if (typeof onFootstep === 'function' && sp > 0.55) {
            onFootstep(visPos, clamp(sp / RUN_SPEED, 0, 1.5), !!P.sprinting);
          }
        }
      } else {
        // Gently settle phase toward nearest neutral multiple of PI while strideBlend fades to 0
        const targetNeutral = Math.round(P.runPh / Math.PI) * Math.PI;
        P.runPh = damp(P.runPh, targetNeutral, 6.5, dt);
      }

      // Swimming phases (treading water + active freestyle stroke cycles)
      swimTreadPh += dt * 3.1;
      const strokeRate = 4.6 + W.wSwimMove * 1.4 + W.wSwimFast * 2.8;
      swimStrokePh += dt * strokeRate * (0.25 + 0.75 * W.wSwimMove);

      // Emit rhythmic water ripples & splashes on every left/right arm stroke catch!
      if (P.swimming && W.wSwimMove > 0.28) {
        const strokeHalf = Math.floor(swimStrokePh / Math.PI);
        if (strokeHalf !== lastStrokeHalf) {
          lastStrokeHalf = strokeHalf;
          const side = (strokeHalf % 2 === 0) ? 1 : -1;
          const sx = visPos.x + Math.sin(visFace) * 0.62 + Math.cos(visFace) * (side * 0.36);
          const sz = visPos.z + Math.cos(visFace) * 0.62 - Math.sin(visFace) * (side * 0.36);
          const strokeStrength = W.wSwimFast > 0.35 ? 1.15 : 0.76;
          emitSplash(sx, WATER_Y, sz, strokeStrength, true);
        }
      }
    }

    // Step sword sheath/draw state machine & reconcile left-hip sayaMount <-> right-hand swordMount
    stepSwordState(dt);
    const dw = swordDrawnW;

    /* ---------- BUILD LAYERED TARGET POSES ---------- */
    // Multi-harmonic natural idle breathing + gentle standing contrapposto weight shift
    const brPrimary = Math.sin(t * 1.95);
    const brHarmonic = Math.sin(t * 3.90 - 0.65) * 0.28 + Math.sin(t * 0.62) * 0.35;
    const br = brPrimary * 0.72 + brHarmonic * 0.28;
    const idleShift = Math.sin(t * 0.58) * 0.65 + Math.sin(t * 1.16 + 0.9) * 0.35;
    const sL = Math.sin(P.runPh);       // +1 Left heel strike, -1 Left toe-off
    const cL = Math.cos(P.runPh);       // +1 Left mid-swing,   -1 Left mid-stance
    const sR = -sL;
    const cR = -cL;
    const lSwingK = Math.max(0, Math.sin(P.runPh - 1.30 * Math.PI));
    const rSwingK = Math.max(0, Math.sin(P.runPh - 0.30 * Math.PI));
    const lLoadK = Math.max(0, Math.sin(P.runPh - 0.35 * Math.PI));
    const rLoadK = Math.max(0, Math.sin(P.runPh + 0.65 * Math.PI));

    // Velocity-driven cornering bank (clamped cleanly to +-0.14 rad on land with head counter-level!)
    const landLocoMask = clamp((1 - W.wSwim) * (1 - W.wFly) * (1 - W.wGlide) * (1 - W.wPlunge) * (1 - W.wAir) * (1 - W.wExSkill) * (1 - W.wPosture), 0, 1);
    const moveShare = clamp(W.wWalk + W.wRun + W.wSprint, 0, 1);
    const bankRun = clamp(turnRateSm * 0.062 * clamp(spNorm, 0, 1.35) * moveShare, -0.14, 0.14) * landLocoMask;
    const bankSwim = clamp(smoothTurn * 0.085 * W.wSwimMove, -0.26, 0.26) * W.wSwim;

    // Acceleration launch forward lean & deceleration braking settle (momentum-rich Genshin/WuWa feel!)
    const launchLean = clamp((accelFwdSm - 0.8) / 14.0, 0, 1) * clamp(1.0 - sp / 12.5, 0.15, 1.0) * landLocoMask * clamp(sp / 0.6, 0, 1);
    const effBrake = brakeW * landLocoMask;

    // Layer 1: Lifelike Human Ground Locomotion (Idle Breathing + Walk/Run/Sprint + Cornering Bank + Launch/Brake + Landing)
    const locSp = clamp(W.wWalk * 0.42 + W.wRun * 1.0 + W.wSprint * 1.30, 0, 1.30);
    const idleW = clamp(W.wIdle, 0, 1);
    const wkW = clamp(W.wWalk, 0, 1);
    const rnW = clamp(W.wRun, 0, 1);
    const spW = clamp(W.wSprint, 0, 1);
    const rsW = rnW + spW;
    const spRatio = spW / Math.max(0.001, rsW);
    const landCushion = W.wLand;
    const wadeLift = W.wWade * 0.28;

    // Pelvis / Hips: inverted-pendulum double-frequency walk vault + springy run flight + contralateral twist, corner bank & brake dip
    const walkHipY = 0.022 * Math.cos(P.runPh * 2.0);
    const runHipY = -0.048 * (0.5 - 0.5 * Math.cos(P.runPh * 2.0 - 0.65)) * (1 + spRatio * 0.25);

    let tHipY = (br * 0.012 - Math.abs(idleShift) * 0.006) * idleW + walkHipY * wkW + runHipY * rsW - landCushion * 0.16 - launchLean * 0.035 - effBrake * 0.095;
    let tHipRx = -0.025 * wkW - 0.05 * rnW - 0.11 * spW - landCushion * 0.08 - launchLean * 0.05 + effBrake * 0.06;
    let tHipRy = (0.14 + idleShift * 0.032) * idleW - sL * 0.08 * wkW - sL * (0.14 + spRatio * 0.05) * rsW;
    let tHipRz = (0.022 + idleShift * 0.026) * idleW - cL * 0.045 * wkW - cL * 0.035 * rsW - bankRun * 0.85;

    // Spine & Chest: multi-harmonic breathing chest rise + takeoff forward pitch + braking counter-lean + cornering bank
    let tSpRx = (-0.03 + br * 0.012) * idleW - 0.04 * wkW - 0.15 * rnW - 0.25 * spW - landCushion * 0.16 - launchLean * 0.14 + effBrake * 0.13;
    let tSpRz = -idleShift * 0.016 * idleW + cL * 0.018 * wkW - bankRun * 0.65;
    let tChRx = (-0.02 + br * 0.026) * idleW - 0.03 * wkW - 0.10 * rnW - 0.16 * spW - landCushion * 0.08 - launchLean * 0.10 + effBrake * 0.09;
    let tChRy = (-0.16 - idleShift * 0.028) * idleW + sL * 0.105 * wkW + sL * (0.22 + spRatio * 0.08) * rsW;
    let tChRz = -idleShift * 0.014 * idleW + cL * 0.022 * wkW - bankRun * 0.48;

    // Stabilized head: counter-level bank (eyes stay level!), smooth turn/target look-ahead, subtle idle gaze life
    let tHdRx = (0.03 - br * 0.014 + Math.sin(t * 0.45 + 1.2) * 0.016) * idleW + 0.045 * wkW + 0.14 * rnW + 0.24 * spW + landCushion * 0.12 + launchLean * 0.12 - effBrake * 0.08;
    let tHdRy = (0.10 + Math.sin(t * 0.41) * 0.052) * idleW - sL * 0.045 * wkW - sL * 0.09 * rsW + headLookYawSm * (1 - W.wPosture) * (1 - W.wExSkill);
    let tHdRz = (-0.025 + idleShift * 0.018) * idleW - cL * 0.015 * wkW + bankRun * 0.72;

    // Right arm on ground: contralateral natural swing when unarmed (dw=0) <-> poised katana carry when drawn (dw=1)
    const dRArmX = (0.06 + br * 0.03) * idleW + (-0.18 + sL * 0.14) * wkW + (-0.50 + sL * 0.18) * (rnW + spW * 1.15);
    const dRArmY = -0.16 * idleW - 0.18 * wkW - 0.22 * rsW;
    const dRArmZ = -1.20 * idleW - 1.14 * wkW - 1.06 * rnW - 0.98 * spW + landCushion * 0.20 + effBrake * 0.08;
    const dRElX = 0.10 * idleW + 0.14 * locSp;
    const dRElY = 0.38 * idleW + 0.34 * wkW + 0.30 * rsW + landCushion * 0.24;
    const dRHandY = -0.10 * idleW - 0.14 * wkW - 0.16 * rsW;
    const dRHandZ = -0.14 * idleW - 0.18 * wkW - 0.22 * rsW;

    const uRArmX = (-0.02 + br * 0.024) * idleW + sL * 0.38 * wkW + sL * (0.84 + spRatio * 0.24) * rsW + landCushion * 0.22 - effBrake * 0.12;
    const uRArmY = -0.05 * idleW - 0.06 * wkW - 0.10 * rsW;
    const uRArmZ = -1.30 * idleW - 1.26 * wkW - 1.16 * rnW - 1.08 * spW + landCushion * 0.26 + effBrake * 0.14;
    const uRElX = 0;
    const uRElY = 0.22 * idleW + (0.28 + Math.max(0, sL) * 0.12 + Math.max(0, cL) * 0.05) * wkW + (0.94 + Math.max(0, sL) * 0.50 + spRatio * 0.18) * rsW + landCushion * 0.28 + effBrake * 0.18;
    const uRHandY = -0.05 - cL * 0.06 * wkW - cL * 0.05 * rsW;
    const uRHandZ = -0.04 - cL * 0.05 * wkW;

    let tRArmX = lerp(uRArmX, dRArmX, dw);
    let tRArmY = lerp(uRArmY, dRArmY, dw);
    let tRArmZ = lerp(uRArmZ, dRArmZ, dw);
    let tRElX = lerp(uRElX, dRElX, dw);
    let tRElY = lerp(uRElY, dRElY, dw);
    let tRHandY = lerp(uRHandY, dRHandY, dw);
    let tRHandZ = lerp(uRHandZ, dRHandZ, dw);

    // Left arm (contralateral opposite-phase swing with natural hip/saya clearance, soft walk curve -> ~85 deg run pump)
    let tLArmX = (-0.06 + br * 0.024) * idleW + sR * 0.38 * wkW + sR * (0.86 + spRatio * 0.24) * rsW + landCushion * 0.22 + effBrake * 0.16;
    let tLArmY = 0.05 * idleW + 0.06 * wkW + 0.10 * rsW;
    let tLArmZ = 1.08 * idleW + 1.12 * wkW + 1.08 * rnW + 1.04 * spW - landCushion * 0.26 - effBrake * 0.14;
    let tLElX = 0;
    let tLElY = -0.22 * idleW - (0.28 + Math.max(0, sR) * 0.12 + Math.max(0, cR) * 0.05) * wkW - (0.94 + Math.max(0, sR) * 0.50 + spRatio * 0.18) * rsW - landCushion * 0.28 - effBrake * 0.20;
    let tLHandY = 0.05 + cR * 0.06 * wkW + cR * 0.05 * rsW;
    let tLHandZ = 0.07 + cR * 0.05 * wkW;

    // Legs on ground: true heel-to-toe walk roll + high-knee run drive + trailing heel kick + elastic landing & braking knees
    const walkLLegX = sL * (0.44 + wadeLift * 0.55);
    const walkRLegX = sR * (0.44 + wadeLift * 0.55);
    const runLLegX = 0.10 + sL * (0.88 + spRatio * 0.20 + wadeLift);
    const runRLegX = 0.10 + sR * (0.88 + spRatio * 0.20 + wadeLift);

    const walkLKnee = -(0.05 + lSwingK * (0.56 + wadeLift * 0.65) + lLoadK * lLoadK * 0.14);
    const walkRKnee = -(0.05 + rSwingK * (0.56 + wadeLift * 0.65) + rLoadK * rLoadK * 0.14);
    const runLKnee = -(0.10 + lSwingK * (1.22 + spRatio * 0.28 + wadeLift) + lLoadK * lLoadK * 0.26);
    const runRKnee = -(0.10 + rSwingK * (1.22 + spRatio * 0.28 + wadeLift) + rLoadK * rLoadK * 0.26);

    // True heel-to-toe ankle roll (+0.18 dorsiflexion at heel-strike -> 0 flat mid-stance -> -0.28 plantarflexion push-off!)
    const walkLFoot = (sL > 0 ? sL * 0.18 : sL * 0.28) + Math.max(0, cL) * 0.08;
    const walkRFoot = (sR > 0 ? sR * 0.18 : sR * 0.28) + Math.max(0, cR) * 0.08;
    const runLFoot = (sL > 0 ? sL * 0.20 : sL * 0.36) + Math.max(0, cL) * 0.12;
    const runRFoot = (sR > 0 ? sR * 0.20 : sR * 0.36) + Math.max(0, cR) * 0.12;

    let tRLegX = 0.05 * idleW + walkRLegX * wkW + runRLegX * rsW + landCushion * 0.28 + effBrake * 0.22;
    let tLLegX = -0.05 * idleW + walkLLegX * wkW + runLLegX * rsW + landCushion * 0.28 - effBrake * 0.14;
    let tRLegY = -0.08 * idleW - 0.03 * wkW - 0.04 * rsW;
    let tLLegY = 0.08 * idleW + 0.03 * wkW + 0.04 * rsW;
    let tRLegZ = 0.075 * idleW + 0.025 * wkW + 0.028 * rsW + landCushion * 0.05 + effBrake * 0.04;
    let tLLegZ = -0.075 * idleW - 0.025 * wkW - 0.028 * rsW - landCushion * 0.05 - effBrake * 0.04;
    let tRKnee = -(0.06 + Math.max(0, idleShift) * 0.035) * idleW + walkRKnee * wkW + runRKnee * rsW - landCushion * 0.55 - effBrake * 0.34;
    let tLKnee = -(0.08 + Math.max(0, -idleShift) * 0.035) * idleW + walkLKnee * wkW + runLKnee * rsW - landCushion * 0.55 - effBrake * 0.28;
    let tRFoot = 0.02 * idleW + walkRFoot * wkW + runRFoot * rsW + landCushion * 0.24 + effBrake * 0.12;
    let tLFoot = 0.02 * idleW + walkLFoot * wkW + runLFoot * rsW + landCushion * 0.24 + effBrake * 0.08;

    // Layer 2: Lifelike 4-Phase Human Jump (Phase 1 Takeoff -> Phase 2 Apex Hang -> Phase 3 Descent Prep; Phase 4 Landing in W.wLand!)
    if (W.wAir > 0.001) {
      const a = W.wAir;
      const pTake = clamp(jumpTakeoffT / JUMP_TAKEOFF_DUR, 0, 1);
      const pDesc = (1 - pTake) * smoothstep(-1.6, -5.0, P.vy);
      const pApex = clamp(1 - pTake - pDesc, 0, 1);

      const jHipY = 0.06 * pTake + 0.02 * pApex - 0.03 * pDesc;
      const jHipRx = 0.04 * pTake - 0.06 * pApex - 0.10 * pDesc;
      const jSpRx = 0.06 * pTake - 0.07 * pApex - 0.14 * pDesc;
      const jChRx = 0.05 * pTake - 0.05 * pApex - 0.08 * pDesc;
      const jHdRx = -0.06 * pTake + 0.06 * pApex + 0.16 * pDesc;

      const jRArmX = lerp(0.92 * pTake + 0.36 * pApex + 0.52 * pDesc, 0.52 * pTake + 0.22 * pApex + 0.28 * pDesc, dw);
      const jRArmZ = lerp(-0.96 * pTake - 0.68 * pApex - 0.56 * pDesc, -0.94 * pTake - 0.78 * pApex - 0.72 * pDesc, dw);
      const jRElY = lerp(0.66 * pTake + 0.54 * pApex + 0.42 * pDesc, 0.52 * pTake + 0.48 * pApex + 0.40 * pDesc, dw);
      const jRHandZ = lerp(-0.06, -0.16, dw);

      const jLArmX = 0.96 * pTake + 0.40 * pApex + 0.54 * pDesc;
      const jLArmZ = 0.96 * pTake + 0.68 * pApex + 0.56 * pDesc;
      const jLElY = -(0.66 * pTake + 0.54 * pApex + 0.42 * pDesc);

      // Takeoff: strong drive + trailing plantarflexion; Apex: graceful lead-knee tuck (+0.68 thigh / -0.92 knee); Descent: reach down to brace!
      const jLLegX = 0.76 * pTake + 0.68 * pApex + 0.26 * pDesc;
      const jRLegX = -0.34 * pTake - 0.18 * pApex + 0.12 * pDesc;
      const jLKnee = -(0.82 * pTake + 0.92 * pApex + 0.30 * pDesc);
      const jRKnee = -(0.18 * pTake + 0.44 * pApex + 0.26 * pDesc);
      const jLFoot = -0.20 * pTake - 0.26 * pApex + 0.08 * pDesc;
      const jRFoot = -0.46 * pTake - 0.24 * pApex + 0.08 * pDesc;

      tHipY = lerp(tHipY, jHipY, a);
      tHipRx = lerp(tHipRx, jHipRx, a);
      tSpRx = lerp(tSpRx, jSpRx, a);
      tChRx = lerp(tChRx, jChRx, a);
      tHdRx = lerp(tHdRx, jHdRx, a);
      tRArmX = lerp(tRArmX, jRArmX, a);
      tRArmZ = lerp(tRArmZ, jRArmZ, a);
      tRElY = lerp(tRElY, jRElY, a);
      tRHandZ = lerp(tRHandZ, jRHandZ, a);
      tLArmX = lerp(tLArmX, jLArmX, a);
      tLArmZ = lerp(tLArmZ, jLArmZ, a);
      tLElY = lerp(tLElY, jLElY, a);
      tRLegX = lerp(tRLegX, jRLegX, a);
      tLLegX = lerp(tLLegX, jLLegX, a);
      tRKnee = lerp(tRKnee, jRKnee, a);
      tLKnee = lerp(tLKnee, jLKnee, a);
      tRFoot = lerp(tRFoot, jRFoot, a);
      tLFoot = lerp(tLFoot, jLFoot, a);
    }

    // Layer 3: Blitz Dash Pose (blended smoothly by W.wDash)
    if (W.wDash > 0.001) {
      const d = W.wDash;
      tHipY = lerp(tHipY, -0.14, d);
      tHipRx = lerp(tHipRx, -0.18, d);
      tSpRx = lerp(tSpRx, -0.34, d);
      tChRx = lerp(tChRx, -0.20, d);
      tHdRx = lerp(tHdRx, 0.34, d);
      tRArmX = lerp(tRArmX, lerp(-0.56, -0.82, dw), d);
      tRArmY = lerp(tRArmY, lerp(-0.10, -0.22, dw), d);
      tRArmZ = lerp(tRArmZ, lerp(-0.98, -0.94, dw), d);
      tRElY = lerp(tRElY, lerp(0.56, 0.24, dw), d);
      tRHandZ = lerp(tRHandZ, lerp(-0.06, -0.18, dw), d);
      tLArmX = lerp(tLArmX, 0.42, d);
      tLArmZ = lerp(tLArmZ, 0.94, d);
      tLElY = lerp(tLElY, -0.72, d);
      tRLegX = lerp(tRLegX, -0.46, d);
      tLLegX = lerp(tLLegX, 0.52, d);
      tRKnee = lerp(tRKnee, -0.38, d);
      tLKnee = lerp(tLKnee, -0.60, d);
    }

    // Layer 4: SWIMMING POSE (Treading Water <-> Active Freestyle Swim, blended by W.wSwim & W.wSwimMove)
    if (W.wSwim > 0.001) {
      const sw = W.wSwim;
      const mv = W.wSwimMove;
      const fast = W.wSwimFast;

      // 4A. Treading water (idle floating upright, horizontal arm sculling, soft underwater leg kicks)
      const trS = Math.sin(swimTreadPh);
      const trC = Math.cos(swimTreadPh);
      const trLegS = Math.sin(swimTreadPh * 1.45);
      const trLegS2 = Math.sin(swimTreadPh * 1.45 + Math.PI);

      const trHipY = trS * 0.032;
      const trHipRx = -0.14;
      const trHipRy = trC * 0.08;
      const trHipRz = trS * 0.03;
      const trSpRx = 0.03;
      const trChRx = 0.05 + trS * 0.02;
      const trChRy = -trC * 0.10;
      const trHdRx = 0.14; // Chin cleanly above waterline
      const trHdRy = trC * 0.06;

      // Horizontal sculling figure-8 sweeps
      const trRArmX = 0.52 + trS * 0.26;
      const trRArmY = 0.34 + trC * 0.44;
      const trRArmZ = -0.64 + trS * 0.12;
      const trRElY = 0.72 + trS * 0.18;

      const trSL = Math.sin(swimTreadPh + 0.55);
      const trCL = Math.cos(swimTreadPh + 0.55);
      const trLArmX = 0.52 + trSL * 0.26;
      const trLArmY = -0.34 - trCL * 0.44;
      const trLArmZ = 0.64 - trSL * 0.12;
      const trLElY = -0.72 - trSL * 0.18;

      const trRLegX = 0.20 + trLegS * 0.36;
      const trLLegX = 0.20 + trLegS2 * 0.36;
      const trRKnee = -(0.46 + Math.max(0, -trLegS) * 0.46);
      const trLKnee = -(0.46 + Math.max(0, -trLegS2) * 0.46);
      const trRFoot = -0.36;
      const trLFoot = -0.36;

      // 4B. Active Swimming (~68 deg forward pitch, alternating freestyle strokes + flutter kick + head up!)
      const stS = Math.sin(swimStrokePh);
      const stC = Math.cos(swimStrokePh);
      const stSL = -stS; // Left arm 180 deg opposite phase
      const stCL = -stC;
      const kickPh = swimStrokePh * 2.0;
      const kS = Math.sin(kickPh);
      const kC = Math.cos(kickPh);
      const kS2 = Math.sin(kickPh + Math.PI);
      const kC2 = Math.cos(kickPh + Math.PI);

      // Buoyant planing lift (+0.18) brings pitched torso/head cleanly at & above WATER_Y
      const mvHipY = 0.18 + Math.sin(swimStrokePh * 2.0) * 0.022;
      const mvHipRx = -(1.18 + fast * 0.06); // ~67.6 deg -> 71 deg forward horizontal pitch!
      const mvHipRy = stS * (0.20 + fast * 0.06) + bankSwim;
      const mvHipRz = stC * 0.05;
      const mvSpRx = 0.14; // Gentle dorsal arch lifts chest/shoulders
      const mvChRx = 0.20;
      const mvChRy = stS * (0.30 + fast * 0.08);
      const mvHdRx = 0.58 + fast * 0.04; // Head tilted cleanly up so face stays above water!
      const mvHdRy = -stS * 0.16 + clamp(smoothTurn * 0.08, -0.25, 0.25);

      // Alternating freestyle arm strokes
      const mvRArmX = 1.18 + 1.52 * stC;
      const mvRArmY = 0.22 * (1 - stC) * 0.5 + 0.18 * (-stS);
      const mvRArmZ = -0.88 + 0.42 * (-stS);
      const mvRElY = 0.30 + 0.72 * Math.abs(stS);

      const mvLArmX = 1.18 + 1.52 * stCL;
      const mvLArmY = -(0.22 * (1 - stCL) * 0.5 + 0.18 * (-stSL));
      const mvLArmZ = 0.88 - 0.42 * (-stSL);
      const mvLElY = -(0.30 + 0.72 * Math.abs(stSL));

      // Rhythmic 4-beat flutter kick trailing horizontally behind hips
      const kickAmp = 0.34 + fast * 0.14;
      const mvRLegX = -0.16 + kS * kickAmp;
      const mvLLegX = -0.16 + kS2 * kickAmp;
      const mvRKnee = -(0.20 + Math.max(0, kC) * (0.40 + fast * 0.12));
      const mvLKnee = -(0.20 + Math.max(0, kC2) * (0.40 + fast * 0.12));
      const mvRFoot = -0.52;
      const mvLFoot = -0.52;

      // Blend Treading <-> Active Swimming by W.wSwimMove, then blend over Land/Air by W.wSwim
      tHipY = lerp(tHipY, lerp(trHipY, mvHipY, mv), sw);
      tHipRx = lerp(tHipRx, lerp(trHipRx, mvHipRx, mv), sw);
      tHipRy = lerp(tHipRy, lerp(trHipRy, mvHipRy, mv), sw);
      tHipRz = lerp(tHipRz, lerp(trHipRz, mvHipRz, mv), sw);
      tSpRx = lerp(tSpRx, lerp(trSpRx, mvSpRx, mv), sw);
      tSpRz = lerp(tSpRz, bankSwim * 0.35, sw);
      tChRx = lerp(tChRx, lerp(trChRx, mvChRx, mv), sw);
      tChRy = lerp(tChRy, lerp(trChRy, mvChRy, mv), sw);
      tChRz = lerp(tChRz, bankSwim * 0.25, sw);
      tHdRx = lerp(tHdRx, lerp(trHdRx, mvHdRx, mv), sw);
      tHdRy = lerp(tHdRy, lerp(trHdRy, mvHdRy, mv), sw);
      tHdRz = lerp(tHdRz, -bankSwim * 0.35, sw);

      tRArmX = lerp(tRArmX, lerp(trRArmX, mvRArmX, mv), sw);
      tRArmY = lerp(tRArmY, lerp(trRArmY, mvRArmY, mv), sw);
      tRArmZ = lerp(tRArmZ, lerp(trRArmZ, mvRArmZ, mv), sw);
      tRElX = lerp(tRElX, 0.08, sw);
      tRElY = lerp(tRElY, lerp(trRElY, mvRElY, mv), sw);
      tRHandY = lerp(tRHandY, 0, sw);
      tRHandZ = lerp(tRHandZ, 0, sw);

      tLArmX = lerp(tLArmX, lerp(trLArmX, mvLArmX, mv), sw);
      tLArmY = lerp(tLArmY, lerp(trLArmY, mvLArmY, mv), sw);
      tLArmZ = lerp(tLArmZ, lerp(trLArmZ, mvLArmZ, mv), sw);
      tLElX = lerp(tLElX, 0.08, sw);
      tLElY = lerp(tLElY, lerp(trLElY, mvLElY, mv), sw);
      tLHandY = lerp(tLHandY, 0, sw);
      tLHandZ = lerp(tLHandZ, 0, sw);

      tRLegX = lerp(tRLegX, lerp(trRLegX, mvRLegX, mv), sw);
      tLLegX = lerp(tLLegX, lerp(trLLegX, mvLLegX, mv), sw);
      tRLegY = lerp(tRLegY, 0, sw);
      tLLegY = lerp(tLLegY, 0, sw);
      tRLegZ = lerp(tRLegZ, 0.06, sw);
      tLLegZ = lerp(tLLegZ, -0.06, sw);
      tRKnee = lerp(tRKnee, lerp(trRKnee, mvRKnee, mv), sw);
      tLKnee = lerp(tLKnee, lerp(trLKnee, mvLKnee, mv), sw);
      tRFoot = lerp(tRFoot, lerp(trRFoot, mvRFoot, mv), sw);
      tLFoot = lerp(tLFoot, lerp(trLFoot, mvLFoot, mv), sw);
    }

    // Layer 4.5: 3D ANIME FREE FLIGHT POSE (Majestic Levitation <-> 42° Cruise <-> 68° Sonic Super-Soar!)
    if (W.wFly > 0.001) {
      const fl = W.wFly;
      const mv = W.wFlyMove;
      const bst = W.wFlyBoost;
      const bankFly = clamp(smoothTurn * 0.11 * mv, -0.36, 0.36);
      const climbTilt = clamp((P.vy || 0) / 13.0, -1, 1);

      // 4.5A. Majestic Hovering Swordsman (vertical sine bob, proud upright chest, right knee tucked, toes pointed)
      const fBob = Math.sin(t * 2.5);
      const fBob2 = Math.cos(t * 1.85);
      const hvHipY = fBob * 0.055 + climbTilt * 0.04;
      const hvHipRx = 0.02 + climbTilt * 0.08;
      const hvHipRy = 0.16 + fBob2 * 0.04;
      const hvHipRz = fBob2 * 0.025;
      const hvSpRx = 0.06 + climbTilt * 0.05;
      const hvChRx = 0.08 + fBob * 0.02 + climbTilt * 0.05;
      const hvChRy = -0.14 - fBob2 * 0.04;
      const hvHdRx = -0.04 - climbTilt * 0.08;
      const hvHdRy = 0.10;

      const hvRArmX = lerp(0.04 + fBob * 0.04, -0.14 + fBob * 0.04, dw);
      const hvRArmY = lerp(-0.14, -0.22, dw);
      const hvRArmZ = lerp(-0.98 + fBob * 0.04, -0.94 + fBob * 0.04, dw);
      const hvRElX = lerp(0.04, 0.08, dw);
      const hvRElY = lerp(0.42 + fBob * 0.04, 0.36 + fBob * 0.04, dw);
      const hvRHandY = lerp(-0.08, -0.14, dw);
      const hvRHandZ = lerp(-0.08, -0.18, dw);

      const hvLArmX = 0.06 - fBob * 0.04;
      const hvLArmY = 0.16;
      const hvLArmZ = 0.96 - fBob * 0.04;
      const hvLElX = 0.04;
      const hvLElY = -0.44 - fBob * 0.04;
      const hvLHandY = 0.10;
      const hvLHandZ = 0.12;

      const hvRLegX = 0.44 + fBob * 0.03;
      const hvLLegX = -0.14 - fBob * 0.02;
      const hvRLegY = -0.10;
      const hvLLegY = 0.08;
      const hvRLegZ = 0.08;
      const hvLLegZ = -0.07;
      const hvRKnee = -0.68 - fBob * 0.03;
      const hvLKnee = -0.18 + fBob * 0.02;
      const hvRFoot = -0.45;
      const hvLFoot = -0.45;

      // 4.5B. Cruising (~42° forward aerodynamic lean, arched dorsal spine, head lifted, expressive roll banking)
      const crFloat = Math.sin(t * 3.4) * 0.028;
      const crHipY = 0.08 + crFloat;
      const crHipRx = -0.72 + climbTilt * 0.20;
      const crHipRy = 0.08;
      const crHipRz = -bankFly * 0.95;
      const crSpRx = 0.16 + climbTilt * 0.04;
      const crChRx = 0.22 + climbTilt * 0.04;
      const crChRy = -0.10;
      const crHdRx = 0.42 - climbTilt * 0.12;
      const crHdRy = clamp(smoothTurn * 0.09, -0.28, 0.28);

      const crRArmX = lerp(-0.48 + crFloat * 1.1, -0.76 + crFloat * 1.1, dw);
      const crRArmY = lerp(-0.18, -0.26, dw);
      const crRArmZ = lerp(-0.88, -0.92, dw);
      const crRElX = lerp(0.04, 0.06, dw);
      const crRElY = lerp(0.32, 0.22, dw);
      const crRHandY = lerp(-0.10, -0.16, dw);
      const crRHandZ = lerp(-0.12, -0.24, dw);

      const crLArmX = -0.46 - crFloat * 1.1;
      const crLArmY = 0.18;
      const crLArmZ = 0.86;
      const crLElX = 0.04;
      const crLElY = -0.34;
      const crLHandY = 0.10;
      const crLHandZ = 0.14;

      const crRLegX = 0.16;
      const crLLegX = -0.28;
      const crRLegY = -0.06;
      const crLLegY = 0.06;
      const crRLegZ = 0.06;
      const crLLegZ = -0.06;
      const crRKnee = -0.52;
      const crLKnee = -0.22;
      const crRFoot = -0.52;
      const crLFoot = -0.54;

      // 4.5C. Sonic Boost (~68° horizontal anime super-soar, both arms swept cleanly back!)
      const bstFlutter = Math.sin(t * 14.0) * 0.014;
      const bsHipY = 0.16 + bstFlutter;
      const bsHipRx = -1.14 + climbTilt * 0.26;
      const bsHipRy = 0.02;
      const bsHipRz = -bankFly * 1.15;
      const bsSpRx = 0.22;
      const bsChRx = 0.26;
      const bsChRy = -0.04;
      const bsHdRx = 0.56 - climbTilt * 0.14;
      const bsHdRy = clamp(smoothTurn * 0.10, -0.30, 0.30);

      const bsRArmX = lerp(-0.96, -1.04, dw);
      const bsRArmY = lerp(-0.18, -0.22, dw);
      const bsRArmZ = -1.04;
      const bsRElX = 0.04;
      const bsRElY = lerp(0.16, 0.14, dw);
      const bsRHandY = lerp(-0.14, -0.18, dw);
      const bsRHandZ = lerp(-0.16, -0.28, dw);

      const bsLArmX = -0.96;
      const bsLArmY = 0.18;
      const bsLArmZ = 1.04;
      const bsLElX = 0.04;
      const bsLElY = -0.16;
      const bsLHandY = 0.14;
      const bsLHandZ = 0.18;

      const bsRLegX = -0.12;
      const bsLLegX = -0.32;
      const bsRLegY = -0.04;
      const bsLLegY = 0.04;
      const bsRLegZ = 0.05;
      const bsLLegZ = -0.05;
      const bsRKnee = -0.34;
      const bsLKnee = -0.16;
      const bsRFoot = -0.58;
      const bsLFoot = -0.60;

      // Blend Hover -> Cruise by W.wFlyMove, then -> Sonic Boost by horizontal boost factor (keeps vertical rocket climbs upright!)
      const effBst = bst * clamp(mv * 1.25, 0.22, 1.0);
      const flHipY = lerp(lerp(hvHipY, crHipY, mv), bsHipY, effBst);
      const flHipRx = lerp(lerp(hvHipRx, crHipRx, mv), bsHipRx, effBst);
      const flHipRy = lerp(lerp(hvHipRy, crHipRy, mv), bsHipRy, effBst);
      const flHipRz = lerp(lerp(hvHipRz, crHipRz, mv), bsHipRz, effBst);
      const flSpRx = lerp(lerp(hvSpRx, crSpRx, mv), bsSpRx, effBst);
      const flChRx = lerp(lerp(hvChRx, crChRx, mv), bsChRx, effBst);
      const flChRy = lerp(lerp(hvChRy, crChRy, mv), bsChRy, effBst);
      const flHdRx = lerp(lerp(hvHdRx, crHdRx, mv), bsHdRx, effBst);
      const flHdRy = lerp(lerp(hvHdRy, crHdRy, mv), bsHdRy, effBst);

      tHipY = lerp(tHipY, flHipY, fl);
      tHipRx = lerp(tHipRx, flHipRx, fl);
      tHipRy = lerp(tHipRy, flHipRy, fl);
      tHipRz = lerp(tHipRz, flHipRz, fl);
      tSpRx = lerp(tSpRx, flSpRx, fl);
      tSpRz = lerp(tSpRz, -bankFly * 0.45, fl);
      tChRx = lerp(tChRx, flChRx, fl);
      tChRy = lerp(tChRy, flChRy, fl);
      tChRz = lerp(tChRz, -bankFly * 0.32, fl);
      tHdRx = lerp(tHdRx, flHdRx, fl);
      tHdRy = lerp(tHdRy, flHdRy, fl);
      tHdRz = lerp(tHdRz, bankFly * 0.48, fl);

      tRArmX = lerp(tRArmX, lerp(lerp(hvRArmX, crRArmX, mv), bsRArmX, bst), fl);
      tRArmY = lerp(tRArmY, lerp(lerp(hvRArmY, crRArmY, mv), bsRArmY, bst), fl);
      tRArmZ = lerp(tRArmZ, lerp(lerp(hvRArmZ, crRArmZ, mv), bsRArmZ, bst), fl);
      tRElX = lerp(tRElX, lerp(lerp(hvRElX, crRElX, mv), bsRElX, bst), fl);
      tRElY = lerp(tRElY, lerp(lerp(hvRElY, crRElY, mv), bsRElY, bst), fl);
      tRHandY = lerp(tRHandY, lerp(lerp(hvRHandY, crRHandY, mv), bsRHandY, bst), fl);
      tRHandZ = lerp(tRHandZ, lerp(lerp(hvRHandZ, crRHandZ, mv), bsRHandZ, bst), fl);

      tLArmX = lerp(tLArmX, lerp(lerp(hvLArmX, crLArmX, mv), bsLArmX, bst), fl);
      tLArmY = lerp(tLArmY, lerp(lerp(hvLArmY, crLArmY, mv), bsLArmY, bst), fl);
      tLArmZ = lerp(tLArmZ, lerp(lerp(hvLArmZ, crLArmZ, mv), bsLArmZ, bst), fl);
      tLElX = lerp(tLElX, lerp(lerp(hvLElX, crLElX, mv), bsLElX, bst), fl);
      tLElY = lerp(tLElY, lerp(lerp(hvLElY, crLElY, mv), bsLElY, bst), fl);
      tLHandY = lerp(tLHandY, lerp(lerp(hvLHandY, crLHandY, mv), bsLHandY, bst), fl);
      tLHandZ = lerp(tLHandZ, lerp(lerp(hvLHandZ, crLHandZ, mv), bsLHandZ, bst), fl);

      tRLegX = lerp(tRLegX, lerp(lerp(hvRLegX, crRLegX, mv), bsRLegX, effBst), fl);
      tLLegX = lerp(tLLegX, lerp(lerp(hvLLegX, crLLegX, mv), bsLLegX, effBst), fl);
      tRLegY = lerp(tRLegY, lerp(lerp(hvRLegY, crRLegY, mv), bsRLegY, effBst), fl);
      tLLegY = lerp(tLLegY, lerp(lerp(hvLLegY, crLLegY, mv), bsLLegY, effBst), fl);
      tRLegZ = lerp(tRLegZ, lerp(lerp(hvRLegZ, crRLegZ, mv), bsRLegZ, effBst), fl);
      tLLegZ = lerp(tLLegZ, lerp(lerp(hvLLegZ, crLLegZ, mv), bsLLegZ, effBst), fl);
      tRKnee = lerp(tRKnee, lerp(lerp(hvRKnee, crRKnee, mv), bsRKnee, effBst), fl);
      tLKnee = lerp(tLKnee, lerp(lerp(hvLKnee, crLKnee, mv), bsLKnee, effBst), fl);
      tRFoot = lerp(tRFoot, lerp(lerp(hvRFoot, crRFoot, mv), bsRFoot, effBst), fl);
      tLFoot = lerp(tLFoot, lerp(lerp(hvLFoot, crLFoot, mv), bsLFoot, effBst), fl);
    }

    // Layer 4.6: Iconic Genshin Wind Glider Pose (arms gripping handles, smooth turn banking, trailing legs!)
    if (W.wGlide > 0.001) {
      const gl = clamp(W.wGlide, 0, 1);
      const bankGlide = clamp(turnRateSm * 0.115, -0.34, 0.34);
      const gSway = Math.sin(t * 3.2) * 0.035;
      const climbPitch = clamp(((P.vy || 0) + 2.15) * 0.022, -0.10, 0.16);

      tHipY = lerp(tHipY, 0.06 + gSway * 0.6, gl);
      tHipRx = lerp(tHipRx, -0.18 + climbPitch, gl);
      tHipRy = lerp(tHipRy, 0.04, gl);
      tHipRz = lerp(tHipRz, -bankGlide * 0.95, gl);
      tSpRx = lerp(tSpRx, 0.06, gl);
      tSpRz = lerp(tSpRz, -bankGlide * 0.55, gl);
      tChRx = lerp(tChRx, 0.10, gl);
      tChRy = lerp(tChRy, -0.04, gl);
      tChRz = lerp(tChRz, -bankGlide * 0.36, gl);
      tHdRx = lerp(tHdRx, 0.10 - climbPitch * 0.5, gl);
      tHdRy = lerp(tHdRy, clamp(turnRateSm * 0.10, -0.28, 0.28), gl);
      tHdRz = lerp(tHdRz, bankGlide * 0.65, gl);

      // Arms raised cleanly gripping the Wind Glider handles
      tRArmX = lerp(tRArmX, 2.25 + gSway * 0.4, gl);
      tRArmY = lerp(tRArmY, -0.18, gl);
      tRArmZ = lerp(tRArmZ, -0.38, gl);
      tRElX = lerp(tRElX, 0.06, gl);
      tRElY = lerp(tRElY, 0.42, gl);
      tRHandY = lerp(tRHandY, -0.08, gl);
      tRHandZ = lerp(tRHandZ, -0.12, gl);

      tLArmX = lerp(tLArmX, 2.25 - gSway * 0.4, gl);
      tLArmY = lerp(tLArmY, 0.18, gl);
      tLArmZ = lerp(tLArmZ, 0.38, gl);
      tLElX = lerp(tLElX, 0.06, gl);
      tLElY = lerp(tLElY, -0.42, gl);
      tLHandY = lerp(tLHandY, 0.08, gl);
      tLHandZ = lerp(tLHandZ, 0.12, gl);

      // Legs gently trailing backward with graceful anime knee tuck
      tRLegX = lerp(tRLegX, -0.34 + gSway, gl);
      tLLegX = lerp(tLLegX, -0.20 - gSway, gl);
      tRLegY = lerp(tRLegY, -0.04, gl);
      tLLegY = lerp(tLLegY, 0.04, gl);
      tRLegZ = lerp(tRLegZ, 0.05, gl);
      tLLegZ = lerp(tLLegZ, -0.05, gl);
      tRKnee = lerp(tRKnee, -0.52, gl);
      tLKnee = lerp(tLKnee, -0.36, gl);
      tRFoot = lerp(tRFoot, -0.42, gl);
      tLFoot = lerp(tLFoot, -0.42, gl);
    }

    // Layer 4.7: Blazing Genshin Plunge Attack Pose (sleek downward katana-first dive!)
    if (W.wPlunge > 0.001) {
      const pl = clamp(W.wPlunge, 0, 1);
      tHipY = lerp(tHipY, 0.04, pl);
      tHipRx = lerp(tHipRx, -0.42, pl);
      tHipRy = lerp(tHipRy, -0.22, pl);
      tHipRz = lerp(tHipRz, 0.0, pl);
      tSpRx = lerp(tSpRx, -0.26, pl);
      tChRx = lerp(tChRx, -0.22, pl);
      tChRy = lerp(tChRy, 0.36, pl);
      tHdRx = lerp(tHdRx, 0.46, pl);
      tHdRy = lerp(tHdRy, -0.28, pl);

      // Katana thrust cleanly downward toward impact zone
      tRArmX = lerp(tRArmX, 1.65, pl);
      tRArmY = lerp(tRArmY, 0.48, pl);
      tRArmZ = lerp(tRArmZ, -0.58, pl);
      tRElX = lerp(tRElX, 0.06, pl);
      tRElY = lerp(tRElY, 0.32, pl);
      tRHandZ = lerp(tRHandZ, -0.38, pl);

      tLArmX = lerp(tLArmX, 1.48, pl);
      tLArmY = lerp(tLArmY, -0.42, pl);
      tLArmZ = lerp(tLArmZ, 0.62, pl);
      tLElY = lerp(tLElY, -0.56, pl);

      tRLegX = lerp(tRLegX, 0.62, pl);
      tLLegX = lerp(tLLegX, -0.38, pl);
      tRKnee = lerp(tRKnee, -1.18, pl);
      tLKnee = lerp(tLKnee, -0.78, pl);
      tRFoot = lerp(tRFoot, -0.45, pl);
      tLFoot = lerp(tLFoot, -0.45, pl);
    }

    // Layer 4.8: Upper-Body Iaijutsu Draw & Chiburi+Noto Sheath (legs keep walking/running/flying smoothly!)
    if ((swordState === 'drawing' || swordState === 'sheathing') && W.wSwim < 0.99) {
      const swimMask = 1 - W.wSwim;
      if (swordState === 'drawing') {
        const p = clamp(swordT / SWORD_DRAW_DUR, 0, 1);
        const env = smoothstep(0.00, 0.14, p) * (1 - smoothstep(0.76, 1.00, p)) * swimMask;
        if (env > 0.001) {
          // 0.00..0.32: right hand reaches across front waist to left-hip hilt, left hand braces saya mouth
          // 0.32..0.72: crisp diagonal iaijutsu pull across chest out to heroic right ready guard
          // 0.72..1.00: smooth ease-out settling cleanly into ready stance
          const pPull = smoothstep(0.30, 0.56, p);
          const pSweep = smoothstep(0.46, 0.76, p);
          const pLRel = smoothstep(0.52, 0.82, p);

          const dChRy = lerp(lerp(0.28, 0.06, pPull), -0.26, pSweep);
          const dHdRy = -dChRy * 0.65;

          const dRArmX = lerp(lerp(0.22, 0.46, pPull), 0.34, pSweep);
          const dRArmY = lerp(lerp(1.12, 0.48, pPull), -0.38, pSweep);
          const dRArmZ = lerp(lerp(-1.18, -0.84, pPull), -0.62, pSweep);
          const dRElX = lerp(0.08, 0.10, pPull * (1 - pSweep));
          const dRElY = lerp(lerp(1.18, 0.86, pPull), 0.42, pSweep);
          const dRHandY = lerp(lerp(0.16, -0.06, pPull), -0.16, pSweep);
          const dRHandZ = lerp(lerp(-0.18, -0.32, pPull), -0.36, pSweep);

          const dLArmX = lerp(0.04, -0.16, pLRel);
          const dLArmY = lerp(-0.18, 0.12, pLRel);
          const dLArmZ = lerp(1.18, 1.12, pLRel);
          const dLElX = 0.02;
          const dLElY = lerp(-0.68, -0.54, pLRel);
          const dLHandY = 0.10;
          const dLHandZ = 0.14;

          tChRy = lerp(tChRy, dChRy, env);
          tHdRy = lerp(tHdRy, dHdRy, env);
          tRArmX = lerp(tRArmX, dRArmX, env);
          tRArmY = lerp(tRArmY, dRArmY, env);
          tRArmZ = lerp(tRArmZ, dRArmZ, env);
          tRElX = lerp(tRElX, dRElX, env);
          tRElY = lerp(tRElY, dRElY, env);
          tRHandY = lerp(tRHandY, dRHandY, env);
          tRHandZ = lerp(tRHandZ, dRHandZ, env);
          tLArmX = lerp(tLArmX, dLArmX, env);
          tLArmY = lerp(tLArmY, dLArmY, env);
          tLArmZ = lerp(tLArmZ, dLArmZ, env);
          tLElX = lerp(tLElX, dLElX, env);
          tLElY = lerp(tLElY, dLElY, env);
          tLHandY = lerp(tLHandY, dLHandY, env);
          tLHandZ = lerp(tLHandZ, dLHandZ, env);
        }
      } else {
        const p = clamp(swordT / SWORD_SHEATH_DUR, 0, 1);
        const env = smoothstep(0.00, 0.10, p) * (1 - smoothstep(0.88, 1.00, p)) * swimMask;
        if (env > 0.001) {
          // 0.00..0.22: sharp anime Chiburi flick out to right side
          // 0.22..0.44: high exterior approach well forward/outside body (blade NEVER pierces torso!)
          // 0.44..0.88: sword already in sayaMount sliding -0.74 -> 0 straight along scabbard axis while hand pushes hilt home to koiguchi lock
          // 0.88..1.00: smooth release relaxing both arms back to natural hip-cleared sides
          const pFlick = smoothstep(0.06, 0.18, p) * (1 - smoothstep(0.20, 0.30, p));
          const pApproach = smoothstep(0.20, 0.44, p);
          const pAlign = smoothstep(0.42, 0.62, p);
          const pPush = smoothstep(0.58, 0.86, p);

          const sChRy = lerp(lerp(lerp(-0.20, 0.14, pApproach), 0.22, pAlign), 0.28, pPush);
          const sHdRy = -sChRy * 0.65;

          const sRArmX = lerp(lerp(lerp(0.26, 0.86, pApproach), 0.56, pAlign), 0.20, pPush);
          const sRArmY = lerp(lerp(lerp(-0.58, 0.28, pApproach), 0.82, pAlign), 1.12, pPush);
          const sRArmZ = lerp(lerp(lerp(-0.56, -0.52, pApproach), -0.84, pAlign), -1.16, pPush);
          const sRElX = lerp(0.06, 0.09, pAlign * (1 - pPush * 0.2));
          const sRElY = lerp(lerp(lerp(0.32, 0.48, pApproach), 0.90, pAlign), 1.20, pPush);
          const sRHandY = lerp(lerp(lerp(-0.18, -0.10, pApproach), 0.08, pAlign), 0.16, pPush);
          const sRHandZ = lerp(lerp(lerp(-0.26 - 0.34 * pFlick, -0.18, pApproach), -0.14, pAlign), -0.16, pPush);

          const sLArmX = 0.04;
          const sLArmY = -0.18;
          const sLArmZ = 1.10;
          const sLElX = 0.02;
          const sLElY = -0.64;
          const sLHandY = 0.12;
          const sLHandZ = 0.16;

          tChRy = lerp(tChRy, sChRy, env);
          tHdRy = lerp(tHdRy, sHdRy, env);
          tRArmX = lerp(tRArmX, sRArmX, env);
          tRArmY = lerp(tRArmY, sRArmY, env);
          tRArmZ = lerp(tRArmZ, sRArmZ, env);
          tRElX = lerp(tRElX, sRElX, env);
          tRElY = lerp(tRElY, sRElY, env);
          tRHandY = lerp(tRHandY, sRHandY, env);
          tRHandZ = lerp(tRHandZ, sRHandZ, env);
          tLArmX = lerp(tLArmX, sLArmX, env);
          tLArmY = lerp(tLArmY, sLArmY, env);
          tLArmZ = lerp(tLArmZ, sLArmZ, env);
          tLElX = lerp(tLElX, sLElX, env);
          tLElY = lerp(tLElY, sLElY, env);
          tLHandY = lerp(tLHandY, sLHandY, env);
          tLHandZ = lerp(tLHandZ, sLHandZ, env);
        }
      }
    }

    // Layer 4.9: Postures (Sit / Crawl / Lie / Sleep) & Emotes (Dance / Wave / Bow / Cheer / Meditate)
    if (activeActionMode) {
      lastActionMode = activeActionMode;
      lastActionT = P.emote ? P.emoteT : (lastActionT + dt);
      lastActionCrawlSpeed = P.posture === 'crawl' ? sp : 0;
    } else if (P.postureW <= 0.002) {
      lastActionMode = null;
      lastActionT = 0;
      lastActionCrawlSpeed = 0;
    }

    let actionShR = null;
    let actionShL = null;
    let targetActCamH = 1.22;
    if (P.postureW > 0.001 && lastActionMode && typeof sampleKaitoActionPose === 'function') {
      for (let i = 0; i < AP_KEYS.length; i++) {
        const k = AP_KEYS[i];
        _actionPose[k] = AP_DEFAULTS[k];
      }
      _actionPose._fistL = 0.16;
      _actionPose._fistR = 0.16;
      _actionPose._camLookH = 1.22;
      _actionPose._duration = null;
      if (!_actionPose._expr) _actionPose._expr = { blink: 0, joy: 0, angry: 0 };
      _actionPose._expr.blink = 0;
      _actionPose._expr.joy = 0;
      _actionPose._expr.angry = 0;

      const sampled = sampleKaitoActionPose(lastActionMode, lastActionT, P.crawlPh || 0, lastActionCrawlSpeed, _actionPose);
      if (sampled) {
        // Auto-finish one-shot emotes (wave, bow, cheer) cleanly once their _duration elapses
        if (P.emote && Number.isFinite(_actionPose._duration) && _actionPose._duration > 0 && P.emoteT >= _actionPose._duration) {
          P.emote = null;
          P.emoteT = 0;
          emoteHoldT = 0;
        }

        const pw = clamp(P.postureW * (1 - W.wSwim) * (1 - W.wFly) * (1 - W.wAir) * (1 - W.wDash), 0, 1);
        if (pw > 0.001) {
          if (Number.isFinite(_actionPose.hipY)) tHipY = lerp(tHipY, _actionPose.hipY, pw);
          if (Number.isFinite(_actionPose.hipRx)) tHipRx = lerp(tHipRx, _actionPose.hipRx, pw);
          if (Number.isFinite(_actionPose.hipRy)) tHipRy = lerp(tHipRy, _actionPose.hipRy, pw);
          if (Number.isFinite(_actionPose.hipRz)) tHipRz = lerp(tHipRz, _actionPose.hipRz, pw);
          if (Number.isFinite(_actionPose.spRx)) tSpRx = lerp(tSpRx, _actionPose.spRx, pw);
          if (Number.isFinite(_actionPose.spRz)) tSpRz = lerp(tSpRz, _actionPose.spRz, pw);
          if (Number.isFinite(_actionPose.chRx)) tChRx = lerp(tChRx, _actionPose.chRx, pw);
          if (Number.isFinite(_actionPose.chRy)) tChRy = lerp(tChRy, _actionPose.chRy, pw);
          if (Number.isFinite(_actionPose.chRz)) tChRz = lerp(tChRz, _actionPose.chRz, pw);
          if (Number.isFinite(_actionPose.hdRx)) tHdRx = lerp(tHdRx, _actionPose.hdRx, pw);
          if (Number.isFinite(_actionPose.hdRy)) tHdRy = lerp(tHdRy, _actionPose.hdRy, pw);
          if (Number.isFinite(_actionPose.hdRz)) tHdRz = lerp(tHdRz, _actionPose.hdRz, pw);
          if (Number.isFinite(_actionPose.rShZ)) actionShR = _actionPose.rShZ;
          if (Number.isFinite(_actionPose.lShZ)) actionShL = _actionPose.lShZ;
          if (Number.isFinite(_actionPose.rArmX)) tRArmX = lerp(tRArmX, _actionPose.rArmX, pw);
          if (Number.isFinite(_actionPose.rArmY)) tRArmY = lerp(tRArmY, _actionPose.rArmY, pw);
          if (Number.isFinite(_actionPose.rArmZ)) tRArmZ = lerp(tRArmZ, _actionPose.rArmZ, pw);
          if (Number.isFinite(_actionPose.rElX)) tRElX = lerp(tRElX, _actionPose.rElX, pw);
          if (Number.isFinite(_actionPose.rElY)) tRElY = lerp(tRElY, _actionPose.rElY, pw);
          if (Number.isFinite(_actionPose.rHandY)) tRHandY = lerp(tRHandY, _actionPose.rHandY, pw);
          if (Number.isFinite(_actionPose.rHandZ)) tRHandZ = lerp(tRHandZ, _actionPose.rHandZ, pw);
          if (Number.isFinite(_actionPose.lArmX)) tLArmX = lerp(tLArmX, _actionPose.lArmX, pw);
          if (Number.isFinite(_actionPose.lArmY)) tLArmY = lerp(tLArmY, _actionPose.lArmY, pw);
          if (Number.isFinite(_actionPose.lArmZ)) tLArmZ = lerp(tLArmZ, _actionPose.lArmZ, pw);
          if (Number.isFinite(_actionPose.lElX)) tLElX = lerp(tLElX, _actionPose.lElX, pw);
          if (Number.isFinite(_actionPose.lElY)) tLElY = lerp(tLElY, _actionPose.lElY, pw);
          if (Number.isFinite(_actionPose.lHandY)) tLHandY = lerp(tLHandY, _actionPose.lHandY, pw);
          if (Number.isFinite(_actionPose.lHandZ)) tLHandZ = lerp(tLHandZ, _actionPose.lHandZ, pw);
          if (Number.isFinite(_actionPose.rLegX)) tRLegX = lerp(tRLegX, _actionPose.rLegX, pw);
          if (Number.isFinite(_actionPose.rLegY)) tRLegY = lerp(tRLegY, _actionPose.rLegY, pw);
          if (Number.isFinite(_actionPose.rLegZ)) tRLegZ = lerp(tRLegZ, _actionPose.rLegZ, pw);
          if (Number.isFinite(_actionPose.rKnee)) tRKnee = lerp(tRKnee, _actionPose.rKnee, pw);
          if (Number.isFinite(_actionPose.rFoot)) tRFoot = lerp(tRFoot, _actionPose.rFoot, pw);
          if (Number.isFinite(_actionPose.lLegX)) tLLegX = lerp(tLLegX, _actionPose.lLegX, pw);
          if (Number.isFinite(_actionPose.lLegY)) tLLegY = lerp(tLLegY, _actionPose.lLegY, pw);
          if (Number.isFinite(_actionPose.lLegZ)) tLLegZ = lerp(tLLegZ, _actionPose.lLegZ, pw);
          if (Number.isFinite(_actionPose.lKnee)) tLKnee = lerp(tLKnee, _actionPose.lKnee, pw);
          if (Number.isFinite(_actionPose.lFoot)) tLFoot = lerp(tLFoot, _actionPose.lFoot, pw);

          actFistL = Number.isFinite(_actionPose._fistL) ? clamp(_actionPose._fistL, 0, 1) : 0.16;
          actFistR = Number.isFinite(_actionPose._fistR) ? clamp(_actionPose._fistR, 0, 1) : 0.16;
          actExprBlink = (_actionPose._expr && Number.isFinite(_actionPose._expr.blink)) ? clamp(_actionPose._expr.blink, 0, 1) : 0;
          actExprJoy = (_actionPose._expr && Number.isFinite(_actionPose._expr.joy)) ? clamp(_actionPose._expr.joy, 0, 1) : 0;
          actExprAngry = (_actionPose._expr && Number.isFinite(_actionPose._expr.angry)) ? clamp(_actionPose._expr.angry, 0, 1) : 0;
          targetActCamH = Number.isFinite(_actionPose._camLookH) ? _actionPose._camLookH : 1.22;
        }
      }
    } else {
      actFistL = 0.16;
      actFistR = 0.16;
      actExprBlink = 0;
      actExprJoy = 0;
      actExprAngry = 0;
      targetActCamH = 1.22;
    }

    if (dt > 0) {
      actionCamLookH = damp(actionCamLookH, targetActCamH, 7.5, dt);
    } else {
      actionCamLookH = targetActCamH;
    }

    // Layer 5A: 3-Hit Anime Sword Combo OR 4-Hit Unarmed Martial Punch Combo (when sword is sheathed!)
    const atkP = P.atk > 0 ? clamp(1 - P.atk / Math.max(0.05, P.atkDur || (P.unarmedAtk ? 0.34 : 0.42)), 0, 1) : 1;
    if (P.atk > 0) {
      lastCombo = P.combo || 0;
      lastAtkUnarmed = !!P.unarmedAtk;
      lastAtkP = atkP;
      if (!lastAtkUnarmed) {
        lastAtkCurve = swingCurve(atkP);
      }
    } else if (dt > 0) {
      lastAtkCurve = damp(lastAtkCurve, 0, 8.5, dt);
    }

    if (W.wAtk > 0.001) {
      const ak = W.wAtk;
      if (lastAtkUnarmed && typeof sampleUnarmedPunchPose === 'function') {
        for (let i = 0; i < AP_KEYS.length; i++) {
          const k = AP_KEYS[i];
          _punchPose[k] = AP_DEFAULTS[k];
        }
        _punchPose._fistL = 1.0;
        _punchPose._fistR = 1.0;
        if (!_punchPose._expr) _punchPose._expr = { blink: 0, joy: 0, angry: 0.72 };
        _punchPose._expr.blink = 0;
        _punchPose._expr.joy = 0;
        _punchPose._expr.angry = 0.72;

        sampleUnarmedPunchPose(lastCombo, clamp(lastAtkP, 0, 1), _punchPose);

        const pHipScale = ak * (1 - W.wSwim) * (1 - W.wFly * 0.65);
        const pLegScale = ak * (1 - W.wSwim) * (1 - W.wFly);
        if (Number.isFinite(_punchPose.hipY)) tHipY = lerp(tHipY, _punchPose.hipY, pHipScale);
        if (Number.isFinite(_punchPose.hipRx)) tHipRx = lerp(tHipRx, _punchPose.hipRx, pHipScale);
        if (Number.isFinite(_punchPose.hipRy)) tHipRy = lerp(tHipRy, _punchPose.hipRy, ak);
        if (Number.isFinite(_punchPose.hipRz)) tHipRz = lerp(tHipRz, _punchPose.hipRz, ak);
        if (Number.isFinite(_punchPose.spRx)) tSpRx = lerp(tSpRx, _punchPose.spRx, ak);
        if (Number.isFinite(_punchPose.spRz)) tSpRz = lerp(tSpRz, _punchPose.spRz, ak);
        if (Number.isFinite(_punchPose.chRx)) tChRx = lerp(tChRx, _punchPose.chRx, ak);
        if (Number.isFinite(_punchPose.chRy)) tChRy = lerp(tChRy, _punchPose.chRy, ak);
        if (Number.isFinite(_punchPose.chRz)) tChRz = lerp(tChRz, _punchPose.chRz, ak);
        if (Number.isFinite(_punchPose.hdRx)) tHdRx = lerp(tHdRx, _punchPose.hdRx, ak);
        if (Number.isFinite(_punchPose.hdRy)) tHdRy = lerp(tHdRy, _punchPose.hdRy, ak);
        if (Number.isFinite(_punchPose.hdRz)) tHdRz = lerp(tHdRz, _punchPose.hdRz, ak);
        if (Number.isFinite(_punchPose.rArmX)) tRArmX = lerp(tRArmX, _punchPose.rArmX, ak);
        if (Number.isFinite(_punchPose.rArmY)) tRArmY = lerp(tRArmY, _punchPose.rArmY, ak);
        if (Number.isFinite(_punchPose.rArmZ)) tRArmZ = lerp(tRArmZ, _punchPose.rArmZ, ak);
        if (Number.isFinite(_punchPose.rElX)) tRElX = lerp(tRElX, _punchPose.rElX, ak);
        if (Number.isFinite(_punchPose.rElY)) tRElY = lerp(tRElY, _punchPose.rElY, ak);
        if (Number.isFinite(_punchPose.rHandY)) tRHandY = lerp(tRHandY, _punchPose.rHandY, ak);
        if (Number.isFinite(_punchPose.rHandZ)) tRHandZ = lerp(tRHandZ, _punchPose.rHandZ, ak);
        if (Number.isFinite(_punchPose.lArmX)) tLArmX = lerp(tLArmX, _punchPose.lArmX, ak);
        if (Number.isFinite(_punchPose.lArmY)) tLArmY = lerp(tLArmY, _punchPose.lArmY, ak);
        if (Number.isFinite(_punchPose.lArmZ)) tLArmZ = lerp(tLArmZ, _punchPose.lArmZ, ak);
        if (Number.isFinite(_punchPose.lElX)) tLElX = lerp(tLElX, _punchPose.lElX, ak);
        if (Number.isFinite(_punchPose.lElY)) tLElY = lerp(tLElY, _punchPose.lElY, ak);
        if (Number.isFinite(_punchPose.lHandY)) tLHandY = lerp(tLHandY, _punchPose.lHandY, ak);
        if (Number.isFinite(_punchPose.lHandZ)) tLHandZ = lerp(tLHandZ, _punchPose.lHandZ, ak);
        if (Number.isFinite(_punchPose.rLegX)) tRLegX = lerp(tRLegX, _punchPose.rLegX, pLegScale);
        if (Number.isFinite(_punchPose.rLegY)) tRLegY = lerp(tRLegY, _punchPose.rLegY, pLegScale);
        if (Number.isFinite(_punchPose.rLegZ)) tRLegZ = lerp(tRLegZ, _punchPose.rLegZ, pLegScale);
        if (Number.isFinite(_punchPose.rKnee)) tRKnee = lerp(tRKnee, _punchPose.rKnee, pLegScale);
        if (Number.isFinite(_punchPose.rFoot)) tRFoot = lerp(tRFoot, _punchPose.rFoot, pLegScale);
        if (Number.isFinite(_punchPose.lLegX)) tLLegX = lerp(tLLegX, _punchPose.lLegX, pLegScale);
        if (Number.isFinite(_punchPose.lLegY)) tLLegY = lerp(tLLegY, _punchPose.lLegY, pLegScale);
        if (Number.isFinite(_punchPose.lLegZ)) tLLegZ = lerp(tLLegZ, _punchPose.lLegZ, pLegScale);
        if (Number.isFinite(_punchPose.lKnee)) tLKnee = lerp(tLKnee, _punchPose.lKnee, pLegScale);
        if (Number.isFinite(_punchPose.lFoot)) tLFoot = lerp(tLFoot, _punchPose.lFoot, pLegScale);
      } else {
        // 5-Hit Flowing Anime Katana Sword Dance (combo 0..4)
        const w = lastAtkCurve;
        const uAtk = clamp(lastAtkP, 0, 1);
        let aHipY, aChRy, aHipRy, aChRx, aSpRx, aHdRy;
        let aSpRz = 0;
        let aChRz = 0;
        let aHdRx = 0.06;
        let aRArmX, aRArmY, aRArmZ, aRElY, aRHandZ;
        let aLArmX, aLArmY = 0.08, aLArmZ, aLElY;
        let uppercutLift = 0;

        if (lastCombo === 0) {
          // Hit 0: Diagonal Right-to-Left Cut (crisp coil -> sweeping cross slash -> balanced follow-through)
          aHipY = -0.06 - Math.max(0, w) * 0.055;
          aChRy = -0.54 + w * 1.02;
          aHipRy = 0.24 - w * 0.36;
          aChRx = -0.08 - w * 0.18;
          aSpRx = -0.10 - w * 0.10;
          aSpRz = -0.05 + w * 0.09;
          aChRz = -0.06 + w * 0.10;
          aHdRx = 0.06 + Math.max(0, w) * 0.08;
          aHdRy = -aChRy * 0.68;
          aRArmX = 1.06 + w * 0.46;
          aRArmY = -0.76 + w * 1.32;
          aRArmZ = -0.44 - w * 0.54;
          aRElY = 0.44 - w * 0.22;
          aRHandZ = -0.22 + w * 0.28;
          aLArmX = -0.36 - w * 0.34;
          aLArmY = 0.10;
          aLArmZ = 0.94;
          aLElY = -0.74;
        } else if (lastCombo === 1) {
          // Hit 1: Reverse Left-to-Right Rising Crescent (low coil -> high sweeping upward flourish)
          aHipY = -0.09 + Math.max(0, w) * 0.08;
          aChRy = 0.56 - w * 1.06;
          aHipRy = -0.26 + w * 0.38;
          aChRx = -0.20 + w * 0.24;
          aSpRx = -0.11 + w * 0.12;
          aSpRz = 0.06 - w * 0.11;
          aChRz = 0.06 - w * 0.12;
          aHdRx = 0.08 - Math.max(0, w) * 0.10;
          aHdRy = -aChRy * 0.68;
          aRArmX = 0.62 + w * 0.88;
          aRArmY = 0.82 - w * 1.42;
          aRArmZ = -1.06 + w * 0.72;
          aRElY = 0.62 - w * 0.34;
          aRHandZ = -0.32 + w * 0.18;
          aLArmX = -0.44 + w * 0.38;
          aLArmY = 0.14;
          aLArmZ = 0.90;
          aLElY = -0.78;
        } else if (lastCombo === 2) {
          // Hit 2: Flowing Spinning Waist-Slash (smooth athletic torso whip slicing horizontally across waist!)
          aHipY = -0.13 + Math.abs(w) * 0.03;
          aChRy = -0.72 + w * 1.44;
          aHipRy = -0.36 + w * 0.82;
          aChRx = -0.22 - Math.abs(w) * 0.08;
          aSpRx = -0.18;
          aSpRz = -0.09 + w * 0.16;
          aChRz = -0.10 + w * 0.18;
          aHdRx = 0.18;
          aHdRy = clamp(-aChRy * 0.56, -0.52, 0.52);
          aRArmX = 0.76 + w * 0.34;
          aRArmY = -0.92 + w * 1.68;
          aRArmZ = -0.16 - Math.max(0, w) * 0.20;
          aRElY = 0.28 - w * 0.14;
          aRHandZ = -0.28 + w * 0.24;
          aLArmX = 0.38 - w * 0.64;
          aLArmY = -0.18 + w * 0.34;
          aLArmZ = 0.82;
          aLElY = -0.90;
        } else if (lastCombo === 3) {
          // Hit 3: Acrobatic Rising Uppercut Cut (athletic lift hipY +0.14 + sweeping upward arc!)
          uppercutLift = smoothstep(0.14, 0.38, uAtk) * (1 - smoothstep(0.56, 0.88, uAtk));
          const coilLow = (1 - smoothstep(0.10, 0.28, uAtk)) * 0.12;
          aHipY = -coilLow + uppercutLift * 0.14;
          aChRy = 0.44 - w * 0.88;
          aHipRy = -0.22 + w * 0.40;
          aChRx = -0.24 + w * 0.36;
          aSpRx = -0.14 + w * 0.22;
          aSpRz = 0.05 - w * 0.08;
          aChRz = 0.05 - w * 0.09;
          aHdRx = 0.14 - uppercutLift * 0.22;
          aHdRy = -aChRy * 0.62;
          aRArmX = 1.24 + w * 1.12;
          aRArmY = 0.62 - w * 0.94;
          aRArmZ = -0.84 + w * 0.66;
          aRElY = 0.56 - w * 0.34;
          aRHandZ = -0.24 + w * 0.36;
          aLArmX = 0.16 + uppercutLift * 0.72 - Math.max(0, w) * 0.22;
          aLArmY = 0.16;
          aLArmZ = 0.76 - uppercutLift * 0.22;
          aLElY = -0.62;
        } else {
          // Hit 4: Blazing Overhead Two-Handed Finisher Slam (deep coil -> explosive whip smash -> resonant grounded follow-through!)
          const pCoil4 = smoothstep(0.0, 0.24, uAtk) * (1 - smoothstep(0.24, 0.36, uAtk));
          const pSmash4 = smoothstep(0.24, 0.44, uAtk);
          const pRec4 = smoothstep(0.68, 1.0, uAtk);
          const recoil4 = uAtk > 0.44 && uAtk < 0.72
            ? Math.sin(((uAtk - 0.44) / 0.28) * Math.PI) * (1 - (uAtk - 0.44) / 0.28)
            : 0;
          aHipY = 0.12 * pCoil4 - 0.24 * pSmash4 * (1 - pRec4 * 0.72) - recoil4 * 0.06;
          aChRy = lerp(-0.34, 0.48 * (1 - pRec4 * 0.65), pSmash4);
          aHipRy = lerp(0.18, -0.26 * (1 - pRec4 * 0.65), pSmash4);
          aChRx = lerp(0.32 * pCoil4, (-0.48 - recoil4 * 0.12) * (1 - pRec4 * 0.68), pSmash4);
          aSpRx = lerp(0.18 * pCoil4, (-0.30 - recoil4 * 0.08) * (1 - pRec4 * 0.68), pSmash4);
          aSpRz = lerp(-0.04, 0.06 * (1 - pRec4 * 0.60), pSmash4);
          aChRz = lerp(-0.05, 0.07 * (1 - pRec4 * 0.60), pSmash4);
          aHdRx = lerp(-0.18 * pCoil4, 0.36 * (1 - pRec4 * 0.60), pSmash4);
          aHdRy = -aChRy * 0.56;
          aRArmX = lerp(2.68, -0.14 + recoil4 * 0.18 + pRec4 * 0.44, pSmash4);
          aRArmY = lerp(0.24, 0.42 * (1 - pRec4 * 0.55), pSmash4);
          aRArmZ = lerp(-0.14, -0.78 - pRec4 * 0.24, pSmash4);
          aRElY = lerp(0.42, 0.18 + recoil4 * 0.16 + pRec4 * 0.18, pSmash4);
          aRHandZ = lerp(0.08, -0.46 + pRec4 * 0.22, pSmash4);
          aLArmX = lerp(2.38, 0.12 + recoil4 * 0.14 - pRec4 * 0.18, pSmash4);
          aLArmY = lerp(-0.46, -0.34 * (1 - pRec4 * 0.65), pSmash4);
          aLArmZ = lerp(0.36, 0.86 + pRec4 * 0.16, pSmash4);
          aLElY = lerp(-0.68, -0.74 + pRec4 * 0.34, pSmash4);
        }

        tHipY = lerp(tHipY, aHipY, ak * (1 - W.wSwim) * (1 - W.wFly * 0.65));
        if (W.wFly > 0.01) tHipRx = lerp(tHipRx, -0.10, ak * W.wFly * 0.78);
        tChRy = lerp(tChRy, aChRy, ak);
        tHipRy = lerp(tHipRy, aHipRy, ak);
        tChRx = lerp(tChRx, aChRx, ak);
        tSpRx = lerp(tSpRx, aSpRx, ak);
        tSpRz = lerp(tSpRz, aSpRz, ak);
        tChRz = lerp(tChRz, aChRz, ak);
        tHdRx = lerp(tHdRx, aHdRx, ak);
        tHdRy = lerp(tHdRy, aHdRy, ak);
        tRArmX = lerp(tRArmX, aRArmX, ak);
        tRArmY = lerp(tRArmY, aRArmY, ak);
        tRArmZ = lerp(tRArmZ, aRArmZ, ak);
        tRElY = lerp(tRElY, aRElY, ak);
        tRHandZ = lerp(tRHandZ, aRHandZ, ak);
        tLArmX = lerp(tLArmX, aLArmX, ak);
        tLArmY = lerp(tLArmY, aLArmY, ak);
        tLArmZ = lerp(tLArmZ, aLArmZ, ak);
        tLElY = lerp(tLElY, aLElY, ak);

        // Planted combat lunge stance on legs (with acrobatic rising tuck on Hit 3 & heavy finisher slam on Hit 4!)
        const finBoost = lastCombo === 4 ? 1.55 : (lastCombo === 2 ? 1.24 : 1.0);
        const legStance = ak * (1 - W.wSwim) * (1 - W.wFly) * (1 - strideBlend * 0.55);
        tRLegX += (0.28 * finBoost + uppercutLift * 0.42) * legStance;
        tLLegX -= (0.22 * finBoost + uppercutLift * 0.22) * legStance;
        tRLegZ += 0.08 * legStance;
        tLLegZ -= 0.08 * legStance;
        tRKnee -= (0.22 * finBoost + uppercutLift * 0.52) * legStance;
        tLKnee -= 0.18 * finBoost * legStance;
        if (uppercutLift > 0.01) {
          tLFoot -= uppercutLift * 0.30 * legStance;
        }
      }
    }

    // Layer 5B: Spin Skill ("Vòng Xoáy Kiếm" — crouch anticipation -> wide centrifugal vortex -> flourish!)
    if (P.spin > 0) lastSpinP = clamp(1 - P.spin / 0.5, 0, 1);
    if (W.wSpin > 0.001) {
      const sk = W.wSpin;
      const spWind = smoothstep(0.0, 0.14, lastSpinP);
      const spFlare = smoothstep(0.76, 1.0, lastSpinP);
      const ext = spWind * (1 - spFlare * 0.45);
      const spinHipTarget = (P.swimming || P.flying) ? (0.04 + spFlare * 0.06) : (lerp(-0.18, -0.10, ext) + spFlare * 0.06);
      tHipY = lerp(tHipY, spinHipTarget, sk);
      if (W.wFly > 0.01) tHipRx = lerp(tHipRx, -0.06, sk * W.wFly);
      tSpRx = lerp(tSpRx, lerp(-0.24, -0.16, spFlare), sk);
      tChRy = lerp(tChRy, lerp(-0.45, 0.52, spWind) - spFlare * 0.22, sk);
      tChRx = lerp(tChRx, lerp(-0.22, -0.18, spFlare), sk);
      tHdRx = lerp(tHdRx, 0.22, sk);
      tRArmX = lerp(tRArmX, lerp(0.42, 0.12, ext), sk);
      tRArmY = lerp(tRArmY, lerp(-0.55, -0.08, ext), sk);
      tRArmZ = lerp(tRArmZ, lerp(-0.68, -0.02, ext), sk);
      tRElY = lerp(tRElY, lerp(0.58, 0.12, ext), sk);
      tRHandZ = lerp(tRHandZ, -0.22, sk);
      tLArmX = lerp(tLArmX, lerp(0.45, 0.24, ext), sk);
      tLArmZ = lerp(tLArmZ, lerp(0.88, 0.52, ext), sk);
      tLElY = lerp(tLElY, -0.96, sk);
      tRLegX = lerp(tRLegX, 0.28, sk);
      tLLegX = lerp(tLLegX, -0.24, sk);
      tRKnee = lerp(tRKnee, -0.44, sk);
      tLKnee = lerp(tLKnee, -0.36, sk);
    }

    // Layer 5C: Wave Skill ("Lôi Quang Chấn Địa" — deep crouch -> explosive hop raise -> lightning slam snap -> grounded weight recoil!)
    if (P.wave > 0) lastWaveP = clamp(1 - P.wave / 0.6, 0, 1);
    if (W.wWave > 0.001) {
      const wk = W.wWave;
      const crouch = smoothstep(0.0, 0.11, lastWaveP) * (1 - smoothstep(0.12, 0.24, lastWaveP));
      const raise = smoothstep(0.08, 0.25, lastWaveP);
      const slam = smoothstep(0.25, 0.36, lastWaveP); // Crisp high-velocity downward slam snap!
      const recoilWave = lastWaveP > 0.36 && lastWaveP < 0.64
        ? Math.sin(((lastWaveP - 0.36) / 0.28) * Math.PI) * (1 - (lastWaveP - 0.36) / 0.28)
        : 0;
      const recover = smoothstep(0.66, 1.0, lastWaveP);
      const hopY = lastWaveP > 0.08 && lastWaveP < 0.37
        ? Math.sin(clamp((lastWaveP - 0.08) / 0.29, 0, 1) * Math.PI) * 0.36
        : 0;
      const groundDrop = -crouch * 0.22 - slam * 0.31 * (1 - recover * 0.78) - recoilWave * 0.075;
      tHipY = lerp(tHipY, hopY + groundDrop, wk);
      if (W.wFly > 0.01) tHipRx = lerp(tHipRx, -0.10, wk * W.wFly);
      tChRx = lerp(tChRx, (lerp(-0.22 * crouch + 0.42 * raise, -0.54, slam) - recoilWave * 0.14) * (1 - recover * 0.62), wk);
      tSpRx = lerp(tSpRx, (lerp(-0.14 * crouch + 0.20 * raise, -0.40, slam) - recoilWave * 0.10) * (1 - recover * 0.62), wk);
      tHdRx = lerp(tHdRx, lerp(0.18 * crouch - 0.24 * raise, 0.38, slam) * (1 - recover * 0.55), wk);
      tRArmX = lerp(tRArmX, lerp(2.74 * raise - 0.25 * crouch, 0.08, slam) + recoilWave * 0.16 + recover * 0.46, wk);
      tRArmY = lerp(tRArmY, lerp(-0.18, 0.34, slam), wk);
      tRArmZ = lerp(tRArmZ, lerp(-0.08, -0.86, slam), wk);
      tRElY = lerp(tRElY, lerp(0.36, 0.12, slam) + recoilWave * 0.18, wk);
      tRHandZ = lerp(tRHandZ, lerp(0.12, -0.42, slam), wk);
      tLArmX = lerp(tLArmX, lerp(1.68 * raise, -0.68, slam) - recoilWave * 0.18 + recover * 0.48, wk);
      tLArmZ = lerp(tLArmZ, lerp(0.46, 0.98, slam), wk);
      tLElY = lerp(tLElY, lerp(-0.52, -0.78, slam), wk);
      tRLegX = lerp(tRLegX, lerp(0.28 * crouch - 0.20 * raise, 0.54, slam) * (1 - recover * 0.60), wk);
      tLLegX = lerp(tLLegX, lerp(-0.22 * crouch + 0.34 * raise, -0.42, slam) * (1 - recover * 0.60), wk);
      tRKnee = lerp(tRKnee, (lerp(-0.72 * crouch - 0.30 * raise, -0.92, slam) - recoilWave * 0.18) * (1 - recover * 0.68), wk);
      tLKnee = lerp(tLKnee, (lerp(-0.66 * crouch - 0.54 * raise, -0.76, slam) - recoilWave * 0.14) * (1 - recover * 0.68), wk);
    }

    // Layer 5D: Ultimate Skill ("Thiên Long Phá Địa Trảm" — 1.45s: poised upright iaido hilt-grip & chest-height flash-draw -> soaring sky surge -> dragon cleave -> heroic 3-point kneel!)
    if (P.ult > 0) lastUltP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
    if (W.wUlt > 0.001) {
      const uk = W.wUlt;
      const u = lastUltP;

      // Phase weights:
      // 1A. Poised Upright Iaido Hilt-Grip Coil ("Bạt Đao")    (0.00 -> 0.18)
      // 1B. Chest-Height Katana Flash-Draw ("Bạt Kiếm")         (0.18 -> 0.34 — held cleanly for Act 1 portrait close-up!)
      // 2.  Soaring Sky Surge & Overhead Raise                  (0.34 -> 0.48 — begins as camera whips back!)
      // 3.  Explosive Downward Dragon Cleave                    (0.48 -> 0.59, DETONATION at u ≈ 0.54–0.56!)
      // 4.  Heroic 3-Point Kneel Impact & Rise                  (0.59 -> 1.00, rise after 0.82)
      const pFlashDraw = smoothstep(0.16, 0.30, u);
      const pLeap = smoothstep(0.34, 0.45, u);
      const pCleave = smoothstep(0.47, 0.56, u);
      const pLand = smoothstep(0.57, 0.66, u);
      const pRise = smoothstep(0.82, 1.00, u);

      // Subtle dragon-chi power-charge tremor during hilt-grip coil & flash-draw tension
      const vib = (1 - pCleave) * Math.sin(t * 54.0) * (0.014 * (1 - pLeap * 0.55));

      // Delay big hoverFloat leap until u >= 0.34 so Kaito stays heroically framed during Act 1 close-up!
      const riseArc = smoothstep(0.34, 0.44, u);
      const plungeDrop = 1 - smoothstep(0.49, 0.59, u);
      // On water/in flight, P.pos.y itself already hovers cleanly, so trim extra hip hover!
      const hoverAmp = P.swimming ? 0.22 : (P.flying ? 0.35 : 1.64);
      const hoverFloat = riseArc * plungeDrop * (hoverAmp + Math.sin(t * 9.5) * 0.045);
      const kneelRecoil = u > 0.58 && u < 0.76
        ? Math.sin(((u - 0.58) / 0.18) * Math.PI) * 0.07
        : 0;
      const uHipY = lerp(-0.06, -0.02, pFlashDraw) * (1 - pLeap) + hoverFloat - pLand * 0.29 * (1 - pRise * 0.82) - kneelRecoil;

      // Spine, Chest & Head: upright poised stance & DEAD-LEVEL fierce gaze straight into front portrait camera (u = 0..0.34)
      const uHipRx = lerp(lerp(lerp(-0.04, -0.03, pFlashDraw), 0.06, pLeap), -0.18 * (1 - pRise * 0.72), pCleave);
      const uSpRx = lerp(lerp(lerp(-0.04, -0.03, pFlashDraw), 0.14, pLeap), lerp(-0.44, (-0.34 - kneelRecoil * 0.9) * (1 - pRise * 0.78), pLand), pCleave);
      const uChRx = lerp(lerp(lerp(-0.02, 0.00, pFlashDraw), 0.22, pLeap), lerp(-0.52, (-0.28 - kneelRecoil * 1.1) * (1 - pRise * 0.78), pLand), pCleave);
      const uChRy = lerp(lerp(lerp(-0.34 + vib, -0.26 + vib, pFlashDraw), -0.28, pLeap), lerp(0.86, 0.48 * (1 - pRise * 0.74), pLand), pCleave);
      const uHipRy = lerp(lerp(lerp(0.16, 0.12, pFlashDraw), 0.14, pLeap), lerp(-0.40, -0.22 * (1 - pRise * 0.74), pLand), pCleave);
      // Cumulative Act 1 torso rx ≈ -0.06 rad; uHdRx = +0.06 keeps head level staring right into camera (ZERO sky chin-tilt!)
      const uHdRx = lerp(lerp(lerp(0.08, 0.05, pFlashDraw), -0.26, pLeap), lerp(0.44, 0.30 * (1 - pRise * 0.68), pLand), pCleave);
      const uHdRy = lerp(lerp(lerp(0.26, 0.22, pFlashDraw), 0.16, pLeap), lerp(-0.50, -0.28 * (1 - pRise * 0.74), pLand), pCleave);

      // Right Sword Arm: Iaido hilt-grip across chest -> gleaming chest-height diagonal draw -> soaring overhead raise -> dragon cleave
      const uRArmX = lerp(lerp(lerp(0.34 + vib, 0.52 + vib, pFlashDraw), 2.68, pLeap), lerp(-0.52, -0.22 + pRise * 0.28, pLand), pCleave);
      const uRArmY = lerp(lerp(lerp(0.68, 0.30, pFlashDraw), -0.18, pLeap), lerp(0.66, 0.46 * (1 - pRise * 0.68), pLand), pCleave);
      const uRArmZ = lerp(lerp(lerp(-0.82, -0.70, pFlashDraw), -0.12, pLeap), lerp(-0.88, -1.00 - pRise * 0.18, pLand), pCleave);
      const uRElY  = lerp(lerp(lerp(1.08, 0.94, pFlashDraw), 0.22, pLeap), lerp(0.12, 0.22 + pRise * 0.16, pLand), pCleave);
      const uRHandZ = lerp(lerp(lerp(-0.22, -0.10, pFlashDraw), 0.16, pLeap), lerp(-0.46, -0.32, pLand), pCleave);

      // Left Off-Hand: low waist scabbard brace -> sleek poised waist/hip hold (ZERO T-pose!) -> soaring balance -> 3-point kneel brace
      const uLArmX = lerp(lerp(lerp(0.24, 0.16, pFlashDraw), 1.38, pLeap), lerp(-0.78, 0.54 * (1 - pRise * 0.76), pLand), pCleave);
      const uLArmY = lerp(lerp(lerp(-0.20, -0.08, pFlashDraw), 0.20, pLeap), lerp(0.16, 0.08 * (1 - pRise * 0.60), pLand), pCleave);
      const uLArmZ = lerp(lerp(lerp(0.96, 1.04, pFlashDraw), 0.56, pLeap), lerp(1.06, 0.82 + pRise * 0.36, pLand), pCleave);
      const uLElY  = lerp(lerp(lerp(-0.80, -0.62, pFlashDraw), -0.40, pLeap), lerp(-0.50, -0.92 + pRise * 0.52, pLand), pCleave);

      // Legs: poised iaido stance -> heroic asymmetric hover tuck -> plunging cleave -> deep 3-point hero kneel impact
      const uRLegX = lerp(lerp(0.24, 0.48, pLeap), lerp(0.72, 0.78 * (1 - pRise * 0.80), pLand), pCleave);
      const uLLegX = lerp(lerp(-0.22, -0.38, pLeap), lerp(-0.54, -0.56 * (1 - pRise * 0.80), pLand), pCleave);
      const uRKnee = lerp(lerp(-0.36, -1.02, pLeap), lerp(-0.74, (-1.14 - kneelRecoil * 1.2) * (1 - pRise * 0.84), pLand), pCleave);
      const uLKnee = lerp(lerp(-0.30, -0.46, pLeap), lerp(-0.62, (-0.96 - kneelRecoil * 0.9) * (1 - pRise * 0.84), pLand), pCleave);

      tHipY = lerp(tHipY, uHipY, uk);
      tHipRx = lerp(tHipRx, uHipRx, uk);
      tHipRy = lerp(tHipRy, uHipRy, uk);
      tSpRx = lerp(tSpRx, uSpRx, uk);
      tChRx = lerp(tChRx, uChRx, uk);
      tChRy = lerp(tChRy, uChRy, uk);
      tHdRx = lerp(tHdRx, uHdRx, uk);
      tHdRy = lerp(tHdRy, uHdRy, uk);
      tRArmX = lerp(tRArmX, uRArmX, uk);
      tRArmY = lerp(tRArmY, uRArmY, uk);
      tRArmZ = lerp(tRArmZ, uRArmZ, uk);
      tRElY = lerp(tRElY, uRElY, uk);
      tRHandZ = lerp(tRHandZ, uRHandZ, uk);
      tLArmX = lerp(tLArmX, uLArmX, uk);
      tLArmY = lerp(tLArmY, uLArmY, uk);
      tLArmZ = lerp(tLArmZ, uLArmZ, uk);
      tLElY = lerp(tLElY, uLElY, uk);
      tRLegX = lerp(tRLegX, uRLegX, uk);
      tLLegX = lerp(tLLegX, uLLegX, uk);
      tRKnee = lerp(tRKnee, uRKnee, uk);
      tLKnee = lerp(tLKnee, uLKnee, uk);
      tRFoot = lerp(tRFoot, -uRKnee * 0.30, uk);
      tLFoot = lerp(tLFoot, -uLKnee * 0.30, uk);
    }

    // Layer 5E: Sky-Burst Ultimate ("Tinh Vân Thiên Giáng" — 2.05s: poised airborne iaido draw -> heaven-pointing sword raise -> sky-splitting starfall cleave -> majestic airborne follow-through!)
    if (P.skyUlt > 0) lastSkyUltP = clamp(1 - P.skyUlt / Math.max(0.01, P.skyUltDur || SKY_ULT_DEFAULT_DUR), 0, 1);
    if (W.wSkyUlt > 0.001) {
      const skU = W.wSkyUlt;
      const su = lastSkyUltP;

      // Phase weights:
      // 1. Airborne Poised Iaido & Chest-Height Katana Draw (0.00 -> 0.31 — clean face + diagonal blade + blazing wings!)
      // 2. Heaven-Pointing Sword Raise ("Chỉ Thiên")        (0.31 -> 0.51 — right as camera pulls back to Sky-Vista!)
      // 3. Sky-Splitting Starfall Cleave                    (0.51 -> 0.64, DETONATION at t = 1.18s / su ≈ 0.576!)
      // 4. Majestic Airborne Wide Follow-Through            (0.64 -> 1.00)
      const pSkyDraw = smoothstep(0.12, 0.25, su);
      const pSkyRaise = smoothstep(0.30, 0.42, su);
      const pSkyCleave = smoothstep(0.49, 0.59, su);
      const pSkyFollow = smoothstep(0.64, 0.76, su);
      const pSkyRecover = smoothstep(0.84, 1.00, su);

      const sVib = (1 - pSkyCleave) * Math.sin(t * 56.0) * (0.014 * (1 - pSkyRaise * 0.55));
      const sFloat = Math.sin(t * 4.6) * 0.045;
      const sCleaveRecoil = su > 0.59 && su < 0.78
        ? Math.sin(((su - 0.59) / 0.19) * Math.PI) * 0.06
        : 0;

      const sHipY = sFloat + lerp(0.02, 0.08, pSkyRaise) * (1 - pSkyCleave) - 0.08 * pSkyCleave * (1 - pSkyRecover * 0.85) - sCleaveRecoil;
      // Dead-level upright airborne poise during Act 1 portrait (su < 0.31), then proud arch during Heaven-Pointing Raise
      const sHipRx = lerp(lerp(lerp(-0.02, 0.08, pSkyRaise), -0.24, pSkyCleave), lerp(-0.08, 0.02, pSkyRecover), pSkyFollow);
      const sHipRy = lerp(lerp(lerp(0.16, 0.12, pSkyRaise), -0.42, pSkyCleave), lerp(-0.20, 0.12, pSkyRecover), pSkyFollow);
      const sSpRx = lerp(lerp(lerp(-0.02, 0.14, pSkyRaise), -0.34, pSkyCleave), lerp(-0.14, 0.04, pSkyRecover), pSkyFollow);
      const sChRx = lerp(lerp(lerp(0.00, 0.24, pSkyRaise), -0.48, pSkyCleave), lerp(-0.18, 0.06, pSkyRecover), pSkyFollow);
      const sChRy = lerp(lerp(lerp(-0.32 + sVib, -0.20, pSkyRaise), 0.88, pSkyCleave), lerp(0.42, -0.10, pSkyRecover), pSkyFollow);
      const sHdRx = lerp(lerp(lerp(0.03, -0.26, pSkyRaise), 0.42, pSkyCleave), lerp(0.18, -0.02, pSkyRecover), pSkyFollow);
      const sHdRy = lerp(lerp(lerp(0.26, 0.16, pSkyRaise), -0.48, pSkyCleave), lerp(-0.24, 0.08, pSkyRecover), pSkyFollow);

      // Right Sword Arm: diagonal chest-height katana draw cleanly inside 37° portrait -> straight SKYWARD raise -> starfall cleave
      const sRArmX = lerp(lerp(lerp(0.36 + sVib, 0.50 + sVib, pSkyDraw), 2.95, pSkyRaise), lerp(-0.58, lerp(-0.24, 0.04, pSkyRecover), pSkyFollow), pSkyCleave);
      const sRArmY = lerp(lerp(lerp(0.66, 0.38, pSkyDraw), -0.10, pSkyRaise), lerp(0.68, lerp(0.42, -0.16, pSkyRecover), pSkyFollow), pSkyCleave);
      const sRArmZ = lerp(lerp(lerp(-0.80, -0.70, pSkyDraw), -0.06, pSkyRaise), lerp(-0.86, lerp(-0.96, -1.08, pSkyRecover), pSkyFollow), pSkyCleave);
      const sRElY  = lerp(lerp(lerp(1.08, 0.96, pSkyDraw), 0.14, pSkyRaise), lerp(0.14, lerp(0.24, 0.36, pSkyRecover), pSkyFollow), pSkyCleave);
      const sRHandZ = lerp(lerp(lerp(-0.22, -0.14, pSkyDraw), 0.12, pSkyRaise), lerp(-0.48, lerp(-0.30, -0.16, pSkyRecover), pSkyFollow), pSkyCleave);

      // Left Off-Hand: sleek low left-waist poise (ZERO face/cheek crowding!) -> outstretched commanding Star-Gate -> cleave sweep
      const sLArmX = lerp(lerp(lerp(0.20, 1.58, pSkyRaise), -0.86, pSkyCleave), lerp(-0.36, 0.06, pSkyRecover), pSkyFollow);
      const sLArmY = lerp(lerp(lerp(-0.16, 0.24, pSkyRaise), 0.18, pSkyCleave), lerp(0.14, 0.12, pSkyRecover), pSkyFollow);
      const sLArmZ = lerp(lerp(lerp(1.00, 0.48, pSkyRaise), 1.04, pSkyCleave), lerp(0.94, 1.02, pSkyRecover), pSkyFollow);
      const sLElY  = lerp(lerp(lerp(-0.72, -0.32, pSkyRaise), -0.44, pSkyCleave), lerp(-0.52, -0.42, pSkyRecover), pSkyFollow);

      // Airborne Legs: graceful left-leg tuck -> heroic ascent -> driving cleave -> majestic airborne settle
      const sRLegX = lerp(lerp(lerp(-0.16, -0.24, pSkyRaise), 0.58, pSkyCleave), lerp(0.32, 0.16, pSkyRecover), pSkyFollow);
      const sLLegX = lerp(lerp(lerp(0.48, 0.54, pSkyRaise), -0.44, pSkyCleave), lerp(-0.22, -0.08, pSkyRecover), pSkyFollow);
      const sRKnee = lerp(lerp(lerp(-0.22, -0.26, pSkyRaise), -0.68, pSkyCleave), lerp(-0.52, -0.32, pSkyRecover), pSkyFollow);
      const sLKnee = lerp(lerp(lerp(-0.82, -0.94, pSkyRaise), -0.48, pSkyCleave), lerp(-0.36, -0.22, pSkyRecover), pSkyFollow);
      const sFoot = lerp(-0.48, -0.28, pSkyRecover);

      tHipY = lerp(tHipY, sHipY, skU);
      tHipRx = lerp(tHipRx, sHipRx, skU);
      tHipRy = lerp(tHipRy, sHipRy, skU);
      tSpRx = lerp(tSpRx, sSpRx, skU);
      tChRx = lerp(tChRx, sChRx, skU);
      tChRy = lerp(tChRy, sChRy, skU);
      tHdRx = lerp(tHdRx, sHdRx, skU);
      tHdRy = lerp(tHdRy, sHdRy, skU);
      tRArmX = lerp(tRArmX, sRArmX, skU);
      tRArmY = lerp(tRArmY, sRArmY, skU);
      tRArmZ = lerp(tRArmZ, sRArmZ, skU);
      tRElY = lerp(tRElY, sRElY, skU);
      tRHandZ = lerp(tRHandZ, sRHandZ, skU);
      tLArmX = lerp(tLArmX, sLArmX, skU);
      tLArmY = lerp(tLArmY, sLArmY, skU);
      tLArmZ = lerp(tLArmZ, sLArmZ, skU);
      tLElY = lerp(tLElY, sLElY, skU);
      tRLegX = lerp(tRLegX, sRLegX, skU);
      tLLegX = lerp(tLLegX, sLLegX, skU);
      tRKnee = lerp(tRKnee, sRKnee, skU);
      tLKnee = lerp(tLKnee, sLKnee, skU);
      tRFoot = lerp(tRFoot, sFoot, skU);
      tLFoot = lerp(tLFoot, sFoot, skU);
    }

    // Layer 5F: 5 Anime Sakuga Extra Skills (blinkSlash, phoenixSpin, frostLotus, swordRain, astralCut)
    let exShR = null;
    let exShL = null;
    if (W.wExSkill > 0.001) {
      const ek = clamp(W.wExSkill, 0, 1);
      if (Number.isFinite(_exSkillPose.hipY)) tHipY = lerp(tHipY, _exSkillPose.hipY, ek);
      if (Number.isFinite(_exSkillPose.hipRx)) tHipRx = lerp(tHipRx, _exSkillPose.hipRx, ek);
      if (Number.isFinite(_exSkillPose.hipRy)) tHipRy = lerp(tHipRy, _exSkillPose.hipRy, ek);
      if (Number.isFinite(_exSkillPose.hipRz)) tHipRz = lerp(tHipRz, _exSkillPose.hipRz, ek);
      if (Number.isFinite(_exSkillPose.spRx)) tSpRx = lerp(tSpRx, _exSkillPose.spRx, ek);
      if (Number.isFinite(_exSkillPose.spRz)) tSpRz = lerp(tSpRz, _exSkillPose.spRz, ek);
      if (Number.isFinite(_exSkillPose.chRx)) tChRx = lerp(tChRx, _exSkillPose.chRx, ek);
      if (Number.isFinite(_exSkillPose.chRy)) tChRy = lerp(tChRy, _exSkillPose.chRy, ek);
      if (Number.isFinite(_exSkillPose.chRz)) tChRz = lerp(tChRz, _exSkillPose.chRz, ek);
      if (Number.isFinite(_exSkillPose.hdRx)) tHdRx = lerp(tHdRx, _exSkillPose.hdRx, ek);
      if (Number.isFinite(_exSkillPose.hdRy)) tHdRy = lerp(tHdRy, _exSkillPose.hdRy, ek);
      if (Number.isFinite(_exSkillPose.hdRz)) tHdRz = lerp(tHdRz, _exSkillPose.hdRz, ek);
      if (Number.isFinite(_exSkillPose.rShZ)) exShR = _exSkillPose.rShZ;
      if (Number.isFinite(_exSkillPose.lShZ)) exShL = _exSkillPose.lShZ;
      if (Number.isFinite(_exSkillPose.rArmX)) tRArmX = lerp(tRArmX, _exSkillPose.rArmX, ek);
      if (Number.isFinite(_exSkillPose.rArmY)) tRArmY = lerp(tRArmY, _exSkillPose.rArmY, ek);
      if (Number.isFinite(_exSkillPose.rArmZ)) tRArmZ = lerp(tRArmZ, _exSkillPose.rArmZ, ek);
      if (Number.isFinite(_exSkillPose.rElX)) tRElX = lerp(tRElX, _exSkillPose.rElX, ek);
      if (Number.isFinite(_exSkillPose.rElY)) tRElY = lerp(tRElY, _exSkillPose.rElY, ek);
      if (Number.isFinite(_exSkillPose.rHandY)) tRHandY = lerp(tRHandY, _exSkillPose.rHandY, ek);
      if (Number.isFinite(_exSkillPose.rHandZ)) tRHandZ = lerp(tRHandZ, _exSkillPose.rHandZ, ek);
      if (Number.isFinite(_exSkillPose.lArmX)) tLArmX = lerp(tLArmX, _exSkillPose.lArmX, ek);
      if (Number.isFinite(_exSkillPose.lArmY)) tLArmY = lerp(tLArmY, _exSkillPose.lArmY, ek);
      if (Number.isFinite(_exSkillPose.lArmZ)) tLArmZ = lerp(tLArmZ, _exSkillPose.lArmZ, ek);
      if (Number.isFinite(_exSkillPose.lElX)) tLElX = lerp(tLElX, _exSkillPose.lElX, ek);
      if (Number.isFinite(_exSkillPose.lElY)) tLElY = lerp(tLElY, _exSkillPose.lElY, ek);
      if (Number.isFinite(_exSkillPose.lHandY)) tLHandY = lerp(tLHandY, _exSkillPose.lHandY, ek);
      if (Number.isFinite(_exSkillPose.lHandZ)) tLHandZ = lerp(tLHandZ, _exSkillPose.lHandZ, ek);
      if (Number.isFinite(_exSkillPose.rLegX)) tRLegX = lerp(tRLegX, _exSkillPose.rLegX, ek);
      if (Number.isFinite(_exSkillPose.rLegY)) tRLegY = lerp(tRLegY, _exSkillPose.rLegY, ek);
      if (Number.isFinite(_exSkillPose.rLegZ)) tRLegZ = lerp(tRLegZ, _exSkillPose.rLegZ, ek);
      if (Number.isFinite(_exSkillPose.rKnee)) tRKnee = lerp(tRKnee, _exSkillPose.rKnee, ek);
      if (Number.isFinite(_exSkillPose.rFoot)) tRFoot = lerp(tRFoot, _exSkillPose.rFoot, ek);
      if (Number.isFinite(_exSkillPose.lLegX)) tLLegX = lerp(tLLegX, _exSkillPose.lLegX, ek);
      if (Number.isFinite(_exSkillPose.lLegY)) tLLegY = lerp(tLLegY, _exSkillPose.lLegY, ek);
      if (Number.isFinite(_exSkillPose.lLegZ)) tLLegZ = lerp(tLLegZ, _exSkillPose.lLegZ, ek);
      if (Number.isFinite(_exSkillPose.lKnee)) tLKnee = lerp(tLKnee, _exSkillPose.lKnee, ek);
      if (Number.isFinite(_exSkillPose.lFoot)) tLFoot = lerp(tLFoot, _exSkillPose.lFoot, ek);
    }

    // Smooth shoulder elevation targets (adds AAA VRM shoulder life during breathing, swim, postures, emotes & slashes!)
    const baseRShZ = -0.04 + br * 0.014 * idleW + clamp((tRArmZ + 1.2) * 0.14, -0.16, 0.22) + (W.wSwim * W.wSwimMove * Math.sin(swimStrokePh) * 0.08);
    const baseLShZ = 0.04 - br * 0.014 * idleW + clamp((tLArmZ - 1.24) * 0.14, -0.22, 0.16) + (W.wSwim * W.wSwimMove * Math.sin(swimStrokePh) * 0.08);
    const shPw = clamp(P.postureW * (1 - W.wSwim) * (1 - W.wFly) * (1 - W.wAir), 0, 1);
    let tRShZ = actionShR !== null ? lerp(baseRShZ, actionShR, shPw) : baseRShZ;
    let tLShZ = actionShL !== null ? lerp(baseLShZ, actionShL, shPw) : baseLShZ;
    if (exShR !== null && W.wExSkill > 0.001) tRShZ = lerp(tRShZ, exShR, clamp(W.wExSkill, 0, 1));
    if (exShL !== null && W.wExSkill > 0.001) tLShZ = lerp(tLShZ, exShL, clamp(W.wExSkill, 0, 1));

    /* ---------- SILKY ADAPTIVE CRITICALLY-DAMPED SPRING INTEGRATION INTO AP ---------- */
    // Crisp 0.028..0.040s on combat impacts/slashes; silky 0.068..0.095s on walk/run/turn/posture; 0.052s on jump/land
    const combatActive = Math.max(W.wAtk, W.wSpin, W.wWave, W.wUlt, W.wSkyUlt, W.wExSkill);
    const swordAnimActive = (swordState === 'drawing' || swordState === 'sheathing') ? 0.85 : 0;
    const upperActive = Math.max(combatActive, swordAnimActive);
    const finisherSnap = (!lastAtkUnarmed && lastCombo === 4 && W.wAtk > 0.25) ? W.wAtk : 0;
    const slamSnap = Math.max(W.wWave, W.wUlt, W.wSkyUlt, W.wExSkill, finisherSnap);
    const airLandActive = Math.max(W.wAir, W.wLand);
    const postActive = W.wPosture;

    const stCore = lerp(lerp(lerp(0.084, 0.095, postActive), 0.052, airLandActive), lerp(0.040, 0.032, slamSnap), combatActive);
    const stHipY = lerp(lerp(lerp(0.074, 0.090, postActive), 0.052, airLandActive), lerp(0.040, 0.032, slamSnap), combatActive);
    const stRoll = lerp(lerp(0.088, 0.095, postActive), 0.044, combatActive);
    const stArm = lerp(lerp(W.wSwim > 0.4 ? 0.078 : lerp(0.070, 0.088, postActive), 0.052, airLandActive), lerp(0.036, 0.028, slamSnap), upperActive);
    const stLArm = lerp(lerp(W.wSwim > 0.4 ? 0.078 : lerp(0.070, 0.088, postActive), 0.052, airLandActive), lerp(0.040, 0.030, slamSnap), upperActive);
    const stLeg = lerp(lerp(W.wSwim > 0.4 ? 0.076 : lerp(0.068, 0.088, postActive), 0.052, airLandActive), lerp(0.040, 0.034, slamSnap), combatActive);
    const stHead = lerp(0.092, 0.056, combatActive);

    AP.hipY = springDamp(AP.hipY, tHipY, poseVel, 'hipY', stHipY, dt);
    AP.hipRx = springDamp(AP.hipRx, tHipRx, poseVel, 'hipRx', stRoll, dt);
    AP.hipRy = springDamp(AP.hipRy, tHipRy, poseVel, 'hipRy', stCore, dt);
    AP.hipRz = springDamp(AP.hipRz, tHipRz, poseVel, 'hipRz', stRoll, dt);

    AP.spRx = springDamp(AP.spRx, tSpRx, poseVel, 'spRx', stCore, dt);
    AP.spRz = springDamp(AP.spRz, tSpRz, poseVel, 'spRz', stRoll, dt);
    AP.chRx = springDamp(AP.chRx, tChRx, poseVel, 'chRx', stCore, dt);
    AP.chRy = springDamp(AP.chRy, tChRy, poseVel, 'chRy', lerp(0.072, 0.038, upperActive), dt);
    AP.chRz = springDamp(AP.chRz, tChRz, poseVel, 'chRz', stRoll, dt);

    AP.hdRx = springDamp(AP.hdRx, tHdRx, poseVel, 'hdRx', stHead, dt);
    AP.hdRy = springDamp(AP.hdRy, tHdRy, poseVel, 'hdRy', stHead, dt);
    AP.hdRz = springDamp(AP.hdRz, tHdRz, poseVel, 'hdRz', lerp(0.095, 0.060, combatActive), dt);

    AP.rShZ = springDamp(AP.rShZ, tRShZ, poseVel, 'rShZ', lerp(0.078, 0.042, upperActive), dt);
    AP.lShZ = springDamp(AP.lShZ, tLShZ, poseVel, 'lShZ', lerp(0.078, 0.042, upperActive), dt);

    AP.rArmX = springDamp(AP.rArmX, tRArmX, poseVel, 'rArmX', stArm, dt);
    AP.rArmY = springDamp(AP.rArmY, tRArmY, poseVel, 'rArmY', stArm, dt);
    AP.rArmZ = springDamp(AP.rArmZ, tRArmZ, poseVel, 'rArmZ', stArm, dt);
    AP.rElX = springDamp(AP.rElX, tRElX, poseVel, 'rElX', stArm, dt);
    AP.rElY = springDamp(AP.rElY, tRElY, poseVel, 'rElY', stArm, dt);
    AP.rHandY = springDamp(AP.rHandY, tRHandY, poseVel, 'rHandY', stArm, dt);
    AP.rHandZ = springDamp(AP.rHandZ, tRHandZ, poseVel, 'rHandZ', stArm, dt);

    AP.lArmX = springDamp(AP.lArmX, tLArmX, poseVel, 'lArmX', stLArm, dt);
    AP.lArmY = springDamp(AP.lArmY, tLArmY, poseVel, 'lArmY', stLArm, dt);
    AP.lArmZ = springDamp(AP.lArmZ, tLArmZ, poseVel, 'lArmZ', stLArm, dt);
    AP.lElX = springDamp(AP.lElX, tLElX, poseVel, 'lElX', lerp(0.075, 0.042, upperActive), dt);
    AP.lElY = springDamp(AP.lElY, tLElY, poseVel, 'lElY', stLArm, dt);
    AP.lHandY = springDamp(AP.lHandY, tLHandY, poseVel, 'lHandY', lerp(0.078, 0.044, upperActive), dt);
    AP.lHandZ = springDamp(AP.lHandZ, tLHandZ, poseVel, 'lHandZ', lerp(0.078, 0.044, upperActive), dt);

    AP.rLegX = springDamp(AP.rLegX, tRLegX, poseVel, 'rLegX', stLeg, dt);
    AP.lLegX = springDamp(AP.lLegX, tLLegX, poseVel, 'lLegX', stLeg, dt);
    AP.rLegY = springDamp(AP.rLegY, tRLegY, poseVel, 'rLegY', lerp(0.084, 0.048, combatActive), dt);
    AP.lLegY = springDamp(AP.lLegY, tLLegY, poseVel, 'lLegY', lerp(0.084, 0.048, combatActive), dt);
    AP.rLegZ = springDamp(AP.rLegZ, tRLegZ, poseVel, 'rLegZ', lerp(0.084, 0.048, combatActive), dt);
    AP.lLegZ = springDamp(AP.lLegZ, tLLegZ, poseVel, 'lLegZ', lerp(0.084, 0.048, combatActive), dt);
    AP.rKnee = springDamp(AP.rKnee, tRKnee, poseVel, 'rKnee', stLeg, dt);
    AP.lKnee = springDamp(AP.lKnee, tLKnee, poseVel, 'lKnee', stLeg, dt);
    AP.rFoot = springDamp(AP.rFoot, tRFoot, poseVel, 'rFoot', lerp(0.070, 0.048, airLandActive), dt);
    AP.lFoot = springDamp(AP.lFoot, tLFoot, poseVel, 'lFoot', lerp(0.070, 0.048, airLandActive), dt);

    // Apply exact interpolated world transform + visual skill spinYawAdd to hero root RIGHT BEFORE syncVRM & updateCamera!
    R.root.position.set(visPos.x, visPos.y, visPos.z);
    R.root.rotation.y = visFace + exSpinYawSm;

    // Smoothly animate hero.glider (if mounted on hero) wing unfurl & gentle breeze banking via P.glideBlend!
    if (R.glider && R.glider.root) {
      const gb = clamp(P.glideBlend || 0, 0, 1);
      const showGlider = gb > 0.02;
      R.glider.root.visible = showGlider;
      if (showGlider) {
        const invG = 1 - gb;
        const openE = 1 - invG * invG * invG;
        const flutter = Math.sin(t * 7.8) * 0.032 * openE;
        const bankG = clamp(turnRateSm * 0.09, -0.28, 0.28) * openE;
        R.glider.root.scale.set(0.22 + 0.78 * openE, 0.30 + 0.70 * openE, 0.25 + 0.75 * openE);
        R.glider.root.rotation.z = -bankG;
        R.glider.root.rotation.x = 0.10 + clamp(((P.vy || 0) + 2.15) * 0.02, -0.14, 0.18);
        if (R.glider.leftWing) {
          R.glider.leftWing.rotation.y = lerp(-0.95, 0.0, openE);
          R.glider.leftWing.rotation.z = lerp(-0.55, 0.08 + flutter, openE);
        }
        if (R.glider.rightWing) {
          R.glider.rightWing.rotation.y = lerp(0.95, 0.0, openE);
          R.glider.rightWing.rotation.z = lerp(0.55, -0.08 - flutter, openE);
        }
      }
    }

    const animStepDt = dt || 0.016;

    /* ---------- APPLY TO PROCEDURAL ANIME HERO ---------- */
    if (R.procRoot && R.procRoot.visible) {
      if (R.hips) {
        R.hips.position.y = Math.max(0.10, 0.96 + AP.hipY);
        R.hips.rotation.set(-AP.hipRx, AP.hipRy, -AP.hipRz);
      }
      if (R.spine) R.spine.rotation.set(-AP.spRx, 0, -AP.spRz);
      if (R.chest) R.chest.rotation.set(-AP.chRx, AP.chRy, -AP.chRz);
      if (R.head) R.head.rotation.set(-AP.hdRx, AP.hdRy, -AP.hdRz);

      if (R.arm && R.arm[0] && R.arm[1]) {
        const a0 = R.arm[0];
        const a1 = R.arm[1];
        if (a0.sh) a0.sh.rotation.set(-AP.rArmX, AP.rArmY, -(AP.rArmZ + 1.38));
        if (a0.el) a0.el.rotation.set(-AP.rElY, 0, 0);
        if (a0.hand) a0.hand.rotation.set(0, AP.rHandY, -AP.rHandZ);
        if (a1.sh) a1.sh.rotation.set(-AP.lArmX, AP.lArmY, -(AP.lArmZ - 1.38));
        if (a1.el) a1.el.rotation.set(AP.lElY, 0, 0);
        if (a1.hand) a1.hand.rotation.set(0, AP.lHandY, -AP.lHandZ);
      }
      if (R.leg && R.leg[0] && R.leg[1]) {
        const l0 = R.leg[0];
        const l1 = R.leg[1];
        if (l0.hip) l0.hip.rotation.set(-AP.rLegX, AP.rLegY, -AP.rLegZ);
        if (l0.knee) l0.knee.rotation.set(-AP.rKnee, 0, 0);
        if (l0.ankle) l0.ankle.rotation.set(-AP.rFoot, 0, 0);
        if (l1.hip) l1.hip.rotation.set(-AP.lLegX, AP.lLegY, -AP.lLegZ);
        if (l1.knee) l1.knee.rotation.set(-AP.lKnee, 0, 0);
        if (l1.ankle) l1.ankle.rotation.set(-AP.lFoot, 0, 0);
      }

      if (R.pony) {
        const landPony = (1 - W.wSwim) * (0.12 + locSp * 0.52 + Math.sin(t * 6.5) * 0.05 * (0.3 + locSp) + W.wDash * 0.48 + W.wUlt * 0.54 + W.wExSkill * 0.62) +
                         W.wSwim * (0.20 + W.wSwimMove * 0.22 + Math.sin(t * 4.0) * 0.04);
        const flyPony = 0.26 + W.wFlyMove * 0.72 + W.wFlyBoost * 0.62 + Math.sin(t * (7.5 + W.wFlyBoost * 9.5)) * (0.055 + W.wFlyBoost * 0.065);
        const skyUltPony = 0.88 + Math.sin(t * 11.5) * 0.10;
        const ponyTarget = lerp(lerp(landPony, flyPony, W.wFly), skyUltPony, W.wSkyUlt);
        R.pony.rotation.x = damp(R.pony.rotation.x, ponyTarget, 8, animStepDt);
      }
      if (R.ahoge) {
        R.ahoge.rotation.z = Math.sin(t * (4.2 + W.wFlyBoost * 8.5 + W.wSkyUlt * 6.5 + W.wExSkill * 5.0)) * (0.08 + W.wFlyBoost * 0.05 + W.wSkyUlt * 0.05 + W.wExSkill * 0.04) + locSp * 0.16 + W.wSwimMove * 0.10 + W.wFlyMove * 0.22 + W.wFlyBoost * 0.30 + W.wSkyUlt * 0.28 + W.wExSkill * 0.22;
      }
      if (R.tails) {
        const tailPostCalm = 1 - P.postureW * 0.55;
        for (let i = 0; i < R.tails.length; i++) {
          const tg = R.tails[i];
          const s = (i % 2 ? -1 : 1);
          const landTx = (1 - W.wSwim) * (0.08 + locSp * 0.40 + W.wDash * 0.52 + W.wAir * 0.28 + W.wUlt * 0.56 + W.wWave * 0.34 + W.wExSkill * 0.48 + Math.sin(t * 5.5 + i) * 0.04) * tailPostCalm +
                         W.wSwim * (0.06 + W.wSwimMove * 0.12 + Math.sin(t * 3.8 + i) * 0.05);
          const flyTx = 0.22 + W.wFlyMove * 0.68 + W.wFlyBoost * 0.62 + Math.sin(t * (7.0 + W.wFlyBoost * 9.0) + i) * (0.05 + W.wFlyBoost * 0.055);
          const skyTailTx = 0.76 + Math.sin(t * 10.5 + i) * 0.08;
          const tx = lerp(lerp(landTx, flyTx, W.wFly), skyTailTx, W.wSkyUlt);
          const tz = s * (0.06 + locSp * 0.12 + W.wSpin * 0.28 + W.wUlt * 0.24 + W.wSkyUlt * 0.30 + W.wExSkill * 0.24 + W.wSwim * 0.08 + W.wFly * 0.10 + W.wFlyBoost * 0.14);
          tg.rotation.x = damp(tg.rotation.x, tx, 8, animStepDt);
          tg.rotation.z = damp(tg.rotation.z, tz, 8, animStepDt);
        }
      }

      // Live procedural anime face blink & expressions (includes sleep/meditate blink, dance/cheer smile, 5-hit finisher & 5 extra skills!)
      if (typeof drawAnimeFace === 'function' && faceState) {
        const bCycle = t % 4.1;
        const burstCloseUpFace = (P.ult > 0 && lastUltP < 0.44) || (P.skyUlt > 0 && lastSkyUltP < 0.42);
        const autoBl = burstCloseUpFace ? 0 : (bCycle < 0.14 ? Math.sin((bCycle / 0.14) * Math.PI) : 0);
        const bl = Math.max(autoBl, actExprBlink * P.postureW, exExprBlink * W.wExSkill);
        const exJoyFace = exExprJoy * W.wExSkill > 0.35;
        const exAngryFace = exExprAngry * W.wExSkill > 0.35 || (exActiveAnim && !exJoyFace);
        const expr = P.hurtT > 0
          ? 'hurt'
          : (P.atk > 0 || P.spin > 0 || P.wave > 0 || P.ult > 0 || P.skyUlt > 0 || P.dash > 0 || P.swimFast || P.flyBoost || P.perfectDodgeT > 0 || exAngryFace || (actExprAngry * P.postureW > 0.45))
            ? 'angry'
            : (P.joyT > 0 || (actExprJoy * P.postureW > 0.35) || exJoyFace) ? 'happy' : 'idle';
        const ultShout = (P.ult > 0 && lastUltP > 0.24 && lastUltP < 0.78) || (P.skyUlt > 0 && lastSkyUltP > 0.28 && lastSkyUltP < 0.78);
        const punchFinShout = P.atk > 0 && P.unarmedAtk && P.combo === 3 && lastAtkP > 0.16 && lastAtkP < 0.64;
        const swordFinShout = P.atk > 0 && !P.unarmedAtk && P.combo === 4 && atkP > 0.16 && atkP < 0.70;
        const baseShout = ultShout
          ? 0.95
          : swordFinShout
            ? 0.92
            : (P.spin > 0 || P.wave > 0 || punchFinShout) ? 0.85 : 0;
        const shout = Math.max(baseShout, exExprShout * W.wExSkill);
        faceState.blink = bl;
        faceState.expr = expr;
        faceState.shout = shout;
        drawAnimeFace(bl, expr, shout, S ? S.charEye : 0);
      }
    }

    /* ---------- ANIMATE FLOWING ANIME SCARF (ZERO-ALLOCATION LAND WIND + WATER TRAIL + SKY STREAM) ---------- */
    if (R.scarfRoot && R.scarfRoot.visible && R.scarf) {
      const landSway = 0.04 + locSp * 0.62 + W.wDash * 0.78 + W.wAir * 0.38 + W.wSpin * 0.64 + W.wWave * 0.48 + W.wUlt * 0.92 + W.wExSkill * 0.85 + perfectDodgeFlash * 0.35;
      const swimSway = 0.10 + W.wSwimMove * 0.24 + W.wSwimFast * 0.20;
      const flySway = 0.26 + W.wFlyMove * 0.92 + W.wFlyBoost * 1.42;
      const baseSway = lerp(lerp(landSway, swimSway, W.wSwim), flySway, W.wFly);
      const sway = lerp(baseSway, 1.38, W.wSkyUlt);
      animateScarfTail(R.scarf.tailL, 0, t, locSp, sway, animStepDt);
      animateScarfTail(R.scarf.tailR, 1, t, locSp, sway, animStepDt);
    }
  }

  /* ============================================================================
   * 3. SMOOTH VRM HUMANOID & MONOTONIC SPRINGBONE SYNCHRONIZATION
   * ============================================================================ */
  function syncVRM(rawDt, tArg) {
    const V = typeof getVRM === 'function' ? getVRM() : null;
    if (!V || !hero || !hero.vrmWrap || !hero.vrmWrap.visible) {
      justTeleported = false;
      return;
    }
    const h = V.hb;
    if (!h) {
      justTeleported = false;
      return;
    }

    // Ensure hero.root transform is already locked to visPos/(visFace + exSpinYawSm) BEFORE SpringBone step (zero 1-frame lag!)
    if (hero.root) {
      hero.root.position.set(visPos.x, visPos.y, visPos.z);
      hero.root.rotation.y = visFace + exSpinYawSm;
    }

    // Clean monotonic spike-protected dt for VRM SpringBones (never explodes on frame hitches!)
    let vdt = 0;
    if (Number.isFinite(rawDt) && rawDt > 0) {
      const clampedDt = clamp(rawDt, 0.001, 1 / 30);
      // Rate-limit dt step changes smoothly to prevent SpringBone velocity spikes
      const boundedDt = clamp(clampedDt, filtVrmDt * 0.78, filtVrmDt * 1.25);
      filtVrmDt = clamp(lerp(filtVrmDt, boundedDt, 0.5), 0.001, 1 / 30);
      vdt = filtVrmDt;
    }

    const s = V.sgn != null ? V.sgn : 1;

    // Full humanoid anime pose with smooth hips pitch (swimming!), banking, shoulders & limbs (ZERO GC!)
    setBoneRot(h.hips, s, AP.hipRx, AP.hipRy, AP.hipRz);
    setBoneRot(h.spine, s, AP.spRx, 0, AP.spRz);
    if (h.chest && h.upperChest) {
      setBoneRot(h.chest, s, AP.chRx * 0.55, AP.chRy * 0.55, AP.chRz * 0.55);
      setBoneRot(h.upperChest, s, AP.chRx * 0.45, AP.chRy * 0.45, AP.chRz * 0.45);
    } else {
      setBoneRot(h.chest || h.upperChest, s, AP.chRx, AP.chRy, AP.chRz);
    }
    setBoneRot(h.neck, s, AP.hdRx * 0.35, AP.hdRy * 0.35, AP.hdRz * 0.35);
    setBoneRot(h.head, s, AP.hdRx * 0.65, AP.hdRy * 0.65, AP.hdRz * 0.65);

    setBoneRot(h.rightShoulder, s, 0, 0, AP.rShZ);
    setBoneRot(h.leftShoulder, s, 0, 0, AP.lShZ);

    setBoneRot(h.rightUpperArm, s, AP.rArmX, AP.rArmY, AP.rArmZ);
    setBoneRot(h.rightLowerArm, s, AP.rElX, AP.rElY, 0);
    setBoneRot(h.rightHand, s, 0, AP.rHandY, AP.rHandZ);

    setBoneRot(h.leftUpperArm, s, AP.lArmX, AP.lArmY, AP.lArmZ);
    setBoneRot(h.leftLowerArm, s, AP.lElX, AP.lElY, 0);
    setBoneRot(h.leftHand, s, 0, AP.lHandY, AP.lHandZ);

    setBoneRot(h.rightUpperLeg, s, AP.rLegX, AP.rLegY, AP.rLegZ);
    setBoneRot(h.rightLowerLeg, s, AP.rKnee, 0, 0);
    setBoneRot(h.rightFoot, s, AP.rFoot, 0, 0);

    setBoneRot(h.leftUpperLeg, s, AP.lLegX, AP.lLegY, AP.lLegZ);
    setBoneRot(h.leftLowerLeg, s, AP.lKnee, 0, 0);
    setBoneRot(h.leftFoot, s, AP.lFoot, 0, 0);

    // Smooth finger transitions (open relaxed paddling hands while swimming, relaxed curled fingers ~0.16 when walking unarmed,
    // posture/emote finger targets, firm katana hilt grip when drawn, tight 1.0 boxer fists during unarmed punches!)
    const combat = isCombatBusy() || P.dash > 0;
    const unarmedPunching = (P.atk > 0 && P.unarmedAtk) || (W.wAtk > 0.15 && lastAtkUnarmed);
    const swordP = swordState === 'drawing'
      ? clamp(swordT / SWORD_DRAW_DUR, 0, 1)
      : (swordState === 'sheathing' ? clamp(swordT / SWORD_SHEATH_DUR, 0, 1) : 0);
    const bracingSayaL = !P.swimming && !combat && (
      (swordState === 'drawing' && swordP >= 0.06 && swordP <= 0.62) ||
      (swordState === 'sheathing' && swordP >= 0.16 && swordP <= 0.90)
    );
    const runCurl = clamp(W.wRun * 0.28 + W.wSprint * 0.44, 0, 0.46);
    const relaxedHand = P.swimming && !combat
      ? 0.08
      : (P.flying ? (P.flyBoost ? 0.62 : 0.30) : clamp(0.16 + runCurl, 0.14, 0.60));
    const actBlend = clamp(P.postureW * (1 - W.wSwim) * (1 - W.wFly), 0, 1);
    const baseFistL = P.swimming && !combat
      ? 0.08
      : (combat ? 1.0 : (bracingSayaL ? 0.78 : lerp(relaxedHand, actFistL, actBlend)));
    const graspingHiltR = !unarmedPunching && (
      waterCombatSwordOverride ||
      swordState === 'drawn' ||
      (swordState === 'drawing' && swordP >= 0.20) ||
      (swordState === 'sheathing' && swordP < 0.82)
    );
    const gripBlendR = graspingHiltR ? 1.0 : (unarmedPunching ? 1.0 : swordDrawnW);
    const unarmedRightTarget = lerp(relaxedHand, actFistR, actBlend);
    const baseFistR = (!P.flying && (P.swimming || W.wSwim > 0.38)) && !combat
      ? 0.08
      : lerp(unarmedRightTarget, 1.0, clamp(gripBlendR, 0, 1));
    const tFistL = unarmedPunching ? 1.0 : baseFistL;
    const tFistR = unarmedPunching ? 1.0 : baseFistR;
    if (vdt > 0 && !unarmedPunching) {
      vrmFistL = damp(vrmFistL, tFistL, 12, vdt);
      vrmFistR = damp(vrmFistR, tFistR, 12, vdt);
    } else if (vdt > 0 && unarmedPunching) {
      vrmFistL = damp(vrmFistL, 1.0, 26, vdt);
      vrmFistR = damp(vrmFistR, 1.0, 26, vdt);
      if (P.atk > 0 && P.unarmedAtk) {
        vrmFistL = 1.0;
        vrmFistR = 1.0;
      }
    } else {
      vrmFistL = tFistL;
      vrmFistR = tFistR;
    }
    poseVRMFingers(h, s, vrmFistL, vrmFistR);

    if (V.vrm && V.vrm.scene && V.vrm.scene.position) {
      V.vrm.scene.position.y = (V.baseY || 0) + AP.hipY;
    }

    // Natural randomized anime blinking & expressive combat/swim/posture/emote face
    const burstCloseGaze = (P.ult > 0 && lastUltP < 0.44) || (P.skyUlt > 0 && lastSkyUltP < 0.42);
    if (vdt > 0) {
      V.blinkT = (V.blinkT != null ? V.blinkT : 2.4) - vdt;
      if (V.blinkT <= 0) {
        V.blinkP = 1;
        V.blinkT = Math.random() < 0.16 ? 0.24 : rand(2.6, 5.2);
      }
    }
    let bl = 0;
    if ((V.blinkP || 0) > 0) {
      if (vdt > 0) V.blinkP = Math.max(0, V.blinkP - vdt * 7.5);
      bl = burstCloseGaze ? 0 : Math.sin(V.blinkP * Math.PI);
    }
    if (V.expr) {
      const atkProgV = P.atk > 0 ? clamp(1 - P.atk / Math.max(0.05, P.atkDur || 0.38), 0, 1) : 1;
      const shout = P.spin > 0 || P.wave > 0 ||
        (P.ult > 0 && lastUltP > 0.24 && lastUltP < 0.78) ||
        (P.skyUlt > 0 && lastSkyUltP > 0.28 && lastSkyUltP < 0.78) ||
        (P.atk > 0 && !P.unarmedAtk && P.combo === 4 && atkProgV > 0.16 && atkProgV < 0.70) ||
        (P.atk > 0 && P.unarmedAtk && P.combo === 3);
      const exW = clamp(W.wExSkill, 0, 1);
      const baseFocusTarget = (P.ult > 0 || P.skyUlt > 0)
        ? 0.86
        : ((combat || P.perfectDodgeT > 0) ? 0.72 : (P.flyBoost ? 0.52 : (P.swimFast ? 0.34 : ((swordState === 'drawing' && swordP >= 0.22) ? 0.42 : 0))));
      const focusTarget = Math.max(baseFocusTarget, actExprAngry * actBlend, exExprAngry * exW);
      const joyTarget = Math.max(P.joyT > 0 ? 0.58 : 0, actExprJoy * actBlend, exExprJoy * exW);
      const sorrowTarget = P.hurtT > 0 ? 0.78 : 0;
      const aaTarget = Math.max(shout ? 0.50 : 0, exExprShout * exW * 0.72);
      const actionBlink = actExprBlink * actBlend;
      const exBlinkVal = exExprBlink * exW;
      if (vdt > 0) {
        V.expr.angry = damp(V.expr.angry || 0, focusTarget, 14, vdt);
        V.expr.aa = damp(V.expr.aa || 0, aaTarget, 16, vdt);
        V.expr.sorrow = damp(V.expr.sorrow || 0, sorrowTarget, 14, vdt);
        V.expr.joy = damp(V.expr.joy || 0, joyTarget, 10, vdt);
      } else {
        V.expr.angry = focusTarget;
        V.expr.aa = aaTarget;
        V.expr.sorrow = sorrowTarget;
        V.expr.joy = joyTarget;
      }
      const em = V.vrm && V.vrm.expressionManager;
      if (em && typeof em.setValue === 'function') {
        setVrmExpr(em, EX_BLINK, Math.max(bl, (V.expr.sorrow || 0) * 0.55, actionBlink, exBlinkVal));
        setVrmExpr(em, EX_ANGRY, V.expr.angry || 0);
        setVrmExpr(em, EX_AA, V.expr.aa || 0);
        setVrmExpr(em, EX_SAD, V.expr.sorrow || 0);
        setVrmExpr(em, EX_JOY, V.expr.joy || 0);
      }
    }

    // Smooth anime eye look-at tracking (pre-allocated _lookV) — Burst close-up gaze takes TOP priority!
    if (V.vrm && V.vrm.lookAt && vrmLookTarget && vrmLookTarget.position) {
      const near = G && G.run && typeof nearestMon === 'function' ? nearestMon(14) : null;
      if (burstCloseGaze && camera && camera.position) {
        // Dramatic 5-star anime front-face sword-draw close-up: fierce eyes locked straight into camera!
        _lookV.copy(camera.position);
      } else if (near && near.pos) {
        _lookV.set(near.pos.x, near.pos.y + 1.2, near.pos.z);
      } else if ((P.flying || P.skyUlt > 0) && !combat) {
        _lookV.set(
          visPos.x + Math.sin(visFace) * 8,
          visPos.y + 1.45 + clamp((P.vy || 0) * 0.25, -2, 2),
          visPos.z + Math.cos(visFace) * 8
        );
      } else if (P.swimming && !combat) {
        _lookV.set(visPos.x + Math.sin(visFace) * 6, WATER_Y + 0.38, visPos.z + Math.cos(visFace) * 6);
      } else if (!G || !G.run || (CAM && CAM.dist < 4.8)) {
        if (camera && camera.position) _lookV.copy(camera.position);
      } else {
        _lookV.set(visPos.x + Math.sin(visFace) * 6, visPos.y + 1.52, visPos.z + Math.cos(visFace) * 6);
      }
      if (vdt > 0 && typeof vrmLookTarget.position.lerp === 'function') {
        const lookK = burstCloseGaze ? 18 : 8;
        vrmLookTarget.position.lerp(_lookV, 1 - Math.exp(-lookK * vdt));
      }
    }

    // Flush hero world matrix BEFORE SpringBone simulation so hair/cloth have zero 1-frame lag!
    if (hero.root && typeof hero.root.updateMatrixWorld === 'function') {
      hero.root.updateMatrixWorld(justTeleported);
    }
    const sbm = V.vrm && V.vrm.springBoneManager;
    if (justTeleported) {
      if (sbm && typeof sbm.reset === 'function') {
        sbm.reset();
      }
      justTeleported = false;
    } else if (prevVrmRootPos.init && sbm) {
      // Anti-Explosion VRM SpringBone Protection: clamp excess root displacement during rapid blinkSlash warps / fast bursts
      // so hair & coat stream cleanly backward in the slipstream without ever exploding or popping!
      const ddx = visPos.x - prevVrmRootPos.x;
      const ddy = visPos.y - prevVrmRootPos.y;
      const ddz = visPos.z - prevVrmRootPos.z;
      const dispLen = Math.hypot(ddx, ddy, ddz);
      const isBlinkWarp = P.exSkill === 'blinkSlash' && P.exSkillT > 0;
      const maxSpringStep = isBlinkWarp ? 0.22 : 0.42;
      if (dispLen > 6.5) {
        if (typeof sbm.reset === 'function') sbm.reset();
      } else if (dispLen > maxSpringStep) {
        const excess = 1.0 - maxSpringStep / dispLen;
        const shiftX = ddx * excess;
        const shiftY = ddy * excess;
        const shiftZ = ddz * excess;
        const joints = sbm.joints;
        if (joints && typeof joints.forEach === 'function') {
          joints.forEach((j) => {
            if (j && !j._center && j._currentTail && j._prevTail) {
              j._currentTail.x += shiftX;
              j._currentTail.y += shiftY;
              j._currentTail.z += shiftZ;
              j._prevTail.x += shiftX;
              j._prevTail.y += shiftY;
              j._prevTail.z += shiftZ;
            }
          });
        }
        if (isBlinkWarp && dispLen > 0.28 && vdt > 0.010) {
          vdt = 0.010;
        }
      }
    }
    prevVrmRootPos.x = visPos.x;
    prevVrmRootPos.y = visPos.y;
    prevVrmRootPos.z = visPos.z;
    prevVrmRootPos.init = true;

    // Step VRM internal SpringBones/constraints with clean monotonic clamped dt
    if (V.vrm && typeof V.vrm.update === 'function' && vdt > 0) {
      V.vrm.update(vdt);
    }
  }

  /* ============================================================================
   * 4. ZERO-JUDDER THIRD-PERSON CAMERA (LOCKED DIRECTLY ONTO visPos!)
   * ============================================================================ */
  function updateCamera(realRaw) {
    if (!CAM || !camera) return;
    const real = Number.isFinite(realRaw) && realRaw > 0 ? clamp(realRaw, 0.0001, 0.05) : 0;

    if (keys.ArrowLeft) CAM.yaw += real * 2;
    if (keys.ArrowRight) CAM.yaw -= real * 2;
    if (keys.ArrowUp) CAM.pitch += real * 1.2;
    if (keys.ArrowDown) CAM.pitch -= real * 1.2;
    const minCamPitch = lerp(-0.20, -0.58, Math.max(W.wFly, W.wSkyUlt));
    CAM.pitch = clamp(CAM.pitch, minCamPitch, 1.45);

    const fk = clamp((S && S.cs) || 1, 0.3, 2.5);
    if (real > 0) {
      CAM.dist = springDamp(CAM.dist, CAM.distT, camDistVel, 'd', 0.14 / Math.sqrt(fk), real);
    }

    // Dynamic Sky-Camera pullback during 3D Free Flight & Wind Gliding (critically-damped!)
    const targetFlyDistOff = W.wFly * (0.55 + W.wFlyMove * 0.70 + W.wFlyBoost * 1.20);
    const targetGlideDistOff = W.wGlide * 0.95;
    if (real > 0) {
      flyCamDistOff = springDamp(flyCamDistOff, targetFlyDistOff, flyCamVel, 'd', P.flyBoost ? 0.16 : 0.22, real);
      glideCamDistOff = springDamp(glideCamDistOff, targetGlideDistOff, glideCamVel, 'd', 0.20, real);
    } else {
      flyCamDistOff = targetFlyDistOff;
      flyCamVel.d = 0;
      glideCamDistOff = targetGlideDistOff;
      glideCamVel.d = 0;
    }

    // Keep burst progress fresh even if updateCamera is called before animateHero on frame 0
    if (P.ult > 0) lastUltP = clamp(1 - P.ult / Math.max(0.01, P.ultDur || ULT_DEFAULT_DUR), 0, 1);
    if (P.skyUlt > 0) lastSkyUltP = clamp(1 - P.skyUlt / Math.max(0.01, P.skyUltDur || SKY_ULT_DEFAULT_DUR), 0, 1);

    // Dynamic 5-Star Anime Burst Camera Choreography for BOTH Ult & Sky-Ult (non-destructive, zero-GC!):
    //   Act 1 (u = 0.00 -> 0.36): Fast whip-in to Front-Face Sword-Draw Portrait Close-Up (frontYaw = visFace + 0.36..0.14)
    //   Act 2-3 (u = 0.36 -> 1.00): Dramatic High-Speed Pull-Back behind Kaito (+2.85m Ult / +6.40m Sky-Ult vista!)
    const activeBurst = W.wSkyUlt > W.wUlt
      ? (W.wSkyUlt > 0.001 ? 'sky' : null)
      : (W.wUlt > 0.001 ? 'ult' : null);
    const isSkyBurst = activeBurst === 'sky';
    const bw = activeBurst ? (isSkyBurst ? W.wSkyUlt : W.wUlt) : 0;
    const burstU = isSkyBurst ? lastSkyUltP : lastUltP;
    if (activeBurst) lastBurstWasSky = isSkyBurst;

    let targetUltDistOff = 0;
    let targetUltYawOff = 0;
    let targetUltPitchOff = 0;
    let targetUltLookYOff = 0;
    let targetCutIn = 0;

    if (activeBurst) {
      // Act 1 Front-Face Portrait Cut-In envelope: fast whip-in, holds dead-steady portrait, whips back cleanly before Act 2!
      const cutInRise = smoothstep(0.0, isSkyBurst ? 0.055 : 0.075, burstU);
      const cutInFall = 1.0 - smoothstep(isSkyBurst ? 0.28 : 0.32, isSkyBurst ? 0.39 : 0.44, burstU);
      targetCutIn = bw * cutInRise * cutInFall;

      // Gently align detonation chase angle behind Kaito if player was facing front when casting (never mutates CAM.yaw!)
      const behindYawDelta = angDiff(CAM.yaw, visFace + Math.PI);

      if (isSkyBurst) {
        // Sky-Ult Act 2 (u = 0.30..0.56): Pull back EARLY & WIDE (+6.8m) with level/slightly upward pitch (-0.10 rad)
        //   and raised look target (+2.6m) so Kaito + all 7 Sky-Swords + the overhead 24m Star-Gate all frame together!
        // Sky-Ult Act 3 (u = 0.56..1.00): Smoothly arc into balanced supernova vista (+0.18 rad) framing Pillar + Dome + Crater!
        const skyVistaEnv = smoothstep(0.30, 0.41, burstU) * (1.0 - smoothstep(0.84, 1.00, burstU));
        const skyAct2Env = smoothstep(0.30, 0.40, burstU) * (1.0 - smoothstep(0.52, 0.61, burstU));
        const skyAct3Env = smoothstep(0.50, 0.60, burstU) * (1.0 - smoothstep(0.84, 1.00, burstU));
        const orbitT = clamp((burstU - 0.30) / 0.70, 0, 1);
        const orbitArc = Math.sin(orbitT * Math.PI) * 0.22;

        targetUltDistOff = bw * (6.80 * skyVistaEnv);
        targetUltYawOff = bw * (behindYawDelta * 0.95 * skyVistaEnv + orbitArc);
        targetUltPitchOff = bw * ((-0.10 - CAM.pitch) * skyAct2Env + (0.18 - CAM.pitch) * skyAct3Env);
        targetUltLookYOff = bw * (2.60 * skyAct2Env - 0.45 * skyAct3Env);
      } else {
        // Ult Act 2-3 Dramatic High-Speed Panoramic Pull-Back behind Kaito (+2.85m)
        const blastEnv = smoothstep(0.34, 0.52, burstU) * (1.0 - smoothstep(0.80, 1.00, burstU));
        const orbitT = clamp((burstU - 0.34) / 0.66, 0, 1);
        const orbitArc = Math.sin(orbitT * Math.PI) * 0.20;

        targetUltDistOff = bw * (2.85 * blastEnv);
        targetUltYawOff = bw * (behindYawDelta * 0.95 * blastEnv + orbitArc);
        targetUltPitchOff = bw * (0.14 * blastEnv);
        targetUltLookYOff = bw * (0.24 * blastEnv);
      }
    }

    if (real > 0) {
      const cutK = activeBurst ? 34.0 : 14.0;
      cutInBlend = clamp(damp(cutInBlend, targetCutIn, cutK, real), 0, 1);
      const stDist = activeBurst ? (burstU > 0.29 ? 0.075 : 0.11) : 0.18;
      const stAng = activeBurst ? 0.085 : 0.18;
      ultCamDistOff = springDamp(ultCamDistOff, targetUltDistOff, ultCamVel, 'dist', stDist, real);
      ultCamYawOff = springDamp(ultCamYawOff, targetUltYawOff, ultCamVel, 'yaw', stAng, real);
      ultCamPitchOff = springDamp(ultCamPitchOff, targetUltPitchOff, ultCamVel, 'pitch', stAng, real);
      ultCamLookYOff = springDamp(ultCamLookYOff, targetUltLookYOff, ultCamVel, 'lookY', stAng, real);
    } else {
      cutInBlend = clamp(targetCutIn, 0, 1);
      ultCamDistOff = targetUltDistOff;
      ultCamYawOff = targetUltYawOff;
      ultCamPitchOff = targetUltPitchOff;
      ultCamLookYOff = targetUltLookYOff;
    }

    // Smooth camera pullback & FOV breathing for the 5 Anime Sakuga Extra Skills (e.g. astralCut dramatic close-in / blinkSlash kick)
    const exCamActive = isExSkillActive() || W.wExSkill > 0.01;
    if (real > 0) {
      const stExCam = exCamActive ? 0.105 : 0.18;
      exCamDistOff = springDamp(exCamDistOff, exCamDistTarget, exCamVel, 'dist', stExCam, real);
      exCamFovOff = springDamp(exCamFovOff, exCamFovTarget, exCamVel, 'fov', stExCam, real);
    } else {
      exCamDistOff = exCamDistTarget;
      exCamFovOff = exCamFovTarget;
      exCamVel.dist = 0;
      exCamVel.fov = 0;
    }

    // Lock CAM.look target directly onto smoothly interpolated visPos (ZERO character-vs-camera micro-judder!)
    const effDist = clamp(CAM.dist + ultCamDistOff + flyCamDistOff + glideCamDistOff + exCamDistOff, 1.9, 21.0);
    const effPitch = clamp(CAM.pitch + ultCamPitchOff, minCamPitch - 0.04, 1.46);
    const effYaw = CAM.yaw + ultCamYawOff;

    const standLookH = lerp(0.96, 1.42, clamp((effDist - 2.0) / 4.5, 0, 1));
    let landLookH = lerp(standLookH, actionCamLookH, clamp(P.postureW || 0, 0, 1));
    if (exCamLookH !== null && W.wExSkill > 0.001) {
      landLookH = lerp(landLookH, exCamLookH, clamp(W.wExSkill, 0, 1));
    }
    const targetLookX = visPos.x;
    const ultAirLook = Math.max(W.wUlt, W.wSkyUlt) * Math.max(0, AP.hipY) * 0.42;
    const landLookY = visPos.y + landLookH + ultAirLook + ultCamLookYOff;
    const swimLookY = WATER_Y + 0.36;
    const targetLookY = lerp(landLookY, swimLookY, W.wSwim);
    const targetLookZ = visPos.z;

    if (CAM.look) {
      if (fk >= 0.85 || real <= 0) {
        // Direct lock onto 120Hz-interpolated visPos: Kaito stays pixel-solid relative to camera!
        CAM.look.set(targetLookX, targetLookY, targetLookZ);
        camLookVel.x = camLookVel.y = camLookVel.z = 0;
      } else {
        // Optional cinematic trailing only when player explicitly sets Settings "Độ bám camera" < 0.85
        const lookJump = Math.hypot(CAM.look.x - targetLookX, CAM.look.y - targetLookY, CAM.look.z - targetLookZ);
        if (lookJump > 6.0) {
          CAM.look.set(targetLookX, targetLookY, targetLookZ);
          camLookVel.x = camLookVel.y = camLookVel.z = 0;
        } else {
          const trailSt = (0.85 - fk) * 0.14;
          CAM.look.x = springDamp(CAM.look.x, targetLookX, camLookVel, 'x', trailSt, real);
          CAM.look.y = springDamp(CAM.look.y, targetLookY, camLookVel, 'y', trailSt * 1.2, real);
          CAM.look.z = springDamp(CAM.look.z, targetLookZ, camLookVel, 'z', trailSt, real);
        }
      }
    }

    const lookX = CAM.look ? CAM.look.x : targetLookX;
    const lookY = CAM.look ? CAM.look.y : targetLookY;
    const lookZ = CAM.look ? CAM.look.z : targetLookZ;

    // Shortest-arc spherical whip-orbit blend between trailing chase camera & front-face portrait close-up (ZERO torso clip!)
    let blendYaw = effYaw;
    let blendPitch = effPitch;
    let blendDist = effDist;
    let blendLookX = lookX;
    let blendLookY = lookY;
    let blendLookZ = lookZ;

    if (cutInBlend > 0.0005) {
      const cutU = lastBurstWasSky ? lastSkyUltP : lastUltP;
      const frontYaw = visFace + lerp(0.34, 0.14, clamp(cutU / 0.36, 0, 1));
      const frontDist = lastBurstWasSky ? 2.20 : 1.95;
      const frontPitch = lastBurstWasSky ? -0.07 : -0.04;
      // Full 1.0 * AP.hipY tracking keeps Kaito's face & chest-height katana draw locked in center-upper frame!
      const frontLookY = visPos.y + (lastBurstWasSky ? 1.44 : 1.42) + AP.hipY;

      let dYaw = angDiff(effYaw, frontYaw);
      if (cutInBlend > 0.02 && cutInBlend < 0.98) {
        if (cutInOrbitSign > 0 && dYaw < -0.5) dYaw += TAU;
        else if (cutInOrbitSign < 0 && dYaw > 0.5) dYaw -= TAU;
      } else {
        cutInOrbitSign = dYaw >= 0 ? 1 : -1;
      }

      blendYaw = effYaw + dYaw * cutInBlend;
      blendPitch = lerp(effPitch, frontPitch, cutInBlend);
      blendDist = lerp(effDist, frontDist, cutInBlend);
      blendLookX = lerp(lookX, visPos.x, cutInBlend);
      blendLookY = lerp(lookY, frontLookY, cutInBlend);
      blendLookZ = lerp(lookZ, visPos.z, cutInBlend);
    } else {
      cutInOrbitSign = angDiff(effYaw, visFace + 0.36) >= 0 ? 1 : -1;
    }

    // Expand the view when looking up at a giant boss. Don't overwrite the
    // player's chosen zoom/pitch, or interfere with flight and burst close-ups.
    const giant = ctx.getGiantBoss?.();
    let framing = 0, close = 0, airborne = false;
    if (giant) {
      const dx = giant.pos.x - visPos.x, dz = giant.pos.z - visPos.z;
      const distance = Math.hypot(dx,dz);
      const facing = -(dx*Math.sin(effYaw)+dz*Math.cos(effYaw))/Math.max(0.01,distance);
      close = 1-smoothstep(2,15,distance);
      // Follow the apex of Nemesis's meteor leap without losing sight of
      // the landing telegraph. The automatic offset decays after impact.
      airborne = giant.attackId==='meteor_leap' && giant.state==='attack' && giant.attackStep===1;
      const lift = airborne ? Math.max(0,giant.pos.y-giant.leapStart.y) : 0;
      const facingWeight = Math.max(smoothstep(0.24,0.87,facing),1-smoothstep(0.5,3,distance));
      framing = Math.min(1.17,(giant.hitHeight+lift)/21)*facingWeight*(1-smoothstep(25,63,distance))*
        (1-smoothstep(2,15,visPos.y-giant.pos.y))*(1-smoothstep(0.58,1.13,CAM.pitch));
    }
    giantFrame = damp(giantFrame,framing,airborne?10:4.8,real);
    giantClose = damp(giantClose,close,6,real);
    const wide = giantFrame*(1-cutInBlend);
    // Extra room above the helmet for the raid warning at the jump apex.
    const apex = smoothstep(0.60,1.1,wide) * (giant?.rig.nemesis ? 1 : 0);
    blendDist += (12.8+4*giantClose)*wide + 5.5*apex;
    blendLookY += (6.9+1.35*giantClose)*wide;
    blendPitch -= 0.46*wide;
    const cp = Math.cos(blendPitch);
    const sinYaw = Math.sin(blendYaw);
    const cosYaw = Math.cos(blendYaw);
    // Zero shoulder offset during front-face portrait close-up so Kaito's face & blade draw stay heroically centered!
    const shOff = (G && G.run ? ((S && S.shoulder) || 0) : -0.72) * (1 - cutInBlend);
    let cx = blendLookX + sinYaw * cp * blendDist + cosYaw * shOff;
    let cy = blendLookY + Math.sin(blendPitch) * blendDist;
    let cz = blendLookZ + cosYaw * cp * blendDist - sinYaw * shOff;

    // Smooth terrain & water-surface clearance (keeps camera cleanly above ground/water even during low-angle portrait close-ups!)
    const camTerrH = sampleSmoothTerrainH(cx, cz);
    const camGroundMin = Math.max(camTerrH, WATER_Y - 0.4) + lerp(0.78, 0.42, cutInBlend);
    const camWaterMin = WATER_Y + lerp(lerp(0.42, 0.62, W.wSwim), 0.32, cutInBlend);
    const desiredMinY = Math.max(camGroundMin, camWaterMin);
    const neededLift = Math.max(0, desiredMinY - cy);
    if (real > 0) {
      camYClearance = damp(camYClearance, neededLift, neededLift > camYClearance ? 18 : 8, real);
    } else {
      camYClearance = neededLift;
    }
    cy = Math.max(cy + camYClearance, camTerrH + lerp(0.55, 0.42, cutInBlend), WATER_Y + lerp(0.34, 0.32, cutInBlend));

    // Organic smooth multi-frequency screen shake (no raw white-noise jitter)
    let shX = 0;
    let shY = 0;
    let shZ = 0;
    if (G && G.shake > 0.001) {
      camShakeTime += real * 42;
      const sh = G.shake * G.shake * 0.48 * ((S && S.shake != null) ? S.shake : 1);
      shX = Math.sin(camShakeTime * 1.13) * sh;
      shY = Math.cos(camShakeTime * 1.57) * sh * 0.6;
      shZ = Math.sin(camShakeTime * 0.89 + 1.4) * sh;
      G.shake = Math.max(0, G.shake - real * 2.4);
    }

    camera.position.set(cx + shX, cy + shY, cz + shZ);
    cameraFocus.set(blendLookX + cosYaw * shOff, blendLookY, blendLookZ - sinYaw * shOff);
    ctx.constrainCamera?.(camera.position, cameraFocus, real);
    camera.lookAt(cameraFocus);

    // Dynamic Cinema Lens FOV:
    //   Act 1 Front Close-Up: tight telephoto portrait (-13° -> 50° => 37°!)
    //   Act 2-3 Pull-Back Detonation: explosive wide-angle (+14° Ult / +16° Sky-Ult -> 64°–66°!)
    //   Extra Sakuga Skills (e.g. astralCut / blinkSlash): smooth camFovAdd breathing & clean restoration to base FOV!
    if (camera && typeof camera.fov === 'number' && Number.isFinite(camera.fov)) {
      const baseFov = (S && typeof S.fov === 'number' && Number.isFinite(S.fov)) ? S.fov : initialCameraFov;
      const ultBlastFovEnv = smoothstep(0.42, 0.56, lastUltP) * (1.0 - smoothstep(0.76, 0.98, lastUltP));
      const ultDetDelta = (lastUltP - 0.57) / (lastUltP < 0.57 ? 0.06 : 0.22);
      const ultBlastKick = 10.2 * ultBlastFovEnv + 4.3 * Math.exp(-ultDetDelta * ultDetDelta);

      const skyBlastFovEnv = smoothstep(0.30, 0.41, lastSkyUltP) * (1.0 - smoothstep(0.78, 0.98, lastSkyUltP));
      const skyDetDelta = (lastSkyUltP - 0.60) / (lastSkyUltP < 0.60 ? 0.07 : 0.22);
      const skyBlastKick = 12.5 * skyBlastFovEnv + 4.2 * Math.exp(-skyDetDelta * skyDetDelta);

      const cinemaFov = -13.0 * cutInBlend + (1 - cutInBlend) * (W.wUlt * ultBlastKick + W.wSkyUlt * skyBlastKick);
      const exSkillFov = (1 - cutInBlend) * exCamFovOff;

      const waveDelta = (lastWaveP - 0.36) / (lastWaveP < 0.36 ? 0.06 : 0.18);
      const waveFov = W.wWave * 3.8 * Math.exp(-waveDelta * waveDelta);
      const flyFov = W.wFlyMove * 3.5 + W.wFlyBoost * 8.5 + W.wGlide * 3.2 + W.wPlunge * 5.2;
      const landSpeedFov = (1 - W.wFly) * clamp((P.speed || 0) / 7.5, 0, 1.2) * 2.8;
      const speedFov = (S && S.fovKick)
        ? (1 - cutInBlend) * (W.wDash * 8.0 + landSpeedFov + W.wSwimFast * 4.2 + flyFov + perfectDodgeFlash * 4.5 + waveFov)
        : 0;
      const targetFov = clamp(baseFov + cinemaFov + exSkillFov + speedFov + wide * 10 + 4 * apex, 34, 88);
      if (Math.abs(camera.fov - targetFov) > 0.008) {
        if (real > 0) {
          const fovK = (activeBurst || cutInBlend > 0.05)
            ? 22
            : (exCamActive || Math.abs(exCamFovOff) > 0.05 || W.wWave > 0.25 ? 14 : 10);
          camera.fov = damp(camera.fov, targetFov, fovK, real);
        } else {
          camera.fov = targetFov;
        }
        if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
      }
    }

    // Snap only the shadow camera to its texel grid. Sub-texel movement of
    // the sun otherwise produces crawling shadows on stairs and thin rails.
    if (sun && SUN_OFF && sun.position && sun.target) {
      const target = sun.target.position;
      target.set(visPos.x, visPos.y, visPos.z);
      const shadow = sun.shadow;
      if (sun.castShadow && shadow?.camera?.isOrthographicCamera && shadow.mapSize.x > 0) {
        const step = (shadow.camera.right - shadow.camera.left) / shadow.mapSize.x;
        lightRight.set(SUN_OFF.z, 0, -SUN_OFF.x).normalize();
        lightUp.crossVectors(SUN_OFF, lightRight).normalize();
        const x = target.dot(lightRight), y = target.dot(lightUp);
        target.addScaledVector(lightRight, Math.round(x / step) * step - x);
        target.addScaledVector(lightUp, Math.round(y / step) * step - y);
      }
      sun.position.set(target.x + SUN_OFF.x, target.y + SUN_OFF.y, target.z + SUN_OFF.z);
    }
    if (sky && sky.position) {
      sky.position.copy(camera.position);
    }
  }

  function isSwimming() {
    return !!P.swimming;
  }

  function isFlying() {
    return !!P.flying;
  }

  function getFlightState() {
    const skyActive = !!(P.skyUlt > 0);
    const effFlying = !!(P.flying || skyActive);
    const wFlyBase = Number.isFinite(W.wFly) ? W.wFly : 0;
    const wSkyBase = Number.isFinite(W.wSkyUlt) ? W.wSkyUlt : 0;
    // Unfurl wings wide during Sky-Ult Act 1 front portrait, then blaze at full golden-cyan boost during Act 2-3 Starfall!
    const skyBoostPeak = lastSkyUltP >= 0.34 && lastSkyUltP <= 0.78;
    const skyBoostW = wSkyBase * (skyBoostPeak ? 0.95 : 0.38);
    _flightState.flying = effFlying;
    _flightState.boost = !!((P.flying && P.flyBoost) || (skyActive && skyBoostPeak));
    _flightState.alt = Number.isFinite(P.flyAlt) ? P.flyAlt : 0;
    const vx = P.vel && Number.isFinite(P.vel.x) ? P.vel.x : 0;
    const vz = P.vel && Number.isFinite(P.vel.z) ? P.vel.z : 0;
    const vy = Number.isFinite(P.vy) ? P.vy : 0;
    _flightState.speed = Math.hypot(vx, effFlying ? vy : 0, vz);
    _flightState.climbRate = effFlying ? vy : 0;
    _flightState.turnRate = Number.isFinite(smoothTurn) ? smoothTurn : 0;
    _flightState.wFly = Math.max(wFlyBase, wSkyBase);
    _flightState.wFlyMove = Number.isFinite(W.wFlyMove) ? W.wFlyMove : 0;
    _flightState.wFlyBoost = Math.max(Number.isFinite(W.wFlyBoost) ? W.wFlyBoost : 0, skyBoostW);
    return _flightState;
  }

  function getWaterDepth() {
    return Math.max(0, waterDepth);
  }

  function getWeights() {
    return Object.assign({}, W);
  }

  function getVisPos() {
    return visPos;
  }

  return {
    updateMove,
    animateHero,
    syncVRM,
    updateCamera,
    isSwimming,
    isFlying,
    toggleFlight,
    startGlide,
    triggerPlunge,
    getFlightState,
    getWaterDepth,
    startDash,
    triggerPerfectDodge,
    reset,
    getWeights,
    getVisPos,
    toggleSword,
    drawSword,
    sheathSword,
    getSwordState,
    syncHeroMounts,
    setPosture,
    getPosture,
    isPostureActive,
    setEmote,
    getEmote,
    toggleWalkMode,
    setWalkMode,
    isWalkMode,
    triggerJump,
    getLocomotionState,
    getMotionState: getLocomotionState
  };
}
