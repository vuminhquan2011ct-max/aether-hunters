// World-space roof centres. Each leg ends on a wide, illuminated landing.
// Keep the first leg inside the clearing to the right of the existing stairs.
const TURNS = [
  [0, 0], [0, -40], [40, -40], [40, 0], [80, 0], [80, -40],
  [108, -68], [80, -96], [40, -96], [68, -124], [68, -164],
];
const LEGS = TURNS.length - 1;
const PER_LEG = 10;
const COUNT = LEGS * PER_LEG;
const PATTERN = ['crate', 'crate', 'cargo', 'van', 'cargo', 'lamp', 'crate', 'van', 'lamp'];
const SIZES = {
  // width, length along the route, depth below the walkable roof
  crate: [3.0, 2.9, 1.55], cargo: [5.8, 2.8, 2.45], van: [2.65, 3.38, 2.05],
  lamp: [3.45, 2.55, 0.55], rest: [4.65, 3.6, 0.85], dock: [6.6, 14, 1.05],
};

export function createCelestiaAscent({ THREE, door, groundY, dockY }) {
  const x0 = door.x + 12, z0 = door.z + 16;
  const startGround = groundY?.(x0, z0);
  const y0 = (Number.isFinite(startGround) ? startGround : door.y) + 0.95;
  const rise = (dockY - y0) / COUNT;
  const steps = [];
  for (let i = 0; i <= COUNT; i++) {
    const leg = Math.min(LEGS - 1, Math.floor(i / PER_LEG));
    const [ax, az] = TURNS[leg], [bx, bz] = TURNS[leg + 1];
    const t = (i - leg * PER_LEG) / PER_LEG;
    const yaw = Math.atan2(bx - ax, bz - az);
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const sway = leg === 0 ? 0 : Math.sin(t * Math.PI * 2) * (leg % 2 ? 1.45 : -1.85);
    const checkpoint = i % PER_LEG === 0;
    const kind = i === COUNT ? 'dock' : checkpoint ? 'rest' : PATTERN[(i - 1 + leg * 2) % PATTERN.length];
    const [w, length, height] = SIZES[kind];
    // The final pier projects over the uneven rock lip and ends on level grass.
    const x = x0 + ax + (bx - ax) * t + sway * cos;
    const z = z0 + az + (bz - az) * t - sway * sin - (kind === 'dock' ? 5.2 : 0);
    steps.push({ i, x, z, y: y0 + rise * i, yaw, sin, cos, kind, w, length, height, checkpoint });
  }
  const dock = steps[COUNT];
  // The meadow rises steeply to the east. Connect the door approach to the
  // first landing with short steps, so players can line up before jumping.
  const edge = x0 - steps[0].w / 2;
  const foot = edge - 6.4;
  const ground = groundY?.(foot, z0);
  const footY = Number.isFinite(ground) ? ground : y0 - 1;
  const group = buildAscent(THREE, steps, foot, footY);

  // Only consider roofs at or below the feet. In particular a terrain, NPC
  // or map query without a feet height must never see a suspended platform.
  function supportAt(x, z, feet) {
    if (!(feet >= y0 - 0.08) || x < x0 - 5 || x > x0 + 114 || z > z0 + 6 || z < dock.z - 8) return null;
    const last = Math.min(COUNT, Math.floor((feet + 0.08 - y0) / rise));
    for (let i = last; i >= 0; i--) {
      const s = steps[i];
      const dx = x - s.x, dz = z - s.z;
      if (Math.abs(dx * s.cos - dz * s.sin) <= s.w / 2 + 0.09 &&
          Math.abs(dx * s.sin + dz * s.cos) <= s.length / 2 + 0.09) return s;
    }
    return null;
  }

  // Use the actual edge of the rotated roof. Both palms need enough flat
  // space on the same face, so a near miss beyond a corner is still a fall.
  function findLedge(pos, face, launchY) {
    if (pos.y < y0 - 1.8 || pos.y > dockY || pos.x < x0 - 6 || pos.x > x0 + 115) return null;
    const first = Math.max(0, Math.ceil((pos.y + 0.8 - y0) / rise));
    for (let i = first; i <= COUNT; i++) {
      const s = steps[i];
      if (s.y - pos.y > 1.7) break;
      if (s.y < launchY + 0.3) continue;
      const dx = pos.x - s.x, dz = pos.z - s.z;
      const u = dx * s.cos - dz * s.sin, v = dx * s.sin + dz * s.cos;
      const du = Math.abs(u) - s.w / 2, dv = Math.abs(v) - s.length / 2;
      const gap = Math.max(du, dv);
      if (gap < 0.09 || gap > 0.64 || Math.min(du, dv) > -0.34) continue;
      const side = du > dv;
      const sign = -Math.sign(side ? u : v);
      const nx = sign * (side ? s.cos : s.sin), nz = sign * (side ? -s.sin : s.cos);
      if (nx * Math.sin(face) + nz * Math.cos(face) < 0.55) continue;
      return { x: pos.x + nx * gap, y: s.y, z: pos.z + nz * gap, nx, nz };
    }
    return null;
  }

  function collide(pos, radius) {
    if (!(pos.y > y0 - 5 && pos.y < dockY) || pos.x < x0 - 6 || pos.x > x0 + 115) return false;
    let hit = false;
    // Platforms are sorted by height. Test only those touching the player's body.
    const first = Math.max(0, Math.ceil((pos.y + 0.08 - y0) / rise));
    for (let i = first; i <= COUNT; i++) {
      const s = steps[i];
      if (!i && pos.x < x0 && Math.abs(pos.z - z0) <= 1.6) continue;
      if (s.y > pos.y + 4.2) break;
      if (pos.y + 1.65 < s.y - s.height) continue;
      const dx = pos.x - s.x, dz = pos.z - s.z;
      const u = dx * s.cos - dz * s.sin, v = dx * s.sin + dz * s.cos;
      const px = s.w / 2 + radius - Math.abs(u), pz = s.length / 2 + radius - Math.abs(v);
      if (px <= 0 || pz <= 0) continue;
      const du = px < pz ? (u < 0 ? -px : px) : 0;
      const dv = px < pz ? 0 : (v < 0 ? -pz : pz);
      pos.x += du * s.cos + dv * s.sin;
      pos.z += -du * s.sin + dv * s.cos;
      hit = true;
    }
    return hit;
  }

  function dispose() {
    group.traverse(obj => {
      if (!obj.isMesh) return;
      obj.dispose?.();
      obj.geometry.dispose();
      obj.material.map?.dispose();
      obj.material.dispose();
    });
  }
  function floorAt(x, z, feet) {
    if (x >= foot && x <= edge && Math.abs(z - z0) <= 1.6) {
      return footY + (y0 - footY) * (x - foot) / (edge - foot);
    }
    return supportAt(x, z, feet)?.y ?? null;
  }
  return { group, steps, dock, floorAt, supportAt, findLedge, collide, dispose };
}

