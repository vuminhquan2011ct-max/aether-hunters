// Thương Cảng Ánh Sao (Starlight Port City) — Mondstadt / Liyue Harbor Fantasy Anime Coastal Architecture.
// One THREE.Group, static-merged masonry/timber/roofs + instanced repeats, distance culled.
// ctx: { THREE, scene, groundY, toon, OUT_THIN, city: PORT_CITY }

const FULL_DIST = 220;

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  return { width: w, height: h, getContext() { return null; } };
}

function get2d(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  try {
    const g = canvas.getContext('2d');
    if (g && typeof g.fillRect === 'function') return g;
  } catch (_) {
    // Headless environment fallback
  }
  return null;
}

/* ============================================================================
 * 1. CRISP 512x512 HAND-PAINTED PROCEDURAL ARCHITECTURAL TEXTURES
 * ============================================================================ */

function buildProceduralTextures(T, track) {
  function makeTex(size, drawFn, repeat = true) {
    const c = makeCanvas(size, size);
    const g = get2d(c);
    if (g) drawFn(g, size);
    const tex = track(new T.CanvasTexture(c));
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.wrapS = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // 1) Mondstadt / Liyue Cream Stucco Plaster with Deep-Beveled Half-Timbering (Fachwerk)
  const stuccoTimber = makeTex(512, (g, S) => {
    const rnd = makeRng(1041);
    const bg = g.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#fcf5e4');
    bg.addColorStop(0.45, '#f5ead4');
    bg.addColorStop(0.82, '#ebdcbe');
    bg.addColorStop(1, '#dfc9a4');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);

    // Painterly plaster trowel strokes & warm sunlit stucco warmth
    for (let i = 0; i < 540; i++) {
      const x = rnd() * S;
      const y = rnd() * S;
      const w = 16 + rnd() * 64;
      const h = 6 + rnd() * 24;
      const r = rnd();
      g.fillStyle = r > 0.52
        ? 'rgba(255,252,240,0.28)'
        : (r > 0.2 ? 'rgba(210,186,148,0.18)' : 'rgba(176,148,112,0.14)');
      g.fillRect(x, y, w, h);
    }

    // Fine hand-troweled lime plaster stipple
    for (let i = 0; i < 320; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,248,230,0.22)' : 'rgba(154,132,102,0.14)';
      g.fillRect(rnd() * S, rnd() * S, 3 + rnd() * 5, 2 + rnd() * 3);
    }

    // Decorative Mondstadt warm ochre painted frieze band near upper beam
    g.fillStyle = 'rgba(216,172,104,0.34)';
    g.fillRect(0, 32, S, 20);
    g.fillStyle = 'rgba(148,104,58,0.30)';
    g.fillRect(0, 32, S, 2);
    g.fillRect(0, 52, S, 3);
    // Subtle painted diamond frieze accents along upper stucco band
    g.fillStyle = 'rgba(166,118,64,0.26)';
    for (let dx = 40; dx < S - 28; dx += 32) {
      g.beginPath();
      g.moveTo(dx, 36);
      g.lineTo(dx + 6, 42);
      g.lineTo(dx, 48);
      g.lineTo(dx - 6, 42);
      g.closePath();
      g.fill();
    }

    // Rich ambient occlusion under top beam & warm ground-bounce shadow near bottom sill
    const aoTop = g.createLinearGradient(0, 26, 0, 76);
    aoTop.addColorStop(0, 'rgba(66,42,24,0.34)');
    aoTop.addColorStop(0.45, 'rgba(72,48,30,0.12)');
    aoTop.addColorStop(1, 'rgba(72,48,30,0)');
    g.fillStyle = aoTop;
    g.fillRect(0, 26, S, 50);

    const aoBot = g.createLinearGradient(0, S - 64, 0, S - 26);
    aoBot.addColorStop(0, 'rgba(92,66,42,0)');
    aoBot.addColorStop(1, 'rgba(84,58,36,0.24)');
    g.fillStyle = aoBot;
    g.fillRect(0, S - 64, S, 38);

    // Helper: paint deep-beveled dark oak timber beam with wood-grain fibers, knots & plaster drop-shadow
    function beam(x, y, w, h, vert = false) {
      // Soft drop-shadow cast onto cream plaster
      g.fillStyle = 'rgba(54,34,20,0.28)';
      if (vert) g.fillRect(x + w, y, 7, h);
      else g.fillRect(x, y + h, w, 8);

      // Rich walnut-oak base gradient across beam thickness
      const bgGrad = vert
        ? g.createLinearGradient(x, y, x + w, y)
        : g.createLinearGradient(x, y, x, y + h);
      bgGrad.addColorStop(0, '#6a442c');
      bgGrad.addColorStop(0.24, '#563521');
      bgGrad.addColorStop(0.76, '#482b1a');
      bgGrad.addColorStop(1, '#2f1a0f');
      g.fillStyle = bgGrad;
      g.fillRect(x, y, w, h);

      // Organic wavy wood-grain fibers
      const steps = vert ? Math.max(5, Math.floor(w / 3.5)) : Math.max(5, Math.floor(h / 3.5));
      for (let i = 0; i < steps; i++) {
        g.strokeStyle = i % 3 === 0 ? 'rgba(176,126,82,0.22)' : 'rgba(24,13,7,0.46)';
        g.lineWidth = 1.2 + rnd() * 0.9;
        g.beginPath();
        if (vert) {
          const lx = x + (i + 0.5) * (w / steps);
          g.moveTo(lx, y);
          g.bezierCurveTo(lx + (rnd() - 0.5) * 3, y + h * 0.33, lx + (rnd() - 0.5) * 3, y + h * 0.66, lx + (rnd() - 0.5) * 2, y + h);
        } else {
          const ly = y + (i + 0.5) * (h / steps);
          g.moveTo(x, ly);
          g.bezierCurveTo(x + w * 0.33, ly + (rnd() - 0.5) * 3, x + w * 0.66, ly + (rnd() - 0.5) * 3, x + w, ly + (rnd() - 0.5) * 2);
        }
        g.stroke();
      }

      // Two-tier crisp carved timber bevel edges (sunlit top/left + deep shadow bottom/right)
      g.fillStyle = 'rgba(208,158,104,0.38)';
      if (vert) g.fillRect(x + 1, y, 3, h);
      else g.fillRect(x, y + 1, w, 3);
      g.fillStyle = 'rgba(245,204,148,0.20)';
      if (vert) g.fillRect(x + 4, y, 1.5, h);
      else g.fillRect(x, y + 4, w, 1.5);

      g.fillStyle = 'rgba(20,10,6,0.58)';
      if (vert) g.fillRect(x + w - 4, y, 4, h);
      else g.fillRect(x, y + h - 4, w, 4);
    }

    // Diagonal corner knee-braces (classic Mondstadt fachwerk) with plaster shadow & wood bevels
    function brace(x0, y0, x1, y1, thick) {
      g.save();
      g.lineCap = 'butt';
      // Drop shadow onto plaster
      g.strokeStyle = 'rgba(54,34,20,0.28)';
      g.lineWidth = thick + 4;
      g.beginPath();
      g.moveTo(x0 + 4, y0 + 6);
      g.lineTo(x1 + 4, y1 + 6);
      g.stroke();
      // Main dark oak brace
      g.strokeStyle = '#4e301e';
      g.lineWidth = thick;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      // Sunlit chamfer bevel & dark under-bevel
      g.strokeStyle = 'rgba(204,154,102,0.34)';
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(x0 - 2, y0 - 5);
      g.lineTo(x1 - 2, y1 - 5);
      g.stroke();
      g.strokeStyle = 'rgba(20,10,6,0.52)';
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(x0 + 2, y0 + 5);
      g.lineTo(x1 + 2, y1 + 5);
      g.stroke();
      g.restore();
    }

    brace(22, 140, 130, 22, 22);
    brace(S - 22, 140, S - 130, 22, 22);
    brace(22, S - 132, 120, S - 22, 20);
    brace(S - 22, S - 132, S - 120, S - 22, 20);

    // Outer frame + mid-post + horizontal rail
    beam(0, 0, S, 28, false);
    beam(0, S - 28, S, 28, false);
    beam(0, 0, 28, S, true);
    beam(S - 28, 0, 28, S, true);
    beam(S * 0.5 - 13, 26, 26, S - 52, true);
    beam(26, S * 0.52, S - 52, 22, false);

    // Forged dark iron wood-pegs at mortise joints with subtle specular glint
    const pegs = [
      [15, 15], [S - 15, 15], [15, S - 15], [S - 15, S - 15],
      [S * 0.5, 15], [S * 0.5, S * 0.52 + 11], [S * 0.5, S - 15],
      [15, S * 0.52 + 11], [S - 15, S * 0.52 + 11],
    ];
    for (let i = 0; i < pegs.length; i++) {
      g.fillStyle = '#1e120c';
      g.beginPath();
      g.arc(pegs[i][0], pegs[i][1], 4.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(218,186,142,0.45)';
      g.beginPath();
      g.arc(pegs[i][0] - 1.3, pegs[i][1] - 1.3, 1.4, 0, Math.PI * 2);
      g.fill();
    }
  });

  // 2) Carved Coastal Harbor Limestone Ashlar Masonry (Seamless Varied-Length Courses & Deep Chiseled Joints)
  const limestone = makeTex(512, (g, S) => {
    const rnd = makeRng(2083);
    // Deep recessed mortar bed
    g.fillStyle = '#7e7567';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 220; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(225,214,194,0.22)' : 'rgba(66,58,48,0.26)';
      g.fillRect(rnd() * S, rnd() * S, 4 + rnd() * 8, 2 + rnd() * 4);
    }

    const rows = 8;
    const rowH = S / rows;
    // Varied ashlar block lengths per course summing cleanly to 512 for seamless tiling
    const courseWidths = [
      [148, 108, 144, 112],
      [116, 146, 106, 144],
      [138, 122, 134, 118],
      [108, 152, 120, 132],
    ];
    const tones = ['#ebe3d2', '#e1d6c0', '#d8cbb4', '#f0e9da', '#d2c4ab', '#e5dbc5'];
    for (let r = 0; r < rows; r++) {
      const widths = courseWidths[r % courseWidths.length];
      const rowOff = (r % 2) * 68;
      let curX = -rowOff;
      for (let rep = 0; rep < 2; rep++) {
        for (let c = 0; c < widths.length; c++) {
          const wFull = widths[c];
          const xStart = curX;
          curX += wFull;
          if (xStart + wFull < -4 || xStart > S + 4) continue;

          const bx = xStart + 3.5;
          const by = r * rowH + 3.5;
          const bw = wFull - 7;
          const bh = rowH - 7;

          // Subtle sunlit vertical gradient per carved block
          const base = tones[Math.floor(rnd() * tones.length)];
          const stGrad = g.createLinearGradient(bx, by, bx, by + bh);
          stGrad.addColorStop(0, base);
          stGrad.addColorStop(0.75, base);
          stGrad.addColorStop(1, '#c6b89f');
          g.fillStyle = stGrad;
          g.fillRect(bx, by, bw, bh);

          // Painterly watercolor stone mottling
          for (let k = 0; k < 5; k++) {
            g.fillStyle = rnd() > 0.48 ? 'rgba(255,252,242,0.24)' : 'rgba(116,104,86,0.16)';
            g.fillRect(bx + 4 + rnd() * Math.max(4, bw - 22), by + 4 + rnd() * Math.max(4, bh - 14), 14 + rnd() * 26, 6 + rnd() * 14);
          }

          // Subtle horizontal hand-tooled stone-dressing chisel grooves
          g.strokeStyle = 'rgba(112,102,88,0.16)';
          g.lineWidth = 1.1;
          for (let t = 0; t < 4; t++) {
            const ty = by + 10 + t * ((bh - 18) / 3.2) + (rnd() - 0.5) * 2;
            g.beginPath();
            g.moveTo(bx + 8 + rnd() * 12, ty);
            g.lineTo(bx + bw - 8 - rnd() * 14, ty);
            g.stroke();
          }

          // Crisp sunlit top & left carved ashlar bevels
          g.fillStyle = 'rgba(255,253,246,0.62)';
          g.fillRect(bx, by, bw, 4);
          g.fillStyle = 'rgba(255,252,242,0.34)';
          g.fillRect(bx, by, 3.5, bh);

          // Deep chiseled bottom & right shadow bevels + dark mortar crease
          g.fillStyle = 'rgba(74,64,52,0.44)';
          g.fillRect(bx, by + bh - 4.5, bw, 4.5);
          g.fillStyle = 'rgba(84,74,62,0.34)';
          g.fillRect(bx + bw - 3.5, by, 3.5, bh);

          // Crisp sunlit mortar-lip highlight just under bottom joint
          g.fillStyle = 'rgba(232,224,208,0.26)';
          g.fillRect(bx, by + bh + 1, bw, 1.5);
        }
      }
    }
    // Delicate coastal sea-mist & lichen weathering flecks
    for (let i = 0; i < 140; i++) {
      g.fillStyle = rnd() > 0.35 ? 'rgba(114,138,118,0.13)' : 'rgba(246,238,220,0.18)';
      g.fillRect(rnd() * S, rnd() * S, 5 + rnd() * 12, 2.5 + rnd() * 5);
    }
  });

  // 3) Hand-Painted Overlapping Scalloped Roof Tiles (Azure-Slate & Sunlit Terracotta)
  function makeRoofTileTex(seed, pal, ridgeTint, shadowCol, mortarHighlight, patinaTint) {
    return makeTex(512, (g, S) => {
      const rnd = makeRng(seed);
      g.fillStyle = shadowCol;
      g.fillRect(0, 0, S, S);

      const rows = 10;
      const cols = 8;
      const rowH = S / rows;
      const colW = S / cols;

      // Draw rows top-to-bottom so lower courses tuck naturally beneath upper scalloped edges
      for (let r = -1; r <= rows; r++) {
        const off = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const cx = c * colW + off + colW * 0.5;
          const topY = r * rowH;
          const rad = colW * 0.55;
          const baseCol = pal[Math.floor(rnd() * pal.length)];
          const glazeBright = 0.14 + rnd() * 0.24;

          // Subtle weathered lime-mortar highlight peeking along upper tile joints
          g.strokeStyle = mortarHighlight;
          g.lineWidth = 2.2;
          g.beginPath();
          g.arc(cx, topY + rowH * 0.69, rad + 1.2, 0.12 * Math.PI, 0.88 * Math.PI, false);
          g.stroke();

          // Deep overlapping drop-shadow cast by scalloped lip onto course below
          g.fillStyle = 'rgba(10,14,24,0.46)';
          g.beginPath();
          g.arc(cx, topY + rowH * 0.72 + 6.5, rad, 0, Math.PI, false);
          g.lineTo(cx - rad, topY);
          g.lineTo(cx + rad, topY);
          g.closePath();
          g.fill();

          // Tile ceramic body (overlapping fish-scale scallop with sunlit glaze ramp)
          const grad = g.createLinearGradient(cx - rad * 0.35, topY, cx + rad * 0.25, topY + rowH * 1.28);
          grad.addColorStop(0, shadowCol);
          grad.addColorStop(0.24, baseCol);
          grad.addColorStop(0.76, baseCol);
          grad.addColorStop(1, ridgeTint);
          g.fillStyle = grad;
          g.beginPath();
          g.arc(cx, topY + rowH * 0.68, rad - 1.4, 0, Math.PI, false);
          g.lineTo(cx - rad + 1.4, topY - 2);
          g.lineTo(cx + rad - 1.4, topY - 2);
          g.closePath();
          g.fill();

          // Painterly warm sunlit glaze brush-stroke variation across individual tile
          g.save();
          g.beginPath();
          g.arc(cx, topY + rowH * 0.68, rad - 2.2, 0, Math.PI, false);
          g.lineTo(cx - rad + 2.2, topY);
          g.lineTo(cx + rad - 2.2, topY);
          g.closePath();
          g.clip();

          // Warm sunlit specular glaze patch (varied per tile for sparkling roofline)
          const glz = g.createRadialGradient(
            cx - rad * 0.22, topY + rowH * 0.68, 2,
            cx - rad * 0.12, topY + rowH * 0.68, rad * 0.88
          );
          glz.addColorStop(0, `rgba(255,250,234,${glazeBright.toFixed(2)})`);
          glz.addColorStop(1, 'rgba(255,250,234,0)');
          g.fillStyle = glz;
          g.fillRect(cx - rad, topY, rad * 2, rowH * 1.35);

          // Occasional subtle coastal glaze weathering / kiln patina
          if (rnd() > 0.62) {
            g.fillStyle = patinaTint;
            g.fillRect(cx - rad * 0.65, topY + rowH * 0.15, rad * 0.9, rowH * 0.45);
          }
          g.restore();

          // Crisp sunlit glazed scallop lower rim highlight
          g.strokeStyle = 'rgba(255,252,240,0.42)';
          g.lineWidth = 2.4;
          g.beginPath();
          g.arc(cx, topY + rowH * 0.68, rad - 4.2, 0.20 * Math.PI, 0.80 * Math.PI, false);
          g.stroke();

          // Crisp hairline scallop underside lip for sharp anime definition
          g.strokeStyle = 'rgba(14,18,28,0.42)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(cx, topY + rowH * 0.68, rad - 1.5, 0.08 * Math.PI, 0.92 * Math.PI, false);
          g.stroke();

          // Subtle sculpted vertical tile center flute (paired shadow + catch-light)
          g.strokeStyle = 'rgba(16,22,34,0.32)';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(cx, topY + 2);
          g.lineTo(cx, topY + rowH * 0.96);
          g.stroke();
          g.strokeStyle = 'rgba(255,252,242,0.22)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(cx - 2.2, topY + 6);
          g.lineTo(cx - 2.2, topY + rowH * 0.92);
          g.stroke();
        }
      }
    });
  }

  const roofTeal = makeRoofTileTex(
    3117,
    ['#268899', '#319cad', '#217888', '#3baec0', '#2b93a4', '#40b3c2', '#238192'],
    '#85dce3',
    '#154856',
    'rgba(202,226,224,0.34)',
    'rgba(116,204,184,0.18)'
  );
  const roofTerra = makeRoofTileTex(
    4129,
    ['#c94b38', '#d95d46', '#ba4030', '#e37354', '#c24635', '#dc6a4b', '#b43b2b'],
    '#f8b489',
    '#6f2218',
    'rgba(238,224,204,0.36)',
    'rgba(248,196,112,0.20)'
  );

  // 4) Warm Candlelit Leaded Diamond-Pane & Arched Harbor Window (512x512)
  const windowGlass = makeTex(512, (g, S) => {
    const rnd = makeRng(6143);
    // Deep carved oak outer window box & stone reveal border
    g.fillStyle = '#331d12';
    g.fillRect(0, 0, S, S);
    // Subtle warm sunlit chamfer on outer oak frame
    g.fillStyle = '#5c3923';
    g.fillRect(6, 6, S - 12, 10);
    g.fillRect(6, 6, 10, S - 12);
    g.fillStyle = '#1f110a';
    g.fillRect(6, S - 16, S - 12, 10);
    g.fillRect(S - 16, 6, 10, S - 12);

    const pad = 28;
    const gw = S - pad * 2;
    const gh = S - pad * 2;
    const archR = gw * 0.5;
    const archCy = pad + archR * 0.72;

    // Clip to graceful harbor arched window aperture
    g.save();
    g.beginPath();
    g.moveTo(pad, S - pad);
    g.lineTo(pad, archCy);
    g.quadraticCurveTo(pad, pad, S * 0.5, pad);
    g.quadraticCurveTo(S - pad, pad, S - pad, archCy);
    g.lineTo(S - pad, S - pad);
    g.closePath();
    g.clip();

    // Rich layered warm golden interior candlelight gradient (hearth glow from lower center)
    const grd = g.createRadialGradient(S * 0.5, S * 0.64, 18, S * 0.5, S * 0.56, S * 0.62);
    grd.addColorStop(0, '#fffce3');
    grd.addColorStop(0.28, '#ffe694');
    grd.addColorStop(0.58, '#f6be58');
    grd.addColorStop(0.84, '#d98836');
    grd.addColorStop(1, '#964e20');
    g.fillStyle = grd;
    g.fillRect(pad, pad, gw, gh);

    // Secondary cozy warm candle-flicker blooms in lower left & right panes
    for (const cx of [S * 0.30, S * 0.70]) {
      const cGrd = g.createRadialGradient(cx, S * 0.76, 8, cx, S * 0.76, 128);
      cGrd.addColorStop(0, 'rgba(255,250,214,0.52)');
      cGrd.addColorStop(0.6, 'rgba(255,204,96,0.22)');
      cGrd.addColorStop(1, 'rgba(255,180,72,0)');
      g.fillStyle = cGrd;
      g.fillRect(pad, pad, gw, gh);
    }

    // Subtle interior warm drape silhouette tucked softly along lower edges for lived-in depth
    g.fillStyle = 'rgba(104,48,22,0.20)';
    g.beginPath();
    g.moveTo(pad, S * 0.42);
    g.quadraticCurveTo(pad + 58, S * 0.68, pad + 24, S - pad);
    g.lineTo(pad, S - pad);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(S - pad, S * 0.42);
    g.quadraticCurveTo(S - pad - 58, S * 0.68, S - pad - 24, S - pad);
    g.lineTo(S - pad, S - pad);
    g.closePath();
    g.fill();

    // Luminous azure Starlight Harbor stained-glass upper arch fanlight
    const topBand = g.createLinearGradient(0, pad, 0, pad + 148);
    topBand.addColorStop(0, 'rgba(72,196,232,0.62)');
    topBand.addColorStop(0.52, 'rgba(116,220,238,0.34)');
    topBand.addColorStop(1, 'rgba(255,224,142,0)');
    g.fillStyle = topBand;
    g.fillRect(pad, pad, gw, 150);

    // Subtle per-pane hand-blown leaded diamond color glints
    const step = 58;
    for (let i = -S; i < S * 2; i += step) {
      if (rnd() > 0.55) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(255,252,232,0.14)' : 'rgba(255,186,86,0.12)';
        g.fillRect(pad + rnd() * (gw - 40), pad + 110 + rnd() * (gh - 150), 34, 34);
      }
    }

    // Crisp leaded diamond-pane lattice (dark lead came + warm specular rim line!)
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? 'rgba(46,30,20,0.68)' : 'rgba(255,244,204,0.28)';
      g.lineWidth = pass === 0 ? 4.2 : 1.5;
      const off = pass === 0 ? 0 : 2.2;
      for (let i = -S; i < S * 2; i += step) {
        g.beginPath();
        g.moveTo(i + off, pad + 96);
        g.lineTo(i + gh * 0.72 + off, S - pad);
        g.stroke();
        g.beginPath();
        g.moveTo(i + gh * 0.72 + off, pad + 96);
        g.lineTo(i + off, S - pad);
        g.stroke();
      }
    }

    // Arched radial fanlight tracery bars inside upper stained-glass transom
    g.strokeStyle = 'rgba(54,34,22,0.72)';
    g.lineWidth = 4.5;
    for (let k = 1; k <= 5; k++) {
      const a = Math.PI + (k / 6) * Math.PI;
      g.beginPath();
      g.moveTo(S * 0.5, pad + 148);
      g.lineTo(S * 0.5 + Math.cos(a) * 230, pad + 148 + Math.sin(a) * 165);
      g.stroke();
    }

    // Crisp multi-band anime diagonal glass & mullion sky reflections
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.beginPath();
    g.moveTo(pad + 34, pad + 10);
    g.lineTo(pad + 104, pad + 10);
    g.lineTo(pad + 18, pad + 178);
    g.lineTo(pad, pad + 128);
    g.closePath();
    g.fill();

    g.fillStyle = 'rgba(255,252,238,0.18)';
    g.beginPath();
    g.moveTo(S * 0.5 + 22, S * 0.36);
    g.lineTo(S * 0.5 + 78, S * 0.36);
    g.lineTo(S * 0.5 - 24, S * 0.68);
    g.lineTo(S * 0.5 - 64, S * 0.68);
    g.closePath();
    g.fill();

    // Inner window-frame recess shadow cast onto glass edges
    g.strokeStyle = 'rgba(34,18,10,0.44)';
    g.lineWidth = 18;
    g.strokeRect(pad, pad, gw, gh);

    // Heavy oak casement mullions with cast glass shadow & sunlit wood bevel
    // Shadows cast slightly downward-right onto leaded glass
    g.fillStyle = 'rgba(42,22,12,0.34)';
    g.fillRect(S * 0.5 - 6, pad, 24, gh);
    g.fillRect(pad, S * 0.35 - 4, gw, 22);
    g.fillRect(pad, S * 0.68 - 3, gw, 18);

    // Mullion timber bodies
    g.fillStyle = '#482a1a';
    g.fillRect(S * 0.5 - 10, pad, 20, gh);
    g.fillRect(pad, S * 0.35 - 9, gw, 18);
    g.fillRect(pad, S * 0.68 - 7, gw, 14);
    // Warm sunlit bevel highlights on mullions
    g.fillStyle = 'rgba(182,130,84,0.42)';
    g.fillRect(S * 0.5 - 8, pad, 4, gh);
    g.fillRect(pad, S * 0.35 - 7, gw, 3.5);
    g.fillRect(pad, S * 0.68 - 5, gw, 3);

    // Radiant gilded 8-point Starlight Compass Rosette centered in upper arched transom
    const rx = S * 0.5;
    const ry = pad + 82;
    g.fillStyle = '#ffefaa';
    g.strokeStyle = '#6b421a';
    g.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rO = i % 2 === 0 ? 44 : 26;
      g.beginPath();
      g.moveTo(rx + Math.cos(a) * rO, ry + Math.sin(a) * rO);
      g.lineTo(rx + Math.cos(a + 0.28) * 12, ry + Math.sin(a + 0.28) * 12);
      g.lineTo(rx + Math.cos(a - 0.28) * 12, ry + Math.sin(a - 0.28) * 12);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.fillStyle = '#fff9d6';
    g.beginPath();
    g.arc(rx, ry, 10, 0, Math.PI * 2);
    g.fill();

    // Small brass casement latch clasp at center mullion cross
    g.fillStyle = '#e5bd64';
    g.fillRect(S * 0.5 - 6, S * 0.68 - 10, 12, 20);
    g.restore();

    // Crisp carved arched inner timber surround molding & gilded spandrel accents
    g.strokeStyle = '#6e472e';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(pad - 2, S - pad + 2);
    g.lineTo(pad - 2, archCy);
    g.quadraticCurveTo(pad - 2, pad - 2, S * 0.5, pad - 2);
    g.quadraticCurveTo(S - pad + 2, pad - 2, S - pad + 2, archCy);
    g.lineTo(S - pad + 2, S - pad + 2);
    g.closePath();
    g.stroke();

    // Decorative gilded corner fleurs tucked into upper arch spandrels
    g.fillStyle = '#d4a652';
    for (const sx of [pad + 22, S - pad - 22]) {
      g.beginPath();
      g.arc(sx, pad + 22, 8, 0, Math.PI * 2);
      g.fill();
    }
  }, false);

  // 4b) Hand-Painted Weathered Coastal Terracotta Brick (for Chimneys & Trim)
  const coastalBrick = makeTex(512, (g, S) => {
    const rnd = makeRng(7321);
    g.fillStyle = '#c8baa2'; // warm lime mortar
    g.fillRect(0, 0, S, S);
    const rows = 12;
    const cols = 6;
    const rowH = S / rows;
    const colW = S / cols;
    const brickPal = ['#b5553e', '#a34834', '#c26349', '#943e2d', '#b85c42', '#ac4f3a'];
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + off + 3;
        const by = r * rowH + 3;
        const bw = colW - 6;
        const bh = rowH - 6;
        g.fillStyle = brickPal[Math.floor(rnd() * brickPal.length)];
        g.fillRect(bx, by, bw, bh);
        // Subtle kiln-baked variation + sunlit top bevel + mortar shadow
        for (let k = 0; k < 3; k++) {
          g.fillStyle = rnd() > 0.5 ? 'rgba(248,196,154,0.20)' : 'rgba(56,22,14,0.22)';
          g.fillRect(bx + rnd() * (bw - 12), by + rnd() * (bh - 6), 10 + rnd() * 16, 4 + rnd() * 8);
        }
        g.fillStyle = 'rgba(255,226,196,0.34)';
        g.fillRect(bx, by, bw, 3);
        g.fillStyle = 'rgba(52,20,14,0.38)';
        g.fillRect(bx, by + bh - 3, bw, 3);
      }
    }
  });

  // 5) Aged Harbor Oak Planks & Beams
  const woodPlank = makeTex(512, (g, S) => {
    const rnd = makeRng(5209);
    const cols = ['#8c5b3b', '#7f5133', '#996745', '#73472c', '#92603e'];
    const planks = 8;
    const ph = S / planks;
    for (let p = 0; p < planks; p++) {
      const py = p * ph;
      g.fillStyle = cols[p % cols.length];
      g.fillRect(0, py, S, ph);
      // Wood grain streaks
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = rnd() > 0.5 ? 'rgba(54,30,16,0.28)' : 'rgba(186,136,92,0.18)';
        g.lineWidth = 1.5 + rnd() * 2;
        const gy = py + 4 + rnd() * (ph - 8);
        g.beginPath();
        g.moveTo(0, gy);
        g.bezierCurveTo(S * 0.33, gy + (rnd() - 0.5) * 6, S * 0.66, gy + (rnd() - 0.5) * 6, S, gy);
        g.stroke();
      }
      // Plank seam + sunlit edge
      g.fillStyle = '#3b2112';
      g.fillRect(0, py + ph - 4, S, 4);
      g.fillStyle = 'rgba(214,166,118,0.22)';
      g.fillRect(0, py, S, 3);
      // Cross joint + iron pegs
      const jx = ((p * 173 + 96) % (S - 80)) + 40;
      g.fillStyle = '#3b2112';
      g.fillRect(jx, py, 4, ph);
      g.fillStyle = '#24140b';
      g.fillRect(jx - 12, py + 14, 5, 5);
      g.fillRect(jx - 12, py + ph - 20, 5, 5);
      g.fillRect(jx + 11, py + 14, 5, 5);
      g.fillRect(jx + 11, py + ph - 20, 5, 5);
    }
  });

  // 6) Inlaid Octagonal Plaza Stone Paving (Compass Starlight Motif)
  const plazaStone = makeTex(512, (g, S) => {
    const cx = S * 0.5;
    const cy = S * 0.5;
    g.fillStyle = '#dfd8c8';
    g.fillRect(0, 0, S, S);

    // Concentric stone rings
    const rings = [
      { r: 248, c: '#cfc7b6' },
      { r: 234, c: '#8f96a6' },
      { r: 218, c: '#ebe4d4' },
      { r: 176, c: '#d8d0be' },
      { r: 162, c: '#939bac' },
      { r: 148, c: '#efe9dc' },
      { r: 96, c: '#d5cdbc' },
    ];
    for (let i = 0; i < rings.length; i++) {
      g.fillStyle = rings[i].c;
      g.beginPath();
      g.arc(cx, cy, rings[i].r, 0, Math.PI * 2);
      g.fill();
    }

    // Radial stone joints (16-way Mondstadt compass paving)
    g.strokeStyle = 'rgba(104,98,90,0.45)';
    g.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
      g.lineTo(cx + Math.cos(a) * 252, cy + Math.sin(a) * 252);
      g.stroke();
    }
    // Concentric grout lines
    for (const r of [96, 122, 148, 176, 198, 218, 246]) {
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    }

    // Gilded Starlight 8-point compass motif inlaid in the plaza floor
    g.fillStyle = '#dfba68';
    g.strokeStyle = '#9e7830';
    g.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rOut = i % 2 === 0 ? 212 : 172;
      const rIn = 112;
      const da = 0.095;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      g.lineTo(cx + Math.cos(a + da) * rIn, cy + Math.sin(a + da) * rIn);
      g.lineTo(cx + Math.cos(a - da) * rIn, cy + Math.sin(a - da) * rIn);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }, false);

  // 7) Crisp Striped Canvas Awnings (Warm Coral, Sea Teal, Sunlit Gold)
  function makeAwningTex(colMain, colTrim) {
    return makeTex(512, (g, S) => {
      const stripes = 8;
      const sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        g.fillStyle = i % 2 === 0 ? colMain : '#f8f2e4';
        g.fillRect(i * sw, 0, sw + 1, S);
        // Subtle woven fabric shading along stripe crease
        g.fillStyle = 'rgba(30,22,18,0.08)';
        g.fillRect(i * sw, 0, 4, S);
      }
      // Subtle horizontal canvas weave & bottom trim stripe
      g.fillStyle = 'rgba(255,255,255,0.12)';
      for (let y = 0; y < S; y += 16) g.fillRect(0, y, S, 2);
      g.fillStyle = colTrim;
      g.fillRect(0, S - 46, S, 16);
      g.fillStyle = '#f2cc6c';
      g.fillRect(0, S - 30, S, 8);
    });
  }

  const awnWarm = makeAwningTex('#d84f44', '#8e2b24');
  const awnSea = makeAwningTex('#2f95a4', '#1d5d6b');
  const awnGold = makeAwningTex('#e5ae3e', '#9a681e');

  // 8) Stitched Cream Sailcloth with Starlight Harbor Compass Emblem
  const sailCloth = makeTex(512, (g, S) => {
    const bg = g.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#fbf5e4');
    bg.addColorStop(0.65, '#f2e6ca');
    bg.addColorStop(1, '#e4d4b0');
    g.fillStyle = bg;
    g.fillRect(0, 0, S, S);

    // Horizontal stitched sail panel seams
    g.strokeStyle = 'rgba(148,124,92,0.42)';
    g.lineWidth = 3;
    for (let y = 64; y < S; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(S, y);
      g.stroke();
    }
    // Azure maritime border bands
    g.fillStyle = '#2d8299';
    g.fillRect(0, 26, S, 22);
    g.fillRect(0, S - 54, S, 22);
    g.fillStyle = '#e5bc5b';
    g.fillRect(0, 48, S, 8);
    g.fillRect(0, S - 62, S, 8);

    // Central Starlight Compass Emblem
    const cx = S * 0.5;
    const cy = S * 0.5;
    g.strokeStyle = '#2d8299';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(cx, cy, 92, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#d9a844';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rO = i % 2 === 0 ? 116 : 74;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rO, cy + Math.sin(a) * rO);
      g.lineTo(cx + Math.cos(a + 0.24) * 26, cy + Math.sin(a + 0.24) * 26);
      g.lineTo(cx + Math.cos(a - 0.24) * 26, cy + Math.sin(a - 0.24) * 26);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#fbf5e4';
    g.beginPath();
    g.arc(cx, cy, 18, 0, Math.PI * 2);
    g.fill();
  }, false);

  // 9) Hand-Painted Coastal Harbor Cobblestone Street Paving (512x512 Seamless Tiled)
  const cobbleStreet = makeTex(512, (g, S) => {
    const rnd = makeRng(8423);
    // Warm sandy coastal mortar bed
    g.fillStyle = '#8b8374';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(220,210,190,0.20)' : 'rgba(62,56,46,0.22)';
      g.fillRect(rnd() * S, rnd() * S, 4 + rnd() * 7, 3 + rnd() * 5);
    }

    const rows = 12;
    const rowH = S / rows;
    const tones = ['#dad3c4', '#cfc7b6', '#c5bdac', '#e2dbcc', '#bab3a5', '#d4ccbc', '#c9c2b4'];
    const rowWidths = [
      [74, 58, 68, 60, 72, 62, 64, 54],
      [60, 72, 56, 70, 62, 68, 58, 66],
      [66, 62, 74, 56, 68, 60, 70, 56],
    ];
    for (let r = 0; r < rows; r++) {
      const widths = rowWidths[r % rowWidths.length];
      const off = (r % 2) * 34;
      let curX = -off;
      for (let rep = 0; rep < 2; rep++) {
        for (let c = 0; c < widths.length; c++) {
          const wFull = widths[c];
          const x0 = curX;
          curX += wFull;
          if (x0 + wFull < -4 || x0 > S + 4) continue;
          const bx = x0 + 3.5;
          const by = r * rowH + 3.5;
          const bw = wFull - 7;
          const bh = rowH - 7;
          const col = tones[Math.floor(rnd() * tones.length)];
          g.fillStyle = col;
          g.beginPath();
          const rad = 5;
          g.moveTo(bx + rad, by);
          g.lineTo(bx + bw - rad, by);
          g.quadraticCurveTo(bx + bw, by, bx + bw, by + rad);
          g.lineTo(bx + bw, by + bh - rad);
          g.quadraticCurveTo(bx + bw, by + bh, bx + bw - rad, by + bh);
          g.lineTo(bx + rad, by + bh);
          g.quadraticCurveTo(bx, by + bh, bx, by + bh - rad);
          g.lineTo(bx, by + rad);
          g.quadraticCurveTo(bx, by, bx + rad, by);
          g.closePath();
          g.fill();

          // Sunlit worn cobble highlight + dark mortar underside shadow
          g.fillStyle = 'rgba(255,252,244,0.36)';
          g.fillRect(bx + 3, by + 2, bw - 6, 4);
          g.fillStyle = 'rgba(56,50,42,0.34)';
          g.fillRect(bx + 3, by + bh - 4, bw - 6, 4);
          if (rnd() > 0.72) {
            g.fillStyle = 'rgba(98,124,88,0.16)'; // subtle coastal moss tucked in seams
            g.fillRect(bx - 1, by + bh - 2, bw * 0.45, 4);
          }
        }
      }
    }
  });

  // 10) Soft Lacy Coastal Sea-Foam Ring around Submerged Timber Pier Pilings (256x256)
  const foamRing = makeTex(256, (g, S) => {
    const rnd = makeRng(9127);
    const cx = S * 0.5;
    const cy = S * 0.5;
    g.clearRect(0, 0, S, S);
    if (typeof g.createRadialGradient === 'function') {
      const rg = g.createRadialGradient(cx, cy, 24, cx, cy, 122);
      rg.addColorStop(0.00, 'rgba(235,252,255,0.0)');
      rg.addColorStop(0.24, 'rgba(235,252,255,0.68)');
      rg.addColorStop(0.42, 'rgba(218,248,255,0.42)');
      rg.addColorStop(0.68, 'rgba(235,252,255,0.28)');
      rg.addColorStop(0.84, 'rgba(240,254,255,0.16)');
      rg.addColorStop(1.00, 'rgba(240,254,255,0.0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, S, S);
    }
    // Delicate bubbly lace foam flecks orbiting piling waterline
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + rnd() * 0.14;
      const rad = 36 + rnd() * 68;
      const br = 2.5 + rnd() * 7.5;
      g.fillStyle = `rgba(255,255,255,${(0.26 + rnd() * 0.44).toFixed(2)})`;
      g.beginPath();
      g.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, br, 0, Math.PI * 2);
      g.fill();
    }
  }, false);

  return { stuccoTimber, limestone, roofTeal, roofTerra, windowGlass, coastalBrick, woodPlank, plazaStone, awnWarm, awnSea, awnGold, sailCloth, cobbleStreet, foamRing };
}

