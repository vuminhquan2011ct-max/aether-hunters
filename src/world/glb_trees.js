// Standalone GLB Tree Library for Three.js r170
// Loads normalized unit-height (0..1, trunk pivot at 0,0,0) tree prototypes from
// ./models/trees/ (manifest.json + 6 pure pbrMetallicRoughness GLBs), calibrates
// anime daylight foliage/bark materials with gentle wind sway and shadow-floor lift,
// and builds instanced chunk trees, the Sanctuary Sacred Tree, falling chop templates,
// and Metropolis park/avenue tree meshes.

export const TREE_SPECIES_KEYS = [
  'lowpoly_a',
  'lowpoly_b',
  'realistic_tree',
  'ancient_tree',
  'pine_tree',
  'banana_tree',
];

const DEFAULT_MANIFEST = {
  version: 1,
  normalizedHeight: 1,
  pivot: 'trunk_base_origin_y0',
  totalBytes: 10390908,
  trees: {
    lowpoly_a: {
      file: 'lowpoly_a.glb',
      source: 'low_poly_tree_scene_free.glb',
      tris: 4599,
      meshes: 2,
      bytes: 990848,
      origSize: [6.2889, 8.7243, 6.944],
      unitFootprintR: 0.4315,
      trunkRadiusUnit: 0.0245,
      foliageMeshNames: ['leaves'],
      barkMeshNames: ['bark'],
    },
    lowpoly_b: {
      file: 'lowpoly_b.glb',
      source: 'low_poly_tree_scene_free.glb',
      tris: 1806,
      meshes: 2,
      bytes: 891036,
      origSize: [4.5258, 7.4549, 4.4191],
      unitFootprintR: 0.3282,
      trunkRadiusUnit: 0.0249,
      foliageMeshNames: ['leaves'],
      barkMeshNames: ['bark'],
    },
    realistic_tree: {
      file: 'realistic_tree.glb',
      source: 'realistic_tree.glb',
      tris: 19921,
      meshes: 2,
      bytes: 1538144,
      origSize: [14.3502, 16.0548, 11.7247],
      unitFootprintR: 0.5031,
      trunkRadiusUnit: 0.0502,
      foliageMeshNames: ['leaves'],
      barkMeshNames: ['bark'],
    },
    ancient_tree: {
      file: 'ancient_tree.glb',
      source: 'tree_gn.glb',
      tris: 22567,
      meshes: 5,
      bytes: 3360256,
      origSize: [21.1254, 22.4809, 24.0573],
      unitFootprintR: 0.5717,
      trunkRadiusUnit: 0.0518,
      foliageMeshNames: ['leaves_cluster', 'leaves_vines', 'leaves_twigs'],
      barkMeshNames: ['bark', 'cortex'],
    },
    pine_tree: {
      file: 'pine_tree.glb',
      source: 'pine_forest_at_sunset.glb',
      tris: 8278,
      meshes: 2,
      bytes: 1592144,
      origSize: [7.7612, 12.1494, 7.8238],
      unitFootprintR: 0.3723,
      trunkRadiusUnit: 0.0274,
      foliageMeshNames: ['leaves'],
      barkMeshNames: ['bark'],
    },
    banana_tree: {
      file: 'banana_tree.glb',
      source: 'banana_tree.glb',
      tris: 48232,
      meshes: 1,
      bytes: 2018480,
      origSize: [24.2849, 26.1575, 22.2206],
      unitFootprintR: 0.4803,
      trunkRadiusUnit: 0.0187,
      foliageMeshNames: ['banana_tree'],
      barkMeshNames: [],
    },
  },
};

const DARK_BARK_LIFT_KEYS = new Set(['ancient_tree', 'realistic_tree', 'pine_tree']);
const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];

const FOLIAGE_CACHE_KEY = 'glb-tree-foliage-v3';
const BARK_CACHE_KEY = 'glb-tree-bark-v2';

const CHUNK_TRUNK_SINK_Y = 0.16;
const SANCTUARY_TRUNK_SINK_Y = 0.18;

function sanitizeHex(hex, fallback = 0xffffff) {
  if (typeof hex === 'number' && Number.isFinite(hex)) {
    return (hex >>> 0) & 0xffffff;
  }
  return fallback;
}

function isNearIdentityMatrix(m) {
  const e = m && m.elements;
  if (!e || e.length < 16) return true;
  const eps = 1e-5;
  return (
    Math.abs(e[0] - 1) < eps && Math.abs(e[1]) < eps && Math.abs(e[2]) < eps && Math.abs(e[3]) < eps &&
    Math.abs(e[4]) < eps && Math.abs(e[5] - 1) < eps && Math.abs(e[6]) < eps && Math.abs(e[7]) < eps &&
    Math.abs(e[8]) < eps && Math.abs(e[9]) < eps && Math.abs(e[10] - 1) < eps && Math.abs(e[11]) < eps &&
    Math.abs(e[12]) < eps && Math.abs(e[13]) < eps && Math.abs(e[14]) < eps && Math.abs(e[15] - 1) < eps
  );
}

function configureTextureAnisotropy(mat, aniso, THREE) {
  if (!mat) return;
  for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
    const tex = mat[TEXTURE_SLOTS[i]];
    if (tex && tex.isTexture) {
      tex.anisotropy = aniso;
      if (THREE) {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
      }
      tex.needsUpdate = true;
    }
  }
}

