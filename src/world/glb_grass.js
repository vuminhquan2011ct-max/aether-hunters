import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { grassSurface } from './grass_surface.js';
export { grassSurface };

// The offline pack contains the original flowering grass and two different
// groups from simple_grass_chunks.glb, with gallery floors/rocks removed.
export async function loadGrassModels(makeMaterial) {
  const {scene} = await new GLTFLoader().loadAsync('./models/grass/meadow.glb');
  return ['meadow','wild','clover'].map(name => {
    const mesh = scene.getObjectByName(name);
    if (!mesh?.isMesh || !mesh.material.map || !mesh.geometry.attributes.uv) {
      throw new Error('Missing textured grass: ' + name);
    }
    const map = mesh.material.map;
    map.anisotropy = 2;
    const material = makeMaterial(map);
    mesh.material.dispose();
    return { name, source:mesh.userData.source, geometry:mesh.geometry, material };
  });
}

const TINTS = [0xf4ffdf,0xa9dfbc,0xbeffdb,0xc4e1fc,0x99735c,0xcbafff];
const color = new THREE.Color();
const matrix = new THREE.Matrix4();
const scale = new THREE.Vector3();

export function addGrass(ch, models, anchors, random, canGrow, crater) {
  const {x:ox,z:oz} = ch.position;
  const half = ch.geometry.parameters.width/2;
  const groups = models.map(()=>[]);
  for (const [x,,z,size,yaw,zone] of anchors) {
    // Plant in loose groups, leaving the original lanes and clearings intact.
    const count = 4 + Math.floor(random()*6);
    for (let j=0;j<count;j++) {
      const angle = j ? random()*Math.PI*2 : yaw;
      const radius = j ? 0.21+random()*1.22 : 0;
      const px = x+radius*Math.cos(angle), pz = z+radius*Math.sin(angle);
      if (Math.abs(px)>=half || Math.abs(pz)>=half) continue;
      const y = grassSurface(ch.geometry,px,pz);
      if (!canGrow(ox+px,oz+pz,y)) continue;
      const pick = random();
      const kind = models.length===1 ? 0 : pick<0.19 ? 0 : pick<0.77 ? 1 : 2;
      groups[kind].push({px,pz,y,zone,yaw:angle,size:size*(j ? 0.60+random()*0.41 : 1)});
    }
  }
  for (const [index, group] of groups.entries()) {
    if (!group.length) continue;
    const {geometry,material,name,source} = models[index];
    const im = new THREE.InstancedMesh(geometry,material,group.length);
    im.name = 'grass_' + name;
    im.userData.source = source;
    group.forEach(({px,pz,y,zone,yaw,size},i)=>{
      const score = crater?.getCraterScore(ox+px,oz+pz) || 0;
      const width = size*(1.53+random()*0.52);
      matrix.makeRotationY(yaw).scale(scale.set(width,size*(0.81+random()*0.3),width));
      matrix.setPosition(px,y-0.025-Math.max(0,score-0.24)*1.15,pz);
      im.setMatrixAt(i,matrix);
      color.setHex(TINTS[zone]).offsetHSL((random()-0.5)*0.038,0,(random()-0.5)*0.08);
      im.setColorAt(i,color);
    });
    // Compute with all instances before the density slider reduces the count.
    im.computeBoundingSphere();
    im.boundingSphere.radius += 0.35;
    ch.add(im);
    ch.userData.dec.push({im,n:group.length,grass:true});
  }
}
