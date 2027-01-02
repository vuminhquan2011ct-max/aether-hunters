/**
 * Kaito Expressive Actions, Postures, Emotes, 4-Hit Unarmed Martial Punches,
 * Lightweight 3D FX (Sleep Zzz, Meditate Aether Aura, Punch Wind-Shockwave),
 * and Compact In-Game Action Menu UI.
 *
 * Zero-GC per-frame pose solver & pooled 3D FX, 100% headless-safe.
 *
 * Verified AP Channel Sign Conventions (matching src/world/locomotion.js & VRM0/VRM1/ProcHero):
 *   hipY          : vertical hip offset in meters (0 = stand, <0 = drop toward ground)
 *   hipRx/spRx/chRx: NEGATIVE = pitch/lean FORWARD (crawl/bow/swim); POSITIVE = pitch BACKWARD (lie/sleep)
 *   hdRx          : POSITIVE = chin UP (look forward while crawling/swimming); NEGATIVE = chin DOWN (bow/sleep)
 *   hipRy/chRy    : POSITIVE = twist torso LEFT (RIGHT shoulder drives forward);
 *                   NEGATIVE = twist torso RIGHT (LEFT shoulder drives forward)
 *   hdRy          : counter-rotates chRy to keep gaze forward (+ = look left, - = look right)
 *   hipRz/spRz/chRz/hdRz: lateral tilt/roll (+ = tilt/roll side)
 *   rArmX/lArmX   : POSITIVE = arm FORWARD / UP (+1.55 straight forward, +2.5 overhead); NEGATIVE = backward
 *   rArmY/lArmY   : rArmY > 0 right arm INWARD across chest; lArmY < 0 left arm INWARD across chest
 *   rArmZ/lArmZ   : rArmZ = -1.24 down by side (0 = T-pose, >0 overhead); lArmZ = +1.08 down by side
 *   rElY/lElY     : rElY > 0 bends RIGHT elbow; lElY < 0 bends LEFT elbow (0 = straight)
 *   rLegX/lLegX   : POSITIVE = thigh FORWARD (+1.45 sit/crawl); NEGATIVE = thigh BACKWARD
 *   rLegY/lLegY   : rLegY < 0 / lLegY > 0 = external hip turnout (cross-legged/lotus)
 *   rLegZ/lLegZ   : rLegZ > 0 / lLegZ < 0 = legs spread outward
 *   rKnee/lKnee   : NEGATIVE = anatomical knee bend (0 = straight, -1.85 deep sit/crawl, NEVER positive!)
 *   rFoot/lFoot   : NEGATIVE = plantarflexion (pointed toes); POSITIVE = dorsiflexion (flat/upward foot)
 */

export const KAITO_POSTURES = Object.freeze(['stand', 'sit', 'crawl', 'lie', 'sleep']);
export const KAITO_EMOTES = Object.freeze(['dance', 'wave', 'bow', 'cheer', 'meditate']);

export const KAITO_MENU_ACTIONS = Object.freeze([
  // Section 1: Postures & Movement
  Object.freeze({ id: 'walk_toggle', section: 'posture', icon: '🚶', label: 'Walk', altIcon: '🏃', altLabel: 'Run', key: 'Alt', kind: 'toggle' }),
  Object.freeze({ id: 'sit',         section: 'posture', icon: '🪑', label: 'Sit',      key: 'X',    kind: 'posture', value: 'sit' }),
  Object.freeze({ id: 'crawl',       section: 'posture', icon: '🦎', label: 'Crawl',    key: 'Ctrl', kind: 'posture', value: 'crawl' }),
  Object.freeze({ id: 'lie',         section: 'posture', icon: '🛏', label: 'Lie Down', key: 'L',    kind: 'posture', value: 'lie' }),
  Object.freeze({ id: 'sleep',       section: 'posture', icon: '😴', label: 'Sleep',    key: '',     kind: 'posture', value: 'sleep' }),
  Object.freeze({ id: 'stand',       section: 'posture', icon: '🧍', label: 'Stand Up', key: '',     kind: 'posture', value: 'stand' }),
  // Section 2: Actions & Emotes
  Object.freeze({ id: 'slash',       section: 'action',  icon: '⚔',  label: 'Slash',    key: '',     kind: 'combat' }),
  Object.freeze({ id: 'punch',       section: 'action',  icon: '🥊', label: 'Punch',    key: '',     kind: 'combat' }),
  Object.freeze({ id: 'jump',        section: 'action',  icon: '🦘', label: 'Jump',     key: '',     kind: 'movement' }),
  Object.freeze({ id: 'dance',       section: 'action',  icon: '💃', label: 'Dance',    key: '',     kind: 'emote',   value: 'dance' }),
  Object.freeze({ id: 'wave',        section: 'action',  icon: '👋', label: 'Wave',     key: '',     kind: 'emote',   value: 'wave' }),
  Object.freeze({ id: 'bow',         section: 'action',  icon: '🙇', label: 'Bow',      key: '',     kind: 'emote',   value: 'bow' }),
  Object.freeze({ id: 'cheer',       section: 'action',  icon: '🎉', label: 'Cheer',    key: '',     kind: 'emote',   value: 'cheer' }),
  Object.freeze({ id: 'meditate',    section: 'action',  icon: '🧘', label: 'Meditate', key: '',     kind: 'emote',   value: 'meditate' }),
  // Section 3: Signature Sakuga Skills (5-9 / G)
  Object.freeze({ id: 'blinkSlash',  section: 'skill',   icon: '⚡', label: 'Flash Step',    key: '5', kind: 'skill', accent: '#5ef4ff', fullTitle: 'Flash Step Slash (5)' }),
  Object.freeze({ id: 'phoenixSpin', section: 'skill',   icon: '🔥', label: 'Flame Dance',   key: '6', kind: 'skill', accent: '#ff6e3a', fullTitle: 'Phoenix Flame Dance (6)' }),
  Object.freeze({ id: 'frostLotus',  section: 'skill',   icon: '❄️', label: 'Frost Waltz',   key: '7', kind: 'skill', accent: '#8ce8ff', fullTitle: 'Frost Moon Waltz (7)' }),
  Object.freeze({ id: 'swordRain',   section: 'skill',   icon: '⚔️', label: 'Sword Rain',    key: '8', kind: 'skill', accent: '#ffe078', fullTitle: 'Myriad Sword Rain (8)' }),
  Object.freeze({ id: 'astralCut',   section: 'skill',   icon: '🌌', label: 'Astral Cleave', key: '9', kind: 'skill', accent: '#b488ff', fullTitle: 'Astral Dimension Cleave (9 / G)' }),
  // Section 4: Smooth Hand Gripping, Holdable 3D Props & Hand Gestures
  Object.freeze({ id: 'grip_prop:lantern',     section: 'grip', category: 'grip', icon: '🏮', label: 'Lantern',     key: '`', kind: 'prop',      value: 'lantern',     fullTitle: 'Hold Sakura Lantern (`)' }),
  Object.freeze({ id: 'grip_prop:water',       section: 'grip', category: 'grip', icon: '🥛', label: 'Water',       key: '',  kind: 'prop',      value: 'water',       fullTitle: 'Hold Water · select again to drink' }),
  Object.freeze({ id: 'grip_prop:coffee',      section: 'grip', category: 'grip', icon: '☕', label: 'Coffee',      key: '',  kind: 'prop',      value: 'coffee',      fullTitle: 'Hold Aether Iced Coffee' }),
  Object.freeze({ id: 'grip_prop:croissant',   section: 'grip', category: 'grip', icon: '🥐', label: 'Croissant',   key: '',  kind: 'prop',      value: 'croissant',   fullTitle: 'Hold Golden Butter Croissant' }),
  Object.freeze({ id: 'grip_prop:umbrella',    section: 'grip', category: 'grip', icon: '☂️', label: 'Umbrella',    key: '',  kind: 'prop',      value: 'umbrella',    fullTitle: 'Hold Sakura Wagasa Umbrella' }),
  Object.freeze({ id: 'grip_prop:torch',       section: 'grip', category: 'grip', icon: '🔥', label: 'Torch',       key: '',  kind: 'prop',      value: 'torch',       fullTitle: 'Hold Explorer Torch' }),
  Object.freeze({ id: 'grip_prop:bokken',      section: 'grip', category: 'grip', icon: '🗡️', label: 'Bokken',      key: '',  kind: 'prop',      value: 'bokken',      fullTitle: 'Hold Martial Wooden Bokken' }),
  Object.freeze({ id: 'grip_prop:crate',       section: 'grip', category: 'grip', icon: '📦', label: 'Cargo Crate', key: '',  kind: 'prop',      value: 'crate',       fullTitle: 'Carry Wooden Cargo Crate (2-Hand)' }),
  Object.freeze({ id: 'grip_prop:barrel',      section: 'grip', category: 'grip', icon: '🛢️', label: 'Wine Barrel', key: '',  kind: 'prop',      value: 'barrel',      fullTitle: 'Carry Starlight Port Wine Barrel (2-Hand)' }),
  Object.freeze({ id: 'grip_prop:crystal_orb', section: 'grip', category: 'grip', icon: '🔮', label: 'Crystal Orb', key: '',  kind: 'prop',      value: 'crystal_orb', fullTitle: 'Hold Astral Crystal Orb (2-Hand)' }),
  Object.freeze({ id: 'grip_gesture:fist',     section: 'grip', category: 'grip', icon: '✊', label: 'Clench Fist', key: '',  kind: 'gesture',   value: 'fist',        fullTitle: 'Hand Gesture: Clench Fist' }),
  Object.freeze({ id: 'grip_gesture:open',     section: 'grip', category: 'grip', icon: '🖐️', label: 'Open Hand',   key: '',  kind: 'gesture',   value: 'open',        fullTitle: 'Hand Gesture: Open Hand' }),
  Object.freeze({ id: 'grip_drop',             section: 'grip', category: 'grip', icon: '✋', label: 'Drop Prop',   key: '0', kind: 'grip_drop', value: null,          fullTitle: 'Drop Held Prop (0)' })
]);

