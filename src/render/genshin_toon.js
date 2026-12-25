// Genshin Impact / Makoto Shinkai painterly cel-shading toolkit for three.js r170 (+ @pixiv/three-vrm MToon)
// Windows ANGLE/D3D11 WebGL2 safe: strictly guarded power curves, sub-bloom highlights, zero per-frame allocations.

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function parseHexRGB(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Luminous periwinkle-lavender sky-bounce shadows + crisp warm peach-coral terminator + sunlit highlight
const RAMP_STOPS = [
  // 2-step cel
  [
    [0.00, '#9a98df'],
    [0.45, '#a19fe3'],
    [0.485, '#f6baa4'],
    [0.518, '#f9cbb6'],
    [0.548, '#fffdf9'],
    [1.00, '#ffffff']
  ],
  // 3-step cel
  [
    [0.00, '#8d8cd6'],
    [0.28, '#9392da'],
    [0.31, '#bab6eb'],
    [0.475, '#c1bdee'],
    [0.506, '#f7bfa8'],
    [0.535, '#fad0bc'],
    [0.562, '#fffefa'],
    [1.00, '#ffffff']
  ],
  // 4-step cel (default Genshin painterly richness)
  [
    [0.00, '#8486d2'],
    [0.22, '#8b8dd6'],
    [0.25, '#acaee5'],
    [0.405, '#b4b6e9'],
    [0.435, '#d5d2f4'],
    [0.515, '#dcd9f6'],
    [0.542, '#f8c2ac'],
    [0.570, '#fbd4c0'],
    [0.596, '#ffffff'],
    [1.00, '#ffffff']
  ]
];

function paintStopsToRGBA(data, width, stops) {
  const parsed = stops.map(([p, hex]) => [p, parseHexRGB(hex)]);
  for (let x = 0; x < width; x++) {
    const u = width > 1 ? x / (width - 1) : 0;
    let i = 0;
    while (i < parsed.length - 2 && u >= parsed[i + 1][0]) i++;
    const [p0, c0] = parsed[i];
    const [p1, c1] = parsed[i + 1];
    const span = Math.max(1e-5, p1 - p0);
    const f = clamp01((u - p0) / span);
    const o = x * 4;
    data[o] = Math.round(c0[0] + (c1[0] - c0[0]) * f);
    data[o + 1] = Math.round(c0[1] + (c1[1] - c0[1]) * f);
    data[o + 2] = Math.round(c0[2] + (c1[2] - c0[2]) * f);
    data[o + 3] = 255;
  }
}

export function createGenshinUniforms(THREE) {
  return {
    // Luminous periwinkle-lavender sky-bounce tint (never muddy gray)
    gShadeTint: { value: new THREE.Color(0xa8a4e6) },
    gSkinTint: { value: new THREE.Color(0xf4b6aa) },
    gSkyBounce: { value: new THREE.Color(0x9cb8f4) },
    gTerminatorCol: { value: new THREE.Color(0xf8bfa8) },
    gRimCol: { value: new THREE.Color(0xfff2d6) },
    gRimK: { value: 1.0 },
    gRimWidth: { value: 0.62 },
    gHeadFwd: { value: new THREE.Vector3(0, 0, 1) },
    gHeadRight: { value: new THREE.Vector3(1, 0, 0) },
    gSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.35).normalize() },
    gOutK: { value: 1.0 },
    gNight: { value: 0.0 },
    gGolden: { value: 0.0 }
  };
}

