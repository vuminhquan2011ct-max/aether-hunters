// The loft, stairs, rails and walking surface all use the same stations.
// Coordinates are in metres from the keel. Negative Z points to the bow.
import { lantern, anchor, compass, sail, pennant } from './pirate_art.js';

const {sin,cos,PI,abs}=Math;
const amber=0xffbe43, brass=0xbf7224, mahogany=0x612d24, cedar=0x9a4827;
const navy=0x102545, teal=0x096676, red=0xc0282a, linen=0xffecc1, iron=0x212332, tar=0x301d25;
const stations=[
  [-19,.12,5.65],[-17,2.67,5.65],[-14,4.41,5.65],[-12,5.04,5.65],
  [-9,5.83,4.15],[-6,6.21,4.15],[0,6.42,4.15],[5.6,6.22,4.15],
  [10,5.88,6.35],[13.8,5.68,6.35],[17,5.13,6.35]
];
export const HELM_Z=14.15;
export const WHEEL_Z=12.88;
export const MASTS=[{z:-10.98,h:23.6,r:.34},{z:-.55,h:32.6,r:.46},{z:9.03,h:15.88,r:.28}];

function sample(z,k){
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i];
    if(z<=b[0])return a[k]+(b[k]-a[k])*Math.max(0,(z-a[0])/(b[0]-a[0]));
  }
  return stations[stations.length-1][k];
}
export const halfBeam=z=>sample(z,1);
export const deckY=z=>sample(z,2);
export const aboveHull=(x,z,pad=0)=>z>=-19-pad&&z<=17+pad&&abs(x)<=halfBeam(z)+pad;

function hull(b){
  const bands=[[-.44,.44,mahogany],[-.12,.75,red],[.07,.86,amber],[.1,.87,teal],
    [.17,.91,brass],[.2,.92,cedar],[.28,.94,mahogany],[.36,.96,brass],[.39,.97,amber],
    [.42,.98,navy],[.66,1,brass],[.7,1,amber],[.72,1,cedar],[.81,1,mahogany],
    [.89,1.01,navy],[.96,1.018,amber],[1,1.02,brass]];
  for(let j=1;j<stations.length;j++){
    const [za,wa,ha]=stations[j-1],[zb,wb,hb]=stations[j];
    for(let i=1;i<bands.length;i++){
      const [l,u,c]=bands[i-1],[h,w]=bands[i];
      for(const sign of [-1,1]){
        b.face(c,[sign*wa*u,ha*l,za],[sign*wb*u,hb*l,zb],[sign*wb*w,hb*h,zb],[sign*wa*w,ha*h,za],.87+sign*.13);
      }
      if(j===stations.length-1)b.face(c,[-wb*u,hb*l,zb],[wb*u,hb*l,zb],[wb*w,hb*h,zb],[-wb*w,hb*h,zb]);
    }
    for(const sign of [-1,1]){
      const a=[sign*wa,ha,za],d=[sign*wb,hb,zb];
      b.line(mahogany,a,d,.17);
      for(const y of [.33,.66,1.04,1.13]){
        b.line(y>1?(y===1.04?mahogany:amber):brass,[a[0],ha+y,za],[d[0],hb+y,zb],y===1.04?.125:.046);
      }
      const posts=Math.ceil((zb-za)/1.08);
      for(let k=0;k<posts;k++){
        const z=za+(zb-za)*k/posts,x=sign*halfBeam(z),y=deckY(z);
        b.post(cedar,x,y+.55,z,.099,1.1,.099,8);
        b.post(amber,x,y+.88,z,.131,.17,.131,8);
        b.post(navy,x,y+.19,z,.14,.32,.14,8);
      }
    }
  }
  for(let i=0;i<21;i++){
    const z=-12.6+i*1.33,y=deckY(z);
    for(const sign of [-1,1]){
      const x=sign*halfBeam(z);
      if(i%2){
        b.box(tar,x,y*.542,z,.18,.95,.95);
        b.line(iron,[x*.96,y*.542,z],[x+sign*.61,y*.542,z],.27,12);
        b.line(brass,[x+sign*.5,y*.542,z],[x+sign*.58,y*.542,z],.314,12);
        b.line(0x080c1a,[x+sign*.59,y*.542,z],[x+sign*.626,y*.542,z],.19,12);
      }else{
        b.box(amber,x,y*.54,z,.082,.39,.39,[PI/4,0,0]);
      }
    }
  }
}

