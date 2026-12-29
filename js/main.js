(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const creditsEl = document.getElementById("creditsValue");
  const deliveriesEl = document.getElementById("deliveriesValue");
  const fleetEl = document.getElementById("fleetValue");
  const ordersEl = document.getElementById("ordersValue");
  const statusEl = document.getElementById("statusText");

  const startOverlay = document.getElementById("startOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const startBtn = document.getElementById("startBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const resetBtn = document.getElementById("resetBtn");

  // Logical coordinate system (scaled cleanly to any viewport)
  const WORLD_W = 1200;
  const WORLD_H = 700;

  let view = { scale: 1, offsetX: 0, offsetY: 0, width: 0, height: 0 };

  const state = {
    started: false,
    paused: false,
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

    // Seed two initial orders so the screen is immediately playable
    spawnOrder();
    spawnOrder();
    updateHud();
    setStatus("Select a truck to dispatch.");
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
    if (!state.started || state.paused) return;

    // Spawn orders periodically
    state.orderTimer -= dt;
    if (state.orderTimer <= 0) {
      spawnOrder();
      state.orderTimer = 4.2;
    }

    // Update order countdowns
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
      }
    }

    // Update trucks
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

    // Update floating popups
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

    // Background grid
    ctx.fillStyle = "#0b1220";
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
    ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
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

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = "#334155";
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

      // Order urgency ring
      if (hub.order) {
        const pct = Math.max(0, hub.order.timeLeft / hub.order.maxTime);
        ctx.strokeStyle = pct < 0.35 ? "#ef4444" : "#f59e0b";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(hub.x, hub.y, hub.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }

      // Base circle
      ctx.fillStyle = hub.type === "depot" ? "#1e3a5f" : "#1e293b";
      ctx.strokeStyle = isHovered ? "#f8fafc" : hub.type === "depot" ? "#38bdf8" : "#64748b";
      ctx.lineWidth = isHovered ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, hub.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 14px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(hub.name, hub.x, hub.y + hub.radius + 24);

      // Reward badge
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

      // Truck body
      ctx.fillStyle = truck.color;
      ctx.beginPath();
      ctx.roundRect(-14, -9, 28, 18, 4);
      ctx.fill();

      // Windshield
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(5, -6, 6, 12);

      ctx.restore();

      // ID label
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
    if (!state.started || state.paused) return;
    const pt = screenToWorld(e.clientX, e.clientY);

    // 1. Check if user clicked an idle truck to select it
    for (const truck of state.trucks) {
      if (truck.status === "idle" && dist(pt.x, pt.y, truck.x, truck.y) <= 24) {
        state.selectedTruckId = truck.id;
        setStatus(`${truck.id} selected — click a hub to dispatch.`);
        return;
      }
    }

    // 2. If a truck is selected, check if user clicked a destination hub
    if (state.selectedTruckId) {
      const truck = state.trucks.find((t) => t.id === state.selectedTruckId);
      for (const hub of state.hubs) {
        if (hub.type === "hub" && dist(pt.x, pt.y, hub.x, hub.y) <= hub.radius + 10) {
          if (truck && truck.status === "idle") {
            truck.targetHubId = hub.id;
            truck.status = "toHub";
            state.selectedTruckId = null;
            setStatus(`${truck.id} dispatched to ${hub.name}.`);
          }
          return;
        }
      }

      // Clicking empty space deselects
      state.selectedTruckId = null;
      setStatus("Select a truck to dispatch.");
    }
  }

  function togglePause() {
    if (!state.started) return;
    state.paused = !state.paused;
    pauseOverlay.classList.toggle("hidden", !state.paused);
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  }

  // Wire UI events
  startBtn.addEventListener("click", () => {
    state.started = true;
    state.paused = false;
    startOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    pauseBtn.textContent = "Pause";
    setStatus("Select a truck to dispatch.");
  });

  pauseBtn.addEventListener("click", togglePause);
  resumeBtn.addEventListener("click", togglePause);

  resetBtn.addEventListener("click", () => {
    initWorld();
    state.paused = false;
    pauseOverlay.classList.add("hidden");
    pauseBtn.textContent = "Pause";
  });

  canvas.addEventListener("mousemove", handlePointerMove);
  canvas.addEventListener("click", handleCanvasClick);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      togglePause();
    } else if (e.code === "Escape") {
      state.selectedTruckId = null;
      setStatus("Select a truck to dispatch.");
    }
  });

  window.addEventListener("resize", resizeCanvas);

  // Main game loop
  let lastTime = 0;
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  initWorld();
  resizeCanvas();
  requestAnimationFrame(loop);
})();