const PI = Math.PI;
const TAU = Math.PI * 2;

function clamp(v, a, b) {
  return v < a ? a : (v > b ? b : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  if (e0 === e1) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Zero-GC reset of all 38 standard AP channels + metadata on target object `out`. */
function resetPoseOut(out) {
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

  out._fistL = 0.16;
  out._fistR = 0.16;
  out._camLookH = 1.22;
  out._duration = null;
  if (!out._expr) {
    out._expr = { blink: 0, joy: 0, angry: 0 };
  } else {
    out._expr.blink = 0;
    out._expr.joy = 0;
    out._expr.angry = 0;
  }
}

/**
 * Pure zero-GC biomechanical pose solver for Kaito's postures & emotes.
 *
 * @param {string|null} mode       - Posture ('sit'|'crawl'|'lie'|'sleep') or Emote ('dance'|'wave'|'bow'|'cheer'|'meditate')
 * @param {number}      t          - Elapsed time in seconds (for one-shot emotes, time since emote started)
 * @param {number}      crawlPh    - Continuous limb cycle phase in radians when crawling
 * @param {number}      crawlSpeed - Current horizontal crawl speed (m/s, 0..2)
 * @param {object}      out        - Pre-allocated AP pose output object (mutated in-place, zero GC)
 * @returns {boolean} true if `mode` is an active posture/emote and `out` was populated, false otherwise
 */
export function sampleKaitoActionPose(mode, t, crawlPh, crawlSpeed, out) {
  if (!out || !mode || mode === 'stand') return false;

  const safeT = Number.isFinite(t) ? t : 0;
  const safePh = Number.isFinite(crawlPh) ? crawlPh : 0;
  const safeSpd = Number.isFinite(crawlSpeed) ? Math.max(0, crawlSpeed) : 0;
  const br = Math.sin(safeT * 2.1);

  if (mode === 'sit') {
    resetPoseOut(out);
    // Grounded knees-up anime meadow sit: hips on grass, knees bent comfortably, both sneakers flat ON grass!
    out.hipY = -0.75 + br * 0.006;
    out.hipRx = 0.08;
    out.hipRy = 0.03;
    out.spRx = -0.06;
    out.chRx = -0.04 + br * 0.016;
    out.chRy = -0.03;
    out.hdRx = -0.04 + br * 0.016;
    out.hdRy = Math.sin(safeT * 0.55) * 0.14;
    out.hdRz = Math.sin(safeT * 0.38) * 0.04;

    // Knees drawn comfortably up with subtle asymmetry so both sneakers plant flat ON TOP of grass
    out.rLegX = 2.08;
    out.rLegY = -0.16;
    out.rLegZ = 0.22;
    out.rKnee = -1.36;
    out.rFoot = -0.58;

    out.lLegX = 2.13;
    out.lLegY = 0.14;
    out.lLegZ = -0.20;
    out.lKnee = -1.44;
    out.lFoot = -0.56;

    // Forearms & hands resting naturally on her raised knees
    out.rArmX = 0.58 + br * 0.015;
    out.rArmY = 0.18;
    out.rArmZ = -1.06;
    out.rElY = 0.90;
    out.rHandZ = -0.08;

    out.lArmX = 0.56 + br * 0.015;
    out.lArmY = -0.18;
    out.lArmZ = 1.06;
    out.lElY = -0.88;
    out.lHandZ = 0.08;

    out._fistL = 0.14;
    out._fistR = 0.14;
    out._expr.joy = 0.14;
    out._camLookH = 0.68;
    out._duration = null;
    return true;
  }

  if (mode === 'crawl') {
    resetPoseOut(out);
    // All-fours hands-and-knees crouch with smooth 4-limb contralateral crawling gait
    const mv = clamp(safeSpd / 1.45, 0, 1);
    const s = Math.sin(safePh);
    const c = Math.cos(safePh);
    const liftR = Math.max(0, c) * mv;
    const liftL = Math.max(0, -c) * mv;

    out.hipY = -0.545 + Math.abs(s) * 0.018 * mv + br * 0.006 * (1 - mv);
    out.hipRx = -1.26 - mv * 0.05; // ~72–75 deg forward horizontal crawl pitch
    out.hipRy = -s * 0.14 * mv;
    out.hipRz = c * 0.065 * mv;

    out.spRx = 0.10 + br * 0.015;
    out.spRz = -c * 0.05 * mv;
    out.chRx = 0.16;
    out.chRy = s * 0.18 * mv; // Counter-rotating shoulders against hips
    out.chRz = -c * 0.04 * mv;

    // Chin lifted forward so Kaito looks ahead along path
    out.hdRx = 0.78 + Math.sin(safePh * 2.0) * 0.03 * mv;
    out.hdRy = -s * 0.10 * mv;
    out.hdRz = -c * 0.04 * mv;

    // Right arm & Left leg move in phase (+s, liftR); Left arm & Right leg 180 deg opposite (-s, liftL)
    out.rShZ = -0.04 + liftR * 0.08;
    out.lShZ = 0.04 - liftL * 0.08;

    out.rArmX = 1.38 + s * 0.44 * mv + liftR * 0.14;
    out.rArmY = 0.06 + s * 0.08 * mv;
    out.rArmZ = -1.10 - liftR * 0.08;
    out.rElY = 0.24 + liftR * 0.52;
    out.rHandZ = -0.62 + liftR * 0.28;

    out.lArmX = 1.38 - s * 0.44 * mv + liftL * 0.14;
    out.lArmY = -0.06 + s * 0.08 * mv;
    out.lArmZ = 1.10 + liftL * 0.08;
    out.lElY = -(0.24 + liftL * 0.52);
    out.lHandZ = 0.62 - liftL * 0.28;

    // Contralateral knees & trailing ankles cleanly above grass
    out.rLegX = 1.38 - s * 0.38 * mv;
    out.rLegY = -0.06;
    out.rLegZ = 0.14;
    out.rKnee = -1.78 - liftL * 0.26;
    out.rFoot = -0.48;

    out.lLegX = 1.38 + s * 0.38 * mv;
    out.lLegY = 0.06;
    out.lLegZ = -0.14;
    out.lKnee = -1.78 - liftR * 0.26;
    out.lFoot = -0.48;

    out._fistL = 0.08;
    out._fistR = 0.08;
    out._camLookH = 0.50;
    out._duration = null;
    return true;
  }

  if (mode === 'lie') {
    resetPoseOut(out);
    // Relaxed supine stargazing on back, right arm tucked behind head, right knee casually propped
    out.hipY = -0.82 + br * 0.005;
    out.hipRx = 1.50; // ~86 deg backward pitch = flat supine on back
    out.spRx = 0.04 + br * 0.018;
    out.chRx = 0.04 + br * 0.022;
    out.hdRx = -0.16 + Math.sin(safeT * 0.6) * 0.03;
    out.hdRy = Math.sin(safeT * 0.42) * 0.18;
    out.hdRz = Math.sin(safeT * 0.35) * 0.05;

    // Right arm behind head, left arm resting comfortably out on grass
    out.rArmX = 2.08;
    out.rArmY = -0.34;
    out.rArmZ = -0.32;
    out.rElY = 1.62;
    out.rHandZ = 0.12;

    out.lArmX = 0.12 + br * 0.025;
    out.lArmY = 0.16;
    out.lArmZ = 0.88;
    out.lElY = -0.34;
    out.lHandZ = 0.08;

    // Right knee casually propped up, left leg relaxed straight
    out.rLegX = 0.66;
    out.rLegY = -0.14;
    out.rLegZ = 0.14;
    out.rKnee = -1.24;
    out.rFoot = 0.24;

    out.lLegX = 0.06;
    out.lLegY = 0.14;
    out.lLegZ = -0.14;
    out.lKnee = -0.14;
    out.lFoot = -0.38;

    out._fistL = 0.12;
    out._fistR = 0.12;
    out._expr.blink = 0.18;
    out._expr.joy = 0.22;
    out._camLookH = 0.34;
    out._duration = null;
    return true;
  }

  if (mode === 'sleep') {
    resetPoseOut(out);
    // Reclined with a slight roll, slow breathing and closed eyes
    const slBr = Math.sin(safeT * 1.15);
    out.hipY = -0.82 + slBr * 0.006;
    out.hipRx = 1.54;
    out.hipRy = 0.12;
    out.spRx = -0.025 + slBr * 0.014;
    out.chRx = -0.018 + Math.sin(safeT * 1.15 - 0.26) * 0.018;
    out.chRy = 0.04;
    out.hdRx = -0.12;
    out.hdRy = -0.29;
    out.hdRz = -0.04;

    // Forearms rest along the duvet with soft elbows and relaxed wrists.
    out.rArmX = -0.12;
    out.rArmY = 0.04;
    out.rArmZ = -1.32;
    out.rElY = 0.23;
    out.rHandZ = -0.07;
    out.lArmX = -0.13;
    out.lArmY = -0.05;
    out.lArmZ = 1.26;
    out.lElY = -0.21;
    out.lHandZ = 0.09;

    // Gently curled legs
    out.rLegX = 0.40;
    out.rLegY = -0.12;
    out.rLegZ = 0.10;
    out.rKnee = -0.75;
    out.rFoot = -0.26;

    out.lLegX = 0.49;
    out.lLegY = 0.06;
    out.lLegZ = -0.06;
    out.lKnee = -0.94;
    out.lFoot = -0.28;

    out._fistL = 0.08;
    out._fistR = 0.08;
    out._expr.blink = 1.0;
    out._expr.joy = 0.12;
    out._camLookH = 0.34;
    out._duration = null;
    return true;
  }

  if (mode === 'dance') {
    resetPoseOut(out);
    // Lively 4-beat rhythmic anime groove (~124 BPM)
    const beat = safeT * PI * 2.05;
    const b1 = Math.sin(beat);
    const b2 = Math.sin(beat * 2.0);
    const c1 = Math.cos(beat);
    const phrase = 0.5 + 0.5 * Math.sin(beat * 0.25);

    out.hipY = -0.05 - Math.abs(b1) * 0.075;
    out.hipRx = -0.06 + b2 * 0.04;
    out.hipRy = b1 * 0.28;
    out.hipRz = b1 * 0.11;

    out.spRx = 0.04 - b2 * 0.04;
    out.spRz = -b1 * 0.09;
    out.chRx = 0.06 + b2 * 0.05;
    out.chRy = -b1 * 0.34;
    out.chRz = -b1 * 0.08;

    out.hdRx = 0.04 + b2 * 0.09;
    out.hdRy = b1 * 0.22;
    out.hdRz = c1 * 0.11;

    out.rShZ = -0.04 + Math.max(0, b1) * 0.14;
    out.lShZ = 0.04 - Math.max(0, -b1) * 0.14;

    // Alternating energetic anime arm choreography
    out.rArmX = lerp(0.86 + c1 * 0.52, 1.88 + b1 * 0.44, phrase);
    out.rArmY = -0.22 + b1 * 0.46;
    out.rArmZ = lerp(-0.62 + b1 * 0.34, -0.26 + c1 * 0.28, phrase);
    out.rElY = lerp(1.18 - c1 * 0.36, 0.72 + Math.abs(b1) * 0.44, phrase);
    out.rHandZ = c1 * 0.26;

    out.lArmX = lerp(0.86 - c1 * 0.52, 1.88 - b1 * 0.44, 1 - phrase);
    out.lArmY = 0.22 + b1 * 0.46;
    out.lArmZ = lerp(0.62 + b1 * 0.34, 0.26 + c1 * 0.28, 1 - phrase);
    out.lElY = -lerp(1.18 + c1 * 0.36, 0.72 + Math.abs(b1) * 0.44, 1 - phrase);
    out.lHandZ = -c1 * 0.26;

    // Rhythmic stepping & knee groove
    const stepR = Math.max(0, b1);
    const stepL = Math.max(0, -b1);
    out.rLegX = 0.14 + stepR * 0.36;
    out.rLegZ = 0.14 + stepR * 0.10;
    out.rKnee = -(0.22 + Math.abs(b1) * 0.38 + stepR * 0.24);
    out.rFoot = stepR * 0.24 - 0.08;

    out.lLegX = 0.14 + stepL * 0.36;
    out.lLegZ = -0.14 - stepL * 0.10;
    out.lKnee = -(0.22 + Math.abs(b1) * 0.38 + stepL * 0.24);
    out.lFoot = stepL * 0.24 - 0.08;

    out._fistL = 0.20;
    out._fistR = 0.20;
    out._expr.joy = 0.86;
    out._camLookH = 1.22;
    out._duration = null;
    return true;
  }

  if (mode === 'wave') {
    resetPoseOut(out);
    // Warm friendly greeting wave (one-shot 2.2s)
    const dur = 2.2;
    const p = clamp(safeT / dur, 0, 1);
    const raise = smoothstep(0.0, 0.18, p) * (1 - smoothstep(0.82, 1.0, p));
    const wv = Math.sin(safeT * 10.5) * raise;

    out.hipY = br * 0.01;
    out.hipRz = -0.06 * raise;
    out.spRz = 0.06 * raise;
    out.chRy = -0.12 * raise;
    out.chRz = 0.05 * raise;
    out.hdRx = 0.06 * raise;
    out.hdRy = 0.08 * raise;
    out.hdRz = -0.12 * raise + wv * 0.04;

    out.rShZ = -0.04 + 0.18 * raise;
    out.rArmX = lerp(0.06, 2.18, raise);
    out.rArmY = lerp(0, -0.34, raise);
    out.rArmZ = lerp(-1.24, -0.24 + wv * 0.28, raise);
    out.rElY = lerp(0.38, 0.62 - wv * 0.24, raise);
    out.rHandZ = wv * 0.34;

    out.lArmX = -0.04;
    out.lArmZ = 1.04;
    out.lElY = -0.44;

    out._fistL = 0.16;
    out._fistR = 0.06;
    out._expr.joy = 0.88 * raise;
    out._camLookH = 1.22;
    out._duration = dur;
    return true;
  }

  if (mode === 'bow') {
    resetPoseOut(out);
    // Respectful graceful anime bow (one-shot 2.3s)
    const dur = 2.3;
    const p = clamp(safeT / dur, 0, 1);
    const bEnv = smoothstep(0.0, 0.30, p) * (1 - smoothstep(0.68, 1.0, p));

    out.hipY = -0.06 * bEnv;
    out.hipRx = -0.56 * bEnv; // Forward polite torso hinge
    out.spRx = -0.24 * bEnv;
    out.chRx = -0.20 * bEnv;
    out.hdRx = -0.22 * bEnv;

    // Right hand over heart/chest, left arm neatly behind back
    out.rArmX = lerp(0, 0.62, bEnv);
    out.rArmY = lerp(0, 0.88, bEnv);
    out.rArmZ = lerp(-1.24, -0.92, bEnv);
    out.rElY = lerp(0.38, 1.48, bEnv);

    out.lArmX = lerp(-0.06, -0.24, bEnv);
    out.lArmZ = lerp(1.08, 1.14, bEnv);
    out.lElY = lerp(-0.22, -0.42, bEnv);

    out.rLegX = 0.06 * bEnv;
    out.lLegX = 0.06 * bEnv;
    out.rLegZ = 0.04;
    out.lLegZ = -0.04;
    out.rKnee = -0.10 * bEnv;
    out.lKnee = -0.10 * bEnv;

    out._fistL = 0.14;
    out._fistR = 0.14;
    out._expr.blink = 0.45 * bEnv;
    out._expr.joy = 0.25 * bEnv;
    out._camLookH = lerp(1.22, 1.00, bEnv);
    out._duration = dur;
    return true;
  }

  if (mode === 'cheer') {
    resetPoseOut(out);
    // Exuberant double-hop victory fist-pump cheer (one-shot 2.2s)
    const dur = 2.2;
    const p = clamp(safeT / dur, 0, 1);
    const hop1 = (p > 0.10 && p < 0.48) ? Math.sin(((p - 0.10) / 0.38) * PI) : 0;
    const hop2 = (p > 0.50 && p < 0.86) ? Math.sin(((p - 0.50) / 0.36) * PI) : 0;
    const hop = hop1 > hop2 ? hop1 : hop2;
    const env = smoothstep(0.0, 0.12, p) * (1 - smoothstep(0.86, 1.0, p));
    const pump = Math.sin(safeT * 11.5) * env;

    out.hipY = hop * 0.24 - (1 - hop) * 0.06 * env;
    out.hipRx = 0.06 * hop;
    out.spRx = 0.10 * env;
    out.chRx = 0.14 * env;
    out.chRz = pump * 0.06;
    out.hdRx = 0.18 * env;
    out.hdRz = -pump * 0.08;

    out.rShZ = -0.04 + 0.20 * env;
    out.lShZ = 0.04 - 0.20 * env;

    out.rArmX = lerp(0, 2.52 + pump * 0.22, env);
    out.rArmY = -0.26 * env;
    out.rArmZ = lerp(-1.24, -0.18 + hop * 0.18, env);
    out.rElY = lerp(0.38, 0.44 - hop * 0.24, env);

    out.lArmX = lerp(-0.06, 2.52 - pump * 0.22, env);
    out.lArmY = 0.26 * env;
    out.lArmZ = lerp(1.08, 0.18 - hop * 0.18, env);
    out.lElY = lerp(-0.22, -0.44 + hop * 0.24, env);

    out.rLegX = 0.24 * hop;
    out.lLegX = 0.18 * hop;
    out.rLegZ = 0.14 * env;
    out.lLegZ = -0.14 * env;
    out.rKnee = -0.14 * env - 0.62 * hop;
    out.lKnee = -0.14 * env - 0.52 * hop;
    out.rFoot = -0.35 * hop;
    out.lFoot = -0.35 * hop;

    out._fistL = 1.0;
    out._fistR = 1.0;
    out._expr.joy = 0.96 * env;
    out._camLookH = 1.24;
    out._duration = dur;
    return true;
  }

  if (mode === 'meditate') {
    resetPoseOut(out);
    // Serene grounded lotus meditation with upright spine, mudra hands & closed eyes
    const mBr = Math.sin(safeT * 1.45);
    out.hipY = -0.73 + mBr * 0.012;
    out.hipRx = 0.02;
    out.spRx = 0.04 + mBr * 0.012;
    out.chRx = 0.05 + mBr * 0.016;
    out.hdRx = -0.06 + mBr * 0.015;

    // True horizontal cross-legged lotus pose (external thigh rotation keeps shins & feet cleanly ON TOP of grass!)
    out.rLegX = 1.66;
    out.rLegY = -1.35;
    out.rLegZ = 0.12;
    out.rKnee = -1.96;
    out.rFoot = -0.12;

    out.lLegX = 1.66;
    out.lLegY = 1.35;
    out.lLegZ = -0.12;
    out.lKnee = -1.96;
    out.lFoot = -0.12;

    // Palms-up serene mudra resting gently on knees
    out.rArmX = 0.26;
    out.rArmY = 0.16;
    out.rArmZ = -1.12;
    out.rElX = 0.10;
    out.rElY = 0.92;
    out.rHandY = 0.18;
    out.rHandZ = 0.14;

    out.lArmX = 0.26;
    out.lArmY = -0.16;
    out.lArmZ = 1.12;
    out.lElX = -0.10;
    out.lElY = -0.92;
    out.lHandY = -0.18;
    out.lHandZ = -0.14;

    out._fistL = 0.22;
    out._fistR = 0.22;
    out._expr.blink = 0.92;
    out._expr.joy = 0.18;
    out._camLookH = 0.70;
    out._duration = null;
    return true;
  }

  return false;
}

/**
 * Pure zero-GC 4-hit unarmed martial arts punch combo pose solver.
 *
 * Hit 0: Snappy Left Jab      (left shoulder drives forward: chRy -> -0.48, straight left fist, right jaw guard)
 * Hit 1: Explosive Right Cross (right shoulder whips forward: chRy -> +0.68, straight right fist, left jaw guard)
 * Hit 2: Crouched Left Uppercut (knee dip -0.16 -> upward torso drive, curved left uppercut, right jaw guard)
 * Hit 3: Lunging Right Haymaker Finisher (deep forward lunge + wide sweeping right haymaker cross!)
 *
 * @param {number} comboIdx - 0..3
 * @param {number} progress - 0..1 normalized combo progress
 * @param {object} out      - Pre-allocated AP pose object (mutated in-place, zero GC)
 * @returns {boolean}
 */
export function sampleUnarmedPunchPose(comboIdx, progress, out) {
  if (!out) return false;
  resetPoseOut(out);

  const idx = (((comboIdx | 0) % 4) + 4) % 4;
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);

  // Fast anticipation coil (0..0.16), explosive whip extension (0.16..0.34), punch snap hold, clean guard return
  const wind = smoothstep(0.0, 0.15, p) * (1 - smoothstep(0.16, 0.28, p));
  const strike = smoothstep(0.14, 0.30, p) * (1 - smoothstep(0.58, 1.0, p));

  if (idx === 0) {
    // 0: Snappy Left Jab (left shoulder shoots forward -> negative chRy/hipRy in VRM0 convention!)
    out.hipY = -0.06 - strike * 0.04;
    out.hipRx = -0.08 - strike * 0.06;
    out.spRx = -0.08;
    out.chRx = -0.10 - strike * 0.08;
    out.hipRy = lerp(0.14 * wind, -0.26, strike);
    out.chRy = lerp(0.22 * wind, -0.48, strike);
    out.hdRy = -out.chRy * 0.82;
    out.hdRx = 0.08;

    // Left punching arm rockets straight forward
    out.lShZ = 0.04 - 0.12 * strike;
    out.lArmX = lerp(0.88, 1.56, strike);
    out.lArmY = lerp(-0.34, -0.16, strike);
    out.lArmZ = lerp(0.68, 0.14, strike);
    out.lElX = -0.34 * strike;
    out.lElY = lerp(-1.58, -0.06, strike);

    // Right arm locked tight in boxer jaw guard
    out.rArmX = 0.96 - strike * 0.06;
    out.rArmY = 0.46;
    out.rArmZ = -0.66;
    out.rElY = 1.72;

    // Orthodox athletic boxing stance
    out.lLegX = 0.28 + strike * 0.14;
    out.rLegX = -0.22 - strike * 0.08;
    out.lLegZ = -0.10;
    out.rLegZ = 0.10;
    out.lKnee = -0.34 - strike * 0.10;
    out.rKnee = -0.28;
  } else if (idx === 1) {
    // 1: Explosive Right Cross (right shoulder whips forward -> positive chRy/hipRy in VRM0 convention!)
    out.hipY = -0.08 - strike * 0.06;
    out.hipRx = -0.10 - strike * 0.10;
    out.spRx = -0.10;
    out.chRx = -0.12 - strike * 0.10;
    out.hipRy = lerp(-0.20 * wind, 0.34, strike);
    out.chRy = lerp(-0.36 * wind, 0.68, strike);
    out.hdRy = -out.chRy * 0.82;
    out.hdRx = 0.10;

    // Right punching arm rockets straight forward with hip whip
    out.rShZ = -0.04 + 0.14 * strike;
    out.rArmX = lerp(0.64 - wind * 0.28, 1.60, strike);
    out.rArmY = lerp(-0.24 * wind, 0.26, strike);
    out.rArmZ = lerp(-0.74, -0.14, strike);
    out.rElX = 0.38 * strike;
    out.rElY = lerp(1.62, 0.06, strike);

    // Left arm tight jaw guard
    out.lArmX = 0.94;
    out.lArmY = -0.44;
    out.lArmZ = 0.68;
    out.lElY = -1.72;

    // Power pivot on back foot
    out.lLegX = 0.34 + strike * 0.12;
    out.rLegX = -0.28 - strike * 0.12;
    out.lLegZ = -0.12;
    out.rLegZ = 0.12;
    out.lKnee = -0.42 - strike * 0.08;
    out.rKnee = -0.32;
    out.rFoot = -0.24 * strike;
  } else if (idx === 2) {
    // 2: Crouched Left Uppercut (deep knee dip -> explosive upward drive + curved left uppercut!)
    const crouchDip = smoothstep(0.0, 0.18, p) * (1 - smoothstep(0.18, 0.34, p));
    const riseDrive = smoothstep(0.18, 0.36, p) * (1 - smoothstep(0.62, 1.0, p));

    out.hipY = -0.16 * crouchDip + 0.05 * riseDrive - 0.05 * (1 - crouchDip) * (1 - riseDrive);
    out.hipRx = lerp(-0.18 * crouchDip, 0.06, riseDrive);
    out.spRx = lerp(-0.18 * crouchDip, 0.12, riseDrive);
    out.chRx = lerp(-0.24 * crouchDip, 0.18, riseDrive);
    out.hipRy = lerp(0.22 * crouchDip, -0.28, riseDrive);
    out.chRy = lerp(0.30 * crouchDip, -0.56, riseDrive);
    out.hdRy = -out.chRy * 0.78;
    out.hdRx = lerp(0.18 * crouchDip, -0.08, riseDrive);

    // Curved left uppercut blasting up from low hip
    out.lShZ = 0.04 - 0.16 * riseDrive;
    out.lArmX = lerp(-0.16, 1.82, riseDrive);
    out.lArmY = lerp(0.10, -0.36, riseDrive);
    out.lArmZ = lerp(0.86, 0.24, riseDrive);
    out.lElX = 0.42 * riseDrive;
    out.lElY = lerp(-1.34, -1.04, riseDrive);

    // Right arm tight jaw guard
    out.rArmX = 0.96;
    out.rArmY = 0.48;
    out.rArmZ = -0.64;
    out.rElY = 1.76;

    // Deep coil knees driving upward
    out.lLegX = lerp(0.42, 0.22, riseDrive);
    out.rLegX = lerp(-0.28, -0.18, riseDrive);
    out.lLegZ = -0.12;
    out.rLegZ = 0.12;
    out.lKnee = lerp(-0.68, -0.20, riseDrive);
    out.rKnee = lerp(-0.62, -0.18, riseDrive);
  } else {
    // 3: Lunging Right Haymaker Finisher (deep forward lunge + massive sweeping right haymaker cross!)
    const hayWind = smoothstep(0.0, 0.20, p) * (1 - smoothstep(0.20, 0.34, p));
    const haySnap = smoothstep(0.20, 0.38, p) * (1 - smoothstep(0.64, 1.0, p));

    out.hipY = -0.08 - hayWind * 0.08 - haySnap * 0.14;
    out.hipRx = -0.14 - haySnap * 0.16;
    out.spRx = -0.12 - haySnap * 0.12;
    out.chRx = -0.14 - haySnap * 0.14;
    out.hipRy = lerp(-0.34 * hayWind, 0.44, haySnap);
    out.chRy = lerp(-0.60 * hayWind, 0.88, haySnap);
    out.chRz = haySnap * 0.10;
    out.hdRy = -out.chRy * 0.74;
    out.hdRx = 0.14;

    // Wide winding right arm -> explosive sweeping haymaker hook across centerline
    out.rShZ = -0.04 + 0.16 * haySnap;
    out.rArmX = lerp(0.76, 1.54, haySnap);
    out.rArmY = lerp(-0.92 * hayWind, 0.94, haySnap);
    out.rArmZ = lerp(-0.22, -0.36, haySnap);
    out.rElX = 0.45 * haySnap;
    out.rElY = lerp(0.68, 0.26, haySnap);

    // Left arm whips back as kinetic counterbalance
    out.lArmX = lerp(0.92, -0.58, haySnap);
    out.lArmY = 0.24 * haySnap;
    out.lArmZ = lerp(0.64, 0.96, haySnap);
    out.lElY = lerp(-1.54, -0.74, haySnap);

    // Deep forward combat lunge
    out.rLegX = 0.14 + 0.44 * haySnap;
    out.lLegX = -0.14 - 0.44 * haySnap;
    out.rLegZ = 0.14;
    out.lLegZ = -0.14;
    out.rKnee = -0.22 - 0.74 * haySnap;
    out.lKnee = -0.20 - 0.36 * haySnap;
    out.lFoot = -0.30 * haySnap;
  }

  out._fistL = 1.0;
  out._fistR = 1.0;
  out._expr.blink = 0;
  out._expr.joy = 0;
  out._expr.angry = idx === 3 ? 0.92 : 0.72;
  out._camLookH = 1.22;
  out._duration = null;
  return true;
}

/* ============================================================================
 * CANVAS TEXTURE HELPERS (Headless-Safe — returns null when DOM is absent)
 * ============================================================================ */
function makeZzzTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;

  g.clearRect(0, 0, 128, 128);
  const rad = g.createRadialGradient(64, 64, 6, 64, 64, 58);
  rad.addColorStop(0, 'rgba(164, 232, 255, 0.36)');
  rad.addColorStop(0.55, 'rgba(120, 206, 255, 0.12)');
  rad.addColorStop(1, 'rgba(120, 206, 255, 0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 128, 128);

  g.save();
  g.translate(64, 68);
  g.rotate(-0.14);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 900 72px Georgia, "Times New Roman", serif';
  g.shadowColor = 'rgba(116, 224, 255, 0.95)';
  g.shadowBlur = 16;
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(20, 42, 82, 0.78)';
  g.strokeText('Z', 0, 0);
  const txtGrad = g.createLinearGradient(0, -34, 0, 34);
  txtGrad.addColorStop(0, '#ffffff');
  txtGrad.addColorStop(0.55, '#c8f2ff');
  txtGrad.addColorStop(1, '#7ed8ff');
  g.fillStyle = txtGrad;
  g.fillText('Z', 0, 0);
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeSparkleTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;

  g.clearRect(0, 0, 64, 64);
  const rad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  rad.addColorStop(0, 'rgba(235, 255, 255, 1)');
  rad.addColorStop(0.32, 'rgba(102, 244, 255, 0.85)');
  rad.addColorStop(0.7, 'rgba(56, 210, 255, 0.22)');
  rad.addColorStop(1, 'rgba(56, 210, 255, 0)');
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);

  // Subtle 4-point star glint
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath();
  g.moveTo(32, 6); g.lineTo(35, 29); g.lineTo(58, 32); g.lineTo(35, 35);
  g.lineTo(32, 58); g.lineTo(29, 35); g.lineTo(6, 32); g.lineTo(29, 29);
  g.closePath();
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * INJECTED COMPACT HUD STYLES (Matches #swordToggleBtn glass aesthetic!)
 * ============================================================================ */
const ACTION_UI_CSS = `
#actionToggleBtn{
  position:absolute;right:146px;bottom:122px;height:26px;
  display:flex;align-items:center;gap:6px;padding:4px 10px;
  border-radius:999px;border:1.3px solid rgba(118,240,255,.55);
  background:linear-gradient(135deg,rgba(16,24,44,.84),rgba(18,32,56,.78));
  backdrop-filter:blur(8px);color:#dff8ff;font-family:inherit;
  font-size:10px;font-weight:700;letter-spacing:.08em;line-height:1;
  text-shadow:0 1px 2px rgba(6,10,22,.92);
  box-shadow:0 3px 11px rgba(6,10,24,.44),0 0 10px rgba(118,240,255,.16),inset 0 0 0 1px rgba(118,240,255,.16);
  pointer-events:auto;cursor:pointer;user-select:none;white-space:nowrap;
  transition:transform .16s ease,border-color .2s ease,background .2s ease,box-shadow .22s ease,color .2s ease,opacity .18s ease;
  z-index:12;
}
#actionToggleBtn:hover{
  transform:translateY(-1px) scale(1.025);
  border-color:rgba(162,248,255,.92);
  box-shadow:0 5px 14px rgba(6,10,24,.52),0 0 16px rgba(118,240,255,.36),inset 0 0 0 1px rgba(255,255,255,.24);
}
#actionToggleBtn:active{transform:translateY(0) scale(.97)}
#actionToggleBtn kbd{
  display:inline-flex;align-items:center;justify-content:center;
  min-width:17px;height:16px;padding:0 4px;border-radius:4px;
  border:1px solid rgba(136,238,255,.68);background:rgba(12,18,34,.92);
  color:#9af6ff;font-size:9px;font-weight:800;letter-spacing:0;text-shadow:none;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.16);
}
#actionToggleBtn.active,#actionToggleBtn.open{
  border-color:rgba(244,214,136,.88);
  background:linear-gradient(135deg,rgba(46,36,20,.88),rgba(24,26,44,.84));
  color:#fff5d6;
  box-shadow:0 3px 14px rgba(6,10,24,.50),0 0 14px rgba(244,206,112,.34),inset 0 0 0 1px rgba(255,236,176,.22);
}
#actionToggleBtn.active kbd,#actionToggleBtn.open kbd{
  border-color:#e8d4a2;background:linear-gradient(180deg,#f7ebd0,#dcc084);color:#151a2a;
}

#actionDrawer{
  position:absolute;right:16px;bottom:154px;width:288px;
  max-height:368px;overflow-y:auto;
  padding:5px 8px 6px;border-radius:12px;
  border:1.2px solid rgba(232,212,162,.42);
  background:linear-gradient(155deg,rgba(14,22,42,.90),rgba(10,16,32,.86));
  backdrop-filter:blur(12px);color:#eef4ff;font-family:inherit;
  box-shadow:0 10px 28px rgba(4,8,20,.58),0 0 18px rgba(118,240,255,.12),inset 0 1px 0 rgba(255,255,255,.12);
  pointer-events:auto;user-select:none;z-index:14;
  opacity:0;transform:translateY(8px) scale(.97);visibility:hidden;
  transition:opacity .16s ease,transform .18s ease,visibility .18s ease;
}
#actionDrawer.open{opacity:1;transform:translateY(0) scale(1);visibility:visible}
#actionDrawer .ka-head{
  display:flex;align-items:center;justify-content:space-between;
  margin-bottom:3px;padding-bottom:3px;
  border-bottom:1px solid rgba(232,212,162,.22);
}
#actionDrawer .ka-title{
  font-size:10px;font-weight:800;letter-spacing:.16em;color:#f3deb0;
  text-shadow:0 1px 2px rgba(4,8,20,.85);
}
#actionDrawer .ka-close{
  width:18px;height:18px;border-radius:5px;border:1px solid rgba(232,212,162,.32);
  background:rgba(255,255,255,.06);color:#d7e6ff;font-size:11px;line-height:1;
  display:inline-flex;align-items:center;justify-content:center;cursor:pointer;
  transition:background .14s ease,border-color .14s ease;
}
#actionDrawer .ka-close:hover{background:rgba(244,214,136,.22);border-color:rgba(244,214,136,.75);color:#fff}
#actionDrawer .ka-sec{
  font-size:8.5px;font-weight:700;letter-spacing:.14em;line-height:1.2;color:rgba(166,226,255,.86);
  margin:3px 0 2px;
}
#actionDrawer .ka-sec:first-of-type{margin-top:1px}
#actionDrawer .ka-grid{
  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;
}
#actionDrawer .ka-btn{
  position:relative;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:3px;
  min-height:21px;height:21px;padding:1px 4px;border-radius:6px;
  border:1px solid rgba(140,210,255,.26);
  background:linear-gradient(180deg,rgba(24,36,64,.82),rgba(16,24,46,.82));
  color:#e4f2ff;font-family:inherit;font-size:9.5px;font-weight:600;line-height:1.1;
  cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  transition:transform .12s ease,border-color .16s ease,background .16s ease,box-shadow .16s ease,color .16s ease;
}
#actionDrawer .ka-btn.ka-skill{
  border-color:color-mix(in srgb,var(--ka-accent,#76f0ff) 48%,rgba(140,210,255,.24));
  background:linear-gradient(180deg,rgba(28,38,70,.86),rgba(16,22,44,.88));
}
#actionDrawer .ka-btn.ka-skill:hover{
  border-color:var(--ka-accent,#76f0ff);
  box-shadow:0 3px 10px rgba(4,10,24,.46),0 0 10px color-mix(in srgb,var(--ka-accent,#76f0ff) 38%,transparent);
}
#actionDrawer .ka-btn:hover{
  transform:translateY(-1px);
  border-color:rgba(162,240,255,.78);
  background:linear-gradient(180deg,rgba(32,50,86,.90),rgba(20,32,58,.90));
  box-shadow:0 3px 10px rgba(4,10,24,.42);
}
#actionDrawer .ka-btn:active{transform:translateY(0) scale(.97)}
#actionDrawer .ka-btn.active{
  border-color:rgba(246,214,132,.95);
  background:linear-gradient(180deg,rgba(78,58,24,.90),rgba(44,34,18,.88));
  color:#fff6dc;
  box-shadow:0 0 12px rgba(244,206,112,.34),inset 0 0 0 1px rgba(255,238,184,.25);
}
#actionDrawer .ka-btn .ka-ico{font-size:11px;line-height:1;flex-shrink:0}
#actionDrawer .ka-btn .ka-lbl{overflow:hidden;text-overflow:ellipsis}
#actionDrawer .ka-btn .ka-key{
  font-size:7.8px;font-weight:800;padding:0.5px 3px;border-radius:3px;
  background:rgba(8,14,28,.82);border:1px solid rgba(152,226,255,.35);
  color:#9ceeff;margin-left:1px;flex-shrink:0;
}
#actionDrawer .ka-btn.active .ka-key{
  background:rgba(244,214,136,.90);border-color:#fff0c0;color:#181c2c;
}
body.aw-cinema-mode #actionToggleBtn,
body.aw-cinema-mode #actionDrawer,
body.aw-skill-cinema #actionToggleBtn,
body.aw-skill-cinema #actionDrawer,
body.at-title #actionToggleBtn,
body.at-title #actionDrawer{
  opacity:0!important;pointer-events:none!important;visibility:hidden!important;
}
`;

/**
 * Create Kaito's compact Action & Posture UI + lightweight pooled 3D FX (Sleep Zzz,
 * Meditate cyan Aether aura, and Unarmed Punch Wind-Shockwave Ring + Air-Burst).
 *
 * @param {object} ctx
 * @returns {{
 *   isOpen: () => boolean,
 *   togglePanel: (force?: boolean) => boolean,
 *   openPanel: () => void,
 *   closePanel: () => void,
 *   triggerAction: (id: string) => boolean,
 *   emitPunchFX: (pos: object, face: number, comboIdx?: number, isCrit?: boolean) => void,
 *   update: (dt: number, t: number, playerState?: object) => void,
 *   dispose: () => void,
 *   btnEl: HTMLElement | null,
 *   drawerEl: HTMLElement | null
 * }}
 */
export function createKaitoActionUI(ctx = {}) {
  const {
    THREE,
    scene,
    P,
    G,
    loco,
    burst,
    toast,
    triggerSlashAction,
    triggerPunchAction,
    triggerJumpAction,
    onAction
  } = ctx;

  let disposed = false;
  let panelOpen = false;
  let uiSyncAccum = 0;

  /* --------------------------------------------------------------------------
   * 1. LIGHTWEIGHT POOLED 3D FX (Sleep Zzz, Meditate Aura, Punch Shockwaves)
   * -------------------------------------------------------------------------- */
  const fxGroup = THREE && scene ? new THREE.Group() : null;
  if (fxGroup) {
    fxGroup.name = 'kaitoActionFX';
    scene.add(fxGroup);
  }

  const disposablesGeo = [];
  const disposablesMat = [];
  const disposablesTex = [];

  // 1A. Floating Glowing "Zzz" Sprites for Sleep Posture (4 pooled sprites)
  const sleepSprites = [];
  const sleepPhases = [0.0, 0.25, 0.50, 0.75];
  let zzzTex = null;
  if (fxGroup && THREE) {
    zzzTex = makeZzzTexture(THREE);
    if (zzzTex) disposablesTex.push(zzzTex);
    for (let i = 0; i < 4; i++) {
      const matOpts = {
        color: 0xd6f4ff,
        transparent: true,
        opacity: 0,
        depthWrite: false
      };
      if (zzzTex) matOpts.map = zzzTex;
      const mat = new THREE.SpriteMaterial(matOpts);
      disposablesMat.push(mat);
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.scale.set(0.24, 0.24, 1);
      fxGroup.add(sp);
      sleepSprites.push(sp);
    }
  }

  // 1B. Rising Cyan Aether Aura Sparkles + Ground Ring for Meditate Emote (12 pooled sparkles)
  const medSprites = [];
  let medRing = null;
  let medRingMat = null;
  let sparkleTex = null;
  if (fxGroup && THREE) {
    sparkleTex = makeSparkleTexture(THREE);
    if (sparkleTex) disposablesTex.push(sparkleTex);

    const ringGeo = new THREE.RingGeometry(0.56, 0.72, 32);
    ringGeo.rotateX(-PI * 0.5);
    disposablesGeo.push(ringGeo);
    medRingMat = new THREE.MeshBasicMaterial({
      color: 0x62f2ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    disposablesMat.push(medRingMat);
    medRing = new THREE.Mesh(ringGeo, medRingMat);
    medRing.visible = false;
    fxGroup.add(medRing);

    for (let i = 0; i < 12; i++) {
      const matOpts = {
        color: i % 2 === 0 ? 0x76f7ff : 0xbefeff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      };
      if (sparkleTex) matOpts.map = sparkleTex;
      const mat = new THREE.SpriteMaterial(matOpts);
      disposablesMat.push(mat);
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.scale.set(0.16, 0.16, 1);
      fxGroup.add(sp);
      medSprites.push(sp);
    }
  }

  // 1C. Unarmed Punch Wind-Shockwave Ring + Air-Burst Pool (6 reusable slots, zero runtime GC!)
  const punchPool = [];
  let punchCursor = 0;
  if (fxGroup && THREE) {
    const shockGeo = new THREE.RingGeometry(0.18, 0.34, 24);
    const burstGeo = new THREE.CircleGeometry(0.22, 18);
    disposablesGeo.push(shockGeo, burstGeo);

    for (let i = 0; i < 6; i++) {
      const slotGroup = new THREE.Group();
      slotGroup.visible = false;

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xdcf8ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      disposablesMat.push(ringMat, coreMat);

      const ringMesh = new THREE.Mesh(shockGeo, ringMat);
      const coreMesh = new THREE.Mesh(burstGeo, coreMat);
      coreMesh.position.z = 0.04;
      slotGroup.add(ringMesh, coreMesh);
      fxGroup.add(slotGroup);

      punchPool.push({
        group: slotGroup,
        ringMesh,
        coreMesh,
        ringMat,
        coreMat,
        age: 0,
        dur: 0.26,
        active: false,
        maxScale: 1.85,
        dx: 0,
        dy: 0,
        dz: 0
      });
    }
  }

  let sleepAlpha = 0;
  let medAlpha = 0;
  let sleepClock = 0;
  let medClock = 0;

  function emitPunchFX(pos, face = 0, comboIdx = 0, isCrit = false) {
    if (disposed || !pos) return;
    const fx = Number.isFinite(face) ? face : 0;
    const sinF = Math.sin(fx);
    const cosF = Math.cos(fx);
    const idx = (((comboIdx | 0) % 4) + 4) % 4;

    const px = Number.isFinite(pos.x) ? pos.x : 0;
    const py = Number.isFinite(pos.y) ? pos.y : 0;
    const pz = Number.isFinite(pos.z) ? pos.z : 0;

    // Punch impact point slightly ahead of Kaito's lead fist
    const fwdDist = idx === 3 ? 1.08 : (idx === 1 ? 0.96 : 0.86);
    const hitY = idx === 2 ? 1.32 : (idx === 3 ? 1.18 : 1.12);
    const sideOff = idx === 0 || idx === 2 ? 0.16 : -0.16;
    const sx = px + sinF * fwdDist + cosF * sideOff;
    const sy = py + hitY;
    const sz = pz + cosF * fwdDist - sinF * sideOff;

    if (punchPool.length > 0) {
      const slot = punchPool[punchCursor];
      punchCursor = (punchCursor + 1) % punchPool.length;
      slot.active = true;
      slot.age = 0;
      slot.dur = idx === 3 ? 0.30 : (isCrit ? 0.28 : 0.22);
      slot.maxScale = idx === 3 ? 2.35 : (isCrit ? 2.15 : 1.85);
      slot.dx = sinF * (idx === 3 ? 2.4 : 1.7);
      slot.dy = idx === 2 ? 1.4 : 0.10;
      slot.dz = cosF * (idx === 3 ? 2.4 : 1.7);

      slot.group.position.set(sx, sy, sz);
      slot.group.rotation.set(idx === 2 ? -0.45 : 0, fx, idx === 3 ? 0.25 : 0);
      slot.group.scale.setScalar(0.36);
      slot.group.visible = true;

      const isFinisher = idx === 3 || isCrit;
      slot.ringMat.color.setHex(isFinisher ? 0xffe08a : 0xd2f7ff);
      slot.coreMat.color.setHex(isFinisher ? 0xfff7d6 : 0xffffff);
      slot.ringMat.opacity = 0.90;
      slot.coreMat.opacity = 0.62;
    }

    if (typeof burst === 'function') {
      try {
        const col = (idx === 3 || isCrit) ? 0xffd978 : 0xbef5ff;
        burst(sx, sy, sz, idx === 3 ? 14 : 8, col, idx === 3 ? 5.2 : 3.6, 0.75);
      } catch (_) {
        // Ignore optional burst signature differences in headless tests
      }
    }
  }

  /* --------------------------------------------------------------------------
   * 2. ACTION DISPATCH & UI STATE SYNC
   * -------------------------------------------------------------------------- */
  function showToast(msg) {
    if (typeof toast === 'function' && msg) toast(msg);
  }

  function getCurPosture() {
    if (loco && typeof loco.getPosture === 'function') return loco.getPosture() || 'stand';
    return (P && P.posture) || 'stand';
  }

  function getCurEmote() {
    if (loco && typeof loco.getEmote === 'function') return loco.getEmote() || null;
    return (P && P.emote) || null;
  }

  function getWalkMode() {
    if (loco && typeof loco.isWalkMode === 'function') return !!loco.isWalkMode();
    return !!(P && P.walkMode);
  }

  function triggerAction(id) {
    if (disposed || !id) return false;
    if (P && P.dead) return false;

    if (id === 'walk_toggle') {
      let next = false;
      if (loco && typeof loco.toggleWalkMode === 'function') {
        next = !!loco.toggleWalkMode();
      } else if (P) {
        P.walkMode = !P.walkMode;
        next = P.walkMode;
      }
      showToast(next ? '🚶 WALK MODE' : '🏃 RUN MODE');
      syncUI();
      return true;
    }

    if (id === 'stand' || id === 'sit' || id === 'crawl' || id === 'lie' || id === 'sleep') {
      const cur = getCurPosture();
      const target = (id !== 'stand' && cur === id) ? 'stand' : id;
      let ok = true;
      if (loco && typeof loco.setPosture === 'function') {
        ok = loco.setPosture(target) !== false;
      } else if (P) {
        if (target !== 'stand' && (P.flying || P.swimming)) {
          ok = false;
        } else {
          P.posture = target;
          P.emote = null;
        }
      }
      if (!ok) {
        showToast('Postures can only be performed on solid ground!');
      } else if (target === 'crawl') {
        showToast('🦎 CRAWLING · WASD to crawl · Space to stand up');
      } else if (target === 'sleep') {
        showToast('😴 KAITO IS SLEEPING... (WASD to wake up)');
      }
      syncUI();
      return ok;
    }

    if (id === 'dance' || id === 'wave' || id === 'bow' || id === 'cheer' || id === 'meditate') {
      const cur = getCurEmote();
      const target = cur === id ? null : id;
      let ok = true;
      if (loco && typeof loco.setEmote === 'function') {
        ok = loco.setEmote(target) !== false;
      } else if (P) {
        if (target && (P.flying || P.swimming)) {
          ok = false;
        } else {
          P.posture = 'stand';
          P.emote = target;
          P.emoteT = 0;
        }
      }
      if (!ok) {
        showToast('Land on the ground before using an emote!');
      }
      syncUI();
      return ok;
    }

    if (id === 'slash') {
      if (typeof triggerSlashAction === 'function') {
        triggerSlashAction();
        syncUI();
        return true;
      }
      return false;
    }

    if (id === 'punch') {
      if (typeof triggerPunchAction === 'function') {
        triggerPunchAction();
        syncUI();
        return true;
      }
      return false;
    }

    if (id === 'jump') {
      if (typeof triggerJumpAction === 'function') {
        triggerJumpAction();
        syncUI();
        return true;
      }
      if (loco && typeof loco.triggerJump === 'function') {
        loco.triggerJump();
        syncUI();
        return true;
      }
      return false;
    }

    if (typeof onAction === 'function') {
      const ok = onAction(id) !== false;
      syncUI();
      return ok;
    }

    return false;
  }

  /* --------------------------------------------------------------------------
   * 3. COMPACT TRANSLUCENT GLASS HUD BUTTON & DRAWER (Headless-Safe!)
   * -------------------------------------------------------------------------- */
  let styleEl = null;
  let btnEl = null;
  let drawerEl = null;
  const actionButtons = new Map();
  const cleanups = [];

  function stopEvt(e) {
    e.stopPropagation();
  }

  function syncUI() {
    if (!btnEl || !drawerEl) return;
    const posture = getCurPosture();
    const emote = getCurEmote();
    const walkOn = getWalkMode();

    const hasActiveState = posture !== 'stand' || !!emote || walkOn;
    btnEl.classList.toggle('open', panelOpen);
    btnEl.classList.toggle('active', hasActiveState);
    btnEl.setAttribute('aria-expanded', panelOpen ? 'true' : 'false');
    drawerEl.classList.toggle('open', panelOpen);
    drawerEl.setAttribute('aria-hidden', panelOpen ? 'false' : 'true');

    const walkBtn = actionButtons.get('walk_toggle');
    if (walkBtn) {
      walkBtn.classList.toggle('active', walkOn);
      const icoEl = walkBtn.querySelector('.ka-ico');
      const lblEl = walkBtn.querySelector('.ka-lbl');
      if (icoEl) icoEl.textContent = walkOn ? '🚶' : '🏃';
      if (lblEl) lblEl.textContent = walkOn ? 'Walk' : 'Run';
    }

    for (let i = 0; i < KAITO_MENU_ACTIONS.length; i++) {
      const act = KAITO_MENU_ACTIONS[i];
      if (act.id === 'walk_toggle') continue;
      const el = actionButtons.get(act.id);
      if (!el) continue;
      if (act.kind === 'posture') {
        el.classList.toggle('active', posture === act.value && (act.value !== 'stand' || !emote));
      } else if (act.kind === 'emote') {
        el.classList.toggle('active', emote === act.value);
      } else if (act.kind === 'skill') {
        el.classList.toggle('active', !!(P && P.exSkill === act.id && P.exSkillT > 0));
      } else if (act.kind === 'prop') {
        el.classList.toggle('active', !!(P && P.holdPose && P.holdPose.active && P.holdPose.propId === act.value));
      } else if (act.kind === 'gesture') {
        el.classList.toggle('active', !!(P && P.handSignR === act.value && !(P.holdPose && P.holdPose.active)));
      } else {
        el.classList.remove('active');
      }
    }
  }

  function openPanel() {
    if (disposed) return;
    panelOpen = true;
    syncUI();
  }

  function closePanel() {
    if (disposed) return;
    panelOpen = false;
    syncUI();
  }

  function togglePanel(force) {
    if (disposed) return false;
    panelOpen = typeof force === 'boolean' ? force : !panelOpen;
    syncUI();
    return panelOpen;
  }

  function isOpen() {
    return panelOpen;
  }

  if (typeof document !== 'undefined' && document.body) {
    styleEl = document.getElementById('kaitoActionStyles');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'kaitoActionStyles';
      styleEl.textContent = ACTION_UI_CSS;
      (document.head || document.body).appendChild(styleEl);
    }

    const mountHost = document.getElementById('hud') || document.body;

    // Compact glass pill button sitting cleanly to the LEFT of #swordToggleBtn
    btnEl = document.createElement('button');
    btnEl.type = 'button';
    btnEl.id = 'actionToggleBtn';
    btnEl.title = 'Kaito Actions & Postures Menu (B)';
    btnEl.setAttribute('aria-label', 'Open actions and postures menu');
    btnEl.setAttribute('aria-expanded', 'false');
    btnEl.innerHTML = '<span>🎭</span><span>ACTIONS</span><kbd>B</kbd>';

    const onBtnClick = (e) => {
      e.stopPropagation();
      togglePanel();
      btnEl.blur();
    };
    btnEl.addEventListener('mousedown', stopEvt);
    btnEl.addEventListener('mouseup', stopEvt);
    btnEl.addEventListener('click', onBtnClick);
    cleanups.push(() => {
      btnEl.removeEventListener('mousedown', stopEvt);
      btnEl.removeEventListener('mouseup', stopEvt);
      btnEl.removeEventListener('click', onBtnClick);
    });
    mountHost.appendChild(btnEl);

    // Compact translucent bottom-right drawer keeping center viewport 100% open
    drawerEl = document.createElement('div');
    drawerEl.id = 'actionDrawer';
    drawerEl.setAttribute('role', 'region');
    drawerEl.setAttribute('aria-label', 'Kaito Actions');
    drawerEl.setAttribute('aria-hidden', 'true');
    drawerEl.addEventListener('mousedown', stopEvt);
    drawerEl.addEventListener('mouseup', stopEvt);
    drawerEl.addEventListener('wheel', stopEvt, { passive: true });
    cleanups.push(() => {
      drawerEl.removeEventListener('mousedown', stopEvt);
      drawerEl.removeEventListener('mouseup', stopEvt);
      drawerEl.removeEventListener('wheel', stopEvt);
    });

    const head = document.createElement('div');
    head.className = 'ka-head';
    const title = document.createElement('span');
    title.className = 'ka-title';
    title.textContent = '🎭 KAITO ACTIONS';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ka-close';
    closeBtn.title = 'Close (B / Esc)';
    closeBtn.textContent = '×';
    const onCloseClick = (e) => {
      e.stopPropagation();
      closePanel();
      closeBtn.blur();
    };
    closeBtn.addEventListener('click', onCloseClick);
    cleanups.push(() => closeBtn.removeEventListener('click', onCloseClick));
    head.appendChild(title);
    head.appendChild(closeBtn);
    drawerEl.appendChild(head);

    const sections = [
      { id: 'posture', title: 'POSTURES & MOVEMENT' },
      { id: 'action',  title: 'ACTIONS & EMOTES' },
      { id: 'skill',   title: 'SIGNATURE SKILLS (5-9)' },
      { id: 'grip',    title: '✋ Grip & Props' }
    ];

    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const sec = sections[sIdx];
      const secTitle = document.createElement('div');
      secTitle.className = 'ka-sec';
      secTitle.textContent = sec.title;
      drawerEl.appendChild(secTitle);

      const grid = document.createElement('div');
      grid.className = 'ka-grid';

      for (let i = 0; i < KAITO_MENU_ACTIONS.length; i++) {
        const act = KAITO_MENU_ACTIONS[i];
        if (act.section !== sec.id) continue;

        const b = document.createElement('button');
        b.type = 'button';
        b.className = act.kind === 'skill' ? 'ka-btn ka-skill' : 'ka-btn';
        if (act.accent) b.style.setProperty('--ka-accent', act.accent);
        b.dataset.actionId = act.id;
        b.title = act.fullTitle || (act.key ? `${act.label} (${act.key})` : act.label);

        const icoSpan = document.createElement('span');
        icoSpan.className = 'ka-ico';
        icoSpan.textContent = act.icon;
        const lblSpan = document.createElement('span');
        lblSpan.className = 'ka-lbl';
        lblSpan.textContent = act.label;
        b.appendChild(icoSpan);
        b.appendChild(lblSpan);

        if (act.key) {
          const kSpan = document.createElement('span');
          kSpan.className = 'ka-key';
          kSpan.textContent = act.key;
          b.appendChild(kSpan);
        }

        const onActClick = (e) => {
          e.stopPropagation();
          triggerAction(act.id);
          b.blur();
        };
        b.addEventListener('click', onActClick);
        cleanups.push(() => b.removeEventListener('click', onActClick));

        grid.appendChild(b);
        actionButtons.set(act.id, b);
      }

      drawerEl.appendChild(grid);
    }

    mountHost.appendChild(drawerEl);
    syncUI();
  }

  /* --------------------------------------------------------------------------
   * 4. PER-FRAME ZERO-GC UPDATE (3D FX + Light Throttled UI Highlight Sync)
   * -------------------------------------------------------------------------- */
  function update(dt, t, playerState) {
    if (disposed) return;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
    const safeT = Number.isFinite(t) ? t : 0;
    const ps = playerState || P;
    const px = ps && ps.pos && Number.isFinite(ps.pos.x) ? ps.pos.x : 0;
    const py = ps && ps.pos && Number.isFinite(ps.pos.y) ? ps.pos.y : 0;
    const pz = ps && ps.pos && Number.isFinite(ps.pos.z) ? ps.pos.z : 0;
    const dead = !!(ps && ps.dead);

    // 4A. Sleep "Zzz" floating sprites
    const isSleeping = !dead && (getCurPosture() === 'sleep' || (ps && ps.posture === 'sleep'));
    const sleepTarget = isSleeping ? 1 : 0;
    sleepAlpha += (sleepTarget - sleepAlpha) * (1 - Math.exp(-5.5 * safeDt));
    if (sleepSprites.length > 0) {
      if (sleepAlpha > 0.015) {
        sleepClock += safeDt * 0.42;
        const root = ctx.hero?.root;
        const face = root?.rotation.y ?? ps?.face ?? 0;
        const headOffX = -Math.sin(face) * 0.64;
        const headOffZ = -Math.cos(face) * 0.64;
        for (let i = 0; i < sleepSprites.length; i++) {
          const sp = sleepSprites[i];
          const cyc = (sleepClock + sleepPhases[i]) % 1;
          const fade = smoothstep(0.0, 0.18, cyc) * (1 - smoothstep(0.68, 1.0, cyc));
          const sc = lerp(0.14, 0.34, cyc);
          const sway = Math.sin(safeT * 2.4 + i * 1.7) * 0.12;
          sp.position.set(
            (root?.position.x ?? px) + headOffX + sway,
            (root?.position.y ?? py) + 0.48 + cyc * 1.18,
            (root?.position.z ?? pz) + headOffZ + Math.cos(safeT * 1.9 + i * 1.3) * 0.08
          );
          sp.scale.set(sc, sc, 1);
          sp.material.opacity = fade * sleepAlpha * 0.92;
          sp.visible = sp.material.opacity > 0.01;
        }
      } else {
        sleepAlpha = 0;
        for (let i = 0; i < sleepSprites.length; i++) {
          sleepSprites[i].visible = false;
          sleepSprites[i].material.opacity = 0;
        }
      }
    }

    // 4B. Meditate Cyan Aether Aura Sparkles + Ground Ring
    const isMeditating = !dead && (getCurEmote() === 'meditate' || (ps && ps.emote === 'meditate'));
    const medTarget = isMeditating ? 1 : 0;
    medAlpha += (medTarget - medAlpha) * (1 - Math.exp(-5.0 * safeDt));
    if (medSprites.length > 0) {
      if (medAlpha > 0.015) {
        medClock += safeDt * 0.55;
        if (medRing && medRingMat) {
          const pulse = 1 + Math.sin(safeT * 2.8) * 0.06;
          medRing.position.set(px, py + 0.035, pz);
          medRing.rotation.y = safeT * 0.35;
          medRing.scale.set(pulse, 1, pulse);
          medRingMat.opacity = medAlpha * (0.34 + Math.sin(safeT * 2.8) * 0.10);
          medRing.visible = true;
        }
        for (let i = 0; i < medSprites.length; i++) {
          const sp = medSprites[i];
          const cyc = (medClock + i / medSprites.length) % 1;
          const ang = safeT * 0.95 + i * (TAU / medSprites.length) + cyc * 1.4;
          const rad = 0.58 + Math.sin(cyc * PI) * 0.24;
          const fade = smoothstep(0.0, 0.16, cyc) * (1 - smoothstep(0.72, 1.0, cyc));
          const sc = (0.11 + (i % 3) * 0.035) * (0.7 + 0.5 * Math.sin(cyc * PI));
          sp.position.set(
            px + Math.cos(ang) * rad,
            py + 0.10 + cyc * 1.62,
            pz + Math.sin(ang) * rad
          );
          sp.scale.set(sc, sc, 1);
          sp.material.opacity = fade * medAlpha * 0.88;
          sp.visible = sp.material.opacity > 0.01;
        }
      } else {
        medAlpha = 0;
        if (medRing) {
          medRing.visible = false;
          if (medRingMat) medRingMat.opacity = 0;
        }
        for (let i = 0; i < medSprites.length; i++) {
          medSprites[i].visible = false;
          medSprites[i].material.opacity = 0;
        }
      }
    }

    // 4C. Unarmed Punch Wind-Shockwave Ring + Air-Burst Pool
    for (let i = 0; i < punchPool.length; i++) {
      const slot = punchPool[i];
      if (!slot.active) continue;
      slot.age += safeDt;
      const p = slot.age / slot.dur;
      if (p >= 1) {
        slot.active = false;
        slot.group.visible = false;
        slot.ringMat.opacity = 0;
        slot.coreMat.opacity = 0;
        continue;
      }
      const easeOut = 1 - (1 - p) * (1 - p) * (1 - p);
      const sc = lerp(0.45, slot.maxScale, easeOut);
      slot.group.position.x += slot.dx * safeDt * (1 - p * 0.55);
      slot.group.position.y += slot.dy * safeDt * (1 - p * 0.55);
      slot.group.position.z += slot.dz * safeDt * (1 - p * 0.55);
      slot.group.scale.setScalar(sc);
      const inv = 1 - p;
      slot.ringMat.opacity = inv * inv * 0.92;
      slot.coreMat.opacity = inv * inv * inv * 0.70;
    }

    // 4D. Light throttled HUD highlight refresh (~10 Hz)
    if (btnEl && drawerEl) {
      uiSyncAccum += safeDt;
      if (uiSyncAccum >= 0.10) {
        uiSyncAccum = 0;
        syncUI();
      }
    }
  }

  /* --------------------------------------------------------------------------
   * 5. CLEAN FULL DISPOSAL (0 leftover scene objects, 0 leftover DOM nodes)
   * -------------------------------------------------------------------------- */
  function dispose() {
    if (disposed) return;
    disposed = true;
    panelOpen = false;

    for (let i = 0; i < cleanups.length; i++) {
      try { cleanups[i](); } catch (_) {}
    }
    cleanups.length = 0;
    actionButtons.clear();

    if (btnEl && btnEl.parentNode) btnEl.parentNode.removeChild(btnEl);
    if (drawerEl && drawerEl.parentNode) drawerEl.parentNode.removeChild(drawerEl);
    if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    btnEl = null;
    drawerEl = null;
    styleEl = null;

    if (fxGroup) {
      if (fxGroup.parent) fxGroup.parent.remove(fxGroup);
      else if (scene && typeof scene.remove === 'function') scene.remove(fxGroup);
    }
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
    sleepSprites.length = 0;
    medSprites.length = 0;
    punchPool.length = 0;
  }

  return {
    isOpen,
    togglePanel,
    openPanel,
    closePanel,
    triggerAction,
    emitPunchFX,
    update,
    dispose,
    get btnEl() { return btnEl; },
    get drawerEl() { return drawerEl; }
  };
}
