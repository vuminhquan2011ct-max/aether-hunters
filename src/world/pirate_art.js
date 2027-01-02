// All art is built in metres, relative to the waterline. Static shapes are
// flattened into one indexed mesh per moving part or island, with baked light.
const TAU = Math.PI * 2;
const { sin, cos, hypot } = Math;
const gold = 0xffb42c, brass = 0xc36b23, ivory = 0xffefca, wood = 0x87432a;
const dark = 0x391f2a, navy = 0x122344, red = 0xd62738, ink = 0x17152a;

export function createShipyard(T) {
  const forms = new Map();
  const m = new T.Matrix4(), v = new T.Vector3(), n = new T.Vector3(), q = new T.Quaternion();
  const up = new T.Vector3(0,1,0), s = new T.Vector3(), e = new T.Euler();
  const sun = new T.Vector3(-.55,.8,.44).normalize();
  const color = new T.Color();
  function form(key, make) {
    if (!forms.has(key)) forms.set(key,make());
    return forms.get(key);
  }

  class Batch {
    xyz = [];
    rgb = [];
    indices = [];

    shape(g, tint, x,y,z, w,h,d, rot) {
      const {position,normal} = g.attributes;
      const base = this.xyz.length/3;
      if (rot !== q) q.setFromEuler(e.set(...(rot || [0,0,0])));
      m.compose(v.set(x,y,z), q, s.set(w,h,d));
      color.set(tint);
      for (let i=0; i<position.count; i++) {
        v.fromBufferAttribute(position,i).applyMatrix4(m);
        n.fromBufferAttribute(normal,i).divide(s).normalize().applyQuaternion(q);
        const light = Math.max(0,n.dot(sun)), sky = n.y*.12;
        const k = .59+light*.49+sky;
        this.xyz.push(v.x,v.y,v.z);
        this.rgb.push(color.r*k,color.g*(k+.04),color.b*(.97+sky));
      }
      if (g.index) for (const i of g.index.array) this.indices.push(base+i);
      else for(let i=0;i<position.count;i++)this.indices.push(base+i);
    }

    box(c,x,y,z,w,h,d,rot) {
      this.shape(form('box',()=>new T.BoxGeometry()),c,x,y,z,w,h,d,rot);
    }
    rock(c,x,y,z,w,h,d,detail=0,rot) {
      this.shape(form('r'+detail,()=>new T.DodecahedronGeometry(1,detail)),c,x,y,z,w,h,d,rot);
    }
    post(c,x,y,z,r,h,top=r,sides=10,rot) {
      const ratio = Math.round(100*top/r)/100;
      this.shape(form(sides+'/'+ratio,()=>new T.CylinderGeometry(ratio,1,1,sides)),c,x,y,z,r,h,r,rot);
    }
    line(c,a,b,r,sides=6) {
      const len=v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).length();
      if(len<.0001)return;
      q.setFromUnitVectors(up,v.normalize());
      this.post(c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,sides,q);
    }
    ring(c,x,y,z,r,t,rot) {
      this.shape(form('o'+t/r,()=>new T.TorusGeometry(1,t/r,6,40)),c,x,y,z,r,r,r,rot);
    }
    face(c,a,b,d,f,k=1) {
      const i=this.xyz.length/3;
      this.xyz.push(...a,...b,...d);
      this.indices.push(i,i+1,i+2);
      if(f){this.xyz.push(...f);this.indices.push(i,i+2,i+3);}
      color.set(c).multiplyScalar(k);
      for(let j=0;j<(f?4:3);j++)this.rgb.push(color.r,color.g,color.b);
    }
    terrain(radius, sample){
      // Share vertices so sand, grass and contact shadows blend across faces.
      const step=radius/50, cells=122;
      for(let j=0;j<=cells;j++)for(let i=0;i<=cells;i++){
        const x=(i-cells/2)*step,z=(j-cells/2)*step;
        const h=sample(x,z,color);
        const id=this.xyz.length/3;
        this.xyz.push(x,h,z);
        this.rgb.push(color.r,color.g,color.b);
        if(i&&j&&x*x+z*z<radius*radius*1.46){
          const prev=id-cells-1;
          this.indices.push(prev-1,id-1,prev,prev,id-1,id);
        }
      }
    }
    mesh(root,name) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
      g.setIndex(this.indices);
      const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
      mesh.name=name;
      root.add(mesh);
      return mesh;
    }
  }
  return Batch;
}

// The portal and flagship share cast-brass lights, wind roses and anchors.
export function lantern(b,x,y,z,s=1){
  b.post(navy,x,y-.48*s,z,.39*s,.15*s,.45*s,8);
  b.post(0xffdd69,x,y,z,.32*s,.88*s,.42*s,8);
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    b.line(brass,[x+.33*s*sin(a),y-.4*s,z+.33*s*cos(a)],
      [x+.44*s*sin(a),y+.45*s,z+.44*s*cos(a)],.032*s);
  }
  b.post(gold,x,y+.46*s,z,.52*s,.12*s,.52*s,8);
  b.post(navy,x,y+.74*s,z,.51*s,.46*s,.1*s,8);
  b.rock(gold,x,y+s,z,.13*s,.23*s,.13*s);
}

export function anchor(b,x,y,z,r,c=gold){
  const p=(u,v)=>[x+u*r,y+v*r,z];
  b.ring(c,x,y+.74*r,z,r*.19,r*.056);
  b.line(c,p(0,.57),p(0,-.79),r*.069);
  b.line(c,p(-.44,.32),p(.44,.32),r*.063);
  for(const side of [-1,1]){
    b.line(c,p(0,-.79),p(.42*side,-.64),r*.076);
    b.line(c,p(.42*side,-.64),p(.73*side,-.31),r*.076);
    b.face(c,p(.86*side,-.13),p(.43*side,-.27),p(.76*side,-.56));
  }
}

export function compass(b,x,y,z,r){
  const floor=[Math.PI/2,0,0];
  b.post(navy,x,y-.033,z,r,.062,r,40);
  for(const k of [1,.94,.69])b.ring(k===.94?brass:gold,x,y,z,k*r,r*.011,floor);
  for(let i=0;i<32;i++){
    const a=TAU*i/32;
    const p=(angle,d)=>[x+r*d*sin(angle),y+.016,z+r*d*cos(angle)];
    b.line(gold,p(a,.91),p(a,i%2?.85:.8),.007*r);
    if(i%2)continue;
    const k=i%4?.49:i%8?.69:.91;
    b.face(i%4?brass:ivory,p(a,0),p(a,k),p(a+.37,.22));
    b.face(gold,p(a,0),p(a,k),p(a-.37,.22));
  }
  b.post(brass,x,y+.026,z,.105*r,.05,.105*r,16);
}

