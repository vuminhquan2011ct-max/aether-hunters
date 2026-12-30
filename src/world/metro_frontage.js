// Street level & 2F boutique anime facades, in metres.
// Front & back entrances strictly preserve the clear 4.0 x 3.35 m doorway opening
// (u in [-2, +2], y in [0, 3.35]) and the hollow sliding-door track at v = -0.26.
const FALLBACK_FRONTS = [
  // Cladding, frame, brushed metal, glass, canopy width/depth, relief profile.
  [0xc58c60, 0x493237, 0xf1b96e, 0xffe4c2, 8.8, 1.8, [2, 4, 6, 4, 2, 4, 6, 4, 2]],
  [0x54766c, 0x1a333c, 0xd7ae72, 0xc2ebde, 9.4, 1.5, [5, 6, 4, 3, 5, 6, 4, 6, 5]],
  [0xe7d6b8, 0x292a40, 0xd5a355, 0xc8e6f4, 11, 2.3, [4, 2, 3, 5, 7, 5, 3, 2, 4]],
  [0xe6e9f1, 0x293250, 0xa0afc9, 0xc5d9ff, 8.4, 1.4, [2, 4, 3, 6, 5, 7, 2, 3, 5]],
];

const STYLE_PRESETS = [
  // 0: warm brick/plaster retail (Bakery, Cafe, Florist, Bookstore)
  { span: 9.0, reach: 1.85, relief: [2, 4, 6, 4, 2, 4, 6, 4, 2], metalBase: 0xeec079, cladStyle: 'stone', frameStyle: 'matte', doubleNeon: false, lattice: false, planters: true, quoins: true },
  // 1: sleek blue-cyan tech & clinic curtain wall
  { span: 10.6, reach: 1.75, relief: [6, 5, 4, 3, 2, 3, 4, 5, 6], metalBase: 0xb8d4e8, cladStyle: 'metal', frameStyle: 'metal', doubleNeon: true, lattice: false, planters: false, quoins: false },
  // 2: classic stone/gold financial & hotel
  { span: 11.2, reach: 2.25, relief: [4, 2, 3, 5, 7, 5, 3, 2, 4], metalBase: 0xe3ba6e, cladStyle: 'stone', frameStyle: 'stone', doubleNeon: false, lattice: false, planters: true, quoins: true },
  // 3: timber/dark Japanese izakaya, ramen & dojo
  { span: 9.4, reach: 1.85, relief: [5, 6, 4, 3, 5, 6, 4, 6, 5], metalBase: 0xd4a45e, cladStyle: 'wood', frameStyle: 'wood', doubleNeon: false, lattice: true, planters: true, quoins: false },
  // 4: pastel boutique / jewelry / patisserie
  { span: 8.8, reach: 1.65, relief: [3, 5, 6, 7, 6, 5, 3, 5, 4], metalBase: 0xf2cfa8, cladStyle: 'stone', frameStyle: 'matte', doubleNeon: false, lattice: false, planters: true, quoins: true },
  // 5: neon entertainment / karaoke / cinema / arcade / vinyl
  { span: 10.4, reach: 2.15, relief: [2, 6, 4, 7, 5, 7, 4, 6, 2], metalBase: 0xc2d1e8, cladStyle: 'metal', frameStyle: 'metal', doubleNeon: true, lattice: false, planters: false, quoins: false },
];

const BLOSSOM_HEX = [0xff8ec4, 0xffd778, 0xfff3d4, 0xc99eff, 0xff7b8e];
const LEAF_HEX = [0x468f58, 0x2e7454, 0x62a35c];

// Fold each blade along its midrib and bend the outer leaves down over the
// rim. The same small mesh is instanced in planters and balcony pots.
export function foliageGeometry(T) {
  const vertices = [];
  for (let i=0; i<19; i++) {
    const angle = i*2.39996;
    const c = Math.cos(angle), s = Math.sin(angle);
    const spread = .17 + .3*i/18;
    const height = .57 - .4*i/18;
    const point = (r,y,w) => [r*c-w*s,y,r*s+w*c];
    const a = point(.025,-.39,0);
    const left = point(.64*spread,height-.18,-.081);
    const right = point(.64*spread,height-.18,.081);
    const fold = point(.74*spread,height-.12,0);
    const tip = point(spread,height-(i>12 ? .35 : 0),0);
    vertices.push(...a,...left,...fold, ...a,...fold,...right,
      ...left,...tip,...fold, ...fold,...tip,...right);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices,3));
  g.computeVertexNormals();
  return g;
}

