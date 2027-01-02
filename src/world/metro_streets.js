import { mergeStaticParts } from './world_map.js';
import { reflectionGLSL } from './metro_glazing.js';

// Local coordinates preserve the alignment of both strips at each intersection.
// Derivative filtering keeps fine joints and paint from shimmering at a distance.
const common = `
uniform float uWetness;
uniform float uRain;
uniform float uTime;
varying vec2 streetXZ;
varying vec3 vStreetWorld;

float streetHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float streetNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(streetHash(i), streetHash(i + vec2(1.0, 0.0)), u.x),
    mix(streetHash(i + vec2(0.0, 1.0)), streetHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float streetFbm(vec2 p) {
  return streetNoise(p) * 0.56 + streetNoise(p * 2.07 + vec2(4.1, 1.7)) * 0.29 + streetNoise(p * 4.31 + vec2(-2.3, 5.9)) * 0.15;
}
float stripe(float d, float halfWidth, float aa) {
  return (1.0 - smoothstep(halfWidth - aa, halfWidth + aa, abs(d))) * min(1., halfWidth / aa);
}
// Concentric animated raindrop ripples across wet puddles (pure trig/smoothstep).
vec2 rainRippleGrad(vec2 p, float t, float rainAmt) {
  if (rainAmt < 0.02) return vec2(0.0);
  vec2 grad = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 1.55 : 2.35;
    vec2 sp = p * scale + vec2(float(layer) * 13.7, float(layer) * 7.3);
    vec2 cell = floor(sp);
    vec2 f = fract(sp);
    float seed = streetHash(cell + float(layer) * 19.1);
    float phase = fract(t * (0.95 + 0.45 * seed) + seed * 6.13);
    vec2 center = vec2(0.24 + 0.52 * streetHash(cell + 3.1), 0.24 + 0.52 * streetHash(cell + 8.7));
    vec2 d = f - center;
    float dist = length(d);
    float radius = phase * 0.46;
    float env = (1.0 - phase) * smoothstep(0.0, 0.08, phase) * smoothstep(0.10, 0.0, abs(dist - radius));
    float ring = sin((dist - radius) * 58.0) * env;
    grad += (d / max(dist, 0.008)) * ring;
  }
  return grad * rainAmt * 0.095;
}
`;

const pavement = `
vec2 tile = streetXZ / vec2(1.28, .64);
tile.x += .5 * mod(floor(tile.y), 2.);
vec2 seam = abs(fract(tile + .5) - .5) * vec2(1.28, .64);
float joint = stripe(min(seam.x, seam.y), .011, aa);
float grain = streetHash(floor(streetXZ * 54.)) - .5;
float macroStone = streetNoise(streetXZ * 0.16) - 0.5;
vec3 stone = vec3(.385,.406,.435) * (.86 + .22 * streetHash(floor(tile)) + (grain * .16 + macroStone * .09) * detail);
stone *= 1. - .47 * joint;
float curb = min(edge.x, edge.y);
float along = edge.x < edge.y ? streetXZ.y : streetXZ.x;
float block = stripe(mod(along, 1.2) - .60, .012, aa);
stone = mix(stone, vec3(.52,.53,.53) * (1. - block * .55), 1. - smoothstep(.23-aa,.23+aa,curb));
stone *= 1. - stripe(curb-.25,.022,aa) * .65;
// Detectable warning tiles at both ends of each crossing.
float tactile = stripe(curb-.66,.31,aa) * stripe(max(edge.x,edge.y)-2.5,1.64,aa);
vec2 studs = mod(streetXZ,.075)-.0375;
float bump = stripe(length(studs),.019,aa);
diffuseColor.rgb = mix(stone, vec3(.92,.52,.092) * (.81 + .36*bump), tactile);
// Subtle curb wetness & broken organic puddles on stone sidewalks (respects paver joints!)
float swMacro = streetFbm(streetXZ * 0.14 + vec2(2.3, -4.1)) * 0.72 + streetNoise(streetXZ * 0.38) * 0.28;
float swPuddle = smoothstep(0.62 - uWetness * 0.18, 0.76 - uWetness * 0.15, swMacro) * smoothstep(0.08, 0.45, uWetness) * (1.0 - joint * 0.65);
stPuddle = clamp(swPuddle * 0.62 + smoothstep(0.30, 0.0, curb) * uWetness * 0.28, 0.0, 0.85);
stTire = 0.0;
stCrack = 0.0;
diffuseColor.rgb *= 1.0 - (0.30 * uWetness + 0.16 * stPuddle);
`;

