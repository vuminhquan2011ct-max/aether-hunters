/* ============================================================================
 * AETHER HUNTERS — Zero-Asset Procedural Real-Life WebAudio Soundscape
 *   - Surface-aware footsteps (grass, dirt, asphalt, stone, wood, sand, snow, water, puddle)
 *   - Smooth crossfaded biome ambiences (meadow breeze, forest wind, ocean surf,
 *     Aether urban city hum, dynamic rain + distant thunder)
 *   - Organic procedural wildlife acoustics (birdsong, night crickets, forest owl,
 *     coastal seagulls, distant village wind chime)
 *   - Automatic warm low-pass indoor muffling for outdoor rain, wind & city sound
 *   - 100% safe no-op in headless Node or before first user gesture
 * ============================================================================ */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const safeNum = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

const VALID_SURFACES = new Set([
  'grass', 'dirt', 'asphalt', 'stone', 'wood', 'sand', 'snow', 'water', 'puddle'
]);

function resolveAudioContextCtor() {
  if (typeof window !== 'undefined') {
    return window.AudioContext || window.webkitAudioContext || null;
  }
  if (typeof globalThis !== 'undefined') {
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  }
  return null;
}

/**
 * Generates a seamless looping stereo AudioBuffer for white, pink (Paul Kellet),
 * or brown noise with a short crossfade wrap at loop boundaries so looping never clicks.
 */
function buildNoiseBuffer(ctx, kind, durationSec) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.max(1024, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, len, sr);
  const fadeSamples = Math.min(2048, Math.floor(len * 0.08));

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let brown = 0;
    // Deterministic xorshift32 per channel for wide stereo decorrelation
    let seed = (kind === 'pink' ? 0x51a7b3 : kind === 'brown' ? 0x2f81d9 : 0x9e3779) ^ (ch * 0x45d9f3b);
    const nextRand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) / 4294967296) * 2 - 1;
    };

    for (let i = 0; i < len; i++) {
      const w = nextRand();
      if (kind === 'white') {
        out[i] = w * 0.72;
      } else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        const p = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
        b6 = w * 0.115926;
        out[i] = clamp(p * 0.11, -0.95, 0.95);
      } else {
        brown = (brown + 0.024 * w) / 1.024;
        out[i] = clamp(brown * 2.9, -0.95, 0.95);
      }
    }

    // Seamless circular crossfade at loop end
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = len - fadeSamples + i;
      out[tailIdx] = out[tailIdx] * (1 - t) + out[i] * t;
    }
  }
  return buf;
}

function makeLoopingSource(ctx, buffer, offset = 0) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start(0, offset % Math.max(0.1, buffer.duration));
  return src;
}