// Crisp ramp with luminous periwinkle-lavender shadow bounce and warm peach-coral terminator band
export function createGenshinRamp(THREE, steps = 2) {
  const W = 256;
  const pickStops = (s) => RAMP_STOPS[Math.max(0, Math.min(2, Math.round(Number.isFinite(s) ? s : 2)))];

  // Browser canvas path
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = 1;
    const g = c.getContext ? c.getContext('2d') : null;
    if (g && typeof g.createLinearGradient === 'function') {
      const paint = (s) => {
        const grd = g.createLinearGradient(0, 0, W, 0);
        pickStops(s).forEach(([p, col]) => grd.addColorStop(p, col));
        g.fillStyle = grd;
        g.fillRect(0, 0, W, 1);
      };
      paint(steps);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.userData.repaint = (s) => {
        paint(s);
        t.needsUpdate = true;
      };
      return t;
    }
  }

  // Headless Node / non-DOM DataTexture fallback (identical color ramp & repaint API)
  const data = new Uint8Array(W * 4);
  paintStopsToRGBA(data, W, pickStops(steps));
  const t = new THREE.DataTexture(data, W, 1, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  t.userData.repaint = (s) => {
    paintStopsToRGBA(data, W, pickStops(s));
    t.needsUpdate = true;
  };
  return t;
}

