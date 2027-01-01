// Neon Street Racing — 3 Replayable Checkpoint Time-Trial Circuits
// Playable in the Mercedes-AMG GT3 Supercar, on foot, or flying!
// Pure algebraic math (zero exponent-builtin calls); 0 active race DC when idle (subtle Hero Plaza start pylon only).

const GATE_TRIGGER_RADIUS = 11.0;
const GATE_VERTICAL_TOL = 32.0; // Generous vertical clearance so flying heroes can also race
const HERO_PLAZA_BEACON = { x: -1098, z: 355 };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const safeNum = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

function formatRaceTime(sec) {
  const s = Math.max(0, safeNum(sec, 0));
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const whole = Math.floor(rem);
  const cs = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function distSqPointToSeg2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 1e-6 ? clamp((wx * vx + wz * vz) / len2, 0, 1) : 0;
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

/* ============================================================================
 * 1. CIRCUIT DEFINITIONS (verified clear of all walls, doors, arenas & water)
 * ============================================================================ */

function buildCircuitDefs(METROPOLIS, PORT_CITY) {
  const mx = safeNum(METROPOLIS?.x, -1098);
  const mz = safeNum(METROPOLIS?.z, 290);
  const px = safeNum(PORT_CITY?.x, 52);
  const pz = safeNum(PORT_CITY?.z, 290);

  return [
    {
      id: 'metro_gp',
      name: 'Aether Metropolis Grand Prix',
      shortName: 'Metropolis GP',
      desc: '12 high-speed neon gates looping around the 6-lane boulevards of Aether Metropolis.',
      colorHex: 0x3cf0ff,
      accentHex: 0xffd54f,
      cssColor: '#48f0ff',
      startBeacon: { x: mx, z: mz + 65 }, // (-1098, 355) Hero Plaza South
      medals: {
        S: { maxTime: 58, coins: 800, xp: 450 },
        A: { maxTime: 82, coins: 500, xp: 300 },
        B: { maxTime: Infinity, coins: 280, xp: 180 },
      },
      // 12 gates along the 44m Main Boulevards & 14m Avenues (PITCH = 64m grid)
      gates: [
        { x: mx,       z: mz + 65 },  // 1. Hero Plaza South Beacon (-1098, 355)
        { x: mx,       z: mz + 230 }, // 2. South Grand Blvd Mid (-1098, 520)
        { x: mx,       z: mz + 384 }, // 3. South Apex Corner (-1098, 674)
        { x: mx + 192, z: mz + 384 }, // 4. Southeast Avenue (-906, 674)
        { x: mx + 384, z: mz + 384 }, // 5. Southeast Hairpin (-714, 674)
        { x: mx + 384, z: mz + 192 }, // 6. East Avenue South (-714, 482)
        { x: mx + 384, z: mz },       // 7. East Grand Blvd Crossing (-714, 290)
        { x: mx + 384, z: mz - 192 }, // 8. Northeast Avenue (-714, 98)
        { x: mx + 384, z: mz - 384 }, // 9. Northeast Corner (-714, -94)
        { x: mx + 192, z: mz - 384 }, // 10. North Avenue (-906, -94)
        { x: mx,       z: mz - 384 }, // 11. North Grand Blvd Turn (-1098, -94)
        { x: mx,       z: mz - 130 }, // 12. Hero Plaza North Finish (-1098, 160)
      ],
    },
    {
      id: 'port_sprint',
      name: 'Starlight Port Bridge Sprint',
      shortName: 'Port Sprint',
      desc: '10 high-speed gates from Aether Metropolis across the causeway to Starlight Port.',
      colorHex: 0xffb84d,
      accentHex: 0x52f2ff,
      cssColor: '#ffc45e',
      startBeacon: { x: mx + 78, z: mz }, // (-1020, 290) Hero Plaza East
      medals: {
        S: { maxTime: 44, coins: 680, xp: 390 },
        A: { maxTime: 65, coins: 430, xp: 250 },
        B: { maxTime: Infinity, coins: 240, xp: 150 },
      },
      // 10 gates: Hero Plaza East -> Grand Blvd -> North Bypass around Ignis -> East Gate -> Causeway -> Starlight Port
      gates: [
        { x: mx + 78,  z: mz },       // 1. Hero Plaza East Launch (-1020, 290)
        { x: mx + 288, z: mz },       // 2. East Blvd Straight (-810, 290)
        { x: mx + 512, z: mz },       // 3. Chicane Entry (-586, 290)
        { x: mx + 512, z: mz - 192 }, // 4. North Bypass West (-586, 98)
        { x: mx + 704, z: mz - 192 }, // 5. North Bypass Straight (-394, 98)
        { x: mx + 896, z: mz - 192 }, // 6. East Ring Corner (-202, 98)
        { x: mx + 896, z: mz },       // 7. Rejoin East Blvd (-202, 290)
        { x: mx + 996, z: mz },       // 8. Aether Metropolis East Gate (-102, 290)
        { x: -48,      z: 293 },      // 9. Starlight Lagoon Causeway (-48, 293)
        { x: px - 16,  z: pz },       // 10. Starlight Port Plaza Finish (36, 290)
      ],
    },
    {
      id: 'overworld_rally',
      name: 'Sakura Meadow Grand Rally',
      shortName: 'Meadow Rally',
      desc: '12 off-road gates sweeping through Sakura Blossom Vale and Shadow Woods to Starlight Port.',
      colorHex: 0xff72b8,
      accentHex: 0x6ef7ff,
      cssColor: '#ff8cc8',
      startBeacon: { x: 24, z: 18 },
      medals: {
        S: { maxTime: 38, coins: 620, xp: 360 },
        A: { maxTime: 58, coins: 390, xp: 230 },
        B: { maxTime: Infinity, coins: 220, xp: 140 },
      },
      // 12 dry scenic gates: Sakura Meadow -> Shadow Forest Edge -> East Ridge -> Port Causeway Road -> Starlight Port
      gates: [
        { x: 24,   z: 18 },   // 1. Sakura Meadow Start
        { x: -42,  z: -28 },  // 2. Blossom West Lawn
        { x: -102, z: -32 },  // 3. West Meadow Curve
        { x: -110, z: -112 }, // 4. Twilight Forest Edge West
        { x: -74,  z: -184 }, // 5. Shadow Forest Rim North
        { x: -8,   z: -192 }, // 6. Shadow Forest Overlook
        { x: 54,   z: -138 }, // 7. Northeast Pine Crest
        { x: 92,   z: -55 },  // 8. Sunlit Eastern Ridge
        { x: 86,   z: 35 },   // 9. Golden Hilltop Sweep
        { x: 62,   z: 112 },  // 10. Coastal Descent
        { x: 34,   z: 167 },  // 11. Starlight Causeway Approach
        { x: 50,   z: 236 },  // 12. Starlight Port Grand Finish
      ],
    },
  ];
}

/* ============================================================================
 * 2. LIGHTWEIGHT WEBAUDIO GATE PASS & FINISH CHIMES
 * ============================================================================ */

function playRaceChime(kind, gateIndex = 0) {
  const Ctor = typeof window !== 'undefined'
    ? (window.AudioContext || window.webkitAudioContext || null)
    : null;
  if (!Ctor) return;
  try {
    const ctx = playRaceChime._ctx || (playRaceChime._ctx = new Ctor());
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const notes = kind === 'finish'
      ? [523.25, 659.25, 783.99, 1046.5]
      : kind === 'start'
        ? [440, 659.25]
        : [520 + Math.min(gateIndex, 12) * 38, 780 + Math.min(gateIndex, 12) * 44];

    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'finish' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[i], now + i * 0.065);
      gain.gain.setValueAtTime(0.001, now + i * 0.065);
      gain.gain.linearRampToValueAtTime(0.11, now + i * 0.065 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.065 + (kind === 'finish' ? 0.38 : 0.22));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + (kind === 'finish' ? 0.42 : 0.26));
    }
  } catch (_) {
    // Safe no-op in restricted/headless contexts
  }
}

