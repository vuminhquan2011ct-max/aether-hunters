// Precast panels on the podium and terrace piers. Project in metres after
// instancing so the horizontal joints are level across adjacent sections.
export function precastMaterial(T, vertexColors) {
  const m = new T.MeshStandardMaterial({
    color: vertexColors ? 0xffffff : 0xddd6c7, vertexColors, roughness: .82,
  });
  m.customProgramCacheKey = () => 'metro_precast';
  m.onBeforeCompile = shader => {
    const varyings = 'varying vec3 vConcrete, vSurface;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vConcrete = (instanceMatrix * vec4(transformed,1.)).xyz;
      vSurface = abs(normal);
    `);
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = vSurface.y > .7 ? vConcrete.xz : vec2(vSurface.x>.7 ? vConcrete.z : vConcrete.x, vConcrete.y);
      vec2 scale = vec2(1.28,.8);
      vec2 panel = p/scale;
      vec2 seam = abs(fract(panel+.5)-.5)*scale;
      float aa = max(.002,.46*length(fwidth(p)));
      float joint = (1.-smoothstep(.013-aa,.013+aa,min(seam.x,seam.y))) * min(1.,.02/aa);
      float tone = fract(dot(fract(floor(panel)*vec2(.1687,.419)),vec2(31.41,17.57)));
      float relief = 1. - smoothstep(.025,.19,aa);
      float shadow = 1.-.30*smoothstep(.73,.98,fract((vConcrete.y-11.)*.25));
      diffuseColor.rgb *= (.87 + .13*tone*relief - .47*joint) * mix(1.,shadow,1.-vSurface.y);
    `);
  };
  return m;
}

// Pad the corners of upholstered surfaces instead of stretching a sharp cube.
export function cushionGeometry(T) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  const { position, normal } = g.attributes;
  const p = new T.Vector3(), core = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    core.copy(p).multiplyScalar(3).clampScalar(-0.37, 0.37);
    p.set(Math.abs(p.x) < 0.4 ? core.x : p.x, Math.abs(p.y) < 0.4 ? core.y : p.y,
      Math.abs(p.z) < 0.4 ? core.z : p.z).sub(core);
    const len = p.length();
    if (len > 1e-6) p.divideScalar(len);
    else p.set(0, 1, 0);
    normal.setXYZ(i, p.x, p.y, p.z);
    p.multiplyScalar(0.13).add(core);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}

// One shared print atlas: Makoto Shinkai / Genshin-style framed interior artworks
// and luxury gold-bordered Art-Deco wayfinding plaques.
// Per-building brand names, directories, and floor plaques are painted dynamically.
const prints = ['cafe', 'books', 'hotel', 'gallery', 'art1', 'art2', 'art3',
  'stairs', 'lift0', 'lift1', 'tea', 'library', 'suite', 'studio', 'sky'];

// Divide the last print tile into small fittings. The digits can be composed
// into an address for either entrance without any per-lot texture allocation.
const fittings = ['0','1','2','3','4','5','6','7','8','9','district','fan','warning','vent'];
function paintFitting(g, id) {
  g.fillStyle = '#172c3b';
  g.fillRect(0,0,128,96);
  if (id === 'fan') {
    g.translate(64,48);
    g.scale(4/3,1);
    g.fillStyle = '#bbbdb6';
    g.fillRect(-48,-48,96,96);
    g.fillStyle = '#18212a';
    g.beginPath(); g.arc(0,0,45,0,2*Math.PI); g.fill();
    g.fillStyle = '#56616b';
    for (let i=0; i<5; i++) {
      g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(-10,-26,10,-41);
      g.lineTo(29,-28); g.quadraticCurveTo(6,-19,0,0); g.fill();
      g.rotate(Math.PI*.4);
    }
    g.strokeStyle = '#a6afae';
    g.lineWidth = 1.3;
    for (let r=9; r<46; r+=5) {
      g.beginPath(); g.arc(0,0,r,0,Math.PI*2); g.stroke();
    }
    for (let i=0; i<6; i++) {
      g.beginPath(); g.moveTo(0,-45); g.lineTo(0,45); g.stroke();
      g.rotate(Math.PI/6);
    }
    g.fillStyle = '#c2c6c2';
    g.beginPath(); g.arc(0,0,10,0,2*Math.PI); g.fill();
  } else if (id === 'warning') {
    g.fillStyle = '#efb637';
    g.fillRect(0,0,128,96);
    g.fillStyle = '#171c23';
    g.beginPath(); g.moveTo(70,6); g.lineTo(35,54); g.lineTo(60,54);
    g.lineTo(49,90); g.lineTo(93,38); g.lineTo(68,38); g.fill();
  } else if (id === 'vent') {
    for (let i=0; i<12; i++) {
      g.fillStyle = '#65737a'; g.fillRect(0,i*8,128,4);
      g.fillStyle = '#a5afb1'; g.fillRect(0,i*8+3,128,1);
    }
  } else {
    g.fillStyle = '#fff7df';
    g.textAlign = 'center';
    g.font = id === 'district' ? 'bold 28px Arial' : 'bold 88px Arial';
    g.fillText(id === 'district' ? 'A E T H E R' : id,64,id === 'district' ? 58 : 80,116);
  }
}