const roadway = `
bool runsZ = edge.x < edge.y;
vec2 road = runsZ ? local : local.yx;
float hw = runsZ ? halfRoad.x : halfRoad.y;
float crossDist = max(edge.x, edge.y);
float offset = abs(road.x);
float lane = hw > 10. ? hw/6. : hw/2.;
float laneX = mod(offset,lane) - lane*.5;
float approach = step(0., road.y * road.x);
if (!runsZ) approach = 1. - approach;
float grit = streetHash(floor(streetXZ*46.)) - .5;
float fineSparkle = streetHash(floor(streetXZ*92.)) - .5;
float aggregate = streetHash(floor(streetXZ*3.)) - .5;
float roadFbm = streetFbm(streetXZ * 0.09);
float tire = stripe(abs(laneX)-.79,.26,aa) * smoothstep(0.,4.,crossDist);
// Subtle organic dark tar-seal cracks across aging asphalt
vec2 crackWarp = streetXZ * 0.28 + vec2(roadFbm * 1.8, streetNoise(streetXZ * 0.21 + 5.7) * 1.8);
float crackLine = 1.0 - smoothstep(0.012, 0.036, abs(streetNoise(crackWarp) - 0.5));
float crackPatch = smoothstep(0.50, 0.70, streetNoise(streetXZ * 0.055 + vec2(9.1, -3.4)));
float tarCrack = crackLine * crackPatch * detail * smoothstep(1.2, 4.5, crossDist);
vec3 asphalt = vec3(.087,.102,.126) * (0.94 + 0.14 * roadFbm + (.34*grit + .11*fineSparkle + .09*aggregate)*detail - .16*tire);
asphalt = mix(asphalt, vec3(0.032, 0.036, 0.044), tarCrack * 0.72);
float shoulder = hw-offset;
asphalt *= .67 + .33*smoothstep(.0,.65,shoulder);
float straight = smoothstep(4.7-aa,4.7+aa,crossDist);
float center = stripe(offset-.13,.067,aa)*straight;
float dash = stripe(mod(road.y,6.)-3.,1.35,aa);
float divide = stripe(abs(laneX)-lane*.5,.074,aa)*step(.7,offset)*step(.7,shoulder);
float white = max(stripe(shoulder-.44,.084,aa),divide*max(dash,1.-step(11.,crossDist)))*straight;
// Leave the intersection box unpainted. Add stop bars only on the approach side.
float zebra = stripe(crossDist-2.5,1.57,aa) * stripe(mod(road.x+.46,.92)-.46,.27,aa);
// Subtle realistic tire-wear scuffing across crosswalk stripes
float zebraScuff = 1.0 - 0.24 * stripe(abs(laneX) - 0.79, 0.36, aa) * (0.55 + 0.45 * streetNoise(streetXZ * 1.9));
white = max(white, zebra * step(.5,shoulder) * zebraScuff);
white = max(white, stripe(crossDist-5.4,.18,aa)*approach*step(.24,offset)*step(.4,shoulder));
float arrowY = crossDist-10.;
float stem = stripe(laneX,.099,aa)*stripe(arrowY-.5,1.18,aa);
float head = stripe(abs(laneX)-(arrowY+1.6)*.48,.119,aa)*stripe(arrowY+1.,.64,aa);
white = max(white, max(stem,head)*approach);
float paintWeather = (0.86 + 0.14 * streetNoise(streetXZ * 1.4)) * (.89 + detail*(.12*grit + .092*aggregate));
asphalt = mix(asphalt,vec3(.94,.58,.105)*paintWeather,center);
asphalt = mix(asphalt,vec3(.84,.85,.81)*paintWeather,white);
// Slotted catch basins and ribbed cast-iron utility covers.
float drain = stripe(shoulder-.19,.164,aa)*stripe(mod(road.y,16.)-12.,.46,aa)*straight;
float slots = stripe(mod(road.y,.082)-.041,.024,aa);
asphalt = mix(asphalt,vec3(.13,.14,.155)*(1.-.87*slots),drain);
vec2 lid = vec2(road.x-1.32,road.y-26.);
float radius = length(lid);
float rib = stripe(mod(lid.x+lid.y,.095)-.0475,.015,aa);
vec3 iron = vec3(.057,.063,.07)*(1.+rib*.6 + stripe(radius-.35,.014,aa));
diffuseColor.rgb = mix(asphalt,iron,stripe(radius,.38,aa)*straight);
// Organic patchy asphalt rain puddles (distinct glossy puddles contrasting with dark damp tarmac)
float puddleBase = streetFbm(streetXZ * 0.105 + vec2(-3.7, 2.9)) * 0.74 + streetNoise(streetXZ * 0.29 + vec2(5.1, -1.8)) * 0.26;
float gutterPool = smoothstep(2.2, 0.12, shoulder) * 0.22;
float tirePool = tire * 0.14;
float wetThresh = mix(0.84, 0.56, clamp(uWetness, 0.0, 1.0));
float rainPuddle = smoothstep(wetThresh, wetThresh + 0.13, puddleBase + gutterPool + tirePool) * smoothstep(0.05, 0.32, uWetness);
// Subtle damp gutter moisture near catch basins even on clear nights
float nightGutter = smoothstep(1.6, 0.1, shoulder) * smoothstep(0.58, 0.80, puddleBase) * uNight * 0.20;
stPuddle = clamp(max(rainPuddle, nightGutter), 0.0, 1.0);
stTire = tire;
stCrack = tarCrack;
// Wet asphalt visibly darkens into deep rich charcoal tarmac (keeping zebra paint crisp!)
diffuseColor.rgb *= 1.0 - (0.38 * uWetness + 0.26 * stPuddle) * (1.0 - white * 0.42);
`;

// Estimate the crisp architectural shadow of the podium and upper tower using
// the scene's sun direction. Keeps avenues sharp while leaving the open Hero Plaza clean.
const shadeGLSL = `
float blockShade(vec2 p, vec2 sun) {
  vec2 cell = floor(p / uBlockPitch);
  vec2 forward = step(vec2(0.), sun);
  vec2 dir = forward * 2. - 1.;
  vec2 inv = dir / max(abs(sun), vec2(.001));
  vec2 edge = ((cell + forward) * uBlockPitch - p) * inv;
  float shadow = 0.;
  float contact = 0.;
  for (int i=0; i<3; i++) {
    vec4 lot = lotData(cell,0);
    if (lot.z > 0.) {
      vec2 delta = lot.xy - p;
      if (i == 0) contact = 1. - smoothstep(.0,1.65,length(max(abs(delta)-lot.zw,vec2(0.))));
      float h = lotData(cell,1).w;
      for (int j=0; j<2; j++) {
        vec2 halfSize = j == 0 ? lot.zw : lot.zw * .78;
        float height = j == 0 ? min(h,11.) : h;
        vec2 a = (delta - dir * halfSize) * inv;
        vec2 b = (delta + dir * halfSize) * inv;
        float start = max(max(a.x,a.y),0.);
        float gap = min(min(b.x,b.y),height) - start;
        // Tight sun angular penumbra capped at 1.35m so tall tower shadows stay razor-crisp!
        float penumbra = clamp(.10 + start * .014, .10, 1.35);
        shadow = max(shadow, smoothstep(-penumbra,penumbra,gap));
      }
    }
    vec2 advance = edge.x < edge.y ? vec2(1.,0.) : vec2(0.,1.);
    cell += advance * dir;
    edge += advance * abs(inv) * uBlockPitch;
  }
  // Keep open central Hero Plaza & boulevard entrances free of muddy grey analytical rings
  float plazaClear = smoothstep(82.0, 102.0, length(p));
  shadow *= plazaClear;
  return (1. - contact * .42) * (1. - shadow * .46 * (1. - uNight));
}

// Enhanced warm storefront window + doorway bounce glow spilling across sidewalks & adjacent curb asphalt.
vec3 storefrontLight(vec2 p) {
  vec2 cell = floor(p / uBlockPitch);
  vec4 lot = lotData(cell,0);
  if (lot.z == 0.) return vec3(0.);
  vec2 delta = abs(p - lot.xy);
  vec2 outside = max(delta - lot.zw, vec2(0.));
  float distOut = length(outside);
  float falloff = 1. - smoothstep(0.05, 9.6, distOut);
  float nearFall = 1. - smoothstep(0.05, 4.4, distOut);
  float door = 1. - smoothstep(2.2, 6.8, delta.x);
  float bays = 0.62 + 0.38 * cos(1.65 * (outside.x > outside.y ? delta.y : delta.x));
  vec3 wallTint = lotData(cell, 1).rgb;
  vec3 warmCore = mix(vec3(1.00, 0.72, 0.36), wallTint * 0.85 + vec3(0.32, 0.22, 0.12), 0.28);
  float intensity = (0.095 + 0.085 * bays) * falloff * falloff + (0.14 + 0.11 * door) * nearFall * nearFall;
  return warmCore * intensity;
}

// Warm nighttime streetlamp ground pools along boulevards, side streets & crosswalk corners.
vec3 streetLampPools(vec2 p, vec2 local, vec2 halfRoad, float pitchVal) {
  float rPlaza = length(p);
  float outsidePlaza = smoothstep(86.0, 98.0, rPlaza);
  vec2 edge = abs(local) - halfRoad;
  bool runsZ = edge.x < edge.y;
  vec2 road = runsZ ? local : local.yx;
  float hw = runsZ ? halfRoad.x : halfRoad.y;
  float along = runsZ ? p.y : p.x;
  float stepLen = hw > 10.0 ? 36.0 : 44.0;
  float lampAlong = mod(along + stepLen * 0.5, stepLen) - stepLen * 0.5;
  float lampLat = abs(road.x) - (hw - 0.35);
  float d2Lamp = lampAlong * lampAlong + lampLat * lampLat;
  float poolCore = exp(-d2Lamp * 0.032);
  float poolHalo = exp(-d2Lamp * 0.0085);
  // Crosswalk corner intersection lamps illuminating zebra stripes & curb corners
  vec2 cornerD = abs(local) - (halfRoad + vec2(1.2));
  float d2Corner = dot(cornerD, cornerD);
  float cornerPool = exp(-d2Corner * 0.015) * 0.85 + exp(-d2Corner * 0.0048) * 0.42;
  // Center boulevard warm spill so 6-lane intersections never look pitch-dead
  float crossCenter = exp(-dot(local, local) * 0.0028) * (hw > 10.0 ? 0.32 : 0.18);
  vec3 warmCore = vec3(1.00, 0.82, 0.50);
  vec3 warmAmber = vec3(0.96, 0.64, 0.30);
  vec3 lightCol = warmCore * (poolCore * 0.42 + cornerPool * 0.24) + warmAmber * (poolHalo * 0.24 + crossCenter * 0.26);
  return lightCol * outsidePlaza;
}
`;

