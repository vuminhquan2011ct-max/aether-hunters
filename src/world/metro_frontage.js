// Street level, in metres. The two entrances share the same clear 4 x 3.35 m
// opening; the glass storefronts and the piers stay inside the wall footprint.
const FALLBACK_FRONTS = [
  // Cladding, frame, brushed metal, glass, canopy width/depth, relief profile.
  [0xc58c60, 0x493237, 0xf1b96e, 0xffe4c2, 8.8, 1.8, [2, 4, 6, 4, 2, 4, 6, 4, 2]],
  [0x54766c, 0x1a333c, 0xd7ae72, 0xc2ebde, 9.4, 1.5, [5, 6, 4, 3, 5, 6, 4, 6, 5]],
  [0xe7d6b8, 0x292a40, 0xd5a355, 0xc8e6f4, 11, 2.3, [4, 2, 3, 5, 7, 5, 3, 2, 4]],
  [0xe6e9f1, 0x293250, 0xa0afc9, 0xc5d9ff, 8.4, 1.4, [2, 4, 3, 6, 5, 7, 2, 3, 5]],
];

const STYLE_PRESETS = [
  // 0: warm brick/plaster retail
  { span: 9.0, reach: 1.85, relief: [2, 4, 6, 4, 2, 4, 6, 4, 2], metalBase: 0xeec079, cladStyle: 'stone', frameStyle: 'matte', doubleNeon: false, lattice: false },
  // 1: sleek blue-cyan tech curtain wall
  { span: 10.6, reach: 1.75, relief: [6, 5, 4, 3, 2, 3, 4, 5, 6], metalBase: 0xb8d4e8, cladStyle: 'metal', frameStyle: 'metal', doubleNeon: true, lattice: false },
  // 2: classic stone/gold financial & hotel
  { span: 11.2, reach: 2.25, relief: [4, 2, 3, 5, 7, 5, 3, 2, 4], metalBase: 0xe3ba6e, cladStyle: 'stone', frameStyle: 'stone', doubleNeon: false, lattice: false },
  // 3: timber/dark Japanese izakaya & dojo
  { span: 9.4, reach: 1.85, relief: [5, 6, 4, 3, 5, 6, 4, 6, 5], metalBase: 0xd4a45e, cladStyle: 'wood', frameStyle: 'wood', doubleNeon: false, lattice: true },
  // 4: pastel boutique / patisserie / florist
  { span: 8.8, reach: 1.65, relief: [3, 5, 6, 7, 6, 5, 3, 5, 4], metalBase: 0xf2cfa8, cladStyle: 'stone', frameStyle: 'matte', doubleNeon: false, lattice: false },
  // 5: neon entertainment / cinema / arcade / media
  { span: 10.4, reach: 2.15, relief: [2, 6, 4, 7, 5, 7, 4, 6, 2], metalBase: 0xc2d1e8, cladStyle: 'metal', frameStyle: 'metal', doubleNeon: true, lattice: false },
];

function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function luma(hex) {
  return (((hex >> 16) & 255) * 0.299 + ((hex >> 8) & 255) * 0.587 + (hex & 255) * 0.114) / 255;
}

function resolvePalette(theme, accent, brand) {
  const fb = FALLBACK_FRONTS[((theme | 0) % 4 + 4) % 4];
  if (!brand) {
    return {
      stone: fb[0], frame: fb[1], metal: fb[2], tint: fb[3],
      span: fb[4], reach: fb[5], relief: fb[6],
      cladStyle: 'matte', frameStyle: 'matte', doubleNeon: false, lattice: false,
      accentHex: accent ?? 0xffbe76,
    };
  }
  const styleIdx = ((brand.facadeStyle | 0) % STYLE_PRESETS.length + STYLE_PRESETS.length) % STYLE_PRESETS.length;
  const preset = STYLE_PRESETS[styleIdx];
  const stone = Number.isFinite(brand.wallHex) ? brand.wallHex : fb[0];
  let frame = Number.isFinite(brand.trimHex) ? brand.trimHex : fb[1];
  // Ensure crisp architectural contrast between cladding and window frames.
  if (Math.abs(luma(stone) - luma(frame)) < 0.14) {
    frame = luma(stone) > 0.45 ? mixHex(frame, 0x1a2234, 0.55) : mixHex(frame, 0xf2e4cc, 0.45);
  }
  const accentHex = Number.isFinite(brand.accentHex) ? brand.accentHex : (accent ?? 0xffbe76);
  const metal = mixHex(preset.metalBase, accentHex, 0.34);
  const tint = Number.isFinite(brand.glassHex) ? brand.glassHex : fb[3];
  return {
    stone, frame, metal, tint, accentHex,
    span: preset.span, reach: preset.reach, relief: preset.relief,
    cladStyle: preset.cladStyle, frameStyle: preset.frameStyle,
    doubleNeon: preset.doubleNeon, lattice: preset.lattice,
  };
}