// Long planks with staggered joints, caulk, grain and rows of pegs.
function planking(b){
  const colors=[0xc57a46,0xc47742,0xd58a4c,0xca7640,0xd5864b,0xc07941,0xd09154];
  for(let j=1;j<stations.length;j++){
    const [za,wa,ha]=stations[j-1],[zb,wb,hb]=stations[j];
    const steps=Math.round(abs(hb-ha)/.15);
    b.face(mahogany,[-wa,ha-.035,za],[wa,ha-.035,za],[wb,hb-.035,zb],[-wb,hb-.035,zb]);
    if(steps){
      for(let i=0;i<steps;i++){
        const z0=za+(zb-za)*i/steps,z1=z0+(zb-za)/steps;
        const z=(z0+z1)*.5,y=deckY(z),w=halfBeam(z);
        b.box(cedar,0,y-.107,z,w*2,.209,z1-z0);
        b.box(i%2?0xd59458:0xe09c5f,0,y,z,w*2,.038,z1-z0-.014);
        b.box(brass,0,y+.023,hb>ha?z0+.023:z1-.023,w*2,.018,.047);
        for(const s of [-1,1])b.box(navy,s*2.83,y+.026,z,.16,.014,z1-z0);
      }
      for(const sign of [-1,1]){
        for(const y of [.51,1.04])b.line(y===.51?brass:mahogany,[sign*2.85,ha+y,za],[sign*2.85,hb+y,zb],y===.51?.043:.092);
        for(let k=0;k<=4;k++){
          const z=za+(zb-za)*k/4;
          b.post(mahogany,sign*2.85,deckY(z)+.53,z,.103,1.07,.103,8);
          b.rock(amber,sign*2.85,deckY(z)+1.09,z,.136,.147,.136);
        }
      }
      continue;
    }
    for(let i=-15;i<15;i++){
      const left=i/15,right=(i+.966)/15;
      const span=zb-za,split=za+span*(.25+((i+15)*3%7)*.081);
      for(const [z1,z2] of [[za+.012,split-.012],[split+.012,zb-.012]]){
        const w1=halfBeam(z1),w2=halfBeam(z2);
        const c=colors[(j*5+i+15+(z1<split?0:3))%colors.length];
        b.face(c,[w1*left,ha,z1],[w1*right,ha,z1],[w2*right,ha,z2],[w2*left,ha,z2]);
        if(w1>2.8){
          b.post(mahogany,w1*(left+.016),ha+.004,z1+.075,.022,.011,.022,5);
          const u=left+.044;
          b.face(0xb46535,[w1*u,ha+.006,z1+.1],[w1*u+.017,ha+.006,z1+.1],[w2*(u-.009),ha+.006,z2-.12]);
        }
      }
    }
  }
  compass(b,0,4.185,2.85,2.05);
  // Flush grating over the cargo hold.
  b.box(mahogany,0,4.19,-5.26,3.7,.096,3.33);
  b.box(iron,0,4.244,-5.26,3.32,.045,2.97);
  for(let i=-6;i<=6;i++){
    b.box(cedar,i*.25,4.29,-5.26,.084,.083,2.97);
    b.box(cedar,0,4.29,-5.26+i*.23,3.32,.078,.076);
  }
}