function paintLuxuryFrame(g, goldOuter = '#f4d38b', goldInner = '#a87b3b') {
  // Subtle museum gallery lighting wash across upper canvas
  const wash = g.createLinearGradient(0, 0, 0, 140);
  wash.addColorStop(0, 'rgba(255, 244, 214, 0.16)');
  wash.addColorStop(1, 'rgba(255, 244, 214, 0.0)');
  g.fillStyle = wash;
  g.fillRect(16, 16, 480, 140);

  // Ivory passe-partout hairline & sculpted double gold frame
  g.strokeStyle = 'rgba(255, 248, 232, 0.55)';
  g.lineWidth = 5;
  g.strokeRect(10, 10, 492, 364);
  g.strokeStyle = goldOuter;
  g.lineWidth = 3.2;
  g.strokeRect(14, 14, 484, 356);
  g.strokeStyle = goldInner;
  g.lineWidth = 1.5;
  g.strokeRect(20, 20, 472, 344);

  // Delicate Art-Deco gold corner brackets
  g.strokeStyle = goldOuter;
  g.lineWidth = 2.4;
  const corners = [[24, 24, 1, 1], [488, 24, -1, 1], [24, 360, 1, -1], [488, 360, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    g.beginPath();
    g.moveTo(cx, cy + sy * 18);
    g.lineTo(cx, cy);
    g.lineTo(cx + sx * 18, cy);
    g.stroke();
  }
}

function paintCumulus(g, cx, cy, scale, litCol, shadowCol) {
  const puffs = [
    [-46, 8, 26], [-22, -4, 34], [8, -12, 38], [38, -2, 30], [62, 10, 22], [0, 10, 32],
  ];
  for (const [dx, dy, r] of puffs) {
    g.fillStyle = shadowCol;
    g.beginPath();
    g.arc(cx + dx * scale, cy + (dy + 5) * scale, r * scale, 0, Math.PI * 2);
    g.fill();
  }
  for (const [dx, dy, r] of puffs) {
    g.fillStyle = litCol;
    g.beginPath();
    g.arc(cx + dx * scale, cy + dy * scale, r * scale * 0.92, 0, Math.PI * 2);
    g.fill();
  }
}

function paintStars(g, count, seed, maxY = 200) {
  let s = seed | 0;
  for (let k = 0; k < count; k++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const x = 24 + (s % 464);
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const y = 24 + (s % Math.max(20, maxY - 24));
    const r = (k % 5 === 0) ? 2.4 : 1.25;
    g.fillStyle = k % 3 === 0 ? '#ffe9b8' : '#e6f4ff';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    if (k % 7 === 0) {
      g.strokeStyle = 'rgba(255, 248, 224, 0.72)';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(x - 6, y); g.lineTo(x + 6, y);
      g.moveTo(x, y - 6); g.lineTo(x, y + 6);
      g.stroke();
    }
  }
}

function paintSakuraBridge(g) {
  // 0 ('cafe'): Makoto Shinkai Sakura Twilight Bridge over golden river
  const sky = g.createLinearGradient(0, 0, 0, 265);
  sky.addColorStop(0, '#2c2556');
  sky.addColorStop(0.35, '#86436d');
  sky.addColorStop(0.72, '#e87e6c');
  sky.addColorStop(1, '#ffd994');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 384);

  paintStars(g, 14, 107, 115);
  // Glowing twilight sun with warm atmospheric halos
  const sx = 356, sy = 152;
  for (const [r, col] of [[96, 'rgba(255, 210, 140, 0.16)'], [66, 'rgba(255, 224, 162, 0.28)'], [42, '#fff2cb']]) {
    g.fillStyle = col;
    g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
  }
  paintCumulus(g, 142, 114, 0.95, 'rgba(255, 216, 178, 0.78)', 'rgba(138, 66, 98, 0.45)');
  paintCumulus(g, 412, 92, 0.72, 'rgba(255, 224, 184, 0.72)', 'rgba(128, 64, 102, 0.38)');

  // Distant twilight mountain ranges
  for (let m = 0; m < 2; m++) {
    g.beginPath(); g.moveTo(0, 255);
    for (let x = 0; x <= 512; x += 6) {
      const y = 186 + m * 22 + Math.sin(x * 0.013 + m * 2.1) * 26 + Math.sin(x * 0.034 + m) * 10;
      g.lineTo(x, y);
    }
    g.lineTo(512, 255); g.closePath();
    g.fillStyle = m === 0 ? 'rgba(66, 40, 86, 0.62)' : 'rgba(44, 28, 66, 0.85)';
    g.fill();
  }

  // Shimmering river reflection
  const water = g.createLinearGradient(0, 245, 0, 384);
  water.addColorStop(0, '#f2a172');
  water.addColorStop(0.45, '#6a3c66');
  water.addColorStop(1, '#231c3d');
  g.fillStyle = water;
  g.fillRect(0, 245, 512, 139);
  for (let k = 0; k < 20; k++) {
    const ry = 252 + k * 6.2;
    const rw = 120 - k * 3.5 + Math.sin(k * 2.3) * 20;
    g.fillStyle = k % 2 === 0 ? 'rgba(255, 236, 178, 0.55)' : 'rgba(255, 172, 146, 0.35)';
    g.fillRect(sx - rw * 0.5, ry, rw, 2.2);
  }

  // Iconic vermilion arched Japanese bridge + glowing bridge lanterns
  g.strokeStyle = '#9c2832';
  g.lineWidth = 14;
  g.beginPath(); g.moveTo(12, 268); g.quadraticCurveTo(256, 198, 500, 268); g.stroke();
  g.strokeStyle = '#e0504e';
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(12, 248); g.quadraticCurveTo(256, 178, 500, 248); g.stroke();
  for (let b = 0; b <= 8; b++) {
    const t = b / 8;
    const bx = 28 + t * 456;
    const by = 266 - 4 * t * (1 - t) * 70;
    g.strokeStyle = '#6c1e2a';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by - 26); g.stroke();
    if (b === 2 || b === 4 || b === 6) {
      g.fillStyle = 'rgba(255, 224, 145, 0.38)';
      g.beginPath(); g.arc(bx, by - 28, 12, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff3c6';
      g.beginPath(); g.arc(bx, by - 28, 4.5, 0, Math.PI * 2); g.fill();
    }
  }

  // Overhanging cherry-blossom branches & drifting sakura petals
  g.strokeStyle = '#2d1a2c';
  g.lineWidth = 7;
  g.beginPath(); g.moveTo(0, 58); g.quadraticCurveTo(96, 74, 178, 44); g.stroke();
  g.lineWidth = 4.5;
  g.beginPath(); g.moveTo(512, 42); g.quadraticCurveTo(426, 78, 362, 54); g.stroke();
  const blossoms = [
    [42, 48, 28], [86, 60, 24], [126, 46, 22], [166, 44, 16], [62, 78, 18],
    [468, 46, 26], [428, 62, 22], [386, 54, 18], [488, 76, 20],
  ];
  for (const [bx, by, br] of blossoms) {
    g.fillStyle = 'rgba(255, 164, 198, 0.88)';
    g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255, 226, 238, 0.82)';
    g.beginPath(); g.arc(bx - 4, by - 4, br * 0.56, 0, Math.PI * 2); g.fill();
  }
  for (let p = 0; p < 18; p++) {
    const px = 45 + (p * 57) % 425;
    const py = 74 + (p * 39) % 245;
    g.save(); g.translate(px, py); g.rotate(p * 0.6);
    g.fillStyle = p % 2 === 0 ? '#ffd2e4' : '#fff0f6';
    g.beginPath(); g.ellipse(0, 0, 5, 2.5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

function paintBotanicalSunroom(g) {
  // 1 ('books'): Luminous Glass Botanical Sunroom with golden sunbeams & lush flora
  const bg = g.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#62c4d4');
  bg.addColorStop(0.45, '#b6ead8');
  bg.addColorStop(0.75, '#f2f0d0');
  bg.addColorStop(1, '#264d47');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 384);

  // Diagonal warm sunbeams streaming through conservatory roof
  g.save();
  for (let i = 0; i < 4; i++) {
    const gx = 70 + i * 112;
    const beam = g.createLinearGradient(gx, 0, gx + 120, 360);
    beam.addColorStop(0, 'rgba(255, 250, 212, 0.42)');
    beam.addColorStop(1, 'rgba(255, 250, 212, 0.0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(gx, 0); g.lineTo(gx + 54, 0); g.lineTo(gx + 168, 384); g.lineTo(gx + 92, 384);
    g.closePath(); g.fill();
  }
  g.restore();

  // Vaulted conservatory cream-and-brass glass arches
  g.strokeStyle = '#ece2cc';
  g.lineWidth = 6;
  for (const ax of [128, 256, 384]) {
    g.beginPath(); g.arc(ax, 152, 64, Math.PI, 0); g.stroke();
    g.beginPath(); g.moveTo(ax - 64, 152); g.lineTo(ax - 64, 310); g.stroke();
    g.beginPath(); g.moveTo(ax + 64, 152); g.lineTo(ax + 64, 310); g.stroke();
  }
  g.strokeStyle = '#d4aa62';
  g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(16, 152); g.lineTo(496, 152); g.moveTo(16, 240); g.lineTo(496, 240); g.stroke();

  // Warm conservatory tile floor & potted botanical foliage silhouettes
  g.fillStyle = '#315950';
  g.fillRect(0, 302, 512, 82);
  g.fillStyle = '#d9c6a4';
  g.fillRect(0, 298, 512, 10);

  // Lush layered botanical fronds & hanging vines
  const pots = [[88, 324, 1.0], [256, 332, 1.15], [424, 322, 1.0]];
  for (const [px, py, sc] of pots) {
    for (let f = -3; f <= 3; f++) {
      g.save();
      g.translate(px, py - 24 * sc);
      g.rotate(f * 0.34);
      g.fillStyle = (f % 2 === 0) ? '#256c54' : '#4fa66c';
      g.beginPath();
      g.ellipse(0, -48 * sc, 15 * sc, 48 * sc, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    // Terracotta planter & camellia blossoms
    g.fillStyle = '#b86246';
    g.fillRect(px - 26 * sc, py - 22 * sc, 52 * sc, 36 * sc);
    g.fillStyle = '#d6825c';
    g.fillRect(px - 30 * sc, py - 26 * sc, 60 * sc, 8 * sc);
    for (const [dx, dy, col] of [[-14, -56, '#ff9ec2'], [12, -68, '#ffe696'], [0, -44, '#fff2d8']]) {
      g.fillStyle = col;
      g.beginPath(); g.arc(px + dx * sc, py + dy * sc, 7.5 * sc, 0, Math.PI * 2); g.fill();
    }
  }
  // Hanging ivy garlands at top
  for (let v = 0; v < 7; v++) {
    const vx = 42 + v * 72;
    const len = 54 + (v % 3) * 26;
    g.strokeStyle = '#2d6e52';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(vx, 18); g.quadraticCurveTo(vx + 10, 18 + len * 0.5, vx - 4, 18 + len); g.stroke();
    for (let lf = 1; lf <= 4; lf++) {
      g.fillStyle = lf % 2 ? '#5cb874' : '#33845e';
      g.beginPath(); g.ellipse(vx + (lf % 2 ? 6 : -6), 18 + lf * len * 0.22, 8, 4.5, lf * 0.5, 0, Math.PI * 2); g.fill();
    }
  }
}

function paintHarborSkyline(g) {
  // 2 ('hotel'): Glowing Aether Bay Harbor Skyline at Dusk with suspension bridge
  const sky = g.createLinearGradient(0, 0, 0, 260);
  sky.addColorStop(0, '#0c1738');
  sky.addColorStop(0.42, '#22366c');
  sky.addColorStop(0.76, '#6e4c7c');
  sky.addColorStop(1, '#f4a270');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 384);

  paintStars(g, 28, 313, 145);
  // Crisp crescent moon
  g.fillStyle = '#fff2c4';
  g.beginPath(); g.arc(104, 78, 22, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#15244f';
  g.beginPath(); g.arc(113, 72, 19, 0, Math.PI * 2); g.fill();

  // Illuminated harbor skyline skyscrapers with lit micro-window grids
  const blds = [
    [18, 170, 38], [52, 138, 42], [92, 158, 34], [124, 114, 48], [174, 142, 40],
    [214, 96, 52], [268, 128, 44], [312, 148, 38], [350, 108, 46], [398, 134, 42], [442, 156, 52],
  ];
  for (let idx = 0; idx < blds.length; idx++) {
    const [bx, topY, bw] = blds[idx];
    const bh = 258 - topY;
    g.fillStyle = idx % 2 === 0 ? '#162344' : '#1d2d56';
    g.fillRect(bx, topY, bw, bh);
    // Spire & glowing aviation beacon on tall towers
    if (topY < 120) {
      g.fillStyle = '#7098c8';
      g.fillRect(bx + bw * 0.5 - 1.5, topY - 26, 3, 26);
      g.fillStyle = '#6cf4ff';
      g.beginPath(); g.arc(bx + bw * 0.5, topY - 27, 4, 0, Math.PI * 2); g.fill();
    }
    // Crisp glowing skyscraper window grid
    for (let wy = topY + 10; wy < 248; wy += 11) {
      for (let wx = bx + 6; wx < bx + bw - 8; wx += 9) {
        const hash = ((wx * 13 + wy * 7 + idx * 19) % 11);
        if (hash < 6) {
          g.fillStyle = hash < 3 ? '#ffd884' : (hash === 3 ? '#7beeff' : '#ff9ed2');
          g.fillRect(wx, wy, 5, 5);
        }
      }
    }
  }

  // Harbor bay water + shimmering vertical neon & gold city reflections
  const sea = g.createLinearGradient(0, 256, 0, 384);
  sea.addColorStop(0, '#2a3868');
  sea.addColorStop(0.5, '#131d3d');
  sea.addColorStop(1, '#091024');
  g.fillStyle = sea;
  g.fillRect(0, 256, 512, 128);
  for (let i = 0; i < 42; i++) {
    const rx = 24 + i * 11.4;
    const len = 26 + ((i * 29) % 68);
    g.fillStyle = i % 3 === 0 ? 'rgba(255, 214, 128, 0.42)' : (i % 3 === 1 ? 'rgba(116, 232, 255, 0.36)' : 'rgba(255, 148, 206, 0.30)');
    for (let y = 262; y < 262 + len; y += 6) {
      g.fillRect(rx, y, 4.5 + (y % 3), 2.2);
    }
  }

  // Illuminated harbor suspension bridge silhouette in foreground
  g.strokeStyle = '#ffcf76';
  g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(0, 272); g.lineTo(512, 272); g.stroke();
  for (const px of [156, 356]) {
    g.fillStyle = '#dce8ff';
    g.fillRect(px - 4, 198, 8, 78);
    g.fillStyle = '#ffe59c';
    g.beginPath(); g.arc(px, 196, 5, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(255, 224, 152, 0.75)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 268); g.quadraticCurveTo(86, 258, 156, 200);
  g.quadraticCurveTo(256, 264, 356, 200);
  g.quadraticCurveTo(426, 258, 512, 268);
  g.stroke();
}

function paintAlpinePanorama(g) {
  // 3 ('gallery'): Golden Alpine Panorama & Starlight Peak reflected in azure lake
  const sky = g.createLinearGradient(0, 0, 0, 240);
  sky.addColorStop(0, '#185eb8');
  sky.addColorStop(0.5, '#5bb4f2');
  sky.addColorStop(0.85, '#c6ecff');
  sky.addColorStop(1, '#ffebc2');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 384);

  paintCumulus(g, 366, 108, 1.25, '#fffcf2', '#c8dced');
  paintCumulus(g, 134, 92, 0.85, '#fffbf0', '#b8d4ec');

  // Sunlit alpine peaks with snow crests
  const peaks = [[0, 246, 118, 116, 248, 246], [142, 246, 274, 88, 412, 246], [308, 246, 422, 122, 512, 246]];
  for (let i = 0; i < peaks.length; i++) {
    const [x0, y0, px, py, x1, y1] = peaks[i];
    g.fillStyle = i === 1 ? '#36567c' : '#4a6e94';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(px, py); g.lineTo(x1, y1); g.closePath(); g.fill();
    // Sunlit warm right ridge
    g.fillStyle = '#d6e7f5';
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + (x1 - px) * 0.42, py + (y1 - py) * 0.46); g.lineTo(px + 10, py + (y1 - py) * 0.42); g.closePath(); g.fill();
    // Crisp snow cap
    g.fillStyle = '#fff8ec';
    g.beginPath(); g.moveTo(px, py); g.lineTo(px - 22, py + 34); g.lineTo(px - 4, py + 26); g.lineTo(px + 24, py + 36); g.closePath(); g.fill();
  }

  // Emerald-azure alpine lake mirroring peaks
  const lake = g.createLinearGradient(0, 244, 0, 384);
  lake.addColorStop(0, '#8ad2e8');
  lake.addColorStop(0.45, '#2b789a');
  lake.addColorStop(1, '#143b54');
  g.fillStyle = lake;
  g.fillRect(0, 244, 512, 140);
  // Inverted pale mountain reflection
  g.fillStyle = 'rgba(255, 248, 232, 0.28)';
  g.beginPath(); g.moveTo(192, 246); g.lineTo(274, 344); g.lineTo(356, 246); g.closePath(); g.fill();
  for (let k = 0; k < 14; k++) {
    g.fillStyle = 'rgba(255, 250, 236, 0.34)';
    g.fillRect(48 + (k * 67) % 340, 256 + k * 8.5, 68 - (k % 3) * 14, 2);
  }
  // Golden shoreline promontory & white sanctuary spire
  g.fillStyle = '#244744';
  g.beginPath(); g.moveTo(0, 290); g.quadraticCurveTo(110, 260, 184, 286); g.lineTo(0, 336); g.closePath(); g.fill();
  g.fillStyle = '#fff5dc';
  g.fillRect(114, 232, 10, 34);
  g.beginPath(); g.moveTo(111, 232); g.lineTo(119, 212); g.lineTo(127, 232); g.closePath(); g.fill();
}

function paintCrimsonTorii(g) {
  // 4 ('art1'): Crimson Shrine Torii & Maple Hillside at Golden Sunset
  const sky = g.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#4f1e36');
  sky.addColorStop(0.42, '#c24a46');
  sky.addColorStop(0.76, '#f69a58');
  sky.addColorStop(1, '#ffe29c');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 384);

  // Radiant low sunset disc
  for (const [r, c] of [[90, 'rgba(255, 224, 150, 0.22)'], [54, '#fff2c8']]) {
    g.fillStyle = c;
    g.beginPath(); g.arc(256, 178, r, 0, Math.PI * 2); g.fill();
  }
  // Layered autumn hills
  g.fillStyle = '#5c2432';
  g.beginPath(); g.moveTo(0, 265); g.quadraticCurveTo(140, 210, 256, 252); g.quadraticCurveTo(380, 206, 512, 260); g.lineTo(512, 384); g.lineTo(0, 384); g.closePath(); g.fill();
  // Stepped stone shrine path
  g.fillStyle = '#331c28';
  g.beginPath(); g.moveTo(160, 384); g.lineTo(222, 244); g.lineTo(290, 244); g.lineTo(352, 384); g.closePath(); g.fill();
  for (let s = 0; s < 7; s++) {
    const sy = 256 + s * 18;
    g.fillStyle = 'rgba(255, 202, 138, 0.34)';
    g.fillRect(222 - s * 9, sy, 68 + s * 18, 4);
  }
  // Iconic vermilion Torii gate
  g.fillStyle = '#c4262e';
  g.fillRect(172, 128, 22, 166);
  g.fillRect(318, 128, 22, 166);
  g.fillRect(142, 148, 228, 15);
  g.fillStyle = '#241420';
  g.fillRect(126, 118, 260, 12);
  g.fillStyle = '#d93238';
  g.fillRect(132, 126, 248, 13);
  g.fillStyle = '#f5ca6b';
  g.fillRect(245, 135, 22, 24);
  // Warm stone lanterns flanking the steps
  for (const lx of [126, 386]) {
    g.fillStyle = '#2f1924';
    g.fillRect(lx - 8, 262, 16, 48);
    g.fillRect(lx - 18, 242, 36, 8);
    g.fillStyle = '#ffe59c';
    g.fillRect(lx - 7, 250, 14, 14);
  }
}

function paintSkyIslandsAurora(g) {
  // 5 ('art2'): Moonlit Floating Sky-Islands & Aurora Cascade
  const sky = g.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#091230');
  sky.addColorStop(0.55, '#193268');
  sky.addColorStop(1, '#30548c');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 384);

  paintStars(g, 38, 521, 320);
  // Sweeping emerald & lavender aurora ribbons
  for (let a = 0; a < 2; a++) {
    const aur = g.createLinearGradient(30, 40 + a * 40, 480, 190 + a * 30);
    aur.addColorStop(0, 'rgba(72, 242, 206, 0.0)');
    aur.addColorStop(0.35, a === 0 ? 'rgba(92, 244, 210, 0.36)' : 'rgba(182, 138, 255, 0.32)');
    aur.addColorStop(0.7, a === 0 ? 'rgba(136, 196, 255, 0.32)' : 'rgba(104, 232, 224, 0.28)');
    aur.addColorStop(1, 'rgba(136, 196, 255, 0.0)');
    g.strokeStyle = aur;
    g.lineWidth = 34;
    g.beginPath();
    g.moveTo(16, 145 + a * 38);
    g.bezierCurveTo(160, 46 + a * 36, 330, 184 + a * 20, 496, 78 + a * 32);
    g.stroke();
  }

  // Luminous golden crescent moon
  g.fillStyle = '#fff3ca';
  g.beginPath(); g.arc(388, 86, 28, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#122452';
  g.beginPath(); g.arc(399, 79, 25, 0, Math.PI * 2); g.fill();

  // Floating sky-islands & silver starlight waterfalls
  const islets = [[178, 204, 86, 52], [358, 248, 56, 34]];
  for (const [ix, iy, rw, rh] of islets) {
    // Silver waterfall cascading into mist
    const wf = g.createLinearGradient(ix, iy, ix, 384);
    wf.addColorStop(0, 'rgba(186, 242, 255, 0.85)');
    wf.addColorStop(1, 'rgba(186, 242, 255, 0.0)');
    g.fillStyle = wf;
    g.fillRect(ix - 8, iy, 16, 384 - iy);
    // Floating rock underside
    g.fillStyle = '#24365c';
    g.beginPath(); g.moveTo(ix - rw, iy); g.lineTo(ix + rw, iy); g.lineTo(ix + rw * 0.28, iy + rh); g.lineTo(ix - rw * 0.18, iy + rh * 1.15); g.closePath(); g.fill();
    // Verdant illuminated grass cap
    g.fillStyle = '#48a898';
    g.beginPath(); g.ellipse(ix, iy, rw, 14, 0, 0, Math.PI * 2); g.fill();
    // Glowing sanctuary crystal spire
    g.fillStyle = '#fff0be';
    g.beginPath(); g.moveTo(ix, iy - 54); g.lineTo(ix + 14, iy - 12); g.lineTo(ix - 14, iy - 12); g.closePath(); g.fill();
  }
  paintCumulus(g, 118, 344, 1.1, 'rgba(218, 236, 255, 0.44)', 'rgba(54, 82, 134, 0.32)');
  paintCumulus(g, 390, 350, 1.0, 'rgba(218, 236, 255, 0.40)', 'rgba(54, 82, 134, 0.28)');
}

function paintCoastalTram(g) {
  // 6 ('art3'): Pastel Summer Coastal Tram & Towering Cumulus Sea Horizon
  const sky = g.createLinearGradient(0, 0, 0, 230);
  sky.addColorStop(0, '#1470d8');
  sky.addColorStop(0.55, '#5cc0f8');
  sky.addColorStop(1, '#d8f4ff');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 384);

  // Colossal Shinkai sunlit summer thunderhead cloud bank
  paintCumulus(g, 330, 148, 1.45, '#fffdf6', '#c6ddf2');
  paintCumulus(g, 378, 86, 1.05, '#ffffff', '#d6e6f5');
  paintCumulus(g, 118, 128, 0.85, '#fffdf6', '#bdd8f0');

  // Sparkling summer turquoise ocean
  const sea = g.createLinearGradient(0, 224, 0, 310);
  sea.addColorStop(0, '#1a92c4');
  sea.addColorStop(0.5, '#3cc0d8');
  sea.addColorStop(1, '#7de0e6');
  g.fillStyle = sea;
  g.fillRect(0, 224, 512, 92);
  for (let s = 0; s < 32; s++) {
    g.fillStyle = 'rgba(255, 255, 255, 0.78)';
    g.fillRect(28 + (s * 43) % 456, 232 + (s * 17) % 64, 9 + (s % 4) * 4, 2);
  }

  // Coastal seawall promenade + retro emerald-and-cream seaside tram
  g.fillStyle = '#e8dfd2';
  g.fillRect(0, 306, 512, 78);
  g.fillStyle = '#c4baa8';
  g.fillRect(0, 306, 512, 9);
  // Retro seaside train car
  g.fillStyle = '#2d7a64';
  g.fillRect(108, 252, 238, 56);
  g.fillStyle = '#f7ebd4';
  g.fillRect(108, 258, 238, 24);
  g.fillStyle = '#ffd26a';
  g.fillRect(108, 282, 238, 5);
  for (let w = 0; w < 6; w++) {
    g.fillStyle = '#2c5472';
    g.fillRect(122 + w * 36, 262, 26, 16);
    g.fillStyle = 'rgba(255, 252, 236, 0.45)';
    g.fillRect(124 + w * 36, 264, 8, 12);
  }
  // Overhead coastal catenary poles & wires
  g.strokeStyle = '#36465c';
  g.lineWidth = 3;
  for (const px of [68, 434]) {
    g.beginPath(); g.moveTo(px, 212); g.lineTo(px, 314); g.stroke();
    g.beginPath(); g.moveTo(px - 18, 224); g.lineTo(px + 18, 224); g.stroke();
  }
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(0, 224); g.lineTo(512, 224); g.stroke();
}

function paintWayfindingPlaque(g, idx) {
  // Luxury Art-Deco gold-bordered wayfinding plaques (3:1 aspect ratio, indices 7..14)
  const grad = g.createLinearGradient(0, 0, 512, 384);
  grad.addColorStop(0, '#0d1526');
  grad.addColorStop(0.5, '#182842');
  grad.addColorStop(1, '#0e1729');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 384);

  // Subtle geometric diamond lattice watermark
  g.strokeStyle = 'rgba(228, 192, 126, 0.08)';
  g.lineWidth = 2;
  for (let x = -64; x <= 576; x += 64) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 192, 384); g.stroke();
    g.beginPath(); g.moveTo(x + 192, 0); g.lineTo(x, 384); g.stroke();
  }

  // Sculpted double brushed-gold frame + corner flourishes
  g.strokeStyle = '#f2cf84';
  g.lineWidth = 8;
  g.strokeRect(10, 14, 492, 356);
  g.strokeStyle = '#a4793c';
  g.lineWidth = 2.5;
  g.strokeRect(22, 28, 468, 328);

  g.fillStyle = '#f2cf84';
  for (const [cx, cy] of [[24, 30], [488, 30], [24, 354], [488, 354]]) {
    g.beginPath();
    g.moveTo(cx, cy - 9); g.lineTo(cx + 9, cy); g.lineTo(cx, cy + 9); g.lineTo(cx - 9, cy);
    g.closePath(); g.fill();
  }

  const names = [
    'CẦU THANG', 'THANG MÁY', 'THANG MÁY',
    'KHÔNG GIAN TẦNG 2', 'PHÒNG ĐỌC', 'SẢNH NGHỈ', 'PHÒNG TRƯNG BÀY', 'SẢNH TRÊN CAO',
  ];
  const subs = [
    '01   ↕   02', 'SẢNH THANG MÁY', 'SẢNH THANG MÁY',
    'T Ầ N G    0 2', 'T Ầ N G    0 2', 'T Ầ N G    0 2', 'T Ầ N G    0 2', 'Đ À I   Q U A N   S Á T',
  ];

  // Center brushed-gold divider with diamond motif
  g.strokeStyle = 'rgba(242, 207, 132, 0.72)';
  g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(64, 212); g.lineTo(234, 212); g.moveTo(278, 212); g.lineTo(448, 212); g.stroke();
  g.fillStyle = '#8ef5de';
  g.beginPath(); g.moveTo(256, 202); g.lineTo(266, 212); g.lineTo(256, 222); g.lineTo(246, 212); g.closePath(); g.fill();

  g.save();
  g.scale(1, 1.64);
  g.textAlign = 'center';
  // Crisp dark drop shadow + luminous ivory-gold typography
  g.font = '900 54px "Segoe UI", sans-serif';
  g.fillStyle = 'rgba(4, 8, 18, 0.72)';
  g.fillText(names[idx] || 'THANG MÁY', 258, 102, 444);
  g.fillStyle = '#fff4d4';
  g.fillText(names[idx] || 'THANG MÁY', 256, 99, 444);

  g.font = 'bold 38px "Segoe UI", sans-serif';
  g.fillStyle = 'rgba(4, 8, 18, 0.65)';
  g.fillText(subs[idx] || 'T Ầ N G    0 2', 258, 183, 440);
  g.fillStyle = '#8af4dd';
  g.fillText(subs[idx] || 'T Ầ N G    0 2', 256, 180, 440);
  g.restore();
}

