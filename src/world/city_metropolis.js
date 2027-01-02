// Aether Metropolis — 2km Makoto Shinkai anime megacity district, instanced for 60 FPS.
// ctx: { THREE, renderer, scene, groundY, toon, OUT_THIN, city: METROPOLIS, quality }
// Architecture: 100% unique city brands & true floor-count geometry (1F..28F),
// 4 sculpted skyscraper archetypes + physical per-floor slab bands and window reflections,
// 3D balconies & railings, tall-tower corner pilasters & crown frames, rooftop skyline architecture,
// 4 unique HD brand sign atlases (2H + 2V), category 3D storefronts, arched skybridges,
// upgraded crystalline central spire & Hero Plaza, multi-puff anime trees, live traffic & spatial hash.

import { mergeStaticParts, BOSS_ARENAS } from './world_map.js';
import { createStoreys } from './metro_storeys.js';
import {
  streetMaterial,
  carGeometry,
  taxiGeometry,
  vanGeometry,
  createHeadlightPoolResources,
  streetFurnitureGeometries,
  crossingGeometry,
} from './metro_streets.js';
import { createMetroPedestrians } from './metro_pedestrians.js';
import { createBlockMap, reflectionGLSL } from './metro_glazing.js';
import { precastMaterial } from './metro_finishes.js';
import {
  PODIUM_1F_H,
  PODIUM_2F_H,
  UPPER_FLOOR_H,
  floorElevation,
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
    ? [0x1c2868, 0xf26b78, 0xffb866]
    : kind === 'night'
      ? [0x050b22, 0x162b5c, 0x2c427a]
      : [0x1262d8, 0x76ccff, 0xfff1d8];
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
        sunK: { value: kind === 'night' ? 0.22 : (kind === 'dusk' ? 1.15 : 1.05) },
      },
      vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: [
        'uniform vec3 c0,c1,c2;uniform float sunK;varying vec3 vP;',
        'void main(){',
        '  vec3 d=length(vP)>1e-5?normalize(vP):vec3(0.0,1.0,0.0);',
        '  float y=clamp(d.y,-1.0,1.0);',
        '  float yp=clamp(y,0.0,1.0);',
        '  float up=yp/(0.46+0.54*yp);',
        '  vec3 col=y>0.0?mix(c1,c0,up):mix(c1,c2,clamp(-y*2.6,0.0,1.0));',
        '  float horBand=1.0-clamp(abs(y)*5.5,0.0,1.0);',
        '  col=mix(col,c2,horBand*horBand*0.42);',
        '  float s0=clamp(dot(d,vec3(0.6752,0.5524,0.4910)),0.0,1.0);',
        '  float s2=s0*s0;float s4=s2*s2;float s8=s4*s4;float s16=s8*s8;float s32=s16*s16;float s64=s32*s32;',
        '  float sd=(s64*s16*s8+s8*0.18)*sunK;',
        '  gl_FragColor=vec4(clamp(col+sd*vec3(1.55,1.42,1.20),vec3(0.0),vec3(3.0)),1.0);',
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

/* ---------- live multi-type traffic (96 moving + parked side-street cars, 3 silhouettes + headlight/brake glow) ---------- */

// East-bound lanes stop at x = 610: the main boulevard is cut there by the Ignis caldera keep-out.
function createTraffic(T, crossings, parkedCars = [], envMap = null) {
  const rnd = makeRng(777);
  const sedanPalette = [0x1c2638, 0xe8edf2, 0xa82028, 0x45505e, 0x285a86, 0xb6c0cc, 0x26403a, 0xc87434];
  const taxiPalette = [0xf6c026, 0x1b8f5e, 0xf2ede0, 0x2468b4];
  const vanPalette = [0xeaf0f6, 0x2b6496, 0x35485c, 0x459278, 0xd8a846];
  const palettes = [sedanPalette, taxiPalette, vanPalette];

  const cars = [];
  const lanes = [
    { axis: 'x', fixed: 5.5, from: 130, to: 610, n: 12 },
    { axis: 'x', fixed: 5.5, from: -960, to: -130, n: 12 },
    { axis: 'x', fixed: -5.5, from: 610, to: 130, n: 12 },
    { axis: 'x', fixed: -5.5, from: -130, to: -960, n: 12 },
    { axis: 'z', fixed: -5.5, from: 130, to: 960, n: 12 },
    { axis: 'z', fixed: -5.5, from: -960, to: -130, n: 12 },
    { axis: 'z', fixed: 5.5, from: 960, to: 130, n: 12 },
    { axis: 'z', fixed: 5.5, from: -130, to: -960, n: 12 },
  ];

  const movCounts = [0, 0, 0];
  for (let l = 0; l < lanes.length; l++) {
    const lane = lanes[l];
    const first = cars.length;
    for (let i = 0; i < lane.n; i++) {
      const rKind = rnd();
      const kind = rKind < 0.54 ? 0 : (rKind < 0.79 ? 1 : 2);
      const slot = movCounts[kind]++;
      const pal = palettes[kind];
      cars.push({
        lane,
        ahead: first + (i + 1) % lane.n,
        speed: 0,
        brake: 0,
        s: lane.from + (lane.to - lane.from) * ((i + 0.3 + rnd() * 0.4) / lane.n),
        v: kind === 2 ? (7.5 + rnd() * 4.5) : (9.5 + rnd() * 6.5),
        kind,
        slot,
        hex: pal[Math.floor(rnd() * pal.length)],
      });
    }
  }

  // Group parked side-street cars into Sedan (0) and Van (2) meshes for 0 extra draw calls!
  const parkedByKind = [[], [], []];
  for (let i = 0; i < parkedCars.length; i++) {
    const pk = parkedCars[i];
    const k = pk.kind === 2 ? 2 : 0;
    parkedByKind[k].push(pk);
  }

  const geosByKind = [carGeometry(T), taxiGeometry(T), vanGeometry(T)];
  const bodyMat = new T.MeshStandardMaterial({
    roughness: 0.24,
    metalness: 0.38,
    envMap: envMap || null,
    envMapIntensity: 1.05,
  });
  const trimMat = new T.MeshStandardMaterial({
    roughness: 0.40,
    metalness: 0.18,
    vertexColors: true,
    envMap: envMap || null,
    envMapIntensity: 0.85,
  });
  const headMat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const brakeMat = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  const groups = [];
  const meshes = [];
  for (let k = 0; k < 3; k++) {
    const [bGeo, tGeo, hGeo, brGeo] = geosByKind[k];
    const totalStatic = Math.max(1, movCounts[k] + parkedByKind[k].length);
    const totalMov = Math.max(1, movCounts[k]);
    const body = new T.InstancedMesh(bGeo, bodyMat, totalStatic);
    const trim = new T.InstancedMesh(tGeo, trimMat, totalStatic);
    const head = new T.InstancedMesh(hGeo, headMat, totalMov);
    const brake = new T.InstancedMesh(brGeo, brakeMat, totalMov);
    body.count = movCounts[k] + parkedByKind[k].length;
    trim.count = movCounts[k] + parkedByKind[k].length;
    head.count = movCounts[k];
    brake.count = movCounts[k];
    body.castShadow = true;
    body.receiveShadow = true;
    body.frustumCulled = trim.frustumCulled = head.frustumCulled = brake.frustumCulled = false;
    groups.push({ bGeo, tGeo, hGeo, brGeo, body, trim, head, brake });
    meshes.push(body, trim, head, brake);
  }

  const poolRes = createHeadlightPoolResources(T);
  const headlightPools = new T.InstancedMesh(poolRes.geo, poolRes.mat, Math.max(1, cars.length));
  headlightPools.count = cars.length;
  headlightPools.frustumCulled = false;
  headlightPools.visible = false;
  meshes.push(headlightPools);

  const _m = new T.Matrix4();
  const _q = new T.Quaternion();
  const _e = new T.Euler();
  const _p = new T.Vector3();
  const _s = new T.Vector3(1, 1, 1);
  const _col = new T.Color();

  // Assign fleet colors for moving cars + initial brake colors
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const grp = groups[c.kind];
    grp.body.setColorAt(c.slot, _col.setHex(c.hex));
    grp.brake.setColorAt(c.slot, _col.setRGB(0.65, 0.10, 0.08));
    headlightPools.setColorAt(i, _col.setRGB(1.0, 0.45, 0.0));
  }

  // Place neatly parked cars along side-street curbs once at build time
  for (let k = 0; k < 3; k++) {
    const list = parkedByKind[k];
    const grp = groups[k];
    for (let j = 0; j < list.length; j++) {
      const pk = list[j];
      const idx = movCounts[k] + j;
      _e.set(0, pk.ry, 0);
      _q.setFromEuler(_e);
      _p.set(pk.x, 0.018, pk.z);
      _s.set(0.96 + 0.03 * (j % 3), 0.98 + 0.04 * (j % 2), 0.98);
      _m.compose(_p, _q, _s);
      grp.body.setMatrixAt(idx, _m);
      grp.trim.setMatrixAt(idx, _m);
      grp.body.setColorAt(idx, _col.setHex(pk.hex));
    }
    grp.body.instanceMatrix.needsUpdate = true;
    grp.trim.instanceMatrix.needsUpdate = true;
    if (grp.body.instanceColor) grp.body.instanceColor.needsUpdate = true;
    if (grp.brake.instanceColor) grp.brake.instanceColor.needsUpdate = true;
  }
  if (headlightPools.instanceColor) headlightPools.instanceColor.needsUpdate = true;

  let nightFactor = 0;
  let trafficVisible = true;

  function setNight(g) {
    nightFactor = clamp(g, 0, 1);
    headMat.color.setScalar(0.84 + 1.48 * nightFactor);
    poolRes.uniforms.uNight.value = nightFactor;
    headlightPools.visible = trafficVisible && nightFactor > 0.08;
  }

  function setWetness(w) {
    poolRes.uniforms.uWetness.value = clamp(w, 0, 1);
  }

  function setEnvironment(e) {
    bodyMat.envMap = e || null;
    trimMat.envMap = e || null;
  }

  function setVisible(vis) {
    trafficVisible = !!vis;
    for (let i = 0; i < meshes.length; i++) {
      meshes[i].visible = trafficVisible;
    }
    headlightPools.visible = trafficVisible && nightFactor > 0.08;
  }

  function placeMoving(i, c, x, z, ry) {
    const grp = groups[c.kind];
    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _p.set(x, 0.018, z);
    const sx = c.kind === 2 ? (0.97 + 0.03 * (i % 3)) : (0.94 + 0.038 * (i % 4));
    const sy = c.kind === 2 ? (0.98 + 0.05 * (i % 2)) : (0.98 + 0.05 * (i % 3));
    _s.set(sx, sy, 1);
    _m.compose(_p, _q, _s);
    grp.body.setMatrixAt(c.slot, _m);
    grp.trim.setMatrixAt(c.slot, _m);
    grp.head.setMatrixAt(c.slot, _m);
    grp.brake.setMatrixAt(c.slot, _m);
    headlightPools.setMatrixAt(i, _m);

    // Dynamic crimson brake lights brighten sharply when slowing/stopped at red lights!
    const br = c.brake;
    const baseTail = 0.58 + 0.62 * nightFactor;
    const brakeBoost = br * (0.95 + 1.15 * nightFactor);
    const rCol = baseTail + brakeBoost;
    const gCol = 0.09 + br * 0.14 * nightFactor;
    const bCol = 0.07 + br * 0.10 * nightFactor;
    grp.brake.setColorAt(c.slot, _col.setRGB(rCol, gCol, bCol));

    // Ground pool intensity: steady headlights + intensified red rear glow when braking!
    headlightPools.setColorAt(i, _col.setRGB(c.kind === 2 ? 1.12 : 1.0, 0.40 + 0.95 * br, 0));
  }

  function update(dt, phase) {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      const lane = c.lane;
      const dir = lane.to > lane.from ? 1 : -1;
      const len = Math.abs(lane.to - lane.from);
      let clearance = ((cars[c.ahead].s - c.s) * dir + len) % len - 7.3;
      const junction = Math.round(c.s / PITCH) * PITCH;
      const toStop = (junction - c.s) * dir - ROAD_HW - 8.1;
      if (phase !== 0 && toStop >= 0 && crossings[lane.axis].has(junction)) {
        clearance = Math.min(clearance, toStop);
      }
      clearance = Math.max(0, clearance);
      const prevSpeed = c.speed;
      c.speed = Math.min(c.v, c.speed + 3.6 * dt, Math.sqrt(10 * clearance));
      const isBraking = (c.speed < prevSpeed - 0.05) || c.speed < 2.2 || clearance < 6.5;
      const brakeTarget = isBraking ? 1 : 0;
      c.brake = dt > 0 ? clamp(c.brake + (brakeTarget - c.brake) * Math.min(1, dt * 8.0), 0, 1) : brakeTarget;
      c.s += dir * Math.min(clearance, c.speed * dt);
      if ((c.s - lane.to) * dir > 0) c.s -= dir * len;
      let x, z, ry;
      if (lane.axis === 'x') {
        x = c.s;
        z = lane.fixed;
        ry = dir > 0 ? 0 : Math.PI;
      } else {
        x = lane.fixed;
        z = c.s;
        ry = -dir * Math.PI / 2;
      }
      placeMoving(i, c, x, z, ry);
    }
    for (let k = 0; k < 3; k++) {
      const grp = groups[k];
      grp.body.instanceMatrix.needsUpdate = true;
      grp.trim.instanceMatrix.needsUpdate = true;
      grp.head.instanceMatrix.needsUpdate = true;
      grp.brake.instanceMatrix.needsUpdate = true;
      if (grp.brake.instanceColor) grp.brake.instanceColor.needsUpdate = true;
    }
    headlightPools.instanceMatrix.needsUpdate = true;
    if (headlightPools.instanceColor) headlightPools.instanceColor.needsUpdate = true;
  }

  update(0, 0);
  return {
    meshes,
    material: headMat,
    count: cars.length + parkedCars.length,
    movingCount: cars.length,
    parkedCount: parkedCars.length,
    setNight,
    setWetness,
    setEnvironment,
    setVisible,
    update,
    dispose() {
      for (let k = 0; k < 3; k++) {
        const g = groups[k];
        g.bGeo.dispose();
        g.tGeo.dispose();
        g.hGeo.dispose();
        g.brGeo.dispose();
        g.body.dispose();
        g.trim.dispose();
        g.head.dispose();
        g.brake.dispose();
      }
      poolRes.geo.dispose();
      poolRes.mat.dispose();
      headlightPools.dispose();
      bodyMat.dispose();
      trimMat.dispose();
      headMat.dispose();
      brakeMat.dispose();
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

// Six facade styles share the parallax interiors, sky and block reflections.
const FACADE_GLSL = [
  'if (distance(vInstXZ, uInterior) < 0.1) discard;',
  'vec3 fcHN = vec3(vWN.x, 0.0, vWN.z);',
  'float fcHLen = length(fcHN);',
  'float fcSide = smoothstep(0.32, 0.62, fcHLen);',
  'vec2 fcDir = fcHLen > 1e-4 ? (fcHN.xz / fcHLen) : vec2(1.0, 0.0);',
  'vec3 fcTan = vec3(-fcDir.y, 0.0, fcDir.x);',
  'float fcU = dot(vWP.xz - uCityOrigin.xz - vInstXZ, fcTan.xz);',
  'float fcY = max(vWP.y - uCityOrigin.y, 0.0);',
  'float fcBldH = fcHash(floor(vInstXZ * 0.15) + vec2(7.3, 19.1));',
  'float fcFloors = max(vFacadeMeta.x, 1.0);',
  'float fcStyleId = floor(vFacadeMeta.y + 0.5);',
  'float fcBayW = max(vFacadeMeta.z, 1.8);',
  'float fcWarmK = clamp(vFacadeMeta.w, 0.0, 1.0);',
  'float fcLobby = 1.0 - smoothstep(10.40, 10.85, fcY);',
  'float fcNormY = mix(clamp(vNormY, 0.0, 1.0), clamp((vNormY - 0.04) / 0.82, 0.0, 1.0), fcLobby);',
  'float fcRoofCap = (1.0 - fcLobby) * step(0.999, vNormY);',
  'float floorRow = fcNormY * fcFloors;',
  'float fcBayU = mix(fcBayW, max(fcBayW * 1.18, 3.8), fcLobby);',
  'vec2 fcQ = vec2(fcU / fcBayU, floorRow);',
  'vec2 fcC = floor(fcQ);',
  'vec2 fcF = fract(fcQ);',
  'float fcAA = clamp(max(fwidth(fcQ.x), fwidth(fcQ.y)) * 1.80, 0.0, 1.0);',
  'float fcNear = 1.0 - fcAA;',
  'float isS0 = step(fcStyleId, 0.5);',
  'float isS1 = step(0.5, fcStyleId) * step(fcStyleId, 1.5);',
  'float isS2 = step(1.5, fcStyleId) * step(fcStyleId, 2.5);',
  'float isS3 = step(2.5, fcStyleId) * step(fcStyleId, 3.5);',
  'float isS4 = step(3.5, fcStyleId) * step(fcStyleId, 4.5);',
  'float isS5 = step(4.5, fcStyleId);',
  'float fcMulX = 0.19;',
  'fcMulX = mix(fcMulX, 0.052, isS1);',
  'fcMulX = mix(fcMulX, 0.21, isS2);',
  'fcMulX = mix(fcMulX, 0.14, isS3);',
  'fcMulX = mix(fcMulX, 0.12, isS4);',
  'fcMulX = mix(fcMulX, 0.068, isS5);',
  'float fcSpanLo = 0.22;',
  'fcSpanLo = mix(fcSpanLo, 0.08, isS1);',
  'fcSpanLo = mix(fcSpanLo, 0.20, isS2);',
  'fcSpanLo = mix(fcSpanLo, 0.18, isS3);',
  'fcSpanLo = mix(fcSpanLo, 0.12, isS4);',
  'fcSpanLo = mix(fcSpanLo, 0.25, isS5);',
  'float fcSpanHi = 0.82;',
  'fcSpanHi = mix(fcSpanHi, 0.93, isS1);',
  'fcSpanHi = mix(fcSpanHi, 0.84, isS2);',
  'fcSpanHi = mix(fcSpanHi, 0.86, isS3);',
  'fcSpanHi = mix(fcSpanHi, 0.89, isS4);',
  'fcSpanHi = mix(fcSpanHi, 0.82, isS5);',
  'fcMulX = mix(fcMulX, 0.072, fcLobby);',
  'fcSpanLo = mix(fcSpanLo, 0.05, fcLobby);',
  'fcSpanHi = mix(fcSpanHi, 0.92, fcLobby);',
  'float fcVertMul = max(step(fcF.x, fcMulX), step(1.0 - fcMulX, fcF.x));',
  'float fcArchDy = max(fcF.y - 0.62, 0.0);',
  'float fcArchDx = abs(fcF.x - 0.5);',
  'float fcArchR = length(vec2(fcArchDx * 1.62, fcArchDy * 2.15));',
  'float fcArchCorner = isS2 * (1.0 - fcLobby) * step(0.62, fcF.y) * step(0.46, fcArchR);',
  'float fcFanArc = step(abs(fcArchR - 0.24), 0.025) * step(0.62, fcF.y);',
  'float fcFanSpokes = max(step(fcArchDx, 0.016), step(abs(fcArchDx * 1.15 - fcArchDy * 1.12), 0.019));',
  'float fcFanRib = isS2 * (1.0 - fcLobby) * step(0.62, fcF.y) * (1.0 - fcArchCorner) * max(fcFanArc, fcFanSpokes) * fcNear * 0.82;',
  'float fcKumikoV = step(0.74, sin(fcF.x * 25.1327));',
  'float fcKumikoH = step(0.84, sin(fcF.y * 31.4159)) * step(fcSpanLo, fcF.y) * step(fcF.y, fcSpanHi);',
  'float fcKumikoBar = step(abs(fcF.y - 0.56), 0.022);',
  'float fcTimberSlat = isS3 * max(max(fcKumikoV, fcKumikoH * 0.78), fcKumikoBar) * fcNear * (1.0 - fcLobby * 0.55) * 0.75;',
  'float fcInBalcY = step(fcSpanLo, fcF.y) * step(fcF.y, fcSpanLo + 0.24) * (1.0 - fcLobby);',
  'float fcBalcTop = step(abs(fcF.y - (fcSpanLo + 0.23)), 0.018);',
  'float fcBalcBars = step(0.76, sin(fcF.x * 43.982));',
  'float fcBalcScroll = step(abs(length(vec2((fcF.x - 0.5) * 3.8, (fcF.y - (fcSpanLo + 0.115)) * 8.5)) - 0.55), 0.12);',
  'float fcIronRail = isS4 * fcInBalcY * clamp(fcBalcTop + fcBalcBars * 0.82 + fcBalcScroll * 0.72, 0.0, 1.0) * fcNear;',
  'float fcDiagA = abs(fract((fcU / (fcBayU * 2.5)) + floorRow * 0.5) - 0.5);',
  'float fcDiagB = abs(fract((fcU / (fcBayU * 2.5)) - floorRow * 0.5) - 0.5);',
  'float fcXBrace = isS1 * (1.0 - fcLobby) * max(step(fcDiagA, 0.032), step(fcDiagB, 0.032)) * fcNear * 0.72;',
  'float fcHorzSpan = max(step(fcF.y, fcSpanLo), step(fcSpanHi, fcF.y));',
  'float fcTransom = (step(abs(fcF.y - 0.66), 0.019) * (1.0 - fcLobby) * (1.0 - isS2) + step(abs(fcF.y - 0.48), 0.020) * fcLobby) * fcNear * (0.62 - isS1 * 0.34 + isS4 * 0.22);',
  'float fcFrame = clamp(max(max(fcVertMul, fcHorzSpan), fcArchCorner), 0.0, 1.0);',
  'float fcGlass = (1.0 - fcFrame) * (1.0 - fcRoofCap) * fcSide * (1.0 - fcAA * 0.85);',
  'vec3 fcViewRaw = cameraPosition - vWP;',
  'vec3 fcV = length(fcViewRaw) > 1e-5 ? normalize(fcViewRaw) : vec3(0.0, 0.0, 1.0);',
  'float fcNdotV = clamp(abs(dot(vWN, fcV)), 0.0, 1.0);',
  'float fcInvNV = 1.0 - fcNdotV;',
  'float fcFresnel = fcInvNV * fcInvNV * fcInvNV;',
  'float fcNight = clamp(uNight, 0.0, 1.0);',
  'float fcDusk = sin(fcNight * 3.14159265);',
  'float fcDay = 1.0 - fcNight;',
  'float fcNightK = smoothstep(0.08, 0.94, fcNight);',
  'float fcFaceSeed = dot(floor(fcDir * 4.0 + 0.5), vec2(17.0, 31.0));',
  'vec2 fcRoomCell = vec2(floor(fcC.x * 0.5), fcC.y);',
  'float fcRoomH = fcHash(fcRoomCell + vec2(fcFaceSeed, fcBldH * 53.0));',
  'float fcWinH = fcHash(fcC + vec2(fcFaceSeed + 5.0, fcBldH * 29.0));',
  'float fcOcc = mix(fcRoomH, fcWinH, 0.32);',
  'float fcLitThresh = mix(0.50, 0.38, step(0.5, fcBldH));',
  'float fcLit = clamp(step(fcLitThresh, fcOcc) * (1.0 - fcRoofCap) + fcLobby * 0.95, 0.0, 1.0);',
  'vec3 fcRayIn = -fcV;',
  'float fcRU = dot(fcRayIn, fcTan) * mix(0.58, 0.72, fcLobby);',
  'float fcRY = fcRayIn.y;',
  'float fcRD = max(dot(fcRayIn, -vWN), 0.16);',
  'float fcRoomU = mix(fract(fcQ.x * 0.5), fcF.x, fcLobby);',
  'float fcRoomV = clamp((fcF.y - fcSpanLo) / max(fcSpanHi - fcSpanLo, 0.12), 0.0, 1.0);',
  'float fcRoomDepth = mix(0.86, 1.18, fcLobby);',
  'float fcTBack = fcRoomDepth / fcRD;',
  'float fcTCeil = fcRY > 0.002 ? (1.0 - fcRoomV) / fcRY : 99.0;',
  'float fcTFloor = fcRY < -0.002 ? (-fcRoomV) / fcRY : 99.0;',
  'float fcTSide = fcRU > 0.002 ? (1.0 - fcRoomU) / fcRU : (fcRU < -0.002 ? (-fcRoomU) / fcRU : 99.0);',
  'float fcTHit = min(fcTBack, min(min(fcTCeil, fcTFloor), fcTSide));',
  'float fcHitZ = clamp(fcTHit * fcRD / fcRoomDepth, 0.0, 1.0);',
  'float fcHitU = clamp(fcRoomU + fcTHit * fcRU, 0.0, 1.0);',
  'float fcHitV = clamp(fcRoomV + fcTHit * fcRY, 0.0, 1.0);',
  'float fcIsCeil = step(fcTCeil, min(fcTBack, min(fcTFloor, fcTSide)) + 0.001) * step(0.002, fcRY);',
  'float fcIsFloor = step(fcTFloor, min(fcTBack, min(fcTCeil, fcTSide)) + 0.001) * step(fcRY, -0.002);',
  'float fcIsBack = step(fcTBack, min(min(fcTCeil, fcTFloor), fcTSide) + 0.001);',
  'float fcOfficeLED = max(step(abs(fcHitZ - 0.36), 0.09), step(abs(fcHitZ - 0.72), 0.09)) * step(0.14, fcHitU) * step(fcHitU, 0.86);',
  'float fcChandelier = smoothstep(0.24, 0.07, length(vec2((fcHitU - 0.5) * 1.2, fcHitZ - 0.45)));',
  'float fcPendants = max(smoothstep(0.15, 0.05, length(vec2(fcHitU - 0.28, fcHitZ - 0.42))), smoothstep(0.15, 0.05, length(vec2(fcHitU - 0.72, fcHitZ - 0.42))));',
  'float fcShopSpots = max(smoothstep(0.14, 0.04, length(vec2(fcHitU - 0.25, fcHitZ - 0.35))), max(smoothstep(0.14, 0.04, length(vec2(fcHitU - 0.50, fcHitZ - 0.35))), smoothstep(0.14, 0.04, length(vec2(fcHitU - 0.75, fcHitZ - 0.35)))));',
  'float fcCeilFix = mix(fcPendants, fcOfficeLED, clamp(isS1 + isS5, 0.0, 1.0));',
  'fcCeilFix = mix(fcCeilFix, fcChandelier, isS2);',
  'fcCeilFix = mix(fcCeilFix, fcShopSpots, fcLobby);',
  'float fcCeilGlow = fcIsCeil * fcCeilFix * fcNear;',
  'float fcCurtainHas = step(0.35, fract(fcRoomH * 7.1)) * clamp(isS0 + isS2 + isS4, 0.0, 1.0) * (1.0 - fcLobby);',
  'float fcDrapeWidth = .11 + .19 * fract(fcRoomH * 17.3) - .075 * sin(fcRoomV * 3.14159);',
  'float fcDrapery = fcCurtainHas * step(min(fcF.x,1.-fcF.x)-fcMulX,fcDrapeWidth) * fcNear;',
  'float fcFolds = .77 + .23 * sin(fcF.x * 114. + 2. * sin(fcRoomV * 3.14));',
  'float fcShelfRow = step(0.80, fract(fcHitV * 4.5)) * step(fcHitV, 0.78) * step(0.12, fcHitU) * step(fcHitU, 0.88);',
  'float fcDeskSil = step(fcHitV, 0.34) * step(0.16, fcHitU) * step(fcHitU, 0.84) * (1.0 - step(0.42, abs(fcHitU - 0.5)));',
  'float fcMonitorGlow = isS1 * fcIsBack * step(0.33, fcHitV) * step(fcHitV, 0.50) * step(abs(fract(fcHitU * 2.5) - 0.5), 0.16) * fcNear;',
  'float fcShopShelves = fcLobby * fcIsBack * (step(abs(fcHitV - 0.26), 0.035) + step(abs(fcHitV - 0.54), 0.035) + step(abs(fcHitV - 0.78), 0.035)) * fcNear;',
  'float fcShopPedestal = fcLobby * fcIsBack * step(fcHitV, 0.44) * step(abs(fcHitU - 0.5), 0.16) * fcNear;',
  'float fcShopCone = fcLobby * smoothstep(0.65, 0.05, abs(fcHitU - 0.5)) * smoothstep(0.05, 0.92, fcHitV);',
  'float fcRoomAO = mix(0.60, 1.0, 1.0 - 0.42 * fcHitZ) * (0.84 + 0.16 * sin(fcHitU * 3.14159));',
  'float fcHueR = fract(fcRoomH * 11.3 + fcBldH * 3.1);',
  'vec3 fcWarmWin = mix(vec3(1.00, 0.77, 0.42), vec3(1.00, 0.90, 0.68), fcHueR);',
  'vec3 fcCoolWin = fcHueR < 0.55 ? vec3(0.64, 0.88, 1.00) : (fcHueR < 0.85 ? vec3(1.00, 0.84, 0.54) : vec3(1.00, 0.66, 0.88));',
  'vec3 fcRoomTint = mix(fcCoolWin, fcWarmWin, clamp(fcWarmK + isS3 * 0.50, 0.0, 1.0));',
  'vec3 fcLobbyTint = mix(vec3(1.00, 0.84, 0.52), vec3(1.00, 0.94, 0.78), fract(fcWinH * 5.3));',
  'vec3 fcWinGlow = mix(fcRoomTint, fcLobbyTint, fcLobby);',
  'float fcSurfBright = mix(0.76, 1.06, fcIsCeil);',
  'fcSurfBright = mix(fcSurfBright, 0.52, fcIsFloor);',
  'fcSurfBright = mix(fcSurfBright, 0.84 + 0.14 * fcHitV, fcIsBack);',
  'fcSurfBright *= fcRoomAO;',
  'fcSurfBright *= mix(1.0, 0.62, clamp(fcIsBack * (fcShelfRow * (1.0 - isS1) * 0.55 + fcDeskSil * isS1 * 0.55) + fcShopPedestal * 0.48, 0.0, 1.0));',
  'fcSurfBright *= mix(1.0, 0.68, fcDrapery);',
  'fcSurfBright += fcCeilGlow * 0.85 + fcShopShelves * 0.32 + fcShopCone * 0.22;',
  'float fcShojiDiff = isS3 * (1.0 - fcLobby) * 0.55;',
  'fcSurfBright = mix(fcSurfBright, 0.90 + 0.15 * sin(fcRoomV * 3.14159), fcShojiDiff);',
  'float fcBlindDrop = .32 + fract(fcRoomH * 13.7) * .88;',
  'float fcBlind = step(fcBlindDrop, fcRoomV) * (1. - fcLobby) * fcNear * (1. - isS3) * (1. - fcCurtainHas);',
  'float fcSlats = .84 + .16 * sin(fcRoomV * 144.) * (1. - smoothstep(.008,.035,fwidth(fcRoomV)));',
  'vec3 fcR = reflect(-fcV, vWN);',
  'float fcRy = clamp(fcR.y, -1.0, 1.0);',
  'float fcRyPos = clamp(fcRy, 0.0, 1.0);',
  'float fcSkyT = fcRyPos / (0.44 + 0.56 * fcRyPos);',
  'vec3 fcDayMid = mix(vec3(1.00, 0.94, 0.84), vec3(0.42, 0.82, 1.00), smoothstep(0.0, 0.28, fcRyPos));',
  'vec3 fcSkyDay = mix(fcDayMid, vec3(0.09, 0.44, 0.94), fcSkyT);',
  'vec3 fcDuskMid = mix(vec3(1.00, 0.70, 0.36), vec3(0.92, 0.46, 0.58), smoothstep(0.0, 0.32, fcRyPos));',
  'vec3 fcSkyDusk = mix(fcDuskMid, vec3(0.18, 0.22, 0.58), fcSkyT);',
  'vec3 fcSkyNight = mix(vec3(0.12, 0.26, 0.54), vec3(0.02, 0.05, 0.16), fcSkyT);',
  'float fcCityBokeh = 0.5 + 0.5 * sin(fcR.x * 26.0 + fcR.z * 19.0) * sin(fcR.y * 42.0 + fcBldH * 12.0);',
  'vec3 fcNightCity = mix(vec3(0.06, 0.12, 0.26), vec3(0.45, 0.72, 1.00), fcCityBokeh * 0.55) + vec3(0.32, 0.20, 0.10) * smoothstep(0.65, 0.98, fcCityBokeh);',
  'fcSkyNight = mix(fcNightCity, fcSkyNight, smoothstep(-0.18, 0.06, fcRy));',
  'vec3 fcSkyRefl = mix(fcSkyDay, fcSkyNight, fcNight);',
  'fcSkyRefl = mix(fcSkyRefl, fcSkyDusk, fcDusk * 0.84);',
  'vec2 fcCldUV = fcR.xz / (fcRyPos + 0.24) + vec2(uTime * 0.007, uTime * 0.003);',
  'float fcCldN = fcNoise(fcCldUV * 1.15) * 0.58 + fcNoise(fcCldUV * 2.45 + vec2(3.7, 1.9)) * 0.28 + fcNoise(fcCldUV * 5.2 + vec2(-2.1, 4.3)) * 0.14;',
  'float fcCldMask = smoothstep(0.49, 0.74, fcCldN) * smoothstep(0.01, 0.16, fcRyPos) * smoothstep(0.92, 0.32, fcRyPos);',
  'float fcCldSun = smoothstep(0.54, 0.78, fcCldN + fcRyPos * 0.18);',
  'vec3 fcCldDay = mix(vec3(0.72, 0.84, 0.98), vec3(1.00, 0.98, 0.94), fcCldSun);',
  'vec3 fcCldDusk = mix(vec3(0.56, 0.40, 0.64), vec3(1.00, 0.82, 0.58), fcCldSun);',
  'vec3 fcCldNight = mix(vec3(0.06, 0.11, 0.24), vec3(0.18, 0.30, 0.52), fcCldSun);',
  'vec3 fcCldCol = mix(fcCldDay, fcCldNight, fcNight);',
  'fcCldCol = mix(fcCldCol, fcCldDusk, fcDusk * 0.85);',
  'fcSkyRefl = mix(fcSkyRefl, fcCldCol, fcCldMask * mix(0.88, 0.38, fcNight));',
  'if (fcGlass > .01 && length(fcViewRaw) < 185.) {',
  '  vec3 city = reflectBlocks(vWP, fcR, fcSkyRefl);',
  '  fcSkyRefl = mix(city, fcSkyRefl, smoothstep(115.,185.,length(fcViewRaw)));',
  '}',
  'vec3 fcSunDir = vec3(0.6752, 0.5524, 0.4910);',
  'float fcSg1 = clamp(dot(fcR, fcSunDir), 0.0, 1.0);',
  'float fcSg2 = fcSg1 * fcSg1;',
  'float fcSg4 = fcSg2 * fcSg2;',
  'float fcSg8 = fcSg4 * fcSg4;',
  'float fcSg24 = fcSg8 * fcSg8 * fcSg8;',
  'float fcSunGlint = (fcSg24 + fcSg8 * 0.22) * (fcDay * 0.92 + fcDusk * 0.75);',
  'vec3 fcBaseCol = diffuseColor.rgb;',
  'vec2 fcCourse = vec2(fcU,fcY) * mix(vec2(.8,2.), vec2(2.8,7.),isS0);',
  'fcCourse.x += mod(floor(fcCourse.y),2.) * .5;',
  'vec2 fcGrout = abs(fract(fcCourse + .5) - .5);',
  'float fcMortar = 1. - smoothstep(.012,.048,min(fcGrout.x*1.8,fcGrout.y));',
  'float fcBrickVar = .80 + .30 * fcHash(floor(fcCourse));',
  'float fcGrain = .92 + .16 * fcNoise(vec2(fcU,fcY)*14.);',
  'float fcStonework = (1. - fcLobby) * (1. - smoothstep(.035,.18,fwidth(fcY)));',
  'float fcLintelSill = isS0 * (1.0 - fcLobby) * (step(fcSpanHi, fcF.y) * step(fcF.y, fcSpanHi + 0.075) + step(fcSpanLo - 0.075, fcF.y) * step(fcF.y, fcSpanLo)) * fcNear;',
  'float fcGoldCornice = isS2 * (1.0 - fcLobby) * step(0.89, fcF.y) * step(fcF.y, 0.955) * fcNear;',
  'float fcEaveBand = isS3 * (1.0 - fcLobby) * step(0.86, fcF.y) * fcNear;',
  'float fcBead = isS4 * (1.0 - fcLobby) * (step(abs(fcF.x - fcMulX), 0.022) + step(abs(fcF.x - (1.0 - fcMulX)), 0.022) + step(abs(fcF.y - fcSpanHi), 0.022)) * fcNear;',
  'float fcPanelSeam = isS5 * max(step(fract(fcF.y * 4.0), 0.05), step(fract(fcF.x * 2.0), 0.04)) * fcNear;',
  'float fcCornerMin = min(abs(vLocalXZ.x), abs(vLocalXZ.y));',
  'float fcCornerProx = smoothstep(0.28, 0.45, fcCornerMin);',
  'float fcNeonEdge = isS5 * smoothstep(0.39, 0.435, fcCornerMin) * fcSide * (1.0 - fcRoofCap);',
  'float fcTickerSeg = step(0.28, fract(fcU * 1.25 + uTime * 1.45 + fcC.y * 0.37));',
  'float fcMediaStrip = isS5 * fcHorzSpan * step(abs(fcF.y - 0.12), 0.036) * fcNear * fcSide * (0.42 + 0.58 * fcTickerSeg) * (0.38 + 1.05 * fcNightK);',
  'vec3 fcMulCol = mix(vec3(0.08, 0.10, 0.16), fcBaseCol * 0.34, 0.35);',
  'vec3 fcClay = mix(vec3(.33,.091,.046), fcBaseCol * .65, .28 + .4 * fcBldH);',
  'fcMulCol = mix(fcMulCol,fcClay,isS0);',
  'fcMulCol = mix(fcMulCol, vec3(0.16, 0.22, 0.30), isS1 * 0.65);',
  'fcMulCol = mix(fcMulCol, mix(vec3(0.90, 0.87, 0.81), fcBaseCol * 0.96, 0.45) * mix(1.0, 0.90 + 0.10 * sin(fcF.x * 56.548), fcNear), isS2 * 0.85);',
  'fcMulCol = mix(fcMulCol, vec3(0.22, 0.13, 0.08), isS3 * 0.84);',
  'fcMulCol = mix(fcMulCol, mix(vec3(0.94, 0.90, 0.85), fcBaseCol * 1.04, 0.35), isS4 * 0.72);',
  'fcMulCol = mix(fcMulCol, vec3(0.11, 0.13, 0.19) * mix(1.0, 0.75, fcPanelSeam), isS5 * 0.80);',
  'vec3 fcSpanCol = mix(fcBaseCol * 0.86, vec3(0.92, 0.94, 0.98), 0.22);',
  'fcSpanCol = mix(fcSpanCol,fcClay,isS0);',
  'fcSpanCol = mix(fcSpanCol, mix(vec3(0.92, 0.89, 0.82), fcBaseCol, 0.35), isS2 * 0.75);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.24, 0.15, 0.10), isS3 * 0.65);',
  'fcSpanCol = mix(fcSpanCol, mix(vec3(0.96, 0.92, 0.88), fcBaseCol * 1.05, 0.45), isS4 * 0.65);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.12, 0.15, 0.21) * mix(1.0, 0.72, fcPanelSeam), isS5 * 0.78);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.91, 0.88, 0.82), clamp(fcLintelSill, 0.0, 1.0) * 0.85);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.86, 0.68, 0.34), fcGoldCornice * 0.92);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.10, 0.11, 0.15), fcEaveBand * 0.88);',
  'fcSpanCol = mix(fcSpanCol, vec3(0.99, 0.96, 0.92), clamp(fcBead, 0.0, 1.0) * 0.55);',
  'vec3 fcInteriorCol = mix(vec3(.013,.028,.045) + .036 * fcBaseCol,fcWinGlow * .23,fcLit * .65 + fcLobby * .33) * fcSurfBright;',
  'fcInteriorCol = mix(fcInteriorCol,vec3(.36,.38,.39) * fcSlats,fcBlind);',
  'fcInteriorCol = mix(fcInteriorCol,mix(vec3(.28,.19,.16),vec3(.58,.48,.35),fcHueR)*fcFolds,fcDrapery);',
  'fcInteriorCol = mix(fcInteriorCol, vec3(0.08, 0.13, 0.20), fcXBrace);',
  'float fcReflMix = mix(.22,.52,isS1) * (.68+.36*fcWinH) * (1.-isS3*.68) * (1.-fcLobby*.24);',
  'float fcReflAmt = clamp((fcReflMix + 0.48 * fcFresnel) * (0.42 + 0.58 * fcDay + 0.20 * fcDusk), 0.0, 0.92);',
  'vec3 fcSapphireTint = mix(vec3(.63,.84,.98),vec3(.38,.69,.88),isS1);',
  'vec3 fcPaneCol = mix(fcInteriorCol, fcSkyRefl * fcSapphireTint * 0.98, fcReflAmt);',
  'fcPaneCol = mix(fcPaneCol, vec3(0.11, 0.12, 0.16), fcIronRail * 0.92);',
  'fcPaneCol = mix(fcPaneCol, vec3(0.86, 0.80, 0.68), fcFanRib * 0.85);',
  'vec3 fcWallCol = fcPaneCol;',
  'fcWallCol = mix(fcWallCol, fcSpanCol, clamp(fcHorzSpan + fcArchCorner + fcRoofCap, 0.0, 1.0) * (1.0 - fcAA * 0.62));',
  'fcWallCol = mix(fcWallCol, fcMulCol, clamp(fcVertMul + fcTransom + fcTimberSlat, 0.0, 1.0) * (1.0 - fcAA * 0.78));',
  'float fcStone = (isS0 + isS2 + isS4) * fcFrame * fcStonework;',
  'fcWallCol *= mix(1.,fcGrain * mix(fcBrickVar,1.,.60*isS2) * (1.-.44*fcMortar),fcStone);',
  'fcWallCol = mix(fcWallCol,vec3(.57,.42,.32),fcStone*fcMortar*isS0*.52);',
  // Signed distance to the glazing, including the fanlights on hotel windows.
  'float fcJamb = (min(fcF.x,1.-fcF.x) - fcMulX) * fcBayU;',
  'float fcHead = (fcSpanHi-fcF.y) * 4.;',
  'if (isS2 > .5 && fcLobby < .5 && fcF.y > .62) fcHead = min(fcHead,(.46-fcArchR)*1.94);',
  'float fcEdge = min(fcJamb,min(fcHead,(fcF.y-fcSpanLo)*4.));',
  'float fcReveal = (1. - smoothstep(.036,.077,abs(fcEdge))) * fcNear;',
  'float fcLiner = (1. - smoothstep(.012,.027,abs(fcEdge+.104))) * fcNear * (1.-isS1);',
  'vec3 fcSash = mix(vec3(.031,.044,.055),vec3(.16,.084,.042),isS2+isS3);',
  'fcWallCol = mix(fcWallCol,fcSash,fcReveal);',
  'fcWallCol = mix(fcWallCol,vec3(.79,.69,.51),fcLiner * .62);',
  'float fcInset = mix(1.,.46 + .54*smoothstep(.03,.29,fcEdge),fcGlass);',
  'float fcBaseAO = mix(0.82, 1.05, smoothstep(0.0, 0.62, fcNormY));',
  'float fcOverhangAO = 1. - .52 * smoothstep(.66,.94,fcF.y) * fcNear;',
  'float fcSpandrelAO = 1. - .42 * smoothstep(fcSpanHi - .16,fcSpanHi,fcF.y);',
  'float fcCornerAO = mix(1.0, 0.84, fcCornerProx * (1.0 - fcLobby * 0.5));',
  'fcWallCol *= fcInset * fcBaseAO * fcOverhangAO * fcCornerAO * mix(1.0, fcSpandrelAO, fcGlass);',
  'vec3 fcRoofCol = mix(vec3(0.24, 0.28, 0.36), fcBaseCol * 0.52, 0.35);',
  'vec3 fcFinalDiff = mix(fcRoofCol, fcWallCol, fcSide);',
  'diffuseColor.rgb = fcFinalDiff * mix(1.0, 0.80, clamp(uWetness, 0.0, 1.0) * (1.0 - fcGlass * 0.65));',
  'float fcGoldGloss = fcGoldCornice * 0.45;',
  'float fcDryRough = mix(0.54, mix(mix(0.46, 0.22, isS1) - fcGoldGloss * 0.4, mix(0.14, 0.06, isS1), fcGlass), fcSide);',
  'roughnessFactor = mix(fcDryRough, 0.10, clamp(uWetness, 0.0, 1.0) * 0.62);',
  'metalnessFactor = mix(0.18, mix(mix(.04,.54,isS1) + fcGoldGloss,.20,fcGlass),fcSide);',
  'float fcGlassOpen = fcGlass * (1.-fcReveal) * fcInset * (1.-fcTimberSlat*.72) * (1.-fcIronRail*.85) * (1.-fcXBrace*.79);',
  'float fcWinInt = fcLit * fcGlassOpen * clamp(fcSurfBright * .92,.24,1.65) * mix(1.,.34*fcSlats,fcBlind) * mix(1.,fcFolds*.48,fcDrapery);',
  'float fcFarGlow = 0.22 * fcAA * fcSide * (1.0 - fcRoofCap) * (0.65 + 0.35 * fcBldH);',
  'float fcLobbyDay = fcLobby * fcGlassOpen * (.045 + .08 * fcShopCone + .14 * fcCeilGlow) * fcDay;',
  'float fcDayPendant = (isS0 + isS2 + isS3) * fcLit * fcCeilGlow * fcGlassOpen * 0.28 * fcDay;',
  'float fcSunFace = clamp(dot(vWN, fcSunDir) * 0.5 + 0.5, 0.0, 1.0);',
  'vec3 fcAnimeRim = mix(vec3(0.62, 0.86, 1.00), vec3(1.00, 0.88, 0.68), fcSunFace) * fcFresnel * fcSide * (fcDay * 0.24 + fcDusk * 0.38);',
  'vec3 fcNightRim = vec3(0.24, 0.52, 0.92) * fcFresnel * fcSide * fcNightK * 0.26;',
  'vec3 fcSheen = (fcSkyRefl * fcSapphireTint * (.045 + .21 * fcFresnel) + vec3(1.,.93,.76)*fcSunGlint*.38)*fcGlassOpen*(.26+.74*fcDay+.24*fcDusk);',
  'vec3 fcNeonEdgeCol = mix(vec3(0.28, 0.92, 1.00), vec3(1.00, 0.32, 0.82), step(0.5, fcBldH));',
  'vec3 fcStyle5Emis = fcBaseCol * fcMediaStrip * 0.95 + fcNeonEdgeCol * fcNeonEdge * (0.28 + 1.05 * fcNightK);',
  'vec3 fcMonEmis = vec3(.38,.68,.91) * fcMonitorGlow * fcLit * fcGlassOpen * (.035 + .33 * fcNightK) * (1.-fcBlind);',
  'vec3 fcEmis = fcWinGlow * (fcWinInt + fcFarGlow) * (fcNightK * 1.52 + fcDusk * 0.34) + fcLobbyTint * fcLobbyDay + fcWarmWin * fcDayPendant + fcSheen + fcAnimeRim + fcNightRim + fcStyle5Emis + fcMonEmis;',
  'totalEmissiveRadiance += clamp(fcEmis, vec3(0.0), vec3(2.45));',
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

// O(1) AABB/OBB/Cylinder collision through the spatial hash (3x3 cells around the player, full height-band & capsule aware)
function createColliderGrid() {
  const grid = makeHash(1);
  // kind: 0 = AABB (x0,x1,z0,z1), 1 = OBB (x0=cx, z0=cz, x1=hx, z1=hz, cRot=cosR, sRot=sinR), 2 = Cyl (x0=cx, z0=cz, x1=r)
  const kind = [], x0 = [], x1 = [], z0 = [], z1 = [], cRot = [], sRot = [], hBot = [], hTop = [], seen = [];
  let stamp = 0;
  const footprints = [];

  function registerCells(id, minX, minZ, maxX, maxZ) {
    const i0 = Math.floor(minX / CELL), i1 = Math.floor(maxX / CELL);
    const j0 = Math.floor(minZ / CELL), j1 = Math.floor(maxZ / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) grid.addCell(i, j, [id]);
  }

  function add(ax, az, bx, bz, tower = null, topH = Infinity, botH = -1) {
    const id = x0.length;
    footprints.push(tower);
    const exactH = Number.isFinite(topH)
      ? topH
      : (tower ? (tower.floors === 1 ? PODIUM_1F_H : (tower.floors === 2 ? PODIUM_2F_H : tower.h)) : Infinity);
    kind.push(0);
    x0.push(ax); x1.push(bx); z0.push(az); z1.push(bz);
    cRot.push(1); sRot.push(0);
    hBot.push(botH); hTop.push(exactH); seen.push(0);
    registerCells(id, ax, az, bx, bz);
  }

  function addOBB(cx, cz, hx, hz, rotY, topH = Infinity, botH = -1) {
    const id = x0.length;
    const co = Math.cos(rotY), si = Math.sin(rotY);
    const ex = Math.abs(co) * hx + Math.abs(si) * hz;
    const ez = Math.abs(si) * hx + Math.abs(co) * hz;
    footprints.push(null);
    kind.push(1);
    x0.push(cx); x1.push(hx); z0.push(cz); z1.push(hz);
    cRot.push(co); sRot.push(si);
    hBot.push(botH); hTop.push(topH); seen.push(0);
    registerCells(id, cx - ex, cz - ez, cx + ex, cz + ez);
  }

  function addCyl(cx, cz, r, topH = Infinity, botH = -1) {
    const id = x0.length;
    footprints.push(null);
    kind.push(2);
    x0.push(cx); x1.push(r); z0.push(cz); z1.push(r);
    cRot.push(1); sRot.push(0);
    hBot.push(botH); hTop.push(topH); seen.push(0);
    registerCells(id, cx - r, cz - r, cx + r, cz + r);
  }

  function resolve(pos, ox, oz, rad, airborne, oy = 0, indoorTower = null) {
    const lx0 = pos.x - ox, lz0 = pos.z - oz, ly = pos.y - oy;
    if (lx0 * lx0 + lz0 * lz0 > (HALF + 100) * (HALF + 100)) return;
    let dx = 0, dz = 0;

    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      const curX = lx0 + dx, curZ = lz0 + dz;
      const ci = Math.floor(curX / CELL), cj = Math.floor(curZ / CELL);
      stamp++;
      for (let a = -1; a <= 1; a++) {
        for (let b = -1; b <= 1; b++) {
          const list = grid.cell(ci + a, cj + b);
          if (!list) continue;
          for (let q = 0; q < list.length; q++) {
            const id = list[q];
            if (seen[id] === stamp) continue;
            seen[id] = stamp;
            // Full player capsule [ly, ly + 1.8] vertical band check (preserves rooftop flight & street underpasses)
            if (ly >= hTop[id] + 0.05 || ly + 1.8 <= hBot[id]) continue;
            const tw = footprints[id];
            if (tw) {
              // Never snap an indoor player out into their own building's solid footprint box
              if (indoorTower && tw === indoorTower) continue;
              // On ground/podium of a streamed building while walking, hollow storeys.collide handles doorways/walls
              if (!airborne && tw.room && hBot[id] < PODIUM_2F_H - 0.2) continue;
            }

            const cx = lx0 + dx, cz = lz0 + dz;
            const k = kind[id];
            if (k === 0) {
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
              moved = true;
            } else if (k === 1) {
              const co = cRot[id], si = sRot[id];
              const relX = cx - x0[id], relZ = cz - z0[id];
              // Transform into OBB local frame (inverse of Y-rotation by rotY)
              let blx = relX * co - relZ * si;
              let blz = relX * si + relZ * co;
              const hx = x1[id], hz = z1[id];
              const qx = Math.max(-hx, Math.min(blx, hx));
              const qz = Math.max(-hz, Math.min(blz, hz));
              const ex = blx - qx, ez = blz - qz;
              const d2 = ex * ex + ez * ez;
              if (d2 >= rad * rad) continue;
              let pLx = 0, pLz = 0;
              if (d2 > 1e-8) {
                const d = Math.sqrt(d2), push = rad - d;
                pLx = (ex / d) * push;
                pLz = (ez / d) * push;
              } else {
                const penX = hx - Math.abs(blx), penZ = hz - Math.abs(blz);
                if (penX < penZ) pLx = (blx >= 0 ? 1 : -1) * (penX + rad);
                else pLz = (blz >= 0 ? 1 : -1) * (penZ + rad);
              }
              dx += pLx * co + pLz * si;
              dz += -pLx * si + pLz * co;
              moved = true;
            } else {
              const ex = cx - x0[id], ez = cz - z0[id];
              const minD = x1[id] + rad;
              const d2 = ex * ex + ez * ez;
              if (d2 >= minD * minD) continue;
              if (d2 > 1e-8) {
                const d = Math.sqrt(d2), push = minD - d;
                dx += (ex / d) * push;
                dz += (ez / d) * push;
              } else {
                dx += minD;
              }
              moved = true;
            }
          }
        }
      }
      if (!moved) break;
    }
    pos.x += dx;
    pos.z += dz;
  }
  return { add, addOBB, addCyl, resolve, count: () => x0.length, cells: () => grid.size(), heightAt: (id) => hTop[id] };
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
    { geo: box, pos: [0, 1.032, 0], scale: [0.44, 0.064, 0.44] },
  ];

  const frameParts = [];
  // Protruding vertical structural mullion fins on all 4 faces (lower + mid tiers)
  const finOffsets = [-0.28, 0.0, 0.28];
  for (let i = 0; i < finOffsets.length; i++) {
    const f = finOffsets[i];
    frameParts.push({ geo: box, pos: [f, 0.39, 0.468], scale: [0.028, 0.78, 0.052] });
    frameParts.push({ geo: box, pos: [f, 0.39, -0.468], scale: [0.028, 0.78, 0.052] });
    frameParts.push({ geo: box, pos: [0.468, 0.39, f], scale: [0.052, 0.78, 0.028] });
    frameParts.push({ geo: box, pos: [-0.468, 0.39, f], scale: [0.052, 0.78, 0.028] });
  }
  // Corner piers on lower shaft & upper setback + angled setback shoulder buttresses at y = 0.78
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      frameParts.push({ geo: box, pos: [sx * 0.462, 0.39, sz * 0.462], scale: [0.068, 0.78, 0.068] });
      frameParts.push({ geo: box, pos: [sx * 0.382, 0.89, sz * 0.382], scale: [0.052, 0.22, 0.052] });
      // Sculpted setback shoulder fin bridging lower pier into upper tier
      frameParts.push({ geo: box, pos: [sx * 0.422, 0.802, sz * 0.422], scale: [0.068, 0.062, 0.068] });
    }
  }
  // Setback terrace coping frame at y = 0.782
  frameParts.push({ geo: box, pos: [0, 0.786, 0.455], scale: [0.95, 0.018, 0.052] });
  frameParts.push({ geo: box, pos: [0, 0.786, -0.455], scale: [0.95, 0.018, 0.052] });
  frameParts.push({ geo: box, pos: [0.455, 0.786, 0], scale: [0.052, 0.018, 0.95] });
  frameParts.push({ geo: box, pos: [-0.455, 0.786, 0], scale: [0.052, 0.018, 0.95] });
  // Upper setback center fins
  frameParts.push({ geo: box, pos: [0, 0.89, 0.386], scale: [0.026, 0.22, 0.044] });
  frameParts.push({ geo: box, pos: [0, 0.89, -0.386], scale: [0.026, 0.22, 0.044] });
  frameParts.push({ geo: box, pos: [0.386, 0.89, 0], scale: [0.044, 0.22, 0.026] });
  frameParts.push({ geo: box, pos: [-0.386, 0.89, 0], scale: [0.044, 0.22, 0.026] });
  // Framed illuminated rooftop crown ring + twin crown sky-arches above y = 1.0
  frameParts.push({ geo: box, pos: [0, 1.054, 0.368], scale: [0.78, 0.024, 0.044] });
  frameParts.push({ geo: box, pos: [0, 1.054, -0.368], scale: [0.78, 0.024, 0.044] });
  frameParts.push({ geo: box, pos: [0.368, 1.054, 0], scale: [0.044, 0.024, 0.78] });
  frameParts.push({ geo: box, pos: [-0.368, 1.054, 0], scale: [0.044, 0.024, 0.78] });
  frameParts.push({ geo: box, pos: [0, 1.078, 0.368], scale: [0.46, 0.016, 0.032] });
  frameParts.push({ geo: box, pos: [0, 1.078, -0.368], scale: [0.46, 0.016, 0.032] });
  for (const sx of [-0.365, 0.365]) {
    for (const sz of [-0.365, 0.365]) {
      frameParts.push({ geo: box, pos: [sx, 1.032, sz], scale: [0.048, 0.075, 0.048] });
    }
  }
  // Twin tapered spire masts + crossbar
  frameParts.push({ geo: cyl, pos: [-0.15, 1.13, 0], scale: [0.022, 0.17, 0.022] });
  frameParts.push({ geo: cyl, pos: [0.15, 1.13, 0], scale: [0.022, 0.17, 0.022] });
  frameParts.push({ geo: box, pos: [0, 1.095, 0], scale: [0.32, 0.012, 0.016] });

  const facade = mergeStaticParts(T, facadeParts, false);
  const frame = mergeStaticParts(T, frameParts, false);
  box.dispose();
  cyl.dispose();
  return { facade, frame };
}

