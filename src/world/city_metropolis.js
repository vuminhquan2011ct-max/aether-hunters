// Thành Phố Aether — 2km anime megacity district, instanced for 60 FPS.
// ctx: { THREE, renderer, scene, groundY, toon, OUT_THIN, city: METROPOLIS, quality }
// Architecture: 100% unique city brands & true floor-count geometry (1F..28F),
// 4 sculpted skyscraper archetypes + physical per-floor slab bands, v3 NaN-safe facade shader,
// 4 unique HD brand sign atlases (2H + 2V), category 3D storefronts, arched skybridges,
// crystalline central spire, multi-puff anime trees, curved streetlamps, live traffic & spatial hash.

import { mergeStaticParts, BOSS_ARENAS } from './world_map.js';
import { createStoreys } from './metro_storeys.js';
import {
  PODIUM_1F_H,
  PODIUM_2F_H,
  UPPER_FLOOR_H,
  ROOF_CAP_H,
  BRAND_CATEGORIES,
  assignUniqueBrands,
  createBrandSignAtlases,
  createBrandSignMaterial,
} from './city_brands.js';
import { buildCityStorefronts } from './city_storefronts.js';

const CELL = 48;
const SEED = 90210;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- sky environments (PMREM, 100% ANGLE/D3D11 NaN-safe) ---------- */

function makeSkyEnv(T, renderer, kind) {
  if (!renderer || !T.PMREMGenerator) return null;
  const cols = kind === 'dusk'
    ? [0x2c4ba6, 0xff9262, 0xffd599]
    : kind === 'night'
      ? [0x060d26, 0x16285a, 0x303b75]
      : [0x1b79ea, 0x9bdcff, 0xfff5e0];
  let rt = null;
  let geo = null;
  let mat = null;
  let pm = null;
  try {
    pm = new T.PMREMGenerator(renderer);
    const s = new T.Scene();
    geo = new T.SphereGeometry(10, 16, 10);
    mat = new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: {
        c0: { value: new T.Color(cols[0]) },
        c1: { value: new T.Color(cols[1]) },
        c2: { value: new T.Color(cols[2]) },
        sunK: { value: kind === 'night' ? 0.22 : 1.0 },
      },
      vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: [
        'uniform vec3 c0,c1,c2;uniform float sunK;varying vec3 vP;',
        'void main(){',
        '  vec3 d=length(vP)>1e-5?normalize(vP):vec3(0.0,1.0,0.0);',
        '  float y=clamp(d.y,-1.0,1.0);',
        '  float up=pow(max(y,0.0001),0.65);',
        '  vec3 col=y>0.0?mix(c1,c0,up):mix(c1,c2,clamp(-y*3.0,0.0,1.0));',
        '  float sd=pow(max(dot(d,normalize(vec3(0.55,0.45,0.4))),0.0001),90.0)*sunK;',
        '  gl_FragColor=vec4(clamp(col+sd*1.6,vec3(0.0),vec3(3.0)),1.0);',
        '}',
      ].join('\n'),
    });
    s.add(new T.Mesh(geo, mat));
    rt = pm.fromScene(s, 0.04);
  } catch (err) {
    rt = null;
  } finally {
    if (geo) geo.dispose();
    if (mat) mat.dispose();
    if (pm) pm.dispose();
  }
  return rt ? rt.texture : null;
}

/* ---------- live traffic (96 cars, 8 lanes) ---------- */

// East-bound lanes stop at x = 610: the main boulevard is cut there by the Ignis caldera keep-out.
function createTraffic(T, toon) {
  const rnd = makeRng(777);
  const palette = [0xff5a3c, 0x3ca8ff, 0xe8e8ec, 0xffc94a, 0x8a5aff, 0x5affc8];
  const cars = [];
  const lanes = [
    { axis: 'x', fixed: -3.65, from: 130, to: 610, n: 12 },
    { axis: 'x', fixed: -3.65, from: -960, to: -130, n: 12 },
    { axis: 'x', fixed: 3.65, from: 610, to: 130, n: 12 },
    { axis: 'x', fixed: 3.65, from: -130, to: -960, n: 12 },
    { axis: 'z', fixed: -3.65, from: 130, to: 960, n: 12 },
    { axis: 'z', fixed: -3.65, from: -960, to: -130, n: 12 },
    { axis: 'z', fixed: 3.65, from: 960, to: 130, n: 12 },
    { axis: 'z', fixed: 3.65, from: -130, to: -960, n: 12 },
  ];
  for (let l = 0; l < lanes.length; l++) {
    const lane = lanes[l];
    for (let i = 0; i < lane.n; i++) {
      cars.push({
        lane,
        s: lane.from + (lane.to - lane.from) * ((i + 0.3 + rnd() * 0.4) / lane.n),
        v: 9 + rnd() * 7,
        ci: Math.floor(rnd() * palette.length),
      });
    }
  }

  const bodyGeo = new T.BoxGeometry(5.0, 1.2, 2.2);
  const cabGeo = new T.BoxGeometry(2.6, 0.8, 1.9);
  const lbA = new T.BoxGeometry(0.34, 0.16, 1.8);
  const lbB = new T.BoxGeometry(0.34, 0.16, 1.8);
  const bothLights = mergeStaticParts(T, [
    { geo: lbA, pos: [2.52, 0, 0] },
    { geo: lbB, pos: [-2.52, 0, 0] },
  ], false);
  lbA.dispose();
  lbB.dispose();

  const bodyMat = toon(0xffffff);
  const cabMat = toon(0x2b3a4a);
  const lightMat = new T.MeshBasicMaterial({ color: 0x2a2f38 });
  const body = new T.InstancedMesh(bodyGeo, bodyMat, cars.length);
  const cab = new T.InstancedMesh(cabGeo, cabMat, cars.length);
  const lights = new T.InstancedMesh(bothLights, lightMat, cars.length);
  body.castShadow = true;
  body.receiveShadow = true;

  const _m = new T.Matrix4();
  const _q = new T.Quaternion();
  const _e = new T.Euler();
  const _p = new T.Vector3();
  const _s = new T.Vector3(1, 1, 1);
  const _col = new T.Color();
  for (let i = 0; i < cars.length; i++) body.setColorAt(i, _col.setHex(palette[cars[i].ci]));
  if (body.instanceColor) body.instanceColor.needsUpdate = true;

  function place(i, x, z, ry) {
    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _p.set(x, 0.75, z);
    _m.compose(_p, _q, _s);
    body.setMatrixAt(i, _m);
    _p.set(x, 1.6, z);
    _m.compose(_p, _q, _s);
    cab.setMatrixAt(i, _m);
    _p.set(x, 0.66, z);
    _m.compose(_p, _q, _s);
    lights.setMatrixAt(i, _m);
  }

  function update(dt, px, pz) {
    const lim = dt > 0 ? 620 * 620 : Infinity;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const lane = c.lane;
      const dir = lane.to > lane.from ? 1 : -1;
      const cx = lane.axis === 'x' ? c.s : lane.fixed;
      const cz = lane.axis === 'x' ? lane.fixed : c.s;
      const dx = cx - px, dz = cz - pz;
      if (dx * dx + dz * dz > lim) continue;
      c.s += c.v * dt * dir;
      if (dir > 0 && c.s > lane.to) c.s = lane.from;
      if (dir < 0 && c.s < lane.to) c.s = lane.from;
      let x, z, ry;
      if (lane.axis === 'x') {
        x = c.s;
        z = lane.fixed;
        ry = dir > 0 ? 0 : Math.PI;
      } else {
        x = lane.fixed;
        z = c.s;
        ry = Math.PI / 2;
      }
      place(i, x, z, ry);
    }
    body.instanceMatrix.needsUpdate = true;
    cab.instanceMatrix.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
  }

  update(0, 0, 0);
  return {
    meshes: [body, cab, lights],
    material: lightMat,
    count: cars.length,
    update,
    dispose() {
      bodyGeo.dispose();
      cabGeo.dispose();
      bothLights.dispose();
      bodyMat.dispose();
      cabMat.dispose();
      lightMat.dispose();
      body.dispose();
      cab.dispose();
      lights.dispose();
    },
  };
}

/* ---------- infrastructure: constants, instancing helpers, spatial hash ---------- */

const NL = String.fromCharCode(10);
const HALF = 1000;
const PITCH = 64;
const ROAD_HW = 7;
const MAIN_HW = 22;
const PLAZA_R = 90;
const PARK = { x0: -441, x1: -135, z0: 135, z1: 441 };
const LAKE = { x: -285, z: 290, rx: 92, rz: 60 };

// Next-gen anime architectural facade shader v3 (100% ANGLE/D3D11 NaN-safe, exact integer floor bands)
const FACADE_GLSL = [
  'vec3 fcHN = vec3(vWN.x, 0.0, vWN.z);',
  'float fcHLen = length(fcHN);',
  'float fcSide = smoothstep(0.32, 0.62, fcHLen);',
  'vec2 fcDir = fcHLen > 1e-4 ? (fcHN.xz / fcHLen) : vec2(1.0, 0.0);',
  'float fcU = dot(vWP.xz, vec2(-fcDir.y, fcDir.x));',
  'float fcY = max(vWP.y - uBaseY, 0.0);',
  'float fcBldH = fcHash(floor(vInstXZ * 0.15) + vec2(7.3, 19.1));',
  'float fcFloors = max(vFacadeMeta.x, 1.0);',
  'float fcStyleId = floor(vFacadeMeta.y + 0.5);',
  'float fcBayW = max(vFacadeMeta.z, 1.8);',
  'float fcWarmK = clamp(vFacadeMeta.w, 0.0, 1.0);',
  'float fcLobby = smoothstep(10.85, 10.40, fcY);',
  'float fcNormY = mix(clamp(vNormY, 0.0, 1.0), clamp((vNormY - 0.04) / 0.82, 0.0, 1.0), fcLobby);',
  'float fcRoofCap = (1.0 - fcLobby) * step(0.999, vNormY);',
  'float floorRow = fcNormY * fcFloors;',
  'float fcBayU = mix(fcBayW, max(fcBayW * 1.18, 3.8), fcLobby);',
  'vec2 fcQ = vec2(fcU / fcBayU, floorRow);',
  'vec2 fcC = floor(fcQ);',
  'vec2 fcF = fract(fcQ);',
  'float fcAA = clamp(max(fwidth(fcQ.x), fwidth(fcQ.y)) * 1.85, 0.0, 1.0);',
  'float isS1 = step(0.5, fcStyleId) * step(fcStyleId, 1.5);',
  'float isS2 = step(1.5, fcStyleId) * step(fcStyleId, 2.5);',
  'float isS3 = step(2.5, fcStyleId) * step(fcStyleId, 3.5);',
  'float isS4 = step(3.5, fcStyleId) * step(fcStyleId, 4.5);',
  'float isS5 = step(4.5, fcStyleId);',
  'float fcMulX = 0.19;',
  'fcMulX = mix(fcMulX, 0.055, isS1);',
  'fcMulX = mix(fcMulX, 0.21, isS2);',
  'fcMulX = mix(fcMulX, 0.14, isS3);',
  'fcMulX = mix(fcMulX, 0.11, isS4);',
  'fcMulX = mix(fcMulX, 0.065, isS5);',
  'float fcSpanLo = 0.21;',
  'fcSpanLo = mix(fcSpanLo, 0.09, isS1);',
  'fcSpanLo = mix(fcSpanLo, 0.20, isS2);',
  'fcSpanLo = mix(fcSpanLo, 0.18, isS3);',
  'fcSpanLo = mix(fcSpanLo, 0.12, isS4);',
  'fcSpanLo = mix(fcSpanLo, 0.24, isS5);',
  'float fcSpanHi = 0.83;',
  'fcSpanHi = mix(fcSpanHi, 0.92, isS1);',
  'fcSpanHi = mix(fcSpanHi, 0.84, isS2);',
  'fcSpanHi = mix(fcSpanHi, 0.86, isS3);',
  'fcSpanHi = mix(fcSpanHi, 0.89, isS4);',
  'fcSpanHi = mix(fcSpanHi, 0.82, isS5);',
  'fcMulX = mix(fcMulX, 0.075, fcLobby);',
  'fcSpanLo = mix(fcSpanLo, 0.06, fcLobby);',
  'fcSpanHi = mix(fcSpanHi, 0.91, fcLobby);',
  'float fcVertMul = max(step(fcF.x, fcMulX), step(1.0 - fcMulX, fcF.x));',
  'float fcArchCorner = isS2 * (1.0 - fcLobby) * step(0.68, fcF.y) * step(0.32, abs(fcF.x - 0.5) * 1.45 + max(fcF.y - 0.68, 0.0) * 1.15);',
  'float fcTimberSlat = isS3 * step(0.76, sin(fcF.x * 25.1327)) * (1.0 - fcAA) * 0.62;',
  'float fcHorzSpan = max(step(fcF.y, fcSpanLo), step(fcSpanHi, fcF.y));',
  'float fcTransom = (step(abs(fcF.y - 0.66), 0.022) * (1.0 - fcLobby) + step(abs(fcF.y - 0.46), 0.022) * fcLobby) * (1.0 - fcAA) * (0.65 - isS1 * 0.35 + isS4 * 0.25);',
  'float fcFrame = clamp(max(max(fcVertMul, fcHorzSpan), fcArchCorner), 0.0, 1.0);',
  'float fcGlass = (1.0 - fcFrame) * (1.0 - fcRoofCap) * fcSide * (1.0 - fcAA * 0.85);',
  'float fcFaceSeed = dot(floor(fcDir * 4.0 + 0.5), vec2(17.0, 31.0));',
  'vec2 fcRoomCell = vec2(floor(fcC.x * 0.5), fcC.y);',
  'float fcRoomH = fcHash(fcRoomCell + vec2(fcFaceSeed, fcBldH * 53.0));',
  'float fcWinH = fcHash(fcC + vec2(fcFaceSeed + 5.0, fcBldH * 29.0));',
  'float fcOcc = mix(fcRoomH, fcWinH, 0.35);',
  'float fcLitThresh = mix(0.54, 0.42, step(0.5, fcBldH));',
  'float fcLit = clamp(step(fcLitThresh, fcOcc) * (1.0 - fcRoofCap) + fcLobby * 0.92, 0.0, 1.0);',
  'float fcBlindDrop = 0.64 + fract(fcWinH * 13.7) * 0.26;',
  'float fcBlind = step(fcBlindDrop, fcF.y) * (1.0 - fcLobby) * (1.0 - fcAA) * (1.0 - isS3 * 0.6);',
  'float fcDepthGrad = mix(0.68, 1.08, smoothstep(0.12, 0.86, fcF.y));',
  'float fcBaseAO = mix(0.80, 1.06, smoothstep(0.0, 0.65, fcNormY));',
  'float fcSpandrelAO = mix(0.80, 1.0, smoothstep(fcSpanHi, fcSpanHi - 0.14, fcF.y));',
  'vec3 fcViewRaw = cameraPosition - vWP;',
  'vec3 fcV = length(fcViewRaw) > 1e-5 ? normalize(fcViewRaw) : vec3(0.0, 0.0, 1.0);',
  'float fcNdotV = clamp(abs(dot(vWN, fcV)), 0.0, 1.0);',
  'float fcFresnel = pow(max(1.0 - fcNdotV, 0.0001), 3.0);',
  'vec3 fcR = reflect(-fcV, vWN);',
  'float fcRy = clamp(fcR.y * 0.5 + 0.5, 0.0, 1.0);',
  'float fcDusk = sin(clamp(uNight, 0.0, 1.0) * 3.14159);',
  'float fcDay = 1.0 - clamp(uNight, 0.0, 1.0);',
  'vec3 fcSkyDay = mix(vec3(0.86, 0.96, 1.0), vec3(0.18, 0.58, 0.96), pow(max(fcRy, 0.0001), 0.72));',
  'vec3 fcSkyDusk = mix(vec3(1.0, 0.66, 0.42), vec3(0.28, 0.34, 0.68), pow(max(fcRy, 0.0001), 0.85));',
  'vec3 fcSkyNight = mix(vec3(0.09, 0.20, 0.44), vec3(0.02, 0.05, 0.14), pow(max(fcRy, 0.0001), 0.75));',
  'vec3 fcSkyRefl = mix(fcSkyDay, fcSkyNight, clamp(uNight, 0.0, 1.0));',
  'fcSkyRefl = mix(fcSkyRefl, fcSkyDusk, fcDusk * 0.78);',
  'vec3 fcSunDir = vec3(0.6752, 0.5524, 0.4910);',
  'float fcSunGlint = pow(max(dot(fcR, fcSunDir), 0.0001), 24.0) * (fcDay * 0.85 + fcDusk * 0.65);',
  'vec3 fcBaseCol = diffuseColor.rgb;',
  'vec3 fcMulCol = mix(vec3(0.08, 0.10, 0.15), fcBaseCol * 0.32, 0.35);',
  'fcMulCol = mix(fcMulCol, vec3(0.18, 0.11, 0.07), isS3 * 0.75);',
  'fcMulCol = mix(fcMulCol, vec3(0.88, 0.84, 0.78), isS4 * 0.45);',
  'vec3 fcSpanCol = mix(fcBaseCol * 0.84, vec3(0.90, 0.92, 0.96), 0.24);',
  'fcSpanCol = mix(fcSpanCol, fcBaseCol * 0.62, isS5 * 0.65);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.24, 0.16, 0.11), isS3 * 0.58);',
  'vec3 fcPaneCol = fcBaseCol * mix(0.46, 0.78, fcDepthGrad) * mix(1.0, 0.78, fcBlind);',
  'vec3 fcShopInterior = mix(vec3(0.26, 0.21, 0.17), vec3(0.96, 0.78, 0.48), smoothstep(0.10, 0.74, fcF.y) * 0.70);',
  'fcPaneCol = mix(fcPaneCol, fcShopInterior, fcLobby * 0.72);',
  'float fcReflMix = mix(0.32, 0.52, isS1) * (1.0 - isS3 * 0.45);',
  'fcPaneCol = mix(fcPaneCol, fcSkyRefl * 0.95, (fcReflMix + 0.46 * fcFresnel) * (0.45 + 0.55 * fcDay) * (1.0 - fcLobby * 0.48));',
  'vec3 fcWallCol = fcPaneCol;',
  'fcWallCol = mix(fcWallCol, fcSpanCol, clamp(fcHorzSpan + fcArchCorner + fcRoofCap, 0.0, 1.0) * (1.0 - fcAA * 0.65));',
  'fcWallCol = mix(fcWallCol, fcMulCol, clamp(fcVertMul + fcTransom + fcTimberSlat, 0.0, 1.0) * (1.0 - fcAA * 0.8));',
  'fcWallCol *= fcBaseAO * mix(1.0, fcSpandrelAO, fcGlass);',
  'vec3 fcRoofCol = mix(vec3(0.22, 0.26, 0.34), fcBaseCol * 0.52, 0.35);',
  'diffuseColor.rgb = mix(fcRoofCol, fcWallCol, fcSide);',
  'roughnessFactor = mix(0.56, mix(mix(0.44, 0.22, isS1), mix(0.16, 0.08, isS1), fcGlass), fcSide);',
  'metalnessFactor = mix(0.22, mix(mix(0.20, 0.54, isS1), mix(0.58, 0.82, isS1), fcGlass), fcSide);',
  'float fcHueR = fract(fcRoomH * 11.3 + fcBldH * 3.1);',
  'vec3 fcWarmWin = mix(vec3(1.00, 0.78, 0.42), vec3(1.00, 0.89, 0.66), fcHueR);',
  'vec3 fcCoolWin = fcHueR < 0.55 ? vec3(0.62, 0.88, 1.00) : (fcHueR < 0.85 ? vec3(1.00, 0.82, 0.50) : vec3(1.00, 0.62, 0.86));',
  'vec3 fcNightCol = mix(fcCoolWin, fcWarmWin, clamp(fcWarmK + isS3 * 0.45, 0.0, 1.0));',
  'vec3 fcLobbyCol = mix(vec3(1.00, 0.82, 0.48), vec3(1.00, 0.92, 0.72), fract(fcWinH * 5.3));',
  'vec3 fcWinGlow = mix(fcNightCol, fcLobbyCol, fcLobby);',
  'float fcWinInt = fcLit * fcGlass * mix(0.62, 1.18, fcDepthGrad) * mix(1.0, 0.55, fcBlind) * (1.0 - fcTimberSlat * 0.55);',
  'float fcFarGlow = 0.20 * fcAA * fcSide * (1.0 - fcRoofCap) * (0.65 + 0.35 * fcBldH);',
  'float fcLobbyDay = fcLobby * fcGlass * 0.46 * fcDay;',
  'float fcNightK = smoothstep(0.08, 0.95, uNight);',
  'float fcMediaStrip = isS5 * fcHorzSpan * step(abs(fcF.y - 0.12), 0.032) * (1.0 - fcAA) * fcSide * (0.35 + 0.95 * fcNightK);',
  'vec3 fcSheen = (fcSkyRefl * (0.14 + 0.32 * fcFresnel) + vec3(1.0, 0.92, 0.74) * fcSunGlint * 0.55) * fcGlass * (0.28 + 0.72 * fcDay);',
  'vec3 fcNightRim = vec3(0.22, 0.46, 0.82) * fcFresnel * fcSide * fcNightK * 0.22;',
  'vec3 fcEmis = fcWinGlow * (fcWinInt + fcFarGlow) * (fcNightK * 1.48 + fcDusk * 0.28) + fcLobbyCol * fcLobbyDay + fcSheen + fcNightRim + fcBaseCol * fcMediaStrip * 0.85;',
  'totalEmissiveRadiance += clamp(fcEmis, vec3(0.0), vec3(2.35));',
].join(NL);