export function gate(Batch,root) {
  const b=new Batch(), teal=0x079ba6, aqua=0x77fcf2;
  const center=8.44;
  // Compass dais with an open walk-through threshold, flanked by lanterns.
  for(let i=0;i<4;i++)b.post([navy,brass,wood,navy][i],0,-2.03+i*.54,0,11.85-i*.53,.64,11.85-i*.53,48);
  for(let i=0;i<48;i++){
    const a=TAU*i/48;
    const p=(k,r)=>[r*sin(a+k),-.075,r*cos(a+k)];
    b.face(i%2?0xa95a32:0xc07541,p(0,4),p(0,10.19),p(.129,10.19),p(.129,4));
    if(i%2===0)b.post(gold,9.36*sin(a),-.024,9.36*cos(a),.12,.08,.12,8);
  }
  for(const r of [4.2,9,9.89])b.ring(gold,0,-.022,0,r,.089,[Math.PI/2,0,0]);
  compass(b,0,-.015,0,4.08);
  b.ring(navy,0,center,0,8.32,1.12);
  for(const [r,z,c,t] of [[9.26,.57,brass,.34],[9.16,.84,gold,.135],[8.91,.94,ivory,.048],
    [7.84,1.05,gold,.21],[7.56,.85,teal,.19],[7.37,.74,aqua,.095],[7.82,-.81,gold,.34]]){
    b.ring(c,0,center,z,r,t);
  }
  for(let i=-18;i<=18;i++){
    const a=i*TAU/48;
    const p=(r,z)=>[r*sin(a),center+r*cos(a),z];
    b.box(i%2?gold:ivory,...p(8.44,1.16),.092,i%2?.32:.57,.14,[0,0,-a]);
    if(i%4!==0)continue;
    b.line(wood,p(9,.02),p(10.62,.02),.27);
    b.rock(gold,...p(10.54,.02),.49,.49,.49);
    for(const [k,c,w] of [[1.18,gold,.99],[1.29,navy,.78],[1.38,aqua,.56]]){
      b.box(c,...p(8.43,k),w,w,.17,[0,0,.785-a]);
    }
  }
  for(const side of [-1,1]){
    const x=side*10.85;
    // Two tower masts with tapered feet and gilded fighting tops.
    b.post(wood,x,8.55,-.65,.84,19.7,.42,12);
    for(const [y,r,h,c] of [[.24,1.94,2.4,navy],[1.47,1.86,.32,gold],[2.2,1.43,1.25,teal],
      [2.98,1.54,.32,brass],[3.35,1.3,.46,gold],[4.12,.97,1.09,navy],[4.67,.99,.16,gold],
      [14.73,.86,.33,gold],[16.08,1.49,1.76,navy],[16.94,1.67,.32,gold]]){
      b.post(c,x,y,-.65,r,h,r,12);
    }
    for(let j=0;j<7;j++)b.post(brass,x,5.7+1.17*j,-.65,.81-.035*j,.16);
    lantern(b,x,18.19,-.65,2.18);
    const bx=side*13.37;
    b.line(gold,[side*9.61,15.56,0],[side*16.05,15.56,0],.14);
    b.rock(gold,side*16.13,15.56,0,.32,.32,.32);
    // Split silk banners. Each strip is cut against the same fold profile.
    for(let j=0;j<24;j++){
      const u=j/12-1, v=u+1/12;
      const p=(k,h)=>[bx+k*2.08,15.52-h,.11+.18*sin(8*k)+.033*h];
      const tail=k=>9.8+1.29*Math.abs(k);
      const c=j===1||j===22?gold:j===0||j===23?navy:red;
      b.face(c,p(u,0),p(v,0),p(v,tail(v)),p(u,tail(u)),.83+.16*cos(u*8));
      b.face(gold,p(u,tail(u)),p(v,tail(v)),p(v,tail(v)+.21),p(u,tail(u)+.21));
    }
    b.ring(0xffb93f,bx,10.42,.75,1.6,.064);
    anchor(b,bx,10.38,.81,1.68,ivory);
    for(const n of [0,1]){
      const z=n?6.1:1.18, lx=side*(n?7.08:8.05);
      b.post(navy,lx,1.06,z,.49,2.46,.36,8);
      for(const y of [.12,.48,1.99,2.28])b.post(gold,lx,y,z,.54,.16,.54,8);
      lantern(b,lx,2.99,z,1.27);
    }
    for(let j=0;j<23;j++){
      const a=j/22;
      b.ring(j%2?brass:gold,side*(7.05+a),2.03-3.84*a*(1-a),6.08-4.9*a,.163,.037,[0,1.33,j*1.8]);
    }
    // Ropes strung from the crown, with signal pennants.
    const line=t=>[side*(1.38+9.5*t),19.5-2.3*t-5.6*t*(1-t),-.7];
    for(let j=0;j<16;j++){
      const a=line(j/16),d=line((j+1)/16);
      b.line(dark,a,d,.064);
      if(j%2)b.face(j%4===1?gold:red,a,d,[(a[0]+d[0])/2,a[1]-.97,-.69]);
    }
    // Layered feather-shaped gilding around the skull crest.
    for(let j=0;j<4;j++){
      const u=side*(7.85-j*.56),v=20.63-j*1.25;
      const p=[side*1.67,17.37-j*.35,1.42];
      b.face(j%2?brass:gold,p,[u,v,1.2],[u-side*.87,v-1.45,1.68],[side*3,16.74-j*.37,1.61]);
      b.line(ivory,p,[u,v,1.2],.063);
    }
  }
  // The ship's star-eyed skull in relief, wearing a three-cornered hat.
  b.rock(navy,0,17.98,1.35,3.21,3.4,1.45,1);
  b.ring(gold,0,17.98,1.66,3.17,.24);
  b.rock(ivory,0,17.94,2.81,2.24,1.88,1.07,1);
  for(let k=-2;k<=2;k++)b.box(ivory,k*.49,16.52,3.16,.44,1.5,.77);
  for(const side of [-1,1])b.rock(ink,.91*side,18.04,3.74,.65,.64,.27,1);
  for(let i=0;i<4;i++){
    const a=i*TAU/4;
    b.face(gold,[.91+.64*sin(a),18.04+.64*cos(a),4.06],[.91+.2*sin(a+.78),18.04+.2*cos(a+.78),4.05],
      [.91,18.04,4.07],[.91+.2*sin(a-.78),18.04+.2*cos(a-.78),4.05]);
  }
  b.face(ink,[0,17.67,3.95],[-.26,17.12,3.95],[.26,17.12,3.95]);
  b.rock(red,0,19.01,2.93,2.53,.57,1.39,1);
  b.rock(navy,0,20.09,2.48,2.29,1.68,1.39,1);
  for(const side of [-1,1]){
    const a=[0,19.51,4.17],d=[side*3.41,20.55,3.44];
    b.face(navy,[0,19.19,4.16],[side*2.6,19.17,3.71],d,a);
    b.line(gold,a,d,.18);
    b.line(brass,[0,19.21,4.1],[side*2.58,19.23,3.74],.092);
  }
  b.box(gold,0,20.13,4.21,.94,.94,.22,[0,0,.785]);
  b.box(aqua,0,20.13,4.39,.59,.59,.21,[0,0,.785]);
  return b.mesh(root,'Pirate Gate · Wave Crown');
}