// Type B — Angled / Chamfered Futuristic Monolith (clean full-height shaft + sculpted exoskeleton ribs & blade crown)
function createArchBGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const pLower = chamferPoly(0.472, 0.472, 0.155);
  const pTop = chamferPoly(0.442, 0.442, 0.148);

  const gShaft = makePrismGeo(T, pLower, pTop, 0.0, () => 1.00);
  const pCrown = chamferPoly(0.418, 0.418, 0.142);
  const gCrown = makePrismGeo(T, pCrown, pCrown, 1.00, (_x, z) => 1.042 + Math.max(z, -0.35) * 0.105);
  const facade = mergeStaticParts(T, [
    { geo: gShaft },
    { geo: gCrown },
  ], false);
  gShaft.dispose();
  gCrown.dispose();

  // Structural exoskeleton corner ribs, mid-face accent fins & soaring angled rooftop blade fins
  const frameParts = [];
  const corners = [
    [0.414, 0.414, Math.PI * 0.25],
    [-0.414, 0.414, -Math.PI * 0.25],
    [-0.414, -0.414, Math.PI * 0.25],
    [0.414, -0.414, -Math.PI * 0.25],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz, ang] = corners[i];
    frameParts.push({ geo: box, pos: [cx, 0.50, cz], scale: [0.062, 1.00, 0.048], rot: [0, ang, 0] });
    frameParts.push({ geo: box, pos: [cx * 0.94, 1.028, cz * 0.94], scale: [0.052, 0.065, 0.044], rot: [0, ang, 0] });
  }
  // Slender mid-face vertical structural blades
  frameParts.push({ geo: box, pos: [0, 0.50, 0.468], scale: [0.028, 1.00, 0.036] });
  frameParts.push({ geo: box, pos: [0, 0.50, -0.468], scale: [0.028, 1.00, 0.036] });
  frameParts.push({ geo: box, pos: [0.468, 0.50, 0], scale: [0.036, 1.00, 0.028] });
  frameParts.push({ geo: box, pos: [-0.468, 0.50, 0], scale: [0.036, 1.00, 0.028] });
  // Angled architectural crown fins rising along the roof peak
  frameParts.push({ geo: box, pos: [0, 1.072, 0.30], scale: [0.58, 0.064, 0.054] });
  frameParts.push({ geo: box, pos: [0, 1.052, 0.0], scale: [0.054, 0.054, 0.74], rot: [-0.105, 0, 0] });
  frameParts.push({ geo: box, pos: [-0.22, 1.042, 0.0], scale: [0.038, 0.042, 0.70], rot: [-0.105, 0, 0] });
  frameParts.push({ geo: box, pos: [0.22, 1.042, 0.0], scale: [0.038, 0.042, 0.70], rot: [-0.105, 0, 0] });

  const frame = mergeStaticParts(T, frameParts, false);
  box.dispose();
  return { facade, frame };
}

