import { grassSurface } from '../world/grass_surface.js';

// Short grass fills the spaces between the larger GLB plants. Only the
// immediate foreground needs silhouettes. Keep two batches for the entire
// area, and regenerate a strip when the camera crosses a tile boundary.
export function createGroundCover(T, scene, chunks, span, time, wind, rng, canGrow) {
  const side = 4, radius = 4, count = 144;
  const capacity = (radius*2+1)**2 * count;
  const pivot = new T.Object3D(), color = new T.Color();
  const positions = [], colors = [];
  for (let i=0; i<7; i++) {
    const a=i*2.4, c=Math.cos(a), s=Math.sin(a);
    const h=.09+.085*(i%3)/2, bend=.055+.013*i;
    positions.push(c*.036-s*.023,-.017,s*.036+c*.023,
      c*.036+s*.023,-.017,s*.036-c*.023,c*bend,h,s*bend);
    colors.push(.56,.63,.44, .5,.6,.48, 1.21,1.15,.73);
  }
  function batch(name, vertices, tones, sway) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    const normals = new Float32Array(vertices.length);
    for(let i=1; i<normals.length; i+=3) normals[i]=1;
    geo.setAttribute('normal',new T.BufferAttribute(normals,3));
    const mat = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile = shader => {
      shader.uniforms.coverTime=time;
      shader.uniforms.coverWind=wind;
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nuniform float coverTime,coverWind;')
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vec3 root=instanceMatrix[3].xyz;
          float fade=1.-smoothstep(9.,15.8,distance(root,cameraPosition));
          ${sway?'transformed.x+=max(0.,position.y)*(.14+coverWind*.19)*sin(coverTime*2.2+root.x*.83+root.z*.5);':''}
          transformed*=fade;`);
      // Both sides of a blade catch the same skylight.
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal*=faceDirection;');
    };
    mat.customProgramCacheKey=()=>name;
    const mesh=new T.InstancedMesh(geo,mat,capacity);
    mesh.name=name;
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    mesh.visible=false;
    mesh.count=0;
    scene.add(mesh);
    return mesh;
  }
  const turf=batch('MeadowBlades',positions,colors,true);
  const petals=batch('FallenBlossoms',[
    -.043,0,0, .008,.003,-.027, .036,.008,0,
    -.043,0,0, .036,.008,0, .012,.002,.027,
  ],[.85,.55,.62, 1,1,1, 1,1,1, .85,.55,.62, 1,1,1, 1,.88,.9],false);
  const tiles=new Map();
  function generate(tx,tz,ch) {
    const random=rng(Math.imul(tx,7919)^Math.imul(tz,104729)^853);
    const grass=[], flowers=[];
    const geo=ch.geometry, grid=geo.parameters.widthSegments;
    for(let i=0;i<count;i++){
      const x=(tx+random())*side, z=(tz+random())*side;
      const lx=x-ch.position.x, lz=z-ch.position.z;
      const y=grassSurface(geo,lx,lz);
      const nearShrine=x*x+(z+6)**2<10*10;
      const patch=.5+.26*Math.sin(x*1.53+Math.sin(z*2))+.23*Math.cos(z*1.9+x*.62);
      const angle=random()*Math.PI*2, scale=.6+random()*.65, roll=random();
      if(nearShrine && roll<patch*.57){
        flowers.push(x,y+.011,z,angle,scale,random()<.6?0xffc6dd:0xffeef3);
        continue;
      }
      if(roll>.25+patch*.73)continue;
      if(nearShrine){
        // Leave the paving clear and plant beside the approach to the gate.
        if(Math.abs(x)<1.42 || Math.abs(x)>6.2 || z>2 || z< -14.8 ||
          Math.abs(Math.hypot(x,z+2.2)-8.4)<1.05)continue;
      }else if(!canGrow(x,z,y))continue;
      const index=Math.round((lz/span+.5)*grid)*(grid+1)+Math.round((lx/span+.5)*grid);
      const attr=geo.attributes.color;
      if(geo.attributes.normal.getY(index)<.84 || attr.getY(index)<attr.getZ(index)*1.14)continue;
      const tint=patch>.62?0x9ccf5d:patch>.35?0x73ba62:0x609d60;
      grass.push(x,y,z,angle,scale*(.5+patch*.7)*(nearShrine ? .82 : 1),tint);
    }
    return {geo,version:geo.attributes.position.version,grass,flowers};
  }
  function append(mesh, data, density) {
    const end=Math.floor(data.length/6*density)*6;
    for(let i=0;i<end;i+=6){
      pivot.position.fromArray(data,i);
      pivot.rotation.y=data[i+3];
      pivot.scale.setScalar(data[i+4]);
      pivot.updateMatrix();
      mesh.setMatrixAt(mesh.count,pivot.matrix);
      mesh.setColorAt(mesh.count++,color.setHex(data[i+5]));
    }
  }
  let lastX, lastZ, lastDensity;
  function tilesCurrent(){
    if(tiles.size!==(radius*2+1)**2)return false;
    for(const tile of tiles.values()){
      if(tile.version!==tile.geo.attributes.position.version)return false;
    }
    return true;
  }
  return function update(eye,density) {
    if(!(density>0)){
      turf.visible=petals.visible=false;
      lastDensity=0;
      return;
    }
    density=Math.min(1,density);
    const cx=Math.floor(eye.x/side),cz=Math.floor(eye.z/side);
    const same=cx===lastX&&cz===lastZ&&density===lastDensity;
    if(same && tilesCurrent())return;
    lastX=cx;lastZ=cz;lastDensity=density;
    turf.count=petals.count=0;
    for(const [key,t] of tiles)if(Math.abs(t.x-cx)>radius||Math.abs(t.z-cz)>radius)tiles.delete(key);
    for(let x=cx-radius;x<=cx+radius;x++)for(let z=cz-radius;z<=cz+radius;z++){
      const key=x+','+z;
      const ch=chunks.get(Math.floor(x*side/span)+','+Math.floor(z*side/span));
      if(!ch)continue;
      let tile=tiles.get(key);
      if(tile?.geo!==ch.geometry||tile.version!==ch.geometry.attributes.position.version){
        tile={x,z,...generate(x,z,ch)};
        tiles.set(key,tile);
      }
      append(turf,tile.grass,density);
      append(petals,tile.flowers,density);
    }
    for(const mesh of [turf,petals]){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  };
}