// Writes a Y-rotated TRS matrix straight into an InstancedMesh buffer (no Matrix4 allocs)
function putInst(im, i, x, y, z, sx, sy, sz, ry) {
  const a = im.instanceMatrix.array;
  const o = i * 16;
  const c = Math.cos(ry), s = Math.sin(ry);
  a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0;
  a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
  a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}

function makeInst(T, geo, mat, n, withColor) {
  const im = new T.InstancedMesh(geo, mat, Math.max(1, n));
  if (withColor) im.setColorAt(0, new T.Color(1, 1, 1));
  im.count = 0;
  im.castShadow = false;
  im.receiveShadow = false;
  im.frustumCulled = false;
  return im;
}

// Spatial hash: cell -> flat number list (stride values per entry)
function makeHash(stride) {
  const map = new Map();
  const key = (i, j) => (i + 4096) * 8192 + (j + 4096);
  function addCell(i, j, vals) {
    const k = key(i, j);
    let a = map.get(k);
    if (!a) { a = []; map.set(k, a); }
    for (let q = 0; q < vals.length; q++) a.push(vals[q]);
  }
  return {
    stride,
    addCell,
    add(x, z, vals) { addCell(Math.floor(x / CELL), Math.floor(z / CELL), vals); },
    cell(i, j) { return map.get(key(i, j)); },
    size() { return map.size; },
  };
}

// O(1) AABB collision through the spatial hash (3x3 cells around the player, exact tower height aware)
function createColliderGrid() {
  const grid = makeHash(1);
  const x0 = [], x1 = [], z0 = [], z1 = [], hTop = [], seen = [];
  let stamp = 0;
  const footprints = [];
  function add(ax, az, bx, bz, tower = null, topH = Infinity) {
    const id = x0.length;
    footprints.push(tower);
    const exactH = tower ? (tower.floors === 1 ? PODIUM_1F_H : (tower.floors === 2 ? PODIUM_2F_H : tower.h)) : topH;
    x0.push(ax); x1.push(bx); z0.push(az); z1.push(bz); hTop.push(exactH); seen.push(0);
    const i0 = Math.floor(ax / CELL), i1 = Math.floor(bx / CELL);
    const j0 = Math.floor(az / CELL), j1 = Math.floor(bz / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) grid.addCell(i, j, [id]);
  }
  function resolve(pos, ox, oz, rad, airborne, oy = 0) {
    const lx = pos.x - ox, lz = pos.z - oz, ly = pos.y - oy;
    if (lx * lx + lz * lz > (HALF + 100) * (HALF + 100)) return;
    const ci = Math.floor(lx / CELL), cj = Math.floor(lz / CELL);
    stamp++;
    let dx = 0, dz = 0;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const list = grid.cell(ci + a, cj + b);
        if (!list) continue;
        for (let q = 0; q < list.length; q++) {
          const id = list[q];
          if (seen[id] === stamp) continue;
          seen[id] = stamp;
          if (ly > hTop[id] + 0.15) continue;
          if (!airborne && footprints[id]?.room) continue;
          const cx = lx + dx, cz = lz + dz;
          const qx = Math.max(x0[id], Math.min(cx, x1[id]));
          const qz = Math.max(z0[id], Math.min(cz, z1[id]));
          const ex = cx - qx, ez = cz - qz;
          const d2 = ex * ex + ez * ez;
          if (d2 >= rad * rad) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2), push = rad - d;
            dx += (ex / d) * push;
            dz += (ez / d) * push;
          } else {
            const pl = cx - x0[id], pr = x1[id] - cx, pb = cz - z0[id], pf = z1[id] - cz;
            const m = Math.min(pl, pr, pb, pf);
            if (m === pl) dx -= pl + rad;
            else if (m === pr) dx += pr + rad;
            else if (m === pb) dz -= pb + rad;
            else dz += pf + rad;
          }
        }
      }
    }
    pos.x += dx;
    pos.z += dz;
  }
  return { add, resolve, count: () => x0.length, cells: () => grid.size(), heightAt: (id) => hTop[id] };
}

/* ---------- procedural architectural geometry primitives (0 NaNs, outward normals) ---------- */

// Extrudes a convex 2D polygon (CCW from +Y) with optional taper & slanted top surface
function makePrismGeo(T, ptsBot, ptsTop, yBot, yTopFn) {
  const n = ptsBot.length;
  const pos = [];
  const nor = [];
  const uv = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, u0, v0, u1, v1, u2, v2) => {
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-7) { nx /= len; ny /= len; nz /= len; }
    else { nx = 0; ny = 1; nz = 0; }
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(u0, v0, u1, v1, u2, v2);
  };
  let cxB = 0, czB = 0, cxT = 0, czT = 0;
  for (let i = 0; i < n; i++) {
    cxB += ptsBot[i][0]; czB += ptsBot[i][1];
    cxT += ptsTop[i][0]; czT += ptsTop[i][1];
  }
  cxB /= n; czB /= n; cxT /= n; czT /= n;
  const cyT = yTopFn(cxT, czT);

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const b0 = ptsBot[i], b1 = ptsBot[j];
    const t0 = ptsTop[i], t1 = ptsTop[j];
    const y0 = yTopFn(t0[0], t0[1]);
    const y1 = yTopFn(t1[0], t1[1]);
    const u0 = i / n, u1 = (i + 1) / n;
    // Side quad (two outward triangles)
    pushTri(b0[0], yBot, b0[1], b1[0], yBot, b1[1], t1[0], y1, t1[1], u0, 0, u1, 0, u1, 1);
    pushTri(b0[0], yBot, b0[1], t1[0], y1, t1[1], t0[0], y0, t0[1], u0, 0, u1, 1, u0, 1);
    // Top cap
    pushTri(cxT, cyT, czT, t0[0], y0, t0[1], t1[0], y1, t1[1], 0.5, 0.5, t0[0] + 0.5, t0[1] + 0.5, t1[0] + 0.5, t1[1] + 0.5);
    // Bottom cap
    pushTri(cxB, yBot, czB, b1[0], yBot, b1[1], b0[0], yBot, b0[1], 0.5, 0.5, b1[0] + 0.5, b1[1] + 0.5, b0[0] + 0.5, b0[1] + 0.5);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}

function chamferPoly(hw, hd, ch) {
  const c = Math.min(ch, hw * 0.45, hd * 0.45);
  return [
    [hw, hd - c], [hw, -(hd - c)],
    [hw - c, -hd], [-(hw - c), -hd],
    [-hw, -(hd - c)], [-hw, hd - c],
    [-(hw - c), hd], [hw - c, hd],
  ];
}

// Type A — Tiered Glass Curtain-Wall Megatower (unit 1x1x1, y: 0..1 + crown/masts; physical slabs added per floor!)
function createArchAGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.32, 1, 1, 6);

  const facadeParts = [
    { geo: box, pos: [0, 0.39, 0], scale: [0.90, 0.78, 0.90] },
    { geo: box, pos: [0, 0.89, 0], scale: [0.74, 0.22, 0.74] },
    { geo: box, pos: [0, 1.028, 0], scale: [0.42, 0.056, 0.42] },
  ];

  const frameParts = [];
  // Protruding vertical structural mullion fins on all 4 faces (lower + mid tiers)
  const finOffsets = [-0.28, 0.0, 0.28];
  for (let i = 0; i < finOffsets.length; i++) {
    const f = finOffsets[i];
    frameParts.push({ geo: box, pos: [f, 0.39, 0.468], scale: [0.028, 0.78, 0.048] });
    frameParts.push({ geo: box, pos: [f, 0.39, -0.468], scale: [0.028, 0.78, 0.048] });
    frameParts.push({ geo: box, pos: [0.468, 0.39, f], scale: [0.048, 0.78, 0.028] });
    frameParts.push({ geo: box, pos: [-0.468, 0.39, f], scale: [0.048, 0.78, 0.028] });
  }
  // Corner piers on lower shaft & upper setback
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      frameParts.push({ geo: box, pos: [sx * 0.462, 0.39, sz * 0.462], scale: [0.062, 0.78, 0.062] });
      frameParts.push({ geo: box, pos: [sx * 0.382, 0.89, sz * 0.382], scale: [0.048, 0.22, 0.048] });
    }
  }
  // Upper setback center fins
  frameParts.push({ geo: box, pos: [0, 0.89, 0.386], scale: [0.026, 0.22, 0.042] });
  frameParts.push({ geo: box, pos: [0, 0.89, -0.386], scale: [0.026, 0.22, 0.042] });
  frameParts.push({ geo: box, pos: [0.386, 0.89, 0], scale: [0.042, 0.22, 0.026] });
  frameParts.push({ geo: box, pos: [-0.386, 0.89, 0], scale: [0.042, 0.22, 0.026] });
  // Framed illuminated rooftop crown ring (4 perimeter beams + corner brackets above y = 1.0)
  frameParts.push({ geo: box, pos: [0, 1.052, 0.365], scale: [0.76, 0.022, 0.042] });
  frameParts.push({ geo: box, pos: [0, 1.052, -0.365], scale: [0.76, 0.022, 0.042] });
  frameParts.push({ geo: box, pos: [0.365, 1.052, 0], scale: [0.042, 0.022, 0.76] });
  frameParts.push({ geo: box, pos: [-0.365, 1.052, 0], scale: [0.042, 0.022, 0.76] });
  for (const sx of [-0.36, 0.36]) {
    for (const sz of [-0.36, 0.36]) {
      frameParts.push({ geo: box, pos: [sx, 1.028, sz], scale: [0.045, 0.065, 0.045] });
    }
  }
  // Twin tapered spire masts + crossbar
  frameParts.push({ geo: cyl, pos: [-0.15, 1.125, 0], scale: [0.022, 0.16, 0.022] });
  frameParts.push({ geo: cyl, pos: [0.15, 1.125, 0], scale: [0.022, 0.16, 0.022] });
  frameParts.push({ geo: box, pos: [0, 1.095, 0], scale: [0.32, 0.012, 0.016] });

  const facade = mergeStaticParts(T, facadeParts, false);
  const frame = mergeStaticParts(T, frameParts, false);
  box.dispose();
  cyl.dispose();
  return { facade, frame };
}