// Square-rigged caravel. The hull is lofted along a keel, with planks,
// raised stern, gunwales, ratlines, wheel, carriage guns and a twin-tailed flag.
export function caravel(Batch,root,cloth=ivory) {
  const b=new Batch();
  const hull = [[-8,.08,3.2],[-7,1.33,2.88],[-5,2.36,2.39],[-2,2.82,2.22],
    [1,2.83,2.23],[3.8,2.63,2.49],[5.5,2.49,3.12],[7,2.22,3.26]];
  const bands = [[-1,.6,dark],[.06,.82,0xb6482c],[.17,.88,gold],[.27,.88,navy],
    [.36,.92,wood],[.49,.94,0x673227],[.57,.97,0x95462f],[.63,.98,gold],
    [.69,1,navy],[.93,1.02,brass],[1,1.04,gold]];
  for(let j=1;j<hull.length;j++){
    const [za,wa,ha]=hull[j-1],[zb,wb,hb]=hull[j];
    for(let i=1;i<bands.length;i++){
      const [l,u,c]=bands[i-1],[h,w]=bands[i];
      for(const side of [-1,1]){
        b.face(c,[side*wa*u,ha*l,za],[side*wb*u,hb*l,zb],[side*wb*w,hb*h,zb],[side*wa*w,ha*h,za],.8+.2*side);
      }
      if(j===hull.length-1)b.face(c,[-wb*u,hb*l,zb],[wb*u,hb*l,zb],[wb*w,hb*h,zb],[-wb*w,hb*h,zb]);
    }
    for(let i=0;i<14;i++){
      const x=i/7-1,r=x+.14;
      b.face(i%2?0xd38b50:0xc77a40,[wa*x,ha,za],[wb*x,hb,zb],[wb*r,hb,zb],[wa*r,ha,za]);
    }
    for(const side of [-1,1]){
      const p=[side*wa,ha+.61,za],o=[side*wb,hb+.61,zb];
      b.line(wood,p,o,.12);
      b.line(gold,p,[side*wa,ha,za],.085);
      b.post(wood,(p[0]+o[0])/2,(ha+hb)/2+.3,(za+zb)/2,.085,.66);
    }
  }
  b.box(wood,0,3.85,7,4.55,.17,.19);
  for(let i=-3;i<=3;i++){
    b.box(brass,i*.65,3.5,7,.09,.72,.12);
    b.box(gold,i*.65,2.45,7.08,.58,.72,.06);
    b.box(0xff8834,i*.65,2.45,7.13,.44,.58,.06);
    b.box(dark,i*.65,2.45,7.18,.05,.62,.05);
    b.box(dark,i*.65,2.45,7.18,.48,.05,.05);
  }
  b.ring(gold,0,1.46,7.12,.46,.085);
  b.box(gold,0,1.46,7.16,.39,.39,.08,[0,0,.785]);
  for(const side of [-1,1]){
    const x=side*2.15;
    b.post(dark,x,4.1,6.85,.09,1.8);
    b.post(0xffb039,x,4.74,6.85,.28,.64,.36,6);
    b.post(navy,x,5.19,6.85,.46,.32,.09,6);
    for(let j=-1;j<=1;j++){
      b.box(ink,side*2.83,1.83,j*1.98,.16,.53,.78);
      b.line(navy,[x,1.8,j*1.98],[side*3.23,1.8,j*1.98],.2,8);
    }
    for(let j=0;j<4;j++){
      b.line(dark,[side*2.84,2.36,j*.52-1],[side*.14,12,0],.034);
    }
    for(let j=0;j<11;j++){
      const h=j*.068;
      b.line(wood,[side*(2.84-2.7*h),2.36+h*9.64,h-1],[side*(2.84-2.7*h),2.36+h*9.64,.56*(1-h)],.029);
    }
    b.line(dark,[0,14,0],[side*2.65,3.7,4.1],.031);
  }
  b.post(wood,0,8.65,0,.245,13,.14);
  b.post(wood,0,6,-4.85,.18,8,.1);
  b.line(wood,[0,2.5,-6.7],[0,4.7,-11],.15);
  b.line(dark,[0,14.1,0],[0,4.7,-11],.031);
  b.face(ivory,[0,9.6,-5.15],[0,4.7,-10.6],[0,3.9,-5.15]);
  b.post(wood,0,10.12,0,.65,.76,1.07);
  b.post(gold,0,10.55,0,1.09,.13);
  b.post(gold,0,3.32,4.6,.14,1.13);
  b.ring(wood,0,3.91,4.6,.54,.085);
  for(let i=0;i<4;i++){
    const a=TAU*i/8;
    b.line(brass,[.73*sin(a),3.91+.73*cos(a),4.6],[-.73*sin(a),3.91-.73*cos(a),4.6],.042);
  }

  sail(b,-5,8.6,3.35,4.8,red,false);
  sail(b,.23,13.43,3.16,3,cloth,false);
  sail(b,.42,9.92,4.54,6,cloth,true);
  b.rock(gold,0,15.31,0,.26,.26,.26);
  return b.mesh(root,'Crimson Gull');
}