// Type C — Stepped Sky-Garden Luxury Tower (3 stepped setbacks + planter parapets + vertical piers + sky-pergola & terrace greenery)
function createArchCGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);

  const facadeParts = [
    { geo: box, pos: [0.0, 0.225, 0.0], scale: [0.92, 0.45, 0.92] },
    { geo: box, pos: [-0.05, 0.605, -0.05], scale: [0.76, 0.31, 0.76] },
    { geo: box, pos: [-0.09, 0.88, -0.09], scale: [0.54, 0.24, 0.54] },
  ];

  // Vertical corner piers + stepped terrace planter parapets + summit sky-pergola crown
  const trimParts = [];
  for (const sx of [-0.455, 0.455]) {
    for (const sz of [-0.455, 0.455]) {
      trimParts.push({ geo: box, pos: [sx, 0.225, sz], scale: [0.084, 0.45, 0.084] });
    }
  }
  // Tier 1 terrace planter parapet coping
  trimParts.push({ geo: box, pos: [0.462, 0.460, 0.0], scale: [0.032, 0.028, 0.94] });
  trimParts.push({ geo: box, pos: [0.0, 0.460, 0.462], scale: [0.94, 0.028, 0.032] });
  for (const sx of [-0.425, 0.325]) {
    for (const sz of [-0.425, 0.325]) {
      trimParts.push({ geo: box, pos: [sx, 0.605, sz], scale: [0.074, 0.31, 0.074] });
    }
  }
  // Tier 2 terrace planter parapet coping
  trimParts.push({ geo: box, pos: [0.332, 0.768, -0.05], scale: [0.030, 0.026, 0.78] });
  trimParts.push({ geo: box, pos: [-0.05, 0.768, 0.332], scale: [0.78, 0.026, 0.030] });
  for (const sx of [-0.355, 0.175]) {
    for (const sz of [-0.355, 0.175]) {
      trimParts.push({ geo: box, pos: [sx, 0.88, sz], scale: [0.064, 0.24, 0.064] });
      trimParts.push({ geo: box, pos: [sx, 1.032, sz], scale: [0.044, 0.060, 0.044] });
    }
  }
  // Pergola crossbeams & cantilevered shade louvers at summit (above y = 1.0)
  for (const off of [-0.27, -0.18, -0.09, 0.0, 0.09]) {
    trimParts.push({ geo: box, pos: [off, 1.058, -0.09], scale: [0.026, 0.012, 0.62] });
    trimParts.push({ geo: box, pos: [-0.09, 1.058, off], scale: [0.62, 0.012, 0.026] });
  }

  // Lush sky-garden terrace greenery clusters on Tier 1, Tier 2 & Summit terraces
  const puff = new T.IcosahedronGeometry(1, 1);
  const gardenParts = [
    { geo: puff, pos: [0.40, 0.476, 0.36], scale: [0.112, 0.038, 0.112] },
    { geo: puff, pos: [0.41, 0.474, 0.05], scale: [0.092, 0.030, 0.17] },
    { geo: puff, pos: [0.40, 0.472, -0.25], scale: [0.085, 0.026, 0.12] },
    { geo: puff, pos: [0.06, 0.476, 0.41], scale: [0.17, 0.032, 0.092] },
    { geo: puff, pos: [-0.24, 0.472, 0.41], scale: [0.13, 0.028, 0.086] },
    { geo: puff, pos: [0.27, 0.784, 0.25], scale: [0.102, 0.034, 0.102] },
    { geo: puff, pos: [0.27, 0.782, -0.04], scale: [0.082, 0.026, 0.15] },
    { geo: puff, pos: [-0.04, 0.782, 0.27], scale: [0.15, 0.026, 0.082] },
    { geo: puff, pos: [-0.09, 1.032, -0.09], scale: [0.23, 0.030, 0.23] },
    { geo: puff, pos: [0.05, 1.036, 0.05], scale: [0.11, 0.032, 0.11] },
  ];

  const facade = mergeStaticParts(T, facadeParts, false);
  const trim = mergeStaticParts(T, trimParts, false);
  // Keep the hedges below eye level, even on a 100 m shaft.
  for (const plant of gardenParts) {
    const y = plant.pos[1];
    plant.pos[1] = (y < 0.6 ? 0.45 : y < 0.9 ? 0.76 : 1) + 0.007;
    plant.scale[1] *= 0.32;
  }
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

