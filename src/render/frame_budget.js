// Three compiles another version of every lit material when the number of
// visible lights changes. Share a fixed number of slots between effects and
// scenery so walking past a lantern or casting a skill only changes uniforms.
export function createLightBudget(THREE, scene, reserved, count = 2) {
  const slots = Array.from({length: count}, () => new THREE.PointLight(0xffffff, 0));
  scene.add(...slots);
  const permanent = new Set([...reserved, ...slots]);
  const candidates = [];
  const hidden = [];
  const scores = new Float64Array(count);
  const position = new THREE.Vector3();
  const RESCAN_INTERVAL = 45;
  let rescanCountdown = 0;
  let lastRootCount = -1;

  function scan(obj) {
    if (obj.isPointLight && !permanent.has(obj) && !obj.castShadow) {
      candidates.push(obj);
    }
  }

  function isEffectivelyVisible(light) {
    if (!light.visible) return false;
    let p = light.parent;
    while (p && p !== scene) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return p === scene;
  }

  function withLights(target, render) {
    if (rescanCountdown <= 0 || scene.children.length !== lastRootCount) {
      candidates.length = 0;
      scene.traverse(scan);
      lastRootCount = scene.children.length;
      rescanCountdown = RESCAN_INTERVAL;
    }
    rescanCountdown--;

    scores.fill(0);
    for (let i = 0; i < count; i++) slots[i].intensity = 0;
    try {
      if (scene.visible) {
        for (let k = 0; k < candidates.length; k++) {
          const light = candidates[k];
          if (light.castShadow || !isEffectivelyVisible(light)) continue;
          hidden.push(light);
          light.visible = false;
          if (light.intensity <= 0 || count <= 0) continue;
          light.getWorldPosition(position);
          const score = light.intensity / (16 + position.distanceToSquared(target));
          let index = 0;
          for (let i = 1; i < count; i++) if (scores[i] < scores[index]) index = i;
          if (score <= scores[index]) continue;
          scores[index] = score;
          const slot = slots[index];
          slot.position.copy(position);
          slot.color.copy(light.color);
          slot.intensity = light.intensity;
          slot.distance = light.distance;
          slot.decay = light.decay;
        }
      }
      return render();
    } finally {
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      hidden.length = 0;
    }
  }

  withLights.invalidate = () => { rescanCountdown = 0; };
  return withLights;
}

// Evaluate sustained frame times only. A single asset upload or tab switch
// should not resize every framebuffer. Require sustained slow windows before
// scaling down and never drop below crisp visual floors.
export function createResolutionController(maxSide = 8192) {
  let scale = 1, elapsed = 0, frames = 0, stable = 0, slow = 0, stallStreak = 0;
  function reset() {
    scale = 1;
    elapsed = frames = stable = slow = stallStreak = 0;
  }
  function sample(dt, balanced = false, ultra = false) {
    if (!(dt > 0) || dt > 0.5) {
      stallStreak = 0;
      return false;
    }
    // Ignore isolated single/two-frame asset-upload or teleport stalls (> 140ms)
    // so one-time lazy-load hitches never trigger a resolution backoff.
    if (dt > 0.14) {
      stallStreak++;
      if (stallStreak < 3) return false;
    } else {
      stallStreak = 0;
    }
    elapsed += dt;
    frames++;
    if (elapsed < 1.8) return false;
    const fps = frames / elapsed;
    elapsed = frames = 0;
    const lowFps = ultra ? 32 : balanced ? 46 : 48;
    const highFps = ultra ? 43 : balanced ? 54 : 56;
    if (fps >= highFps) {
      stable++;
      slow = 0;
    } else if (fps < lowFps) {
      slow++;
      stable = 0;
    } else {
      stable = 0;
      slow = 0;
    }
    const old = scale;
    if (stable >= 3) {
      scale = Math.min(1, scale + 0.05);
      stable = 0;
    } else if (slow >= 2) {
      const floor = ultra ? 0.67 : 0.85;
      scale = Math.max(floor, scale - 0.10);
      slow = 0;
    }
    scale = Math.round(scale * 100) / 100;
    return scale !== old;
  }
  function pixelRatio(settings, width, height, dpr) {
    const pixels = Math.max(1, width * height);
    // Keep HDR, depth and post-processing targets within a single 4K frame.
    // The side limit also covers extremely wide browser windows.
    const limit = Math.min(maxSide / Math.max(width, height, 1), Math.sqrt(3840 * 2160 / pixels));
    const ultra = settings.preset === 4 || (settings.preset === 5 && settings.res > 1);
    const cap = settings.preset === 0 ? 1 : ultra ? 2 : settings.preset === 1 ? 1.25 : 1.5;
    const requested = Math.min(dpr, cap) * settings.res;
    if (!settings.dyn) return Math.min(limit, Math.max(0.5, requested));
    if (ultra) {
      // Spend spare GPU time on supersampling. Even under load keep one
      // physical sample per display pixel (>= 1.0 when dpr >= 1).
      const base = Math.min(requested, limit);
      return Math.max(Math.min(base, dpr), base * scale);
    }
    const base = Math.min(requested, limit, Math.sqrt(1920 * 1080 / pixels));
    const floor = settings.preset === 0 ? 0.75 : 0.85;
    return Math.max(Math.min(floor, base), base * scale);
  }
  function outputRatio(settings, width, height, dpr) {
    const ratio = pixelRatio(settings, width, height, dpr);
    if (settings.aa !== 4 || !settings.dyn || settings.preset === 4) return ratio;
    // Keep the final edge filter at display resolution, with a pixel cap
    // on HiDPI displays. On slow devices, reduce this pass as well.
    const display = Math.min(dpr, 1.25, maxSide / Math.max(width, height, 1), Math.sqrt(1920*1080 / Math.max(1, width*height)));
    return Math.max(ratio, display * (scale < .7 ? .8 : 1));
  }
  return { reset, sample, pixelRatio, outputRatio, underLoad: () => scale < .7 };
}

// A dragon can span 34 m. Keep a margin for wings and breath effects,
// even when the root itself is already beyond the fog or the camera.
export function createDragonCulling(T) {
  const frustum = new T.Frustum(), clip = new T.Matrix4();
  const sphere = new T.Sphere(new T.Vector3(), 26);
  const hidden = [];
  return function drawVisible(dragons, camera, far, draw) {
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse;
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, view));
    try {
      for (const d of dragons) {
        if (!d.root.visible || d.engaged) continue;
        sphere.center.copy(d.root.position);
        if (!frustum.intersectsSphere(sphere) || -sphere.center.applyMatrix4(view).z > far + sphere.radius) {
          d.root.visible = false;
          hidden.push(d.root);
        }
      }
      draw();
    } finally {
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    }
  };
}
