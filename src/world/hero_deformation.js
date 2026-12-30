// Measurements on the normalized A-poses, in metres. Three of the supplied
// models have no facial or finger joints. Build their shapes once, before
// creating the ink hulls, so the renderer can blend them before skinning.
const profiles = {
  'gojo-glb': {
    wrist: [0.517, 1.016, -0.031], slope: 0.886, knuckle: 0.076, length: 0.086,
    index: 0.011, middle: -0.012, thumb: 0.037, palm: 0.010, mouth: -0.034,
  },
  'sukuna-glb': {
    wrist: [0.617, 1.183, -0.044], slope: 0.583, knuckle: 0.046, length: 0.089,
    index: 0.013, middle: -0.010, thumb: 0.044, palm: 0.009, mouth: -0.012, eye: 0.044,
  },
  'sukuna-form2-glb': {
    wrist: [0.647, 1.034, 0.033], slope: 0.802, knuckle: 0.069, length: 0.101,
    index: 0.019, middle: -0.009, thumb: 0.053, palm: 0.011, mouth: -0.022, eye: 0.042,
  },
};

// Select at compile time. Garment details use bind-space coordinates so the
// embroidery follows the cloth through turns, crouches and airborne poses.
export function heroSurface(id, mat) {
  const name = mat.name;
  if (id === 'gojo-glb' && name === 'mat0.001') return 'uniform';
  if (id === 'gojo-glb' && name === 'mat0') return 'navy';
  if (id === 'gojo-glb' && name === 'mat0.003') return 'blindfold';
  if ((id === 'gojo-glb' && name === 'mat0.002') || mat.userData._gojoHairMat) return 'silver';
  if (mat.userData._gojoCompressionMat) return 'shinjuku';
  if (mat.userData._gojoSixEyesIris) return 'azure';
  if (mat.userData._gojoSkinMat) return 'face';
  if (id === 'sukuna-glb') return 'ink';
  if (id === 'sukuna-form2-glb') {
    if (name.endsWith('_Hair')) return 'rose';
    if (name.endsWith('_ClothesA')) return 'silk';
    if (name.endsWith('_ClothesB')) return 'scarf';
    if (name.endsWith('_ClothesC')) return 'obi';
    if (name.endsWith('_Face')) return 'face';
  }
  return '';
}