const ART_PAINTERS = [
  paintSakuraBridge,
  paintBotanicalSunroom,
  paintHarborSkyline,
  paintAlpinePanorama,
  paintCrimsonTorii,
  paintSkyIslandsAurora,
  paintCoastalTram,
];

function paint(g, i) {
  if (i >= 7) {
    paintWayfindingPlaque(g, i - 7);
    return;
  }
  const fn = ART_PAINTERS[i] || paintSakuraBridge;
  fn(g);
  paintLuxuryFrame(g);
}

export function createPrints(T) {
  let map = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 1536;
    const g = c.getContext('2d');
    if (g) {
      prints.forEach((id, i) => {
        g.save(); g.translate(i % 4 * 512, Math.floor(i / 4) * 384);
        g.beginPath(); g.rect(0, 0, 512, 384); g.clip(); paint(g, i); g.restore();
      });
      fittings.forEach((id, i) => {
        g.save(); g.translate(1536 + i % 4 * 128,1152 + Math.floor(i/4)*96);
        g.beginPath(); g.rect(0,0,128,96); g.clip(); paintFitting(g,id); g.restore();
      });
    }
    map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const material = new T.MeshBasicMaterial({ map, toneMapped: false });
  // Instance red encodes the atlas tile. Reset tint after reading it in the vertex stage.
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      #ifdef USE_MAP
        float tile = floor(instanceColor.r + 0.5);
        if (tile < 15.) {
          vMapUv = (vec2(mod(tile, 4.), 3. - floor(tile / 4.)) + mix(vec2(.006),vec2(.994),uv)) * .25;
        } else {
          float part = tile - 15.;
          vMapUv = (vec2(12. + mod(part,4.),3. - floor(part/4.)) + mix(vec2(.025),vec2(.975),uv)) / 16.;
        }
      #endif`).replace('#include <color_vertex>', 'vColor = vec3(1.0);');
  };
  const ids = [...prints, ...fittings];
  return { material, tile: id => Math.max(0, ids.indexOf(id)) };
}

