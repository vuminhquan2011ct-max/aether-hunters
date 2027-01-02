import { createLimbIK } from './limb_ik.js';

// The ledge centre and inward normal stay fixed for the entire climb.
// Distances are in metres and the motion is advanced by the physics clock.
const ease = (a, b, t) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

export function beginClimb(P, edge) {
  P.climbing = true;
  P.grounded = false;
  P.vel.set(0, 0, 0);
  P.speed = P.vy = 0;
  const yaw = Math.atan2(edge.nx, edge.nz);
  return {
    ...edge, t: 0, startY: P.pos.y, face: P.face,
    turn: Math.atan2(Math.sin(yaw - P.face), Math.cos(yaw - P.face)),
    gap: (edge.x - P.pos.x) * edge.nx + (edge.z - P.pos.z) * edge.nz,
  };
}

const _climbProbe = { x: 0, y: 0, z: 0 };

export function advanceClimb(P, edge, dt, collideFn) {
  const t = edge.t = Math.min(1, edge.t + dt / 1.05);
  const reach = ease(0, 0.16, t);
  // Catch the fall, load the shoulders, then bring the hips above the lip
  // before transferring weight to the front foot.
  const catchFall = 1 - Math.max(0, 1 - t / 0.18) ** 2;
  const pull = ease(0.21, 0.58, t), press = ease(0.43, 0.86, t);
  const desiredForward = -edge.gap * (1 - reach) - 0.36 * reach
    + 0.05 * pull + 0.34 * ease(0.58, 0.86, t) + 0.88 * ease(0.71, 1, t);
  const y = edge.startY + (edge.y - 1.69 - edge.startY) * catchFall + 0.82 * pull + 0.87 * press;
  const prevForward = (P.pos.x - edge.x) * edge.nx + (P.pos.z - edge.z) * edge.nz;
  let forward = desiredForward;
  if (desiredForward > prevForward && t < 0.99) {
    const maxStep = Math.max(0.06, (desiredForward - prevForward) * Math.min(1, dt * 18));
    forward = Math.min(desiredForward, prevForward + maxStep);
  }
  let tx = edge.x + forward * edge.nx;
  let tz = edge.z + forward * edge.nz;
  if (typeof collideFn === 'function' && forward > -0.35) {
    // Sub-step probe at top-out clearance so solid walls behind low lips clamp destination cleanly.
    const probeY = Math.max(y, edge.y + 0.04);
    const startFwd = Math.min(prevForward, -0.35);
    const span = forward - startFwd;
    const steps = span > 0.16 ? Math.min(12, Math.ceil(span / 0.16)) : 1;
    let safeX = edge.x + startFwd * edge.nx;
    let safeZ = edge.z + startFwd * edge.nz;
    for (let i = 1; i <= steps; i++) {
      const f = startFwd + (span * i) / steps;
      const candX = edge.x + f * edge.nx;
      const candZ = edge.z + f * edge.nz;
      _climbProbe.x = candX;
      _climbProbe.y = probeY;
      _climbProbe.z = candZ;
      collideFn(_climbProbe);
      if (Number.isFinite(_climbProbe.x) && Number.isFinite(_climbProbe.z)) {
        safeX = _climbProbe.x;
        safeZ = _climbProbe.z;
        const clampedF = (safeX - edge.x) * edge.nx + (safeZ - edge.z) * edge.nz;
        if (clampedF < f - 0.02) break;
      }
    }
    tx = safeX;
    tz = safeZ;
  }
  P.pos.set(tx, y, tz);
  P.face = P.faceT = edge.face + edge.turn * reach;
  if (t < 1) return false;
  P.pos.y = edge.y;
  P.grounded = true;
  P.climbing = false;
  return true;
}

