// Sea of a Thousand Sails. All simulation coordinates are local to the archipelago.
// Only the player, camera and portal API use global coordinates.
import { createShipyard, gate, caravel, treasure, buildIsland, buildPirateCottageCutawayMeshes, seaLife } from './pirate_art.js';
import { buildFlagship, deckY, halfBeam, aboveHull, HELM_Z, WHEEL_Z, MASTS } from './pirate_flagship.js';
import { createRealmHouseSystem } from './realm_house_kit.js';

const X=-7200, Z=-10400, Y=120, R=650;
const {sin,cos,hypot,PI,abs} = Math;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const v=clamp(x,0,1);return v*v*(3-2*v);};
const spawnZ=42;
export const PIRATE_REALM_DEF={
  id:'pirate', name:'Sea of a Thousand Sails', shortName:'Pirate Sea', mapLabel:'PIRATE',
  subtitle:'Six Islands • Six Treasure Chests • One Ship', portalTitle:'PIRATE SEA PORTAL',
  overworldX:-64, overworldZ:144, overworldFacing:0,
  centerX:X, centerZ:Z, floorY:Y, waterY:Y, radius:R,
  spawnOffset:[0,spawnZ], returnOffset:[24,-71],
  color:0xffbc44, secondary:0x52f6fa, hexCss:'#ffcf69', secCss:'#7af9fc',
  atmosphere:{fogHex:0x98dfef,skyTintHex:0x439ded,ambientHex:0xc8ebff,fogBlend:.97,
    fogNear:65,fogFar:850,sunColor:0xfff2cd,sunIntensity:2.2,hemiIntensity:1.4}
};

export const ISLANDS=[
  {type:'port',name:'Windchime Port',x:0,z:-110,r:77,color:'#a9d448'},
  {type:'bloom',name:'Cloudbloom Isle',x:-296,z:-252,r:88,color:'#ff9ecd'},
  {type:'lava',name:'Red Ash Volcano',x:282,z:-303,r:94,color:'#e46941'},
  {type:'skull',name:'Whitebone Cove',x:358,z:88,r:82,color:'#ffdaa2'},
  {type:'sun',name:'Sun Temple Isle',x:84,z:386,r:77,color:'#ffc13d'},
  {type:'falls',name:'Rainbow Falls',x:-303,z:213,r:85,color:'#4fc492'}
];

function shoreRadius(isle,a) {
  const bays=isle.type==='port'?0:.049*sin(2*a+isle.x)+.028*cos(3*a+isle.z);
  return isle.r*(1+bays+.045*sin(4*a)+.034*sin(7*a)+.019*sin(11*a));
}
function shore(isle,x,z) {
  return hypot(x,z)-shoreRadius(isle,Math.atan2(x,z));
}
function height(isle,x,z){
  const coast=-shore(isle,x,z);
  const inland=smooth((coast-7)/31);
  return clamp(coast*.32,-3.6,2.82)+inland*(4.3-z*.055+sin(.16*x+.08*z)*.81+cos(z*.17)*.67);
}
function ground(x,z){
  for(const i of ISLANDS){
    const u=x-i.x,v=z-i.z;
    if(abs(u)>i.r+30||abs(v)>i.r+30)continue;
    const h=height(i,u,v);
    // Shallow sand beneath the pier lets swimmers climb its sides.
    if(i.type==='port'&&v>55&&v<91){
      const edge=Math.max(abs(u+15)-2.73,v-84.5,57.5-v);
      return Math.max(h,2.62-3.2*Math.max(0,edge));
    }
    return h;
  }
  return -3.6;
}
const caches=ISLANDS.map(i=>({x:i.x,z:i.z+i.r*.67,y:height(i,0,i.r*.67)}));
const exitX=24,exitZ=-71;
const returnPos={x:X+exitX,y:Y+ground(exitX,exitZ),z:Z+exitZ};

// A moving seascape seen through the brass ring. Everything is evaluated in
// portal UVs, so the distant ship and light trail also work on the return gate.
function portalSurface(T,clock){
  const mat=new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,
    vertexShader:`
      varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 p;
      uniform float clock;
      float box(vec2 q,vec2 size){
        return 1.-smoothstep(-.003,.003,max(abs(q.x)-size.x,abs(q.y)-size.y));
      }
      float sails(vec2 q,float h){
        float a=box(q-vec2(0.,h*.5),vec2(.006,h*.57));
        for(int j=0;j<3;j++){
          float k=float(j);
          vec2 f=q-vec2(0.,(.32+.254*k)*h);
          float w=h*(.23-.038*k);
          f.y+=f.x*f.x*1.15;
          f.x+=.55*f.y*f.y;
          a+=box(f,vec2(w-.36*abs(f.y),h*.097));
        }
        return min(a,1.);
      }
      void main(){
        float t=clock,r=length(p),a=atan(p.y,p.x+.0001);
        vec2 q=p+.014*sin(vec2(24.,19.)*p.yx+t)*smoothstep(.55,.98,r);
        float h=q.y+.145;
        vec3 gold=vec3(1.6,.52,.076),blue=vec3(.005,.027,.105);
        vec3 col=mix(vec3(1.65,.59,.18),vec3(.035,.12,.46),smoothstep(.0,.78,h));
        vec2 sun=q-vec2(.106,.153);
        float d=length(sun);
        col+=vec3(.65,.36,.034)*max(0.,1.-d*1.7);
        col=mix(col,vec3(2.,1.54,.61),1.-smoothstep(.247,.253,d));
        float streak=sin(h*122.+4.*sin(q.x*6.+.25*t))+sin(h*33.+q.x*2.);
        col=mix(col,vec3(1.8,.91,.29),.48*smoothstep(1.34,1.8,streak)*smoothstep(.14,.68,abs(q.x)));
        float rocks=max(0.,abs(q.x)-.4)*(.48+.16*sin(q.x*34.)+.12*sin(q.x*55.));
        if(h<rocks)col=mix(blue,vec3(.089,.173,.46),.4+.3*sin(q.x*21.));
        if(h<0.){
          float wave=sin(115.*h+2.1*sin(13.*q.x+1.6*t)-1.7*t);
          float wave2=cos(h*186.+sin(q.x*51.-t)+t);
          col=mix(vec3(.012,.58,.73),blue,smoothstep(0.,.64,-h));
          col+=vec3(0.,.13,.24)*smoothstep(.9,1.5,wave+wave2);
          col=mix(col,gold, .87*smoothstep(.56,1.4,wave+.66*wave2+.4)*
            (1.-smoothstep(.07,.42,abs(q.x-.106+.08*wave2))));
        }
        vec2 ship=q-vec2(-.025+.032*sin(t*.52),-.164+.009*sin(t*1.55));
        float hull=box(vec2(ship.x,ship.y-.29*ship.x*ship.x),vec2(.32+.86*ship.y,.056));
        hull+=sails(ship-vec2(-.022,.038),.532)+sails(ship-vec2(.169,.045),.331)
          +sails(ship-vec2(-.214,.062),.308);
        col=mix(col,vec3(.005,.009,.044),min(1.,hull));
        vec2 flag=ship-vec2(-.098,.626);
        col=mix(col,vec3(.87,.035,.012),box(flag+vec2(0.,.009*sin(t*4.+flag.x*34.)),vec2(.082,.03)));
        float arc=sin(a*7.+r*26.-t*2.1)+.68*cos(a*14.-r*38.+t*1.7);
        float edge=smoothstep(.59,1.,r+.044*arc);
        col=mix(col,vec3(.005,.047,.182),edge*.8);
        col+=vec3(.047,1.13,1.27)*edge*(.77+.35*arc);
        col+=vec3(.41,1.01,1.16)*smoothstep(.952,1.,r);
        col+=gold*(1.-smoothstep(.001,.008,abs(r-.839-.012*sin(a*6.+t))))*.82;
        float stars=abs(fract((a+.16*sin(t*.47))*3.81972+.5)-.5);
        col+=vec3(1.45,1.01,.48)*max(0.,1.-abs(r-.892)*23.-stars*7.);
        gl_FragColor=vec4(col,1.);
      }
    `
  });
  const pane=new T.Mesh(new T.CircleGeometry(7.55,96),mat);
  pane.position.set(0,8.44,.45);
  return pane;
}