// Continuous sill and fluted piers between the two floors. Translucent panes
// let the street and skyline remain visible from the upper dining/reading areas.
export function upperWindows({ w, d, h, theme, accent, brand, box }) {
  const { stone, frame, metal, tint, accentHex, cladStyle, doubleNeon, lattice } = resolvePalette(theme, accent, brand);
  for (let side = 0; side < 4; side++) {
    const yaw = side * Math.PI / 2, nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw));
    const span = side % 2 ? d : w, r = (side % 2 ? w : d) / 2;
    const put = (u, y, v, width, height, depth, color, style) =>
      box(nz * u + nx * (r + v), y, -nx * u + nz * (r + v), width, height, depth, color, style, yaw);
    put(0, -0.16, -0.08, span + 0.36, 0.29, 0.59, frame, 'metal');
    put(0, -0.1, 0.23, span + 0.4, 0.048, 0.04, accentHex, 'glow');
    put(0, 0.35, -0.26, span, 0.7, 0.52, stone, cladStyle === 'wood' ? 'wood' : 'stone');
    put(0, 0.72, -0.26, span, 0.08, 0.64, frame, lattice ? 'wood' : 'metal');
    put(0, h - 0.22, -0.26, span, 0.44, 0.52, frame, 'metal');
    put(0, h - 0.49, -0.32, span, 0.07, 0.36, doubleNeon ? accentHex : 0xffe3b6, 'glow');
    put(0, h / 2 + 0.12, -0.25, span - 1.1, h - 1.15, 0.05, tint, 'glass');
    const bays = Math.ceil((span - 1.1) / 2.65);
    for (let i = 0; i <= bays; i++) {
      const u = (span - 1.1) * (i / bays - 0.5), main = i % 3 === 0 || i === bays;
      put(u, h / 2, -0.245, main ? 0.44 : 0.09, h, main ? 0.62 : 0.2, frame, lattice ? 'wood' : 'metal');
      if (main) put(u, h / 2, 0.08, 0.16, h, 0.06, metal, 'metal');
    }
    put(span / 2 - 0.32, h / 2, -0.32, 0.64, h, 0.64, stone, cladStyle === 'wood' ? 'wood' : 'stone');
  }
}

