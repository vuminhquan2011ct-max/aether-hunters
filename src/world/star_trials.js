import { TIDE_ROUTE } from './adventure.js';

// Trial coordinates are relative to each shrine. Flight paths loop back toward
// the monument; the lagoon route hugs the shore and is traversable on foot.
const routes = {
  tide: TIDE_ROUTE,
  wind: [[-17, -6, 9], [-41, -24, 16], [-31, -53, 21], [2, -48, 17], [10, -15, 11]],
  zenith: [[12, -16, 11], [31, -39, 20], [5, -49, 25]],
};
const waves = { wolf: [[1, 1, 1]], ember: [[2, 3], [2, 3, 3]], zenith: [[1, 2, 3]] };
const durations = { tide: 50, wind: 70, zenith: 45 };
const RADIUS = 4;
const TAU = Math.PI * 2;

// Wild monsters can join a fight. Keep the quest markers separate from the
// pooled rigs so a later wild spawn never inherits a guardian's jewel.
function markGuardians(T, scene, guardians, color) {
  const jewel = new T.OctahedronGeometry(1);
  const material = new T.MeshBasicMaterial({ color: 0xffe28c, fog: false });
  const marks = new T.InstancedMesh(jewel, material, guardians.length);
  marks.name = 'star_guardians';
  marks.frustumCulled = false;
  const marker = new T.Object3D();
  marker.scale.set(0.17, 0.34, 0.17);
  const heights = [2, 2.15, 3.9, 3.25];
  const tint = new T.Color(color);
  let time = 0;
  function update(dt) {
    time += dt;
    material.color.setHex(0xffe28c).lerp(tint, 0.33 + 0.25 * Math.sin(time * 4));
    marks.count = guardians.length;
    for (let i = 0; i < guardians.length; i++) {
      const m = guardians[i];
      marker.position.copy(m.pos);
      marker.position.y += (heights[m.k] ?? 2.5) + 0.11 * Math.sin(time * 3.5 + i);
      marker.rotation.y = time * 2;
      marker.updateMatrix();
      marks.setMatrixAt(i, marker.matrix);
    }
    marks.instanceMatrix.needsUpdate = true;
  }
  update(0);
  scene.add(marks);
  return {
    update,
    dispose() {
      scene.remove(marks);
      marks.dispose();
      material.dispose();
      jewel.dispose();
    }
  };
}

// A lit double rim, eight compass points and a spinning jewel. Only the
// current gate is bright. The rest are translucent previews of the route.
function buildCourse(T, scene, site, groundY) {
  const flying = site.id !== 'tide';
  const root = new T.Group();
  root.name = 'star_course_' + site.id;
  const radius = flying ? RADIUS : 0.93;
  const rim = new T.TorusGeometry(radius, radius * 0.027, 6, 56);
  const jewel = new T.OctahedronGeometry(1);
  const halo = new T.TorusGeometry(radius, radius * 0.082, 5, 56);
  const mat = (color, opacity) => new T.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, fog: false,
  });
  const bright = mat(0xffedb4, 1), next = mat(site.color, 0.36), light = mat(site.color, 0.48);
  light.blending = T.AdditiveBlending;
  const mesh = (parent, geo, material) => {
    const obj = new T.Mesh(geo, material);
    parent.add(obj);
    return obj;
  };
  let previous = site;
  const gates = routes[site.id].map(([dx, dz, altitude]) => {
    const x = site.x + dx, z = site.z + dz;
    const floor = groundY(x, z);
    const y = flying ? Math.max(floor + 6, site.y + altitude) : floor + 1.45;
    const gate = new T.Group();
    root.add(gate);
    gate.position.set(x, y, z);
    gate.rotation.y = Math.atan2(x - previous.x, z - previous.z);
    previous = gate.position;
    const outer = mesh(gate, rim, next);
    const detail = new T.Group();
    gate.add(detail);
    mesh(detail, halo, light);
    mesh(detail, rim, bright).scale.setScalar(0.89);
    const points = new T.InstancedMesh(jewel, bright, 8);
    detail.add(points);
    const marker = new T.Object3D();
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      marker.position.set(Math.sin(a) * radius, Math.cos(a) * radius, 0);
      marker.rotation.z = -a;
      marker.scale.set(0.046, i % 2 ? 0.11 : 0.21, 0.046).multiplyScalar(radius);
      marker.updateMatrix();
      points.setMatrixAt(i, marker.matrix);
    }
    const core = mesh(gate, jewel, next);
    core.scale.set(0.32, 0.64, 0.32);
    if (flying) core.position.y = radius * 1.31;
    else mesh(gate, rim, light).rotation.y = Math.PI / 2;
    return { gate, outer, detail, core, points, pos: gate.position, yaw: gate.rotation.y };
  });
  scene.add(root);
  return {
    gates,
    update(index, t) {
      light.opacity = 0.39 + Math.sin(t * 4) * 0.14;
      for (let i = index; i < gates.length; i++) {
        const { gate, outer, detail, core } = gates[i];
        const active = index === i;
        outer.material = core.material = active ? bright : next;
        detail.visible = active;
        detail.rotation.z = t * 0.48;
        core.rotation.y = t * 2;
        core.position.y = (flying ? radius * 1.31 : 0) + Math.sin(t * 3.4) * 0.18;
        if (!flying) gate.rotation.y = t * 1.2 + i;
      }
    },
    dispose() {
      scene.remove(root);
      for (const { points } of gates) points.dispose();
      for (const res of [rim, jewel, halo, bright, next, light]) res.dispose();
    },
  };
}