// All detailed terrace pieces are batched with the nearest shop's finishes.
// Their coordinates are relative to that shop, with the floor offset removed.
export function furnishTerraces(t, floor, box, quality, shadows) {
  const { category, trimHex, accentHex } = t.brand;
  const wood = 0x825035, iron = 0x34404a;
  const shade = (x,y,z,sx,sz,yaw=0) => shadows.push({ x, y:y+.014, z, sx, sy:1, sz, yaw });
  for (const [i,b] of (t.balconies ?? []).entries()) {
    const seed = i + t.signSeed;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const put = (u,y,v,w,h,d,color,style) =>
      box(b.x+u*c+v*s,b.y-floor+y,b.z-u*s+v*c,w,h,d,color,style,b.yaw);
    const side = seed%2 ? 1 : -1;
    const v = b.depth*.61;
    const u = side*(b.width*.46-.62);
    const shadow = (x,w) => shade(b.x+x*c+v*s,b.y-floor,b.z-x*s+v*c,w,b.depth*.76,b.yaw);
    shadow(u,1.55);
    put(u,.26,v,1.05,.52,.48,seed%3 ? 0xa96947 : 0xcbc7b9,'stone');
    put(u,.51,v,1.12,.065,.54,trimHex,'metal');
    put(u,.546,v,1.01,.014,.44,0x35271f);
    for (let j=-1;j<=1;j++) {
      const h = .67 + (seed+j+1)%4 * .19;
      put(u+j*.33,.5+.39*h,v,.61,h,.68,LEAF_HEX[(seed+j+1)%3],'sprig');
    }
    if (b.width < 5 || (!quality && i%2)) continue;
    // Keep seating to one side of the centre fin on glass towers.
    const seat = -side*b.width*.26;
    shadow(seat,2.42);
    if (seed%3 === 0) {
      put(seat,.46,v,1.58,.104,.52,wood,'wood');
      put(seat,.75,v-.25,1.58,.5,.086,wood,'wood');
      for (const offset of [-.62,.62]) put(seat+offset,.21,v,.09,.42,.48,iron,'metal');
    } else {
      put(seat,.37,v,.084,.74,.084,iron,'round');
      put(seat,.04,v,.47,.08,.47,iron,'round');
      put(seat,.757,v,.7,.069,.7,wood,'round');
      for (const offset of [-.68,.68]) {
        put(seat+offset,.24,v,.094,.48,.094,iron,'round');
        put(seat+offset,.47,v,.48,.093,.48,wood,'round');
        put(seat+offset*1.31,.68,v,.07,.46,.42,accentHex,'wood');
      }
    }
  }
  if (t.floors>2 || ['ramen','izakaya','dojo'].includes(category)) return;
  const y = t.h-floor;
  const cafe = ['cafe','bakery','patisserie'].includes(category);
  const garden = cafe || category === 'florist';
  const w = t.pw*.92, d = t.pd*(garden ? .90 : .88);
  // Paving, coping and side returns complete the existing roof guard rails.
  box(0,y+.021,0,w,.042,d,0x858587,'stone');
  for (const side of [-1,1]) {
    box(side*w*.5,y+.49,0,.12,.98,d,0x777777,'stone');
    box(side*w*.5,y+1.06,0,.23,.16,d,garden ? wood : iron,'metal');
    for (const across of [-1,1]) {
      const x = side*t.pw*.37, z = across*t.pd*.37;
        shade(x,y+.042,z,2.7,2.7);
      box(x,y+.42,z,1.64,.77,1.64,trimHex,'wood');
      box(x,y+.79,z,1.72,.082,1.72,iron,'metal');
      box(x,y+1.2,z,1.72,1.49,1.72,0x467849,'sprig');
    }
  }
  if (!cafe) return;
  const span = t.pw*.66, depth = t.pd*.62;
  box(0,y+.074,0,span+.5,.062,depth+.5,0x976a4b,'wood');
  for (let k=-6;k<=6;k++) {
    if (k === 0) continue;
    box(0,y+3.16,k*depth/13,span+.42,.09,.18,wood,'wood');
  }
  for (const s of [-1,1]) {
    const x = s * span * .26;
    shade(x,y+.105,0,2.84,2.84);
    box(x,y+.45,0,.48,.9,.48,iron,'round');
    box(x,y+.96,0,2.3,.15,2.3,0xe3cfac,'round');
    for (let k=0;k<4;k++) {
      const angle = Math.PI*.5*k, u = Math.sin(angle), v = Math.cos(angle);
      shade(x+u*1.54,y+.105,v*1.54,1.1,1.1);
      box(x+u*1.54,y+.34,v*1.54,.27,.5,.27,iron,'round');
      box(x+u*1.54,y+.61,v*1.54,.66,.13,.66,trimHex,'wood',angle);
      box(x+u*1.84,y+.94,v*1.84,.66,.68,.09,wood,'wood',angle);
    }
    for (const z of [-.38,.38]) {
      // Planter and centre flower are part of the permanent roof in city_storefronts.
      shade(x,y+.105,z*depth,5.3,1.58);
      for (let k=-2;k<=2;k++) box(x+k*.74,y+1.05,z*depth,1.18,1.18,1.1,LEAF_HEX[Math.abs(k)],'sprig');
    }
  }
}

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
    const accentHex = accent ?? 0xffbe76;
    return {
      stone: fb[0], frame: fb[1], metal: fb[2], tint: fb[3],
      span: fb[4], reach: fb[5], relief: fb[6],
      cladStyle: 'matte', frameStyle: 'matte', doubleNeon: false, lattice: false,
      planters: true, quoins: true,
      accentHex,
      accentHi: mixHex(accentHex, 0xfff4dd, 0.42),
      stoneLight: mixHex(fb[0], 0xf6eedf, 0.32),
      plinthHex: mixHex(fb[1], 0x1a1e28, 0.35),
      friezeHex: mixHex(0xd48452, accentHex, 0.34),
      seed: ((theme | 0) * 17 + 5) & 255,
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
  const metal = mixHex(preset.metalBase, accentHex, 0.30);
  const tint = Number.isFinite(brand.glassHex) ? brand.glassHex : fb[3];
  return {
    stone, frame, metal, tint, accentHex,
    accentHi: mixHex(accentHex, 0xfff3db, 0.45),
    stoneLight: mixHex(stone, 0xf7efe0, 0.34),
    plinthHex: mixHex(frame, 0x171b24, 0.36),
    friezeHex: mixHex(0xd68454, accentHex, 0.36),
    span: preset.span, reach: preset.reach, relief: preset.relief,
    cladStyle: preset.cladStyle, frameStyle: preset.frameStyle,
    doubleNeon: preset.doubleNeon, lattice: preset.lattice,
    planters: preset.planters, quoins: preset.quoins,
    seed: ((brand.index | 0) * 31 + styleIdx * 7) & 255,
  };
}

// Leave the glazing and the furniture clear. All shades fit in the reveal
// between the inner face of the wall (-.55 m) and the glass (-.275 m).
function shadeBay(put, mid, width, h, pattern, palette) {
  const { frame, metal, accentHex, lattice, doubleNeon, stoneLight } = palette;
  const cream = mixHex(0xf3e8d4,accentHex,.12);
  const drop = .46 + .27 * (pattern % 5);
  if (doubleNeon || lattice) {
    // Adjustable horizontal blinds and their bottom rail.
    if (pattern % 4 !== 0) {
      const slats = Math.floor(drop / .105);
      for (let i = 0; i < slats; i++) {
        put(mid,h-.56-i*.105,-.38,width,.047,.12,
          lattice ? 0x915635 : 0x9cabb6,lattice ? 'wood' : 'metal',.4);
      }
      put(mid,h-.52-slats*.105,-.38,width,.057,.14,frame);
    }
    if (doubleNeon) {
      put(mid,h-1.14,.18,width+.08,.08,.62,frame,'metal');
      put(mid,h-1.14,.5,width+.08,.04,.04,metal,'metal');
    } else {
      for (let j=-2; j<=2; j++) put(mid+j*width/5,h-1.12,-.12,.044,1.15,.095,frame,'wood');
    }
  } else {
    const cloth = pattern % 5 === 1 ? mixHex(frame,accentHex,.18) : cream;
    const gathered = .16 + (pattern % 4) * .065;
    for (const s of [-1,1]) {
      const fraction = pattern % 9 === 0 ? .5 : gathered + (s < 0 ? .04 : 0);
      put(mid+s*width*(1-fraction)*.5, h*.5+.16,-.392, width*fraction,h-1.31,.108,cloth,'drape');
    }
    put(mid,h-.57,-.39,width,.18,.19,frame,'wood');
    put(mid,h-.65,-.29,width,.026,.04,metal,'metal');
    if (pattern % 3 === 0) {
      put(mid,h-.64-drop*.5,-.32,width,drop,.024,stoneLight,'fabric');
      put(mid,h-.64-drop,-.318,width,.044,.058,metal,'metal');
    }
  }
}