function ocean(T,root,clock,vessel){
  // Store signed shoreline distances once. Waves, foam and turquoise shoals
  // then need no depth pass, screen sampling or per-pixel island loop.
  const geo=new T.PlaneGeometry(1550,1550,360,360).rotateX(-PI/2);
  const p=geo.attributes.position,distances=new Float32Array(p.count);
  for(let k=0;k<p.count;k++){
    let d=170;
    for(const i of ISLANDS){
      const x=p.getX(k)-i.x,z=p.getZ(k)-i.z;
      if(abs(x)<i.r+190&&abs(z)<i.r+190)d=Math.min(d,shore(i,x,z));
    }
    distances[k]=d;
  }
  geo.setAttribute('coast',new T.BufferAttribute(distances,1));
  const mat=new T.ShaderMaterial({
    uniforms:{clock,vessel},side:T.DoubleSide,
    vertexShader:`
      uniform float clock;
      attribute float coast;
      varying vec2 p;
      varying float d,crest,range;
      void main(){
        p=position.xz;
        d=coast;
        float w=sin(p.x*.24+p.y*.36-clock*1.82);
        float q=sin(p.y*.54-p.x*.09+clock*1.47);
        crest=w*.68+q*.32;
        vec3 pos=position;
        pos.y+=crest*.26;
        vec4 eye=modelViewMatrix*vec4(pos,1.);
        range=length(eye.xyz);
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      uniform float clock;
      uniform vec4 vessel;
      varying vec2 p;
      varying float d,crest,range;
      float hash(vec2 v){
        vec3 h=fract(v.xyx*vec3(.1031,.11369,.13787));
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
      float noise(vec2 v){
        vec2 id=floor(v), f=fract(v);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(id),hash(id+vec2(1,0)),f.x),mix(hash(id+vec2(0,1)),hash(id+vec2(1)),f.x),f.y);
      }
      void main(){
        float t=clock;
        float n=noise(p*.091+vec2(.05*t,-.16*t));
        float fleck=noise(p*vec2(.64,1.8)+vec2(t*.34,-t*.69)+n*2.);
        float shore=d+crest*.9+n*2.;
        vec3 deep=mix(vec3(.005,.112,.396),vec3(.002,.365,.636),n+.17*crest);
        vec3 reef=mix(vec3(.018,.73,.66),vec3(.003,.415,.589),smoothstep(2.,33.,shore));
        vec3 col=mix(reef,deep,smoothstep(21.,83.,shore+9.*n));
        float ripples=sin(p.y*1.72+p.x*.39-1.52*t+5.6*n+fleck);
        float gleam=sin(p.y*3.13-p.x*.77+2.1*t+4.*n);
        float clarity=1.-smoothstep(67.,238.,range);
        col+=vec3(.012,.085,.14)*(ripples*.38+fleck-.2)*clarity;
        float glitter=smoothstep(1.53,1.69,ripples*.69+gleam*.46+fleck*.68);
        float foam=1.-smoothstep(1.4,3.6,shore+fleck*2.);
        foam+=smoothstep(.85,.99,sin(shore*1.45-2.2*t+fleck*2.))*(1.-smoothstep(2.,13.,shore));
        float chop=smoothstep(.96,1.08,crest+.21*fleck)*smoothstep(.39,.81,fleck);
        vec2 off=p-vessel.xy;
        float a=vessel.z;
        float along=dot(off,vec2(sin(a),cos(a)));
        float side=abs(dot(off,vec2(cos(a),-sin(a))));
        float tail=max(0.,along+17.);
        float trail=1.-smoothstep(.43,3.2,abs(side-2.7-tail*.268+fleck*1.7));
        trail+=.73*(1.-smoothstep(2.,9.,side))*smoothstep(10.,17.,along);
        trail*=smoothstep(-19.,-12.,along)*(1.-smoothstep(15.,64.,along))*(.3+fleck)*vessel.w;
        float shade=1.-smoothstep(.76,1.24,length(vec2(side/7.2,along/19.3)));
        col*=1.-.55*shade;
        col=mix(col,vec3(.86,1.38,1.56),clamp(foam+chop*.79+trail,0.,1.));
        col+=vec3(.96,1.21,1.28)*glitter*clarity;
        col=mix(col,vec3(.27,.73,.9),smoothstep(140.,790.,range));
        gl_FragColor=vec4(col,1.);
      }
    `
  });
  root.add(new T.Mesh(geo,mat));
  // Continue the ocean to the horizon beyond the navigable area.
  const rim=new T.Mesh(new T.RingGeometry(764,1610,80).rotateX(-PI/2),
    new T.MeshBasicMaterial({color:0x7fd4ed,fog:false}));
  rim.position.y=-.65;
  root.add(rim);
}

