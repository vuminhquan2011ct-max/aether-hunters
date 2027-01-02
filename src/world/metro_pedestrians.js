// Thành Phố Aether — Streamed Living City Citizens / Pedestrians (<= 5 InstancedMeshes, 0-GC update)
// Strolls sidewalks, Hero Plaza & crosswalk approaches, pauses neatly at curbs during cross traffic,
// gently sidesteps the player, hides cleanly beyond 240m, and opens colorful umbrellas when rain > 0.15!

import { mergeStaticParts } from './world_map.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Sculpted modern city citizen primitives (local +Z = walking forward, y = 0 at soles)
function buildCitizenGeometries(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 8);
  const sph = new T.IcosahedronGeometry(0.5, 1);
  const cone = new T.ConeGeometry(0.5, 1, 8);

  // 1. Head + neck + modern layered hair silhouette (pivot at base of neck y=0 -> mounted at y=1.34)
  const headParts = [
    { geo: cyl, pos: [0, 0.05, 0], scale: [0.10, 0.11, 0.10], color: 0xf4cfb4 },
    { geo: sph, pos: [0, 0.20, 0.01], scale: [0.22, 0.25, 0.23], color: 0xf8d8be },
    // Layered anime-modern hair crown + back hair + subtle bangs
    { geo: sph, pos: [0, 0.25, -0.02], scale: [0.245, 0.22, 0.255], color: 0x2c2832 },
    { geo: box, pos: [0, 0.15, -0.08], scale: [0.22, 0.17, 0.11], color: 0x2c2832 },
    { geo: box, pos: [0, 0.27, 0.09], scale: [0.20, 0.06, 0.07], color: 0x2c2832 },
  ];
  const headGeo = mergeStaticParts(T, headParts, true);

  // 2. Sculpted modern jacket/coat torso + shoulders + sleeves + light shirt collar (pivot at hip y=0 -> mounted at y=0.80)
  // Neutral bright base on jacket so per-instance color tints outerwear naturally!
  const torsoParts = [
    { geo: box, pos: [0, 0.28, 0], scale: [0.38, 0.54, 0.21], color: 0xf4f4f6 },
    { geo: box, pos: [0, 0.51, 0], scale: [0.44, 0.12, 0.22], color: 0xf0f0f4 },
    // Shirt collar V-accent
    { geo: box, pos: [0, 0.54, 0.08], scale: [0.14, 0.11, 0.08], color: 0xffffff },
    // Coat hem / waist flare
    { geo: box, pos: [0, 0.03, 0], scale: [0.40, 0.14, 0.23], color: 0xe6e6ec },
    // Natural relaxed arms at sides
    { geo: cyl, pos: [-0.25, 0.26, 0.01], scale: [0.105, 0.46, 0.105], rot: [0.06, 0, 0.08], color: 0xededf2 },
    { geo: cyl, pos: [0.25, 0.26, 0.01], scale: [0.105, 0.46, 0.105], rot: [-0.06, 0, -0.08], color: 0xededf2 },
    // Hands
    { geo: sph, pos: [-0.27, 0.02, 0.03], scale: [0.085, 0.09, 0.085], color: 0xd8bda6 },
    { geo: sph, pos: [0.27, 0.02, -0.01], scale: [0.085, 0.09, 0.085], color: 0xd8bda6 },
  ];
  const torsoGeo = mergeStaticParts(T, torsoParts, true);

  // 3. Single leg (thigh + calf + shoe), pivoting cleanly at hip y=0 (mounted at hip y=0.82, x=±0.10)
  // Instanced at 2x count so left & right legs swing smoothly in opposite phase in ONE draw call!
  const legParts = [
    { geo: cyl, pos: [0, -0.22, 0], scale: [0.13, 0.44, 0.14], color: 0xdce0e8 },
    { geo: cyl, pos: [0, -0.58, -0.01], scale: [0.105, 0.38, 0.11], color: 0xcfd4de },
    { geo: box, pos: [0, -0.78, 0.04], scale: [0.115, 0.09, 0.22], color: 0x383d48 },
  ];
  const legGeo = mergeStaticParts(T, legParts, true);

  // 4. Sculpted commuter bag / briefcase / tote (mounted at citizen's right hand/side)
  const bagParts = [
    { geo: box, pos: [0, 0, 0], scale: [0.11, 0.30, 0.38], color: 0xf2f2f2 },
    { geo: box, pos: [0, 0.18, 0], scale: [0.04, 0.08, 0.16], color: 0xb8a278 },
    { geo: box, pos: [0.058, 0.04, 0], scale: [0.02, 0.05, 0.12], color: 0xdfc478 },
  ];
  const bagGeo = mergeStaticParts(T, bagParts, true);

  // 5. Modern City Umbrella (curved shaft + handle + 8-panel canopy dome + tip finial, pivot at handle grip y=0)
  const umbParts = [
    { geo: cyl, pos: [0, 0.36, 0], scale: [0.024, 0.80, 0.024], color: 0x353c48 },
    { geo: box, pos: [0, -0.04, -0.03], scale: [0.032, 0.08, 0.08], color: 0x5c3e2a },
    { geo: cone, pos: [0, 0.66, 0], scale: [1.12, 0.28, 1.12], color: 0xffffff },
    { geo: cyl, pos: [0, 0.82, 0], scale: [0.022, 0.09, 0.022], color: 0xd0d6de },
  ];
  const umbGeo = mergeStaticParts(T, umbParts, true);

  box.dispose();
  cyl.dispose();
  sph.dispose();
  cone.dispose();
  return { headGeo, torsoGeo, legGeo, bagGeo, umbGeo };
}