// Secondary elevation with a utility cabinet, two bracket-mounted heat
// pumps, drain risers and cable trunking instead of a decorative shop display.
function serviceBay(put, print, head, frame, wall, finish) {
  put(0,head/2,-.275,6,head,.55,wall,finish);
  put(0,.21,.018,6,.42,.11,0x43464b,'stone');
  put(0,.44,.045,6,.052,.13,0x999387,'metal');
  for (const s of [-1,1]) {
    const u = s * 2.68;
    put(u,head*.5,.104,.133,head,.133,0x68717a,'round');
    for (const y of [.42,1.78,head-.21]) {
      put(u,y,.104,.174,.068,.174,0x383f49,'round');
      put(u,y,.03,.21,.063,.076,0x424a55,'metal');
    }
    const x = .91 + s*.72;
    put(x,2.68,.225,1.22,.86,.45,0xbcbfb9);
    put(x,3.13,.24,1.25,.054,.48,0xd6d5cb,'metal');
    print(x-.135,2.68,.454,.797,.797,'fan');
    print(x+.417,2.56,.455,.21,.34,'vent');
    put(x+.42,2.935,.455,.233,.064,.023,0x257286);
    for (const off of [-.41,.41]) {
      put(x+off,2.18,.238,.075,.09,.52,0x494e56,'metal');
      put(x+off,2,.05,.075,.46,.094,0x494e56,'metal');
      put(x+off,2.02,.23,.051,.053,.49,0x5e646b,'metal',-.78);
    }
    put(x-.42,1.3,.063,.056,1.55,.077,0xaba59d,'round');
    put(x,3.42,.061,.068,.55,.069,0xb5b8b5,'round');
  }
  put(.25,3.65,.046,3.52,.1,.093,0xaaa69b,'metal');
  put(-1.47,2.95,.046,.11,1.4,.093,0xaaa69b,'metal');
  put(-1.47,1.68,.082,1.38,1.64,.18,frame,'metal');
  for (const s of [-1,1]) {
    put(-1.47+s*.335,1.68,.184,.647,1.57,.046,0x677782,'metal');
    put(-1.47+s*.1,1.65,.238,.04,.218,.076,0x252e3a,'metal');
    print(-1.47+s*.335,1.16,.212,.51,.32,'vent');
  }
  print(-1.80,2.12,.214,.23,.19,'warning');
  put(-1.47,2.54,.14,1.52,.075,.32,0x3d4750,'metal');
  put(-1.47,2.485,.224,1.26,.045,.061,0xffdeac,'glow');
}

