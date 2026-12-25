// Coordinates are local to each house. The village compiler merges these
// pieces into its existing material and cutaway groups after construction.
export function roofHeight(x, z, width, depth, rise, lift) {
  const u = Math.abs(x * 2 / width), v = Math.abs(z * 2 / depth);
  return rise * (1 - v) + lift * (0.65 * v ** 2.2 + u ** 2.4 * v ** 1.6);
}

export function createVillageCraft({T, M, G, trackGeo, addMesh, box, groundY, rng}) {
  const prism = trackGeo(new T.CylinderGeometry(1, 1, 1, 8));
  const stone = trackGeo(new T.DodecahedronGeometry(1));
  function part(parent, geo, mat, x, y, z, w, h, d) {
    const mesh = addMesh(geo, mat, x, y, z, parent, null, false);
    mesh.scale.set(w, h, d);
    return mesh;
  }

  // Curved tile rolls, a shadow line below the eaves and gilded ridge caps.
  // The tile rolls follow the same ten spans as the roof, including its flare.
  function trimRoof(parent, y, z, width, depth, rise, lift, red = false) {
    const ribs = [], indices = [];
    const count = Math.round(width / 0.34);
    const face = red ? M.clay : M.celadon;
    for (let i = 0; i <= count; i++) {
      const x = (i / count - 0.5) * (width - 0.12);
      const base = ribs.length / 3;
      for (let k = 0; k <= 10; k++) {
        const dz = (k / 10 - 0.5) * depth;
        const h = roofHeight(x, dz, width, depth, rise, lift);
        for (let j = 0; j <= 4; j++) {
          const a = j * Math.PI / 4;
          ribs.push(x + 0.064 * Math.cos(a), h + 0.074 + 0.064 * Math.sin(a), dz);
          if (j && k) {
            const b = base + k * 5 + j;
            indices.push(b-6,b-5,b, b-6,b,b-1);
          }
        }
        if (k === 0 || k === 10) {
          const sign = k === 0 ? -1 : 1;
          part(parent, prism, face, x, y+h+0.035, z+dz, 0.092, 0.065, 0.092).rotation.x = Math.PI/2;
          if (i % 3 === 0) {
            part(parent, prism, M.straw, x, y+h+0.035, z+dz+sign*0.036, 0.035, 0.018, 0.035).rotation.x = Math.PI/2;
          }
          box(parent, M.cedarWarm, x, y+h-0.125, z+dz-sign*0.25, 0.099, 0.105, 0.46).rotation.x = sign*0.16;
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(ribs, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    addMesh(trackGeo(geo), face, 0, y, z, parent, null, false);
    for (const side of [-1,1]) {
      const x = side * width * 0.5;
      for (let k = 0; k < 10; k++) {
        const z0 = depth * (k / 10 - 0.5), z1 = z0 + depth / 10;
        const a = roofHeight(x,z0,width,depth,rise,lift), b = roofHeight(x,z1,width,depth,rise,lift);
        const len = Math.hypot(b-a, z1-z0);
        box(parent,M.cedarWarm,x,y+(a+b)*0.5-0.09,z+(z0+z1)*0.5,0.15,0.23,len+0.05).rotation.x = -Math.atan2(b-a,z1-z0);
        box(parent,M.straw,x+side*0.078,y+(a+b)*0.5-0.04,z+(z0+z1)*0.5,0.02,0.032,len+0.03).rotation.x = -Math.atan2(b-a,z1-z0);
      }
      if (rise > 0.7) {
        const cap = part(parent, prism, M.copper, x, y+rise+0.19,z,0.24,0.27,0.24);
        cap.rotation.z = Math.PI/2;
        box(parent,M.flowerGold,x+side*0.15,y+rise+0.19,z,0.045,0.21,0.21).rotation.x = Math.PI/4;
      }
    }
    box(parent,face,0,y+rise+0.16,z,width,0.19,0.34);
  }

  // Bent leaves, five-petalled blossoms and warm centres share a single
  // vertex-colour mesh. Root heights come from either the planter or the hill.
  function garden(parent, x, z, w, d, base, tint, n) {
    const rnd = rng(Math.round((x*733 + z*397)*100) ^ tint);
    const pos = [], colors = [];
    const color = new T.Color();
    function vertex(x,y,z,c,light) {
      pos.push(x,y,z);
      color.setHex(c);
      colors.push(color.r * light, color.g * light, color.b * light);
    }
    function fan(x,y,z,angle,width,length,rise,c,flower) {
      const vx = Math.sin(angle), vz = Math.cos(angle);
      const mx = x+vx*length*0.56, mz = z+vz*length*0.56;
      const my = y+rise*0.72;
      const f = flower ? 0.7 : 0.36;
      vertex(x,y,z,c,f);
      vertex(mx-vz*width,my,mz+vx*width,c,0.85);
      vertex(x+vx*length,y+rise,z+vz*length,c,1.3);
      vertex(x,y,z,c,f);
      vertex(x+vx*length,y+rise,z+vz*length,c,1.3);
      vertex(mx+vz*width,my,mz-vx*width,c,1);
    }
    for (let i = 0; i < n; i++) {
      const px = x+(rnd()-0.5)*w, pz = z+(rnd()-0.5)*d;
      const py = base(px,pz);
      const size = 0.12 + 0.16*rnd();
      const green = [0x367a60,0x5c984b,0x98bf54,0x4b9c80][i%4];
      for (let k = 0; k < 7; k++) {
        fan(px,py,pz,k*0.9+rnd()*0.35,size*(0.13+rnd()*0.13),size*(0.4+rnd()*0.55),size*(0.6+rnd()*0.54),green,false);
      }
      if (rnd()<0.32) continue;
      const top = py+size*(1.05+rnd()*0.68);
      const radius = size*(0.26+rnd()*0.23);
      const tone = rnd()<0.23 ? 0xfff7dc : tint;
      fan(px,py,pz,i,0.013,0.009,top-py,green,false);
      for (let k = 0; k < 5; k++) {
        const a = i+k*1.257;
        fan(px,top,pz,a,radius*0.40,radius,radius*(0.38+Math.cos(a)*0.47),tone,true);
        vertex(px,top+radius*0.44,pz,0xffeb8a,1.5);
        for (const b of [a,a+1.257]) vertex(px+Math.sin(b)*radius*0.33,top+radius*0.15,pz+Math.cos(b)*radius*0.33,0xffae53,1.2);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    addMesh(trackGeo(geo), M.garden, 0,0,0, parent, null, false);
  }

  function facade({parent, shell, w, d, floor, porch, top, variant, ground, upper, stairEnd}) {
    const z = d/2+porch-0.12;
    const trim = [M.vermilion,M.celadon,M.leafGreen,M.clay,M.copper][variant];
    const bloom = [0xff739b,0x94affe,0xffc14a,0xff9584,0xd9a1ff][variant];
    const beam = (x,y,z,w,h,d,mat=M.cedarWarm) => box(shell,mat,x,floor+y,z,w,h,d);
    const fasciaY = top-floor-0.04;
    beam(0,fasciaY,z,w+0.42,0.21,0.25);
    beam(0,fasciaY-0.115,z+0.02,w+0.48,0.04,0.26,M.straw);
    for (const sign of [-1,1]) {
      // Mortised bracket sets on the porch columns and brass footings.
      for (const px of [w*0.21,w*0.48]) {
        const x = sign*px;
        for (const [h,width,mat] of [[0.12,0.32,M.darkStone],[0.26,0.26,M.copper],[2.45,0.32,trim],[2.55,0.54,M.cedarWarm],[2.66,0.78,M.cedarDark]]) {
          beam(x,h,z,width,h<0.2?0.23:0.10,0.29,mat);
        }
        beam(x,2.45,z+0.16,0.10,0.10,0.04,M.flowerGold).rotation.z = Math.PI/4;
      }
      // Recessed windows with projecting sill and slatted lower siding.
      const sx = sign*w*0.34;
      for (const dx of [-0.52,0.52]) beam(sx+dx,1.34,d/2+0.08,0.09,1.29,0.12);
      for (const h of [0.74,1.95]) beam(sx,h,d/2+0.08,1.24,0.095,0.22);
      for (let i = 0; i < 12; i++) {
        const u = (i+0.5)/12;
        beam(sign*(1.12+u*(w/2-1.22)),0.37,d/2+0.055,(w/2-1.22)/12-0.012,0.58,0.085,i%3===1 ? M.cedarDark : M.cedarWarm);
        beam(sign*(w/2+0.05),0.37,(u-0.5)*(d-0.25),0.1,0.58,(d-0.25)/12-0.016);
      }
      beam(sign*(w/2+0.08),0.7,0,0.15,0.10,d,M.cedarDark);
      for (const zz of [-0.78,0.78]) beam(sign*(w/2+0.055),1.75,zz,0.13,2.07,0.105);
      for (const h of [0.79,1.98]) beam(sign*(w/2+0.08),h,0,0.23,0.105,1.7);
      // A short return railing leaves the stair and doorway clear.
      for (const h of [0.14,0.66]) beam(sign*w*0.48,h,z-0.53,0.12,0.09,1.12,trim);
      for (let i = 1; i < 6; i++) beam(sign*w*0.48,0.4,z-i*0.18,0.064,0.52,0.064);
      const bedX = sign*(w*0.25+0.56);
      const bedZ = z+0.6;
      garden(parent,bedX,bedZ,w*0.5-1.32,0.8,ground,bloom,66);
      garden(parent,sign*1.33,(bedZ+stairEnd)/2,0.51,Math.max(0.6,stairEnd-bedZ),ground,bloom,38);
      for (let i = 0; i < 8; i++) {
        const x = sign*(1.19+i*0.29), zz = bedZ+0.43+Math.sin(i)*0.06;
        part(parent,stone,i%3===0?M.mossStone:M.stone,x,ground(x,zz),zz,0.2,0.13+i%3*0.03,0.18).rotation.y=i;
      }
      if (upper) {
        const {w:uw, d:ud, z:uz} = upper;
        const fz = uz+ud/2+0.52;
        if (sign === 1) for (const h of [0.4,0.94]) beam(0,h+2.85,fz,uw+0.24,0.09,0.14,trim);
        for (let i = 0; i < 14; i++) beam(sign*(i+0.5)*uw/28,3.52,fz,0.052,0.55,0.056);
        beam(sign*uw/2,3.54,fz,0.13,0.74,0.12,M.cedarDark);
        beam(sign*uw/2,3.97,fz,0.17,0.12,0.17,M.straw);
        beam(sign*uw/2,4.03,uz-ud/2,0.16,2.24,0.16,M.cedarDark);
        beam(sign*(uw/2+0.04),4.92,uz,0.15,0.14,ud,M.cedarDark);
        beam(sign*(uw/2+0.04),3.30,uz,0.15,0.12,ud,M.cedarDark);
        beam(sign*uw/4,4.66,fz-0.42,1.55,0.11,0.29);
        garden(shell,sign*uw/4,fz-0.11,1.06,0.21,()=>floor+3.72,bloom,14);
        beam(sign*uw/4,3.66,fz-0.1,1.19,0.26,0.34);
      }
    }
    // Each porch displays the tools or products found in the workshop.
    const cx = w*0.345;
    beam(cx,0.24,z-0.30,1.16,0.48,0.52,M.cedarDark);
    beam(cx,0.49,z-0.30,1.25,0.07,0.62);
    for (let i = 0; i < 5; i++) {
      const x = cx-0.42+i*0.21, tone = [trim,M.straw,M.celadon,M.clay,M.whiteRib][i];
      const h = 0.28 + (i*7%5)*0.075;
      if (variant===0 || variant===3) {
        part(shell,prism,tone,x,floor+0.53+h/2,z-0.26,0.094,h,0.094);
        part(shell,prism,M.straw,x,floor+0.53+h,z-0.26,0.052,variant===3?0.35:0.045,0.052);
        if (variant===3) part(shell,stone,tone,x,floor+0.74+h,z-0.26,0.055,0.14,0.055);
      } else if (variant===1) {
        beam(x,0.53+h/2,z-0.27,0.18,h,0.32,tone);
        beam(x,0.6,z-0.10,0.17,0.045,0.026,M.straw);
      } else if (variant===2) {
        part(shell,stone,tone,x,floor+0.67,z-0.26,0.113,0.17,0.113);
        part(shell,prism,M.straw,x,floor+0.82,z-0.26,0.063,0.14,0.063);
        garden(shell,x,z-0.26,0.07,0.06,()=>floor+0.86,0xfff2c1,3);
      } else {
        part(shell,prism,M.cedarWarm,x,floor+0.55+h*0.26,z-0.26,0.089,h*0.52,0.089);
        part(shell,stone,i%2 ? M.straw : M.copper,x,floor+0.62+h*0.52,z-0.26,0.13,0.14,0.13);
      }
    }
  }

  function plaza(parent) {
    // Small pockets of growth at the foot of the gate, well and lanterns.
    for (const [x,z,w,d] of [
      [-2.6,-8.8,1.65,1.2],[2.6,-8.8,1.8,1.2],[-4.0,-5.2,2.5,1.4],
      [4.3,-5.8,2.6,1.8],[-7.1,-8.7,2.9,1.6],[7.6,-10,3.1,1.8],
      [-10.7,7.93,2.4,0.78],[-12.1,9.5,1.1,1.9],[12.6,5.2,1.5,0.7],
      [-4.5,9.4,1.4,1.2],[2.4,10.1,1.7,1.2],[5.7,2.9,2.2,1.5],
    ]) garden(parent,x,z,w,d,(px,pz)=>groundY(px,pz)-0.037,x<0?0xff98bd:0xffda69,Math.floor(w*d*30));
  }
  return { trimRoof, facade, garden, plaza };
}