// The whole course uses three instance batches and one sign. All detail is
// built in the same local axes and relative to the same roof as collision.
function buildAscent(T, steps, foot, footY) {
  const group = new T.Group();
  group.name = 'celestia_parkour';
  const metal = [], lights = [], wheels = [];
  const part = new T.Object3D();
  const ink = 0x202e49, gold = 0xffb647, white = 0xfdf6d5, cyan = 0x55faff;
  const cargoColors = [0xe0523d, 0x1d829b, 0xe58a23, 0x3558ae];
  for (const s of steps) {
    const { x, y, z, w, length: l, height: h, yaw, cos, sin, i } = s;
    function box(color, u, dy, v, sx, sy, sz, turn = 0, batch = metal) {
      part.position.set(x + u * cos + v * sin, y + dy, z - u * sin + v * cos);
      part.rotation.set(0, yaw + turn, batch === wheels ? Math.PI / 2 : 0, 'YXZ');
      part.scale.set(sx, sy, sz);
      part.updateMatrix();
      batch.push([part.matrix.clone(), color]);
    }
    const sides = [-1, 1];
    if (s.kind === 'cargo' || s.kind === 'crate') {
      const cargo = s.kind === 'cargo';
      const paint = cargo ? cargoColors[i % 4] : 0xc4783d;
      box(paint, 0, -h / 2, 0, w - 0.12, h - 0.08, l - 0.12);
      for (const a of sides) {
        box(ink, 0, -h / 2 + a * (h / 2 - 0.08), 0, w, 0.16, l);
        for (const b of sides) box(gold, a * (w / 2 - 0.1), -h / 2, b * (l / 2 - 0.1), 0.21, h, 0.21);
        const ribs = cargo ? 14 : 4;
        for (let k = 1; k < ribs; k++) {
          box(cargo ? paint : 0xf5b668, w * (k / ribs - 0.5), -h / 2, a * (l / 2 - 0.05), 0.12, h - 0.3, 0.1);
        }
        if (cargo) {
          box(white, -1.94, -0.62, a * (l / 2 + 0.01), 1.24, 0.38, 0.04);
          for (const b of sides) box(ink, -1.94 + b * 0.26, -0.62, a * (l / 2 + 0.04), 0.1, 0.33, 0.02);
          box(gold, 2.2, -1.75, a * (l / 2 + 0.01), 0.5, 0.4, 0.04);
        }
        for (const b of sides) box(0xffdeb0, a * (w / 2 - 0.05), -h / 2, b * 0.56, 0.1, h - 0.32, 0.08);
      }
      box(paint, 0, -0.025, 0, w - 0.34, 0.06, l - 0.34);
    } else if (s.kind === 'van') {
      const paint = i % 2 ? 0xffb02c : 0x27b0aa;
      box(paint, 0, -1.27, 0, w, 0.82, l);
      box(0x233952, 0, -0.53, 0, w - 0.12, 0.78, l - 0.16);
      box(white, 0, -0.09, 0, w, 0.18, l);
      box(paint, 0, 0, 0, w - 0.32, 0.018, l - 0.24);
      box(ink, 0, -1.55, 0, w + 0.04, 0.22, l + 0.14);
      box(ink, 0, -1.16, l / 2, 1.1, 0.3, 0.06);
      box(white, 0, -1.22, -l / 2, 0.68, 0.21, 0.06);
      for (const a of sides) {
        box(paint, a * (w / 2 - 0.07), -0.55, 0, 0.1, 0.9, 0.12);
        box(0x52799d, 0, -0.74, a * (l / 2 - 0.07), w - 0.4, 0.09, 0.05);
        box(white, a * w / 2, -1.02, 0, 0.04, 0.12, l - 0.15);
        box(white, a * 0.87, -1.17, l / 2, 0.48, 0.24, 0.08, 0, lights);
        box(0xff3e32, a * 0.94, -1.18, -l / 2, 0.34, 0.25, 0.08, 0, lights);
        for (const b of sides) {
          box(paint, a * (w / 2 - 0.1), -0.52, b * (l / 2 - 0.11), 0.18, 0.82, 0.18);
          box(0x171e32, a * 1.21, -1.63, b * 1.02, 0.42, 0.38, 0.42, 0, wheels);
          box(0xdce5ee, a * 1.42, -1.63, b * 1.02, 0.21, 0.07, 0.21, 0, wheels);
        }
      }
    } else {
      const rest = s.checkpoint;
      box(ink, 0, -h / 2, 0, w, h, l);
      box(rest ? 0x13686e : 0x39547c, 0, -0.03, 0, w - 0.28, 0.07, l - 0.28);
      box(rest ? cyan : 0xffdf86, 0, -h * 0.58, 0, w + 0.03, 0.16, l + 0.03, 0, lights);
      if (!rest) {
        // A short mast and twin light arrays leave head room below the lamp.
        box(ink, 0, -0.98, 0, 0.21, 0.92, 0.21);
        box(gold, 0, -1.46, 0, 0.38, 0.22, 0.38);
        box(ink, 0, -1.85, 0, 0.31, 0.58, 0.31);
      }
      for (const a of sides) {
        box(rest ? cyan : gold, a * (w / 2 - 0.2), 0, 0, 0.1, 0.04, l - 0.3, 0, lights);
        if (rest) {
          // Twin beacons mark the outgoing edge at every bend.
          box(gold, a * (w / 2 - 0.22), 0.42, l / 2 - 0.2, 0.16, 0.88, 0.16);
          box(cyan, a * (w / 2 - 0.22), 1, l / 2 - 0.2, 0.26, 0.43, 0.26, 0, lights);
        } else {
          for (let k = -1; k <= 1; k++) box(white, a * 0.76, -h, k * 0.65, 1.32, 0.07, 0.46, 0, lights);
        }
      }
      if (i === 0) {
        box(ink, 0, -1.22, 0, w - 0.22, 1.1, l - 0.22);
        for (let k = 0; k < 8; k++) {
          const u = x - foot - (k + 0.5) * 0.8;
          const dy = (footY - y) * (1 - (k + 0.5) / 8);
          box(ink, u, dy - 0.625, 0, 0.8, 1.25, 3.2);
          box(gold, u + 0.34, dy, 0, 0.12, 0.02, 3.2, 0, lights);
        }
        box(ink, x - foot + 0.7, footY - y + 0.6, 1.15, 0.09, 1.6, 0.09);
      }
    }
    // Double chevrons point along the next leg, including on turning platforms.
    for (const a of sides) for (const v of [-0.42, 0.28]) {
      box(s.checkpoint ? cyan : white, a * 0.32, 0.025, v, 0.86, 0.022, 0.15, a * 0.66, lights);
    }
  }
  function batch(parts, geo, mat) {
    const mesh = new T.InstancedMesh(geo, mat, parts.length);
    parts.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    group.add(mesh);
  }
  batch(metal, new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 0.7, metalness: 0.03 }));
  batch(wheels, new T.CylinderGeometry(1, 1, 1, 12), new T.MeshStandardMaterial());
  batch(lights, new T.BoxGeometry(), new T.MeshBasicMaterial());
  if (typeof document !== 'undefined') {
    const start = steps[0];
    addSign('PARKOUR', 'CELESTIA   /   SPACE ↑', start.x + 2.85, start.y + 1.9, start.z - 1.4, 3.4, -0.85);
    addSign('PARKOUR →', 'CELESTIA', foot - 0.7, footY + 1.5, start.z - 1.08, 1.9, -0.3);
  }
  function addSign(title, subtitle, x, y, z, width, yaw) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const c = canvas.getContext('2d');
    if (c) {
      c.fillStyle = '#12223d';
      c.fillRect(0, 0, 512, 160);
      c.strokeStyle = '#65f9f4';
      c.lineWidth = 6;
      c.strokeRect(5, 5, 502, 150);
      c.textAlign = 'center';
      c.fillStyle = '#ffd37b';
      c.font = '900 61px sans-serif';
      c.fillText(title, 256, 75);
      c.fillStyle = '#d5ffff';
      c.font = 'bold 32px sans-serif';
      c.fillText(subtitle, 256, 125);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      const sign = new T.Mesh(new T.PlaneGeometry(width, width * 160 / 512), new T.MeshBasicMaterial({ map }));
      sign.position.set(x, y, z);
      sign.rotation.y = yaw;
      group.add(sign);
    }
  }
  return group;
}