export function streetMaterial(T, asphalt, pitch, roadHW, mainHW, blocks, weather = null) {
  const weatherUniforms = weather || {
    uWetness: { value: 0 },
    uRain: { value: 0 },
    uTime: { value: 0 },
  };
  const material = new T.MeshStandardMaterial({
    roughness: asphalt ? 0.86 : 0.78,
    metalness: asphalt ? 0.06 : 0.03,
  });
  material.userData.weatherUniforms = weatherUniforms;
  material.customProgramCacheKey = () => 'aether-street-v5-' + Number(asphalt);
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, blocks, weatherUniforms);
    shader.vertexShader = 'varying vec2 streetXZ;\nvarying vec3 vStreetWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nstreetXZ = position.xz;\nvStreetWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = common + reflectionGLSL + shadeGLSL + shader.fragmentShader
      .replace('#include <color_fragment>', `
      #include <color_fragment>
      float stPuddle = 0.0;
      float stTire = 0.0;
      float stCrack = 0.0;
      vec2 stLocal = mod(streetXZ + ${pitch / 2}.0, ${pitch}.0) - ${pitch / 2}.0;
      vec2 stHalfRoad = mix(vec2(${mainHW}.0), vec2(${roadHW}.0), step(vec2(${pitch / 2}.0), abs(streetXZ)));
      {
        vec2 local = stLocal;
        vec2 halfRoad = stHalfRoad;
        vec2 edge = abs(local) - halfRoad;
        float aa = clamp(length(fwidth(streetXZ))*.48,.002,.8);
        float detail = 1. - smoothstep(.012,.12,aa);
        ${asphalt ? roadway : pavement}
        #if NUM_DIR_LIGHTS > 0
          vec3 sun = inverseTransformDirection(directionalLights[0].direction,viewMatrix);
          float light = blockShade(streetXZ, sun.xz / max(.25,sun.y));
          diffuseColor.rgb *= mix(vec3(.82,.90,1.02),vec3(1.),light) * mix(.62,1.,light);
        #endif
      }
    `)
      .replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      {
        float wetRough = mix(roughnessFactor, ${asphalt ? '0.26' : '0.32'}, clamp(uWetness, 0.0, 1.0));
        wetRough -= stTire * ${asphalt ? '0.16' : '0.0'} + stCrack * 0.32;
        roughnessFactor = clamp(mix(wetRough, ${asphalt ? '0.06' : '0.11'}, stPuddle), 0.05, 0.95);
      }
    `)
      .replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      if (uNight > .01) {
        vec3 stBounce = storefrontLight(streetXZ);
        vec3 stLamps = streetLampPools(streetXZ, stLocal, stHalfRoad, ${pitch}.0);
        // Wet surfaces & tire tracks catch slightly brighter warm lamp reflections
        float wetBoost = 1.0 + uWetness * 0.45 + stPuddle * 0.55 + stTire * 0.16;
        totalEmissiveRadiance += (stBounce + stLamps * ${asphalt ? '1.12' : '0.88'}) * uNight * wetBoost;
      }
    `)
      .replace('#include <opaque_fragment>', `
      {
        // Physically-grounded Schlick Fresnel wet-asphalt mirror reflections + concentric raindrop ripples
        vec3 stViewRaw = cameraPosition - vStreetWorld;
        float stCamDist = length(stViewRaw);
        float stReflFade = 1.0 - smoothstep(140.0, 240.0, stCamDist);
        float stDryNightSheen = ${asphalt ? '(0.12 + 0.18 * stTire)' : '0.04'} * uNight;
        float stMirrorAmt = clamp(max(stPuddle * (0.58 + 0.36 * uWetness), max(uWetness * ${asphalt ? '0.24' : '0.12'}, stDryNightSheen)), 0.0, 0.90);
        if (stMirrorAmt > 0.015 && stReflFade > 0.01) {
          vec3 stV = stCamDist > 1e-4 ? (stViewRaw / stCamDist) : vec3(0.0, 1.0, 0.0);
          vec2 ripGrad = rainRippleGrad(streetXZ, uTime, uRain * (0.30 + 0.70 * stPuddle));
          float grainPerturb = (streetNoise(streetXZ * ${asphalt ? '8.0' : '11.5'}) - 0.5) * mix(${asphalt ? '0.045' : '0.075'}, 0.008, stPuddle);
          vec3 stN = normalize(vec3(ripGrad.x + grainPerturb, 1.0, ripGrad.y - grainPerturb));
          vec3 stR = reflect(-stV, stN);
          stR.y = max(stR.y, 0.02);
          float stNdotV = clamp(dot(stN, stV), 0.0, 1.0);
          float stInv = 1.0 - stNdotV;
          float stInv2 = stInv * stInv;
          // True physical Schlick Fresnel (F0=0.04 steep -> 0.84 grazing) so downward view keeps crisp tarmac/zebra stripes!
          float stFres = 0.04 + 0.80 * (stInv2 * stInv2 * stInv);
          float stSkyT = clamp(stR.y, 0.0, 1.0);
          vec3 stSkyDay = mix(vec3(0.42, 0.56, 0.74), vec3(0.10, 0.28, 0.58), stSkyT);
          vec3 stSkyNight = mix(vec3(0.06, 0.13, 0.28), vec3(0.015, 0.04, 0.12), stSkyT);
          vec3 stSky = mix(stSkyDay, stSkyNight, uNight);
          vec3 stCityRefl = reflectBlocks(vStreetWorld, stR, stSky);
          // Rich contrasty building/neon reflection on asphalt puddles, softer diffused tone on textured stone sidewalks
          vec3 stReflCol = stCityRefl * mix(${asphalt ? '0.78' : '0.52'}, ${asphalt ? '1.65' : '0.92'}, uNight);
          // Elongated warm streetlamp wet-road reflection streaks stretching toward camera at night!
          if (uNight > 0.02) {
            vec2 streakXZ = streetXZ - stV.xz * (3.6 * stInv);
            vec2 streakLocal = mod(streakXZ + ${pitch / 2}.0, ${pitch}.0) - ${pitch / 2}.0;
            vec3 lampStreak = streetLampPools(streakXZ, streakLocal, stHalfRoad, ${pitch}.0);
            vec3 storeStreak = storefrontLight(streakXZ);
            stReflCol += (lampStreak * ${asphalt ? '1.25' : '0.68'} + storeStreak * 0.85) * (0.42 + 0.95 * stPuddle + 0.35 * uWetness) * uNight;
          }
          float maxCap = mix(${asphalt ? '0.52' : '0.26'}, ${asphalt ? '0.76' : '0.46'}, uNight);
          float reflMix = clamp(stMirrorAmt * mix(0.10, 0.95, stFres) * stReflFade, 0.0, maxCap);
          outgoingLight = mix(outgoingLight, stReflCol, reflMix);
          // Crisp animated raindrop ripple ring glints in puddles
          float ripSpec = length(ripGrad) * (1.4 + 2.4 * uNight) * (0.35 + 0.65 * stPuddle) * stReflFade;
          outgoingLight += mix(vec3(0.75, 0.86, 0.98), vec3(1.0, 0.86, 0.62), uNight) * ripSpec * 0.42;
        }
      }
      #include <opaque_fragment>
    `);
  };
  return material;
}