/* ============================================================================
 * 3. LIVE TOP-CENTER RACE TIMER & GATE COUNTER HUD
 * ============================================================================ */

function createRaceHud(onAbortClick) {
  if (typeof document === 'undefined' || !document.body) {
    return { setVisible() {}, update() {}, dispose() {} };
  }

  const STYLE_ID = 'street-race-hud-style';
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = `
      #streetRaceHud {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 44;
        display: none; flex-direction: column; align-items: center; gap: 4px;
        min-width: 280px; padding: 10px 18px 9px; border-radius: 16px;
        background: linear-gradient(160deg, rgba(9, 16, 36, 0.9), rgba(20, 32, 62, 0.82));
        border: 1px solid rgba(94, 240, 255, 0.48);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45), 0 0 20px rgba(60, 232, 255, 0.18);
        color: #f4faff; font-family: 'Segoe UI', system-ui, sans-serif;
        backdrop-filter: blur(10px);
      }
      #streetRaceHud.active { display: flex; }
      #streetRaceHud .sr-title {
        font-size: 11px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;
        color: #7eeeff;
      }
      #streetRaceHud .sr-main {
        display: flex; align-items: center; gap: 12px;
        font-size: 20px; font-weight: 900; font-variant-numeric: tabular-nums;
      }
      #streetRaceHud .sr-medal {
        font-size: 12px; font-weight: 900; padding: 2px 8px; border-radius: 999px;
        background: rgba(255, 213, 79, 0.22); border: 1px solid rgba(255, 215, 92, 0.6); color: #ffe174;
      }
      #streetRaceHud .sr-sub {
        display: flex; align-items: center; gap: 12px; font-size: 11px; color: rgba(215, 236, 255, 0.86);
      }
      #streetRaceHud .sr-abort {
        pointer-events: auto; cursor: pointer; border: 1px solid rgba(255, 118, 128, 0.48);
        background: rgba(255, 72, 92, 0.18); color: #ffadb6; font-size: 10.5px; font-weight: 700;
        padding: 2px 8px; border-radius: 999px;
      }
      #streetRaceHud .sr-abort:hover { background: rgba(255, 72, 92, 0.36); color: #fff; }
    `;
    document.head.appendChild(styleEl);
  }

  let el = document.getElementById('streetRaceHud');
  if (!el) {
    el = document.createElement('div');
    el.id = 'streetRaceHud';
    el.innerHTML = `
      <div class="sr-title" data-sr="title">STREET RACING</div>
      <div class="sr-main">
        <span data-sr="counter">Gate 1/12 · 00:00.00</span>
        <span class="sr-medal" data-sr="pace">S</span>
      </div>
      <div class="sr-sub">
        <span data-sr="dist">120 m left</span>
        <button type="button" class="sr-abort" data-sr="abort">Abort Race</button>
      </div>
    `;
    document.body.appendChild(el);
  }

  const titleEl = el.querySelector('[data-sr="title"]');
  const counterEl = el.querySelector('[data-sr="counter"]');
  const paceEl = el.querySelector('[data-sr="pace"]');
  const distEl = el.querySelector('[data-sr="dist"]');
  const abortBtn = el.querySelector('[data-sr="abort"]');
  const handleAbort = () => onAbortClick?.();
  if (abortBtn) abortBtn.addEventListener('click', handleAbort);

  function setVisible(on) {
    el.classList.toggle('active', Boolean(on));
  }

  function update(circuitName, gateNum, totalGates, elapsed, paceRank, distMeters) {
    if (titleEl && titleEl.textContent !== circuitName) titleEl.textContent = circuitName;
    if (counterEl) counterEl.textContent = `Gate ${gateNum}/${totalGates} · ${formatRaceTime(elapsed)}`;
    if (paceEl && paceEl.textContent !== `Rank ${paceRank}`) paceEl.textContent = `Rank ${paceRank}`;
    if (distEl) distEl.textContent = `Next Gate: ${Math.round(distMeters)} m`;
  }

  function dispose() {
    if (abortBtn) abortBtn.removeEventListener('click', handleAbort);
    setVisible(false);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  return { setVisible, update, dispose };
}