function stern(b){
  b.box(mahogany,0,4.35,17.09,10.36,2.96,.31);
  b.box(navy,0,4.48,17.26,9.9,2.26,.29);
  for(const y of [3.14,3.37,5.54,5.79,6.11,7.41]){
    b.box(y===7.41?mahogany:amber,0,y,17.25,10.71,.132,.41);
  }
  for(let j=-4;j<=4;j++){
    const x=j*1.05;
    b.box(brass,x,4.48,17.46,.99,1.94,.21);
    b.box(j%2?0xff9e33:0xffc75f,x,4.48,17.59,.79,1.69,.084);
    for(const y of [4.15,4.8])b.box(mahogany,x,y,17.66,.85,.078,.058);
    b.box(mahogany,x,4.48,17.66,.07,1.79,.074);
  }
  b.rock(navy,0,3.11,17.59,1.55,1.51,.34,1);
  b.ring(amber,0,3.12,17.82,1.31,.123);
  anchor(b,0,3.07,17.95,1.31);
  for(let j=-9;j<=9;j++){
    const x=j*.55;
    b.post(cedar,x,6.91,17,.081,1.05,.094,8);
    b.post(amber,x,7.19,17,.12,.18,.12,8);
  }
  for(const s of [-1,1]){
    const x=s*4.93;
    for(let j=0;j<5;j++){
      const u=s*(1.28+j*.75);
      b.line(amber,[u,2.87,17.5],[u+s*.65,2.18+j*.15,17.49],.112);
    }
    b.post(navy,x,6.95,16.84,.26,2.98,.21,8);
    for(const h of [5.7,6.3,7.51,8.19])b.post(amber,x,h,16.84,.31,.14,.31,8);
    lantern(b,x,9,16.84,1.49);
    b.box(amber,x,4.27,17.31,.28,2.8,.42);
  }
}

function gun(b,x,z){
  const s=Math.sign(x),y=deckY(z);
  b.box(mahogany,x,y+.32,z,1.9,.4,.87);
  for(const side of [-1,1]){
    b.box(cedar,x,y+.55,z+.39*side,2,.43,.16);
    for(const t of [-1,1]){
      b.line(tar,[x+t*.64,y+.245,z+side*.37],[x+t*.64,y+.245,z+side*.59],.24,12);
      b.box(amber,x+t*.64,y+.245,z+side*.61,.14,.13,.06);
    }
  }
  const p=d=>[x+s*d,y+.92+d*.12,z];
  b.line(iron,p(-.82),p(1.94),.318,14);
  b.rock(iron,...p(-.8),.35,.35,.35,1);
  b.line(tar,p(1.94),p(1.986),.217,12);
  for(const d of [-.83,-.43,.28,1.74])b.line(brass,p(d),p(d+.11),.351,14);
}

function barrel(b,x,y,z){
  const levels=[[0,.44],[.14,.47],[.64,.547],[1.16,.47],[1.27,.44]];
  for(let j=1;j<levels.length;j++){
    const [a,r]=levels[j-1],[h,w]=levels[j];
    b.post(cedar,x,y+(a+h)*.5,z,r,h-a,w,12);
  }
  for(const h of [.13,.36,.93,1.15])b.post(iron,x,y+h,z,h<.2||h>1?.49:.538,.085);
  b.post(0xcd8644,x,y+1.28,z,.39,.033,.39,12);
  b.post(mahogany,x+.11,y+1.31,z,.075,.05,.075,8);
}

function crate(b,x,y,z){
  b.box(0xb26b39,x,y+.54,z,1.13,1.08,1.12);
  for(const t of [-1,1]){
    for(const s of [-1,1]){
      b.box(mahogany,x+.52*t,y+.53,z+.52*s,.134,1.1,.134);
      b.box(cedar,x+.52*t,y+.54+.49*s,z,.132,.13,1.19);
      b.box(cedar,x,y+.54+.49*s,z+.52*t,1.19,.13,.13);
    }
    b.box(0xe89f5e,x+.577*t,y+.54,z,.068,1.39,.14,[.785,0,0]);
    b.box(0xe89f5e,x,y+.54,z+.577*t,1.39,.14,.068,[0,0,.785]);
  }
}

function brassWheel(Batch,boat,b){
  b.box(mahogany,0,6.94,WHEEL_Z-.41,.34,1.18,.44);
  b.box(brass,0,6.46,WHEEL_Z-.41,.88,.2,.84);
  b.line(amber,[0,7.56,WHEEL_Z-.49],[0,7.56,WHEEL_Z+.22],.18,12);
  const w=new Batch();
  for(const r of [.802,.893])w.ring(r>.85?mahogany:brass,0,0,0,r,.067);
  for(let j=0;j<10;j++){
    const a=j*PI/5,p=d=>[d*sin(a),d*cos(a),0];
    w.line(cedar,p(.13),p(1.04),.048,8);
    w.line(amber,p(.68),p(.78),.071,8);
    w.line(mahogany,p(.958),p(1.12),.074,8);
    w.rock(amber,...p(1.12),.079,.079,.079);
  }
  w.ring(amber,0,0,0,.268,.054);
  w.line(navy,[0,0,-.105],[0,0,.126],.236,14);
  w.box(amber,0,0,.14,.226,.226,.063,[0,0,.785]);
  const wheel=w.mesh(boat,'Brass-Bound Helm Wheel');
  wheel.position.set(0,7.56,WHEEL_Z);
  return wheel;
}