export const HERO_SURFACES = {
  uniform: `
    if (abs(vHeroRest.x) < 0.49) {
      vec3 p = vHeroRest;
      float light = smoothstep(-0.22, 0.56, hNds);
      outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.42) * vec3(0.57, 0.84, 1.65);
      outgoingLight += vec3(0.005, 0.015, 0.043) * (0.28 + light * 0.72);
      float cut = p.y + 0.048 * (1.0 - smoothstep(-0.13, 0.04, p.z));
      float trim = 1.0 - smoothstep(0.001, 0.005, abs(cut - 0.898));
      float collar = (1.0 - smoothstep(0.001, 0.004, abs(p.y - 1.524))) * (1.0 - smoothstep(0.11, 0.15, abs(p.x)));
      outgoingLight += vec3(0.065, 0.16, 0.32) * (trim + collar);
      if (p.z < -0.06 && p.y > 1.21 && p.y < 1.53) {
        // Interlaced silver-blue thread, two circular arcs and a fine halo.
        vec2 q = vec2(abs(p.x), p.y - 1.383);
        float loopLine = abs(length((q - vec2(0.037, 0.0)) * vec2(1.0, 1.38)) - 0.040);
        float halo = abs(length(q) - 0.088);
        float d = min(loopLine, halo + 0.0018);
        float aa = min(fwidth(d), 0.006);
        float thread = 1.0 - smoothstep(0.001, 0.004 + aa, d);
        outgoingLight += mix(vec3(0.12, 0.25, 0.44), vec3(0.24, 0.85, 1.0), uHeroCombatGlow) * thread;
      }
    }
  `,
  navy: `
    outgoingLight = outgoingLight * vec3(0.66, 0.88, 1.50) + vec3(0.002, 0.004, 0.011);
  `,
  blindfold: `
    if (vHeroRest.y > 1.645 && hAlbLuma < 0.10) {
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(0.46,0.88,1.84), 0.55);
      outgoingLight += vec3(0.018,0.07,0.21) * (hFres2 + 0.27 * uHeroCombatGlow);
    }
  `,
  silver: `
    float light = smoothstep(-0.18, 0.36, hNds);
    vec3 silver = mix(vec3(0.35,0.51,0.87), vec3(0.94,1.03,1.15), light);
    outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.28) * silver + 0.09 * hFres2 * hRimTint;
  `,
  shinjuku: `
    if (vHeroRest.y > 1.08 && hAlbLuma < 0.15) {
      // Suppress the imported metallic shoulder strip on the knit top.
      outgoingLight = mix(outgoingLight, diffuseColor.rgb, 0.56) * vec3(0.42, 0.57, 0.94);
      outgoingLight += vec3(0.035,0.11,0.19) * hFres2 * (0.36 + uHeroCombatGlow);
    } else if (vHeroRest.y < 1.12) {
      outgoingLight *= mix(vec3(0.58,0.73,1.02), vec3(1.01,1.03,1.10), smoothstep(-0.28,0.44,hNds));
    }
  `,
  azure: `
    // Preserve a dark pupil under intense scene lighting.
    outgoingLight = diffuseColor.rgb * vec3(0.16,0.78,1.46) * (1.0 + 0.55 * uHeroCombatGlow);
  `,
  face: `
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.0,0.86,0.80), 0.30);
  `,
  ink: `
    if (vHeroRest.y > 1.73 && (vHeroRest.y > 1.775 || abs(vHeroRest.x) > 0.071)) {
      outgoingLight *= mix(vec3(0.76,0.24,0.39), vec3(1.12,0.77,0.82), smoothstep(1.744,1.90,vHeroRest.y));
    } else if (vHeroRest.y > 1.07) {
      float mark = 1.0 - smoothstep(0.032, 0.14, hAlbLuma);
      outgoingLight *= vec3(0.98,0.83,0.76);
      outgoingLight += vec3(0.32,0.003,0.017) * mark * uHeroCombatGlow * (0.18 + hFres2);
    } else if (vHeroRest.y > 0.22) {
      outgoingLight += vec3(0.014,0.009,0.018) * (0.32 + smoothstep(-0.12,0.68,hNds));
      float edge = 1.0 - smoothstep(0.002,0.007,abs(vHeroRest.y - 1.022));
      outgoingLight += vec3(0.24,0.007,0.022) * edge * hDarkMask;
    }
  `,
  rose: `
    outgoingLight *= mix(vec3(0.48,0.105,0.22),vec3(1.04,0.64,0.72),smoothstep(1.734,1.924,vHeroRest.y));
  `,
  scarf: `
    outgoingLight = mix(diffuseColor.rgb, outgoingLight, 0.53) * vec3(1.25,0.28,0.47);
    outgoingLight += vec3(0.045,0.002,0.006) * smoothstep(-0.32,0.27,hNds);
  `,
  obi: `
    outgoingLight *= vec3(1.18,0.80,0.77);
  `,
  silk: `
    // Wine-dyed lower hem with a repeating gold diamond border.
    vec3 p = vHeroRest;
    float facing = smoothstep(-0.38,0.20,hNds);
    outgoingLight *= mix(vec3(0.74,0.63,0.72), vec3(1.04,0.95,0.86), facing);
    float hem = p.y + 0.009 * cos(p.x * 26.0);
    float dye = 1.0 - smoothstep(0.234,0.50,hem);
    vec3 wine = mix(vec3(0.088,0.006,0.028),vec3(0.34,0.030,0.060),facing);
    outgoingLight *= mix(vec3(1.0),wine,dye);
    float arc = atan(p.z - 0.025, p.x);
    float cell = abs(fract(arc * 3.81972) - 0.5) * 0.064;
    float band = abs(hem - 0.224);
    float diamond = abs(cell + band - 0.025);
    float line = min(abs(band - 0.036), diamond);
    float trim = 1.0 - smoothstep(0.001,0.003 + min(fwidth(line),0.006),line);
    outgoingLight = mix(outgoingLight,vec3(0.92,0.44,0.15),trim * (0.60 + 0.35 * uHeroCombatGlow));
  `,
};