// Patches MeshToonMaterial: half-lambert ramp lookup, periwinkle-lavender sky-bounce shadows,
// crisp warm peach-coral terminator edge, clean sun-side rim glow, and optional hair angel-ring.
// opts: { kind: 'world'|'skin'|'hair'|'cloth'|'plain', ramp, shift, soft, hairBand }
export function patchGenshinToon(mat, U, opts = {}) {
  const kind = opts.kind || 'world';
  const isPlain = kind === 'plain';
  const isSkin = kind === 'skin';
  const local = {
    lShift: { value: opts.shift ?? (isSkin ? 0.42 : 0.50) },
    lSoft: { value: opts.soft ?? (kind === 'hair' ? 0.03 : 0.04) },
    lHairBand: { value: opts.hairBand ?? 0.55 },
    lTermAmt: { value: isSkin ? 0.24 : isPlain ? 0.10 : 0.17 },
    lBounceAmt: { value: isSkin ? 0.065 : isPlain ? 0.055 : 0.095 },
    lRimAmt: { value: isPlain ? 0.34 : isSkin ? 0.44 : 0.58 }
  };
  const fallbackSky = U.gSkyBounce || (U.gShadeTint && U.gShadeTint.value && U.gShadeTint.value.clone ? { value: U.gShadeTint.value.clone().setHex(0x9cb8f4) } : { value: { r: 0.61, g: 0.72, b: 0.96, isColor: true } });
  const fallbackTerm = U.gTerminatorCol || (U.gShadeTint && U.gShadeTint.value && U.gShadeTint.value.clone ? { value: U.gShadeTint.value.clone().setHex(0xf8bfa8) } : { value: { r: 0.97, g: 0.75, b: 0.66, isColor: true } });
  const fallbackGolden = U.gGolden || { value: 0.0 };

  if (opts.ramp) mat.gradientMap = opts.ramp;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    if (prev) prev(s, r);
    Object.assign(s.uniforms, {
      gShadeTint: isSkin ? U.gSkinTint : U.gShadeTint,
      gSkyBounce: fallbackSky,
      gTerminatorCol: fallbackTerm,
      gRimCol: U.gRimCol,
      gRimK: U.gRimK,
      gRimWidth: U.gRimWidth,
      gNight: U.gNight,
      gGolden: fallbackGolden,
      lShift: local.lShift,
      lSoft: local.lSoft,
      lHairBand: local.lHairBand,
      lTermAmt: local.lTermAmt,
      lBounceAmt: local.lBounceAmt,
      lRimAmt: local.lRimAmt
    });
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 gRimCol,gSkyBounce,gTerminatorCol;
uniform float gRimK,gRimWidth,gNight,gGolden,lHairBand,lTermAmt,lBounceAmt,lRimAmt;`
      )
      .replace(
        '#include <gradientmap_pars_fragment>',
        `
#ifdef USE_GRADIENTMAP
  uniform sampler2D gradientMap;
#endif
uniform vec3 gShadeTint;uniform float lShift,lSoft;
vec3 getGradientIrradiance(vec3 normal, vec3 lightDirection){
  float hl=dot(normal,lightDirection)*0.5+0.5;
  float u=clamp(hl+(0.5-lShift),0.0,1.0);
  float td=(u-0.535)*14.5;
  float termBand=exp(-td*td);
  vec3 normTint=gShadeTint/max(max(gShadeTint.r,max(gShadeTint.g,gShadeTint.b)),0.001);
  vec3 luminousShade=mix(normTint,gSkyBounce,0.22);
  #ifdef USE_GRADIENTMAP
    vec3 ramp=texture2D(gradientMap,vec2(u,0.0)).rgb;
    float sh=1.0-smoothstep(0.42,0.60,u);
    vec3 col=ramp*mix(vec3(1.0),luminousShade,0.34*sh);
    vec3 warmEdge=mix(vec3(1.0),gTerminatorCol*1.12,termBand*lTermAmt*(1.0-gNight*0.65)*(1.0+gGolden*0.35));
    return col*warmEdge;
  #else
    float lit=smoothstep(lShift-lSoft,lShift+lSoft,hl);
    vec3 baseRamp=mix(gShadeTint,vec3(1.0),lit);
    float edgeT=exp(-((hl-lShift)*18.0)*((hl-lShift)*18.0));
    return mix(baseRamp,gTerminatorCol,edgeT*lTermAmt*(1.0-gNight*0.65));
  #endif
}`
      )
      .replace(
        '#include <opaque_fragment>',
        `
{
  float nLen=max(length(normal),1e-4);
  vec3 gN=normal/nLen;
  float vLen=max(length(vViewPosition),1e-4);
  vec3 gV=vViewPosition/vLen;
  float gNV=saturate(dot(gN,gV));
  vec3 gL=vec3(0.0,1.0,0.0);
  #if NUM_DIR_LIGHTS > 0
    gL=directionalLights[0].direction;
  #endif
  float gNdL=dot(gN,gL);
  // Luminous periwinkle-lavender sky-bounce in shaded areas (eliminates muddy gray shadows)
  float gSh=1.0-smoothstep(-0.18,0.28,gNdL);
  float gUp=saturate(gN.y*0.5+0.5);
  float gBounceLift=(0.38+0.62*gUp)*lBounceAmt*mix(1.0,0.72,gNight);
  outgoingLight+=diffuseColor.rgb*gSkyBounce*gSh*gBounceLift;
  // Clean sun-side rim glow (crisp cel core + gentle sunlit sheen, strictly sub-bloom)
  float gFres=1.0-gNV;
  float gRimCore=smoothstep(gRimWidth,gRimWidth+0.055,gFres);
  float gRimHalo=pow(max(gFres,1e-4),3.2)*0.22;
  float gSide=smoothstep(-0.08,0.34,gNdL);
  vec3 rimTint=mix(gRimCol,vec3(1.0,0.84,0.62),gGolden*0.38*(1.0-gNight));
  vec3 rimAdd=rimTint*mix(diffuseColor.rgb,vec3(1.0),0.22)*(gRimCore+gRimHalo)*gSide*gRimK*lRimAmt*mix(1.0,0.44,gNight);
  outgoingLight+=min(rimAdd,vec3(0.42));
  ${
    kind === 'hair'
      ? `vec3 gHv=gL+gV;
  vec3 gH=gHv/max(length(gHv),1e-4);
  float gB=gN.y*0.5+0.5+dot(gH,gN)*0.18;
  float gRing=smoothstep(lHairBand-0.032,lHairBand,gB)*(1.0-smoothstep(lHairBand+0.055,lHairBand+0.095,gB));
  float gRingHi=smoothstep(lHairBand+0.005,lHairBand+0.022,gB)*(1.0-smoothstep(lHairBand+0.036,lHairBand+0.058,gB));
  vec3 hairSpec=mix(diffuseColor.rgb*1.45+0.10,rimTint,0.32)*(gRing*0.36+gRingHi*0.22)*gSide*mix(1.0,0.55,gNight);
  outgoingLight+=min(hairSpec,vec3(0.45));`
      : ''
  }
}
#include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'genshin_v2_' + kind + (opts.ramp ? '_r' : '');
  mat.userData.genshin = local;
  return mat;
}