// Type D — Twin-Core / Faceted Spire Hero Tower (twin cores + sky-truss transfer bridges + soaring crown fins & needle spire)
function createArchDGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.18, 1, 1, 6);
  const torus = new T.TorusGeometry(1, 0.12, 4, 12).rotateX(Math.PI / 2);

  const pWing = chamferPoly(0.215, 0.43, 0.085);
  const gWing = makePrismGeo(T, pWing, pWing, 0.0, () => 1.00);
  const pPinBot = chamferPoly(0.27, 0.27, 0.09);
  const pPinTop = chamferPoly(0.15, 0.15, 0.052);
  const gPinnacle = makePrismGeo(T, pPinBot, pPinTop, 0.94, () => 1.062);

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
    { geo: box, pos: [-0.075, 0.50, 0.425], scale: [0.042, 1.00, 0.056] },
    { geo: box, pos: [0.075, 0.50, 0.425], scale: [0.042, 1.00, 0.056] },
    { geo: box, pos: [-0.075, 0.50, -0.425], scale: [0.042, 1.00, 0.056] },
    { geo: box, pos: [0.075, 0.50, -0.425], scale: [0.042, 1.00, 0.056] },
    // Structural sky-truss transfer beams bridging the twin-core notch at y = 0.36 and y = 0.70
    { geo: box, pos: [0, 0.36, 0.39], scale: [0.16, 0.022, 0.07] },
    { geo: box, pos: [0, 0.36, -0.39], scale: [0.16, 0.022, 0.07] },
    { geo: box, pos: [0, 0.70, 0.39], scale: [0.16, 0.022, 0.07] },
    { geo: box, pos: [0, 0.70, -0.39], scale: [0.16, 0.022, 0.07] },
    // Outer twin-core side ribs
    { geo: box, pos: [-0.484, 0.50, 0], scale: [0.042, 1.00, 0.24] },
    { geo: box, pos: [0.484, 0.50, 0], scale: [0.042, 1.00, 0.24] },
    // 4 soaring sculpted crown fins framing the upper pinnacle (above y = 0.98)
    { geo: box, pos: [0, 1.032, 0.27], scale: [0.058, 0.155, 0.145], rot: [0.16, 0, 0] },
    { geo: box, pos: [0, 1.032, -0.27], scale: [0.058, 0.155, 0.145], rot: [-0.16, 0, 0] },
    { geo: box, pos: [0.27, 1.032, 0], scale: [0.145, 0.155, 0.058], rot: [0, 0, -0.16] },
    { geo: box, pos: [-0.27, 1.032, 0], scale: [0.145, 0.155, 0.058], rot: [0, 0, 0.16] },
    // Needle spire mast + twin telemetry collar rings
    { geo: cyl, pos: [0, 1.175, 0], scale: [0.036, 0.24, 0.036] },
    { geo: torus, pos: [0, 1.105, 0], scale: [0.098, 0.032, 0.098] },
    { geo: torus, pos: [0, 1.168, 0], scale: [0.068, 0.025, 0.068] },
  ];

  const frame = mergeStaticParts(T, frameParts, false);
  box.dispose();
  cyl.dispose();
  torus.dispose();
  return { facade, frame };
}

// Detailed Commercial Podium: chamfered granite plinth, recessed colonnade pillars with capitals, brass cornice & entry awnings
function createPodiumGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const pPlinth = chamferPoly(0.512, 0.512, 0.06);
  const gPlinth = makePrismGeo(T, pPlinth, pPlinth, 0.0, () => 0.08);
  const pCornice = chamferPoly(0.528, 0.528, 0.065);
  const gCornice = makePrismGeo(T, pCornice, pCornice, 0.86, () => 0.945);
  const pParapet = chamferPoly(0.512, 0.512, 0.06);
  const gParapet = makePrismGeo(T, pParapet, pParapet, 0.945, () => 1.00);

  const COL_GRANITE = 0x4b5668;
  const COL_STONE = 0xeee8dc;
  const COL_TRIM = 0xd6cebf;
  const COL_BRASS = 0xdcb86a;
  const COL_STEEL = 0x2a3446;
  const COL_AWNING = 0xa2e0fa;

  const stoneParts = [
    { geo: gPlinth, color: COL_GRANITE },
    // Lower architrave frieze band + slim brushed-brass molding accent
    { geo: box, pos: [0, 0.822, 0], scale: [1.012, 0.072, 1.012], color: COL_TRIM },
    { geo: box, pos: [0, 0.858, 0], scale: [1.028, 0.018, 1.028], color: COL_BRASS },
    // Sculpted overhanging cornice & roof parapet coping
    { geo: gCornice, color: COL_STONE },
    { geo: gParapet, color: COL_TRIM },
  ];

  // Heavy chamfered corner piers + wide-bay recessed colonnade columns with plinths & capitals
  for (const sx of [-0.465, 0.465]) {
    for (const sz of [-0.465, 0.465]) {
      stoneParts.push({ geo: box, pos: [sx, 0.435, sz], scale: [0.098, 0.72, 0.098], color: COL_STONE });
      stoneParts.push({ geo: box, pos: [sx, 0.782, sz], scale: [0.114, 0.036, 0.114], color: COL_TRIM });
    }
  }
  const colPos = [-0.20, 0.20];
  for (let i = 0; i < colPos.length; i++) {
    const c = colPos[i];
    stoneParts.push({ geo: box, pos: [c, 0.435, 0.478], scale: [0.056, 0.72, 0.064], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [c, 0.780, 0.478], scale: [0.072, 0.032, 0.078], color: COL_BRASS });
    stoneParts.push({ geo: box, pos: [c, 0.435, -0.478], scale: [0.056, 0.72, 0.064], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [c, 0.780, -0.478], scale: [0.072, 0.032, 0.078], color: COL_BRASS });
    stoneParts.push({ geo: box, pos: [0.478, 0.435, c], scale: [0.064, 0.72, 0.056], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [0.478, 0.780, c], scale: [0.078, 0.032, 0.072], color: COL_BRASS });
    stoneParts.push({ geo: box, pos: [-0.478, 0.435, c], scale: [0.064, 0.72, 0.056], color: COL_STONE });
    stoneParts.push({ geo: box, pos: [-0.478, 0.780, c], scale: [0.078, 0.032, 0.072], color: COL_BRASS });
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

// Upgraded Skybridge: structural chamfered girder + arched overhead ribs + under-deck spine + curved glass tunnel
function createSkybridgeGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);

  const structParts = [
    { geo: box, pos: [0, -0.38, 0], scale: [1.0, 0.24, 1.04] },
    { geo: box, pos: [0, -0.52, 0], scale: [1.0, 0.11, 0.76] },
    { geo: box, pos: [0, -0.18, 0.49], scale: [1.0, 0.16, 0.06] },
    { geo: box, pos: [0, -0.18, -0.49], scale: [1.0, 0.16, 0.06] },
    { geo: box, pos: [0, 0.48, 0], scale: [1.0, 0.08, 0.11] },
  ];
  const archXs = [-0.40, -0.20, 0.0, 0.20, 0.40];
  const segs = 5;
  for (let i = 0; i < archXs.length; i++) {
    const ax = archXs[i];
    // Underside structural support keel ribs
    structParts.push({ geo: box, pos: [ax, -0.56, 0], scale: [0.032, 0.09, 0.92] });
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
        scale: [0.026, 0.058, segLen],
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

/* ---------- 3D sculpted skyline detail primitives (balconies, crown frames, rooftops, spires) ---------- */

// Sculpted 3D Balcony Deck + Bronze/Anodized Railings + Tinted Glass Balustrade (unit facing +Z, wall at z=0)
function createBalconyGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const deckParts = [
    // Main protruding balcony deck slab & beveled underside molding
    { geo: box, pos: [0, 0.11, 0.50], scale: [1.0, 0.22, 1.0] },
    { geo: box, pos: [0, -0.02, 0.42], scale: [0.92, 0.08, 0.82] },
    // Top bronze/anodized handrail bars (front + left/right returns)
    { geo: box, pos: [0, 1.05, 0.96], scale: [.98, 0.055, 0.055] },
    { geo: box, pos: [-0.48, 1.05, 0.48], scale: [0.016, 0.055, 0.96] },
    { geo: box, pos: [0.48, 1.05, 0.48], scale: [0.016, 0.055, 0.96] },
    // Corner & center vertical balustrade stanchions
    ...[-.48,-.24,0,.24,.48].map(x => ({ geo: box, pos: [x,.63,.96], scale: [.013,.83,.051] })),
    { geo: box, pos: [0,.25,.96], scale: [.964,.055,.062] },
  ];
  const glassParts = [
    { geo: box, pos: [0, .645, .96], scale: [.96,.75,.019] },
    { geo: box, pos: [-.48,.645,.48], scale: [.006,.75,.92] },
    { geo: box, pos: [.48,.645,.48], scale: [.006,.75,.92] },
  ];
  const deckGeo = mergeStaticParts(T, deckParts, false);
  const glassGeo = mergeStaticParts(T, glassParts, false);
  box.dispose();
  return { deckGeo, glassGeo };
}

// Open 4-Sided Tall-Tower Sculpted Crown Cornice Frame (unit XZ in [-0.5..0.5], y in [0..1], open center!)
function createCrownFrameGeo(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const parts = [
    // Overhanging perimeter cornice fascia beams
    { geo: box, pos: [0, 0.18, 0.50], scale: [1.06, 0.34, 0.08] },
    { geo: box, pos: [0, 0.18, -0.50], scale: [1.06, 0.34, 0.08] },
    { geo: box, pos: [0.50, 0.18, 0], scale: [0.08, 0.34, 1.06] },
    { geo: box, pos: [-0.50, 0.18, 0], scale: [0.08, 0.34, 1.06] },
    // Upper sky-gallery crown frame bars
    { geo: box, pos: [0, 0.82, 0.49], scale: [1.02, 0.16, 0.055] },
    { geo: box, pos: [0, 0.82, -0.49], scale: [1.02, 0.16, 0.055] },
    { geo: box, pos: [0.49, 0.82, 0], scale: [0.055, 0.16, 1.02] },
    { geo: box, pos: [-0.49, 0.82, 0], scale: [0.055, 0.16, 1.02] },
    // 4 soaring corner crown finial piers
    { geo: box, pos: [0.49, 0.54, 0.49], scale: [0.095, 1.08, 0.095] },
    { geo: box, pos: [-0.49, 0.54, 0.49], scale: [0.095, 1.08, 0.095] },
    { geo: box, pos: [0.49, 0.54, -0.49], scale: [0.095, 1.08, 0.095] },
    { geo: box, pos: [-0.49, 0.54, -0.49], scale: [0.095, 1.08, 0.095] },
    // 4 mid-span ornamental vertical crown mullions
    { geo: box, pos: [0, 0.50, 0.50], scale: [0.055, 0.78, 0.055] },
    { geo: box, pos: [0, 0.50, -0.50], scale: [0.055, 0.78, 0.055] },
    { geo: box, pos: [0.50, 0.50, 0], scale: [0.055, 0.78, 0.055] },
    { geo: box, pos: [-0.50, 0.50, 0], scale: [0.055, 0.78, 0.055] },
  ];
  const geo = mergeStaticParts(T, parts, false);
  box.dispose();
  return geo;
}

// Rooftop Skyline Architecture: mechanical penthouse, twin HVAC chillers, glass skylight pyramid, slender spire mast
function createRooftopDetailGeos(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 6);
  const taper = new T.CylinderGeometry(0.18, 0.55, 1, 6);

  // 1. Mechanical Penthouse Enclosure + Louver Grille + Stair Bulkhead + Water Tank
  const penthouseGeo = mergeStaticParts(T, [
    { geo: box, pos: [0, 0.44, 0], scale: [0.94, 0.88, 0.90], color: 0xd4dbe6 },
    { geo: box, pos: [0, 0.94, 0], scale: [1.04, 0.12, 0.98], color: 0x455268 },
    { geo: box, pos: [0, 0.56, 0.46], scale: [0.68, 0.32, 0.05], color: 0x222a3a },
    { geo: box, pos: [0, 0.56, -0.46], scale: [0.68, 0.32, 0.05], color: 0x222a3a },
    { geo: box, pos: [0.36, 0.36, -0.26], scale: [0.34, 0.72, 0.42], color: 0xbcc6d6 },
    { geo: cyl, pos: [-0.26, 1.18, -0.18], scale: [0.30, 0.38, 0.30], color: 0x90a3bc },
  ], true);

  // 2. Twin Rooftop HVAC / Cooling Chiller Pack with Fan Cowls & Pipe Manifold
  const hvacGeo = mergeStaticParts(T, [
    { geo: box, pos: [0, 0.06, 0], scale: [1.0, 0.12, 0.96], color: 0x3a465c },
    { geo: box, pos: [-0.26, 0.42, 0], scale: [0.42, 0.66, 0.84], color: 0xc2ccd8 },
    { geo: box, pos: [0.26, 0.42, 0], scale: [0.42, 0.66, 0.84], color: 0xc2ccd8 },
    { geo: cyl, pos: [-0.26, 0.84, 0], scale: [0.34, 0.22, 0.34], color: 0x2d384c },
    { geo: cyl, pos: [0.26, 0.84, 0], scale: [0.34, 0.22, 0.34], color: 0x2d384c },
    { geo: box, pos: [0, 0.32, 0.45], scale: [0.88, 0.12, 0.10], color: 0x73849c },
  ], true);

  // 3. Faceted Crystalline Glass Skylight Pyramid (unit base 1x1, height 1, base at y=0)
  const pyr = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  pyr.rotateY(Math.PI * 0.25);
  pyr.translate(0, 0.5, 0);
  const skylightGeo = mergeStaticParts(T, [{ geo: pyr }], false);
  pyr.dispose();

  // 4. Slender Architectural Spire Antenna Mast with Telemetry Crossbars
  const spireMastGeo = mergeStaticParts(T, [
    { geo: box, pos: [0, 0.04, 0], scale: [0.64, 0.08, 0.64] },
    { geo: taper, pos: [0, 0.34, 0], scale: [0.32, 0.60, 0.32] },
    { geo: taper, pos: [0, 0.78, 0], scale: [0.14, 0.44, 0.14] },
    { geo: box, pos: [0, 0.44, 0], scale: [0.95, 0.024, 0.04] },
    { geo: box, pos: [0, 0.68, 0], scale: [0.62, 0.020, 0.036] },
  ], false);

  box.dispose();
  cyl.dispose();
  taper.dispose();
  return { penthouseGeo, hvacGeo, skylightGeo, spireMastGeo };
}

/* ---------- pulsing red/cyan aviation beacon + procedural facade ---------- */

// Pulsing twin-color (red & Aether cyan) aviation beacon material (0 exponent traps, staggered per-instance phase)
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
        'float bW2 = bWave * bWave;',
        'float bPulse = 0.20 + 0.80 * (bW2 * bW2);',
        'float bVis = mix(0.35, 1.0, smoothstep(0.12, 0.72, uNight));',
        'diffuseColor.rgb = clamp(diffuseColor.rgb * (0.48 + bPulse * 2.15 * bVis), vec3(0.0), vec3(2.4));',
      ].join(NL));
  };
  mat.customProgramCacheKey = () => 'metro_beacon_v2';
  return { material: mat, uniforms };
}

// Procedural window facade, shared by all upper storeys and distant shops.
function createFacade(T, env, blocks, weather = null) {
  const uniforms = {
    ...blocks,
    uTime: { value: 0 },
    uWetness: weather ? weather.uWetness : { value: 0 },
    uRain: weather ? weather.uRain : { value: 0 },
    uInterior: { value: new T.Vector2(5000, 5000) },
  };
  const mat = new T.MeshStandardMaterial({
    color: 0xffffff,
    metalness: env ? 0.62 : 0.25,
    roughness: env ? 0.16 : 0.36,
    envMap: env || null,
    envMapIntensity: .38,
  });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', [
        '#include <common>',
        '#ifdef USE_INSTANCING',
        'attribute vec4 aFacadeMeta;',
        '#endif',
        'varying vec3 vWP;',
        'varying vec3 vWN;',
        'varying vec2 vInstXZ;',
        'varying vec2 vLocalXZ;',
        'varying float vNormY;',
        'varying vec4 vFacadeMeta;',
      ].join(NL))
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vNormY = transformed.y;',
        'vLocalXZ = position.xz;',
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
        reflectionGLSL,
        'uniform vec2 uInterior;',
        'uniform float uTime;',
        'uniform float uWetness;',
        'uniform float uRain;',
        'varying vec3 vWP;',
        'varying vec3 vWN;',
        'varying vec2 vInstXZ;',
        'varying vec2 vLocalXZ;',
        'varying float vNormY;',
        'varying vec4 vFacadeMeta;',
        'float fcHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
        'float fcNoise(vec2 p) {',
        '  vec2 i = floor(p);',
        '  vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(fcHash(i), fcHash(i + vec2(1.0, 0.0)), u.x), mix(fcHash(i + vec2(0.0, 1.0)), fcHash(i + vec2(1.0, 1.0)), u.x), u.y);',
        '}',
      ].join(NL))
      .replace('#include <emissivemap_fragment>', ['#include <emissivemap_fragment>', FACADE_GLSL].join(NL));
  };
  mat.customProgramCacheKey = () => 'metro_facade_v5';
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
          floorNum: floorK + 3,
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
          floorNum: floorK + 3,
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
      const uH = rand();
      const h = hMin + (hMax - hMin) * (uH * (0.62 + 0.38 * uH));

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
      // Keep the lift core (east edge x=8.9) within even the smallest setback.
      if (w < 26 && (arch === 0 || arch === 2)) arch = 1;
      const rotation = Math.floor(rand() * 4);
      const rotIdx = arch === 2 ? 2 + rotation % 2 : rotation;
      const tint = Math.floor(rand() * 8);
      const gardenTint = Math.floor(rand() * 4);
      const signSeed = Math.floor(rand() * 10000);
      const pw = Math.min(bw,w+6), pd = Math.min(bd,d+6);
      towers.push({
        index: towers.length,
        x: px, z: pz, w, d, h, r, arch, rotIdx, tint, gardenTint, signSeed,
        base: PODIUM_2F_H,
        pw, pd,
        // Space from glazing to kerb in the order used by the storefront kits.
        pavement: [z1-pz-pd/2, pz-z0-pd/2, x1-px-pw/2, px-x0-pw/2],
        sign: rand() < 0.65,
      });
    }
  }
  const brandStats = assignUniqueBrands(towers, SEED);
  for (const t of towers) {
    const n = t.upperFloors;
    // A setback needs a complete floor on each side of the terrace.
    if ((t.arch === 2 && n < 3) || (t.arch === 0 && n < 2)) t.arch = 1;
    if (t.arch === 0) t.setbacks = [Math.min(n - 1, Math.round(n * .78)) / n];
    if (t.arch === 2) t.setbacks = [Math.min(n - 2, Math.round(n * .45)) / n,
      Math.min(n - 1, Math.round(n * .76)) / n];
  }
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

