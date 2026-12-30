// The menu emblem and the little 3D companion share the same wing drawing.
const silhouette = 'M2 43Q12 9 60 2Q62 22 51 30L55 32Q48 42 34 44Q47 47 43 59Q40 69 32 67Q26 75 21 67L14 78L16 65Q5 62 2 43Z';
const veins = 'M2 43Q18 32 60 2M2 43Q18 45 34 44M2 43Q22 45 32 67M2 43Q16 52 16 65M12 38Q24 38 51 30M10 34Q12 18 37 10';
const spots = 'M39 13L41 20L47 22L41 24L39 31L37 24L31 22L37 20Z M30 47L33 53L30 59L27 53Z M21 22L23 25L21 28L19 25Z';
const wing = `<path d="${silhouette}" fill="currentColor" fill-opacity=".7" stroke="#fff6ce" stroke-width="1.6"/>
  <path d="${veins}" fill="none" stroke="#e7ffff"/><path d="${spots}" fill="white"/>`;
export const butterflyMark = `<svg viewBox="-65 -3 130 86" aria-hidden="true" class="sw-butterfly">
  <g>${wing}</g><g transform="scale(-1 1)">${wing}</g>
  <path d="M0 44Q5 20 15 19M0 44Q-5 20-15 19" fill="none" stroke="#ffefbe" stroke-width="1.7"/>
  <path d="M0 27L4 43L0 61L-4 43Z" fill="#fff5cd"/></svg>`;

export function createStarwing(THREE, scene) {
  const root = new THREE.Group();
  root.name = 'Starwing';
  root.visible = false;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const c = canvas.getContext('2d');
  c.scale(4,4);
  const outline = new Path2D(silhouette);
  const gradient = c.createLinearGradient(0,50,48,4);
  gradient.addColorStop(0,'#49378c');
  gradient.addColorStop(.6,'#cefbff');
  gradient.addColorStop(1,'white');
  c.fillStyle = gradient;
  c.fill(outline);
  c.strokeStyle = c.fillStyle = 'white';
  c.lineWidth = 1.6;
  c.stroke(outline);
  c.stroke(new Path2D(veins));
  c.fill(new Path2D(spots));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const silk = new THREE.MeshBasicMaterial({
    map:texture, side:THREE.DoubleSide, alphaTest:.32, toneMapped:false
  });
  const shape = new THREE.PlaneGeometry(.23,.288,8,4);
  shape.translate(.115,0,0);
  const verts = shape.attributes.position;
  for (let i=0; i<verts.count; i++) {
    const x = verts.getX(i);
    verts.setZ(i, x*(x-.18) + .75*x*verts.getY(i));
  }
  const left = new THREE.Mesh(shape,silk), right = new THREE.Mesh(shape,silk);
  left.scale.x = -1;
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(.013),new THREE.MeshBasicMaterial({color:0xffedba}));
  body.scale.y = 5;
  root.add(left,right,body);
  scene.add(root);

  // A fixed number of motes in world space. On teleport, collapse the trail
  // at the new position instead of drawing a line across the whole map.
  const count = 18;
  const dust = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count*3),3);
  dust.setAttribute('position',pos);
  const glow = document.createElement('canvas');
  glow.height = glow.width = 64;
  const g = glow.getContext('2d');
  const aura = g.createRadialGradient(32,32,0,32,32,32);
  aura.addColorStop(0,'white');
  aura.addColorStop(.19,'#ffffffdc');
  aura.addColorStop(.46,'#ffffff42');
  aura.addColorStop(1,'#ffffff00');
  g.fillStyle = aura;
  g.fillRect(0,0,64,64);
  const map = new THREE.CanvasTexture(glow);
  const motes = new THREE.Points(dust,new THREE.PointsMaterial({
    map, size:.078, transparent:true, opacity:.88, depthWrite:false, blending:THREE.AdditiveBlending
  }));
  motes.frustumCulled = false;
  scene.add(motes);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({map, transparent:true, opacity:.47,
    depthWrite:false, blending:THREE.AdditiveBlending}));
  halo.scale.setScalar(.74);
  root.add(halo);
  const target = new THREE.Vector3();
  let clock = 0, head = 0, delay = 0, tint;
  return function update(dt,hero,face,color) {
    if (!color) { root.visible = motes.visible = false; return; }
    if (color !== tint) {
      silk.color.set(color).multiplyScalar(1.65);
      halo.material.color.set(color);
      motes.material.color.set(color);
      tint = color;
    }
    if (root.visible && !dt) return;
    clock += dt;
    const side = .86 + .15*Math.sin(1.8*clock), back = .38 + .3*Math.cos(clock*1.3);
    const s = Math.sin(face), co = Math.cos(face);
    target.set(hero.x+side*co-back*s, hero.y+1.64+.13*Math.sin(2.7*clock), hero.z-side*s-back*co);
    const p = root.position;
    if (!root.visible || p.distanceToSquared(target)>16) {
      p.copy(target);
      for (let i=0;i<count;i++) pos.setXYZ(i,p.x,p.y,p.z);
    } else p.lerp(target,1-Math.exp(-9*dt));
    root.visible = motes.visible = true;
    root.rotation.set(-.47+.19*Math.sin(clock*3),face+Math.PI+.32*Math.cos(clock*2),.19*Math.cos(clock*2.5),'YXZ');
    left.rotation.y = -(right.rotation.y = .29+.87*Math.sin(19*clock+.8*Math.sin(clock*3)));
    delay -= dt;
    if (delay <= 0) {
      head = (head+1)%count;
      pos.setXYZ(head,p.x,p.y,p.z);
      delay = .035;
    }
    for (let i=0;i<count;i++) {
      pos.setXYZ(i, pos.getX(i)+.15*dt*Math.sin(i*17),pos.getY(i)-dt*(.22+.013*i),pos.getZ(i)+.15*dt*Math.cos(i*17));
    }
    pos.needsUpdate = true;
  };
}