// Face shading driven by light angle vs. head axes + procedural SDF from face UVs.
// Avoids noisy normal-based shadows on faces (the core of the Genshin face look).
// opts: { centerU: UV x of the face centre line (default 0.5), mirror: flip side sign }
export function patchGenshinFace(mat, U, opts = {}) {
  // Optional per-character head axes (villagers, VRM). Falls back to the shared hero uniforms.
  const local = {
    fCenterU: { value: opts.centerU ?? 0.5 },
    fMirror: { value: opts.mirror ? 1 : 0 },
    fHeadFwd: opts.headFwd || U.gHeadFwd,
    fHeadRight: opts.headRight || U.gHeadRight
  };
  const fallbackTerm = U.gTerminatorCol || (U.gSkinTint && U.gSkinTint.value && U.gSkinTint.value.clone ? { value: U.gSkinTint.value.clone().setHex(0xf8bfa8) } : { value: { r: 0.97, g: 0.75, b: 0.66, isColor: true } });
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    if (prev) prev(s, r);
    Object.assign(s.uniforms, {
      gHeadFwd: local.fHeadFwd,
      gHeadRight: local.fHeadRight,
      gSunDir: U.gSunDir,
      gSkinTint: U.gSkinTint,
      gTerminatorCol: fallbackTerm,
      gRimCol: U.gRimCol,
      gRimK: U.gRimK,
      gNight: U.gNight,
      fCenterU: local.fCenterU,
      fMirror: local.fMirror
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFaceUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFaceUv=uv;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vFaceUv;
uniform vec3 gHeadFwd,gHeadRight,gSunDir,gSkinTint,gTerminatorCol,gRimCol;
uniform float gRimK,gNight,fCenterU,fMirror;
float faceSDF(vec2 uv){
  float x=abs(uv.x-fCenterU)*2.0;
  float cheek=smoothstep(0.25,0.75,uv.y)*0.12;
  return clamp(x*(1.0+cheek)-0.02,0.0,1.0);
}`
      )
      .replace(
        '#include <opaque_fragment>',
        `
{
  vec3 L0=vec3(gSunDir.x,0.0,gSunDir.z);
  vec3 L=length(L0)>1e-4?normalize(L0):vec3(0.0,0.0,1.0);
  vec3 F0=vec3(gHeadFwd.x,0.0,gHeadFwd.z);
  vec3 F=length(F0)>1e-4?normalize(F0):vec3(0.0,0.0,1.0);
  vec3 R0=vec3(gHeadRight.x,0.0,gHeadRight.z);
  vec3 R=length(R0)>1e-4?normalize(R0):vec3(1.0,0.0,0.0);
  float fd=dot(F,L);
  float rd=dot(R,L);
  float side=(vFaceUv.x-fCenterU)*(fMirror>0.5?-1.0:1.0);
  float lightSide=step(0.0,side*sign(rd+1e-4));
  float thr=acos(clamp(fd,-1.0,1.0))/3.14159;
  float sdf=faceSDF(vFaceUv);
  float lit=mix(1.0,smoothstep(thr-0.022,thr+0.022,1.0-sdf),1.0-lightSide);
  lit*=smoothstep(-0.92,-0.6,fd)*0.75+0.25;
  vec3 base=diffuseColor.rgb;
  // Soft peach-coral subsurface blush along the cheek shadow edge
  float ftd=(lit-0.5)*7.0;
  float faceTerm=exp(-ftd*ftd)*(1.0-gNight*0.65);
  vec3 col=mix(base*gSkinTint,base,lit);
  col=mix(col,col*gTerminatorCol*1.08,faceTerm*0.18);
  float lum=dot(outgoingLight,vec3(0.299,0.587,0.114))/max(0.001,dot(base,vec3(0.299,0.587,0.114)));
  outgoingLight=col*clamp(lum*0.55+0.43,0.56,1.04);
  float fnLen=max(length(normal),1e-4);
  float fvLen=max(length(vViewPosition),1e-4);
  float rv=pow(max(1.0-saturate(dot(normal/fnLen,vViewPosition/fvLen)),1e-4),4.0);
  outgoingLight+=min(gRimCol*rv*gRimK*0.11*(1.0-gNight*0.65),vec3(0.22));
}
#include <opaque_fragment>`
      );
  };
  const prevKeyFn = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  const prevKey = prevKeyFn ? String(prevKeyFn()) : '';
  mat.customProgramCacheKey = () => 'genshin_face_v2_' + prevKey;
  mat.userData.genshinFace = local;
  return mat;
}

