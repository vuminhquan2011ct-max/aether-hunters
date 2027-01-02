// Two-bone IK in world space. The avatar's actual joint distances determine
// the elbow arc. No bone translations or scaling, even for shorter avatars.
export function createLimbIK(T) {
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

  return { solve, aim, goal, pole, start, mid, end, from, to, rotation };
}