function smooth(a, b, x) {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function bell(x, radius) {
  return 1 - smooth(0, radius, Math.abs(x));
}

// Material boundaries are duplicated in the GLBs. Align each matched pair
// before computing skin weights, keeping the separate UVs and shading.
export function alignHeroPanels(parts, id) {
  const robe = id === 'sukuna-form2-glb';
  if (!robe && id !== 'gojo-glb') return;
  const positions = name => parts.find(p => p.matName.endsWith(name))?.geo.attributes.position;
  const source = positions(robe ? '_clothesa' : 'mat0.003');
  const trim = positions(robe ? '_clothesc' : 'mat0.001');
  if (!source || !trim) return;
  const tolerance = robe ? 0.00032 : 0.0012;
  const rows = new Map();
  for (let i = 0; i < source.count; i++) {
    const y = source.getY(i);
    if (!robe && (y < 1.56 || y > 1.615)) continue;
    const row = Math.floor(y / tolerance);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(i);
  }
  for (let i = 0; i < trim.count; i++) {
    const x = trim.getX(i), y = trim.getY(i), z = trim.getZ(i);
    const row = Math.floor(y / tolerance);
    let nearest = -1, best = tolerance * tolerance;
    for (let r = row - 1; r <= row + 1; r++) {
      const candidates = rows.get(r);
      if (!candidates) continue;
      for (const j of candidates) {
        const dx = x - source.getX(j), dy = y - source.getY(j), dz = z - source.getZ(j);
        const d = dx * dx + dy * dy + dz * dz;
        if (d < best) { best = d; nearest = j; }
      }
    }
    if (nearest >= 0) trim.copyAt(i, source, nearest);
  }
  trim.needsUpdate = true;
}

// The imported shoes and shins end in open rings inside the trousers.
// Triangulate only those end faces. Reusing their vertices preserves the
// existing deformation, even at the most extreme ankle angles.
function sealFootwear(THREE, mesh, id) {
  const geo = mesh.geometry;
  const name = mesh.material.name;
  const sizes = id === 'gojo-glb' && name === 'mat0' ? [8, 27]
    : id === 'gojo-shinjuku-glb' && mesh.name === 'Object_14' ? [4, 12]
    : id === 'sukuna-glb' ? [8, 17]
    : id === 'sukuna-form2-glb' && name.endsWith('_ShoesA') ? [4, 6] : null;
  if (!sizes || !geo.index) return;
  const pos = geo.attributes.position;
  const indices = geo.index.array;
  const welded = new Int32Array(pos.count).fill(-1);
  const points = new Map();
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0.36) continue;
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => Math.round(v * 100000)).join(',');
    if (!points.has(key)) points.set(key, i);
    welded[i] = points.get(key);
  }
  const edges = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = welded[indices[i + j]], b = welded[indices[i + (j + 1) % 3]];
      if (a < 0 || b < 0 || a === b) continue;
      const key = Math.min(a,b) * pos.count + Math.max(a,b);
      edges.set(key, edges.has(key) ? null : [a,b]);
    }
  }
  const boundary = new Map();
  for (const edge of edges.values()) {
    if (!edge) continue;
    const [a,b] = edge;
    boundary.set(a, boundary.has(a) ? -1 : b);
  }
  const patch = [];
  const seen = new Set();
  for (const start of boundary.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let at = start;
    while (boundary.has(at) && !seen.has(at)) {
      seen.add(at);
      loop.push(at);
      at = boundary.get(at);
    }
    if (at !== start || !sizes.includes(loop.length)) continue;
    if (loop.length === 4) {
      // A narrow split on each shoe runs almost vertically in the side wall.
      const [a,b,c,d] = loop;
      patch.push(a,d,c, a,c,b);
      continue;
    }
    const ring = loop.map(i => new THREE.Vector2(pos.getX(i), pos.getZ(i)));
    const area = THREE.ShapeUtils.area(ring);
    if (Math.abs(area) < 0.000055) continue;
    const faces = THREE.ShapeUtils.triangulateShape(ring, []);
    if (faces.length !== loop.length - 2) continue;
    for (const [a,b,c] of faces) {
      patch.push(loop[a], loop[area > 0 ? c : b], loop[area > 0 ? b : c]);
    }
  }
  if (patch.length) geo.setIndex([...indices, ...patch]);
}