export function sail(b,z,y,w,h,tint,mark){
  b.line(wood,[-w-.37,y+.06,z],[w+.37,y+.06,z],.119);
  for(const side of [-1,1]){
    b.line(dark,[side*w,y,z],[0,y+1.4,z],.036);
    b.line(wood,[side*w,y,z],[side*w*.87,y-h,z],.049);
  }
  // Bowed canvas with a scalloped hem, rope seams and contrast edging.
  function point(u,v,off=0){
    return [w*u*(1-.12*v+.09*sin(v*Math.PI)),y-v*(h-.41*(1-u*u)),
      z+.17+.92*sin(v*Math.PI)*(.93-.32*u*u)+off];
  }
  for(let i=0;i<20;i++)for(let j=0;j<16;j++){
    const l=(i-10)/10,r=l+.1,a=j/16,d=a+1/16;
    let c=i===0||i===19||j===15?red:j===14?gold:tint;
    b.face(c,point(l,a),point(r,a),point(r,d),point(l,d),
      .71+.21*sin(a*Math.PI)+.07*cos(i*2.4)+.12*(1-r));
  }
  if(!mark)return;
  // Original insignia: a navy skull with a gold star eye, crossed cutlasses
  // and a crimson head scarf. Project the ink onto the same bowed sail.
  const pt=(x,y,l=0)=>point(x*.36,.46+y*.289,.085+l*.026);
  function disc(c,x,y,rx,ry,l){
    for(let i=0;i<24;i++){
      const a=i*TAU/24,d=(i+1)*TAU/24;
      b.face(c,pt(x,y,l),pt(x+cos(a)*rx,y+sin(a)*ry,l),pt(x+cos(d)*rx,y+sin(d)*ry,l));
    }
  }
  for(const sign of [-1,1]){
    for(let i=-10;i<10;i++){
      const p=i/10,r=p+.1;
      b.face(navy,pt(p*1.32,p*sign-.1),pt(r*1.32,r*sign-.1),pt(r*1.32,r*sign+.1),pt(p*1.32,p*sign+.1));
    }
    for(const side of [-1,1])disc(navy,side*1.35,sign, .16,.17,1);
  }
  disc(navy,0,-.15,1,.91,2);
  for(let i=-1;i<=1;i++)b.face(navy,pt(i*.33-.14,.42,3),pt(i*.33+.14,.42,3),pt(i*.33+.14,.97,3),pt(i*.33-.14,.97,3));
  disc(ivory,-.39,-.04,.24,.26,5);
  for(let i=0;i<4;i++){
    const a=TAU*i/4;
    b.face(gold,pt(.38+.37*sin(a),-.04+.37*cos(a),6),pt(.38+.16*sin(a+.785),-.04+.16*cos(a+.785),6),pt(.38,-.04,6),pt(.38+.16*sin(a-.785),-.04+.16*cos(a-.785),6));
  }
  b.face(ivory,pt(0,.15,6),pt(-.12,.39,6),pt(.12,.39,6));
  for(let j=0;j<8;j++){
    const p=j/8,q=(j+1)/8;
    b.face(red,pt(2*p-1,-.73-.25*p,7),pt(2*q-1,-.73-.25*q,7),
      pt(2*q-1,-.38-.23*q,7),pt(2*p-1,-.38-.23*p,7));
  }
  b.face(red,pt(-.85,-.64,7),pt(-1.57,-.43,7),pt(-1.25,-.18,7));
}

export function pennant(Batch,root) {
  const b=new Batch();
  for(let j=0;j<2;j++)for(let i=0;i<10;i++){
    function p(k,edge){
      const u=k/10;
      return [4.65*u-.96*edge*u,-.33*u-(j+edge)*.74+.12*sin(u*6),.31*sin(7*u)+u*.76];
    }
    b.face(j?0xbf112c:red,p(i,0),p(i+1,0),p(i+1,1),p(i,1));
  }
  const f=b.mesh(root,'Swallowtail Pennant');
  f.position.set(0,15.1,0);
  return f;
}

export function treasure(Batch,root){
  const b=new Batch();
  b.box(wood,0,.57,0,2.25,1.1,1.42);
  b.post(red,0,1.14,0,.71,2.24,.71,12,[0,0,Math.PI/2]);
  for(const x of [-1,-.59,.59,1]){
    b.box(gold,x,.62,0,.13,1.2,1.51);
    b.post(gold,x,1.14,0,.755,.13,.755,12,[0,0,Math.PI/2]);
  }
  for(const y of [.12,1.11])b.box(brass,0,y,0,2.32,.18,1.57);
  b.box(gold,0,1.1,.82,.45,.5,.12);
  b.box(navy,0,1.13,.9,.14,.19,.04);
  return b.mesh(root,'Pirate Chest');
}

function palm(b,x,y,z,h,angle){
  const bend=h*.21;
  const at=u=>[x+bend*u*u*cos(angle),y+h*u,z+bend*u*u*sin(angle)];
  for(let i=0;i<8;i++)b.line(i%2?0x884325:0xb26737,at(i/8),at((i+1)/8),h*(.046-i*.0024));
  const [tx,ty,tz]=at(1);
  for(let i=0;i<11;i++){
    const a=i*2.4+angle,r=h*(i%2?.68:.55),rise=i%2?.17:.32;
    function leaf(t,w){
      const a1=a+t*.25,wide=w*r*(.06+.154*sin(t*Math.PI))*(1-t*t);
      return [tx+r*t*cos(a1)-wide*sin(a1),ty+h*(t*rise*2.4-t*t*.64)-Math.abs(wide)*.5,tz+r*t*sin(a1)+wide*cos(a1)];
    }
    for(let j=0;j<5;j++){
      const t=j/5,u=t+.2;
      for(const side of [-1,1])b.face([0x359935,0x68bc28,0x138949,0x91ca29][i%4],
        leaf(t,0),leaf(u,0),leaf(u,side),leaf(t+.05,side),side===1?1:.66);
    }
  }
  for(let j=0;j<3;j++)b.rock(0x8d4923,tx+.38*sin(j*2),ty-.32,tz+.38*cos(j*2),.34,.44,.34);
}

function cottage(b,x,y,z,w,stories,tile,houseOut){
  const d=w*.84, wt=.40, gh=3.55;
  const hx=w*.5, hz=d*.5, dw=1.9, dh=2.85;
  // Deeply grounded stone foundation + full-width wooden interior floor slab extended into walls (zero terrain peek!)
  b.box(0xb58d64,x,y-1.02,z,w+.24,2.32,d+.24);
  b.box(0x8d5732,x,y+.15,z,w+.06,.24,d+.06);
  // Front wooden entry step outside doorway
  b.box(wood,x,y+.02,z+hz+.46,dw+.6,.28,.92);
  // Hollow 1F exterior stucco walls (back, left, right, and front split around doorway!)
  b.box(0xf9cc87,x,y+gh*.5,z-hz+wt*.5,w,gh,wt);
  b.box(0xf9cc87,x-hx+wt*.5,y+gh*.5,z,wt,gh,d-wt*2+.04);
  b.box(0xf9cc87,x+hx-wt*.5,y+gh*.5,z,wt,gh,d-wt*2+.04);
  const segW=(w-dw)*.5;
  b.box(0xf9cc87,x-hx+segW*.5,y+gh*.5,z+hz-wt*.5,segW,gh,wt);
  b.box(0xf9cc87,x+hx-segW*.5,y+gh*.5,z+hz-wt*.5,segW,gh,wt);
  b.box(0xf9cc87,x,y+dh+(gh-dh)*.5,z+hz-wt*.5,dw+.04,gh-dh,wt);
  // Open wooden doorframe surrounding the hollow entrance (animated door sits here!)
  b.box(wood,x-dw*.5-.08,y+dh*.5+.12,z+hz+.02,.18,dh+.08,.48);
  b.box(wood,x+dw*.5+.08,y+dh*.5+.12,z+hz+.02,.18,dh+.08,.48);
  b.box(wood,x,y+dh+.22,z+hz+.02,dw+.36,.20,.50);
  // Corner timber posts, 1F timber belt, windows & striped harbor awning
  for(const side of [-1,1]){
    b.box(wood,x+side*w*.48,y+gh*.5,z+hz,.24,gh,.21);
    const a=x+side*w*.30,c=y+1.94,dz=z+hz+.03;
    b.box(ivory,a,c,dz,1.42,1.76,.20);
    b.box(navy,a,c,dz+.12,1.08,1.42,.14);
    b.box(tile,a,c,dz+.24,.13,1.44,.11);
    b.box(wood,a,c-.84,dz+.15,1.52,.16,.42);
    b.box(0x266784,x+side*w*.504,c,z,.13,1.53,1.72);
  }
  b.box(wood,x,y+3.45,z,w+.15,.28,w*.89);
  for(let i=-3;i<=3;i++)b.box(i%2?ivory:tile,x+i*.71,y+3.12,z+hz+1,.72,.2,2,[.31,0,0]);
  if(houseOut) houseOut.push({kind:'cottage',x,y,z,w,d,stories,tile});
}

