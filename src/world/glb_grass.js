import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { grassSurface } from './grass_surface.js';
export { grassSurface };

// Bake gentle root-base ambient occlusion, inner-clump depth & sunlit tip tint into
// vertex colors so every grass tuft grounds naturally into the terrain splatting.
function bakeGrassVertexShading(geometry, name) {
  const pos = geometry.attributes.position;
  if (!pos || pos.count === 0) return;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const minY = Math.max(-0.02, bb ? bb.min.y : 0);
  const maxY = bb && bb.max.y > minY + 0.05 ? bb.max.y : minY + 0.5;
  const invH = 1 / (maxY - minY);
  const maxR = Math.max(0.18, bb ? Math.hypot(Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)), Math.max(Math.abs(bb.min.z), Math.abs(bb.max.z))) : 0.32);

  // Linear RGB base/mid/tip profile per grass species
  const tipR = name === 'wild' ? 1.07 : name === 'meadow' ? 1.05 : 0.98;
  const tipG = name === 'wild' ? 1.03 : name === 'meadow' ? 1.05 : 1.03;
  const tipB = name === 'wild' ? 0.84 : name === 'meadow' ? 0.97 : 0.92;

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hRaw = Math.max(0, Math.min(1, (y - minY) * invH));
    const hSmooth = hRaw * hRaw * (3 - 2 * hRaw);
    const rFrac = Math.min(1, Math.hypot(x, z) / maxR);
    // Inner base gets subtle earth-contact AO; outer tips catch warm sun
    const radial = 0.90 + 0.13 * rFrac;
    const baseShade = 0.66 + 0.34 * hSmooth;
    const tipBlend = Math.max(0, Math.min(1, (hRaw - 0.42) / 0.58));
    const r = (baseShade * (1 - tipBlend) + tipR * tipBlend) * radial * (0.94 + 0.06 * hSmooth);
    const g = (baseShade * (1 - tipBlend) + tipG * tipBlend) * radial * (0.97 + 0.03 * hSmooth);
    const b = (baseShade * (1 - tipBlend) + tipB * tipBlend) * radial * (0.86 + 0.14 * hSmooth);
    colors[i * 3] = Math.max(0.35, Math.min(1.18, r));
    colors[i * 3 + 1] = Math.max(0.38, Math.min(1.18, g));
    colors[i * 3 + 2] = Math.max(0.30, Math.min(1.12, b));
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