// The loose sleeves overlap the waist in the bind pose. Follow connected
// fabric below the armpits so the overlapping panels keep separate weights.
export function kimonoSleeveMask(geo, height) {
  const pos = geo.attributes.position;
  const indices = geo.index?.array;
  const parent = new Int32Array(pos.count).fill(-1);
  const seams = new Map();
  function root(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < height * 0.49 || y > height * 0.72) continue;
    const key = [x, y, z].map(v => Math.round(v * 10000)).join(',');
    parent[i] = seams.get(key) ?? i;
    seams.set(key, i);
  }
  for (let i = 0; i < (indices?.length ?? pos.count); i += 3) {
    for (let j = 0; j < 3; j++) {
      const k = i + (j + 1) % 3;
      const a = indices ? indices[i + j] : i + j;
      const b = indices ? indices[k] : k;
      if (parent[a] >= 0 && parent[b] >= 0) parent[root(a)] = root(b);
    }
  }
  const sleeves = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    if (parent[i] >= 0 && Math.abs(pos.getX(i)) > 0.15 * height) sleeves[root(i)] = 1;
  }
  for (let i = 0; i < pos.count; i++) {
    if (parent[i] >= 0) sleeves[i] = sleeves[root(i)];
  }
  return sleeves;
}

// Sculpt in bind space so the edited silhouettes also cast accurate shadows.
function tailor(mesh, id) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const mat = mesh.material.name;
  const gojo = id === 'gojo-glb';
  const shinjuku = id === 'gojo-shinjuku-glb';
  const robe = id === 'sukuna-form2-glb';
  const fringe = shinjuku && mesh.name === 'Object_7';
  const shirt = shinjuku && mesh.material.userData._gojoCompressionMat;
  const jacket = gojo && mat === 'mat0.001';
  const silk = robe && /_Clothes[AC]$/.test(mat);
  const hair = (gojo && mat === 'mat0.002') || (robe && mat.endsWith('_Hair'));
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(x);
    if (fringe) {
      // Sweep bangs away from the two irises while retaining the centre lock.
      const bangs = smooth(0.018, 0.066, z) * (1 - smooth(1.71, 1.815, y));
      y += bangs * (0.009 + 0.026 * bell(ax - 0.034, 0.034));
      x += bangs * (0.008 * Math.sign(x) + 0.005);
      z -= 0.028 * smooth(1.77, 1.89, y);
    } else if (shirt) {
      // Fade the chest sculpt to zero at the shared 24-point neckline.
      const chest = bell(y - 1.39, 0.20) * (1 - smooth(0.13, 0.255, ax)) * (1 - smooth(1.47, 1.527, y));
      const waist = bell(y - 1.12, 0.17) * (1 - smooth(0.13, 0.22, ax));
      x *= 1 + 0.046 * chest - 0.055 * waist;
      z *= 1 + 0.09 * chest - 0.04 * waist;
      x -= Math.sign(x) * 0.018 * bell(y - 0.39, 0.32) * smooth(0.15, 0.32, ax);
    } else if (jacket) {
      const panel = 1 - smooth(0.155, 0.255, ax);
      const chest = bell(y - 1.36, 0.18);
      const waist = bell(y - 1.105, 0.19);
      const hem = 1 - smooth(0.895, 1.04, y);
      x *= 1 + panel * (0.07 * chest - 0.085 * waist + 0.06 * hem);
      z *= 1 + panel * (0.11 * chest - 0.065 * waist + 0.05 * hem);
      y -= panel * hem * (0.022 + 0.048 * smooth(0.04, -0.13, z));
    } else if (silk) {
      const flare = 1 - smooth(0.15, 0.82, y);
      x *= 1 + 0.14 * flare - 0.055 * bell(y - 1.08, 0.17) * (1 - smooth(0.17, 0.25, ax));
      z += flare * (0.009 * Math.cos(x * 87) + 0.023 * Math.tanh((z - 0.025) * 28));
    } else if (hair || id === 'sukuna-glb') {
      const crown = smooth(gojo ? 1.70 : 1.785, gojo ? 1.84 : 1.88, y);
      x *= 1 + (gojo ? -0.085 : 0.10) * crown;
      z -= (gojo ? 0.042 : 0.054) * crown;
      y += crown * (gojo ? 0.013 : 0.009);
      if (!hair) {
        const torso = 1 - smooth(0.16, 0.24, ax);
        const chest = bell(y - 1.405, 0.19);
        x *= 1 + torso * (0.065 * chest - 0.035 * bell(y - 1.14, 0.14));
        z *= 1 + torso * 0.12 * chest;
        x += Math.sign(x) * 0.012 * smooth(0.12, 0.175, ax) * bell(y - 0.60, 0.40);
      }
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

// Absolute morphs let multiple disjoint masks share the same geometry. Only
// allocate targets for the parts that actually contain affected vertices.
function shapesFor(mesh, channels) {
  const geo = mesh.geometry;
  const positions = [], normals = [];
  return {
    target(key) {
      let index = positions.findIndex(p => p.name === key);
      if (index < 0) {
        index = positions.length;
        const p = geo.attributes.position.clone();
        p.name = key;
        positions.push(p);
        normals.push(geo.attributes.normal.clone());
      }
      return index;
    },
    positions, normals,
    bind() {
      if (!positions.length) return;
      geo.morphAttributes.position = positions;
      geo.morphAttributes.normal = normals;
      geo.morphTargetsRelative = false;
      mesh.updateMorphTargets();
      positions.forEach((p, i) => channels.push({ weights: mesh.morphTargetInfluences, i, key: p.name }));
    },
  };
}

function buildHand(geo, shapes, fit) {
  const { position: pos, normal } = geo.attributes;
  const c = Math.cos(fit.slope), s = Math.sin(fit.slope);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const side = Math.sign(x);
    const dx = Math.abs(x) - fit.wrist[0], dy = y - fit.wrist[1], dz = z - fit.wrist[2];
    const u = dx * c - dy * s, n = dy * c + dx * s;
    if (u < -0.03 || Math.abs(n) > 0.115) continue;
    const thumb = dz > fit.thumb || (dz > fit.thumb - 0.020 && n < -0.019);
    const group = thumb || dz < fit.middle ? 'grip' : (dz > fit.index ? 'index' : 'middle');
    const k = shapes.target(group + (side > 0 ? 'L' : 'R'));
    let du, dn, depth = dz, angle;
    if (thumb) {
      const tuck = smooth(fit.thumb - 0.024, fit.thumb + 0.028, dz) *
        smooth(-0.036, fit.knuckle - 0.008, u);
      du = (fit.knuckle - u + 0.010) * tuck * 0.80;
      dn = (-0.056 - n) * tuck * 0.82;
      depth -= (dz - 0.005) * tuck * 0.85;
      angle = tuck * 0.64;
    } else {
      // Rotate the three phalanges around separate hinges. Shorten the
      // little finger's arc and preserve thickness around each joint.
      const little = smooth(-0.023, -0.049, dz);
      const len = fit.length * (1 - 0.22 * little);
      const t = Math.max(0, (u - fit.knuckle + little * 0.007) / len);
      if (t === 0) continue;
      // Fold the outer knuckles in and cross the two extended fingers in the seal.
      depth *= 1 - (fit === profiles['sukuna-glb'] ? 0.23 : 0.10) * smooth(0, 0.54, t);
      if (fit === profiles['gojo-glb'] && side < 0 && group !== 'grip') {
        const cross = shapes.target('cross');
        const shift = (group === 'index' ? 1 : -1) * smooth(0, 0.95, t);
        shapes.positions[cross].setXYZ(i, x - s * shift * 0.012, y + c * shift * 0.012, z - shift * 0.019);
      }
      const a = Math.min(t, 0.44);
      const b = Math.min(Math.max(t - 0.44, 0), 0.32);
      const d = Math.max(t - 0.76, 0);
      angle = 1.27 * smooth(0, 0.16, t) + 1.43 * smooth(0.36, 0.52, t) + 1.01 * smooth(0.67, 0.85, t);
      const thick = n - fit.palm + little * 0.009;
      du = len * (0.296 * a - 0.904 * b - 0.843 * d - t) + thick * Math.sin(angle);
      dn = len * (-0.955 * a - 0.427 * b + 0.538 * d) + thick * (Math.cos(angle) - 1);
    }
    shapes.positions[k].setXYZ(i, x + side * (c * du + s * dn), y + c * dn - s * du, depth + fit.wrist[2]);
    const nx = side * normal.getX(i), ny = normal.getY(i);
    shapes.normals[k].setXYZ(i, side * (nx * Math.cos(angle) + ny * Math.sin(angle)),
      ny * Math.cos(angle) - nx * Math.sin(angle), normal.getZ(i));
  }
}