function patchFoliageShader(mat, uTime, uNight, uWetness, uRain, uWind, alphaBoost = 1.0) {
  const uAlphaBoost = { value: alphaBoost };
  mat.userData.uAlphaBoost = uAlphaBoost;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uNight = uNight;
    shader.uniforms.uWetness = uWetness;
    shader.uniforms.uRain = uRain;
    shader.uniforms.uWind = uWind;
    shader.uniforms.uAlphaBoost = uAlphaBoost;

    if (
      shader.vertexShader.includes('#include <common>') &&
      shader.vertexShader.includes('#include <begin_vertex>') &&
      !shader.vertexShader.includes('uniform float uTime;')
    ) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;\nuniform float uRain;\nuniform float uWind;\nvarying float vTreeH;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  vTreeH = clamp(position.y, 0.0, 1.0);
  #ifdef USE_INSTANCING
    vec2 glbTreeXZ = vec2(instanceMatrix[3].x + modelMatrix[3].x, instanceMatrix[3].z + modelMatrix[3].z);
  #else
    vec2 glbTreeXZ = vec2(modelMatrix[3].x, modelMatrix[3].z);
  #endif
  float glbPhase = mod((glbTreeXZ.x + glbTreeXZ.y) * 0.45, 6.2831853);
  float glbMask = clamp(position.y - 0.20, 0.0, 1.0);
  float glbGust = 0.5 + 0.5 * sin(glbTreeXZ.x * 0.032 + glbTreeXZ.y * 0.024 - uTime * (1.05 + uWind * 1.35));
  float glbWindAmp = 1.0 + uWind * (0.95 + 0.85 * glbGust) + uRain * 0.22;
  float glbSpeed = 1.0 + uWind * 0.55;
  float glbFlutter = sin(uTime * 3.6 * glbSpeed + position.x * 6.5 + position.z * 6.5 + glbPhase) * 0.004 * (0.30 + uWind * 0.90);
  float glbSwayX = (sin(uTime * 1.45 * glbSpeed + glbPhase) * 0.016 + uWind * glbGust * 0.012) * glbWindAmp * glbMask + glbFlutter * glbMask;
  float glbSwayZ = (cos(uTime * 1.18 * glbSpeed + glbPhase * 1.27) * 0.011 + uWind * glbGust * 0.007) * glbWindAmp * glbMask + glbFlutter * 0.65 * glbMask;
  transformed.x += glbSwayX;
  transformed.z += glbSwayZ;
  transformed.y -= abs(glbSwayX) * 0.10;
}`
        );
    }

    if (
      shader.fragmentShader.includes('#include <common>') &&
      !shader.fragmentShader.includes('uniform float uNight;')
    ) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uNight;\nuniform float uWetness;\nuniform float uRain;\nuniform float uAlphaBoost;\nvarying float vTreeH;'
      );

      if (shader.fragmentShader.includes('#include <map_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  vec3 sakuraTint = diffuseColor.rgb;
  #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR_ALPHA )
    sakuraTint *= vColor.rgb;
  #endif
  float pinkness = clamp((sakuraTint.r - sakuraTint.g) * 4.5, 0.0, 1.0);
  float leafLuma = dot(sampledDiffuseColor.rgb, vec3(0.32, 0.56, 0.12));
  vec3 blossomBase = vec3(clamp(0.54 + leafLuma * 0.92, 0.38, 1.08));
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, blossomBase, pinkness);
  // Transmitted skylight lifts the darkest leaf clusters, including the
  // dark pixels left around cut-outs when the atlas is mipmapped.
  vec3 bounce=mix(vec3(.024,.056,.028),vec3(.21,.12,.175),pinkness);
  sampledDiffuseColor.rgb+=bounce*(1.-smoothstep(.06,.42,leafLuma))*(1.-.78*uNight);
  diffuseColor *= sampledDiffuseColor;
#endif
  // Subtle root-base grounding (for single-mesh species like banana_tree) + volumetric crown height shading
  float glbRootAo = mix(0.60, 1.0, smoothstep(0.0, 0.15, vTreeH));
  float glbCrownGrad = mix(0.88, 1.06, smoothstep(0.28, 0.94, vTreeH));
  diffuseColor.rgb *= glbRootAo * glbCrownGrad * (1.0 - uWetness * 0.12);`
        );
      }

      if (shader.fragmentShader.includes('#include <alphatest_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <alphatest_fragment>',
          `// Crisp foliage edge contrast so mipmapped leaf clusters stay sharp instead of muddy
diffuseColor.a = clamp((diffuseColor.a - 0.14) * (uAlphaBoost * 1.18) + 0.14, 0.0, 1.0);
#include <alphatest_fragment>`
        );
      }

      if (shader.fragmentShader.includes('#include <roughnessmap_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (1.0 - uWetness * 0.34), 0.36, 1.0);`
        );
      }

      if (shader.fragmentShader.includes('#include <emissivemap_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `totalEmissiveRadiance += diffuseColor.rgb * (0.17 * (1.0 - uNight * 0.68) * (1.0 - uRain * 0.24) * mix(0.45, 1.0, smoothstep(0.0, 0.18, vTreeH)));
#include <emissivemap_fragment>`
        );
      } else if (shader.fragmentShader.includes('#include <opaque_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `outgoingLight += diffuseColor.rgb * (0.17 * (1.0 - uNight * 0.68) * (1.0 - uRain * 0.24) * mix(0.45, 1.0, smoothstep(0.0, 0.18, vTreeH)));
#include <opaque_fragment>`
        );
      }
    }
  };
  mat.customProgramCacheKey = () => FOLIAGE_CACHE_KEY;
  mat.needsUpdate = true;
}

function patchBarkShader(mat, uTime, uNight, uWetness, uRain, uWind) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uNight = uNight;
    shader.uniforms.uWetness = uWetness;
    shader.uniforms.uRain = uRain;
    shader.uniforms.uWind = uWind;

    if (
      shader.vertexShader.includes('#include <common>') &&
      shader.vertexShader.includes('#include <begin_vertex>') &&
      !shader.vertexShader.includes('varying float vTreeH;')
    ) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;\nuniform float uRain;\nuniform float uWind;\nvarying float vTreeH;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  vTreeH = clamp(position.y, 0.0, 1.0);
  #ifdef USE_INSTANCING
    vec2 glbBarkXZ = vec2(instanceMatrix[3].x + modelMatrix[3].x, instanceMatrix[3].z + modelMatrix[3].z);
  #else
    vec2 glbBarkXZ = vec2(modelMatrix[3].x, modelMatrix[3].z);
  #endif
  float glbPhase = mod((glbBarkXZ.x + glbBarkXZ.y) * 0.45, 6.2831853);
  float glbFlex = clamp(position.y - 0.34, 0.0, 1.0);
  float glbGust = 0.5 + 0.5 * sin(glbBarkXZ.x * 0.032 + glbBarkXZ.y * 0.024 - uTime * (1.05 + uWind * 1.35));
  float glbWindAmp = (uWind * (0.90 + 0.80 * glbGust) + uRain * 0.18) * 0.65;
  float glbSpeed = 1.0 + uWind * 0.55;
  transformed.x += (sin(uTime * 1.45 * glbSpeed + glbPhase) * 0.011 + uWind * glbGust * 0.008) * glbWindAmp * glbFlex;
  transformed.z += (cos(uTime * 1.18 * glbSpeed + glbPhase * 1.27) * 0.008 + uWind * glbGust * 0.005) * glbWindAmp * glbFlex;
}`
        );
    }

    if (
      shader.fragmentShader.includes('#include <common>') &&
      !shader.fragmentShader.includes('uniform float uNight;')
    ) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uNight;\nuniform float uWetness;\nuniform float uRain;\nvarying float vTreeH;'
      );

      if (shader.fragmentShader.includes('#include <map_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  // Root-base ambient occlusion & earthy contact grounding + rain wet-bark darkening
  vec3 glbRootTint = mix(vec3(0.48, 0.45, 0.39), vec3(1.0), smoothstep(0.0, 0.17, vTreeH));
  diffuseColor.rgb += vec3(.038,.024,.022)*(1.-.76*uNight);
  diffuseColor.rgb *= glbRootTint * (1.0 - uWetness * 0.24);`
        );
      }

      if (shader.fragmentShader.includes('#include <roughnessmap_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (1.0 - uWetness * 0.48), 0.26, 1.0);`
        );
      }

      if (shader.fragmentShader.includes('#include <emissivemap_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `totalEmissiveRadiance += diffuseColor.rgb * (0.15 * (1.0 - uNight * 0.68) * (1.0 - uRain * 0.26) * smoothstep(0.0, 0.18, vTreeH));
#include <emissivemap_fragment>`
        );
      } else if (shader.fragmentShader.includes('#include <opaque_fragment>')) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `outgoingLight += diffuseColor.rgb * (0.15 * (1.0 - uNight * 0.68) * (1.0 - uRain * 0.26) * smoothstep(0.0, 0.18, vTreeH));
#include <opaque_fragment>`
        );
      }
    }
  };
  mat.customProgramCacheKey = () => BARK_CACHE_KEY;
  mat.needsUpdate = true;
}