const JACKET_PALETTE = [
  0x263b5c, // navy trench
  0xd8cbb8, // camel/cream coat
  0x8c2c3c, // burgundy cardigan
  0x343a46, // charcoal suit
  0x3c6252, // olive parka
  0x4c82b8, // sky denim jacket
  0xd98aa8, // sakura pastel coat
  0xc89242, // autumn mustard
  0xe8ecf2, // ivory hoodie
  0x5e4a7a, // twilight plum
  0x2c6e78, // teal windbreaker
  0x9a5c44, // chestnut blazer
];

const PANTS_PALETTE = [
  0x242a36, 0x323b4a, 0x3a4860, 0x4a433d, 0x2d323c, 0x565d68,
];

const BAG_PALETTE = [
  0x4a3426, 0x262a34, 0x8c5a38, 0x2c425c, 0x72323e, 0xb89668,
];

const UMBRELLA_PALETTE = [
  0xeef7ff, // classic Japanese clear-vinyl white
  0xff88b4, // sakura pink
  0x48a8f0, // cobalt sky
  0xffd24a, // sunny yellow
  0xd8465a, // crimson rose
  0x5ad4b0, // mint teal
  0xb48eff, // soft lavender
  0xf2f6fa, // clear vinyl silver
];

const HEAD_TINTS = [0xffffff, 0xf6ece6, 0xefe3da, 0xfff5ee, 0xe8dad2];

