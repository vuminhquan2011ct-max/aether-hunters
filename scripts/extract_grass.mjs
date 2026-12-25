// Offline build: node scripts/extract_grass.mjs (sharp@0.35.5).
// Keep the original textured tufts, not the display terrain or pre-scattered field.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const sharp = createRequire(import.meta.url)('sharp');
const models = new URL('../models/', import.meta.url);
const doc = {
  asset:{version:'2.0', generator:'Aether Hunters grass pack', extras:{sources:[]}},
  scene:0, scenes:[{nodes:[]}], nodes:[], meshes:[], materials:[], images:[], textures:[],
  accessors:[], bufferViews:[], buffers:[{byteLength:0}]
};
const parts = [];
function append(data) {
  const buffer = doc.buffers[0];
  const view = {buffer:0, byteOffset:buffer.byteLength, byteLength:data.length};
  const padding = (4 - data.length % 4) % 4;
  parts.push(data, Buffer.alloc(padding));
  buffer.byteLength += data.length + padding;
  return doc.bufferViews.push(view) - 1;
}

function open(name) {
  const bytes = fs.readFileSync(new URL(name, models));
  assert.equal(bytes.toString('ascii',0,4), 'glTF');
  const end = 20 + bytes.readUInt32LE(12);
  const src = JSON.parse(bytes.toString('utf8',20,end));
  doc.asset.extras.sources.push({file:name,...src.asset.extras});
  function view(id) {
    const v = src.bufferViews[id], start = end + 8 + (v.byteOffset || 0);
    return bytes.subarray(start, start + v.byteLength);
  }
  function read(id) {
    const a = src.accessors[id], b = view(a.bufferView);
    const width = {SCALAR:1,VEC2:2,VEC3:3}[a.type];
    const stride = src.bufferViews[a.bufferView].byteStride || width*4;
    assert.ok(width && [5125,5126].includes(a.componentType));
    return Array.from({length:a.count}, (_,i) => Array.from({length:width}, (_,k) => {
      const offset = (a.byteOffset || 0) + i*stride + k*4;
      return a.componentType === 5125 ? b.readUInt32LE(offset) : b.readFloatLE(offset);
    }));
  }
  return {src, view, read, name};
}

function accessor(array, type) {
  const indices = type === 'SCALAR', width = {SCALAR:1,VEC2:2,VEC3:3}[type];
  const data = indices ? Uint16Array.from(array) : Float32Array.from(array);
  const a = {type, count:data.length/width, componentType:indices?5123:5126,
    bufferView:append(Buffer.from(data.buffer))};
  if (type === 'VEC3') {
    const columns = [0,1,2].map(k => data.filter((_,i) => i%3===k));
    a.min = columns.map(c => Math.min(...c));
    a.max = columns.map(c => Math.max(...c));
  }
  return doc.accessors.push(a) - 1;
}

async function texture(input, material) {
  const spec = input.src.materials[material].extensions.KHR_materials_pbrSpecularGlossiness;
  const source = input.src.textures[spec.diffuseTexture.index].source;
  const png = input.view(input.src.images[source].bufferView);
  // Sharp resamples RGBA in premultiplied alpha, preserving thin leaf edges.
  return sharp(png).resize({width:1024,withoutEnlargement:true}).png({compressionLevel:9}).toBuffer();
}

async function tuft(input, name, pieces) {
  const pos=[], uv=[], normals=[], indices=[];
  let material;
  for (const [id,height,x=0,z=0,yaw=0] of pieces) {
    const p=input.src.meshes[id].primitives[0];
    assert.equal(p.mode ?? 4,4);
    material ??= p.material;
    assert.equal(p.material,material);
    const verts=input.read(p.attributes.POSITION);
    const scale=height/Math.max(...verts.map(v=>v[2]));
    const base=pos.length/3, c=Math.cos(yaw), s=Math.sin(yaw);
    // Both source files use Z-up local coordinates, with their roots below
    // the origin. Ignore the gallery node translations and keep that overlap.
    for (const [a,b,h] of verts) {
      const dx=(a*c-b*s)*scale, dz=(-b*c-a*s)*scale;
      pos.push(x+dx,h*scale,z+dz);
      const length=Math.hypot(dx,0.5,dz);
      normals.push(dx/length,0.5/length,dz/length);
    }
    uv.push(...input.read(p.attributes.TEXCOORD_0).flat());
    for (const [index] of input.read(p.indices)) indices.push(index+base);
  }
  const tex=doc.images.push({mimeType:'image/png',bufferView:append(await texture(input,material))})-1;
  doc.textures.push({source:tex});
  const mat=doc.materials.push({name,doubleSided:true,alphaMode:'MASK',alphaCutoff:0.28,
    pbrMetallicRoughness:{baseColorTexture:{index:tex},metallicFactor:0,roughnessFactor:1}})-1;
  const attributes={POSITION:accessor(pos,'VEC3'),NORMAL:accessor(normals,'VEC3'),TEXCOORD_0:accessor(uv,'VEC2')};
  const mesh=doc.meshes.push({name,primitives:[{attributes,indices:accessor(indices,'SCALAR'),material:mat}]})-1;
  doc.scenes[0].nodes.push(doc.nodes.push({name,mesh,extras:{source:input.name}})-1);
  console.log(name, indices.length/3, 'triangles');
}

await tuft(open('grass.glb'),'meadow',[[1,0.62]]);
const chunks=open('simple_grass_chunks.glb');
await tuft(chunks,'wild',[[0,0.55]]);
await tuft(chunks,'clover',[[4,0.32,-0.15,0.04],[5,0.38,0.12,0.10,2],[6,0.23,0,-0.14,4]]);

const json=Buffer.from(JSON.stringify(doc)), bin=Buffer.concat(parts);
const padded=Buffer.alloc(Math.ceil(json.length/4)*4,32);
json.copy(padded);
const header=Buffer.from(new Uint32Array([0x46546c67,2,28+padded.length+bin.length,padded.length,0x4e4f534a]).buffer);
const binaryHeader=Buffer.from(new Uint32Array([bin.length,0x004e4942]).buffer);
const file=new URL('grass/meadow.glb',models);
fs.mkdirSync(new URL('.',file),{recursive:true});
fs.writeFileSync(file,Buffer.concat([header,padded,binaryHeader,bin]));
console.log(fileURLToPath(file), fs.statSync(file).size, 'bytes');