// Type B — Angled / Chamfered Futuristic Monolith (clean full-height shaft + sculpted crown fins, no stretched mid-slabs)
function createArchBGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const pLower = chamferPoly(0.472, 0.472, 0.155);
  const pTop = chamferPoly(0.442, 0.442, 0.148);

  const gShaft = makePrismGeo(T, pLower, pTop, 0.0, () => 1.00);
  const pCrown = chamferPoly(0.415, 0.415, 0.14);
  const gCrown = makePrismGeo(T, pCrown, pCrown, 1.00, (_x, z) => 1.035 + Math.max(z, -0.35) * 0.09);
  const facade = mergeStaticParts(T, [
    { geo: gShaft },
    { geo: gCrown },
  ], false);
  gShaft.dispose();
  gCrown.dispose();

  // Structural exoskeleton corner ribs & angled rooftop crown fins (above y = 1.0)
  const frameParts = [];
  const corners = [
    [0.412, 0.412, Math.PI * 0.25],
    [-0.412, 0.412, -Math.PI * 0.25],
    [-0.412, -0.412, Math.PI * 0.25],
    [0.412, -0.412, -Math.PI * 0.25],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz, ang] = corners[i];
    frameParts.push({ geo: box, pos: [cx, 0.50, cz], scale: [0.056, 1.00, 0.042], rot: [0, ang, 0] });
  }
  // Angled architectural crown fin rising along the roof peak
  frameParts.push({ geo: box, pos: [0, 1.06, 0.28], scale: [0.56, 0.056, 0.052] });
  frameParts.push({ geo: box, pos: [0, 1.045, 0.0], scale: [0.05, 0.048, 0.72], rot: [-0.09, 0, 0] });
  frameParts.push({ geo: box, pos: [-0.22, 1.035, 0.0], scale: [0.036, 0.036, 0.68], rot: [-0.09, 0, 0] });
  frameParts.push({ geo: box, pos: [0.22, 1.035, 0.0], scale: [0.036, 0.036, 0.68], rot: [-0.09, 0, 0] });

  const frame = mergeStaticParts(T, frameParts, false);
  box.dispose();
  return { facade, frame };
}

// Type C — Stepped Sky-Garden Luxury Tower (3 stepped setbacks + vertical piers + rooftop sky-pergola & terrace greenery)
function createArchCGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);

  const facadeParts = [
    { geo: box, pos: [0.0, 0.225, 0.0], scale: [0.92, 0.45, 0.92] },
    { geo: box, pos: [-0.05, 0.605, -0.05], scale: [0.76, 0.31, 0.76] },
    { geo: box, pos: [-0.09, 0.88, -0.09], scale: [0.54, 0.24, 0.54] },
  ];

  // Vertical corner piers + summit sky-pergola crown (mid-shaft horizontal balcony slabs are placed per true floor!)
  const trimParts = [];
  for (const sx of [-0.455, 0.455]) {
    for (const sz of [-0.455, 0.455]) {
      trimParts.push({ geo: box, pos: [sx, 0.225, sz], scale: [0.082, 0.45, 0.082] });
    }
  }
  for (const sx of [-0.425, 0.325]) {
    for (const sz of [-0.425, 0.325]) {
      trimParts.push({ geo: box, pos: [sx, 0.605, sz], scale: [0.072, 0.31, 0.072] });
    }
  }
  for (const sx of [-0.355, 0.175]) {
    for (const sz of [-0.355, 0.175]) {
      trimParts.push({ geo: box, pos: [sx, 0.88, sz], scale: [0.062, 0.24, 0.062] });
      trimParts.push({ geo: box, pos: [sx, 1.03, sz], scale: [0.042, 0.055, 0.042] });
    }
  }
  // Pergola crossbeams at summit (above y = 1.0)
  for (const off of [-0.24, -0.09, 0.06]) {
    trimParts.push({ geo: box, pos: [off, 1.055, -0.09], scale: [0.032, 0.012, 0.58] });
    trimParts.push({ geo: box, pos: [-0.09, 1.055, off], scale: [0.58, 0.012, 0.032] });
  }

  // Lush sky-garden terrace greenery clusters on Tier 1, Tier 2 & Summit terraces
  const puff = new T.IcosahedronGeometry(1, 0);
  const gardenParts = [
    { geo: puff, pos: [0.40, 0.472, 0.36], scale: [0.105, 0.034, 0.105] },
    { geo: puff, pos: [0.41, 0.470, 0.05], scale: [0.088, 0.026, 0.16] },
    { geo: puff, pos: [0.06, 0.472, 0.41], scale: [0.16, 0.028, 0.088] },
    { geo: puff, pos: [-0.24, 0.468, 0.41], scale: [0.12, 0.024, 0.082] },
    { geo: puff, pos: [0.27, 0.780, 0.25], scale: [0.095, 0.030, 0.095] },
    { geo: puff, pos: [0.27, 0.778, -0.04], scale: [0.078, 0.024, 0.14] },
    { geo: puff, pos: [-0.04, 0.778, 0.27], scale: [0.14, 0.024, 0.078] },
    { geo: puff, pos: [-0.09, 1.028, -0.09], scale: [0.22, 0.026, 0.22] },
    { geo: puff, pos: [0.04, 1.032, 0.04], scale: [0.10, 0.028, 0.10] },
  ];

  const facade = mergeStaticParts(T, facadeParts, false);
  const trim = mergeStaticParts(T, trimParts, false);
  const garden = mergeStaticParts(T, gardenParts, false);
  const gNorm = garden.attributes.normal;
  for (let i = 0; i < gNorm.count; i++) {
    const nx = gNorm.getX(i) * 0.65;
    const ny = gNorm.getY(i) * 0.65 + 0.35;
    const nz = gNorm.getZ(i) * 0.65;
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-5) gNorm.setXYZ(i, nx / l, ny / l, nz / l);
  }
  gNorm.needsUpdate = true;
  box.dispose();
  puff.dispose();
  return { facade, trim, garden };
}

// Type D — Twin-Core / Faceted Spire Hero Tower (twin cores + crown fins + needle spire; no stretched mid-shaft slabs)
function createArchDGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.18, 1, 1, 6);
  const torus = new T.TorusGeometry(1, 0.12, 4, 12).rotateX(Math.PI / 2);

  const pWing = chamferPoly(0.215, 0.43, 0.085);
  const gWing = makePrismGeo(T, pWing, pWing, 0.0, () => 1.00);
  const pPinBot = chamferPoly(0.27, 0.27, 0.09);
  const pPinTop = chamferPoly(0.16, 0.16, 0.055);
  const gPinnacle = makePrismGeo(T, pPinBot, pPinTop, 0.94, () => 1.055);

  const facade = mergeStaticParts(T, [
    { geo: gWing, pos: [-0.265, 0, 0] },
    { geo: gWing, pos: [0.265, 0, 0] },
    { geo: box, pos: [0, 0.49, 0], scale: [0.22, 0.98, 0.56] },
    { geo: gPinnacle },
  ], false);
  gWing.dispose();
  gPinnacle.dispose();

  const frameParts = [
    // Twin vertical architectural spine fins hugging the central notch
    { geo: box, pos: [-0.075, 0.50, 0.425], scale: [0.038, 1.00, 0.052] },
    { geo: box, pos: [0.075, 0.50, 0.425], scale: [0.038, 1.00, 0.052] },
    { geo: box, pos: [-0.075, 0.50, -0.425], scale: [0.038, 1.00, 0.052] },
    { geo: box, pos: [0.075, 0.50, -0.425], scale: [0.038, 1.00, 0.052] },
    // Outer twin-core side ribs
    { geo: box, pos: [-0.482, 0.50, 0], scale: [0.038, 1.00, 0.22] },
    { geo: box, pos: [0.482, 0.50, 0], scale: [0.038, 1.00, 0.22] },
    // 4 soaring sculpted crown fins framing the upper pinnacle (above y = 0.98)
    { geo: box, pos: [0, 1.025, 0.265], scale: [0.055, 0.14, 0.14], rot: [0.16, 0, 0] },
    { geo: box, pos: [0, 1.025, -0.265], scale: [0.055, 0.14, 0.14], rot: [-0.16, 0, 0] },
    { geo: box, pos: [0.265, 1.025, 0], scale: [0.14, 0.14, 0.055], rot: [0, 0, -0.16] },
    { geo: box, pos: [-0.265, 1.025, 0], scale: [0.14, 0.14, 0.055], rot: [0, 0, 0.16] },
    // Needle spire mast + twin telemetry collar rings
    { geo: cyl, pos: [0, 1.16, 0], scale: [0.036, 0.22, 0.036] },
    { geo: torus, pos: [0, 1.095, 0], scale: [0.095, 0.032, 0.095] },
    { geo: torus, pos: [0, 1.155, 0], scale: [0.065, 0.025, 0.065] },
  ];

  const frame = mergeStaticParts(T, frameParts, false);
  box.dispose();
  cyl.dispose();
  torus.dispose();
  return { facade, frame };
}

// Detailed Commercial Podium: chamfered granite plinth, recessed colonnade pillars, heavy cornice & entry awnings
function createPodiumGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const pPlinth = chamferPoly(0.51, 0.51, 0.06);
  const gPlinth = makePrismGeo(T, pPlinth, pPlinth, 0.0, () => 0.08);
  const pCornice = chamferPoly(0.525, 0.525, 0.065);
  const gCornice = makePrismGeo(T, pCornice, pCornice, 0.86, () => 0.945);
  const pParapet = chamferPoly(0.51, 0.51, 0.06);
  const gParapet = makePrismGeo(T, pParapet, pParapet, 0.945, () => 1.00);

  const COL_GRANITE = 0x525d6e;
  const COL_STONE = 0xe8e2d6;
  const COL_TRIM = 0xd3cbbd;
  const COL_STEEL = 0x2c3648;
  const COL_AWNING = 0x9bdbf5;

  const stoneParts = [
    { geo: gPlinth, color: COL_GRANITE },
    // Lower architrave frieze band
    { geo: box, pos: [0, 0.825, 0], scale: [1.01, 0.075, 1.01], color: COL_TRIM },
    // Sculpted overhanging cornice & roof parapet coping
    { geo: gCornice, color: COL_STONE },
    { geo: gParapet, color: COL_TRIM },
  ];

  // Heavy chamfered corner piers + wide-bay recessed colonnade columns on all 4 facades
  for (const sx of [-0.465, 0.465]) {
    for (const sz of [-0.465, 0.465]) {
      stoneParts.push({ geo: box, pos: [sx, 0.435, sz], scale: [0.095, 0.72, 0.095], color: COL_STONE });
    }
  }
  const colPos = [-0.20, 0.20];
  for (let i = 0; i < colPos.length; i++) {
    const c = colPos[i];
    stoneParts.push({ geo: box, pos: [c, 0.435, 0.478], scale: [0.056, 0.72, 0.064], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [c, 0.435, -0.478], scale: [0.056, 0.72, 0.064], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [0.478, 0.435, c], scale: [0.064, 0.72, 0.056], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [-0.478, 0.435, c], scale: [0.064, 0.72, 0.056], color: COL_STONE });
  }

  // Overhanging glass entry awning canopy + steel frame & tension tie-rods over central entrance (+Z / -Z)
  for (const sz of [-1, 1]) {
    const zMid = sz * 0.555;
    stoneParts.push({ geo: box, pos: [0, 0.485, zMid], scale: [0.44, 0.026, 0.115], color: COL_AWNING });
    stoneParts.push({ geo: box, pos: [0, 0.475, sz * 0.612], scale: [0.46, 0.036, 0.02], color: COL_STEEL });
    for (const sx of [-0.20, 0.20]) {
      stoneParts.push({ geo: box, pos: [sx, 0.472, zMid], scale: [0.022, 0.032, 0.12], color: COL_STEEL });
      stoneParts.push({
        geo: box,
        pos: [sx, 0.55, sz * 0.545],
        scale: [0.014, 0.014, 0.15],
        rot: [sz * 0.65, 0, 0],
        color: COL_STEEL,
      });
    }
  }

  const shell = mergeStaticParts(T, stoneParts, true);
  // Recessed double-height glazed commercial shopfront core behind the colonnade pillars (uses facadeMat!)
  const storefront = new T.BoxGeometry(0.91, 0.82, 0.91).translate(0, 0.45, 0);

  gPlinth.dispose();
  gCornice.dispose();
  gParapet.dispose();
  box.dispose();
  return { shell, storefront };
}

// Upgraded Skybridge: structural chamfered girder + arched overhead ribs + curved glass tunnel
function createSkybridgeGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);

  // Structural deck + side guard rails + 7 arched steel rib frames along X in [-0.5..+0.5]
  const structParts = [
    { geo: box, pos: [0, -0.38, 0], scale: [1.0, 0.24, 1.04] },
    { geo: box, pos: [0, -0.52, 0], scale: [1.0, 0.10, 0.80] },
    { geo: box, pos: [0, -0.18, 0.49], scale: [1.0, 0.16, 0.06] },
    { geo: box, pos: [0, -0.18, -0.49], scale: [1.0, 0.16, 0.06] },
    { geo: box, pos: [0, 0.48, 0], scale: [1.0, 0.07, 0.10] },
  ];
  const archXs = [-0.40, -0.20, 0.0, 0.20, 0.40];
  const segs = 5;
  for (let i = 0; i < archXs.length; i++) {
    const ax = archXs[i];
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI;
      const a1 = ((s + 1) / segs) * Math.PI;
      const am = (a0 + a1) * 0.5;
      const ry = -0.10 + Math.sin(am) * 0.58;
      const rz = Math.cos(am) * 0.49;
      const dz = Math.cos(a1) * 0.49 - Math.cos(a0) * 0.49;
      const dy = Math.sin(a1) * 0.58 - Math.sin(a0) * 0.58;
      const segLen = Math.hypot(dz, dy) + 0.025;
      const tilt = Math.atan2(dy, dz);
      structParts.push({
        geo: box,
        pos: [ax, ry, rz],
        scale: [0.024, 0.055, segLen],
        rot: [-tilt, 0, 0],
      });
    }
  }
  const structGeo = mergeStaticParts(T, structParts, false);

  // Arched half-cylinder glass enclosure running cleanly along X
  const archCyl = new T.CylinderGeometry(0.46, 0.46, 0.98, 12, 1, false, 0, Math.PI);
  archCyl.rotateZ(Math.PI / 2);
  archCyl.rotateX(-Math.PI / 2);
  archCyl.scale(1.0, 1.18, 1.0);
  archCyl.translate(0, -0.12, 0);
  const glassGeo = mergeStaticParts(T, [{ geo: archCyl }], false);

  archCyl.dispose();
  box.dispose();
  return { structGeo, glassGeo };
}