// Upper-floor (2F) facade: belt course, sculpted crown cornice with dentil rhythm,
// wrought-iron/brass Juliet balconies & window planter ledges, corner quoins/reveals,
// and accent-matched neon ribbons for doubleNeon venues.
export function upperWindows({ w, d, h, theme, accent, brand, box }) {
  const palette = resolvePalette(theme,accent,brand);
  const {
    stone, stoneLight, frame, metal, tint, accentHex, accentHi,
    cladStyle, doubleNeon, lattice, planters, quoins, seed,
  } = palette;
  const brick = brand?.facadeStyle === 0;
  const field = brick ? mixHex(0x984b34,frame,.24) : stone;
  const wallMat = brick ? 'brick' : cladStyle;
  const railMat = lattice ? 'wood' : 'metal';
  const railHex = lattice ? frame : (doubleNeon ? metal : mixHex(frame, metal, 0.32));

  for (let side = 0; side < 4; side++) {
    const yaw = side * Math.PI / 2, nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw));
    const span = side % 2 ? d : w, r = (side % 2 ? w : d) / 2;
    const put = (u, y, v, width, height, depth, color, style = 'matte', pitch = 0) =>
      box(nz * u + nx * (r + v), y, -nx * u + nz * (r + v), width, height, depth, color, style, yaw, pitch);

    // Stepped 1F/2F stringcourse belt molding + accent glow channel
    put(0, -0.16, -0.06, span + 0.38, 0.29, 0.62, frame, 'metal');
    put(0, -0.02, 0.04, span + 0.44, 0.07, 0.48, metal, 'metal');
    put(0, -0.10, 0.25, span + 0.42, 0.052, 0.045, accentHex, 'glow');
    if (doubleNeon) {
      put(0, -0.22, 0.25, span + 0.38, 0.036, 0.04, accentHi, 'glow');
    }

    // Continuous 2F spandrel apron & sculpted sill molding
    put(0, 0.35, -0.26, span, 0.70, 0.52, field, wallMat);
    put(0, 0.72, -0.18, span + 0.06, 0.09, 0.66, stoneLight, lattice ? 'wood' : 'stone');
    put(0, 0.77, 0.09, span + 0.08, 0.036, 0.14, metal, 'metal');
    if (doubleNeon) {
      put(0, 0.71, 0.16, span - 0.8, 0.042, 0.04, accentHex, 'glow');
    }

    // Decorative crown cornice overhang with rhythmic dentil / corbel brackets
    put(0, h - 0.22, -0.26, span, 0.44, 0.52, frame, 'metal');
    put(0, h - 0.04, 0.04, span + 0.44, 0.16, 0.78, stoneLight, cladStyle);
    put(0, h + 0.06, 0.08, span + 0.54, 0.09, 0.86, metal, 'metal');
    put(0, h - 0.48, -0.31, span, 0.068, 0.34, doubleNeon ? accentHex : 0xffe3b6, 'glow');
    if (doubleNeon) {
      put(0, h + 0.02, 0.52, span + 0.50, 0.055, 0.045, accentHex, 'glow');
      put(0, h - 0.12, 0.44, span + 0.40, 0.040, 0.04, accentHi, 'glow');
    } else {
      put(0, h - 0.12, 0.41, span + 0.36, 0.038, 0.04, metal, 'metal');
    }

    // Rhythmic dentil / corbel brackets tucked beneath the projecting crown cornice
    const dentilSpan = span - 1.5;
    const dentilCount = Math.max(6, Math.floor(dentilSpan / 1.15));
    for (let k = 0; k <= dentilCount; k++) {
      const du = dentilSpan * (k / dentilCount - 0.5);
      put(du, h - 0.19, 0.20, 0.12, 0.15, 0.24, doubleNeon ? metal : stoneLight, doubleNeon ? 'metal' : cladStyle);
    }

    // Continuous glazed 2F window band + upper transom glazing rail
    const innerSpan = span - 1.28;
    put(0, h / 2 + 0.12, -0.25, innerSpan, h - 1.15, 0.05, tint, 'window');
    put(0, h - 1.14, -0.21, innerSpan, 0.075, 0.16, frame, railMat);
    put(0, h - 1.14, -0.12, innerSpan, 0.032, 0.04, metal, 'metal');

    // Structural piers, divided-light mullions, Juliet balconies & window planter ledges
    const bays = Math.max(4, Math.ceil(innerSpan / 2.65));
    const bayW = innerSpan / bays;
    for (let i = 0; i <= bays; i++) {
      const u = innerSpan * (i / bays - 0.5);
      const main = i % 3 === 0 || i === bays;
      put(u, h / 2, -0.245, main ? 0.44 : 0.10, h, main ? 0.62 : 0.22, frame, railMat);
      if (main) {
        put(u, h / 2, 0.08, 0.16, h, 0.06, metal, 'metal');
        put(u, 0.84, 0.09, 0.48, 0.14, 0.10, metal, 'metal');
        put(u, h - 0.48, 0.09, 0.48, 0.14, 0.10, metal, 'metal');
        if (doubleNeon) {
          put(u, h / 2, 0.125, 0.045, h - 0.82, 0.035, accentHex, 'glow');
        }
      } else {
        put(u, h / 2 + 0.08, -0.12, 0.04, h - 1.12, 0.04, metal, 'metal');
      }

      // Per-bay Juliet balcony railing & planter sill ledge
      if (i < bays) {
        const uMid = u + bayW * 0.5;
        const balW = Math.max(1.1, bayW - 0.52);
        const pattern = seed + side * 17 + i * 7;
        // Opaque wall bays break up the continuous glass ribbon. Mirror the
        // rhythm around the centre so both corners get a full return.
        const pair = Math.min(i, bays-1-i);
        if (!doubleNeon && (pair === 0 || (pair + seed % 3) % 5 === 4)) {
          put(uMid,h*.5+.11,-.163,bayW-.13,h-1.04,.673,field,wallMat);
          put(uMid,h-.5,.13,bayW-.08,.168,.25,stoneLight,cladStyle);
          put(uMid,.86,.15,bayW-.04,.16,.26,stoneLight,cladStyle);
          if (lattice) {
            for (let j=-4; j<=4; j++) put(uMid+j*balW/9,h*.5+.13,.207,.086,h-1.3,.105,frame,'wood');
          } else if (!brick) {
            put(uMid,h*.5+.12,.184,balW-.12,h-1.65,.046,frame,'metal');
            put(uMid,h*.5+.12,.217,balW-.23,h-1.78,.036,stoneLight,'stone');
            put(uMid,h*.5+.12,.24,.10,h-2.26,.046,metal,'metal');
          }
          continue;
        }
        shadeBay(put,uMid,bayW-.28,h,pattern,palette);

        // Projecting sculpted window planter ledge + paired miniature support brackets
        put(uMid, 0.72, 0.17, balW + 0.14, 0.09, 0.30, stoneLight, lattice ? 'wood' : 'stone');
        put(uMid, 0.77, 0.31, balW + 0.16, 0.03, 0.04, metal, 'metal');
        for (const bs of [-1, 1]) {
          put(uMid + bs * (balW * 0.34), 0.59, 0.14, 0.10, 0.18, 0.20, frame, railMat);
        }

        // Slender wrought-iron / brass Juliet balcony railing
        const railV = 0.28;
        put(uMid, 1.46, railV, balW + 0.06, 0.052, 0.062, metal, 'metal');
        put(uMid, 0.84, railV, balW, 0.040, 0.048, railHex, railMat);
        for (const bs of [-1, 1]) {
          const ex = uMid + bs * (balW * 0.5);
          // End corner posts + side return bars into the facade
          put(ex, 1.15, railV, 0.052, 0.66, 0.052, railHex, railMat);
          put(ex, 1.50, railV, 0.072, 0.06, 0.072, metal, 'metal');
          put(ex, 1.46, railV * 0.5, 0.042, 0.045, railV, metal, 'metal');
          put(ex, 0.84, railV * 0.5, 0.038, 0.038, railV, railHex, railMat);
        }
        if (doubleNeon) {
          // Sleek tinted glass & glowing handrail bar for modern/entertainment towers
          put(uMid, 1.15, railV - 0.01, balW - 0.08, 0.56, 0.03, tint, 'glass');
          put(uMid, 1.43, railV + 0.028, balW - 0.10, 0.028, 0.025, accentHi, 'glow');
        } else {
          // Fine vertical wrought-iron balusters + brass center emblem bar
          const spindles = 5;
          for (let sp = 1; sp <= spindles; sp++) {
            const su = uMid + balW * (sp / (spindles + 1) - 0.5);
            const isCenter = sp === 3;
            put(su, 1.15, railV, isCenter ? 0.05 : 0.038, 0.60, 0.038, isCenter ? metal : railHex, railMat);
          }
          put(uMid, 1.16, railV, 0.22, 0.045, 0.05, metal, 'metal');
        }

        // Lush boutique window planter boxes on alternating 2F bays for warm/classic/wood styles
        if (planters && pattern % 3 !== 1) {
          const boxW = Math.min(1.24, balW - 0.36);
          put(uMid, 0.88, 0.14, boxW, 0.22, 0.20, lattice ? frame : 0x8a523c, lattice ? 'wood' : 'stone');
          put(uMid, 1.00, 0.14, boxW + 0.04, 0.035, 0.23, metal, 'metal');
          for (let f = -1; f <= 1; f++) {
            const fu = uMid + f * (boxW * 0.30);
            const lCol = LEAF_HEX[(seed + i + side + f + 3) % LEAF_HEX.length];
            const rise = .07 * ((pattern + f + 1) % 3);
            put(fu,1.14+rise*.5,.204,.62,.51+rise,.65,lCol,'sprig');
            put(fu+.095,1.034,.321,.38,.34+rise,.49,0x387048,'sprig');
            if (f !== 0 || (i + seed) % 2 === 0) {
              const bCol = BLOSSOM_HEX[(seed + i * 3 + side + f + 5) % BLOSSOM_HEX.length];
              put(fu + f * .05,1.32+rise,.38,.15,.14,.15,bCol,'sprig');
            }
          }
        }
      }
    }

    // Corner structural pier + corner stone quoins OR sleek metallic reveal channels
    put(span / 2 - 0.32, h / 2, -0.32, 0.64, h, 0.64, field, wallMat);
    for (const cs of [-1, 1]) {
      const cu = cs * (span / 2 - 0.32);
      if (quoins) {
        // Alternating rusticated architectural stone quoins stepping up the 2F corner
        for (let q = 0; q < 5; q++) {
          const qy = 0.50 + q * ((h - 1.05) / 4);
          const qWide = q % 2 === 0 ? 0.68 : 0.56;
          put(cu - cs * (0.64 - qWide) * 0.5, qy, 0.026, qWide, 0.34, 0.055, stoneLight, 'stone');
        }
      } else {
        // Sleek recessed anodized metallic reveal channels + subtle accent light pin-strip
        put(cu, h / 2, 0.022, 0.20, h - 0.40, 0.045, frame, 'metal');
        put(cu, h / 2, 0.048, 0.08, h - 0.44, 0.03, metal, 'metal');
        if (doubleNeon) {
          put(cu, h / 2, 0.066, 0.036, h - 0.70, 0.024, accentHex, 'glow');
        }
      }
    }
  }
}