function lighthouse(Batch,root,b,x,y,z,h,cutawayOut){
  // Grounded navy stone plinth (floor surface at y + 0.35)
  b.post(navy,x,y-.65,z,6.8,2.0,6.6,16);
  // Hollow 1F octagonal ivory-and-crimson base room (y + 0.35 .. y + 4.95, doorway on +Z!)
  const wallH=4.6, rOut=5.62, ap=rOut*Math.cos(Math.PI/8)-.26;
  const segLen=rOut*Math.sin(Math.PI/8)*2+.22;
  for(let k=1;k<8;k++){
    const ang=k*Math.PI/4;
    b.box(k%2?ivory:0xf2e4c6,x+Math.sin(ang)*ap,y+.35+wallH*.5,z+Math.cos(ang)*ap,segLen,wallH,.54,[0,ang,0]);
  }
  const dw=2.1, dh=3.05, jw=(segLen-dw)*.5;
  b.box(ivory,x-dw*.5-jw*.5,y+.35+wallH*.5,z+ap,jw,wallH,.54);
  b.box(ivory,x+dw*.5+jw*.5,y+.35+wallH*.5,z+ap,jw,wallH,.54);
  b.box(ivory,x,y+.35+dh+(wallH-dh)*.5,z+ap,dw+.08,wallH-dh,.54);
  // Timber doorframe
  b.box(wood,x-dw*.5-.10,y+.35+dh*.5,z+ap+.06,.22,dh+.08,.62);
  b.box(wood,x+dw*.5+.10,y+.35+dh*.5,z+ap+.06,.22,dh+.08,.62);
  b.box(wood,x,y+.35+dh+.12,z+ap+.06,dw+.42,.24,.64);

  // Upper lighthouse tower & glowing lantern gallery in 1 cutaway mesh!
  const up=new Batch();
  for(let i=1;i<6;i++){
    up.post(i%2?red:ivory,x,y+(i+.5)*h/6+1.8,z,5.72-i*.44,h/6+.03,5.28-i*.44,16);
    up.box(navy,x,y+(i+.5)*h/6+1.8,z+5.41-i*.44,1.46,2.36,.35);
  }
  const cy=y+h+2;
  up.post(navy,x,cy,z,3.52,1.56,5.64,16);
  up.post(gold,x,cy+.84,z,5.66,.36,5.66,16);
  up.post(0xffcf50,x,cy+3,z,2.57,5,2.57);
  up.post(0xfff3bb,x,cy+3,z,2.61,2,2.61);
  for(let i=0;i<14;i++){
    const a=i*TAU/14;
    up.post(navy,x+2.8*cos(a),cy+3,z+2.8*sin(a),.16,5);
    up.post(navy,x+5.23*cos(a),cy+1.76,z+5.23*sin(a),.08,1.65);
  }
  up.ring(navy,x,cy+2.5,z,5.23,.14,[Math.PI/2,0,0]);
  up.post(red,x,cy+7.1,z,4.2,3.6,.33,16);
  up.post(gold,x,cy+9.68,z,.24,3.2);
  up.rock(gold,x,cy+11.3,z,.63,.72,.63);
  const upMesh=up.mesh(root,'Lighthouse Upper Cutaway');
  if(cutawayOut) cutawayOut.push(upMesh);
  return upMesh;
}

function windmill(Batch,root,b,x,y,z,rotors,cutawayOut){
  // Grounded stone plinth & hollow 1F octagonal millhouse base (y + 0.25 .. y + 4.75, doorway on +Z!)
  b.post(0xc6b49a,x,y-.65,z,5.4,1.8,5.2,12);
  const wallH=4.5, rOut=5.12, ap=rOut*Math.cos(Math.PI/8)-.24;
  const segLen=rOut*Math.sin(Math.PI/8)*2+.20;
  for(let k=1;k<8;k++){
    const ang=k*Math.PI/4;
    b.box(ivory,x+Math.sin(ang)*ap,y+.25+wallH*.5,z+Math.cos(ang)*ap,segLen,wallH,.50,[0,ang,0]);
  }
  const dw=2.05, dh=3.0, jw=(segLen-dw)*.5;
  b.box(ivory,x-dw*.5-jw*.5,y+.25+wallH*.5,z+ap,jw,wallH,.50);
  b.box(ivory,x+dw*.5+jw*.5,y+.25+wallH*.5,z+ap,jw,wallH,.50);
  b.box(ivory,x,y+.25+dh+(wallH-dh)*.5,z+ap,dw+.08,wallH-dh,.50);
  b.box(wood,x-dw*.5-.10,y+.25+dh*.5,z+ap+.05,.22,dh+.08,.58);
  b.box(wood,x+dw*.5+.10,y+.25+dh*.5,z+ap+.05,.22,dh+.08,.58);
  b.box(wood,x,y+.25+dh+.12,z+ap+.05,dw+.42,.22,.60);

  // Upper windmill tower & conical red cap in 1 cutaway mesh!
  const up=new Batch();
  up.post(ivory,x,y+9.6,z,4.82,10.8,3.15,12);
  up.post(red,x,y+17,z,4.49,5.9,.22);
  up.post(wood,x,y+14.5,z,4.62,.42);
  const upMesh=up.mesh(root,'Windmill Upper Cutaway');
  if(cutawayOut) cutawayOut.push(upMesh);

  const fan=new Batch();
  for(let j=0;j<4;j++){
    const a=j*TAU/4;
    fan.box(wood,5*sin(a),5*cos(a),0,.33,11,.5,[0,0,-a]);
    fan.box(ivory,6.6*sin(a)+.82*cos(a),6.6*cos(a)-.82*sin(a),0,1.66,7.2,.17,[0,0,-a]);
    for(let k=3;k<11;k+=2)fan.box(red,k*sin(a)+.82*cos(a),k*cos(a)-.82*sin(a),.16,1.83,.18,.16,[0,0,-a]);
  }
  fan.rock(gold,0,0,0,1.2,1.2,1.33);
  const blades=fan.mesh(root,'Windmill Blades');
  blades.position.set(x,y+12.69,z+4.22);
  rotors.push(blades);
  return upMesh;
}