/* ---------- pulsing crimson aviation beacon + procedural facade v3 ---------- */

// Pulsing crimson aviation beacon material (staggered per-instance phase, NaN-safe)
function createBeaconMaterial(T) {
  const uniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
  const mat = new T.MeshBasicMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uniforms.uTime;
    s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', ['#include <common>', 'varying float vBPhase;'].join(NL))
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '#ifdef USE_INSTANCING',
        'vBPhase = fract(instanceMatrix[3].x * 0.037 + instanceMatrix[3].z * 0.053) * 6.28318;',
        '#else',
        'vBPhase = 0.0;',
        '#endif',
      ].join(NL));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'uniform float uTime;',
        'uniform float uNight;',
        'varying float vBPhase;',
      ].join(NL))
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        'float bWave = 0.5 + 0.5 * sin(uTime * 3.2 + vBPhase);',
        'float bPulse = 0.18 + 0.82 * pow(max(bWave, 0.0001), 4.0);',
        'float bVis = mix(0.28, 1.0, smoothstep(0.15, 0.75, uNight));',
        'diffuseColor.rgb = clamp(vec3(1.0, 0.14, 0.18) * (0.45 + bPulse * 2.1 * bVis), vec3(0.0), vec3(2.4));',
      ].join(NL));
  };
  mat.customProgramCacheKey = () => 'metro_beacon_v1';
  return { material: mat, uniforms };
}

// Procedural window facade v3: exact integer floor bands driven by per-instance aFacadeMeta
function createFacade(T, env, baseY) {
  const uniforms = { uNight: { value: 0 }, uBaseY: { value: baseY || 0 } };
  const mat = new T.MeshStandardMaterial({
    color: 0xffffff,
    metalness: env ? 0.62 : 0.25,
    roughness: env ? 0.16 : 0.36,
    envMap: env || null,
    envMapIntensity: 1.32,
  });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = uniforms.uNight;
    s.uniforms.uBaseY = uniforms.uBaseY;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', [
        '#include <common>',
        '#ifdef USE_INSTANCING',
        'attribute vec4 aFacadeMeta;',
        '#endif',
        'varying vec3 vWP;',
        'varying vec3 vWN;',
        'varying vec2 vInstXZ;',
        'varying float vNormY;',
        'varying vec4 vFacadeMeta;',
      ].join(NL))
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vNormY = position.y;',
        'vec3 fcN = normal;',
        '#ifdef USE_INSTANCING',
        'vFacadeMeta = aFacadeMeta;',
        'vec3 fcI0 = instanceMatrix[0].xyz;',
        'vec3 fcI1 = instanceMatrix[1].xyz;',
        'vec3 fcI2 = instanceMatrix[2].xyz;',
        'mat3 fcInvT = mat3(',
        '  fcI0 / max(dot(fcI0, fcI0), 1e-6),',
        '  fcI1 / max(dot(fcI1, fcI1), 1e-6),',
        '  fcI2 / max(dot(fcI2, fcI2), 1e-6)',
        ');',
        'fcN = fcInvT * fcN;',
        'vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;',
        'vInstXZ = instanceMatrix[3].xz;',
        '#else',
        'vFacadeMeta = vec4(4.0, 1.0, 3.2, 0.5);',
        'vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        'vInstXZ = vec2(0.0);',
        '#endif',
        'vec3 fcWN = mat3(modelMatrix) * fcN;',
        'vWN = length(fcWN) > 1e-5 ? normalize(fcWN) : vec3(0.0, 1.0, 0.0);',
      ].join(NL));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'uniform float uNight;',
        'uniform float uBaseY;',
        'varying vec3 vWP;',
        'varying vec3 vWN;',
        'varying vec2 vInstXZ;',
        'varying float vNormY;',
        'varying vec4 vFacadeMeta;',
        'float fcHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      ].join(NL))
      .replace('#include <emissivemap_fragment>', ['#include <emissivemap_fragment>', FACADE_GLSL].join(NL));
  };
  mat.customProgramCacheKey = () => 'metro_facade_v3';
  return { material: mat, uniforms };
}

/* ---------- district zoning: towers on a 64m block grid ---------- */

function insetLo(b) { return b * PITCH + (b === 0 ? MAIN_HW : ROAD_HW); }
function insetHi(b) { return (b + 1) * PITCH - (b === -1 ? MAIN_HW : ROAD_HW); }

function rectGap(x0, z0, x1, z1, cx, cz) {
  const nx = Math.max(x0, Math.min(cx, x1));
  const nz = Math.max(z0, Math.min(cz, z1));
  return Math.hypot(nx - cx, nz - cz);
}

// Sky bridges between neighbouring towers with floors >= 14, snapped to exact floor slab elevation
function planBridges(towers) {
  const bridges = [];
  for (let a = 0; a < towers.length && bridges.length < 16; a++) {
    const A = towers[a];
    if (A.r > 420 || A.floors < 14) continue;
    for (let b = a + 1; b < towers.length && bridges.length < 16; b++) {
      const B = towers[b];
      if (B.r > 420 || B.floors < 14) continue;
      const gapX = Math.abs(B.x - A.x) - (A.w + B.w) / 2;
      const gapZ = Math.abs(B.z - A.z) - (A.d + B.d) / 2;
      const minUpper = Math.min(A.upperFloors, B.upperFloors);
      const floorK = Math.max(4, Math.min(minUpper - 2, Math.round(minUpper * 0.55)));
      const y = PODIUM_2F_H + floorK * UPPER_FLOOR_H;
      if (Math.abs(B.z - A.z) < 10 && gapX > 8 && gapX < 40) {
        bridges.push({
          x: (A.x + B.x) / 2 + (B.x > A.x ? A.w - B.w : B.w - A.w) / 4,
          z: (A.z + B.z) / 2,
          sx: gapX + 4.4,
          sz: 6.2,
          len: gapX + 4.4,
          wid: 6.2,
          ry: 0,
          y,
          floorK,
          floorNum: floorK + 2,
        });
      } else if (Math.abs(B.x - A.x) < 10 && gapZ > 8 && gapZ < 40) {
        bridges.push({
          x: (A.x + B.x) / 2,
          z: (A.z + B.z) / 2 + (B.z > A.z ? A.d - B.d : B.d - A.d) / 4,
          sx: 6.2,
          sz: gapZ + 4.4,
          len: gapZ + 4.4,
          wid: 6.2,
          ry: Math.PI / 2,
          y,
          floorK,
          floorNum: floorK + 2,
        });
      }
    }
  }
  return bridges;
}

// Downtown core (tallest) -> mid ring -> low outer ring. Keeps = no-build circles (boss arena).
function planCity(rand, keeps) {
  const towers = [];
  for (let bi = -15; bi <= 14; bi++) {
    for (let bj = -15; bj <= 14; bj++) {
      const x0 = insetLo(bi), x1 = insetHi(bi), z0 = insetLo(bj), z1 = insetHi(bj);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const r = Math.hypot(cx, cz);
      if (r > 930) continue;
      if (rectGap(x0, z0, x1, z1, 0, 0) < PLAZA_R + 6) continue;
      if (x1 > PARK.x0 && x0 < PARK.x1 && z1 > PARK.z0 && z0 < PARK.z1) continue;
      if (cx > 860 && Math.abs(cz) < 360) continue;
      let blocked = false;
      for (let k = 0; k < keeps.length; k++) {
        if (rectGap(x0, z0, x1, z1, keeps[k].x, keeps[k].z) < keeps[k].r) blocked = true;
      }
      if (blocked) continue;
      let hMin, hMax, prob;
      if (r < 260) { hMin = 130; hMax = 300; prob = 0.98; }
      else if (r < 480) { hMin = 60; hMax = 170; prob = 0.94; }
      else if (r < 720) { hMin = 28; hMax = 90; prob = 0.86; }
      else { hMin = 12; hMax = 42; prob = 0.74; }
      if (rand() > prob) continue;
      const bw = x1 - x0, bd = z1 - z0;
      const w = bw * (0.6 + rand() * 0.34), d = bd * (0.6 + rand() * 0.34);
      const px = cx + (rand() - 0.5) * (bw - w) * 0.7;
      const pz = cz + (rand() - 0.5) * (bd - d) * 0.7;
      const h = hMin + (hMax - hMin) * Math.pow(rand(), 1.3);

      // Select architectural archetype (0=A Megatower, 1=B Chamfer Monolith, 2=C Sky-Garden, 3=D Twin-Core Hero)
      const ar = rand();
      let arch;
      if (r < 280 && h > 165) {
        arch = ar < 0.40 ? 3 : ar < 0.66 ? 0 : ar < 0.86 ? 1 : 2;
      } else if (r < 480) {
        arch = ar < 0.30 ? 0 : ar < 0.58 ? 1 : ar < 0.84 ? 2 : 3;
      } else {
        arch = ar < 0.32 ? 0 : ar < 0.58 ? 1 : ar < 0.94 ? 2 : 3;
      }
      const rotIdx = Math.floor(rand() * 4);
      const tint = Math.floor(rand() * 8);
      const gardenTint = Math.floor(rand() * 4);
      const signSeed = Math.floor(rand() * 10000);
      towers.push({
        index: towers.length,
        x: px, z: pz, w, d, h, r, arch, rotIdx, tint, gardenTint, signSeed,
        base: PODIUM_2F_H,
        pw: Math.min(bw, w + 6),
        pd: Math.min(bd, d + 6),
        sign: rand() < 0.65,
      });
    }
  }
  const brandStats = assignUniqueBrands(towers, SEED);
  return { towers, bridges: planBridges(towers), brandStats };
}

/* ---------- roads, street lamps, trees ---------- */

// Cuts the intervals of a road strip that fall inside no-build circles
function splitStrip(axis, fixed, from, to, keeps) {
  let segs = [[from, to]];
  for (let k = 0; k < keeps.length; k++) {
    const kp = keeps[k];
    const off = axis === 'z' ? fixed - kp.x : fixed - kp.z;
    const along = axis === 'z' ? kp.z : kp.x;
    if (Math.abs(off) >= kp.r) continue;
    const h = Math.sqrt(kp.r * kp.r - off * off);
    const g0 = along - h, g1 = along + h;
    const next = [];
    for (let q = 0; q < segs.length; q++) {
      const s = segs[q];
      if (g1 <= s[0] || g0 >= s[1]) { next.push(s); continue; }
      if (g0 > s[0]) next.push([s[0], g0]);
      if (g1 < s[1]) next.push([g1, s[1]]);
    }
    segs = next;
  }
  return segs;
}

// axis 'z' = strip runs along Z at x = fixed. k = 0 is the 44m main boulevard (E-W reaches the gate).
function planRoads(keeps) {
  const roads = [];
  for (let k = -15; k <= 15; k++) {
    const f = k * PITCH;
    const hw = k === 0 ? MAIN_HW : ROAD_HW;
    const L = Math.sqrt(Math.max(0, 992 * 992 - f * f));
    for (let ax = 0; ax < 2; ax++) {
      const axis = ax === 0 ? 'z' : 'x';
      const to = k === 0 && axis === 'x' ? 1004 : L;
      const segs = splitStrip(axis, f, -L, to, keeps);
      for (let q = 0; q < segs.length; q++) {
        if (segs[q][1] - segs[q][0] < 12) continue;
        roads.push({ axis, fixed: f, from: segs[q][0], to: segs[q][1], hw, main: k === 0 });
      }
    }
  }
  return roads;
}

// Lamps + trees go into spatial hashes so only nearby cells are streamed into the instance buffers
function planProps(roads, keeps, rand, towers) {
  const lamps = makeHash(3);
  const trees = makeHash(4);
  let nl = 0, nt = 0;
  const blocked = (x, z) => {
    const d2 = x * x + z * z;
    if (d2 < (PLAZA_R + 6) * (PLAZA_R + 6) || d2 > 985 * 985) return true;
    if (x > PARK.x0 && x < PARK.x1 && z > PARK.z0 && z < PARK.z1) return true;
    // Leave the lobby, windows and both approach paths clear of trees and lamp posts.
    for (const t of towers) {
      const dx = Math.abs(x - t.x), dz = Math.abs(z - t.z);
      if (dx < t.pw / 2 + 0.7 && dz < t.pd / 2 + (dx < 3.5 ? 4 : 0.7)) return true;
    }
    for (let k = 0; k < keeps.length; k++) {
      if (Math.hypot(x - keeps[k].x, z - keeps[k].z) < keeps[k].r) return true;
    }
    return false;
  };
  for (let r = 0; r < roads.length; r++) {
    const rd = roads[r];
    const step = rd.main ? 36 : 44;
    for (let s = Math.ceil(rd.from / step) * step; s < rd.to; s += step) {
      for (let side = -1; side <= 1; side += 2) {
        const lo = side * (rd.hw + 1.6);
        const lx = rd.axis === 'z' ? rd.fixed + lo : s;
        const lz = rd.axis === 'z' ? s : rd.fixed + lo;
        if (!blocked(lx, lz)) {
          const ry = rd.axis === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
          lamps.add(lx, lz, [lx, lz, ry]);
          nl++;
        }
        if (rand() < 0.5) {
          const to = side * (rd.hw + 4.8);
          const ts = s + step * 0.5;
          const tx = rd.axis === 'z' ? rd.fixed + to : ts;
          const tz = rd.axis === 'z' ? ts : rd.fixed + to;
          if (!blocked(tx, tz)) {
            trees.add(tx, tz, [tx, tz, 0.8 + rand() * 0.6, Math.floor(rand() * 4)]);
            nt++;
          }
        }
      }
    }
  }
  for (let x = PARK.x0 + 10; x < PARK.x1 - 6; x += 12) {
    for (let z = PARK.z0 + 10; z < PARK.z1 - 6; z += 12) {
      const tx = x + (rand() - 0.5) * 8, tz = z + (rand() - 0.5) * 8;
      const ex = (tx - LAKE.x) / (LAKE.rx + 8), ez = (tz - LAKE.z) / (LAKE.rz + 8);
      if (ex * ex + ez * ez < 1 || rand() < 0.18) continue;
      trees.add(tx, tz, [tx, tz, 1.0 + rand() * 0.8, Math.floor(rand() * 4)]);
      nt++;
    }
  }
  for (let z = -330; z <= 330; z += 20) {
    if (Math.abs(z) < 40) continue;
    trees.add(968, z, [968, z, 1.5, 1]);
    nt++;
  }
  return { lamps, trees, nl, nt };
}

/* ---------- static ground layer: paving, roads, plaza, park + lake, promenade, gate (9 draw calls) ---------- */

