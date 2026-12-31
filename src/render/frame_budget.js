// Three compiles another version of every lit material when the number of
// visible lights changes. Share a fixed number of slots between effects and
// scenery so walking past a lantern or casting a skill only changes uniforms.
export function createLightBudget(THREE, scene, reserved, count = 2) {
  const slots = Array.from({length: count}, () => new THREE.PointLight(0xffffff, 0));
  scene.add(...slots);
  const permanent = new Set([...reserved, ...slots]);
  const hidden = [];
  const scores = new Float64Array(count);
  const position = new THREE.Vector3();
  let focus;

  function collect(light) {
    if (!light.isPointLight || permanent.has(light) || light.castShadow) return;
    hidden.push(light);
    light.visible = false;
    if (light.intensity <= 0) return;
    light.getWorldPosition(position);
    const score = light.intensity / (16 + position.distanceToSquared(focus));
    let index = 0;
    for (let i = 1; i < count; i++) if (scores[i] < scores[index]) index = i;
    if (score <= scores[index]) return;
    scores[index] = score;
    const slot = slots[index];
    slot.position.copy(position);
    slot.color.copy(light.color);
    slot.intensity = light.intensity;
    slot.distance = light.distance;
    slot.decay = light.decay;
  }

  return function withLights(target, render) {
    focus = target;
    scores.fill(0);
    for (const light of slots) light.intensity = 0;
    try {
      scene.traverseVisible(collect);
      return render();
    } finally {
      for (const light of hidden) light.visible = true;
      hidden.length = 0;
    }
  };
}

// Evaluate sustained frame times only. A single asset upload or tab switch
// should not resize every framebuffer. Recover more slowly than we back off.
export function createResolutionController() {
  let scale = 1, elapsed = 0, frames = 0, stable = 0;
  function reset() {
    scale = 1;
    elapsed = frames = stable = 0;
  }
  function sample(dt) {
    if (!(dt > 0) || dt > 0.25) return false;
    elapsed += dt;
    frames++;
    if (elapsed < 0.9) return false;
    const fps = frames / elapsed;
    elapsed = frames = 0;
    stable = fps >= 58 ? stable + 1 : 0;
    const old = scale;
    if (fps < 48) scale = Math.max(0.6, scale - (fps < 32 ? 0.2 : 0.1));
    else if (stable >= 4) {
      scale = Math.min(1, scale + 0.05);
      stable = 0;
    }
    return scale !== old;
  }
  function pixelRatio(settings, width, height, dpr) {
    const cap = settings.preset === 0 ? 1 : settings.preset === 4 ? 2 : 1.5;
    const requested = Math.min(dpr, cap) * settings.res;
    if (!settings.dyn) return Math.max(0.5, requested);
    const maxPixels = settings.preset === 4 ? 2560 * 1440 : 1920 * 1080;
    const base = Math.min(requested, Math.sqrt(maxPixels / Math.max(1, width * height)));
    return Math.max(Math.min(0.55, base), base * scale);
  }
  return { reset, sample, pixelRatio };
}