/* ---------- sculpted multi-type modern vehicles + night headlight/brake-light glow ---------- */

// Helper: tapered trapezoidal 3D wedge/prism for sleek car hoods, windshields, cabins & trunks
function makeWedgeBox(T, lenBot, lenTop, h, widBot, widTop, shiftTopX = 0) {
  const g = new T.BoxGeometry(1, 1, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const isTop = y > 0;
    const lx = isTop ? lenTop : lenBot;
    const wz = isTop ? widTop : widBot;
    pos.setXYZ(i, x * lx + (isTop ? shiftTopX : 0), y * h, z * wz);
  }
  g.computeVertexNormals();
  return g;
}

function addSculptedWheels(part, wheelGeo, xs, halfTrack, wheelR, rubber, alloy, hub) {
  for (const s of [-1, 1]) {
    for (const x of xs) {
      // Recessed dark wheel well shadow arch
      part('trim', [x, wheelR + 0.06, s * (halfTrack - 0.07)], [wheelR * 2.26, wheelR * 1.48, 0.16], 0x0b0e13);
      // Rubber tire
      part('trim', [x, wheelR, s * halfTrack], [wheelR, 0.25, wheelR], rubber, [0, 0, 0], wheelGeo);
      // Bright multi-spoke alloy rim face + dark brake rotor center + chrome hubcap
      part('trim', [x, wheelR, s * (halfTrack + 0.12)], [wheelR * 0.66, 0.03, wheelR * 0.66], alloy, [0, 0, 0], wheelGeo);
      part('trim', [x, wheelR, s * (halfTrack + 0.132)], [wheelR * 0.30, 0.035, wheelR * 0.30], hub, [0, 0, 0], wheelGeo);
    }
  }
}