// MToon (three-vrm v3) calibration toward the Genshin look. cat: face|skin|hair|eye|cloth
// k: { cel, rim, outline } multipliers from game settings
export function calibrateMToonGenshin(m, cat, U, k = {}) {
  if (!m || !m.isMToonMaterial) return;
  const cel = k.cel ?? 1, rim = (k.rim ?? 1) * cel, outK = k.outline ?? 1;
  if (m.isOutline) {
    const w = { face: 0.0012, skin: 0.0014, hair: 0.0020, eye: 0, cloth: 0.0024 }[cat] ?? 0.0022;
    m.outlineWidthMode = 'screenCoordinates';
    m.outlineWidthFactor = w * 2.2 * outK;
    if (m.outlineColorFactor) {
      m.outlineColorFactor.setHex(cat === 'face' || cat === 'skin' ? 0x6b3a3a : cat === 'hair' ? 0x2a2040 : 0x231c30);
    }
    m.outlineLightingMixFactor = 0.55;
    m.needsUpdate = true;
    return;
  }
  const set = (toony, shift, shadeHex, gi) => {
    m.shadingToonyFactor = Math.min(0.97, toony * cel);
    m.shadingShiftFactor = shift;
    if (m.shadeColorFactor && shadeHex != null) m.shadeColorFactor.setHex(shadeHex);
    m.giEqualizationFactor = gi;
  };
  const rimSet = (amt, pow, lift, mix) => {
    if (m.parametricRimColorFactor) m.parametricRimColorFactor.copy(U.gRimCol.value).multiplyScalar(amt * rim);
    m.parametricRimFresnelPowerFactor = pow;
    m.parametricRimLiftFactor = lift;
    m.rimLightingMixFactor = mix;
  };
  const tintShade = (mul, amt) => {
    if (m.shadeColorFactor && m.color) m.shadeColorFactor.copy(m.color).multiplyScalar(mul).lerp(U.gShadeTint.value, amt);
  };
  switch (cat) {
    case 'face': set(0.95, -0.38, 0xf5c3b6, 0.86); rimSet(0.11, 4.8, 0.0, 0.9); break;
    case 'skin': set(0.94, -0.18, 0xf1b4a6, 0.82); rimSet(0.24, 4.4, 0.02, 0.82); break;
    case 'hair': set(0.93, -0.05, null, 0.72); rimSet(0.46, 3.4, 0.08, 0.72); tintShade(0.70, 0.28); break;
    case 'eye': set(0.35, -0.60, null, 0.95); rimSet(0.0, 5.0, 0.0, 1.0); break;
    default: set(0.92, -0.08, null, 0.74); rimSet(0.32, 3.8, 0.04, 0.76); tintShade(0.74, 0.34);
  }
  m.needsUpdate = true;
}

