import { mergeStaticParts } from './world_map.js';

const TAU = Math.PI * 2;
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = x => x * x * (3 - 2 * x);

// One shared stonework mesh, plus a separate set of inlaid channels that
// can light up independently for each seal.
function buildAstrolabe(T) {
  const stone = [], inlay = [], orbit = [];
  const slate = 0x31394f, basalt = 0x46566a, ivory = 0xcad1bd;
  const brass = 0xbc8144, gold = 0xffda7c;
  const box = new T.BoxGeometry();
  const facet = new T.OctahedronGeometry(1);
  const drum = new T.CylinderGeometry(1, 1, 1, 8, 1, false, Math.PI / 8);
  const bevel = new T.CylinderGeometry(0.88, 1, 1, 8, 1, false, Math.PI / 8);
  const band = new T.TorusGeometry(1, 0.018, 5, 48);
  function tier(geo, y, r, h, color) {
    stone.push({ geo, pos: [0, y, 0], scale: [r, h, r], color });
  }
  // The deep footing conceals the underside even on a sloping hillside.
  tier(drum, -0.61, 2.16, 1.48, slate);
  tier(bevel, 0.18, 2.17, 0.12, ivory);
  tier(drum, 0.25, 1.88, 0.05, brass);
  tier(drum, 0.285, 1.83, 0.05, basalt);
  tier(bevel, 0.44, 0.85, 0.26, slate);
  tier(drum, 0.59, 0.72, 0.07, gold);
  tier(bevel, 0.78, 0.57, 0.34, ivory);
  tier(drum, 0.97, 0.69, 0.13, slate);
  tier(drum, 1.045, 0.62, 0.05, gold);
  tier(drum, 1.08, 0.55, 0.04, basalt);
  for (const [radius, y] of [[0.46, 1.105], [1.12, 0.317], [1.58, 0.317]]) {
    inlay.push({ geo: band, pos: [0, y, 0], rot: [TAU / 4, 0, 0], scale: [radius, radius, 1] });
  }

  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const pos = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const rot = [0, a, 0];
    // Compass points and the eight little hour markers of the armillary.
    stone.push({ geo: facet, pos: pos(1.21, 0.313), scale: [0.13, 0.02, 0.54], rot, color: gold });
    inlay.push({ geo: facet, pos: pos(1.24, 0.333), scale: [0.055, 0.012, 0.29], rot });
    orbit.push({ geo: facet, pos: [Math.sin(a), Math.cos(a), 0],
      rot: [0, 0, -a], scale: [0.045, i % 2 ? 0.08 : 0.15, 0.045], color: gold });
    if (i % 2 === 0) continue;
    // Paired lintels frame each approach without blocking the gem.
    const pillar = (geo, y, scale, color) => stone.push({ geo, pos: pos(1.58, y), scale, rot, color });
    pillar(box, 0.46, [0.55, 0.32, 0.54], slate);
    pillar(box, 0.65, [0.48, 0.07, 0.48], brass);
    pillar(box, 1.16, [0.34, 1.00, 0.35], ivory);
    pillar(box, 1.15, [0.21, 0.91, 0.365], basalt);
    pillar(box, 1.68, [0.43, 0.10, 0.44], brass);
    pillar(box, 1.78, [0.52, 0.12, 0.49], slate);
    pillar(facet, 1.85, [0.27, 0.29, 0.25], gold);
    inlay.push({ geo: facet, pos: pos(1.58, 1.18), scale: [0.071, 0.32, 0.205], rot });
    inlay.push({ geo: facet, pos: pos(1.58, 2.23), scale: [0.10, 0.19, 0.10], rot });
  }
  orbit.push({ geo: band, color: gold });
  const result = {
    stone: mergeStaticParts(T, stone),
    inlay: mergeStaticParts(T, inlay, false),
    orbit: mergeStaticParts(T, orbit),
  };
  for (const g of [box, facet, drum, bevel, band]) g.dispose();
  return result;
}

// A single translucent draw for the beacon: a pale spine inside a wider
// column of light. Fade both ends without a custom shader or texture.
function buildBeacon(T) {
  const column = new T.CylinderGeometry(1.8, 1, 1, 12, 8, true);
  const beam = mergeStaticParts(T, [0.07, 0.32].map(r =>
    ({ geo: column, pos: [0, 0.5, 0], scale: [r, 1, r] })), false);
  column.dispose();
  const p = beam.attributes.position;
  const rgba = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i);
    const core = Math.hypot(p.getX(i), p.getZ(i)) < 0.2;
    const light = core ? 1.9 : 1;
    rgba.set([light, light, light, (core ? 0.9 : 0.23) * clamp01(8 * h) * (1 - h * h)], i * 4);
  }
  beam.setAttribute('color', new T.BufferAttribute(rgba, 4));
  return beam;
}