// 1. Sleek Modern Sports Sedan (backwards-compatible return [paint, trim, headLamps, brakeLamps])
export function carGeometry(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const wheel = new T.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2);
  const lowerHull = makeWedgeBox(T, 4.46, 4.62, 0.44, 1.84, 1.92, 0.02);
  const upperHood = makeWedgeBox(T, 1.54, 1.32, 0.24, 1.90, 1.78, -0.10);
  const rearDeck = makeWedgeBox(T, 1.06, 0.90, 0.22, 1.88, 1.76, 0.06);
  const cabinRoof = makeWedgeBox(T, 2.38, 1.48, 0.46, 1.74, 1.48, -0.14);
  const cabinGlass = makeWedgeBox(T, 2.52, 1.56, 0.43, 1.66, 1.44, -0.14);

  const lists = { paint: [], trim: [], head: [], brake: [] };
  const part = (k, pos, scale, color, rot = [0, 0, 0], geo = box) =>
    lists[k].push({ geo, pos, scale, color, rot });

  const rubber = 0x151920, alloy = 0xd2dce6, hub = 0x3b4452, chrome = 0xc8d4e0, glass = 0x20384c, grille = 0x11161e;

  // Sculpted lower body hull + tapered aerodynamic hood + fastback cabin roof + rear trunk deck
  part('paint', [0, 0.56, 0], [1, 1, 1], undefined, [0, 0, 0], lowerHull);
  part('paint', [1.44, 0.86, 0], [1, 1, 1], undefined, [0, 0, -0.075], upperHood);
  part('paint', [-1.72, 0.86, 0], [1, 1, 1], undefined, [0, 0, 0.04], rearDeck);
  // Roof cap + A/C pillars integrated with sloped cabin
  part('paint', [-0.22, 1.34, 0], [1.54, 0.09, 1.50]);
  // Subtle trunk lip spoiler
  part('paint', [-2.22, 1.00, 0], [0.16, 0.055, 1.72], undefined, [0, 0, 0.16]);

  // Wrap-around dark-tinted greenhouse glass (sloped windshield + side windows + fastback rear glass)
  part('trim', [-0.18, 1.14, 0], [1, 1, 1], glass, [0, 0, 0], cabinGlass);
  // Subtle lower cabin beltline trim
  part('trim', [-0.18, 0.94, 0], [2.44, 0.045, 1.78], chrome);
  // Front aerodynamic air-dam grille + chrome emblem bar
  part('trim', [2.30, 0.54, 0], [0.08, 0.24, 1.16], grille);
  part('trim', [2.33, 0.62, 0], [0.04, 0.04, 0.94], chrome);
  // Front & rear sculpted lower bumpers + diffusers + license plates
  part('trim', [2.25, 0.34, 0], [0.22, 0.15, 1.88], rubber);
  part('trim', [-2.26, 0.35, 0], [0.22, 0.17, 1.86], rubber);
  part('trim', [2.33, 0.44, 0], [0.04, 0.14, 0.44], 0xf2f0e4);
  part('trim', [-2.33, 0.54, 0], [0.04, 0.14, 0.44], 0xf2f0e4);

  for (const s of [-1, 1]) {
    // Side rocker skirt + B-pillar + aerodynamic wing mirrors + flush door handles + sculpted A/C pillars
    part('trim', [0, 0.33, s * 0.94], [3.05, 0.10, 0.06], rubber);
    part('trim', [-0.18, 1.15, s * 0.78], [0.10, 0.42, 0.05], rubber);
    part('trim', [0.76, 0.99, s * 0.98], [0.18, 0.10, 0.24], rubber);
    part('paint', [0.80, 1.00, s * 0.99], [0.14, 0.08, 0.20]);
    part('trim', [-0.75, 0.80, s * 0.95], [0.18, 0.032, 0.04], chrome);
    part('trim', [0.22, 0.80, s * 0.95], [0.18, 0.032, 0.04], chrome);
    // Painted A-pillar & C-pillar frames
    part('paint', [0.76, 1.15, s * 0.76], [0.58, 0.075, 0.065], undefined, [0, 0, -0.72]);
    part('paint', [-1.22, 1.15, s * 0.76], [0.62, 0.085, 0.065], undefined, [0, 0, 0.62]);
    // Dual bright wrap-around LED headlights + fog DRL accents
    part('head', [2.28, 0.72, s * 0.68], [0.14, 0.13, 0.44], 0xfff8df);
    part('head', [2.30, 0.46, s * 0.72], [0.07, 0.06, 0.26], 0xe8f6ff);
    // Wrap-around crimson LED taillights
    part('brake', [-2.28, 0.76, s * 0.68], [0.12, 0.14, 0.48], 0xff2c1e);
  }
  // Full-width modern rear LED light-bar + high-mounted center brake strip
  part('brake', [-2.30, 0.76, 0], [0.06, 0.055, 1.24], 0xff2218);
  part('brake', [-1.10, 1.32, 0], [0.06, 0.045, 0.56], 0xff2218);

  addSculptedWheels(part, wheel, [-1.42, 1.44], 0.88, 0.36, rubber, alloy, hub);

  const res = [
    mergeStaticParts(T, lists.paint, false),
    mergeStaticParts(T, lists.trim),
    mergeStaticParts(T, lists.head),
    mergeStaticParts(T, lists.brake),
  ];
  box.dispose(); wheel.dispose(); lowerHull.dispose(); upperHood.dispose(); rearDeck.dispose(); cabinRoof.dispose(); cabinGlass.dispose();
  return res;
}

// 2. Tokyo-Style Modern City Taxi (sleek sedan + glowing roof TAXI sign + side checker stripe + chrome trim)
export function taxiGeometry(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const wheel = new T.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2);
  const lowerHull = makeWedgeBox(T, 4.44, 4.58, 0.46, 1.84, 1.90, 0.0);
  const hood = makeWedgeBox(T, 1.48, 1.28, 0.22, 1.88, 1.78, -0.08);
  const trunk = makeWedgeBox(T, 1.04, 0.92, 0.22, 1.86, 1.76, 0.06);
  const cabinGlass = makeWedgeBox(T, 2.48, 1.66, 0.48, 1.68, 1.48, -0.10);

  const lists = { paint: [], trim: [], head: [], brake: [] };
  const part = (k, pos, scale, color, rot = [0, 0, 0], geo = box) =>
    lists[k].push({ geo, pos, scale, color, rot });

  const rubber = 0x151920, alloy = 0xcad4de, hub = 0x3b4452, chrome = 0xd6dfe8, glass = 0x1d3448, stripe = 0x161c26;

  part('paint', [0, 0.56, 0], [1, 1, 1], undefined, [0, 0, 0], lowerHull);
  part('paint', [1.42, 0.86, 0], [1, 1, 1], undefined, [0, 0, -0.06], hood);
  part('paint', [-1.72, 0.86, 0], [1, 1, 1], undefined, [0, 0, 0.03], trunk);
  part('paint', [-0.14, 1.38, 0], [1.70, 0.10, 1.52]);

  part('trim', [-0.12, 1.15, 0], [1, 1, 1], glass, [0, 0, 0], cabinGlass);
  part('trim', [2.28, 0.56, 0], [0.08, 0.26, 1.14], 0x12161d);
  part('trim', [2.31, 0.62, 0], [0.04, 0.05, 0.96], chrome);
  part('trim', [2.24, 0.34, 0], [0.22, 0.16, 1.88], rubber);
  part('trim', [-2.24, 0.35, 0], [0.22, 0.17, 1.86], rubber);
  part('trim', [2.31, 0.44, 0], [0.04, 0.14, 0.44], 0x1f8a4c); // Tokyo green commercial plate!
  part('trim', [-2.31, 0.54, 0], [0.04, 0.14, 0.44], 0x1f8a4c);

  // Taxi roof lantern base + glowing illuminated amber-cream TAXI dome sign!
  part('trim', [-0.02, 1.44, 0], [0.34, 0.07, 0.72], stripe);
  part('head', [-0.02, 1.54, 0], [0.26, 0.16, 0.62], 0xffdf68);

  for (const s of [-1, 1]) {
    // Classic Japanese taxi side belt stripe
    part('trim', [0.02, 0.66, s * 0.955], [3.65, 0.08, 0.03], stripe);
    part('trim', [0.02, 0.58, s * 0.955], [3.65, 0.035, 0.03], 0xf7f5ec);
    part('trim', [0, 0.33, s * 0.94], [3.0, 0.10, 0.06], rubber);
    part('trim', [-0.10, 1.16, s * 0.78], [0.10, 0.44, 0.05], rubber);
    part('trim', [0.80, 0.99, s * 0.98], [0.18, 0.10, 0.24], chrome);
    part('paint', [0.82, 1.16, s * 0.77], [0.56, 0.075, 0.065], undefined, [0, 0, -0.76]);
    part('paint', [-1.14, 1.16, s * 0.77], [0.56, 0.08, 0.065], undefined, [0, 0, 0.74]);
    // Dual warm headlights + crimson taillights
    part('head', [2.26, 0.72, s * 0.68], [0.14, 0.14, 0.42], 0xfff6d4);
    part('brake', [-2.26, 0.75, s * 0.68], [0.12, 0.16, 0.46], 0xff2b1d);
  }
  part('brake', [-1.06, 1.34, 0], [0.06, 0.05, 0.50], 0xff2218);
  addSculptedWheels(part, wheel, [-1.42, 1.42], 0.88, 0.36, rubber, alloy, hub);

  const res = [
    mergeStaticParts(T, lists.paint, false),
    mergeStaticParts(T, lists.trim),
    mergeStaticParts(T, lists.head),
    mergeStaticParts(T, lists.brake),
  ];
  box.dispose(); wheel.dispose(); lowerHull.dispose(); hood.dispose(); trunk.dispose(); cabinGlass.dispose();
  return res;
}

