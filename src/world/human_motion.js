// Normalized time, with zero velocity and acceleration at each end.
export function ease(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * t * (10 + t * (6 * t - 15));
}

export function isRest(mode) {
  return mode === 'sit' || mode === 'lie' || mode === 'sleep';
}

// At the edge, bend at the hips first. Transfer weight to the seat before
// lifting the feet and reclining. Reversing the phase also works mid-motion.
export function stageRest(p, mode, phase, furniture) {
  const recline = mode === 'sit' ? 0 : ease(0.38, 0.96, phase);
  const lean = Math.sin(Math.PI * ease(0, mode === 'sit' ? 0.9 : 0.55, phase));
  const brace = Math.sin(Math.PI * ease(0.12, 0.95, phase));
  if (mode === 'sit' && !furniture) {
    p.spRx -= lean * 0.42;
    p.hdRx += lean * 0.16;
    p.rArmX += brace * 0.35;
    p.lArmX += brace * 0.27;
    return;
  }
  const upright = 1 - recline;
  p.hipY += ((furniture ? -0.84 : -0.75) - p.hipY) * upright;
  p.hipRx += (0.025 - p.hipRx) * upright;
  p.hipRy *= recline;
  p.spRx = p.spRx * recline - 0.38 * lean;
  p.chRx -= 0.10 * lean;
  p.hdRx += 0.14 * lean - 0.24 * Math.sin(recline * Math.PI);
  p.rArmX -= (p.rArmX - 0.22) * upright + 0.40 * brace;
  p.lArmX -= (p.lArmX - 0.27) * upright + 0.28 * brace;
  p.rArmZ += (-1.26 - p.rArmZ) * upright;
  p.lArmZ += (1.27 - p.lArmZ) * upright;
  p.rElY += (0.54 - p.rElY) * upright;
  p.lElY += (-0.65 - p.lElY) * upright;
  const thigh = furniture ? 1.52 : 2.08;
  const knee = furniture ? -1.53 : -1.40;
  // Clear the mattress with the heels before sliding back. The trailing
  // foot leaves the floor a fraction later than the leading foot.
  const lift = furniture?.kind === 'bed' && mode !== 'sit'
    ? ease(0.37, 0.58, phase) * (1 - ease(0.62, 0.91, phase)) : 0;
  p.rLegX += (thigh - p.rLegX) * upright + lift * 0.51;
  p.lLegX += (thigh + 0.04 - p.lLegX) * upright + lift * 0.42;
  p.rKnee += (knee - p.rKnee) * upright + lift * 0.51;
  p.lKnee += (knee - 0.09 - p.lKnee) * upright + lift * 0.52;
  p.rFoot += ((furniture ? 0.02 : -0.58) - p.rFoot) * upright;
  p.lFoot += ((furniture ? 0.05 : -0.55) - p.lFoot) * upright;
  p._camLookH += (0.78 - p._camLookH) * upright;
  p._expr.blink *= ease(0.55, 0.93, phase);
}

// Stroke recovery bends the elbow more than the power stroke. A small
// delay between hip, chest and head lets the swimmer breathe to one side.
export function sampleStroke(out, phase) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const recovery = Math.sin(phase - 0.22);
  const kick = Math.sin(2 * phase);
  const flex = Math.cos(2 * phase - 0.28);
  out.roll = s * 0.22;
  out.twist = Math.sin(phase - 0.23) * 0.31;
  out.breath = ease(0.16, 1, Math.sin(phase - 0.48));
  out.rReach = 1.18 + 1.52 * c + 0.11 * Math.sin(2 * phase);
  out.lReach = 1.18 - 1.52 * c + 0.11 * Math.sin(2 * phase);
  out.rBend = 0.26 + recovery * recovery * (0.78 - 0.32 * recovery);
  out.lBend = 0.26 + recovery * recovery * (0.78 + 0.32 * recovery);
  out.kick = kick;
  out.rKnee = 0.15 + 0.43 * ease(-0.42, 1, flex);
  out.lKnee = 0.15 + 0.43 * ease(-0.42, 1, -flex);
  return out;
}

// Companion poses are sampled just once, then retargeted to both skeletons.
// Forward angles and joint bends here are positive, independent of bone axes.
export function updateCompanionPose(npc, dt, playerPosture, canRest) {
  const p = npc.companionPose ??= { weight: 0, rest: 0, swim: 0, phase: 0, recline: 0, sip: 0, drinkW: 0, stroke: {} };
  const swim = npc.swimming && npc.companionActive;
  const rest = canRest && isRest(playerPosture) && !swim && npc.speed < 0.32;
  p.swim += ((swim ? 1 : 0) - p.swim) * (1 - Math.exp(-9 * dt));
  p.rest = Math.max(0, Math.min(1, p.rest + dt * (rest ? 1.16 : -2.4)));
  const lying = rest && playerPosture !== 'sit' && p.rest > 0.57;
  p.recline = Math.max(0, Math.min(1, p.recline + dt * (lying ? 1.48 : -2.75)));
  const flat = ease(0, 1, p.recline);
  p.blink = playerPosture === 'sleep' ? flat : 0;
  const sit = ease(0, 0.78, p.rest);
  p.weight = Math.max(sit, p.swim);
  if (p.weight < 0.001) return p;
  const water = p.swim / p.weight;
  const move = ease(0.1, 2.95, npc.speed);
  p.phase += dt * (2.2 + move * 2.25);
  const s = sampleStroke(p.stroke, p.phase);
  const bob = Math.sin(p.phase);
  const mix = (a, b) => a + (b - a) * water;
  p.hipY = mix(-0.77 - 0.035 * flat, 0.11 + 0.07 * move + 0.024 * bob);
  p.hipFwd = mix(-0.055 - 1.47 * flat, 0.10 + 1.08 * move);
  p.hipYaw = mix(0.08 * flat, s.roll * move);
  p.spFwd = mix(0.22 * Math.sin(Math.PI * sit) + 0.02, -0.15 * move);
  p.chFwd = mix(0.03 + 0.019 * bob, -0.20 * move);
  p.chYaw = mix(0, s.twist * move);
  p.hdPitch = mix(0.085 * flat, -0.05 - 0.51 * move);
  p.hdYaw = mix(-0.22 * flat, -0.45 * s.breath * move);
  p.rArmFwd = mix(0.46 - 0.56 * flat, 0.37 + (s.rReach - 0.37) * move);
  p.lArmFwd = mix(0.49 - 0.60 * flat, 0.37 + (s.lReach - 0.37) * move);
  p.rArmDrop = mix(1.30, 0.66 + bob * 0.36);
  p.lArmDrop = mix(1.30, 0.66 - bob * 0.36);
  p.rElbow = mix(0.85 - 0.63 * flat, 0.68 + (s.rBend - 0.68) * move);
  p.lElbow = mix(0.79 - 0.59 * flat, 0.68 + (s.lBend - 0.68) * move);
  p.rLegFwd = mix(2.07 - 1.66 * flat, 0.18 - 0.32 * move + 0.37 * s.kick);
  p.lLegFwd = mix(2.11 - 1.62 * flat, 0.18 - 0.32 * move - 0.37 * s.kick);
  p.rKnee = mix(1.40 - 0.62 * flat, s.rKnee + 0.24 * (1 - move));
  p.lKnee = mix(1.48 - 0.54 * flat, s.lKnee + 0.24 * (1 - move));
  p.rFoot = p.lFoot = mix(-0.52 + flat * 0.28, -0.44);
  return p;
}