export function buildFrontage({ w, d, h, theme, accent, brand, floors = 2, roofTop = 5.515, box, label }) {
  const {
    stone, frame, metal, tint, accentHex, span, reach, relief,
    cladStyle, frameStyle, doubleNeon, lattice,
  } = resolvePalette(theme, accent, brand);
  const lamp = 0xffe2ac, corner = 1.15, head = h - 0.62, sill = 0.52;
  const isSingle = floors === 1;

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w - corner) / 2, z = sz * (d - corner) / 2;
    box(x, h / 2, z, corner, h, corner, stone, cladStyle);
    box(x, 0.29, z, 1.21, 0.58, 1.21, frame, frameStyle);
    box(x, h - 0.44, z, 1.23, 0.14, 1.23, metal, 'metal');
    if (isSingle) {
      // Corner parapet finial caps for crisp 1-storey shop roofline
      box(x, roofTop + 0.14, z, 1.26, 0.34, 1.26, frame, frameStyle);
      box(x, roofTop + 0.33, z, 1.32, 0.08, 1.32, metal, 'metal');
    }
  }

  for (let side = 0; side < 4; side++) {
    // u runs left to right as seen from the street. v=0 is the outside face.
    const entry = side % 2 === 0, yaw = side * Math.PI / 2;
    const nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw));
    const radius = (entry ? d : w) / 2, edge = (entry ? w : d) / 2 - corner;
    const fullSpan = entry ? w : d;
    const put = (u, y, v, width, height, depth, color, style = 'matte') =>
      box(nz * u + nx * (radius + v), y, nx * -u + nz * (radius + v),
        width, height, depth, color, style, yaw);

    // Layered cornice, recessed downlight, and a continuous dark reveal.
    put(0, h - 0.31, -0.275, 2 * edge, 0.62, 0.55, stone, cladStyle);
    put(0, h - 0.44, 0.045, 2 * edge, 0.14, 0.12, metal, 'metal');
    put(0, head, -0.14, 2 * edge, 0.14, 0.54, frame, frameStyle);

    // For 1-storey shops (floors === 1), crown the 5.6m roofline with a bespoke parapet band.
    if (isSingle) {
      const capH = Math.max(0.28, roofTop - h);
      put(0, h + capH / 2, -0.26, fullSpan, capH, 0.56, stone, cladStyle);
      put(0, roofTop + 0.06, 0.04, fullSpan + 0.24, 0.14, 0.64, frame, frameStyle);
      put(0, roofTop - 0.06, 0.14, fullSpan + 0.16, 0.055, 0.06, accentHex, 'glow');
    }

    const center = entry ? 4.5 : 3;
    const run = edge - center, panes = Math.ceil(run / 2.65);
    const height = head - sill, y = sill + height / 2;
    for (const s of [-1, 1]) {
      const u = s * (center + run / 2);
      put(u, 0.2, -0.275, run, 0.4, 0.55, frame, frameStyle);
      put(u, 0.46, -0.26, run, 0.12, 0.61, metal, 'metal');
      // One transparent pane per run avoids double-blending at shared edges.
      put(u, y, -0.28, run, height, 0.045, tint, 'glass');
      put(u, head - 0.085, -0.32, run - 0.18, 0.055, 0.34, lamp, 'glow');
      put(u, 3.15, -0.23, run, 0.105, 0.23, frame, frameStyle);
      put(u, 1.16, -0.22, run, 0.035, 0.04, metal, 'metal');
      if (lattice) {
        // Traditional Japanese kumiko transom timber louvers
        const slats = Math.max(4, Math.floor(run / 0.55));
        for (let k = 1; k < slats; k++) {
          const sx = s * (center + run * k / slats);
          put(sx, (head + 3.22) / 2, -0.21, 0.05, head - 3.22, 0.09, frame, 'wood');
        }
      }
      for (let i = 0; i <= panes; i++) {
        const x = s * (center + run * i / panes);
        const pier = i === 0 || i === panes || i % 3 === 0;
        put(x, y, -0.235, pier ? 0.28 : 0.095, height, pier ? 0.54 : 0.25, frame, frameStyle);
        if (pier) put(x, y, 0.044, 0.11, height, 0.036, doubleNeon ? accentHex : stone, doubleNeon ? 'glow' : cladStyle);
      }
    }

    if (!entry) {
      // A lit, fluted relief on the street; the flat reverse holds interior art.
      put(0, head / 2, -0.275, 6, head, 0.55, stone, cladStyle);
      put(0, head / 2, 0.02, 5.15, head - 0.72, 0.09, frame, frameStyle);
      for (let i = 0; i < relief.length; i++) {
        const bar = relief[i] * (head - 1.38) / 7;
        const lit = i % 3 === 1;
        put((i - 4) * 0.52, 0.7 + bar / 2, 0.087, lit ? 0.09 : 0.31,
          bar, 0.08, lit ? accentHex : metal, lit ? 'glow' : 'metal');
      }
      continue;
    }

    // Hollow cheeks hide the moving leaves. Leave the track at v=-0.26
    // completely free on either side of the door, even at full extension.
    for (const s of [-1, 1]) {
      put(s * 3.25, head / 2, -0.055, 2.5, head, 0.11, stone, cladStyle);
      put(s * 3.25, head / 2, -0.49, 2.5, head, 0.12, frame, frameStyle);
      put(s * 2.12, 1.68, 0.015, 0.24, 3.36, 0.1, frame, frameStyle);
      put(s * 2.22, 1.68, 0.078, 0.045, 3.36, 0.038, accentHex, 'glow');
      put(s * 3.35, 1.7, 0.014, 0.53, 2.68, 0.065, frame, frameStyle);
      put(s * 3.35, 1.93, 0.078, 0.18, 1.13, 0.12, doubleNeon ? accentHex : lamp, 'glow');
      for (const yCap of [1.32, 2.54]) put(s * 3.35, yCap, 0.08, 0.26, 0.1, 0.17, metal, 'metal');
      for (const x of [2.6, 2.78, 3.92, 4.1]) {
        put(s * x, 1.68, 0.018, 0.07, 3.36, 0.07, metal, 'metal');
      }
    }
    put(0, 3.45, -0.27, 4, 0.2, 0.56, frame, frameStyle);
    put(0, (head + 3.55) / 2, -0.28, 4, head - 3.55, 0.06, tint, 'glass');

    // Floating marquee with an illuminated lip, metal ribs and a backlit 1024x200 HD sign.
    put(0, 3.5, reach / 2, span, 0.22, reach, frame, frameStyle);
    put(0, 3.49, reach, span, 0.065, 0.05, accentHex, 'glow');
    if (doubleNeon) put(0, 3.63, reach, span * 0.96, 0.04, 0.045, metal, 'glow');
    put(0, 3.38, reach * 0.5, 4.36, 0.045, 0.24, lamp, 'glow');
    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        put(s * (span / 2 - 0.15 - j * 0.32), 3.39, reach / 2, 0.12, 0.09, reach, metal, 'metal');
      }
    }
    const signH = Math.min(1.18, Math.max(0.88, h - 3.54));
    const signW = signH * 5.12; // exact 1024:200 aspect ratio
    const signY = 3.5 + signH / 2 + 0.04;
    put(0, signY, reach - 0.05, signW + 0.22, signH + 0.12, 0.2, frame, 'metal');
    put(0, signY + signH / 2 + 0.06, reach + 0.02, signW + 0.18, 0.035, 0.05, accentHex, 'glow');
    label(nx * (radius + reach + 0.07), signY, nz * (radius + reach + 0.07),
      signW, signH, yaw);
  }
}