// 3. Sleek City Shuttle / Modern Minivan (longer tall silhouette, panoramic windows, roof AC pod, LED destination strip)
export function vanGeometry(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const wheel = new T.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2);
  const lowerBody = makeWedgeBox(T, 5.25, 5.38, 0.64, 1.98, 2.04, 0.0);
  const upperCabin = makeWedgeBox(T, 5.18, 4.68, 0.82, 1.98, 1.82, -0.18);
  const roofPod = makeWedgeBox(T, 2.40, 2.05, 0.16, 1.38, 1.24, 0);

  const lists = { paint: [], trim: [], head: [], brake: [] };
  const part = (k, pos, scale, color, rot = [0, 0, 0], geo = box) =>
    lists[k].push({ geo, pos, scale, color, rot });

  const rubber = 0x151920, alloy = 0xcad6e2, hub = 0x3b4452, glass = 0x1c364d, accentBand = 0xe8edf4;

  // Lower sculpted body + upper roof cap + rooftop HVAC pod
  part('paint', [0, 0.68, 0], [1, 1, 1], undefined, [0, 0, 0], lowerBody);
  part('paint', [-0.18, 1.84, 0], [4.68, 0.12, 1.84]);
  part('trim', [-0.30, 1.96, 0], [1, 1, 1], accentBand, [0, 0, 0], roofPod);

  // Wrap-around panoramic tinted bus/shuttle windows
  part('trim', [0.02, 1.40, 0], [1, 1, 1], glass, [0, 0, 0], upperCabin);
  // Front & rear bumpers + front grille + plates
  part('trim', [2.66, 0.42, 0], [0.22, 0.24, 2.04], rubber);
  part('trim', [-2.66, 0.42, 0], [0.22, 0.24, 2.04], rubber);
  part('trim', [2.68, 0.72, 0], [0.08, 0.26, 1.28], 0x11151d);
  part('trim', [2.72, 0.48, 0], [0.04, 0.15, 0.46], 0xf2f0e4);
  part('trim', [-2.72, 0.58, 0], [0.04, 0.15, 0.46], 0xf2f0e4);
  // Illuminated amber destination LED board above windshield
  part('head', [2.24, 1.72, 0], [0.08, 0.15, 1.18], 0xffcc58);

  for (const s of [-1, 1]) {
    // Sleek light-tone side accent stripe + window mullions
    part('trim', [0, 0.86, s * 1.02], [4.85, 0.10, 0.035], accentBand);
    part('trim', [0, 0.37, s * 1.00], [3.4, 0.12, 0.06], rubber);
    part('trim', [2.10, 1.24, s * 1.08], [0.18, 0.24, 0.22], rubber);
    for (const px of [-1.4, -0.2, 1.0]) {
      part('paint', [px, 1.41, s * 0.96], [0.14, 0.76, 0.07]);
    }
    // Dual headlights + amber corner markers
    part('head', [2.68, 0.78, s * 0.76], [0.12, 0.18, 0.42], 0xfff8de);
    part('head', [2.36, 1.82, s * 0.72], [0.08, 0.06, 0.16], 0xffb838);
    // Vertical crimson rear brake/tail lamps
    part('brake', [-2.68, 0.88, s * 0.82], [0.10, 0.46, 0.24], 0xff281b);
  }
  part('brake', [-2.52, 1.78, 0], [0.08, 0.08, 0.92], 0xff2218);

  addSculptedWheels(part, wheel, [-1.62, 1.66], 0.93, 0.40, rubber, alloy, hub);

  const res = [
    mergeStaticParts(T, lists.paint, false),
    mergeStaticParts(T, lists.trim),
    mergeStaticParts(T, lists.head),
    mergeStaticParts(T, lists.brake),
  ];
  box.dispose(); wheel.dispose(); lowerBody.dispose(); upperCabin.dispose(); roofPod.dispose();
  return res;
}