function buildExpression(geo, shapes, fit, head) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(x), h = y - head.y;
    if (ax > 0.078 || z - head.z < 0.03) continue;
    const lip = bell(h - fit.mouth, 0.027) * bell(ax - 0.023, 0.030);
    if (lip) {
      const k = shapes.target('smile');
      shapes.positions[k].setXYZ(i, x * (1 + lip * 0.14),
        y + lip * (x < 0 ? 0.008 : 0.0045), z + lip * 0.001);
    }
    if (fit.eye) {
      const lid = h - fit.eye - (ax - 0.03) * 0.12;
      const orbit = smooth(0.006, 0.02, ax) * (1 - smooth(0.049, 0.068, ax));
      const narrow = orbit * (1 - smooth(0.012, 0.029, Math.abs(lid)));
      if (narrow) {
        const k = shapes.target('squint');
        shapes.positions[k].setXYZ(i, x, y - lid * 0.94 * narrow, z);
      }
      const brow = bell(h - fit.eye - 0.019, 0.018) * bell(ax - 0.019, 0.031);
      if (brow) {
        const k = shapes.target('scowl');
        shapes.positions[k].setXYZ(i, x, y - 0.005 * brow, z + 0.001 * brow);
      }
    }
  }
}

function buildCloth(geo, shapes, robe) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const panel = 1 - smooth(0.22, 0.29, Math.abs(x));
    const hem = panel * (robe ? 1 - smooth(0.12, 0.76, y) : 1 - smooth(0.82, 1.07, y));
    if (!hem) continue;
    const back = smooth(0.09, -0.13, z);
    const sail = hem * (robe ? 0.13 : 0.069) * back;
    const k = shapes.target('wind');
    shapes.positions[k].setXYZ(i, x * (1 + 0.08 * hem), y + sail * 0.47, z - sail);
    const j = shapes.target('wave');
    shapes.positions[j].setXYZ(i, x + 0.16 * sail, y + 0.12 * sail * Math.sin(x * 38), z + sail * x * 2.4);
  }
}

