// One lot per block. A pair of texels describes its footprint, height and finish.
// Glass and pavement share this map even when the shop interior is unloaded.
export function createBlockMap(T, towers, city, pitch) {
  const size = 32;
  const data = new Float32Array(size * size * 8);
  const tint = new T.Color();
  for (const t of towers) {
    const x = Math.floor(t.x / pitch) + size / 2, z = Math.floor(t.z / pitch) + size / 2;
    const i = (z * size + x) * 8;
    data.set([t.x, t.z, t.pw / 2, t.pd / 2], i);
    tint.setHex(t.brand.wallHex);
    data.set([tint.r, tint.g, tint.b, t.h], i + 4);
  }
  const map = new T.DataTexture(data, size * 2, size, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  return {
    uBlocks: { value: map },
    uBlockPitch: { value: pitch },
    uCityOrigin: { value: new T.Vector3(city.x, city.y, city.z) },
    uNight: { value: 0 },
  };
}

export const blockGLSL = `
uniform sampler2D uBlocks;
uniform float uBlockPitch;
uniform vec3 uCityOrigin;
uniform float uNight;
vec4 lotData(vec2 cell, int layer) {
  ivec2 size = textureSize(uBlocks, 0);
  ivec2 texel = ivec2(cell) * ivec2(2,1) + size / 2 + ivec2(layer,0);
  return texelFetch(uBlocks, clamp(texel, ivec2(0), size - 1), 0);
}
`;

// Trace only the next few blocks. The reflection follows the camera, uses the
// actual gaps between buildings and costs no additional scene renders.
export const reflectionGLSL = blockGLSL + `
vec3 reflectBlocks(vec3 world, vec3 ray, vec3 sky) {
  vec3 p = world - uCityOrigin;
  vec2 cell = floor(p.xz / uBlockPitch);
  vec2 forward = step(vec2(0.), ray.xz);
  vec2 dir = forward * 2. - 1.;
  vec2 inv = dir / max(abs(ray.xz), vec2(.0001));
  vec2 edge = ((cell + forward) * uBlockPitch - p.xz) * inv;
  vec3 road = mix(vec3(.14,.17,.20), vec3(.018,.027,.049), uNight);
  vec3 result = mix(road, sky, smoothstep(-.18,.03,ray.y));
  for (int i = 0; i < 3; i++) {
    vec2 advance = edge.x < edge.y ? vec2(1.,0.) : vec2(0.,1.);
    cell += advance * dir;
    edge += advance * abs(inv) * uBlockPitch;
    vec4 lot = lotData(cell, 0);
    if (lot.z == 0.) continue;
    vec2 nearT = (lot.xy - dir * lot.zw - p.xz) * inv;
    vec2 farT = (lot.xy + dir * lot.zw - p.xz) * inv;
    float t = max(nearT.x, nearT.y);
    if (t > min(farT.x,farT.y) || t > 158.) continue;
    vec4 wall = lotData(cell, 1);
    float y = p.y + t * ray.y;
    if (y < 0. || y > wall.w) continue;
    vec2 hit = p.xz + t * ray.xz - lot.xy;
    float u = nearT.x > nearT.y ? hit.y : hit.x;
    vec2 bay = vec2(u / 3.25, (y - 11.) / 4.);
    vec2 uv = abs(fract(bay) - .5);
    float pane = (1. - smoothstep(.38,.46,uv.x)) * (1. - smoothstep(.29,.39,uv.y));
    float lit = step(.59, fract(dot(floor(bay), vec2(.38197,.75488))));
    vec3 stone = (.095 + .46 * wall.rgb) * mix(1.,.13,uNight);
    vec3 glass = mix(vec3(.052,.108,.166), vec3(.01,.024,.055) + lit * vec3(.73,.43,.21), uNight);
    vec3 face = mix(stone, glass, pane);
    face *= .58 + .42 * smoothstep(0.,24.,y);
    return mix(face, result, .12 + .72 * smoothstep(40.,158.,t));
  }
  return result;
}
`;

// Real transparent panes on the two lower floors. Keep the interior view
// through the back of the pane clear, including when standing in the doorway.
export function shopGlass(T, blocks) {
  const m = new T.MeshBasicMaterial({ transparent: true, depthWrite: false });
  m.customProgramCacheKey = () => 'metro_shop_glass';
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, blocks);
    const varyings = 'varying vec3 vPanePos, vPaneNormal; varying float vOutside;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 local = (instanceMatrix * vec4(position,1.)).xyz;
      vPanePos = (modelMatrix * vec4(local,1.)).xyz;
      vPaneNormal = normalize(mat3(instanceMatrix) * normal);
      vOutside = step(0., dot(local.xz, vPaneNormal.xz));
    `);
    shader.fragmentShader = varyings + reflectionGLSL + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 eye = normalize(cameraPosition - vPanePos);
      vec3 n = normalize(vPaneNormal);
      vec3 ray = reflect(-eye, n);
      float grazing = 1. - clamp(dot(n,eye),0.,1.);
      vec3 sky = mix(vec3(.82,.89,.93), vec3(.12,.40,.74), smoothstep(0.,.8,ray.y));
      sky = mix(sky, vec3(.024,.052,.116), uNight);
      vec3 refl = reflectBlocks(vPanePos,ray,sky);
      float height = vPanePos.y - uCityOrigin.y;
      float upper = step(4.8,height);
      float shade = smoothstep(0.,.94,mix(4.1,8.92,upper)-height);
      vec3 tint = mix(vec3(.52,.72,.82), diffuseColor.rgb, .26);
      outgoingLight = mix(tint * .24, refl * (.62 + tint * .54), .91) * (.58 + .42 * shade);
      diffuseColor.a = mix(.105, .33 + .11 * upper + .43 * grazing * grazing, vOutside);
      diffuseColor.a *= 1. - .32 * uNight;
      #include <opaque_fragment>
    `);
  };
  return m;
}