function buildSpark(T) {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = Math.abs((i % size + 0.5) / size * 2 - 1);
    const y = Math.abs((Math.floor(i / size) + 0.5) / size * 2 - 1);
    const ray = clamp01(1 - Math.min(x, y) * 9) * (1 - Math.max(x, y));
    const alpha = clamp01(ray + 1.3 * clamp01(1 - 1.4 * Math.hypot(x, y)) ** 3);
    data.set([255, 255, 255, Math.round(255 * alpha)], i * 4);
  }
  const texture = new T.DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createRelicSites({ THREE: T, scene, sites, ruins }) {
  const group = new T.Group();
  group.name = 'relic_sites';
  const shapes = buildAstrolabe(T);
  const beacon = buildBeacon(T);
  const jewel = new T.OctahedronGeometry(1);
  const wave = new T.RingGeometry(0.94, 1, 48);
  const spark = buildSpark(T);
  const stone = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
  const brass = new T.MeshPhongMaterial({ vertexColors: true, emissive: 0x92602b, shininess: 72 });
  const glow = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
  const gold = new T.Color(0xffc766);
  const white = new T.Color(0xfff5d2);
  const count = 24;
  const records = new Map();
  const mesh = (parent, geo, mat) => {
    const item = new T.Mesh(geo, mat);
    parent.add(item);
    return item;
  };
  for (const site of sites) {
    const root = new T.Group();
    root.name = 'relic_' + site.id;
    root.position.set(site.x, site.y, site.z);
    root.visible = false;
    group.add(root);
    const detail = new T.Group();
    root.add(detail);
    const base = mesh(detail, shapes.stone, stone);
    base.castShadow = base.receiveShadow = true;
    const tint = new T.Color(site.color);
    const trim = mesh(detail, shapes.inlay, new T.MeshBasicMaterial({ color: tint }));
    const globe = new T.Group();
    detail.add(globe);
    const gem = mesh(globe, jewel, new T.MeshPhongMaterial({ shininess: 95, specular: 0xffffff, flatShading: true }));
    const meridian = mesh(globe, shapes.orbit, brass);
    const ecliptic = mesh(globe, shapes.orbit, brass);
    ecliptic.scale.setScalar(0.82);
    // The village ruins already have a dais, six columns and a levitating
    // crystal (world_fx.js). Frame it instead of burying a second shrine in it.
    if (site.id === 'bloom') {
      base.visible = trim.visible = gem.visible = ecliptic.visible = false;
      meridian.scale.setScalar(1.72);
    }
    const beam = mesh(root, beacon, new T.MeshBasicMaterial({
      color: tint, vertexColors: true, fog: false, transparent: true, depthWrite: false,
    }));
    beam.position.y = 1.98;
    const ring = mesh(detail, wave, new T.MeshBasicMaterial({ ...glow, color: gold, side: T.DoubleSide }));
    ring.rotation.x = -TAU / 4;
    ring.visible = false;
    const motes = new T.BufferGeometry();
    motes.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage));
    const dust = new T.Points(motes, new T.PointsMaterial({ ...glow, size: 0.19, map: spark }));
    dust.frustumCulled = false;
    detail.add(dust);
    records.set(site.id, { site, root, detail, base, tint, trim, globe, gem, meridian, ecliptic, beam, ring, dust,
      phase: records.size * 2.4, claimed: false, burst: 0 });
  }
  scene.add(group);
  group.updateMatrixWorld(true);

  // Match the two temple steps and the low octagonal platforms. This height
  // is only for feet and camera clearance, not terrain generation.
  function floorAt(x, z, terrain) {
    for (const site of sites) {
      const dx = Math.abs(x - site.x), dz = Math.abs(z - site.z);
      if (dx > 6 || dz > 6) continue;
      if (site.id === 'bloom') {
        const d2 = dx * dx + dz * dz;
        if (d2 <= 5.6 ** 2) return Math.max(terrain, site.y + (d2 <= 4.4 ** 2 ? 0.69 : 0.36));
      } else {
        const edge = Math.max(dx, dz, (dx + dz) * Math.SQRT1_2);
        if (edge <= 1.87) return Math.max(terrain, site.y + (edge <= 1.69 ? 0.31 : 0.24));
      }
    }
    return terrain;
  }

  // Move the camera in front of a blocking pillar, then ease back out.
  // Only test solid masonry nearby, never the particles or luminous rings.
  const probe = new T.Raycaster(), hits = [];
  let arm = Infinity;
  function constrainCamera(eye, focus, dt) {
    const length = eye.distanceTo(focus);
    if (length < 0.01) return;
    let limit = length;
    for (const { site, base } of records.values()) {
      if (Math.abs(focus.x - site.x) > length + 7 || Math.abs(focus.z - site.z) > length + 7) continue;
      const temple = site.id === 'bloom' && ruins;
      probe.ray.origin.copy(focus);
      probe.ray.direction.subVectors(eye, focus).normalize();
      probe.far = length + 0.35;
      hits.length = 0;
      if (temple) probe.intersectObjects(ruins.children, false, hits);
      else probe.intersectObject(base, false, hits);
      if (hits.length) limit = Math.min(limit, Math.max(0.85, hits[0].distance - 0.35));
    }
    if (limit < arm) arm = limit;
    else arm += (limit - arm) * (1 - Math.exp(-9 * dt));
    if (arm < length - 0.01) eye.lerp(focus, 1 - arm / length);
    else arm = Infinity;
  }

  let time = 0;
  function update(dt, playerPos, claimedSet, trackedId) {
    const step = Number.isFinite(dt) ? Math.max(dt, 0) : 0;
    time += step;
    for (const r of records.values()) {
      const { site, root, detail, tint, trim, globe, gem, meridian, ecliptic, beam, ring, dust } = r;
      if (claimedSet) r.claimed = claimedSet.has(site.id);
      r.burst = Math.max(0, r.burst - step / 1.4);
      const tracked = !r.claimed && trackedId === site.id;
      const distance = Math.hypot(playerPos.x - site.x, playerPos.y - site.y, playerPos.z - site.z);
      const limit = tracked ? 600 : r.claimed ? 210 : 310;
      root.visible = distance < limit;
      if (!root.visible) continue;
      const t = time + r.phase;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.3);
      const flash = Math.sin((1 - r.burst) * Math.PI);
      beam.visible = !r.claimed || r.burst > 0;
      if (beam.visible) {
        const width = (tracked ? 1.4 : 1) + flash * 3 + distance * 0.004;
        beam.scale.set(width, (tracked ? 40 : 23) + flash * 14, width);
        beam.material.opacity = (r.claimed ? r.burst : 0.76 + pulse * 0.17) *
          ease(clamp01((limit - distance) / 60)) * (0.26 + 0.74 * ease(clamp01(distance / 22)));
      }
      detail.visible = distance < 210;
      if (!detail.visible) continue;
      globe.position.y = site.id === 'bloom' ? 2.55 : 2.26 + Math.sin(t * 1.65) * 0.12 + flash * 0.55;
      gem.rotation.y = t * 0.75 - TAU * ease(r.burst);
      const size = r.claimed ? 0.72 + 0.28 * r.burst : 1;
      gem.scale.set(0.44 * size, 0.78 * size, 0.44 * size);
      const color = r.claimed ? gold : tint;
      gem.material.color.copy(color).lerp(white, flash * 0.7);
      gem.material.emissive.copy(color).multiplyScalar(0.42 + pulse * 0.28 + flash);
      trim.material.color.copy(color).multiplyScalar(1.12 + 0.54 * pulse + flash);
      meridian.rotation.set(0.24, t * 0.52, t * 0.38, 'YXZ');
      ecliptic.rotation.set(1.18, -t * 0.63, -t * 0.43, 'YXZ');
      ring.visible = r.burst > 0;
      if (ring.visible) {
        ring.scale.setScalar(0.6 + 4.8 * (1 - r.burst ** 2));
        ring.position.y = (site.id === 'bloom' ? 0.76 : 0.36) + flash * 0.28;
        ring.material.opacity = flash * r.burst;
      }
      dust.visible = distance < 60;
      if (!dust.visible) continue;
      dust.material.color.copy(color).lerp(white, 0.35);
      dust.material.opacity = (r.claimed ? 0.33 : 0.8) + 0.6 * flash;
      const pos = dust.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const f = (i / count + t * (0.16 + 0.02 * (i % 4))) % 1;
        const a = 2.4 * i + f * 2.5;
        const radius = 0.35 + Math.sin(f * Math.PI) * (0.6 + 0.17 * (i % 5) + 2.5 * flash);
        pos.setXYZ(i, Math.sin(a) * radius, 0.65 + f * (3.5 + flash * 2), Math.cos(a) * radius);
      }
      pos.needsUpdate = true;
    }
  }

  function activate(id) {
    const r = records.get(id);
    if (!r || r.claimed) return;
    r.claimed = true;
    r.burst = 1;
  }

  function dispose() {
    scene.remove(group);
    const resources = new Set([spark, beacon, jewel, wave, stone, brass, ...Object.values(shapes)]);
    group.traverse(obj => {
      if (obj.geometry) resources.add(obj.geometry);
      if (obj.material) resources.add(obj.material);
    });
    for (const resource of resources) resource.dispose();
    records.clear();
    group.clear();
  }

  return { update, activate, floorAt, constrainCamera, dispose };
}