export function createMetroPedestrians({
  THREE: T,
  metroRoot,
  pitch = 64,
  roadHW = 7,
  mainHW = 22,
  plazaR = 90,
  groundY = null, // accepted for API parity; metroRoot sits at city.y
  quality = 2,
}) {
  void groundY;
  const count = quality >= 2 ? 144 : quality === 1 ? 96 : 64;
  const rng = makeRng(452026);
  const { headGeo, torsoGeo, legGeo, bagGeo, umbGeo } = buildCitizenGeometries(T);

  const headMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 });
  const torsoMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
  const legMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
  const bagMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 });
  const umbMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.30,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
    side: T.DoubleSide,
  });

  // Exactly 5 InstancedMeshes — ALL added to metroRoot at build time before stats.meshes!
  const heads = new T.InstancedMesh(headGeo, headMat, count);
  const torsos = new T.InstancedMesh(torsoGeo, torsoMat, count);
  const legs = new T.InstancedMesh(legGeo, legMat, count * 2);
  const bags = new T.InstancedMesh(bagGeo, bagMat, count);
  const umbrellas = new T.InstancedMesh(umbGeo, umbMat, count);

  heads.name = 'metro_ped_heads';
  torsos.name = 'metro_ped_torsos';
  legs.name = 'metro_ped_legs';
  bags.name = 'metro_ped_bags';
  umbrellas.name = 'metro_ped_umbrellas';

  const allMeshes = [heads, torsos, legs, bags, umbrellas];
  for (let i = 0; i < allMeshes.length; i++) {
    allMeshes[i].frustumCulled = false;
    allMeshes[i].castShadow = false;
    allMeshes[i].receiveShadow = false;
  }

  // Citizen state table (zero per-frame object allocations)
  // role: 0 = Hero Plaza stroller, 1 = Main Blvd sidewalk, 2 = Crosswalk crosser (main blvd), 3 = Side-street sidewalk
  const peds = new Array(count);
  const plazaN = Math.round(count * 0.24);
  const mainSwN = Math.round(count * 0.44);
  const crossN = Math.round(count * 0.14);

  const mainWalkOffset = mainHW + 3.1; // clean sidewalk center along main boulevards
  const sideWalkOffset = roadHW + 2.4; // clean sidewalk center along side streets
  const crossIntersections = [-256, -192, -128, 128, 192, 256, 320, -320];

  for (let i = 0; i < count; i++) {
    let role = 3;
    if (i < plazaN) role = 0;
    else if (i < plazaN + mainSwN) role = 1;
    else if (i < plazaN + mainSwN + crossN) role = 2;

    const scale = 0.90 + rng() * 0.18;
    const speed = 1.25 + rng() * 0.65;
    const phase = rng() * Math.PI * 2;
    const hasBag = rng() < 0.72 ? 1 : 0;
    const bagSide = rng() < 0.5 ? 1 : -1;
    const umbDelay = (i % 9) * 0.09;

    const c = {
      role,
      x: 0,
      z: 0,
      yaw: 0,
      dir: rng() < 0.5 ? 1 : -1,
      axis: (i & 1) === 0 ? 0 : 1, // 0 = walks along Z, 1 = walks along X
      laneFixed: 0,
      crossCoord: 0,
      radius: 0,
      angle: 0,
      speed,
      curSpeed: speed,
      walkPhase: phase,
      scale,
      sidestep: 0,
      hasBag,
      bagSide,
      umbOpen: 0,
      umbDelay,
      headHex: HEAD_TINTS[i % HEAD_TINTS.length],
      torsoHex: JACKET_PALETTE[Math.floor(rng() * JACKET_PALETTE.length)],
      legHex: PANTS_PALETTE[Math.floor(rng() * PANTS_PALETTE.length)],
      bagHex: BAG_PALETTE[Math.floor(rng() * BAG_PALETTE.length)],
      umbHex: UMBRELLA_PALETTE[Math.floor(rng() * UMBRELLA_PALETTE.length)],
    };

    if (role === 0) {
      // Hero Plaza ring stroll (clear of r=15 spire pool, r=35 benches, r=66 pylons)
      const bands = [22.5, 27.5, 42.5, 48.0, 56.5, 73.5, 81.0];
      c.radius = bands[i % bands.length] + (rng() - 0.5) * 2.2;
      c.angle = rng() * Math.PI * 2;
      c.x = Math.cos(c.angle) * c.radius;
      c.z = Math.sin(c.angle) * c.radius;
      c.yaw = Math.atan2(-Math.sin(c.angle) * c.dir, Math.cos(c.angle) * c.dir);
    } else if (role === 1) {
      // Main boulevard sidewalk stroller (stays clear of plaza center r<94, dense near downtown core!)
      const side = rng() < 0.5 ? 1 : -1;
      c.laneFixed = side * (mainWalkOffset + (rng() - 0.5) * 1.9);
      const nearBias = rng() < 0.65 ? (98 + rng() * 145) : (240 + rng() * 190);
      let s = (rng() < 0.5 ? 1 : -1) * nearBias;
      // Avoid east Ignis keep-out beyond x=580
      if (c.axis === 1 && s > 520) s = -s;
      if (c.axis === 0) { c.x = c.laneFixed; c.z = s; }
      else { c.x = s; c.z = c.laneFixed; }
      c.yaw = c.axis === 0 ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    } else if (role === 2) {
      // Main boulevard zebra crosswalk walker (waits on curb during green traffic, crosses on red!)
      const inter = crossIntersections[i % 6];
      const zebraSide = rng() < 0.5 ? 1 : -1;
      c.crossCoord = inter + zebraSide * (roadHW + 2.5);
      // Starts neatly on sidewalk edge or mid-crossing
      const lateral = (rng() < 0.5 ? 1 : -1) * (mainHW + 1.8 + rng() * 2.2);
      c.laneFixed = c.crossCoord;
      if (c.axis === 0) {
        // Boulevard runs Z; pedestrian crosses X across the boulevard!
        c.x = lateral;
        c.z = c.crossCoord;
        c.dir = lateral > 0 ? -1 : 1;
        c.yaw = c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        // Boulevard runs X; pedestrian crosses Z across the boulevard!
        c.x = c.crossCoord;
        c.z = lateral;
        c.dir = lateral > 0 ? -1 : 1;
        c.yaw = c.dir > 0 ? 0 : Math.PI;
      }
    } else {
      // Side-street sidewalk stroller near downtown blocks
      const kIdx = (Math.floor(rng() * 8) - 4) || 1;
      const side = rng() < 0.5 ? 1 : -1;
      c.laneFixed = kIdx * pitch + side * (sideWalkOffset + (rng() - 0.5) * 1.1);
      let s = (rng() - 0.5) * 440;
      if (Math.hypot(c.axis === 0 ? c.laneFixed : s, c.axis === 0 ? s : c.laneFixed) < plazaR + 14) {
        s = s >= 0 ? plazaR + 22 : -(plazaR + 22);
      }
      if (c.axis === 0) { c.x = c.laneFixed; c.z = s; }
      else { c.x = s; c.z = c.laneFixed; }
      c.yaw = c.axis === 0 ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    }
    peds[i] = c;
  }

  // Reusable zero-GC math scratchpads
  const _col = new T.Color();
  const _m = new T.Matrix4();
  const _q = new T.Quaternion();
  const _e = new T.Euler(0, 0, 0, 'YXZ');
  const _p = new T.Vector3();
  const _s = new T.Vector3();

  function setTRS(im, idx, x, y, z, rx, ry, rz, sx, sy, sz) {
    _p.set(x, y, z);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    im.setMatrixAt(idx, _m);
  }

  // Initialize every slot with valid finite matrices & colors before first update (0 NaNs guaranteed!)
  for (let i = 0; i < count; i++) {
    const c = peds[i];
    const sc = c.scale;
    setTRS(heads, i, c.x, 1.32 * sc, c.z, 0, c.yaw, 0, sc, sc, sc);
    setTRS(torsos, i, c.x, 0.80 * sc, c.z, 0, c.yaw, 0, sc, sc, sc);
    setTRS(legs, i * 2, c.x, 0.80 * sc, c.z, 0, c.yaw, 0, sc, sc, sc);
    setTRS(legs, i * 2 + 1, c.x, 0.80 * sc, c.z, 0, c.yaw, 0, sc, sc, sc);
    setTRS(bags, i, c.x, 0.65 * sc, c.z, 0, c.yaw, 0, sc, sc, sc);
    setTRS(umbrellas, i, c.x, -5000, c.z, 0, c.yaw, 0, 0.01, 0.01, 0.01);

    heads.setColorAt(i, _col.setHex(c.headHex));
    torsos.setColorAt(i, _col.setHex(c.torsoHex));
    legs.setColorAt(i * 2, _col.setHex(c.legHex));
    legs.setColorAt(i * 2 + 1, _col.setHex(c.legHex));
    bags.setColorAt(i, _col.setHex(c.bagHex));
    umbrellas.setColorAt(i, _col.setHex(c.umbHex));
  }
  for (let i = 0; i < allMeshes.length; i++) {
    allMeshes[i].instanceMatrix.needsUpdate = true;
    if (allMeshes[i].instanceColor) allMeshes[i].instanceColor.needsUpdate = true;
  }
  umbrellas.count = 0;
  umbrellas.visible = false;

  if (metroRoot && typeof metroRoot.add === 'function') {
    metroRoot.add(heads, torsos, legs, bags, umbrellas);
  }

  const MAX_VIS_R = 240;
  const MAX_VIS_R2 = MAX_VIS_R * MAX_VIS_R;

  function update(dt, t, playerPos, trafficState, weatherState) {
    const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const timeSec = Number.isFinite(t) ? t : 0;
    const ox = metroRoot ? metroRoot.position.x : 0;
    const oz = metroRoot ? metroRoot.position.z : 0;
    const px = playerPos ? (playerPos.x - ox) : 0;
    const pz = playerPos ? (playerPos.z - oz) : 40;

    // Hide cleanly when player is outside the metropolis
    if (px * px + pz * pz > 1180 * 1180) {
      heads.visible = torsos.visible = legs.visible = bags.visible = umbrellas.visible = false;
      return;
    }

    const phase = (trafficState && Number.isFinite(trafficState.phase)) ? trafficState.phase : 0;
    const rain = (weatherState && Number.isFinite(weatherState.rain)) ? weatherState.rain : 0;
    const wind = (weatherState && Number.isFinite(weatherState.wind)) ? weatherState.wind : 0;
    const wantUmb = rain > 0.15;

    // Traffic signal states matching city_metropolis.js:
    // phase 0/1 = main blvd moving (cross red); phase 2 = all red; phase 3/4 = cross moving (main red)
    const mainMoving = phase === 0 || phase === 1;
    const crossMoving = phase === 3 || phase === 4;
    const sideBlend = -Math.expm1(-6.5 * stepDt);
    const speedBlend = -Math.expm1(-7.5 * stepDt);
    const maxTurn = stepDt * 9;

    let active = 0;
    let bagActive = 0;
    let umbActive = 0;

    for (let i = 0; i < count; i++) {
      const c = peds[i];
      const prevYaw = c.yaw;
      let targetSpeed = c.speed;

      // 1. Advance citizen pathing & obey road-curb traffic signals
      if (c.role === 0) {
        // Hero Plaza circular promenade
        const angVel = (c.curSpeed / Math.max(12, c.radius)) * c.dir;
        c.angle += angVel * stepDt;
        c.x = Math.cos(c.angle) * c.radius;
        c.z = Math.sin(c.angle) * c.radius;
        c.yaw = Math.atan2(-Math.sin(c.angle) * c.dir, Math.cos(c.angle) * c.dir);
      } else if (c.role === 1 || c.role === 3) {
        // Sidewalk stroller (main boulevard or side street)
        let along = c.axis === 0 ? c.z : c.x;
        // Check approach to cross-street curb
        const nearestCross = Math.round(along / pitch) * pitch;
        const crossHW = nearestCross === 0 ? mainHW : roadHW;
        const distToCurb = (nearestCross - along) * c.dir - (crossHW + 1.0);
        const curbStop = c.role === 1 ? crossMoving : (nearestCross === 0 ? mainMoving : false);
        if (curbStop && distToCurb > 0 && distToCurb < 3.2) {
          targetSpeed = 0;
        }
        along += c.curSpeed * c.dir * stepDt;
        // Bounce smoothly at Hero Plaza edge or outer district boundary
        const nextX = c.axis === 0 ? c.laneFixed : along;
        const nextZ = c.axis === 0 ? along : c.laneFixed;
        const distSqOrigin = nextX * nextX + nextZ * nextZ;
        if (distSqOrigin < (plazaR + 8) * (plazaR + 8) && (along * c.dir < 0)) {
          c.dir = -c.dir;
        } else if (along * c.dir > 460) {
          c.dir = -c.dir;
        }
        // Softly recycle far-away sidewalk strollers into the player's current district (keeps streets lively everywhere!)
        const dPlayer = Math.hypot(nextX - px, nextZ - pz);
        if (dPlayer > 280 && Math.hypot(px, pz) < 760) {
          const nearAlong = (c.axis === 0 ? pz : px) + ((i % 2 === 0 ? 1 : -1) * (45 + (i % 7) * 20));
          const testX = c.axis === 0 ? c.laneFixed : nearAlong;
          const testZ = c.axis === 0 ? nearAlong : c.laneFixed;
          if (Math.hypot(testX, testZ) > plazaR + 12 && Math.abs(nearAlong) < 520) {
            along = nearAlong;
          }
        }
        if (c.axis === 0) { c.x = c.laneFixed; c.z = along; }
        else { c.x = along; c.z = c.laneFixed; }
        c.yaw = c.axis === 0 ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      } else {
        // Main boulevard zebra crosswalk walker
        let lat = c.axis === 0 ? c.x : c.z;
        const distToEdge = Math.abs(lat) - (mainHW + 1.1);
        const approachingRoad = (lat * c.dir < 0) && distToEdge > 0 && distToEdge < 3.4;
        // Wait neatly at curb whenever main boulevard traffic is moving (phase 0/1) or clearing (phase 2)
        if (approachingRoad && phase !== 3) {
          targetSpeed = 0;
        }
        lat += c.curSpeed * c.dir * stepDt;
        if (Math.abs(lat) > mainHW + 5.8 && (lat * c.dir > 0)) {
          c.dir = -c.dir;
        }
        if (c.axis === 0) {
          c.x = lat;
          c.z = c.crossCoord;
          c.yaw = c.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          c.x = c.crossCoord;
          c.z = lat;
          c.yaw = c.dir > 0 ? 0 : Math.PI;
        }
      }

      if (c.role !== 0 && c.yaw !== prevYaw) {
        const delta = c.yaw - prevYaw;
        const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
        c.yaw = prevYaw + clamp(turn, -maxTurn, maxTurn);
      }

      // 2. Gentle player sidestep when player walks close
      const dxP = c.x - px;
      const dzP = c.z - pz;
      const d2P = dxP * dxP + dzP * dzP;
      let targetSide = 0;
      if (d2P < 9.0) {
        const fwdX = Math.sin(c.yaw);
        const fwdZ = Math.cos(c.yaw);
        const rightX = fwdZ;
        const rightZ = -fwdX;
        const sideDot = dxP * rightX + dzP * rightZ;
        const proximity = 1.0 - Math.sqrt(d2P) / 3.0;
        targetSide = (sideDot >= 0 ? 1 : -1) * proximity * 0.95;
        if (d2P < 1.96) targetSpeed *= 0.35;
      }
      c.sidestep += (targetSide - c.sidestep) * sideBlend;

      // Smooth speed acceleration/deceleration
      c.curSpeed += (targetSpeed - c.curSpeed) * speedBlend;
      c.walkPhase += c.curSpeed * stepDt * 3.15;

      // Smooth umbrella open/close animation
      const umbTarget = wantUmb ? 1 : 0;
      const umbRate = wantUmb ? 2.4 : 2.0;
      if (stepDt > 0) {
        if (wantUmb) {
          c.umbOpen = Math.min(1, c.umbOpen + Math.max(0, stepDt * umbRate - (c.umbOpen < 0.02 ? c.umbDelay * 0.01 : 0)));
        } else {
          c.umbOpen = Math.max(0, c.umbOpen - stepDt * umbRate);
        }
      } else {
        c.umbOpen = umbTarget;
      }

      // 3. Distance cull cleanly beyond 240m from player
      if (d2P > MAX_VIS_R2) continue;

      const sc = c.scale;
      const sinY = Math.sin(c.yaw);
      const cosY = Math.cos(c.yaw);
      const moveK = clamp(c.curSpeed / Math.max(0.4, c.speed), 0, 1);
      const weightShift = c.sidestep + Math.cos(c.walkPhase) * 0.021 * moveK * sc;
      const wx = c.x + cosY * weightShift;
      const wz = c.z - sinY * weightShift;
      const stride = Math.sin(c.walkPhase) * 0.44 * moveK;
      const bob = Math.cos(c.walkPhase) ** 2 * 0.034 * moveK * sc;
      const torsoTwist = Math.sin(c.walkPhase - 0.21) * 0.075 * moveK;
      const idleLook = (1 - moveK) * Math.sin(timeSec * 0.9 + i * 1.7) * 0.22;
      const baseY = 0.025 + bob;

      // Write compacted active instances (0 allocations!)
      setTRS(heads, active, wx, baseY - bob * 0.35 + 1.32 * sc, wz, 0, c.yaw + idleLook, 0, sc, sc, sc);
      heads.setColorAt(active, _col.setHex(c.headHex));

      setTRS(torsos, active, wx, baseY + 0.80 * sc, wz, 0.03 * moveK, c.yaw + torsoTwist, 0, sc, sc, sc);
      torsos.setColorAt(active, _col.setHex(c.torsoHex));

      // Left & right legs pivoting smoothly from hip height
      const hipOff = 0.105 * sc;
      const lx = wx - cosY * hipOff;
      const lz = wz + sinY * hipOff;
      const rx = wx + cosY * hipOff;
      const rz = wz - sinY * hipOff;
      const legY = baseY + 0.80 * sc;
      setTRS(legs, active * 2, lx, legY, lz, stride, c.yaw, 0, sc, sc, sc);
      setTRS(legs, active * 2 + 1, rx, legY, rz, -stride, c.yaw, 0, sc, sc, sc);
      _col.setHex(c.legHex);
      legs.setColorAt(active * 2, _col);
      legs.setColorAt(active * 2 + 1, _col);

      // Commuter bag / briefcase swinging gently at citizen's side
      if (c.hasBag) {
        const bSide = c.bagSide * 0.30 * sc;
        const bFwd = Math.sin(c.walkPhase - 0.38) * 0.08 * moveK * c.bagSide * sc;
        const bx = wx + cosY * bSide + sinY * bFwd;
        const bz = wz - sinY * bSide + cosY * bFwd;
        setTRS(bags, bagActive, bx, baseY + 0.64 * sc, bz, -stride * 0.35 * c.bagSide, c.yaw, 0, sc, sc, sc);
        bags.setColorAt(bagActive, _col.setHex(c.bagHex));
        bagActive++;
      }

      // Automatic colorful rain umbrella opening smoothly above citizen's head when rain > 0.15!
      if (c.umbOpen > 0.015) {
        const uScaleXZ = sc * (0.20 + 0.80 * c.umbOpen);
        const uScaleY = sc * (0.35 + 0.65 * c.umbOpen);
        const tiltWind = clamp(wind * 0.18, -0.22, 0.22) + Math.sin(timeSec * 2.1 + i) * 0.035;
        const ux = wx + cosY * (0.14 * sc);
        const uz = wz - sinY * (0.14 * sc);
        setTRS(umbrellas, umbActive, ux, baseY + 1.24 * sc, uz, tiltWind, c.yaw + i * 0.3, 0.08, uScaleXZ, uScaleY, uScaleXZ);
        umbrellas.setColorAt(umbActive, _col.setHex(c.umbHex));
        umbActive++;
      }

      active++;
    }

    heads.count = active;
    torsos.count = active;
    legs.count = active * 2;
    bags.count = bagActive;
    umbrellas.count = umbActive;

    heads.visible = torsos.visible = legs.visible = active > 0;
    bags.visible = bagActive > 0;
    umbrellas.visible = umbActive > 0;

    if (active > 0) {
      heads.instanceMatrix.needsUpdate = true;
      torsos.instanceMatrix.needsUpdate = true;
      legs.instanceMatrix.needsUpdate = true;
      if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
      if (torsos.instanceColor) torsos.instanceColor.needsUpdate = true;
      if (legs.instanceColor) legs.instanceColor.needsUpdate = true;
    }
    if (bagActive > 0) {
      bags.instanceMatrix.needsUpdate = true;
      if (bags.instanceColor) bags.instanceColor.needsUpdate = true;
    }
    if (umbActive > 0) {
      umbrellas.instanceMatrix.needsUpdate = true;
      if (umbrellas.instanceColor) umbrellas.instanceColor.needsUpdate = true;
    }
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < allMeshes.length; i++) {
      const m = allMeshes[i];
      if (m.parent) m.parent.remove(m);
      m.dispose();
    }
    headGeo.dispose();
    torsoGeo.dispose();
    legGeo.dispose();
    bagGeo.dispose();
    umbGeo.dispose();
    headMat.dispose();
    torsoMat.dispose();
    legMat.dispose();
    bagMat.dispose();
    umbMat.dispose();
  }

  // Initial pose around Hero Plaza so scene has valid poses even before first update()
  update(0, 0, null, { phase: 0 }, { wetness: 0, rain: 0, wind: 0 });

  return {
    update,
    count,
    meshes: allMeshes,
    dispose,
  };
}