// As the legs pass each other, transfer the front of the robe to the
// leading thigh and the back to the trailing leg. A fixed left/right split
// pulls the centre of the skirt flat across both knees on long strides.
function prepareRobeDrape(THREE, rig) {
  const panels = [];
  const { upperLegL, lowerLegL, upperLegR, lowerLegR, hips: pelvis } = rig.boneMap;
  const bones = rig.skeleton.bones;
  const thighL = bones.indexOf(upperLegL), kneeL = bones.indexOf(lowerLegL);
  const thighR = bones.indexOf(upperLegR), kneeR = bones.indexOf(lowerLegR);
  const hip = bones.indexOf(pelvis);
  for (const mesh of rig.skinnedMeshes) {
    if (!/_Clothes[AC]$/.test(mesh.material.name)) continue;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    const vertices = [];
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (y >= 0.854) continue;
      const x = position.getX(i), z = position.getZ(i) - 0.052;
      let shin = 0, left = 0, hips = 0;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const joint = skinIndex.array[k], w = skinWeight.array[k];
        if (joint === kneeL || joint === kneeR) shin += w;
        if (joint === thighL || joint === kneeL) left += w;
        if (joint === hip) hips += w;
      }
      // The calf blend ends below the pelvis blend, so they can share a slot.
      skinIndex.setXYZW(i, thighL, hips > 0 ? hip : kneeL, thighR, kneeR);
      left = Math.min(left, 1 - hips);
      shin = Math.min(shin, 1);
      vertices.push({ i, left, hips, shin, x, z, blend: 1 - smooth(0.39, 0.854, y) });
    }
    skinIndex.needsUpdate = true;
    skinWeight.setUsage(THREE.DynamicDrawUsage);
    panels.push({ skinWeight, vertices });
  }
  function updateDrape(pose) {
    const stride = pose.rLegX - pose.lLegX;
    const knee = pose.rKnee - pose.lKnee;
    const thighTurn = Math.tanh(stride * 1.5);
    const shinTurn = Math.tanh((stride + knee * 0.38) * 1.5);
    for (const { skinWeight, vertices } of panels) {
      for (const v of vertices) {
        const advance = thighTurn + (shinTurn - thighTurn) * v.shin;
        const turn = smooth(-0.178, 0.178, v.x + v.z * advance * 0.95);
        const left = Math.min(1 - v.hips, v.left + (turn * (1 - v.hips) - v.left) * v.blend * Math.abs(advance) * 0.72);
        const right = 1 - v.hips - left;
        skinWeight.setXYZW(v.i, left * (1 - v.shin), left * v.shin + v.hips, right * (1 - v.shin), right * v.shin);
      }
      skinWeight.needsUpdate = true;
    }
  }
  updateDrape(rig.poseState);
  return updateDrape;
}