// Per-character head axes for patchGenshinFace({headFwd, headRight}); call updateHeadAxes each frame
export function createHeadAxes(THREE) {
  return { headFwd: { value: new THREE.Vector3(0, 0, 1) }, headRight: { value: new THREE.Vector3(1, 0, 0) }, _m: new THREE.Matrix4() };
}
export function updateHeadAxes(axes, head) {
  if (!axes || !head) return;
  head.updateWorldMatrix(true, false);
  axes._m.extractRotation(head.matrixWorld);
  axes.headFwd.value.set(0, 0, 1).applyMatrix4(axes._m).normalize();
  axes.headRight.value.set(1, 0, 0).applyMatrix4(axes._m).normalize();
}

// Inverted-hull outline whose width stays roughly constant on screen (clamped by distance)
export function genshinOutline(THREE, U, th, col = 0x231c30) {
  const m = new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.gOutK = U.gOutK;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float gOutK;')
      .replace('#include <project_vertex>', `
vec3 nO=length(normal)>1e-5?normalize(normal):vec3(0.0,1.0,0.0);
vec4 mvC=modelViewMatrix*vec4(transformed,1.0);
float dS=clamp(-mvC.z*0.09,0.6,3.0);
transformed+=nO*${th.toFixed(4)}*gOutK*dS;
#include <project_vertex>`);
  };
  m.customProgramCacheKey = () => 'g_outline' + th + '_' + col;
  return m;
}

// Call once per frame: sun direction, head Object3D/bone (face SDF), night factor 0..1
const _tmp = {};
export function updateGenshinFrame(THREE, U, { sunDir, head, night } = {}) {
  if (!_tmp.m) {
    _tmp.m = new THREE.Matrix4();
    _tmp.c1 = new THREE.Color();
    _tmp.c2 = new THREE.Color();
  }
  if (sunDir) {
    U.gSunDir.value.copy(sunDir);
    if (U.gSunDir.value.lengthSq() > 1e-8) {
      U.gSunDir.value.normalize();
    } else {
      U.gSunDir.value.set(0.5, 0.6, 0.35).normalize();
    }
  }
  if (head) {
    head.updateWorldMatrix(true, false);
    _tmp.m.extractRotation(head.matrixWorld);
    U.gHeadFwd.value.set(0, 0, 1).applyMatrix4(_tmp.m).normalize();
    U.gHeadRight.value.set(1, 0, 0).applyMatrix4(_tmp.m).normalize();
  }
  const nVal = night != null && Number.isFinite(night) ? clamp01(night) : U.gNight.value;
  // Golden hour rises smoothly when the sun approaches the horizon in daylight/twilight
  const sunY = U.gSunDir.value.y;
  const lowSun = clamp01(1.0 - Math.abs(sunY - 0.14) / 0.34);
  const golden = lowSun * lowSun * (3.0 - 2.0 * lowSun) * (1.0 - clamp01((nVal - 0.15) / 0.55));
  if (U.gGolden) U.gGolden.value = golden;

  if (night != null) {
    U.gNight.value = nVal;
    // Day: luminous periwinkle-lavender -> Golden: rose-violet -> Night: starlit cobalt-indigo
    U.gShadeTint.value
      .setHex(0xa8a4e6)
      .lerp(_tmp.c1.setHex(0xc49cd8), golden * 0.55)
      .lerp(_tmp.c2.setHex(0x5d72be), nVal);
    if (U.gSkyBounce) {
      U.gSkyBounce.value
        .setHex(0x9cb8f4)
        .lerp(_tmp.c1.setHex(0xdda8c6), golden * 0.50)
        .lerp(_tmp.c2.setHex(0x4662ac), nVal);
    }
    if (U.gTerminatorCol) {
      U.gTerminatorCol.value
        .setHex(0xf8bfa8)
        .lerp(_tmp.c1.setHex(0xffa47c), golden * 0.65)
        .lerp(_tmp.c2.setHex(0x7c96dc), nVal);
    }
  }
}

