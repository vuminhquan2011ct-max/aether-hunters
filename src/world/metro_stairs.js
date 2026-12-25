// Coordinates are relative to the ground-floor finish. The upper slab is cut
// back to these bounds; +Z is the entrance to the lower flight.
const X = -6.4, HALF_WIDTH = 2, END = 5, LANDING = 0.8;
const RISE = 2.4, RUN = END - LANDING, STEPS = 14;
const TREAD = RUN / STEPS, RISER = RISE / STEPS;
const INK = 0x253347, WALNUT = 0x694536, BRASS = 0xc59658;
const STONE = 0xe4d5bb, GLASS = 0x98d4e1;

// The character follows the centreline slope, not discrete stair heights.
// The visible risers straddle the ramp at half-tread intervals.
export function stairFloor(x, z) {
  if (x < X - HALF_WIDTH || x > X + HALF_WIDTH || z < -END || z > END) return null;
  if (z > LANDING) return RISE * (END - z) / RUN;
  if (z < -LANDING) return RISE + RISE * (-LANDING - z) / RUN;
  return RISE;
}

export function buildStairs({ box, solid, accent, poster }) {
  const railX = 1.68, railH = 1.08;
  const top = RISE * 2;

  // Closed walnut stringer cabinets below pale stone treads. The nosing
  // overhangs the riser by 25 mm, with a recessed warm guide light below.
  function step(z, depth, y, lit) {
    box(X, (y - 0.065) / 2, z, 3.58, y - 0.065, depth, WALNUT, 'wood');
    box(X, y - 0.033, z + 0.0125, 3.62, 0.066, depth + 0.025, STONE, 'stone');
    box(X, y - 0.052, z + depth / 2 + 0.026, 3.22, 0.018, 0.006, BRASS, 'metal');
    if (lit) box(X, y - 0.092, z + depth / 2 + 0.003, 2.78, 0.019, 0.009, 0xffdf9e, 'glow');
  }
  for (let flight = 0; flight < 2; flight++) {
    const start = flight ? -LANDING : END;
    for (let i = 1; i <= STEPS; i++) {
      // Trim the last tread flush with either the landing or the upper slab.
      const front = start - (i - 0.5) * TREAD;
      const depth = i === STEPS ? TREAD / 2 : TREAD;
      step(front - depth / 2, depth, flight * RISE + i * RISER, i % 2 === 1);
    }
  }
  step(-TREAD / 4, LANDING * 2 + TREAD / 2, RISE, false);

  function post(x, z, y) {
    box(x, y + 0.075, z, 0.16, 0.15, 0.16, BRASS, 'metal');
    box(x, y + railH / 2, z, 0.078, railH, 0.078, INK, 'metal');
    box(x, y + railH, z, 0.14, 0.115, 0.14, BRASS, 'metal');
  }

  // A positive X pitch raises the -Z end of a beam. Each run terminates
  // exactly at the next newel, including the horizontal middle landing.
  function rail(x, start, end, base, rise) {
    const run = start - end, angle = Math.atan2(rise, run);
    const length = Math.hypot(run, rise), y = base + rise / 2, z = (start + end) / 2;
    const beam = (dy, width, height, color, style, trim = 0) =>
      box(x, y + dy, z, width, height, length - trim, color, style, 0, angle);
    beam(-0.025, 0.22, 0.24, INK, 'metal');
    beam(0.13, 0.105, 0.065, BRASS, 'metal');
    beam(0.565, 0.038, 0.8 * Math.cos(angle), GLASS, 'glass', rise ? 0.26 : 0.06);
    beam(0.98, 0.085, 0.025, accent, 'glow');
    beam(railH, 0.125, 0.105, WALNUT, 'wood');

    // Short sections keep the camera clear of the balustrade, without
    // turning the low end of the ramp into a full-height invisible wall.
    const sections = rise ? 4 : 1;
    for (let i = 0; i < sections; i++) {
      post(x, start - run * i / sections, base + rise * i / sections);
      solid(x, start - run * (i + 0.5) / sections, 0.23, run / sections,
        base + rise * (i + 1) / sections + railH + 0.06);
    }
  }
  for (const side of [-1, 1]) {
    const x = X + side * railX;
    rail(x, END, LANDING, 0, RISE);
    rail(x, LANDING, -LANDING, RISE, 0);
    rail(x, -LANDING, -END, RISE, RISE);
    post(x, -END, top);

    // Glazed gallery guard follows the rim of the upper opening. Join its
    // far end to the sloped handrail, leaving the centre unobstructed.
    const edge = X + side * HALF_WIDTH;
    for (let i = 0; i <= 6; i++) post(edge, END * (1 - i / 3), top);
    box(edge, top + 0.54, 0, 0.04, 0.92, END * 2, GLASS, 'glass');
    for (const y of [0.06, railH]) {
      box(edge, top + y, 0, 0.13, 0.1, END * 2, y < 1 ? INK : BRASS, 'metal');
      box((edge + x) / 2, top + y, -END, HALF_WIDTH - railX, 0.1, 0.13, BRASS, 'metal');
    }
    solid(edge, 0, 0.17, END * 2, top + 1.14, top - 0.3);
    solid((edge + x) / 2, -END, HALF_WIDTH - railX, 0.17, top + 1.14, top - 0.3);
  }
  post(X, END, top);
  box(X, top + 0.54, END, 4, 0.92, 0.04, GLASS, 'glass');
  box(X, top + 0.06, END, 4, 0.1, 0.13, INK, 'metal');
  box(X, top + railH, END, 4, 0.1, 0.13, BRASS, 'metal');
  solid(X, END, 4, 0.17, top + 1.14, top - 0.3);

  // Close the back of the cabinet at ground level. Leave clearance for the
  // leading edge of the player's collision capsule as it crests the ramp.
  solid(X, -END, 3.58, 0.12, top - 0.5);
  box(X, 2.19, -END - 0.035, 3.58, 4.38, 0.07, WALNUT, 'wood');
  for (const x of [-1.54, -0.77, 0, 0.77, 1.54]) {
    box(X + x, 2.18, -END - 0.08, 0.036, 4.25, 0.035, BRASS, 'metal');
  }

  // Suspended directory on the lower face of the balcony, visible on approach.
  box(X, 4.085, END + 0.1, 2.82, 0.98, 0.16, BRASS, 'metal');
  poster(X, 4.085, END + 0.19, 2.7, 0.9, 0, 'stairs');
  solid(X, END + 0.1, 2.82, 0.16, 4.575, 3.595);
}