// Project grain and mineral veining in metres, not stretched box UVs. Use one
// repeatable noise texture for all finishes, at independent frequencies (NaN-safe).
export function createFinishes(T) {
  const data = new Uint8Array(256 * 256);
  let seed = 71257;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const noise = new T.DataTexture(data, 256, 256, T.RedFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.minFilter = T.LinearMipMapLinearFilter;
  noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const effects = {
    brick: `vec2 size = vec2(.33,.135);
            vec2 cell = p / size;
            cell.x += .5 * mod(floor(cell.y),2.);
            vec2 brickEdge = (.5 - abs(fract(cell) - .5)) * size;
            float aa = max(.001,.45 * length(fwidth(p)));
            float course = grain((floor(cell)+.5)/256.);
            float grit = grain(p * .68);
            float joint = min(brickEdge.x,brickEdge.y) + (grit-.5)*.005;
            float mortar = (1.-smoothstep(.006-aa,.006+aa,joint))*min(1.,.009/aa);
            float bevel = (1.-smoothstep(.006,.015,joint)) * sign(fract(cell.y)-.5);
            vec3 clay = diffuseColor.rgb * (.59 + .58*course + .31*grit + .18*bevel);
            diffuseColor.rgb = mix(clay,vec3(.34,.30,.25)*(.62+.38*grit),mortar);`,
    wood: `float wave = grain(p * vec2(0.014, 0.085));
           float line = sin(p.y * 172.0 + wave * 5.6 + 1.8 * sin(p.x * 2.1));
           float detail = 1.0 - smoothstep(0.006, 0.026, fwidth(p.y));
           float plank = smoothstep(0.014, 0.042, abs(fract(p.x * 2.2) - 0.5));
           diffuseColor.rgb *= vec3(1.03, 1.00, 0.96) * (0.78 + 0.20 * wave + 0.095 * line * detail + 0.16 * grain(p * vec2(0.04, 0.88))) * mix(0.91, 1.0, plank);`,
    stone: `float veinA = grain(p * 0.006) + 0.26 * grain(p * 0.024) + 0.07 * grain(p * 0.11);
            float veinB = grain(p * vec2(0.015, 0.008) + vec2(0.31, 0.17));
            float satin = 0.93 + 0.14 * grain(p * 0.28) + 0.04 * grain(p * 1.15);
            float marble = 0.17 * exp(-abs(veinA - 0.67) * 44.0) + 0.07 * exp(-abs(veinB - 0.52) * 32.0);
            vec2 grout = abs(fract(p / 1.2 + .5) - .5);
            float joint = min(grout.x, grout.y);
            float aa = max(.001, length(fwidth(p)) * .42);
            float gap = (1. - smoothstep(.004 - aa, .004 + aa, joint)) * min(1., .006 / aa);
            float tile = grain((floor(p / 1.2) + .5) / 256.);
            float tiled = step(10.9, vRoom.y) * step(.98, vAxis.y) * (1. - step(.012, mod(vRoom.y - 11. + .002, 4.)));
            diffuseColor.rgb *= (satin - marble) * mix(1., .81 + .10 * tile - .31 * gap, tiled);`,
    fabric: `float weave = sin(470.0 * p.x) * sin(450.0 * p.y);
             diffuseColor.rgb *= 0.83 + 0.30 * grain(p * 0.86) + 0.085 * weave * (1.0 - smoothstep(0.001, 0.007, length(fwidth(p))));`,
    matte: 'diffuseColor.rgb *= 0.96 + 0.08 * grain(p * 0.35);',
    metal: `float brush = 0.90 + 0.13 * grain(p * vec2(0.025, 1.65)) + 0.055 * grain(p * vec2(0.16, 4.8));
            diffuseColor.rgb *= vec3(1.04, 1.02, 0.98) * brush;`,
  };
  function surface(kind) {
    const m = kind === 'metal'
      ? new T.MeshPhongMaterial({ specular: 0xfff0cc, shininess: 64 })
      : new T.MeshLambertMaterial();
    m.customProgramCacheKey = () => 'metroFinish_v4_' + kind;
    m.onBeforeCompile = shader => {
      shader.uniforms.uNoise = { value: noise };
      const varyings = 'varying vec3 vRoom;\nvarying vec3 vAxis;\n';
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        vRoom = (instanceMatrix * vec4(position, 1.0)).xyz;
        vec3 nrm = mat3(instanceMatrix) * normal;
        vAxis = abs(nrm / max(length(nrm), 0.0001));`);
      shader.fragmentShader = varyings + 'uniform sampler2D uNoise;\nfloat grain(vec2 p){return texture2D(uNoise,p).r;}\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = vAxis.y > 0.6 ? vRoom.xz : (vAxis.x > 0.6 ? vRoom.zy : vRoom.xy);
        ${effects[kind]}`).replace('#include <opaque_fragment>', `
        float localH = vRoom.y < 4.75 ? vRoom.y
          : (vRoom.y < 10.5 ? (vRoom.y - 4.8) : mod(max(0.0, vRoom.y - 11.0), 4.0));
        float height = max(0.0, localH);
        vec2 pools = vec2(vRoom.x, mod(vRoom.z + 4.0, 8.0) - 4.0);
        float edge = abs(vRoom.x) - 5.0;
        float warm = exp(-0.11 * dot(pools, pools)) + 0.56 * exp(-0.35 * edge * edge);
        float skyBoost = step(10.5, vRoom.y);
        vec3 ambTint = mix(vec3(0.35, 0.30, 0.27), vec3(0.41, 0.43, 0.49), skyBoost);
        ${kind === 'metal' ? 'ambTint += vec3(0.11, 0.09, 0.06);' : ''}
        outgoingLight += diffuseColor.rgb * (ambTint + vec3(0.56, 0.39, 0.18) * warm);
        ${kind === 'brick' ? 'outgoingLight *= .73 + .27 * smoothstep(.0,.42,4.34 - height);' : ''}
        outgoingLight *= mix(0.64, 1.0, max(vAxis.y, smoothstep(0.0, 0.55, height)));
        #include <opaque_fragment>`);
    };
    return m;
  }
  const materials = Object.fromEntries(Object.keys(effects).map(k => [k, surface(k)]));
  materials.glow = new T.MeshBasicMaterial();
  materials.glass = new T.MeshPhongMaterial({
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    specular: 0xdaf2ff,
    shininess: 88,
  });
  return { materials, noise };
}