// Lamps, trees, real-life sidewalk street furniture & parked side-street cars go into spatial hashes
function planProps(roads, keeps, rand, towers) {
  const lamps = makeHash(3);
  const trees = makeHash(4);
  const seats = makeHash(3);
  const shelters = makeHash(3);
  const vending = makeHash(3);
  const bollards = makeHash(3);
  const hydrants = makeHash(3);
  const trashBins = makeHash(3);
  const treeGrates = makeHash(3);
  const signals = [];
  const crossings = { x: new Set(), z: new Set() };
  const parked = [];
  const placedPoints = []; // track shelters/bins/hydrants/vending for clean non-overlap spacing
  let nl = 0, nt = 0, nFurn = 0;

  const blocked = (x, z) => {
    const d2 = x * x + z * z;
    if (d2 < (PLAZA_R + 6) * (PLAZA_R + 6) || d2 > 985 * 985) return true;
    if (x > PARK.x0 && x < PARK.x1 && z > PARK.z0 && z < PARK.z1) return true;
    // Keep trunks and poles off the carriageway and away from dropped kerbs.
    for (const coord of [x, z]) {
      const centre = Math.round(coord / PITCH) * PITCH;
      if (Math.abs(coord - centre) < (centre === 0 ? MAIN_HW : ROAD_HW) + 1.1) return true;
    }
    // Leave the lobby, windows and both approach paths clear of trees and lamp posts.
    for (const t of towers) {
      const dx = Math.abs(x - t.x), dz = Math.abs(z - t.z);
      if (dx < t.pw / 2 + 0.7 && dz < t.pd / 2 + (dx < 3.5 ? 4 : 0.7)) return true;
    }
    for (let k = 0; k < keeps.length; k++) {
      if (Math.hypot(x - keeps[k].x, z - keeps[k].z) < keeps[k].r) return true;
    }
    for (const p of signals) if (Math.abs(p.x - x) < 2 && Math.abs(p.z - z) < 2) return true;
    return false;
  };

  // Extra-strict doorway & crosswalk clearance guard for all new real-life sidewalk furniture
  const furnitureBlocked = (x, z, minSpacing = 2.6, allowNearWall = false) => {
    const d2 = x * x + z * z;
    if (d2 < (PLAZA_R + 8) * (PLAZA_R + 8) || d2 > 970 * 970) return true;
    if (x > PARK.x0 - 2 && x < PARK.x1 + 2 && z > PARK.z0 - 2 && z < PARK.z1 + 2) return true;
    for (const coord of [x, z]) {
      const centre = Math.round(coord / PITCH) * PITCH;
      if (Math.abs(coord - centre) < (centre === 0 ? MAIN_HW : ROAD_HW) + 1.2) return true;
    }
    for (const t of towers) {
      const dx = Math.abs(x - t.x), dz = Math.abs(z - t.z);
      const wallPad = allowNearWall ? 0.25 : 0.95;
      // Generous 5.5m wide x 5.2m deep exclusion around ALL 796 front/back doorways!
      if (dx < 5.5 && dz < t.pd / 2 + 5.2) return true;
      if (dx < t.pw / 2 + wallPad && dz < t.pd / 2 + 0.95) return true;
    }
    for (let k = 0; k < keeps.length; k++) {
      if (Math.hypot(x - keeps[k].x, z - keeps[k].z) < keeps[k].r + 2) return true;
    }
    for (const p of signals) if (Math.hypot(p.x - x, p.z - z) < 3.2) return true;
    for (let i = 0; i < placedPoints.length; i += 2) {
      if (Math.hypot(placedPoints[i] - x, placedPoints[i + 1] - z) < minSpacing) return true;
    }
    return false;
  };

  const nearCrosswalk = (x, z, margin = 9.5) => {
    const lx = Math.abs(x - Math.round(x / PITCH) * PITCH);
    const lz = Math.abs(z - Math.round(z / PITCH) * PITCH);
    const hwX = Math.round(x / PITCH) === 0 ? MAIN_HW : ROAD_HW;
    const hwZ = Math.round(z / PITCH) === 0 ? MAIN_HW : ROAD_HW;
    return (lx < hwX + margin) && (lz < hwZ + margin);
  };

  for (const rd of roads) {
    if (!rd.main) continue;
    const horizontal = rd.axis === 'x';
    for (let v = Math.ceil((rd.from + 25) / PITCH) * PITCH; v < rd.to - 25; v += PITCH) {
      if (Math.abs(v) < 125 || Math.abs(v) > 920) continue;
      for (let i = 0; i < 4; i++) {
        const main = (i % 2 === 0) === horizontal;
        const ry = i * Math.PI / 2;
        const along = -(main ? ROAD_HW : MAIN_HW) - 1.6;
        const side = (main ? MAIN_HW : ROAD_HW) + 1.25;
        const x = (horizontal ? v : 0) + Math.cos(ry) * along + Math.sin(ry) * side;
        const z = (horizontal ? 0 : v) - Math.sin(ry) * along + Math.cos(ry) * side;
        if (blocked(x, z)) continue;
        signals.push({ x, z, ry, main });
        if (main) crossings[rd.axis].add(v);
      }
    }
  }

  // Track placed sidewalk lamps/benches/trees so furniture never clips them
  const registerPt = (x, z) => { placedPoints.push(x, z); };

  for (let r = 0; r < roads.length; r++) {
    const rd = roads[r];
    const step = rd.main ? 36 : 44;
    for (let s = Math.ceil(rd.from / step) * step; s < rd.to; s += step) {
      for (let side = -1; side <= 1; side += 2) {
        const lo = side * (rd.hw + 1.6);
        const lx = rd.axis === 'z' ? rd.fixed + lo : s;
        const lz = rd.axis === 'z' ? s : rd.fixed + lo;
        const ax = rd.axis === 'x' ? 1 : 0, az = 1 - ax;
        const ry = rd.axis === 'z' ? (side > 0 ? Math.PI : 0) : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        const faceRoadRy = rd.axis === 'z' ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0);

        if (!blocked(lx, lz)) {
          lamps.add(lx, lz, [lx, lz, ry]);
          registerPt(lx, lz);
          nl++;
          const bx = lx + 4 * ax, bz = lz + 4 * az;
          if ([-1.4, 0, 1.4].every(d => !blocked(bx + d * ax, bz + d * az))) {
            seats.add(bx, bz, [bx, bz, ry - Math.PI / 2]);
            registerPt(bx, bz);
            // Dual city trash & recycling bin tucked beside ~45% of benches
            if (rand() < 0.45) {
              const tbx = bx + 2.5 * ax, tbz = bz + 2.5 * az;
              if (!furnitureBlocked(tbx, tbz, 1.8) && !nearCrosswalk(tbx, tbz, 7.5)) {
                trashBins.add(tbx, tbz, [tbx, tbz, faceRoadRy]);
                registerPt(tbx, tbz);
                nFurn++;
              }
            }
          }
          // Red cast-iron fire hydrant near ~28% of street curbs (strictly clear of doorways & crosswalks)
          if (rand() < 0.28) {
            const hx = lx - 3.6 * ax, hz = lz - 3.6 * az;
            if (!furnitureBlocked(hx, hz, 2.4) && !nearCrosswalk(hx, hz, 8.5)) {
              hydrants.add(hx, hz, [hx, hz, faceRoadRy]);
              registerPt(hx, hz);
              nFurn++;
            }
          }
        }
        if (rand() < 0.5) {
          const to = side * (rd.hw + 4.8);
          const ts = s + step * 0.5;
          const tx = rd.axis === 'z' ? rd.fixed + to : ts;
          const tz = rd.axis === 'z' ? ts : rd.fixed + to;
          if (!blocked(tx, tz)) {
            trees.add(tx, tz, [tx, tz, 0.8 + rand() * 0.6, Math.floor(rand() * 4)]);
            treeGrates.add(tx, tz, [tx, tz, 0]);
            registerPt(tx, tz);
            nt++;
          }
        }
      }
    }
  }

  // Modern Glass-and-Steel Bus Shelters & curb safety bollards at main boulevard stops (every ~2 blocks)
  for (const rd of roads) {
    if (!rd.main) continue;
    const ax = rd.axis === 'x' ? 1 : 0, az = 1 - ax;
    for (let blockStart = Math.ceil((rd.from + 40) / PITCH) * PITCH; blockStart < rd.to - 40; blockStart += PITCH * 2) {
      const mid = blockStart + PITCH * 0.5;
      if (Math.abs(mid) < 120 || Math.abs(mid) > 840) continue;
      for (const side of [-1, 1]) {
        const off = side * (MAIN_HW + 2.85);
        const sx = rd.axis === 'z' ? rd.fixed + off : mid;
        const sz = rd.axis === 'z' ? mid : rd.fixed + off;
        const faceRoadRy = rd.axis === 'z' ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0);
        if ([-2.4, 0, 2.4].every(d => !furnitureBlocked(sx + d * ax, sz + d * az, 2.8) && !nearCrosswalk(sx + d * ax, sz + d * az, 10))) {
          shelters.add(sx, sz, [sx, sz, faceRoadRy]);
          registerPt(sx, sz);
          registerPt(sx - 2.0 * ax, sz - 2.0 * az);
          registerPt(sx + 2.0 * ax, sz + 2.0 * az);
          nFurn++;
          // Companion dual trash/recycling bin right beside the bus shelter
          const bnx = sx + 3.4 * ax, bnz = sz + 3.4 * az;
          if (!furnitureBlocked(bnx, bnz, 1.8) && !nearCrosswalk(bnx, bnz, 8)) {
            trashBins.add(bnx, bnz, [bnx, bnz, faceRoadRy]);
            registerPt(bnx, bnz);
            nFurn++;
          }
        }
        // Cast-iron sidewalk safety bollards guarding boulevard curb near block corners (strictly clear of zebra ramps!)
        for (const endSign of [-1, 1]) {
          const bBase = blockStart + endSign * (ROAD_HW + 7.2);
          for (let bi = 0; bi < 3; bi++) {
            const bs = bBase + endSign * bi * 2.1;
            const bOff = side * (MAIN_HW + 1.35);
            const bx = rd.axis === 'z' ? rd.fixed + bOff : bs;
            const bz = rd.axis === 'z' ? bs : rd.fixed + bOff;
            if (!furnitureBlocked(bx, bz, 1.5) && !nearCrosswalk(bx, bz, 6.2)) {
              bollards.add(bx, bz, [bx, bz, 0]);
              registerPt(bx, bz);
              nFurn++;
            }
          }
        }
      }
    }
  }

  // Glowing Japanese Drink Vending Machines neatly tucked against side-street building ±X flanks (0 doorway conflict!)
  for (let i = 0; i < towers.length; i++) {
    const t = towers[i];
    if (t.r < PLAZA_R + 10 || t.r > 860) continue;
    if ((i % 2) !== 0 && !t.brand?.isHero) continue;
    for (const side of [-1, 1]) {
      const pSpace = side > 0 ? t.pavement[2] : t.pavement[3];
      if (pSpace < 1.85) continue;
      if (t.pd < 14) continue;
      const vx = t.x + side * (t.pw * 0.5 + 0.42);
      const vz = t.z + ((i & 2) ? 2.6 : -2.6);
      if (furnitureBlocked(vx, vz, 2.2, true) || nearCrosswalk(vx, vz, 8.5)) continue;
      const faceOutRy = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      vending.add(vx, vz, [vx, vz, faceOutRy]);
      registerPt(vx, vz);
      nFurn++;
      break;
    }
  }

  // Neatly Parked Side-Street Cars along side-street curbs (strictly clear of doorways, intersections, crosswalks & main boulevards!)
  const parkPalette = [0xe8edf4, 0x263242, 0x9c2832, 0x3b648a, 0x5c6672, 0xc2ccd6, 0x2e4a44, 0x242830];
  const parkClear = (px, pz) => {
    const r = Math.hypot(px, pz);
    if (r < PLAZA_R + 24 || r > 760) return false;
    if (px > PARK.x0 - 8 && px < PARK.x1 + 8 && pz > PARK.z0 - 8 && pz < PARK.z1 + 8) return false;
    // Stay strictly clear of both main boulevards (MAIN_HW = 22) and side-street intersections/crosswalks
    if (Math.abs(px) < MAIN_HW + 15 || Math.abs(pz) < MAIN_HW + 15) return false;
    for (let k = 0; k < keeps.length; k++) {
      if (Math.hypot(px - keeps[k].x, pz - keeps[k].z) < keeps[k].r + 10) return false;
    }
    // Verify 100% clearance from ALL 796 tower front/back doorways & footprints!
    for (const t of towers) {
      const dx = Math.abs(px - t.x), dz = Math.abs(pz - t.z);
      if (dx < 6.5 && dz < t.pd / 2 + 8.5) return false;
      if (dx < t.pw / 2 + 1.8 && dz < t.pd / 2 + 1.8) return false;
    }
    for (let i = 0; i < parked.length; i++) {
      if (Math.hypot(parked[i].x - px, parked[i].z - pz) < 8.5) return false;
    }
    return true;
  };
  for (const rd of roads) {
    if (rd.main || parked.length >= 64) continue;
    for (let blk = Math.ceil((rd.from + 22) / PITCH) * PITCH; blk < rd.to - 22 && parked.length < 64; blk += PITCH) {
      // Mid-block curb spots strictly >= 20m away from every PITCH intersection & crosswalk!
      for (const frac of [0.38, 0.62]) {
        if (parked.length >= 64 || rand() > 0.28) continue;
        const along = blk + PITCH * frac;
        const side = rand() < 0.5 ? 1 : -1;
        const curbOff = side * (ROAD_HW - 1.28);
        const px = rd.axis === 'z' ? rd.fixed + curbOff : along;
        const pz = rd.axis === 'z' ? along : rd.fixed + curbOff;
        if (!parkClear(px, pz)) continue;
        const ry = rd.axis === 'z'
          ? (side > 0 ? Math.PI / 2 : -Math.PI / 2)
          : (side > 0 ? 0 : Math.PI);
        parked.push({
          x: px,
          z: pz,
          ry,
          kind: rand() < 0.74 ? 0 : 2,
          hex: parkPalette[Math.floor(rand() * parkPalette.length)],
        });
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
  return {
    lamps, trees, seats, signals, crossings,
    shelters, vending, bollards, hydrants, trashBins, treeGrates,
    parked,
    nl, nt, nFurn,
  };
}

/* ---------- crisp 1024x1024 architectural travertine/granite plaza paver textures + planar XZ UVs ---------- */

function createPlazaStoneTextures(T, renderer) {
  const S = 1024;
  const makeC = () => {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = S;
      c.height = S;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(S, S);
    return { width: S, height: S, getContext() { return null; } };
  };
  const albC = makeC();
  const bmpC = makeC();
  const ag = typeof albC.getContext === 'function' ? albC.getContext('2d') : null;
  const bg = typeof bmpC.getContext === 'function' ? bmpC.getContext('2d') : null;

  if (ag && bg) {
    const r = makeRng(80421);
    // Neutral crisp stone base so outer granite & inner travertine tints stay luminous and clean
    ag.fillStyle = '#dde1e6';
    ag.fillRect(0, 0, S, S);
    bg.fillStyle = '#888888';
    bg.fillRect(0, 0, S, S);

    // 4 cols x 8 rows of staggered architectural ashlar stone slabs (256px x 128px each, seamless wrap!)
    const COLS = 4;
    const ROWS = 8;
    const tileW = S / COLS;
    const tileH = S / ROWS;
    const joint = 4;

    for (let row = 0; row < ROWS; row++) {
      const stagger = (row & 1) === 1 ? tileW * 0.5 : 0;
      const y0 = row * tileH;
      for (let col = -1; col <= COLS; col++) {
        const slabCol = ((col % COLS) + COLS) % COLS;
        const x0 = col * tileW + stagger;
        if (x0 + tileW <= 0 || x0 >= S) continue;

        // Deterministic per-slab warm/cool mineral tone so staggered seams wrap identically across X
        const hSeed = Math.sin((row * 31.7 + slabCol * 17.3) * 12.9898) * 43758.5453;
        const u1 = hSeed - Math.floor(hSeed);
        const hSeed2 = Math.sin((row * 19.1 + slabCol * 43.9) * 78.233) * 28461.713;
        const u2 = hSeed2 - Math.floor(hSeed2);

        const base = Math.round(212 + (u1 - 0.5) * 24);
        const warmShift = Math.round((u2 - 0.5) * 10);
        const rr = clamp(base + warmShift, 184, 244);
        const gg = clamp(base + Math.round(warmShift * 0.45), 184, 244);
        const bb = clamp(base - warmShift, 184, 244);

        const ix = x0 + joint * 0.5;
        const iy = y0 + joint * 0.5;
        const iw = tileW - joint;
        const ih = tileH - joint;

        ag.fillStyle = `rgb(${rr},${gg},${bb})`;
        ag.fillRect(ix, iy, iw, ih);

        const bBase = Math.round(136 + (u1 - 0.5) * 24);
        bg.fillStyle = `rgb(${bBase},${bBase},${bBase})`;
        bg.fillRect(ix, iy, iw, ih);

        // Subtle sedimentary travertine/granite directional veining clipped cleanly inside each slab
        ag.save();
        ag.beginPath();
        ag.rect(ix + 1, iy + 1, iw - 2, ih - 2);
        ag.clip();
        for (let v = 0; v < 5; v++) {
          const vy = iy + ((v + 0.35 + ((u1 * 7 + v * 0.37) % 0.5)) / 5.2) * ih;
          const vDark = (v + row + slabCol) % 2 === 0;
          ag.strokeStyle = vDark ? 'rgba(138,142,150,0.16)' : 'rgba(255,254,248,0.22)';
          ag.lineWidth = 1.5 + (v % 3) * 1.1;
          ag.beginPath();
          ag.moveTo(ix, vy);
          ag.lineTo(ix + iw, vy + (vDark ? 4 : -3));
          ag.stroke();
        }
        ag.restore();

        // Crisp 2px chamfered architectural slab bevels (sunlit top/left + shadowed bottom/right)
        ag.fillStyle = 'rgba(255,255,252,0.44)';
        ag.fillRect(ix, iy, iw, 2);
        ag.fillRect(ix, iy, 2, ih);
        ag.fillStyle = 'rgba(104,110,122,0.34)';
        ag.fillRect(ix, iy + ih - 2, iw, 2);
        ag.fillRect(ix + iw - 2, iy, 2, ih);

        bg.fillStyle = 'rgba(222,222,222,0.68)';
        bg.fillRect(ix, iy, iw, 2);
        bg.fillRect(ix, iy, 2, ih);
        bg.fillStyle = 'rgba(62,62,62,0.65)';
        bg.fillRect(ix, iy + ih - 2, iw, 2);
        bg.fillRect(ix + iw - 2, iy, 2, ih);
      }
    }

    // Fine crystalline mineral speckle across stone slabs (quartz glints + biotite flecks)
    for (let i = 0; i < 7200; i++) {
      const px = r() * S;
      const py = r() * S;
      const sz = r() < 0.72 ? 1.2 : 2.1;
      const light = r() > 0.48;
      ag.fillStyle = light
        ? `rgba(255,254,248,${(0.22 + r() * 0.24).toFixed(2)})`
        : `rgba(102,108,118,${(0.18 + r() * 0.22).toFixed(2)})`;
      ag.fillRect(px, py, sz, sz);
      bg.fillStyle = light ? 'rgba(196,196,196,0.28)' : 'rgba(84,84,84,0.28)';
      bg.fillRect(px, py, sz, sz);
    }

    // Crisp recessed mortar joints (horizontal courses + staggered vertical joints, seamless!)
    ag.fillStyle = '#5c636e';
    bg.fillStyle = '#202020';
    for (let row = 0; row < ROWS; row++) {
      const y = row * tileH;
      ag.fillRect(0, y - joint * 0.5, S, joint);
      bg.fillRect(0, y - joint * 0.5, S, joint);
      if (row === 0) {
        ag.fillRect(0, S - joint * 0.5, S, joint * 0.5);
        bg.fillRect(0, S - joint * 0.5, S, joint * 0.5);
      }
      const stagger = (row & 1) === 1 ? tileW * 0.5 : 0;
      for (let col = 0; col <= COLS; col++) {
        const vx = col * tileW + stagger;
        if (vx < -joint || vx > S + joint) continue;
        ag.fillRect(vx - joint * 0.5, y, joint, tileH);
        bg.fillRect(vx - joint * 0.5, y, joint, tileH);
      }
    }
  }

  const maxAniso = renderer?.capabilities?.getMaxAnisotropy
    ? clamp(renderer.capabilities.getMaxAnisotropy(), 1, 16)
    : 8;

  const setup = (canvas, isSrgb) => {
    const tex = new T.CanvasTexture(canvas);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = isSrgb ? T.SRGBColorSpace : T.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: setup(albC, true),
    bump: setup(bmpC, false),
  };
}

// Rewrites merged stone/path geometry UVs to clean world-XZ planar coordinates (eliminates stretched polar cylinder UVs!)
function applyPlanarStoneUVs(T, geo, tileMeters = 6.4) {
  const pos = geo.attributes.position;
  if (!pos) return;
  const nor = geo.attributes.normal;
  const inv = 1.0 / tileMeters;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = nor ? Math.abs(nor.getY(i)) : 1.0;
    if (ny >= 0.5) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else {
      const nx = nor ? Math.abs(nor.getX(i)) : 0.0;
      const nz = nor ? Math.abs(nor.getZ(i)) : 0.0;
      uvs[i * 2] = (nx > nz ? z : x) * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
}

/* ---------- static ground layer: paving, roads, plaza, park + lake, promenade, gate (9 draw calls) ---------- */

function buildStatic(T, M, keeps) {
  const G = {
    box: new T.BoxGeometry(1, 1, 1),
    cyl: new T.CylinderGeometry(1, 1, 1, 48),
    ring: new T.RingGeometry(0.97, 1, 64),
  };
  const S = { paving: [], asphalt: [], grass: [], path: [], stone: [], steel: [], lake: [], neon: [] };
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

  // Flush asphalt strips. Lane markings and crossings share the road surface.
  const roads = planRoads(keeps);
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const zr = r.axis === 'z';
    const len = r.to - r.from, mid = (r.from + r.to) / 2;
    const cx = zr ? r.fixed : mid, cz = zr ? mid : r.fixed;
    sb('asphalt', G.box, cx, -0.020, cz, zr ? r.hw * 2 : len, 0.070, zr ? len : r.hw * 2);
  }

  // downtown plaza (flush top y = 0.024..0.036, strictly monotonic Y & polygonOffset -> zero z-fight & zero ankle clip)
  sb('stone', G.cyl, 0, -0.016, 0, PLAZA_R, 0.080, PLAZA_R);
  sb('path', G.cyl, 0, -0.011, 0, 62, 0.080, 62);
  // Concentric dark-slate architectural inlay rings & luminous Aether cyan promenade rings (0 extra DC)
  sb('steel', G.ring, 0, 0.032, 0, 89.6, 89.6, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 77.2, 77.2, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 62.5, 62.5, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 45.5, 45.5, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 29.2, 29.2, 1, -Math.PI / 2);
  sb('steel', G.ring, 0, 0.032, 0, 19.6, 19.6, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 86.4, 86.4, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 74.2, 74.2, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 50.8, 50.8, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 31.2, 31.2, 1, -Math.PI / 2);
  sb('neon', G.ring, 0, 0.035, 0, 18.2, 18.2, 1, -Math.PI / 2);
  // 8 radiating dark-slate plaza compass spokes + 4 cardinal warm-stone promenade gateways & neon guide strips
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const midR = 52.0;
    const spokeLen = 73.0;
    sb('steel', G.box, Math.sin(a) * midR, 0.029, Math.cos(a) * midR, i % 2 === 0 ? 1.8 : 1.1, 0.008, spokeLen, 0, a);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const midR = 75.5;
    sb('path', G.box, Math.sin(a) * midR, 0.025, Math.cos(a) * midR, 9.2, 0.008, 28.0, 0, a);
    // Twin luminous cyan promenade runner channels framing each cardinal boulevard entrance
    const px = Math.cos(a) * 5.0, pz = -Math.sin(a) * 5.0;
    sb('neon', G.box, Math.sin(a) * midR + px, 0.035, Math.cos(a) * midR + pz, 0.34, 0.006, 26.5, 0, a);
    sb('neon', G.box, Math.sin(a) * midR - px, 0.035, Math.cos(a) * midR - pz, 0.34, 0.006, 26.5, 0, a);
  }
  // Stepped central spire reflecting pool basin (stays inside the r = 15m spire collider!)
  sb('stone', G.cyl, 0, 0.24, 0, 15.0, 0.48, 15.0);
  sb('stone', G.cyl, 0, 0.64, 0, 14.3, 0.56, 14.3);
  sb('lake', G.cyl, 0, 0.94, 0, 13.4, 0.06, 13.4);
  sb('neon', G.ring, 0, 0.98, 0, 13.5, 13.5, 1, -Math.PI / 2);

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
    // Planar world-XZ UVs on Hero Plaza stone & travertine discs so tiles are razor-sharp and square at every angle
    if (k === 'stone') applyPlanarStoneUVs(T, g, 6.8);
    else if (k === 'path') applyPlanarStoneUVs(T, g, 5.6);
    geoms.push(g);
    const m = new T.Mesh(g, M[k]);
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.userData.layer = k;
    meshes.push(m);
  }
  return { meshes, roads, geoms };
}