function rig(b){
  for(const {z,h,r} of MASTS){
    const y=deckY(z);
    b.post(mahogany,0,(h+y)/2,z,r,h-y,r*.45,12);
    b.post(iron,0,y+.18,z,r*1.82,1.06,r*1.34,12);
    for(const k of [.11,.64,1.54,2.68])b.post(amber,0,y+k,z,r*(k<1?1.92:1.12),.138);
    const top=h*.733;
    b.post(cedar,0,top,z,.66,1.21,1.27,12);
    b.post(amber,0,top+.63,z,1.31,.103,1.31,12);
    b.rock(amber,0,h,z,.37,.51,.37);
    for(const side of [-1,1]){
      // Ratlines taper into the fighting tops. Leave the central lane clear.
      const p=(k,v)=>{
        const u=z+(k-1.5)*.75;
        return [side*((halfBeam(u)-.12)*(1-v)+.46*v),(deckY(u)+1)*(1-v)+top*v,u*(1-v)+z*v];
      };
      for(let k=0;k<4;k++){
        b.line(tar,p(k,0),p(k,1),.046);
        b.rock(brass,...p(k,.02),.139,.232,.139);
      }
      for(let j=1;j<22;j++)b.line(tar,p(0,j/24),p(3,j/24),.034);
    }
  }
  // Fore and aft stays, jib and gilt carved prow.
  b.line(mahogany,[0,5.52,-16],[0,9.2,-24.18],.196);
  b.line(amber,[0,8.88,-23.59],[0,9.2,-24.18],.214);
  b.line(tar,[0,9.2,-24.18],[0,23,-10.98],.049);
  b.line(tar,[0,23,-10.98],[0,32.06,-.55],.05);
  b.line(tar,[0,15.5,9.03],[0,32.06,-.55],.048);
  b.face(linen,[0,9.4,-23.3],[0,21.88,-11.62],[0,9.02,-13.33]);
  b.face(red,[0,9.4,-23.3],[0,9.02,-13.33],[0,8.56,-13.4]);
  for(const side of [-1,1]){
    b.line(tar,[side*4.99,7.5,16.6],[0,15.6,9.03],.055);
    b.line(tar,[side*4.93,6.76,-12.3],[0,9.1,-24],.052);
    b.rock(brass,side*.48,5.89,-19.22,.81,.89,1.83,1);
    for(let i=0;i<5;i++)b.face(i%2?amber:brass,[side*.59,5.5,-19.7],
      [side*(3.8-i*.32),8.49-i*.63,-17],[side*2.92,6.68-i*.42,-16.81]);
    b.rock(navy,side*.6,6.77,-20.18,.11,.185,.184);
  }
  b.rock(amber,0,6.58,-20,.73,.85,.92,1);
  b.rock(brass,0,6.38,-20.96,.43,.36,.96);

  sail(b,-10.49,16.52,6.92,7.28,linen,false);
  sail(b,-10.69,21.65,5.12,4.49,red,false);
  sail(b,.06,22.21,8.71,10.72,linen,true);
  sail(b,-.2,29.55,6.45,6.58,linen,false);
  // Aft lateen sail on a sloping gaff, clear of the wheel and stairs.
  b.line(mahogany,[0,14.89,8.72],[0,12.62,16.8],.13);
  b.face(red,[0,14.59,9.39],[0,12.55,16.48],[0,10.35,15.07],[0,11.59,9.4]);
  b.face(amber,[0,11.69,9.4],[0,10.45,15.07],[0,10.15,15.12],[0,11.4,9.41]);
  b.line(mahogany,[0,11.48,9.03],[0,10.14,15.34],.11);
}

