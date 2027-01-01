import { RISE, floorElevation } from './city_brands.js';
export { RISE };
const STEEL = 0x3d4859, BRASS = 0xd5ac69, WALNUT = 0x784530;
const ease = p => p * p * (3 - 2 * p);
const smoothStep5 = p => p * p * p * (p * (p * 6 - 15) + 10);

// A glazed lift facing the main aisle (-X). Every storey has a landing.
export function buildLift({ box, solid, poster, accent, floors = 2, floorDirectory }) {
  const hasSky = floors >= 3;
  const stops = Array.from({ length: floors }, (_, i) => ({
    floor: i + 1, y: floorElevation(i + 1),
    ceilingH: i === 0 ? RISE : i === 1 ? 4.35 : 3.55,
    label: floorDirectory?.[i]?.label || `Floor ${i + 1}`,
  }));
  const shaftTop = stops.at(-1).y + stops.at(-1).ceilingH;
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
      box(4.4, extMidY, 1.93 * s, 0.31, extH, 1.36, WALNUT, 'wood');
      box(4.21, extMidY, 2.5 * s, 0.07, extH, 0.07, BRASS, 'metal');
      box(4.24, extMidY, 1.32 * s, 0.07, extH, 0.07, BRASS, 'metal');
    }

    // Moving cabin side walls, handrails, lighting
    // Inner door leaves ride with the car between the fixed landing doors.
    car(4.55, 1.47, s * .63, .072, 2.93, 1.26, 0x879aab, 'metal', s);
    car(4.6, 1.47, s * .065, .035, 2.93, .038, BRASS, 'metal', s);
    car(4.6, 1.47, s * 1.09, .035, 2.73, .034, 0xffe4b0, 'glow', s);
    car(6.62, 1.49, s * 1.96, 4.14, 3, 0.05, 0xaae7ee, 'glass');
    car(6.62, 1.02, s * 1.88, 4.11, 0.062, 0.09, BRASS, 'metal');
    car(6.62, 0.12, s * 1.91, 4.11, 0.24, 0.08, STEEL, 'metal');
    car(6.62, 2.97, s * 1.46, 3.85, 0.05, 0.16, 0xffe6af, 'glow');
    car(8.57, 1.5, s * 1.81, 0.08, 2.95, 0.075, accent, 'glow');
  }

  solid(8.76, 0, 0.22, 4.22, shaftTop);
  box(8.76, shaftTop / 2, 0, 0.21, shaftTop, 4.22, STEEL, 'metal');
  if (hasSky) {
    box(8.6, 9.15 + (shaftTop - 9.15) / 2, 0, 0.04, shaftTop - 9.15, 0.12, accent, 'glow');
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
  const cols = Math.ceil(floors / 7);
  for (let i = 0; i < floors; i++) {
    const by = 1.31 + Math.floor(i / cols) * 0.085;
    car(8.42, by, -1.61 + (i % cols - (cols - 1) / 2) * 0.065, 0.04, 0.05, 0.045, accent, 'glow');
  }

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
    get open() { return open === 1 && !lift.busy; },
    get currentFloor() { return stops[stopIdx].floor; },
    get passingFloor() {
      let i = 0;
      while (i + 1 < stops.length && lift.y >= (stops[i].y + stops[i + 1].y) / 2) i++;
      return i + 1;
    },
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
    // A short ride takes at least 2.5s so the quintic easing doesn't jerk the camera.
    return Math.max(2.5, Math.min(6, 2.25 + dist / 30));
  }

  function prompt(x, y, z) {
    if (lift.busy || x < 1.55 || x > 8.7 || Math.abs(z) > 2.08) return null;
    const hereIdx = nearestStop(y);
    if (hereIdx < 0) return null;
    if (x < 4.5 && Math.abs(z) > 1.99) return null;
    const hereStop = stops[hereIdx];
    if (open === 0 || hereIdx !== stopIdx) {
      return `[E] Call Elevator · Floor ${hereStop.floor}/${floors}`;
    }
    if (x >= 5) {
      if (floors === 2) return stopIdx === 0 ? '[E] Go up to Floor 2' : '[E] Go down to Floor 1';
      return `[E] Elevator · Select Floor (${hereStop.floor}/${floors})`;
    }
    return null;
  }

  function interact(x, y, z, destination) {
    if (!prompt(x, y, z)) return false;
    const hereIdx = nearestStop(y);
    if (hereIdx < 0) return false;
    const boarded = x >= 5 && open === 1 && hereIdx === stopIdx;
    if (destination != null && (!boarded || !Number.isInteger(destination) ||
        destination < 1 || destination > floors || destination === hereIdx + 1)) return false;
    riding = boarded;
    // Preserve the quick 1 → 2 → lookout → lobby route for callers without a selector.
    const express = stopIdx === 0 ? 1 : stopIdx === 1 && hasSky ? floors - 1 : 0;
    targetIdx = riding ? (destination == null ? express : destination - 1) : hereIdx;
    fromY = lift.y;
    toY = stops[targetIdx].y;
    travelDur = computeDuration(fromY, toY);
    progress = 0;
    lift.busy = true;
    return true;
  }

  function syncMatrices(meshes) {
    for (const a of cabin) {
      const data = meshes[a.style].instanceMatrix.array;
      data[a.index * 16 + 13] = a.y + lift.y;
      if (a.sign) data[a.index * 16 + 14] = a.z + a.sign * lift.gap;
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