/* ---------- instanced 4-archetype skyscrapers, balconies, pilasters, crowns, rooftops, 4 HD brand sign atlases, skybridges & beacons ---------- */

const BAY_W_BY_STYLE = [3.1, 2.7, 3.6, 2.9, 3.3, 3.8];
const WARM_K_BY_STYLE = [0.78, 0.22, 0.72, 0.92, 0.82, 0.35];
const BALCONY_CATS = new Set(['hotel', 'fashion', 'gallery', 'patisserie', 'jewelry', 'bookstore', 'florist', 'cafe', 'bakery', 'bank']);
const JP_ROOF_CATS = new Set(['ramen', 'izakaya', 'dojo']);
const LOW_PERGOLA_CATS = new Set(['florist', 'cafe', 'bakery', 'patisserie']);
const SKYLIGHT_CATS = new Set(['hotel', 'gallery', 'fashion', 'bank', 'bookstore', 'clinic', 'tech', 'jewelry']);

function getShaftTierFootprint({ arch, setbacks }, frac, sx, sz) {
  if (arch === 0) {
    const f = frac <= setbacks[0] ? 0.90 : 0.74;
    return { fw: sx * f, fd: sz * f, ox: 0, oz: 0 };
  }
  if (arch === 1) {
    const f = 0.944 - frac * 0.060;
    return { fw: sx * f, fd: sz * f, ox: 0, oz: 0 };
  }
  if (arch === 2) {
    if (frac <= setbacks[0]) return { fw: sx * 0.92, fd: sz * 0.92, ox: 0, oz: 0 };
    if (frac <= setbacks[1]) return { fw: sx * 0.76, fd: sz * 0.76, ox: -0.05 * sx, oz: -0.05 * sz };
    return { fw: sx * 0.54, fd: sz * 0.54, ox: -0.09 * sx, oz: -0.09 * sz };
  }
  return { fw: sx * 0.94, fd: sz * 0.86, ox: 0, oz: 0 };
}

