export const RISE = 4.8;
const STEEL = 0x3d4859, BRASS = 0xd5ac69, WALNUT = 0x784530;
const ease = p => p * p * (3 - 2 * p);
const smoothStep5 = p => p * p * p * (p * (p * 6 - 15) + 10);

function lookupFloorLabel(floorDirectory, floorNum) {
  if (!Array.isArray(floorDirectory)) return '';
  const hit = floorDirectory.find(e => e && e.floor === floorNum);
  if (!hit || !hit.label) return '';
  // Trim very long directory labels so the HUD prompt stays crisp.
  return hit.label.length > 26 ? hit.label.slice(0, 25) + '…' : hit.label;
}

// A glazed lift facing the main aisle (-X). Supports 2F buildings [1F, 2F]
// AND multi-storey skyscrapers [1F, 2F, Top Sky Floor N] with express travel.
export function buildLift({ box, solid, poster, accent, floors = 2, skyY = null, floorDirectory = null }) {
  const hasSky = floors >= 3 && Number.isFinite(skyY) && skyY > RISE + 2.0;
  const stops = [
    { floor: 1, y: 0, ceilingH: RISE, label: lookupFloorLabel(floorDirectory, 1) || 'Sảnh Chính' },
    { floor: 2, y: RISE, ceilingH: 4.35, label: lookupFloorLabel(floorDirectory, 2) || 'Tầng Lửng' },
  ];
  if (hasSky) {
    stops.push({
      floor: floors,
      y: skyY,
      ceilingH: 3.55,
      label: lookupFloorLabel(floorDirectory, floors) || 'Đài Quan Sát',
    });
  }

  const shaftTop = hasSky ? (skyY + 3.55) : 9.15;
  const cabin = [];
  const panels = stops.map(() => []);

  function moving(list, x, y, z, w, h, d, color, style, sign = 0) {
    const index = box(x, y, z, w, h, d, color, style) - 1;
    list.push({ index, style, y, z, sign });
  }
  const car = (...args) => moving(cabin, ...args);

  // Full-height solid shaft enclosure (spans 0..shaftTop cleanly).
  for (const s of [-1, 1]) {
    solid(6.6, 2.12 * s, 4.54, 0.22, shaftTop);
    solid(4.4, 1.93 * s, 0.33, 1.36, shaftTop);
    // Lower podium glazed shaft (1F + 2F)
    box(6.6, 4.57, 2.12 * s, 4.34, 9.14, 0.08, 0x68a9b5, 'glass');
    for (const x of [4.4, 6.6, 8.8]) {
      box(x, 4.57, s * 2.12, 0.18, 9.14, 0.22, STEEL, 'metal');
      box(x, 4.57, s * 2.24, 0.04, 9.14, 0.03, BRASS, 'metal');
    }
    box(4.4, 4.57, 1.93 * s, 0.31, 9.14, 1.36, WALNUT, 'wood');
    box(4.21, 4.57, 2.5 * s, 0.07, 9.14, 0.07, BRASS, 'metal');
    box(4.24, 4.57, 1.32 * s, 0.07, 9.14, 0.07, BRASS, 'metal');

    // Upper express shaft extension (from 9.15m up to Sky Floor top)
    if (hasSky) {
      const extH = shaftTop - 9.15;
      const extMidY = 9.15 + extH / 2;
      box(6.6, extMidY, 2.12 * s, 4.34, extH, 0.08, 0x5c9eb2, 'glass');
      for (const x of [4.4, 8.8]) {
        box(x, extMidY, s * 2.12, 0.18, extH, 0.22, STEEL, 'metal');
      }
      // Sleek vertical glowing guide rails inside the express shaft
      box(8.62, extMidY, s * 1.94, 0.06, extH, 0.06, accent, 'glow');
      // Sky floor landing cheek trim (skyY .. shaftTop)
      const skyMid = skyY + 3.55 / 2;
      box(4.4, skyMid, 1.93 * s, 0.31, 3.55, 1.36, WALNUT, 'wood');
      box(4.21, skyMid, 2.5 * s, 0.07, 3.55, 0.07, BRASS, 'metal');
      box(4.24, skyMid, 1.32 * s, 0.07, 3.55, 0.07, BRASS, 'metal');
    }

    // Moving cabin side walls, handrails, lighting
    car(6.62, 1.49, s * 1.96, 4.14, 3, 0.05, 0xaae7ee, 'glass');
    car(6.62, 1.02, s * 1.88, 4.11, 0.062, 0.09, BRASS, 'metal');
    car(6.62, 0.12, s * 1.91, 4.11, 0.24, 0.08, STEEL, 'metal');
    car(6.62, 2.97, s * 1.46, 3.85, 0.05, 0.16, 0xffe6af, 'glow');
    car(8.57, 1.5, s * 1.81, 0.08, 2.95, 0.075, accent, 'glow');
  }

  solid(8.76, 0, 0.22, 4.22, shaftTop);
  box(8.76, shaftTop / 2, 0, 0.21, shaftTop, 4.22, STEEL, 'metal');
  if (hasSky) {
    // Express shaft rear architectural glow strip + sky-floor collar
    box(8.6, 9.15 + (shaftTop - 9.15) / 2, 0, 0.04, shaftTop - 9.15, 0.12, accent, 'glow');
    box(6.6, skyY - 0.12, 0, 4.44, 0.24, 4.34, STEEL, 'metal');
    box(6.6, shaftTop + 0.08, 0, 4.5, 0.18, 4.38, STEEL, 'metal');
  }

  // Moving cabin floor, ceiling, rear mirror & control panel
  car(6.64, -0.09, 0, 4.24, 0.18, 4, 0xbfa78d, 'stone');
  car(6.64, 0.008, 0, 3.62, 0.016, 3.42, BRASS, 'metal');
  car(6.64, 0.017, 0, 3.49, 0.012, 3.29, 0x373a4e, 'stone');
  car(6.64, 3.08, 0, 4.24, 0.19, 4, STEEL, 'metal');
  car(6.64, 2.98, 0, 2.9, 0.04, 1.88, 0xffefce, 'glow');
  car(8.62, 1.5, 0, 0.08, 3, 4, WALNUT, 'wood');
  car(8.56, 1.5, 0, 0.06, 2.78, 2.82, 0xa5c4ce, 'metal');
  car(8.49, 1.02, 0, 0.08, 0.07, 3.84, BRASS, 'metal');
  car(8.5, 1.57, -1.61, 0.14, 0.74, 0.29, STEEL, 'metal');
  const btnYs = hasSky ? [1.38, 1.57, 1.76] : [1.46, 1.68];
  for (const by of btnYs) car(8.42, by, -1.61, 0.04, 0.1, 0.1, accent, 'glow');

  // Landing frames, call buttons, and sliding door panels at every stop
  stops.forEach((st, idx) => {
    const y = st.y;
    const top = st.ceilingH;
    const headerH = Math.max(0.28, top - 2.92);
    box(4.4, y + 2.92 + headerH / 2, 0, 0.28, headerH, 2.56, STEEL, 'metal');
    if (idx < 2) {
      box(4.23, y + 3.57, 0, 0.11, 0.92, 2.61, BRASS, 'metal');
      poster(4.16, y + 3.57, 0, 2.5, 0.84, -Math.PI / 2, 'lift' + idx);
    } else {
      // Compact glowing brass header bar on the Sky Floor landing (plaque mounted by metro_storeys)
      box(4.23, y + 3.24, 0, 0.11, 0.56, 2.61, BRASS, 'metal');
      box(4.17, y + 2.96, 0, 0.06, 0.05, 2.52, accent, 'glow');
    }
    box(4.39, y, 0, 0.55, 0.052, 2.5, BRASS, 'metal');
    for (const s of [-1, 1]) {
      box(4.22, y + 1.47, s * 1.68, 0.1, 0.76, 0.32, STEEL, 'metal');
      box(4.15, y + 1.47, s * 1.68, 0.07, 0.16, 0.16, accent, 'glow');
      box(4.24, y + 2.76, s * 1.78, 0.08, 0.05, 0.58, 0xffdc9b, 'glow');
      const leaf = (x, z, width, color, style) =>
        moving(panels[idx], x, y + 1.47, s * z, 0.075, 2.93, width, color, style, s);
      leaf(4.4, 0.63, 1.26, 0x9ca8b5, 'metal');
      leaf(4.35, 0.08, 0.04, BRASS, 'metal');
      leaf(4.34, 1.08, 0.035, 0xdde6df, 'glow');
    }
  });

  let stopIdx = 0;
  let targetIdx = 0;
  let fromY = 0;
  let toY = 0;
  let travelDur = 2.0;
  let open = 0;
  let progress = 0;
  let riding = false;

  const lift = {
    y: 0,
    gap: 0,
    busy: false,
    stops,
    shaftTop,
    prompt,
    interact,
    update,
    contains,
    snapToFloor,
    get riding() { return riding; },
    get currentFloor() { return stops[stopIdx].floor; },
    get destination() { return stops[targetIdx].floor; },
  };

  function contains(x, z) {
    return x >= 4.4 && x <= 8.76 && Math.abs(z) < 2.12;
  }

  function nearestStop(y) {
    let best = -1, bestDist = 0.65;
    for (let i = 0; i < stops.length; i++) {
      const d = Math.abs(y - stops[i].y);
      if (d <= bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  function computeDuration(y0, y1) {
    const dist = Math.abs(y1 - y0);
    if (dist < 0.01) return 0.5;
    // Snappy ~2.0s for 1F<->2F, exhilarating ~3.0-3.6s express ride up to 26F-28F!
    return Math.max(1.85, Math.min(3.75, 1.85 + Math.pow(dist / 100, 0.72) * 1.65));
  }

  function prompt(x, y, z) {
    if (lift.busy || x < 1.55 || x > 8.7 || Math.abs(z) > 2.08) return null;
    const hereIdx = nearestStop(y);
    if (hereIdx < 0) return null;
    if (x < 4.5 && Math.abs(z) > 1.99) return null;
    const hereStop = stops[hereIdx];
    if (open === 0 || hereIdx !== stopIdx) {
      return `[E] Gọi thang máy · Tầng ${hereStop.floor}/${floors}`;
    }
    if (x >= 5) {
      const nextStop = stops[(stopIdx + 1) % stops.length];
      const dir = nextStop.floor > hereStop.floor ? 'lên' : 'xuống';
      const suffix = nextStop.label ? ` (${nextStop.label})` : '';
      return `[E] Thang máy ${dir} Tầng ${nextStop.floor}/${floors}${suffix}`;
    }
    return null;
  }

  function interact(x, y, z) {
    if (!prompt(x, y, z)) return false;
    const hereIdx = nearestStop(y);
    if (hereIdx < 0) return false;
    riding = x >= 5 && open === 1 && hereIdx === stopIdx;
    targetIdx = riding ? (stopIdx + 1) % stops.length : hereIdx;
    fromY = lift.y;
    toY = stops[targetIdx].y;
    travelDur = computeDuration(fromY, toY);
    progress = 0;
    lift.busy = true;
    return true;
  }

  function syncMatrices(meshes) {
    for (const a of cabin) {
      meshes[a.style].instanceMatrix.array[a.index * 16 + 13] = a.y + lift.y;
    }
    for (let i = 0; i < panels.length; i++) {
      const g = i === stopIdx ? lift.gap : 0;
      for (const a of panels[i]) {
        meshes[a.style].instanceMatrix.array[a.index * 16 + 14] = a.z + a.sign * g;
      }
    }
    for (const type of ['metal', 'wood', 'stone', 'glow', 'glass']) {
      if (meshes[type]) meshes[type].instanceMatrix.needsUpdate = true;
    }
  }

  function snapToFloor(floorNum, meshes) {
    const idx = stops.findIndex(s => s.floor === floorNum);
    if (idx < 0) return;
    stopIdx = targetIdx = idx;
    fromY = toY = lift.y = stops[idx].y;
    open = 1;
    lift.gap = 1.27;
    progress = 0;
    lift.busy = riding = false;
    if (meshes) syncMatrices(meshes);
  }

  function update(dt, meshes, pos, origin) {
    if (!lift.busy) return;
    if (targetIdx !== stopIdx && open > 0) {
      open = Math.max(0, open - dt * 2.2);
    } else if (targetIdx !== stopIdx) {
      progress = Math.min(1, progress + dt / travelDur);
      lift.y = fromY + (toY - fromY) * smoothStep5(progress);
      if (progress >= 1) {
        stopIdx = targetIdx;
        lift.y = toY;
        fromY = toY;
        progress = 0;
      }
    } else {
      open = Math.min(1, open + dt * 2.2);
      if (open >= 1) {
        open = 1;
        lift.busy = riding = false;
      }
    }
    lift.gap = 1.27 * ease(open);
    if (riding && pos && origin && contains(pos.x - origin.x, pos.z - origin.z)) {
      pos.x = Math.max(origin.x + 5.02, pos.x);
      pos.y = origin.y + lift.y;
    }
    syncMatrices(meshes);
  }

  return lift;
}
