// Deep Sea King (2.35m Agile Anime Martial-Artist Boss Rig & Procedural Animator)
// The supplied FBX conversion is a Z-forward skinned T-pose, with no clips.
// Keep the rig in the boss's local space so culling, knockdown and respawn
// can still operate on the original, unit-scale gameplay root.
export const SEA_KING_URL = './models/deep_sea_king_monster_form.glb';
export const SEA_KING_HEIGHT = 2.35;

const TWO_PI = Math.PI * 2;

export function disposeSeaKingAsset(asset) {
  const resources = new Set();
  asset.traverse(o => {
    if (!o.isMesh) return;
    resources.add(o.geometry);
    if (o.skeleton) resources.add(o.skeleton);
    for (const mat of [o.material].flat()) {
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const r of resources) r.dispose();
}

/* ===== LOCAL MATH & CRITICALLY-DAMPED HARMONIC SPRING HELPERS ===== */
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const finite = (x, fb = 0) => (Number.isFinite(x) ? x : fb);
const smooth01 = u => {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
};
// C2-smooth asymmetric bell envelope (zero derivative at t0, tPeak, t1).
const bell = (time, t0, tPeak, t1) => {
  if (time <= t0 || time >= t1) return 0;
  return time < tPeak
    ? smooth01((time - t0) / Math.max(tPeak - t0, 1e-4))
    : 1 - smooth01((time - tPeak) / Math.max(t1 - tPeak, 1e-4));
};
// C2-smooth trapezoidal hold envelope for crisp anime impact-pose readability.
const plateau = (time, tIn0, tIn1, tOut0, tOut1) => {
  if (time <= tIn0 || time >= tOut1) return 0;
  if (time < tIn1) return smooth01((time - tIn0) / Math.max(tIn1 - tIn0, 1e-4));
  if (time <= tOut0) return 1;
  return 1 - smooth01((time - tOut0) / Math.max(tOut1 - tOut0, 1e-4));
};
const angDiff = (a, b) => {
  let d = (a - b) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  else if (d < -Math.PI) d += TWO_PI;
  return d;
};

function makeSpring(init = 0) {
  return { x: init, v: 0 };
}

// Exact analytical critically-damped harmonic spring: x'' + 2*w*x' + w^2*(x - target) = 0
// C1-continuous position & velocity, unconditionally stable across 30/60/120 FPS, zero overshoot.
function springDamp(st, target, omega, dt, maxVel = 0) {
  const safeTarget = Number.isFinite(target) ? target : st.x;
  if (dt <= 0) {
    st.x = safeTarget;
    st.v = 0;
    return safeTarget;
  }
  const w = omega > 0.01 ? omega : 0.01;
  const x0 = st.x - safeTarget;
  const v0 = st.v;
  const e = Math.exp(-w * dt);
  const c1 = x0;
  const c2 = v0 + w * x0;
  let nx = safeTarget + (c1 + c2 * dt) * e;
  let nv = (c2 - w * (c1 + c2 * dt)) * e;
  if (maxVel > 0) {
    if (nv > maxVel) nv = maxVel;
    else if (nv < -maxVel) nv = -maxVel;
  }
  if (!Number.isFinite(nx) || !Number.isFinite(nv)) {
    nx = safeTarget;
    nv = 0;
  }
  st.x = nx;
  st.v = nv;
  return nx;
}

export function createSeaKing(T, asset, boss) {
  const model = new T.Group();
  model.name = 'DeepSeaKing';
  model.add(asset);
  asset.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(asset, true);
  const scale = SEA_KING_HEIGHT / (bounds.max.y - bounds.min.y);
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('Invalid Deep Sea King bounds');
  asset.scale.multiplyScalar(scale);
  asset.position.y -= bounds.min.y * scale;
  model.updateMatrixWorld(true);

  const joints = new Map();
  const materials = new Set();
  asset.traverse(o => {
    if (o.isBone) {
      const key = o.name.replace(/^bone\d+_/, '').replace(/_\d+$/, '');
      joints.set(key, o);
    }
    if (!o.isMesh) return;
    const m = o.material;
    // The exporter included two alternate expressions and a second complete
    // head. Drawing these together gives flickering eyes, skin and teeth.
    if (m.opacity === 0 || /^(face_old|face[12]Shape)/.test(m.name)) {
      o.visible = false;
      return;
    }
    o.castShadow = boss.shadowsOn && !m.transparent;
    o.receiveShadow = true;
    // The bind-pose bounds on the arms/legs are stale once animated.
    // The whole character is already culled by distance in the boss system.
    o.frustumCulled = false;
    m.metalness = /CROWN/.test(m.name) ? 0.36 : 0;
    m.roughness = /CROWN/.test(m.name) ? 0.42 : 0.82;
    // The original painted maps bake in very dark shadows. Keep their detail
    // on the backlit side and pick up a cool edge against the lagoon.
    m.emissiveMap = m.map;
    m.emissive.setRGB(0.55, 0.64, 0.71);
    m.emissiveIntensity = 0.9;
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float r1=1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0);
        float seaRim=r1*r1*r1;
        outgoingLight+=vec3(0.035,0.23,0.32)*seaRim;
        #include <opaque_fragment>`);
    };
    if (/E_EYE/.test(m.name)) {
      m.emissive.setHex(0x88fff6);
      m.emissiveIntensity = 1.6;
    }
    materials.add(m);
  });

  const makeJoint = bone => ({
    bone,
    rest: bone.quaternion.clone(),
    sx: makeSpring(0),
    sy: makeSpring(0),
    sz: makeSpring(0)
  });
  const joint = key => {
    const bone = joints.get(key);
    if (!bone) throw new Error('Missing sea king joint: ' + key);
    return makeJoint(bone);
  };
  const optJoint = key => {
    const bone = joints.get(key);
    return bone ? makeJoint(bone) : null;
  };

  const waist = joint('WAIST');
  const spine = joint('SPINE1');
  const spineMid = optJoint('SPINE2');
  const chest = joint('SPINE3');
  const neck = joint('NECK');
  const head = joint('HEAD');
  const jaw = joint('CHIN');
  const mouth = joint('MOUTH').bone;
  const backFinC1 = optJoint('FIN_BACK_C_01');
  const backFinC2 = optJoint('FIN_BACK_C_02');

  const sides = ['R', 'L'].map((side, i) => ({
    sign: i ? 1 : -1, // -1 = Right, +1 = Left
    clavicle: optJoint('CLAVICLE_' + side),
    shoulder: joint('SHOULDER_' + side),
    elbow: joint('ELBOW_' + side),
    wrist: joint('WRIST_' + side),
    thigh: joint('THIGH_' + side),
    knee: joint('CLANK_' + side),
    ankle: joint('TOE1_' + side),
    toeTip: optJoint('TOE2_' + side),
    fin: joint('FIN_BACK_' + side + '_01'),
    finTip: optJoint('FIN_BACK_' + side + '_02'),
    fingers: ['FORE', 'MIDDLE', 'MEDICINAL', 'LITTLE'].map(f =>
      [1, 2, 3].map(n => joint('F_' + f + n + '_' + side))
    ),
    thumb: [1, 2, 3].map(n => joint('F_THUMB' + n + '_' + side))
  }));

  // Live world-space strike anchors for getStrikeWorldPos(out)
  const strikeHandR = sides[0].fingers[1][0].bone;
  const strikeHandL = sides[1].fingers[1][0].bone;
  const strikeFootR = sides[0].toeTip ? sides[0].toeTip.bone : sides[0].ankle.bone;
  const strikeFootL = sides[1].toeTip ? sides[1].toeTip.bone : sides[1].ankle.bone;

  // ===== COMPACT 2.35m BONE-ANCHORED FIST & KICK ANIME MACH-CONE VFX =====
  // All radii/lengths are calibrated in exact world meters for a 2.35m martial artist
  // (fist cone ~0.42m long, ~0.20m radius; kick crescent arc ~0.58m span).
  const fistAuras = [];
  const kickAuras = [];
  const boneWorldScale = new T.Vector3();
  const upAxis = new T.Vector3(0, 1, 0);
  const knuckleDir = new T.Vector3();

  // Shared Fist Mach-Cone geometries (scaled to 2.35m height)
  const fistConeGeo = new T.CylinderGeometry(0.20, 0.026, 0.42, 20, 1, true);
  const fistRingInnerGeo = new T.TorusGeometry(0.13, 0.008, 8, 24);
  fistRingInnerGeo.rotateX(Math.PI / 2);
  const fistRingOuterGeo = new T.TorusGeometry(0.21, 0.006, 8, 24);
  fistRingOuterGeo.rotateX(Math.PI / 2);
  const fistCoreGeo = new T.SphereGeometry(0.062, 10, 8);

  // Shared Kick/Shin Crescent Arc & Mach-Cone geometries (~0.58m crescent arc)
  const kickArcGeo = new T.TorusGeometry(0.29, 0.032, 8, 26, Math.PI * 1.22);
  const kickArcCoreGeo = new T.TorusGeometry(0.29, 0.014, 6, 22, Math.PI * 1.08);
  const kickConeGeo = new T.CylinderGeometry(0.185, 0.032, 0.44, 18, 1, true);
  const kickRingGeo = new T.TorusGeometry(0.20, 0.009, 8, 24);
  kickRingGeo.rotateX(Math.PI / 2);

  for (const limb of sides) {
    const tag = limb.sign < 0 ? 'R' : 'L';

    // 1. Fist Mach-Cone anchored to WRIST (punching through narrow apex at knuckles)
    limb.wrist.bone.getWorldScale(boneWorldScale);
    const invWristScale = 1 / Math.max(0.01, boneWorldScale.x);
    const fistGroup = new T.Group();
    fistGroup.name = 'SeaKingFistAura_' + tag;
    const knuckle = limb.fingers[1][0].bone.position;
    knuckleDir.copy(knuckle).normalize();
    fistGroup.position.copy(knuckle).multiplyScalar(1.08);
    fistGroup.quaternion.setFromUnitVectors(upAxis, knuckleDir);

    const coneMat = new T.MeshBasicMaterial({
      color: 0x38e8ff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const ringInnerMat = new T.MeshBasicMaterial({
      color: 0xa8fbff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const ringOuterMat = new T.MeshBasicMaterial({
      color: 0x38e8ff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const coreMat = new T.MeshBasicMaterial({
      color: 0xd0feff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false
    });

    const coneMesh = new T.Mesh(fistConeGeo, coneMat);
    coneMesh.position.y = -0.14;
    const ringInnerMesh = new T.Mesh(fistRingInnerGeo, ringInnerMat);
    ringInnerMesh.position.y = -0.04;
    const ringOuterMesh = new T.Mesh(fistRingOuterGeo, ringOuterMat);
    ringOuterMesh.position.y = -0.18;
    const coreMesh = new T.Mesh(fistCoreGeo, coreMat);
    coreMesh.position.y = 0.025;
    coneMesh.frustumCulled = false;
    ringInnerMesh.frustumCulled = false;
    ringOuterMesh.frustumCulled = false;
    coreMesh.frustumCulled = false;
    fistGroup.add(coneMesh, ringInnerMesh, ringOuterMesh, coreMesh);
    fistGroup.visible = false;
    limb.wrist.bone.add(fistGroup);

    limb.fistAura = {
      group: fistGroup, coneMesh, ringInnerMesh, ringOuterMesh, coreMesh,
      coneMat, ringInnerMat, ringOuterMat, coreMat, baseScale: invWristScale
    };
    fistAuras.push(limb.fistAura);

    // 2. Kick / Shin Mach-Cone & 0.58m Crescent Arc anchored to ANKLE (TOE1)
    limb.ankle.bone.getWorldScale(boneWorldScale);
    const invAnkleScale = 1 / Math.max(0.01, boneWorldScale.x);
    const kickGroup = new T.Group();
    kickGroup.name = 'SeaKingKickAura_' + tag;
    kickGroup.position.set(0, -0.02 * invAnkleScale, 0.05 * invAnkleScale);

    const kArcMat = new T.MeshBasicMaterial({
      color: 0x38e8ff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const kArcCoreMat = new T.MeshBasicMaterial({
      color: 0xd8ffff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const kConeMat = new T.MeshBasicMaterial({
      color: 0x38e8ff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const kRingMat = new T.MeshBasicMaterial({
      color: 0xa8fbff, transparent: true, opacity: 0,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });

    const arcPivot = new T.Group();
    const arcMesh = new T.Mesh(kickArcGeo, kArcMat);
    arcMesh.rotation.z = -Math.PI * 0.09;
    const arcCoreMesh = new T.Mesh(kickArcCoreGeo, kArcCoreMat);
    arcCoreMesh.rotation.z = -Math.PI * 0.03;
    arcMesh.frustumCulled = false;
    arcCoreMesh.frustumCulled = false;
    arcPivot.add(arcMesh, arcCoreMesh);

    const kConeMesh = new T.Mesh(kickConeGeo, kConeMat);
    // Wraps up the lower shin behind the striking foot/heel
    kConeMesh.position.set(0, 0.16, 0.02);
    kConeMesh.rotation.x = Math.PI;
    const kRingMesh = new T.Mesh(kickRingGeo, kRingMat);
    kRingMesh.position.set(0, 0.05, 0.02);
    kConeMesh.frustumCulled = false;
    kRingMesh.frustumCulled = false;

    kickGroup.add(arcPivot, kConeMesh, kRingMesh);
    kickGroup.visible = false;
    limb.ankle.bone.add(kickGroup);

    limb.kickAura = {
      group: kickGroup, arcPivot, arcMesh, arcCoreMesh, kConeMesh, kRingMesh,
      kArcMat, kArcCoreMat, kConeMat, kRingMat, baseScale: invAnkleScale
    };
    kickAuras.push(limb.kickAura);
  }

  // ===== COMPACT FROST BREATH STREAM (2.35m MOUTH SCALE) =====
  const stream = new T.Group();
  stream.name = 'SeaKingBreath';
  const streamMeshes = [];
  for (const [rTop, rBot, color, opacity] of [
    [0.14, 0.048, 0xecffff, 0.96],
    [0.34, 0.115, 0x3adcff, 0.44]
  ]) {
    const geo = new T.CylinderGeometry(rTop, rBot, 1, 16, 1, true);
    const mat = new T.MeshBasicMaterial({
      color, transparent: true, opacity,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    const m = new T.Mesh(geo, mat);
    m.frustumCulled = false;
    streamMeshes.push(m);
    stream.add(m);
  }
  stream.visible = false;

  // ===== PRE-ALLOCATED SCRATCH OBJECTS (ZERO PER-FRAME ALLOCATION) =====
  const rot = new T.Euler();
  const delta = new T.Quaternion();
  const target = new T.Quaternion();
  const foot = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const v = new T.Vector3();
  const tip = new T.Vector3();
  const last = boss.pos.clone();
  const restAnkle = sides[0].ankle.bone.getWorldPosition(foot).y;

  let stepDt = 0;
  let isInitial = true;

  // Critically-damped bone poser: C1-smooth angular velocity on every bone with optional safety ceiling.
  function pose(part, x, y = 0, z = 0, omega = 18, maxRate = 0) {
    if (!part) return;
    if (isInitial) {
      part.sx.x = x; part.sx.v = 0;
      part.sy.x = y; part.sy.v = 0;
      part.sz.x = z; part.sz.v = 0;
      delta.setFromEuler(rot.set(x, y, z, 'XZY'));
      part.bone.quaternion.copy(part.rest).multiply(delta);
      return;
    }
    const rx = springDamp(part.sx, x, omega, stepDt);
    const ry = springDamp(part.sy, y, omega, stepDt);
    const rz = springDamp(part.sz, z, omega, stepDt);
    delta.setFromEuler(rot.set(rx, ry, rz, 'XZY'));
    target.copy(part.rest).multiply(delta);
    if (maxRate <= 0) {
      part.bone.quaternion.copy(target);
      return;
    }
    const cur = part.bone.quaternion;
    const ang = cur.angleTo(target);
    const maxAng = maxRate * stepDt;
    if (ang > maxAng && ang > 1e-6) {
      cur.slerp(target, maxAng / ang);
    } else {
      cur.copy(target);
    }
  }

  // Direct finger pose driven by already critically-damped fistClench scalar spring
  function poseDirect(part, x, y, z) {
    delta.setFromEuler(rot.set(x, y, z, 'XZY'));
    part.bone.quaternion.copy(part.rest).multiply(delta);
  }

  // ===== CRITICALLY-DAMPED STATE & MOTION SPRINGS =====
  let lastYaw = finite(boss.yaw, boss.root ? finite(boss.root.rotation.y, 0) : 0);
  let fbSpeed = 0;
  let fbVRight = 0;
  let fbYawVel = 0;
  let runPh = 0;
  let clock = 0;
  let prevAirborne = 0;
  let landImpactT = 0;

  // Root 360-degree spin kick state (tracks spin latch per kick beat so it NEVER unwinds backwards)
  let activeSpinKey = '';
  let spinBase = 0;
  const spinSp = makeSpring(0);
  const pinYSp = makeSpring(0);
  const localHopSp = makeSpring(0);
  const rootTiltXSp = makeSpring(0);
  const rootTiltZSp = makeSpring(0);

  // Locomotion & discontinuous state springs (single-stage C1 smoothing before bone springs!)
  const runSp = makeSpring(0);
  const strafeSp = makeSpring(0);
  const turnBankSp = makeSpring(0);
  const rageSp = makeSpring(0);
  const crouchSp = makeSpring(0.14);
  const fistClenchSp = makeSpring(0.32);
  const airSp = makeSpring(0);
  const landSquatSp = makeSpring(0);
  const stunSp = makeSpring(0);
  const roarSp = makeSpring(0);
  const frostSp = makeSpring(0);
  const frostWindSp = makeSpring(0);
  const hurtSp = makeSpring(0);
  const duckOutSp = makeSpring(0);
  const guardSp = makeSpring(0);
  // Smooth strike-intensity springs for VFX & debug readouts (zero snap on attack abort)
  const punchVfxRSp = makeSpring(0);
  const punchVfxLSp = makeSpring(0);
  const kickVfxRSp = makeSpring(0);

  // Live strike tracking & zero-allocation debug snapshot
  let activeStrike = 'handR';
  const motionDebug = {
    height: SEA_KING_HEIGHT,
    punchW: 0,
    kickW: 0,
    jumpW: 0,
    runW: 0,
    spinYaw: 0
  };

  function applyUpdate(dt, initFlag) {
    if (!initFlag && (!Number.isFinite(dt) || dt <= 0)) return;
    const safeDt = initFlag ? 0 : clamp(dt, 0, 0.1);
    stepDt = safeDt;
    isInitial = initFlag;

    const bx = finite(boss.pos?.x, 0);
    const by = finite(boss.pos?.y, 0);
    const bz = finite(boss.pos?.z, 0);
    const dx = initFlag ? 0 : bx - last.x;
    const dz = initFlag ? 0 : bz - last.z;
    const distMoved = initFlag ? 0 : Math.hypot(dx, dz);
    last.set(bx, by, bz);

    const curYaw = finite(boss.yaw, boss.root ? finite(boss.root.rotation.y, 0) : 0);
    const dYaw = initFlag ? 0 : angDiff(curYaw, lastYaw);
    lastYaw = curYaw;

    // ===== 1. SHARED SMOOTH-LOCOMOTION CONTRACT (WITH POS-DELTA FALLBACK) =====
    const hasLoco = finite(boss.locoVersion, 0) >= 1;
    const refMaxSpd = Math.max(0.5, finite(boss.maxSpeed, 7.4));
    let moveSpeed = 0;
    let speedNorm = 0;
    let vRight = 0;
    let turnLead = 0;
    let lungeF = 0;

    if (initFlag) {
      fbSpeed = 0;
      fbVRight = 0;
      fbYawVel = 0;
    } else {
      const invDt = 1 / Math.max(safeDt, 1e-4);
      const isTeleport = distMoved > 2.8;
      const rawSpd = isTeleport ? 0 : Math.min(distMoved * invDt, 18);
      const rightX = Math.cos(curYaw);
      const rightZ = -Math.sin(curYaw);
      const rawVRight = isTeleport ? 0 : clamp((dx * rightX + dz * rightZ) * invDt, -18, 18);
      const rawYawV = clamp(dYaw * invDt, -12, 12);
      const kFb = 1 - Math.exp(-safeDt * 12);
      fbSpeed += (rawSpd - fbSpeed) * kFb;
      fbVRight += (rawVRight - fbVRight) * kFb;
      fbYawVel += (rawYawV - fbYawVel) * kFb;

      if (hasLoco) {
        const locoSpd = Math.max(0, finite(boss.moveSpeed, 0));
        const usePosFallback = locoSpd < 0.02 && fbSpeed > 0.15;
        moveSpeed = usePosFallback ? fbSpeed : locoSpd;
        speedNorm = usePosFallback
          ? clamp(fbSpeed / refMaxSpd, 0, 1.4)
          : clamp(finite(boss.speedNorm, locoSpd / refMaxSpd), 0, 1.4);
        vRight = usePosFallback ? fbVRight : finite(boss.vRight, 0);
        const rawRate = finite(boss.turnRate, finite(boss.yawVel, 0));
        const useYawFallback = Math.abs(rawRate) < 1e-4 && Math.abs(fbYawVel) > 0.08;
        turnLead = useYawFallback
          ? clamp(fbYawVel * 0.22, -1, 1)
          : clamp(finite(boss.turnLead, rawRate * 0.22), -1, 1);
        lungeF = clamp(finite(boss.lungeFactor, 0), 0, 1.35);
      } else {
        moveSpeed = fbSpeed;
        speedNorm = clamp(fbSpeed / refMaxSpd, 0, 1.4);
        vRight = fbVRight;
        turnLead = clamp(fbYawVel * 0.22, -1, 1);
        lungeF = clamp(finite(boss.lungeFactor, 0), 0, 1.35);
      }
    }

    const id = boss.state === 'attack' ? boss.attackId : '';
    const t = finite(boss.stateT, 0);
    const p2 = finite(boss.phase, 1) >= 2;
    const rawStun = finite(boss.staggeredT, 0) > 0 ? 1 : 0;
    const rawRoar = boss.state === 'phase_shift' ? Math.sin(Math.PI * clamp(t / 1.25, 0, 1)) : 0;
    const rawFrost = id === 'frost_breath' ? 1 : 0;
    const rawFrostWind = rawFrost && t < 0.92 ? Math.sin(Math.PI * clamp(t / 0.92, 0, 1)) : 0;
    const rawHurt = clamp(finite(boss.hurt, 0), 0, 1);
    const bossAir = clamp(finite(boss.airborne, 0), 0, 1.5);

    // ===== 2. COMPLETE ANIME PUNCH + KICK + JUMP CHOREOGRAPHY ENVELOPES =====
    let rawGuard = 0;
    let rawJabL = 0;
    let rawCrossL = 0;
    let rawUpperL = 0;
    let rawWindR = 0;
    let rawHaymakerR = 0;
    let rawRoundKickR = 0;
    let rawKickChamberR = 0;
    let rawFrontKickR = 0;
    let rawAxeRaiseR = 0;
    let rawAxeSlamR = 0;
    let rawTornadoKickR = 0;
    let rawLeapCoil = 0;
    let rawAirRise = 0;
    let rawAirDropWind = 0;
    let rawDiveKick = 0;
    let rawBackHop = 0;
    let rawDuckOut = 0;
    let rawLocalHop = 0;
    let spinKey = '';
    let spinU = 0;
    let kickArcMode = 0; // 0 = horizontal roundhouse/tornado, 1 = vertical axe/front/dive

    if (id === 'tidal_ring') {
      // Sprint-In -> Left Jab (0.38s) -> Right Haymaker (0.56s) -> 360 Spinning Roundhouse Kick (0.78s)
      // P2: Dash-Step -> Left Rising Uppercut (1.22s) -> Jumping Axe-Kick Slam (1.55s) -> Hit-and-Run Sprint-Out!
      const runOutStart = p2 ? 1.72 : 0.98;
      const totalDur = p2 ? 2.45 : 1.75;
      rawGuard = bell(t, 0.0, 0.14, runOutStart + 0.06) * 0.92;

      // 0.27..0.46s: Snappy Left Jab (bone peaks right at 0.38s!)
      rawJabL = bell(t, 0.25, 0.35, 0.46);

      // 0.34..0.62s: Quick right coil -> Heavy Right Straight Haymaker (bone peaks right at 0.56s!)
      rawWindR = bell(t, 0.34, 0.42, 0.48) * 0.72;
      rawHaymakerR = bell(t, 0.43, 0.53, 0.63);

      // 0.56..0.95s: Explosive 360-deg Spinning Roundhouse Kick!
      // Whip the full 360° spin early (0.56..0.74s) while chambering the right knee, so Sea King
      // snaps back facing Kaito (~335°–360°) across the ENTIRE 0.75..0.88s impact window while
      // holding a chest-high (1.30..1.55m) extended roundhouse kick straight toward Kaito!
      rawKickChamberR = bell(t, 0.56, 0.64, 0.71);
      rawRoundKickR = plateau(t, 0.64, 0.71, 0.85, 0.95);
      if (t >= 0.56 && t <= 0.75) {
        spinKey = 'tidal_ring_spin';
        spinU = smooth01((t - 0.56) / 0.19);
      }

      if (p2) {
        // 1.06..1.34s: Left Rising Uppercut (bone peaks right at 1.22s!)
        rawUpperL = bell(t, 1.05, 1.19, 1.34);

        // 1.26..1.70s: Jumping Axe-Kick Slam (sky-high raise 1.41s -> guillotine downward heel slam 1.55s!)
        rawAxeRaiseR = bell(t, 1.25, 1.39, 1.50);
        rawAxeSlamR = bell(t, 1.47, 1.55, 1.70);
        if (t >= 1.30 && t <= 1.62) {
          const hu = clamp((t - 1.30) / 0.32, 0, 1);
          if (bossAir < 0.06) rawLocalHop = Math.sin(Math.PI * hu) * 0.62;
          kickArcMode = 1;
        }
      }

      // Hit-and-Run Sprint-Out with agile evasive low duck!
      if (t >= runOutStart) {
        rawDuckOut = bell(t, runOutStart, runOutStart + 0.18, totalDur);
      }
    } else if (id === 'tidal_geysers') {
      // Advancing Anime Fist + High-Kick Barrage: beats at 0.45 + k * 0.42s (k = 0..4)
      // k=0: Left Cross Punch (0.45s)
      // k=1: Right Spinning High Roundhouse / Back-Kick (0.87s)
      // k=2: Left Rising Uppercut (1.29s)
      // k=3 (P2): Right Driving Front Push-Kick Mae-geri (1.71s)
      // k=4 (P2): Jumping Spinning Tornado Kick (2.13s)
      const count = p2 ? 5 : 3;
      const comboEnd = 0.45 + (count - 1) * 0.42 + 0.34;
      rawGuard = bell(t, 0.0, 0.16, comboEnd + 0.18) * 0.90;

      // Beat 0: Left Cross Punch (peaks at 0.45s)
      rawCrossL = bell(t, 0.25, 0.42, 0.62);

      // Beat 1: Right Spinning High Roundhouse Kick (whip 360° 0.63..0.82s -> face Kaito holding high kick 0.82..0.95s!)
      rawKickChamberR = Math.max(rawKickChamberR, bell(t, 0.63, 0.71, 0.78));
      rawRoundKickR = Math.max(rawRoundKickR, plateau(t, 0.71, 0.78, 0.93, 1.03));
      if (t >= 0.63 && t <= 0.83) {
        spinKey = 'geyser_spin_1';
        spinU = smooth01((t - 0.63) / 0.20);
      }

      // Beat 2: Left Rising Uppercut (peaks at 1.29s)
      rawUpperL = Math.max(rawUpperL, bell(t, 1.09, 1.26, 1.46));

      if (p2) {
        // Beat 3: Right Driving Front Push-Kick Mae-geri (peaks at 1.71s)
        rawKickChamberR = Math.max(rawKickChamberR, bell(t, 1.48, 1.59, 1.68));
        rawFrontKickR = plateau(t, 1.56, 1.65, 1.77, 1.89);
        if (rawFrontKickR > 0.1) kickArcMode = 1;

        // Beat 4: Jumping Spinning Tornado Kick (whip 360° 1.89..2.09s -> face Kaito holding mid-air tornado kick 2.08..2.22s!)
        rawKickChamberR = Math.max(rawKickChamberR, bell(t, 1.89, 1.97, 2.05));
        rawTornadoKickR = plateau(t, 1.97, 2.05, 2.20, 2.33);
        if (t >= 1.89 && t <= 2.10) {
          spinKey = 'geyser_tornado_4';
          spinU = smooth01((t - 1.89) / 0.21);
        }
        if (t >= 1.94 && t <= 2.34) {
          const tu = clamp((t - 1.94) / 0.40, 0, 1);
          if (bossAir < 0.06) rawLocalHop = Math.sin(Math.PI * tu) * 0.68;
          kickArcMode = 0;
        }
      }
    } else if (id === 'ice_meteors') {
      // Acrobatic High Leap -> Mid-Air Coiled Dropkick Windup -> Diving Meteor Heel-Kick Slam -> Superhero Landing
      rawLeapCoil = bell(t, 0.0, 0.12, 0.25);
      rawAirRise = bell(t, 0.20, 0.40, 0.64);
      rawAirDropWind = bell(t, 0.46, 0.66, 0.82);
      rawDiveKick = bell(t, 0.74, 0.94, 1.12);
      if (rawDiveKick > 0.05 || rawAirDropWind > 0.1) kickArcMode = 1;
      if (t >= 0.22 && t <= 0.98 && bossAir < 0.06) {
        const ju = clamp((t - 0.22) / 0.76, 0, 1);
        rawLocalHop = Math.sin(Math.PI * ju) * 1.15;
      }
    } else if (id === 'frost_breath') {
      rawBackHop = bell(t, 3.00, 3.16, 3.38);
      if (t >= 3.02 && t <= 3.34 && bossAir < 0.06) {
        const bu = clamp((t - 3.02) / 0.32, 0, 1);
        rawLocalHop = Math.sin(Math.PI * bu) * 0.36;
      }
    }

    // Track airborne state & cushioned superhero landing trigger
    const effAirRaw = clamp(Math.max(bossAir, rawLocalHop * 0.95, rawAirRise * 0.85, rawAirDropWind * 0.85, rawTornadoKickR * 0.75), 0, 1.4);
    if (!initFlag) {
      if (prevAirborne > 0.16 && effAirRaw <= 0.08) {
        landImpactT = 0.28;
      } else if (id === 'ice_meteors' && t >= 0.97 && t <= 1.04 && landImpactT < 0.18) {
        landImpactT = 0.32;
      } else if (id === 'tidal_ring' && p2 && t >= 1.56 && t <= 1.64 && landImpactT < 0.14) {
        landImpactT = 0.22;
      }
      if (landImpactT > 0) landImpactT = Math.max(0, landImpactT - safeDt);
    } else {
      landImpactT = 0;
    }
    prevAirborne = effAirRaw;
    const rawLandSquat = landImpactT > 0 ? smooth01(landImpactT / 0.24) : 0;

    // ===== 3. ADVANCE CRITICALLY-DAMPED SPRINGS FOR LOCOMOTION & STATE WEIGHTS =====
    // (C2 bell envelopes feed directly into single-stage bone critically-damped springs so
    //  punches & kicks reach exact full anime extension right on their peak beat with zero phase lag!)
    const stunW = springDamp(stunSp, rawStun, 12, safeDt);
    const roarW = springDamp(roarSp, rawRoar, 12, safeDt);
    const frostW = springDamp(frostSp, rawFrost, 12, safeDt);
    const frostWindW = springDamp(frostWindSp, rawFrostWind, 13, safeDt);
    const hurtW = springDamp(hurtSp, rawHurt, 18, safeDt);
    const rage = springDamp(rageSp, p2 ? 1 : 0, 6, safeDt);
    const airW = springDamp(airSp, effAirRaw, 18, safeDt);
    const landSquatW = springDamp(landSquatSp, rawLandSquat, 16, safeDt);
    const duckOutW = springDamp(duckOutSp, rawDuckOut, 15, safeDt);
    const localHopY = springDamp(localHopSp, rawLocalHop, 20, safeDt);
    const guardW = springDamp(guardSp, rawGuard, 16, safeDt);

    const jabLW = rawJabL;
    const crossLW = rawCrossL;
    const upperLW = rawUpperL;
    const windRW = rawWindR;
    const haymakerRW = rawHaymakerR;
    const kickChamberRW = rawKickChamberR;
    const roundKickRW = rawRoundKickR;
    const frontKickRW = rawFrontKickR;
    const axeRaiseRW = rawAxeRaiseR;
    const axeSlamRW = rawAxeSlamR;
    const tornadoKickRW = rawTornadoKickR;
    const leapCoilW = rawLeapCoil;
    const airRiseW = rawAirRise;
    const airDropWindW = rawAirDropWind;
    const diveKickW = rawDiveKick;
    const backHopW = rawBackHop;

    const strafeLean = springDamp(strafeSp, clamp(vRight / refMaxSpd, -1, 1), 13, safeDt);
    const turnBank = springDamp(turnBankSp, turnLead, 13, safeDt);

    // ===== 4. 360-DEGREE SPINNING KICK OVERLAY (SHORTEST-PATH SAFE, NEVER UNWINDS!) =====
    if (spinKey) {
      if (spinKey !== activeSpinKey) {
        activeSpinKey = spinKey;
        spinBase = Math.round(spinSp.x / TWO_PI) * TWO_PI;
      }
    } else {
      activeSpinKey = '';
    }
    const spinTarget = spinKey
      ? spinBase + TWO_PI * spinU
      : Math.round(spinSp.x / TWO_PI) * TWO_PI;
    let spinYaw = springDamp(spinSp, spinTarget, 38, safeDt, 54);
    // Seamlessly normalize exact full-turn multiples back to 0 once spin settles (zero visual jump)
    if (!spinKey && Math.abs(spinSp.v) < 0.08 && Math.abs(spinSp.x - spinTarget) < 0.03) {
      const kWrap = Math.round(spinSp.x / TWO_PI) * TWO_PI;
      if (kWrap !== 0) {
        spinSp.x -= kWrap;
        spinBase = 0;
        spinYaw = spinSp.x;
      }
    }

    // ===== 5. NON-SKATING SPEED-LOCKED SPRINT STRIDE PHASE =====
    const groundedFactor = 1 - smooth01((effAirRaw - 0.04) / 0.14);
    const kickSuppressRun = clamp(
      roundKickRW + frontKickRW + axeRaiseRW + axeSlamRW + tornadoKickRW + diveKickW + leapCoilW,
      0, 1
    );
    const rawRun = clamp(Math.max(moveSpeed / refMaxSpd, speedNorm * 0.96, lungeF * 0.85), 0, 1.35);
    const targetRun = rawRun * (1 - stunW * 0.85) * groundedFactor * (1 - kickSuppressRun * 0.85);
    const runVis = clamp(springDamp(runSp, targetRun, 14, safeDt), 0, 1.35);

    if (!initFlag) {
      const actualHorizSpd = Math.max(moveSpeed, speedNorm * refMaxSpd * 0.9);
      if (actualHorizSpd >= 0.18 && groundedFactor > 0.25 && kickSuppressRun < 0.72) {
        const strideCycleLen = 2.4 + 1.1 * clamp(actualHorizSpd / 9.2, 0, 1);
        runPh += (actualHorizSpd * safeDt / strideCycleLen) * TWO_PI;
      } else {
        const neutralPh = Math.round(runPh / Math.PI) * Math.PI;
        runPh += (neutralPh - runPh) * (1 - Math.exp(-safeDt * 10));
      }
      clock += safeDt * (2.0 + rage * 0.65);
    }

    const breath = Math.sin(clock);
    const sprintVis = clamp((runVis - 0.30) / 0.78, 0, 1);
    const step = Math.sin(runPh) * clamp(runVis, 0, 1.25);

    // ===== 6. COMBINED STRIKE WEIGHTS & ACTIVE STRIKE LIMB =====
    const rawLPunch = clamp(jabLW + crossLW + upperLW, 0, 1.15);
    const rawRPunch = clamp(haymakerRW, 0, 1.15);
    const rSpinKick = clamp(roundKickRW + tornadoKickRW, 0, 1.15);
    const rawRKick = clamp(
      roundKickRW + frontKickRW + axeSlamRW + tornadoKickRW + diveKickW,
      0, 1.2
    );
    const lPunchPeak = clamp(springDamp(punchVfxLSp, rawLPunch, 28, safeDt), 0, 1.15);
    const rPunchPeak = clamp(springDamp(punchVfxRSp, rawRPunch, 28, safeDt), 0, 1.15);
    const rKickPeak = clamp(springDamp(kickVfxRSp, rawRKick, 28, safeDt), 0, 1.2);
    const lKickPeak = 0;
    const anyKick = clamp(rawRKick + kickChamberRW * 0.5 + axeRaiseRW * 0.7 + airDropWindW * 0.6, 0, 1.15);
    const punchLunge = clamp(rawLPunch * 0.85 + rawRPunch, 0, 1.1);
    const combatArmW = clamp(guardW * 0.8 + windRW + rawRPunch + rawLPunch + anyKick * 0.9, 0, 1);

    // Determine live strike limb for getStrikeWorldPos(out)
    if (rKickPeak >= 0.18 && rKickPeak >= Math.max(rPunchPeak, lPunchPeak)) {
      activeStrike = 'footR';
    } else if (lPunchPeak >= 0.18 && lPunchPeak >= rPunchPeak) {
      activeStrike = 'handL';
    } else if (rPunchPeak >= 0.18) {
      activeStrike = 'handR';
    } else if (frostW > 0.35 && t >= 0.85 && t < 3.05) {
      activeStrike = 'mouth';
    } else {
      activeStrike = 'handR';
    }

    // ===== 7. TORSO, HEAD, JAW & DYNAMIC TURN BANKING / KICK COUNTERWEIGHT =====
    // (+Y twists RIGHT shoulder forward; -Y twists LEFT shoulder forward)
    const punchTwist = (
      -0.46 * windRW + 0.64 * haymakerRW
      - 0.44 * jabLW - 0.58 * crossLW - 0.48 * upperLW
      + 0.24 * roundKickRW + 0.22 * tornadoKickRW - 0.16 * frontKickRW
    );
    const twistSuppress = clamp(Math.abs(punchTwist) * 1.25 + anyKick * 0.9, 0, 0.92);
    const waistYaw = -0.22 * step * (1 - twistSuppress) + punchTwist * 0.38 + strafeLean * 0.10 - 0.08 * (1 - runVis) * (1 - combatArmW);
    const chestYaw = +0.46 * step * (1 - twistSuppress) + punchTwist * 0.62 + turnBank * 0.18 + 0.08 * (1 - runVis) * (1 - combatArmW);

    // Dynamic forward lean for sprint, punch lunge, dive-kick, axe-slam, and low evasive sprint-out!
    const sprintFactor = clamp(runVis, 0, 1.15) * (1 - stunW * 0.85);
    const genericAir = clamp(airW * (1 - clamp(airRiseW + airDropWindW + diveKickW + axeRaiseRW + tornadoKickRW + backHopW, 0, 1)), 0, 1);
    const frostGrounded = frostW * (1 - backHopW);
    const waistPitch = (
      0.20 * sprintFactor * (1 - punchLunge * 0.3)
      + 0.20 * punchLunge
      + 0.28 * leapCoilW
      + 0.34 * diveKickW
      + 0.26 * axeSlamRW
      + 0.24 * landSquatW
      + 0.18 * duckOutW
      + 0.28 * frostGrounded * (1 - frostWindW * 0.45)
      - 0.16 * axeRaiseRW
      - 0.14 * airDropWindW
      - 0.14 * frontKickRW
      - 0.12 * upperLW
      + 0.04 * Math.abs(step)
    );

    const frostRoarPitch = frostGrounded * (1 - frostWindW * 0.55) * 0.42;
    const bend = (
      0.12
      + (0.24 * sprintFactor + 0.12 * sprintVis) * (1 - punchLunge * 0.4)
      + 0.26 * punchLunge
      + 0.38 * stunW
      + frostRoarPitch
      - 0.22 * frostWindW
      - 0.24 * roarW
      + 0.30 * leapCoilW
      + 0.28 * diveKickW
      + 0.34 * axeSlamRW
      + 0.24 * landSquatW
      + 0.18 * duckOutW
      - 0.22 * upperLW
      - 0.20 * axeRaiseRW
      - 0.22 * airDropWindW
      - 0.18 * frontKickRW
      - 0.14 * rSpinKick
      + 0.14 * genericAir
    );

    // Kick counterweight lateral lean (lean torso away toward Left when whipping Right roundhouse/tornado kick!)
    const kickCounterRoll = -0.36 * rSpinKick - 0.14 * kickChamberRW;
    const strideRoll = -0.055 * step - turnBank * 0.09 - strafeLean * 0.075;

    // Deep agile athletic crouch (coiled jumps, superhero landings, low evasive ducks, boxed punches)
    const targetCrouch = clamp(
      0.14
      + 0.13 * sprintFactor
      + 0.20 * punchLunge
      + 0.62 * leapCoilW
      + 0.64 * landSquatW
      + 0.26 * duckOutW
      + 0.44 * stunW
      + 0.50 * frostGrounded
      - 0.10 * upperLW
      - 0.14 * rSpinKick
      - 0.12 * frontKickRW,
      0.04, 0.88
    );
    const crouch = springDamp(crouchSp, targetCrouch, 16, safeDt);

    // Subtle model root tilt during soaring jumps, dives, & spinning roundhouse kicks
    const targetTiltX = 0.18 * diveKickW - 0.12 * airDropWindW + 0.08 * airRiseW;
    const targetTiltZ = -0.14 * rSpinKick - 0.06 * turnBank * sprintVis;
    const rootTiltX = springDamp(rootTiltXSp, targetTiltX, 16, safeDt);
    const rootTiltZ = springDamp(rootTiltZSp, targetTiltZ, 16, safeDt);

    pose(waist, waistPitch, waistYaw, strideRoll + kickCounterRoll * 0.35, 18);
    pose(spine, bend * 0.34 + 0.020 * breath, punchTwist * 0.18 + turnBank * 0.08, stunW * 0.08 - turnBank * 0.065 - strafeLean * 0.05 + kickCounterRoll * 0.45, 18);
    if (spineMid) {
      pose(spineMid, bend * 0.30 + 0.018 * breath, punchTwist * 0.22 + turnBank * 0.08, -turnBank * 0.055 + kickCounterRoll * 0.42, 18);
    }
    pose(chest, bend * 0.36 + 0.022 * breath - 0.14 * hurtW, chestYaw, -turnBank * 0.08 - strafeLean * 0.045 + 0.08 * haymakerRW - 0.08 * crossLW + kickCounterRoll * 0.35, 18);

    // Counter-pitch neck & head so Sea King locks fierce predatory eye contact onto the hero!
    const headCounterUp = clamp(
      0.24 * sprintFactor + 0.22 * punchLunge + 0.32 * leapCoilW + 0.28 * landSquatW + 0.26 * diveKickW + 0.22 * axeSlamRW + 0.16 * duckOutW,
      0, 0.72
    );
    const frostRecoil = (frostW > 0.3 && t >= 0.92 && t < 3.02) ? Math.sin(t * 26) * 0.035 * frostW : 0;
    pose(neck, 0.08 + 0.24 * frostW - 0.14 * frostWindW - 0.28 * roarW - headCounterUp * 0.48 + frostRecoil, turnBank * 0.16 - punchTwist * 0.20, -turnBank * 0.04 - kickCounterRoll * 0.25, 18);
    pose(head, 0.08 + 0.14 * frostW - 0.10 * frostWindW + 0.14 * stunW - 0.20 * roarW - headCounterUp * 0.56 - frostRecoil * 0.7, 0.04 * Math.sin(clock * 0.65) + turnBank * 0.24 - punchTwist * 0.22, -turnBank * 0.05 - kickCounterRoll * 0.22, 18, 13.5);
    pose(jaw, 0.05 + 0.032 * breath + 0.48 * frostW * (1 - backHopW) + 0.36 * roarW + 0.22 * Math.max(rPunchPeak, lPunchPeak) + 0.28 * rKickPeak + Math.abs(frostRecoil) * 1.4, 0, 0, 20);

    // Dorsal back fins flutter dynamically during sprints, jumps, kicks, and roars
    const finEnergy = 0.07 * Math.sin(clock * 1.4 + 0.8) + 0.22 * roarW + 0.16 * frostWindW + 0.16 * airW + 0.14 * rKickPeak;
    if (backFinC1) pose(backFinC1, -0.06 - finEnergy * 0.55, 0, 0, 14);
    if (backFinC2) pose(backFinC2, -0.04 - finEnergy * 0.75, 0, 0, 14);

    // Clenched fist factor: razor-tight fists in sprint, jumps, & strikes; open roaring claws in frost breath/roar!
    const sprintClench = smooth01((runVis - 0.12) / 0.28);
    const rawClench = clamp(
      (0.28 + 0.72 * sprintClench + 0.88 * clamp(combatArmW + airW + leapCoilW, 0, 1))
      * (1 - frostW * 0.82 * (1 - backHopW) - roarW * 0.48),
      0.08, 1.0
    );
    const fistClench = springDamp(fistClenchSp, rawClench, 18, safeDt);

    // ===== 8. LIMB KINEMATICS (LEGS, ARMS, FINGERS, FINS & COMPACT MACH VFX) =====
    for (const limb of sides) {
      const s = limb.sign; // -1 = Right, +1 = Left
      const isR = s < 0;

      // --- A. ATHLETIC SPRINTER + BOXER STANCE + ANIME KICK & JUMP LEGS ---
      // Phase shifted pi between R and L for natural contralateral sprint
      const sPhase = runPh + (isR ? Math.PI : 0);
      const sw = Math.sin(sPhase) * clamp(runVis, 0, 1.25);
      const highKneeLift = Math.max(0, Math.cos(sPhase)) * clamp(runVis, 0, 1.25);
      const rearDrive = Math.max(0, -sw);
      const strafeRoll = strafeLean * 0.095;

      // Base grounded running + athletic stance angles
      let thX = -0.62 * sw - crouch - 0.42 * highKneeLift + 0.14 * rearDrive;
      let thY = 0.10 * s + strafeLean * 0.08;
      let thZ = (0.15 + 0.12 * frostW * (1 - backHopW) + 0.10 * landSquatW) * s + strafeRoll;
      let knX = 2.0 * crouch + 1.18 * highKneeLift + 0.46 * rearDrive;
      let anX = 0.42 * sw - crouch - 0.24 * highKneeLift + 0.34 * rearDrive;
      let anZ = -0.13 * s - strafeRoll * 0.85;
      let toeX = -0.18 * rearDrive + 0.12 * highKneeLift;

      // Boxer lunge footwork during punches
      if (isR) {
        thX += 0.24 * haymakerRW - 0.16 * windRW - 0.18 * lPunchPeak;
        anX += -0.12 * haymakerRW;
      } else {
        thX += -0.26 * haymakerRW + 0.20 * lPunchPeak;
        anX += 0.12 * haymakerRW;
      }

      // Generic airborne jump/vault + ice_meteors soaring leap + agile frost back-hop
      const jumpPoseW = clamp(genericAir + airRiseW + backHopW * 0.85, 0, 1.1);
      if (jumpPoseW > 0.005) {
        if (isR) {
          // Trailing dynamic athletic leg in mid-air (coiled back & bent slightly)
          thX = thX * (1 - jumpPoseW) + (0.36 * genericAir - 0.58 * airRiseW + 0.32 * backHopW) * jumpPoseW;
          knX = knX * (1 - jumpPoseW) + (0.72 * genericAir + 1.38 * airRiseW + 0.92 * backHopW) * jumpPoseW;
          anX = anX * (1 - jumpPoseW) + 0.34 * jumpPoseW;
        } else {
          // Lead knee tucked high & sharp like a classic anime martial leap!
          thX = thX * (1 - jumpPoseW) + (-1.18 * jumpPoseW);
          knX = knX * (1 - jumpPoseW) + (1.76 * jumpPoseW);
          anX = anX * (1 - jumpPoseW) + 0.30 * jumpPoseW;
        }
      }

      // Specialized Kick & Aerial Dive-Kick Kinematics!
      if (isR) {
        // RIGHT LEG = PRIMARY STRIKING LEG
        // 1. High Kick Chamber (pre-extension snap!)
        if (kickChamberRW > 0.005) {
          const w = clamp(kickChamberRW, 0, 1);
          thX += (-1.28 - thX) * w;
          thZ += (-0.42 - thZ) * w;
          knX += (1.58 - knX) * w;
          anX += (0.28 - anX) * w;
        }
        // 2. Explosive Spinning Roundhouse & Tornado Kick (chest/head-high 1.32..1.52m straight toward target!)
        if (rSpinKick > 0.005) {
          const w = clamp(rSpinKick, 0, 1);
          const targetThX = -1.94 - 0.12 * tornadoKickRW;
          const targetThZ = -0.34;
          thX += (targetThX - thX) * w;
          thY += (-0.36 - thY) * w;
          thZ += (targetThZ - thZ) * w;
          knX += (0.05 - knX) * w;
          anX += (0.46 - anX) * w;
          toeX += (0.28 - toeX) * w;
        }
        // 3. Driving Front Push-Kick (Mae-geri: straight high spear thrust!)
        if (frontKickRW > 0.005) {
          const w = clamp(frontKickRW, 0, 1);
          thX += (-1.70 - thX) * w;
          thZ += (-0.08 - thZ) * w;
          knX += (0.05 - knX) * w;
          anX += (-0.24 - anX) * w;
        }
        // 4. Jumping Axe-Kick Overhead Raise -> Guillotine Downward Slam
        if (axeRaiseRW > 0.005) {
          const w = clamp(axeRaiseRW, 0, 1);
          thX += (-2.30 - thX) * w;
          thZ += (-0.16 - thZ) * w;
          knX += (0.14 - knX) * w;
          anX += (0.20 - anX) * w;
        }
        if (axeSlamRW > 0.005) {
          const w = clamp(axeSlamRW, 0, 1);
          thX += (-0.42 - thX) * w;
          thZ += (-0.10 - thZ) * w;
          knX += (0.12 - knX) * w;
          anX += (-0.26 - anX) * w;
        }
        // 5. Ice Meteors Mid-Air Coiled Dropkick Windup -> Diving Meteor Heel-Kick Slam!
        if (airDropWindW > 0.005) {
          const w = clamp(airDropWindW, 0, 1);
          thX += (-2.02 - thX) * w;
          thZ += (-0.18 - thZ) * w;
          knX += (0.38 - knX) * w;
          anX += (0.22 - anX) * w;
        }
        if (diveKickW > 0.005) {
          const w = clamp(diveKickW, 0, 1);
          thX += (-1.12 - thX) * w;
          thZ += (-0.12 - thZ) * w;
          knX += (0.06 - knX) * w;
          anX += (-0.28 - anX) * w;
        }
      } else {
        // LEFT LEG = SOLID GROUNDED PIVOT DURING STANDING KICKS, TUCKED ATHLETIC LEG IN AIRBORNE KICKS!
        const standKickPivot = clamp(roundKickRW + frontKickRW + kickChamberRW * 0.6, 0, 1);
        if (standKickPivot > 0.005) {
          thX += (-0.18 - thX) * standKickPivot;
          thZ += (0.12 - thZ) * standKickPivot;
          knX += (0.28 - knX) * standKickPivot;
          anX += (-0.10 - anX) * standKickPivot;
        }
        const airKickTuck = clamp(tornadoKickRW + axeRaiseRW + airDropWindW, 0, 1);
        if (airKickTuck > 0.005) {
          thX += (-1.08 - thX) * airKickTuck;
          knX += (1.72 - knX) * airKickTuck;
          anX += (0.30 - anX) * airKickTuck;
        }
        if (diveKickW > 0.005) {
          const w = clamp(diveKickW, 0, 1);
          thX += (0.34 - thX) * w;
          knX += (1.18 - knX) * w;
          anX += (0.34 - anX) * w;
        }
      }

      // Safety clamp: NEVER hyperextend the knee forward!
      knX = clamp(knX, 0.04, 2.35);

      pose(limb.thigh, thX, thY, thZ, 28);
      pose(limb.knee, knX, 0, 0, 30);
      pose(limb.ankle, anX, 0, anZ, 26);
      if (limb.toeTip) pose(limb.toeTip, toeX, 0, 0, 24);

      // --- B. BOXER-SPRINTER PUMPING ARMS + PUNCH COMBOS + KICK BALANCE GUARDS ---
      const runArmW = clamp(runVis, 0, 1.15) * (1 - combatArmW * 0.90) * (1 - frostW) * (1 - roarW) * (1 - stunW) * (1 - airW * 0.75);
      // Contralateral arm pump: swings smoothly front & back opposite the legs with ~85 deg bent elbows!
      const armSwing = 0.88 * sw * (1 - combatArmW * 0.90) * (1 - airW * 0.75) + 0.04 * breath;

      let clY = 0;
      let clZ = 0;
      let shX = -0.16 + 0.14 * runArmW + armSwing + 0.30 * stunW + 0.18 * frostWindW;
      let shY = -s * (0.09 + 0.08 * runArmW + 0.18 * frostWindW);
      let shZ = s * (-1.24 + 0.08 * rage + 0.09 * runArmW + 0.14 * frostW * (1 - backHopW) + 0.36 * frostWindW + 1.18 * roarW);
      // ~85 deg (1.52 rad) crisp pumping elbows in sprint; relaxed guard in idle
      let elY = -s * (0.86 + 0.68 * runArmW + 0.12 * Math.max(0, -sw) * runArmW + 0.08 * breath - 0.34 * stunW - 0.18 * frostWindW);
      let elZ = -s * 0.20;

      // Active tight boxer jaw/ribs guard whenever fighting and this arm is not actively punching
      const selfPunch = isR ? clamp(windRW + rawRPunch, 0, 1) : clamp(rawLPunch, 0, 1);
      const guardHold = clamp(guardW + rSpinKick * 0.85 + kickChamberRW * 0.6, 0, 1) * (1 - selfPunch);
      shX += 0.24 * guardHold;
      shY += -s * 0.20 * guardHold;
      shZ += s * 0.18 * guardHold;
      elY += -s * 0.88 * guardHold;

      // Coiled spring crouch arms swept back before leaping; hawk-wings swept back during diving meteor kick!
      const sweepBack = clamp(leapCoilW + diveKickW * 0.95 + axeSlamRW * 0.65, 0, 1.1);
      shX += 0.76 * sweepBack;
      shZ += s * 0.34 * sweepBack;
      elY += s * 0.32 * sweepBack;

      // Dynamic aerial balance arms during leaps & mid-air windup
      const airBal = clamp(genericAir + airRiseW + airDropWindW * 0.75 + axeRaiseRW * 0.7 + backHopW * 0.65, 0, 1.1);
      if (airBal > 0.005) {
        shX += (isR ? -0.45 : 0.35) * airBal;
        shZ += s * 0.56 * airBal;
        elY += -s * 0.28 * airBal;
      }

      // Superhero landing brace (right hand braces low, left arm sweeps out for dramatic poise)
      if (landSquatW > 0.005) {
        shX += (isR ? -0.62 : 0.42) * landSquatW;
        shZ += s * (isR ? 0.14 : 0.48) * landSquatW;
        elY += (isR ? -0.48 : -0.35) * landSquatW * -s;
      }

      if (isR) {
        // RIGHT ARM: Coiled Windup -> Explosive Right Straight Haymaker!
        clY += -0.18 * windRW + 0.28 * haymakerRW;
        clZ += 0.12 * haymakerRW;
        shX += 0.72 * windRW;
        shY += -0.28 * windRW;
        shZ += -0.22 * windRW;
        elY += 0.70 * windRW;

        // Straight Haymaker: full straight arm blasting forward through target!
        shX += -1.50 * haymakerRW;
        shY += 0.12 * haymakerRW;
        shZ += -0.04 * haymakerRW;
        elY += -0.84 * haymakerRW;
        elZ += -0.14 * haymakerRW;

        // Tight chin guard when Left arm throws Jab / Cross / Uppercut
        shX += 0.58 * rawLPunch;
        shY += 0.22 * rawLPunch;
        elY += 0.84 * rawLPunch;

        // Martial balance during front push-kick
        shX += 0.45 * frontKickRW;
        shZ += -0.22 * frontKickRW;
      } else {
        // LEFT ARM: Aiming Guard -> Snappy Left Jab -> Heavy Left Cross -> Rising Anime Uppercut!
        clY += -0.22 * jabLW - 0.28 * crossLW - 0.20 * upperLW;
        clZ += -0.16 * upperLW;

        // Forward aiming guard during right windup
        shX += -0.46 * windRW;
        shY += -0.16 * windRW;
        shZ += 0.20 * windRW;
        elY += -0.26 * windRW;

        // Tight ribs/jaw recoil guard when Right arm fires Haymaker
        shX += 0.64 * haymakerRW;
        shY += -0.22 * haymakerRW;
        elY += -0.88 * haymakerRW;

        // Snappy Left Jab (straight razor snap!)
        shX += -1.44 * jabLW;
        shY += -0.06 * jabLW;
        shZ += 0.04 * jabLW;
        elY += 0.84 * jabLW;
        elZ += 0.12 * jabLW;

        // Heavy Left Cross (full hip/shoulder torque!)
        shX += -1.50 * crossLW;
        shY += -0.16 * crossLW;
        shZ += 0.10 * crossLW;
        elY += 0.84 * crossLW;
        elZ += 0.14 * crossLW;

        // Explosive Left Rising Uppercut (bent power elbow scooping upward!)
        shX += -1.72 * upperLW;
        shY += -0.24 * upperLW;
        shZ += 0.24 * upperLW;
        elY += 0.18 * upperLW;

        // Martial guard during front kick
        shX += -0.32 * frontKickRW;
        elY += -0.45 * frontKickRW;
      }

      if (limb.clavicle) pose(limb.clavicle, 0, clY, clZ, 24);
      pose(limb.shoulder, shX, shY, shZ, 28, 15.2);
      pose(limb.elbow, 0, elY, elZ, 30);
      pose(limb.wrist, 0.10 * s, -0.08 * s, 0.08 * s, 24);

      // Curl ALL 3 phalanges of all 4 fingers + 3 thumb phalanges into clenched fist!
      for (const finger of limb.fingers) {
        poseDirect(finger[0], 0, 0, -s * (0.20 + 1.35 * fistClench));
        poseDirect(finger[1], 0, 0, -s * (0.22 + 1.38 * fistClench));
        poseDirect(finger[2], 0, 0, -s * (0.18 + 1.27 * fistClench));
      }
      poseDirect(limb.thumb[0], -0.45 * fistClench, s * 0.65 * fistClench, s * 0.35 * fistClench);
      poseDirect(limb.thumb[1], -0.25 * fistClench, s * 0.85 * fistClench, s * 0.30 * fistClench);
      poseDirect(limb.thumb[2], -0.20 * fistClench, s * 0.80 * fistClench, s * 0.25 * fistClench);

      // Side back-fins flutter with combat energy
      const sideFinY = s * (0.065 * Math.sin(clock + 1.3) + 0.24 * roarW + 0.18 * frostWindW + 0.14 * (rPunchPeak + lPunchPeak + rKickPeak) + 0.14 * airW);
      pose(limb.fin, 0, sideFinY, 0, 15);
      if (limb.finTip) pose(limb.finTip, 0, sideFinY * 1.15, 0, 13);

      // --- C. COMPACT 2.35m BONE-ANCHORED FIST MACH-CONE VFX ---
      const pPeak = isR ? rPunchPeak : lPunchPeak;
      const fAura = limb.fistAura;
      if (pPeak > 0.30) {
        const u = clamp((pPeak - 0.30) / 0.70, 0, 1);
        const sPop = fAura.baseScale * (0.76 + 0.36 * u);
        fAura.group.visible = true;
        fAura.group.scale.setScalar(sPop);
        fAura.coneMesh.scale.set(0.84 + 0.24 * u, 0.78 + 0.42 * u, 0.84 + 0.24 * u);
        const rIn = 0.80 + 0.36 * u;
        const rOut = 0.72 + 0.50 * u;
        fAura.ringInnerMesh.scale.set(rIn, 1, rIn);
        fAura.ringOuterMesh.scale.set(rOut, 1, rOut);
        fAura.ringInnerMesh.rotation.y = clock * 8.5 * s;
        fAura.ringOuterMesh.rotation.y = -clock * 6.5 * s;
        fAura.coreMesh.scale.setScalar(0.68 + 0.40 * u);
        fAura.coneMat.opacity = 0.36 * u;
        fAura.ringInnerMat.opacity = 0.54 * u;
        fAura.ringOuterMat.opacity = 0.42 * u;
        fAura.coreMat.opacity = 0.32 * u;
      } else {
        fAura.group.visible = false;
        fAura.coneMat.opacity = 0;
        fAura.ringInnerMat.opacity = 0;
        fAura.ringOuterMat.opacity = 0;
        fAura.coreMat.opacity = 0;
      }

      // --- D. COMPACT 2.35m BONE-ANCHORED KICK / SHIN MACH-CONE & CRESCENT ARC VFX ---
      const kPeak = isR ? rKickPeak : lKickPeak;
      const kAura = limb.kickAura;
      if (kPeak > 0.26) {
        const u = clamp((kPeak - 0.26) / 0.74, 0, 1);
        const sPop = kAura.baseScale * (0.78 + 0.34 * u);
        kAura.group.visible = true;
        kAura.group.scale.setScalar(sPop);
        // Orient crescent arc along horizontal sweep (roundhouse/tornado) OR vertical slice (axe/front/dive)
        if (kickArcMode === 1) {
          kAura.arcPivot.rotation.set(0, Math.PI * 0.5, -Math.PI * 0.42);
        } else {
          kAura.arcPivot.rotation.set(Math.PI * 0.5, 0, -Math.PI * 0.25 + clock * 1.4 * s);
        }
        const arcScale = 0.84 + 0.32 * u;
        kAura.arcMesh.scale.set(arcScale, arcScale, 1);
        kAura.arcCoreMesh.scale.set(arcScale * 1.02, arcScale * 1.02, 1);
        kAura.kConeMesh.scale.set(0.84 + 0.24 * u, 0.78 + 0.38 * u, 0.84 + 0.24 * u);
        const rFoot = 0.78 + 0.42 * u;
        kAura.kRingMesh.scale.set(rFoot, 1, rFoot);
        kAura.kRingMesh.rotation.y = clock * 7.8 * s;
        kAura.kArcMat.opacity = 0.78 * u;
        kAura.kArcCoreMat.opacity = 0.92 * u;
        kAura.kConeMat.opacity = 0.44 * u;
        kAura.kRingMat.opacity = 0.58 * u;
      } else {
        kAura.group.visible = false;
        kAura.kArcMat.opacity = 0;
        kAura.kArcCoreMat.opacity = 0;
        kAura.kConeMat.opacity = 0;
        kAura.kRingMat.opacity = 0;
      }
    }

    // ===== 9. APPLY MODEL SPIN/TILT + AIRBORNE-SAFE CRITICALLY-DAMPED FLOOR PINNING =====
    model.rotation.set(rootTiltX, spinYaw, rootTiltZ, 'YXZ');
    model.position.y = 0;
    boss.root.updateMatrixWorld(true);

    const ankleRY = sides[0].ankle.bone.getWorldPosition(foot).y;
    const ankleLY = sides[1].ankle.bone.getWorldPosition(foot).y;
    const rawPinOffset = restAnkle + boss.root.position.y - Math.min(ankleRY, ankleLY);
    const safePinOffset = Number.isFinite(rawPinOffset) ? rawPinOffset : 0;
    // Smoothly release floor-pinning when airborne so mid-air tucked knees never get dragged down!
    const airPinRelease = smooth01((Math.max(bossAir, localHopY) - 0.03) / 0.14);
    const targetModelY = safePinOffset * (1 - airPinRelease) + localHopY;
    const pinnedY = springDamp(pinYSp, targetModelY, 22, safeDt);
    model.position.y = Number.isFinite(pinnedY) ? pinnedY : 0;
    model.updateMatrixWorld(true);

    // ===== 10. COMPACT 2.35m FROST BREATH STREAM =====
    stream.visible = !!rawFrost && t >= 0.92 && t < 3.02;
    if (stream.visible) {
      boss.root.worldToLocal(mouth.getWorldPosition(v));
      v.z += 0.10;
      tip.set(0, 1.48, 7.2);
      stream.position.lerpVectors(v, tip, 0.5);
      tip.sub(v);
      const len = Math.max(0.1, tip.length());
      const width = 1 + 0.08 * Math.sin(t * 28);
      stream.scale.set(width, len, width);
      stream.quaternion.setFromUnitVectors(up, tip.multiplyScalar(1 / len));
    }

    // ===== 11. UPDATE ZERO-ALLOCATION MOTION DEBUG SNAPSHOT =====
    motionDebug.height = SEA_KING_HEIGHT;
    motionDebug.punchW = clamp(Math.max(rPunchPeak, lPunchPeak), 0, 1.2);
    motionDebug.kickW = clamp(Math.max(rKickPeak, lKickPeak), 0, 1.2);
    motionDebug.jumpW = clamp(Math.max(airW, localHopY), 0, 1.2);
    motionDebug.runW = clamp(runVis, 0, 1.35);
    motionDebug.spinYaw = finite(spinYaw, 0);
  }

  function update(dt, arg2) {
    // Supports update(dt), update(dt, elapsedTime), AND update(0, true) initial pose snap!
    applyUpdate(dt, arg2 === true);
  }

  function getMouthWorldPos(out) {
    const dst = out || new T.Vector3();
    mouth.getWorldPosition(dst);
    if (!Number.isFinite(dst.x) || !Number.isFinite(dst.y) || !Number.isFinite(dst.z)) {
      dst.set(finite(boss.pos?.x, 0), finite(boss.pos?.y, 0) + 1.55, finite(boss.pos?.z, 0));
    }
    return dst;
  }

  function getStrikeWorldPos(out) {
    const dst = out || new T.Vector3();
    let srcBone = strikeHandR;
    if (activeStrike === 'handL') srcBone = strikeHandL;
    else if (activeStrike === 'footR') srcBone = strikeFootR;
    else if (activeStrike === 'footL') srcBone = strikeFootL;
    else if (activeStrike === 'mouth') srcBone = mouth;
    srcBone.getWorldPosition(dst);
    if (!Number.isFinite(dst.x) || !Number.isFinite(dst.y) || !Number.isFinite(dst.z)) {
      dst.set(finite(boss.pos?.x, 0), finite(boss.pos?.y, 0) + 1.25, finite(boss.pos?.z, 0));
    }
    return dst;
  }

  function getMotionDebug() {
    return motionDebug;
  }

  boss.root.add(model, stream);
  applyUpdate(0, true);

  return {
    root: model,
    model,
    stream,
    materials: [...materials],
    update,
    getMouthWorldPos,
    getStrikeWorldPos,
    getMotionDebug,
    dispose() {
      disposeSeaKingAsset(model);
      disposeSeaKingAsset(stream);
      for (const a of fistAuras) {
        a.group.removeFromParent();
        a.coneMat.dispose();
        a.ringInnerMat.dispose();
        a.ringOuterMat.dispose();
        a.coreMat.dispose();
      }
      for (const k of kickAuras) {
        k.group.removeFromParent();
        k.kArcMat.dispose();
        k.kArcCoreMat.dispose();
        k.kConeMat.dispose();
        k.kRingMat.dispose();
      }
      fistConeGeo.dispose();
      fistRingInnerGeo.dispose();
      fistRingOuterGeo.dispose();
      fistCoreGeo.dispose();
      kickArcGeo.dispose();
      kickArcCoreGeo.dispose();
      kickConeGeo.dispose();
      kickRingGeo.dispose();
      model.removeFromParent();
      stream.removeFromParent();
    }
  };
}
