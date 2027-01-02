// Mercedes-AMG GT3 Red Bull Racing — Drivable Supercar System ([Y] Summon / Enter / Exit)
// Works seamlessly across Aether Metropolis, Starlight Port Causeway, and Overworld biomes.
// Pure algebraic shaders/math (zero exponent-builtin calls); 100% safe in headless Node tests.

const MODEL_URL = 'models/vehicles/amg_gt3.glb';
const DEFAULT_PARK_X = -1098;
const DEFAULT_PARK_Z = 344;
const DEFAULT_PARK_YAW = 0.36; // Sleek showcase angle on Hero Plaza boulevard edge, clear of doors
const ENTER_RADIUS = 7.5;
const SUMMON_DIST = 4.5;

const MAX_SPEED_NORMAL = 168 / 3.6; // 46.667 m/s (168 km/h)
const MAX_SPEED_NITRO = 235 / 3.6;  // 65.278 m/s (235 km/h)
const MAX_REVERSE_SPEED = 42 / 3.6; // 11.667 m/s (-42 km/h)
const WHEEL_RADIUS_F = 0.34;
const WHEEL_RADIUS_R = 0.355;
const CAR_COLLIDE_RAD = 1.38;
const MAX_WORLD_R = 2450;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const safeNum = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function lerpAngle(a, b, t) {
  return a + wrapAngle(b - a) * clamp(t, 0, 1);
}

/* ============================================================================
 * 1. PROCEDURAL FALLBACK AMG GT3 (instant frame-1 display & headless Node safety)
 * ============================================================================ */

