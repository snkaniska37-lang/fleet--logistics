(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const oceanCanvas = document.getElementById("oceanCanvas");
  const oceanCtx = oceanCanvas.getContext("2d");

  const creditsEl = document.getElementById("creditsValue");
  const deliveriesEl = document.getElementById("deliveriesValue");
  const fleetEl = document.getElementById("fleetValue");
  const ordersEl = document.getElementById("ordersValue");
  const statusEl = document.getElementById("statusText");

  const mainMenu = document.getElementById("mainMenu");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");

  const playBtn = document.getElementById("playBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const soundBtn = document.getElementById("soundBtn");
  const hudSoundBtn = document.getElementById("hudSoundBtn");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  const instructionsPlayBtn = document.getElementById("instructionsPlayBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const resetBtn = document.getElementById("resetBtn");
  const menuBtn = document.getElementById("menuBtn");

  // Logical coordinate system (scaled cleanly to any viewport)
  const WORLD_W = 1200;
  const WORLD_H = 700;

  let view = { scale: 1, offsetX: 0, offsetY: 0, width: 0, height: 0 };
  let oceanView = { width: 0, height: 0, time: 0 };

  const state = {
    screen: "menu", // "menu" | "instructions" | "playing"
    paused: false,
    soundOn: true,
    credits: 0,
    deliveries: 0,
    selectedTruckId: null,
    hoveredHubId: null,
    orderTimer: 0,
    hubs: [],
    roads: [],
    trucks: [],
    popups: [],
  };

  // Lightweight Web Audio UI & dispatch sound effects
  let audioCtx = null;
  function playTone(freq, duration = 0.08, type = "sine", gainVal = 0.05) {
    if (!state.soundOn) return;
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function updateSoundButtons() {
    const label = `Sound: ${state.soundOn ? "ON" : "OFF"}`;
    soundBtn.textContent = label;
    hudSoundBtn.textContent = label;
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    updateSoundButtons();
    if (state.soundOn) playTone(520, 0.09, "triangle", 0.06);
  }

  function navigateTo(screen) {
    state.screen = screen;
    mainMenu.classList.toggle("hidden", screen !== "menu");
    instructionsOverlay.classList.toggle("hidden", screen !== "instructions");

    if (screen !== "playing") {
      state.paused = false;
      pauseOverlay.classList.add("hidden");
      pauseBtn.textContent = "Pause";
    }

    if (screen === "playing") {
      setStatus("Select a truck to dispatch.");
    } else if (screen === "instructions") {
      setStatus("Review command instructions.");
    } else {
      setStatus("Main Menu — click Play to begin your shift.");
    }
  }

  function initWorld() {
    state.credits = 0;
    state.deliveries = 0;
    state.selectedTruckId = null;
    state.hoveredHubId = null;
    state.orderTimer = 1.2;
    state.popups = [];

    state.hubs = [
      { id: "depot", name: "Central Depot", x: 600, y: 350, type: "depot", radius: 34, order: null },
      { id: "north", name: "North Port", x: 600, y: 120, type: "hub", radius: 26, order: null },
      { id: "west", name: "West Mill", x: 200, y: 270, type: "hub", radius: 26, order: null },
      { id: "east", name: "East Yard", x: 1000, y: 260, type: "hub", radius: 26, order: null },
      { id: "sw", name: "South Dock", x: 320, y: 560, type: "hub", radius: 26, order: null },
      { id: "se", name: "Harbor Gate", x: 890, y: 550, type: "hub", radius: 26, order: null },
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
      createTruck("T-1", 566, 360, "#f59e0b"),
      createTruck("T-2", 600, 392, "#38bdf8"),
      createTruck("T-3", 634, 360, "#22c55e"),
    ];

    spawnOrder();
    spawnOrder();
    updateHud();
  }

  function createTruck(id, x, y, color) {
    return {
      id,
      x,
      y,
      homeX: x,
      homeY: y,
      angle: 0,
      speed: 220,
      color,
      status: "idle", // "idle" | "toHub" | "returning"
      targetHubId: null,
    };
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

  function updateHud() {
    const activeCount = state.trucks.filter((t) => t.status !== "idle").length;
    const pendingOrders = state.hubs.filter((h) => h.order !== null).length;

    creditsEl.textContent = `$${state.credits}`;
    deliveriesEl.textContent = `${state.deliveries}`;
    fleetEl.textContent = `${activeCount} / ${state.trucks.length}`;
    ordersEl.textContent = `${pendingOrders}`;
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

  function moveToward(entity, tx, ty, maxStep) {
    const dx = tx - entity.x;
    const dy = ty - entity.y;
    const d = Math.hypot(dx, dy);

    if (d <= maxStep || d < 0.001) {
      entity.x = tx;
      entity.y = ty;
      return true;
    }

    entity.angle = Math.atan2(dy, dx);
    entity.x += (dx / d) * maxStep;
    entity.y += (dy / d) * maxStep;
    return false;
  }

  function update(dt) {
    if (state.screen !== "playing" || state.paused) return;

    state.orderTimer -= dt;
    if (state.orderTimer <= 0) {
      spawnOrder();
      state.orderTimer = 4.2;
    }

    for (const hub of state.hubs) {
      if (!hub.order) continue;
      hub.order.timeLeft -= dt;
      if (hub.order.timeLeft <= 0) {
        hub.order = null;
        state.popups.push({
          x: hub.x,
          y: hub.y - 36,
          text: "Expired",
          color: "#ef4444",
          life: 1.1,
        });
        playTone(180, 0.18, "sawtooth", 0.04);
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
        const arrived = moveToward(truck, target.x, target.y, truck.speed * dt);
        if (arrived) {
          if (target.order) {
            const reward = target.order.reward;
            state.credits += reward;
            state.deliveries += 1;
            target.order = null;
            state.popups.push({
              x: target.x,
              y: target.y - 36,
              text: `+$${reward}`,
              color: "#22c55e",
              life: 1.2,
            });
            playTone(660, 0.11, "triangle", 0.06);
          }
          truck.targetHubId = depot.id;
          truck.status = "returning";
        }
      } else if (truck.status === "returning") {
        const arrived = moveToward(truck, truck.homeX, truck.homeY, truck.speed * dt);
        if (arrived) {
          truck.status = "idle";
          truck.targetHubId = null;
          truck.angle = 0;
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

    ctx.fillStyle = "#081526";
    ctx.fillRect(0, 0, view.width, view.height);

    ctx.save();
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);

    drawGrid();
    drawRoads();
    drawSelectionRoute();
    drawHubs();
    drawTrucks();
    drawPopups();

    ctx.restore();
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(125, 211, 252, 0.06)";
    ctx.lineWidth = 1;
    const step = 60;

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
  }

  function drawRoads() {
    ctx.lineCap = "round";
    for (const [aId, bId] of state.roads) {
      const a = getHub(aId);
      const b = getHub(bId);
      if (!a || !b) continue;

      ctx.strokeStyle = "#162d49";
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = "#2b4d75";
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawSelectionRoute() {
    if (!state.selectedTruckId || !state.hoveredHubId) return;
    const truck = state.trucks.find((t) => t.id === state.selectedTruckId);
    const hub = getHub(state.hoveredHubId);
    if (!truck || !hub || hub.type !== "hub") return;

    ctx.strokeStyle = truck.color;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(truck.x, truck.y);
    ctx.lineTo(hub.x, hub.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawHubs() {
    for (const hub of state.hubs) {
      const isHovered = hub.id === state.hoveredHubId;

      if (hub.order) {
        const pct = Math.max(0, hub.order.timeLeft / hub.order.maxTime);
        ctx.strokeStyle = pct < 0.35 ? "#ef4444" : "#f5b041";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, hub.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }

      ctx.fillStyle = hub.type === "depot" ? "#163a5f" : "#122844";
      ctx.strokeStyle = isHovered ? "#f8fafc" : hub.type === "depot" ? "#38bdf8" : "#5b82ab";
      ctx.lineWidth = isHovered ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, hub.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#e6f1ff";
      ctx.font = "600 14px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(hub.name, hub.x, hub.y + hub.radius + 24);

      if (hub.order) {
        ctx.fillStyle = "#fbbf24";
        ctx.font = "700 13px Segoe UI, system-ui, sans-serif";
        ctx.fillText(`$${hub.order.reward}`, hub.x, hub.y + 5);
      } else if (hub.type === "depot") {
        ctx.fillStyle = "#7dd3fc";
        ctx.font = "700 12px Segoe UI, system-ui, sans-serif";
        ctx.fillText("DEPOT", hub.x, hub.y + 5);
      }
    }
  }

  function drawTrucks() {
    for (const truck of state.trucks) {
      const isSelected = truck.id === state.selectedTruckId;

      ctx.save();
      ctx.translate(truck.x, truck.y);
      ctx.rotate(truck.angle);

      if (isSelected) {
        ctx.strokeStyle = "#f8fafc";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = truck.color;
      ctx.beginPath();
      ctx.roundRect(-14, -9, 28, 18, 4);
      ctx.fill();

      ctx.fillStyle = "#071322";
      ctx.fillRect(5, -6, 6, 12);

      ctx.restore();

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 11px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(truck.id, truck.x, truck.y - 18);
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

    for (const truck of state.trucks) {
      if (truck.status === "idle" && dist(pt.x, pt.y, truck.x, truck.y) <= 24) {
        state.selectedTruckId = truck.id;
        setStatus(`${truck.id} selected — click a hub to dispatch.`);
        playTone(440, 0.06, "sine", 0.05);
        return;
      }
    }

    if (state.selectedTruckId) {
      const truck = state.trucks.find((t) => t.id === state.selectedTruckId);
      for (const hub of state.hubs) {
        if (hub.type === "hub" && dist(pt.x, pt.y, hub.x, hub.y) <= hub.radius + 10) {
          if (truck && truck.status === "idle") {
            truck.targetHubId = hub.id;
            truck.status = "toHub";
            state.selectedTruckId = null;
            setStatus(`${truck.id} dispatched to ${hub.name}.`);
            playTone(580, 0.09, "triangle", 0.05);
          }
          return;
        }
      }

      state.selectedTruckId = null;
      setStatus("Select a truck to dispatch.");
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

  soundBtn.addEventListener("click", toggleSound);
  hudSoundBtn.addEventListener("click", toggleSound);
  pauseBtn.addEventListener("click", togglePause);
  resumeBtn.addEventListener("click", togglePause);

  resetBtn.addEventListener("click", () => {
    initWorld();
    state.paused = false;
    pauseOverlay.classList.add("hidden");
    pauseBtn.textContent = "Pause";
    setStatus("Shift reset — select a truck to dispatch.");
    playTone(400, 0.08, "triangle", 0.05);
  });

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