function clonePatchedMaterial(baseMat, tintHex, tmpColor) {
  const cloned = baseMat.clone();
  cloned.onBeforeCompile = baseMat.onBeforeCompile;
  cloned.customProgramCacheKey = baseMat.customProgramCacheKey;
  if (cloned.color && baseMat.color) {
    tmpColor.setHex(sanitizeHex(tintHex, 0xffffff));
    cloned.color.copy(baseMat.color).multiply(tmpColor);
  }
  cloned.needsUpdate = true;
  return cloned;
}

function buildBraidedShimenawaGeometry(THREE, radius, tube) {
  const geo = new THREE.TorusGeometry(radius, tube, 10, 36);
  const pos = geo.attributes.position;
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const majorAngle = Math.atan2(vy, vx);
      const majorR = Math.hypot(vx, vy) || radius;
      const cx = (vx / majorR) * radius;
      const cy = (vy / majorR) * radius;
      const dx = vx - cx;
      const dy = vy - cy;
      const dz = vz;
      const minorAngle = Math.atan2(dz, majorR - radius);
      const twist = 1.0 + 0.14 * Math.sin(majorAngle * 14.0 + minorAngle * 2.0);
      // Slightly fuller at front (+Y in torus space before X-rotation -> +Z in world)
      const swell = 1.0 + 0.18 * Math.max(0, Math.sin(majorAngle));
      const scale = twist * swell;
      pos.setXYZ(i, cx + dx * scale, cy + dy * scale, dz * scale);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

export function createGLBTreeLibrary(ctx = {}) {
  const {
    THREE,
    GLTFLoader,
    renderer = null,
    basePath = './models/trees',
    onReady = null,
    autoLoad = true,
    maxConcurrency = 2,
  } = ctx;

  const cleanBase = String(basePath || './models/trees').replace(/\/+$/, '');
  const hwMaxAniso = renderer?.capabilities?.getMaxAnisotropy?.() || 8;
  const maxAniso = Math.max(1, Math.min(8, hwMaxAniso));

  const uTime = { value: 0 };
  const uNight = { value: 0 };
  const uWetness = { value: 0 };
  const uRain = { value: 0 };
  const uWind = { value: 0 };

  function setWeather(wetness = 0, rain = 0, wind = 0) {
    if (Number.isFinite(wetness)) uWetness.value = Math.max(0, Math.min(1, wetness));
    if (Number.isFinite(rain)) uRain.value = Math.max(0, Math.min(1, rain));
    if (Number.isFinite(wind)) uWind.value = Math.max(0, Math.min(1, wind));
  }

  let manifest = DEFAULT_MANIFEST;
  let loaded = false;
  let disposed = false;

  const speciesMap = new Map();
  const fallingMatCache = new Map();
  const ownedClonedMaterials = new Set();
  const ownedDecorGeos = new Set();
  const ownedDecorMats = new Set();
  const ownedPools = new Set();
  const sanctuaryShides = [];

  const dummy = THREE ? new THREE.Object3D() : null;
  const tmpColor = THREE ? new THREE.Color() : null;

  function calibrateMaterial(key, partName, rawMat, isFoliage, isBark) {
    const mat = rawMat;
    if (!mat) return mat;

    configureTextureAnisotropy(mat, maxAniso, THREE);
    mat.transparent = false;
    mat.depthWrite = true;

    if (isFoliage) {
      mat.side = THREE.DoubleSide;
      if (key === 'banana_tree') {
        mat.alphaTest = 0;
      } else if (key === 'ancient_tree') {
        mat.alphaTest = 0.28;
      } else if (key === 'pine_tree') {
        mat.alphaTest = 0.42;
      } else {
        mat.alphaTest = 0.46;
      }
      mat.roughness = 0.72;
      mat.metalness = 0.0;
      const alphaBoost = key === 'ancient_tree' ? 1.52 : (key === 'pine_tree' ? 1.15 : 1.10);
      patchFoliageShader(mat, uTime, uNight, uWetness, uRain, uWind, alphaBoost);
    } else if (isBark) {
      const isCortex = partName.toLowerCase().includes('cortex');
      mat.roughness = 0.88;
      mat.metalness = 0.0;
      mat.side = THREE.DoubleSide;
      mat.alphaTest = isCortex ? 0.45 : 0;
      if (mat.aoMap && typeof mat.aoMapIntensity === 'number') {
        mat.aoMapIntensity = Math.min(mat.aoMapIntensity, 0.75);
      }
      if (key === 'ancient_tree' && mat.color) {
        mat.color.setRGB(1.45, 1.32, 1.18);
      } else if (DARK_BARK_LIFT_KEYS.has(key) && mat.color) {
        mat.color.setRGB(1.16, 1.10, 1.04);
      }
      patchBarkShader(mat, uTime, uNight, uWetness, uRain, uWind);
    }

    return mat;
  }

  function classifyPart(key, meshName, meta) {
    const foliageNames = Array.isArray(meta?.foliageMeshNames) ? meta.foliageMeshNames : [];
    const barkNames = Array.isArray(meta?.barkMeshNames) ? meta.barkMeshNames : [];
    if (foliageNames.includes(meshName)) {
      return { isFoliage: true, isBark: false };
    }
    if (barkNames.includes(meshName)) {
      return { isFoliage: false, isBark: true };
    }
    const lower = String(meshName || '').toLowerCase();
    const looksFoliage =
      key === 'banana_tree' ||
      lower.includes('leaf') ||
      lower.includes('leaves') ||
      lower.includes('foliage') ||
      lower.includes('canopy') ||
      lower.includes('vine') ||
      lower.includes('twig') ||
      lower.includes('banana');
    return { isFoliage: looksFoliage, isBark: !looksFoliage };
  }

  function extractSpecies(key, gltf, meta) {
    const root = gltf && gltf.scene;
    if (!root) return null;

    root.updateMatrixWorld(true);
    const barkParts = [];
    const foliageParts = [];
    const seenMats = new WeakMap();

    root.traverse((obj) => {
      if (!obj || !obj.isMesh || !obj.geometry) return;

      const partName = obj.name || (obj.parent && obj.parent.name) || 'part';
      const { isFoliage, isBark } = classifyPart(key, partName, meta);

      let geometry = obj.geometry;
      if (!isNearIdentityMatrix(obj.matrixWorld)) {
        geometry = geometry.clone();
        geometry.applyMatrix4(obj.matrixWorld);
      }
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();

      const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      let material = rawMat;
      if (material) {
        // Ensure distinct calibration if a GLB ever shared a material across bark & foliage
        const tag = isFoliage ? 'foliage' : (partName.toLowerCase().includes('cortex') ? 'cortex' : 'bark');
        const prevTag = seenMats.get(material);
        if (prevTag && prevTag !== tag) {
          material = material.clone();
        }
        if (!seenMats.has(material)) {
          calibrateMaterial(key, partName, material, isFoliage, isBark);
          seenMats.set(material, tag);
        }
      }

      const part = {
        name: partName,
        geometry,
        material,
        isFoliage,
        isBark,
      };
      if (isBark) barkParts.push(part);
      else foliageParts.push(part);
    });

    const parts = barkParts.concat(foliageParts);
    if (parts.length === 0) return null;

    const fallback = DEFAULT_MANIFEST.trees[key] || {};
    return {
      key,
      file: meta?.file || fallback.file || `${key}.glb`,
      source: meta?.source || fallback.source || '',
      tris: meta?.tris ?? fallback.tris ?? 0,
      bytes: meta?.bytes ?? fallback.bytes ?? 0,
      origSize: meta?.origSize || fallback.origSize || [1, 1, 1],
      unitFootprintR: meta?.unitFootprintR ?? fallback.unitFootprintR ?? 0.42,
      trunkRadiusUnit: meta?.trunkRadiusUnit ?? fallback.trunkRadiusUnit ?? 0.035,
      parts,
    };
  }

  function resolveSpecies(key, fallbackOrder = null) {
    if (key && speciesMap.has(key)) return speciesMap.get(key);
    if (Array.isArray(fallbackOrder)) {
      for (let i = 0; i < fallbackOrder.length; i++) {
        const sp = speciesMap.get(fallbackOrder[i]);
        if (sp) return sp;
      }
    }
    if (speciesMap.has('lowpoly_a')) return speciesMap.get('lowpoly_a');
    for (const sp of speciesMap.values()) return sp;
    return null;
  }

  async function fetchManifest() {
    const url = `${cleanBase}/manifest.json`;
    try {
      if (typeof fetch !== 'function') return DEFAULT_MANIFEST;
      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`[glb_trees] manifest.json HTTP ${res.status}, using defaults`);
        return DEFAULT_MANIFEST;
      }
      const parsed = await res.json();
      if (parsed && parsed.trees && typeof parsed.trees === 'object') {
        return parsed;
      }
      console.warn('[glb_trees] manifest.json invalid schema, using defaults');
      return DEFAULT_MANIFEST;
    } catch (err) {
      console.warn('[glb_trees] Failed to fetch manifest.json, using defaults:', err);
      return DEFAULT_MANIFEST;
    }
  }

  async function loadSingleGLB(key, fileName, retries = 2) {
    const url = `${cleanBase}/${fileName}`;
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (disposed) return { key, gltf: null, error: null };
      try {
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(url);
        return { key, gltf, error: null };
      } catch (err) {
        lastErr = err;
        const msg = String(err && err.message || err || '');
        if (/404|not found/i.test(msg) || attempt >= retries) break;
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
    console.warn(`[glb_trees] Failed to load ${url}:`, lastErr);
    return { key, gltf: null, error: lastErr };
  }

  function isReady() {
    return loaded && !disposed && speciesMap.size > 0;
  }

  function getManifest() {
    return manifest;
  }

  function getSpecies(key) {
    return speciesMap.get(key) || null;
  }

  function getSpeciesKeys() {
    return TREE_SPECIES_KEYS.filter((k) => speciesMap.has(k));
  }

  function buildChunkTrees(chunk, ox, oz, placements, opts = {}) {
    const meshes = [];
    const casters = [];
    const entries = [];

    if (!isReady() || !Array.isArray(placements) || placements.length === 0) {
      return { meshes, casters, entries };
    }

    const grouped = new Map();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      if (!p) continue;
      const sp = resolveSpecies(p.kind);
      if (!sp) continue;
      let list = grouped.get(sp.key);
      if (!list) {
        list = [];
        grouped.set(sp.key, list);
      }
      list.push(p);
    }

    const treeCols = Array.isArray(opts.treeCols) ? opts.treeCols : null;
    const whiteHex = 0xffffff;

    for (const [kind, list] of grouped.entries()) {
      if (list.length === 0) continue;
      const species = speciesMap.get(kind);
      if (!species || species.parts.length === 0) continue;

      const count = list.length;
      const partMeshes = [];

      for (let pi = 0; pi < species.parts.length; pi++) {
        const part = species.parts[pi];
        const im = new THREE.InstancedMesh(part.geometry, part.material, count);
        im.name = `glb_tree_${kind}_${part.name}`;
        im.userData.isGLBTree = true;
        im.userData.sharedGLB = true;
        im.userData.treeKind = kind;
        im.userData.partName = part.name;
        im.userData.isFoliage = part.isFoliage;
        im.userData.isBark = part.isBark;
        im.castShadow = true;
        im.receiveShadow = true;
        im.frustumCulled = true;
        partMeshes.push(im);
      }

      const trunkMesh = partMeshes[0] || null;
      const canopyMesh = partMeshes[partMeshes.length - 1] || null;

      for (let i = 0; i < count; i++) {
        const p = list[i];
        const lx = p.x - ox;
        const lz = p.z - oz;
        const h = Number.isFinite(p.h) && p.h > 0 ? p.h : 10.0;
        const wScale = Number.isFinite(p.wScale) && p.wScale > 0 ? p.wScale : 1;
        const ry = Number.isFinite(p.ry) ? p.ry : 0;
        const tiltX = Number.isFinite(p.tiltX) ? p.tiltX : 0;
        const tiltZ = Number.isFinite(p.tiltZ) ? p.tiltZ : 0;
        const tintHex = sanitizeHex(p.tintHex, whiteHex);

        dummy.position.set(lx, p.y - CHUNK_TRUNK_SINK_Y, lz);
        dummy.rotation.set(tiltX, ry, tiltZ);
        dummy.scale.set(h * wScale, h, h * wScale);
        dummy.updateMatrix();

        for (let pi = 0; pi < species.parts.length; pi++) {
          const part = species.parts[pi];
          const im = partMeshes[pi];
          im.setMatrixAt(i, dummy.matrix);
          if (part.isFoliage) {
            im.setColorAt(i, tmpColor.setHex(tintHex));
          } else {
            im.setColorAt(i, tmpColor.setHex(whiteHex));
          }
        }

        const trunkColR = Math.max(0.34, Math.min(1.45, h * species.trunkRadiusUnit * 1.18));
        let colIdx = -1;
        if (treeCols) {
          colIdx = treeCols.length;
          treeCols.push(p.x, p.z, trunkColR);
        }

        entries.push({
          kind,
          wx: p.x,
          wy: p.y,
          wz: p.z,
          lx,
          lz,
          s: h,
          ry,
          tiltX,
          tiltZ,
          wScale,
          tintHex,
          colIdx,
          trunkR: trunkColR,
          parts: partMeshes,
          trunkMesh,
          canopyMesh,
          idx: i,
        });
      }

      for (let pi = 0; pi < partMeshes.length; pi++) {
        const im = partMeshes[pi];
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingBox();
        im.computeBoundingSphere();
        if (im.boundingSphere) {
          // Small margin so wind sway never pops at frustum edges
          im.boundingSphere.radius += 0.65;
        }
        if (chunk) chunk.add(im);
        meshes.push(im);
        casters.push(im);
      }
    }

    return { meshes, casters, entries };
  }

  function buildSanctuaryTree(x, y, z, height = 20.0, opts = {}) {
    const h = Number.isFinite(height) && height > 0 ? height : 20.0;
    const colliderR = Math.max(1.15, h * 0.058);
    const group = new THREE.Group();
    group.name = 'sanctuary_sacred_tree';
    group.position.set(x, y - SANCTUARY_TRUNK_SINK_Y, z);
    if (Number.isFinite(opts.ry)) group.rotation.y = opts.ry;
    group.userData.dynamic = true;
    group.userData.isGLBTree = true;
    group.userData.sharedGLB = true;

    const species = resolveSpecies('ancient_tree', ['ancient_tree', 'realistic_tree', 'lowpoly_a']);
    if (!species) {
      return { group, colliderR };
    }

    group.userData.treeKind = species.key;
    const tintHex = sanitizeHex(opts.tintHex, 0xffa6cf);

    for (let i = 0; i < species.parts.length; i++) {
      const part = species.parts[i];
      let mat = part.material;
      if (part.isFoliage && mat) {
        mat = clonePatchedMaterial(mat, tintHex, tmpColor);
        if (species.key === 'ancient_tree') {
          mat.alphaTest = 0.24;
        }
        ownedClonedMaterials.add(mat);
      }
      const mesh = new THREE.Mesh(part.geometry, mat);
      mesh.name = `sanctuary_${part.name}`;
      mesh.scale.setScalar(h);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.isGLBTree = true;
      mesh.userData.sharedGLB = true;
      mesh.userData.treeKind = species.key;
      mesh.userData.isFoliage = part.isFoliage;
      mesh.userData.isBark = part.isBark;
      group.add(mesh);
    }

    // Braided golden-straw sacred shimenawa rope around trunk
    const ropeR = h * 0.068;
    const ropeTube = h * 0.015;
    const ropeY = h * 0.145;

    const ropeGeo = buildBraidedShimenawaGeometry(THREE, ropeR, ropeTube);
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0xf2d282,
      roughness: 0.80,
      metalness: 0.0,
      emissive: 0x3b2a08,
      emissiveIntensity: 0.26,
    });
    ownedDecorGeos.add(ropeGeo);
    ownedDecorMats.add(ropeMat);

    const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
    ropeMesh.name = 'sanctuary_shimenawa';
    ropeMesh.position.set(0, ropeY, 0);
    ropeMesh.rotation.x = Math.PI / 2;
    ropeMesh.castShadow = false;
    ropeMesh.receiveShadow = true;
    ropeMesh.userData.sharedGLB = true;
    ropeMesh.userData.dynamic = true;
    group.add(ropeMesh);

    // 4 fluttering white paper shide (gohei) strips hanging around the rope
    const segW = h * 0.014;
    const segH = h * 0.022;
    const segT = Math.max(0.014, h * 0.0016);
    const shideGeo = new THREE.BoxGeometry(segW, segH, segT);
    const shideMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf2,
      roughness: 0.70,
      metalness: 0.0,
      emissive: 0x2e2924,
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    });
    ownedDecorGeos.add(shideGeo);
    ownedDecorMats.add(shideMat);

    const shideCount = 4;
    for (let k = 0; k < shideCount; k++) {
      const ang = k * (Math.PI * 0.5) + 0.32;
      const hangR = ropeR + ropeTube * 0.96;
      const sg = new THREE.Group();
      sg.name = `sanctuary_shide_${k}`;
      sg.position.set(Math.sin(ang) * hangR, ropeY - ropeTube * 0.35, Math.cos(ang) * hangR);
      sg.rotation.y = ang;
      sg.userData.dynamic = true;
      sg.userData.sharedGLB = true;

      const s1 = new THREE.Mesh(shideGeo, shideMat);
      s1.position.set(0, -segH * 0.52, 0);
      s1.rotation.z = 0.22;
      s1.castShadow = false;
      s1.userData.sharedGLB = true;
      sg.add(s1);

      const s2 = new THREE.Mesh(shideGeo, shideMat);
      s2.position.set(segW * 0.38, -segH * 1.32, 0);
      s2.rotation.z = -0.24;
      s2.castShadow = false;
      s2.userData.sharedGLB = true;
      sg.add(s2);

      const s3 = new THREE.Mesh(shideGeo, shideMat);
      s3.position.set(-segW * 0.14, -segH * 2.12, 0);
      s3.rotation.z = 0.18;
      s3.scale.set(0.88, 0.88, 1.0);
      s3.castShadow = false;
      s3.userData.sharedGLB = true;
      sg.add(s3);

      group.add(sg);
      sanctuaryShides.push({ group: sg, phase: k * 1.45 });
    }

    return { group, colliderR };
  }

  function getCachedFoliageMaterial(speciesKey, part, hex) {
    if (!part.material || hex === 0xffffff) return part.material;
    const cacheKey = `${speciesKey}:${part.name}:${hex.toString(16)}`;
    let cached = fallingMatCache.get(cacheKey);
    if (!cached) {
      cached = clonePatchedMaterial(part.material, hex, tmpColor);
      fallingMatCache.set(cacheKey, cached);
    }
    return cached;
  }

  function getFallingTemplate(kind, tintHex = 0xffffff) {
    const group = new THREE.Group();
    group.userData.isGLBTree = true;
    group.userData.sharedGLB = true;

    const species = resolveSpecies(kind);
    if (!species) return group;

    const hex = sanitizeHex(tintHex, 0xffffff);
    group.name = `falling_glb_tree_${species.key}`;
    group.userData.treeKind = species.key;

    for (let i = 0; i < species.parts.length; i++) {
      const part = species.parts[i];
      const mat = part.isFoliage
        ? getCachedFoliageMaterial(species.key, part, hex)
        : part.material;
      const mesh = new THREE.Mesh(part.geometry, mat);
      mesh.name = part.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.sharedGLB = true;
      mesh.userData.isGLBTree = true;
      mesh.userData.treeKind = species.key;
      mesh.userData.isFoliage = part.isFoliage;
      mesh.userData.isBark = part.isBark;
      group.add(mesh);
    }

    return group;
  }

  function disposeFallingGroup(group) {
    if (!group) return;
    if (group.parent) group.parent.remove(group);
    while (group.children.length > 0) {
      group.remove(group.children[group.children.length - 1]);
    }
  }

  function createCityTreeMeshes(maxCount = 1200, speciesKey = 'lowpoly_a') {
    const species = resolveSpecies(speciesKey);
    const parts = [];
    const foliageMeshes = [];
    const barkMeshes = [];

    if (!species) {
      return { speciesKey, parts, foliageMeshes, barkMeshes };
    }

    const cap = Math.max(1, Math.floor(Number.isFinite(maxCount) ? maxCount : 1200));
    for (let i = 0; i < species.parts.length; i++) {
      const part = species.parts[i];
      const im = new THREE.InstancedMesh(part.geometry, part.material, cap);
      im.name = `city_glb_tree_${species.key}_${part.name}`;
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      im.userData.sharedGLB = true;
      im.userData.isGLBTree = true;
      im.userData.treeKind = species.key;
      im.userData.partName = part.name;
      im.userData.isFoliage = part.isFoliage;
      im.userData.isBark = part.isBark;
      parts.push(im);
      if (part.isFoliage) foliageMeshes.push(im);
      if (part.isBark) barkMeshes.push(im);
    }

    return {
      speciesKey: species.key,
      parts,
      foliageMeshes,
      barkMeshes,
    };
  }

  function createWorldTreePool(scene, opts = {}) {
    // Tighten near shadow-casting ring (<60m, aligned to ±46m directional sun shadow frustum)
    // and step distant heavy trees smoothly to lowpoly_b while culling smoothly inside fog (<=210m).
    const nearDist = Math.min(48, Number.isFinite(opts.nearDist) ? opts.nearDist : 48);
    const farDist = Math.min(172, Math.min(210, Number.isFinite(opts.farDist) ? opts.farDist : 172));
    const realisticLodDist = Math.min(46, Number.isFinite(opts.realisticLodDist) ? opts.realisticLodDist : 46);
    const ancientLodDist = Math.min(62, Number.isFinite(opts.ancientLodDist) ? opts.ancientLodDist : 62);
    const bananaLodDist = Math.min(44, Number.isFinite(opts.bananaLodDist) ? opts.bananaLodDist : 44);
    const farProxyDist = Math.min(72, Number.isFinite(opts.farProxyDist) ? opts.farProxyDist : 72);
    const bananaMaxDist = Math.max(bananaLodDist + 24, Math.min(100, Number.isFinite(opts.bananaMaxDist) ? opts.bananaMaxDist : 85));
    const lodHysteresis = 6;
    const maxNear = Math.max(1, Math.floor(Number.isFinite(opts.maxNear) ? opts.maxNear : 180));
    const maxFar = Math.max(1, Math.floor(Number.isFinite(opts.maxFar) ? opts.maxFar : 640));

    const group = new THREE.Group();
    group.name = 'glb_world_tree_pool';
    group.userData.isGLBTree = true;
    group.userData.sharedGLB = true;
    group.userData.isWorldTreePool = true;

    const poolSpecies = new Map();
    const allPoolMeshes = [];
    let poolDisposed = false;
    let hasSynced = false;
    let lastSyncX = 1e9;
    let lastSyncZ = 1e9;
    let lastChunkCount = -1;
    const view = new THREE.Frustum();
    const viewProjection = new THREE.Matrix4();
    const lastEye = new THREE.Vector3();
    const lastRotation = new THREE.Quaternion();
    const crown = new THREE.Vector3();
    let lastLensX = 0, lastLensY = 0, usedCamera = false, lastEconomy = false;

    const lastStats = {
      drawCalls: 0,
      activeInstances: 0,
      nearCount: 0,
      farCount: 0,
      bySpecies: {},
      trianglesEstimate: 0,
    };

    const makeTier = (species, tierName, cap, castShadow) => {
      const parts = [];
      const partMeta = species.parts;
      for (let pi = 0; pi < partMeta.length; pi++) {
        const part = partMeta[pi];
        const im = new THREE.InstancedMesh(part.geometry, part.material, cap);
        im.name = `glb_pool_${tierName}_${species.key}_${part.name}`;
        im.castShadow = castShadow;
        im.receiveShadow = true;
        im.frustumCulled = false;
        // Pre-initialize instanceColor attribute so shader variant stays warm from frame 0
        im.setColorAt(0, tmpColor.setHex(0xffffff));
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.count = 0;
        im.visible = false;
        im.userData.isGLBTree = true;
        im.userData.sharedGLB = true;
        im.userData.isWorldTreePool = true;
        im.userData.treeKind = species.key;
        im.userData.partName = part.name;
        im.userData.isFoliage = part.isFoliage;
        im.userData.isBark = part.isBark;
        im.userData.tier = tierName;
        group.add(im);
        parts.push(im);
        allPoolMeshes.push(im);
      }
      return { count: 0, max: cap, parts, partMeta };
    };

    for (const key of TREE_SPECIES_KEYS) {
      const species = speciesMap.get(key);
      if (!species || species.parts.length === 0) continue;
      poolSpecies.set(key, {
        species,
        near: makeTier(species, 'near', maxNear, true),
        far: makeTier(species, 'far', maxFar, false),
      });
    }

    if (scene && typeof scene.add === 'function') {
      scene.add(group);
    }

    function resolvePoolBucket(kind) {
      if (kind && poolSpecies.has(kind)) return poolSpecies.get(kind);
      if (poolSpecies.has('lowpoly_a')) return poolSpecies.get('lowpoly_a');
      for (const b of poolSpecies.values()) return b;
      return null;
    }

    function sync(chunks, playerPos, force = false, camera = null, economy = false) {
      if (poolDisposed || disposed || !isReady() || !chunks || !playerPos) return false;
      const px = playerPos.x;
      const pz = playerPos.z;
      if (!Number.isFinite(px) || !Number.isFinite(pz)) return false;

      const chunkCount = typeof chunks.size === 'number'
        ? chunks.size
        : (Array.isArray(chunks) ? chunks.length : -1);
      const lens = camera?.projectionMatrix.elements;
      if (!force && hasSynced && usedCamera === !!camera && economy === lastEconomy && chunkCount === lastChunkCount) {
        const dx = px - lastSyncX;
        const dz = pz - lastSyncZ;
        // Skip per-frame 121-chunk scan if player moved <5m, chunk count unchanged, and view turned <14.5 deg
        const sameView = !camera || (
          lastEye.distanceToSquared(camera.position) < 25 &&
          Math.abs(lastRotation.dot(camera.quaternion)) > 0.992 &&
          Math.abs(lastLensX - lens[0]) < 0.04 && Math.abs(lastLensY - lens[5]) < 0.04
        );
        if (sameView && dx * dx + dz * dz < 25) return false;
      }
      usedCamera = !!camera;
      lastEconomy = economy;
      lastChunkCount = chunkCount;
      const shadowRange = economy ? Math.min(nearDist, 22) : nearDist;
      const visibleRange = economy ? Math.min(farDist, 135) : farDist;
      const proxyRange = economy ? Math.min(farProxyDist, 56) : farProxyDist;
      const realisticRange = economy ? Math.min(realisticLodDist, 28) : realisticLodDist;
      const ancientRange = economy ? Math.min(ancientLodDist, 38) : ancientLodDist;
      const bananaRange = economy ? Math.min(bananaLodDist, 34) : bananaLodDist;
      if (camera) {
        camera.updateMatrixWorld();
        view.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        lastEye.copy(camera.position);
        lastRotation.copy(camera.quaternion);
        lastLensX = lens[0];
        lastLensY = lens[5];
      }

      lastSyncX = px;
      lastSyncZ = pz;
      hasSynced = true;

      for (const spBucket of poolSpecies.values()) {
        spBucket.near.count = 0;
        spBucket.far.count = 0;
      }

      const hasLowpolyLod = poolSpecies.has('lowpoly_a');
      const hasFarProxyLod = poolSpecies.has('lowpoly_b');
      const whiteHex = 0xffffff;
      const chunkSkipR = visibleRange + 92;
      const iter = typeof chunks.values === 'function' ? chunks.values() : chunks;

      for (const ch of iter) {
        const list = ch && ch.userData && ch.userData.treeList;
        if (!Array.isArray(list) || list.length === 0) continue;

        // O(1) chunk-level rejection: 64x64 chunk max span is 90.5m from any tree inside it
        const first = list[0];
        if (first && (Math.abs(first.wx - px) > chunkSkipR || Math.abs(first.wz - pz) > chunkSkipR)) {
          continue;
        }

        for (let i = 0; i < list.length; i++) {
          const entry = list[i];
          if (!entry) continue;

          if (entry.chopped === true || entry.felled === true) {
            entry.parts = null;
            entry.trunkMesh = null;
            entry.canopyMesh = null;
            entry.tm = null;
            entry.lm = null;
            entry.idx = -1;
            continue;
          }

          const d = Math.hypot(entry.wx - px, entry.wz - pz);
          // Keep nearby casters and choppable trees even when behind the camera.
          let outside = false;
          if (camera && d > shadowRange) {
            const height = entry.s || 10;
            crown.set(entry.wx, entry.wy + height * 0.5, entry.wz);
            const padding = height * 0.70 * Math.max(1, entry.wScale || 1) + 5.5 + 0.22 * lastEye.distanceTo(crown);
            for (const plane of view.planes) {
              if (plane.distanceToPoint(crown) < -padding) { outside = true; break; }
            }
          }
          if (outside || d > visibleRange || (entry.kind === 'banana_tree' && d > bananaMaxDist)) {
            entry.parts = null;
            entry.trunkMesh = null;
            entry.canopyMesh = null;
            entry.tm = null;
            entry.lm = null;
            entry.idx = -1;
            continue;
          }

          // Smooth multi-tier distance LOD-swapping with hysteresis so nearby hero trees stay 100% lush
          // while distant heavy trees (>130m ancient, >85m banana, >95m realistic, >135m far horizon) drop 75–92% tris.
          let renderKind = entry.kind;
          let lodWScaleMul = 1.0;
          let lodHScaleMul = 1.0;
          const prevLod = entry._lodLevel || 0; // 0 = hero, 1 = lowpoly_a, 2 = lowpoly_b
          let nextLod = 0;

          if (entry.kind === 'ancient_tree' && (hasFarProxyLod || hasLowpolyLod)) {
            const swap = prevLod >= 2 ? d > ancientRange - lodHysteresis : d > ancientRange;
            if (swap) {
              nextLod = hasFarProxyLod ? 2 : 1;
              renderKind = hasFarProxyLod ? 'lowpoly_b' : 'lowpoly_a';
              lodWScaleMul = hasFarProxyLod ? 1.38 : 1.18;
              lodHScaleMul = 0.96;
            }
          } else if (entry.kind === 'banana_tree' && (hasLowpolyLod || hasFarProxyLod)) {
            const swap = prevLod >= 1 ? d > bananaRange - lodHysteresis : d > bananaRange;
            if (swap) {
              nextLod = hasLowpolyLod ? 1 : 2;
              renderKind = hasLowpolyLod ? 'lowpoly_a' : 'lowpoly_b';
              lodWScaleMul = hasLowpolyLod ? 1.06 : 1.24;
              lodHScaleMul = 0.94;
            }
          } else if (entry.kind === 'realistic_tree' && (hasLowpolyLod || hasFarProxyLod)) {
            const farSwap = hasFarProxyLod && (prevLod >= 2 ? d > proxyRange - lodHysteresis : d > proxyRange);
            const midSwap = !farSwap && hasLowpolyLod && (prevLod >= 1 ? d > realisticRange - lodHysteresis : d > realisticRange);
            if (farSwap) {
              nextLod = 2;
              renderKind = 'lowpoly_b';
              lodWScaleMul = 1.32;
              lodHScaleMul = 0.97;
            } else if (midSwap) {
              nextLod = 1;
              renderKind = 'lowpoly_a';
              lodWScaleMul = 1.08;
              lodHScaleMul = 0.98;
            }
          } else if (entry.kind === 'pine_tree' && hasFarProxyLod) {
            const farSwap = prevLod >= 2 ? d > proxyRange - lodHysteresis : d > proxyRange;
            if (farSwap) {
              nextLod = 2;
              renderKind = 'lowpoly_b';
              lodWScaleMul = 1.08;
              lodHScaleMul = 1.0;
            }
          } else if (entry.kind === 'lowpoly_a' && hasFarProxyLod) {
            const farSwap = prevLod >= 2 ? d > proxyRange + 5 - lodHysteresis : d > proxyRange + 5;
            if (farSwap) {
              nextLod = 2;
              renderKind = 'lowpoly_b';
              lodWScaleMul = 1.24;
              lodHScaleMul = 0.98;
            }
          }
          entry._lodLevel = nextLod;

          const spBucket = resolvePoolBucket(renderKind);
          if (!spBucket) {
            entry.parts = null;
            entry.trunkMesh = null;
            entry.canopyMesh = null;
            entry.tm = null;
            entry.lm = null;
            entry.idx = -1;
            continue;
          }

          let tier = d <= shadowRange ? spBucket.near : spBucket.far;
          if (tier.count >= tier.max) {
            if (tier === spBucket.near && spBucket.far.count < spBucket.far.max) {
              tier = spBucket.far;
            } else {
              entry.parts = null;
              entry.trunkMesh = null;
              entry.canopyMesh = null;
              entry.tm = null;
              entry.lm = null;
              entry.idx = -1;
              continue;
            }
          }

          const slot = tier.count++;
          const h = (Number.isFinite(entry.s) && entry.s > 0 ? entry.s : 10.0) * lodHScaleMul;
          const wScale = (Number.isFinite(entry.wScale) && entry.wScale > 0 ? entry.wScale : 1) * lodWScaleMul;
          const ry = Number.isFinite(entry.ry) ? entry.ry : 0;
          const tiltX = Number.isFinite(entry.tiltX) ? entry.tiltX : 0;
          const tiltZ = Number.isFinite(entry.tiltZ) ? entry.tiltZ : 0;
          const tintHex = sanitizeHex(entry.tintHex, whiteHex);

          dummy.position.set(entry.wx, entry.wy - CHUNK_TRUNK_SINK_Y, entry.wz);
          dummy.rotation.set(tiltX, ry, tiltZ);
          dummy.scale.set(h * wScale, h, h * wScale);
          dummy.updateMatrix();

          const tierParts = tier.parts;
          const partMeta = tier.partMeta;
          for (let pi = 0; pi < partMeta.length; pi++) {
            const im = tierParts[pi];
            im.setMatrixAt(slot, dummy.matrix);
            if (partMeta[pi].isFoliage) {
              im.setColorAt(slot, tmpColor.setHex(tintHex));
            } else {
              im.setColorAt(slot, tmpColor.setHex(whiteHex));
            }
          }

          const trunkMesh = tierParts[0] || null;
          const canopyMesh = tierParts[tierParts.length - 1] || null;
          entry.parts = tierParts;
          entry.trunkMesh = trunkMesh;
          entry.canopyMesh = canopyMesh;
          entry.tm = trunkMesh;
          entry.lm = canopyMesh;
          entry.idx = slot;
          entry.isWorldSpace = true;
        }
      }

      let drawCalls = 0;
      let activeInstances = 0;
      let nearCount = 0;
      let farCount = 0;
      let trianglesEstimate = 0;
      const bySpecies = {};

      for (const [key, spBucket] of poolSpecies.entries()) {
        const spTris = spBucket.species.tris || 0;
        let spTotal = 0;
        for (let ti = 0; ti < 2; ti++) {
          const tier = ti === 0 ? spBucket.near : spBucket.far;
          const used = tier.count;
          const vis = used > 0;
          for (let pi = 0; pi < tier.parts.length; pi++) {
            const im = tier.parts[pi];
            im.count = used;
            im.visible = vis;
            if (vis) {
              im.instanceMatrix.clearUpdateRanges();
              im.instanceMatrix.addUpdateRange(0, used * 16);
              im.instanceMatrix.needsUpdate = true;
              if (im.instanceColor) {
                im.instanceColor.clearUpdateRanges();
                im.instanceColor.addUpdateRange(0, used * 3);
                im.instanceColor.needsUpdate = true;
              }
              drawCalls++;
            }
          }
          if (vis) {
            activeInstances += used;
            spTotal += used;
            if (ti === 0) nearCount += used;
            else farCount += used;
            trianglesEstimate += used * spTris;
          }
        }
        if (spTotal > 0) bySpecies[key] = spTotal;
      }

      lastStats.drawCalls = drawCalls;
      lastStats.activeInstances = activeInstances;
      lastStats.nearCount = nearCount;
      lastStats.farCount = farCount;
      lastStats.bySpecies = bySpecies;
      lastStats.trianglesEstimate = trianglesEstimate;
      return true;
    }

    function getPoolStats() {
      return {
        drawCalls: lastStats.drawCalls,
        activeInstances: lastStats.activeInstances,
        nearCount: lastStats.nearCount,
        farCount: lastStats.farCount,
        bySpecies: Object.assign({}, lastStats.bySpecies),
        trianglesEstimate: lastStats.trianglesEstimate,
      };
    }

    function disposePool() {
      if (poolDisposed) return;
      poolDisposed = true;
      if (group.parent) group.parent.remove(group);
      for (let i = 0; i < allPoolMeshes.length; i++) {
        const im = allPoolMeshes[i];
        if (im && typeof im.dispose === 'function') im.dispose();
      }
      while (group.children.length > 0) {
        group.remove(group.children[group.children.length - 1]);
      }
      allPoolMeshes.length = 0;
      poolSpecies.clear();
      ownedPools.delete(poolApi);
    }

    const poolApi = {
      group,
      sync,
      setWeather,
      getStats: getPoolStats,
      dispose: disposePool,
    };
    ownedPools.add(poolApi);
    return poolApi;
  }

  function update(dt = 0, t = 0, night = 0) {
    if (disposed) return;
    if (Number.isFinite(t)) {
      uTime.value = t;
    } else if (Number.isFinite(dt)) {
      uTime.value += dt;
    }
    if (Number.isFinite(night)) {
      uNight.value = Math.max(0, Math.min(1, night));
    }
    if (sanctuaryShides.length > 0) {
      const time = uTime.value;
      const windBoost = 1 + uWind.value * 1.15;
      for (let i = 0; i < sanctuaryShides.length; i++) {
        const s = sanctuaryShides[i];
        if (!s || !s.group) continue;
        s.group.rotation.z = Math.sin(time * (2.15 + uWind.value * 1.35) + s.phase) * 0.14 * windBoost;
        s.group.rotation.x = Math.cos(time * (1.65 + uWind.value * 1.05) + s.phase * 0.7) * 0.08 * windBoost;
      }
    }
  }

  function getStats() {
    const species = {};
    let totalBytes = 0;
    for (const key of TREE_SPECIES_KEYS) {
      const sp = speciesMap.get(key);
      if (!sp) continue;
      species[key] = {
        file: sp.file,
        source: sp.source,
        tris: sp.tris,
        meshes: sp.parts.length,
        bytes: sp.bytes,
        unitFootprintR: sp.unitFootprintR,
        trunkRadiusUnit: sp.trunkRadiusUnit,
      };
      totalBytes += sp.bytes || 0;
    }
    return {
      ready: isReady(),
      loadedCount: speciesMap.size,
      species,
      totalBytes,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    loaded = false;

    for (const pool of Array.from(ownedPools)) {
      if (pool && typeof pool.dispose === 'function') pool.dispose();
    }
    ownedPools.clear();

    const geos = new Set();
    const mats = new Set();
    const texs = new Set();

    const collectMat = (m) => {
      if (!m) return;
      mats.add(m);
      for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
        const tex = m[TEXTURE_SLOTS[i]];
        if (tex && tex.isTexture) texs.add(tex);
      }
    };

    for (const sp of speciesMap.values()) {
      for (let i = 0; i < sp.parts.length; i++) {
        const p = sp.parts[i];
        if (p.geometry) geos.add(p.geometry);
        collectMat(p.material);
      }
    }
    for (const m of fallingMatCache.values()) collectMat(m);
    for (const m of ownedClonedMaterials) collectMat(m);
    for (const m of ownedDecorMats) collectMat(m);
    for (const g of ownedDecorGeos) geos.add(g);

    for (const g of geos) {
      if (typeof g.dispose === 'function') g.dispose();
    }
    for (const tex of texs) {
      if (typeof tex.dispose === 'function') tex.dispose();
    }
    for (const m of mats) {
      if (typeof m.dispose === 'function') m.dispose();
    }

    speciesMap.clear();
    fallingMatCache.clear();
    ownedClonedMaterials.clear();
    ownedDecorGeos.clear();
    ownedDecorMats.clear();
    sanctuaryShides.length = 0;
  }

  let resolveReady, rejectReady;
  let loadStarted = false;
  let loadPromise = null;
  const readyPromise = new Promise((res, rej) => {
    resolveReady = res;
    rejectReady = rej;
  });

  async function runLoadAll() {
    if (!THREE || !GLTFLoader) {
      throw new Error('[glb_trees] Missing required THREE or GLTFLoader in ctx');
    }

    const loadedManifest = await fetchManifest();
    if (disposed) return api;
    manifest = loadedManifest || DEFAULT_MANIFEST;

    // Load the 6 GLBs with low concurrency (default max 2) + yield between finishes
    // to prevent HTTP/2 connection resets and main-thread hitches.
    const concurrency = Math.max(1, Math.min(4, maxConcurrency | 0 || 2));
    const queue = TREE_SPECIES_KEYS.slice();
    const results = [];
    async function worker() {
      while (queue.length > 0 && !disposed) {
        const key = queue.shift();
        const meta = manifest.trees?.[key] || DEFAULT_MANIFEST.trees[key];
        const file = meta?.file || DEFAULT_MANIFEST.trees[key]?.file || `${key}.glb`;
        const res = await loadSingleGLB(key, file, 2);
        results.push(res);
        // Yield a frame so GPU texture/geometry uploads never freeze the main thread
        await new Promise((r) => setTimeout(r, 16));
      }
    }
    const workers = [];
    for (let i = 0; i < Math.min(concurrency, TREE_SPECIES_KEYS.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
    if (disposed) return api;

    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      const meta = manifest.trees?.[res.key] || DEFAULT_MANIFEST.trees[res.key];
      const gltf = res.gltf;
      if (!gltf) continue;
      const extracted = extractSpecies(res.key, gltf, meta);
      if (extracted) {
        speciesMap.set(res.key, extracted);
      } else {
        console.warn(`[glb_trees] No meshes extracted from ${res.key}`);
      }
    }

    if (disposed) {
      // Clean up any loaded GPU resources if dispose() was called mid-load
      disposed = false;
      dispose();
      return api;
    }

    if (speciesMap.size === 0) {
      throw new Error('[glb_trees] Failed to load any GLB tree species (0/6 loaded)');
    }

    loaded = true;
    if (typeof onReady === 'function') {
      try {
        onReady(api);
      } catch (err) {
        console.warn('[glb_trees] onReady callback error:', err);
      }
    }
    return api;
  }

  function startLoading() {
    if (loadStarted) return loadPromise || readyPromise;
    loadStarted = true;
    loadPromise = runLoadAll().then(
      (res) => { resolveReady(res); return res; },
      (err) => { rejectReady(err); throw err; }
    );
    return loadPromise;
  }

  const api = {
    ready: readyPromise,
    startLoading,
    isLoading: () => loadStarted && !loaded && !disposed,
    isReady,
    getManifest,
    getSpecies,
    getSpeciesKeys,
    buildChunkTrees,
    buildSanctuaryTree,
    getFallingTemplate,
    disposeFallingGroup,
    createCityTreeMeshes,
    createWorldTreePool,
    setWeather,
    update,
    getStats,
    dispose,
  };

  if (autoLoad) {
    startLoading();
  }

  return api;
}