export function prepareHeroDeformation(THREE, rig) {
  const id = rig.modelId;
  const fit = profiles[id];
  if (!fit && !rig.isRigify) return;
  const channels = [];
  const head = fit && new THREE.Vector3().setFromMatrixPosition(rig.skeleton.boneInverses[4].clone().invert());
  const robe = id === 'sukuna-form2-glb';
  const gojo = id === 'gojo-glb';
  for (const mesh of rig.skinnedMeshes) {
    if (!mesh.visible || !mesh.geometry.attributes.normal) continue;
    tailor(mesh, id);
    sealFootwear(THREE, mesh, id);
    if (!fit) continue;
    const shapes = shapesFor(mesh, channels);
    const mat = mesh.material.name;
    const hands = gojo ? mat === 'mat0.001' : (!robe || mat.endsWith('_Skin'));
    const face = gojo ? mat === 'mat0.003' : (!robe || /_(Face|Eyes|Iris|Toonline)$/.test(mat));
    if (hands) buildHand(mesh.geometry, shapes, fit);
    if (face) buildExpression(mesh.geometry, shapes, fit, head);
    if ((gojo && hands) || (robe && /_Clothes[AC]$/.test(mat))) buildCloth(mesh.geometry, shapes, robe);
    shapes.bind();
  }
  if (!fit) return;
  const drape = robe ? prepareRobeDrape(THREE, rig) : null;
  const weights = { wind: 0, wave: 0, smile: 0, scowl: 0, squint: 0 };
  const face = rig.faceState = { state: 'smirk', blinkWeight: 0, browFurrow: 0 };
  const right = rig.rightHandTip.position.clone(), left = rig.leftHandTip.position.clone();
  function hand(side, sign, base, tip, initial, blend) {
    const fist = sign === 'fist', point = sign === 'point', seal = sign === 'void';
    const grip = fist || point || seal ? 1 : base;
    const index = point || seal ? 0 : grip;
    const middle = seal ? 0 : grip;
    weights['grip' + side] = (weights['grip' + side] ?? 0) * (1 - blend) + grip * blend;
    weights['index' + side] = (weights['index' + side] ?? 0) * (1 - blend) + index * blend;
    weights['middle' + side] = (weights['middle' + side] ?? 0) * (1 - blend) + middle * blend;
    // Move the energy anchor from fingertip to knuckles as the hand closes.
    const reach = fit.knuckle + fit.length * (0.96 - 0.78 * weights['index' + side]);
    tip.position.copy(initial).multiplyScalar(reach / Math.hypot(initial.x, initial.y));
    tip.position.z = 0.025 - 0.022 * weights['index' + side];
  }
  rig.updateShapes = (dt, time, state) => {
    const pose = rig.poseState;
    if (drape) drape(pose);
    const running = rig.activePosture === 'run' || rig.activePosture === 'sprint';
    const sleep = rig.activePosture === 'sleep';
    const focus = running || state.inCombat || state.previewReady;
    const blink = (time + (robe ? 1.2 : 0.3)) % 4.31;
    const ease = 1 - Math.exp(-dt * 14);
    const fingers = 1 - Math.exp(-dt * (state.inCombat ? 55 : 21));
    hand('R', rig.handSignR, pose.rFist, rig.rightHandTip, right, fingers);
    hand('L', rig.handSignL, pose.lFist, rig.leftHandTip, left, fingers);
    weights.cross = rig.handSignR === 'void' ? 1 - weights.middleR : 0;
    face.state = sleep ? 'sleep' : (state.isDomain ? 'grin' : (focus ? 'focus' : 'smirk'));
    face.blinkWeight = sleep ? 1 : (focus || gojo ? 0 : bell(blink - 0.095, 0.09));
    weights.scowl += ((focus ? 1 : 0.18) - weights.scowl) * ease;
    face.browFurrow = weights.scowl;
    weights.squint = Math.max(face.blinkWeight, 0.12 + 0.26 * weights.scowl);
    weights.smile += ((state.isDomain ? 1 : focus || sleep ? 0 : 0.68) - weights.smile) * ease;
    weights.wind += ((running ? 1 : state.inCombat ? 0.76 : 0.08) - weights.wind) * (1 - Math.exp(-dt * 8));
    weights.wave = weights.wind * Math.sin(time * 6 + pose.hipRy * 3);
    for (const ch of channels) ch.weights[ch.i] = weights[ch.key];
  };
}