function skyAndCliffs(T,root,Batch,random){
  const dome=new T.Mesh(new T.SphereGeometry(1580,48,30),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        vec3 sky=mix(vec3(.46,1.12,1.45),vec3(.02,.31,1.03),smoothstep(-.09,.27,d.y));
        sky=mix(sky,vec3(.018,.086,.43),smoothstep(.22,.82,d.y));
        float sun=dot(d,normalize(vec3(-.62,.38,-.72)));
        sky+=vec3(1.1,.91,.6)*(smoothstep(.87,1.,sun)*.6+smoothstep(.998,.9986,sun)*2.);
        gl_FragColor=vec4(sky,1.);
      }
    `
  }));
  root.add(dome);
  const clouds=new Batch(), cliffs=new Batch();
  for(let j=0;j<34;j++){
    const a=j*PI/17, x=970*sin(a),z=970*cos(a),y=22+random()*83;
    const size=22+random()*56;
    for(let k=-4;k<=4;k++){
      const h=size*(1-abs(k)*.17)*(.74+random()*.76);
      const u=x+k*size*.66*cos(a),v=z-k*size*.66*sin(a);
      clouds.rock(0xe3fbff,u,y+h*.41,v,size*.9,h,size*.9,1);
      clouds.rock(0xffffff,u,y+h*.75,v,size*.77,h*.76,size*.76,1);
    }
    clouds.rock(0xc9e8ff,x,y-13,z,2.97*size,12,size*1.85,1,[0,a,0]);
    if(j%4===0)continue;
    for(let k=0;k<4;k++){
      const ang=a+random()*.1,r=716+random()*42,h=random()*73+16;
      cliffs.rock(0x4483ab,r*sin(ang),-12,r*cos(ang),35,h,44,0,[.02,ang,.13]);
    }
  }
  clouds.mesh(root,'Cumulus Clouds').material.fog=false;
  cliffs.mesh(root,'Horizon Sea Cliffs');
}

function waterfall(T,root,clock){
  const curtain=new T.Mesh(new T.PlaneGeometry(22,42),new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock},
    vertexShader:`
      varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 p;
      uniform float clock;
      void main(){
        float s=.52+.27*sin(83.*p.x+2.*sin(12.*p.y+clock*6.))+.23*sin(39.*p.x+13.*p.y+clock*9.);
        gl_FragColor=vec4(mix(vec3(.027,.49,.85),vec3(1.1,1.4,1.5),s*s+1.-smoothstep(.0,.17,p.y)),1.);
      }
    `
  }));
  curtain.position.set(0,27,8);
  root.add(curtain);
}

function disposeTrees(...roots){
  const assets=new Set();
  for(const root of roots){
    root.removeFromParent();
    root.traverse(o=>{if(o.isMesh){assets.add(o.material);assets.add(o.geometry);}});
    root.clear();
  }
  for(const resource of assets)resource.dispose();
}

export function createPirateRealm(ctx) {
  const {THREE:T, scene,P,G,CAM,loco,keys={},groundY,toast,burst,addXp,onTreasure}=ctx;
  const def=PIRATE_REALM_DEF;
  const Batch=createShipyard(T);
  const clock={value:0}, vessel={value:new T.Vector4()};
  const portalGroup=new T.Group(),realmGroup=new T.Group();
  const ox=def.overworldX,oz=def.overworldZ,oy=Math.max(.55,groundY?.(ox,oz)??0)+.32;
  const overworldPos={x:ox,y:oy,z:oz};
  const approachPos={x:ox,y:oy,z:oz+8,face:PI};
  portalGroup.position.set(ox,oy,oz);
  realmGroup.position.set(X,Y,Z);
  realmGroup.visible=false;
  scene?.add(portalGroup,realmGroup);
  gate(Batch,portalGroup);
  portalGroup.add(portalSurface(T,clock));
  const spawnPos={x:X,y:Y+deckY(HELM_Z),z:Z+spawnZ+HELM_Z,face:PI};
  const ship={x:0,z:spawnZ,yaw:0,speed:0,turn:0};
  let active=false, sailing=false, walking=false, zoom=72, claimed=0;
  let boat,flags,wheel,barriers,shadow,whale,chart,savedPitch,currentIsland=0,course=-1,houseSys=null;
  const rotors=[],solids=[],gulls=[],chests=[],traders=[];
  const helm=new T.Vector3(),local=new T.Vector3();
  const mask=(1<<ISLANDS.length)-1;
  const taken=i=>!!(claimed&(1<<i));
  const count=()=>ISLANDS.filter((_,i)=>taken(i)).length;
  const doc=globalThis.document;
  const setMode=(name,on)=>doc?.body?.classList.toggle(name,on);

  // Keep all heavy meshes out of overworld startup. Build only on the first crossing.
  function build(){
    if(boat)return;
    let seed=940170;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    ocean(T,realmGroup,clock,vessel);
    skyAndCliffs(T,realmGroup,Batch,random);
    const portal=portalGroup.clone();
    portal.position.set(exitX,returnPos.y-Y,exitZ);
    portal.scale.setScalar(.55);
    realmGroup.add(portal);

    const housesRaw=[];
    for(const [i,isle] of ISLANDS.entries()){
      const root=new T.Group();
      root.position.set(isle.x,0,isle.z);
      realmGroup.add(root);
      buildIsland({Batch,root,isle,height,random,solids,rotors,housesOut:housesRaw});
      if(isle.type==='falls')waterfall(T,root,clock);
      const chest=treasure(Batch,root);
      chest.position.set(0,caches[i].y,isle.r*.67);
      const gem=new T.Mesh(new T.OctahedronGeometry(.83),new T.MeshBasicMaterial({color:0xffcc18}));
      gem.scale.y=1.49;
      chest.add(gem);
      const beacon=new T.Mesh(new T.CylinderGeometry(.21,.84,19,12),
        new T.MeshBasicMaterial({color:0xffc743,transparent:true,depthWrite:false,opacity:.39}));
      beacon.position.y=10.4;
      chest.add(beacon);
      chests.push(chest);
    }
    const cottagesRaw=housesRaw.filter(h=>h.kind==='cottage');
    buildPirateCottageCutawayMeshes(T,Batch,realmGroup,cottagesRaw);
    houseSys=createRealmHouseSystem({
      THREE:T,realmId:'pirate',realmGroup,centerX:X,centerZ:Z,floorY:Y,
      doorTheme:'pirate',streamThemes:['pirate','pirate_tower'],
      lightColor:0xffca62,lightIntensity:2.6,lightRange:22
    });
    housesRaw.forEach((h,idx)=>{
      if(h.kind==='cottage'){
        const scX=h.w/8.1;
        houseSys.addHouse({
          id:`pirate_cottage_${idx}`,name:h.name,theme:'pirate',
          x:h.worldX,z:h.worldZ,baseY:h.y,floorOffsetY:.26,yaw:0,
          shape:'rect',width:h.w,depth:h.d,wallHeight:3.55,
          roofHeight:(h.stories-1)*3.55+3.2,wallThick:.40,
          doorWidth:1.9,doorHeight:2.85,doorStyle:'swing',
          interiorScale:[scX,1.0,scX],
          porchBounds:{
            minX:-1.4,maxX:1.4,
            minZ:h.d*.5-.1,maxZ:h.d*.5+1.35,
            rampZ0:h.d*.5+.25,rampZ1:h.d*.5+1.35,
            y0:.26,y1:-.25
          },
          cutawayTargets:h.cutawayTargets
        });
      }else{
        houseSys.addHouse({
          id:`pirate_${h.kind}_${idx}`,name:h.name,theme:'pirate_tower',
          x:h.worldX,z:h.worldZ,baseY:h.y,floorOffsetY:h.floorOffsetY||.30,yaw:0,
          shape:'oct',radius:h.radius,wallHeight:h.wallHeight||4.5,
          roofHeight:h.roofHeight||16,wallThick:.50,
          doorWidth:2.05,doorHeight:3.0,doorStyle:'swing',
          interiorScale:[h.radius/4.6,1.0,h.radius/4.6],cutawayTargets:h.cutawayTargets
        });
      }
    });
    houseSys.finalize();
    ({boat,flags,wheel,barriers,shadow}=buildFlagship(T,Batch,realmGroup));
    const escort=caravel(Batch,realmGroup,0x2683ae);
    traders.push(escort,escort.clone(),escort.clone());
    realmGroup.add(traders[1],traders[2]);
    const life=seaLife(Batch,realmGroup);
    whale=life.whale;
    for(let i=0;i<12;i++){
      const bird=i===0?life.gull:life.gull.clone();
      if(i)realmGroup.add(bird);
      gulls.push(bird);
    }
    chart=doc?.getElementById('seaHud');
  }

  function enter(){
    build();
    active=true;
    setMode('on-sea',true);
    Object.assign(ship,{x:0,z:spawnZ,yaw:0,speed:0,turn:0});
    currentIsland=0;
    course=-1;
    savedPitch=CAM?.pitch;
    zoom=72;
    board();
    if(CAM)CAM.yaw=.66;
    update(0,clock.value,P?.pos,true);
  }
  function leave(){
    if(!active)return;
    active=false;
    changeMode('shore');
    if(CAM)CAM.pitch=savedPitch;
    setMode('on-sea',false);
  }
  function changeMode(mode){
    sailing=mode==='helm';
    walking=mode==='deck';
    if(!sailing)ship.turn=ship.speed=0;
    setMode('at-helm',sailing);
    setMode('on-deck',walking);
  }
  // Inverse yaw maps a world footprint back into the ship's deck plan.
  function fromWorld(x,z){
    const dx=x-X-ship.x,dz=z-Z-ship.z;
    const c=cos(ship.yaw),s=sin(ship.yaw);
    return local.set(dx*c-dz*s,0,dx*s+dz*c);
  }
  function toWorld(pos,x,z){
    const c=cos(ship.yaw),s=sin(ship.yaw);
    pos.x=X+ship.x+x*c+z*s;
    pos.z=Z+ship.z-x*s+z*c;
  }
  function pose(t){
    const bob=.145*sin(t*1.82+ship.z*.055)+.054*cos(t*2.3);
    boat.position.set(ship.x,bob,ship.z);
    // At anchor the ship heaves vertically without rolling the walking surface.
    boat.rotation.set(sailing ? .012*cos(t*1.58) : 0,ship.yaw,sailing ? .016*sin(t*1.44)+ship.turn*.04 : 0,'YXZ');
    wheel.rotation.z=ship.turn*1.76;
    flags.forEach((flag,i)=>{
      flag.rotation.y=.19*sin(t*5+i)+.28;
      flag.scale.y=flag.scale.x*(.91+.11*sin(t*6.4+i));
    });
    vessel.value.set(ship.x,ship.z,ship.yaw,Math.min(1,abs(ship.speed)/13));
    shadow.visible=sailing;
    if(!sailing||!P)return;
    shadow.material.opacity=1;
    shadow.position.set(0,deckY(HELM_Z)-deckY(0),HELM_Z);
    shadow.rotation.x=0;
    helm.set(0,deckY(HELM_Z),HELM_Z).applyQuaternion(boat.quaternion).add(boat.position);
    P.pos.set(X+helm.x,Y+helm.y,Z+helm.z);
    P.face=P.faceT=PI+ship.yaw;
  }
  function centerView(){
    if(CAM){CAM.yaw=ship.yaw;CAM.pitch=.264;}
  }
  function resetMotion(){
    if(!P)return;
    P.vel?.set(0,0,0);
    Object.assign(P,{speed:0,vy:0,grounded:true,flying:false,flyBoost:false,swimming:false,
      wading:false,swimFast:false,gliding:false,plunging:false,dash:0,flyAlt:0});
    keys._dashTap=keys._fTap=keys._spaceTap=false;
    loco?.reset?.();
  }
  function board(){
    if(!active||P?.dead)return false;
    if(P?.heroSkillT>0||P?.exSkillT>0||P?.ult>0||P?.skyUlt>0){
      toast?.('Finish your skill before boarding the ship');
      return false;
    }
    changeMode('helm');
    pose(clock.value);
    centerView();
    resetMotion();
    return true;
  }
  function walkDeck(){
    if(!active||!sailing||!P||P.dead)return false;
    changeMode('deck');
    pose(clock.value);
    // Stand to port of the wheel, aligned with the stairs and clear of both masts.
    toWorld(P.pos,-1.67,HELM_Z-.67);
    P.pos.y=Y+boat.position.y+deckY(HELM_Z);
    P.face=P.faceT=PI+ship.yaw;
    if(CAM){CAM.yaw=ship.yaw;CAM.pitch=.22;}
    resetMotion();
    return true;
  }
  function nearest(x,z) {
    let index=0,gap=Infinity;
    for(const [i,isle] of ISLANDS.entries()){
      const d=shore(isle,x-isle.x,z-isle.z);
      if(d<gap){index=i;gap=d;}
    }
    return {index,gap};
  }

  function disembark(){
    const {index,gap}=nearest(ship.x,ship.z);
    const isle=ISLANDS[index];
    const foot=fromWorld(P.pos.x,P.pos.z);
    const side=walking&&foot.x<0?-1:1;
    const exitZ=walking?foot.z:0;
    changeMode('shore');
    let x,z,heading;
    if(gap<=36){
      const a=Math.atan2(ship.x-isle.x,ship.z-isle.z);
      const r=shoreRadius(isle,a)-6.8;
      x=isle.x+sin(a)*r;
      z=isle.z+cos(a)*r;
      heading=Math.atan2(caches[index].x-x,caches[index].z-z);
      toast?.(isle.name+' · '+(taken(index)?'Treasure already claimed':'Follow the golden pillar of light'));
    }else{
      const offset=side*(halfBeam(exitZ)+3.05);
      x=ship.x+cos(ship.yaw)*offset+sin(ship.yaw)*exitZ;
      z=ship.z-sin(ship.yaw)*offset+cos(ship.yaw)*exitZ;
      heading=ship.yaw-PI*.5*side;
    }
    P.pos.set(X+x,Y+Math.max(-1.15,ground(x,z)),Z+z);
    collide(P.pos,.45);
    P.face=P.faceT=heading;
    if(CAM){CAM.yaw=heading+PI;CAM.pitch=.18;}
    resetMotion();
  }

  function steer(dt){
    if(!sailing||dt<=0||P?.dead)return;
    const target=keys.KeyS?-11:keys.KeyW?(keys.ShiftLeft||keys.ShiftRight?40:22):0;
    const turn=(keys.KeyA?1:0)-(keys.KeyD?1:0);
    ship.turn+=(turn-ship.turn)*(1-Math.exp(-7*dt));
    ship.speed+=(target-ship.speed)*(1-Math.exp(-(target===0?2.1:2.9)*dt));
    const angle=ship.turn*dt*(1.4-.009*abs(ship.speed));
    ship.yaw+=angle;
    if(CAM)CAM.yaw+=angle;
    ship.x-=sin(ship.yaw)*ship.speed*dt;
    ship.z-=cos(ship.yaw)*ship.speed*dt;
    const distance=hypot(ship.x,ship.z);
    if(distance>R-27){
      ship.x*=(R-27)/distance; ship.z*=(R-27)/distance;
      ship.speed*=.48;
    }
    const {index,gap}=nearest(ship.x,ship.z);
    const isle=ISLANDS[index];
    const margin=isle.type==='port'?29:24;
    if(gap<margin){
      const a=Math.atan2(ship.x-isle.x,ship.z-isle.z);
      ship.x+=sin(a)*(margin-gap);
      ship.z+=cos(a)*(margin-gap);
      ship.speed*=.32;
    }
    pose(clock.value);
  }
  function camera(eye,focus,aspect=16/9){
    const yaw=CAM.yaw+(CAM.freeYaw||0),pitch=clamp(CAM.pitch+(CAM.freePitch||0),.08,1.24);
    // Keep the whole hull clear of the controls on tall or narrow windows.
    const wide=smooth((aspect-.6)/.8);
    const offset=9*wide;
    const range=zoom+7*(1-wide)+Math.max(0,38/Math.max(.34,aspect)-72);
    const dist=range*cos(pitch);
    const x=X+ship.x,z=Z+ship.z;
    eye.set(x+sin(yaw)*dist,Y+9.6+range*sin(pitch),z+cos(yaw)*dist);
    eye.y=Math.max(eye.y,Y+ground(eye.x-X,eye.z-Z)+2);
    focus.set(x-8*sin(yaw)+offset*cos(yaw),Y+15.85,z-8*cos(yaw)-offset*sin(yaw));
  }

  function floorAt(x,z,feetY){
    if(active&&(walking||P?.flying)){
      const p=fromWorld(x,z);
      if(aboveHull(p.x,p.z))return Y+boat.position.y+deckY(p.z);
    }
    const u=x-X,v=z-Z;
    if(hypot(u,v)>R+80)return null;
    let y=Y+ground(u,v);
    if(houseSys){
      const hy=houseSys.floorAt(x,z,feetY);
      if(hy!==null&&hy>y)y=hy;
    }
    return y;
  }
  // Ease out to show the entire crest when facing the arch after fast travel.
  // Turning away or moving off the approach restores the normal chase view.
  function gateCamera(eye,focus,fov,aspect){
    if(!P||P.flying||P.dead||!portalGroup.visible)return;
    const x=P.pos.x-ox,z=P.pos.z-oz;
    if(z<0||z>24||abs(x)>12)return;
    const yaw=CAM.yaw+(CAM.freeYaw||0);
    const weight=smooth(z/4)*smooth((24-z)/10)*smooth((12-abs(x))/8)*smooth((cos(yaw)-.56)/.41);
    if(!weight)return;
    const distance=clamp(Math.max(14.6,19/aspect)/Math.tan(fov*PI/360),26,58);
    const d=distance-8;
    eye.x+=(P.pos.x+d*sin(yaw)-eye.x)*weight;
    eye.z+=(P.pos.z+d*cos(yaw)-eye.z)*weight;
    eye.y+=(oy+7.3+d*(CAM.pitch-.14+(CAM.freePitch||0))-eye.y)*weight;
    focus.y+=(oy+9.35-focus.y)*weight;
  }
  function overworldFloorAt(x,z){
    const d=hypot(x-ox,z-oz);
    if(d>=14)return null;
    return d<=9.8?oy:oy+((groundY?.(x,z)??oy)-oy)*smooth((d-9.8)/4.2);
  }
  function deckCamera(eye,focus){
    if(!walking||P.flying)return;
    const {x,z}=fromWorld(focus.x,focus.z);
    const end=fromWorld(eye.x,eye.z);
    const dx=end.x-x,dz=end.z-z;
    const length=dx*dx+dz*dz;
    if(length<.01)return;
    // Prevent a mast passing between the player and the orbiting camera.
    let fraction=1;
    for(const mast of MASTS){
      const t=clamp(((mast.z-z)*dz-x*dx)/length,0,1);
      const distance=hypot(x+t*dx,z+t*dz-mast.z);
      if(distance<mast.r+.44){
        const near=Math.max(.22,t-(mast.r+.2)/Math.sqrt(length));
        fraction=Math.min(fraction,near+(1-near)*smooth((distance-mast.r-.09)/.35));
      }
    }
    const total=Math.sqrt(length+(eye.y-focus.y)**2);
    fraction=Math.min(fraction,8.8/total,1);
    eye.lerp(focus,1-fraction);
    eye.y=clamp(eye.y,Y+boat.position.y+deckY(z+dz*fraction)+1.34,Y+9.04);
  }
  function deckCollision(pos,rad){
    let {x,z}=fromWorld(pos.x,pos.z);
    const x0=x,z0=z;
    // A projected circle against each rectangular obstacle lets the player
    // slide down railings and move around the wheel instead of getting stuck.
    for(const b of barriers){
      if(pos.y>Y+boat.position.y+b.top)continue;
      const dx=x-b.x,dz=z-b.z;
      const px=b.rx+rad-abs(dx),pz=b.rz+rad-abs(dz);
      if(px<=0||pz<=0)continue;
      if(px<pz)x+=dx<0?-px:px;
      else z+=dz<0?-pz:pz;
    }
    z=clamp(z,-17.55,16.85-rad);
    const span=halfBeam(z)-rad-.15;
    x=clamp(x,-span,span);
    if(x===x0&&z===z0)return false;
    toWorld(pos,x,z);
    return true;
  }
  function collide(pos,rad=.45){
    let x=pos.x-X,z=pos.z-Z;
    if(walking&&!P?.flying&&hypot(x-ship.x,z-ship.z)<24)return deckCollision(pos,rad);
    if(!sailing&&!walking&&pos.y<Y+4.15){
      const p=fromWorld(pos.x,pos.z);
      if(aboveHull(p.x,p.z,rad)){
        const span=halfBeam(p.z)+rad;
        if(17+rad-p.z<span-abs(p.x))p.z=17+rad;
        else if(p.z+19+rad<span-abs(p.x))p.z=-19-rad;
        else p.x=p.x<0?-span:span;
        toWorld(pos,p.x,p.z);
        return true;
      }
    }
    let houseHit=false;
    if(houseSys&&houseSys.collide(pos,rad)){
      x=pos.x-X;z=pos.z-Z;houseHit=true;
    }
    for(const s of solids){
      if(pos.y>=Y+s.top||(s.minY!=null&&pos.y+1.8<=Y+s.minY)||abs(x-s.x)>s.r+rad||abs(z-s.z)>s.r+rad)continue;
      const dx=x-s.x,dz=z-s.z,d=hypot(dx,dz);
      if(d<s.r+rad){
        x=s.x+(d>0?dx/d:1)*(s.r+rad);
        z=s.z+(d>0?dz/d:0)*(s.r+rad);
      }
    }
    const d=hypot(x,z),r=R-rad-2;
    if(d>r){x*=r/d;z*=r/d;}
    const hit=houseHit||abs(pos.x-X-x)>.00001||abs(pos.z-Z-z)>.00001;
    if(hit){pos.x=X+x;pos.z=Z+z;}
    return hit;
  }

  function chestNear(pos){
    return caches.findIndex((c,i)=>!taken(i)&&hypot(pos.x-X-c.x,pos.z-Z-c.z,pos.y-Y-c.y)<4.8);
  }
  function byShip(pos){
    const {x,z}=fromWorld(pos.x,pos.z);
    return aboveHull(x,z,5);
  }
  function atWheel(pos){
    const {x,z}=fromWorld(pos.x,pos.z);
    return hypot(x,z-WHEEL_Z)<2.58;
  }
  function atRail(pos){
    const {x,z}=fromWorld(pos.x,pos.z);
    return abs(x)>halfBeam(z)-1.94||z>15.2||z<-16;
  }
  function getInteractPrompt(pos){
    if(walking&&atWheel(pos))return '[E] Take the Helm';
    if(sailing||walking){
      if(walking&&!atRail(pos))return null;
      const {index,gap}=nearest(ship.x,ship.z);
      return gap<=36?'[E] Go Ashore · '+ISLANDS[index].name:walking?'[E] Set Sail':null;
    }
    if(chestNear(pos)>=0)return '[E] Open Chest';
    if(byShip(pos))return '[E] Board Crimson Gull';
    return houseSys?.getInteractPrompt(pos)??null;
  }
  function interact(pos){
    if(walking){
      if(atWheel(pos))return board();
      if(!atRail(pos))return false;
      disembark();return true;
    }
    if(sailing){disembark();return true;}
    const i=chestNear(pos);
    if(i<0){
      if(byShip(pos))return board();
      return houseSys?.interact(pos)??false;
    }
    claimed|=1<<i;
    if(course===i)course=-1;
    chests[i].visible=false;
    const last=claimed===mask;
    const xp=last?500:120,crystals=last?10:2;
    if(G)G.crystals=(G.crystals||0)+crystals;
    addXp?.(xp);
    burst?.(pos.x,pos.y+1.1,pos.z,54,0xffcc42,7,3.3);
    toast?.((last?'All six treasures found!':ISLANDS[i].name)+' · +'+xp+' XP · +'+crystals+' crystals');
    onTreasure?.();
    return true;
  }

  function update(dt,t,pos,inRealm){
    clock.value=t;
    if(!inRealm||!active)return;
    if((sailing||walking)&&pos&&hypot(pos.x-X-ship.x,pos.z-Z-ship.z)>24)changeMode('shore');
    pose(t);
    if(!sailing&&pos){
      const {x,z}=fromWorld(pos.x,pos.z);
      const deck=Y+boat.position.y+deckY(z);
      if(walking&&(!aboveHull(x,z,.6)||pos.y<deck-1.3||(P?.flying&&pos.y>deck+2.6)))changeMode('shore');
      if(!walking&&aboveHull(x,z)&&pos.y>=deck-.28&&pos.y<deck+2.5)changeMode('deck');
      if(walking&&P?.grounded&&!P.flying)pos.y=deck;
      if(walking&&!P?.flying){
        shadow.visible=true;
        shadow.position.set(x,deckY(z)-deckY(0)+.065,z);
        shadow.rotation.x=-Math.atan((deckY(z+.1)-deckY(z-.1))/.2);
        shadow.material.opacity=clamp(1-(pos.y-deck)*.4,0,1);
      }
    }
    for(const [i,chest] of chests.entries()){
      chest.visible=!taken(i);
      chest.children[0].rotation.y=t*1.8;
      chest.children[0].position.y=3.66+.32*sin(t*2.3);
    }
    for(const fan of rotors)fan.rotation.z=t*.64+.36;
    for(const [i,boat] of traders.entries()){
      const a=t*.064+i*2.1;
      const [x,z,r]=[[-111,-24,41],[137,-83,65],[24,232,78]][i];
      boat.position.set(x+cos(a)*r,.18*sin(t*1.63+i),z+sin(a)*r);
      boat.rotation.set(.035*sin(t*2),PI-a,.05*cos(t*1.63+i),'YXZ');
    }
    const a=t*.071;
    whale.position.set(99+53*cos(a),.62+1.37*sin(t*.8),86+53*sin(a));
    whale.rotation.set(.115*cos(t*.8),PI-a,.08*sin(t*.85),'YXZ');
    for(const [i,bird] of gulls.entries()){
      const h=t*.21+i*2.4;
      bird.position.set((i%2?-39:22)+cos(h)*(23+i*2),17+i*1.84+2*sin(t*.89+i),-42+26*sin(h));
      bird.rotation.set(.13*sin(t*2+i),PI-h,.43*sin(t+i),'YXZ');
      bird.scale.y=1+sin(t*4.7+i)*.68;
    }
    if(houseSys)houseSys.update(dt,t,pos);
    if(!pos)return;
    const x=pos.x-X,z=pos.z-Z;
    currentIsland=nearest(x,z).index;
    if(chart)updateHud(x,z);
  }

  function updateHud(x,z){
    const i=sailing&&course>=0?course:currentIsland;
    const isle=ISLANDS[i], c=caches[i];
    const edge=hypot(ship.x,ship.z)>R-38;
    const d=sailing?Math.max(0,shore(isle,ship.x-isle.x,ship.z-isle.z)):hypot(c.x-x,c.z-z);
    const label=sailing&&edge?'Sea Boundary':isle.name;
    const sub=sailing?(edge?'Turn ship around':Math.round(d)+' m to shore · M Chart'):(taken(i)?'Chest opened':'Treasure · '+Math.round(d)+' m');
    const aim=sailing?(edge?{x:0,z:0}:isle):c;
    const bearing=Math.atan2(aim.x-x,z-aim.z)+(sailing?ship.yaw:CAM?.yaw||0);
    const needle=chart.querySelector('#seaBearing');
    needle.style.transform='rotate('+bearing+'rad)';
    needle.hidden=!sailing&&taken(i);
    const speed=Math.round(abs(ship.speed)*1.944);
    const zDeck=walking?fromWorld(P.pos.x,P.pos.z).z:0;
    const area=zDeck>9.99?'Stern':zDeck<-11.99?'Bow':'Main Deck';
    const values={place:walking?'Crimson Gull':label,range:walking?area+' · Anchored':sub,loot:count()+' / 6',speed:speed+' kn'};
    if(walking)needle.hidden=true;
    for(const el of chart.querySelectorAll('[data-sea]')){
      const str=values[el.dataset.sea];
      if(el.textContent!==str)el.textContent=str;
    }
  }

  // The overview and compass share a north-up projection.
  const chartScale=.117;
  function pickIsland(mx,my,size){
    const x=mx*170/size-85,z=my*170/size-85;
    return ISLANDS.findIndex(i=>{
      const u=x-i.x*chartScale,v=z-i.z*chartScale;
      return hypot(u,v)<i.r*chartScale+2||(abs(u)<21&&abs(v-i.r*chartScale-4)<4);
    });
  }
  function setCourse(i){
    course=i===course?-1:i;
    toast?.(course<0?'Course cleared':(sailing?'Heading to ':'Press Y to board ship for ')+ISLANDS[i].name);
  }
  function drawChart(g,size=170){
    if(!P)return;
    g.save();
    const full=size>170;
    g.scale(size/170,size/170);
    g.translate(85,85);
    const scale=chartScale;
    const sea=g.createRadialGradient(0,0,10,0,0,115);
    sea.addColorStop(0,'#175370');sea.addColorStop(1,'#07172f');
    g.fillStyle=sea;g.fillRect(-85,-85,170,170);
    function circle(x,z,r){g.beginPath();g.arc(x,z,r,0,PI*2);}
    g.lineWidth=full?.24:.8;g.strokeStyle='#56859b';
    if(full){
      g.strokeStyle='#325975';
      for(let i=-8;i<=8;i++){
        g.beginPath();g.moveTo(i*10,85);g.lineTo(i*10,-85);g.moveTo(-85,i*10);g.lineTo(85,i*10);g.stroke();
      }
      g.strokeStyle='#7396a8';
      for(let i=0;i<72;i++){
        const a=PI*i/36,r=i%9===0?70:i%3===0?72:74;
        g.beginPath();g.moveTo(r*sin(a),r*cos(a));g.lineTo(76*sin(a),76*cos(a));g.stroke();
      }
    }
    for(let i=1;i<=3;i++){circle(0,0,i*25);g.stroke();}
    for(let j=0;j<8;j++){
      g.beginPath();g.moveTo(0,0);g.lineTo(sin(j*PI/4)*78,cos(j*PI/4)*78);g.stroke();
    }
    const px=(P.pos.x-X)*scale,pz=(P.pos.z-Z)*scale;
    if(course>=0){
      const target=ISLANDS[course];
      g.strokeStyle='#ffdf76';g.lineWidth=full?.85:1.7;
      g.setLineDash([2,1.8]);g.beginPath();g.moveTo(px,pz);
      g.lineTo(target.x*scale,target.z*scale);g.stroke();g.setLineDash([]);
    }
    for(const [j,i] of ISLANDS.entries()){
      g.beginPath();
      for(let k=0;k<=52;k++){
        const a=k*PI/26,r=shoreRadius(i,a);
        g.lineTo((i.x+sin(a)*r)*scale,(i.z+cos(a)*r)*scale);
      }
      if(full){
        g.lineWidth=7;g.strokeStyle='#196b83';g.stroke();
        g.lineWidth=3.6;g.strokeStyle='#43acad';g.stroke();
      }
      g.lineWidth=full?1.6:4;g.strokeStyle=course===j?'#ffdc64':full?'#ffe2a4':'#23889a';
      g.stroke();g.fillStyle=i.color;g.fill();
      if(full){
        const x=i.x*scale,z=i.z*scale;
        g.save();g.translate(x,z);
        g.fillStyle='#102943';g.textAlign='center';
        g.font='bold 8px Segoe UI Symbol';
        g.fillText(['⚓','✿','▲','☠','☀','≋'][j],0,1.6);
        g.font='bold 4.5px Segoe UI';
        const label=(taken(j)?'✓ ':'')+i.name,y=i.r*scale+5.5;
        g.lineWidth=1.9;g.strokeStyle='#0a243c';g.strokeText(label,0,y);
        g.fillStyle=course===j?'#ffdb68':'#fff3ce';g.fillText(label,0,y);g.restore();
      }
      if(!taken(j)){
        const c=caches[j],x=c.x*scale,z=c.z*scale,r=full?1.52:3;
        g.beginPath();g.moveTo(x-r,z-r);g.lineTo(x+r,z+r);g.moveTo(x+r,z-r);g.lineTo(x-r,z+r);
        g.lineWidth=full?1.1:2.4;g.strokeStyle='#672111';g.stroke();
      }
    }
    g.fillStyle='#ffdb83';g.font=full?'bold 4.8px Segoe UI':'bold 13px Segoe UI';g.textAlign='center';g.fillText('N',0,full?-78:-68);
    if(full){
      g.fillText('S',0,82);g.fillText('W',-80,1.8);g.fillText('E',80,1.8);
      g.font='bold 4px Segoe UI';g.fillText('CHESTS  '+count()+' / 6',-64,-75);
      g.fillText('×  Treasure',65,78);
    }
    if(!sailing){
      circle(ship.x*scale,ship.z*scale,3.6);g.fill();
    }
    g.translate(px,pz);
    if(full)g.scale(.51,.51);
    g.rotate(PI-P.face);g.beginPath();g.moveTo(0,-8);g.lineTo(5,6);g.lineTo(0,4);g.lineTo(-5,6);g.closePath();
    g.strokeStyle='#081c33';g.lineWidth=2.4;g.stroke();g.fillStyle='#fff';g.fill();
    g.restore();
  }

  function getStats(){
    let drawEstimate=0;
    realmGroup.traverse(o=>{if(o.isMesh)drawEstimate++;});
    return {drawEstimate,portalHeight:21.9,islands:ISLANDS.length,treasures:count(),sailing,walking,ship:{...ship}};
  }
  return {
    def,portalGroup,realmGroup,overworldPos,approachPos,spawnPos,returnPos,
    get sailing(){return sailing;},get walking(){return walking;},get active(){return active;},
    floorAt,overworldFloorAt,collide,enter,leave,update,interact,getInteractPrompt,
    isIndoor:pos=>houseSys?houseSys.isIndoor(pos):false,
    houseAt:(x,z,y)=>houseSys?houseSys.houseAt(x,z,y):null,
    constrainCamera:(eye,focus,dt,player)=>{if(houseSys&&!sailing&&!walking)houseSys.constrainCamera(eye,focus,dt,player);},
    getEnterableHouses:()=>houseSys?houseSys.getHouses():[],
    steer,camera,gateCamera,deckCamera,drawChart,pickIsland,setCourse,board,walkDeck,centerView,getStats,zoom:delta=>{zoom=clamp(zoom+delta*.039,43,103);},
    snapshot:()=>claimed, validate:v=>v===undefined||(Number.isInteger(v)&&v>=0&&v<=mask),
    restore:v=>{claimed=v??0;},
    dispose(){leave();if(houseSys){houseSys.dispose();houseSys=null;}disposeTrees(portalGroup,realmGroup);}
  };
}