function buildStatic(T, M, keeps) {
  const G = {
    box: new T.BoxGeometry(1, 1, 1),
    cyl: new T.CylinderGeometry(1, 1, 1, 48),
    ring: new T.RingGeometry(0.97, 1, 64),
  };
  const S = { paving: [], asphalt: [], paint: [], grass: [], path: [], stone: [], steel: [], lake: [], neon: [] };
  const sb = (k, g, x, y, z, sx, sy, sz, rx, ry) => S[k].push({ geo: g, pos: [x, y, z], scale: [sx, sy, sz], rot: [rx || 0, ry || 0, 0] });

  // seawall skirt + city paving (one outline with bites carved around the village and boss arenas)
  const outline = new T.Shape();
  const NSEG = 256;
  for (let i = 0; i < NSEG; i++) {
    const a = (i / NSEG) * Math.PI * 2;
    let x = Math.cos(a) * 996, z = Math.sin(a) * 996;
    for (let k = 0; k < keeps.length; k++) {
      const kp = keeps[k];
      if (kp.pave) continue;
      const ex = x - kp.x, ez = z - kp.z, ed = Math.hypot(ex, ez);
      if (ed < kp.r) {
        const ux = x / 996, uz = z / 996;
        const b = ux * kp.x + uz * kp.z;
        const c = kp.x * kp.x + kp.z * kp.z - kp.r * kp.r;
        const disc = b * b - c;
        const t = disc > 0 ? b - Math.sqrt(disc) : 996;
        x = ux * Math.max(0, t);
        z = uz * Math.max(0, t);
      }
    }
    if (i === 0) outline.moveTo(x, -z);
    else outline.lineTo(x, -z);
  }
  outline.closePath();
  for (let k = 0; k < keeps.length; k++) {
    const kp = keeps[k];
    if (kp.pave || Math.hypot(kp.x, kp.z) + kp.r >= 996) continue;
    const hole = new T.Path();
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const hx = kp.x + Math.cos(a) * kp.r, hz = kp.z + Math.sin(a) * kp.r;
      if (i === 0) hole.moveTo(hx, -hz);
      else hole.lineTo(hx, -hz);
    }
    hole.closePath();
    outline.holes.push(hole);
  }
  const padGeo = new T.ShapeGeometry(outline, 1).rotateX(-Math.PI / 2);
  const wallGeo = new T.ExtrudeGeometry(outline, { depth: 6, bevelEnabled: false, curveSegments: 1 })
    .rotateX(-Math.PI / 2).translate(0, -6.04, 0);
  S.steel.push({ geo: wallGeo, pos: [0, 0, 0] });
  S.paving.push({ geo: padGeo, pos: [0, 0.010, 0] });

  // road grid: flush asphalt strips (top y = 0.015), lane paint (top y = 0.021) — zero ankle clipping
  const roads = planRoads(keeps);
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const zr = r.axis === 'z';
    const len = r.to - r.from, mid = (r.from + r.to) / 2;
    const cx = zr ? r.fixed : mid, cz = zr ? mid : r.fixed;
    sb('asphalt', G.box, cx, -0.020, cz, zr ? r.hw * 2 : len, 0.070, zr ? len : r.hw * 2);
    const lines = r.main ? [-14.7, -7.3, 0, 7.3, 14.7] : [0];
    for (let q = 0; q < lines.length; q++) {
      sb('paint', G.box, zr ? cx + lines[q] : cx, 0.018, zr ? cz : cz + lines[q], zr ? 0.32 : len, 0.006, zr ? len : 0.32);
    }
  }

  // downtown plaza (flush top y = 0.024..0.035, strictly monotonic Y & polygonOffset -> zero z-fight & zero ankle clip)
  sb('stone', G.cyl, 0, -0.016, 0, PLAZA_R, 0.080, PLAZA_R);
  sb('path', G.cyl, 0, -0.011, 0, 62, 0.080, 62);
  // Concentric dark-slate architectural inlay rings & glowing cyan rings (0 extra DC)
  sb('steel', G.ring, 0, 0.032, 0, 89.5, 89.5, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 77.2, 77.2, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 62.5, 62.5, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 45.5, 45.5, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 29.2, 29.2, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 74.2, 74.2, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 31.2, 31.2, 1, -Math.PI / 2);
  // 8 radiating dark-slate plaza compass spokes + 4 cardinal warm-stone promenade inlays
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const midR = 52.0;
    const spokeLen = 73.0;
    sb('steel', G.box, Math.sin(a) * midR, 0.029, Math.cos(a) * midR, i % 2 === 0 ? 1.8 : 1.1, 0.008, spokeLen, 0, a);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const midR = 75.5;
    sb('path', G.box, Math.sin(a) * midR, 0.025, Math.cos(a) * midR, 8.6, 0.008, 27.0, 0, a);
  }
  sb('stone', G.cyl, 0, 0.48, 0, 15, 0.96, 15);
  sb('lake', G.cyl, 0, 0.95, 0, 13, 0.06, 13);

  // central park: lawn, lake with stone rim, crossing boardwalks (flush top y = 0.024..0.034)
  const pcx = (PARK.x0 + PARK.x1) / 2, pcz = (PARK.z0 + PARK.z1) / 2;
  sb('grass', G.box, pcx, -0.016, pcz, PARK.x1 - PARK.x0, 0.080, PARK.z1 - PARK.z0);
  sb('stone', G.cyl, LAKE.x, -0.010, LAKE.z, LAKE.rx + 3, 0.080, LAKE.rz + 3);
  sb('lake', G.cyl, LAKE.x, 0.014, LAKE.z, LAKE.rx, 0.036, LAKE.rz);
  sb('path', G.box, pcx, 0.019, pcz, PARK.x1 - PARK.x0, 0.030, 5);
  sb('path', G.box, pcx, 0.019, pcz, 5, 0.030, PARK.z1 - PARK.z0);

  // east waterfront promenade (north half only: south half sits on village keep-out)
  for (let s = 1; s <= 1; s += 2) {
    sb('paving', G.box, 925, -0.040, s * 192, 130, 0.11, 336);
    sb('steel', G.box, 991, 0.72, s * 192, 0.3, 1.3, 336);
    sb('paving', G.box, 1016, -0.045, s * 240, 50, 0.10, 12);
  }

  // east gate arch over the boulevard
  sb('steel', G.box, 984, 7, -26, 3, 14, 3);
  sb('steel', G.box, 984, 7, 26, 3, 14, 3);
  sb('steel', G.box, 984, 14.5, 0, 3.4, 2, 58);
  sb('neon', G.box, 982.2, 13.4, 0, 0.5, 0.5, 52);

  const meshes = [];
  const geoms = [G.box, G.cyl, G.ring, padGeo, wallGeo];
  for (const k in S) {
    if (!S[k].length) continue;
    const g = mergeStaticParts(T, S[k], false);
    geoms.push(g);
    const m = new T.Mesh(g, M[k]);
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.layer = k;
    meshes.push(m);
  }
  return { meshes, roads, geoms };
}

/* ---------- instanced 4-archetype skyscrapers, true floor slabs, podiums, 4 HD brand sign atlases, skybridges & beacons ---------- */

const BAY_W_BY_STYLE = [3.1, 2.7, 3.6, 2.9, 3.3, 3.8];
const WARM_K_BY_STYLE = [0.78, 0.22, 0.72, 0.92, 0.82, 0.35];