export function createStarTrials({ THREE: T, scene, P, groundY, spawnGuardian, complete, toast, burst }) {
  let active = null;
  const last = new T.Vector3();

  function cancel(message) {
    if (!active) return;
    active.course?.dispose();
    active.marks?.dispose();
    // Monster instances are pooled. Never hide a recycled wild monster.
    for (const m of active.guardians) {
      if (m.guardian === false || m.dying > 0) continue;
      m.active = false;
      if (m.root) m.root.visible = false;
    }
    active = null;
    if (typeof message === 'string' && message) toast(message);
  }

  function win() {
    const id = active.site.id;
    cancel();
    complete(id);
  }

  function summon() {
    const { site, wave, guardians } = active;
    const enemies = waves[site.id][wave];
    for (let i = 0; i < enemies.length; i++) {
      const a = TAU * i / enemies.length + 0.7 * wave;
      const m = spawnGuardian(enemies[i], site.x + Math.sin(a) * 9, site.z + Math.cos(a) * 9);
      if (!m) {
        cancel('Not enough space to summon · Return to the shrine to retry');
        return false;
      }
      guardians.push(m);
    }
    active.marks = markGuardians(T, scene, guardians, site.color);
    toast(site.id === 'ember' ? 'Wave ' + (wave + 1) + ' / 2' : 'Guardians have awakened!');
    return true;
  }

  function beginCourse() {
    const { site } = active;
    active.course = buildCourse(T, scene, site, groundY);
    active.seconds = durations[site.id];
    active.course.update(0, 0);
    last.copy(P.pos);
    toast(site.id === 'tide' ? 'Touch 4 light droplets in order' : 'F · Fly through the starlight rings');
  }

  function start(site) {
    if (P.dead || active || !site) return false;
    if (site.id === 'bloom') { complete(site.id); return true; }
    if (!waves[site.id] && !routes[site.id]) return false;
    active = { site, guardians: [], wave: 0, course: null, index: 0, seconds: 0 };
    if (waves[site.id]) return summon();
    beginCourse();
    return true;
  }

  function updateCombat(dt) {
    const { site, guardians } = active;
    for (let i = guardians.length - 1; i >= 0; i--) {
      const m = guardians[i];
      if (m.guardian === false || (!m.active && !(m.dying > 0 || m.hp <= 0))) {
        cancel('Guardians retreated · Return to the shrine to retry');
        return;
      }
      if (m.dying > 0 || m.hp <= 0) guardians.splice(i, 1);
    }
    if (guardians.length) { active.marks.update(dt); return; }
    active.marks.dispose();
    active.marks = null;
    active.wave++;
    if (active.wave < waves[site.id].length) summon();
    else if (routes[site.id]) beginCourse();
    else win();
  }

  function reached(gate) {
    const { pos, yaw } = gate;
    const x = P.pos.x - pos.x, z = P.pos.z - pos.z, y = P.pos.y + 0.95 - pos.y;
    if (active.site.id === 'tide') return x*x + y*y + z*z < 2.35 ** 2;
    if (!P.flying) return false;
    // Test the swept player path against the ring plane so boosted flights
    // can cross it between frames. A narrow tolerance also allows hovering.
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const depth = x * sin + z * cos;
    const oldDepth = (last.x - pos.x) * sin + (last.z - pos.z) * cos;
    if (depth * oldDepth > 0 && Math.abs(depth) > 0.75) return false;
    const u = depth * oldDepth < 0 ? depth / (depth - oldDepth) : 0;
    const across = (x + u * (last.x - P.pos.x)) * cos - (z + u * (last.z - P.pos.z)) * sin;
    return Math.hypot(across, y + u * (last.y - P.pos.y)) <= RADIUS;
  }

  function update(dt) {
    if (!active || !(dt > 0)) return;
    const { site, course, index } = active;
    if (P.dead) { cancel(); return; }
    if (Math.hypot(P.pos.x - site.x, P.pos.y - site.y, P.pos.z - site.z) > (course ? 108 : 45)) {
      cancel('Left the trial · Return to the shrine to retry');
      return;
    }
    if (!course) { updateCombat(dt); return; }
    active.seconds -= dt;
    if (active.seconds <= 0) {
      cancel('Time’s up · Return to the shrine to retry');
      return;
    }
    const gate = course.gates[index];
    if (reached(gate)) {
      const { x, y, z } = gate.pos;
      burst(x, y, z, 26, site.color, 6, 1.6);
      gate.gate.visible = false;
      if (++active.index === course.gates.length) { win(); return; }
    }
    last.copy(P.pos);
    course.update(active.index, durations[site.id] - active.seconds);
  }

  function getActive() {
    if (!active) return null;
    const { site: { id }, guardians, wave, course, index, seconds } = active;
    if (course) {
      const target = course.gates[index].pos;
      const dy = Math.round(target.y - P.pos.y - 0.95);
      const hint = id === 'tide' ? 'Light Droplet' : !P.flying ? 'F · Fly' :
        dy > 2 ? 'Space ↑ ' + dy + ' m' : dy < -2 ? 'Ctrl ↓ ' + (-dy) + ' m' : 'Star Ring';
      return { id, text: hint + ' · ' + index + '/' + course.gates.length + ' · ' + Math.ceil(seconds) + ' s', target };
    }
    const total = waves[id][wave].length;
    const prefix = id === 'ember' ? 'Wave ' + (wave + 1) + '/2 · ' : '';
    let target = guardians[0].pos;
    for (const m of guardians) {
      if (P.pos.distanceToSquared(m.pos) < P.pos.distanceToSquared(target)) target = m.pos;
    }
    return { id, text: prefix + 'Guardians ' + (total - guardians.length) + '/' + total, target };
  }

  return { start, update, getActive, cancel, dispose: () => cancel() };
}