// Shared additive projected headlight beam cones + rear crimson taillight ground glow (1 draw call for entire fleet!)
// Instance color carries (headlightScale, brakeGlowScale, wetBoost) so cruising vs braking responds per car!
export function createHeadlightPoolResources(T) {
  // Quad in XZ covering x in [-5.8 .. +13.5], z in [-2.6 .. +2.6] at y = 0.048 above road
  const geo = new T.PlaneGeometry(19.3, 5.2, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(3.85, 0.048, 0);

  const uniforms = {
    uNight: { value: 0 },
    uWetness: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -12,
    uniforms,
    vertexShader: `
      varying vec2 vCarXZ;
      varying vec3 vPoolMeta;
      void main() {
        vCarXZ = position.xz;
        #ifdef USE_INSTANCING_COLOR
          vPoolMeta = instanceColor;
        #else
          vPoolMeta = vec3(1.0, 0.5, 0.0);
        #endif
        #ifdef USE_INSTANCING
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #endif
      }
    `,
    fragmentShader: `
      uniform float uNight;
      uniform float uWetness;
      varying vec2 vCarXZ;
      varying vec3 vPoolMeta;
      void main() {
        float nightK = smoothstep(0.08, 0.72, uNight);
        if (nightK < 0.005) discard;
        // Twin forward warm-white headlight beam cones projecting from x = +2.2 out to +13.2
        float fx = max(vCarXZ.x - 2.15, 0.0);
        float fwdMask = smoothstep(0.0, 0.55, vCarXZ.x - 2.10) * (1.0 - smoothstep(1.2, 11.2, fx));
        float spread = 0.42 + fx * 0.165;
        float beamL = exp(-((vCarXZ.y - 0.66) * (vCarXZ.y - 0.66)) / (spread * spread));
        float beamR = exp(-((vCarXZ.y + 0.66) * (vCarXZ.y + 0.66)) / (spread * spread));
        float beamCenter = exp(-(vCarXZ.y * vCarXZ.y) / ((spread * 1.45) * (spread * 1.45))) * 0.45;
        float headAmt = (beamL + beamR + beamCenter) * fwdMask * fwdMask * vPoolMeta.r;
        // Crimson rear taillight / brake-light ground reflection pool behind x = -2.25
        float rx = max(-2.20 - vCarXZ.x, 0.0);
        float rearMask = smoothstep(0.0, 0.35, -2.15 - vCarXZ.x) * (1.0 - smoothstep(0.3, 3.4, rx));
        float rSpread = 0.52 + rx * 0.24;
        float tailL = exp(-((vCarXZ.y - 0.66) * (vCarXZ.y - 0.66)) / (rSpread * rSpread));
        float tailR = exp(-((vCarXZ.y + 0.66) * (vCarXZ.y + 0.66)) / (rSpread * rSpread));
        float tailAmt = (tailL + tailR) * rearMask * vPoolMeta.g;
        float wetBoost = 1.0 + uWetness * 0.65;
        vec3 col = vec3(1.00, 0.93, 0.76) * headAmt * 0.46 + vec3(1.00, 0.14, 0.08) * tailAmt * 0.42;
        col *= nightK * wetBoost;
        float alpha = clamp((headAmt * 0.65 + tailAmt * 0.58) * nightK * wetBoost, 0.0, 0.85);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { geo, mat, uniforms };
}

/* ---------- real-life sidewalk street furniture geometries ---------- */

export function streetFurnitureGeometries(T) {
  const box = new T.BoxGeometry(1, 1, 1);
  const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 10);
  const sph = new T.IcosahedronGeometry(0.5, 0);

  const push = (list, pos, scale, color, geo = box, rot = [0, 0, 0]) =>
    list.push({ geo, pos, scale, color, rot });

  // 1. Modern Glass-and-Steel Bus Shelter (local +Z faces road, width 4.6m along X, depth 1.85m along Z)
  const shSolid = [], shGlass = [], shGlow = [];
  const darkSteel = 0x263240, silver = 0x9aa8b8, timber = 0xa97246, routeBlue = 0x1b74d1;
  // Base plinths & 3 sleek rear/end vertical steel posts
  for (const x of [-2.18, 0.0, 2.18]) {
    push(shSolid, [x, 1.38, -0.78], [0.11, 2.76, 0.11], darkSteel);
    push(shSolid, [x, 0.06, -0.78], [0.24, 0.12, 0.24], silver);
  }
  // Side windbreak post + cantilevered roof frame beams
  push(shSolid, [-2.18, 1.38, 0.68], [0.10, 2.76, 0.10], darkSteel);
  push(shSolid, [0, 2.76, 0.04], [4.62, 0.13, 1.94], darkSteel);
  push(shSolid, [0, 2.83, 0.94], [4.66, 0.07, 0.14], silver);
  // Integrated waiting bench inside shelter
  push(shSolid, [-0.55, 0.46, -0.44], [2.45, 0.07, 0.42], timber);
  push(shSolid, [-1.55, 0.23, -0.46], [0.09, 0.46, 0.36], darkSteel);
  push(shSolid, [0.45, 0.23, -0.46], [0.09, 0.46, 0.36], darkSteel);
  // Illuminated transit route map lightbox cabinet on right end (+X)
  push(shSolid, [2.18, 1.38, 0.04], [0.20, 2.48, 1.46], darkSteel);
  push(shGlow, [2.06, 1.48, 0.04], [0.04, 1.58, 1.12], 0xdcf4ff);
  push(shGlow, [2.30, 1.48, 0.04], [0.04, 1.58, 1.12], 0xffeec8);
  // Bus route sign banner header & ceiling LED strip
  push(shSolid, [2.18, 2.52, 0.04], [0.24, 0.24, 1.48], routeBlue);
  push(shGlow, [0, 2.68, 0.08], [3.90, 0.05, 0.16], 0xfff3d4);
  // Tinted glass rear panels & side windbreak
  push(shGlass, [-1.09, 1.44, -0.78], [2.04, 2.28, 0.05], 0x9ad8f0);
  push(shGlass, [1.09, 1.44, -0.78], [2.04, 2.28, 0.05], 0x9ad8f0);
  push(shGlass, [-2.18, 1.44, -0.05], [0.05, 2.28, 1.36], 0x9ad8f0);
  push(shGlass, [0, 2.79, 0.02], [4.32, 0.04, 1.66], 0xaee2f5);

  // 2. Glowing Japanese Drink Vending Machine (width 1.16m, height 1.88m, depth 0.72m; front faces +Z)
  const vmSolid = [], vmGlow = [];
  push(vmSolid, [0, 0.94, 0], [1.16, 1.88, 0.72], 0xeff3f7);
  push(vmSolid, [0, 0.05, 0], [1.20, 0.10, 0.76], 0x26303d);
  // Colored top fascia & side accent trim (tintable via vertex color staying crisp white/neutral)
  push(vmSolid, [0, 1.78, 0.02], [1.18, 0.22, 0.74], 0x2780d8);
  // Recessed dark dispenser pickup chute + coin slot bezel
  push(vmSolid, [-0.08, 0.34, 0.35], [0.84, 0.32, 0.08], 0x18202a);
  push(vmSolid, [0.44, 0.76, 0.36], [0.18, 0.38, 0.06], 0x2b3440);
  // Illuminated upper drink showcase window + 3 rows of glowing colorful beverage cans + glowing brand bar
  push(vmGlow, [0, 1.78, 0.385], [0.96, 0.13, 0.03], 0x90e8ff);
  push(vmGlow, [0, 1.24, 0.368], [1.00, 0.76, 0.03], 0xfff8ea);
  const canCols = [0xff5a5f, 0x38d89c, 0x3cb4ff, 0xffc83d, 0xff82c8, 0x62e6ff];
  for (let r = 0; r < 3; r++) {
    const cy = 1.48 - r * 0.24;
    for (let c = 0; c < 6; c++) {
      push(vmGlow, [-0.38 + c * 0.152, cy, 0.388], [0.095, 0.15, 0.03], canCols[(r * 2 + c) % canCols.length]);
    }
  }
  push(vmGlow, [0.44, 0.86, 0.395], [0.10, 0.05, 0.02], 0x4effa6);

  // 3. Cast-Iron Sidewalk Safety Bollard (height 0.86m)
  const bolParts = [];
  push(bolParts, [0, 0.05, 0], [0.24, 0.10, 0.24], 0x1e252e, cyl);
  push(bolParts, [0, 0.43, 0], [0.15, 0.74, 0.15], 0x27303c, cyl);
  push(bolParts, [0, 0.67, 0], [0.165, 0.08, 0.165], 0xe8edf2, cyl); // reflective silver safety band
  push(bolParts, [0, 0.82, 0], [0.16, 0.12, 0.16], 0x27303c, sph);

  // 4. Classic Red Cast-Iron Fire Hydrant (height 0.82m)
  const hydParts = [];
  const hydRed = 0xcc2428, hydCap = 0xdbe2ea;
  push(hydParts, [0, 0.06, 0], [0.34, 0.12, 0.34], 0x424a54, cyl);
  push(hydParts, [0, 0.38, 0], [0.24, 0.56, 0.24], hydRed, cyl);
  push(hydParts, [0, 0.68, 0], [0.30, 0.08, 0.30], hydRed, cyl);
  push(hydParts, [0, 0.76, 0], [0.22, 0.14, 0.22], hydRed, sph);
  push(hydParts, [0, 0.84, 0], [0.09, 0.07, 0.09], hydCap, cyl);
  // Side hose nozzles + front steamer port
  push(hydParts, [0, 0.48, 0], [0.42, 0.11, 0.11], hydRed, cyl, [0, 0, Math.PI / 2]);
  push(hydParts, [0.22, 0.48, 0], [0.04, 0.12, 0.12], hydCap, cyl, [0, 0, Math.PI / 2]);
  push(hydParts, [-0.22, 0.48, 0], [0.04, 0.12, 0.12], hydCap, cyl, [0, 0, Math.PI / 2]);
  push(hydParts, [0, 0.42, 0.14], [0.14, 0.14, 0.10], hydCap, cyl, [Math.PI / 2, 0, 0]);

  // 5. Dual-Compartment City Trash & Recycling Bin (width 1.06m, height 0.98m)
  const binParts = [];
  push(binParts, [0, 0.44, 0], [1.04, 0.88, 0.48], 0x2c3644);
  push(binParts, [0, 0.91, 0], [1.08, 0.09, 0.52], 0x627082);
  // Left burnable/general slot (emerald) + Right recycling slot (sky blue)
  push(binParts, [-0.26, 0.72, 0.245], [0.36, 0.18, 0.04], 0x161b22);
  push(binParts, [-0.26, 0.56, 0.246], [0.36, 0.07, 0.03], 0x35b878);
  push(binParts, [0.26, 0.72, 0.245], [0.36, 0.18, 0.04], 0x161b22);
  push(binParts, [0.26, 0.56, 0.246], [0.36, 0.07, 0.03], 0x2b96f0);

  // 6. Cast-Iron Street-Tree Sidewalk Grate (1.96m x 1.96m flush perimeter + radial slats + dark soil bed)
  const grateParts = [];
  const castIron = 0x252c36, soil = 0x3d2e22;
  push(grateParts, [0, 0.012, 0], [1.74, 0.02, 1.74], soil);
  for (const s of [-0.94, 0.94]) {
    push(grateParts, [0, 0.028, s], [1.98, 0.036, 0.10], castIron);
    push(grateParts, [s, 0.028, 0], [0.10, 0.036, 1.98], castIron);
  }
  for (const off of [-0.66, -0.44, 0.44, 0.66]) {
    push(grateParts, [0, 0.026, off], [1.80, 0.024, 0.055], castIron);
    push(grateParts, [off, 0.026, 0], [0.055, 0.024, 1.80], castIron);
  }

  const out = {
    shelterSolid: mergeStaticParts(T, shSolid),
    shelterGlass: mergeStaticParts(T, shGlass),
    shelterGlow: mergeStaticParts(T, shGlow),
    vendingSolid: mergeStaticParts(T, vmSolid),
    vendingGlow: mergeStaticParts(T, vmGlow),
    bollard: mergeStaticParts(T, bolParts),
    hydrant: mergeStaticParts(T, hydParts),
    trashBin: mergeStaticParts(T, binParts),
    treeGrate: mergeStaticParts(T, grateParts),
  };
  box.dispose(); cyl.dispose(); sph.dispose();
  return out;
}

export function crossingGeometry(T) {
  const box = new T.BoxGeometry(), tube = new T.CylinderGeometry(.5, .5, 1, 10);
  const parts = [], bench = [];
  const steel = 0x344452, trim = 0x94a6ae, enamel = 0x17232b;
  const add = (pos, scale, color, geo = box, rot) => parts.push({ geo, pos, scale, color, rot });
  add([0, 3.12, 0], [.18, 6.24, .18], steel, tube);
  add([0, .4, 0], [.36, .8, .36], steel, tube);
  add([0, 6.1, -2.28], [.16, .18, 4.8], steel);
  add([0, 5.68, -1.3], [.09, .09, 2.72], trim, box, [-.31, 0, 0]);
  add([0, 5.31, -4.22], [.38, 1.66, .64], enamel);
  add([.2, 5.31, -4.22], [.04, 1.58, .54], steel);
  for (let i = -1; i <= 1; i++) {
    add([-.29, 5.51 + i * .47, -4.22], [.42, .055, .45], enamel);
    add([-.20, 5.31 + i * .47, -4.22], [.37, .04, .37], 0x12181d, tube, [0, 0, Math.PI / 2]);
    add([0, 1.04 + i * .14, 0], [.204, .065, .204], 0xffbb4d, tube);
  }
  // Blue lane-direction sign with a reflective white arrow.
  add([0, 3.15, 0], [.16, .89, .89], trim);
  add([-.09, 3.15, 0], [.045, .81, .81], 0x1869b3);
  add([-.12, 3.1, 0], [.035, .48, .088], 0xf8fafc);
  for (const s of [-1, 1]) add([-.12, 3.32, .094 * s], [.035, .28, .08], 0xf8fafc, box, [-s * .79, 0, 0]);

  const slat = (pos, scale, color) => bench.push({ geo: box, pos, scale, color });
  for (let i = 0; i < 5; i++) slat([0, .47, i * .126 - .25], [2.45, .065, .11], 0xb17a4d);
  for (let i = 0; i < 3; i++) slat([0, .66 + i * .145, .28], [2.45, .122, .052], 0xa96c42);
  for (const s of [-.94, .94]) {
    slat([s, .23, 0], [.12, .46, .48], steel);
    slat([s, .73, .32], [.08, .57, .08], steel);
    slat([s, .69, .02], [.08, .07, .58], steel);
    slat([s, .57, -.23], [.08, .26, .08], steel);
  }
  const pole = mergeStaticParts(T, parts);
  const seat = mergeStaticParts(T, bench);
  const lens = new T.CylinderGeometry(.155, .155, .025, 12).rotateZ(Math.PI / 2).translate(-.235, 0, -4.22);
  box.dispose();
  tube.dispose();
  return { pole, seat, lens };
}