function createTowers(T, city, facadeMat, brandSigns, beaconPack, M) {
  const towers = city.towers;
  const bridges = city.bridges;
  const n = towers.length;

  const archA = createArchAGeos(T);
  const archB = createArchBGeos(T);
  const archC = createArchCGeos(T);
  const archD = createArchDGeos(T);
  const pod = createPodiumGeos(T);
  const skyB = createSkybridgeGeos(T);
  const box = new T.BoxGeometry(1, 1, 1);
  const slabGeo = new T.BoxGeometry(1, 1, 1);
  const beaconGeo = new T.OctahedronGeometry(0.95, 1);

  const perAtlas = brandSigns.perAtlas || 256;
  const hCols = brandSigns.hCols || 8;
  const vCols = brandSigns.vCols || 32;

  // Count capacities cleanly (1F and 2F buildings skip upper tower shafts!)
  const counts = [0, 0, 0, 0];
  let beaconCap = 0;
  let slabCap = 0;
  const hCaps = [0, 0];
  const vCaps = [0, 0];
  for (let i = 0; i < n; i++) {
    const t = towers[i];
    const aIdx = Math.min(1, Math.floor(i / perAtlas));
    hCaps[aIdx] += t.floors >= 12 ? 3 : 2;
    if (t.floors >= 2) vCaps[aIdx] += 1;
    if (t.upperFloors > 0) {
      counts[t.arch]++;
      slabCap += t.upperFloors;
      if (t.arch === 3 || (t.arch === 0 && t.floors >= 14)) beaconCap += 2;
    }
  }

  const archAFacade = makeInst(T, archA.facade, facadeMat, counts[0], true);
  const archAFrame = makeInst(T, archA.frame, M.archMetal, counts[0]);
  const archBFacade = makeInst(T, archB.facade, facadeMat, counts[1], true);
  const archBFrame = makeInst(T, archB.frame, M.archMetal, counts[1]);
  const archCFacade = makeInst(T, archC.facade, facadeMat, counts[2], true);
  const archCTrim = makeInst(T, archC.trim, M.warmStone, counts[2]);
  const archCGarden = makeInst(T, archC.garden, M.foliage, counts[2], true);
  const archDFacade = makeInst(T, archD.facade, facadeMat, counts[3], true);
  const archDFrame = makeInst(T, archD.frame, M.archMetal, counts[3]);
  const floorSlabs = makeInst(T, slabGeo, M.floorSlab, Math.max(1, slabCap), true);
  const podiumShell = makeInst(T, pod.shell, M.podiumStone, n, true);
  const podiumGlass = makeInst(T, pod.storefront, facadeMat, n, true);
  const neonTrim = makeInst(T, box, M.glow, n * 6 + bridges.length * 2, true);
  const skyStruct = makeInst(T, skyB.structGeo, M.archMetal, Math.max(1, bridges.length));
  const skyGlass = makeInst(T, skyB.glassGeo, M.bridgeGlass, Math.max(1, bridges.length));
  const beacons = makeInst(T, beaconGeo, beaconPack.material, Math.max(1, beaconCap));

  // Per-instance aFacadeMeta buffers: vec4(floorCount, facadeStyle, bayW, warmK)
  const makeMetaBuf = (cap) => {
    const b = new Float32Array(Math.max(1, cap) * 4);
    b[0] = 1; b[1] = 0; b[2] = 3.2; b[3] = 0.5;
    return b;
  };
  const archMetaBufs = [
    makeMetaBuf(counts[0]),
    makeMetaBuf(counts[1]),
    makeMetaBuf(counts[2]),
    makeMetaBuf(counts[3]),
  ];
  const podMetaBuf = makeMetaBuf(n);
  const setMeta = (buf, idx, floors, style, bayW, warmK) => {
    const o = idx * 4;
    buf[o] = floors;
    buf[o + 1] = style;
    buf[o + 2] = bayW;
    buf[o + 3] = warmK;
  };

  // 4 Unique HD Brand Sign InstancedMeshes (2 Horizontal + 2 Vertical), each with its own aTile (vec2(col, row))
  const signHGeos = [new T.BoxGeometry(1, 1, 1), new T.BoxGeometry(1, 1, 1)];
  const signVGeos = [new T.BoxGeometry(1, 1, 1), new T.BoxGeometry(1, 1, 1)];
  const signHTileBufs = [new Float32Array(Math.max(1, hCaps[0]) * 2), new Float32Array(Math.max(1, hCaps[1]) * 2)];
  const signVTileBufs = [new Float32Array(Math.max(1, vCaps[0]) * 2), new Float32Array(Math.max(1, vCaps[1]) * 2)];
  const signH = [
    makeInst(T, signHGeos[0], brandSigns.hMats[0], Math.max(1, hCaps[0])),
    makeInst(T, signHGeos[1], brandSigns.hMats[1], Math.max(1, hCaps[1])),
  ];
  const signV = [
    makeInst(T, signVGeos[0], brandSigns.vMats[0], Math.max(1, vCaps[0])),
    makeInst(T, signVGeos[1], brandSigns.vMats[1], Math.max(1, vCaps[1])),
  ];

  const gardenPalette = [0x4ba856, 0x3b8f54, 0x76bc4e, 0xf6a8ca];
  const whiteCol = new T.Color(0xffffff);
  const col = new T.Color();
  const col2 = new T.Color();

  const pushM = (im, x, y, z, sx, sy, sz, ry, hex) => {
    const idx = im.count++;
    putInst(im, idx, x, y, z, sx, sy, sz, ry || 0);
    if (hex != null) im.setColorAt(idx, typeof hex === 'number' ? col.setHex(hex) : hex);
    return idx;
  };

  const pushBrandSign = (im, tileBuf, x, y, z, sx, sy, sz, ry, colIdx, rowIdx) => {
    const idx = im.count++;
    putInst(im, idx, x, y, z, sx, sy, sz, ry);
    const o = idx * 2;
    tileBuf[o] = colIdx;
    tileBuf[o + 1] = rowIdx;
    return idx;
  };

  for (let i = 0; i < n; i++) {
    const t = towers[i];
    t.index = i;
    const brand = t.brand || {};
    const base = t.base;
    const ry = t.rotIdx * (Math.PI * 0.5);
    const odd = (t.rotIdx & 1) === 1;
    const sx = odd ? t.d : t.w;
    const sz = odd ? t.w : t.d;
    const psx = odd ? t.pd : t.pw;
    const psz = odd ? t.pw : t.pd;
    const style = (brand.facadeStyle ?? 1) | 0;
    const bayW = BAY_W_BY_STYLE[((style % 6) + 6) % 6] || 3.2;
    const warmK = WARM_K_BY_STYLE[((style % 6) + 6) % 6] ?? 0.5;
    const wallHex = brand.wallHex ?? 0xe8e2d6;
    const trimHex = brand.trimHex ?? 0xd8dde8;
    const glassHex = brand.glassHex ?? 0x9cdaf5;
    const accentHex = brand.accentHex ?? 0x6ff4ff;

    // 1. Brand-Tinted Commercial Podium (exact height: 5.6m for 1F, 11.0m for >= 2F)
    col.copy(whiteCol).lerp(col2.setHex(wallHex), 0.48);
    pushM(podiumShell, t.x, 0, t.z, psx, base, psz, ry, col);
    col.copy(whiteCol).lerp(col2.setHex(glassHex), 0.45);
    const podIdx = pushM(podiumGlass, t.x, 0, t.z, psx, base, psz, ry, col);
    setMeta(podMetaBuf, podIdx, t.floors === 1 ? 1 : 2, style, bayW, warmK);
    // Crisp brand-accented glowing cornice trim along podium top
    pushM(neonTrim, t.x, base + 0.16, t.z, t.pw + 0.34, 0.30, t.pd + 0.34, 0, accentHex);

    // 2. Sculpted Upper Tower Shaft (>= 3F ONLY! 1F and 2F render podium + parapet ONLY!)
    if (t.upperFloors > 0) {
      const shaftY0 = PODIUM_2F_H;
      const shaftH = t.upperFloors * UPPER_FLOOR_H;
      const glassWeight = (style === 1 || style === 5) ? 0.72 : (style === 3 ? 0.34 : 0.48);
      col.setHex(wallHex).lerp(col2.setHex(glassHex), glassWeight);

      if (t.arch === 0) {
        const ai = pushM(archAFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[0], ai, t.upperFloors, style, bayW, warmK);
        pushM(archAFrame, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        pushM(neonTrim, t.x, shaftY0 + shaftH * 1.045, t.z, t.w * 0.78, 0.52, t.d * 0.78, 0, accentHex);
        if (t.floors >= 14) {
          const off = sx * 0.15;
          const tipY = shaftY0 + shaftH * 1.21;
          const bx1 = t.x + Math.cos(ry) * -off;
          const bz1 = t.z - Math.sin(ry) * -off;
          const bx2 = t.x + Math.cos(ry) * off;
          const bz2 = t.z - Math.sin(ry) * off;
          pushM(beacons, bx1, tipY, bz1, 1, 1, 1, 0);
          pushM(beacons, bx2, tipY, bz2, 1, 1, 1, 0);
        }
      } else if (t.arch === 1) {
        const bi = pushM(archBFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[1], bi, t.upperFloors, style, bayW, warmK);
        pushM(archBFrame, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        const cosR = Math.cos(ry), sinR = Math.sin(ry);
        const cOffX = sx * 0.432, cOffZ = sz * 0.432;
        const stripPairs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
        for (let c = 0; c < 4; c++) {
          const lx = stripPairs[c][0] * cOffX;
          const lz = stripPairs[c][1] * cOffZ;
          const wx = t.x + cosR * lx + sinR * lz;
          const wz = t.z - sinR * lx + cosR * lz;
          pushM(neonTrim, wx, shaftY0 + shaftH * 0.5, wz, 0.44, shaftH, 0.44, ry + Math.PI * 0.25, accentHex);
        }
      } else if (t.arch === 2) {
        const ci = pushM(archCFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[2], ci, t.upperFloors, style, bayW, warmK);
        pushM(archCTrim, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        pushM(archCGarden, t.x, shaftY0, t.z, sx, shaftH, sz, ry, gardenPalette[t.gardenTint]);
        pushM(neonTrim, t.x, shaftY0 + shaftH * 1.008, t.z, t.w * 0.62, 0.34, t.d * 0.62, 0, accentHex);
      } else {
        const di = pushM(archDFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[3], di, t.upperFloors, style, bayW, warmK);
        pushM(archDFrame, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        pushM(neonTrim, t.x, shaftY0 + shaftH * 1.035, t.z, t.w * 0.36, 0.48, t.d * 0.36, 0, accentHex);
        pushM(beacons, t.x, shaftY0 + shaftH * 1.275, t.z, 1.12, 1.12, 1.12, 0);
      }

      // Physical 3D per-floor slab / cornice / balcony bands at EXACT elevations y = 11.0 + k * 4.0 (1 Draw Call!)
      const cosR = Math.cos(ry), sinR = Math.sin(ry);
      col.setHex(trimHex).lerp(whiteCol, 0.18);
      for (let k = 1; k <= t.upperFloors; k++) {
        const ySlab = PODIUM_2F_H + k * UPPER_FLOOR_H;
        const frac = k / t.upperFloors;
        const thick = k === t.upperFloors ? 0.52 : 0.38;
        let sw, sd, ox = 0, oz = 0;
        if (t.arch === 0) {
          const f = frac <= 0.785 ? 0.945 : 0.785;
          sw = sx * f; sd = sz * f;
        } else if (t.arch === 1) {
          const f = 0.955 - frac * 0.055;
          sw = sx * f; sd = sz * f;
        } else if (t.arch === 2) {
          if (frac <= 0.455) { sw = sx * 0.965; sd = sz * 0.965; }
          else if (frac <= 0.765) { sw = sx * 0.805; sd = sz * 0.805; ox = -0.05 * sx; oz = -0.05 * sz; }
          else { sw = sx * 0.585; sd = sz * 0.585; ox = -0.09 * sx; oz = -0.09 * sz; }
        } else {
          sw = sx * 0.945; sd = sz * 0.895;
        }
        const wx = t.x + cosR * ox + sinR * oz;
        const wz = t.z - sinR * ox + cosR * oz;
        pushM(floorSlabs, wx, ySlab - thick * 0.5, wz, sw, thick, sd, ry, col);
      }
    }

    // 3. Unique HD Brand Signboards (4 Atlases: 2 Horizontal + 2 Vertical, 100% unique per building!)
    const aIdx = Math.min(1, Math.floor(i / perAtlas));
    const localIdx = i % perAtlas;
    const hCol = localIdx % hCols;
    const hRow = Math.floor(localIdx / hCols);
    const vCol = localIdx % vCols;
    const vRow = Math.floor(localIdx / vCols);

    // Horizontal storefront signs on front (+Z) & back (-Z) podium frieze
    const sW = clamp(t.pw * 0.46, 5.4, 11.0);
    const sH = t.floors === 1 ? 1.48 : 2.04;
    const sY = t.floors === 1 ? 4.62 : 9.35;
    const idxFront = pushBrandSign(
      signH[aIdx], signHTileBufs[aIdx],
      t.x, sY, t.z + (t.pd * 0.5 + 0.52),
      sW, sH, 0.34, 0, hCol, hRow
    );
    const idxBack = pushBrandSign(
      signH[aIdx], signHTileBufs[aIdx],
      t.x, sY, t.z - (t.pd * 0.5 + 0.52),
      sW, sH, 0.34, Math.PI, hCol, hRow
    );
    t.hSignAtlas = aIdx;
    t.hSignIndices = [idxFront, idxBack];
    t.hSignY = sY;
    t.signIndex = idxFront;

    // Mid-tower unique brand billboard on tall towers (>= 12F, remains visible even when indoors!)
    if (t.floors >= 12) {
      const bW = clamp(t.w * 0.56, 10.0, 18.0);
      const bH = clamp(bW * 0.32, 3.4, 5.8);
      const bFloorK = Math.max(3, Math.floor(t.upperFloors * 0.45));
      const bY = PODIUM_2F_H + bFloorK * UPPER_FLOOR_H + 2.0;
      const bSide = (i & 1) === 0 ? 1 : -1;
      pushBrandSign(
        signH[aIdx], signHTileBufs[aIdx],
        t.x + bSide * (t.w * 0.5 + 0.78), bY, t.z,
        bW, bH, 0.44, bSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, hCol, hRow
      );
    }

    // Unique HD vertical neon blade sign projecting from the corner of EVERY >= 2F building
    if (t.floors >= 2) {
      const is2F = t.floors === 2;
      const vH = is2F ? 5.6 : clamp(t.h * 0.24, 7.2, 15.6);
      const vW = clamp(vH * 0.25, 1.65, 3.5);
      const vY = is2F
        ? 7.3
        : clamp(PODIUM_2F_H + vH * 0.5 + 1.2, 14.2, Math.max(14.2, Math.min(36, t.h - vH * 0.5 - 0.8)));
      const sideS = (i & 1) === 0 ? 1 : -1;
      const frontS = ((i >> 1) & 1) === 0 ? 1 : -1;
      const halfSpanW = is2F ? t.pw * 0.5 : t.w * 0.5;
      const halfSpanD = is2F ? t.pd * 0.5 : t.d * 0.5;
      pushBrandSign(
        signV[aIdx], signVTileBufs[aIdx],
        t.x + sideS * (halfSpanW + vW * 0.55 + 0.48),
        vY,
        t.z + frontS * (halfSpanD * 0.72),
        vW, vH, 0.34,
        0, vCol, vRow
      );
    }
  }

  // 4. Upgraded Arched Glass Skybridges snapped cleanly to exact floor slab elevation b.y
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    const bh = 5.0;
    const meshY = b.y + bh * 0.36;
    pushM(skyStruct, b.x, meshY, b.z, b.len, bh, b.wid, b.ry);
    pushM(skyGlass, b.x, meshY, b.z, b.len, bh, b.wid, b.ry);
    pushM(neonTrim, b.x, b.y - 0.45, b.z, b.len * 0.96, 0.36, 1.35, b.ry, 0x6ff4ff);
  }

  // Attach per-instance aFacadeMeta & aTile InstancedBufferAttributes
  archA.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[0], 4));
  archB.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[1], 4));
  archC.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[2], 4));
  archD.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[3], 4));
  pod.storefront.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(podMetaBuf, 4));
  signHGeos[0].setAttribute('aTile', new T.InstancedBufferAttribute(signHTileBufs[0], 2));
  signHGeos[1].setAttribute('aTile', new T.InstancedBufferAttribute(signHTileBufs[1], 2));
  signVGeos[0].setAttribute('aTile', new T.InstancedBufferAttribute(signVTileBufs[0], 2));
  signVGeos[1].setAttribute('aTile', new T.InstancedBufferAttribute(signVTileBufs[1], 2));

  const meshes = [
    archAFacade, archAFrame,
    archBFacade, archBFrame,
    archCFacade, archCTrim, archCGarden,
    archDFacade, archDFrame,
    floorSlabs,
    podiumShell, podiumGlass,
    neonTrim,
    signH[0], signH[1], signV[0], signV[1],
    skyStruct, skyGlass, beacons,
  ];
  for (let i = 0; i < meshes.length; i++) {
    meshes[i].instanceMatrix.needsUpdate = true;
    if (meshes[i].instanceColor) meshes[i].instanceColor.needsUpdate = true;
  }

  // Swap distant podium shell, storefront glass & horizontal podium signs when metro_storeys streams in;
  // keep vertical neon blade signs, mid-tower billboards & physical floor slabs visible!
  function setDetailed(t, detailed) {
    for (const m of [podiumShell, podiumGlass]) {
      m.instanceMatrix.array[t.index * 16 + 13] = detailed ? -5000 : 0;
      m.instanceMatrix.needsUpdate = true;
    }
    if (t.hSignIndices && t.hSignAtlas != null) {
      const sm = signH[t.hSignAtlas];
      const y = detailed ? -5000 : t.hSignY;
      for (let k = 0; k < t.hSignIndices.length; k++) {
        sm.instanceMatrix.array[t.hSignIndices[k] * 16 + 13] = y;
      }
      sm.instanceMatrix.needsUpdate = true;
    }
  }
  return { meshes, setDetailed };
}

/* ---------- street lamps + lush multi-puff anime trees, streamed from spatial hash (4 draw calls) ---------- */

function createCurvedLampGeos(T) {
  const cyl = new T.CylinderGeometry(1, 1, 1, 8);
  const box = new T.BoxGeometry(1, 1, 1);

  const poleParts = [
    // Stepped modern cylindrical base plinth
    { geo: cyl, pos: [0, 0.35, 0], scale: [0.22, 0.70, 0.22] },
    { geo: cyl, pos: [0, 0.82, 0], scale: [0.16, 0.26, 0.16] },
    // Sleek tapered vertical shaft
    { geo: cyl, pos: [0, 3.65, 0], scale: [0.11, 5.5, 0.11] },
    // Curved modern cantilevered goose-neck luminaire arm (5 smooth tilted segments)
    { geo: box, pos: [0.16, 6.56, 0], scale: [0.13, 0.52, 0.13], rot: [0, 0, -0.45] },
    { geo: box, pos: [0.46, 6.92, 0], scale: [0.12, 0.54, 0.12], rot: [0, 0, -0.92] },
    { geo: box, pos: [0.88, 7.16, 0], scale: [0.11, 0.56, 0.11], rot: [0, 0, -1.28] },
    { geo: box, pos: [1.38, 7.28, 0], scale: [0.10, 0.58, 0.10], rot: [0, 0, -1.50] },
    // Streamlined aerodynamic LED luminaire housing hood
    { geo: box, pos: [1.88, 7.34, 0], scale: [0.86, 0.14, 0.42], rot: [0, 0, -0.08] },
  ];
  const poleGeo = mergeStaticParts(T, poleParts, false);
  const headGeo = new T.BoxGeometry(0.76, 0.11, 0.34).rotateZ(-0.08).translate(1.88, 7.22, 0);
  cyl.dispose();
  box.dispose();
  return { poleGeo, headGeo };
}

function createAnimeTreeGeos(T) {
  const cyl = new T.CylinderGeometry(0.62, 1.0, 1.0, 7);
  const trunkParts = [
    // Flared base root collar + main tapered trunk + 3 forked upper branches
    { geo: cyl, pos: [0, 0.25, 0], scale: [0.42, 0.50, 0.42] },
    { geo: cyl, pos: [0, 1.65, 0], scale: [0.28, 2.75, 0.28] },
    { geo: cyl, pos: [0.44, 3.15, 0.22], scale: [0.16, 1.35, 0.16], rot: [0.24, 0, -0.48] },
    { geo: cyl, pos: [-0.42, 3.10, 0.26], scale: [0.15, 1.30, 0.15], rot: [0.28, 0, 0.46] },
    { geo: cyl, pos: [0.06, 3.20, -0.42], scale: [0.15, 1.25, 0.15], rot: [-0.46, 0, -0.10] },
  ];
  const trunkGeo = mergeStaticParts(T, trunkParts, false);
  cyl.dispose();

  // Lush 4-puff sculpted anime foliage canopy with soft radial vertex normals!
  const puff = new T.IcosahedronGeometry(1, 1);
  const canopyParts = [
    { geo: puff, pos: [0.0, 5.15, 0.0], scale: [1.56, 1.32, 1.56] },
    { geo: puff, pos: [1.05, 4.28, 0.45], scale: [1.24, 1.04, 1.20] },
    { geo: puff, pos: [-1.02, 4.32, 0.52], scale: [1.20, 1.02, 1.24] },
    { geo: puff, pos: [0.16, 4.38, -1.08], scale: [1.26, 1.06, 1.18] },
  ];
  const canopyGeo = mergeStaticParts(T, canopyParts, false);
  puff.dispose();

  // Soft radial anime foliage normals (blended outward from crown center for painterly Genshin/Shinkai shading)
  const gp = canopyGeo.attributes.position;
  const gn = canopyGeo.attributes.normal;
  const cx = 0.0, cy = 4.35, cz = 0.0;
  for (let i = 0; i < gp.count; i++) {
    const dx = gp.getX(i) - cx;
    const dy = (gp.getY(i) - cy) * 0.85 + 0.35;
    const dz = gp.getZ(i) - cz;
    const rLen = Math.hypot(dx, dy, dz) || 1;
    const nx = gn.getX(i) * 0.25 + (dx / rLen) * 0.75;
    const ny = gn.getY(i) * 0.25 + (dy / rLen) * 0.75;
    const nz = gn.getZ(i) * 0.25 + (dz / rLen) * 0.75;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-5) gn.setXYZ(i, nx / nLen, ny / nLen, nz / nLen);
    else gn.setXYZ(i, 0, 1, 0);
  }
  gn.needsUpdate = true;
  return { trunkGeo, canopyGeo };
}