function buildProceduralFallback(THREE, track) {
  const grp = new THREE.Group();
  grp.name = 'amg_gt3_procedural';

  const matNavy = track(new THREE.MeshStandardMaterial({ color: 0x0f1d3a, metalness: 0.65, roughness: 0.22 }));
  const matRed = track(new THREE.MeshStandardMaterial({ color: 0xd91d2a, metalness: 0.48, roughness: 0.25 }));
  const matGold = track(new THREE.MeshStandardMaterial({ color: 0xf6c324, metalness: 0.72, roughness: 0.22 }));
  const matCarbon = track(new THREE.MeshStandardMaterial({ color: 0x1a1e26, metalness: 0.38, roughness: 0.36 }));
  const matGlass = track(new THREE.MeshStandardMaterial({
    color: 0x0a1324, metalness: 0.88, roughness: 0.08, transparent: true, opacity: 0.86,
  }));
  const matHead = track(new THREE.MeshStandardMaterial({
    color: 0xdcecff, emissive: new THREE.Color(0x557799), emissiveIntensity: 0.6, roughness: 0.12,
  }));
  const matTail = track(new THREE.MeshStandardMaterial({
    color: 0x44080a, emissive: new THREE.Color(0xcc1418), emissiveIntensity: 0.9, roughness: 0.16,
  }));
  const matTyre = track(new THREE.MeshStandardMaterial({ color: 0x16181c, metalness: 0.08, roughness: 0.76 }));
  const matRim = track(new THREE.MeshStandardMaterial({ color: 0xcbd3df, metalness: 0.86, roughness: 0.22 }));

  // Lower sculpted chassis
  const bodyGeo = track(new THREE.BoxGeometry(1.96, 0.52, 4.46));
  const bodyMesh = new THREE.Mesh(bodyGeo, matNavy);
  bodyMesh.position.set(0, 0.44, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  grp.add(bodyMesh);

  // Hood / nose racing stripe accent
  const noseGeo = track(new THREE.BoxGeometry(1.78, 0.18, 1.55));
  const noseMesh = new THREE.Mesh(noseGeo, matRed);
  noseMesh.position.set(0, 0.68, 1.25);
  grp.add(noseMesh);

  const goldStripeGeo = track(new THREE.BoxGeometry(0.42, 0.06, 2.0));
  const goldStripe = new THREE.Mesh(goldStripeGeo, matGold);
  goldStripe.position.set(0, 0.76, 1.12);
  grp.add(goldStripe);

  // Streamlined coupe cabin & tinted glass
  const cabinGeo = track(new THREE.BoxGeometry(1.48, 0.44, 1.88));
  const cabinMesh = new THREE.Mesh(cabinGeo, matGlass);
  cabinMesh.position.set(0, 0.92, -0.18);
  grp.add(cabinMesh);

  // Front splitter & rear diffuser
  const splitterGeo = track(new THREE.BoxGeometry(2.04, 0.08, 0.56));
  const splitter = new THREE.Mesh(splitterGeo, matCarbon);
  splitter.position.set(0, 0.14, 2.06);
  grp.add(splitter);

  const diffuserGeo = track(new THREE.BoxGeometry(1.96, 0.22, 0.38));
  const diffuser = new THREE.Mesh(diffuserGeo, matCarbon);
  diffuser.position.set(0, 0.22, -2.14);
  grp.add(diffuser);

  // GT3 Rear Wing + endplates
  const wingGeo = track(new THREE.BoxGeometry(1.98, 0.06, 0.34));
  const wing = new THREE.Mesh(wingGeo, matCarbon);
  wing.position.set(0, 1.16, -2.02);
  grp.add(wing);

  const strutGeo = track(new THREE.BoxGeometry(0.06, 0.42, 0.22));
  for (const sx of [-0.56, 0.56]) {
    const strut = new THREE.Mesh(strutGeo, matCarbon);
    strut.position.set(sx, 0.92, -1.96);
    grp.add(strut);
  }
  const endplateGeo = track(new THREE.BoxGeometry(0.05, 0.28, 0.44));
  for (const sx of [-0.99, 0.99]) {
    const ep = new THREE.Mesh(endplateGeo, matRed);
    ep.position.set(sx, 1.12, -2.02);
    grp.add(ep);
  }

  // Named headlights & taillights meshes (matched to amg_gt3.glb structure)
  const headGeo = track(new THREE.BoxGeometry(1.62, 0.13, 0.14));
  const headMesh = new THREE.Mesh(headGeo, matHead);
  headMesh.name = 'headlights';
  headMesh.position.set(0, 0.56, 2.22);
  grp.add(headMesh);

  const tailGeo = track(new THREE.BoxGeometry(1.68, 0.11, 0.12));
  const tailMesh = new THREE.Mesh(tailGeo, matTail);
  tailMesh.name = 'taillights';
  tailMesh.position.set(0, 0.68, -2.23);
  grp.add(tailMesh);

  // 4 centered pivoted wheel groups matching exact amg_gt3.glb axle pivots
  const tyreGeoF = track(new THREE.CylinderGeometry(WHEEL_RADIUS_F, WHEEL_RADIUS_F, 0.30, 18));
  tyreGeoF.rotateZ(Math.PI * 0.5);
  const rimGeoF = track(new THREE.CylinderGeometry(0.22, 0.22, 0.31, 10));
  rimGeoF.rotateZ(Math.PI * 0.5);

  const tyreGeoR = track(new THREE.CylinderGeometry(WHEEL_RADIUS_R, WHEEL_RADIUS_R, 0.31, 18));
  tyreGeoR.rotateZ(Math.PI * 0.5);
  const rimGeoR = track(new THREE.CylinderGeometry(0.23, 0.23, 0.32, 10));
  rimGeoR.rotateZ(Math.PI * 0.5);

  const wheelSpecs = [
    { name: 'wheel_FL', pos: [0.86, WHEEL_RADIUS_F, 1.351], front: true },
    { name: 'wheel_FR', pos: [-0.86, WHEEL_RADIUS_F, 1.351], front: true },
    { name: 'wheel_RL', pos: [0.865, WHEEL_RADIUS_R, -1.279], front: false },
    { name: 'wheel_RR', pos: [-0.865, WHEEL_RADIUS_R, -1.279], front: false },
  ];
  for (const ws of wheelSpecs) {
    const wg = new THREE.Group();
    wg.name = ws.name;
    wg.position.set(ws.pos[0], ws.pos[1], ws.pos[2]);
    wg.rotation.order = 'YXZ';
    const tm = new THREE.Mesh(ws.front ? tyreGeoF : tyreGeoR, matTyre);
    const rm = new THREE.Mesh(ws.front ? rimGeoF : rimGeoR, matRim);
    tm.castShadow = true;
    wg.add(tm, rm);
    grp.add(wg);
  }

  return grp;
}

/* ============================================================================
 * 2. LIGHTWEIGHT WEBAUDIO V10 ENGINE PURR / REV SYNTH
 * ============================================================================ */

function createEngineSynth(worldAudio) {
  let ctx = null;
  let osc1 = null;
  let osc2 = null;
  let subOsc = null;
  let filter = null;
  let master = null;
  let started = false;
  let active = false;

  function resolveCtor() {
    if (typeof window !== 'undefined') return window.AudioContext || window.webkitAudioContext || null;
    if (typeof globalThis !== 'undefined') return globalThis.AudioContext || globalThis.webkitAudioContext || null;
    return null;
  }

  function ensureGraph() {
    if (started) return true;
    const Ctor = resolveCtor();
    if (!Ctor) return false;
    try {
      ctx = new Ctor();
      osc1 = ctx.createOscillator();
      osc2 = ctx.createOscillator();
      subOsc = ctx.createOscillator();
      filter = ctx.createBiquadFilter();
      master = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      subOsc.type = 'sine';
      osc1.frequency.value = 54;
      osc2.frequency.value = 135; // 2.5x V10 fifth-octave harmonic
      subOsc.frequency.value = 27;

      filter.type = 'lowpass';
      filter.frequency.value = 240;
      filter.Q.value = 2.6;

      master.gain.value = 0;

      const g1 = ctx.createGain();
      g1.gain.value = 0.42;
      const g2 = ctx.createGain();
      g2.gain.value = 0.34;
      const gSub = ctx.createGain();
      gSub.gain.value = 0.45;

      osc1.connect(g1); g1.connect(filter);
      osc2.connect(g2); g2.connect(filter);
      subOsc.connect(gSub); gSub.connect(filter);
      filter.connect(master);
      master.connect(ctx.destination);

      osc1.start();
      osc2.start();
      subOsc.start();
      started = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  function start() {
    active = true;
    if (!ensureGraph()) return;
    try {
      if (ctx && ctx.state === 'suspended') ctx.resume();
    } catch (_) {
      // Gesture-gated fallback
    }
  }

  function silence() {
    active = false;
    if (!started || !ctx || !master) return;
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.025);
    } catch (_) {
      // Safe no-op
    }
  }

  function update(rpmNorm, throttleNorm, nitroOn, driftOn) {
    if (!active || !started || !ctx || !master) return;
    const audioStats = worldAudio?.getStats?.();
    const muted = Boolean(audioStats && audioStats.muted);
    const vol = audioStats && typeof audioStats.volume === 'number' ? clamp(audioStats.volume, 0, 1) : 0.65;
    if (muted || vol <= 0.001) {
      silence();
      return;
    }
    try {
      if (ctx.state === 'suspended') return;
      const now = ctx.currentTime;
      const r = clamp(rpmNorm, 0, 1.15);
      const baseHz = 46 + r * 148 + (nitroOn ? 38 : 0);
      osc1.frequency.setTargetAtTime(baseHz, now, 0.04);
      osc2.frequency.setTargetAtTime(baseHz * 2.5, now, 0.04);
      subOsc.frequency.setTargetAtTime(baseHz * 0.5, now, 0.05);

      const cutoff = 210 + r * 1250 + throttleNorm * 480 + (nitroOn ? 900 : 0) + (driftOn ? 320 : 0);
      filter.frequency.setTargetAtTime(clamp(cutoff, 160, 3200), now, 0.05);

      const targetGain = (0.042 + throttleNorm * 0.048 + r * 0.036 + (nitroOn ? 0.035 : 0)) * vol;
      master.gain.setTargetAtTime(clamp(targetGain, 0, 0.22), now, 0.045);
    } catch (_) {
      // Safe no-op
    }
  }

  function dispose() {
    silence();
    if (ctx) {
      try { ctx.close(); } catch (_) {}
    }
    ctx = osc1 = osc2 = subOsc = filter = master = null;
    started = false;
  }

  return { start, silence, update, dispose };
}

/* ============================================================================
 * 3. DYNAMIC SPEEDOMETER & NITRO HUD (body.driving-car)
 * ============================================================================ */

function createSupercarHud() {
  if (typeof document === 'undefined' || !document.body) {
    return {
      setVisible() {},
      update() {},
      dispose() {},
    };
  }

  const STYLE_ID = 'supercar-hud-style';
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = `
      #supercarHud {
        position: fixed; right: 20px; bottom: 20px; z-index: 42;
        display: none; flex-direction: column; gap: 7px; min-width: 236px;
        padding: 12px 15px 11px; border-radius: 16px; pointer-events: none;
        background: linear-gradient(145deg, rgba(10, 16, 32, 0.88), rgba(16, 26, 48, 0.78));
        border: 1px solid rgba(114, 224, 255, 0.34);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.12);
        color: #f4f9ff; font-family: 'Segoe UI', system-ui, sans-serif;
        backdrop-filter: blur(10px);
      }
      body.driving-car #supercarHud { display: flex; }
      #supercarHud .sc-top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
      #supercarHud .sc-speed-wrap { display: flex; align-items: baseline; gap: 5px; }
      #supercarHud .sc-speed {
        font-size: 38px; font-weight: 900; line-height: 1; letter-spacing: -1px;
        font-variant-numeric: tabular-nums;
        background: linear-gradient(180deg, #ffffff 15%, #9ce7ff 95%);
        -webkit-background-clip: text; color: transparent;
      }
      #supercarHud .sc-unit { font-size: 11px; font-weight: 700; color: #8ecae6; letter-spacing: 1px; }
      #supercarHud .sc-gear {
        min-width: 34px; height: 34px; border-radius: 10px;
        display: grid; place-items: center; font-size: 18px; font-weight: 900;
        background: linear-gradient(145deg, rgba(246, 195, 36, 0.25), rgba(217, 29, 42, 0.32));
        border: 1px solid rgba(255, 214, 102, 0.55); color: #ffe382;
      }
      #supercarHud .sc-bar-row { display: flex; align-items: center; gap: 8px; }
      #supercarHud .sc-label { font-size: 10px; font-weight: 800; letter-spacing: 1px; color: #7ce8ff; width: 42px; }
      #supercarHud .sc-track {
        flex: 1; height: 8px; border-radius: 999px; overflow: hidden;
        background: rgba(255, 255, 255, 0.12);
      }
      #supercarHud .sc-fill-rpm {
        height: 100%; width: 0%; border-radius: 999px;
        background: linear-gradient(90deg, #3ee8ff, #ffd54f 72%, #ff3b4e 100%);
      }
      #supercarHud .sc-fill-nitro {
        height: 100%; width: 100%; border-radius: 999px;
        background: linear-gradient(90deg, #27b4ff, #6bf5ff 60%, #ffe066 100%);
        box-shadow: 0 0 10px rgba(72, 232, 255, 0.7);
      }
      #supercarHud .sc-state {
        display: flex; justify-content: space-between; align-items: center;
        font-size: 10.5px; color: rgba(216, 236, 255, 0.82); letter-spacing: 0.2px;
      }
      #supercarHud .sc-tag {
        font-weight: 800; font-size: 10px; padding: 1px 7px; border-radius: 999px;
        background: rgba(94, 234, 255, 0.18); color: #8cf3ff;
      }
      #supercarHud.nitro-active { border-color: rgba(82, 245, 255, 0.85); box-shadow: 0 0 26px rgba(45, 212, 255, 0.35); }
      #supercarHud.drift-active .sc-tag { background: rgba(255, 166, 48, 0.28); color: #ffd06b; }
    `;
    document.head.appendChild(styleEl);
  }

  let el = document.getElementById('supercarHud');
  if (!el) {
    el = document.createElement('div');
    el.id = 'supercarHud';
    el.innerHTML = `
      <div class="sc-top">
        <div class="sc-speed-wrap">
          <span class="sc-speed" data-sc="spd">0</span>
          <span class="sc-unit">KM/H</span>
        </div>
        <div class="sc-gear" data-sc="gear">P</div>
      </div>
      <div class="sc-bar-row">
        <span class="sc-label">RPM</span>
        <div class="sc-track"><div class="sc-fill-rpm" data-sc="rpm"></div></div>
      </div>
      <div class="sc-bar-row">
        <span class="sc-label">NITRO</span>
        <div class="sc-track"><div class="sc-fill-nitro" data-sc="nitro"></div></div>
      </div>
      <div class="sc-state">
        <span>[Y] Exit Car · [Shift] Nitro · [Space] Drift</span>
        <span class="sc-tag" data-sc="tag">AMG GT3</span>
      </div>
    `;
    document.body.appendChild(el);
  }

  const spdEl = el.querySelector('[data-sc="spd"]');
  const gearEl = el.querySelector('[data-sc="gear"]');
  const rpmEl = el.querySelector('[data-sc="rpm"]');
  const nitroEl = el.querySelector('[data-sc="nitro"]');
  const tagEl = el.querySelector('[data-sc="tag"]');
  let lastSpd = '';
  let lastGear = '';
  let lastTag = '';

  function setVisible(on) {
    if (document.body) document.body.classList.toggle('driving-car', Boolean(on));
  }

  function update(kmh, gear, rpmPct, nitroPct, nitroOn, driftOn) {
    const sStr = String(Math.round(Math.abs(kmh)));
    if (sStr !== lastSpd && spdEl) { spdEl.textContent = sStr; lastSpd = sStr; }
    if (gear !== lastGear && gearEl) { gearEl.textContent = gear; lastGear = gear; }
    if (rpmEl) rpmEl.style.width = `${Math.round(clamp(rpmPct, 0, 100))}%`;
    if (nitroEl) nitroEl.style.width = `${Math.round(clamp(nitroPct, 0, 100))}%`;
    const tag = nitroOn ? 'NITRO!' : (driftOn ? 'DRIFT' : 'AMG GT3');
    if (tag !== lastTag && tagEl) { tagEl.textContent = tag; lastTag = tag; }
    el.classList.toggle('nitro-active', Boolean(nitroOn));
    el.classList.toggle('drift-active', Boolean(driftOn));
  }

  function dispose() {
    setVisible(false);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  return { setVisible, update, dispose };
}

/* ============================================================================
 * 4. MAIN SUPERCAR SYSTEM
 * ============================================================================ */

export function createSupercarSystem({
  THREE,
  scene,
  GLTFLoader = null,
  groundY,
  WATER_Y = -1.2,
  collide = null,
  metroCity = null,
  isIndoor = null,
  worldAudio = null,
  onToast = null,
  onDriveChange = null,
  canAutoLoad = null,
}) {
  const disposables = [];
  const track = (r) => { disposables.push(r); return r; };

  const sampleGround = (x, z) => {
    const y = typeof groundY === 'function' ? groundY(x, z) : 2.0;
    return Number.isFinite(y) ? y : 2.0;
  };

  const root = new THREE.Group();
  root.name = 'supercar_system';
  if (scene) scene.add(root);

  // Car spatial hierarchy:
  // carRoot (world pos + yaw + terrain slope pitch/roll)
  //   -> chassisTilt (dynamic accel squat / brake dive / corner roll)
  //       -> modelHolder (procedural fallback swapped to loaded amg_gt3.glb)
  //       -> fxHolder (night headlights, brake bar, nitro flames)
  const carRoot = new THREE.Group();
  carRoot.name = 'amg_gt3_vehicle';
  root.add(carRoot);

  const chassisTilt = new THREE.Group();
  chassisTilt.name = 'amg_gt3_tilt';
  carRoot.add(chassisTilt);

  const modelHolder = new THREE.Group();
  modelHolder.name = 'amg_gt3_model_holder';
  chassisTilt.add(modelHolder);

  const fxHolder = new THREE.Group();
  fxHolder.name = 'amg_gt3_fx';
  chassisTilt.add(fxHolder);

  // Wheel & light node references (rebound when GLB loads)
  const wheels = { FL: null, FR: null, RL: null, RR: null };
  let headlightMat = null;
  let taillightMat = null;
  let glbLoaded = false;
  let disposed = false;

  function bindModelParts(modelRoot) {
    wheels.FL = modelRoot.getObjectByName('wheel_FL') || null;
    wheels.FR = modelRoot.getObjectByName('wheel_FR') || null;
    wheels.RL = modelRoot.getObjectByName('wheel_RL') || null;
    wheels.RR = modelRoot.getObjectByName('wheel_RR') || null;
    for (const key of ['FL', 'FR', 'RL', 'RR']) {
      if (wheels[key]) wheels[key].rotation.order = 'YXZ';
    }
    const hl = modelRoot.getObjectByName('headlights');
    const tl = modelRoot.getObjectByName('taillights');
    headlightMat = hl && hl.material ? hl.material : null;
    taillightMat = tl && tl.material ? tl.material : null;
  }

  // Build immediate procedural fallback
  const fallbackModel = buildProceduralFallback(THREE, track);
  modelHolder.add(fallbackModel);
  bindModelParts(fallbackModel);

  // Lazy on-demand loader for models/vehicles/amg_gt3.glb (deferred until summon / drive / proximity)
  let glbLoadPromise = null;
  function ensureModelLoaded() {
    if (disposed || glbLoaded) return Promise.resolve(glbLoaded);
    if (glbLoadPromise) return glbLoadPromise;
    if (!GLTFLoader || typeof fetch !== 'function' || typeof window === 'undefined') {
      return Promise.resolve(false);
    }
    glbLoadPromise = new Promise((resolve) => {
      try {
        const loader = new GLTFLoader();
        loader.load(
          MODEL_URL,
          (gltf) => {
            if (disposed || !gltf || !gltf.scene) { resolve(false); return; }
            const loaded = gltf.scene;
            loaded.traverse((obj) => {
              if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
              }
            });
            modelHolder.remove(fallbackModel);
            modelHolder.add(loaded);
            bindModelParts(loaded);
            glbLoaded = true;
            resolve(true);
          },
          undefined,
          () => {
            glbLoadPromise = null; // allow retry on later summon/approach
            resolve(false);
          }
        );
      } catch (_) {
        glbLoadPromise = null;
        resolve(false);
      }
    });
    return glbLoadPromise;
  }

  // ---- Night Headlights (Volumetric Cones + Ground Pools) ----
  const nightLightsGroup = new THREE.Group();
  nightLightsGroup.name = 'supercar_headlights_fx';
  nightLightsGroup.visible = false;
  fxHolder.add(nightLightsGroup);

  const beamGeo = track(new THREE.ConeGeometry(2.35, 17.5, 16, 1, true));
  beamGeo.translate(0, -8.75, 0);
  beamGeo.rotateX(-Math.PI * 0.5);
  const beamMat = track(new THREE.MeshBasicMaterial({
    color: 0xdcf4ff,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  for (const hx of [-0.66, 0.66]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(hx, 0.58, 2.22);
    beam.rotation.x = 0.065;
    nightLightsGroup.add(beam);
  }

  const poolGeo = track(new THREE.CircleGeometry(3.4, 18));
  poolGeo.rotateX(-Math.PI * 0.5);
  poolGeo.scale(0.82, 1, 2.35);
  const poolMat = track(new THREE.MeshBasicMaterial({
    color: 0xe6f7ff,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  for (const hx of [-0.72, 0.72]) {
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(hx, 0.06, 9.6);
    nightLightsGroup.add(pool);
  }

  // ---- Crimson Brake Light Glow Bar ----
  const brakeBarGeo = track(new THREE.BoxGeometry(1.66, 0.085, 0.06));
  const brakeBarMat = track(new THREE.MeshBasicMaterial({
    color: 0xff1e28,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const brakeBar = new THREE.Mesh(brakeBarGeo, brakeBarMat);
  brakeBar.position.set(0, 0.72, -2.28);
  fxHolder.add(brakeBar);

  // ---- Twin Exhaust Cyan-Blue Nitro Flame Cones ----
  const nitroFlamesGroup = new THREE.Group();
  nitroFlamesGroup.name = 'supercar_nitro_flames';
  nitroFlamesGroup.visible = false;
  fxHolder.add(nitroFlamesGroup);

  const flameOuterGeo = track(new THREE.ConeGeometry(0.14, 1.55, 10, 1, true));
  flameOuterGeo.translate(0, -0.775, 0);
  flameOuterGeo.rotateX(Math.PI * 0.5);
  const flameOuterMat = track(new THREE.MeshBasicMaterial({
    color: 0x26d8ff,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const flameCoreGeo = track(new THREE.ConeGeometry(0.075, 0.92, 8, 1, true));
  flameCoreGeo.translate(0, -0.46, 0);
  flameCoreGeo.rotateX(Math.PI * 0.5);
  const flameCoreMat = track(new THREE.MeshBasicMaterial({
    color: 0xe8fdff,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const flameCones = [];
  for (const ex of [-0.46, 0.46]) {
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.position.set(ex, 0.24, -2.28);
    const core = new THREE.Mesh(flameCoreGeo, flameCoreMat);
    core.position.set(ex, 0.24, -2.26);
    nitroFlamesGroup.add(outer, core);
    flameCones.push(outer, core);
  }

  // ---- Cyber-Spawn Blue-Gold Flash FX ----
  const spawnFxGroup = new THREE.Group();
  spawnFxGroup.visible = false;
  root.add(spawnFxGroup);

  const spawnRingGeo = track(new THREE.RingGeometry(1.4, 2.55, 32));
  spawnRingGeo.rotateX(-Math.PI * 0.5);
  const spawnRingMat = track(new THREE.MeshBasicMaterial({
    color: 0x48e8ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const spawnRing = new THREE.Mesh(spawnRingGeo, spawnRingMat);
  spawnRing.position.y = 0.14;
  spawnFxGroup.add(spawnRing);

  const spawnPillarGeo = track(new THREE.CylinderGeometry(2.15, 2.35, 4.4, 24, 1, true));
  const spawnPillarMat = track(new THREE.MeshBasicMaterial({
    color: 0xffd564,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const spawnPillar = new THREE.Mesh(spawnPillarGeo, spawnPillarMat);
  spawnPillar.position.y = 2.2;
  spawnFxGroup.add(spawnPillar);

  // ---- Pooled Tire Smoke & Drift Sparks (InstancedMesh, 2 DC max, hidden when idle) ----
  const MAX_SMOKE = 48;
  const MAX_SPARKS = 36;
  const smokeGeo = track(new THREE.DodecahedronGeometry(0.28, 0));
  const smokeMat = track(new THREE.MeshBasicMaterial({
    color: 0xdbe6f2,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  }));
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
  smokeMesh.frustumCulled = false;
  smokeMesh.count = 0;
  smokeMesh.visible = false;
  root.add(smokeMesh);

  const sparkGeo = track(new THREE.BoxGeometry(0.06, 0.06, 0.34));
  const sparkMat = track(new THREE.MeshBasicMaterial({
    color: 0xffb83c,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparkMesh.frustumCulled = false;
  sparkMesh.count = 0;
  sparkMesh.visible = false;
  root.add(sparkMesh);

  const smokes = Array.from({ length: MAX_SMOKE }, () => ({
    life: 0, maxLife: 0.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, scale: 1,
  }));
  const sparks = Array.from({ length: MAX_SPARKS }, () => ({
    life: 0, maxLife: 0.35, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0,
  }));
  let smokeCursor = 0;
  let sparkCursor = 0;
  let smokeEmitAcc = 0;

  function emitSmoke(x, y, z, vx, vy, vz, scale = 0.85) {
    const s = smokes[smokeCursor];
    smokeCursor = (smokeCursor + 1) % MAX_SMOKE;
    s.life = s.maxLife = 0.55;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.scale = scale;
  }

  function emitSpark(x, y, z, vx, vy, vz, yaw) {
    const sp = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
    sp.life = sp.maxLife = 0.32;
    sp.x = x; sp.y = y; sp.z = z;
    sp.vx = vx; sp.vy = vy; sp.vz = vz;
    sp.yaw = yaw;
  }

  // ---- Vehicle State ----
  const carPos = new THREE.Vector3(
    DEFAULT_PARK_X,
    sampleGround(DEFAULT_PARK_X, DEFAULT_PARK_Z),
    DEFAULT_PARK_Z
  );
  let carYaw = DEFAULT_PARK_YAW;
  let speed = 0;       // m/s along car heading
  let lateralVel = 0;  // m/s sideways drift slip
  let steerAngle = 0;  // front wheel visual steer (rad)
  let wheelSpin = 0;   // cumulative wheel spin (rad)
  let driftSlip = 0;   // visual rear kickout angle (rad)
  let driftTime = 0;
  let isDrifting = false;
  let nitro = 100;     // 0..100
  let nitroActive = false;
  let braking = false;
  let driving = false;
  let slopePitch = 0;
  let slopeRoll = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;
  let spawnFlashT = 0;
  let baseCamFov = 58;
  let camFovCaptured = false;
  let totalDistance = 0;
  let topSpeedKmh = 0;
  let summonCount = 0;
  let wallHits = 0;
  let waterBlocks = 0;
  let currentGear = 'P';
  let currentRpm = 0.14;

  const _tmpVec = new THREE.Vector3();
  const _probe = new THREE.Vector3();
  const _m4 = new THREE.Matrix4();
  const _q4 = new THREE.Quaternion();
  const _s3 = new THREE.Vector3();
  const _p3 = new THREE.Vector3();
  const _e3 = new THREE.Euler(0, 0, 0, 'YXZ');

  const engineAudio = createEngineSynth(worldAudio);
  const hud = createSupercarHud();

  function syncCarTransform() {
    carRoot.position.copy(carPos);
    carRoot.rotation.order = 'YXZ';
    carRoot.rotation.set(slopePitch, carYaw + driftSlip, slopeRoll);
    chassisTilt.rotation.order = 'YXZ';
    chassisTilt.rotation.set(bodyPitch, 0, bodyRoll);
  }
  syncCarTransform();

  function isSpotIndoor(x, y, z) {
    _probe.set(x, y, z);
    if (typeof isIndoor === 'function' && isIndoor(_probe)) return true;
    if (!metroCity || typeof metroCity.isIndoor !== 'function') return false;
    return Boolean(metroCity.isIndoor(_probe));
  }

  function applyWorldCollisions(posVec, rad = CAR_COLLIDE_RAD) {
    const ox = posVec.x;
    const oz = posVec.z;
    for (let pass = 0; pass < 2; pass++) {
      const px = posVec.x;
      const pz = posVec.z;
      if (typeof collide === 'function') collide(posVec, rad);
      if (metroCity && typeof metroCity.collideWalls === 'function') {
        metroCity.collideWalls(posVec, rad, false);
      }
      if (Math.abs(posVec.x - px) + Math.abs(posVec.z - pz) < 1e-5) break;
    }
    return Math.hypot(posVec.x - ox, posVec.z - oz);
  }

  function computeGearAndRpm(spdMs, isDrivingNow, isNitro) {
    if (!isDrivingNow && Math.abs(spdMs) < 0.25) return { gear: 'P', rpm: 0.12 };
    if (spdMs < -0.35) return { gear: 'R', rpm: clamp(0.24 + Math.abs(spdMs) / MAX_REVERSE_SPEED * 0.72, 0.2, 0.96) };
    const kmh = Math.abs(spdMs) * 3.6;
    const bands = [
      { g: '1', lo: 0, hi: 48 },
      { g: '2', lo: 42, hi: 86 },
      { g: '3', lo: 78, hi: 124 },
      { g: '4', lo: 115, hi: 162 },
      { g: '5', lo: 152, hi: 198 },
      { g: '6', lo: 188, hi: 242 },
    ];
    for (let i = 0; i < bands.length; i++) {
      if (kmh <= bands[i].hi || i === bands.length - 1) {
        const span = Math.max(10, bands[i].hi - bands[i].lo);
        const f = clamp((kmh - bands[i].lo) / span, 0, 1);
        const rpm = clamp(0.22 + f * 0.72 + (isNitro ? 0.1 : 0), 0.18, 1.0);
        return { gear: bands[i].g, rpm };
      }
    }
    return { gear: '6', rpm: 0.92 };
  }

  /* ---- Public Controls ---- */

  function isDriving() {
    return driving;
  }

  function canEnter(playerPos) {
    if (!playerPos || driving) return false;
    const dx = safeNum(playerPos.x) - carPos.x;
    const dz = safeNum(playerPos.z) - carPos.z;
    const dy = safeNum(playerPos.y, carPos.y) - carPos.y;
    return Math.hypot(dx, dz) <= ENTER_RADIUS && Math.abs(dy) <= 4.5;
  }

  function enterCar(playerPos) {
    ensureModelLoaded();
    if (driving) return true;
    driving = true;
    hud.setVisible(true);
    engineAudio.start();
    if (playerPos && typeof playerPos.set === 'function') {
      playerPos.set(carPos.x, carPos.y + 0.45, carPos.z);
    }
    onDriveChange?.(true);
    onToast?.('🏎️ Driving Mercedes-AMG GT3 · [Shift] Nitro · [Space] Drift · [Y] Exit');
    return true;
  }

  function summonNear(playerPos, playerFace = 0) {
    if (!playerPos) return false;
    ensureModelLoaded();
    const px = safeNum(playerPos.x);
    const pz = safeNum(playerPos.z);
    const py = sampleGround(px, pz);
    const face = safeNum(playerFace, 0);

    if (isSpotIndoor(px, py, pz)) {
      onToast?.('Cannot summon supercar indoors!');
      return false;
    }

    // Try 4.5m in front of player first; fall back to player position if front is water/wall/indoor
    const fx = Math.sin(face);
    const fz = Math.cos(face);
    const candidates = [
      [px + fx * SUMMON_DIST, pz + fz * SUMMON_DIST],
      [px - fx * 3.2, pz - fz * 3.2],
      [px, pz],
    ];

    let chosen = null;
    for (let i = 0; i < candidates.length; i++) {
      const cx = candidates[i][0];
      const cz = candidates[i][1];
      const cy = sampleGround(cx, cz);
      if (cy <= WATER_Y + 0.3) continue;
      if (isSpotIndoor(cx, cy, cz)) continue;
      _tmpVec.set(cx, cy, cz);
      const push = applyWorldCollisions(_tmpVec, CAR_COLLIDE_RAD);
      const finalY = sampleGround(_tmpVec.x, _tmpVec.z);
      if (finalY > WATER_Y + 0.3 && !isSpotIndoor(_tmpVec.x, finalY, _tmpVec.z) && push < 3.0) {
        chosen = { x: _tmpVec.x, y: finalY, z: _tmpVec.z };
        break;
      }
    }

    if (!chosen) {
      onToast?.('Stand on dry outdoor ground to summon the AMG GT3!');
      return false;
    }

    carPos.set(chosen.x, chosen.y, chosen.z);
    carYaw = face;
    speed = 0;
    lateralVel = 0;
    driftSlip = 0;
    driftTime = 0;
    isDrifting = false;
    nitroActive = false;
    slopePitch = 0;
    slopeRoll = 0;
    bodyPitch = 0;
    bodyRoll = 0;
    spawnFlashT = 0.85;
    summonCount++;
    spawnFxGroup.position.copy(carPos);
    spawnFxGroup.visible = true;
    syncCarTransform();
    onToast?.('⚡ Summoned Mercedes-AMG GT3 Red Bull Supercar!');
    return true;
  }

  function exitCar(playerPos) {
    if (!driving) return false;
    driving = false;
    nitroActive = false;
    isDrifting = false;
    braking = false;
    hud.setVisible(false);
    engineAudio.silence();
    nitroFlamesGroup.visible = false;

    if (playerPos && typeof playerPos.set === 'function') {
      // Try left driver door (+X local), right door (-X local), then rear (-Z local)
      const lx = Math.cos(carYaw);
      const lz = -Math.sin(carYaw);
      const fx = Math.sin(carYaw);
      const fz = Math.cos(carYaw);
      const exits = [
        [carPos.x + lx * 2.25, carPos.z + lz * 2.25],
        [carPos.x - lx * 2.25, carPos.z - lz * 2.25],
        [carPos.x - fx * 3.1, carPos.z - fz * 3.1],
        [carPos.x, carPos.z],
      ];
      let placed = false;
      for (let i = 0; i < exits.length; i++) {
        const ex = exits[i][0];
        const ez = exits[i][1];
        const ey = sampleGround(ex, ez);
        if (ey <= WATER_Y + 0.25 && i < exits.length - 1) continue;
        _tmpVec.set(ex, ey, ez);
        applyWorldCollisions(_tmpVec, 0.5);
        const fy = sampleGround(_tmpVec.x, _tmpVec.z);
        if (fy > WATER_Y + 0.2 || i === exits.length - 1) {
          playerPos.set(_tmpVec.x, fy, _tmpVec.z);
          placed = true;
          break;
        }
      }
      if (!placed) playerPos.set(carPos.x, carPos.y, carPos.z);
    }

    onDriveChange?.(false);
    onToast?.('Exited Mercedes-AMG GT3');
    return true;
  }

  function toggleDrive(playerPos, playerFace = 0) {
    if (driving) {
      exitCar(playerPos);
      return false;
    }
    if (canEnter(playerPos)) {
      return enterCar(playerPos);
    }
    if (summonNear(playerPos, playerFace)) {
      return enterCar(playerPos);
    }
    return false;
  }

  /* ---- Update Loop ---- */

  function updateParticles(dt) {
    let activeSmoke = 0;
    for (let i = 0; i < MAX_SMOKE; i++) {
      const s = smokes[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy += 0.6 * dt;
      const frac = 1 - s.life / s.maxLife;
      const sc = s.scale * (0.65 + frac * 1.65);
      _p3.set(s.x, s.y, s.z);
      _q4.identity();
      _s3.set(sc, sc * 0.72, sc);
      _m4.compose(_p3, _q4, _s3);
      smokeMesh.setMatrixAt(activeSmoke++, _m4);
    }
    smokeMesh.count = activeSmoke;
    smokeMesh.visible = activeSmoke > 0;
    if (activeSmoke > 0) smokeMesh.instanceMatrix.needsUpdate = true;

    let activeSparks = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = sparks[i];
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) continue;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      sp.vy -= 14.0 * dt;
      if (sp.y < carPos.y + 0.05) { sp.y = carPos.y + 0.05; sp.vy *= -0.3; }
      const sc = clamp(sp.life / sp.maxLife, 0.1, 1);
      _p3.set(sp.x, sp.y, sp.z);
      _e3.set(0, sp.yaw, 0);
      _q4.setFromEuler(_e3);
      _s3.set(sc, sc, sc * 1.4);
      _m4.compose(_p3, _q4, _s3);
      sparkMesh.setMatrixAt(activeSparks++, _m4);
    }
    sparkMesh.count = activeSparks;
    sparkMesh.visible = activeSparks > 0;
    if (activeSparks > 0) sparkMesh.instanceMatrix.needsUpdate = true;
  }

  function update(dtRaw, tRaw, keys, playerPos, camera, CAM, night = 0, weatherState = null) {
    if (disposed) return;
    if (!glbLoaded && !glbLoadPromise && playerPos && (!canAutoLoad || canAutoLoad())) {
      const dxCar = safeNum(playerPos.x, 99999) - carPos.x;
      const dzCar = safeNum(playerPos.z, 99999) - carPos.z;
      if (driving || Math.hypot(dxCar, dzCar) < 120) {
        ensureModelLoaded();
      }
    }
    const dt = clamp(safeNum(dtRaw, 0.016), 0.001, 0.06);
    const t = safeNum(tRaw, 0);
    const nightK = clamp(safeNum(night, 0), 0, 1);
    const rainWet = weatherState && typeof weatherState.wet === 'number'
      ? clamp(weatherState.wet, 0, 1)
      : (weatherState && typeof weatherState.rain === 'number' ? clamp(weatherState.rain, 0, 1) : 0);

    // Cyber-spawn flash decay
    if (spawnFlashT > 0) {
      spawnFlashT = Math.max(0, spawnFlashT - dt);
      const p = 1 - spawnFlashT / 0.85;
      const sc = 0.65 + p * 1.85;
      spawnRing.scale.set(sc, sc, 1);
      spawnRingMat.opacity = (1 - p) * 0.9;
      spawnPillar.scale.set(1 + p * 0.45, Math.max(0.05, 1 - p * 0.85), 1 + p * 0.45);
      spawnPillarMat.opacity = (1 - p) * 0.5;
      spawnFxGroup.position.copy(carPos);
      spawnFxGroup.visible = spawnFlashT > 0;
    }

    const k = keys || {};
    let throttle = 0;
    let brakeInput = 0;
    let steerInput = 0;
    let handbrake = false;
    let nitroInput = false;

    if (driving) {
      if (k.KeyW || k.ArrowUp) throttle = 1;
      if (k.KeyS || k.ArrowDown) brakeInput = 1;
      if (k.KeyA || k.ArrowLeft) steerInput += 1;  // +1 = left (+yaw in +Z forward)
      if (k.KeyD || k.ArrowRight) steerInput -= 1; // -1 = right (-yaw)
      handbrake = Boolean(k.Space);
      nitroInput = Boolean(k.ShiftLeft || k.ShiftRight);
    }

    // Nitro consumption & regeneration
    const canNitro = driving && nitroInput && nitro > 1.5 && (throttle > 0 || speed > 5);
    nitroActive = canNitro;
    if (nitroActive) {
      nitro = Math.max(0, nitro - 22.0 * dt);
    } else if (driving) {
      const regen = Math.abs(speed) > 4 ? 7.5 : 4.0;
      nitro = Math.min(100, nitro + regen * dt);
    } else {
      nitro = Math.min(100, nitro + 10.0 * dt);
    }

    const maxSpd = nitroActive ? MAX_SPEED_NITRO : MAX_SPEED_NORMAL;
    const prevSpeed = speed;
    braking = false;

    if (driving) {
      if (throttle > 0) {
        // Punchy GT3 acceleration curve (0-100 km/h fast, tapering smoothly to maxSpd)
        const spdRatio = clamp(Math.max(0, speed) / maxSpd, 0, 1);
        const accel = (26.5 * (1 - 0.58 * spdRatio) + 6.5) * (nitroActive ? 1.72 : 1.0);
        if (speed < 0) {
          speed = Math.min(0, speed + 38.0 * dt);
        } else {
          speed = Math.min(maxSpd, speed + accel * dt);
        }
      }

      if (brakeInput > 0) {
        if (speed > 0.85) {
          // Carbon-ceramic brakes
          speed = Math.max(0, speed - 36.0 * dt);
          braking = true;
        } else {
          // Reverse gear
          speed = Math.max(-MAX_REVERSE_SPEED, speed - 14.5 * dt);
          braking = true;
        }
      }

      // Natural aerodynamic drag + rolling resistance when coasting
      if (throttle === 0 && brakeInput === 0) {
        const drag = 5.2 + Math.abs(speed) * 0.16;
        if (Math.abs(speed) <= drag * dt) speed = 0;
        else speed -= Math.sign(speed) * drag * dt;
      } else if (speed > maxSpd) {
        // Smooth bleed-down after Nitro ends
        speed = Math.max(maxSpd, speed - 18.0 * dt);
      }

      // Drift mechanics (Space handbrake at >= 9 m/s)
      const wantsDrift = handbrake && speed > 8.5;
      if (wantsDrift) {
        isDrifting = true;
        driftTime += dt;
        braking = true;
        // Controlled bleed & lateral slide
        speed = Math.max(8.0, speed - (7.5 + (1 - rainWet * 0.25) * 2.5) * dt);
        const targetSlip = steerInput * 0.34;
        driftSlip = lerp(driftSlip, targetSlip, clamp(dt * 7.5, 0, 1));
        lateralVel = lerp(lateralVel, -steerInput * Math.min(speed * 0.26, 9.5), clamp(dt * 6.0, 0, 1));
        // Drift recharges bonus Nitro!
        if (Math.abs(steerInput) > 0.1) {
          nitro = Math.min(100, nitro + 14.0 * dt);
        }
      } else {
        if (isDrifting && driftTime > 0.55) {
          nitro = Math.min(100, nitro + 8.0);
        }
        isDrifting = false;
        driftTime = 0;
        driftSlip = lerp(driftSlip, 0, clamp(dt * 8.5, 0, 1));
        lateralVel = lerp(lateralVel, 0, clamp(dt * (8.0 - rainWet * 2.5), 0, 1));
      }

      // Speed-sensitive steering (agile low-speed, composed high-speed, sharper during drift)
      const targetWheelSteer = steerInput * 0.46;
      steerAngle = lerp(steerAngle, targetWheelSteer, clamp(dt * 11.0, 0, 1));

      if (Math.abs(speed) > 0.25) {
        const speedNorm = clamp(Math.abs(speed) / MAX_SPEED_NORMAL, 0, 1.35);
        const lowSpdGain = clamp(Math.abs(speed) / 5.5, 0, 1);
        const steerRate = (2.35 - 0.85 * clamp(speedNorm, 0, 1)) * (isDrifting ? 1.38 : 1.0);
        const dirSign = speed >= 0 ? 1 : -1;
        carYaw = wrapAngle(carYaw + steerInput * steerRate * lowSpdGain * dirSign * dt);
      }
    } else {
      // Parked coast-down
      if (Math.abs(speed) > 0.05) {
        const stopDecel = 22.0;
        if (Math.abs(speed) <= stopDecel * dt) speed = 0;
        else speed -= Math.sign(speed) * stopDecel * dt;
      } else {
        speed = 0;
      }
      steerAngle = lerp(steerAngle, 0, clamp(dt * 8, 0, 1));
      driftSlip = lerp(driftSlip, 0, clamp(dt * 8, 0, 1));
      lateralVel = lerp(lateralVel, 0, clamp(dt * 8, 0, 1));
      isDrifting = false;
      nitroActive = false;
    }

    // Integrate world motion with sub-stepped (<= 0.45m) water & building collision guards
    const sinY = Math.sin(carYaw);
    const cosY = Math.cos(carYaw);
    // Forward = (sinY, cosY), Left = (cosY, -sinY)
    const moveVx = sinY * speed + cosY * lateralVel;
    const moveVz = cosY * speed - sinY * lateralVel;
    const stepX = moveVx * dt;
    const stepZ = moveVz * dt;
    const totalStepDist = Math.hypot(stepX, stepZ);

    if (totalStepDist > 1e-6) {
      const MAX_CAR_SUBSTEP = 0.45;
      const subSteps = Math.min(24, Math.max(1, Math.ceil(totalStepDist / MAX_CAR_SUBSTEP)));
      let subDx = stepX / subSteps;
      let subDz = stepZ / subSteps;
      let hitWallThisFrame = false;
      let hitDampedThisFrame = false;
      let hitNx = 0;
      let hitNz = 0;

      for (let sub = 0; sub < subSteps; sub++) {
        const nextX = carPos.x + subDx;
        const nextZ = carPos.z + subDz;
        const rWorld = Math.hypot(nextX, nextZ);
        const nextGround = sampleGround(nextX, nextZ);

        if (rWorld > MAX_WORLD_R) {
          // World boundary bounce
          speed = -Math.sign(speed) * Math.min(Math.abs(speed) * 0.35, 8);
          lateralVel = 0;
          break;
        }
        if (nextGround <= WATER_Y + 0.25) {
          // Strict water safety — never drives underwater!
          waterBlocks++;
          speed = -Math.sign(speed || 1) * Math.min(Math.max(Math.abs(speed) * 0.3, 3.5), 8.5);
          lateralVel = 0;
          if (driving && Math.abs(prevSpeed) > 6) {
            onToast?.('🌊 Cannot drive supercar into water!');
          }
          break;
        }

        _tmpVec.set(nextX, nextGround, nextZ);
        const pushDist = applyWorldCollisions(_tmpVec, CAR_COLLIDE_RAD);
        const resolvedY = sampleGround(_tmpVec.x, _tmpVec.z);

        if (isSpotIndoor(_tmpVec.x, resolvedY, _tmpVec.z) || resolvedY <= WATER_Y + 0.25) {
          // Reject indoor/water penetration cleanly
          wallHits++;
          speed = -speed * 0.28;
          lateralVel = 0;
          break;
        }

        const moved = Math.hypot(_tmpVec.x - carPos.x, _tmpVec.z - carPos.z);
        totalDistance += moved;
        carPos.set(_tmpVec.x, resolvedY, _tmpVec.z);

        if (pushDist > 0.015) {
          const nx = (_tmpVec.x - nextX) / pushDist;
          const nz = (_tmpVec.z - nextZ) / pushDist;
          hitWallThisFrame = true;
          hitNx = nx;
          hitNz = nz;
          const headOn = -(sinY * nx + cosY * nz);
          if (headOn > 0.55) {
            wallHits++;
            speed = -speed * 0.25;
            lateralVel = 0;
            break;
          }
          // Slide cleanly along glancing walls without tunneling on remaining substeps
          const subDot = subDx * nx + subDz * nz;
          if (subDot < 0) {
            subDx -= subDot * nx;
            subDz -= subDot * nz;
          }
          if (!hitDampedThisFrame && pushDist > 0.04) {
            hitDampedThisFrame = true;
            wallHits++;
            speed *= 0.84;
            lateralVel *= 0.4;
          }
        }
      }

      if (hitWallThisFrame && Math.abs(prevSpeed) > 10) {
        for (let s = 0; s < 5; s++) {
          emitSpark(
            carPos.x - hitNx * 1.1,
            carPos.y + 0.55,
            carPos.z - hitNz * 1.1,
            hitNx * (4 + s * 1.4) + (Math.sin(t * 37 + s) * 2.5),
            2.5 + s * 0.8,
            hitNz * (4 + s * 1.4) + (Math.cos(t * 29 + s) * 2.5),
            carYaw
          );
        }
      }
    } else {
      // Keep grounded while stationary
      carPos.y = sampleGround(carPos.x, carPos.z);
    }

    // Track top speed
    const kmh = Math.abs(speed) * 3.6;
    if (kmh > topSpeedKmh) topSpeedKmh = kmh;

    // Terrain & road slope alignment (4-point ground sample around car wheelbase)
    const fy = sampleGround(carPos.x + sinY * 1.45, carPos.z + cosY * 1.45);
    const ry = sampleGround(carPos.x - sinY * 1.35, carPos.z - cosY * 1.35);
    const ly = sampleGround(carPos.x + cosY * 0.9, carPos.z - sinY * 0.9);
    const rgy = sampleGround(carPos.x - cosY * 0.9, carPos.z + sinY * 0.9);
    const targetSlopePitch = clamp(-Math.atan2(fy - ry, 2.8), -0.42, 0.42);
    const targetSlopeRoll = clamp(Math.atan2(ly - rgy, 1.8), -0.34, 0.34);
    slopePitch = lerp(slopePitch, targetSlopePitch, clamp(dt * 9.0, 0, 1));
    slopeRoll = lerp(slopeRoll, targetSlopeRoll, clamp(dt * 9.0, 0, 1));

    // Suspension squat / brake dive / cornering roll
    const longAccel = (speed - prevSpeed) / dt;
    const targetBodyPitch = clamp(-longAccel * 0.0014, -0.042, 0.048);
    const targetBodyRoll = clamp(steerAngle * clamp(speed / 28, -1, 1) * 0.14 + driftSlip * 0.12, -0.075, 0.075);
    bodyPitch = lerp(bodyPitch, targetBodyPitch, clamp(dt * 10.0, 0, 1));
    bodyRoll = lerp(bodyRoll, targetBodyRoll, clamp(dt * 10.0, 0, 1));

    // Spin all 4 wheels around local X (+Z forward -> +X spin) and steer front wheels around local Y
    const dSpinF = (speed * dt) / WHEEL_RADIUS_F;
    const dSpinR = (speed * dt) / WHEEL_RADIUS_R;
    wheelSpin = wrapAngle(wheelSpin + dSpinF);
    if (wheels.FL) { wheels.FL.rotation.y = steerAngle; wheels.FL.rotation.x += dSpinF; }
    if (wheels.FR) { wheels.FR.rotation.y = steerAngle; wheels.FR.rotation.x += dSpinF; }
    if (wheels.RL) { wheels.RL.rotation.x += dSpinR; }
    if (wheels.RR) { wheels.RR.rotation.x += dSpinR; }

    syncCarTransform();

    // Emit drift tire smoke & sparks from rear tyres
    if (driving && (isDrifting || (Math.abs(steerInput) > 0.5 && speed > 28 && rainWet > 0.25))) {
      smokeEmitAcc += dt * (isDrifting ? 38 : 16);
      while (smokeEmitAcc >= 1) {
        smokeEmitAcc -= 1;
        for (const side of [-0.86, 0.86]) {
          const wx = carPos.x - sinY * 1.28 + cosY * side;
          const wz = carPos.z - cosY * 1.28 - sinY * side;
          emitSmoke(
            wx, carPos.y + 0.16, wz,
            -moveVx * 0.12 + (Math.sin(t * 23 + side * 7) * 0.8),
            0.75 + Math.abs(Math.sin(t * 17)) * 0.55,
            -moveVz * 0.12 + (Math.cos(t * 19 + side * 5) * 0.8),
            isDrifting ? 0.92 : 0.6
          );
          if (isDrifting && Math.abs(speed) > 15 && Math.sin(t * 61 + side * 13) > 0.15) {
            emitSpark(
              wx, carPos.y + 0.12, wz,
              -sinY * (speed * 0.35 + 4) + cosY * side * 2.2,
              1.6 + Math.abs(Math.cos(t * 41)) * 1.8,
              -cosY * (speed * 0.35 + 4) - sinY * side * 2.2,
              carYaw
            );
          }
        }
      }
    }
    updateParticles(dt);

    // Working Night Headlights & Crimson Brake Bar
    const lightsOn = nightK > 0.25;
    nightLightsGroup.visible = lightsOn;
    if (lightsOn) {
      const nInt = clamp((nightK - 0.25) / 0.45, 0.25, 1.0);
      beamMat.opacity = 0.08 + nInt * 0.11;
      poolMat.opacity = 0.12 + nInt * 0.18;
    }
    if (headlightMat && headlightMat.emissive) {
      const hEm = lightsOn ? (1.1 + nightK * 1.35) : (driving ? 0.45 : 0.22);
      headlightMat.emissive.setRGB(0.68 * hEm, 0.86 * hEm, 1.0 * hEm);
    }

    const brakeGlow = braking ? 1.0 : (lightsOn ? 0.48 : (driving ? 0.24 : 0.12));
    brakeBarMat.opacity = clamp(0.14 + brakeGlow * 0.78, 0.1, 0.96);
    if (taillightMat && taillightMat.emissive) {
      const tEm = braking ? 2.4 : (lightsOn ? 1.15 : 0.55);
      taillightMat.emissive.setRGB(0.95 * tEm, 0.07 * tEm, 0.06 * tEm);
    }

    // Twin Exhaust Cyan-Blue Nitro Flame Cones
    nitroFlamesGroup.visible = nitroActive;
    if (nitroActive) {
      const flicker = 0.84 + 0.32 * Math.abs(Math.sin(t * 58));
      const stretch = 0.88 + clamp(speed / MAX_SPEED_NITRO, 0, 1) * 0.58;
      for (let i = 0; i < flameCones.length; i++) {
        flameCones[i].scale.set(0.9 + 0.14 * Math.sin(t * 73 + i), 0.9 + 0.14 * Math.cos(t * 67 + i), flicker * stretch);
      }
    }

    // Sync Gear, RPM, Engine Synth & HUD
    const gr = computeGearAndRpm(speed, driving, nitroActive);
    currentGear = gr.gear;
    currentRpm = gr.rpm;
    if (driving) {
      engineAudio.update(currentRpm, throttle, nitroActive, isDrifting);
      hud.update(kmh, currentGear, currentRpm * 100, nitro, nitroActive, isDrifting);

      // Keep playerPos locked to car cockpit for streaming/audio/minimap/racing
      if (playerPos && typeof playerPos.set === 'function') {
        playerPos.set(carPos.x, carPos.y + 0.45, carPos.z);
      }

      // Dynamic Chase Camera & +9° Nitro FOV Surge
      if (camera && CAM) {
        if (!camFovCaptured && typeof camera.fov === 'number' && Number.isFinite(camera.fov)) {
          baseCamFov = camera.fov;
          camFovCaptured = true;
        }
        const speedFrac = clamp(Math.abs(speed) / MAX_SPEED_NORMAL, 0, 1.3);
        const targetFov = baseCamFov + (nitroActive ? 9.0 : 0) + speedFrac * 2.8;
        if (typeof camera.fov === 'number') {
          camera.fov = lerp(camera.fov, targetFov, clamp(dt * 6.5, 0, 1));
          if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
        }

        // Smooth auto-follow yaw behind rear wing (respecting user freeYaw orbit)
        const followYaw = wrapAngle(carYaw + Math.PI);
        if (typeof CAM.yaw === 'number') {
          CAM.yaw = lerpAngle(CAM.yaw, followYaw, clamp(dt * (speed > 3 ? 5.2 : 2.6), 0, 1));
        }
        if (typeof CAM.freeYaw === 'number' && Math.abs(speed) > 6) {
          CAM.freeYaw = lerp(CAM.freeYaw, 0, clamp(dt * 1.4, 0, 1));
        }
        const totalYaw = (safeNum(CAM.yaw, followYaw)) + safeNum(CAM.freeYaw, 0);
        const camDist = 6.2 + speedFrac * 1.25 + (nitroActive ? 0.85 : 0);
        const camH = 2.25 + clamp(safeNum(CAM.pitch, 0.14), -0.1, 0.7) * 2.4;

        const eyeX = carPos.x + Math.sin(totalYaw) * camDist;
        const eyeZ = carPos.z + Math.cos(totalYaw) * camDist;
        const eyeGround = sampleGround(eyeX, eyeZ);
        const eyeY = Math.max(carPos.y + camH, eyeGround + 0.85);

        camera.position.lerp(_tmpVec.set(eyeX, eyeY, eyeZ), clamp(dt * 9.5, 0, 1));
        const lookX = carPos.x + sinY * (3.2 + speedFrac * 2.4);
        const lookY = carPos.y + 1.05;
        const lookZ = carPos.z + cosY * (3.2 + speedFrac * 2.4);
        if (CAM.look && typeof CAM.look.lerp === 'function') {
          CAM.look.lerp(_probe.set(lookX, lookY, lookZ), clamp(dt * 12.0, 0, 1));
          camera.lookAt(CAM.look);
        } else if (typeof camera.lookAt === 'function') {
          camera.lookAt(lookX, lookY, lookZ);
        }
      }
    } else if (camera && camFovCaptured && typeof camera.fov === 'number' && Math.abs(camera.fov - baseCamFov) > 0.05) {
      camera.fov = lerp(camera.fov, baseCamFov, clamp(dt * 6.0, 0, 1));
      if (typeof camera.updateProjectionMatrix === 'function') camera.updateProjectionMatrix();
    }
  }

  /* ---- Persistence & Inspection ---- */

  function snapshot() {
    return {
      x: Math.round(carPos.x * 100) / 100,
      y: Math.round(carPos.y * 100) / 100,
      z: Math.round(carPos.z * 100) / 100,
      yaw: Math.round(carYaw * 1000) / 1000,
      nitro: Math.round(nitro * 10) / 10,
      totalDistance: Math.round(totalDistance),
      topSpeedKmh: Math.round(topSpeedKmh * 10) / 10,
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') return false;
    const x = safeNum(data.x, DEFAULT_PARK_X);
    const z = safeNum(data.z, DEFAULT_PARK_Z);
    const y = sampleGround(x, z);
    if (y > WATER_Y + 0.25 && !isSpotIndoor(x, y, z) && Math.hypot(x, z) <= MAX_WORLD_R) {
      carPos.set(x, y, z);
    } else {
      carPos.set(DEFAULT_PARK_X, sampleGround(DEFAULT_PARK_X, DEFAULT_PARK_Z), DEFAULT_PARK_Z);
    }
    carYaw = wrapAngle(safeNum(data.yaw, DEFAULT_PARK_YAW));
    nitro = clamp(safeNum(data.nitro, nitro), 0, 100);
    if (typeof data.totalDistance === 'number' && Number.isFinite(data.totalDistance)) {
      totalDistance = Math.max(0, data.totalDistance);
    }
    if (typeof data.topSpeedKmh === 'number' && Number.isFinite(data.topSpeedKmh)) {
      topSpeedKmh = Math.max(0, data.topSpeedKmh);
    }
    speed = 0;
    lateralVel = 0;
    driftSlip = 0;
    syncCarTransform();
    return true;
  }

  function getStats() {
    return {
      driving,
      glbLoaded,
      speedKmh: Math.round(Math.abs(speed) * 3.6 * 10) / 10,
      gear: currentGear,
      rpm: Math.round(currentRpm * 100) / 100,
      nitro: Math.round(nitro * 10) / 10,
      nitroActive,
      drifting: isDrifting,
      headlightsOn: nightLightsGroup.visible,
      braking,
      pos: { x: Math.round(carPos.x * 100) / 100, y: Math.round(carPos.y * 100) / 100, z: Math.round(carPos.z * 100) / 100 },
      yaw: Math.round(carYaw * 1000) / 1000,
      steerAngle: Math.round(steerAngle * 1000) / 1000,
      totalDistance: Math.round(totalDistance),
      topSpeedKmh: Math.round(topSpeedKmh * 10) / 10,
      summonCount,
      wallHits,
      waterBlocks,
      hasAll4Wheels: Boolean(wheels.FL && wheels.FR && wheels.RL && wheels.RR),
    };
  }

  function dispose() {
    disposed = true;
    if (driving) exitCar(null);
    engineAudio.dispose();
    hud.dispose();
    if (root.parent) root.parent.remove(root);
    for (let i = 0; i < disposables.length; i++) {
      try { disposables[i].dispose(); } catch (_) {}
    }
    disposables.length = 0;
  }

  return {
    root,
    ensureLoaded: ensureModelLoaded,
    isDriving,
    canEnter,
    toggleDrive,
    summonNear,
    exitCar,
    getCarPos: () => carPos.clone(),
    getSpeedKmh: () => Math.abs(speed) * 3.6,
    getNitro: () => nitro,
    update,
    snapshot,
    restore,
    getStats,
    dispose,
  };
}
