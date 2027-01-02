export function createWaterGlass(THREE, trackGeo, trackMat) {
  const g = new THREE.Group();
  g.name = 'prop_water';
  g.visible = false;
  const glass = trackMat(new THREE.MeshStandardMaterial({
    color: 0xc5efff, roughness: 0.14, transparent: true, opacity: 0.29, depthWrite: false, side: THREE.DoubleSide
  }));
  const water = trackMat(new THREE.MeshStandardMaterial({
    color: 0x55c6ec, roughness: 0.2, transparent: true, opacity: 0.76, depthWrite: false
  }));
  const rim = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6fcff, roughness: 0.19, metalness: 0.32 }));
  const shell = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.047, 0.037, 0.15, 24, 1, true)), glass);
  shell.renderOrder = 2;
  const liquid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.035, 0.105, 24)), water);
  liquid.position.y = -0.013;
  liquid.renderOrder = 1;
  g.add(shell, liquid);
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(side > 0 ? 0.046 : 0.036, side > 0 ? 0.002 : 0.004, 6, 24)), rim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = side * 0.074;
    g.add(ring);
  }
  // Only the top ring and cap move. The base stays seated in the
  // tumbler and the free surface remains horizontal as the wrist turns.
  const pos = liquid.geometry.getAttribute('position');
  const top = [];
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) top.push(i);
  let lastPitch = Infinity;
  function levelWater(pitch) {
    if (Math.abs(lastPitch - pitch) < 0.002) return;
    lastPitch = pitch;
    const slope = Math.tan(Math.max(-0.65, Math.min(0.65, pitch)));
    for (const i of top) pos.setY(i, 0.0525 + pos.getZ(i) * slope);
    pos.needsUpdate = true;
    liquid.geometry.computeVertexNormals();
  }
  return { group: g, levelWater };
}

// The socket includes the posed wrist. The solver keeps the glass in the palm.
export function poseDrink(drinkIK, head, upper, lower, socket, sinF, cosF, useT, tilt, blend, humanoid, straw, side = 1) {
  const { goal, pole, solve } = drinkIK;
  head.getWorldPosition(goal);
  const forward = 0.35 - useT * 0.19 + tilt * 0.025;
  const right = side * (0.19 - useT * 0.18);
  goal.x += sinF * forward - cosF * right;
  goal.z += cosF * forward + sinF * right;
  const lip = (humanoid ? 0.062 : 0.14) + (straw ? 0.09 : 0);
  goal.y -= 0.39 * (1 - useT) + (lip - 0.023 * tilt) * useT;
  pole.set(-cosF * 0.62 * side - sinF * 0.18, -1, sinF * 0.62 * side - cosF * 0.18);
  solve(upper, lower, socket, blend);
}