function createProps(T, plan, M) {
  const { poleGeo, headGeo } = createCurvedLampGeos(T);
  const { trunkGeo, canopyGeo } = createAnimeTreeGeos(T);
  const pole = makeInst(T, poleGeo, M.archMetal, 900);
  const head = makeInst(T, headGeo, M.lampHead, 900);
  let trunk = makeInst(T, trunkGeo, M.trunk, 1800);
  let canopy = makeInst(T, canopyGeo, M.foliage, 1800, true);
  const greens = [0x4ea658, 0x3b8f5c, 0x78be4f, 0xf7a8cc];
  const glbTints = [0xe2ffd0, 0xd4f4cc, 0xffffff, 0xffa6cf];
  const whiteCol = new T.Color(0xffffff);
  const col = new T.Color();
  let lastX = 1e9, lastZ = 1e9;
  let glbTrees = null;
  let treesCleared = false;

  function each(hash, px, pz, R, fn) {
    for (let i = Math.floor((px - R) / CELL); i <= Math.floor((px + R) / CELL); i++) {
      for (let j = Math.floor((pz - R) / CELL); j <= Math.floor((pz + R) / CELL); j++) {
        const a = hash.cell(i, j);
        if (!a) continue;
        for (let q = 0; q < a.length; q += hash.stride) {
          const dx = a[q] - px, dz = a[q + 1] - pz;
          if (dx * dx + dz * dz < R * R) fn(a, q);
        }
      }
    }
  }

  function clearTrees() {
    if (treesCleared) return;
    treesCleared = true;
    if (glbTrees) {
      for (const pack of [glbTrees.a, glbTrees.b]) {
        if (!pack) continue;
        for (let k = 0; k < pack.parts.length; k++) {
          pack.parts[k].count = 0;
          pack.parts[k].visible = false;
        }
      }
    } else if (trunk && canopy) {
      trunk.count = canopy.count = 0;
      trunk.visible = canopy.visible = false;
    }
  }

  function clearVisible() {
    clearTrees();
    pole.count = head.count = 0;
    lastX = 1e9;
    lastZ = 1e9;
  }

  function stream(px, pz, force = false, includeTrees = true) {
    if (!includeTrees) clearTrees();
    if (!force && Math.hypot(px - lastX, pz - lastZ) < 32 && (!includeTrees || !treesCleared)) return;
    lastX = px;
    lastZ = pz;
    let n = 0;
    each(plan.lamps, px, pz, 320, (a, q) => {
      if (n >= 900) return;
      putInst(pole, n, a[q], 0, a[q + 1], 1, 1, 1, a[q + 2]);
      putInst(head, n, a[q], 0, a[q + 1], 1, 1, 1, a[q + 2]);
      n++;
    });
    pole.count = head.count = n;
    pole.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;

    if (!includeTrees) return;
    treesCleared = false;

    if (glbTrees) {
      const packA = glbTrees.a;
      const packB = glbTrees.b;
      let ma = 0, mb = 0;
      each(plan.trees, px, pz, 235, (a, q) => {
        const wantA = ((q >> 2) & 1) === 0;
        const useA = wantA ? !!packA : !packB;
        const pack = useA ? packA : packB;
        if (!pack) return;
        const idx = useA ? ma : mb;
        if (idx >= pack.maxCount) return;
        const x = a[q], z = a[q + 1], s = a[q + 2];
        const h = s * 10.8;
        const ry = (x * 0.73 + z * 0.41) % (Math.PI * 2);
        const tintHex = glbTints[a[q + 3] % glbTints.length];
        for (let k = 0; k < pack.parts.length; k++) {
          putInst(pack.parts[k], idx, x, -0.12, z, h, h, h, ry);
        }
        col.setHex(tintHex);
        for (let k = 0; k < pack.foliageMeshes.length; k++) {
          pack.foliageMeshes[k].setColorAt(idx, col);
        }
        for (let k = 0; k < pack.barkMeshes.length; k++) {
          pack.barkMeshes[k].setColorAt(idx, whiteCol);
        }
        if (useA) ma++;
        else mb++;
      });
      if (packA) {
        for (let k = 0; k < packA.parts.length; k++) {
          const im = packA.parts[k];
          im.count = ma;
          im.visible = ma > 0;
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
        }
      }
      if (packB) {
        for (let k = 0; k < packB.parts.length; k++) {
          const im = packB.parts[k];
          im.count = mb;
          im.visible = mb > 0;
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
        }
      }
      return;
    }

    if (!trunk || !canopy) return;
    let m = 0;
    each(plan.trees, px, pz, 235, (a, q) => {
      if (m >= 1800) return;
      const s = a[q + 2];
      putInst(trunk, m, a[q], 0, a[q + 1], s, s, s, a[q] * 0.7);
      putInst(canopy, m, a[q], 0, a[q + 1], s, s, s, a[q]);
      canopy.setColorAt(m, col.setHex(greens[a[q + 3]]));
      m++;
    });
    trunk.count = canopy.count = m;
    trunk.visible = canopy.visible = m > 0;
    trunk.instanceMatrix.needsUpdate = canopy.instanceMatrix.needsUpdate = true;
    canopy.instanceColor.needsUpdate = true;
  }

  function upgradeTrees(treeLib, root) {
    if (!treeLib || !treeLib.isReady || !treeLib.isReady() || !treeLib.createCityTreeMeshes) return false;
    if (glbTrees) return true;
    const rawA = treeLib.createCityTreeMeshes(1100, 'lowpoly_a');
    const rawB = treeLib.createCityTreeMeshes(1100, 'lowpoly_b');
    const packA = rawA && rawA.parts && rawA.parts.length ? Object.assign({ maxCount: 1100 }, rawA) : null;
    const packB = rawB && rawB.parts && rawB.parts.length ? Object.assign({ maxCount: 1100 }, rawB) : null;
    if (!packA && !packB) return false;

    if (trunk) {
      if (trunk.parent) trunk.parent.remove(trunk);
      trunk.dispose();
      trunk = null;
    }
    if (canopy) {
      if (canopy.parent) canopy.parent.remove(canopy);
      canopy.dispose();
      canopy = null;
    }
    trunkGeo.dispose();
    canopyGeo.dispose();

    const added = [];
    for (const pack of [packA, packB]) {
      if (!pack) continue;
      for (let k = 0; k < pack.parts.length; k++) {
        const im = pack.parts[k];
        im.setColorAt(0, whiteCol);
        im.count = 0;
        im.visible = false;
        im.userData.sharedGLB = true;
        if (root) root.add(im);
        added.push(im);
      }
    }
    glbTrees = { a: packA, b: packB, meshes: added };
    treesCleared = true;
    if (Math.abs(lastX) < 1e7 && Math.abs(lastZ) < 1e7 && Math.hypot(lastX, lastZ) < HALF + 60) {
      stream(lastX, lastZ, true, true);
    }
    return true;
  }

  function getTreeCounts() {
    if (glbTrees) {
      const a = glbTrees.a && glbTrees.a.parts[0] ? glbTrees.a.parts[0].count : 0;
      const b = glbTrees.b && glbTrees.b.parts[0] ? glbTrees.b.parts[0].count : 0;
      return { mode: 'glb', lowpoly_a: a, lowpoly_b: b, total: a + b };
    }
    const p = trunk ? trunk.count : 0;
    return { mode: 'procedural', procedural: p, total: p };
  }

  return { meshes: [pole, head, trunk, canopy], stream, clearTrees, clearVisible, upgradeTrees, getTreeCounts };
}

/* ---------- upgraded downtown crystalline holographic spire (3 draw calls) ---------- */

function createSpire(T, M) {
  const box = new T.BoxGeometry(1, 1, 1);
  const oct = new T.CylinderGeometry(1, 1, 1, 8);
  const taper = new T.CylinderGeometry(0.18, 1.0, 1.0, 12);

  // Mesh 1: Sculpted 3-tier terraced pedestal + 8 buttress wings + fluted spire + observation collars
  const spireParts = [
    { geo: oct, pos: [0, 1.6, 0], scale: [12.4, 3.2, 12.4], color: 0xe2e8f0 },
    { geo: oct, pos: [0, 4.4, 0], scale: [9.8, 2.8, 9.8], color: 0xd0dae6 },
    { geo: oct, pos: [0, 7.2, 0], scale: [7.4, 3.2, 7.4], color: 0x3b4962 },
    // Main fluted central spire monolith
    { geo: taper, pos: [0, 178, 0], scale: [5.6, 344, 5.6], color: 0x2e3b52 },
    // Observation & structural collar decks along the spire
    { geo: oct, pos: [0, 82, 0], scale: [9.2, 3.4, 9.2], color: 0xcbd8ea },
    { geo: oct, pos: [0, 162, 0], scale: [7.4, 2.8, 7.4], color: 0xcbd8ea },
    { geo: oct, pos: [0, 242, 0], scale: [5.4, 2.4, 5.4], color: 0xcbd8ea },
  ];
  // 8 soaring architectural buttress fins around pedestal + 4 upper crown prong blades
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 7.4;
    spireParts.push({
      geo: box,
      pos: [Math.cos(a) * r, 32, Math.sin(a) * r],
      scale: [1.3, 56, 3.8],
      rot: [0, -a + Math.PI * 0.5, 0],
      color: i % 2 === 0 ? 0xe4ecf6 : 0x3f506c,
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    spireParts.push({
      geo: box,
      pos: [Math.cos(a) * 2.8, 342, Math.sin(a) * 2.8],
      scale: [0.9, 44, 2.0],
      rot: [0, -a + Math.PI * 0.5, 0],
      color: 0xdce8f8,
    });
  }
  const coreGeo = mergeStaticParts(T, spireParts, true);
  const core = new T.Mesh(coreGeo, M.spireBody);
  core.frustumCulled = false;

  // Mesh 2: Crystalline energy core column + animated rotating holographic bands (100% NaN-safe)
  const holoInner = new T.CylinderGeometry(1.1, 3.4, 340, 8, 1, true).translate(0, 182, 0);
  const holoOuter = new T.CylinderGeometry(23, 10, 195, 28, 1, true).translate(0, 118, 0);
  const holoGeo = mergeStaticParts(T, [{ geo: holoInner }, { geo: holoOuter }], false);
  const holoUniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
  const holoMat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: holoUniforms,
    vertexShader: [
      'varying vec3 vLP; varying vec3 vWN; varying vec3 vWP;',
      'void main(){',
      '  vLP = position;',
      '  vWN = length(normal) > 1e-5 ? normalize(mat3(modelMatrix) * normal) : vec3(0.0, 1.0, 0.0);',
      '  vWP = (modelMatrix * vec4(position, 1.0)).xyz;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}',
    ].join(NL),
    fragmentShader: [
      'uniform float uTime; uniform float uNight;',
      'varying vec3 vLP; varying vec3 vWN; varying vec3 vWP;',
      'void main(){',
      '  float ang = atan(vLP.z, vLP.x);',
      '  float band1 = smoothstep(0.55, 0.96, sin(vLP.y * 0.22 - uTime * 2.2 + ang * 2.0));',
      '  float band2 = smoothstep(0.68, 0.98, sin(vLP.y * 0.11 + uTime * 1.4 - ang * 3.0));',
      '  float scan = 0.65 + 0.35 * sin(vLP.y * 1.4 - uTime * 4.5);',
      '  vec3 vr = cameraPosition - vWP;',
      '  vec3 v = length(vr) > 1e-5 ? normalize(vr) : vec3(0.0, 0.0, 1.0);',
      '  float fres = pow(max(1.0 - abs(dot(vWN, v)), 0.0001), 1.8);',
      '  float coreMask = smoothstep(6.5, 3.8, length(vLP.xz));',
      '  vec3 cCyan = vec3(0.42, 0.94, 1.0);',
      '  vec3 cGold = vec3(1.0, 0.84, 0.52);',
      '  vec3 col = mix(cCyan, cGold, band2 * 0.45);',
      '  float alpha = (coreMask * (0.32 + 0.28 * scan) + (1.0 - coreMask) * (0.05 + 0.26 * band1 + 0.18 * band2 + 0.22 * fres)) * mix(0.55, 1.15, clamp(uNight, 0.0, 1.0));',
      '  gl_FragColor = vec4(clamp(col * (0.85 + 0.45 * uNight), vec3(0.0), vec3(1.8)), clamp(alpha, 0.0, 0.72));',
      '}',
    ].join(NL),
  });
  const holo = new T.Mesh(holoGeo, holoMat);
  holo.frustumCulled = false;

  // Mesh 3: 7 counter-rotating faceted crystalline orbit rings with satellite prism nodes
  const ringTorus = new T.TorusGeometry(1, 0.028, 5, 24).rotateX(Math.PI / 2);
  const nodeGeo = new T.OctahedronGeometry(0.075, 0);
  const ringParts = [{ geo: ringTorus }];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ringParts.push({ geo: nodeGeo, pos: [Math.cos(a), 0, Math.sin(a)] });
  }
  const ringMerged = mergeStaticParts(T, ringParts, false);
  const rings = makeInst(T, ringMerged, M.neon, 7);

  box.dispose();
  oct.dispose();
  taper.dispose();
  holoInner.dispose();
  holoOuter.dispose();
  ringTorus.dispose();
  nodeGeo.dispose();

  function update(t) {
    holoUniforms.uTime.value = t;
    for (let i = 0; i < 7; i++) {
      const r = 13 + i * 2.8;
      const dir = (i & 1) === 0 ? 1 : -1;
      const y = 32 + i * 46 + Math.sin(t * 0.9 + i * 1.1) * 3.5;
      putInst(rings, i, 0, y, 0, r, r, r, t * (0.28 + i * 0.05) * dir);
    }
    rings.count = 7;
    rings.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { meshes: [core, holo, rings], holoMat, holoUniforms, update };
}

/* ---------- distant skyline ring out to 1700m + sea apron (2 draw calls, no collision) ---------- */

function createHorizon(T, C, rand) {
  const mat = new T.MeshBasicMaterial({ color: 0x6f8fb4 });
  const b = new T.BoxGeometry(1, 1, 1);
  // Stepped 2-tier megatower silhouette for distant skyline depth
  const silGeo = mergeStaticParts(T, [
    { geo: b, pos: [0, 0.36, 0], scale: [1.0, 0.72, 1.0] },
    { geo: b, pos: [0, 0.84, 0], scale: [0.68, 0.28, 0.68] },
    { geo: b, pos: [0, 1.03, 0], scale: [0.16, 0.14, 0.16] },
  ], false);
  b.dispose();
  const im = makeInst(T, silGeo, mat, 640, true);
  const col = new T.Color();
  for (let i = 0; i < 640; i++) {
    const a = (i / 640) * Math.PI * 2;
    const r = 1080 + rand() * 600;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const wx = C.x + x, wz = C.z + z;
    if (Math.abs(wx) < 780 && Math.abs(wz) < 780) continue;
    if (BOSS_ARENAS.some((ar) => Math.hypot(wx - ar.x, wz - ar.z) < 90)) continue;
    const h = 40 + Math.pow(rand(), 2) * 220;
    const w = 16 + rand() * 28;
    const k = im.count++;
    putInst(im, k, x, -3.4, z, w, h, w, rand() * Math.PI);
    im.setColorAt(k, col.setScalar(0.7 + rand() * 0.3));
  }
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  const seaMat = new T.MeshBasicMaterial({ color: 0x2a86b8 });
  const sea = new T.Mesh(new T.RingGeometry(998, 2600, 96).rotateX(-Math.PI / 2), seaMat);
  sea.position.y = -3.45;
  sea.frustumCulled = false;
  return { meshes: [im, sea], mat, seaMat };
}