/* ============================================================================
 * 4. STREET RACING SYSTEM
 * ============================================================================ */

export function createStreetRacing({
  THREE,
  scene,
  groundY,
  METROPOLIS = null,
  PORT_CITY = null,
  onFinish = null,
  onToast = null,
}) {
  const disposables = [];
  const track = (r) => { disposables.push(r); return r; };

  const sampleGround = (x, z) => {
    const y = typeof groundY === 'function' ? groundY(x, z) : 2.0;
    return Number.isFinite(y) ? y : 2.0;
  };

  const CIRCUITS = buildCircuitDefs(METROPOLIS, PORT_CITY);
  const circuitMap = new Map(CIRCUITS.map((c) => [c.id, c]));

  const root = new THREE.Group();
  root.name = 'street_racing_system';
  if (scene) scene.add(root);

  // ---- Subtle Hero Plaza Start Pylon (ONLY visible mesh when idle!) ----
  const startBeaconPos = CIRCUITS[0]?.startBeacon || HERO_PLAZA_BEACON;
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'street_racing_start_pylon';
  beaconGroup.position.set(
    startBeaconPos.x,
    sampleGround(startBeaconPos.x, startBeaconPos.z),
    startBeaconPos.z
  );
  root.add(beaconGroup);

  const pylonMat = track(new THREE.MeshBasicMaterial({
    color: 0x3ef0ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  // Sleek low-DC holographic start ring at Hero Plaza (1 single mesh!)
  const beaconGeo = track(new THREE.TorusGeometry(4.6, 0.16, 10, 36, Math.PI));
  const beaconMesh = new THREE.Mesh(beaconGeo, pylonMat);
  beaconMesh.position.y = 0.25;
  beaconGroup.add(beaconMesh);

  // ---- Active Race Visuals (0 DC when no race active: visible = false!) ----
  const raceActiveGroup = new THREE.Group();
  raceActiveGroup.name = 'street_racing_active_fx';
  raceActiveGroup.visible = false;
  root.add(raceActiveGroup);

  // Active Gate (bright gold-cyan holographic ring + twin laser pillars)
  const activeGateGroup = new THREE.Group();
  activeGateGroup.name = 'race_active_gate';
  raceActiveGroup.add(activeGateGroup);

  const activeRingGeo = track(new THREE.TorusGeometry(6.2, 0.28, 12, 42));
  const activeRingMat = track(new THREE.MeshBasicMaterial({
    color: 0x4ef5ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const activeRingMesh = new THREE.Mesh(activeRingGeo, activeRingMat);
  activeRingMesh.position.y = 5.4;
  activeGateGroup.add(activeRingMesh);

  const activeInnerGeo = track(new THREE.TorusGeometry(5.1, 0.12, 10, 36));
  const activeInnerMat = track(new THREE.MeshBasicMaterial({
    color: 0xffdc5e,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const activeInnerMesh = new THREE.Mesh(activeInnerGeo, activeInnerMat);
  activeInnerMesh.position.y = 5.4;
  activeGateGroup.add(activeInnerMesh);

  const pillarGeo = track(new THREE.CylinderGeometry(0.22, 0.32, 11.5, 10));
  const pillarMat = track(new THREE.MeshBasicMaterial({
    color: 0x38e4ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  for (const px of [-6.35, 6.35]) {
    const pil = new THREE.Mesh(pillarGeo, pillarMat);
    pil.position.set(px, 5.75, 0);
    activeGateGroup.add(pil);
  }

  // Next Gate Preview (translucent cyan ring so drivers read the upcoming turn)
  const nextGateGroup = new THREE.Group();
  nextGateGroup.name = 'race_next_gate_preview';
  raceActiveGroup.add(nextGateGroup);

  const nextRingGeo = track(new THREE.TorusGeometry(5.6, 0.16, 8, 32));
  const nextRingMat = track(new THREE.MeshBasicMaterial({
    color: 0x62d4ff,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const nextRingMesh = new THREE.Mesh(nextRingGeo, nextRingMat);
  nextRingMesh.position.y = 5.2;
  nextGateGroup.add(nextRingMesh);

  // Floating Directional Arrow above Car / Player
  const guideArrowGroup = new THREE.Group();
  guideArrowGroup.name = 'race_guide_arrow';
  raceActiveGroup.add(guideArrowGroup);

  const arrowConeGeo = track(new THREE.ConeGeometry(0.58, 1.45, 4));
  arrowConeGeo.rotateX(Math.PI * 0.5);
  const arrowMat = track(new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  const arrowMesh = new THREE.Mesh(arrowConeGeo, arrowMat);
  guideArrowGroup.add(arrowMesh);

  // Gate Pass Burst Ring Flash
  const passFlashGeo = track(new THREE.RingGeometry(4.4, 6.5, 36));
  const passFlashMat = track(new THREE.MeshBasicMaterial({
    color: 0xffe478,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const passFlashMesh = new THREE.Mesh(passFlashGeo, passFlashMat);
  passFlashMesh.visible = false;
  raceActiveGroup.add(passFlashMesh);

  // ---- Runtime State ----
  let activeCircuit = null;
  let activeGates = [];
  let gateIdx = 0;
  let elapsed = 0;
  let prevPos = null;
  let passFlashT = 0;
  let totalRacesCompleted = 0;
  let disposed = false;

  const bestTimes = {}; // { [circuitId]: { time, rank } }

  function computeRank(circuit, timeSec) {
    if (timeSec <= circuit.medals.S.maxTime) return 'S';
    if (timeSec <= circuit.medals.A.maxTime) return 'A';
    return 'B';
  }

  function gateYawAt(gates, idx) {
    const cur = gates[idx];
    const ref = idx + 1 < gates.length ? gates[idx + 1] : (idx > 0 ? gates[idx - 1] : cur);
    const dx = idx + 1 < gates.length ? (ref.x - cur.x) : (cur.x - ref.x);
    const dz = idx + 1 < gates.length ? (ref.z - cur.z) : (cur.z - ref.z);
    return Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : 0;
  }

  function positionGates() {
    if (!activeCircuit || gateIdx >= activeGates.length) return;
    const cur = activeGates[gateIdx];
    const isFinal = gateIdx === activeGates.length - 1;
    activeGateGroup.position.set(cur.x, cur.y, cur.z);
    activeGateGroup.rotation.y = gateYawAt(activeGates, gateIdx);

    activeRingMat.color.setHex(isFinal ? 0xffe46b : activeCircuit.colorHex);
    activeInnerMat.color.setHex(isFinal ? 0xffffff : activeCircuit.accentHex);
    pillarMat.color.setHex(isFinal ? 0xffd54f : activeCircuit.colorHex);

    if (gateIdx + 1 < activeGates.length) {
      const nxt = activeGates[gateIdx + 1];
      nextGateGroup.visible = true;
      nextGateGroup.position.set(nxt.x, nxt.y, nxt.z);
      nextGateGroup.rotation.y = gateYawAt(activeGates, gateIdx + 1);
    } else {
      nextGateGroup.visible = false;
    }
  }

  function abortCircuit(silent = false) {
    if (!activeCircuit) return false;
    const name = activeCircuit.name;
    activeCircuit = null;
    activeGates = [];
    gateIdx = 0;
    elapsed = 0;
    prevPos = null;
    passFlashT = 0;
    passFlashMesh.visible = false;
    raceActiveGroup.visible = false;
    hud.setVisible(false);
    if (!silent) onToast?.(`Aborted race: ${name}`);
    return true;
  }

  const hud = createRaceHud(() => abortCircuit(false));

  function startCircuit(circuitId, playerPos = null) {
    const circuit = circuitMap.get(circuitId);
    if (!circuit) return false;

    activeCircuit = circuit;
    activeGates = circuit.gates.map((g) => ({
      x: g.x,
      z: g.z,
      y: sampleGround(g.x, g.z),
    }));
    gateIdx = 0;
    elapsed = 0;
    prevPos = playerPos
      ? { x: safeNum(playerPos.x), y: safeNum(playerPos.y), z: safeNum(playerPos.z) }
      : null;
    passFlashT = 0;
    passFlashMesh.visible = false;

    raceActiveGroup.visible = true;
    positionGates();
    hud.setVisible(true);

    const g0 = activeGates[0];
    const startDist = playerPos ? Math.hypot(g0.x - safeNum(playerPos.x), g0.z - safeNum(playerPos.z)) : 0;
    hud.update(circuit.name, 1, activeGates.length, 0, 'S', startDist);

    playRaceChime('start', 0);
    onToast?.(`🏁 Start: ${circuit.name} (${activeGates.length} gates)!`);
    return true;
  }

  function triggerGatePass(gatePos, isDriving) {
    const passedNum = gateIdx + 1;
    const total = activeGates.length;
    const circuit = activeCircuit;

    // Spawn neon flash ring at passed gate
    passFlashMesh.position.set(gatePos.x, gatePos.y + 5.2, gatePos.z);
    passFlashMesh.rotation.y = gateYawAt(activeGates, gateIdx);
    passFlashMesh.scale.set(1, 1, 1);
    passFlashMesh.visible = true;
    passFlashT = 0.55;

    gateIdx++;

    if (gateIdx >= total) {
      // Circuit Finished!
      const finalTime = Math.round(elapsed * 100) / 100;
      const rank = computeRank(circuit, finalTime);
      const reward = circuit.medals[rank];
      const prevBest = bestTimes[circuit.id];
      const isNewBest = !prevBest || finalTime < prevBest.time;
      if (isNewBest) {
        bestTimes[circuit.id] = { time: finalTime, rank };
      }
      totalRacesCompleted++;

      playRaceChime('finish', total);
      const result = {
        circuitId: circuit.id,
        circuitName: circuit.name,
        time: finalTime,
        rank,
        coins: reward.coins,
        xp: reward.xp,
        isNewBest,
        isDriving: Boolean(isDriving),
      };

      onToast?.(
        `🏆 Rank ${rank} · ${circuit.name} · ${formatRaceTime(finalTime)} · +${reward.coins} 🪙 +${reward.xp} XP${isNewBest ? ' (New Record!)' : ''}`
      );
      abortCircuit(true);
      onFinish?.(result);
      return true;
    }

    playRaceChime('gate', passedNum);
    onToast?.(`✦ Gate ${passedNum}/${total} · ${formatRaceTime(elapsed)}`);
    positionGates();
    return false;
  }

  function update(dtRaw, tRaw, pos, isDriving = false) {
    if (disposed) return;
    const dt = clamp(safeNum(dtRaw, 0.016), 0.001, 0.1);
    const t = safeNum(tRaw, 0);

    // Subtle Hero Plaza start beacon pulse
    pylonMat.opacity = 0.52 + 0.22 * Math.sin(t * 2.6);

    if (!activeCircuit) return;

    elapsed += dt;

    // Animate active holographic gate & next preview
    const pulse = 1 + 0.035 * Math.sin(t * 5.2);
    activeRingMesh.scale.set(pulse, pulse, 1);
    activeInnerMesh.rotation.z = t * 1.4;
    activeRingMat.opacity = 0.78 + 0.16 * Math.sin(t * 6.0);
    nextRingMat.opacity = 0.26 + 0.12 * Math.sin(t * 3.4);

    // Gate pass flash fadeout
    if (passFlashT > 0) {
      passFlashT = Math.max(0, passFlashT - dt);
      const p = 1 - passFlashT / 0.55;
      const sc = 1.0 + p * 1.65;
      passFlashMesh.scale.set(sc, sc, 1);
      passFlashMat.opacity = (1 - p) * 0.92;
      if (passFlashT <= 0) passFlashMesh.visible = false;
    }

    if (!pos) return;
    const px = safeNum(pos.x);
    const py = safeNum(pos.y);
    const pz = safeNum(pos.z);

    // Gate pass check (sweep segment prevPos -> pos so 235 km/h cars never tunnel!)
    const target = activeGates[gateIdx];
    const ax = prevPos ? prevPos.x : px;
    const az = prevPos ? prevPos.z : pz;
    const d2 = distSqPointToSeg2D(target.x, target.z, ax, az, px, pz);
    const dy = Math.abs(py - target.y);

    prevPos = { x: px, y: py, z: pz };

    if (d2 <= GATE_TRIGGER_RADIUS * GATE_TRIGGER_RADIUS && dy <= GATE_VERTICAL_TOL) {
      const finished = triggerGatePass(target, isDriving);
      if (finished || !activeCircuit) return;
    }

    // Update floating directional chevron arrow & Race HUD
    const curTarget = activeGates[gateIdx];
    const dx = curTarget.x - px;
    const dz = curTarget.z - pz;
    const distM = Math.hypot(dx, dz);
    const hoverH = isDriving ? 2.85 : 3.15;
    guideArrowGroup.position.set(px, py + hoverH + 0.22 * Math.sin(t * 4.8), pz);
    guideArrowGroup.rotation.y = distM > 0.2 ? Math.atan2(dx, dz) : 0;

    const paceRank = computeRank(activeCircuit, elapsed);
    hud.update(activeCircuit.name, gateIdx + 1, activeGates.length, elapsed, paceRank, distM);
  }

  /* ---- Queries, Persistence & Stats ---- */

  function isActive() {
    return activeCircuit !== null;
  }

  function getActiveState() {
    if (!activeCircuit) return null;
    const target = activeGates[gateIdx] || null;
    return {
      circuitId: activeCircuit.id,
      circuitName: activeCircuit.name,
      gateIndex: gateIdx,
      gateNumber: gateIdx + 1,
      totalGates: activeGates.length,
      elapsed: Math.round(elapsed * 100) / 100,
      paceRank: computeRank(activeCircuit, elapsed),
      nextGate: target ? { x: target.x, y: target.y, z: target.z } : null,
    };
  }

  function getBestTimes() {
    const out = {};
    for (const key of Object.keys(bestTimes)) {
      out[key] = { ...bestTimes[key] };
    }
    return out;
  }

  function snapshot() {
    return {
      bestTimes: getBestTimes(),
      totalRacesCompleted,
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') return false;
    if (data.bestTimes && typeof data.bestTimes === 'object') {
      for (const id of Object.keys(data.bestTimes)) {
        if (!circuitMap.has(id)) continue;
        const entry = data.bestTimes[id];
        if (entry && typeof entry.time === 'number' && Number.isFinite(entry.time) && entry.time > 0) {
          const r = entry.rank === 'S' || entry.rank === 'A' || entry.rank === 'B'
            ? entry.rank
            : computeRank(circuitMap.get(id), entry.time);
          bestTimes[id] = { time: Math.round(entry.time * 100) / 100, rank: r };
        }
      }
    }
    if (typeof data.totalRacesCompleted === 'number' && Number.isFinite(data.totalRacesCompleted)) {
      totalRacesCompleted = Math.max(0, Math.floor(data.totalRacesCompleted));
    }
    return true;
  }

  function getStats() {
    let visibleActiveMeshes = 0;
    if (raceActiveGroup.visible) {
      raceActiveGroup.traverse((o) => {
        if (o.isMesh && o.visible) visibleActiveMeshes++;
      });
    }
    let beaconMeshes = 0;
    if (beaconGroup.visible) {
      beaconGroup.traverse((o) => {
        if (o.isMesh && o.visible) beaconMeshes++;
      });
    }
    return {
      active: activeCircuit !== null,
      circuitId: activeCircuit ? activeCircuit.id : null,
      circuitCount: CIRCUITS.length,
      gateIndex: gateIdx,
      totalGates: activeGates.length,
      elapsed: Math.round(elapsed * 100) / 100,
      activeDrawCalls: visibleActiveMeshes,
      beaconDrawCalls: beaconMeshes,
      totalRacesCompleted,
      bestTimes: getBestTimes(),
    };
  }

  function dispose() {
    disposed = true;
    abortCircuit(true);
    hud.dispose();
    if (root.parent) root.parent.remove(root);
    for (let i = 0; i < disposables.length; i++) {
      try { disposables[i].dispose(); } catch (_) {}
    }
    disposables.length = 0;
  }

  return {
    root,
    CIRCUITS,
    isActive,
    startCircuit,
    abortCircuit,
    getActiveState,
    getBestTimes,
    update,
    snapshot,
    restore,
    getStats,
    dispose,
  };
}
