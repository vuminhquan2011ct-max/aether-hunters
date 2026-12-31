// Reuse the directional shadow map while travelling a short distance.
// Keep animated characters out of it to avoid leaving shadows behind.
export function createSunCache(T, scene, sun) {
  const shadow = sun.shadow;
  const center = new T.Vector3(), direction = new T.Vector3();
  const scenery = new Set(['sakuraSanctuary', 'sakuraAnimeVillage', 'richWorldDetails',
    'glb_world_tree_pool', 'aether_metro']);
  const skipped = [];
  let cached = false, dirty = true;
  function configure(active, focused = false) {
    cached = active;
    dirty = true;
    shadow.autoUpdate = !cached;
    shadow.intensity = cached ? .78 : .90;
    const r = cached ? 26 : focused ? 28 : 46;
    const camera = shadow.camera;
    camera.left = camera.bottom = -r;
    camera.right = camera.top = r;
    camera.updateProjectionMatrix();
  }
  function omit(obj) {
    if (obj.castShadow && obj.isMesh) {
      skipped.push(obj);
      obj.castShadow = false;
    }
  }
  function render(player, sunOffset, draw) {
    if (!cached || !sun.castShadow) return draw();
    if (!dirty && shadow.map && center.distanceToSquared(player) < 49 &&
        direction.distanceToSquared(sunOffset) < 1) return draw();
    center.copy(player);
    direction.copy(sunOffset);
    sun.target.position.copy(center);
    sun.position.copy(center).add(sunOffset);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    shadow.needsUpdate = true;
    try {
      for (const o of scene.children) {
        if (o.visible && !scenery.has(o.name) && o.userData.cx == null) o.traverseVisible(omit);
      }
      draw();
      dirty = false;
    } finally {
      for (const o of skipped) o.castShadow = true;
      skipped.length = 0;
    }
  }
  return { configure, render, invalidate() { dirty = true; } };
}

// A soft, ground-aligned footprint follows the hero between shadow updates.
export function createContactShadow(T, scene) {
  const uniforms = { direction: { value: new T.Vector2() }, strength: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform vec2 direction;
      uniform float strength;
      void main(){
        float t=clamp(dot(p,direction)/max(.001,dot(direction,direction)),0.,1.);
        vec2 d=p-t*direction;
        float shade=exp(-dot(d,d)*mix(24.,12.,t))*(1.-.46*t);
        float contact=exp(-dot(p,p)*9.);
        gl_FragColor=vec4(.105,.075,.18,(.31*contact+.26*shade)*strength);
      }`,
  });
  const plane = new T.PlaneGeometry(4,4).rotateX(-Math.PI/2);
  const patch = new T.Mesh(plane, material);
  patch.name = 'HeroContactShadow';
  patch.visible = false;
  patch.renderOrder = -1;
  scene.add(patch);
  const normal = new T.Vector3(), up = new T.Vector3(0,1,0);
  let lastX = Infinity, lastZ = Infinity, lastY = Infinity;
  return function update(pos, floor, sun, night, visible, cast = true) {
    patch.visible = visible;
    if (!visible) return;
    const y = floor(pos.x,pos.z);
    const height = Math.max(0,pos.y-y);
    patch.visible = height < 2.5 && y < pos.y+.45;
    if (!patch.visible) return;
    if (Math.abs(pos.x-lastX)+Math.abs(pos.z-lastZ)>.1 || Math.abs(y-lastY)>.03) {
      lastX = pos.x; lastZ = pos.z; lastY = y;
      const slopeX = floor(pos.x-.25,pos.z)-floor(pos.x+.25,pos.z);
      const slopeZ = floor(pos.x,pos.z-.25)-floor(pos.x,pos.z+.25);
      normal.set(Math.abs(slopeX)<.35?slopeX:0,.5,Math.abs(slopeZ)<.35?slopeZ:0).normalize();
      patch.quaternion.setFromUnitVectors(up,normal);
    }
    patch.position.set(pos.x,y+.018,pos.z);
    uniforms.direction.value.set(-sun.x,-sun.z).multiplyScalar(
      cast ? (1-night*.85)*Math.min(1.45/Math.max(1,sun.y),1.28/Math.max(1,Math.hypot(sun.x,sun.z))) : 0);
    uniforms.strength.value = Math.max(0,1-height/(cast?2.5:.65))*(1-night*.36)*(cast?1:.65);
  };
}