export function buildFlagship(T,Batch,root){
  const boat=new T.Group();
  boat.name='Crimson Gull · Three-Masted Warship';
  root.add(boat);
  const b=new Batch(),barriers=[];
  const block=(x,z,rx,rz,h)=>barriers.push({x,z,rx,rz,top:deckY(z)+h});
  hull(b);
  planking(b);
  stern(b);
  rig(b);
  const wheel=brassWheel(Batch,boat,b);
  block(0,WHEEL_Z-.15,1.1,.34,2.31);
  for(const mast of MASTS)block(0,mast.z,mast.r*1.48,mast.r*1.48,mast.h);
  for(const side of [-1,1]){
    for(const z of [-7.34,-3.35,.59,4.53]){
      const x=side*(halfBeam(z)-1.31);
      gun(b,x,z);
      block(x,z,1.13,.64,1.36);
    }
    for(const [a,z] of [[4.54,11.74],[4.57,13.05],[3.53,12.55],[3.54,-13.46]]){
      const x=side*a,y=deckY(z);
      barrel(b,x,y,z);block(x,z,.52,.52,1.3);
    }
    for(const z of [14.42,15.61]){
      const x=side*4.13;
      crate(b,x,deckY(z),z);block(x,z,.59,.59,1.12);
    }
    for(const [a,d] of [[5.6,10],[-12,-9]]){
      block(side*2.85,(a+d)/2,.105,(d-a)/2,2.2);
    }
    for(const z of [-14,5.48,10.07]){
      const y=deckY(z),x=side*halfBeam(z);
      b.post(mahogany,x,y+.94,z,.16,1.98);
      lantern(b,x,y+2.48,z,.97);
    }
    // Coiled hawser and a belaying pin by each gunwale.
    const x=side*3.71;
    for(let i=0;i<5;i++)b.ring(0xd3934b,x,4.203,2.34,.23+.083*i,.044,[PI/2,0,0]);
    b.post(mahogany,x,4.38,2.34,.15,.54);
    b.post(amber,x,4.67,2.34,.23,.077);
    block(x,2.34,.25,.25,.64);
    for(let j=0;j<4;j++){
      const n=j*PI/2;
      b.line(cedar,[side*3.48,7.13,10.64],[side*3.48+.58*cos(n),7.13,10.64+.58*sin(n)],.075);
    }
  }
  // Forward capstan and anchor cables.
  const wz=-15.14;
  b.post(mahogany,0,6.23,wz,.54,1.16,.43,12);
  for(const y of [5.82,6.74])b.post(brass,0,y,wz,.64,.15,.64,12);
  for(let j=0;j<6;j++){
    const a=j*PI/3;
    b.line(cedar,[0,6.55,wz],[1.18*cos(a),6.55,wz+1.18*sin(a)],.066);
    b.ring(0xe0b378,0,5.94+j*.077,wz,.52,.046,[PI/2,0,0]);
  }
  block(0,wz,.84,.84,1.26);
  for(const s of [-1,1]){
    b.post(teal,s*3.48,6.75,10.64,.29,.78,.24);
    b.post(amber,s*3.48,7.18,10.64,.31,.12);
    block(s*3.48,10.64,.46,.46,.89);
  }
  b.mesh(boat,'Hull, Deck, Cannons & Sails');
  const flags=MASTS.map(({z,h},j)=>{
    const f=pennant(Batch,boat);
    f.position.set(0,h-.29,z);
    f.scale.setScalar(j===1?1.42:.96);
    return f;
  });
  // Soft contact shadows follow the ship, including at night or with shadow
  // maps disabled. Batch the static footprints into a single transparent mesh.
  const footprints=[];
  for(const o of barriers){
    if(o.rz>1)continue;
    footprints.push([o.x,o.z,o.rx*1.44+.41,o.rz*1.42+.36]);
  }
  footprints.push([0,-5.26,2.72,2.38]);
  function shade(patches){
    const pts=[],rgba=[];
    for(const [x,z,w,d] of patches){
      for(let i=0;i<20;i++){
        pts.push(x,deckY(z)+.04,z);
        rgba.push(.022,.013,.042,.54);
        for(const j of [i,i+1]){
          const a=j*PI/10,v=z+sin(a)*d;
          pts.push(x+cos(a)*w,deckY(v)+.04,v);
          rgba.push(.022,.013,.042,0);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
      vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false
    }));
    boat.add(mesh);
    return mesh;
  }
  shade(footprints);
  const shadow=shade([[0,0,.51,.43]]);
  shadow.visible=false;
  return {boat,flags,wheel,barriers,shadow};
}