export function buildPirateCottageCutawayMeshes(T,Batch,root,cottages){
  // 1 InstancedMesh for ALL 20 cottage gabled roofs + chimneys (1 DC!)
  const rb=new Batch();
  const w=1.0;
  for(const side of [-1,1]){
    rb.box(0xffffff,side*w*.275,1.32,0,w*.69,.4,w*1.05,[0,0,-side*.60]);
    rb.box(0x942c25,side*w*.55,-.04,0,.3,.5,w*1.09);
    rb.face(ivory,[-w*.5,0,side*w*.42],[w*.5,0,side*w*.42],[0,2.7,side*w*.42]);
  }
  rb.box(brass,0,2.65,0,.48,.42,w*1.08);
  rb.box(0xf4bc7d,.21,2.2,-.12,.14,3.69,.15);
  rb.box(wood,.21,4.0,-.12,.18,.45,.18);
  const roofGeo=new T.BufferGeometry();
  roofGeo.setAttribute('position',new T.Float32BufferAttribute(rb.xyz,3));
  roofGeo.setAttribute('color',new T.Float32BufferAttribute(rb.rgb,3));
  roofGeo.setIndex(rb.indices);
  const roofMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const roofIM=new T.InstancedMesh(roofGeo,roofMat,Math.max(1,cottages.length));
  roofIM.name='PirateCottageRoofsIM';
  roofIM.frustumCulled=false;

  // 1 InstancedMesh for ALL upper stories (2F/3F) across multi-story cottages (1 DC!)
  const ub=new Batch();
  ub.box(0xf9cc87,0,3.55*.5,0,1.0,3.55,.84);
  ub.box(wood,0,3.45,0,1.02,.28,.89);
  for(const side of [-1,1]){
    ub.box(wood,side*.48,3.55*.5,.42,.03,3.55,.03);
    ub.box(ivory,side*.28,1.94,.43,.19,1.94,.03);
    ub.box(navy,side*.28,1.94,.45,.15,1.55,.02);
    ub.box(wood,side*.28,1.01,.45,.21,.17,.06);
    ub.box(0x266784,side*.504,1.94,0,.02,1.53,.21);
  }
  const upperGeo=new T.BufferGeometry();
  upperGeo.setAttribute('position',new T.Float32BufferAttribute(ub.xyz,3));
  upperGeo.setAttribute('color',new T.Float32BufferAttribute(ub.rgb,3));
  upperGeo.setIndex(ub.indices);
  let upperTotal=0;
  for(const c of cottages) upperTotal+=Math.max(0,(c.stories||1)-1);
  const upperIM=new T.InstancedMesh(upperGeo,roofMat,Math.max(1,upperTotal));
  upperIM.name='PirateCottageUppersIM';
  upperIM.frustumCulled=false;

  const m=new T.Matrix4(), p=new T.Vector3(), q=new T.Quaternion(), s=new T.Vector3();
  const col=new T.Color();
  let uIdx=0;
  for(let i=0;i<cottages.length;i++){
    const c=cottages[i];
    const h=c.stories*3.55;
    p.set(c.worldX,c.y+h,c.worldZ);
    s.set(c.w,1,c.w);
    m.compose(p,q,s);
    roofIM.setMatrixAt(i,m);
    // Warm-blended tile color tint
    col.setHex(c.tile).lerp(new T.Color(0xffffff),0.32);
    roofIM.setColorAt(i,col);
    c.cutawayTargets=[{type:'instanced',mesh:roofIM,index:i,matrix:m.clone()}];
    for(let st=1;st<c.stories;st++){
      p.set(c.worldX,c.y+st*3.55,c.worldZ);
      s.set(c.w,1,c.w);
      m.compose(p,q,s);
      upperIM.setMatrixAt(uIdx,m);
      c.cutawayTargets.push({type:'instanced',mesh:upperIM,index:uIdx,matrix:m.clone()});
      uIdx++;
    }
  }
  if(upperTotal===0){
    p.set(0,-50,0); s.set(0.0001,0.0001,0.0001); m.compose(p,q,s);
    upperIM.setMatrixAt(0,m);
  }
  roofIM.instanceMatrix.needsUpdate=true;
  if(roofIM.instanceColor) roofIM.instanceColor.needsUpdate=true;
  upperIM.instanceMatrix.needsUpdate=true;
  root.add(roofIM,upperIM);
  return {roofIM,upperIM};
}

function skull(b,x,y,z,r) {
  const piece=(c,u,v,d,w,h,l,rot)=>b.rock(c,x+u*r,y+v*r,z+d*r,w*r,h*r,l*r,1,rot);
  piece(0xe6c089,0,.97,0,1.13,1.11,.87);
  piece(0xb99063,0,-.03,0,.8,.56,.73);
  for(const side of [-1,1]){
    piece(ink,.46*side,.94,.73,.36,.33,.14,[0,.28*side,.32*side]);
    piece(0xff652f,.46*side,.91,.876,.056,.066,.04);
    for(const j of [-1,1])b.line(ivory,[x+r*side*.8,y+r*.6,z-.2*r],[x+r*side*1.58,y+r*(.6+j*.94),z-.2*r],r*.123);
  }
  piece(dark,0,.53,.839,.115,.174,.07);
  for(let i=-2;i<=2;i++)b.box(ivory,x+i*.235*r,y+.106*r,z+.72*r,.21*r,.44*r,.32*r);
  b.post(0x77992a,x,y+r*1.93,z,.68*r,.16*r,.36*r,14);
}