// Move the shared geometry's terrace vertices, piers and planters together.
// The shader computes window rows from the adjusted height, so the rows stay 4 m apart.
function alignTerraces(T, meshes, towers, arch) {
  const offsets = [];
  for (const t of towers) {
    if (t.arch !== arch || !t.upperFloors) continue;
    offsets.push(arch === 2 ? t.setbacks[0] - .45 : 0, t.setbacks.at(-1) - (arch === 2 ? .76 : .78));
  }
  const delta = new T.InstancedBufferAttribute(new Float32Array(offsets), 2);
  for (const mesh of meshes) {
    mesh.geometry.setAttribute('aTerraceOffset', delta);
    const base = mesh.material;
    const mat = mesh.material = base.clone();
    mat.customProgramCacheKey = () => base.customProgramCacheKey() + '_terrace';
    mat.onBeforeCompile = (shader, renderer) => {
      base.onBeforeCompile(shader, renderer);
      shader.vertexShader = 'attribute vec2 aTerraceOffset;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
        if (position.y > .38 && position.y < .54) transformed.y += aTerraceOffset.x;
        if (position.y > .68 && position.y < .86) transformed.y += aTerraceOffset.y;`);
    };
  }
}

// A single tower batch spans the whole city, so Three's mesh-level frustum
// check cannot drop individual buildings. Keep the original slots for doors
// and storefront swaps and stream only nearby instances into the draw buffers.
function createTowerStream(meshes, detailMeshes) {
  const batches = new Map();
  for (const mesh of meshes) {
    const attrs = [mesh.instanceMatrix, mesh.instanceColor,
      ...Object.values(mesh.geometry.attributes).filter(a => a.isInstancedBufferAttribute)];
    const buffers = attrs.filter(Boolean).map(attr => ({ attr, source: attr.array.slice() }));
    batches.set(mesh, { buffers, count: mesh.count, detail: detailMeshes.has(mesh) });
  }
  let lastX = Infinity, lastZ = Infinity, lastRange = 0, dirty = true;
  function setHeight(mesh, index, y) {
    batches.get(mesh).buffers[0].source[index * 16 + 13] = y;
    dirty = true;
  }
  function stream(x, z, range) {
    if (!dirty && Math.abs(range - lastRange) < 24 &&
        (x - lastX) ** 2 + (z - lastZ) ** 2 < 16 ** 2) return;
    lastX = x;
    lastZ = z;
    lastRange = range;
    dirty = false;
    for (const [mesh, batch] of batches) {
      // Preserve the skyline beyond the range where railings, slabs and
      // rooftop equipment are discernible. Include a margin for camera travel.
      const radius = batch.detail ? Math.min(range, 300) : range;
      const matrices = batch.buffers[0].source;
      let write = 0;
      for (let i = 0; i < batch.count; i++) {
        const dx = matrices[i * 16 + 12] - x, dz = matrices[i * 16 + 14] - z;
        if (dx * dx + dz * dz > radius * radius || matrices[i * 16 + 13] === -5000) continue;
        for (const { attr, source } of batch.buffers) {
          const n = attr.itemSize;
          for (let j = 0; j < n; j++) attr.array[write * n + j] = source[i * n + j];
        }
        write++;
      }
      mesh.count = write;
      mesh.visible = write > 0;
      if (write) for (const { attr } of batch.buffers) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, write * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
  return { setHeight, stream };
}

function createTowers(T, city, facadeMat, brandSigns, beaconPack, M, quality = 2) {
  const towers = city.towers;
  const bridges = city.bridges;
  const n = towers.length;

  const archA = createArchAGeos(T);
  const archB = createArchBGeos(T);
  const archC = createArchCGeos(T);
  const archD = createArchDGeos(T);
  const pod = createPodiumGeos(T);
  const skyB = createSkybridgeGeos(T);
  const balcG = createBalconyGeos(T);
  const crownFrameGeo = createCrownFrameGeo(T);
  const roofDet = createRooftopDetailGeos(T);
  const box = new T.BoxGeometry(1, 1, 1);
  const finBox = new T.BoxGeometry(1, 1, 1);
  // A perimeter band leaves the actual lift shaft and interior ceilings clear.
  const slabGeo = mergeStaticParts(T, [-1, 1].flatMap(s => [
    { geo: box, pos: [0, 0, s * 0.48], scale: [1, 1, 0.04] },
    { geo: box, pos: [s * 0.48, 0, 0], scale: [0.04, 1, 0.92] },
  ]), false);
  const beaconGeo = new T.OctahedronGeometry(0.95, 1);

  const perAtlas = brandSigns.perAtlas || 256;
  const hCols = brandSigns.hCols || 8;
  const vCols = brandSigns.vCols || 32;

  // Count fixed-slot capacities cleanly (1F and 2F buildings skip upper tower shafts!)
  const counts = [0, 0, 0, 0];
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
  const skyStruct = makeInst(T, skyB.structGeo, M.archMetal, Math.max(1, bridges.length));
  const skyGlass = makeInst(T, skyB.glassGeo, M.bridgeGlass, Math.max(1, bridges.length));

  // Exact-capacity NaN-safe collectors for dynamic architectural details (zero buffer overflow risk!)
  const makeCollector = () => ({ data: [], cols: [], count: 0 });
  const pushCol = (c, x, y, z, sx, sy, sz, ry, hex) => {
    const fx = Number.isFinite(x) ? x : 0;
    const fy = Number.isFinite(y) ? y : 0;
    const fz = Number.isFinite(z) ? z : 0;
    const fsx = Math.max(0.02, Math.abs(Number.isFinite(sx) ? sx : 1));
    const fsy = Math.max(0.02, Math.abs(Number.isFinite(sy) ? sy : 1));
    const fsz = Math.max(0.02, Math.abs(Number.isFinite(sz) ? sz : 1));
    const fry = Number.isFinite(ry) ? ry : 0;
    c.data.push(fx, fy, fz, fsx, fsy, fsz, fry);
    c.cols.push((Number.isFinite(hex) ? hex : 0xffffff) >>> 0);
    c.count++;
  };
  const buildFromCol = (geo, mat, c, withColor = true) => {
    const im = makeInst(T, geo, mat, Math.max(1, c.count), withColor);
    const tmpCol = new T.Color();
    for (let k = 0; k < c.count; k++) {
      const o = k * 7;
      putInst(im, k, c.data[o], c.data[o + 1], c.data[o + 2], c.data[o + 3], c.data[o + 4], c.data[o + 5], c.data[o + 6]);
      if (withColor) im.setColorAt(k, tmpCol.setHex(c.cols[k]));
    }
    im.count = c.count;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return im;
  };

  const cNeon = makeCollector();
  const cBeacons = makeCollector();
  const cBalcDeck = makeCollector();
  const cBalcGlass = makeCollector();
  const cCrowns = makeCollector();
  const cFins = makeCollector();
  const cPent = makeCollector();
  const cHvac = makeCollector();
  const cSkyL = makeCollector();
  const cSpires = makeCollector();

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

  const BEACON_RED = 0xff283c;
  const BEACON_CYAN = 0x36f2ff;

  for (let i = 0; i < n; i++) {
    const t = towers[i];
    t.index = i;
    const brand = t.brand || {};
    const cat = String(brand.category || '').toLowerCase();
    const isHero = !!brand.isHero;
    const base = t.base;
    const ry = t.rotIdx * (Math.PI * 0.5);
    const cosR = Math.cos(ry), sinR = Math.sin(ry);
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

    const toWorldX = (lx, lz) => t.x + cosR * lx + sinR * lz;
    const toWorldZ = (lx, lz) => t.z - sinR * lx + cosR * lz;

    // Style-coordinated architectural metal/trim tint for crowns, pilasters & balconies
    const archTrimHex = (style === 2 || style === 4)
      ? 0xe0bc6a
      : (style === 1 ? 0x9ab4cf : (style === 3 ? 0x36241c : (style === 5 ? 0x384866 : 0xe4dcd0)));
    const balcGlassHex = (style === 2 || style === 4) ? 0xffe8bd : (style === 1 ? 0x9ce4ff : 0xbbeeff);

    // 1. Brand-Tinted Commercial Podium (exact height: 5.6m for 1F, 11.0m for >= 2F)
    col.copy(whiteCol).lerp(col2.setHex(wallHex), 0.48);
    pushM(podiumShell, t.x, 0, t.z, psx, base, psz, ry, col);
    col.copy(whiteCol).lerp(col2.setHex(glassHex), 0.45);
    const podIdx = pushM(podiumGlass, t.x, 0, t.z, psx, base, psz, ry, col);
    setMeta(podMetaBuf, podIdx, t.floors === 1 ? 1 : 2, style, bayW, warmK);
    // Crisp brand-accented glowing cornice trim along podium top
    for (const sign of [-1, 1]) {
      pushCol(cNeon, t.x, base - 0.12, t.z + sign * t.pd / 2, t.pw + 0.34, 0.18, 0.34, 0, accentHex);
      pushCol(cNeon, t.x + sign * t.pw / 2, base - 0.12, t.z, 0.34, 0.18, t.pd - 0.34, 0, accentHex);
    }

    // Mid-tower billboard floor index (used below so balconies never overlap the billboard!)
    const bFloorK = t.floors >= 12 ? Math.max(3, Math.floor(t.upperFloors * 0.45)) : -99;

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
        pushCol(cNeon, t.x, shaftY0 + shaftH * 1.050, t.z, t.w * 0.78, 0.52, t.d * 0.78, 0, accentHex);
        if (t.floors >= 14) {
          const off = sx * 0.15;
          const tipY = shaftY0 + shaftH * 1.215;
          pushCol(cBeacons, toWorldX(-off, 0), tipY, toWorldZ(-off, 0), 1, 1, 1, 0, BEACON_RED);
          pushCol(cBeacons, toWorldX(off, 0), tipY, toWorldZ(off, 0), 1, 1, 1, 0, BEACON_CYAN);
        }
      } else if (t.arch === 1) {
        const bi = pushM(archBFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[1], bi, t.upperFloors, style, bayW, warmK);
        pushM(archBFrame, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        const cOffX = sx * 0.432, cOffZ = sz * 0.432;
        const stripPairs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
        for (let c = 0; c < 4; c++) {
          const lx = stripPairs[c][0] * cOffX;
          const lz = stripPairs[c][1] * cOffZ;
          pushCol(cNeon, toWorldX(lx, lz), shaftY0 + shaftH * 0.5, toWorldZ(lx, lz), 0.44, shaftH, 0.44, ry + Math.PI * 0.25, accentHex);
        }
      } else if (t.arch === 2) {
        const ci = pushM(archCFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[2], ci, t.upperFloors, style, bayW, warmK);
        pushM(archCTrim, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        pushM(archCGarden, t.x, shaftY0, t.z, sx, shaftH, sz, ry, gardenPalette[t.gardenTint]);
        pushCol(cNeon, t.x, shaftY0 + shaftH * 1.008, t.z, t.w * 0.62, 0.34, t.d * 0.62, 0, accentHex);
      } else {
        const di = pushM(archDFacade, t.x, shaftY0, t.z, sx, shaftH, sz, ry, col);
        setMeta(archMetaBufs[3], di, t.upperFloors, style, bayW, warmK);
        pushM(archDFrame, t.x, shaftY0, t.z, sx, shaftH, sz, ry);
        pushCol(cNeon, t.x, shaftY0 + shaftH * 1.038, t.z, t.w * 0.36, 0.48, t.d * 0.36, 0, accentHex);
        pushCol(cBeacons, t.x, shaftY0 + shaftH * 1.295, t.z, 1.15, 1.15, 1.15, 0, BEACON_RED);
      }

      // Physical 3D per-floor slab / cornice bands at EXACT elevations y = 11.0 + k * 4.0 (1 Draw Call!)
      col.setHex(trimHex).lerp(whiteCol, 0.18);
      for (let k = 1; k <= t.upperFloors; k++) {
        const ySlab = floorElevation(k + 3);
        const frac = k / t.upperFloors;
        const thick = k === t.upperFloors ? 0.52 : 0.38;
        let sw, sd, ox = 0, oz = 0;
        if (t.arch === 0) {
          const f = frac <= t.setbacks[0] ? 0.945 : 0.785;
          sw = sx * f; sd = sz * f;
        } else if (t.arch === 1) {
          const f = 0.955 - frac * 0.055;
          sw = sx * f; sd = sz * f;
        } else if (t.arch === 2) {
          if (frac <= t.setbacks[0]) { sw = sx * 0.965; sd = sz * 0.965; }
          else if (frac <= t.setbacks[1]) { sw = sx * 0.805; sd = sz * 0.805; ox = -0.05 * sx; oz = -0.05 * sz; }
          else { sw = sx * 0.585; sd = sz * 0.585; ox = -0.09 * sx; oz = -0.09 * sz; }
        } else {
          sw = sx * 0.945; sd = sz * 0.895;
        }
        pushM(floorSlabs, toWorldX(ox, oz), ySlab - thick * 0.5, toWorldZ(ox, oz), sw, thick, sd, ry, col);
      }

      // 2b. 3D Sculpted Balcony Decks & Glass/Bronze Railings (strictly above podium y >= 15.0m, bridge-aware!)
      const wantsBalcony = t.upperFloors >= 2
        && (isHero || BALCONY_CATS.has(cat) || style === 0 || style === 2 || style === 4 || t.arch === 2);
      if (wantsBalcony) {
        const denseBalc = isHero || cat === 'hotel' || cat === 'fashion' || cat === 'gallery';
        const stepF = quality <= 1 ? (denseBalc ? 3 : 4) : (denseBalc ? 2 : 3);
        const balcDepth = clamp(Math.min(sx, sz) * 0.068, 1.35, 1.85);
        const balcH = 1.24;
        for (let k = 1; k < t.upperFloors; k += stepF) {
          const ySlab = PODIUM_2F_H + k * UPPER_FLOOR_H; // >= 15.0m (strictly >= 11.5m!)
          let nearBridge = false;
          for (let bi = 0; bi < bridges.length; bi++) {
            const br = bridges[bi];
            if (Math.abs(ySlab - br.y) < 5.2 && Math.hypot(t.x - br.x, t.z - br.z) < 44) {
              nearBridge = true;
              break;
            }
          }
          if (nearBridge) continue;
          const tier = getShaftTierFootprint(t, (k + .5) / t.upperFloors, sx, sz);
          const yBalc = ySlab - 0.14;
          const balcony = (x,z,width,yaw) => {
            pushCol(cBalcDeck,x,yBalc,z,width,balcH,balcDepth,yaw,archTrimHex);
            pushCol(cBalcGlass,x,yBalc,z,width,balcH,balcDepth,yaw,balcGlassHex);
            // Reuse exact placement for nearby furniture, including rotated
            // setback floors, twin cores, billboard and skybridge exclusions.
            (t.balconies ??= []).push({ x: x-t.x, z: z-t.z, y: yBalc + .22*balcH,
              width, depth: balcDepth, yaw });
          };
          if (t.arch === 3) {
            // Twin-core: place twin balconies cleanly on the solid left & right wing faces (+Z / -Z)
            const wingW = clamp(sx * 0.24, 3.2, 5.4);
            const wingOff = sx * 0.265;
            for (const wxOff of [-wingOff, wingOff]) {
              const bxF = toWorldX(wxOff, tier.fd * 0.5);
              const bzF = toWorldZ(wxOff, tier.fd * 0.5);
              balcony(bxF,bzF,wingW,ry);
              const bxB = toWorldX(wxOff, -tier.fd * 0.5);
              const bzB = toWorldZ(wxOff, -tier.fd * 0.5);
              balcony(bxB,bzB,wingW,ry+Math.PI);
            }
          } else {
            const bwZ = clamp(tier.fw * (t.arch === 1 ? 0.42 : 0.48), 3.6, 8.8);
            // Front (+Z) & Back (-Z) sculpted balconies
            const fx = toWorldX(tier.ox, tier.oz + tier.fd * 0.5);
            const fz = toWorldZ(tier.ox, tier.oz + tier.fd * 0.5);
            balcony(fx,fz,bwZ,ry);
            const bx = toWorldX(tier.ox, tier.oz - tier.fd * 0.5);
            const bz = toWorldZ(tier.ox, tier.oz - tier.fd * 0.5);
            balcony(bx,bz,bwZ,ry+Math.PI);
            // Side (+X / -X) balconies on wide Hero / Hotel / Fashion towers (avoiding mid-tower billboard floor!)
            if (denseBalc && tier.fd >= 18 && Math.abs(k - bFloorK) > 1) {
              const bwX = clamp(tier.fd * 0.40, 3.6, 7.6);
              const rx = toWorldX(tier.ox + tier.fw * 0.5, tier.oz);
              const rz = toWorldZ(tier.ox + tier.fw * 0.5, tier.oz);
              balcony(rx,rz,bwX,ry+Math.PI*.5);
              const lx = toWorldX(tier.ox - tier.fw * 0.5, tier.oz);
              const lz = toWorldZ(tier.ox - tier.fw * 0.5, tier.oz);
              balcony(lx,lz,bwX,ry-Math.PI*.5);
            }
          }
        }
      }

      // 2c. 3D Vertical Structural Fins / Corner Pilasters & Open Sculpted Crown Cornice Frames (tall towers >= 8F)
      const topTier = getShaftTierFootprint(t, 0.99, sx, sz);
      if (t.floors >= 8) {
        const crownH = clamp(1.8 + t.floors * 0.08, 2.0, 3.8);
        pushCol(
          cCrowns,
          toWorldX(topTier.ox, topTier.oz),
          t.h - 0.32,
          toWorldZ(topTier.ox, topTier.oz),
          topTier.fw * 1.035,
          crownH,
          topTier.fd * 1.035,
          ry,
          archTrimHex
        );

        // Tall-shaft protruding corner pilasters & vertical architectural fins (strictly y >= 11.0m!)
        const finTier = getShaftTierFootprint(t, 0.25, sx, sz);
        const finH = shaftH * (t.setbacks?.[0] ?? 1);
        const finMidY = shaftY0 + finH * 0.5;
        const cornerW = clamp(Math.min(sx, sz) * 0.032, 0.52, 0.92);
        const cX = finTier.fw * 0.505;
        const cZ = finTier.fd * 0.505;
        for (const sgnX of [-1, 1]) {
          for (const sgnZ of [-1, 1]) {
            const lx = finTier.ox + sgnX * cX;
            const lz = finTier.oz + sgnZ * cZ;
            pushCol(cFins, toWorldX(lx, lz), finMidY, toWorldZ(lx, lz), cornerW, finH, cornerW, ry, archTrimHex);
          }
        }
        // Sculpted mid-face vertical structural blades on skyscrapers >= 12F (ArchA/B/C)
        if (t.floors >= 12 && t.arch !== 3) {
          const fOff = finTier.fw * 0.22;
          const dOff = finTier.fd * 0.22;
          for (const sgn of [-1, 1]) {
            pushCol(cFins, toWorldX(finTier.ox + sgn * fOff, finTier.oz + cZ), finMidY, toWorldZ(finTier.ox + sgn * fOff, finTier.oz + cZ), 0.38, finH, 0.68, ry, archTrimHex);
            pushCol(cFins, toWorldX(finTier.ox + sgn * fOff, finTier.oz - cZ), finMidY, toWorldZ(finTier.ox + sgn * fOff, finTier.oz - cZ), 0.38, finH, 0.68, ry, archTrimHex);
            pushCol(cFins, toWorldX(finTier.ox + cX, finTier.oz + sgn * dOff), finMidY, toWorldZ(finTier.ox + cX, finTier.oz + sgn * dOff), 0.68, finH, 0.38, ry, archTrimHex);
            pushCol(cFins, toWorldX(finTier.ox - cX, finTier.oz + sgn * dOff), finMidY, toWorldZ(finTier.ox - cX, finTier.oz + sgn * dOff), 0.68, finH, 0.38, ry, archTrimHex);
          }
        }
      }

      // 2d. 3D Rooftop Skyline Architecture (penthouses, HVAC chillers, glass skylight pyramids, spire antennas & twin beacons)
      // Strictly skip pitched Japanese tiled roofs (<= 5F) & low-rise cafe/florist pergolas (<= 4F) owned by city_storefronts!
      const hasPitchedOrPergola = (JP_ROOF_CATS.has(cat) && t.floors <= 5) || (LOW_PERGOLA_CATS.has(cat) && t.floors <= 4);
      if (!hasPitchedOrPergola && t.floors >= 3) {
        const rW = topTier.fw;
        const rD = topTier.fd;
        const rOx = topTier.ox;
        const rOz = topTier.oz;

        // Mechanical penthouse enclosure tucked neatly in rear roof quadrant (leaving roof center open!)
        if (t.floors >= 5 && rW >= 10 && rD >= 10) {
          const pW = clamp(rW * 0.26, 2.8, 5.8);
          const pD = clamp(rD * 0.24, 2.6, 5.2);
          const pH = clamp(2.4 + (i % 3) * 0.55, 2.4, 3.8);
          const plx = rOx - rW * 0.27;
          const plz = rOz - rD * 0.27;
          pushCol(cPent, toWorldX(plx, plz), t.h, toWorldZ(plx, plz), pW, pH, pD, ry, 0xffffff);
        }

        // Twin HVAC / Cooling chiller packs tucked on alternate roof quadrant (+ ArchA lower setback ledge!)
        if (rW >= 9 && rD >= 9) {
          const hW = clamp(rW * 0.16, 2.0, 3.6);
          const hD = clamp(rD * 0.14, 1.8, 3.0);
          const hlx = rOx + rW * 0.29;
          const hlz = rOz - rD * 0.28;
          pushCol(cHvac, toWorldX(hlx, hlz), t.h, toWorldZ(hlx, hlz), hW, 1.55, hD, ry, 0xffffff);
          if (t.arch === 0 && t.floors >= 10 && quality > 1) {
            const setY = shaftY0 + shaftH * t.setbacks[0];
            const slx = sx * 0.405;
            const slz = sz * 0.22;
            pushCol(cHvac, toWorldX(slx, slz), setY, toWorldZ(slx, slz), 1.8, 1.35, 2.4, ry, 0xffffff);
          }
        }

        // Faceted crystalline glass skylight pyramid on open forward-side roof bay (Hotel/Gallery/Fashion/Bank/Tech/Clinic)
        if (t.floors >= 6 && t.arch !== 3 && SKYLIGHT_CATS.has(cat) && rW >= 11 && rD >= 11) {
          const skW = clamp(rW * 0.22, 2.6, 5.2);
          const skD = clamp(rD * 0.22, 2.6, 5.2);
          const skH = clamp(skW * 0.42, 1.4, 2.4);
          const slx = rOx + rW * 0.24;
          const slz = rOz + rD * 0.24;
          pushCol(cSkyL, toWorldX(slx, slz), t.h + 0.05, toWorldZ(slx, slz), skW, skH, skD, ry, balcGlassHex);
        }

        // Slender rooftop spire antennas & twin pulsing crimson-red + Aether-cyan aviation beacons on tall towers >= 10F
        if (t.floors >= 10) {
          const mastH = clamp(7.5 + t.floors * 0.42, 9.5, 19.5);
          const mastR = clamp(mastH * 0.095, 0.9, 1.6);
          const mx1 = rOx - rW * 0.36;
          const mz1 = rOz + rD * 0.36;
          const wx1 = toWorldX(mx1, mz1);
          const wz1 = toWorldZ(mx1, mz1);
          pushCol(cSpires, wx1, t.h, wz1, mastR, mastH, mastR, ry, archTrimHex);
          pushCol(cBeacons, wx1, t.h + mastH + 0.42, wz1, 0.92, 0.92, 0.92, 0, BEACON_RED);
          if (t.floors >= 15 || isHero) {
            const mastH2 = mastH * 0.76;
            const mx2 = rOx + rW * 0.36;
            const mz2 = rOz - rD * 0.36;
            const wx2 = toWorldX(mx2, mz2);
            const wz2 = toWorldZ(mx2, mz2);
            pushCol(cSpires, wx2, t.h, wz2, mastR * 0.85, mastH2, mastR * 0.85, ry + Math.PI * 0.5, archTrimHex);
            pushCol(cBeacons, wx2, t.h + mastH2 + 0.38, wz2, 0.86, 0.86, 0.86, 0, BEACON_CYAN);
          }
        }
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
    pushCol(cNeon, b.x, b.y - 0.45, b.z, b.len * 0.96, 0.36, 1.35, b.ry, 0x6ff4ff);
  }

  // Build exact-sized InstancedMeshes from dynamic collectors
  const neonTrim = buildFromCol(box, M.glow, cNeon, true);
  const beacons = buildFromCol(beaconGeo, beaconPack.material, cBeacons, true);
  const balconyDecks = buildFromCol(balcG.deckGeo, M.archAccent, cBalcDeck, true);
  const balconyGlass = buildFromCol(balcG.glassGeo, M.balconyGlass, cBalcGlass, true);
  const towerCrowns = buildFromCol(crownFrameGeo, M.archAccent, cCrowns, true);
  const towerFins = buildFromCol(finBox, M.archAccent, cFins, true);
  const roofPenthouses = buildFromCol(roofDet.penthouseGeo, M.roofDetail, cPent, true);
  const roofHvac = buildFromCol(roofDet.hvacGeo, M.roofDetail, cHvac, true);
  const roofSkylights = buildFromCol(roofDet.skylightGeo, M.balconyGlass, cSkyL, true);
  const roofSpires = buildFromCol(roofDet.spireMastGeo, M.archAccent, cSpires, true);

  // Attach per-instance aFacadeMeta & aTile InstancedBufferAttributes
  archA.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[0], 4));
  archB.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[1], 4));
  archC.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[2], 4));
  archD.facade.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(archMetaBufs[3], 4));
  pod.storefront.setAttribute('aFacadeMeta', new T.InstancedBufferAttribute(podMetaBuf, 4));
  alignTerraces(T, [archAFacade, archAFrame], towers, 0);
  alignTerraces(T, [archCFacade, archCTrim, archCGarden], towers, 2);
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
    balconyDecks, balconyGlass,
    towerCrowns, towerFins,
    roofPenthouses, roofHvac, roofSkylights, roofSpires,
    podiumShell, podiumGlass,
    neonTrim,
    signH[0], signH[1], signV[0], signV[1],
    skyStruct, skyGlass, beacons,
  ];
  for (let i = 0; i < meshes.length; i++) {
    meshes[i].instanceMatrix.needsUpdate = true;
    if (meshes[i].instanceColor) meshes[i].instanceColor.needsUpdate = true;
  }

  const stream = createTowerStream(meshes, new Set([
    floorSlabs, balconyDecks, balconyGlass, roofHvac, roofSkylights, roofPenthouses, towerFins,
  ]));
  // Swap distant podium shell, storefront glass & horizontal podium signs when metro_storeys streams in;
  // keep vertical neon blade signs, mid-tower billboards & physical floor slabs visible!
  function setDetailed(t, detailed) {
    for (const m of [podiumShell, podiumGlass]) {
      stream.setHeight(m, t.index, detailed ? -5000 : 0);
    }
    if (t.hSignIndices && t.hSignAtlas != null) {
      const sm = signH[t.hSignAtlas];
      const y = detailed ? -5000 : t.hSignY;
      for (let k = 0; k < t.hSignIndices.length; k++) {
        stream.setHeight(sm, t.hSignIndices[k], y);
      }
    }
  }
  return { meshes, setDetailed, stream: stream.stream, setEnvironment(env) {
    for (const m of [archAFacade, archAFrame, archCFacade]) m.material.envMap = env;
  } };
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
  const street = crossingGeometry(T);
  const furnG = streetFurnitureGeometries(T);
  const furniture = new T.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: .16 });
  const furnGlass = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const furnGlow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  const seats = makeInst(T, street.seat, furniture, 300);
  const signals = makeInst(T, street.pole, furniture, plan.signals.length);
  const lenses = makeInst(T, street.lens, new T.MeshBasicMaterial({ toneMapped: false }), plan.signals.length, true);

  // Real-life sidewalk street furniture (streamed cleanly via spatial hash, added to root at build time!)
  const shelterSolid = makeInst(T, furnG.shelterSolid, furniture, 64);
  const shelterGlass = makeInst(T, furnG.shelterGlass, furnGlass, 64);
  const shelterGlow = makeInst(T, furnG.shelterGlow, furnGlow, 64);
  const vendingSolid = makeInst(T, furnG.vendingSolid, furniture, 140);
  const vendingGlow = makeInst(T, furnG.vendingGlow, furnGlow, 140);
  const bollards = makeInst(T, furnG.bollard, furniture, 360);
  const hydrants = makeInst(T, furnG.hydrant, furniture, 180);
  const trashBins = makeInst(T, furnG.trashBin, furniture, 220);
  const treeGrates = makeInst(T, furnG.treeGrate, furniture, 640);

  signals.count = lenses.count = plan.signals.length;
  plan.signals.forEach(({ x, z, ry }, i) => putInst(signals, i, x, 0, z, 1, 1, 1, ry));
  let lastPhase = -1;
  function changeLights(phase) {
    if (phase === lastPhase) return;
    lastPhase = phase;
    plan.signals.forEach(({ x, z, ry, main }, i) => {
      const state = main ? [0, 1, 2, 2, 2][phase] : [2, 2, 2, 0, 1][phase];
      putInst(lenses, i, x, 5.31 + (state - 1) * .47, z, 1, 1, 1, ry);
      lenses.setColorAt(i, col.setHex([0x31ffac, 0xffbf35, 0xff3726][state]));
    });
    lenses.instanceMatrix.needsUpdate = lenses.instanceColor.needsUpdate = true;
  }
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
    pole.count = head.count = seats.count = 0;
    shelterSolid.count = shelterGlass.count = shelterGlow.count = 0;
    vendingSolid.count = vendingGlow.count = 0;
    bollards.count = hydrants.count = trashBins.count = treeGrates.count = 0;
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

    seats.count = 0;
    each(plan.seats, px, pz, 145, (a, q) => {
      if (seats.count < 300) putInst(seats, seats.count++, a[q], 0, a[q+1], 1, 1, 1, a[q+2]);
    });
    seats.instanceMatrix.needsUpdate = true;

    // Stream real-life sidewalk street furniture cleanly around player
    let nSh = 0;
    each(plan.shelters, px, pz, 220, (a, q) => {
      if (nSh >= 64) return;
      putInst(shelterSolid, nSh, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
      putInst(shelterGlass, nSh, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
      putInst(shelterGlow, nSh, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
      nSh++;
    });
    shelterSolid.count = shelterGlass.count = shelterGlow.count = nSh;
    shelterSolid.instanceMatrix.needsUpdate = shelterGlass.instanceMatrix.needsUpdate = shelterGlow.instanceMatrix.needsUpdate = true;

    let nVm = 0;
    each(plan.vending, px, pz, 185, (a, q) => {
      if (nVm >= 140) return;
      putInst(vendingSolid, nVm, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
      putInst(vendingGlow, nVm, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
      nVm++;
    });
    vendingSolid.count = vendingGlow.count = nVm;
    vendingSolid.instanceMatrix.needsUpdate = vendingGlow.instanceMatrix.needsUpdate = true;

    bollards.count = 0;
    each(plan.bollards, px, pz, 155, (a, q) => {
      if (bollards.count < 360) putInst(bollards, bollards.count++, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
    });
    bollards.instanceMatrix.needsUpdate = true;

    hydrants.count = 0;
    each(plan.hydrants, px, pz, 155, (a, q) => {
      if (hydrants.count < 180) putInst(hydrants, hydrants.count++, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
    });
    hydrants.instanceMatrix.needsUpdate = true;

    trashBins.count = 0;
    each(plan.trashBins, px, pz, 155, (a, q) => {
      if (trashBins.count < 220) putInst(trashBins, trashBins.count++, a[q], 0.015, a[q + 1], 1, 1, 1, a[q + 2]);
    });
    trashBins.instanceMatrix.needsUpdate = true;

    treeGrates.count = 0;
    each(plan.treeGrates, px, pz, 175, (a, q) => {
      if (treeGrates.count < 640) putInst(treeGrates, treeGrates.count++, a[q], 0.014, a[q + 1], 1, 1, 1, a[q + 2]);
    });
    treeGrates.instanceMatrix.needsUpdate = true;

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

  changeLights(0);
  return {
    meshes: [
      pole, head, trunk, canopy, seats, signals, lenses,
      shelterSolid, shelterGlass, shelterGlow,
      vendingSolid, vendingGlow,
      bollards, hydrants, trashBins, treeGrates,
    ],
    glowMat: furnGlow,
    glassMat: furnGlass,
    stream, changeLights, clearTrees, clearVisible, upgradeTrees, getTreeCounts,
  };
}

/* ---------- upgraded downtown crystalline Aether Spire & Hero Plaza promenade accents ---------- */

function createSpire(T, M) {
  const box = new T.BoxGeometry(1, 1, 1);
  const oct = new T.CylinderGeometry(1, 1, 1, 8);
  const taper = new T.CylinderGeometry(0.16, 1.0, 1.0, 12);
  const crystal = new T.OctahedronGeometry(1, 0);

  // Mesh 1: 4-tier marble & gilded-bronze sanctuary dais + 8 sweeping crystalline buttresses + 4 sky-decks + lotus crown
  const spireParts = [
    { geo: oct, pos: [0, 1.4, 0], scale: [13.2, 2.8, 13.2], color: 0xecf1f7 },
    { geo: oct, pos: [0, 2.95, 0], scale: [12.1, 0.35, 12.1], color: 0xe0bc6a },
    { geo: oct, pos: [0, 4.4, 0], scale: [10.4, 2.6, 10.4], color: 0xd8e2ee },
    { geo: oct, pos: [0, 7.2, 0], scale: [7.8, 3.2, 7.8], color: 0x344662 },
    { geo: oct, pos: [0, 8.95, 0], scale: [8.1, 0.38, 8.1], color: 0xe0bc6a },
    // Main fluted central spire monolith
    { geo: taper, pos: [0, 180, 0], scale: [5.8, 348, 5.8], color: 0x2b3b56 },
    // 4 gleaming octagonal observation & sky-collar decks with champagne-gold rim trims
    { geo: oct, pos: [0, 82, 0], scale: [9.8, 3.2, 9.8], color: 0xdbe6f5 },
    { geo: oct, pos: [0, 83.8, 0], scale: [10.2, 0.45, 10.2], color: 0xe2c06e },
    { geo: oct, pos: [0, 162, 0], scale: [8.0, 2.8, 8.0], color: 0xdbe6f5 },
    { geo: oct, pos: [0, 163.6, 0], scale: [8.4, 0.40, 8.4], color: 0xe2c06e },
    { geo: oct, pos: [0, 242, 0], scale: [6.0, 2.4, 6.0], color: 0xdbe6f5 },
    { geo: oct, pos: [0, 243.4, 0], scale: [6.4, 0.36, 6.4], color: 0xe2c06e },
    { geo: oct, pos: [0, 304, 0], scale: [4.6, 2.2, 4.6], color: 0xdbe6f5 },
    { geo: oct, pos: [0, 305.2, 0], scale: [5.0, 0.34, 5.0], color: 0xe2c06e },
  ];
  // 8 soaring crystalline buttress wings sweeping upward to y = 84m + alternating gold accent splines
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 7.6;
    spireParts.push({
      geo: box,
      pos: [Math.cos(a) * r, 38, Math.sin(a) * r],
      scale: [1.35, 68, 4.2],
      rot: [0, -a + Math.PI * 0.5, 0],
      color: i % 2 === 0 ? 0xedf3fb : 0x3b4e6e,
    });
    spireParts.push({
      geo: box,
      pos: [Math.cos(a) * (r + 1.8), 18, Math.sin(a) * (r + 1.8)],
      scale: [0.65, 28, 1.4],
      rot: [0, -a + Math.PI * 0.5, 0],
      color: 0xe0bc6a,
    });
  }
  // 8-blade soaring crystalline lotus crown cradling the summit Aether Crystal Apex
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI * 0.125;
    const rad = i % 2 === 0 ? 3.2 : 2.4;
    const hBlade = i % 2 === 0 ? 52 : 36;
    spireParts.push({
      geo: box,
      pos: [Math.cos(a) * rad, 336 + (i % 2 === 0 ? 8 : 0), Math.sin(a) * rad],
      scale: [0.82, hBlade, 1.9],
      rot: [0, -a + Math.PI * 0.5, 0],
      color: i % 2 === 0 ? 0xeef6ff : 0xe2c06e,
    });
  }
  // Faceted crystalline apex jewel crowning the spire at y = 368m
  spireParts.push({ geo: crystal, pos: [0, 368, 0], scale: [3.2, 8.6, 3.2], color: 0xbcf4ff });

  const coreGeo = mergeStaticParts(T, spireParts, true);
  const core = new T.Mesh(coreGeo, M.spireBody);
  core.frustumCulled = false;

  // Mesh 2: Prismatic crystalline energy core column + animated Shinkai aurora ribbons (0 exponent traps, 100% NaN-safe)
  const holoInner = new T.CylinderGeometry(1.2, 3.6, 356, 8, 1, true).translate(0, 186, 0);
  const holoOuter = new T.CylinderGeometry(24, 10.5, 210, 28, 1, true).translate(0, 124, 0);
  const holoApex = new T.OctahedronGeometry(5.2, 0).scale(1.0, 2.6, 1.0).translate(0, 368, 0);
  const holoGeo = mergeStaticParts(T, [{ geo: holoInner }, { geo: holoOuter }, { geo: holoApex }], false);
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
      '  float band1 = smoothstep(0.52, 0.96, sin(vLP.y * 0.22 - uTime * 2.2 + ang * 2.0));',
      '  float band2 = smoothstep(0.64, 0.98, sin(vLP.y * 0.11 + uTime * 1.4 - ang * 3.0));',
      '  float pulse = smoothstep(0.75, 0.99, sin(vLP.y * 0.055 - uTime * 1.8));',
      '  float scan = 0.65 + 0.35 * sin(vLP.y * 1.4 - uTime * 4.5);',
      '  vec3 vr = cameraPosition - vWP;',
      '  vec3 v = length(vr) > 1e-5 ? normalize(vr) : vec3(0.0, 0.0, 1.0);',
      '  float fr1 = clamp(1.0 - abs(dot(vWN, v)), 0.0, 1.0);',
      '  float fres = fr1 * fr1;',
      '  float coreMask = smoothstep(6.5, 3.8, length(vLP.xz));',
      '  float apexMask = smoothstep(348.0, 360.0, vLP.y);',
      '  vec3 cCyan = vec3(0.40, 0.95, 1.00);',
      '  vec3 cGold = vec3(1.00, 0.85, 0.54);',
      '  vec3 cSakura = vec3(0.86, 0.68, 1.00);',
      '  vec3 col = mix(cCyan, cGold, band2 * 0.48 + pulse * 0.25);',
      '  col = mix(col, cSakura, fres * 0.34);',
      '  float alpha = (coreMask * (0.34 + 0.28 * scan) + apexMask * (0.45 + 0.30 * fres) + (1.0 - coreMask) * (0.05 + 0.26 * band1 + 0.18 * band2 + 0.24 * fres + 0.14 * pulse)) * mix(0.58, 1.18, clamp(uNight, 0.0, 1.0));',
      '  gl_FragColor = vec4(clamp(col * (0.88 + 0.46 * uNight), vec3(0.0), vec3(1.9)), clamp(alpha, 0.0, 0.76));',
      '}',
    ].join(NL),
  });
  const holo = new T.Mesh(holoGeo, holoMat);
  holo.frustumCulled = false;

  // Mesh 3: 9 counter-rotating faceted crystalline orbit rings with satellite prism nodes
  const ringTorus = new T.TorusGeometry(1, 0.028, 5, 24).rotateX(Math.PI / 2);
  const nodeGeo = new T.OctahedronGeometry(0.082, 0);
  const ringParts = [{ geo: ringTorus }];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ringParts.push({ geo: nodeGeo, pos: [Math.cos(a), 0, Math.sin(a)] });
  }
  const ringMerged = mergeStaticParts(T, ringParts, false);
  const rings = makeInst(T, ringMerged, M.neon, 9);

  box.dispose();
  oct.dispose();
  taper.dispose();
  crystal.dispose();
  holoInner.dispose();
  holoOuter.dispose();
  holoApex.dispose();
  ringTorus.dispose();
  nodeGeo.dispose();

  function update(t) {
    holoUniforms.uTime.value = t;
    for (let i = 0; i < 9; i++) {
      const r = 12.5 + i * 2.5;
      const dir = (i & 1) === 0 ? 1 : -1;
      const y = 26 + i * 38 + Math.sin(t * 0.9 + i * 1.05) * 3.2;
      putInst(rings, i, 0, y, 0, r, r, r, t * (0.26 + i * 0.045) * dir);
    }
    rings.count = 9;
    rings.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { meshes: [core, holo, rings], holoMat, holoUniforms, update };
}

// Hero Plaza Promenade Accents: 8 illuminated marble-and-bronze benches (r=35m) + 8 Aether Light-Pylons (r=66m)
// Strictly on the 8 intercardinal angles -> 100% clear of all 4 cardinal boulevards, (0, 40) spawn, and all doorways!
function createPlazaAccents(T, M) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 6);
  const crystal = new T.OctahedronGeometry(1, 0);

  const solidParts = [];
  const glowParts = [];
  const COL_MARBLE = 0xeee8dc;
  const COL_SLATE = 0x2f3b52;
  const COL_BRONZE = 0xdcb86a;
  const COL_CYAN = 0x62f4ff;
  const COL_GOLD = 0xffe094;

  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const rotY = -a + Math.PI * 0.5;
    // Inner promenade illuminated curved-profile bench facing the central spire (r = 35m)
    const bx = Math.cos(a) * 35.0;
    const bz = Math.sin(a) * 35.0;
    solidParts.push({ geo: box, pos: [bx, 0.26, bz], scale: [4.6, 0.44, 1.35], rot: [0, rotY, 0], color: COL_MARBLE });
    solidParts.push({ geo: box, pos: [bx, 0.54, bz], scale: [4.8, 0.14, 1.45], rot: [0, rotY, 0], color: COL_BRONZE });
    glowParts.push({ geo: box, pos: [bx, 0.10, bz], scale: [4.4, 0.10, 1.42], rot: [0, rotY, 0], color: COL_GOLD });

    // Outer Hero Plaza Aether Crystal Light-Pylon (r = 66m)
    const px = Math.cos(a) * 66.0;
    const pz = Math.sin(a) * 66.0;
    solidParts.push({ geo: cyl, pos: [px, 0.45, pz], scale: [2.2, 0.9, 2.2], color: COL_MARBLE });
    solidParts.push({ geo: cyl, pos: [px, 1.02, pz], scale: [1.65, 0.28, 1.65], color: COL_BRONZE });
    solidParts.push({ geo: box, pos: [px, 4.4, pz], scale: [0.56, 6.6, 0.56], rot: [0, rotY, 0], color: COL_SLATE });
    solidParts.push({ geo: box, pos: [px, 5.2, pz], scale: [1.18, 0.22, 0.24], rot: [0, rotY, 0], color: COL_BRONZE });
    solidParts.push({ geo: box, pos: [px, 7.65, pz], scale: [1.02, 0.22, 1.02], rot: [0, rotY, 0], color: COL_BRONZE });
    // Glowing vertical pylon light ribbon + floating crystalline lantern apex
    glowParts.push({ geo: box, pos: [px, 4.4, pz], scale: [0.64, 5.6, 0.14], rot: [0, rotY, 0], color: COL_CYAN });
    glowParts.push({ geo: crystal, pos: [px, 8.65, pz], scale: [0.72, 1.35, 0.72], color: i % 2 === 0 ? COL_CYAN : COL_GOLD });
  }

  const solidMesh = new T.Mesh(mergeStaticParts(T, solidParts, true), M.plazaStone);
  const glowMesh = new T.Mesh(mergeStaticParts(T, glowParts, true), M.plazaGlow);
  solidMesh.frustumCulled = false;
  glowMesh.frustumCulled = false;

  box.dispose();
  cyl.dispose();
  crystal.dispose();
  return { meshes: [solidMesh, glowMesh] };
}

/* ---------- distant skyline ring out to 1700m + sea apron (2 draw calls, no collision) ---------- */

function createHorizon(T, C, rand) {
  const mat = new T.MeshBasicMaterial({ color: 0x6f8fb4 });
  const b = new T.BoxGeometry(1, 1, 1);
  // Stepped 3-tier Makoto Shinkai megatower silhouette for distant skyline depth
  const silGeo = mergeStaticParts(T, [
    { geo: b, pos: [0, 0.34, 0], scale: [1.0, 0.68, 1.0] },
    { geo: b, pos: [0, 0.78, 0], scale: [0.72, 0.24, 0.72] },
    { geo: b, pos: [0, 0.96, 0], scale: [0.46, 0.14, 0.46] },
    { geo: b, pos: [0, 1.08, 0], scale: [0.12, 0.16, 0.12] },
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
    const uh = rand();
    const h = 40 + uh * uh * 220;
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
  const deckGeo = mergeStaticParts(T, deck, false);
  applyPlanarStoneUVs(T, deckGeo, 6.8);
  const meshes = [
    new T.Mesh(deckGeo, M.stone),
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
    day: quality > 1 ? makeSkyEnv(T, ctx.renderer, 'day') : null,
    dusk: quality > 1 ? makeSkyEnv(T, ctx.renderer, 'dusk') : null,
    night: quality > 1 ? makeSkyEnv(T, ctx.renderer, 'night') : null,
  };
  const basic = (color) => new T.MeshBasicMaterial({ color });
  // Reserve land before creating materials so windows, roads and shadows
  // use the same occupancy map, including the caller's excluded areas.
  const keeps = [{ x: -C.x, z: -C.z, r: 205 }];
  for (const a of BOSS_ARENAS) {
    if (Math.hypot(a.x - C.x, a.z - C.z) < C.r + 60) {
      keeps.push({ x: a.x - C.x, z: a.z - C.z, r: a.id === 'ignis' ? 120 : 70 });
    }
  }
  for (const k of ctx.extraKeeps || []) keeps.push({ x: k.x - C.x, z: k.z - C.z, r: k.r, pave: true });
  const rand = makeRng(SEED);
  const city = planCity(rand, keeps);
  const blocks = createBlockMap(T, city.towers, C, PITCH);
  const weatherUniforms = {
    uWetness: { value: 0 },
    uRain: { value: 0 },
    uWind: { value: 0 },
    uTime: { value: 0 },
  };
  const weatherState = { wetness: 0, rain: 0, wind: 0 };
  const trafficState = { phase: 0 };
  const plazaTex = createPlazaStoneTextures(T, ctx.renderer);
  const M = {
    paving: streetMaterial(T, false, PITCH, ROAD_HW, MAIN_HW, blocks, weatherUniforms),
    asphalt: streetMaterial(T, true, PITCH, ROAD_HW, MAIN_HW, blocks, weatherUniforms),
    grass: toon(0x5fa85c),
    path: new T.MeshStandardMaterial({
      color: 0xd8d0c2,
      map: plazaTex.map,
      bumpMap: plazaTex.bump,
      bumpScale: 0.085,
      roughness: 0.78,
      metalness: 0.04,
      envMap: env.day || null,
      envMapIntensity: 0.36,
    }),
    stone: new T.MeshStandardMaterial({
      color: 0x9aa6ba,
      map: plazaTex.map,
      bumpMap: plazaTex.bump,
      bumpScale: 0.095,
      roughness: 0.80,
      metalness: 0.05,
      envMap: env.day || null,
      envMapIntensity: 0.38,
    }),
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
    archAccent: new T.MeshStandardMaterial({
      color: 0xffffff,
      metalness: env.day ? 0.68 : 0.34,
      roughness: env.day ? 0.24 : 0.42,
      envMap: env.day || null,
      envMapIntensity: 1.25,
    }),
    balconyGlass: new T.MeshStandardMaterial({
      color: 0xffffff,
      metalness: env.day ? 0.72 : 0.25,
      roughness: 0.10,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      envMap: env.day || null,
      envMapIntensity: 1.35,
      emissive: new T.Color(0x5ac8f0),
      emissiveIntensity: 0.10,
    }),
    roofDetail: toon(0xffffff, { vertexColors: true }),
    plazaStone: toon(0xffffff, { vertexColors: true }),
    plazaGlow: new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
    warmStone: precastMaterial(T,false),
    floorSlab: new T.MeshStandardMaterial({ color: 0xe0e5ed, roughness: .58, metalness: .12 }),
    podiumStone: precastMaterial(T,true),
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
  const LAYER = { paving: 2, asphalt: 4, stone: 8, grass: 8, lake: 10, path: 12, steel: 13, neon: 15 };
  for (const k in LAYER) {
    M[k].polygonOffset = true;
    // A slope bias on the city-wide paving can draw it over indoor floors at grazing angles.
    M[k].polygonOffsetFactor = k === 'paving' ? 0 : -1;
    M[k].polygonOffsetUnits = -LAYER[k];
  }

  const root = new T.Group();
  root.name = 'aether_metro';
  root.position.set(C.x, C.y, C.z);

  const ground = buildStatic(T, M, keeps);
  const beaconPack = createBeaconMaterial(T);
  const facade = createFacade(T, env.day, blocks, weatherUniforms);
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
  const towers = createTowers(T, city, facade.material, brandSigns, beaconPack, M, quality);
  const storefronts = buildCityStorefronts(T, root, city.towers, { toon, quality, cityY: C.y });
  if (storefronts && storefronts.group && storefronts.group.parent !== root) {
    root.add(storefronts.group);
  }
  const onSetDetailed = (t, detailed) => {
    towers.setDetailed(t, detailed);
    if (storefronts && storefronts.setDetailed) storefronts.setDetailed(t, detailed);
  };
  const storeys = createStoreys(T, root, C, city.towers, onSetDetailed, PITCH, quality, ctx.onLiftArrival, blocks);
  const propPlan = planProps(ground.roads, keeps, rand, city.towers);
  const props = createProps(T, propPlan, M);
  const spire = createSpire(T, M);
  const plazaAccents = createPlazaAccents(T, M);
  const traffic = createTraffic(T, propPlan.crossings, propPlan.parked, env.day);
  const causeway = createCauseway(T, C, ctx.groundY, M);
  const horizon = createHorizon(T, C, makeRng(SEED + 1));
  root.add(...ground.meshes, ...towers.meshes, ...props.meshes, ...spire.meshes, ...plazaAccents.meshes,
    ...traffic.meshes, ...causeway.meshes, ...horizon.meshes);
  // Add living animated city citizens AT BUILD TIME before computing stats.meshes!
  const pedestrians = createMetroPedestrians({
    THREE: T,
    metroRoot: root,
    pitch: PITCH,
    roadHW: ROAD_HW,
    mainHW: MAIN_HW,
    plazaR: PLAZA_R,
    groundY: ctx.groundY,
    quality,
  });
  traffic.setVisible(quality > 1);

  /* ---------- collision (spatial hash, exact tower height aligned) ---------- */
  const colliders = createColliderGrid();
  for (let i = 0; i < city.towers.length; i++) {
    const t = city.towers[i];
    if (t.floors >= 3) {
      colliders.add(t.x - t.pw / 2, t.z - t.pd / 2, t.x + t.pw / 2, t.z + t.pd / 2, t, PODIUM_2F_H, -1);
      colliders.add(t.x - t.w / 2, t.z - t.d / 2, t.x + t.w / 2, t.z + t.d / 2, t, t.h, PODIUM_2F_H);
    } else {
      const topH = t.floors === 1 ? PODIUM_1F_H : PODIUM_2F_H;
      colliders.add(t.x - t.pw / 2, t.z - t.pd / 2, t.x + t.pw / 2, t.z + t.pd / 2, t, topH, -1);
    }
  }
  // Central Aether Spire: tiered cylindrical colliders matching 4-tier marble base drum, buttresses & fluted shaft
  colliders.addCyl(0, 0, 13.5, 9.2, -1);
  colliders.addCyl(0, 0, 10.2, 86.0, 9.2);
  colliders.addCyl(0, 0, 6.4, 374.0, 86.0);
  // Hero Plaza Promenade: 8 curved stone benches (r=35m, rotated OBB) + 8 Aether Crystal Light-Pylons (r=66m)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const rotY = -a + Math.PI * 0.5;
    colliders.addOBB(Math.cos(a) * 35.0, Math.sin(a) * 35.0, 2.42, 0.74, rotY, 0.95, -0.5);
    const px = Math.cos(a) * 66.0, pz = Math.sin(a) * 66.0;
    colliders.addCyl(px, pz, 1.12, 1.25, -0.5);
    colliders.addCyl(px, pz, 0.62, 9.4, 1.25);
  }
  // Elevated Arched Skybridges: height-banded colliders (street underneath 100% clear, flight impact solid!)
  for (let i = 0; i < city.bridges.length; i++) {
    const b = city.bridges[i];
    colliders.add(
      b.x - b.sx / 2, b.z - b.sz / 2,
      b.x + b.sx / 2, b.z + b.sz / 2,
      null, b.y + 4.45, b.y - 1.25
    );
  }
  colliders.add(982.5, -27.5, 985.5, -24.5, null, 16);
  colliders.add(982.5, 24.5, 985.5, 27.5, null, 16);
  for (const { x, z } of propPlan.signals) colliders.add(x - .18, z - .18, x + .18, z + .18, null, 6.3);
  // Colliders for parked side-street cars (strictly clear of doorways & crosswalks)
  for (let i = 0; i < propPlan.parked.length; i++) {
    const pk = propPlan.parked[i];
    const alongX = Math.abs(Math.cos(pk.ry)) > 0.5;
    const hw = alongX ? 2.4 : 1.0;
    const hd = alongX ? 1.0 : 2.4;
    colliders.add(pk.x - hw, pk.z - hd, pk.x + hw, pk.z + hd, null, 1.9);
  }
  for (let i = -22; i <= 22; i++) {
    for (let j = -22; j <= 22; j++) {
      const l = propPlan.lamps.cell(i, j);
      const seats = propPlan.seats.cell(i, j);
      if (seats) for (let q = 0; q < seats.length; q += 3) {
        const w = Math.abs(Math.cos(seats[q + 2])) > .5 ? 1.24 : .35;
        const d = w > 1 ? .35 : 1.24;
        colliders.add(seats[q] - w, seats[q+1] - d, seats[q] + w, seats[q+1] + d, null, 1.05);
      }
      const sh = propPlan.shelters.cell(i, j);
      if (sh) for (let q = 0; q < sh.length; q += 3) {
        const alongX = Math.abs(Math.cos(sh[q + 2])) > 0.5;
        const w = alongX ? 2.35 : 0.95;
        const d = alongX ? 0.95 : 2.35;
        colliders.add(sh[q] - w, sh[q + 1] - d, sh[q] + w, sh[q + 1] + d, null, 2.9);
      }
      const vm = propPlan.vending.cell(i, j);
      if (vm) for (let q = 0; q < vm.length; q += 3) {
        colliders.add(vm[q] - 0.55, vm[q + 1] - 0.55, vm[q] + 0.55, vm[q + 1] + 0.55, null, 2.0);
      }
      const hy = propPlan.hydrants.cell(i, j);
      if (hy) for (let q = 0; q < hy.length; q += 3) {
        colliders.add(hy[q] - 0.22, hy[q + 1] - 0.22, hy[q] + 0.22, hy[q + 1] + 0.22, null, 0.9);
      }
      const tb = propPlan.trashBins.cell(i, j);
      if (tb) for (let q = 0; q < tb.length; q += 3) {
        colliders.add(tb[q] - 0.45, tb[q + 1] - 0.45, tb[q] + 0.45, tb[q + 1] + 0.45, null, 1.05);
      }
      if (l) for (let q = 0; q < l.length; q += 3) colliders.add(l[q] - 0.15, l[q + 1] - 0.15, l[q] + 0.15, l[q + 1] + 0.15, null, 7.6);
      const tr = propPlan.trees.cell(i, j);
      if (!tr) continue;
      for (let q = 0; q < tr.length; q += 4) {
        const h = 0.32 * tr[q + 2];
        colliders.add(tr[q] - h, tr[q + 1] - h, tr[q] + h, tr[q + 1] + h, null, 8.5);
      }
    }
  }

  /* ---------- night + weather + update (0 per-frame GC) ---------- */
  const col = new T.Color();
  let glow = -1;
  function setWeather(wetness = 0, rain = 0, wind = 0) {
    const w = clamp(Number.isFinite(wetness) ? wetness : 0, 0, 1);
    const r = clamp(Number.isFinite(rain) ? rain : 0, 0, 1);
    const wi = clamp(Number.isFinite(wind) ? wind : 0, -2, 2);
    weatherUniforms.uWetness.value = w;
    weatherUniforms.uRain.value = r;
    weatherUniforms.uWind.value = wi;
    weatherState.wetness = w;
    weatherState.rain = r;
    weatherState.wind = wi;
    traffic.setWetness(w);
  }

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
    M.plazaGlow.color.setScalar(0.68 + g * 0.72);
    M.bridgeGlass.emissive.setHex(0x4cb8e8).lerp(col.setHex(0xffe09e), g * 0.55);
    M.bridgeGlass.emissiveIntensity = 0.14 + g * 0.85;
    M.balconyGlass.emissive.setHex(0x5ac8f0).lerp(col.setHex(0xffd996), g * 0.65);
    M.balconyGlass.emissiveIntensity = 0.10 + g * 0.44;
    if (props.glowMat) props.glowMat.color.setScalar(0.76 + g * 1.15);
    traffic.setNight(g);
    horizon.mat.color.setHex(0x6f8fb4).lerp(col.setHex(0x16213f), g);
    horizon.seaMat.color.setHex(0x2a86b8).lerp(col.setHex(0x0b2040), g);
    const next = g < 0.25 ? env.day : g < 0.72 ? env.dusk : env.night;
    if (next) {
      facade.material.envMap = next;
      towers.setEnvironment(next);
      traffic.setEnvironment(next);
      if (props.glassMat) props.glassMat.envMap = next;
      M.archMetal.envMap = next;
      M.archAccent.envMap = next;
      M.bridgeGlass.envMap = next;
      M.balconyGlass.envMap = next;
      M.stone.envMap = next;
      M.path.envMap = next;
    }
  }

  function update(dt, t, playerPos, night = 0) {
    const x = playerPos ? playerPos.x - C.x : 0;
    const z = playerPos ? playerPos.z - C.z : 0;
    const d = Math.hypot(x, z);
    root.visible = d < C.r + 260;
    storeys.update(dt, x, z, night, playerPos);
    // The stepped and twin-core façades have interior faces. Hide only the
    // occupied shell so they never cut across a room or its real windows.
    const interior = playerPos && playerPos.y > C.y + 9 && storeys.isIndoor(playerPos)
      ? storeys.roomOrigin(playerPos) : null;
    if (interior) facade.uniforms.uInterior.value.set(interior.x - C.x, interior.z - C.z);
    else facade.uniforms.uInterior.value.set(5000, 5000);
    if (!root.visible) {
      props.clearVisible();
      pedestrians.update(0, t, playerPos, trafficState, weatherState);
      return;
    }
    const inside = d < C.r + 2;
    const range = (ctx.scene?.fog?.far || 2600) * 1.5 + 80;
    towers.stream(x, z, range);
    const showCenter = d < range + PLAZA_R;
    for (const mesh of spire.meshes) mesh.visible = showCenter;
    for (const mesh of plazaAccents.meshes) mesh.visible = showCenter;
    const showTraffic = quality > 1 && d < C.r + 80;
    traffic.setVisible(showTraffic);
    // Keep the skyline and causeway in view. From the village the tiny shop
    // props alone cost more than a million triangles, even behind the camera.
    if (storefronts?.group) {
      const shops = storefronts.group;
      shops.visible = d < C.r + (shops.visible ? 120 : 105);
    }
    horizon.meshes[0].visible = inside;
    horizon.meshes[1].visible = inside;
    props.stream(x, z, false, d < C.r + 60);
    const seconds = t % 28;
    const phase = seconds < 14 ? 0 : seconds < 16 ? 1 : seconds < 18 ? 2 :
      seconds < 24 ? 3 : seconds < 26 ? 4 : 2;
    trafficState.phase = phase;
    props.changeLights(phase);
    if (showTraffic && dt > 0) traffic.update(dt, phase);
    pedestrians.update(dt, t, playerPos, trafficState, weatherState);
    if (showCenter) spire.update(t);
    if (storefronts?.group?.visible) storefronts.update(t, night, x, z);
    weatherUniforms.uTime.value = t;
    facade.uniforms.uTime.value = t;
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
    if (pedestrians && pedestrians.dispose) pedestrians.dispose();
    traffic.dispose();
    const used = new Set([
      ...Object.values(M),
      ...ground.geoms,
      plazaTex.map,
      plazaTex.bump,
      ...Object.values(env),
      blocks.uBlocks.value,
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
    setWeather,
    dispose,
    upgradeTrees(treeLib) { return props.upgradeTrees(treeLib, root); },
    getTreeCounts() { return props.getTreeCounts(); },
    collideWalls(pos, rad = 0.45, airborne = false) {
      const indoor = storeys.isIndoor(pos);
      const indoorTower = indoor ? storeys.lotAt(pos.x, pos.z) : null;
      colliders.resolve(pos, C.x, C.z, rad, airborne && !indoor, C.y, indoorTower);
      if (!airborne || indoor) storeys.collide(pos, rad);
    },
    floorAt: storeys.floorAt,
    isIndoor: storeys.isIndoor,
    inLift: storeys.inLift,
    roomOrigin: storeys.roomOrigin,
    checkpoint: storeys.checkpoint,
    restoreFloor: storeys.restoreFloor,
    shopAt: storeys.shopAt,
    interact: storeys.interact,
    liftPanelAt: storeys.liftPanelAt,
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
      parkedCars: traffic.parkedCount,
      pedestrians: pedestrians.count,
      furniture: propPlan.nFurn,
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