/* ============================================================================
 * 2. STATIC GEOMETRY BUILDER (0 NaN, GUARANTEED OUTWARD NORMALS, CRISP UVs)
 * ============================================================================ */

// Concave anime roof & awning profile curve (t^1.25 via nested sqrt — fast, finite, zero exponent helper)
function curvedSlope(t) {
  if (t <= 0) return 0;
  return t * Math.sqrt(Math.sqrt(t));
}

function createGeoBuilder(T, track) {
  const pos = [];
  const nor = [];
  const uv = [];
  const _va = new T.Vector3();
  const _vb = new T.Vector3();
  const _vc = new T.Vector3();
  const _vd = new T.Vector3();
  const _nh = new T.Vector3();
  const _nm = new T.Matrix3();
  const _tv = new T.Vector3();
  const _tn = new T.Vector3();

  function safe(v) { return Number.isFinite(v) ? v : 0; }

  // Emits one triangle; automatically enforces outward CCW winding against (hnx, hny, hnz)
  function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, hnx, hny, hnz, ua, va, ub, vb, uc, vc) {
    ax = safe(ax); ay = safe(ay); az = safe(az);
    bx = safe(bx); by = safe(by); bz = safe(bz);
    cx = safe(cx); cy = safe(cy); cz = safe(cz);
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return; // skip degenerate zero-area tri
    if (nx * hnx + ny * hny + nz * hnz < 0) {
      // Flip winding to guarantee outward normal
      const tx = bx, ty = by, tz = bz, tu = ub, tv = vb;
      bx = cx; by = cy; bz = cz; ub = uc; vb = vc;
      cx = tx; cy = ty; cz = tz; uc = tu; vc = tv;
      nx = -nx; ny = -ny; nz = -nz;
    }
    const inv = 1 / Math.sqrt(lenSq);
    nx *= inv; ny *= inv; nz *= inv;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(safe(ua), safe(va), safe(ub), safe(vb), safe(uc), safe(vc));
  }

  function pushQuad(p0, p1, p2, p3, hint, u0, v0, u1, v1, u2, v2, u3, v3) {
    pushTri(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, hint.x, hint.y, hint.z, u0, v0, u1, v1, u2, v2);
    pushTri(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z, hint.x, hint.y, hint.z, u0, v0, u2, v2, u3, v3);
  }

  function xformHint(m4, hx, hy, hz) {
    _nm.getNormalMatrix(m4);
    _nh.set(hx, hy, hz).applyMatrix3(_nm);
    const l = _nh.length();
    if (l > 1e-6) _nh.divideScalar(l); else _nh.set(0, 1, 0);
    return _nh;
  }

  // Oriented box centered at (0,0,0) with crisp world-tiled or unit UVs
  function addBox(w, h, d, m4, uvTile = 0) {
    const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
    const tU = Array.isArray(uvTile) ? uvTile[0] : uvTile;
    const tV = Array.isArray(uvTile) ? uvTile[1] : uvTile;
    const su = (len) => (tU > 0 ? len / tU : 1);
    const sv = (len) => (tV > 0 ? len / tV : 1);

    const faces = [
      // +Z front
      [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [0, 0, 1], su(w), sv(h)],
      // -Z back
      [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [0, 0, -1], su(w), sv(h)],
      // +X right
      [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [1, 0, 0], su(d), sv(h)],
      // -X left
      [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-1, 0, 0], su(d), sv(h)],
      // +Y top
      [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd], [0, 1, 0], su(w), sv(d)],
      // -Y bottom
      [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd], [0, -1, 0], su(w), sv(d)],
    ];
    for (let i = 0; i < 6; i++) {
      const f = faces[i];
      _va.set(f[0][0], f[0][1], f[0][2]).applyMatrix4(m4);
      _vb.set(f[1][0], f[1][1], f[1][2]).applyMatrix4(m4);
      _vc.set(f[2][0], f[2][1], f[2][2]).applyMatrix4(m4);
      _vd.set(f[3][0], f[3][1], f[3][2]).applyMatrix4(m4);
      const hint = xformHint(m4, f[4][0], f[4][1], f[4][2]);
      pushQuad(_va, _vb, _vc, _vd, hint, 0, 0, f[5], 0, f[5], f[6], 0, f[6]);
    }
  }

  // Tapered battered rectangular frustum (y from 0 to h) — stone plinths & chimneys
  function addFrustum(wB, dB, wT, dT, h, m4, uvTile = 3.0) {
    const xb = wB * 0.5, zb = dB * 0.5, xt = wT * 0.5, zt = dT * 0.5;
    const su = (len) => (uvTile > 0 ? len / uvTile : 1);
    const faces = [
      [[-xb, 0, zb], [xb, 0, zb], [xt, h, zt], [-xt, h, zt], [0, 0.25, 1], su(wB), su(h)],
      [[xb, 0, -zb], [-xb, 0, -zb], [-xt, h, -zt], [xt, h, -zt], [0, 0.25, -1], su(wB), su(h)],
      [[xb, 0, zb], [xb, 0, -zb], [xt, h, -zt], [xt, h, zt], [1, 0.25, 0], su(dB), su(h)],
      [[-xb, 0, -zb], [-xb, 0, zb], [-xt, h, zt], [-xt, h, -zt], [-1, 0.25, 0], su(dB), su(h)],
      [[-xt, h, zt], [xt, h, zt], [xt, h, -zt], [-xt, h, -zt], [0, 1, 0], su(wT), su(dT)],
      [[-xb, 0, -zb], [xb, 0, -zb], [xb, 0, zb], [-xb, 0, zb], [0, -1, 0], su(wB), su(dB)],
    ];
    for (let i = 0; i < 6; i++) {
      const f = faces[i];
      _va.set(f[0][0], f[0][1], f[0][2]).applyMatrix4(m4);
      _vb.set(f[1][0], f[1][1], f[1][2]).applyMatrix4(m4);
      _vc.set(f[2][0], f[2][1], f[2][2]).applyMatrix4(m4);
      _vd.set(f[3][0], f[3][1], f[3][2]).applyMatrix4(m4);
      const hint = xformHint(m4, f[4][0], f[4][1], f[4][2]);
      pushQuad(_va, _vb, _vc, _vd, hint, 0, 0, f[5], 0, f[5], f[6], 0, f[6]);
    }
  }

  // Sculpted Mondstadt / Liyue double-pitch curved-eave gable roof (ridge along X, slopes ±Z, y from 0 at wallplate to h at ridge)
  function addGabledRoof(w, d, h, overX, overZ, m4, uvTile = 2.4, thickness = 0.2) {
    const halfX = w * 0.5 + overX;
    const halfZ = d * 0.5 + overZ;
    const steps = 4;
    const xSegs = 4;

    const ptTop = (ix, is, side) => {
      const xn = (ix / xSegs) * 2 - 1; // -1..1
      const x = xn * halfX;
      const u = is / steps; // 0=ridge, 1=eave
      const z = side * u * halfZ;
      const ax = Math.abs(xn);
      const kick = 0.16 * ax * ax * ax * (0.35 + 0.65 * u);
      const y = h * curvedSlope(1 - u) - 0.14 * u * u + kick;
      return [x, y, z];
    };
    const ptBot = (ix, is, side) => {
      const p = ptTop(ix, is, side);
      return [p[0], p[1] - thickness, p[2]];
    };

    const uScaleX = (halfX * 2) / uvTile;
    const slopeLen = Math.hypot(halfZ, h);
    const vScaleZ = slopeLen / uvTile;

    // Top & underside surfaces for front (+1) and back (-1) slopes
    for (const side of [1, -1]) {
      for (let ix = 0; ix < xSegs; ix++) {
        for (let is = 0; is < steps; is++) {
          const u0 = (ix / xSegs) * uScaleX;
          const u1 = ((ix + 1) / xSegs) * uScaleX;
          // flipY=true in CanvasTexture: higher v samples top of canvas, so ridge gets higher v and eave lower v
          const v0 = (1 - is / steps) * vScaleZ;
          const v1 = (1 - (is + 1) / steps) * vScaleZ;

          // Top tile surface
          const a = ptTop(ix, is, side), b = ptTop(ix + 1, is, side), c = ptTop(ix + 1, is + 1, side), e = ptTop(ix, is + 1, side);
          _va.set(a[0], a[1], a[2]).applyMatrix4(m4);
          _vb.set(b[0], b[1], b[2]).applyMatrix4(m4);
          _vc.set(c[0], c[1], c[2]).applyMatrix4(m4);
          _vd.set(e[0], e[1], e[2]).applyMatrix4(m4);
          const hintUp = xformHint(m4, 0, 1, side * 0.72);
          pushQuad(_va, _vb, _vc, _vd, hintUp, u0, v0, u1, v0, u1, v1, u0, v1);

          // Underside soffit (facing down)
          const ba = ptBot(ix, is, side), bb = ptBot(ix + 1, is, side), bc = ptBot(ix + 1, is + 1, side), be = ptBot(ix, is + 1, side);
          _va.set(ba[0], ba[1], ba[2]).applyMatrix4(m4);
          _vb.set(be[0], be[1], be[2]).applyMatrix4(m4);
          _vc.set(bc[0], bc[1], bc[2]).applyMatrix4(m4);
          _vd.set(bb[0], bb[1], bb[2]).applyMatrix4(m4);
          const hintDn = xformHint(m4, 0, -1, -side * 0.5);
          pushQuad(_va, _vb, _vc, _vd, hintDn, u0, v0, u0, v1, u1, v1, u1, v0);
        }

        // Eave fascia edge closing thickness at is = steps
        const t0 = ptTop(ix, steps, side), t1 = ptTop(ix + 1, steps, side);
        const b0 = ptBot(ix, steps, side), b1 = ptBot(ix + 1, steps, side);
        _va.set(b0[0], b0[1], b0[2]).applyMatrix4(m4);
        _vb.set(b1[0], b1[1], b1[2]).applyMatrix4(m4);
        _vc.set(t1[0], t1[1], t1[2]).applyMatrix4(m4);
        _vd.set(t0[0], t0[1], t0[2]).applyMatrix4(m4);
        const hintEdge = xformHint(m4, 0, 0, side);
        pushQuad(_va, _vb, _vc, _vd, hintEdge, 0, 0, 1, 0, 1, 0.2, 0, 0.2);
      }

      // Gable rake end caps closing thickness at ix = 0 (-X) and ix = xSegs (+X)
      for (const ix of [0, xSegs]) {
        const xDir = ix === 0 ? -1 : 1;
        for (let is = 0; is < steps; is++) {
          const t0 = ptTop(ix, is, side), t1 = ptTop(ix, is + 1, side);
          const b0 = ptBot(ix, is, side), b1 = ptBot(ix, is + 1, side);
          _va.set(b0[0], b0[1], b0[2]).applyMatrix4(m4);
          _vb.set(b1[0], b1[1], b1[2]).applyMatrix4(m4);
          _vc.set(t1[0], t1[1], t1[2]).applyMatrix4(m4);
          _vd.set(t0[0], t0[1], t0[2]).applyMatrix4(m4);
          const hintG = xformHint(m4, xDir, 0, 0);
          pushQuad(_va, _vb, _vc, _vd, hintG, 0, 0, 1, 0, 1, 0.2, 0, 0.2);
        }
      }
    }
  }

  // Matching curved triangular half-timbered gable end walls (under addGabledRoof)
  function addGableWall(w, d, h, m4, uvTile = 3.2) {
    const hx = w * 0.5;
    const hz = d * 0.5;
    const steps = 4;
    const yAt = (u) => Math.max(0.02, h * curvedSlope(1 - u) - 0.12 * u * u - 0.14);

    for (const xSide of [-1, 1]) {
      const x = xSide * hx;
      const hint = xformHint(m4, xSide, 0, 0);
      for (const zSide of [-1, 1]) {
        for (let s = 0; s < steps; s++) {
          const u0 = s / steps, u1 = (s + 1) / steps;
          const z0 = zSide * u0 * hz, z1 = zSide * u1 * hz;
          const y0 = yAt(u0), y1 = yAt(u1);
          const vBase = 0;
          const ua = (z0 + hz) / uvTile, ub = (z1 + hz) / uvTile;
          // Quad from base y=0 up to curved roof profile
          _va.set(x, 0, z0).applyMatrix4(m4);
          _vb.set(x, 0, z1).applyMatrix4(m4);
          _vc.set(x, y1, z1).applyMatrix4(m4);
          _vd.set(x, y0, z0).applyMatrix4(m4);
          pushQuad(_va, _vb, _vc, _vd, hint, ua, vBase, ub, vBase, ub, y1 / uvTile, ua, y0 / uvTile);
        }
      }
    }
  }

  // Sloped curved scalloped awning canopy (local width w along X, projection d along +Z, drop h downward)
  function addAwning(w, d, h, m4) {
    const hw = w * 0.5;
    const segs = 4;
    const thick = 0.06;
    const pt = (u) => [u * d, -h * curvedSlope(u)];

    for (let s = 0; s < segs; s++) {
      const u0 = s / segs, u1 = (s + 1) / segs;
      const [z0, y0] = pt(u0), [z1, y1] = pt(u1);
      // flipY=true: v=1 is top of awning canvas, v=0 is bottom trim/gold fringe on hanging valance
      const va0 = 1 - u0 * 0.85, va1 = 1 - u1 * 0.85;
      // Top canvas surface
      _va.set(-hw, y0, z0).applyMatrix4(m4);
      _vb.set(hw, y0, z0).applyMatrix4(m4);
      _vc.set(hw, y1, z1).applyMatrix4(m4);
      _vd.set(-hw, y1, z1).applyMatrix4(m4);
      const hUp = xformHint(m4, 0, 1, 0.45);
      pushQuad(_va, _vb, _vc, _vd, hUp, 0, va0, 1, va0, 1, va1, 0, va1);

      // Underside
      _va.set(-hw, y0 - thick, z0).applyMatrix4(m4);
      _vb.set(-hw, y1 - thick, z1).applyMatrix4(m4);
      _vc.set(hw, y1 - thick, z1).applyMatrix4(m4);
      _vd.set(hw, y0 - thick, z0).applyMatrix4(m4);
      const hDn = xformHint(m4, 0, -1, -0.45);
      pushQuad(_va, _vb, _vc, _vd, hDn, 0, va0, 0, va1, 1, va1, 1, va0);
    }

    // Hanging front scalloped valance flap (carries the bottom dark trim & gold stripe at v=0)
    const [zf, yf] = pt(1);
    const valH = 0.28;
    _va.set(-hw, yf, zf).applyMatrix4(m4);
    _vb.set(hw, yf, zf).applyMatrix4(m4);
    _vc.set(hw, yf - valH, zf).applyMatrix4(m4);
    _vd.set(-hw, yf - valH, zf).applyMatrix4(m4);
    pushQuad(_va, _vb, _vc, _vd, xformHint(m4, 0, 0, 1), 0, 0.15, 1, 0.15, 1, 0, 0, 0);

    _va.set(hw, yf, zf - 0.04).applyMatrix4(m4);
    _vb.set(-hw, yf, zf - 0.04).applyMatrix4(m4);
    _vc.set(-hw, yf - valH, zf - 0.04).applyMatrix4(m4);
    _vd.set(hw, yf - valH, zf - 0.04).applyMatrix4(m4);
    pushQuad(_va, _vb, _vc, _vd, xformHint(m4, 0, 0, -1), 1, 0.15, 0, 0.15, 0, 0, 1, 0);

    // Side triangular cheek flaps
    for (const sx of [-1, 1]) {
      const x = sx * hw;
      const hint = xformHint(m4, sx, 0, 0);
      _va.set(x, 0, 0).applyMatrix4(m4);
      _vb.set(x, yf, zf).applyMatrix4(m4);
      _vc.set(x, yf, 0).applyMatrix4(m4);
      pushTri(_va.x, _va.y, _va.z, _vb.x, _vb.y, _vb.z, _vc.x, _vc.y, _vc.z, hint.x, hint.y, hint.z, 0, 0, 0.3, 0.8, 0, 0.8);
    }
  }

  // Append any standard Three.js BufferGeometry (positive-scale m4 only)
  function addGeo(srcGeo, m4, uvMul = null, disposeSrc = false) {
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    const gu = g.attributes.uv;
    _nm.getNormalMatrix(m4);
    const mu = uvMul ? uvMul[0] : 1;
    const mv = uvMul ? uvMul[1] : 1;

    for (let i = 0; i < gp.count; i++) {
      _tv.fromBufferAttribute(gp, i).applyMatrix4(m4);
      _tn.fromBufferAttribute(gn, i).applyMatrix3(_nm);
      const l = _tn.length();
      if (Number.isFinite(l) && l > 1e-6) _tn.divideScalar(l);
      else _tn.set(0, 1, 0);

      pos.push(safe(_tv.x), safe(_tv.y), safe(_tv.z));
      nor.push(safe(_tn.x), safe(_tn.y), safe(_tn.z));
      if (gu) {
        uv.push(safe(gu.getX(i)) * mu, safe(gu.getY(i)) * mv);
      } else {
        uv.push(0, 0);
      }
    }
    if (g !== srcGeo) g.dispose();
    if (disposeSrc && srcGeo.dispose) srcGeo.dispose();
  }

  function build() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    return track(geo);
  }

  return { pushTri, pushQuad, addBox, addFrustum, addGabledRoof, addGableWall, addAwning, addGeo, build, get count() { return pos.length / 3; } };
}