// The same height function feeds physics, the triangulated beaches and props.
export function buildIsland({Batch,root,isle,height,random,solids,rotors,housesOut}){
  const b=new Batch(),{x:X,z:Z,r,type}=isle;
  const yAt=(x,z)=>height(isle,x,z);
  const shades=[];
  const solid=(x,z,w,h)=>{
    solids.push({x:X+x,z:Z+z,r:w,minY:yAt(x,z)-2,top:yAt(x,z)+h});
    const offset=Math.min(h*.23,w*.85);
    const span=w<.55?3.1:w*1.45+1;
    shades.push({x:x+offset,z:z-offset*.6,r2:span*span});
  };
  const addShadeOnly=(x,z,w,h)=>{
    const offset=Math.min(h*.23,w*.85);
    const span=w*1.45+1;
    shades.push({x:x+offset,z:z-offset*.6,r2:span*span});
  };
  const lava=type==='lava';
  const grass=type==='bloom'?[0xea93b2,0xb55896]:lava?[0x634153,0x39324b]:[0x98cb39,0x559b30];
  // Stacked limestone pillars in irregular clusters. Each has a smaller cap
  // of turf, a broken scree band, and a bare vertical face.
  function cliff(x,z,w,h){
    const y=yAt(x,z)-1.8;
    solid(x,z,w*.89,h);
    const wall=lava?0x483450:0xaf8159;
    b.post(wall,x,y+h*.46,z,w*1.13,h,.89*w,9);
    for(let j=0;j<10;j++){
      const a=j*TAU/10;
      const v=.74+random()*.25;
      b.rock(lava?0x593e51:j%2?0x99634c:0xcb9867,x+w*.84*sin(a),y+h*.46,z+w*.84*cos(a),
        w*.36,h*v*.65,w*.35);
    }
    b.post(grass[1],x,y+h*.98,z,w,1.92,w*1.09,9);
    b.rock(grass[0],x,y+h+1.26,z,w*1.12,3.12,w*1.12,1);
  }
  if(!lava)for(let i=0;i<7;i++){
    const x=r*(i-3)*.21,z=r*(random()*.2-.55);
    cliff(x,z,10+random()*8,(i===2?48:11+random()*28)*(type==='port'?1:.77));
  }
  if(type==='port'){
    const lhY=yAt(-34,28);
    const lhCut=[];
    lighthouse(Batch,root,b,-34,lhY,28,30,lhCut);
    addShadeOnly(-34,28,5.8,40);
    if(housesOut) housesOut.push({
      kind:'lighthouse',name:'Windchime Lighthouse',
      worldX:X-34,worldZ:Z+28,y:lhY,radius:5.62,wallHeight:4.6,roofHeight:36,
      floorOffsetY:.36,cutawayTargets:[{type:'meshes',list:lhCut}]
    });
    const wmNames=['East Harbor Windmill','West Harbor Windmill'];
    [[31,3],[-47,-8]].forEach(([x,z],wi)=>{
      const wy=yAt(x,z);
      const wmCut=[];
      windmill(Batch,root,b,x,wy,z,rotors,wmCut);
      addShadeOnly(x,z,4.9,17);
      if(housesOut) housesOut.push({
        kind:'windmill',name:wmNames[wi]||'Harbor Windmill',
        worldX:X+x,worldZ:Z+z,y:wy,radius:5.12,wallHeight:4.5,roofHeight:15.5,
        floorOffsetY:.26,cutawayTargets:[{type:'meshes',list:wmCut}]
      });
    });
    const rows=[[-14,28],[0,27],[13,25],[-18,12],[-5,11],[8,8],[21,10],
      [41,21],[51,8],[-49,13],[-31,4],[-24,-9],[-9,-7],[5,-9],[18,-10],[43,-7]];
    const portNames=[
      'Anchorage Tavern','Captain Quarters','Harbor Chandler','Quartermaster Cottage',
      'Sea Chart House','Tidewater Inn','Rum Barrel Lodge','Compass Cottage',
      'Eastern Lookhouse','West Dock Cabin','Sailmaker Loft','Crow Nest Cottage',
      'Mariner Hearth','Bellwether Cabin','Shipwright House','Cliffside Cottage'
    ];
    const cottageBaseY=(cx,cz,cw)=>{
      const hw=cw*.52, hd=cw*.44;
      return Math.max(yAt(cx,cz),yAt(cx-hw,cz-hd),yAt(cx+hw,cz-hd),yAt(cx-hw,cz+hd),yAt(cx+hw,cz+hd))+.16;
    };
    rows.forEach(([x,z],i)=>{
      const cy=cottageBaseY(x,z,8.1), st=i%3+1, tile=[0xd33929,0x0a7d97,0xf27c1d,0x21549b,0xb92736][i%5];
      const rec=[];
      cottage(b,x,cy,z,8.1,st,tile,rec);
      addShadeOnly(x,z,4.4,4.1*st+2);
      if(housesOut&&rec[0]){
        housesOut.push({
          ...rec[0],name:portNames[i]||`Windchime Cottage ${i+1}`,
          worldX:X+x,worldZ:Z+z
        });
      }
    });
    for(const [x,z] of [[-20,43],[37,39],[-34,7]]){
      for(let i=0;i<11;i++){
        const sag=sin(i*Math.PI/11),dx=x+i*2;
        b.line(dark,[dx,11-sag*2,z],[dx+2,11-sin((i+1)*Math.PI/11)*2,z],.064);
        b.face([red,ivory,0x156cac,gold][i%4],[dx,11-sag*2,z],[dx+1.72,11-sag*2,z],[dx+.8,9.28-sag*2,z]);
      }
      for(const side of [0,22])b.post(wood,x+side,6,z,.18,10.3);
    }
    // Fishing pier beside the landing, barrels and cargo.
    for(let j=0;j<27;j++){
      b.box(j%2?wood:0xb86f40,-15,2.4,58+j,5.46,.44,.955);
      if(j%3===0)for(const dx of [-2.48,2.48]){
        b.post(wood,-15+dx,1,58+j,.31,5.42);
        b.post(brass,-15+dx,3.32,58+j,.34,.31);
      }
    }
    for(let j=0;j<5;j++){
      const z=65+j*3;
      b.post(wood,-16.5,3.5,z,.73,1.76);
      for(const h of [2.93,4.03])b.post(navy,-16.5,h,z,.75,.15);
    }
  }else if(type==='lava'){
    const y=yAt(0,0);
    b.post(0x422842,0,y+33,0,53,72,14,16);
    b.post(0xff6321,0,y+69,0,14.4,1.8,13.78,16);
    solid(0,0,41,72);
    for(let j=0;j<16;j++){
      const a=j*TAU/16;
      b.rock(j%2?0x573450:0x32253d,32*sin(a),y+29,32*cos(a),10,41,9,0,[-.5,a,0,'YXZ']);
      const flow=(t)=>{
        const angle=a+.15+.037*sin(19*t+j);
        const span=14.6+42*t+6*sin(Math.PI*t);
        return [span*sin(angle),y+69.8-66*t,span*cos(angle)];
      };
      for(let k=0;k<10;k++){
        b.line(k%3?0xff5015:0xff7d14,flow(k/10),flow((k+1)/10),1.53-.06*k);
      }
    }
    for(let j=0;j<10;j++)b.rock(j%3?0x6e5264:0x493d55,j*2.7,y+76+j*4.35,0,10+j,8+j*.56,11+j);
  }else if(type==='skull'){
    skull(b,0,9,0,24);solid(0,0,21,50);
    for(const x of [-39,39]){
      b.post(wood,x,14,15,.62,26);
      b.box(red,x+6,24,15,12,6,.33);
      b.line(gold,[x,25,15],[x+12,25,15],.31);
    }
  }else if(type==='sun'){
    for(let j=0;j<9;j++){
      b.box(j%2?brass:0xf0aa45,0,7+j*3,0,64-j*6,3.2,57-j*5);
      b.box(ivory,0,7+j*3,29-j*2.5,8,3.33,6);
    }
    b.ring(gold,0,45,0,13,1.51);
    for(let i=0;i<14;i++){
      const a=i*TAU/14;
      b.post(gold,16*sin(a),45+16*cos(a),0,2.32,6,.05,5,[0,0,-a]);
    }
    solid(0,0,29,31);
  }else if(type==='bloom'){
    for(let j=0;j<17;j++){
      const a=j*2.4,d=j===0?0:21+random()*36;
      const x=sin(a)*d,z=cos(a)*d,h=j===0?49:12+random()*24;
      if(Math.abs(x)<11&&z>15)continue;
      const y=yAt(x,z);
      b.post(0x651f56,x,y+h/2,z,h*.13,h,h*.07,9);
      for(let k=0;k<7;k++){
        const u=x+sin(k)*h*.33,v=z+cos(k)*h*.33,w=y+h+random()*h*.24;
        b.line(0x812150,[x,y+h*.61,z],[u,w,v],h*.05);
        b.rock(k%2?0xff619b:0xff9fb9,u,w,v,h*.39,h*.23,h*.37,1);
      }
      solid(x,z,h*.115,h);
    }
  }else{
    for(const x of [-24,24])cliff(x,0,13.9,42);
    b.rock(0xbd885e,0,43,0,30,7,11,1);
    b.rock(0x63b42f,0,48,0,33,4,13,1);
    for(let j=0;j<24;j++){
      const x=sin(j*2.4)*12,z=8+cos(j*2.4)*3;
      b.rock(j%2?0xd2f8ff:0x95ebff,x,yAt(x,z)+.75,z,3.45,1.79,4.2);
    }
    const fallNames=['West Falls Cabin','Cascade Cottage','Rainbow Cove Cabin','East Falls Lodge'];
    [-47,-27,25,44].forEach((x,fi)=>{
      const hw=4.4, hd=3.7;
      const cy=Math.max(yAt(x,24),yAt(x-hw,24-hd),yAt(x+hw,24-hd),yAt(x-hw,24+hd),yAt(x+hw,24+hd))+.16;
      const rec=[];
      cottage(b,x,cy,24,8.5,1,0x1274b4,rec);
      addShadeOnly(x,24,4,7);
      if(housesOut&&rec[0]){
        housesOut.push({
          ...rec[0],name:fallNames[fi]||`Rainbow Falls Cottage ${fi+1}`,
          worldX:X+x,worldZ:Z+24
        });
      }
    });
  }
  const clearOfBuildings=(px,pz)=>{
    if(!housesOut) return true;
    for(const h of housesOut){
      const hx=h.worldX-X, hz=h.worldZ-Z;
      const rad=h.radius?h.radius+3.5:(h.w*.65+2.5);
      if(hypot(px-hx,pz-hz)<rad) return false;
      // Keep front doorway approach (+Z) clear of stray boulders & palms!
      const doorZ=hz+(h.radius?h.radius:h.d*.5)+2.2;
      if(hypot(px-hx,pz-doorZ)<3.8) return false;
    }
    return true;
  };
  for(let i=0;i<54;i++){
    const a=random()*TAU,d=r*(.59+random()*.32);
    const x=sin(a)*d,z=cos(a)*d,y=yAt(x,z);
    if(y<.15||(Math.abs(x)<11&&z>0)||(type==='port'&&z>30&&x>-22&&x<33)||!clearOfBuildings(x,z))continue;
    if(i%3===0&&!lava){
      palm(b,x,y-.22,z,6+random()*9,a);
      solid(x,z,.45,7);
    }else{
      const w=.65+random()*2.63;
      b.rock(lava?0x442742:0xa76c4f,x,y,z,w,w*.81,w);
      if(w>1.3)solid(x,z,w*.8,w*.74);
      if(!lava)b.rock(0x458d28,x,y+w*.54,z,w*.92,w*.6,w*.86);
    }
  }
  if(!lava)for(let j=0;j<360;j++){
    const a=random()*TAU,d=r*(.18+random()*.69);
    const x=sin(a)*d,z=cos(a)*d,y=yAt(x,z);
    if(y<2.6||Math.abs(x)<4)continue;
    for(let k=0;k<5;k++){
      const u=x+random()*2,v=z+random()*2,h=.29+random()*.66;
      const p=yAt(u,v);
      b.face(k%3?0x66ad22:0xdded51,[u-.26,p-.09,v],[u+.26,p-.09,v],[u+random()*.61,p+h,v+.15]);
      if(k===0)b.rock(j%2?0xff5534:ivory,u+.25,p+h,v,.28,.24,.21);
    }
  }
  b.terrain(r,(x,z,tint)=>{
    const h=yAt(x,z);
    if(h<-.25){tint.set(0xeabb79);return h;}
    const pat=sin(x*.21)+cos(z*.2)+.66*sin(x*.11+z*.37);
    const path=type==='port'&&z>14&&z<r*.81&&Math.abs(x-3*sin(z*.19))<2.6;
    const sand=h<2.28+pat*.28||path;
    const c=sand?(lava?0x97615c:h<.7?0xfabb67:path?0xe9ab54:0xffdf95):grass[pat>-.91?0:1];
    let light=.94+.049*pat+random()*.041;
    for(const s of shades){
      const dx=x-s.x,dz=z-s.z,d=dx*dx+dz*dz;
      if(d<s.r2)light=Math.min(light,.47+.5*d/s.r2);
    }
    tint.set(c).multiplyScalar(light);
    return h;
  });
  b.mesh(root,isle.name);
}