// Genshin / Makoto Shinkai Post-Grade Shader:
// - Subtle Genshin Filmic Highlight Roll-off (zero whiteout bloom, preserves crisp UI/text)
// - Golden-hour sun warmth & gentle sky-teal highlight lift
// - Balanced starlit cobalt-indigo night polish with clean black protection
// - 100% Windows ANGLE/D3D11 safe (all power curves max-guarded)
export const GENSHIN_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    sat: { value: 1.10 },
    con: { value: 1.03 },
    vig: { value: 0.14 },
    shadowTeal: { value: [0.022, 0.042, 0.072] },
    highWarm: { value: [0.036, 0.020, -0.008] },
    skyTeal: { value: [0.007, 0.024, 0.034] },
    nightIndigo: { value: [0.012, 0.024, 0.064] },
    rolloff: { value: 0.24 },
    golden: { value: 0.0 },
    night: { value: 0 }
  },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: `uniform sampler2D tDiffuse;
uniform float sat,con,vig,night,golden,rolloff;
uniform vec3 shadowTeal,highWarm,skyTeal,nightIndigo;
varying vec2 vUv;

void main(){
  vec4 c=texture2D(tDiffuse,vUv);
  vec3 col=max(c.rgb,vec3(0.0));
  float dayF=clamp(1.0-night,0.0,1.0);
  float nightF=clamp(night,0.0,1.0);
  float goldF=clamp(golden,0.0,1.0)*dayF;

  // 1. Subtle Genshin Filmic Highlight Roll-off (hue-preserving shoulder, zero whiteout bloom)
  float lum0=dot(col,vec3(0.299,0.587,0.114));
  float hiExcess=max(lum0-0.72,0.0);
  float hiCompressed=0.72+hiExcess/(1.0+hiExcess*(1.25+rolloff*1.45));
  float rollScale=lum0>1e-4?mix(1.0,hiCompressed/lum0,clamp(rolloff,0.0,1.0)):1.0;
  col*=rollScale;

  // 2. Luminance masks with pure-black floor protection (keeps outlines & UI text sharp)
  float l=dot(col,vec3(0.299,0.587,0.114));
  float blackProtect=smoothstep(0.018,0.14,l);
  float shMask=(1.0-smoothstep(0.06,0.46,l))*blackProtect;
  float midMask=clamp(1.0-abs(l-0.48)*2.05,0.0,1.0);
  float hiMask=smoothstep(0.52,0.96,l);
  float upperSky=smoothstep(0.28,0.92,vUv.y);

  // 3. Periwinkle-teal daytime shadow lift + starlit cobalt-indigo night polish
  col+=shadowTeal*shMask*0.55*dayF;
  col+=nightIndigo*(shMask*0.62+midMask*0.24)*nightF;
  col+=vec3(-0.008,0.006,0.024)*hiMask*nightF;

  // 4. Golden-hour sun warmth + gentle Makoto Shinkai sky-teal highlight lift
  col+=highWarm*hiMask*dayF*(0.68+goldF*0.85);
  col+=vec3(0.030,0.015,-0.012)*midMask*goldF;
  col+=skyTeal*hiMask*(0.42+0.58*upperSky)*(1.0-goldF*0.55)*(1.0-nightF*0.68);

  // 5. Anime mid-tone vibrance, crisp contrast, and guarded soft filmic vignette
  float lPost=dot(col,vec3(0.299,0.587,0.114));
  col=mix(vec3(lPost),col,sat+midMask*0.075*dayF);
  col=(col-0.5)*con+0.5;
  float vDist=smoothstep(0.46,1.02,distance(vUv,vec2(0.5)));
  float vMask=pow(max(vDist,1e-4),1.35)*vig;
  col*=1.0-vMask;

  gl_FragColor=vec4(clamp(col,0.0,1.0),c.a);
}`
};