/* ---------- causeway deck + rails to Starlight Port (2 draw calls) ---------- */

function createCauseway(T, C, groundY, M) {
  const box = new T.BoxGeometry(1, 1, 1);
  const deck = [], rail = [];
  const ax = C.roadFrom[0], az = C.roadFrom[1];
  const dx = C.roadTo[0] - ax, dz = C.roadTo[1] - az;
  const dist = Math.hypot(dx, dz) || 1;
  const px = dz / dist, pz = -dx / dist;
  const rot = [0, Math.atan2(dx, dz), 0];
  const n = 36;
  const len = dist / n + 0.2;
  for (let i = 0; i < n; i++) {
    const wx = ax + dx * (i + 0.5) / n, wz = az + dz * (i + 0.5) / n;
    const x = wx - C.x, z = wz - C.z;
    const y = (groundY ? groundY(wx, wz) : C.y) - C.y;
    deck.push({ geo: box, pos: [x, y - 0.08, z], scale: [5.6, 0.24, len], rot });
    for (let s = -1; s <= 1; s += 2) {
      const ex = x + px * 2.7 * s, ez = z + pz * 2.7 * s;
      rail.push({ geo: box, pos: [ex, y + 1.0, ez], scale: [0.12, 0.12, len], rot });
      if (i % 3 === 0) rail.push({ geo: box, pos: [ex, y + 0.5, ez], scale: [0.16, 1.1, 0.16], rot });
    }
  }
  const meshes = [
    new T.Mesh(mergeStaticParts(T, deck, false), M.stone),
    new T.Mesh(mergeStaticParts(T, rail, false), M.steel),
  ];
  box.dispose();
  return { meshes };
}

/* ============================================================================
 * BUILD
 * ========================================================================== */

export function buildMetropolis(ctx) {
  const T = ctx.THREE;
  const C = ctx.city;
  const toon = ctx.toon || ((c, o) => new T.MeshToonMaterial(Object.assign({ color: c }, o || {})));
  const quality = ctx.quality == null ? 3 : ctx.quality;
  const env = {
    day: quality >= 1 ? makeSkyEnv(T, ctx.renderer, 'day') : null,
    dusk: quality >= 1 ? makeSkyEnv(T, ctx.renderer, 'dusk') : null,
    night: quality >= 1 ? makeSkyEnv(T, ctx.renderer, 'night') : null,
  };
  const basic = (color) => new T.MeshBasicMaterial({ color });
  const M = {
    paving: toon(0x758194),
    asphalt: toon(0x323948),
    paint: toon(0xbecad8),
    grass: toon(0x5fa85c),
    path: toon(0x8c877d),
    stone: toon(0x6c778a),
    steel: toon(0x2a3346),
    lake: toon(0x3fb8e0),
    neon: basic(0x6ff4ff),
    concrete: toon(0x9ca7b5),
    glow: basic(0xffffff),
    lampHead: basic(0xfff0c0),
    trunk: toon(0x8a5a3c),
    foliage: toon(0xffffff),
    archMetal: new T.MeshStandardMaterial({
      color: 0x42536e,
      metalness: env.day ? 0.58 : 0.28,
      roughness: env.day ? 0.32 : 0.48,
      envMap: env.day || null,
      envMapIntensity: 1.05,
    }),
    warmStone: toon(0xe6dfd2),
    floorSlab: toon(0xffffff),
    podiumStone: toon(0xffffff, { vertexColors: true }),
    spireBody: toon(0xffffff, { vertexColors: true }),
    bridgeGlass: new T.MeshStandardMaterial({
      color: 0xa4ecff,
      metalness: env.day ? 0.70 : 0.25,
      roughness: 0.12,
      transparent: true,
      opacity: 0.76,
      envMap: env.day || null,
      envMapIntensity: 1.3,
      emissive: new T.Color(0x4cb8e8),
      emissiveIntensity: 0.16,
    }),
  };
  // flat ground layers sit centimetres apart: depth offsets prevent flicker at long range
  const LAYER = { paving: 2, asphalt: 4, paint: 6, stone: 8, grass: 8, lake: 10, path: 12, steel: 13, neon: 15 };
  for (const k in LAYER) {
    M[k].polygonOffset = true;
    // A slope bias on the city-wide paving can draw it over indoor floors at grazing angles.
    M[k].polygonOffsetFactor = k === 'paving' ? 0 : -1;
    M[k].polygonOffsetUnits = -LAYER[k];
  }

  // no-build circles (local coords): village edge, boss arenas inside the disc, plus caller extras
  const keeps = [{ x: -C.x, z: -C.z, r: 205 }];
  for (let i = 0; i < BOSS_ARENAS.length; i++) {
    const a = BOSS_ARENAS[i];
    if (Math.hypot(a.x - C.x, a.z - C.z) < C.r + 60) {
      keeps.push({ x: a.x - C.x, z: a.z - C.z, r: a.id === 'ignis' ? 120 : 70 });
    }
  }
  for (const k of ctx.extraKeeps || []) keeps.push({ x: k.x - C.x, z: k.z - C.z, r: k.r, pave: true });

  const root = new T.Group();
  root.name = 'aether_metro';
  root.position.set(C.x, C.y, C.z);

  const rand = makeRng(SEED);
  const ground = buildStatic(T, M, keeps);
  const facade = createFacade(T, env.day, C.y);
  const beaconPack = createBeaconMaterial(T);
  const city = planCity(rand, keeps);
  const brandAtlases = createBrandSignAtlases(T, city.towers, quality);
  const brandSignMats = [
    createBrandSignMaterial(T, brandAtlases.hAtlases[0], brandAtlases.hCols, brandAtlases.hRows),
    createBrandSignMaterial(T, brandAtlases.hAtlases[1], brandAtlases.hCols, brandAtlases.hRows),
    createBrandSignMaterial(T, brandAtlases.vAtlases[0], brandAtlases.vCols, brandAtlases.vRows),
    createBrandSignMaterial(T, brandAtlases.vAtlases[1], brandAtlases.vCols, brandAtlases.vRows),
  ];
  const brandSigns = {
    hCols: brandAtlases.hCols,
    hRows: brandAtlases.hRows,
    vCols: brandAtlases.vCols,
    vRows: brandAtlases.vRows,
    perAtlas: brandAtlases.perAtlas,
    hMats: [brandSignMats[0], brandSignMats[1]],
    vMats: [brandSignMats[2], brandSignMats[3]],
  };
  const towers = createTowers(T, city, facade.material, brandSigns, beaconPack, M);
  const storefronts = buildCityStorefronts(T, root, city.towers, { toon, quality, cityY: C.y });
  if (storefronts && storefronts.group && storefronts.group.parent !== root) {
    root.add(storefronts.group);
  }
  const onSetDetailed = (t, detailed) => {
    towers.setDetailed(t, detailed);
    if (storefronts && storefronts.setDetailed) storefronts.setDetailed(t, detailed);
  };
  const storeys = createStoreys(T, root, C, city.towers, onSetDetailed, PITCH, quality, ctx.onLiftArrival);
  const propPlan = planProps(ground.roads, keeps, rand, city.towers);
  const props = createProps(T, propPlan, M);
  const spire = createSpire(T, M);
  const traffic = createTraffic(T, toon);
  const causeway = createCauseway(T, C, ctx.groundY, M);
  const horizon = createHorizon(T, C, makeRng(SEED + 1));
  root.add(...ground.meshes, ...towers.meshes, ...props.meshes, ...spire.meshes,
    ...traffic.meshes, ...causeway.meshes, ...horizon.meshes);
  traffic.meshes.forEach((m) => {
    m.frustumCulled = false;
    m.visible = quality > 1;
  });

  /* ---------- collision (spatial hash, exact tower height aligned) ---------- */
  const colliders = createColliderGrid();
  for (let i = 0; i < city.towers.length; i++) {
    const t = city.towers[i];
    colliders.add(t.x - t.pw / 2, t.z - t.pd / 2, t.x + t.pw / 2, t.z + t.pd / 2, t, t.h);
  }
  colliders.add(-15, -15, 15, 15, null, 360);
  colliders.add(982.5, -27.5, 985.5, -24.5, null, 16);
  colliders.add(982.5, 24.5, 985.5, 27.5, null, 16);
  for (let i = -22; i <= 22; i++) {
    for (let j = -22; j <= 22; j++) {
      const l = propPlan.lamps.cell(i, j);
      if (l) for (let q = 0; q < l.length; q += 3) colliders.add(l[q] - 0.15, l[q + 1] - 0.15, l[q] + 0.15, l[q + 1] + 0.15, null, 7.6);
      const tr = propPlan.trees.cell(i, j);
      if (!tr) continue;
      for (let q = 0; q < tr.length; q += 4) {
        const h = 0.32 * tr[q + 2];
        colliders.add(tr[q] - h, tr[q + 1] - h, tr[q] + h, tr[q + 1] + h, null, 8.5);
      }
    }
  }

  /* ---------- night + update (0 per-frame GC) ---------- */
  const col = new T.Color();
  let glow = -1;
  function applyNight(g) {
    facade.uniforms.uNight.value = g;
    beaconPack.uniforms.uNight.value = g;
    spire.holoUniforms.uNight.value = g;
    const signGlow = 0.92 + g * 0.95;
    for (let i = 0; i < brandSignMats.length; i++) {
      const u = brandSignMats[i]?.userData?.uGlow;
      if (u && typeof u === 'object' && 'value' in u) u.value = signGlow;
    }
    M.lampHead.color.setHex(0x8a90a0).lerp(col.setHex(0xfff0c0), g);
    M.neon.color.setHex(0x6ff4ff).multiplyScalar(0.42 + g * 0.85);
    M.glow.color.setScalar(0.55 + g * 0.85);
    M.bridgeGlass.emissive.setHex(0x4cb8e8).lerp(col.setHex(0xffe09e), g * 0.55);
    M.bridgeGlass.emissiveIntensity = 0.14 + g * 0.85;
    traffic.material.color.setHex(g > 0.5 ? 0xfff4c8 : 0x2a2f38);
    horizon.mat.color.setHex(0x6f8fb4).lerp(col.setHex(0x16213f), g);
    horizon.seaMat.color.setHex(0x2a86b8).lerp(col.setHex(0x0b2040), g);
    const next = g < 0.25 ? env.day : g < 0.72 ? env.dusk : env.night;
    if (next) {
      facade.material.envMap = next;
      M.archMetal.envMap = next;
      M.bridgeGlass.envMap = next;
    }
  }

  function update(dt, t, playerPos, night = 0) {
    const x = playerPos ? playerPos.x - C.x : 0;
    const z = playerPos ? playerPos.z - C.z : 0;
    const d = Math.hypot(x, z);
    root.visible = d < C.r + 260;
    storeys.update(dt, x, z, night, playerPos);
    if (!root.visible) {
      props.clearVisible();
      return;
    }
    const inside = d < C.r + 2;
    // Keep the skyline and causeway in view. From the village the tiny shop
    // props alone cost more than a million triangles, even behind the camera.
    if (storefronts?.group) {
      const shops = storefronts.group;
      shops.visible = d < C.r + (shops.visible ? 120 : 105);
    }
    horizon.meshes[0].visible = inside;
    horizon.meshes[1].visible = inside;
    props.stream(x, z, false, d < C.r + 60);
    if (quality > 1 && dt > 0) traffic.update(dt, x, z);
    spire.update(t);
    if (storefronts?.group?.visible) storefronts.update(t, night);
    beaconPack.uniforms.uTime.value = t;
    const g = Math.round(clamp(night, 0, 1) * 10) / 10;
    if (g !== glow) {
      glow = g;
      applyNight(g);
    }
  }

  function dispose() {
    if (root.parent) root.parent.remove(root);
    storeys.dispose();
    if (storefronts && storefronts.dispose) storefronts.dispose();
    if (brandAtlases && brandAtlases.dispose) brandAtlases.dispose();
    traffic.dispose();
    const used = new Set([
      ...Object.values(M),
      ...ground.geoms,
      ...Object.values(env),
      facade.material,
      ...brandSignMats,
      beaconPack.material,
      spire.holoMat,
    ]);
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (!(o.userData && o.userData.sharedGLB)) {
        used.add(o.geometry);
        used.add(o.material);
      }
      if (o.isInstancedMesh) o.dispose();
    });
    used.forEach((r) => { if (r && r.dispose) r.dispose(); });
  }

  if (ctx.scene) ctx.scene.add(root);

  const brandStats = city.brandStats || {
    totalAssigned: city.towers.length,
    uniqueNames: city.towers.length,
    categoryCounts: {},
    minFloors: 1,
    maxFloors: 28,
  };

  function getBuildingAt(wx, wz) {
    const lx = wx - C.x;
    const lz = wz - C.z;
    for (let i = 0; i < city.towers.length; i++) {
      const t = city.towers[i];
      if (Math.abs(lx - t.x) <= t.pw * 0.5 + 2.5 && Math.abs(lz - t.z) <= t.pd * 0.5 + 2.5) {
        return t;
      }
    }
    return null;
  }

  function getBrandStats() {
    return {
      ...brandStats,
      towers: city.towers.length,
      categoryTotal: Object.keys(BRAND_CATEGORIES || {}).length,
      roofCapH: ROOF_CAP_H,
    };
  }

  return {
    root,
    update,
    dispose,
    upgradeTrees(treeLib) { return props.upgradeTrees(treeLib, root); },
    getTreeCounts() { return props.getTreeCounts(); },
    collideWalls(pos, rad = 0.45, airborne = false) {
      colliders.resolve(pos, C.x, C.z, rad, airborne, C.y);
      if (!airborne) storeys.collide(pos, rad);
    },
    floorAt: storeys.floorAt,
    isIndoor: storeys.isIndoor,
    inLift: storeys.inLift,
    roomOrigin: storeys.roomOrigin,
    checkpoint: storeys.checkpoint,
    restoreFloor: storeys.restoreFloor,
    shopAt: storeys.shopAt,
    interact: storeys.interact,
    getInteractPrompt: storeys.getInteractPrompt,
    constrainCamera: storeys.constrainCamera,
    entrances: storeys.entrances,
    towers: city.towers,
    bridges: city.bridges,
    getBrandStats,
    getBuildingAt,
    isInside(wx, wz) {
      if (Math.hypot(wx - C.x, wz - C.z) > C.r + 4) return false;
      for (let k = 0; k < keeps.length; k++) {
        if (keeps[k].pave) continue;
        if (Math.hypot(wx - C.x - keeps[k].x, wz - C.z - keeps[k].z) < keeps[k].r) return false;
      }
      return true;
    },
    plazaPos: { x: C.x, z: C.z },
    stats: {
      towers: city.towers.length,
      bridges: city.bridges.length,
      cars: traffic.count,
      lamps: propPlan.nl,
      trees: propPlan.nt,
      colliders: colliders.count(),
      meshes: root.children.length,
      uniqueBrands: brandStats.uniqueNames,
      categories: Object.keys(brandStats.categoryCounts || {}).length,
      floorRange: [brandStats.minFloors, brandStats.maxFloors],
      storefrontDC: storefronts ? storefronts.drawCalls : 0,
      storefrontProps: storefronts ? storefronts.propCount : 0,
    },
  };
}
