import * as T from 'three';
import { above, centerX, clamp, randomSource, SPEED, STARS, sweepAngle, TOWERS, TREES } from './sky_parkour.js';

const palettes = [
  {top:0x2573d5, horizon:0xffedd2, mid:0x74d6ff, low:0x67a0dd, cloud:0xfffbf2, shade:0x9ebef1,
   light:0xffefd9, grass:0x8bd47b, leaf:0x39a68b, bloom:0xff91aa, roof:0x238baf, stone:0xffefd3},
  {top:0x413184, horizon:0xffdf91, mid:0xff8985, low:0xa474b1, cloud:0xffdda5, shade:0xb57ca1,
   light:0xffc584, grass:0xe7b566, leaf:0xff8555, bloom:0xffb947, roof:0xc44355, stone:0xffdbba},
  {top:0x14153d, horizon:0xb6a0ff, mid:0x534ca8, low:0x3c468c, cloud:0xdccaff, shade:0x554a9e,
   light:0xccdbff, grass:0x4aa6ae, leaf:0x3885af, bloom:0xb6a0ff, roof:0x5858b8, stone:0xe6ddff}
];
const PI=Math.PI, TAU=PI*2, gold=0xf9bb51, cream=0xfff1d3, navy=0x254366, aqua=0x34eedf;

// A single draw per primitive across the entire course. Only populate the
// short visible stretch and its scenery, even on the longest run.
function createBrush(scene) {
  const lit = new T.MeshLambertMaterial();
  const ink = new T.MeshBasicMaterial();
  const batches = new Map();
  const brush = new T.Object3D(), matrix = new T.Matrix4(), color = new T.Color();
  let transform = new T.Matrix4();
  function shape(geometry,material=lit,capacity=128) {
    const key = {};
    function allocate(size) {
      const mesh = new T.InstancedMesh(geometry,material,size);
      mesh.frustumCulled=false;
      mesh.count=0;
      scene.add(mesh);
      batches.set(key,mesh);
      return mesh;
    }
    let mesh=allocate(capacity);
    return (x,y,d,sx,sy,sz,tint,yaw=0,pitch=0,roll=0)=>{
      if (mesh.count===mesh.instanceMatrix.count) {
        const old=mesh;
        mesh=allocate(old.count*2);
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.setColorAt(0,color);
        mesh.instanceColor.array.set(old.instanceColor.array);
        mesh.count=old.count;
        scene.remove(old);
        old.dispose();
      }
      brush.position.set(x,y,-d);
      brush.rotation.set(pitch,yaw,roll,'YXZ');
      brush.scale.set(sx,sy,sz);
      brush.updateMatrix();
      matrix.multiplyMatrices(transform,brush.matrix);
      mesh.setMatrixAt(mesh.count,matrix);
      mesh.setColorAt(mesh.count++,color.set(tint));
    };
  }
  function group(x,y,d,scale,yaw,draw,pitch=0,roll=0) {
    const parent=transform;
    brush.position.set(x,y,-d);
    brush.scale.setScalar(scale);
    brush.rotation.set(pitch,yaw,roll,'YXZ');
    brush.updateMatrix();
    transform=new T.Matrix4().multiplyMatrices(parent,brush.matrix);
    draw();
    transform=parent;
  }
  const cube=new T.BoxGeometry(), gem=new T.OctahedronGeometry(1);
  return {group,
    box:shape(cube,lit,1024), mark:shape(cube,ink,256),
    orb:shape(new T.SphereGeometry(1,12,9)), rock:shape(new T.DodecahedronGeometry(1)),
    spire:shape(new T.ConeGeometry(1,1,8)), drum:shape(new T.CylinderGeometry(1,1,1,12)),
    shard:shape(gem,ink), halo:shape(new T.TorusGeometry(1,.034,5,48),ink),
    begin(){for(const m of batches.values()) m.count=0;},
    end(){
      for(const m of batches.values()) {
        if (!m.count) continue;
        m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
      }
    },
    dispose(){for(const m of batches.values()){m.dispose();m.geometry.dispose();}lit.dispose();ink.dispose();}
  };
}

