// Reuse the directional shadow map while travelling a short distance, or
// throttle live shadows cleanly in hybrid 'smooth' mode without omitting hero casters.
export function createSunCache(T, scene, sun) {
  const shadow = sun.shadow;
  const center = new T.Vector3(), direction = new T.Vector3();
  const lastPos = new T.Vector3();
  const lightRight = new T.Vector3(), lightUp = new T.Vector3();
  const scenery = new Set(['sakuraSanctuary', 'sakuraAnimeVillage', 'richWorldDetails',
    'glb_world_tree_pool', 'aether_metro']);
  const skipped = [];
  let mode = 'live', dirty = true;
  let frameCount = 0, hasLastPos = false, lastYaw = NaN;
  let moveInterval = 2, idleInterval = 6, moveThresholdSq = 0.35 * 0.35, turnThreshold = 0.12;

  function configure(active, focused = false, opts = null) {
    const explicitMode = opts && typeof opts === 'object' ? opts.mode : null;
    if (explicitMode === 'smooth' || explicitMode === 'cached' || explicitMode === 'live') {
      mode = explicitMode;
    } else if (active === 'smooth') {
      mode = 'smooth';
    } else if (active) {
      mode = 'cached';
    } else {
      mode = 'live';
    }
    moveInterval = Math.max(1, Math.floor((opts && opts.moveInterval) || 2));
    idleInterval = Math.max(1, Math.floor((opts && opts.idleInterval) || 6));
    const moveThr = opts && opts.moveThreshold > 0 ? opts.moveThreshold : 0.35;
    moveThresholdSq = moveThr * moveThr;
    turnThreshold = opts && opts.turnThreshold > 0 ? opts.turnThreshold : 0.12;

    dirty = true;
    frameCount = 0;
    hasLastPos = false;
    lastYaw = NaN;
    shadow.autoUpdate = mode === 'live';
    shadow.intensity = mode === 'cached' ? .78 : .90;
    // Keep shadow frustum generous (±42m in smooth/focused, ±34m in static cached, ±46m in live)
    // so open city plazas never show a harsh ±28m shadow cutoff seam on screen.
    const r = (opts && opts.radius > 0)
      ? opts.radius
      : mode === 'smooth' ? 42 : mode === 'cached' ? 34 : focused ? 42 : 46;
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

  function snapSunTo(targetPos, sunOffset) {
    sun.target.position.copy(targetPos);
    if (shadow.mapSize && shadow.mapSize.x > 0) {
      const step = (shadow.camera.right - shadow.camera.left) / shadow.mapSize.x;
      lightRight.set(sunOffset.z, 0, -sunOffset.x);
      const rLen = lightRight.length();
      if (rLen > 1e-4 && step > 1e-6) {
        lightRight.divideScalar(rLen);
        lightUp.crossVectors(sunOffset, lightRight).normalize();
        const sx = sun.target.position.dot(lightRight);
        const sy = sun.target.position.dot(lightUp);
        sun.target.position.addScaledVector(lightRight, Math.round(sx / step) * step - sx);
        sun.target.position.addScaledVector(lightUp, Math.round(sy / step) * step - sy);
      }
    }
    sun.position.copy(sun.target.position).add(sunOffset);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }

  function render(player, sunOffset, draw, state = null) {
    if (mode === 'live' || !sun.castShadow) return draw();

    if (mode === 'smooth') {
      frameCount++;
      const distFromCenterSq = hasLastPos ? center.distanceToSquared(player) : Infinity;
      const frameDeltaSq = hasLastPos ? lastPos.distanceToSquared(player) : Infinity;
      const dy = hasLastPos ? Math.abs(player.y - lastPos.y) : 0;
      const sunMoved = !hasLastPos || direction.distanceToSquared(sunOffset) > 0.25;
      const immediateAction = !!(state && (state.force || state.jumping || state.attacking));
      let turned = false;
      const hasYaw = state && typeof state.yaw === 'number' && Number.isFinite(state.yaw);
      if (hasYaw) {
        if (!Number.isFinite(lastYaw)) {
          turned = true;
        } else {
          let da = Math.abs(state.yaw - lastYaw);
          if (da > Math.PI) da = Math.abs(da - Math.PI * 2);
          if (da > turnThreshold) turned = true;
        }
      }
      const jumped = dy > 0.06;
      const movingNow = !!(state && state.moving) || frameDeltaSq > 0.0004;
      const movedFar = distFromCenterSq > moveThresholdSq;
      const interval = movingNow ? moveInterval : idleInterval;
      const shouldUpdate = dirty || !shadow.map || sunMoved || immediateAction ||
        jumped || turned || movedFar || frameCount >= interval;

      lastPos.copy(player);
      hasLastPos = true;
      if (!shouldUpdate) return draw();

      center.copy(player);
      direction.copy(sunOffset);
      if (hasYaw) lastYaw = state.yaw;
      snapSunTo(center, sunOffset);
      shadow.needsUpdate = true;
      frameCount = 0;
      const out = draw();
      dirty = false;
      return out;
    }

    // Classic static 'cached' mode (omits dynamic characters to avoid stale shadows)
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

  return { configure, render, invalidate() { dirty = true; }, getMode: () => mode };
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
