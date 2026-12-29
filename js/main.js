(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const oceanCanvas = document.getElementById("oceanCanvas");
  const oceanCtx = oceanCanvas.getContext("2d");

  const levelEl = document.getElementById("levelValue");
  const timerEl = document.getElementById("timerValue");
  const fuelEl = document.getElementById("fuelValue");
  const fuelFillEl = document.getElementById("fuelFill");
  const livesEl = document.getElementById("livesValue");
  const creditsEl = document.getElementById("creditsValue");
  const deliveriesEl = document.getElementById("deliveriesValue");
  const statusEl = document.getElementById("statusText");

  const shipInfoPanel = document.getElementById("shipInfoPanel");
  const shipInfoColor = document.getElementById("shipInfoColor");
  const shipInfoTitle = document.getElementById("shipInfoTitle");
  const shipInfoType = document.getElementById("shipInfoType");
  const shipInfoStatus = document.getElementById("shipInfoStatus");
  const shipInfoSpeed = document.getElementById("shipInfoSpeed");
  const shipInfoFuel = document.getElementById("shipInfoFuel");
  const shipInfoFuelFill = document.getElementById("shipInfoFuelFill");
  const shipInfoCargo = document.getElementById("shipInfoCargo");

  const mainMenu = document.getElementById("mainMenu");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const gameOverKicker = document.getElementById("gameOverKicker");
  const gameOverTitle = document.getElementById("gameOverTitle");
  const gameOverSummary = document.getElementById("gameOverSummary");
  const gameOverContinueBtn = document.getElementById("gameOverContinueBtn");

  const playBtn = document.getElementById("playBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const soundBtn = document.getElementById("soundBtn");
  const hudSoundBtn = document.getElementById("hudSoundBtn");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  const instructionsPlayBtn = document.getElementById("instructionsPlayBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const gameOverRestartBtn = document.getElementById("gameOverRestartBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const resetBtn = document.getElementById("resetBtn");
  const menuBtn = document.getElementById("menuBtn");

  // Logical coordinate system (scaled cleanly to any viewport)
  const WORLD_W = 1200;
  const WORLD_H = 700;

  let view = { scale: 1, offsetX: 0, offsetY: 0, width: 0, height: 0 };
  let oceanView = { width: 0, height: 0, time: 0 };
  let mapTime = 0;

  // Sculpted island shapes (relative offsets around each hub)
  const ISLANDS = {
    depot: {
      land: [
        [-74, -18], [-48, -56], [4, -64], [58, -48], [80, -6],
        [72, 42], [28, 66], [-26, 62], [-66, 36],
      ],
      trees: [[-42, -26, 12], [42, -22, 11], [34, 34, 10], [-34, 30, 11]],
      pierAngle: Math.PI / 2,
    },
    north: {
      land: [
        [-58, -12], [-34, -44], [22, -48], [60, -16], [52, 28],
        [10, 44], [-42, 32],
      ],
      trees: [[-28, -18, 9], [28, -14, 10], [18, 16, 8]],
      pierAngle: Math.PI / 2,
    },
    west: {
      land: [
        [-64, -22], [-22, -52], [32, -42], [58, 2], [44, 42],
        [-12, 54], [-58, 26],
      ],
      trees: [[-30, -20, 10], [-24, 24, 9], [22, -16, 8]],
      pierAngle: 0.2,
    },
    east: {
      land: [
        [-56, -16], [-18, -50], [38, -44], [64, -4], [52, 38],
        [4, 52], [-44, 32],
      ],
      trees: [[24, -18, 10], [30, 16, 9], [-12, -22, 8]],
      pierAngle: Math.PI - 0.2,
    },
    sw: {
      land: [
        [-62, -10], [-28, -46], [28, -44], [60, -8], [48, 38],
        [-8, 52], [-56, 28],
      ],
      trees: [[-28, 14, 10], [20, 18, 9], [-16, -20, 8]],
      pierAngle: -Math.PI / 3,
    },
    se: {
      land: [
        [-58, -14], [-22, -48], [32, -42], [62, 0], [46, 42],
        [-10, 50], [-52, 28],
      ],
      trees: [[24, 16, 10], [18, -18, 9], [-24, 18, 8]],
      pierAngle: (-2 * Math.PI) / 3,
    },
  };

  // Precomputed floating ocean objects (consistent across both levels)
  const FLOATING_PROPS = [
    { x: 140, y: 120, kind: "buoy", phase: 0.4 },
    { x: 1060, y: 120, kind: "crate", phase: 1.7 },
    { x: 130, y: 580, kind: "crate", phase: 2.9 },
    { x: 980, y: 460, kind: "buoy", phase: 4.1 },
    { x: 600, y: 635, kind: "buoy", phase: 5.2 },
  ];

  // Precomputed wave crests for consistent, smooth animation
  const WAVE_CRESTS = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 197) % WORLD_W,
    y: (i * 113) % WORLD_H,
    len: 26 + (i % 4) * 12,
    phase: i * 0.7,
    speed: 8 + (i % 3) * 4,
  }));

  const state = {
    screen: "menu", // "menu" | "instructions" | "playing" | "gameover"
    paused: false,
    soundOn: true,
    level: 1,
    timeLeft: 120,
    fuel: 100,
    lives: 3,
    credits: 0,
    deliveries: 0,
    selectedTruckId: null,
    hoveredHubId: null,
    hoveredShipId: null,
    orderTimer: 0,
    hubs: [],
    roads: [],
    trucks: [],
    popups: [],
    restrictedZones: [],
    obstacles: [],
    crossingShips: [],
    fuelStations: [],
    blockedRouteIndex: -1,
    routeTimer: 12,
    demandTimer: 9,
    warningFlash: 0,
    shakeTime: 0,
    particles: [],
  };

  // Lightweight Web Audio UI, ambience & naval SFX engine
  let audioCtx = null;
  let oceanGain = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function startOceanAmbience() {
    if (!state.soundOn) return;
    try {
      const ac = ensureAudio();
      if (!ac || oceanGain) return;

      const bufferSize = ac.sampleRate * 3;
      const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.2;
      }

      const noise = ac.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 340;

      oceanGain = ac.createGain();
      oceanGain.gain.value = 0.035;

      noise.connect(filter);
      filter.connect(oceanGain);
      oceanGain.connect(ac.destination);
      noise.start();
    } catch {
      // Ignore audio policy errors
    }
  }

  function updateOceanVolume() {
    if (oceanGain && audioCtx) {
      oceanGain.gain.setTargetAtTime(state.soundOn ? 0.035 : 0, audioCtx.currentTime, 0.15);
    }
  }

  function playTone(freq, duration = 0.08, type = "sine", gainVal = 0.05) {
    if (!state.soundOn) return;
    try {
      const ac = ensureAudio();
      if (!ac) return;

      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      gain.gain.setValueAtTime(gainVal, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + duration);
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function playDeliverySound() {
    playTone(523, 0.11, "triangle", 0.055);
    setTimeout(() => playTone(659, 0.16, "triangle", 0.06), 85);
  }

  function playVictorySound() {
    playTone(523, 0.14, "triangle", 0.06);
    setTimeout(() => playTone(659, 0.14, "triangle", 0.06), 110);
    setTimeout(() => playTone(784, 0.28, "triangle", 0.07), 220);
  }

  function playCollisionSound() {
    playTone(140, 0.24, "sawtooth", 0.06);
    setTimeout(() => playTone(95, 0.2, "square", 0.04), 70);
  }

  function updateSoundButtons() {
    const label = `Sound: ${state.soundOn ? "ON" : "OFF"}`;
    soundBtn.textContent = label;
    hudSoundBtn.textContent = label;
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    updateSoundButtons();
    if (state.soundOn) {
      startOceanAmbience();
      playTone(520, 0.09, "triangle", 0.06);
    }
    updateOceanVolume();
  }

  function navigateTo(screen) {
    state.screen = screen;
    mainMenu.classList.toggle("hidden", screen !== "menu");
    instructionsOverlay.classList.toggle("hidden", screen !== "instructions");
    gameOverOverlay.classList.toggle("hidden", screen !== "gameover");

    if (screen !== "playing") {
      state.paused = false;
      pauseOverlay.classList.add("hidden");
      pauseBtn.textContent = "Pause";
    }

    if (screen === "playing") {
      setStatus("Select a ship to dispatch.");
    } else if (screen === "instructions") {
      setStatus("Review command instructions.");
    } else if (screen === "gameover") {
      setStatus("Shift ended — Restart or return to Main Menu.");
    } else {
      setStatus("Main Menu — click Play to begin your shift.");
    }
  }

  function triggerGameOver(reason, isVictory = false) {
    const goal = state.targetDeliveries || 3;
    if (isVictory) {
      gameOverKicker.textContent = `Level ${state.level} Victory`;
      gameOverTitle.textContent = state.level === 1 ? "Harbour Cleared!" : "Storm Conquered!";
      gameOverContinueBtn.classList.remove("hidden");
      playVictorySound();
    } else {
      gameOverKicker.textContent = "Shift Ended";
      gameOverTitle.textContent = reason;
      gameOverContinueBtn.classList.add("hidden");
      playTone(170, 0.25, "sawtooth", 0.05);
    }
    gameOverSummary.textContent = `Score: ${state.credits} · Deliveries: ${state.deliveries}/${goal} · Time Left: ${formatTimer(state.timeLeft)} · Lives: ${state.lives}/3`;
    navigateTo("gameover");
  }

  function initWorld(level = 1) {
    state.level = level;
    state.isStormy = level >= 2;
    state.fuel = 100;
    state.credits = 0;
    state.deliveries = 0;
    state.selectedTruckId = null;
    state.hoveredHubId = null;
    state.orderTimer = 1.2;
    state.popups = [];

    if (level >= 2) {
      // Level 2: Stormy Ocean Map — 3 ships, 5 ports, narrow routes, 240s, 2 lives
      state.timeLeft = 240;
      state.lives = 2;
      state.targetDeliveries = 5;

      state.hubs = [
        { id: "depot", name: "Central Depot", x: 600, y: 355, type: "depot", radius: 32, order: null },
        { id: "north", name: "North Port", x: 600, y: 115, type: "hub", radius: 24, order: null },
        { id: "west", name: "West Mill", x: 190, y: 265, type: "hub", radius: 24, order: null },
        { id: "east", name: "East Yard", x: 1010, y: 255, type: "hub", radius: 24, order: null },
        { id: "sw", name: "South Dock", x: 310, y: 565, type: "hub", radius: 24, order: null },
        { id: "se", name: "Harbor Gate", x: 900, y: 555, type: "hub", radius: 24, order: null },
      ];

      state.roads = [
        ["depot", "north"],
        ["depot", "west"],
        ["depot", "east"],
        ["depot", "sw"],
        ["depot", "se"],
        ["west", "north"],
        ["north", "east"],
        ["west", "sw"],
        ["east", "se"],
        ["sw", "se"],
      ];

      state.trucks = [
        createShip("C-1", 554, 382, "#f59e0b", "container", 205),
        createShip("T-2", 600, 412, "#38bdf8", "tanker", 230),
        createShip("E-3", 646, 382, "#22c55e", "express", 270),
      ];

      // Restricted maritime hazard areas
      state.restrictedZones = [
        { x: 400, y: 235, radius: 42, label: "RESTRICTED" },
        { x: 805, y: 465, radius: 44, label: "STORM ZONE" },
      ];

      // Moving sea obstacles (drifting debris / storm buoys)
      state.obstacles = [
        { x: 430, y: 455, r: 16, vx: 58, vy: -22, minX: 330, maxX: 520, minY: 410, maxY: 515 },
        { x: 775, y: 195, r: 15, vx: -52, vy: 28, minX: 675, maxX: 890, minY: 145, maxY: 255 },
      ];

      // Crossing NPC ships patrolling across shipping lanes
      state.crossingShips = [
        { x: 260, y: 420, angle: 0, speed: 95, dir: 1, minX: 160, maxX: 980, yBase: 420 },
        { x: 880, y: 185, angle: Math.PI, speed: 105, dir: -1, minX: 240, maxX: 980, yBase: 185 },
      ];

      // Fuel stations for mid-voyage refueling
      state.fuelStations = [
        { x: 350, y: 315, name: "Fuel Buoy W" },
        { x: 830, y: 335, name: "Fuel Buoy E" },
      ];
      state.blockedRouteIndex = 5;
      state.routeTimer = 14;
      state.demandTimer = 9;
    } else {
      state.restrictedZones = [];
      state.obstacles = [];
      state.crossingShips = [];
      state.fuelStations = [];
      state.blockedRouteIndex = -1;
      // Level 1: Easy Harbour Mission — 2 ships, 2 ports, 180s, 3 lives
      state.timeLeft = 180;
      state.lives = 3;
      state.targetDeliveries = 3;

      state.hubs = [
        { id: "depot", name: "Central Depot", x: 600, y: 380, type: "depot", radius: 34, order: null },
        { id: "north", name: "North Port", x: 420, y: 170, type: "hub", radius: 28, order: null },
        { id: "east", name: "East Yard", x: 860, y: 240, type: "hub", radius: 28, order: null },
      ];

      state.roads = [
        ["depot", "north"],
        ["depot", "east"],
        ["north", "east"],
      ];

      state.trucks = [
        createShip("C-1", 556, 405, "#f59e0b", "container", 215),
        createShip("T-2", 644, 405, "#38bdf8", "tanker", 240),
      ];
    }

    spawnOrder();
    spawnOrder();
    updateHud();
  }

  function createShip(id, x, y, color, shipType, speed) {
    const meta = {
      container: { typeLabel: "Container Ship", cargoName: "Containers", cap: 4, fuelPerPx: 0.042 },
      tanker: { typeLabel: "Tanker Ship", cargoName: "Fuel Drums", cap: 3, fuelPerPx: 0.036 },
      express: { typeLabel: "Express Transport", cargoName: "Priority Crates", cap: 2, fuelPerPx: 0.032 },
    }[shipType];

    return {
      id,
      x,
      y,
      homeX: x,
      homeY: y,
      angle: 0,
      speed,
      color,
      shipType, // "container" | "tanker" | "express"
      typeLabel: meta.typeLabel,
      fuel: 100,
      fuelPerPx: meta.fuelPerPx,
      cargoName: meta.cargoName,
      cargoCapacity: meta.cap,
      cargoLoad: 0,
      status: "idle", // "idle" | "toHub" | "returning"
      targetHubId: null,
    };
  }

  function estimateTripFuel(ship, hub) {
    const outDist = dist(ship.x, ship.y, hub.x, hub.y);
    const backDist = dist(hub.x, hub.y, ship.homeX, ship.homeY);
    return (outDist + backDist) * ship.fuelPerPx;
  }

  function getHub(id) {
    return state.hubs.find((h) => h.id === id) || null;
  }

  function spawnOrder() {
    const candidates = state.hubs.filter((h) => h.type === "hub" && !h.order);
    if (candidates.length === 0) return;

    const hub = candidates[Math.floor(Math.random() * candidates.length)];
    const reward = 80 + Math.floor(Math.random() * 6) * 20;
    const duration = 22 + Math.floor(Math.random() * 10);

    hub.order = {
      reward,
      timeLeft: duration,
      maxTime: duration,
    };
  }

  function setStatus(message) {
    statusEl.textContent = message;
  }

  function formatTimer(seconds) {
    const clamped = Math.max(0, Math.ceil(seconds));
    const m = String(Math.floor(clamped / 60)).padStart(2, "0");
    const s = String(clamped % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function updateShipInfoPanel() {
    const ship = state.trucks.find((s) => s.id === state.selectedTruckId);
    if (!ship || state.screen !== "playing") {
      shipInfoPanel.classList.add("hidden");
      return;
    }

    const fuelPct = Math.max(0, Math.min(100, Math.round(ship.fuel)));
    shipInfoPanel.classList.remove("hidden");
    shipInfoColor.style.background = ship.color;
    shipInfoColor.style.boxShadow = `0 0 10px ${ship.color}`;
    shipInfoTitle.textContent = ship.id;
    shipInfoType.textContent = ship.typeLabel;
    shipInfoStatus.textContent =
      ship.status === "idle" ? "Docked" : ship.status === "toHub" ? "En Route" : "Returning";
    shipInfoSpeed.textContent = `${ship.speed} kn`;
    shipInfoFuel.textContent = `${fuelPct}%`;
    shipInfoFuelFill.style.width = `${fuelPct}%`;
    shipInfoFuelFill.classList.toggle("low", fuelPct <= 25);
    shipInfoFuelFill.classList.toggle("mid", fuelPct > 25 && fuelPct <= 55);
    shipInfoCargo.textContent = `${ship.cargoName} (${ship.cargoLoad}/${ship.cargoCapacity})`;
  }

  function updateHud() {
    const avgFuel = state.trucks.length
      ? state.trucks.reduce((sum, s) => sum + s.fuel, 0) / state.trucks.length
      : 0;
    const fuelPct = Math.max(0, Math.min(100, Math.round(avgFuel)));

    levelEl.textContent = `${state.level}`;
    timerEl.textContent = formatTimer(state.timeLeft);
    fuelEl.textContent = `${fuelPct}%`;
    fuelFillEl.style.width = `${fuelPct}%`;
    fuelFillEl.classList.toggle("low", fuelPct <= 25);
    fuelFillEl.classList.toggle("mid", fuelPct > 25 && fuelPct <= 55);
    livesEl.textContent = `${"♥".repeat(Math.max(0, state.lives))}${"♡".repeat(Math.max(0, 3 - state.lives))}`;
    creditsEl.textContent = `${state.credits}`;
    deliveriesEl.textContent = `${state.deliveries}`;

    updateShipInfoPanel();
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H);
    view.scale = scale;
    view.width = rect.width;
    view.height = rect.height;
    view.offsetX = (rect.width - WORLD_W * scale) / 2;
    view.offsetY = (rect.height - WORLD_H * scale) / 2;

    oceanCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    oceanCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    oceanCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    oceanView.width = rect.width;
    oceanView.height = rect.height;
  }

  function renderOcean(dt) {
    oceanView.time += dt;
    const w = oceanView.width;
    const h = oceanView.height;
    const t = oceanView.time;

    const grad = oceanCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#04162c");
    grad.addColorStop(0.5, "#072544");
    grad.addColorStop(1, "#031224");
    oceanCtx.fillStyle = grad;
    oceanCtx.fillRect(0, 0, w, h);

    // Subtle nautical compass grid lines
    oceanCtx.strokeStyle = "rgba(125, 211, 252, 0.05)";
    oceanCtx.lineWidth = 1;
    const grid = 72;
    oceanCtx.beginPath();
    for (let x = 0; x <= w; x += grid) {
      oceanCtx.moveTo(x, 0);
      oceanCtx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += grid) {
      oceanCtx.moveTo(0, y);
      oceanCtx.lineTo(w, y);
    }
    oceanCtx.stroke();

    // Animated layered ocean waves
    const waveLayers = [
      { yFrac: 0.25, amp: 14, freq: 0.006, speed: 0.55, color: "rgba(56, 189, 248, 0.08)" },
      { yFrac: 0.44, amp: 18, freq: 0.005, speed: -0.45, color: "rgba(14, 116, 144, 0.16)" },
      { yFrac: 0.62, amp: 22, freq: 0.0045, speed: 0.65, color: "rgba(12, 74, 110, 0.28)" },
      { yFrac: 0.78, amp: 16, freq: 0.007, speed: -0.75, color: "rgba(7, 37, 68, 0.42)" },
      { yFrac: 0.89, amp: 12, freq: 0.0085, speed: 0.9, color: "rgba(3, 18, 36, 0.6)" },
    ];

    for (const layer of waveLayers) {
      oceanCtx.beginPath();
      const baseY = h * layer.yFrac;
      oceanCtx.moveTo(0, h);
      for (let x = 0; x <= w; x += 18) {
        const y =
          baseY +
          Math.sin(x * layer.freq + t * layer.speed) * layer.amp +
          Math.cos(x * layer.freq * 1.9 - t * layer.speed * 0.7) * (layer.amp * 0.35);
        oceanCtx.lineTo(x, y);
      }
      oceanCtx.lineTo(w, h);
      oceanCtx.closePath();
      oceanCtx.fillStyle = layer.color;
      oceanCtx.fill();

      // Soft crest highlight
      oceanCtx.beginPath();
      for (let x = 0; x <= w; x += 18) {
        const y =
          baseY +
          Math.sin(x * layer.freq + t * layer.speed) * layer.amp +
          Math.cos(x * layer.freq * 1.9 - t * layer.speed * 0.7) * (layer.amp * 0.35);
        if (x === 0) oceanCtx.moveTo(x, y);
        else oceanCtx.lineTo(x, y);
      }
      oceanCtx.strokeStyle = "rgba(186, 230, 253, 0.14)";
      oceanCtx.lineWidth = 1.5;
      oceanCtx.stroke();
    }
  }

  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.offsetX) / view.scale,
      y: (clientY - rect.top - view.offsetY) / view.scale,
    };
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * t;
  }

  function moveToward(entity, tx, ty, maxStep, dt = 0.016) {
    const dx = tx - entity.x;
    const dy = ty - entity.y;
    const d = Math.hypot(dx, dy);

    if (d <= 2) {
      entity.x = tx;
      entity.y = ty;
      return { arrived: true, moved: d };
    }

    // Smooth shortest-path rotation toward travel direction
    const desiredAngle = Math.atan2(dy, dx);
    const turnRate = Math.min(1, 10 * dt);
    entity.angle = lerpAngle(entity.angle, desiredAngle, turnRate);

    // Gentle ease-out deceleration within 55px of destination
    const speedFactor = d < 55 ? Math.max(0.35, d / 55) : 1;
    const step = Math.min(d, maxStep * speedFactor);

    if (step >= d - 0.5) {
      entity.x = tx;
      entity.y = ty;
      return { arrived: true, moved: d };
    }

    entity.x += (dx / d) * step;
    entity.y += (dy / d) * step;
    return { arrived: false, moved: step };
  }

  function spawnBurst(x, y, count, color, speed = 90, size = 3.5, life = 0.55) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        color,
        size: size * (0.7 + Math.random() * 0.6),
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life,
      });
    }
  }

  function spawnSplash(ship) {
    const backX = ship.x - Math.cos(ship.angle) * 20;
    const backY = ship.y - Math.sin(ship.angle) * 20;
    const spread = (Math.random() - 0.5) * 0.8;
    state.particles.push({
      x: backX + (Math.random() - 0.5) * 6,
      y: backY + (Math.random() - 0.5) * 6,
      vx: -Math.cos(ship.angle + spread) * (20 + Math.random() * 25),
      vy: -Math.sin(ship.angle + spread) * (20 + Math.random() * 25),
      color: "rgba(224, 242, 254, 0.85)",
      size: 2.2 + Math.random() * 2,
      life: 0.4,
      maxLife: 0.4,
    });
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function update(dt) {
    mapTime += dt;
    if (state.screen !== "playing" || state.paused) return;

    // Shift countdown timer
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHud();
      triggerGameOver("Time Up");
      return;
    }

    // Refuel docked ships smoothly; sailing ships consume fuel per distance travelled
    for (const ship of state.trucks) {
      if (ship.status === "idle") {
        ship.fuel = Math.min(100, ship.fuel + 14 * dt);
      }
    }

    state.orderTimer -= dt;
    if (state.orderTimer <= 0) {
      spawnOrder();
      state.orderTimer = Math.max(2.6, 4.4 - (state.level - 1) * 0.35);
    }

    for (const hub of state.hubs) {
      if (!hub.order) continue;
      hub.order.timeLeft -= dt;
      if (hub.order.timeLeft <= 0) {
        hub.order = null;
        state.lives = Math.max(0, state.lives - 1);
        state.popups.push({
          x: hub.x,
          y: hub.y - 36,
          text: "Expired -1♥",
          color: "#ef4444",
          life: 1.1,
        });
        playTone(180, 0.18, "sawtooth", 0.04);
        if (state.lives <= 0) {
          updateHud();
          triggerGameOver("Out of Lives");
          return;
        }
      }
    }

    const depot = getHub("depot");
    for (const truck of state.trucks) {
      if (truck.status === "toHub") {
        const target = getHub(truck.targetHubId);
        if (!target) {
          truck.status = "returning";
          continue;
        }
        const res = moveToward(truck, target.x, target.y, truck.speed * dt, dt);
        truck.fuel = Math.max(0, truck.fuel - res.moved * truck.fuelPerPx);
        if (res.arrived) {
          truck.cargoLoad = 0;
          if (target.order) {
            const reward = target.order.reward + (state.level - 1) * 15;
            state.credits += reward;
            state.deliveries += 1;
            const targetGoal = state.targetDeliveries || 3;
            target.order = null;
            spawnBurst(target.x, target.y, 16, "#22c55e", 110, 4, 0.65);
            spawnBurst(target.x, target.y, 10, "#fbbf24", 80, 3, 0.55);
            state.popups.push({
              x: target.x,
              y: target.y - 36,
              text: `+${reward} Delivered`,
              color: "#22c55e",
              life: 1.25,
            });
            playDeliverySound();

            if (state.deliveries >= targetGoal) {
              updateHud();
              triggerGameOver("Level 1 Victory!", true);
              return;
            }
            setStatus(
              `${truck.id} delivered cargo to ${target.name}! +${reward} pts (Mission ${state.deliveries}/${targetGoal})`
            );
          }
          truck.targetHubId = depot.id;
          truck.status = "returning";
          updateHud();
        }
      } else if (truck.status === "returning") {
        const res = moveToward(truck, truck.homeX, truck.homeY, truck.speed * dt, dt);
        truck.fuel = Math.max(0, truck.fuel - res.moved * truck.fuelPerPx);
        if (res.arrived) {
          truck.status = "idle";
          truck.targetHubId = null;
          truck.angle = 0;
        }
      }
    }

    // Warning flash & screen shake decay
    if (state.warningFlash > 0) {
      state.warningFlash = Math.max(0, state.warningFlash - dt * 1.8);
    }
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    // Spawn water splashes behind moving ships
    for (const ship of state.trucks) {
      if (ship.status !== "idle" && Math.random() < 0.45) {
        spawnSplash(ship);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Level 2 dynamic port demands & route restrictions
    if (state.isStormy && state.roads.length > 0) {
      state.routeTimer -= dt;
      if (state.routeTimer <= 0) {
        state.blockedRouteIndex = Math.floor(Math.random() * state.roads.length);
        state.routeTimer = 14;
      }

      state.demandTimer -= dt;
      if (state.demandTimer <= 0) {
        const activePorts = state.hubs.filter((h) => h.type === "hub" && h.order);
        if (activePorts.length > 0) {
          const surge = activePorts[Math.floor(Math.random() * activePorts.length)];
          surge.order.reward += 60;
          state.popups.push({
            x: surge.x,
            y: surge.y - 44,
            text: "HIGH DEMAND +60",
            color: "#fbbf24",
            life: 1.4,
          });
        }
        state.demandTimer = 9;
      }
    }

    // Auto-refuel ships passing near fuel stations
    for (const ship of state.trucks) {
      if (ship.status === "idle") continue;
      for (const st of state.fuelStations) {
        if (dist(ship.x, ship.y, st.x, st.y) <= 44 && ship.fuel < 100) {
          ship.fuel = Math.min(100, ship.fuel + 30 * dt);
        }
      }
    }

    // Update moving obstacles & crossing NPC ships
    for (const obs of state.obstacles) {
      obs.x += obs.vx * dt;
      obs.y += obs.vy * dt;
      if (obs.x < obs.minX || obs.x > obs.maxX) obs.vx *= -1;
      if (obs.y < obs.minY || obs.y > obs.maxY) obs.vy *= -1;
    }

    for (const npc of state.crossingShips) {
      npc.x += npc.speed * npc.dir * dt;
      npc.angle = npc.dir > 0 ? 0 : Math.PI;
      if (npc.x > npc.maxX) npc.dir = -1;
      if (npc.x < npc.minX) npc.dir = 1;
    }

    // Collision detection for sailing player ships
    for (const ship of state.trucks) {
      if (ship.hitCooldown > 0) ship.hitCooldown = Math.max(0, ship.hitCooldown - dt);
      if (ship.status === "idle" || ship.hitCooldown > 0) continue;

      let hitReason = null;
      for (const zone of state.restrictedZones) {
        if (dist(ship.x, ship.y, zone.x, zone.y) < zone.radius + 10) {
          hitReason = "Restricted Zone!";
          break;
        }
      }
      if (!hitReason) {
        for (const obs of state.obstacles) {
          if (dist(ship.x, ship.y, obs.x, obs.y) < obs.r + 14) {
            hitReason = "Obstacle Hit!";
            break;
          }
        }
      }
      if (!hitReason) {
        for (const npc of state.crossingShips) {
          if (dist(ship.x, ship.y, npc.x, npc.y) < 26) {
            hitReason = "Ship Collision!";
            break;
          }
        }
      }

      if (hitReason) {
        ship.hitCooldown = 2.0;
        state.warningFlash = 1.0;
        state.shakeTime = 0.28;
        spawnBurst(ship.x, ship.y, 16, "#f97316", 125, 4, 0.55);
        spawnBurst(ship.x, ship.y, 10, "#ef4444", 90, 3.2, 0.45);
        state.lives = Math.max(0, state.lives - 1);
        state.popups.push({
          x: ship.x,
          y: ship.y - 34,
          text: `${hitReason} -1♥`,
          color: "#ef4444",
          life: 1.4,
        });
        setStatus(`WARNING: ${ship.id} — ${hitReason} (-1 life)`);
        playCollisionSound();
        if (state.lives <= 0) {
          updateHud();
          triggerGameOver("Fleet Lost");
          return;
        }
      }
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      const p = state.popups[i];
      p.y -= 30 * dt;
      p.life -= dt;
      if (p.life <= 0) state.popups.splice(i, 1);
    }

    updateHud();
  }

  function render() {
    ctx.clearRect(0, 0, view.width, view.height);

    // Outer ocean backdrop
    ctx.fillStyle = "#063654";
    ctx.fillRect(0, 0, view.width, view.height);

    ctx.save();
    const shakeX = state.shakeTime > 0 ? (Math.random() - 0.5) * 9 : 0;
    const shakeY = state.shakeTime > 0 ? (Math.random() - 0.5) * 9 : 0;
    ctx.translate(view.offsetX + shakeX, view.offsetY + shakeY);
    ctx.scale(view.scale, view.scale);

    drawOceanMap();
    drawFloatingProps();
    drawCompassRose(1090, 600, 44);
    drawRoads();
    drawHazards();
    drawSelectionRoute();
    drawIslands();
    drawHubs();
    drawTrucks();
    drawParticles();
    drawPopups();

    ctx.restore();

    // Red warning flash vignette on collision
    if (state.warningFlash > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${(state.warningFlash * 0.75).toFixed(3)})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, view.width, view.height);
      ctx.restore();
    }
  }

  function drawFloatingProps() {
    for (const p of FLOATING_PROPS) {
      const bobY = Math.sin(mapTime * 2.2 + p.phase) * 3.5;
      const sway = Math.cos(mapTime * 1.4 + p.phase) * 0.14;

      ctx.save();
      ctx.translate(p.x, p.y + bobY);
      ctx.rotate(sway);

      if (p.kind === "buoy") {
        ctx.strokeStyle = "rgba(186, 230, 253, 0.28)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 11 + Math.sin(mapTime * 2.5 + p.phase) * 2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#a16207";
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 1;
        ctx.fillRect(-6, -5, 12, 10);
        ctx.strokeRect(-6, -5, 12, 10);
      }

      ctx.restore();
    }
  }

  function drawHazards() {
    // Fuel stations
    for (const st of state.fuelStations) {
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.fillStyle = "rgba(34, 197, 94, 0.16)";
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#dcfce7";
      ctx.font = "800 12px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FUEL", 0, 4);
      ctx.restore();
    }

    // Restricted zones
    for (const z of state.restrictedZones) {
      const pulse = 0.22 + 0.08 * Math.sin(mapTime * 4);
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(3)})`;
      ctx.strokeStyle = "rgba(248, 113, 113, 0.85)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#fecaca";
      ctx.font = "700 10px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(z.label, z.x, z.y + 4);
      ctx.restore();
    }

    // Moving obstacles (storm buoys / rocks)
    for (const obs of state.obstacles) {
      ctx.save();
      ctx.translate(obs.x, obs.y);
      ctx.fillStyle = "rgba(15, 23, 42, 0.5)";
      ctx.beginPath();
      ctx.arc(2, 3, obs.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#475569";
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, obs.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = Math.sin(mapTime * 8) > 0 ? "#ef4444" : "#fef08a";
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crossing NPC ships
    for (const npc of state.crossingShips) {
      ctx.save();
      ctx.translate(npc.x, npc.y);
      ctx.rotate(npc.angle);

      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(7, 9);
      ctx.lineTo(-17, 7);
      ctx.lineTo(-17, -7);
      ctx.lineTo(7, -9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f87171";
      ctx.fillRect(-10, -4, 12, 8);
      ctx.restore();
    }
  }

  function traceSmoothPolygon(points, scale = 1, offsetX = 0, offsetY = 0) {
    if (!points.length) return;
    const pts = points.map(([x, y]) => [offsetX + x * scale, offsetY + y * scale]);
    ctx.beginPath();
    const len = pts.length;
    const startX = (pts[len - 1][0] + pts[0][0]) / 2;
    const startY = (pts[len - 1][1] + pts[0][1]) / 2;
    ctx.moveTo(startX, startY);
    for (let i = 0; i < len; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % len];
      const midX = (curr[0] + next[0]) / 2;
      const midY = (curr[1] + next[1]) / 2;
      ctx.quadraticCurveTo(curr[0], curr[1], midX, midY);
    }
    ctx.closePath();
  }

  function drawOceanMap() {
    // Rich sea depth gradient (stormy charcoal-blue in Level 2+)
    const seaGrad = ctx.createRadialGradient(
      WORLD_W * 0.5,
      WORLD_H * 0.45,
      120,
      WORLD_W * 0.5,
      WORLD_H * 0.5,
      780
    );
    if (state.isStormy) {
      seaGrad.addColorStop(0, "#10324a");
      seaGrad.addColorStop(0.55, "#081f33");
      seaGrad.addColorStop(1, "#04111f");
    } else {
      seaGrad.addColorStop(0, "#0e6b91");
      seaGrad.addColorStop(0.55, "#084c72");
      seaGrad.addColorStop(1, "#05304d");
    }
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle rain streaks on stormy ocean map
    if (state.isStormy) {
      ctx.save();
      ctx.strokeStyle = "rgba(186, 230, 253, 0.16)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 65; i++) {
        const rx = ((i * 83 + mapTime * 210) % (WORLD_W + 60)) - 30;
        const ry = ((i * 127 + mapTime * 520) % (WORLD_H + 60)) - 30;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 10, ry + 26);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Subtle nautical latitude/longitude grid
    ctx.strokeStyle = "rgba(186, 230, 253, 0.08)";
    ctx.lineWidth = 1;
    const step = 100;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
    }
    for (let y = 0; y <= WORLD_H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
    }
    ctx.stroke();

    // Soft animated wave ribbons
    ctx.lineWidth = 2;
    for (const w of WAVE_CRESTS) {
      const x = (w.x + mapTime * w.speed) % (WORLD_W + 80) - 40;
      const y = w.y + Math.sin(mapTime * 1.4 + w.phase) * 4;
      const alpha = 0.14 + 0.09 * Math.sin(mapTime * 1.8 + w.phase);

      ctx.strokeStyle = `rgba(224, 242, 254, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x - w.len / 2, y);
      ctx.quadraticCurveTo(x - w.len / 6, y - 5, x, y);
      ctx.quadraticCurveTo(x + w.len / 6, y + 5, x + w.len / 2, y);
      ctx.stroke();
    }

    // Coastal turquoise shallows beneath islands
    for (const hub of state.hubs) {
      const island = ISLANDS[hub.id];
      if (!island) continue;
      const pulse = 1 + Math.sin(mapTime * 1.6 + hub.x * 0.01) * 0.03;

      traceSmoothPolygon(island.land, 1.38 * pulse, hub.x, hub.y);
      ctx.fillStyle = "rgba(45, 212, 191, 0.14)";
      ctx.fill();

      traceSmoothPolygon(island.land, 1.2 * pulse, hub.x, hub.y);
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.fill();
    }
  }

  function drawCompassRose(cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.35;

    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // N-E-S-W star
    ctx.fillStyle = "#e0f2fe";
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, -r + 4);
      ctx.lineTo(6, -6);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.font = "700 11px Segoe UI, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N", 0, -r - 6);

    ctx.restore();
  }

  function drawIslands() {
    for (const hub of state.hubs) {
      const island = ISLANDS[hub.id];
      if (!island) continue;

      const foamScale = 1.07 + Math.sin(mapTime * 2.1 + hub.y * 0.02) * 0.025;

      // Animated shoreline foam ring
      traceSmoothPolygon(island.land, foamScale, hub.x, hub.y);
      ctx.strokeStyle = "rgba(240, 249, 255, 0.5)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Sandy coastline
      traceSmoothPolygon(island.land, 1.0, hub.x, hub.y);
      ctx.fillStyle = "#e2c792";
      ctx.fill();
      ctx.strokeStyle = "#c9a86a";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Lush inner greenery
      traceSmoothPolygon(island.land, 0.8, hub.x, hub.y);
      ctx.fillStyle = "#3f8f4e";
      ctx.fill();

      // Elevated highland contour
      traceSmoothPolygon(island.land, 0.54, hub.x, hub.y);
      ctx.fillStyle = "#52a85f";
      ctx.fill();

      // Subtle tree canopies
      for (const [tx, ty, tr] of island.trees) {
        ctx.fillStyle = "rgba(20, 62, 32, 0.35)";
        ctx.beginPath();
        ctx.arc(hub.x + tx + 2, hub.y + ty + 2, tr, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#2d6e3a";
        ctx.beginPath();
        ctx.arc(hub.x + tx, hub.y + ty, tr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Port wooden pier extending into the water
      ctx.save();
      ctx.translate(hub.x, hub.y);
      ctx.rotate(island.pierAngle);
      ctx.fillStyle = "#8c5a32";
      ctx.fillRect(hub.radius - 4, -7, 36, 14);
      ctx.strokeStyle = "#5e3a1e";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hub.radius - 4, -7, 36, 14);
      // Pier planks
      ctx.strokeStyle = "rgba(56, 33, 16, 0.45)";
      for (let px = hub.radius + 4; px < hub.radius + 30; px += 7) {
        ctx.beginPath();
        ctx.moveTo(px, -7);
        ctx.lineTo(px, 7);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawRoads() {
    ctx.lineCap = "round";
    for (const road of state.roads) {
      const [aId, bId] = road;
      const a = getHub(aId);
      const b = getHub(bId);
      if (!a || !b) continue;

      // Subtle sea lane wake (narrower routes in Level 2 stormy map)
      ctx.strokeStyle = state.isStormy ? "rgba(148, 163, 184, 0.16)" : "rgba(186, 230, 253, 0.14)";
      ctx.lineWidth = state.isStormy ? 4 : 8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Dashed shipping route (red barrier if restricted)
      const isBlocked = state.roads.indexOf(road) === state.blockedRouteIndex;
      ctx.strokeStyle = isBlocked
        ? "rgba(239, 68, 68, 0.85)"
        : state.isStormy
          ? "rgba(224, 242, 254, 0.34)"
          : "rgba(224, 242, 254, 0.42)";
      ctx.lineWidth = isBlocked ? 3 : state.isStormy ? 1.5 : 2;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawSelectionRoute() {
    // 1. Draw active route lines for all ships currently sailing
    for (const ship of state.trucks) {
      if (ship.status === "idle" || !ship.targetHubId) continue;
      const target = getHub(ship.targetHubId);
      if (!target) continue;

      const destX = ship.status === "returning" ? ship.homeX : target.x;
      const destY = ship.status === "returning" ? ship.homeY : target.y;

      ctx.save();
      ctx.strokeStyle = ship.status === "returning" ? "rgba(148, 163, 184, 0.55)" : ship.color;
      ctx.globalAlpha = ship.status === "returning" ? 0.55 : 0.78;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 8]);
      ctx.lineDashOffset = -mapTime * 30;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(destX, destY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Draw preview route line when a ship is selected and hovering a port
    if (!state.selectedTruckId || !state.hoveredHubId) return;
    const ship = state.trucks.find((t) => t.id === state.selectedTruckId);
    const hub = getHub(state.hoveredHubId);
    if (!ship || !hub || hub.type !== "hub") return;

    const alreadyAssigned = state.trucks.some(
      (t) => t.id !== ship.id && t.status === "toHub" && t.targetHubId === hub.id
    );
    const requiredFuel = Math.ceil(estimateTripFuel(ship, hub));
    const isValid =
      ship.status === "idle" &&
      hub.order !== null &&
      !alreadyAssigned &&
      ship.fuel >= requiredFuel;
    const lineColor = isValid ? ship.color : "#ef4444";

    const dx = hub.x - ship.x;
    const dy = hub.y - ship.y;
    const angle = Math.atan2(dy, dx);
    const length = Math.hypot(dx, dy);

    ctx.save();
    ctx.shadowColor = lineColor;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -mapTime * 38;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(hub.x, hub.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;

    if (length > 90) {
      ctx.translate(ship.x + dx * 0.5, ship.y + dy * 0.5);
      ctx.rotate(angle);
      ctx.fillStyle = lineColor;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(hub.x, hub.y);
    ctx.rotate(mapTime * 1.4);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, hub.radius + 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawHubs() {
    for (const hub of state.hubs) {
      const isHovered = hub.id === state.hoveredHubId;

      // Pulsing destination marker ring for active orders
      if (hub.order) {
        const pulse = (mapTime * 0.9 + hub.x * 0.003) % 1;
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.55 * (1 - pulse)).toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, hub.radius + 8 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();

        // Order urgency ring
        const pct = Math.max(0, hub.order.timeLeft / hub.order.maxTime);
        ctx.strokeStyle = pct < 0.35 ? "#ef4444" : "#f5b041";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, hub.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }

      // Port / Depot structure
      ctx.save();
      ctx.translate(hub.x, hub.y);

      // Soft ground shadow
      ctx.fillStyle = "rgba(3, 16, 30, 0.38)";
      ctx.beginPath();
      ctx.arc(2, 3, hub.radius, 0, Math.PI * 2);
      ctx.fill();

      // Concrete harbor pad
      ctx.fillStyle = hub.type === "depot" ? "#1e3a5f" : "#334155";
      ctx.strokeStyle = isHovered ? "#f8fafc" : hub.type === "depot" ? "#38bdf8" : "#94a3b8";
      ctx.lineWidth = isHovered ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, hub.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (hub.type === "depot") {
        // Rotating radar sweep on Central Depot
        const sweepAngle = mapTime * 1.6;
        ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, hub.radius - 4, sweepAngle, sweepAngle + 0.7);
        ctx.closePath();
        ctx.fill();

        // Depot helipad / command ring
        ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, hub.radius - 10, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Harbor warehouse roof
        ctx.fillStyle = hub.order ? "#475569" : "#1e293b";
        ctx.beginPath();
        ctx.roundRect(-13, -10, 26, 20, 3);
        ctx.fill();
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-13, 0);
        ctx.lineTo(13, 0);
        ctx.stroke();
      }

      ctx.restore();

      // Label pill
      ctx.font = "600 13px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      const labelY = hub.y + hub.radius + 26;
      const textW = ctx.measureText(hub.name).width;
      ctx.fillStyle = "rgba(5, 22, 38, 0.76)";
      ctx.beginPath();
      ctx.roundRect(hub.x - textW / 2 - 8, labelY - 12, textW + 16, 18, 6);
      ctx.fill();
      ctx.fillStyle = "#f0f9ff";
      ctx.fillText(hub.name, hub.x, labelY + 1);

      // Reward / Depot text
      if (hub.order) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 13px Segoe UI, system-ui, sans-serif";
        ctx.fillText(`$${hub.order.reward}`, hub.x, hub.y + 5);
      } else if (hub.type === "depot") {
        ctx.fillStyle = "#7dd3fc";
        ctx.font = "700 11px Segoe UI, system-ui, sans-serif";
        ctx.fillText("DEPOT", hub.x, hub.y + 4);
      }
    }
  }

  function drawTrucks() {
    for (const ship of state.trucks) {
      const isSelected = ship.id === state.selectedTruckId;
      const isMoving = ship.status !== "idle";

      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.angle);

      // Selection highlight: pulsing halo + rotating dashed ring
      if (isSelected) {
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
        ctx.beginPath();
        ctx.arc(0, 0, 26 + Math.sin(mapTime * 5) * 2, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(mapTime * 1.8);
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Animated V-wake when sailing
      if (isMoving) {
        ctx.strokeStyle = "rgba(224, 242, 254, 0.42)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-16, -4);
        ctx.lineTo(-34 - Math.sin(mapTime * 12) * 3, -12);
        ctx.moveTo(-16, 4);
        ctx.lineTo(-34 - Math.cos(mapTime * 12) * 3, 12);
        ctx.stroke();
      }

      // Hull shadow
      ctx.fillStyle = "rgba(2, 12, 24, 0.35)";
      ctx.beginPath();
      ctx.moveTo(22, 2);
      ctx.lineTo(8, 12);
      ctx.lineTo(-18, 10);
      ctx.lineTo(-18, -6);
      ctx.lineTo(8, -8);
      ctx.closePath();
      ctx.fill();

      // Rotating stern propeller (spins faster when sailing)
      ctx.save();
      ctx.translate(-21, 0);
      const propSpeed = isMoving ? 18 : 2.5;
      ctx.rotate(mapTime * propSpeed + (ship.x + ship.y) * 0.01);
      ctx.strokeStyle = isMoving ? "#e0f2fe" : "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.stroke();
      ctx.restore();

      // Hull base (pointed bow)
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = ship.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(8, 10);
      ctx.lineTo(-19, 8);
      ctx.lineTo(-19, -8);
      ctx.lineTo(8, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (ship.shipType === "container") {
        // Colorful cargo containers on deck
        const cols = ["#f59e0b", "#38bdf8", "#22c55e", "#f97316"];
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = cols[i];
          ctx.fillRect(-10 + (i % 2) * 9, -6 + Math.floor(i / 2) * 7, 7, 5);
        }
        // Aft bridge
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-16, -5, 5, 10);
      } else if (ship.shipType === "tanker") {
        // Cylindrical deck tanks
        ctx.fillStyle = "#7dd3fc";
        for (const tx of [-5, 3, 11]) {
          ctx.beginPath();
          ctx.arc(tx, 0, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        // Command bridge
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(-16, -5, 5, 10);
      } else {
        // Fast express transport deck
        ctx.fillStyle = ship.color;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(2, 5.5);
        ctx.lineTo(-13, 5.5);
        ctx.lineTo(-13, -5.5);
        ctx.lineTo(2, -5.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(-2, -3.5, 6, 7);
      }

      ctx.restore();

      // Ship ID badge
      ctx.font = "700 10px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(5, 22, 38, 0.78)";
      ctx.beginPath();
      ctx.roundRect(ship.x - 14, ship.y - 28, 28, 13, 4);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(ship.id, ship.x, ship.y - 18);
    }
  }

  function drawPopups() {
    ctx.textAlign = "center";
    ctx.font = "700 16px Segoe UI, system-ui, sans-serif";
    for (const p of state.popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  function handlePointerMove(e) {
    const pt = screenToWorld(e.clientX, e.clientY);
    let hoveredShip = null;
    for (const ship of state.trucks) {
      if (dist(pt.x, pt.y, ship.x, ship.y) <= 26) {
        hoveredShip = ship.id;
        break;
      }
    }
    state.hoveredShipId = hoveredShip;

    let hovered = null;
    for (const hub of state.hubs) {
      if (hub.type === "hub" && dist(pt.x, pt.y, hub.x, hub.y) <= hub.radius + 10) {
        hovered = hub.id;
        break;
      }
    }
    state.hoveredHubId = hovered;
  }

  function handleCanvasClick(e) {
    if (state.screen !== "playing" || state.paused) return;
    const pt = screenToWorld(e.clientX, e.clientY);

    // Allow selecting any ship with the mouse to inspect its speed, fuel, and cargo
    for (const ship of state.trucks) {
      if (dist(pt.x, pt.y, ship.x, ship.y) <= 26) {
        state.selectedTruckId = ship.id;
        if (ship.status === "idle") {
          setStatus(`${ship.id} (${ship.typeLabel}) selected — click a port to dispatch.`);
        } else {
          setStatus(`${ship.id} (${ship.typeLabel}) is currently sailing.`);
        }
        updateShipInfoPanel();
        playTone(440, 0.06, "sine", 0.05);
        return;
      }
    }

    if (state.selectedTruckId) {
      const ship = state.trucks.find((t) => t.id === state.selectedTruckId);
      for (const hub of state.hubs) {
        if (dist(pt.x, pt.y, hub.x, hub.y) <= hub.radius + 10) {
          if (!ship) return;

          // Prevent invalid assignments with clear feedback
          if (hub.type === "depot") {
            setStatus("Invalid assignment: select a destination port, not the Depot.");
            playTone(190, 0.1, "sawtooth", 0.04);
            return;
          }
          if (ship.status !== "idle") {
            setStatus(`${ship.id} is already sailing and cannot be reassigned.`);
            playTone(190, 0.1, "sawtooth", 0.04);
            return;
          }
          const requiredFuel = Math.ceil(estimateTripFuel(ship, hub));
          if (ship.fuel < requiredFuel) {
            setStatus(
              `Insufficient fuel: ${ship.id} needs ${requiredFuel}% (has ${Math.floor(ship.fuel)}%). Wait to refuel.`
            );
            playTone(190, 0.1, "sawtooth", 0.04);
            return;
          }
          if (!hub.order) {
            setStatus(`${hub.name} has no active cargo order.`);
            playTone(190, 0.1, "sawtooth", 0.04);
            return;
          }
          const alreadyAssigned = state.trucks.some(
            (t) => t.id !== ship.id && t.status === "toHub" && t.targetHubId === hub.id
          );
          if (alreadyAssigned) {
            setStatus(`Another ship is already assigned to ${hub.name}.`);
            playTone(190, 0.1, "sawtooth", 0.04);
            return;
          }

          ship.targetHubId = hub.id;
          ship.cargoLoad = ship.cargoCapacity;
          ship.status = "toHub";
          state.popups.push({
            x: ship.x,
            y: ship.y - 32,
            text: `Loaded ${ship.cargoCapacity}/${ship.cargoCapacity}`,
            color: "#38bdf8",
            life: 1.0,
          });
          setStatus(`${ship.id} picked up ${ship.cargoName} → heading to ${hub.name}.`);
          updateShipInfoPanel();
          playTone(580, 0.09, "triangle", 0.05);
          return;
        }
      }

      state.selectedTruckId = null;
      updateShipInfoPanel();
      setStatus("Select a ship to dispatch.");
    }
  }

  function togglePause() {
    if (state.screen !== "playing") return;
    state.paused = !state.paused;
    pauseOverlay.classList.toggle("hidden", !state.paused);
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    playTone(state.paused ? 300 : 480, 0.07, "sine", 0.04);
  }

  // Navigation & UI events
  playBtn.addEventListener("click", () => {
    startOceanAmbience();
    playTone(520, 0.09, "triangle", 0.06);
    navigateTo("playing");
  });

  instructionsPlayBtn.addEventListener("click", () => {
    playTone(520, 0.09, "triangle", 0.06);
    navigateTo("playing");
  });

  instructionsBtn.addEventListener("click", () => {
    playTone(420, 0.06, "sine", 0.04);
    navigateTo("instructions");
  });

  backToMenuBtn.addEventListener("click", () => {
    playTone(360, 0.06, "sine", 0.04);
    navigateTo("menu");
  });

  menuBtn.addEventListener("click", () => {
    playTone(360, 0.06, "sine", 0.04);
    navigateTo("menu");
  });

  pauseMenuBtn.addEventListener("click", () => {
    playTone(360, 0.06, "sine", 0.04);
    navigateTo("menu");
  });

  function restartGame(level = state.level) {
    initWorld(level);
    state.paused = false;
    pauseOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    pauseBtn.textContent = "Pause";
    navigateTo("playing");
    setStatus(
      level >= 2
        ? "Level 2: Stormy Ocean — 3 ships, 5 ports, narrow routes!"
        : "Shift restarted — select a ship to dispatch."
    );
    playTone(400, 0.08, "triangle", 0.05);
  }

  soundBtn.addEventListener("click", toggleSound);
  hudSoundBtn.addEventListener("click", toggleSound);
  pauseBtn.addEventListener("click", togglePause);
  resumeBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", () => restartGame(state.level));
  gameOverContinueBtn.addEventListener("click", () => restartGame(state.level + 1));
  gameOverRestartBtn.addEventListener("click", () => restartGame(state.level));
  gameOverMenuBtn.addEventListener("click", () => {
    playTone(360, 0.06, "sine", 0.04);
    navigateTo("menu");
  });
  resetBtn.addEventListener("click", () => restartGame(state.level));

  canvas.addEventListener("mousemove", handlePointerMove);
  canvas.addEventListener("click", handleCanvasClick);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && state.screen === "playing") {
      e.preventDefault();
      togglePause();
    } else if (e.code === "Escape") {
      if (state.screen === "instructions") {
        navigateTo("menu");
      } else {
        state.selectedTruckId = null;
        if (state.screen === "playing") setStatus("Select a truck to dispatch.");
      }
    }
  });

  window.addEventListener("resize", resizeCanvas);

  let lastTime = 0;
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    if (state.screen === "menu") {
      renderOcean(dt);
    }

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  initWorld();
  updateSoundButtons();
  navigateTo("menu");
  resizeCanvas();
  requestAnimationFrame(loop);
})();