export function buildFrontage({ w, d, h, theme, accent, brand, floors = 2, roofTop = 5.515, box, label, poster }) {
  const {
    stone, stoneLight, frame, metal, tint, accentHex, accentHi,
    plinthHex, friezeHex, span, reach, relief,
    cladStyle, frameStyle, doubleNeon, lattice, quoins,
  } = resolvePalette(theme, accent, brand);
  const lamp = 0xffe2ac, warmWash = 0xffe8be, corner = 1.15, head = h - 0.62, sill = 0.52;
  const isSingle = floors === 1;
  const brick = brand?.facadeStyle === 0;
  const field = brick ? mixHex(0x984b34,frame,.24) : stone;
  const finish = brick ? 'brick' : cladStyle;

  // Sculpted corner piers (with plinth bases, mid-band reveals, metallic capitals,
  // and ornate stepped corner finials for 1-storey boutique shops)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w - corner) / 2, z = sz * (d - corner) / 2;
    box(x, h / 2, z, corner, h, corner, field, finish);
    box(x, 0.14, z, 1.26, 0.28, 1.26, plinthHex, 'stone');
    box(x, 0.42, z, 1.21, 0.30, 1.21, frame, frameStyle);
    box(x, 0.59, z, 1.25, 0.06, 1.25, metal, 'metal');
    box(x, h - 0.44, z, 1.25, 0.14, 1.25, metal, 'metal');
    if (quoins) {
      for (let q = 0; q < 4; q++) {
        const qy = 1.05 + q * 0.76;
        box(x, qy, z, q % 2 ? 1.20 : 1.24, 0.28, q % 2 ? 1.20 : 1.24, stoneLight, 'stone');
      }
    }
    if (isSingle) {
      // Crisp sculpted corner parapet finials & warm rooftop lantern jewels for 1F shops
      box(x, roofTop + 0.12, z, 1.28, 0.30, 1.28, stoneLight, cladStyle);
      box(x, roofTop + 0.30, z, 1.36, 0.09, 1.36, frame, frameStyle);
      box(x, roofTop + 0.39, z, 1.06, 0.11, 1.06, metal, 'metal');
      box(x, roofTop + 0.52, z, 0.64, 0.18, 0.64, stoneLight, 'stone');
      box(x, roofTop + 0.68, z, 0.26, 0.18, 0.26, lamp, 'glow');
      box(x, roofTop + 0.80, z, 0.36, 0.07, 0.36, metal, 'metal');
    }
  }

  for (let side = 0; side < 4; side++) {
    // u runs left to right as seen from the street. v=0 is the outside face.
    const entry = side % 2 === 0, yaw = side * Math.PI / 2;
    const nx = Math.round(Math.sin(yaw)), nz = Math.round(Math.cos(yaw));
    const radius = (entry ? d : w) / 2, edge = (entry ? w : d) / 2 - corner;
    const fullSpan = entry ? w : d;
    const put = (u, y, v, width, height, depth, color, style = 'matte', pitch = 0) =>
      box(nz * u + nx * (radius + v), y, nx * -u + nz * (radius + v),
        width, height, depth, color, style, yaw, pitch);
    const print = (u,y,v,width,height,id) =>
      poster(nz*u+nx*(radius+v),y,-nx*u+nz*(radius+v),width,height,yaw,id);

    // Layered street-level entablature cornice, metallic reveal & dark shadow soffit
    put(0, h - 0.31, -0.275, 2 * edge, 0.62, 0.55, field, finish);
    put(0, h - 0.44, 0.048, 2 * edge, 0.14, 0.12, metal, 'metal');
    put(0, h - 0.14, 0.055, 2 * edge, 0.08, 0.13, stoneLight, cladStyle);
    put(0, head, -0.14, 2 * edge, 0.14, 0.54, frame, frameStyle);

    // Single-Storey (floors === 1, e.g. Hero Bakery) sculpted stepped parapet roofline
    if (isSingle) {
      const capH = Math.max(0.28, roofTop - h);
      const friezeMid = h + capH * 0.5;
      // Base parapet wall + warm terracotta/gold decorative frieze band
      put(0, friezeMid, -0.26, fullSpan, capH, 0.56, field, finish);
      put(0, friezeMid, 0.038, fullSpan - 2.35, capH * 0.58, 0.06, brick ? field : friezeHex, finish);
      put(0, friezeMid + capH * 0.30, 0.065, fullSpan - 2.25, 0.048, 0.06, metal, 'metal');
      put(0, friezeMid - capH * 0.30, 0.065, fullSpan - 2.25, 0.048, 0.06, metal, 'metal');
      // Sculpted stepped overhanging parapet cornice + coping + soft accent glow cove
      put(0, roofTop + 0.07, 0.06, fullSpan + 0.28, 0.14, 0.72, frame, frameStyle);
      put(0, roofTop + 0.18, 0.09, fullSpan + 0.36, 0.09, 0.78, stoneLight, 'stone');
      put(0, roofTop + 0.25, 0.11, fullSpan + 0.40, 0.055, 0.82, metal, 'metal');
      put(0, roofTop - 0.03, 0.18, fullSpan - 0.24, 0.05, 0.055, accentHex, 'glow');
      // Rhythmic dentil brackets tucked beneath the 1F parapet overhang
      const dSpan = fullSpan - 2.6;
      const dCount = Math.max(6, Math.floor(dSpan / 1.15));
      for (let k = 0; k <= dCount; k++) {
        const du = dSpan * (k / dCount - 0.5);
        put(du, roofTop - 0.06, 0.12, 0.11, 0.13, 0.18, metal, 'metal');
      }
      // Raised stepped decorative crest pediment above front & back shop entrances
      if (entry) {
        put(0, roofTop + 0.38, -0.18, 5.8, 0.28, 0.52, stone, cladStyle);
        put(0, roofTop + 0.56, -0.16, 4.4, 0.18, 0.58, stoneLight, 'stone');
        put(0, roofTop + 0.67, -0.14, 4.6, 0.07, 0.64, metal, 'metal');
        put(0, roofTop + 0.40, 0.10, 4.9, 0.16, 0.06, friezeHex, 'stone');
        put(0, roofTop + 0.40, 0.14, 3.6, 0.05, 0.04, lamp, 'glow');
      }
    }

    // Showcase Display Windows (all 4 sides, flanking entrance or side fluted relief)
    const center = entry ? 4.5 : 3;
    const run = edge - center, panes = Math.max(2, Math.ceil(run / 2.65));
    const height = head - sill, y = sill + height / 2;
    const transomY = 3.15;
    const transomH = Math.max(0.24, head - transomY);
    const transomMidY = transomY + transomH * 0.5;
    for (const s of [-1, 1]) {
      const u = s * (center + run / 2);
      // Stepped dark kickplate plinth + paneled stone window apron + deep beveled sill
      put(u, 0.09, -0.255, run, 0.18, 0.60, plinthHex, 'stone');
      put(u, 0.29, -0.275, run, 0.24, 0.56, stone, cladStyle);
      put(u, 0.29, 0.015, run - 0.18, 0.14, 0.035, frame, frameStyle);
      put(u, 0.46, -0.20, run + 0.04, 0.11, 0.66, stoneLight, lattice ? 'wood' : 'stone');
      put(u, 0.525, -0.19, run + 0.06, 0.034, 0.68, metal, 'metal');

      // Warm interior display window ledge + upward showcase sill wash (strictly inside v in [-0.54, -0.30])
      put(u, 0.54, -0.43, run - 0.12, 0.065, 0.22, cladStyle === 'metal' ? stoneLight : 0xb98558, cladStyle === 'metal' ? 'stone' : 'wood');
      put(u, 0.59, -0.35, run - 0.24, 0.028, 0.045, warmWash, 'glow');

      // Single translucent showcase pane per run avoids double-blending at shared edges
      put(u, y, -0.28, run, height, 0.045, tint, 'window');

      // Top showcase valence lighting strip + metallic light pelmet
      put(u, head - 0.085, -0.34, run - 0.18, 0.055, 0.28, doubleNeon ? accentHex : lamp, 'glow');
      put(u, head - 0.12, -0.21, run - 0.10, 0.05, 0.08, metal, 'metal');

      // Main horizontal transom beam + brass gallery rail + divided-light upper transom bar
      put(u, transomY, -0.23, run, 0.11, 0.25, frame, frameStyle);
      put(u, transomY + 0.065, -0.10, run, 0.035, 0.05, metal, 'metal');
      put(u, 1.16, -0.22, run, 0.038, 0.048, metal, 'metal');
      if (lattice) {
        // Traditional Japanese kumiko transom timber louvers + horizontal crossbar
        put(u, transomMidY, -0.21, run, 0.042, 0.08, frame, 'wood');
        const slats = Math.max(4, Math.floor(run / 0.52));
        for (let k = 1; k < slats; k++) {
          const sx = s * (center + run * k / slats);
          put(sx, transomMidY, -0.21, 0.05, transomH - 0.08, 0.09, frame, 'wood');
        }
      } else {
        // Multi-pane divided-light upper transom muntin grid
        put(u, transomMidY, -0.215, run, 0.038, 0.11, metal, 'metal');
        for (let i = 0; i < panes; i++) {
          const b0 = center + run * (i / panes);
          const b1 = center + run * ((i + 1) / panes);
          for (const frac of [0.333, 0.667]) {
            put(s * (b0 + (b1 - b0) * frac), transomMidY, -0.215, 0.04, transomH - 0.09, 0.10, metal, 'metal');
          }
          // Subtle miniature brass showcase spotlight tucked inside the transom per bay
          const midBay = s * ((b0 + b1) * 0.5);
          put(midBay, transomY - 0.09, -0.37, 0.14, 0.09, 0.12, metal, 'metal');
          put(midBay, transomY - 0.14, -0.37, 0.09, 0.035, 0.09, warmWash, 'glow');
        }
      }

      // Vertical glazing mullions & architectural piers with metallic fin-caps, plinths & capitals
      for (let i = 0; i <= panes; i++) {
        const x = s * (center + run * i / panes);
        const pier = i === 0 || i === panes || i % 3 === 0;
        put(x, y, -0.235, pier ? 0.28 : 0.095, height, pier ? 0.54 : 0.26, frame, frameStyle);
        if (pier) {
          put(x, y, 0.044, 0.11, height, 0.04, doubleNeon ? accentHex : stoneLight, doubleNeon ? 'glow' : cladStyle);
          put(x, 0.60, 0.045, 0.34, 0.14, 0.10, metal, 'metal');
          put(x, transomY, 0.045, 0.34, 0.12, 0.10, metal, 'metal');
          put(x, head - 0.10, 0.045, 0.34, 0.12, 0.10, metal, 'metal');
        } else {
          put(x, y, -0.095, 0.042, height - 0.04, 0.045, metal, 'metal');
          put(x, 0.58, -0.09, 0.12, 0.09, 0.08, metal, 'metal');
          put(x, transomY, -0.09, 0.12, 0.09, 0.08, metal, 'metal');
        }
      }
    }

    if (!entry) {
      if (side === 3) {
        serviceBay(put,print,head,frame,field,finish);
        continue;
      }
      // Sculpted lit fluted relief on the east/west side facades with cornice, plinth & concealed graze lights
      put(0, head / 2, -0.275, 6, head, 0.55, stone, cladStyle);
      put(0, 0.14, 0.04, 5.55, 0.28, 0.14, plinthHex, 'stone');
      put(0, 0.31, 0.05, 5.45, 0.07, 0.16, metal, 'metal');
      put(0, head / 2, 0.02, 5.15, head - 0.72, 0.09, frame, frameStyle);
      put(0, 0.44, 0.09, 4.65, 0.045, 0.05, warmWash, 'glow');
      put(0, head - 0.38, 0.09, 4.65, 0.045, 0.05, doubleNeon ? accentHex : warmWash, 'glow');
      for (const rs of [-1, 1]) {
        put(rs * 2.74, head / 2, 0.05, 0.28, head - 0.36, 0.12, stoneLight, cladStyle);
        put(rs * 2.74, head / 2, 0.12, 0.06, head - 0.50, 0.04, metal, 'metal');
      }
      for (let i = 0; i < relief.length; i++) {
        const bar = relief[i] * (head - 1.38) / 7;
        const lit = i % 3 === 1;
        put((i - 4) * 0.52, 0.7 + bar / 2, 0.087, lit ? 0.09 : 0.31,
          bar, 0.08, lit ? accentHex : metal, lit ? 'glow' : 'metal');
      }
      put(0,1.85,.21,5.42,1.18,.14,frame,'metal');
      label(nx*(radius+.29),1.85,nz*(radius+.29),5.24,1.024,yaw);
      continue;
    }

    // ---- SCULPTED ENTRANCE PORTAL (Front +Z & Back -Z) ----
    // Hollow cheeks hide the moving leaves. Leave the sliding track at v in [-0.40, -0.14]
    // AND the clear 4.0 x 3.35 m doorway opening (u in [-2, +2], y in [0, 3.35]) 100% free!
    for (const s of [-1, 1]) {
      // Cheek wall skins (front v in [-0.11, 0] and interior v in [-0.55, -0.43])
      put(s * 3.25, head / 2, -0.055, 2.5, head, 0.11, field, finish);
      put(s * 3.25, head / 2, -0.49, 2.5, head, 0.12, frame, frameStyle);
      // Clean doorway jamb lining (strictly |u| >= 2.00 and outside pocket)
      put(s * 2.05, 1.675, -0.04, 0.10, 3.35, 0.10, frame, frameStyle);
      put(s * 2.05, 1.675, -0.50, 0.10, 3.35, 0.10, frame, frameStyle);

      // Fluted flanking entrance pilaster (|u| in [2.06, 2.60], v in [0.00, 0.20])
      const pu = s * 2.34;
      // Stepped stone plinth base + brass base collar
      put(pu, 0.16, 0.09, 0.54, 0.32, 0.22, plinthHex, 'stone');
      put(pu, 0.35, 0.09, 0.50, 0.06, 0.20, metal, 'metal');
      // Pilaster shaft + 3 crisp vertical metallic flutes
      put(pu, 1.77, 0.07, 0.44, 2.78, 0.15, stoneLight, cladStyle);
      for (const fl of [-0.13, 0, 0.13]) {
        put(pu + fl, 1.77, 0.155, 0.044, 2.70, 0.036, metal, 'metal');
      }
      // Vertical recessed accent light edge beside doorway opening
      put(s * 2.09, 1.68, 0.095, 0.042, 3.28, 0.036, accentHex, 'glow');
      // Molded stepped pilaster capital meeting the canopy soffit cleanly at y = 3.39
      put(pu, 3.19, 0.09, 0.50, 0.06, 0.20, metal, 'metal');
      put(pu, 3.27, 0.10, 0.56, 0.10, 0.24, stoneLight, 'stone');
      put(pu, 3.355, 0.11, 0.60, 0.07, 0.26, frame, frameStyle);

      // Twin boutique glowing brass lantern wall sconces flanking the doorway (u = s * 3.36)
      const su = s * 3.36;
      put(su, 1.74, 0.02, 0.54, 2.72, 0.06, frame, frameStyle);
      put(su, 1.74, 0.055, 0.44, 2.58, 0.025, metal, 'metal');
      put(su, 1.74, 0.068, 0.38, 2.48, 0.02, frame, frameStyle);
      // Lantern sconce glowing frosted core + brass mounting brackets, cage rings & finial
      put(su, 1.94, 0.115, 0.17, 1.04, 0.12, doubleNeon ? accentHex : lamp, 'glow');
      put(su, 1.36, 0.10, 0.27, 0.10, 0.17, metal, 'metal');
      put(su, 1.27, 0.10, 0.16, 0.08, 0.12, metal, 'metal');
      put(su, 2.52, 0.10, 0.28, 0.10, 0.18, metal, 'metal');
      put(su, 2.62, 0.10, 0.14, 0.10, 0.12, metal, 'metal');
      for (const cy of [1.64, 1.94, 2.24]) {
        put(su, cy, 0.12, 0.22, 0.032, 0.16, metal, 'metal');
      }

      // Outer vertical cheek brass flutes framing the doorway bay cleanly
      for (const fx of [2.78, 3.94, 4.12]) {
        put(s * fx, 1.68, 0.018, 0.065, 3.36, 0.065, metal, 'metal');
      }
      put(s * 3.94, 0.20, 0.03, 0.34, 0.40, 0.10, plinthHex, 'stone');
    }

    // Enamel house number under the right sconce and a card reader on the left.
    const number = String((brand?.index ?? 0) + 1).padStart(3,'0');
    put(3.36,.88,.126,.794,.544,.09,metal,'metal');
    put(3.36,.88,.18,.744,.498,.034,0x172c3b);
    for (let i=0;i<3;i++) print(3.36+(i-1)*.19,.936,.201,.19,.269,number[i]);
    print(3.36,.731,.201,.63,.14,'district');
    put(-3.36,.91,.123,.31,.46,.083,0x262d36,'metal');
    put(-3.36,1.005,.171,.208,.115,.023,0x112331);
    put(-3.36,1.096,.168,.128,.018,.023,0x76e0b4,'glow');
    for (let row=0;row<3;row++) for (let c=-1;c<=1;c++)
      put(-3.36+.067*c,.903-.059*row,.176,.048,.036,.025,0xb4b5a8,'metal');

    // Flush brushed-brass entrance door-threshold plate (y <= 0.022m, zero trip/collision)
    put(0, 0.011, 0.13, 4.06, 0.018, 0.34, metal, 'metal');
    put(0, 0.008, 0.33, 4.44, 0.014, 0.12, plinthHex, 'stone');

    // Recessed entrance architrave header & divided-light upper fanlight transom (strictly y >= 3.35)
    put(0, 3.45, -0.27, 4, 0.20, 0.56, frame, frameStyle);
    put(0, 3.37, 0.05, 4.24, 0.04, 0.14, metal, 'metal');
    const fanH = Math.max(0.20, head - 3.55);
    const fanMid = 3.55 + fanH * 0.5;
    put(0, fanMid, -0.28, 4, fanH, 0.06, tint, 'window');
    put(0, fanMid, -0.22, 4, 0.04, 0.10, metal, 'metal');
    for (const mu of [-1.0, 0, 1.0]) {
      put(mu, fanMid, -0.22, 0.045, fanH, 0.10, metal, 'metal');
    }
    put(0, head - 0.04, 0.06, 0.52, 0.22, 0.12, metal, 'metal');

    // Floating boutique entrance canopy with illuminated lip, metal ribs,
    // warm recessed soffit downlights, gusset brackets & steel tension tie-rods
    put(0, 3.50, reach / 2, span, 0.22, reach, frame, frameStyle);
    put(0, 3.62, reach * 0.5, span + 0.08, 0.045, reach + 0.08, metal, 'metal');
    put(0, 3.49, reach + 0.02, span + 0.04, 0.065, 0.05, accentHex, 'glow');
    if (doubleNeon) {
      put(0, 3.63, reach + 0.02, span * 0.96, 0.045, 0.045, accentHi, 'glow');
    } else {
      put(0, 3.39, reach + 0.02, span * 0.98, 0.036, 0.04, metal, 'metal');
    }

    // Warm glowing recessed soffit downlights tucked cleanly under canopy (y = 3.382 >= 3.35!)
    put(0, 3.382, reach * 0.28, 4.24, 0.028, 0.14, warmWash, 'glow');
    const dlV = reach * 0.58;
    for (const du of [-3.0, -1.5, 0, 1.5, 3.0]) {
      put(du, 3.384, dlV, 0.26, 0.022, 0.26, metal, 'metal');
      put(du, 3.376, dlV, 0.16, 0.026, 0.16, lamp, 'glow');
    }

    // Under-canopy ribbed metal joists + structural steel gusset brackets (strictly |u| >= 2.25)
    const signH = Math.min(1.18, Math.max(0.88, h - 3.54));
    const signW = signH * 5.12; // exact 1024:200 aspect ratio
    const signY = 3.5 + signH / 2 + 0.04;
    const tieU = Math.min(span * 0.45, Math.max(signW * 0.5 + 0.72, span * 0.41));
    const yTop = h - 0.22;
    const yBot = 3.63;
    const vTop = 0.05;
    const vBot = reach * 0.84;
    const rodDy = Math.max(0.18, yTop - yBot);
    const rodDv = Math.max(0.45, vBot - vTop);
    const rodLen = Math.hypot(rodDy, rodDv);
    const rodPitch = Math.atan2(rodDy, rodDv);

    for (const s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        put(s * (span / 2 - 0.15 - j * 0.32), 3.39, reach / 2, 0.12, 0.09, reach, metal, 'metal');
      }
      // Sculpted under-canopy steel gusset brackets above pilasters (2.34) & outer portal piers (4.04),
      // completely clear of both the doorway opening (|u|<=2.0) and twin wall sconces (|u| in [3.09, 3.63])
      for (const bu of [2.34, 4.04]) {
        const bx = s * bu;
        put(bx, 3.34, reach * 0.38, 0.09, 0.11, reach * 0.68, metal, 'metal');
        // Diagonal under-bracket strut from pilaster/pier face (v=0.14, y=2.98) up to canopy (v=reach*0.58, y=3.36)
        const bDy = 0.38, bDv = Math.max(0.35, reach * 0.58 - 0.14);
        const bLen = Math.hypot(bDy, bDv);
        const bPitch = -Math.atan2(bDy, bDv);
        put(bx, 3.17, 0.14 + bDv * 0.5, 0.065, 0.065, bLen, metal, 'metal', bPitch);
      }

      // Decorative diagonal steel tension tie-rods anchoring canopy outer rim to cornice wall
      const tx = s * tieU;
      put(tx, yTop, 0.03, 0.22, 0.22, 0.08, metal, 'metal');
      put(tx, yBot + 0.02, vBot, 0.14, 0.12, 0.16, metal, 'metal');
      put(tx, (yTop + yBot) * 0.5, (vTop + vBot) * 0.5, 0.048, 0.048, rodLen, metal, 'metal', rodPitch);
    }

    // Backlit 1024x200 HD storefront fascia sign box with metallic frame & glowing top accent
    put(0, signY, reach - 0.05, signW + 0.22, signH + 0.12, 0.20, frame, 'metal');
    put(0, signY - signH / 2 - 0.04, reach + 0.01, signW + 0.24, 0.04, 0.08, metal, 'metal');
    put(0, signY + signH / 2 + 0.06, reach + 0.02, signW + 0.18, 0.038, 0.05, accentHex, 'glow');
    label(nx * (radius + reach + 0.07), signY, nz * (radius + reach + 0.07),
      signW, signH, yaw);
  }
}
