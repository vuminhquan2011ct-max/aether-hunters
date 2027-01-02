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

export function advanceClimb(P, edge, dt) {
  const t = edge.t = Math.min(1, edge.t + dt / 1.05);
  const reach = ease(0, 0.16, t);
  // Catch the fall, load the shoulders, then bring the hips above the lip
  // before transferring weight to the front foot.
  const catchFall = 1 - Math.max(0, 1 - t / 0.18) ** 2;
  const pull = ease(0.21, 0.58, t), press = ease(0.43, 0.86, t);
  const forward = -edge.gap * (1 - reach) - 0.36 * reach
    + 0.05 * pull + 0.34 * ease(0.58, 0.86, t) + 0.88 * ease(0.71, 1, t);
  const y = edge.startY + (edge.y - 1.69 - edge.startY) * catchFall + 0.82 * pull + 0.87 * press;
  P.pos.set(edge.x + forward * edge.nx, y, edge.z + forward * edge.nz);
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
  set('hipRy', -0.14 * knee);
  set('spRx', -0.10 - 0.38 * lean);
  set('chRx', -0.04 - 0.20 * lean);
  set('chRy', 0.10 * knee);
  set('hdRx', 0.3 + 0.30 * lean);
  set('hdRy', 0);
  set('lArmX', arm); set('rArmX', arm);
  set('lArmZ', 1.31); set('rArmZ', -1.31);
  set('lElY', -bend); set('rElY', bend);
  set('lLegX', 0.44 + 1.42 * knee);
  set('lKnee', -0.88 - 1.10 * knee);
  set('lFoot', -0.12 + 0.52 * knee);
  set('rLegX', 0.11 + 0.36 * trail);
  set('rKnee', -0.42 - 0.67 * trail);
  set('rFoot', -0.36 + 0.50 * trail);
}

// Two-bone IK in world space. The avatar's actual joint distances determine
// the elbow arc. No bone translations or scaling, even for shorter avatars.
export function createLedgeIK(T) {
  const start = new T.Vector3(), mid = new T.Vector3(), end = new T.Vector3();
  const axis = new T.Vector3(), pole = new T.Vector3(), goal = new T.Vector3();
  const joint = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();
  const rotation = new T.Quaternion(), parent = new T.Quaternion();

  function aim(bone, a, b, weight) {
    if (a.lengthSq() < 1e-10 || b.lengthSq() < 1e-10) return;
    rotation.setFromUnitVectors(a.normalize(), b.normalize());
    bone.parent.getWorldQuaternion(parent);
    rotation.multiply(parent).premultiply(parent.invert()).multiply(bone.quaternion);
    bone.quaternion.slerp(rotation, weight);
  }

  function solve(upper, lower, tip, weight, grip = false) {
    upper.getWorldPosition(start);
    lower.getWorldPosition(mid);
    tip.getWorldPosition(end);
    const a = start.distanceTo(mid), b = mid.distanceTo(end);
    if (a < 0.01 || b < 0.01) return;
    if (grip && weight < 1) {
      // Blend the wrist path instead of sweeping the hand through the
      // platform when the elbow straightens or releases the grip.
      const minY = goal.y;
      goal.lerp(end, 1 - weight);
      goal.y = Math.max(goal.y, minY);
      pole.normalize().lerp(from.subVectors(mid, start).normalize(), 1 - weight);
      weight = 1;
    }
    axis.subVectors(goal, start);
    const d = Math.min(a + b - 0.001, Math.max(Math.abs(a - b) + 0.001, axis.length()));
    axis.normalize();
    const along = (a * a + d * d - b * b) / (2 * d);
    pole.addScaledVector(axis, -axis.dot(pole)).normalize();
    joint.copy(start).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    aim(upper, from.subVectors(mid, start), to.subVectors(joint, start), weight);
    lower.getWorldPosition(mid);
    tip.getWorldPosition(end);
    aim(lower, from.subVectors(end, mid), to.subVectors(goal, mid), weight);
  }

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