export function createWorldAudio() {
  let ctx = null;
  let graphBuilt = false;
  let disposed = false;

  // Persistent user & runtime state (updated even when headless/locked)
  let muted = false;
  let volume = 0.65;
  let lastFootstepAt = -10;
  let stepCounter = 0;
  let lastSurface = 'grass';
  let currentBiome = 0;
  let currentIndoors = false;
  let currentRain = 0;
  let currentWind = 0.22;
  let controlAcc = 0;

  // Organic one-shot acoustic event timers
  let birdTimer = 2.6;
  let cricketTimer = 1.8;
  let owlTimer = 5.5;
  let gullTimer = 3.8;
  let chimeTimer = 7.5;
  let thunderTimer = 9.0;
  let lastLightning = 0;

  // Graph nodes (allocated once in buildGraph)
  let masterGain = null;
  let footstepBus = null;
  let indoorFilter = null;
  let indoorGain = null;
  let ambientBus = null;
  let whiteBuf = null;
  let pinkBuf = null;
  let brownBuf = null;
  const loopSources = [];

  // Continuous biome bed nodes
  let meadowFilter = null, meadowGain = null;
  let forestFilter = null, forestGain = null;
  let forestHighFilter = null, forestHighGain = null;
  let oceanFilter = null, oceanGain = null;
  let cityLowFilter = null, cityLowGain = null;
  let cityAirFilter = null, cityAirGain = null;
  let rainBodyFilter = null, rainBodyGain = null;
  let rainPatterFilter = null, rainPatterGain = null;

  function applyMasterGain(immediate = false) {
    if (!ctx || !masterGain) return;
    const target = muted ? 0 : clamp(volume, 0, 1);
    const now = ctx.currentTime;
    try {
      if (immediate) {
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(target, now);
      } else {
        masterGain.gain.setTargetAtTime(target, now, 0.08);
      }
    } catch (_) {}
  }

  function buildGraph() {
    if (graphBuilt || !ctx || disposed) return;
    graphBuilt = true;

    whiteBuf = buildNoiseBuffer(ctx, 'white', 2.0);
    pinkBuf = buildNoiseBuffer(ctx, 'pink', 3.4);
    brownBuf = buildNoiseBuffer(ctx, 'brown', 3.8);

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : volume;
    masterGain.connect(ctx.destination);

    // Footsteps bypass outdoor indoor-muffler so indoor footsteps stay crisp
    footstepBus = ctx.createGain();
    footstepBus.gain.value = 0.92;
    footstepBus.connect(masterGain);

    // Outdoor ambience passes through warm low-pass indoor muffler
    indoorFilter = ctx.createBiquadFilter();
    indoorFilter.type = 'lowpass';
    indoorFilter.frequency.value = 18000;
    indoorFilter.Q.value = 0.65;

    indoorGain = ctx.createGain();
    indoorGain.gain.value = 1.0;

    ambientBus = ctx.createGain();
    ambientBus.gain.value = 0.85;
    ambientBus.connect(indoorFilter);
    indoorFilter.connect(indoorGain);
    indoorGain.connect(masterGain);

    // 1. Meadow / Village Leaf Breeze (soft pink noise bandpass)
    const sMeadow = makeLoopingSource(ctx, pinkBuf, 0.1);
    meadowFilter = ctx.createBiquadFilter();
    meadowFilter.type = 'bandpass';
    meadowFilter.frequency.value = 540;
    meadowFilter.Q.value = 0.85;
    meadowGain = ctx.createGain();
    meadowGain.gain.value = 0.0001;
    sMeadow.connect(meadowFilter);
    meadowFilter.connect(meadowGain);
    meadowGain.connect(ambientBus);
    loopSources.push(sMeadow);

    // 2. Shadow Forest Deep Woodland Wind + Canopy Whisper
    const sForestLow = makeLoopingSource(ctx, brownBuf, 0.7);
    forestFilter = ctx.createBiquadFilter();
    forestFilter.type = 'bandpass';
    forestFilter.frequency.value = 280;
    forestFilter.Q.value = 0.75;
    forestGain = ctx.createGain();
    forestGain.gain.value = 0.0001;
    sForestLow.connect(forestFilter);
    forestFilter.connect(forestGain);
    forestGain.connect(ambientBus);
    loopSources.push(sForestLow);

    const sForestHi = makeLoopingSource(ctx, pinkBuf, 1.4);
    forestHighFilter = ctx.createBiquadFilter();
    forestHighFilter.type = 'bandpass';
    forestHighFilter.frequency.value = 1350;
    forestHighFilter.Q.value = 1.2;
    forestHighGain = ctx.createGain();
    forestHighGain.gain.value = 0.0001;
    sForestHi.connect(forestHighFilter);
    forestHighFilter.connect(forestHighGain);
    forestHighGain.connect(ambientBus);
    loopSources.push(sForestHi);

    // 3. Starlight Port / Lagoon Rhythmic Ocean Surf
    const sOcean = makeLoopingSource(ctx, pinkBuf, 2.1);
    oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 460;
    oceanFilter.Q.value = 0.7;
    oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.0001;
    sOcean.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(ambientBus);
    loopSources.push(sOcean);

    // 4. Thành Phố Aether Subtle Urban Distant Traffic / City Air
    const sCityLow = makeLoopingSource(ctx, brownBuf, 1.9);
    cityLowFilter = ctx.createBiquadFilter();
    cityLowFilter.type = 'lowpass';
    cityLowFilter.frequency.value = 210;
    cityLowFilter.Q.value = 0.55;
    cityLowGain = ctx.createGain();
    cityLowGain.gain.value = 0.0001;
    sCityLow.connect(cityLowFilter);
    cityLowFilter.connect(cityLowGain);
    cityLowGain.connect(ambientBus);
    loopSources.push(sCityLow);

    const sCityAir = makeLoopingSource(ctx, pinkBuf, 0.55);
    cityAirFilter = ctx.createBiquadFilter();
    cityAirFilter.type = 'bandpass';
    cityAirFilter.frequency.value = 480;
    cityAirFilter.Q.value = 0.65;
    cityAirGain = ctx.createGain();
    cityAirGain.gain.value = 0.0001;
    sCityAir.connect(cityAirFilter);
    cityAirFilter.connect(cityAirGain);
    cityAirGain.connect(ambientBus);
    loopSources.push(sCityAir);

    // 5. Dynamic Rain Sheet + High Droplet Patter
    const sRainBody = makeLoopingSource(ctx, pinkBuf, 1.15);
    rainBodyFilter = ctx.createBiquadFilter();
    rainBodyFilter.type = 'bandpass';
    rainBodyFilter.frequency.value = 1280;
    rainBodyFilter.Q.value = 0.45;
    rainBodyGain = ctx.createGain();
    rainBodyGain.gain.value = 0.0001;
    sRainBody.connect(rainBodyFilter);
    rainBodyFilter.connect(rainBodyGain);
    rainBodyGain.connect(ambientBus);
    loopSources.push(sRainBody);

    const sRainPat = makeLoopingSource(ctx, whiteBuf, 0.35);
    rainPatterFilter = ctx.createBiquadFilter();
    rainPatterFilter.type = 'highpass';
    rainPatterFilter.frequency.value = 3400;
    rainPatterFilter.Q.value = 0.5;
    rainPatterGain = ctx.createGain();
    rainPatterGain.gain.value = 0.0001;
    sRainPat.connect(rainPatterFilter);
    rainPatterFilter.connect(rainPatterGain);
    rainPatterGain.connect(ambientBus);
    loopSources.push(sRainPat);
  }

  function isReady() {
    return !disposed && !!ctx && graphBuilt && ctx.state === 'running' && !muted && volume > 0.002;
  }

  function createPannedDest(dest, panVal) {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(panVal, -0.85, 0.85);
      p.connect(dest);
      return p;
    }
    return dest;
  }

  function triggerNoiseBurst(dest, buf, now, opts) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const offset = Math.random() * Math.max(0.1, buf.duration - opts.dur - 0.05);

    const flt = ctx.createBiquadFilter();
    flt.type = opts.type || 'bandpass';
    flt.frequency.setValueAtTime(opts.freq, now);
    if (opts.freqEnd && opts.freqEnd !== opts.freq) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), now + opts.dur);
    }
    flt.Q.value = opts.q || 1.0;

    const g = ctx.createGain();
    const atk = Math.min(opts.atk || 0.008, opts.dur * 0.4);
    const pk = Math.max(0.0002, opts.gain);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(pk, now + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    src.start(now, offset, opts.dur + 0.02);
    src.stop(now + opts.dur + 0.03);
  }

  function triggerToneEnv(dest, now, opts) {
    const osc = ctx.createOscillator();
    osc.type = opts.wave || 'sine';
    osc.frequency.setValueAtTime(Math.max(25, opts.f0), now);
    if (opts.f1 && opts.f1 !== opts.f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, opts.f1), now + opts.dur);
    }

    const g = ctx.createGain();
    const atk = Math.min(opts.atk || 0.006, opts.dur * 0.35);
    const pk = Math.max(0.0002, opts.gain);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(pk, now + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, now + opts.dur);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + opts.dur + 0.02);
  }

  /* ===== SURFACE-AWARE PROCEDURAL FOOTSTEPS ===== */
  function playFootstep(surface = 'grass', speed = 0.65, wetness = 0) {
    const surf = VALID_SURFACES.has(surface) ? surface : 'dirt';
    lastSurface = surf;
    if (!isReady()) return;

    const now = ctx.currentTime;
    if (now - lastFootstepAt < 0.12) return;
    lastFootstepAt = now;
    stepCounter++;

    const spd = clamp(safeNum(speed, 0.65), 0.22, 1.35);
    const wet = clamp(safeNum(wetness, 0), 0, 1);
    const jitter = 0.90 + Math.random() * 0.22;
    const altPan = (stepCounter & 1 ? 1 : -1) * 0.10;
    const out = createPannedDest(footstepBus, altPan);
    const lv = 0.18 * (0.55 + spd * 0.65);

    if (surf === 'grass') {
      // Soft meadow leaf rustle + muffled soil thud
      triggerNoiseBurst(out, pinkBuf, now, {
        type: 'bandpass', freq: 1650 * jitter, freqEnd: 920 * jitter, q: 1.05,
        gain: lv * 0.68, atk: 0.012, dur: 0.085
      });
      triggerNoiseBurst(out, whiteBuf, now + 0.006, {
        type: 'highpass', freq: 3100 * jitter, q: 0.7,
        gain: lv * 0.22, atk: 0.01, dur: 0.06
      });
      triggerToneEnv(out, now, {
        wave: 'sine', f0: 96 * jitter, f1: 48, gain: lv * 0.42, atk: 0.005, dur: 0.055
      });
    } else if (surf === 'dirt') {
      // Packed earth grit + warm low step + subtle pebble tap
      triggerNoiseBurst(out, pinkBuf, now, {
        type: 'bandpass', freq: 880 * jitter, freqEnd: 520, q: 1.35,
        gain: lv * 0.72, atk: 0.006, dur: 0.068
      });
      triggerNoiseBurst(out, whiteBuf, now + 0.004, {
        type: 'bandpass', freq: 2700 * jitter, q: 2.0,
        gain: lv * 0.26, atk: 0.003, dur: 0.032
      });
      triggerToneEnv(out, now, {
        wave: 'sine', f0: 112 * jitter, f1: 54, gain: lv * 0.56, atk: 0.004, dur: 0.052
      });
    } else if (surf === 'asphalt') {
      // Crisp urban sneaker heel tap + sole scuff
      triggerNoiseBurst(out, whiteBuf, now, {
        type: 'bandpass', freq: 1950 * jitter, freqEnd: 1100, q: 2.5,
        gain: lv * 0.64, atk: 0.002, dur: 0.032
      });
      triggerToneEnv(out, now, {
        wave: 'triangle', f0: 172 * jitter, f1: 74, gain: lv * 0.68, atk: 0.002, dur: 0.038
      });
      triggerNoiseBurst(out, pinkBuf, now + 0.014, {
        type: 'highpass', freq: 2800 * jitter, q: 0.8,
        gain: lv * 0.18, atk: 0.006, dur: 0.036
      });
    } else if (surf === 'stone') {
      // Crisp mineral clack on shrine stepping stones / marble lobby / cobble
      triggerNoiseBurst(out, whiteBuf, now, {
        type: 'bandpass', freq: 2450 * jitter, freqEnd: 1450, q: 3.2,
        gain: lv * 0.62, atk: 0.002, dur: 0.028
      });
      triggerToneEnv(out, now, {
        wave: 'triangle', f0: 215 * jitter, f1: 92, gain: lv * 0.62, atk: 0.002, dur: 0.034
      });
    } else if (surf === 'wood') {
      // Hollow resonant plank thud (village house / harbor pier / bridge)
      triggerToneEnv(out, now, {
        wave: 'triangle', f0: 148 * jitter, f1: 78, gain: lv * 0.85, atk: 0.003, dur: 0.072
      });
      triggerNoiseBurst(out, pinkBuf, now, {
        type: 'bandpass', freq: 320 * jitter, q: 3.8,
        gain: lv * 0.74, atk: 0.004, dur: 0.068
      });
      triggerToneEnv(out, now + 0.008, {
        wave: 'sine', f0: 490 * jitter, f1: 420, gain: lv * 0.14, atk: 0.006, dur: 0.045
      });
    } else if (surf === 'sand') {
      // Soft granular beach sand slide + muted thump
      triggerNoiseBurst(out, whiteBuf, now, {
        type: 'bandpass', freq: 1850 * jitter, freqEnd: 1150, q: 0.65,
        gain: lv * 0.56, atk: 0.018, dur: 0.105
      });
      triggerToneEnv(out, now, {
        wave: 'sine', f0: 82 * jitter, f1: 44, gain: lv * 0.34, atk: 0.008, dur: 0.062
      });
    } else if (surf === 'snow') {
      // Crisp powdery double-crunch in highland snow
      triggerNoiseBurst(out, whiteBuf, now, {
        type: 'bandpass', freq: 2850 * jitter, freqEnd: 1850, q: 1.5,
        gain: lv * 0.58, atk: 0.008, dur: 0.075
      });
      triggerNoiseBurst(out, whiteBuf, now + 0.026, {
        type: 'highpass', freq: 3900 * jitter, q: 1.2,
        gain: lv * 0.36, atk: 0.008, dur: 0.058
      });
      triggerToneEnv(out, now, {
        wave: 'sine', f0: 94 * jitter, f1: 52, gain: lv * 0.35, atk: 0.006, dur: 0.055
      });
    } else if (surf === 'water') {
      // Full liquid wade splash + sparkling droplet blips
      triggerNoiseBurst(out, pinkBuf, now, {
        type: 'bandpass', freq: 720 * jitter, freqEnd: 2300 * jitter, q: 1.15,
        gain: lv * 0.88, atk: 0.014, dur: 0.175
      });
      triggerNoiseBurst(out, whiteBuf, now + 0.02, {
        type: 'bandpass', freq: 3200 * jitter, freqEnd: 1500, q: 1.4,
        gain: lv * 0.44, atk: 0.012, dur: 0.14
      });
      triggerToneEnv(out, now + 0.018, {
        wave: 'sine', f0: 460 * jitter, f1: 980 * jitter, gain: lv * 0.22, atk: 0.004, dur: 0.042
      });
      triggerToneEnv(out, now + 0.052, {
        wave: 'sine', f0: 680 * jitter, f1: 1320 * jitter, gain: lv * 0.16, atk: 0.004, dur: 0.036
      });
    } else if (surf === 'puddle') {
      // Crisp shallow splash + tap underneath
      triggerToneEnv(out, now, {
        wave: 'triangle', f0: 165 * jitter, f1: 78, gain: lv * 0.48, atk: 0.002, dur: 0.034
      });
      triggerNoiseBurst(out, whiteBuf, now + 0.004, {
        type: 'bandpass', freq: 2600 * jitter, freqEnd: 1350, q: 1.25,
        gain: lv * 0.66, atk: 0.008, dur: 0.115
      });
      triggerToneEnv(out, now + 0.015, {
        wave: 'sine', f0: 620 * jitter, f1: 1180 * jitter, gain: lv * 0.18, atk: 0.004, dur: 0.036
      });
    }

    // Subtle rain-wet splash sheen on solid outdoor surfaces
    if (wet > 0.25 && surf !== 'water' && surf !== 'puddle' && surf !== 'snow') {
      const wAmt = (wet - 0.25) / 0.75;
      triggerNoiseBurst(out, whiteBuf, now + 0.006, {
        type: 'bandpass', freq: 2950 * jitter, freqEnd: 1600, q: 1.4,
        gain: lv * 0.34 * wAmt, atk: 0.006, dur: 0.075
      });
    }
  }

  /* ===== ORGANIC PROCEDURAL ONE-SHOT AMBIENT CALLS ===== */
  function playBirdsong() {
    if (!isReady()) return;
    const now = ctx.currentTime;
    const out = createPannedDest(ambientBus, (Math.random() - 0.5) * 1.35);
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = 2450 + Math.random() * 1150;
    let cursor = now;
    for (let i = 0; i < notes; i++) {
      const dur = 0.065 + Math.random() * 0.065;
      const up = Math.random() > 0.42;
      const f0 = base * (0.9 + Math.random() * 0.22);
      const f1 = f0 * (up ? (1.14 + Math.random() * 0.18) : (0.82 - Math.random() * 0.10));
      triggerToneEnv(out, cursor, {
        wave: 'sine', f0, f1, gain: 0.022 + Math.random() * 0.014, atk: 0.014, dur
      });
      cursor += dur + 0.045 + Math.random() * 0.07;
    }
  }

  function playCricketChirp() {
    if (!isReady()) return;
    const now = ctx.currentTime;
    const out = createPannedDest(ambientBus, (Math.random() - 0.5) * 1.4);
    const pulses = 3 + Math.floor(Math.random() * 2);
    const freq = 4150 + Math.random() * 480;
    for (let i = 0; i < pulses; i++) {
      const start = now + i * 0.056;
      triggerToneEnv(out, start, {
        wave: 'sine', f0: freq, f1: freq * 0.99, gain: 0.014, atk: 0.005, dur: 0.036
      });
    }
  }

  function playForestCall(night) {
    if (!isReady()) return;
    const now = ctx.currentTime;
    const out = createPannedDest(ambientBus, (Math.random() - 0.5) * 1.3);
    if (night > 0.35) {
      // Soft distant woodland owl hoot (hoo - hoooo)
      const f = 365 + Math.random() * 45;
      triggerToneEnv(out, now, { wave: 'sine', f0: f, f1: f * 0.94, gain: 0.026, atk: 0.04, dur: 0.22 });
      triggerToneEnv(out, now + 0.32, { wave: 'sine', f0: f * 0.96, f1: f * 0.85, gain: 0.028, atk: 0.06, dur: 0.48 });
    } else {
      // Distant forest flute-like cuckoo call
      const f = 780 + Math.random() * 90;
      triggerToneEnv(out, now, { wave: 'sine', f0: f, f1: f * 0.98, gain: 0.020, atk: 0.02, dur: 0.14 });
      triggerToneEnv(out, now + 0.24, { wave: 'sine', f0: f * 0.79, f1: f * 0.77, gain: 0.018, atk: 0.02, dur: 0.19 });
    }
  }

  function playSeagullCry() {
    if (!isReady()) return;
    const now = ctx.currentTime;
    const out = createPannedDest(ambientBus, (Math.random() - 0.5) * 1.4);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const fStart = 1850 + Math.random() * 320;
    osc.frequency.setValueAtTime(fStart * 0.88, now);
    osc.frequency.exponentialRampToValueAtTime(fStart * 1.12, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(fStart * 0.68, now + 0.44);

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = fStart * 0.92;
    flt.Q.value = 2.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.024, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    osc.connect(flt);
    flt.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  // Short glassy response to a touch. Pitch follows the height of the star.
  function playStar(y, complete) {
    if (!isReady()) return;
    const now = ctx.currentTime, f = 1180 - 1.5 * y;
    triggerToneEnv(masterGain, now, { f0:f, f1:f*.997, gain:.052, dur:complete ? 1.1 : .42 });
    triggerToneEnv(masterGain, now, { f0:f*2.75, gain:.012, dur:.19 });
    if (complete) triggerToneEnv(masterGain, now, {f0:f*1.502, gain:.032, dur:1.25});
  }

  function playVillageChime() {
    if (!isReady()) return;
    const now = ctx.currentTime;
    const out = createPannedDest(ambientBus, (Math.random() - 0.5) * 0.9);
    const pentatonic = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0];
    const f = pentatonic[Math.floor(Math.random() * pentatonic.length)];
    triggerToneEnv(out, now, { wave: 'sine', f0: f, f1: f * 0.998, gain: 0.014, atk: 0.006, dur: 0.75 });
    triggerToneEnv(out, now + 0.14, { wave: 'sine', f0: f * 1.5, f1: f * 1.498, gain: 0.007, atk: 0.006, dur: 0.52 });
  }

  function playDistantThunder(strength = 0.65) {
    if (!isReady()) return;
    const now = ctx.currentTime;
    const s = clamp(safeNum(strength, 0.65), 0.25, 1.0);
    const out = createPannedDest(ambientBus, (Math.random() - 0.5) * 0.8);
    const dur = 2.4 + Math.random() * 1.8;

    const src = ctx.createBufferSource();
    src.buffer = brownBuf;
    src.loop = true;

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(165 * (0.85 + s * 0.3), now);
    flt.frequency.exponentialRampToValueAtTime(52, now + dur);
    flt.Q.value = 0.85;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14 * s, now + 0.18);
    g.gain.linearRampToValueAtTime(0.075 * s, now + 0.75);
    g.gain.linearRampToValueAtTime(0.105 * s, now + 1.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(flt);
    flt.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 2.0, dur + 0.05);
    src.stop(now + dur + 0.08);
  }

  /* ===== CONTINUOUS AMBIENCE CROSSFADE UPDATE ===== */
  function update(dt, t, c) {
    const safeDt = clamp(safeNum(dt, 0), 0, 0.12);
    const safeT = safeNum(t, 0);
    const info = c || {};

    const biome = (info.biome | 0);
    const inMetro = !!info.inMetro;
    const inPort = !!info.inPort;
    const inVillage = !!info.inVillage;
    const nearWater = !!info.nearWater;
    const night = clamp(safeNum(info.night, 0), 0, 1);
    const indoors = !!info.indoors;
    const rain = clamp(safeNum(info.rain, 0), 0, 1);
    const wind = clamp(safeNum(info.wind, 0.22), 0, 1.5);
    const lightning = clamp(safeNum(info.lightning, 0), 0, 1);
    const flying = !!info.flying;
    const altitude = Math.max(0, safeNum(info.altitude, 0));
    const paused = !!info.paused;

    currentBiome = biome;
    currentIndoors = indoors;
    currentRain = rain;
    currentWind = wind;

    if (!ctx || !graphBuilt || disposed) return;

    // Smoothly mute while paused without tearing down graph
    const now = ctx.currentTime;
    if (paused) {
      masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      return;
    }
    applyMasterGain(false);

    if (ctx.state !== 'running' || muted || volume <= 0.002) return;

    // Throttle WebAudio parameter automation to ~12 Hz to stay whisper-light on CPU
    controlAcc += safeDt;
    if (controlAcc >= 0.08) {
      controlAcc = 0;

      // Warm indoor low-pass muffler (dramatically cozy rain & muffled city hum indoors!)
      const targetCutoff = indoors ? 520 : 18000;
      const targetOutGain = indoors ? 0.36 : 1.0;
      indoorFilter.frequency.setTargetAtTime(targetCutoff, now, 0.22);
      indoorGain.gain.setTargetAtTime(targetOutGain, now, 0.22);

      // Wind gust envelope
      const gust = 0.78 + 0.22 * Math.sin(safeT * 0.43) * Math.cos(safeT * 0.19);
      const windLevel = clamp((0.28 + wind * 0.72) * gust, 0.15, 1.4);
      const flightRush = flying ? clamp(altitude * 0.015, 0.12, 0.55) : 0;

      // Biome weights (mutually balanced, zero harsh drone)
      const wCity = inMetro ? 1.0 : 0.0;
      const wOcean = !inMetro && (inPort || biome === 2 || nearWater)
        ? (inPort || biome === 2 ? 1.0 : 0.58)
        : 0.0;
      const wForest = !inMetro && biome === 1 ? 1.0 : 0.0;
      const wMeadow = !inMetro ? clamp(1.0 - wForest * 0.65 - wOcean * 0.45 + flightRush, 0.25, 1.25) : 0.12;

      // 1. Meadow/Village breeze (+ flight air rush)
      meadowFilter.frequency.setTargetAtTime(420 + windLevel * 280 + flightRush * 420, now, 0.35);
      meadowGain.gain.setTargetAtTime(wMeadow * (0.030 + windLevel * 0.032 + flightRush * 0.055), now, 0.35);

      // 2. Forest deep woodland wind + canopy rustle
      forestFilter.frequency.setTargetAtTime(220 + windLevel * 130, now, 0.40);
      forestGain.gain.setTargetAtTime(wForest * (0.048 + windLevel * 0.038), now, 0.40);
      forestHighGain.gain.setTargetAtTime(wForest * (0.012 + windLevel * 0.016), now, 0.40);

      // 3. Rhythmic ocean surf waves
      const surfCycle = 0.5 + 0.5 * Math.sin(safeT * 0.52) * (0.72 + 0.28 * Math.sin(safeT * 0.19 + 1.1));
      oceanFilter.frequency.setTargetAtTime(260 + surfCycle * 520 + windLevel * 120, now, 0.30);
      oceanGain.gain.setTargetAtTime(wOcean * (0.042 + surfCycle * 0.058), now, 0.30);

      // 4. Subtle Aether City urban hum (quieter at late night, warmly muffled indoors)
      const nightCityScale = 1.0 - night * 0.32;
      cityLowFilter.frequency.setTargetAtTime(175 + nightCityScale * 55, now, 0.45);
      cityLowGain.gain.setTargetAtTime(wCity * 0.044 * nightCityScale, now, 0.45);
      cityAirGain.gain.setTargetAtTime(wCity * 0.018 * nightCityScale, now, 0.45);

      // 5. Dynamic rain hiss (smooth pink rain sheet + crisp white droplet patter)
      const rainCurve = rain > 0.01 ? (rain * (0.55 + 0.45 * rain)) : 0;
      rainBodyFilter.frequency.setTargetAtTime(1050 + rain * 650, now, 0.28);
      rainBodyGain.gain.setTargetAtTime(rainCurve * 0.145, now, 0.28);
      rainPatterGain.gain.setTargetAtTime(rainCurve * 0.042, now, 0.28);
    }

    // Trigger distant thunder on lightning peak or heavy rain shower timer
    if (lightning > 0.38 && lastLightning <= 0.38) {
      playDistantThunder(0.55 + lightning * 0.45);
      thunderTimer = 8.0 + Math.random() * 9.0;
    }
    lastLightning = lightning;

    if (rain > 0.55) {
      thunderTimer -= safeDt;
      if (thunderTimer <= 0) {
        playDistantThunder(0.42 + rain * 0.45);
        thunderTimer = 11.0 + Math.random() * 14.0;
      }
    }

    // Wildlife one-shots stay silent in heavy rain or deep indoors
    if (indoors || rain > 0.48) return;

    if (!inMetro && !inPort && biome !== 4 && biome !== 5) {
      if (night < 0.38 && rain < 0.32) {
        birdTimer -= safeDt;
        if (birdTimer <= 0) {
          playBirdsong();
          birdTimer = 4.2 + Math.random() * 6.8;
        }
      }
      if (night > 0.36 && rain < 0.28) {
        cricketTimer -= safeDt;
        if (cricketTimer <= 0) {
          playCricketChirp();
          cricketTimer = 2.6 + Math.random() * 4.5;
        }
      }
    }

    if (!inMetro && biome === 1) {
      owlTimer -= safeDt;
      if (owlTimer <= 0) {
        playForestCall(night);
        owlTimer = 7.5 + Math.random() * 9.5;
      }
    }

    if (!inMetro && (inPort || biome === 2) && night < 0.65) {
      gullTimer -= safeDt;
      if (gullTimer <= 0) {
        playSeagullCry();
        gullTimer = 6.0 + Math.random() * 8.5;
      }
    }

    if (inVillage && !inMetro && rain < 0.25) {
      chimeTimer -= safeDt;
      if (chimeTimer <= 0) {
        playVillageChime();
        chimeTimer = 12.0 + Math.random() * 14.0;
      }
    }
  }

  function unlock() {
    if (disposed) return false;
    const AC = resolveAudioContextCtor();
    if (!AC) return false;
    try {
      if (!ctx) {
        ctx = new AC();
      }
      if (!graphBuilt) {
        buildGraph();
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      applyMasterGain(true);
      return true;
    } catch (_) {
      return false;
    }
  }

  function setMuted(m) {
    muted = !!m;
    applyMasterGain(false);
  }

  function setVolume(v) {
    volume = clamp(safeNum(v, 0.65), 0, 1);
    applyMasterGain(false);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < loopSources.length; i++) {
      try { loopSources[i].stop(); } catch (_) {}
      try { loopSources[i].disconnect(); } catch (_) {}
    }
    loopSources.length = 0;
    const nodes = [
      meadowFilter, meadowGain, forestFilter, forestGain, forestHighFilter, forestHighGain,
      oceanFilter, oceanGain, cityLowFilter, cityLowGain, cityAirFilter, cityAirGain,
      rainBodyFilter, rainBodyGain, rainPatterFilter, rainPatterGain,
      ambientBus, indoorFilter, indoorGain, footstepBus, masterGain
    ];
    for (let i = 0; i < nodes.length; i++) {
      try { nodes[i]?.disconnect?.(); } catch (_) {}
    }
    if (ctx && typeof ctx.close === 'function') {
      try { ctx.close().catch(() => {}); } catch (_) {}
    }
    ctx = null;
    graphBuilt = false;
  }

  function getStats() {
    return {
      supported: !!resolveAudioContextCtor(),
      unlocked: !!ctx && graphBuilt,
      state: ctx ? ctx.state : 'headless',
      muted,
      volume,
      lastSurface,
      biome: currentBiome,
      indoors: currentIndoors,
      rain: currentRain,
      wind: currentWind,
      disposed
    };
  }

  return {
    unlock,
    setMuted,
    setVolume,
    playFootstep,
    playStar,
    update,
    dispose,
    getStats
  };
}