// The offline pack contains the original flowering grass and two different
// groups from simple_grass_chunks.glb, with gallery floors/rocks removed.
export async function loadGrassModels(makeMaterial, opts = {}) {
  const LoaderCtor = opts.GLTFLoader || GLTFLoader;
  const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 25000;
  const retries = Number.isFinite(opts.retries) ? opts.retries : 2;
  let gltf = null;
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let timer = null;
    try {
      const loader = new LoaderCtor();
      const loadP = loader.loadAsync('./models/grass/meadow.glb');
      if (timeoutMs > 0) {
        gltf = await Promise.race([
          loadP,
          new Promise((_, rej) => {
            timer = setTimeout(() => rej(new Error('Timeout loading meadow.glb')), timeoutMs);
          }),
        ]);
      } else {
        gltf = await loadP;
      }
      if (timer) clearTimeout(timer);
      break;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastErr = err;
      const msg = String(err && err.message || err || '');
      if (/404|not found/i.test(msg) || attempt >= retries) throw err;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  if (!gltf || !gltf.scene) throw lastErr || new Error('Failed to load meadow.glb');
  const {scene} = gltf;
  return ['meadow','wild','clover'].map(name => {
    const mesh = scene.getObjectByName(name);
    if (!mesh?.isMesh || !mesh.material.map || !mesh.geometry.attributes.uv) {
      throw new Error('Missing textured grass: ' + name);
    }
    const map = mesh.material.map;
    map.anisotropy = 2;
    bakeGrassVertexShading(mesh.geometry, name);
    const material = makeMaterial(map);
    if (material) {
      material.vertexColors = true;
      material.needsUpdate = true;
    }
    mesh.material.dispose();
    return { name, source:mesh.userData.source, geometry:mesh.geometry, material };
  });
}

// Natural multi-tone sunlit-olive, emerald, moss & golden-tip grass palettes per biome
const BIOME_PALETTES = [
  // 0: Sakura Meadow — sunlit olive, lush spring emerald, golden-tip, soft blossom meadow
  [0xe4f0a6, 0xc4e892, 0xf2e4a2, 0xa8d47c, 0xf6f6da],
  // 1: Shadow Forest — deep mossy green, shaded fern emerald, dappled olive, woodland sage
  [0x86b47c, 0x72a274, 0xa2be7c, 0x789c78, 0xbec888],
  // 2: Azure Lagoon — sunlit coastal grass, tropical emerald, warm sea-oat gold
  [0xcce89e, 0xa2de92, 0xe8e2a4, 0x8cd08c, 0xdcf0b8],
  // 3: Highland Peaks — alpine sage, frost-tipped meadow, golden mountain sedge
  [0xb8d4b2, 0xc8ded4, 0xd8d2a6, 0x98ba9c, 0xd2e4ca],
  // 4: Volcanic — dry scorched tussock & ash-olive
  [0x9d7a5e, 0x8f6e54, 0xab8968, 0x846850],
  // 5: Abyssal Citadel — twilight mystic lavender-emerald
  [0xb6a8ec, 0x98b4dc, 0xc8b8f2, 0x9ec0cc, 0xd2c4f6],
];
const WILDFLOWER_ACCENTS = [0xfff6dc, 0xffe4ee, 0xfff0b2, 0xebddff, 0xf4ffe2];

const color = new THREE.Color();
const accentColor = new THREE.Color();
const matrix = new THREE.Matrix4();
const scale = new THREE.Vector3();
const upVec = new THREE.Vector3(0, 1, 0);
const slopeVec = new THREE.Vector3();
const tiltQuat = new THREE.Quaternion();
const yawQuat = new THREE.Quaternion();
const leanQuat = new THREE.Quaternion();
const leanAxis = new THREE.Vector3();

export function addGrass(ch, models, anchors, random, canGrow, crater) {
  const {x:ox,z:oz} = ch.position;
  const half = ch.geometry.parameters.width/2;
  const edgeLimit = half - 0.12;
  const groups = models.map(()=>[]);
  for (const [x,,z,size,yaw,zone] of anchors) {
    // Plant in rich, natural multi-scale clumps (low lush clover cushions + mid tufts + tall seedheads/wildflowers)
    const count = 5 + Math.floor(random()*7);
    for (let j=0;j<count;j++) {
      const angle = j ? random()*Math.PI*2 : yaw;
      // Tighter inner core + feathered outer skirt breaks up uniform polka-dot spacing
      const rRoll = random();
      const radius = j ? 0.16 + rRoll * rRoll * 1.48 : 0;
      const px = x+radius*Math.cos(angle), pz = z+radius*Math.sin(angle);
      if (Math.abs(px)>=edgeLimit || Math.abs(pz)>=edgeLimit) continue;
      const y = grassSurface(ch.geometry,px,pz);
      if (!Number.isFinite(y) || !canGrow(ox+px,oz+pz,y)) continue;

      const pick = random();
      let kind = 0;
      let tier = 1; // 0 = low lush cushion, 1 = mid natural tuft, 2 = tall seedhead / flowering spire
      if (models.length > 1) {
        if (j === 0) {
          kind = pick < 0.34 ? 0 : 1;
          tier = pick < 0.45 ? 2 : 1;
        } else if (pick < 0.24) {
          kind = 0; // flowering meadow clump
          tier = random() < 0.55 ? 2 : 1;
        } else if (pick < 0.68) {
          kind = 1; // wild multi-height grass blades
          tier = random() < 0.26 ? 2 : random() < 0.65 ? 1 : 0;
        } else {
          kind = 2; // low lush clover groundcover
          tier = 0;
        }
      } else {
        tier = pick < 0.28 ? 2 : pick < 0.65 ? 1 : 0;
      }

      const distFade = j ? (1.0 - Math.min(0.26, radius * 0.14)) : 1.06;
      const baseSize = size * distFade * (j ? 0.64 + random()*0.44 : 0.96 + random()*0.20);
      groups[kind].push({px,pz,y,zone,yaw:angle,size:baseSize,tier});
    }
  }
  for (const [index, group] of groups.entries()) {
    if (!group.length) continue;
    const {geometry,material,name,source} = models[index];
    const im = new THREE.InstancedMesh(geometry,material,group.length);
    im.name = 'grass_' + name;
    im.userData.source = source;
    group.forEach(({px,pz,y,zone,yaw,size,tier},i)=>{
      const score = crater?.getCraterScore(ox+px,oz+pz) || 0;
      // Multi-scale organic proportions: wide low ground tufts, full mid clumps, tall slender seedheads
      let widthMul, heightMul;
      if (tier === 0) {
        widthMul = 1.65 + random()*0.68;
        heightMul = 0.54 + random()*0.28;
      } else if (tier === 2) {
        widthMul = 1.05 + random()*0.46;
        heightMul = 1.12 + random()*0.42;
      } else {
        widthMul = 1.42 + random()*0.54;
        heightMul = 0.80 + random()*0.32;
      }
      const width = size * widthMul;
      const height = size * heightMul;

      // Align gently with local terrain slope + organic micro-lean so tufts sit naturally on hills
      const sx = Math.min(edgeLimit, px + 0.42);
      const sz = Math.min(edgeLimit, pz + 0.42);
      const yx = grassSurface(ch.geometry, sx, pz);
      const yz = grassSurface(ch.geometry, px, sz);
      const dx = sx - px;
      const dz = sz - pz;
      const gx = dx > 0.05 && Number.isFinite(yx) ? (y - yx) / dx : 0;
      const gz = dz > 0.05 && Number.isFinite(yz) ? (y - yz) / dz : 0;
      slopeVec.set(gx * 0.55, 1, gz * 0.55).normalize();
      tiltQuat.setFromUnitVectors(upVec, slopeVec);
      yawQuat.setFromAxisAngle(upVec, yaw);
      leanAxis.set(Math.cos(yaw), 0, Math.sin(yaw));
      leanQuat.setFromAxisAngle(leanAxis, (random() - 0.5) * 0.14);
      yawQuat.premultiply(leanQuat).premultiply(tiltQuat);

      matrix.makeRotationFromQuaternion(yawQuat).scale(scale.set(width, height, width));
      matrix.setPosition(px, y - 0.03 - Math.max(0, score - 0.24) * 1.15, pz);
      im.setMatrixAt(i, matrix);

      // Rich organic tonal variety: sunlit-olive / emerald / golden-tip + meadow wildflower accents
      const palette = BIOME_PALETTES[zone] || BIOME_PALETTES[0];
      const baseHex = palette[Math.floor(random() * palette.length)];
      color.setHex(baseHex);
      if (name === 'meadow' && (zone === 0 || zone === 2) && random() < 0.34) {
        const accentHex = WILDFLOWER_ACCENTS[Math.floor(random() * WILDFLOWER_ACCENTS.length)];
        color.lerp(accentColor.setHex(accentHex), 0.38);
      }
      // Low tufts slightly deeper/shaded; tall seedheads slightly warmer/sunlit
      const tierLight = tier === 0 ? -0.045 : tier === 2 ? 0.038 : 0;
      const tierHue = tier === 2 ? -0.014 : tier === 0 ? 0.010 : 0;
      color.offsetHSL(
        tierHue + (random() - 0.5) * 0.048,
        (random() - 0.5) * 0.09,
        tierLight + (random() - 0.5) * 0.085
      );
      im.setColorAt(i, color);
    });
    // Compute with all instances before the density slider reduces the count.
    im.computeBoundingSphere();
    im.boundingSphere.radius += 0.42;
    ch.add(im);
    ch.userData.dec.push({im,n:group.length,grass:true});
  }
}