/* ============================================================================
 * 3. CUSTOM SCULPTED PROPS (ORNATE STREETLAMP, CONICAL TURRET ROOF, SAILBOATS)
 * ============================================================================ */

function buildLampPostGeo(T, track) {
  const b = createGeoBuilder(T, track);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const p = new T.Vector3();
  const s = new T.Vector3(1, 1, 1);
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    p.set(x, y, z); e.set(rx, ry, rz); q.setFromEuler(e); return m.compose(p, q, s);
  };

  // Stepped octagonal iron base plinth
  b.addGeo(new T.CylinderGeometry(0.24, 0.34, 0.36, 8), mat(0, 0.18, 0), null, true);
  b.addGeo(new T.CylinderGeometry(0.16, 0.24, 0.34, 8), mat(0, 0.52, 0), null, true);
  // Tapered slender column
  b.addGeo(new T.CylinderGeometry(0.065, 0.115, 3.1, 8), mat(0, 2.22, 0), null, true);
  // Decorative collar ring
  b.addGeo(new T.CylinderGeometry(0.13, 0.13, 0.12, 8), mat(0, 3.68, 0), null, true);
  // Swan-neck curved iron hanging arm (+Z projection)
  b.addBox(0.08, 0.08, 0.72, mat(0, 3.92, 0.32, -0.25, 0, 0));
  b.addBox(0.06, 0.34, 0.06, mat(0, 3.74, 0.28, 0.62, 0, 0)); // scroll brace
  // Ornamental top finial & hexagonal lantern hood cap
  b.addGeo(new T.ConeGeometry(0.1, 0.38, 6), mat(0, 4.18, 0), null, true);
  b.addGeo(new T.ConeGeometry(0.32, 0.26, 6), mat(0, 3.94, 0.62), null, true);
  b.addGeo(new T.CylinderGeometry(0.24, 0.14, 0.09, 6), mat(0, 3.22, 0.62), null, true);
  // 3 thin lantern cage struts
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.addBox(0.03, 0.6, 0.03, mat(Math.cos(a) * 0.2, 3.56, 0.62 + Math.sin(a) * 0.2));
  }
  return b.build();
}

// Ornate wrought-iron wall-mounted coastal harbor lantern bracket & hexagonal cage
// Mounts flush at z = 0 facing +Z; glowing core sits centered at local (0, -0.15, 0.44)
function buildWallLanternGeo(T, track) {
  const b = createGeoBuilder(T, track);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const p = new T.Vector3();
  const s = new T.Vector3(1, 1, 1);
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    p.set(x, y, z); e.set(rx, ry, rz); q.setFromEuler(e); return m.compose(p, q, s);
  };

  // Sculpted iron wall backplate + decorative diamond finials
  b.addBox(0.15, 0.46, 0.05, mat(0, 0.04, 0.025));
  b.addBox(0.12, 0.12, 0.06, mat(0, 0.30, 0.03, 0, 0, Math.PI * 0.25));
  b.addBox(0.12, 0.12, 0.06, mat(0, -0.22, 0.03, 0, 0, Math.PI * 0.25));
  // Horizontal iron wall arm + curved S-scroll lower brace + upper ornamental curl
  b.addBox(0.055, 0.055, 0.48, mat(0, 0.18, 0.24));
  b.addBox(0.045, 0.34, 0.045, mat(0, 0.03, 0.18, 0.88, 0, 0));
  b.addBox(0.04, 0.14, 0.04, mat(0, 0.25, 0.16, -0.52, 0, 0));
  // Small iron suspension ring
  b.addGeo(new T.CylinderGeometry(0.03, 0.03, 0.09, 6), mat(0, 0.12, 0.44), null, true);
  // Pagoda hexagonal iron lantern hood + spire finial
  b.addGeo(new T.ConeGeometry(0.22, 0.17, 6), mat(0, 0.04, 0.44), null, true);
  b.addGeo(new T.ConeGeometry(0.045, 0.13, 6), mat(0, 0.17, 0.44), null, true);
  // 4 slender cage corner bars framing the warm glowing amber glass
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    b.addBox(0.024, 0.32, 0.024, mat(Math.cos(a) * 0.145, -0.15, 0.44 + Math.sin(a) * 0.145));
  }
  // Tapered bottom lantern dish & drop finial
  b.addGeo(new T.CylinderGeometry(0.16, 0.09, 0.08, 6), mat(0, -0.34, 0.44), null, true);
  b.addGeo(new T.ConeGeometry(0.045, 0.13, 6), mat(0, -0.43, 0.44, Math.PI, 0, 0), null, true);
  return b.build();
}

// Gilded coastal weathervane wind-pointer (slender arrow + forked tail + mini sailing-ship silhouette)
function buildWeathervanePointerGeo(T, track) {
  const b = createGeoBuilder(T, track);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const p = new T.Vector3();
  const s = new T.Vector3(1, 1, 1);
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    p.set(x, y, z); e.set(rx, ry, rz); q.setFromEuler(e); return m.compose(p, q, s);
  };

  // Horizontal arrow shaft (+Z = windward point, -Z = swallowtail fin)
  b.addBox(0.045, 0.045, 1.38, mat(0, 0, 0));
  b.addGeo(new T.CylinderGeometry(0.09, 0.09, 0.16, 8), mat(0, 0, 0), null, true);
  // Pointed windward star-spearhead
  b.addGeo(new T.ConeGeometry(0.11, 0.34, 4), mat(0, 0, 0.80, Math.PI * 0.5, 0, 0), null, true);
  // Ornate forked swallowtail weathervane fin at tail (-Z)
  b.addBox(0.032, 0.26, 0.36, mat(0, 0.08, -0.56, -0.22, 0, 0));
  b.addBox(0.032, 0.24, 0.34, mat(0, -0.07, -0.55, 0.22, 0, 0));
  // Miniature gilded coastal sailing-ship silhouette perched atop the shaft
  b.addBox(0.045, 0.12, 0.56, mat(0, 0.14, 0.02));
  b.addBox(0.036, 0.44, 0.04, mat(0, 0.36, 0.04));
  b.addBox(0.028, 0.30, 0.24, mat(0, 0.38, -0.08, -0.15, 0, 0));
  b.addBox(0.028, 0.24, 0.18, mat(0, 0.34, 0.18, 0.28, 0, 0));
  return b.build();
}

// Single crisp triangular maritime festival pennant (pivots at y = 0 along top edge, hangs to -0.58)
function buildPennantGeo(T, track) {
  const b = createGeoBuilder(T, track);
  const hw = 0.21;
  const h = 0.58;
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const n = new T.Vector3(0, 0, 1);
  // Two-tier subtle curved pennant triangle so it catches sunlit cel shading cleanly
  b.pushQuad(
    v(-hw, 0, 0), v(hw, 0, 0),
    v(hw * 0.52, -h * 0.48, 0.028), v(-hw * 0.52, -h * 0.48, 0.028),
    n, 0, 1, 1, 1, 0.76, 0.5, 0.24, 0.5
  );
  b.pushTri(
    -hw * 0.52, -h * 0.48, 0.028,
    hw * 0.52, -h * 0.48, 0.028,
    0, -h, -0.018,
    0, 0, 1, 0.24, 0.5, 0.76, 0.5, 0.5, 0
  );
  return b.build();
}

function buildCurvedTurretRoofGeo(T, track, radius, height) {
  // LatheGeometry profile ordered bottom-to-top so every normal & triangle winding faces OUTWARD
  const pts = [
    new T.Vector2(0.02, -0.12),
    new T.Vector2(radius * 1.04, -0.18),
    new T.Vector2(radius * 1.12, -0.06),
    new T.Vector2(radius * 0.88, height * 0.10),
    new T.Vector2(radius * 0.56, height * 0.34),
    new T.Vector2(radius * 0.24, height * 0.66),
    new T.Vector2(0.02, height),
  ];
  const geo = new T.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return track(geo);
}

function buildSailboatGeometries(T, track, scale = 1.0) {
  const hullB = createGeoBuilder(T, track);
  const trimB = createGeoBuilder(T, track);
  const sailB = createGeoBuilder(T, track);

  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const p = new T.Vector3();
  const sc = new T.Vector3(1, 1, 1);
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0) => {
    p.set(x * scale, y * scale, z * scale); e.set(rx, ry, rz); q.setFromEuler(e); sc.set(scale, scale, scale);
    return m.compose(p, q, sc);
  };
  const idM = new T.Matrix4();

  // Multi-station lofted curved fantasy coastal boat hull (+Z = pointed bow, -Z = stern)
  // Stations: [z, halfBeamDeck, halfBeamChine, keelY, chineY, gunwaleY]
  const stations = [
    [-3.4, 0.72, 0.42, -0.35, 0.05, 0.88],
    [-2.2, 1.18, 0.82, -0.68, -0.18, 0.72],
    [-0.6, 1.38, 0.98, -0.78, -0.26, 0.64],
    [ 1.0, 1.26, 0.84, -0.74, -0.22, 0.70],
    [ 2.5, 0.78, 0.42, -0.52, -0.06, 0.88],
    [ 3.9, 0.0,  0.0,  -0.05,  0.34, 1.18],
  ];
  const S = scale;
  const v3 = (x, y, z) => new T.Vector3(x * S, y * S, z * S);

  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    const u0 = i / (stations.length - 1), u1 = (i + 1) / (stations.length - 1);
    const trimOffA = a[1] > 0.01 ? 0.035 : 0;
    const trimOffB = b[1] > 0.01 ? 0.035 : 0;
    for (const side of [-1, 1]) {
      // Lower hull (keel -> chine)
      const k0 = v3(0, a[3], a[0]), k1 = v3(0, b[3], b[0]);
      const c0 = v3(side * a[2], a[4], a[0]), c1 = v3(side * b[2], b[4], b[0]);
      const g0 = v3(side * a[1], a[5], a[0]), g1 = v3(side * b[1], b[5], b[0]);
      const d0 = v3(side * a[1] * 0.88, a[5] - 0.16, a[0]);
      const d1 = v3(side * b[1] * 0.88, b[5] - 0.16, b[0]);

      hullB.pushQuad(k0, k1, c1, c0, new T.Vector3(side * 0.6, -0.8, 0), u0 * 2, 0, u1 * 2, 0, u1 * 2, 0.5, u0 * 2, 0.5);
      // Upper hull topsides (chine -> gunwale)
      hullB.pushQuad(c0, c1, g1, g0, new T.Vector3(side, 0.15, 0), u0 * 2, 0.5, u1 * 2, 0.5, u1 * 2, 1, u0 * 2, 1);
      // Gunwale top rail inward to inner bulwark
      hullB.pushQuad(g0, g1, d1, d0, new T.Vector3(0, 1, 0), u0 * 2, 0, u1 * 2, 0, u1 * 2, 0.2, u0 * 2, 0.2);

      // Painted coastal hull sheer trim band tapering cleanly to x = 0 at bow stem
      const tBot0 = v3(side * (a[1] * 0.94 + trimOffA), a[5] - 0.26, a[0]);
      const tBot1 = v3(side * (b[1] * 0.94 + trimOffB), b[5] - 0.26, b[0]);
      const tTop0 = v3(side * (a[1] + trimOffA), a[5] - 0.02, a[0]);
      const tTop1 = v3(side * (b[1] + trimOffB), b[5] - 0.02, b[0]);
      trimB.pushQuad(tBot0, tBot1, tTop1, tTop0, new T.Vector3(side, 0.1, 0), u0, 0, u1, 0, u1, 1, u0, 1);
    }

    // Wooden main deck surface flush with inner gunwale rail (watertight bow point at x = 0)
    const dp0 = v3(-a[1] * 0.88, a[5] - 0.16, a[0]);
    const ds0 = v3( a[1] * 0.88, a[5] - 0.16, a[0]);
    const ds1 = v3( b[1] * 0.88, b[5] - 0.16, b[0]);
    const dp1 = v3(-b[1] * 0.88, b[5] - 0.16, b[0]);
    hullB.pushQuad(dp0, ds0, ds1, dp1, new T.Vector3(0, 1, 0), 0, u0 * 2, 1, u0 * 2, 1, u1 * 2, 0, u1 * 2);
  }

  // Solid timber bow stempost & curved cutwater knee closing the bow cleanly from every angle
  hullB.addBox(0.18, 1.48, 0.26, mat(0, 0.62, 3.86, 0.12, 0, 0), 2.0);
  hullB.addBox(0.16, 0.22, 1.56, mat(0, -0.32, 3.22, -0.32, 0, 0), 2.0);
  trimB.addBox(0.22, 0.24, 0.30, mat(0, 1.32, 3.96, 0.12, 0, 0), 1.5);

  // Stern transom closure
  const st = stations[0];
  hullB.pushQuad(
    v3(-st[2], st[4], st[0]), v3(st[2], st[4], st[0]),
    v3(st[1], st[5], st[0]), v3(-st[1], st[5], st[0]),
    new T.Vector3(0, 0, -1), 0, 0, 1, 0, 1, 1, 0, 1
  );
  hullB.pushTri(
    0, st[3] * S, st[0] * S,
    st[2] * S, st[4] * S, st[0] * S,
    -st[2] * S, st[4] * S, st[0] * S,
    0, -0.2, -1, 0.5, 0, 1, 0.5, 0, 0.5
  );

  // Small aft cabin deckhouse + stern rudder + benches
  hullB.addBox(1.45, 0.62, 1.55, mat(0, 0.78, -1.85), 2.0);
  trimB.addBox(1.58, 0.12, 1.68, mat(0, 1.12, -1.85), 2.0);
  hullB.addBox(0.12, 0.95, 0.55, mat(0, 0.12, -3.68), 2.0); // rudder
  hullB.addBox(1.85, 0.12, 0.42, mat(0, 0.56, 0.95), 2.0); // forward thwart bench

  // Tall tapered mast, horizontal boom, upper gaff spar, and angled bowsprit
  hullB.addGeo(new T.CylinderGeometry(0.085, 0.145, 7.6, 8), mat(0, 4.15, 0.35), null, true);
  hullB.addGeo(new T.CylinderGeometry(0.055, 0.075, 3.6, 6), mat(0, 2.05, -1.35, Math.PI * 0.5, 0, 0), null, true); // boom
  hullB.addGeo(new T.CylinderGeometry(0.045, 0.06, 2.8, 6), mat(0, 6.25, -0.85, Math.PI * 0.42, 0, 0), null, true); // gaff
  hullB.addGeo(new T.CylinderGeometry(0.045, 0.085, 2.5, 6), mat(0, 1.38, 4.45, Math.PI * 0.41, 0, 0), null, true); // bowsprit
  trimB.addGeo(new T.OctahedronGeometry(0.22, 0), mat(0, 8.05, 0.35), null, true); // masthead finial

  // Billowing curved cream mainsail (6x6 cloth grid bowing gently in coastal breeze)
  const segU = 6, segV = 6;
  const sailPt = (u, v) => {
    // u: 0=luff (along mast z=0.25) -> 1=leech (aft z=-2.95)
    // v: 0=foot (y=2.1) -> 1=head (y=6.75 tapered toward mast)
    const topZ = 0.22 - u * (3.15 - v * 0.72);
    const y = 2.15 + v * (4.72 - u * 0.75);
    const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.68 + Math.sin(u * Math.PI) * 0.14;
    return v3(belly, y, topZ);
  };
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const u0 = iu / segU, u1 = (iu + 1) / segU;
      const v0 = iv / segV, v1 = (iv + 1) / segV;
      sailB.pushQuad(
        sailPt(u0, v0), sailPt(u1, v0), sailPt(u1, v1), sailPt(u0, v1),
        new T.Vector3(1, 0.1, 0), u0, v0, u1, v0, u1, v1, u0, v1
      );
    }
  }

  // Forward triangular jib sail (curved gracefully from masthead to bowsprit)
  const jibSeg = 4;
  for (let i = 0; i < jibSeg; i++) {
    const t0 = i / jibSeg, t1 = (i + 1) / jibSeg;
    const f0 = v3(Math.sin(t0 * Math.PI) * 0.26, 2.0 + t0 * 4.5, 4.95 - t0 * 4.55);
    const f1 = v3(Math.sin(t1 * Math.PI) * 0.26, 2.0 + t1 * 4.5, 4.95 - t1 * 4.55);
    const clew = v3(0.32, 2.18, 0.58);
    sailB.pushTri(f0.x, f0.y, f0.z, f1.x, f1.y, f1.z, clew.x, clew.y, clew.z, 1, 0.2, 0.2, 0.1, t0, 0.1, t1, 0.6, 0.1);
  }

  // Fluttering masthead pennant ribbon
  const p0 = v3(0, 7.92, 0.32);
  const p1 = v3(0, 7.56, 0.32);
  const p2 = v3(0.24, 7.72, -0.55);
  const p3 = v3(0.12, 7.76, -1.55);
  trimB.pushTri(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, 1, 0, 0, 0, 1, 0, 0, 0.5, 0.5);
  trimB.pushTri(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z, 1, 0, 0, 0, 1, 0.5, 0.5, 1, 0.5);
  trimB.pushTri(p1.x, p1.y, p1.z, p3.x, p3.y, p3.z, p2.x, p2.y, p2.z, 1, 0, 0, 0, 0, 1, 0.5, 0.5, 0.5);

  // Guard unused variable check
  void idM;

  return { hullGeo: hullB.build(), trimGeo: trimB.build(), sailGeo: sailB.build() };
}