function skyDome(scene) {
  const uniforms = {sun:{value:new T.Vector3()},night:{value:0}};
  for(const name of ['top','horizon','mid','low']) uniforms[name]={value:new T.Color()};
  const sky=new T.Mesh(new T.SphereGeometry(510,48,24),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 vDirection;
      void main(){
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 vDirection;
      uniform vec3 top, mid, horizon, low, sun;
      uniform float night;
      float hash(vec2 p){return fract(sin(dot(p,vec2(23.71,87.32)))*458.49);}
      void main(){
        vec3 v=normalize(vDirection);
        float h=v.y;
        vec3 col=mix(horizon,mid,smoothstep(-.1,.24,h));
        col=mix(col,top,smoothstep(.1,.75,h));
        col=mix(col,low,smoothstep(.0,.5,-h));
        float r=length(v-sun);
        vec3 shine=mix(vec3(1.,.84,.56),vec3(.6,.83,1.),night);
        col+=shine*(.38*exp(-5.*r)+.35*exp(-17.*r));
        col=mix(col,shine*1.35,1.-smoothstep(.065,.067,r));
        vec2 p=vec2(atan(v.z,v.x),asin(v.y))*88.;
        float star=step(.96,hash(floor(p)))*(1.-smoothstep(.04,.14,length(fract(p)-.5)));
        col+=star*night*smoothstep(-.05,.18,h);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-10;
  scene.add(sky);
  return (camera,index,palette)=>{
    sky.position.copy(camera.position);
    for (const name of ['top','horizon','mid','low']) uniforms[name].value.set(palette[name]);
    uniforms.sun.value.set(.55,index===0 ? .32 : .16,-1).normalize();
    uniforms.night.value=index===2 ? 1 : 0;
  };
}

// Layered cloud banks with a bright rim, a cool underside and wispy edges.
function clouds(scene) {
  const cloudGroup=new T.Group();
  scene.add(cloudGroup);
  const materials=[];
  for(let j=0;j<4;j++) {
    const canvas=document.createElement('canvas');
    canvas.width=768; canvas.height=384;
    const ctx=canvas.getContext('2d');
    const random=randomSource(91+j*742);
    const puffs=[];
    for (let i=0;i<68;i++) {
      const x=(random()-.5)*620;
      const bulge=Math.sqrt(1-x*x/110000);
      puffs.push([384+x,235-(i<16?random()*95*bulge:random()*40)+random()*27,
        (35+random()*95)*bulge, (.52+random()*.56)]);
    }
    for(const [x,y,r,s] of puffs){
      ctx.save();
      ctx.translate(x,y);ctx.scale(1,s);
      const grad=ctx.createRadialGradient(0,0,0,0,0,r);
      grad.addColorStop(0,'white'); grad.addColorStop(.74,'#fffffff2');
      grad.addColorStop(.91,'#ffffffa8');grad.addColorStop(1,'#ffffff00');
      ctx.fillStyle=grad;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();
    }
    const texture=new T.CanvasTexture(canvas);
    const mat=new T.ShaderMaterial({
      uniforms:{tex:{value:texture}, light:{value:new T.Color()}, shadow:{value:new T.Color()}},
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 vUv;
        void main(){
          vUv=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 vUv;
        uniform sampler2D tex;
        uniform vec3 light, shadow;
        void main(){
          float alpha=texture2D(tex,vUv).a;
          float shade=smoothstep(.14,.65,vUv.y);
          vec3 col=mix(shadow,light,shade);
          gl_FragColor=vec4(col,alpha*.96*smoothstep(.0,.19,vUv.y));
          #include <colorspace_fragment>
        }`
    });
    materials.push(mat);
  }
  const quad=new T.PlaneGeometry(1,1), random=randomSource(754);
  for(let i=0;i<100;i++){
    const cloud=new T.Mesh(quad,materials[i%4]);
    const a=i*2.4, r= i<42 ? 130+random()*80 : 16+random()*95;
    const size=(.55+random()*.79)*r;
    cloud.scale.set(size,size*(.27+random()*.16),1);
    cloud.userData={x:r*Math.sin(a), z:r*Math.cos(a), y:i<42 ? r*(random()*.23-.17) : -13-r*random()*.57};
    cloudGroup.add(cloud);
  }
  return {
    draw(camera,palette,time,progress) {
      for(const m of materials){
        m.uniforms.light.value.set(palette.cloud);
        m.uniforms.shadow.value.set(palette.shade);
      }
      cloudGroup.position.copy(camera.position);
      cloudGroup.children.forEach((c,i)=>{
        const {x,y,z}=c.userData;
        c.position.set(x+Math.sin(time*.067+i)*3,y,z+(i<42 ? 0 : (progress%160)));
        if(i>=42 && c.position.z>80) c.position.z-=160;
        c.quaternion.copy(camera.quaternion);
      });
    },
    dispose(){quad.dispose();for(const m of materials){m.uniforms.tex.value.dispose();m.dispose();}}
  };
}

// Little aviator, articulated in local space. Forward is -Z.
function courier(b,run,t,menu) {
  const {group,orb,box,spire,drum}=b;
  const {p,grounded}=run, speed=menu?0:Math.hypot(p.vx,p.vd)/SPEED;
  const cycle=Math.sin(t*16)*speed;
  const hop=grounded ? Math.abs(cycle)*.09+Math.sin(t*3)*.018 : 0;
  const fur=0xf47b2c, dark=0x422c40, scarf=0xe72d42, jacket=0x107786;
  group(p.x,p.y,p.d,1,menu ? PI-.45 : -p.facing,()=>{
    for (const s of [-1,1]) {
      group(.153*s,.5+hop,0,1,0,()=>{
        orb(0,-.15,0,.131,.236,.14,0x293c5c);
        orb(0,-.342,.033,.155,.156,.19,dark);
        orb(0,-.425,.055,.164,.077,.202,0x875137);
        drum(0,-.242,0,.16,.072,.16,gold);
      },grounded ? s*cycle*.87 : s*.64-.23);
    }
    group(0,.65+hop,0,1,0,()=>{
      group(0,-.07,-.14,1,0,()=>{
        orb(0,0,-.34,.18,.17,.42,fur);
        orb(0,.066,-.632,.15,.155,.225,cream);
      },.1+.14*Math.sin(t*5),.07);
      orb(0,.047,0,.34,.39,.29,jacket);
      drum(0,-.117,0,.335,.064,.31,0x553141);
      box(0,.038,-.272,.45,.46,.21,0x89492c);
      box(0,.158,-.379,.45,.133,.056,0xd58240);
      box(0,.08,-.412,.092,.12,.028,gold);
      for(const s of [-1,1]) {
        group(s*.284,.24,0,1,0,()=>{
          orb(0,-.174,0,.13,.225,.134,jacket);
          drum(0,-.316,0,.135,.06,.14,gold);
          orb(0,-.416,0,.125,.132,.128,dark);
        },grounded?-cycle*s*.89:.17,s*(grounded?.28:1.26));
      }
      drum(0,.335,0,.398,.152,.366,scarf);
      for(let i=0;i<6;i++){
        box(-.25-i*.063,.316-i*.04+Math.sin(6*t-i*.84)*.06,-.26-i*.12,
          .184,.048,.18,i===4?gold:scarf,.48,-.29+.38*Math.cos(6*t-i*.84));
      }
      group(0,.68,.015,1,menu ? .18*Math.sin(t*1.24) : 0,()=>{
        orb(0,.023,0,.509,.465,.453,fur);
        orb(0,-.15,.092,.496,.29,.44,cream);
        for(const s of [-1,1]){
          spire(.332*s,.386,0,.2,.48,.175,fur,0,0,-.33*s);
          spire(.348*s,.392,.063,.126,.334,.125,dark,0,0,-.33*s);
          orb(.196*s,.016,.419,.047,.08,.043,dark);
          orb(.198*s,.048,.449,.014,.022,.014,0xffffff);
          orb(.296*s,-.076,.397,.065,.027,.023,0xff9673);
        }
        orb(0,-.068,.511,.07,.046,.054,dark);
        drum(0,.153,0,.507,.107,.458,dark);
        for(const s of [-1,1]){
          orb(.166*s,.217,.36,.177,.158,.087,gold);
          orb(.166*s,.218,.394,.15,.131,.076,navy);
          orb(.166*s,.234,.41,.126,.103,.072,0x4acabf);
          orb(.166*s-.037,.26,.474,.043,.027,.012,cream);
        }
      });
    },-speed*.18);
  });
}

function floatingIsland(b,palette,seed,time) {
  const {rock,drum,spire,box,orb,group}=b;
  const random=randomSource(56+seed*714);
  spire(0,-3.3,0,5.3,8.6,5.3,0x655d77,0,PI);
  rock(0,-1.05,0,5.9,1.86,5.88,0x8d7d84);
  rock(0,-.22,0,5.96,1.28,5.96,palette.grass);
  for(let i=0;i<9;i++){
    const a=i*TAU/9,x=Math.cos(a)*4.4,d=Math.sin(a)*4.4;
    rock(x,-1.28,d,1.32,1+random()*2.2,1.3,i%2?0x766279:0x907d8d,a);
    rock(x,.19,d,1.5,1+random(),1.6,i%3 ? palette.leaf : palette.bloom);
  }
  for(let i=0;i<3;i++){
    const x=i===0?-3:random()*5-2.5,d=i===0?-1:2.4;
    drum(x,1.74,d,.23,2.72,.23,0x7c4836);
    for(let j=0;j<5;j++) rock(x+Math.cos(2*j)*.85,3.7-j*.31,d+Math.sin(2*j)*.86,
      1.5,1.46,1.46,i%2 ? palette.leaf : palette.bloom);
  }
  if(seed%3!==0) {
    drum(1,3,0,1.57,5.3,1.57,palette.stone);
    drum(1,4.95,0,1.7,.27,1.7,0x875352);
    spire(1,6.9,0,2.06,3.7,2.06,palette.roof);
    orb(1,8.72,0,.19,.3,.19,gold);
    box(1,1.76,-1.53,.85,1.8,.18,navy);
    group(1,5.44,-1.86,1,0,()=>{
      orb(0,0,-.14,.49,.49,.4,gold);
      for (let i=0;i<4;i++) group(0,0,0,1,0,()=>{
        box(0,2.24,0,.15,4.48,.14,0x723639);
        box(.49,2.79,0,.86,3.19,.067,cream);
        for (let k=0;k<3;k++) box(.49,1.42+1.36*k,-.05,.97,.099,.067,0xb35a41);
      },0,i*PI/2);
    },0,time*.65+seed);
  }
  for (let j=0;j<3;j++) {
    box(-1.48+j*.5,-5,-4.86,.53,10,.24,j%2?0xacfaff:0x5cd8ef);
    orb(-1.48+j*.5,.066,-4.71,.62,.27,.8,0xacfaff);
  }
}

function balloon(b,palette,tint) {
  const {orb,drum,box}=b;
  for(let i=0;i<12;i++) {
    const a=i*TAU/12;
    orb(1.53*Math.cos(a),3.7,1.53*Math.sin(a),.86,2.85,.86,i%2 ? cream : tint);
  }
  orb(0,3.7,0,2.1,2.85,2.1,tint);
  drum(0,1.31,0,1.43,.33,1.43,gold);
  drum(0,-1.83,0,.77,1.3,.77,0x995349);
  drum(0,-1.24,0,.84,.18,.84,gold);
  for(const s of [-1,1]) box(.91*s,0,0,.076,2.92,.076,palette.roof,0,0,-s*.18);
}

function city(b,run,palette,time,camera) {
  const {drum,box,spire,orb,mark,halo,shard,rock,group}=b;
  const {end}=run.course, {p}=run;
  const remaining=Math.max(0,end.d-p.d);
  // Perspective compression keeps the distant skyline visible above the fog.
  const far=clamp((remaining-55)/100,0,1);
  const horizon=Math.min(remaining,110);
  const baseY=end.y*(1-far)+(p.y+6)*far;
  const baseD=(1-far)*end.d+far*(p.d+horizon);
  const scale=1-.34*far;
  // Hide foreground roofs and canopies that would cover the runner while
  // looking around the plaza. Collision remains independent of the camera.
  function obscures(x,d,radius) {
    if (!run.won) return false;
    const vx=camera.position.x-p.x, vd=-camera.position.z-p.d;
    const dx=x-p.x, dd=d+end.d-p.d;
    const t=(vx*dx+vd*dd)/(vx*vx+vd*vd);
    if(t<=0) return false;
    return Math.hypot(dx-vx*Math.min(t,1),dd-vd*Math.min(t,1))<radius+.32;
  }
  group(27*far,baseY,baseD,scale,0,()=>{
    box(0,-1.1,17.7,44,2.15,40.6,palette.stone);
    box(0,-2.1,17.7,44.5,.47,41,gold);
    for(let i=-3;i<=3;i++) {
      const x=i*6;
      spire(x,-8,10,7,13,8,0x706994,0,PI);
      spire(x,-5,0,4,6,4,0x9089a3,0,PI);
    }
    function tower(x,d,r,h,tint) {
      if(obscures(x,d,r))return;
      drum(x,h/2-.6,d,r,h+1.2,r,palette.stone);
      drum(x,h-.24,d,r*1.1,.53,r*1.1,gold);
      drum(x,h-1.2,d,r*1.03,.35,r*1.03,palette.roof);
      spire(x,h+r*1.17,d,r*1.31,2.5*r,r*1.31,tint);
      spire(x,h+r*2.5,d,r*.23,1.9*r,r*.23,gold);
      orb(x,h+r*3.4,d,.26,.4,.26,gold);
      if(remaining<50) {
        drum(x,.32,d,r+.09,.53,r+.09,tint);
        drum(x,.64,d,r+.13,.13,r+.13,gold);
        drum(x,h-4.5,d,r+.06,.18,r+.06,gold);
        group(x,0,d,1,x>0 ? PI*.5 : -PI*.5,()=>{
          box(0,1.28,-r,2.2,2.58,.2,gold);
          orb(0,2.53,-r,1.1,1.1,.1,gold);
          box(0,1.28,-r-.08,1.91,2.58,.19,navy);
          orb(0,2.53,-r-.08,.957,.95,.11,navy);
          box(0,1.68,-r-.19,.055,3.37,.04,gold);
          for(const s of [-1,1]) orb(.22*s,1.34,-r-.23,.09,.09,.09,gold);
        });
      }
      for (let i=0;i<8;i++) group(x,0,d,1,i*PI/4,()=>{
        box(0,h-3.04,-r*.98,r*.35,2.74,.12,navy);
        mark(0,h-2.91,-r,r*.23,2.22,.14,0xffdf85);
        if(h>9 && i!==2 && i!==6){
          box(0,3.6,-r*.98,r*.47,7,.14,palette.roof);
          box(0,4.7,-r-.07,.72,.72,.08,gold,0,0,PI/4);
          box(0,1.1,-r-.07,r*.46,.15,.08,gold);
        }
      });
    }
    for (const [x,d,r] of TOWERS) tower(x,d,r,4+d*.31,palette.roof);
    for (let i=-3;i<=3;i++) tower(5.7*i,42+(i%2)*4,3.6,27-Math.abs(i)*4,i%2?palette.roof:0x4169aa);
    halo(0,28,49,14,14,14,0xffde80,0,0,time*.12);
    for(let i=0;i<12;i++){
      const a=i*PI/6+time*.12;
      shard(Math.cos(a)*14,28+Math.sin(a)*14,49,.74,1.46,.74,0xffec9e,0,0,a-PI/2);
    }
    for(const [x,d] of TREES) {
      drum(x,.02,d,1.5,.062,1.5,palette.grass);
      if (obscures(x,d,2.12)) continue;
      drum(x,1.4,d,.21,2.8,.21,0x954b3a);
      for (let j=0;j<5;j++) rock(x+Math.cos(2*j),4.1-j*.29,d+Math.sin(2*j),1.46,1.4,1.46,palette.bloom);
      if(remaining<50) for(let i=0;i<9;i++){
        const a=TAU*i/9, fx=x+Math.cos(a)*1.09, fd=d+Math.sin(a)*1.09;
        rock(fx,.19,fd,.46,.34,.49,palette.leaf);
        orb(fx,.52,fd,.135,.13,.14,i%2?gold:cream);
      }
    }
    for(const s of [-1,1]) {
      for(let i=0;i<4;i++) {
        const x=s*(26+i*4),d=i*9+5;
        rock(x,-4,d,6,6,5,0x92809b);
        tower(x,d,2.7,5+3*(i%3),i%2?palette.roof:0x4169aa);
      }
      for(const d of [8,15,28,35]){
        const x=s*3.77;
        if(obscures(x,d,.28))continue;
        drum(x,1.35,d,.078,2.7,.078,navy);
        drum(x,.17,d,.23,.34,.23,gold);
        shard(x,2.83,d,.29,.53,.29,0xffd462);
        spire(x,3.36,d,.38,.59,.38,palette.roof);
      }
      box(s*21.89,.55,17.7,.24,1.1,40.6,palette.stone);
      box(s*21.89,1.17,17.7,.3,.18,40.6,gold);
      box(s*3.8,.01,17.7,.17,.035,40.6,gold);
      box(s*3.45,.01,17.7,.31,.033,40.6,palette.roof);
    }
    box(0,-.03,17.7,7.6,.059,40.6,cream);
    for (const [x,d] of STARS){
      if(x) box(x*.5,.005,d,Math.abs(x),.02,2.5,cream);
      halo(x,.044,d,1.62,1.62,1.62,gold,0,PI/2);
    }
    box(0,.6,38,44,1.2,.31,palette.stone);
    for (let j=0;j<8;j++) box(0,.012,2+j*5,.95,.029,.95,gold,PI/4);
    for (const s of [-1,1]) {
      if(obscures(s*3.2,0,.72))continue;
      drum(s*3.2,3,0,.48,6,.48,palette.stone);
      spire(s*3.2,7,0,1,2.2,1,palette.roof);
      drum(s*3.2,.6,0,.72,1.2,.72,gold);
    }
    if(!obscures(0,0,4)){
      box(0,5.66,0,7.7,.38,.8,gold);
      shard(0,6.37,0,.79,1.43,.79,0xffed97,time);
    }
    STARS.forEach(([x,d],i)=>{
      if (run.stars & (1<<i)) return;
      const y=1.54+Math.sin(time*2+i)*.22;
      group(x,y,d,1,time,()=>{
        shard(0,0,0,.44,.94,.44,0xffbd21);
        shard(0,0,0,.89,.39,.42,0xffdf52);
        halo(0,0,0,1,1,1,0xffdf54);
      });
    });
  });
}

function drawPad(b,run,pad,t,palette) {
  const {box,mark,shard,drum,spire,group,halo}=b;
  const {kind,i,w,l}=pad, gate=kind==='gate';
  const breaking=run.broken.get(i);
  if (breaking!==undefined && breaking<=run.time) return;
  const tint=({gate:gold,crack:0xff684a,beam:0x608cc9,spring:0x59ce61,drift:0x9957c5,sweep:0xe74255})[kind]||0x27999f;
  const x=centerX(pad,run.time);
  const jitter=breaking===undefined ? 0 : .034*Math.sin(53*t);
  group(x+jitter,pad.y,pad.d,1,0,()=>{
    box(0,-.47,0,w-.08,.54,l-.08,navy);
    box(0,-.76,0,w*.8,.18,l*.8,tint);
    box(0,-.22,0,w+.04,.09,l+.04,gold);
    box(0,-.099,0,w,.19,l,gate?cream:palette.stone);
    box(0,-.458,-l*.5,w*.79,.089,.045,tint);
    shard(0,-.457,-l*.5-.024,.19,.229,.05,0xffe59b);
    for (const s of [-1,1]) {
      box(s*(w/2-.146),.005,0,.104,.02,l-.17,tint);
      box(0,.006,s*(l/2-.131),w-.18,.022,.078,tint);
      if (w>=2.4) for (const z of [-1,1]) box(s*(w/2-.34),.012,z*(l/2-.34),.23,.026,.23,gold,PI/4);
    }
    if(gate) {
      spire(0,-1.83,0,2.36,2.44,2.36,0x566486,0,PI);
      shard(0,-3,0,.29,.64,.29,0xffdd7e);
      for(const s of [-1,1]){
        const sx=s*2.32;
        drum(sx,1.45,0,.095,2.9,.095,gold);
        drum(sx,.22,0,.29,.45,.29,navy);
        shard(sx,3.03,0,.17,.38,.17,0xffd450);
        box(sx+s*.47,2.06,0,.89,1.58,.076,0x078993);
        box(sx+s*.47,1.4,0,.92,.095,.086,gold);
        mark(sx+s*.47,2.13,-.048,.38,.38,.03,cream,0,0,PI/4);
      }
      if (i>run.step) {
        shard(0,2.46+.13*Math.cos(t*3),0,.41,.74,.41,0xffce36,t);
        halo(0,2.48,0,1.04,1.04,1.04,0xffde7e);
      }
      halo(0,.032,0,1.46,1.46,1.46,tint,0,PI/2);
    }
    if (kind==='crack'){
      for(const s of [-1,1]) for(let n=0;n<3;n++)
        box((n%2?.64:.5)*s*w*.38,.018,(.26-.26*n)*l,.092,.022,l*.33,tint,s*(n%2?-.43:.43));
      if (breaking) mark(0,.026,-l*.37,(w-.28)*(breaking-run.time)/pad.life,.02,.21,0xe43141);
    }
    if(kind==='sweep'){
      const yaw=sweepAngle(pad,run.time);
      group(0,0,0,1,yaw,()=>{
        for(const s of [-1,1]){
          box(s*1.51,.39,0,1.43,.18,.19,0xbb2449);
          mark(s*1.51,.485,0,1.4,.042,.13,0xff7266);
        }
      });
      drum(0,.013,0,.79,.047,.79,0x0b918d);
      halo(0,.036,0,.79,.79,.79,aqua,0,PI/2);
      halo(0,.034,0,2.13,2.13,2.13,tint,0,PI/2);
    } else {
      const next=run.course.pads[i+1], yaw=-Math.atan2(centerX(next,run.time)-x,next.d-pad.d);
      const n=kind==='spring'?3:1;
      group(0,.034,gate ? 1.79 : 0,Math.min(1,w/2.15),yaw,()=>{
        for(let j=0;j<n;j++) for(const s of [-1,1])
          box(.28*s,0,(j-.5*(n-1))*.52,.72,.027,.178,tint,-s*.56);
      });
    }
    if (kind==='drift') for (const s of [-1,1])
      box(s*w*.314,.049,0,.14,.046,l*.34,tint);
    if (kind==='spring') for(let n=0;n<2;n++)
      halo(0,.09+(t*1.5+n*.45)%.9,0,1.2,1.2,1.2,0x60e29a,0,PI/2);
  });
}

export function createSkyScene(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  const camera=new T.PerspectiveCamera(62,1,.06,580);
  const scene=new T.Scene(), light=new T.DirectionalLight(0xfff3d3,2.24);
  const fill=new T.HemisphereLight(0xfff8fa,0xb3c7ff,1.85);
  light.position.set(-16,28,9);
  scene.fog=new T.Fog(0xffedef,38,172);
  scene.add(light,fill);
  const sky=skyDome(scene), mist=clouds(scene), b=createBrush(scene);
  let width=0,height=0,camY=null,camX=null;
  const sparks=[];
  function celebrate(p,big) {
    for(let i=0;i<(big?130:26);i++) {
      const a=i*2.4,speed=Math.random()*(big?8:3);
      sparks.push({x:p.x,y:p.y+.5,d:p.d,vx:Math.sin(a)*speed,vd:Math.cos(a)*speed,
        vy:Math.random()*(big?13:6),life:big?2:.84,color:[0xffdd54,0x75ffff,0xff7495,0xffffff][i%4]});
    }
  }
  function draw(run,t,dt,menu,yaw,pitch) {
    if(width!==canvas.clientWidth || height!==canvas.clientHeight){
      width=canvas.clientWidth;height=canvas.clientHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2400000/(width*height))));
      renderer.setSize(width,height,false);
    }
    const {p,course}=run, palette=palettes[course.index];
    const portrait=width<height;
    camera.aspect=width/height;
    camera.fov=menu?(portrait?66:53):(portrait?75:62);
    camera.updateProjectionMatrix();
    if (menu) {
      camera.position.set(p.x+.43,p.y+2.34,-p.d+(portrait?6:5.1));
      camera.lookAt(p.x,p.y+1.58,-p.d);
      camera.projectionMatrix.elements[8]=portrait ? 0 : -.412;
      camera.projectionMatrix.elements[9]=portrait ? -.48 : .19;
    } else {
      const base=course.pads[run.step].y;
      const target=Math.max(p.y*.64+base*.36,base-2);
      camY = camY===null ? target : camY+(target-camY)*(1-Math.exp(-dt*14));
      camX = camX===null ? p.x : camX+(p.x-camX)*(1-Math.exp(-dt*14));
      const radius=portrait?6.45:5.9;
      camera.position.set(camX-Math.sin(yaw)*radius,camY+4.34+pitch*6,-p.d+Math.cos(yaw)*radius);
      camera.lookAt(camX+Math.sin(yaw)*3.35,camY+1.84,-p.d-Math.cos(yaw)*3.35);
    }
    light.color.set(palette.light);
    scene.fog.color.set(palette.mid).lerp(new T.Color(palette.horizon),.46);
    sky(camera,course.index,palette);
    mist.draw(camera,palette,t,p.d);
    b.begin();
    city(b,run,palette,t,camera);
    for(let i=Math.max(0,run.step-17);i<=Math.min(run.step+24,course.end.i-1);i++) {
      const pad=course.pads[i];
      drawPad(b,run,pad,t,palette);
      if(i%3===0) {
        const s=i%2 ? 1 : -1;
        b.group(s*(17+(i*7)%23),pad.y-6-Math.sin(i)*5,pad.d+12,.79+(i%7)*.086,0,
          ()=>floatingIsland(b,palette,i/3,t));
      }
      if(i%4===0){
        const s=i%8? -1:1;
        b.group(s*(12+(i*13)%30),pad.y+2+Math.sin(i+t*.62)*1.2,pad.d+16,.59+i%5*.15,0,
          ()=>balloon(b,palette,i%8?0xec5552:palette.roof));
      }
    }
    for(let i=0;i<58;i++){
      const a=i*2.4, y=(i*3.41+t*.73)%19-6, radius=5+i%14;
      b.shard(p.x+Math.cos(a)*radius,p.y+y,p.d+Math.sin(a)*radius,.024,.066,.023,i%3?cream:0xffd942,t);
    }
    for(let i=sparks.length-1;i>=0;i--) {
      const f=sparks[i];
      f.x+=f.vx*dt;f.d+=f.vd*dt;f.y+=f.vy*dt;f.vy-=12*dt;
      f.life-=dt;
      if(f.life<=0) sparks.splice(i,1);
      else b.shard(f.x,f.y,f.d,.057,.14,.057,f.color,t*7,i+t*4);
    }
    courier(b,run,t,menu);
    for(let i=run.step;i<=Math.min(run.step+1,course.end.i);i++){
      const pad=course.pads[i];
      if (p.y>=pad.y-.05 && above(pad,p.x,p.d,run.time)) {
        b.orb(p.x,pad.y+.055,p.d,.43,.014,.31,0x877484);
        if(!run.grounded) b.halo(p.x,pad.y+.075,p.d,.48,.48,.48,aqua,0,PI/2);
      }
    }
    b.end();
    renderer.render(scene,camera);
  }
  return {draw,celebrate,reset(){camY=camX=null;sparks.length=0;},
    dispose(){
      b.dispose();mist.dispose();
      scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
      renderer.dispose();
    }
  };
}