export function seaLife(Batch,root) {
  const whale=new Batch();
  whale.rock(0x185783,0,-1.2,0,5.8,4.95,13.2,1);
  whale.rock(0x91e0eb,0,-2.98,-1,5.67,3.4,12.45,1);
  whale.rock(0x164468,0,-.46,12,3.12,2.8,6.9);
  for(const sign of [-1,1]){
    whale.rock(0x175683,sign*3.3,1,16,6.3,1,3.28,1,[0,-sign*.43,.15*sign]);
    whale.rock(ink,sign*4.78,.06,-5,.76,.57,.69);
    whale.rock(ivory,sign*5.23,.23,-5,.21,.21,.21);
    whale.rock(0x195477,sign*6.46,-.93,0,4.76,.85,2.35,0,[0,-sign*.5,.14*sign]);
  }
  whale.rock(0x144269,0,3.65,4,.61,2.82,2.33,0,[.51,0,0]);
  const gull=new Batch();
  for(const sign of [-1,1]){
    gull.face(0xfff8dc,[0,0,-.38],[sign*.87,.42,0],[sign*1.5,.12,.21],[0,0,.37]);
    gull.face(ink,[sign*1.14,.32,.11],[sign*1.84,.05,.36],[sign*1.29,.16,.24]);
  }
  gull.rock(ivory,0,0,0,.22,.23,.61);
  return {whale:whale.mesh(root,'Starback Whale'),gull:gull.mesh(root,'Seagull')};
}