/* ============================================================================
 * 4. MAIN PORT CITY BUILDER
 * ============================================================================ */

export function buildPortCity(ctx) {
  const T = ctx.THREE;
  const C = ctx.city;
  const toon = ctx.toon || ((c, o) => new T.MeshToonMaterial(Object.assign({ color: c }, o || {})));
  const root = new T.Group();
  root.name = 'port_city';
  const disposables = [];
  const track = (o) => { disposables.push(o); return o; };
  const baseY = C.y;
  const waterY = typeof ctx.WATER_Y === 'number' ? ctx.WATER_Y : -1.2;

  // Procedural 512x512 hand-painted architectural textures (SRGBColorSpace, anisotropy 8)
  const tex = buildProceduralTextures(T, track);

  // Shared materials (one shader program each; textures add ZERO extra draw calls)
  const M = {
    stone: track(toon(0xffffff, { map: tex.limestone })),
    cobble: track(toon(0xffffff, { map: tex.cobbleStreet })),
    pilingMoss: track(toon(0x2e4c36)),
    foamRing: track(new T.MeshBasicMaterial({ map: tex.foamRing, color: 0xecfbff, transparent: true, opacity: 0.72, depthWrite: false, side: T.DoubleSide })),
    stoneDark: track(toon(0x525666)),
    marble: track(toon(0xf5f0e6)),
    plazaStone: track(toon(0xffffff, { map: tex.plazaStone })),
    plaster: track(toon(0xffffff, { map: tex.stuccoTimber })),
    timberDark: track(toon(0x583825, { map: tex.woodPlank })),
    wood: track(toon(0xffffff, { map: tex.woodPlank })),
    roofTeal: track(toon(0xffffff, { map: tex.roofTeal })),
    roofTerra: track(toon(0xffffff, { map: tex.roofTerra })),
    brick: track(toon(0xffffff, { map: tex.coastalBrick })),
    window: track(toon(0xffffff, { map: tex.windowGlass, emissive: 0xffb84a, emissiveMap: tex.windowGlass, emissiveIntensity: 0.12 })),
    shutter: track(toon(0x3a7a88)),
    gold: track(toon(0xf2ca6c, { emissive: 0x5c3c08, emissiveIntensity: 0.28 })),
    iron: track(toon(0x2f3542)),
    rope: track(toon(0xc8a46e)),
    awnWarm: track(toon(0xffffff, { map: tex.awnWarm })),
    awnSea: track(toon(0xffffff, { map: tex.awnSea })),
    awnGold: track(toon(0xffffff, { map: tex.awnGold })),
    bannerBlue: track(toon(0x2b6fd2, { side: T.DoubleSide })),
    bannerGold: track(toon(0xf4c45a, { side: T.DoubleSide })),
    pennant: track(toon(0xffffff, { side: T.DoubleSide })),
    sail: track(toon(0xffffff, { map: tex.sailCloth, side: T.DoubleSide })),
    foliage: track(toon(0x46a356)),
    flowerA: track(toon(0xff6f9f)),
    flowerB: track(toon(0xffe55c)),
    flowerC: track(toon(0x63c8ff)),
    lampGlow: track(toon(0xfff2c6, { emissive: 0xffbe55, emissiveIntensity: 0.18 })),
    water: track(new T.MeshBasicMaterial({ color: 0x6ae4ff, transparent: true, opacity: 0.72, side: T.DoubleSide })),
    crystal: track(new T.MeshBasicMaterial({ color: 0xa4f6ff })),
    goldHalo: track(new T.MeshBasicMaterial({ color: 0xffe088, transparent: true, opacity: 0.85, side: T.DoubleSide })),
    crystalHalo: track(new T.MeshBasicMaterial({ color: 0xbef9ff, transparent: true, opacity: 0.65, side: T.DoubleSide })),
  };

  // Static per-material geometry accumulators (dramatically fewer draw calls + zero UV stretch)
  const B = {
    stone: createGeoBuilder(T, track),
    cobble: createGeoBuilder(T, track),
    moss: createGeoBuilder(T, track),
    brick: createGeoBuilder(T, track),
    dark: createGeoBuilder(T, track),
    gold: createGeoBuilder(T, track),
    plaster: createGeoBuilder(T, track),
    timber: createGeoBuilder(T, track),
    wood: createGeoBuilder(T, track),
    roofTeal: createGeoBuilder(T, track),
    roofTerra: createGeoBuilder(T, track),
    win: createGeoBuilder(T, track),
    shutter: createGeoBuilder(T, track),
    awnWarm: createGeoBuilder(T, track),
    awnSea: createGeoBuilder(T, track),
    awnGold: createGeoBuilder(T, track),
    rope: createGeoBuilder(T, track),
  };

  // Matrix composition helpers (one-time build only; alias-free fresh Matrix4 per transform; never called in update)
  const _mSub = new T.Matrix4();
  const _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1);

  function composeM(out, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _p.set(x, y, z);
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _s.set(sx, sy, sz);
    return out.compose(_p, _q, _s);
  }
  function worldM(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    return composeM(new T.Matrix4(), x, y, z, rx, ry, rz, sx, sy, sz);
  }
  function localM(parentM, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    composeM(_mSub, x, y, z, rx, ry, rz, sx, sy, sz);
    return new T.Matrix4().multiplyMatrices(parentM, _mSub);
  }

  const _mInst = new T.Matrix4();
  const _cInst = new T.Color();
  function instanced(geo, mat, items, shadow = false, name = '') {
    if (!items.length) return null;
    const im = track(new T.InstancedMesh(geo, mat, items.length));
    if (name) im.name = name;
    let hasColor = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.m4) {
        im.setMatrixAt(i, it.m4);
      } else {
        composeM(_mInst, it.x, it.y, it.z, it.rx || 0, it.ry || 0, it.rz || 0, it.sx || 1, it.sy || 1, it.sz || 1);
        im.setMatrixAt(i, _mInst);
      }
      if (it.color !== undefined) {
        _cInst.setHex(it.color);
        im.setColorAt(i, _cInst);
        hasColor = true;
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (hasColor && im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = shadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    root.add(im);
    return im;
  }

  const local = (lx, lz) => ({ x: C.x + lx, z: C.z + lz });

  // Reusable shared primitive geometries for static merging (disposed at end of build)
  const noTrack = (o) => o;
  const tmpTurretRoof = buildCurvedTurretRoofGeo(T, noTrack, 2.35, 3.2);
  const tmpGateTurretRoof = buildCurvedTurretRoofGeo(T, noTrack, 2.55, 3.8);
  const tmpSpireRoof = buildCurvedTurretRoofGeo(T, noTrack, 1.25, 2.8);
  const tmpFinial = (() => {
    const pts = [
      new T.Vector2(0.02, 0),
      new T.Vector2(0.18, 0.14),
      new T.Vector2(0.08, 0.34),
      new T.Vector2(0.20, 0.56),
      new T.Vector2(0.07, 0.78),
      new T.Vector2(0.015, 1.35),
    ];
    const g = new T.LatheGeometry(pts, 8);
    g.computeVertexNormals();
    return g;
  })();
  const tmpBarrel = (() => {
    const pts = [
      new T.Vector2(0.01, 0),
      new T.Vector2(0.32, 0.02),
      new T.Vector2(0.40, 0.44),
      new T.Vector2(0.32, 0.88),
      new T.Vector2(0.01, 0.90),
    ];
    const g = new T.LatheGeometry(pts, 10);
    g.computeVertexNormals();
    return g;
  })();
  const tmpRopeCoil = new T.TorusGeometry(0.38, 0.11, 7, 14);
  const tmpTowerCyl = new T.CylinderGeometry(1.72, 2.02, 6.8, 10);
  const tmpTowerCollar = new T.CylinderGeometry(2.05, 1.85, 0.55, 10);

  // Instanced repeat collectors (shared across buildings, plaza, and pier)
  const lampPostItems = [];
  const wallLanternItems = [];
  const lampGlowItems = [];
  const foliageItems = [];
  const flowerAItems = [];
  const flowerBItems = [];
  const flowerCItems = [];
  const weathervaneItems = [];
  const pennantItems = [];
  const pilingFoamItems = [];
  const _wPos = new T.Vector3();

  // Helper: mount a sculpted wrought-iron glowing harbor lantern flush on a wall (local +Z outward)
  function addWallLantern(parentM, lx, ly, lz, rotY = 0, sc = 1) {
    const lm = localM(parentM, lx, ly, lz, 0, rotY, 0, sc, sc, sc);
    wallLanternItems.push({ m4: lm });
    _wPos.set(0, -0.15, 0.44).applyMatrix4(lm);
    lampGlowItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.40 * sc, sy: 0.52 * sc, sz: 0.40 * sc });
  }

  // Helper: carved multi-part Mondstadt wooden eave / jetty support bracket (corbel) projecting along +Z
  function addEaveCorbel(parentM, lx, ly, lz, rotY = 0, sc = 1) {
    const cm = localM(parentM, lx, ly, lz, 0, rotY, 0, sc, sc, sc);
    // Wall backing cleat + cantilevered upper arm + stepped mid scroll shelf + angled knee brace + drop tip
    B.timber.addBox(0.18, 0.64, 0.12, localM(cm, 0, -0.28, 0.05), 2.0);
    B.timber.addBox(0.20, 0.18, 0.80, localM(cm, 0, 0.02, 0.40), 2.0);
    B.timber.addBox(0.17, 0.15, 0.52, localM(cm, 0, -0.13, 0.28), 2.0);
    B.timber.addBox(0.15, 0.60, 0.15, localM(cm, 0, -0.32, 0.28, 0.82, 0, 0), 2.0);
    B.timber.addBox(0.16, 0.18, 0.16, localM(cm, 0, -0.09, 0.72), 2.0);
  }

  // Helper: sculpted coastal weathervane (wrought-iron mast & cardinal cross + swiveling gilded ship vane)
  function addWeathervane(parentM, lx, ly, lz, sc = 1, phase = 0) {
    const vm = localM(parentM, lx, ly, lz, 0, 0, 0, sc, sc, sc);
    // Iron mast seated cleanly down into ridge beam + cardinal N/S/E/W arms
    B.dark.addGeo(new T.CylinderGeometry(0.038, 0.052, 1.48, 6), localM(vm, 0, 0.66, 0), null, true);
    B.dark.addBox(0.86, 0.036, 0.036, localM(vm, 0, 0.96, 0), 0);
    B.dark.addBox(0.036, 0.036, 0.86, localM(vm, 0, 0.96, 0), 0);
    // Gilded base collar, upper filigree orb, and 4 cardinal gold compass points
    B.gold.addGeo(new T.CylinderGeometry(0.13, 0.17, 0.16, 8), localM(vm, 0, 0.06, 0), null, true);
    B.gold.addGeo(new T.OctahedronGeometry(0.10, 0), localM(vm, 0, 0.96, 0), null, true);
    for (const [cx, cz] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) {
      B.gold.addGeo(new T.OctahedronGeometry(0.075, 0), localM(vm, cx, 0.96, cz), null, true);
    }
    _wPos.set(0, 1.38, 0).applyMatrix4(vm);
    weathervaneItems.push({
      x: _wPos.x, y: _wPos.y, z: _wPos.z,
      sc, baseRy: phase * 1.15, ph: phase,
      sx: sc, sy: sc, sz: sc, ry: phase * 1.15,
    });
  }

  // Helper: festive colorful maritime pennant garland strung gracefully on a catenary rope
  const PENNANT_PALETTE = [0xe84b44, 0xf7ca48, 0x2f9ce0, 0xfdf4dc, 0x2ab8a4];
  const _gDir = new T.Vector3();
  const _gUp = new T.Vector3();
  const _gSide = new T.Vector3();
  const _gRealUp = new T.Vector3();
  function addPennantGarland(p0, p1, sag = 0.55, count = 12, spanIdx = 0) {
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const hLen = Math.hypot(dx, dz);
    if (hLen < 0.3) return;
    const ry = Math.atan2(-dz, dx);
    const ropeSegs = Math.max(8, Math.min(18, Math.round(hLen * 1.1)));
    const ptAt = (u) => ({
      x: p0.x + dx * u,
      y: p0.y + (p1.y - p0.y) * u - sag * 4 * u * (1 - u),
      z: p0.z + dz * u,
    });

    // Static catenary hemp rope segments merged cleanly into B.rope
    let prev = ptAt(0);
    for (let s = 1; s <= ropeSegs; s++) {
      const cur = ptAt(s / ropeSegs);
      _gDir.set(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
      const segLen = _gDir.length();
      if (segLen > 1e-4) {
        _gDir.divideScalar(segLen);
        _gUp.set(0, 1, 0);
        if (Math.abs(_gDir.y) > 0.96) _gUp.set(1, 0, 0);
        _gSide.crossVectors(_gDir, _gUp).normalize();
        _gRealUp.crossVectors(_gSide, _gDir).normalize();
        const segM = new T.Matrix4().makeBasis(_gDir, _gRealUp, _gSide);
        segM.setPosition((prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5, (prev.z + cur.z) * 0.5);
        B.rope.addBox(segLen + 0.04, 0.048, 0.048, segM, 0);
      }
      prev = cur;
    }

    // Colorful fluttering triangular pennants spaced evenly along the catenary
    const nPen = Math.max(4, count);
    for (let i = 0; i < nPen; i++) {
      const u = (i + 0.5) / nPen;
      const pt = ptAt(u);
      const dyDu = (p1.y - p0.y) - sag * 4 * (1 - 2 * u);
      const slopeRz = Math.atan2(dyDu, hLen);
      const col = PENNANT_PALETTE[(i + spanIdx * 2) % PENNANT_PALETTE.length];
      const sc = 0.88 + ((i * 7 + spanIdx * 3) % 3) * 0.08;
      pennantItems.push({
        x: pt.x, y: pt.y - 0.015, z: pt.z,
        ry, rz: slopeRz, rx: 0,
        sx: sc, sy: sc, sz: sc,
        ph: spanIdx * 1.37 + u * 4.6,
        amp: 0.24 + (i % 3) * 0.05,
        color: col,
      });
    }
  }

  // Animated waving banner records (mutated in update with 0 allocations)
  const banners = [];
  function addWavingBanner(parent, wx, wy, wz, ry, width, height, mat, phase, withBar = true) {
    const pivot = new T.Group();
    pivot.position.set(wx, wy, wz);
    pivot.rotation.y = ry;
    parent.add(pivot);

    // Tapered swallowtail heraldic banner plane (custom non-indexed quad with swallowtail notch)
    const gb = createGeoBuilder(T, track);
    const hw = width * 0.5;
    const midY = -height * 0.78;
    const tipY = -height;
    const v = (x, y, z) => new T.Vector3(x, y, z);
    const nF = new T.Vector3(0, 0, 1);
    gb.pushQuad(v(-hw, 0, 0), v(hw, 0, 0), v(hw, midY, 0), v(-hw, midY, 0), nF, 0, 1, 1, 1, 1, 0.2, 0, 0.2);
    // Swallowtail left & right points
    gb.pushTri(-hw, midY, 0, 0, midY, 0, -hw, tipY, 0, 0, 0, 1, 0, 0.2, 0.5, 0.2, 0, 0);
    gb.pushTri(0, midY, 0, hw, midY, 0, hw, tipY, 0, 0, 0, 1, 0.5, 0.2, 1, 0.2, 1, 0);
    const cloth = new T.Mesh(gb.build(), mat);
    cloth.castShadow = false;
    cloth.receiveShadow = false;
    pivot.add(cloth);

    if (withBar) {
      const bm = worldM(wx, wy + 0.06, wz, 0, ry, 0);
      B.gold.addBox(width + 0.45, 0.12, 0.12, bm, 0);
      B.gold.addBox(0.2, 0.2, 0.2, localM(bm, -(width * 0.5 + 0.24), 0, 0), 0);
      B.gold.addBox(0.2, 0.2, 0.2, localM(bm, width * 0.5 + 0.24, 0, 0), 0);
      // Support bracket arms tying banner rod cleanly back into turret/wall
      B.dark.addBox(0.08, 0.08, 0.65, localM(bm, -width * 0.32, 0, -0.34), 0);
      B.dark.addBox(0.08, 0.08, 0.65, localM(bm,  width * 0.32, 0, -0.34), 0);
    }
    banners.push({ pivot, ph: phase });
  }

  /* ---------- 1. City Wall Ring (North Half + Flanks; West Causeway Arch; South Harbor Open) ---------- */
  const wallR = C.r - 4;
  const N = 28;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = ((i + 1) / N) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const ca = Math.cos(am);
    const sa = Math.sin(am);
    if (sa > 0.45) continue;                         // south harbor opening (+z)
    if (Math.abs(ca) < 0.12 && sa < 0) continue;     // grand north gate gap (-z)

    const p = local(ca * wallR, sa * wallR);
    const len = 2 * wallR * Math.sin(Math.PI / N) + 0.5;
    const ry = -am + Math.PI / 2;
    const segM = worldM(p.x, baseY, p.z, 0, ry, 0);

    // West causeway postern archway facing Aether Metropolis causeway (i === 13)
    if (i === 13) {
      for (const s of [-1, 1]) {
        B.stone.addFrustum(2.2, 2.4, 1.9, 2.1, 5.4, localM(segM, s * (len * 0.34), -0.4, 0), 3.0);
        B.dark.addBox(2.2, 0.45, 2.3, localM(segM, s * (len * 0.34), 5.2, 0), 0);
      }
      B.stone.addBox(len * 0.72, 1.35, 2.0, localM(segM, 0, 4.95, 0), 3.0);
      B.gold.addBox(1.5, 0.75, 2.18, localM(segM, 0, 4.95, 0), 0);
      continue;
    }

    // Battered dressed coastal limestone wall + parapet cornice
    B.stone.addFrustum(len, 2.1, len, 1.6, 4.8, localM(segM, 0, -0.4, 0), 3.2);
    B.stone.addBox(len + 0.1, 0.35, 1.95, localM(segM, 0, 4.55, 0), 3.2);
    for (let k = -1; k <= 1; k++) {
      B.dark.addBox(1.05, 0.72, 1.85, localM(segM, k * len * 0.33, 5.05, 0), 0);
    }

    // Octagonal corner guard towers with curved conical teal roofs & gilded finials
    if (i % 4 === 0) {
      const tm = worldM(p.x, baseY, p.z);
      B.stone.addGeo(tmpTowerCyl, localM(tm, 0, 3.0, 0), [2.5, 2.0]);
      B.stone.addGeo(tmpTowerCollar, localM(tm, 0, 6.4, 0), [2.5, 0.5]);
      B.roofTeal.addGeo(tmpTurretRoof, localM(tm, 0, 6.72, 0), [3.0, 1.8]);
      B.gold.addGeo(tmpFinial, localM(tm, 0, 9.75, 0, 0, 0, 0, 1.15, 1.15, 1.15));
    }
  }

  /* ---------- 2. Grand North Gate (Sculpted Arched Stone Gateway + Guard Turrets + Crest + Banners) ---------- */
  const gp = local(0, -wallR);
  const gateM = worldM(gp.x, baseY, gp.z);

  // Flanking octagonal guard turrets (x = ±4.7)
  for (const s of [-1, 1]) {
    const tx = s * 4.7;
    B.stone.addFrustum(4.1, 4.1, 3.6, 3.6, 2.0, localM(gateM, tx, -0.5, 0), 2.8);
    B.stone.addGeo(new T.CylinderGeometry(1.85, 2.05, 7.6, 8), localM(gateM, tx, 5.1, 0), [2.5, 2.4], true);
    B.stone.addGeo(new T.CylinderGeometry(2.22, 1.98, 0.65, 8), localM(gateM, tx, 9.05, 0), [2.6, 0.5], true);
    // Arrow-slit recesses & gold cornice ring
    B.dark.addBox(0.32, 1.45, 3.92, localM(gateM, tx, 6.0, 0), 0);
    B.gold.addGeo(new T.CylinderGeometry(2.28, 2.28, 0.22, 8), localM(gateM, tx, 9.45, 0), null, true);
    // Curved conical teal roof + tall gilded spire finial
    B.roofTeal.addGeo(tmpGateTurretRoof, localM(gateM, tx, 9.55, 0), [3.2, 2.0]);
    B.gold.addGeo(tmpFinial, localM(gateM, tx, 13.2, 0, 0, 0, 0, 1.35, 1.45, 1.35));

    // Inner stone archway piers flanking the 5.4m road opening
    B.stone.addFrustum(1.75, 3.6, 1.55, 3.3, 5.6, localM(gateM, s * 3.15, -0.4, 0), 2.8);
  }

  // Sculpted semi-circular stone voussoir arch (11 stone wedges + proud carved keystone)
  const archR = 2.65;
  const archCy = 4.55;
  const archSegs = 11;
  for (let k = 0; k < archSegs; k++) {
    const a = ((k + 0.5) / archSegs) * Math.PI;
    const isKey = k === 5;
    const vx = Math.cos(a) * (archR + 0.34);
    const vy = archCy + Math.sin(a) * (archR + 0.34);
    B.stone.addBox(
      isKey ? 0.92 : 0.78,
      isKey ? 1.18 : 0.88,
      isKey ? 3.55 : 3.25,
      localM(gateM, vx, vy, 0, 0, 0, a - Math.PI * 0.5),
      2.6
    );
    if (isKey) {
      B.gold.addBox(0.46, 0.72, 3.68, localM(gateM, vx, vy + 0.04, 0), 0);
    }
  }
  // Spandrel stone fill & main upper gatehouse bridge + crenellated battlements
  B.stone.addBox(6.8, 2.35, 3.15, localM(gateM, 0, 8.25, 0), 3.0);
  B.stone.addBox(7.2, 0.45, 3.6, localM(gateM, 0, 9.55, 0), 3.0);
  // Battlement merlons along north & south bridge edges
  for (let k = -2; k <= 2; k++) {
    B.dark.addBox(0.88, 0.72, 0.52, localM(gateM, k * 1.38, 10.12, -1.55), 0);
    B.dark.addBox(0.88, 0.72, 0.52, localM(gateM, k * 1.38, 10.12, 1.55), 0);
  }
  // Gatehouse gabled teal roof + gilded ridge finials
  B.roofTeal.addGabledRoof(6.6, 3.4, 2.65, 0.55, 0.55, localM(gateM, 0, 9.85, 0), 2.3);
  B.gold.addGeo(tmpFinial, localM(gateM, -3.5, 12.45, 0, 0, 0, 0, 0.95, 1.0, 0.95));
  B.gold.addGeo(tmpFinial, localM(gateM, 3.5, 12.45, 0, 0, 0, 0, 0.95, 1.0, 0.95));

  // Raised wrought-iron portcullis tips tucked high inside archway
  for (let k = -2; k <= 2; k++) {
    B.dark.addBox(0.14, 1.05, 0.14, localM(gateM, k * 0.92, 6.25, 0), 0);
  }
  B.dark.addBox(4.8, 0.16, 0.18, localM(gateM, 0, 6.55, 0), 0);

  // Gilded Starlight Port Crest Medallion on BOTH north & south gate faces
  for (const zDir of [-1, 1]) {
    const cz = zDir * 1.72;
    B.gold.addGeo(new T.CylinderGeometry(1.12, 1.12, 0.22, 8), localM(gateM, 0, 8.35, cz, Math.PI * 0.5, 0, 0), null, true);
    B.stone.addGeo(new T.CylinderGeometry(0.86, 0.86, 0.28, 8), localM(gateM, 0, 8.35, cz, Math.PI * 0.5, 0, 0), null, true);
    B.gold.addGeo(new T.OctahedronGeometry(0.56, 0), localM(gateM, 0, 8.35, cz + zDir * 0.14, 0, 0, Math.PI * 0.25, 1, 1, 0.4), null, true);
  }

  // Waving twin guild banners flanking the North Gate (proud of turret face for clip-free sway)
  addWavingBanner(root, gp.x - 4.7, baseY + 7.6, gp.z - 2.48, Math.PI, 1.7, 4.4, M.bannerBlue, -1.3, true);
  addWavingBanner(root, gp.x + 4.7, baseY + 7.6, gp.z - 2.48, Math.PI, 1.7, 4.4, M.bannerGold, 1.3, true);

  // Flanking wrought-iron glowing harbor lanterns welcoming travelers through the North Gate arch
  for (const s of [-1, 1]) {
    addWallLantern(gateM, s * 2.92, 3.65, -1.78, Math.PI, 1.15);
    addWallLantern(gateM, s * 2.92, 3.65,  1.78, 0, 1.15);
  }

  /* ---------- 3. Central Crystal Fountain Plaza & Waypoint Pad ---------- */
  const plaza = new T.Group();
  const pc = local(0, -6);
  plaza.position.set(pc.x, baseY, pc.z);
  root.add(plaza);

  // Stepped octagonal inlaid stone paving (flat top at y = 0.22 so NPCs & player stand cleanly)
  const plazaB = createGeoBuilder(T, track);
  plazaB.addGeo(new T.CylinderGeometry(16.6, 17.1, 0.14, 16), worldM(0, 0.07, 0), null, true);
  plazaB.addGeo(new T.CylinderGeometry(15.6, 16.0, 0.16, 16), worldM(0, 0.16, 0), null, true);
  // Subtle UV planar mapping on top of plaza disc so plazaStone compass star shows cleanly
  const plazaGeo = plazaB.build();
  const pp = plazaGeo.attributes.position;
  const pu = plazaGeo.attributes.uv;
  for (let i = 0; i < pp.count; i++) {
    pu.setXY(i, pp.getX(i) / 33.2 + 0.5, pp.getZ(i) / 33.2 + 0.5);
  }
  pu.needsUpdate = true;
  const plazaMesh = new T.Mesh(plazaGeo, M.plazaStone);
  plazaMesh.name = 'plaza_paving';
  plazaMesh.castShadow = false;
  plazaMesh.receiveShadow = true;
  plaza.add(plazaMesh);

  // Sculpted tiered octagonal marble fountain (radius <= 5.05 so NPCs at r=6.32 & r=7.21 stay clear!)
  const marbleB = createGeoBuilder(T, track);
  // Lower stepped base + molded octagonal basin rim (hollowed inner look via raised rim + recessed water)
  marbleB.addGeo(new T.CylinderGeometry(5.1, 5.4, 0.34, 8), worldM(0, 0.34, 0), null, true);
  // 8 sculpted perimeter curb segments forming an open octagonal basin rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rx = Math.cos(a) * 4.55;
    const rz = Math.sin(a) * 4.55;
    marbleB.addBox(3.75, 0.82, 0.56, worldM(rx, 0.78, rz, 0, -a + Math.PI * 0.5, 0));
    marbleB.addBox(3.92, 0.18, 0.76, worldM(rx, 1.24, rz, 0, -a + Math.PI * 0.5, 0)); // molded cap ledge
    // Corner marble pilasters
    const ca = (i / 8) * Math.PI * 2;
    marbleB.addBox(0.68, 1.12, 0.68, worldM(Math.cos(ca) * 4.82, 0.88, Math.sin(ca) * 4.82, 0, -ca, 0));
  }
  // Basin inner floor
  marbleB.addGeo(new T.CylinderGeometry(4.45, 4.45, 0.25, 16), worldM(0, 0.55, 0), null, true);
  // Fluted central marble pedestal & sculpted upper overflow bowl
  marbleB.addGeo(new T.CylinderGeometry(1.15, 1.55, 0.75, 8), worldM(0, 0.95, 0), null, true);
  marbleB.addGeo(new T.CylinderGeometry(0.76, 1.02, 1.65, 12), worldM(0, 2.0, 0), null, true);
  const bowlPts = [
    new T.Vector2(0.05, 0),
    new T.Vector2(0.95, 0.08),
    new T.Vector2(1.92, 0.45),
    new T.Vector2(2.08, 0.64),
    new T.Vector2(1.85, 0.68),
    new T.Vector2(1.62, 0.36),
    new T.Vector2(0.05, 0.24),
  ];
  marbleB.addGeo(new T.LatheGeometry(bowlPts, 16), worldM(0, 2.48, 0), null, true);
  marbleB.addGeo(new T.CylinderGeometry(0.45, 0.65, 0.88, 8), worldM(0, 3.05, 0), null, true);

  // Waypoint carved marble collar at local (0, -12) => plaza-local (0, -6)
  const wpp = local(0, -12);
  const wpx = wpp.x - pc.x;
  const wpz = wpp.z - pc.z;
  marbleB.addGeo(new T.CylinderGeometry(1.95, 2.25, 0.34, 8), worldM(wpx, 0.32, wpz), null, true);
  marbleB.addGeo(new T.CylinderGeometry(1.45, 1.65, 0.22, 8), worldM(wpx, 0.56, wpz), null, true);

  const fountainMarble = new T.Mesh(marbleB.build(), M.marble);
  fountainMarble.name = 'fountain_marble';
  fountainMarble.castShadow = true;
  fountainMarble.receiveShadow = true;
  plaza.add(fountainMarble);

  // Gilded fountain trim + plaza star-compass inlay + waypoint golden ring (merged into B.gold)
  B.gold.addGeo(new T.TorusGeometry(4.78, 0.075, 6, 8), worldM(pc.x, baseY + 1.35, pc.z, Math.PI * 0.5, Math.PI / 8, 0), null, true);
  B.gold.addGeo(new T.TorusGeometry(2.02, 0.065, 6, 16), worldM(pc.x, baseY + 3.16, pc.z, Math.PI * 0.5, 0, 0), null, true);
  B.gold.addGeo(new T.TorusGeometry(1.68, 0.09, 6, 16), worldM(wpp.x, baseY + 0.68, wpp.z, Math.PI * 0.5, 0, 0), null, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    B.gold.addGeo(tmpFinial, worldM(pc.x + Math.cos(a) * 4.82, baseY + 1.44, pc.z + Math.sin(a) * 4.82, 0, 0, 0, 0.42, 0.42, 0.42));
  }

  // Shimmering translucent fountain water + concentric ripple rings + 4 falling water arcs
  const waterB = createGeoBuilder(T, track);
  waterB.addGeo(new T.CylinderGeometry(4.32, 4.32, 0.08, 16), worldM(0, 1.02, 0), null, true);
  waterB.addGeo(new T.CylinderGeometry(1.78, 1.78, 0.08, 16), worldM(0, 2.98, 0), null, true);
  waterB.addGeo(new T.TorusGeometry(2.65, 0.06, 6, 24), worldM(0, 1.07, 0, Math.PI * 0.5, 0, 0), null, true);
  waterB.addGeo(new T.TorusGeometry(3.55, 0.05, 6, 24), worldM(0, 1.07, 0, Math.PI * 0.5, 0, 0), null, true);
  // 4 graceful arching falling water curtains from upper dish to lower basin
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const wm = worldM(0, 0, 0, 0, a, 0);
    const arcSegs = 5;
    for (let s = 0; s < arcSegs; s++) {
      const t0 = s / arcSegs, t1 = (s + 1) / arcSegs;
      const r0 = 1.88 + t0 * 1.15, r1 = 1.88 + t1 * 1.15;
      const y0 = 2.98 - t0 * t0 * 1.94, y1 = 2.98 - t1 * t1 * 1.94;
      const hw0 = 0.16 + t0 * 0.14, hw1 = 0.16 + t1 * 0.14;
      const p0 = new T.Vector3(-hw0, y0, r0).applyMatrix4(wm);
      const p1 = new T.Vector3(hw0, y0, r0).applyMatrix4(wm);
      const p2 = new T.Vector3(hw1, y1, r1).applyMatrix4(wm);
      const p3 = new T.Vector3(-hw1, y1, r1).applyMatrix4(wm);
      const nh = new T.Vector3(Math.sin(a), 0.3, Math.cos(a));
      waterB.pushQuad(p0, p1, p2, p3, nh, 0, t0, 1, t0, 1, t1, 0, t1);
    }
  }
  const fountainWater = new T.Mesh(waterB.build(), M.water);
  fountainWater.name = 'fountain_water';
  fountainWater.castShadow = false;
  fountainWater.receiveShadow = false;
  plaza.add(fountainWater);

  // Hovering faceted Aether Crystal + double counter-rotating gilded rune halos
  const crystal = new T.Mesh(track(new T.OctahedronGeometry(1.12, 0)), M.crystal);
  crystal.name = 'fountain_crystal';
  crystal.position.y = 4.95;
  crystal.scale.set(0.78, 1.65, 0.78);
  crystal.castShadow = false;
  plaza.add(crystal);

  // Outer gilded rune halo (ring + 8 rune diamonds merged into 1 geo)
  const haloOutB = createGeoBuilder(T, track);
  haloOutB.addGeo(new T.TorusGeometry(2.15, 0.065, 6, 32), worldM(0, 0, 0), null, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    haloOutB.addGeo(new T.OctahedronGeometry(0.18, 0), worldM(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0), null, true);
  }
  const haloOuter = new T.Mesh(haloOutB.build(), M.goldHalo);
  haloOuter.name = 'fountain_halo_outer';
  haloOuter.position.y = 4.95;
  haloOuter.rotation.x = Math.PI * 0.42;
  haloOuter.castShadow = false;
  plaza.add(haloOuter);

  // Inner aqua-crystal rune halo (counter-rotating on crossed tilt)
  const haloInB = createGeoBuilder(T, track);
  haloInB.addGeo(new T.TorusGeometry(1.52, 0.05, 6, 28), worldM(0, 0, 0), null, true);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    haloInB.addGeo(new T.OctahedronGeometry(0.13, 0), worldM(Math.cos(a) * 1.52, Math.sin(a) * 1.52, 0), null, true);
  }
  const haloInner = new T.Mesh(haloInB.build(), M.crystalHalo);
  haloInner.name = 'fountain_halo_inner';
  haloInner.position.y = 4.95;
  haloInner.rotation.x = -Math.PI * 0.36;
  haloInner.rotation.y = Math.PI * 0.25;
  haloInner.castShadow = false;
  plaza.add(haloInner);

  // Waypoint crystal beacon (matches wp_port at local(0, -12))
  const wpGlow = new T.Mesh(track(new T.OctahedronGeometry(0.46, 0)), M.crystal);
  wpGlow.name = 'waypoint_crystal';
  wpGlow.position.set(wpx, 2.05, wpz);
  wpGlow.scale.set(0.75, 1.65, 0.75);
  wpGlow.castShadow = false;
  plaza.add(wpGlow);

  /* ---------- 3B. Carved Cobblestone Harbor Promenade, Town Streets & Shop Forecourts ---------- */
  {
    const paveY = baseY - 0.04; // slab height 0.24 -> flat walkable top at baseY + 0.08 (below plaza +0.14 & quay +0.25 -> 0 z-fight!)
    const curbY = baseY + 0.06;

    // 1. Grand North Gate Avenue (North Gate lz=-56 -> Central Plaza lz=-20)
    B.cobble.addBox(9.2, 0.24, 36.5, worldM(C.x, paveY, C.z - 38.2), 3.6);
    for (const s of [-1, 1]) {
      B.stone.addBox(0.48, 0.22, 30.0, worldM(C.x + s * 4.78, curbY, C.z - 37.0), 2.8);
    }

    // 2. Grand South Harbor Promenade connecting Central Plaza smoothly to Harbor Quay & Pier!
    B.cobble.addBox(13.8, 0.24, 19.2, worldM(C.x, paveY, C.z + 18.2), 3.6);
    // Flared Harbor Quay cobblestone forecourt apron right behind the limestone quay wall
    B.cobble.addBox(23.6, 0.24, 7.6, worldM(C.x, paveY, C.z + 24.4), 3.6);
    for (const s of [-1, 1]) {
      B.stone.addBox(0.52, 0.22, 11.4, worldM(C.x + s * 7.1, curbY, C.z + 15.2), 2.8);
      B.stone.addBox(0.52, 0.22, 7.2, worldM(C.x + s * 11.95, curbY, C.z + 24.4), 2.8);
    }

    // 3. West Causeway Street (Plaza -> West Postern Gate toward Aether Metropolis) & East Avenue
    B.cobble.addBox(40.5, 0.24, 8.6, worldM(C.x - 34.0, paveY, C.z - 5.5), 3.6);
    B.cobble.addBox(22.5, 0.24, 8.6, worldM(C.x + 24.5, paveY, C.z - 5.5), 3.6);

    // 4. Flanking Market Stall Promenade Strips (West & East sides of Plaza)
    for (const s of [-1, 1]) {
      B.cobble.addBox(8.8, 0.24, 24.5, worldM(C.x + s * 19.6, paveY, C.z - 6.0), 3.6);
      B.stone.addBox(0.44, 0.20, 24.5, worldM(C.x + s * 24.15, curbY, C.z - 6.0), 2.8);
    }

    // 5. Radial Cobblestone Forecourt Pads connecting ALL 8 Harbor Buildings cleanly to streets
    const forecourts = [
      [-22, -20, 11.0, 12.0,  0.65], // Guild Hall NW
      [ 22, -20, 10.5, 11.5, -0.65], // Harbor Inn NE
      [-30,   2, 11.0,  9.5,  1.32], // Blacksmith West
      [ 30,   2, 11.0,  9.5, -1.32], // Residence East
      [-22,  16, 13.5,  8.5,  0.86], // SW Residence -> Harbor Promenade
      [ 22,  16, 13.5,  8.5, -0.86], // SE Residence -> Harbor Promenade
      [-12, -33,  9.5, 10.5,  0.34], // NW House -> North Ave
      [ 12, -33,  9.5, 10.5, -0.34], // NE Shop -> North Ave
    ];
    for (let i = 0; i < forecourts.length; i++) {
      const [fx, fz, fw, fd, fry] = forecourts[i];
      B.cobble.addBox(fw, 0.24, fd, worldM(C.x + fx, paveY - 0.006, C.z + fz, 0, fry, 0), 3.6);
    }
  }

  /* ---------- 4. Detailed Mondstadt / Liyue Coastal Fantasy Town Buildings ---------- */
  // [localX, localZ, width, depth, floors, roofKind (0=teal, 1=terra), role]
  const BUILD = [
    [-26, -24, 12, 9, 3, 0, 'guild'],
    [ 26, -24, 10, 8, 2, 1, 'inn'],
    [-36,   2,  9, 8, 2, 1, 'smith'],
    [ 36,   2,  9, 8, 2, 0, 'house'],
    [-30,  22,  8, 7, 2, 0, 'house'],
    [ 30,  22,  8, 7, 3, 1, 'house'],
    [-14, -38,  8, 7, 2, 1, 'house'],
    [ 14, -38,  8, 7, 2, 0, 'shop'],
  ];

  const FLOOR_H = 3.25;
  const flowerBuckets = [flowerAItems, flowerBItems, flowerCItems];
  const buildingAnchors = [];

  // Helper: add a framed arched mullioned window + painted shutters + richly packed multi-color flower box
  function addDetailedWindow(bm, lx, ly, lz, faceRotY, winW, winH, withShutters, withFlowerBox, seed) {
    const wm = localM(bm, lx, ly, lz, 0, faceRotY, 0);
    // Warm candlelit leaded diamond-pane glass (sits cleanly proud of wall, zero z-fighting)
    B.win.addBox(winW, winH, 0.08, localM(wm, 0, 0, 0.05), 0);
    // Dark oak 3D outer window frame (projecting cornice lintel, deep carved stone/wood sill, side jambs)
    const fw = 0.14;
    B.timber.addBox(winW + 0.36, fw * 1.1, 0.24, localM(wm, 0, winH * 0.5 + fw * 0.52, 0.10), 2.5);
    B.stone.addBox(winW + 0.44, 0.11, 0.28, localM(wm, 0, winH * 0.5 + fw * 1.25, 0.12), 2.2);
    B.timber.addBox(winW + 0.44, fw * 1.2, 0.30, localM(wm, 0, -(winH * 0.5 + fw * 0.55), 0.12), 2.5);
    B.timber.addBox(fw, winH + 0.06, 0.19, localM(wm, -(winW * 0.5 + fw * 0.5), 0, 0.08), 2.5);
    B.timber.addBox(fw, winH + 0.06, 0.19, localM(wm, winW * 0.5 + fw * 0.5, 0, 0.08), 2.5);

    // Flanking painted wooden coastal shutters (angled slightly open for anime depth)
    if (withShutters) {
      const shW = winW * 0.46;
      for (const s of [-1, 1]) {
        const sx = s * (winW * 0.5 + fw + shW * 0.45);
        B.shutter.addBox(shW, winH + 0.04, 0.07, localM(wm, sx, 0, 0.12, 0, -s * 0.26, 0), 0);
      }
    }

    // Carved wooden window flower-box packed with lush trailing foliage & vibrant 3-color flower clusters
    if (withFlowerBox) {
      const boxY = -(winH * 0.5 + 0.30);
      const boxW = winW + 0.36;
      // Flared timber planter trough + molded top rim + paired decorative wall brackets
      B.wood.addFrustum(boxW * 0.88, 0.28, boxW, 0.38, 0.28, localM(wm, 0, boxY - 0.14, 0.25), 1.8);
      B.timber.addBox(boxW + 0.06, 0.07, 0.42, localM(wm, 0, boxY + 0.13, 0.25), 2.0);
      B.timber.addBox(0.11, 0.28, 0.28, localM(wm, -(winW * 0.36), boxY - 0.24, 0.17, 0.42, 0, 0), 2.0);
      B.timber.addBox(0.11, 0.28, 0.28, localM(wm,  (winW * 0.36), boxY - 0.24, 0.17, 0.42, 0, 0), 2.0);

      // Dense greenery cushion + trailing vine spillovers
      for (let k = -2; k <= 2; k++) {
        const fx = k * (winW * 0.23);
        const fz = 0.28 + (k % 2 === 0 ? 0.05 : -0.02);
        const fy = boxY + 0.22 + (k % 2 === 0 ? 0.03 : 0);
        _wPos.set(fx, fy, fz).applyMatrix4(wm);
        foliageItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.23, sy: 0.18, sz: 0.22 });
      }
      // Two charming trailing foliage clusters draping slightly over the front edge
      for (const s of [-1, 1]) {
        _wPos.set(s * (winW * 0.34), boxY + 0.06, 0.44).applyMatrix4(wm);
        foliageItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.16, sy: 0.19, sz: 0.14 });
      }
      // 6 vibrant multi-color flower clusters blooming warmly across the box
      const bloomOffsets = [
        [-0.42, 0.34, 0.30, 0.14],
        [-0.22, 0.41, 0.36, 0.16],
        [ 0.00, 0.38, 0.32, 0.17],
        [ 0.21, 0.42, 0.35, 0.15],
        [ 0.41, 0.33, 0.31, 0.14],
        [ 0.08, 0.29, 0.43, 0.13],
      ];
      for (let k = 0; k < bloomOffsets.length; k++) {
        const bo = bloomOffsets[k];
        _wPos.set(bo[0] * winW, boxY + bo[1], bo[2]).applyMatrix4(wm);
        const sc = bo[3];
        flowerBuckets[(seed + k * 2 + 12) % 3].push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: sc, sy: sc * 0.92, sz: sc });
      }
    }
  }

  // Helper: cantilevered upper-floor timber balcony with carved corbels, balustrade & blooming rail planters
  function addBalcony(bm, lx, ly, lz, balW, balD, seed) {
    const m = localM(bm, lx, ly, lz);
    // Floor deck + outer fascia beam
    B.timber.addBox(balW, 0.18, balD, localM(m, 0, 0, balD * 0.5), 2.2);
    // Carved support corbel brackets underneath
    const nCorb = Math.max(3, Math.round(balW / 1.35));
    for (let i = 0; i < nCorb; i++) {
      const cx = (i / (nCorb - 1) - 0.5) * (balW - 0.42);
      addEaveCorbel(m, cx, -0.08, 0, 0, 0.95);
    }
    // Corner newel posts + intermediate balusters + crisp handrails
    const railH = 0.92;
    const nPost = Math.max(4, Math.round(balW / 0.70));
    for (let i = 0; i < nPost; i++) {
      const px = (i / (nPost - 1) - 0.5) * (balW - 0.18);
      const isCorner = i === 0 || i === nPost - 1;
      B.timber.addBox(isCorner ? 0.15 : 0.08, railH, isCorner ? 0.15 : 0.08, localM(m, px, railH * 0.5 + 0.06, balD - 0.08), 2.0);
      if (isCorner) {
        B.gold.addGeo(new T.OctahedronGeometry(0.09, 0), localM(m, px, railH + 0.18, balD - 0.08), null, true);
      }
    }
    // Side posts & side rails
    for (const s of [-1, 1]) {
      const sx = s * (balW * 0.5 - 0.09);
      B.timber.addBox(0.08, railH, 0.08, localM(m, sx, railH * 0.5 + 0.06, balD * 0.5), 2.0);
      B.timber.addBox(0.13, 0.10, balD, localM(m, sx, railH + 0.08, balD * 0.5), 2.0);
      B.timber.addBox(0.09, 0.08, balD, localM(m, sx, railH * 0.42, balD * 0.5), 2.0);
    }
    // Front top & mid handrails
    B.timber.addBox(balW + 0.12, 0.11, 0.14, localM(m, 0, railH + 0.08, balD - 0.08), 2.0);
    B.timber.addBox(balW, 0.08, 0.09, localM(m, 0, railH * 0.42, balD - 0.08), 2.0);

    // Rail-mounted wooden balcony flower boxes packed with vibrant 3-color coastal blossoms
    for (const s of [-1, 1]) {
      const px = s * (balW * 0.28);
      B.wood.addFrustum(0.86, 0.24, 0.96, 0.30, 0.22, localM(m, px, railH - 0.04, balD + 0.10), 1.6);
      for (let k = -1; k <= 1; k++) {
        _wPos.set(px + k * 0.26, railH + 0.22, balD + 0.10).applyMatrix4(m);
        foliageItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.22, sy: 0.17, sz: 0.20 });
        _wPos.set(px + k * 0.25, railH + 0.35, balD + 0.14).applyMatrix4(m);
        flowerBuckets[(seed + k + (s > 0 ? 1 : 0) + 9) % 3].push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.15, sy: 0.14, sz: 0.15 });
      }
    }
  }

  // Helper: ornate pitched roof dormer jutting cleanly out of main gable roof (supports front & rear slopes!)
  function addRoofDormer(bm, lx, ly, lz, roofBuilder, dw, dh, dd, faceRotY = 0, seed = 0) {
    const dm = localM(bm, lx, ly, lz, 0, faceRotY, 0);
    const bodyD = dd + 0.65; // extends cleanly back into main roof slope so zero gap appears from any side
    const bodyZ = -0.32;
    const frontZ = bodyZ + bodyD * 0.5;
    const gH = dh * 0.72;

    // Dormer stucco body + half-timbered gable triangle + dark oak corner posts
    B.plaster.addBox(dw, dh, bodyD, localM(dm, 0, dh * 0.5, bodyZ), 3.0);
    B.plaster.addGableWall(bodyD - 0.06, dw - 0.06, gH, localM(dm, 0, dh, bodyZ, 0, Math.PI * 0.5, 0), 2.6);
    for (const s of [-1, 1]) {
      B.timber.addBox(0.14, dh + 0.06, 0.14, localM(dm, s * (dw * 0.5), dh * 0.5, frontZ), 2.0);
    }
    // Decorative dormer gable king-post & collar beam
    B.timber.addBox(0.11, gH * 0.85, 0.10, localM(dm, 0, dh + gH * 0.42, frontZ + 0.02), 2.0);
    B.timber.addBox(dw + 0.16, 0.13, 0.16, localM(dm, 0, dh + 0.02, frontZ + 0.04), 2.0);

    // Pitched mini curved-eave tiled dormer roof projecting forward out of main roof slope
    roofBuilder.addGabledRoof(bodyD + 0.58, dw, gH, 0.36, 0.38, localM(dm, 0, dh, bodyZ - 0.10, 0, Math.PI * 0.5, 0), 2.0, 0.13);
    // Mini gilded peak finial crowning the dormer ridge
    B.gold.addGeo(tmpFinial, localM(dm, 0, dh + gH + 0.02, frontZ + 0.20, 0, 0, 0, 0.42, 0.48, 0.42));

    // Framed glowing arched dormer window + angled painted mini shutters + sill flower box
    const winW = dw * 0.56;
    const winH = dh * 0.62;
    const winY = dh * 0.54;
    B.win.addBox(winW, winH, 0.08, localM(dm, 0, winY, frontZ + 0.04), 0);
    B.timber.addBox(winW + 0.24, 0.11, 0.18, localM(dm, 0, winY + winH * 0.5 + 0.05, frontZ + 0.08), 2.0);
    B.timber.addBox(winW + 0.30, 0.13, 0.24, localM(dm, 0, winY - winH * 0.5 - 0.06, frontZ + 0.10), 2.0);
    for (const s of [-1, 1]) {
      B.timber.addBox(0.10, winH + 0.04, 0.16, localM(dm, s * (winW * 0.5 + 0.05), winY, frontZ + 0.07), 2.0);
      // Mini coastal shutters angled open
      B.shutter.addBox(winW * 0.34, winH, 0.06, localM(dm, s * (winW * 0.5 + 0.10 + winW * 0.16), winY, frontZ + 0.11, 0, -s * 0.28, 0), 0);
    }
    // Charming miniature wooden flower-box under the dormer sill
    const fbY = winY - winH * 0.5 - 0.20;
    B.wood.addBox(winW + 0.20, 0.18, 0.24, localM(dm, 0, fbY, frontZ + 0.18), 1.6);
    for (let k = -1; k <= 1; k++) {
      _wPos.set(k * (winW * 0.28), fbY + 0.16, frontZ + 0.21).applyMatrix4(dm);
      foliageItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.16, sy: 0.13, sz: 0.15 });
      _wPos.set(k * (winW * 0.27), fbY + 0.26, frontZ + 0.24).applyMatrix4(dm);
      flowerBuckets[(seed + k + 7) % 3].push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.12, sy: 0.11, sz: 0.12 });
    }
  }

  // Helper: brick & carved stone coastal chimney with multi-tier stepped cap trim, clay flue pots & iron rain-hood
  function addChimney(bm, lx, ly, lz, cw, cd, ch, useBrick = true, pots = 2) {
    const cm = localM(bm, lx, ly, lz);
    const shaftB = useBrick ? B.brick : B.stone;
    // Battered brick/stone chimney shaft + limestone shoulder band
    shaftB.addFrustum(cw, cd, cw * 0.80, cd * 0.80, ch, cm, 2.2);
    B.stone.addBox(cw * 0.90, 0.22, cd * 0.90, localM(cm, 0, ch * 0.72, 0), 2.2);
    // Multi-tier corbeled stepped stone & brick crown trim
    const topW = cw * 0.80;
    const topD = cd * 0.80;
    B.stone.addBox(topW + 0.18, 0.16, topD + 0.18, localM(cm, 0, ch + 0.06, 0), 2.2);
    shaftB.addBox(topW + 0.30, 0.18, topD + 0.30, localM(cm, 0, ch + 0.22, 0), 2.2);
    B.stone.addBox(topW + 0.42, 0.18, topD + 0.42, localM(cm, 0, ch + 0.39, 0), 2.2);
    B.dark.addBox(topW + 0.12, 0.10, topD + 0.12, localM(cm, 0, ch + 0.52, 0), 0);

    // Tapered terracotta clay chimney flue pots + wrought-iron rain-hood cap
    const nPots = pots >= 2 && topW >= 0.85 ? 2 : 1;
    for (let pIdx = 0; pIdx < nPots; pIdx++) {
      const px = nPots === 1 ? 0 : (pIdx === 0 ? -topW * 0.24 : topW * 0.24);
      B.brick.addGeo(new T.CylinderGeometry(0.14, 0.19, 0.44, 8), localM(cm, px, ch + 0.72, 0), [1, 1], true);
      B.stone.addGeo(new T.CylinderGeometry(0.18, 0.16, 0.08, 8), localM(cm, px, ch + 0.94, 0), [1, 0.5], true);
    }
    // Wrought-iron chimney rain-hood on 4 slender corner struts
    const hoodY = ch + 1.08;
    const stX = topW * 0.38;
    const stZ = topD * 0.36;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        B.dark.addBox(0.055, 0.56, 0.055, localM(cm, sx * stX, ch + 0.80, sz * stZ), 0);
      }
    }
    B.dark.addBox(topW + 0.26, 0.09, topD + 0.24, localM(cm, 0, hoodY, 0), 0);
    B.stone.addFrustum(topW + 0.20, topD + 0.18, topW * 0.36, topD * 0.36, 0.18, localM(cm, 0, hoodY + 0.04, 0), 2.0);
  }

  // Build every coastal fantasy building in BUILD
  BUILD.forEach(([lx, lz, w, d, floors, roofKind, role], idx) => {
    const p = local(lx, lz);
    const ry = Math.atan2(-lx, -(lz + 6)); // front (+Z) faces central plaza
    const terrace = Math.max(0, (Math.hypot(lx, lz + 6) - 22) * 0.06);
    const yPlinthTop = baseY + terrace + 0.85;
    const plinthH = terrace + 0.85 + 0.65; // extends 0.65m below baseY -> 0 floating!
    const bm = worldM(p.x, yPlinthTop, p.z, 0, ry, 0);
    const roofB = roofKind === 0 ? B.roofTeal : B.roofTerra;

    // Record exact world-space eave & balcony anchor points for festive maritime pennant garlands
    const eaveAnchorY = floors >= 3 ? FLOOR_H * 2.02 : FLOOR_H * 1.94;
    const anchorW = (w + 0.36) * 0.5;
    const anchorD = (d + 0.36) * 0.5;
    const mkAnchor = (ax, ay, az) => {
      const v = new T.Vector3(ax, ay, az).applyMatrix4(bm);
      return { x: v.x, y: v.y, z: v.z };
    };
    buildingAnchors[idx] = {
      fl: mkAnchor(-anchorW, eaveAnchorY, anchorD),
      fr: mkAnchor( anchorW, eaveAnchorY, anchorD),
      fc: mkAnchor(0, eaveAnchorY, anchorD + 0.12),
      bl: mkAnchor(-anchorW, eaveAnchorY, -anchorD),
      br: mkAnchor( anchorW, eaveAnchorY, -anchorD),
    };

    // 1) Battered dressed limestone plinth + molded dark stone water-table ledge
    B.stone.addFrustum(w + 1.32, d + 1.32, w + 0.56, d + 0.56, plinthH, localM(bm, 0, -plinthH, 0), 3.0);
    B.dark.addBox(w + 0.68, 0.17, d + 0.68, localM(bm, 0, -0.06, 0), 0);

    // Alternating 6-course raised carved stone corner quoins clasping the full ground-floor corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (let qk = 0; qk < 6; qk++) {
          const longX = qk % 2 === 0;
          const qW = longX ? 0.68 : 0.42;
          const qD = longX ? 0.42 : 0.68;
          const qY = 0.25 + qk * 0.51;
          B.stone.addBox(
            qW,
            0.44,
            qD,
            localM(bm, sx * (w * 0.5 - qW * 0.5 + 0.09), qY, sz * (d * 0.5 - qD * 0.5 + 0.09)),
            2.2
          );
          // Crisp dark mortar reveal line under upper quoin courses
          if (qk > 0) {
            B.dark.addBox(
              qW - 0.04,
              0.05,
              qD - 0.04,
              localM(bm, sx * (w * 0.5 - qW * 0.5 + 0.07), qY - 0.245, sz * (d * 0.5 - qD * 0.5 + 0.07)),
              0
            );
          }
        }
      }
    }

    // Grounded stone entrance steps descending from plinth top down to street level
    const stepCount = Math.max(3, Math.ceil((terrace + 0.9) / 0.32));
    const stepW = role === 'guild' ? 3.5 : 2.6;
    const stepRun = 0.42;
    const stepDrop = (terrace + 1.0) / stepCount;
    for (let st = 0; st < stepCount; st++) {
      const sy = -st * stepDrop - stepDrop * 0.5;
      const sz = d * 0.5 + 0.28 + (st + 0.5) * stepRun;
      const sh = (stepCount - st) * stepDrop + 0.3;
      B.stone.addBox(stepW, sh, stepRun + 0.06, localM(bm, 0, sy - sh * 0.5 + stepDrop * 0.5, sz), 2.5);
      B.dark.addBox(stepW + 0.08, 0.08, stepRun + 0.08, localM(bm, 0, -st * stepDrop - 0.02, sz), 0);
    }
    // Flanking grounded stone cheek-walls along entrance stairs (solid down to baseY - 0.4m, stepped neatly)
    const stairLen = stepCount * stepRun + 0.25;
    const cheekBot = -(terrace + 1.25);
    const cheekTopUpper = 0.24;
    const cheekTopLower = -stepDrop * Math.floor(stepCount * 0.5) + 0.18;
    const hUp = Math.max(0.5, cheekTopUpper - cheekBot);
    const hLo = Math.max(0.5, cheekTopLower - cheekBot);
    for (const s of [-1, 1]) {
      const cx = s * (stepW * 0.5 + 0.17);
      B.stone.addBox(0.34, hUp, stairLen * 0.52, localM(bm, cx, cheekBot + hUp * 0.5, d * 0.5 + 0.25 + stairLen * 0.26), 2.5);
      B.stone.addBox(0.34, hLo, stairLen * 0.50, localM(bm, cx, cheekBot + hLo * 0.5, d * 0.5 + 0.25 + stairLen * 0.75), 2.5);
    }

    // 2) Stories with authentic Mondstadt 2F jetty overhang & full 3D half-timbering (fachwerk)
    let topW = w;
    let topD = d;
    for (let f = 0; f < floors; f++) {
      // Ground floor base size; 2nd floor jetties OUTWARD +0.36m; 3rd floor steps cleanly to base width
      const fw = f === 0 ? w : (f === 1 ? w + 0.36 : w - 0.22);
      const fd = f === 0 ? d : (f === 1 ? d + 0.36 : d - 0.22);
      const fy = f * FLOOR_H;
      topW = fw;
      topD = fd;

      // Cream stucco + painted fachwerk main story box (world-tiled cleanly)
      B.plaster.addBox(fw, FLOOR_H, fd, localM(bm, 0, fy + FLOOR_H * 0.5, 0), [3.3, FLOOR_H]);

      // Horizontal projecting timber floor stringcourse beam at top of story
      B.timber.addBox(fw + 0.42, 0.28, fd + 0.42, localM(bm, 0, fy + FLOOR_H - 0.02, 0), 2.4);

      // Carved wooden jetty support corbels beneath the overhanging 2nd floor on ALL 4 sides
      if (f === 1) {
        const nCF = Math.max(4, Math.floor(fw / 2.0));
        for (let k = 0; k < nCF; k++) {
          const cx = (k / (nCF - 1) - 0.5) * (fw - 1.1);
          addEaveCorbel(bm, cx, fy - 0.08,  (d * 0.5 - 0.06), 0, 0.76);
          addEaveCorbel(bm, cx, fy - 0.08, -(d * 0.5 - 0.06), Math.PI, 0.76);
        }
        const nCS = Math.max(3, Math.floor(fd / 2.2));
        for (let k = 0; k < nCS; k++) {
          const cz = (k / (nCS - 1) - 0.5) * (fd - 1.1);
          addEaveCorbel(bm,  (w * 0.5 - 0.06), fy - 0.08, cz,  Math.PI * 0.5, 0.76);
          addEaveCorbel(bm, -(w * 0.5 - 0.06), fy - 0.08, cz, -Math.PI * 0.5, 0.76);
        }
      }

      // 3D Vertical corner timber posts on upper half-timbered stories (ground floor corners carry raised stone quoins!)
      if (f >= 1) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            B.timber.addBox(0.28, FLOOR_H + 0.06, 0.28, localM(bm, sx * (fw * 0.5), fy + FLOOR_H * 0.5, sz * (fd * 0.5)), 2.2);
          }
        }
      }

      // 3D Intermediate vertical timber studs + diagonal corner knee-braces (front & back facades)
      const nBays = Math.max(2, Math.round(fw / 3.1));
      for (const sz of [-1, 1]) {
        const faceZ = sz * (fd * 0.5 + 0.03);
        for (let bIdx = 1; bIdx < nBays; bIdx++) {
          const bx = (bIdx / nBays - 0.5) * fw;
          // Keep center clear for ground-floor arched stone doorway surround
          if (f === 0 && sz > 0 && Math.abs(bx) < 1.55) continue;
          B.timber.addBox(0.20, FLOOR_H, 0.14, localM(bm, bx, fy + FLOOR_H * 0.5, faceZ), 2.2);
        }
        // Diagonal timber braces flanking top corners of upper stories
        if (f >= 1) {
          for (const sx of [-1, 1]) {
            B.timber.addBox(0.16, 1.35, 0.14, localM(bm, sx * (fw * 0.5 - 0.52), fy + FLOOR_H - 0.62, faceZ, 0, 0, sx * 0.72), 2.2);
          }
        }
      }
      // Side facade intermediate studs & diagonal braces
      for (const sx of [-1, 1]) {
        const faceX = sx * (fw * 0.5 + 0.03);
        B.timber.addBox(0.14, FLOOR_H, 0.20, localM(bm, faceX, fy + FLOOR_H * 0.5, 0), 2.2);
        if (f >= 1) {
          for (const sz of [-1, 1]) {
            B.timber.addBox(0.14, 1.32, 0.16, localM(bm, faceX, fy + FLOOR_H - 0.62, sz * (fd * 0.5 - 0.52), -sz * 0.72, 0, 0), 2.2);
          }
        }
      }

      // 3) Framed glowing mullion windows, painted shutters & lush flower boxes on ALL 4 sides
      const nFrontW = fw >= 10.5 ? 4 : (fw >= 8.5 ? 3 : 2);
      for (let k = 0; k < nFrontW; k++) {
        const wx = (k - (nFrontW - 1) * 0.5) * (fw / nFrontW);
        // Ground floor front center slot reserved for sculpted arched stone doorway
        if (f === 0 && Math.abs(wx) < 1.55) continue;
        addDetailedWindow(bm, wx, fy + FLOOR_H * 0.54, fd * 0.5, 0, 1.02, 1.38, f >= 1 || role !== 'smith', true, idx * 17 + f * 7 + k);
      }
      // Rear facade windows (equally detailed from North Gate / walls!)
      const nBackW = Math.max(2, nFrontW - 1);
      for (let k = 0; k < nBackW; k++) {
        const wx = (k - (nBackW - 1) * 0.5) * (fw / nBackW);
        addDetailedWindow(bm, wx, fy + FLOOR_H * 0.54, -fd * 0.5, Math.PI, 0.96, 1.32, true, f === 1, idx * 23 + f * 5 + k);
      }
      // Left & Right side facade windows
      const nSideW = fd >= 8 ? 2 : 1;
      for (const sx of [-1, 1]) {
        for (let k = 0; k < nSideW; k++) {
          const wz = nSideW === 1 ? 0 : (k === 0 ? -fd * 0.24 : fd * 0.24);
          addDetailedWindow(bm, sx * (fw * 0.5), fy + FLOOR_H * 0.54, wz, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0.94, 1.30, true, f === 1, idx * 31 + k + (sx > 0 ? 1 : 0));
        }
      }

      // 4) Cantilevered Upper Balconies on 2F (and 3F on tall buildings)
      if (f === 1 && (role === 'guild' || role === 'inn' || role === 'shop' || idx % 2 === 1)) {
        const balW = Math.min(fw * 0.52, role === 'guild' ? 5.4 : 4.0);
        addBalcony(bm, 0, fy + 0.02, fd * 0.5 + 0.04, balW, 1.28, idx * 11 + f);
        // Wrought-iron glowing wall lanterns flanking Guild Hall & Inn upper balcony doors
        if (role === 'guild' || role === 'inn') {
          for (const s of [-1, 1]) {
            addWallLantern(bm, s * (balW * 0.36), fy + 2.05, fd * 0.5 + 0.04, 0, 0.92);
          }
        }
      }
      if (f === 2) {
        addBalcony(bm, 0, fy + 0.02, fd * 0.5 + 0.04, fw * 0.44, 1.18, idx * 13 + f);
      }
    }

    // 5) Ground-Floor Sculpted Arched Stone Doorway Pediment / Lintels, Striped Awning, Hanging Sign & Wrought-Iron Wall Lanterns
    const doorW = role === 'guild' ? 2.18 : 1.72;
    const doorH = role === 'guild' ? 2.38 : 2.16;
    const doorZ = d * 0.5;
    const springY = doorH - 0.36;

    // Recessed paneled oak double door + wrought-iron straps + brass handles + warm arched fanlight transom
    B.wood.addBox(doorW, doorH, 0.14, localM(bm, 0, doorH * 0.5, doorZ + 0.04), 2.0);
    B.timber.addBox(0.11, doorH - 0.32, 0.16, localM(bm, 0, (doorH - 0.32) * 0.5, doorZ + 0.06), 2.0); // center door stile
    B.win.addBox(doorW * 0.80, 0.42, 0.09, localM(bm, 0, doorH - 0.24, doorZ + 0.11), 0); // warm transom glass
    B.dark.addBox(doorW * 0.88, 0.09, 0.17, localM(bm, 0, doorH * 0.54, doorZ + 0.08), 0);
    B.dark.addBox(doorW * 0.88, 0.09, 0.17, localM(bm, 0, doorH * 0.22, doorZ + 0.08), 0);
    for (const s of [-1, 1]) {
      B.gold.addGeo(new T.TorusGeometry(0.075, 0.022, 5, 10), localM(bm, s * 0.24, doorH * 0.42, doorZ + 0.14), null, true);
    }

    // Carved flanking limestone doorway pilasters (molded plinth bases + fluted shafts + stepped capitals)
    for (const s of [-1, 1]) {
      const px = s * (doorW * 0.5 + 0.18);
      B.stone.addBox(0.42, 0.28, 0.38, localM(bm, px, 0.14, doorZ + 0.15), 2.2);
      B.stone.addBox(0.32, springY - 0.16, 0.30, localM(bm, px, 0.22 + (springY - 0.16) * 0.5, doorZ + 0.14), 2.2);
      B.stone.addBox(0.44, 0.18, 0.38, localM(bm, px, springY + 0.04, doorZ + 0.16), 2.2);
    }

    // Sculpted 7-voussoir arched stone doorway surround + proud keystone with gilded harbor emblem
    const vCount = 7;
    const vRadX = doorW * 0.5 + 0.16;
    const vRadY = 0.56;
    for (let k = 0; k < vCount; k++) {
      const a = ((k + 0.5) / vCount) * Math.PI;
      const isKey = k === 3;
      const vx = Math.cos(a) * vRadX;
      const vy = springY + Math.sin(a) * vRadY;
      B.stone.addBox(
        isKey ? 0.42 : 0.36,
        isKey ? 0.44 : 0.30,
        isKey ? 0.40 : 0.32,
        localM(bm, vx, vy, doorZ + 0.16, 0, 0, a - Math.PI * 0.5),
        2.2
      );
      if (isKey) {
        B.gold.addBox(0.22, 0.22, 0.44, localM(bm, vx, vy + 0.02, doorZ + 0.18, 0, 0, Math.PI * 0.25), 0);
      }
    }

    // Molded horizontal carved stone lintel cornice & triangular pitched doorway pediment cap
    const lintelY = springY + vRadY + 0.18;
    const hasAwning = role === 'shop' || role === 'inn' || role === 'smith' || idx === 3 || idx === 4;
    const hasTiledPorch = idx === 6; // North-West house gets a charming pitched tiled porch hood!
    B.stone.addBox(doorW + 0.96, 0.18, 0.40, localM(bm, 0, lintelY, doorZ + 0.18), 2.2);
    if (!hasAwning && !hasTiledPorch) {
      // Sculpted triangular carved stone pediment crowning the grand arched portal
      const pedW = (doorW + 0.96) * 0.54;
      for (const s of [-1, 1]) {
        B.stone.addBox(pedW, 0.14, 0.36, localM(bm, s * (pedW * 0.44), lintelY + 0.24, doorZ + 0.18, 0, 0, -s * 0.32), 2.2);
      }
      B.gold.addGeo(new T.OctahedronGeometry(0.16, 0), localM(bm, 0, lintelY + 0.50, doorZ + 0.22), null, true);
    } else if (hasTiledPorch) {
      // Miniature overhanging tiled doorway porch hood on carved timber brackets
      for (const s of [-1, 1]) {
        addEaveCorbel(bm, s * (doorW * 0.5 + 0.22), lintelY - 0.02, doorZ + 0.06, 0, 0.85);
      }
      roofB.addGabledRoof(1.15, doorW + 0.90, 0.72, 0.22, 0.28, localM(bm, 0, lintelY + 0.08, doorZ + 0.56, 0, Math.PI * 0.5, 0), 1.8, 0.11);
      B.gold.addGeo(tmpFinial, localM(bm, 0, lintelY + 0.82, doorZ + 1.18, 0, 0, 0, 0.34, 0.38, 0.34));
    }

    // Striped cloth storefront awning over entrance (tucked cleanly beneath 2F balcony corbels)
    if (hasAwning) {
      const awnB = role === 'inn' ? B.awnGold : (roofKind === 0 ? B.awnSea : B.awnWarm);
      const awW = role === 'inn' ? 4.4 : (role === 'shop' ? 4.0 : 3.3);
      const awY = Math.min(FLOOR_H - 0.38, lintelY + 0.14);
      awnB.addAwning(awW, 1.58, 0.56, localM(bm, 0, awY, doorZ + 0.14));
      for (const s of [-1, 1]) {
        B.dark.addBox(0.06, 0.06, 1.48, localM(bm, s * (awW * 0.46), awY - 0.32, doorZ + 0.78, 0.30, 0, 0), 0);
      }
    }

    // Hanging wrought-iron shop sign bracket + carved wooden signboard on commercial/hero buildings
    if (role === 'guild' || role === 'inn' || role === 'smith' || role === 'shop') {
      const sgX = doorW * 0.5 + 1.15;
      const sgY = doorH + 0.38;
      B.dark.addBox(0.08, 0.08, 1.35, localM(bm, sgX, sgY, doorZ + 0.68), 0);
      B.dark.addBox(0.06, 0.52, 0.06, localM(bm, sgX, sgY - 0.24, doorZ + 0.32, -0.78, 0, 0), 0);
      B.wood.addBox(0.10, 0.68, 0.92, localM(bm, sgX, sgY - 0.48, doorZ + 0.82), 1.4);
      B.gold.addBox(0.13, 0.24, 0.24, localM(bm, sgX, sgY - 0.48, doorZ + 0.82, Math.PI * 0.25, 0, 0), 0);
    }

    // Sculpted wrought-iron wall-mounted glowing harbor lanterns flanking every front entrance doorway!
    for (const s of [-1, 1]) {
      const lxW = s * (doorW * 0.5 + 0.58);
      const lyW = doorH * 0.80;
      addWallLantern(bm, lxW, lyW, doorZ + 0.02, 0, role === 'guild' ? 1.12 : 0.98);
    }

    // 6) Sculpted Steep Gabled Curved-Eave Anime Roof + Half-Timbered Gable Ends + Carved Eave Corbels + Ridge Cresting & Finials
    const topY = floors * FLOOR_H;
    const roofH = Math.max(3.35, topD * 0.46 + (role === 'guild' ? 0.65 : 0));
    const overX = 0.88;
    const overZ = 0.95;
    const roofM = localM(bm, 0, topY, 0);

    roofB.addGabledRoof(topW, topD, roofH, overX, overZ, roofM, 2.35, 0.22);
    B.plaster.addGableWall(topW, topD, roofH, roofM, 3.0);

    // Decorative timber gable trusses, ridge beam & overhanging angled bargeboards
    B.timber.addBox(topW + overX * 2 + 0.22, 0.28, 0.28, localM(roofM, 0, roofH + 0.04, 0), 2.2);
    for (const sx of [-1, 1]) {
      const gx = sx * (topW * 0.5 + 0.04);
      B.timber.addBox(0.16, roofH * 0.9, 0.22, localM(roofM, gx, roofH * 0.44, 0), 2.2);
      B.timber.addBox(0.16, 0.20, topD * 0.62, localM(roofM, gx, roofH * 0.42, 0), 2.2);
      // Carved timber gable-rake support corbels under overhanging gable verges
      addEaveCorbel(roofM, sx * (topW * 0.5 - 0.04), -0.14,  topD * 0.34, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0.90);
      addEaveCorbel(roofM, sx * (topW * 0.5 - 0.04), -0.14, -topD * 0.34, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0.90);
      addEaveCorbel(roofM, sx * (topW * 0.5 - 0.04), roofH * 0.46, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0.95);
      // Overhanging angled bargeboards along gable rakes
      const rakeLen = Math.hypot(topD * 0.5 + overZ, roofH);
      const rakeAng = Math.atan2(roofH, topD * 0.5 + overZ);
      for (const sz of [-1, 1]) {
        B.timber.addBox(
          0.16,
          0.26,
          rakeLen,
          localM(roofM, sx * (topW * 0.5 + overX - 0.06), roofH * 0.48 - 0.14, sz * ((topD * 0.5 + overZ) * 0.5), sz * rakeAng, 0, 0),
          2.2
        );
      }
    }

    // Carved wooden roof-eave support brackets (corbels) along BOTH front & back overhanging eaves!
    const nEaveC = Math.max(4, Math.floor((topW + 0.4) / 2.0));
    for (let r = 0; r < nEaveC; r++) {
      const rx = (r / (nEaveC - 1) - 0.5) * (topW - 0.9);
      addEaveCorbel(roofM, rx, -0.18,  topD * 0.5 - 0.05, 0, 0.98);
      addEaveCorbel(roofM, rx, -0.18, -(topD * 0.5 - 0.05), Math.PI, 0.98);
    }

    // Gilded roof-ridge finials crowning BOTH gable peaks + ornamental gilded ridge cresting along spine
    for (const sx of [-1, 1]) {
      B.gold.addGeo(tmpFinial, localM(roofM, sx * (topW * 0.5 + overX * 0.85), roofH + 0.14, 0, 0, 0, 0, 0.84, 0.98, 0.84));
    }
    if (role === 'guild' || role === 'inn' || role === 'shop' || floors >= 3) {
      const nCrest = Math.max(3, Math.floor(topW / 2.2));
      for (let c = 0; c < nCrest; c++) {
        const cx = (c / (nCrest - 1) - 0.5) * (topW - 2.2);
        if (role === 'guild' && Math.abs(cx) < 1.8) continue; // clear for central belfry spirelet
        B.gold.addGeo(new T.OctahedronGeometry(0.18, 0), localM(roofM, cx, roofH + 0.34, 0, 0, 0, 0, 0.72, 1.45, 0.45), null, true);
      }
    }

    // Sculpted animated gilded coastal weathervanes crowning skyline peaks!
    if (role === 'guild') {
      addWeathervane(roofM, topW * 0.44, roofH + 0.14, 0, 1.05, 0.3);
    } else if (role === 'inn') {
      addWeathervane(roofM, -topW * 0.40, roofH + 0.14, 0, 1.02, 1.4);
    } else if (role === 'smith') {
      addWeathervane(roofM, topW * 0.34, roofH + 0.14, 0, 0.96, 2.6);
    } else if (role === 'shop') {
      addWeathervane(roofM, 0, roofH + 0.14, 0, 0.98, 3.8);
    } else if (idx === 4 || idx === 5) {
      addWeathervane(roofM, (idx === 4 ? 1 : -1) * topW * 0.32, roofH + 0.14, 0, 0.94, 4.9 + idx);
    }

    // 7) Ornate Pitched Roof Dormers (ALL 8 buildings!) & Brick/Stone Stepped-Cap Chimneys
    if (role === 'guild') {
      addRoofDormer(bm, -topW * 0.30, topY + 0.42,  topD * 0.26, roofB, 2.05, 1.55, 2.0, 0, idx * 11 + 1);
      addRoofDormer(bm,  topW * 0.30, topY + 0.42,  topD * 0.26, roofB, 2.05, 1.55, 2.0, 0, idx * 11 + 2);
      addRoofDormer(bm, -topW * 0.24, topY + 0.42, -topD * 0.26, roofB, 1.85, 1.45, 1.85, Math.PI, idx * 11 + 3);
      addRoofDormer(bm,  topW * 0.24, topY + 0.42, -topD * 0.26, roofB, 1.85, 1.45, 1.85, Math.PI, idx * 11 + 4);
      addChimney(bm, -topW * 0.36, topY + 0.4, -topD * 0.20, 1.38, 1.38, roofH + 1.15, true, 2);
    } else if (role === 'inn') {
      addRoofDormer(bm, -topW * 0.28, topY + 0.38,  topD * 0.24, roofB, 1.85, 1.45, 1.85, 0, idx * 11 + 1);
      addRoofDormer(bm,  topW * 0.28, topY + 0.38,  topD * 0.24, roofB, 1.85, 1.45, 1.85, 0, idx * 11 + 2);
      addRoofDormer(bm, 0,            topY + 0.38, -topD * 0.24, roofB, 1.85, 1.42, 1.85, Math.PI, idx * 11 + 3);
      addChimney(bm, topW * 0.34, topY + 0.4, -topD * 0.22, 1.36, 1.36, roofH + 1.05, true, 2);
    } else if (role === 'smith') {
      addRoofDormer(bm, 0.4, topY + 0.38,  topD * 0.24, roofB, 1.85, 1.42, 1.85, 0, idx * 11 + 1);
      addRoofDormer(bm, 0.4, topY + 0.38, -topD * 0.24, roofB, 1.75, 1.36, 1.75, Math.PI, idx * 11 + 2);
      // Prominent grounded blacksmith stone-and-brick forge chimney rising from below baseY!
      addChimney(bm, -topW * 0.48, -plinthH, -topD * 0.14, 2.25, 1.95, plinthH + topY + roofH + 1.35, false, 2);
    } else {
      // Every remaining coastal house & shop gets pitched dormers & stepped-cap brick/stone chimneys!
      addRoofDormer(bm, 0, topY + 0.38, topD * 0.23, roofB, 1.78, 1.38, 1.78, 0, idx * 11 + 1);
      if (floors >= 3 || role === 'shop' || idx === 3) {
        addRoofDormer(bm, 0, topY + 0.38, -topD * 0.23, roofB, 1.68, 1.34, 1.68, Math.PI, idx * 11 + 2);
      }
      addChimney(
        bm,
        (idx % 2 === 0 ? -1 : 1) * topW * 0.32,
        topY + 0.35,
        -topD * 0.20,
        1.16,
        1.16,
        roofH + 0.92,
        idx % 2 === 1,
        idx === 5 ? 2 : 1
      );
    }

    // 8) Hero Accents for Guild Hall ('guild') & Harbor Inn ('inn')
    if (role === 'guild') {
      // Central projecting front Clock-Gable Pediment + Glowing Starlight Clock Face
      const clkY = topY + 0.5;
      const clkZ = topD * 0.5 + 0.08;
      B.plaster.addBox(3.4, 2.35, 1.4, localM(bm, 0, clkY + 0.9, clkZ - 0.55), 3.0);
      B.plaster.addGableWall(1.36, 3.36, 2.1, localM(bm, 0, clkY + 2.05, clkZ - 0.55, 0, Math.PI * 0.5, 0), 2.8);
      roofB.addGabledRoof(2.2, 3.6, 2.15, 0.38, 0.42, localM(bm, 0, clkY + 2.05, clkZ - 0.45, 0, Math.PI * 0.5, 0), 2.1, 0.16);
      B.gold.addGeo(tmpFinial, localM(bm, 0, clkY + 4.25, clkZ + 0.95, 0, 0, 0, 0.65, 0.75, 0.65));
      // Gilded circular clock bezel, glowing dial, cardinal ticks & clock hands
      B.gold.addGeo(new T.CylinderGeometry(1.06, 1.06, 0.24, 16), localM(bm, 0, clkY + 1.35, clkZ + 0.2, Math.PI * 0.5, 0, 0), null, true);
      B.win.addGeo(new T.CylinderGeometry(0.86, 0.86, 0.28, 16), localM(bm, 0, clkY + 1.35, clkZ + 0.21, Math.PI * 0.5, 0, 0), null, true);
      B.gold.addBox(0.10, 0.68, 0.10, localM(bm, 0, clkY + 1.58, clkZ + 0.37), 0);
      B.gold.addBox(0.54, 0.09, 0.10, localM(bm, 0.22, clkY + 1.35, clkZ + 0.37), 0);
      // Central Octagonal Belfry Spirelet crowning the Guild Hall roof ridge
      const spY = topY + roofH - 0.25;
      B.stone.addGeo(new T.CylinderGeometry(1.05, 1.18, 1.1, 8), localM(bm, 0, spY + 0.45, 0), [2, 1], true);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        B.gold.addBox(0.14, 1.45, 0.14, localM(bm, Math.cos(a) * 0.85, spY + 1.65, Math.sin(a) * 0.85), 0);
      }
      // Miniature hanging golden bell inside belfry
      B.gold.addGeo(new T.ConeGeometry(0.42, 0.62, 8), localM(bm, 0, spY + 1.68, 0), null, true);
      B.roofTeal.addGeo(tmpSpireRoof, localM(bm, 0, spY + 2.45, 0), [2.5, 1.6]);
      B.gold.addGeo(tmpFinial, localM(bm, 0, spY + 5.15, 0, 0, 0, 0, 1.35, 1.55, 1.35));

      // Waving Guild Hall Hero Banner on front facade (proud on gilded mounting arms for clip-free sway)
      _wPos.set(-topW * 0.34, FLOOR_H * 2.55, topD * 0.5 + 0.68).applyMatrix4(bm);
      addWavingBanner(root, _wPos.x, _wPos.y, _wPos.z, ry, 1.45, 3.85, M.bannerBlue, 0.4, true);

      // Flanking coastal potted ornamental shrubs beside the Guild Hall grand stairs
      for (const s of [-1, 1]) {
        const px = s * (stepW * 0.5 + 1.05);
        const pz = d * 0.5 + 1.15;
        B.stone.addFrustum(0.92, 0.92, 1.08, 1.08, 0.72, localM(bm, px, -plinthH + 0.65, pz), 2.0);
        _wPos.set(px, -plinthH + 1.68, pz).applyMatrix4(bm);
        foliageItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.58, sy: 0.88, sz: 0.58 });
        flowerAItems.push({ x: _wPos.x, y: _wPos.y + 0.62, z: _wPos.z, sx: 0.22, sy: 0.22, sz: 0.22 });
      }
    } else if (role === 'inn') {
      // Harbor Inn Hero Bell Gable Finial & Golden Hanging Harbor Bell
      const gY = topY + 0.65;
      const gZ = topD * 0.5 + 0.12;
      B.timber.addBox(2.45, 0.22, 0.24, localM(bm, 0, gY + 1.8, gZ + 0.35), 2.0);
      for (const s of [-1, 1]) {
        B.timber.addBox(0.20, 1.95, 0.22, localM(bm, s * 1.02, gY + 0.9, gZ + 0.35), 2.0);
      }
      B.roofTerra.addGabledRoof(1.5, 2.55, 1.45, 0.32, 0.32, localM(bm, 0, gY + 1.85, gZ + 0.12, 0, Math.PI * 0.5, 0), 2.0, 0.14);
      B.gold.addGeo(new T.ConeGeometry(0.42, 0.58, 10), localM(bm, 0, gY + 1.28, gZ + 0.35), null, true);
      B.gold.addGeo(tmpFinial, localM(bm, 0, gY + 3.32, gZ + 0.55, 0, 0, 0, 0.95, 1.1, 0.95));

      // Waving Harbor Inn Gold Heraldic Banner (proud on gilded mounting arms for clip-free sway)
      _wPos.set(topW * 0.34, FLOOR_H * 1.92, topD * 0.5 + 0.68).applyMatrix4(bm);
      addWavingBanner(root, _wPos.x, _wPos.y, _wPos.z, ry, 1.35, 3.4, M.bannerGold, 2.2, true);
    }
  });

  /* ---------- 5. Colorful Coastal Market Stalls, Crates, Barrels & Plaza Planters ---------- */
  const awnBuilders = [B.awnWarm, B.awnGold, B.awnSea];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1;
    const lz = -14 + (i % 3) * 8;
    const p = local(side * 19, lz);
    const ry = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const sm = worldM(p.x, baseY, p.z, 0, ry, 0);

    // Timber-framed oak counter + tabletop overhang
    B.wood.addBox(3.4, 1.05, 1.45, localM(sm, 0, 0.52, 0), 2.2);
    B.timber.addBox(3.62, 0.14, 1.66, localM(sm, 0, 1.08, 0), 2.2);
    // 4 stall corner posts + upper awning frame bar
    for (const sx of [-1, 1]) {
      B.timber.addBox(0.16, 2.95, 0.16, localM(sm, sx * 1.62, 1.48, -0.62), 2.2);
      B.timber.addBox(0.16, 2.55, 0.16, localM(sm, sx * 1.62, 1.28, 0.62), 2.2);
    }
    B.timber.addBox(3.55, 0.14, 0.14, localM(sm, 0, 2.92, -0.62), 2.2);
    // Striped scalloped canvas awning
    awnBuilders[i % 3].addAwning(3.95, 2.45, 0.72, localM(sm, 0, 3.05, -0.95));

    // Goods on stall counter (mini crate & produce sack)
    B.wood.addBox(0.68, 0.44, 0.52, localM(sm, -0.82, 1.36, 0.06, 0, 0.25, 0), 1.4);
    B.rope.addGeo(new T.CylinderGeometry(0.24, 0.30, 0.52, 8), localM(sm, 0.85, 1.38, -0.05), null, true);
  }

  // Market cargo crates & oak harbor barrels clustered behind stalls
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const p = local(side * (21.6 + (i % 3) * 0.85), -16 + Math.floor(i / 2) * 2.6);
    const s = 0.72 + ((i * 37) % 5) * 0.08;
    if (i % 3 === 0) {
      B.wood.addGeo(tmpBarrel, worldM(p.x, baseY, p.z, 0, i * 0.7, 0, s * 1.15, s * 1.15, s * 1.15));
      B.dark.addGeo(new T.TorusGeometry(0.41 * s * 1.15, 0.03, 5, 10), worldM(p.x, baseY + 0.25 * s * 1.15, p.z, Math.PI * 0.5, 0, 0), null, true);
    } else {
      B.wood.addBox(s, s, s, worldM(p.x, baseY + s * 0.5, p.z, 0, i * 0.7, 0), 1.2);
      B.timber.addBox(s + 0.04, 0.08, s + 0.04, worldM(p.x, baseY + s - 0.08, p.z, 0, i * 0.7, 0), 2.0);
    }
  }

  // 10 Stepped Stone Flower Planters encircling Central Plaza (r = 12.6) with lush 3-color coastal blooms
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const p = local(Math.cos(a) * 12.6, -6 + Math.sin(a) * 12.6);
    const pm = worldM(p.x, baseY + 0.2, p.z, 0, -a, 0);
    B.stone.addFrustum(1.05, 1.9, 1.18, 2.05, 0.62, pm, 2.0);
    for (let k = -1; k <= 1; k++) {
      _wPos.set(0, 0.74, k * 0.55).applyMatrix4(pm);
      foliageItems.push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.38, sy: 0.29, sz: 0.38 });
      _wPos.set(0, 0.97, k * 0.52).applyMatrix4(pm);
      flowerBuckets[(i + k + 12) % 3].push({ x: _wPos.x, y: _wPos.y, z: _wPos.z, sx: 0.24, sy: 0.22, sz: 0.24 });
    }
  }

  /* ---------- 6. Ornate Harbor Streetlamps (11 City Lamps + 6 Pier Dock Lamps) & Festive Maritime Pennant Garlands ---------- */
  const LAMPS = [
    [-9, -22, 0.6], [9, -22, -0.6],
    [-17, -6, 1.57], [17, -6, -1.57],
    [-9, 10, 2.5], [9, 10, -2.5],
    [0, -44, 0],
    [-22, 14, 1.2], [22, 14, -1.2],
    [-6, 30, 1.57], [6, 30, -1.57],
  ];
  const lampAnchors = [];
  LAMPS.forEach(([lx, lz, ry]) => {
    const p = local(lx, lz);
    lampPostItems.push({ x: p.x, y: baseY, z: p.z, ry });
    lampGlowItems.push({ x: p.x + Math.sin(ry) * 0.62, y: baseY + 3.58, z: p.z + Math.cos(ry) * 0.62, sx: 0.82, sy: 1.05, sz: 0.82 });
    lampAnchors.push({ x: p.x, y: baseY + 3.74, z: p.z });
  });

  // Festive colorful maritime pennant garlands strung high overhead across promenades, avenues & plaza gateways
  const GARLAND_SPANS = [
    // North Gate entrance avenue canopy (House NW inner corner <-> Shop NE inner corner, 17.4m clear span!)
    [buildingAnchors[6].fr, buildingAnchors[7].fl, 0.72, 15],
    // Guild Hall <-> House NW & Harbor Inn <-> Shop NE crisp alley festoons (~7-8m)
    [buildingAnchors[0].fr, buildingAnchors[6].fl, 0.44, 8],
    [buildingAnchors[1].fl, buildingAnchors[7].fr, 0.44, 8],
    // North Plaza Welcome Arch (Lamp 0 <-> Lamp 1) & sweeping ribbons from Guild Hall / Inn
    [lampAnchors[0], lampAnchors[1], 0.54, 15],
    [buildingAnchors[0].fr, lampAnchors[0], 0.56, 11],
    [buildingAnchors[1].fl, lampAnchors[1], 0.56, 11],
    // Market Alley festoons sweeping cleanly over market stalls (Smith <-> West Plaza Lamp, East House <-> East Plaza Lamp)
    [buildingAnchors[2].fc, lampAnchors[2], 0.52, 13],
    [buildingAnchors[3].fc, lampAnchors[3], 0.52, 13],
    // South Plaza Harbor Promenade (Lamp 4 <-> Lamp 5) & flanking street ribbons
    [lampAnchors[4], lampAnchors[5], 0.54, 15],
    [lampAnchors[7], lampAnchors[4], 0.48, 11],
    [lampAnchors[8], lampAnchors[5], 0.48, 11],
    [buildingAnchors[4].fr, lampAnchors[7], 0.46, 9],
    [buildingAnchors[5].fl, lampAnchors[8], 0.46, 9],
    // Grand Harbor Quay Welcome Archway framing the pier entrance (Lamp 9 <-> Lamp 10)
    [lampAnchors[9], lampAnchors[10], 0.44, 12],
  ];
  for (let i = 0; i < GARLAND_SPANS.length; i++) {
    const [a0, a1, sag, cnt] = GARLAND_SPANS[i];
    if (a0 && a1) addPennantGarland(a0, a1, sag, cnt, i);
  }

  /* ---------- 7. South Harbor Quay, Detailed Timber Pier & 2 Moored Fantasy Sailboats ---------- */
  const deckY = baseY + 0.25;

  // Dressed limestone harbor quay apron & retaining curb connecting town to pier
  B.stone.addFrustum(20.5, 4.4, 19.6, 3.8, 2.2, worldM(C.x, baseY - 1.95, C.z + 28.6), 3.2);
  B.dark.addBox(20.0, 0.24, 0.55, worldM(C.x, baseY + 0.26, C.z + 30.4), 0);

  // Helper: damp mossy waterline collar & gentle animated sea-foam ring around timber pier pilings
  let pilingWaterIdx = 0;
  function addPilingWaterline(wx, wz, rad) {
    const bedY = typeof ctx.groundY === 'function' ? ctx.groundY(wx, wz) : (wz > C.z + 36 ? waterY - 2.0 : baseY);
    if (bedY < waterY + 0.14) {
      // Damp mossy marine algae collar clinging to piling right across WATER_Y
      B.moss.addGeo(new T.CylinderGeometry(rad * 1.12, rad * 1.24, 0.86, 8), worldM(wx, waterY - 0.02, wz), null, true);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + pilingWaterIdx * 0.7;
        B.moss.addGeo(
          new T.DodecahedronGeometry(rad * 0.42, 0),
          worldM(wx + Math.cos(a) * rad * 1.04, waterY + 0.04 + (k % 2) * 0.10, wz + Math.sin(a) * rad * 1.04, a, k, 0),
          null,
          true
        );
      }
      // Wet darkened splash-zone timber soak band just above waterline moss
      B.dark.addGeo(new T.CylinderGeometry(rad * 1.05, rad * 1.11, 0.34, 8), worldM(wx, waterY + 0.54, wz), null, true);
      // Gentle pulsing lacy sea-foam halo on water surface
      const fs = rad * 8.4;
      pilingFoamItems.push({
        x: wx, y: waterY + 0.048, z: wz,
        sx: fs, sy: 1, sz: fs,
        baseS: fs, ph: pilingWaterIdx * 1.17,
      });
      pilingWaterIdx++;
    } else {
      // Dry-shore piling damp base moss cushion
      B.moss.addGeo(new T.CylinderGeometry(rad * 1.14, rad * 1.26, 0.34, 8), worldM(wx, bedY + 0.14, wz), null, true);
    }
  }

  // Detailed oak plank pier running south into Azure Lagoon (lz = 30..57.5)
  const pierLen = 26 * 1.1;
  // Longitudinal side timber stringer beams & curbs
  for (const s of [-1, 1]) {
    B.timber.addBox(0.28, 0.34, pierLen + 0.4, worldM(C.x + s * 2.02, deckY - 0.14, C.z + 30 + pierLen * 0.5 - 0.5), 2.4);
    B.timber.addBox(0.20, 0.18, pierLen + 0.2, worldM(C.x + s * 2.1, deckY + 0.14, C.z + 30 + pierLen * 0.5 - 0.5), 2.4);
  }
  for (let i = 0; i < 26; i++) {
    const p = local(0, 30 + i * 1.1);
    B.wood.addBox(4.35, 0.18, 0.96, worldM(p.x, deckY, p.z), 2.4);
    if (i % 4 === 0) {
      for (const s of [-1, 1]) {
        // Sturdy oak pilings extending deep beneath WATER_Y = -1.2 into lagoon seabed
        const pileH = deckY - (waterY - 1.8) + 0.72;
        const pileCenterY = (waterY - 1.8) + pileH * 0.5;
        B.wood.addGeo(new T.CylinderGeometry(0.20, 0.24, pileH, 8), worldM(p.x + s * 2.02, pileCenterY, p.z), [1, 3], true);
        addPilingWaterline(p.x + s * 2.02, p.z, 0.22);
        // Iron-capped mooring bollard ring
        B.dark.addGeo(new T.CylinderGeometry(0.24, 0.24, 0.14, 8), worldM(p.x + s * 2.02, deckY + 0.68, p.z), null, true);
        // Coiled hemp ropes next to alternating bollards
        if (i % 8 === 0) {
          B.rope.addGeo(tmpRopeCoil, worldM(p.x + s * 1.48, deckY + 0.18, p.z + 0.35, Math.PI * 0.5, 0, 0));
          B.rope.addGeo(tmpRopeCoil, worldM(p.x + s * 1.48, deckY + 0.34, p.z + 0.35, Math.PI * 0.5, 0.4, 0, 0.85, 0.85, 0.85));
        }
      }
    }
    // 6 Ornate hanging harbor dock lanterns lining the pier + overhead festive pier pennants
    if (i === 5 || i === 14 || i === 23) {
      for (const s of [-1, 1]) {
        const lry = s < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        lampPostItems.push({ x: p.x + s * 2.04, y: deckY + 0.08, z: p.z, ry: lry, sx: 0.88, sy: 0.88, sz: 0.88 });
        lampGlowItems.push({
          x: p.x + s * 2.04 + Math.sin(lry) * 0.54,
          y: deckY + 3.22,
          z: p.z + Math.cos(lry) * 0.54,
          sx: 0.76, sy: 0.96, sz: 0.76,
        });
      }
      addPennantGarland(
        { x: p.x - 2.04, y: deckY + 3.36, z: p.z },
        { x: p.x + 2.04, y: deckY + 3.36, z: p.z },
        0.26,
        6,
        14 + i
      );
    }
  }
  // Wider T-head timber landing platform at outer end of pier (lz = 57.5..60.8)
  B.wood.addBox(8.2, 0.22, 3.4, worldM(C.x, deckY, C.z + 59.1), 2.4);
  for (const sx of [-3.8, -1.9, 1.9, 3.8]) {
    const pileH = deckY - (waterY - 1.8) + 0.82;
    B.wood.addGeo(new T.CylinderGeometry(0.22, 0.26, pileH, 8), worldM(C.x + sx, (waterY - 1.8) + pileH * 0.5, C.z + 60.5), [1, 3], true);
    addPilingWaterline(C.x + sx, C.z + 60.5, 0.24);
    B.dark.addGeo(new T.CylinderGeometry(0.26, 0.26, 0.14, 8), worldM(C.x + sx, deckY + 0.78, C.z + 60.5), null, true);
  }
  // Stacked harbor barrels, crates & coiled rope on quay apron & pier T-head (center walkway wide open!)
  const dockCargo = [
    [-7.2, 29.0, 0], [-6.1, 29.4, 1], [-6.8, 29.2, 2],
    [ 7.0, 29.1, 0], [ 5.9, 28.8, 1],
    [-3.1, 59.3, 0], [-2.2, 59.7, 1], [3.0, 59.4, 0],
  ];
  dockCargo.forEach(([lx, lz, kind], i) => {
    const p = local(lx, lz);
    const cy = lz < 32 ? baseY + 0.22 : deckY + 0.1;
    if (kind === 0) {
      B.wood.addGeo(tmpBarrel, worldM(p.x, cy, p.z, 0, i * 0.9, 0));
      B.dark.addGeo(new T.TorusGeometry(0.41, 0.03, 5, 10), worldM(p.x, cy + 0.28, p.z, Math.PI * 0.5, 0, 0), null, true);
      B.dark.addGeo(new T.TorusGeometry(0.41, 0.03, 5, 10), worldM(p.x, cy + 0.64, p.z, Math.PI * 0.5, 0, 0), null, true);
    } else if (kind === 1) {
      B.wood.addBox(0.86, 0.86, 0.86, worldM(p.x, cy + 0.43, p.z, 0, 0.35 + i, 0), 1.4);
      B.timber.addBox(0.90, 0.09, 0.90, worldM(p.x, cy + 0.80, p.z, 0, 0.35 + i, 0), 2.0);
    } else {
      B.rope.addGeo(tmpRopeCoil, worldM(p.x, cy + 0.12, p.z, Math.PI * 0.5, 0, 0, 1.15, 1.15, 1.15));
    }
  });

  // Authentic Harbor Quay Life (0 extra DC — merged cleanly into existing static batches!)
  {
    // A. Cast-Iron Twin-Horn Ship Mooring Bollards + Thick Coiled Hemp Mooring Hawsers
    const bollardSpots = [
      [-8.6, 30.15, baseY + 0.24, 0],
      [-4.9, 30.15, baseY + 0.24, 0],
      [ 4.9, 30.15, baseY + 0.24, 0],
      [ 8.6, 30.15, baseY + 0.24, 0],
      [-3.6, 57.85, deckY + 0.10, Math.PI * 0.5],
      [ 3.6, 57.85, deckY + 0.10, Math.PI * 0.5],
    ];
    for (let i = 0; i < bollardSpots.length; i++) {
      const [lx, lz, by, bry] = bollardSpots[i];
      const bp = local(lx, lz);
      const bm = worldM(bp.x, by, bp.z, 0, bry, 0);
      // Bolted iron base flange, stout cast-iron waist, flared dome cap & twin cleat horns
      B.dark.addBox(0.68, 0.10, 0.48, localM(bm, 0, 0.05, 0), 0);
      B.dark.addGeo(new T.CylinderGeometry(0.16, 0.20, 0.56, 8), localM(bm, 0, 0.36, 0), null, true);
      B.dark.addGeo(new T.CylinderGeometry(0.24, 0.18, 0.14, 8), localM(bm, 0, 0.68, 0), null, true);
      B.dark.addBox(0.64, 0.11, 0.14, localM(bm, 0, 0.50, 0), 0);
      // Thick hemp mooring line coiled snugly around waist & stacked beside bollard
      B.rope.addGeo(new T.TorusGeometry(0.22, 0.048, 6, 12), localM(bm, 0, 0.28, 0, Math.PI * 0.5, 0, 0), null, true);
      B.rope.addGeo(new T.TorusGeometry(0.22, 0.048, 6, 12), localM(bm, 0, 0.36, 0, Math.PI * 0.5, 0.3, 0), null, true);
      if (i % 2 === 0) {
        B.rope.addGeo(tmpRopeCoil, localM(bm, lx < 0 ? 0.56 : -0.56, 0.11, -0.32, Math.PI * 0.5, 0, 0, 0.92, 0.92, 0.92));
      }
    }

    // B. Draped Coastal Fishing Nets on Timber Drying Racks (West & East Quay Flanks) + Pier Side Nets
    function addDrapedFishingNet(lx, lz, ry) {
      const np = local(lx, lz);
      const nm = worldM(np.x, baseY + 0.22, np.z, 0, ry, 0);
      // Twin timber drying frame uprights & cross-rail
      for (const sx of [-1.25, 1.25]) {
        B.timber.addBox(0.14, 1.88, 0.14, localM(nm, sx, 0.94, 0), 2.0);
        B.timber.addBox(0.16, 0.16, 0.68, localM(nm, sx, 0.08, 0), 2.0);
      }
      B.timber.addBox(2.74, 0.11, 0.11, localM(nm, 0, 1.82, 0), 2.0);
      // Draped woven hemp net grid + folded teal fishing net cloth & cork floats
      B.awnSea.addBox(2.12, 1.32, 0.06, localM(nm, 0, 1.14, 0.06, 0.10, 0, 0), 1.6);
      for (let k = -3; k <= 3; k++) {
        B.rope.addBox(0.036, 1.38, 0.036, localM(nm, k * 0.30, 1.12, 0.11, 0.10, 0, 0), 0);
      }
      for (let r = 0; r < 4; r++) {
        B.rope.addBox(2.14, 0.034, 0.034, localM(nm, 0, 0.56 + r * 0.36, 0.09 + (3 - r) * 0.02), 0);
      }
      // Wooden cork floats strung along bottom hem + spilled net mound on deck
      for (let k = -3; k <= 3; k++) {
        B.wood.addGeo(new T.CylinderGeometry(0.055, 0.055, 0.12, 6), localM(nm, k * 0.31, 0.44, 0.18, 0, 0, Math.PI * 0.5), null, true);
      }
      B.rope.addGeo(tmpRopeCoil, localM(nm, 0.55, 0.14, 0.42, Math.PI * 0.5, 0.2, 0, 1.05, 1.05, 1.2));
    }
    addDrapedFishingNet(-8.2, 27.6, 0.28);
    addDrapedFishingNet( 8.2, 27.8, -0.32);

    // Fishing net bundles draped cleanly off the outer timber pier curbs (clear of walkway!)
    for (const [sx, lz] of [[1, 42.6], [-1, 50.8]]) {
      const np = local(sx * 2.18, lz);
      const pm = worldM(np.x, deckY + 0.06, np.z, 0, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0);
      B.awnSea.addBox(1.55, 0.92, 0.07, localM(pm, 0, -0.32, 0.14, -0.22, 0, 0), 1.4);
      for (let k = -2; k <= 2; k++) {
        B.rope.addBox(0.035, 0.96, 0.035, localM(pm, k * 0.32, -0.32, 0.18, -0.22, 0, 0), 0);
      }
      B.rope.addGeo(tmpRopeCoil, localM(pm, 0.18, 0.18, -0.22, Math.PI * 0.5, 0, 0, 0.72, 0.72, 0.72));
    }

    // C. Stacked Open Wooden Fish Crates, Iced Catch & Woven Wicker Fish Baskets
    function addFishCrateStack(lx, lz, by, ry) {
      const fp = local(lx, lz);
      const fm = worldM(fp.x, by, fp.z, 0, ry, 0);
      // Bottom slatted wooden crate + angled upper open fish crate
      B.wood.addBox(0.96, 0.44, 0.64, localM(fm, 0, 0.22, 0), 1.4);
      B.timber.addBox(1.00, 0.06, 0.68, localM(fm, 0, 0.44, 0), 2.0);
      B.wood.addBox(0.88, 0.38, 0.58, localM(fm, 0.04, 0.64, -0.02, 0, 0.22, 0), 1.4);
      // Glistening coastal fish silhouettes nestled inside top crate
      for (let f = -1; f <= 1; f++) {
        B.shutter.addGeo(
          new T.OctahedronGeometry(0.14, 0),
          localM(fm, 0.04 + f * 0.22, 0.84, -0.02 + f * 0.04, 0, 0.45 + f * 0.3, 0, 0.65, 0.45, 1.65),
          null,
          true
        );
      }
      // Woven hemp catch basket + tilted dock salt barrel beside crates
      B.rope.addGeo(new T.CylinderGeometry(0.32, 0.24, 0.44, 8), localM(fm, 0.76, 0.22, 0.18), null, true);
      B.shutter.addGeo(new T.OctahedronGeometry(0.12, 0), localM(fm, 0.76, 0.44, 0.18, 0.2, 0.6, 0, 0.7, 0.45, 1.5), null, true);
    }
    addFishCrateStack(-5.4, 27.9, baseY + 0.22, 0.38);
    addFishCrateStack( 5.5, 28.0, baseY + 0.22, -0.45);
    addFishCrateStack(-3.1, 58.1, deckY + 0.10, 0.25);
    addFishCrateStack( 3.0, 58.2, deckY + 0.10, -0.30);

    // D. Weathered Timber Harbor Unloading Jib Hoist on West Quay Corner (lx=-9.2, lz=29.2)
    {
      const hp = local(-9.2, 29.2);
      const hm = worldM(hp.x, baseY + 0.22, hp.z, 0, 0.52, 0);
      B.stone.addFrustum(1.05, 1.05, 0.86, 0.86, 0.42, localM(hm, 0, 0, 0), 2.0);
      B.timber.addBox(0.28, 3.65, 0.28, localM(hm, 0, 2.05, 0), 2.2);
      B.timber.addBox(0.22, 0.22, 2.55, localM(hm, 0, 3.38, 1.08, -0.34, 0, 0), 2.2);
      B.timber.addBox(0.18, 1.48, 0.18, localM(hm, 0, 2.55, 0.58, 0.76, 0, 0), 2.2);
      // Cast-iron pulley wheel & hanging hemp cargo hoist rope with resting barrel
      B.dark.addGeo(new T.CylinderGeometry(0.18, 0.18, 0.12, 8), localM(hm, 0, 3.68, 2.18, 0, 0, Math.PI * 0.5), null, true);
      B.rope.addBox(0.045, 2.75, 0.045, localM(hm, 0, 2.24, 2.18), 0);
      B.wood.addGeo(tmpBarrel, localM(hm, 0, 0.0, 2.18, 0, 0.6, 0, 0.92, 0.92, 0.92));
      B.dark.addGeo(new T.TorusGeometry(0.38, 0.028, 5, 10), localM(hm, 0, 0.28, 2.18, Math.PI * 0.5, 0, 0), null, true);
    }
  }

  // 2 Charming Moored Fantasy Anime Sailboats gently bobbing in the Azure Lagoon!
  const boats = [];
  const boatSpecs = [
    { lx: -6.4, lz: 52.0, ry: -0.22, scale: 1.0, trimMat: M.roofTeal, phase: 0.4, name: 'boat_west' },
    { lx:  6.9, lz: 55.2, ry:  0.32, scale: 1.08, trimMat: M.roofTerra, phase: 2.3, name: 'boat_east' },
  ];
  boatSpecs.forEach((sp) => {
    let bp = local(sp.lx, sp.lz);
    // Guarantee deep open lagoon water beneath every boat hull
    if (typeof ctx.groundY === 'function') {
      let guard = 0;
      while (ctx.groundY(bp.x, bp.z) > waterY + 0.15 && guard < 8) {
        bp = local(sp.lx, sp.lz + (guard + 1) * 2.5);
        guard++;
      }
    }
    const g = new T.Group();
    g.name = sp.name;
    g.position.set(bp.x, waterY, bp.z);
    g.rotation.y = sp.ry;
    root.add(g);

    const geos = buildSailboatGeometries(T, track, sp.scale);
    const hull = new T.Mesh(geos.hullGeo, M.wood);
    hull.castShadow = true; hull.receiveShadow = true;
    const trim = new T.Mesh(geos.trimGeo, sp.trimMat);
    trim.castShadow = false; trim.receiveShadow = true;
    const sail = new T.Mesh(geos.sailGeo, M.sail);
    sail.castShadow = true; sail.receiveShadow = false;
    g.add(hull, trim, sail);

    boats.push({ group: g, baseY: waterY, baseRy: sp.ry, ph: sp.phase });
  });

  /* ---------- 8. Finalize Static Merged Meshes & Shared Instanced Repeats ---------- */
  const staticList = [
    ['city_stone_static', B.stone, M.stone, true, true],
    ['city_cobble_streets', B.cobble, M.cobble, false, true],
    ['city_piling_moss', B.moss, M.pilingMoss, false, true],
    ['city_brick_static', B.brick, M.brick, true, true],
    ['city_dark_iron_static', B.dark, M.stoneDark, true, true],
    ['city_gold_static', B.gold, M.gold, false, true],
    ['city_plaster_static', B.plaster, M.plaster, true, true],
    ['city_timber_static', B.timber, M.timberDark, true, true],
    ['city_wood_static', B.wood, M.wood, true, true],
    ['city_roof_teal_static', B.roofTeal, M.roofTeal, true, true],
    ['city_roof_terra_static', B.roofTerra, M.roofTerra, true, true],
    ['city_windows_glow', B.win, M.window, false, false],
    ['city_shutters', B.shutter, M.shutter, false, true],
    ['city_awnings_warm', B.awnWarm, M.awnWarm, true, true],
    ['city_awnings_sea', B.awnSea, M.awnSea, true, true],
    ['city_awnings_gold', B.awnGold, M.awnGold, true, true],
    ['city_ropes', B.rope, M.rope, false, true],
  ];
  for (let i = 0; i < staticList.length; i++) {
    const [name, builder, mat, castS, recvS] = staticList[i];
    if (builder.count === 0) continue;
    const mesh = new T.Mesh(builder.build(), mat);
    mesh.name = name;
    mesh.castShadow = castS;
    mesh.receiveShadow = recvS;
    root.add(mesh);
  }

  // Instanced repeat meshes (streetlamps, wall-mounted lanterns, glowing cores, foliage, 3-color flowers, weathervanes & pennants)
  const lampPostGeo = buildLampPostGeo(T, track);
  const wallLanternGeo = buildWallLanternGeo(T, track);
  const weathervaneGeo = buildWeathervanePointerGeo(T, track);
  const pennantGeo = buildPennantGeo(T, track);
  const flowerGeo = track(new T.IcosahedronGeometry(1, 0));

  instanced(lampPostGeo, M.iron, lampPostItems, true, 'city_lamps_iron');
  instanced(wallLanternGeo, M.iron, wallLanternItems, true, 'city_wall_lanterns_iron');
  instanced(track(new T.OctahedronGeometry(0.28, 0)), M.lampGlow, lampGlowItems, false, 'city_lamps_glow');
  instanced(track(new T.IcosahedronGeometry(1, 0)), M.foliage, foliageItems, false, 'city_foliage');
  instanced(flowerGeo, M.flowerA, flowerAItems, false, 'city_flowers_pink');
  instanced(flowerGeo, M.flowerB, flowerBItems, false, 'city_flowers_gold');
  instanced(flowerGeo, M.flowerC, flowerCItems, false, 'city_flowers_blue');
  const weathervaneMesh = instanced(weathervaneGeo, M.gold, weathervaneItems, false, 'city_weathervanes_gold');
  const pennantMesh = instanced(pennantGeo, M.pennant, pennantItems, false, 'city_pennants');
  const foamRingGeo = track(new T.PlaneGeometry(1, 1));
  foamRingGeo.rotateX(-Math.PI * 0.5);
  const pilingFoamMesh = instanced(foamRingGeo, M.foamRing, pilingFoamItems, false, 'piling_foam_rings');
  if (pilingFoamMesh) pilingFoamMesh.renderOrder = 2;

  // Dispose temporary build-only source geometries cleanly
  [tmpTurretRoof, tmpGateTurretRoof, tmpSpireRoof, tmpFinial, tmpBarrel, tmpRopeCoil, tmpTowerCyl, tmpTowerCollar].forEach((g) => g.dispose());

  /* ---------- 9. Low-Poly Distant Silhouette (EXACTLY 3 Draw Calls) ---------- */
  const far = new T.Group();
  far.name = 'port_city_far';
  far.visible = false;

  const farWallB = createGeoBuilder(T, track);
  farWallB.addGeo(new T.CylinderGeometry(wallR, wallR, 4.8, 14, 1, true), worldM(C.x, baseY + 2.4, C.z), null, true);
  farWallB.addGeo(new T.BoxGeometry(11.5, 9.5, 3.6), worldM(gp.x, baseY + 4.75, gp.z), null, true);
  const farWall = new T.Mesh(farWallB.build(), M.stone);

  const farRoofB = createGeoBuilder(T, track);
  farRoofB.addGeo(new T.ConeGeometry(wallR * 0.42, 11.5, 6), worldM(C.x - 16, baseY + 9.5, C.z - 16), null, true);
  farRoofB.addGeo(new T.ConeGeometry(wallR * 0.34, 9.0, 6), worldM(C.x + 18, baseY + 8.0, C.z - 12), null, true);
  farRoofB.addGeo(new T.ConeGeometry(wallR * 0.28, 8.2, 6), worldM(C.x + 12, baseY + 7.2, C.z + 12), null, true);
  const farRoofs = new T.Mesh(farRoofB.build(), M.roofTeal);

  const farCrystal = new T.Mesh(track(new T.OctahedronGeometry(1.8, 0)), M.crystal);
  farCrystal.position.set(pc.x, baseY + 5.2, pc.z);
  farCrystal.scale.set(0.8, 1.5, 0.8);

  [farWall, farRoofs, farCrystal].forEach((m) => {
    m.castShadow = false;
    m.receiveShadow = false;
    far.add(m);
  });

  if (ctx.scene) {
    ctx.scene.add(root);
    ctx.scene.add(far);
  }

  /* ---------- 10. Zero-GC Frame Update & Clean Resource Disposal ---------- */
  let glow = -1;
  const _animEuler = new T.Euler(0, 0, 0, 'YXZ');
  function update(dt, t, playerPos, night = 0) {
    const dx = playerPos ? playerPos.x - C.x : 0;
    const dz = playerPos ? playerPos.z - C.z : 0;
    const near = !playerPos || dx * dx + dz * dz < FULL_DIST * FULL_DIST;
    if (root.visible !== near) root.visible = near;
    if (far.visible === near) far.visible = !near;
    if (!near) return;

    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      b.pivot.rotation.x = Math.sin(t * 2.1 + b.ph) * 0.11;
      b.pivot.rotation.z = Math.sin(t * 1.45 + b.ph) * 0.045;
    }

    // Gently fluttering festive maritime pennant garlands (traveling coastal sea-breeze wave, 0 GC)
    if (pennantMesh) {
      for (let i = 0; i < pennantItems.length; i++) {
        const pn = pennantItems[i];
        const flutterRx = Math.sin(t * 3.1 + pn.ph) * pn.amp + Math.sin(t * 5.3 + pn.ph * 1.7) * 0.075;
        _p.set(pn.x, pn.y, pn.z);
        _animEuler.set(flutterRx, pn.ry, pn.rz, 'YXZ');
        _q.setFromEuler(_animEuler);
        _s.set(pn.sx, pn.sy, pn.sz);
        _mInst.compose(_p, _q, _s);
        pennantMesh.setMatrixAt(i, _mInst);
      }
      pennantMesh.instanceMatrix.needsUpdate = true;
    }

    // Gilded rooftop coastal weathervanes gently shifting with the sea breeze (0 GC)
    if (weathervaneMesh) {
      for (let i = 0; i < weathervaneItems.length; i++) {
        const wv = weathervaneItems[i];
        const vaneRy = wv.baseRy + Math.sin(t * 0.55 + wv.ph) * 0.42 + Math.sin(t * 1.32 + wv.ph * 1.9) * 0.11;
        _p.set(wv.x, wv.y, wv.z);
        _animEuler.set(0, vaneRy, 0, 'YXZ');
        _q.setFromEuler(_animEuler);
        _s.set(wv.sc, wv.sc, wv.sc);
        _mInst.compose(_p, _q, _s);
        weathervaneMesh.setMatrixAt(i, _mInst);
      }
      weathervaneMesh.instanceMatrix.needsUpdate = true;
    }

    // Crystal fountain + counter-rotating gilded rune halos + shimmering water
    crystal.rotation.y = t * 0.82;
    crystal.position.y = 4.95 + Math.sin(t * 1.6) * 0.18;
    haloOuter.rotation.z = -t * 0.52;
    haloInner.rotation.z = t * 0.78;
    fountainWater.rotation.y = t * 0.12;
    wpGlow.rotation.y = t * 1.25;
    wpGlow.position.y = 2.05 + Math.sin(t * 2.0) * 0.10;

    // Moored fantasy sailboats gently bobbing on the harbor swell
    for (let i = 0; i < boats.length; i++) {
      const bt = boats[i];
      bt.group.position.y = bt.baseY + Math.sin(t * 1.35 + bt.ph) * 0.085;
      bt.group.rotation.z = Math.sin(t * 1.05 + bt.ph) * 0.048;
      bt.group.rotation.x = Math.cos(t * 0.92 + bt.ph) * 0.026;
      bt.group.rotation.y = bt.baseRy + Math.sin(t * 0.45 + bt.ph) * 0.025;
    }

    // Gentle pulsing sea-foam rings around submerged timber pier pilings (0 GC)
    if (pilingFoamMesh) {
      for (let i = 0; i < pilingFoamItems.length; i++) {
        const fm = pilingFoamItems[i];
        const pulse = fm.baseS * (1.0 + Math.sin(t * 1.85 + fm.ph) * 0.14);
        _p.set(fm.x, fm.y + Math.sin(t * 1.35 + fm.ph) * 0.012, fm.z);
        _animEuler.set(0, t * 0.18 + fm.ph, 0, 'YXZ');
        _q.setFromEuler(_animEuler);
        _s.set(pulse, 1, pulse);
        _mInst.compose(_p, _q, _s);
        pilingFoamMesh.setMatrixAt(i, _mInst);
      }
      pilingFoamMesh.instanceMatrix.needsUpdate = true;
    }

    // Lamps & windows: quantised so materials only update when night level visibly steps
    const g = Math.round(Math.min(1, Math.max(0, night)) * 10) / 10;
    if (g !== glow) {
      glow = g;
      M.lampGlow.emissiveIntensity = 0.18 + g * 1.65;
      M.window.emissiveIntensity = 0.12 + g * 1.05;
    }
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    if (far.parent) far.parent.remove(far);
    for (let i = 0; i < disposables.length; i++) {
      const o = disposables[i];
      if (o && o.dispose) o.dispose();
    }
    disposables.length = 0;
  }

  return { root, far, update, dispose, plazaPos: { x: pc.x, z: pc.z } };
}