export function poseClimb(pose, t) {
  const weight = ease(0, 0.12, t) * (1 - ease(0.83, 1, t));
  const pull = ease(0.20, 0.56, t);
  const lean = ease(0.34, 0.62, t) * (1 - ease(0.72, 0.98, t));
  const knee = ease(0.34, 0.68, t) * (1 - ease(0.74, 0.99, t));
  const trail = ease(0.60, 0.85, t);
  const arm = 1.03 + 1.57 * ease(0, 0.15, t) - 1.92 * pull - 1.02 * ease(0.64, 0.87, t);
  const bend = 0.3 + 1.07 * pull - 0.95 * ease(0.48, 0.73, t);
  const set = (key, value) => { pose[key] += (value - pose[key]) * weight; };
  set('hipY', -0.015 - 0.26 * lean);
  set('hipRx', 0.06 - 0.46 * lean);
  // Shift towards the planted knee, then counterbalance as the back foot comes up.
  const shift = knee * (1 - 0.72 * trail);
  set('hipRy', -0.14 * knee);
  set('hipRz', 0.075 * shift);
  set('chRz', -0.11 * shift);
  set('lShZ', 0.08 * lean);
  set('rShZ', -0.055 * lean);
  set('spRx', -0.10 - 0.38 * lean);
  set('chRx', -0.04 - 0.20 * lean);
  set('chRy', 0.10 * knee);
  set('hdRx', 0.3 + 0.30 * lean);
  set('hdRy', -0.095 * shift);
  set('hdRz', 0.035 * shift);
  set('lArmX', arm); set('rArmX', arm + 0.24 * trail);
  set('lHandX', -0.30 * lean);
  set('rHandX', -0.30 * lean * (1 - trail));
  set('lArmZ', 1.31); set('rArmZ', -1.31);
  set('lElY', -bend); set('rElY', bend);
  set('lLegX', 0.44 + 1.42 * knee);
  set('lKnee', -0.88 - 1.10 * knee);
  set('lFoot', -0.12 + 0.52 * knee);
  set('rLegX', 0.11 + 0.36 * trail);
  set('rKnee', -0.42 - 0.67 * trail);
  set('rFoot', -0.36 + 0.50 * trail);
}

export function createLedgeIK(T) {
  const { solve, aim, goal, pole, start, mid, end, from, to, rotation } = createLimbIK(T);
  return function applyClimbIK(edge, bones, proc) {
    const { t, x, y, z, nx, nz } = edge;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const name = i ? 'left' : 'right';
      const weight = ease(0, 0.11, t) * (1 - ease(0.61 + i * 0.03, 0.74 + i * 0.03, t));
      const upper = bones ? bones[name + 'UpperArm'] : proc?.arm?.[i]?.sh;
      const lower = bones ? bones[name + 'LowerArm'] : proc?.arm?.[i]?.el;
      const hand = bones ? bones[name + 'Hand'] : proc?.arm?.[i]?.hand;
      if (!weight || !upper?.parent || !lower?.parent || !hand?.parent) continue;
      goal.set(x + side * 0.23 * nz - nx * 0.025, y + 0.045, z - side * 0.23 * nx - nz * 0.025);
      pole.set(side * 0.72 * nz - nx, -0.48 + 0.87 * ease(0.3, 0.55, t), -side * 0.72 * nx - nz);
      solve(upper, lower, hand, weight, true);
      // Turn the palm over the edge while the forearm swings underneath.
      const finger = bones?.[name + 'MiddleProximal'];
      hand.getWorldPosition(end);
      if (finger) from.subVectors(finger.getWorldPosition(start), end);
      else if (!bones) from.set(0, -1, 0).applyQuaternion(hand.getWorldQuaternion(rotation));
      else from.subVectors(end, mid);
      aim(hand, from, to.set(nx, -0.19, nz), weight);
    }
    // Tuck the knee out to the side, slide the foot up the wall, then
    // swing over the lip. The trailing foot follows after the weight shift.
    for (let i = 0; i < 2; i++) {
      const name = i ? 'left' : 'right';
      const hip = bones ? bones[name + 'UpperLeg'] : proc?.leg?.[i]?.hip;
      const knee = bones ? bones[name + 'LowerLeg'] : proc?.leg?.[i]?.knee;
      const ankle = bones ? bones[name + 'Foot'] : proc?.leg?.[i]?.ankle;
      const plant = i ? ease(0.28, 0.42, t) * (1 - ease(0.83, 0.98, t))
        : ease(0.64, 0.76, t) * (1 - ease(0.88, 0.99, t));
      if (!plant || !hip?.parent || !knee?.parent || !ankle?.parent) continue;
      const lift = i ? ease(0.43, 0.71, t) : ease(0.66, 0.83, t);
      const step = i ? ease(0.65, 0.79, t) : ease(0.79, 0.94, t);
      const forward = i ? -0.31 + 0.72 * step : -0.41 + 1.05 * step;
      const height = i ? -1.10 + 1.27 * lift - 0.08 * step : -0.51 + 0.68 * lift - 0.08 * step;
      const side = i ? 0.20 - 0.06 * step : -0.13;
      goal.set(x + nx * forward + nz * side, y + height, z + nz * forward - nx * side);
      const out = i ? 2.8 - 2.45 * ease(0.56, 0.72, t) : -0.32;
      pole.set(nx + nz * out, lift, nz - nx * out);
      solve(hip, knee, ankle, plant);
    }
  };
}
