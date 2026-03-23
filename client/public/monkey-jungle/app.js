/* ── SYMBOL ASSETS ──────────────────────────────── */
const SYMBOL_ASSETS = {
  wild:    "assets/monkey-wild.png",
  banana:  "assets/banana-bonus.png",
  parrot:  "assets/parrot.png",
  jaguar:  "assets/jaguar.png",
  idol:    "assets/idol.png",
  flower:  "assets/flower.png",
  coconut: "assets/coconut.png",
  scatter: "assets/scatter.png"
};

const SYMBOL_EMOJI = {
  wild:"🐒", banana:"🍌", parrot:"🦜",
  jaguar:"🐆", idol:"🗿", flower:"🌺",
  coconut:"🥥", scatter:"⭐"
};

const SPIN_KEYS = Object.keys(SYMBOL_ASSETS);

/* ── CHEST ASSETS ───────────────────────────────── */
const CHEST_ASSETS = {
  closed1: "assets/chest1.png",
  closed2: "assets/chest2.png",
  closed3: "assets/chest3.png",
  open:    "assets/chest-open.png"
};

const CHEST_VARIANTS = ["closed1","closed2","closed3"];

/* ── STATE ──────────────────────────────────────── */
let sessionId  = null;
let spinning   = false;
let bananaMeter = 0;
const BANANA_MAX = 12;

/* ── AUDIO ──────────────────────────────────────── */
const sounds = {};
let audioReady = false;

function loadSounds() {
  const files = {
    spin:    "assets/spin.mp3",
    win:     "assets/win.mp3",
    jackpot: "assets/jackpot.mp3",
    jungle:  "assets/jungle.mp3"
  };
  for (const [k, src] of Object.entries(files)) {
    const a = new Audio(src);
    a.preload = "auto";
    sounds[k] = a;
  }
  sounds.jungle.loop   = true;
  sounds.jungle.volume = 0.25;
  audioReady = true;
}

function playSound(name, restart = true) {
  if (!audioReady) return;
  try {
    const s = sounds[name];
    if (!s) return;
    if (restart) s.currentTime = 0;
    s.play().catch(() => {});
  } catch (_) {}
}

/* ── DOM ────────────────────────────────────────── */
const reelsEl    = document.getElementById("reels");
const balanceEl  = document.getElementById("balance");
const betEl      = document.getElementById("bet");
const freeEl     = document.getElementById("free");
const fillEl     = document.getElementById("fill");
const meterCount = document.getElementById("meter-count");
const messageEl  = document.getElementById("message");
const winDisplay = document.getElementById("win-display");
const winAmount  = document.getElementById("win-amount");
const spinBtn    = document.getElementById("spin-btn");

/* ── INTRO / NAV ────────────────────────────────── */
function startGame() {
  document.getElementById("intro").classList.add("hidden");
  document.getElementById("game").classList.remove("hidden");
  loadSounds();
  sounds.jungle.play().catch(() => {});
  buildBoard();
  initSession();
}

function goLobby() {
  if (audioReady && sounds.jungle) sounds.jungle.pause();
  window.location.href = "/";
}

/* ── REEL ENGINE CONSTANTS ───────────────────────── */
// These are recalculated per-spin once cell height is known:
//   cellH       = reel.offsetHeight / NUM_ROWS
//   SPIN_START_Y = RAND_COUNT * cellH  (strip starts here → randoms visible)
//   DECEL_BUFFER = 4 * cellH           (snap target during stop)
//   BOUNCE       = round(cellH * 0.25) (overshoot for mechanical feel)
const NUM_ROWS   = 5;
const RAND_COUNT = 20;
const MAX_SPEED  = 30;   // px/frame ≈ 1800 px/s @ 60fps
const ACCEL_MS   = 220;  // ease-in ramp duration
const MAX_BLUR   = 8;    // px blur at full speed
const DECEL_DUR  = 700;  // ms for stop animation

// Per-column state — populated by initReelStrips()
const reelState = [];

/* ── BOARD ──────────────────────────────────────── */
function buildBoard() {
  reelsEl.innerHTML = "";
  reelState.length = 0;

  for (let col = 0; col < 6; col++) {
    const reel = document.createElement("div");
    reel.className = "reel";
    reel.dataset.col = col;

    const strip = document.createElement("div");
    strip.className = "reel-strip";
    reel.appendChild(strip);
    reelsEl.appendChild(reel);
  }

  // Wait 2 frames for CSS layout, then measure and build strips
  requestAnimationFrame(() => requestAnimationFrame(initReelStrips));
}

function randKey() {
  return SPIN_KEYS[Math.floor(Math.random() * SPIN_KEYS.length)];
}

function makeSymImg(key) {
  const img = document.createElement("img");
  img.className = "symbol-image";
  img.src = SYMBOL_ASSETS[key] || SYMBOL_ASSETS.banana;
  img.alt = key;
  return img;
}

function initReelStrips() {
  const reelEls = Array.from(reelsEl.querySelectorAll(".reel"));
  if (!reelEls.length || !reelEls[0].offsetHeight) {
    requestAnimationFrame(initReelStrips);
    return;
  }

  const cellH      = Math.floor(reelEls[0].offsetHeight / NUM_ROWS);
  const spinStartY = RAND_COUNT * cellH;

  reelEls.forEach((reel, col) => {
    const strip = reel.querySelector(".reel-strip");
    strip.innerHTML = "";

    const finalCells = [];
    const randCells  = [];

    // Finals at TOP of strip (visible when y=0)
    for (let row = 0; row < NUM_ROWS; row++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.col = col;
      cell.dataset.row = row;
      cell.style.height = cellH + "px";
      cell.appendChild(makeSymImg(randKey()));
      strip.appendChild(cell);
      finalCells.push(cell);
    }

    // Randoms BELOW finals (cycled through during spin)
    for (let i = 0; i < RAND_COUNT; i++) {
      const cell = document.createElement("div");
      cell.className = "rand-cell";
      cell.style.height = cellH + "px";
      cell.appendChild(makeSymImg(randKey()));
      strip.appendChild(cell);
      randCells.push(cell);
    }

    // Start with randoms visible (finals above the viewport)
    strip.style.transform = `translateY(${-spinStartY}px)`;

    reelState[col] = {
      reel, strip, finalCells, randCells,
      cellH, spinStartY,
      y: spinStartY,
      rafId: null,
      phase: "idle",  // idle | spinning | stopping
    };
  });
}

function getCell(col, row) {
  return reelsEl.querySelector(`.cell[data-col="${col}"][data-row="${row}"]`);
}

/* ── RENDER SYMBOL ──────────────────────────────── */
function renderSymbol(cell, symbolKey, fallbackText) {
  const h = cell.style.height;   // preserve inline height set by strip
  cell.className = "cell";
  if (h) cell.style.height = h;
  if (symbolKey === "wild")    cell.classList.add("wild");
  if (symbolKey === "scatter") cell.classList.add("scatter");
  cell.innerHTML = "";

  const img = makeSymImg(symbolKey);
  img.onerror = () => {
    cell.innerHTML = `<span class="symbol-fallback">${fallbackText || SYMBOL_EMOJI[symbolKey] || "?"}</span>`;
  };
  cell.appendChild(img);
}

/* ── RENDER GRID ────────────────────────────────── */
function renderGrid(grid, highlights = []) {
  for (let col = 0; col < grid.length; col++) {
    for (let row = 0; row < grid[col].length; row++) {
      const cell = getCell(col, row);
      if (!cell) continue;
      const sym = grid[col][row];
      renderSymbol(cell, sym.key, sym.icon);

      const hit = highlights.some(h => h.col === col && h.row === row);
      if (hit) {
        cell.classList.add("flash");
        cell.addEventListener("animationend", () => cell.classList.remove("flash"), { once: true });
      }
    }
  }
}

/* ── SPIN ANIMATION ─────────────────────────────── */
// Mirrors the Cool Cats engine:
//   1. Spin: strip scrolls down at MAX_SPEED, loops at y=0, blur=MAX_BLUR
//   2. Stop: while still blurred, SNAP strip to DECEL_BUFFER above landing (invisible).
//            Then time-based ease-out: DECEL_BUFFER→-BOUNCE→0 over DECEL_DUR ms.
//            Blur fades out quadratically so symbols sharpen as reel slows.

function startColumnSpin(col, finalGrid) {
  const s = reelState[col];
  if (!s) return;

  const { strip, randCells, finalCells, cellH, spinStartY } = s;
  const DECEL_BUFFER = 4 * cellH;
  const BOUNCE       = Math.round(cellH * 0.25);

  // Pre-load the final symbols into the TOP cells (they won't be visible yet)
  if (finalGrid && finalGrid[col]) {
    finalGrid[col].forEach((sym, row) => {
      if (finalCells[row] && sym) renderSymbol(finalCells[row], sym.key, sym.icon);
    });
  }

  // Helpers — write directly to DOM, no React overhead
  function applyY(y) {
    s.y = y;
    strip.style.transform = `translateY(${-y}px)`;
  }
  function applyBlur(px) {
    s.reel.style.filter = px > 0.3 ? `blur(${px.toFixed(1)}px)` : "";
  }
  function cancelRaf() {
    if (s.rafId !== null) { cancelAnimationFrame(s.rafId); s.rafId = null; }
  }

  // Start spin
  s.phase = "spinning";
  applyBlur(MAX_BLUR);
  applyY(spinStartY);

  const spinStart = performance.now();

  const tick = (now) => {
    if (s.phase !== "spinning") return;

    const elapsed = now - spinStart;
    const t       = Math.min(elapsed / ACCEL_MS, 1);
    const speed   = MAX_SPEED * (t < 1 ? t * t : 1);  // ease-in-quad ramp

    let nextY = s.y - speed;
    if (nextY <= 0) {
      // Loop: shuffle randoms, reset strip position (blur hides the jump)
      randCells.forEach(c => {
        const img = c.querySelector("img");
        if (img) img.src = SYMBOL_ASSETS[randKey()] || SYMBOL_ASSETS.banana;
      });
      nextY = spinStartY;
    }

    applyY(nextY);
    s.rafId = requestAnimationFrame(tick);
  };

  s.rafId = requestAnimationFrame(tick);

  // Return a stop() function
  return function stop() {
    if (s.phase !== "spinning") return;
    s.phase = "stopping";
    cancelRaf();

    // SNAP to DECEL_BUFFER while still blurred — user can't see the jump
    applyY(DECEL_BUFFER);
    applyBlur(MAX_BLUR);

    const startTime = performance.now();

    const decel = (now) => {
      if (s.phase !== "stopping") return;

      const t = Math.min((now - startTime) / DECEL_DUR, 1);

      let y;
      if (t < 0.75) {
        // Phase 1: ease-out-cubic  DECEL_BUFFER → -BOUNCE
        const t1    = t / 0.75;
        const eased = 1 - Math.pow(1 - t1, 3);
        y = DECEL_BUFFER + (-BOUNCE - DECEL_BUFFER) * eased;
      } else {
        // Phase 2: ease-out-quad  -BOUNCE → 0  (spring-back)
        const t2    = (t - 0.75) / 0.25;
        const eased = 1 - Math.pow(1 - t2, 2);
        y = -BOUNCE + BOUNCE * eased;
      }

      applyY(y);
      applyBlur(MAX_BLUR * Math.pow(1 - t, 2));

      if (t < 1) {
        s.rafId = requestAnimationFrame(decel);
      } else {
        applyY(0);
        applyBlur(0);
        s.phase = "idle";
      }
    };

    s.rafId = requestAnimationFrame(decel);
  };
}

async function animateSpin(finalGrid, highlights) {
  playSound("spin");

  const BASE_DELAY = 700;   // first column stops after 700ms
  const COL_STEP   = 180;   // each subsequent column stops 180ms later

  // Start all columns spinning simultaneously
  const stopFns = reelState.map((_, col) => startColumnSpin(col, finalGrid));

  // Schedule column stops left → right
  const stopTimes = stopFns.map((_, col) => BASE_DELAY + col * COL_STEP);
  const stopPromises = stopFns.map((stopFn, col) =>
    new Promise(resolve => {
      setTimeout(() => {
        if (stopFn) stopFn();
        // Wait until this column's decel animation finishes
        const waitIdle = () => {
          if (!reelState[col] || reelState[col].phase === "idle") return resolve();
          requestAnimationFrame(waitIdle);
        };
        requestAnimationFrame(waitIdle);
      }, stopTimes[col]);
    })
  );

  await Promise.all(stopPromises);

  // Apply win highlights
  for (let col = 0; col < finalGrid.length; col++) {
    if (!finalGrid[col]) continue;
    for (let row = 0; row < finalGrid[col].length; row++) {
      const cell = getCell(col, row);
      if (!cell) continue;
      if (highlights.some(h => h.col === col && h.row === row)) {
        cell.classList.add("flash");
        cell.addEventListener("animationend", () => cell.classList.remove("flash"), { once: true });
      }
    }
  }
}

/* ── UI ─────────────────────────────────────────── */
function updateStats(state) {
  balanceEl.textContent = state.balance;
  betEl.textContent     = state.bet;
  freeEl.textContent    = state.freeSpins;
  bananaMeter = Math.min(state.bananaMeter || 0, BANANA_MAX);
  fillEl.style.width    = `${(bananaMeter / BANANA_MAX) * 100}%`;
  meterCount.textContent = `${bananaMeter} / ${BANANA_MAX}`;
}

function showWin(amount) {
  if (!amount || amount <= 0) { winDisplay.classList.add("hidden"); return; }
  winAmount.textContent = amount;
  winDisplay.classList.remove("hidden");
  setTimeout(() => winDisplay.classList.add("hidden"), 2600);
}

function setMessage(text) { messageEl.textContent = text; }

/* ── API ────────────────────────────────────────── */
async function api(url, options = {}) {
  const res  = await fetch(url, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

async function initSession() {
  try {
    const state = await api("/api/mj/session", { method: "POST" });
    sessionId = state.id;
    updateStats(state);
    setMessage("Welcome to Monkey Jungle! Press SPIN to play.");
  } catch (err) {
    setMessage("Connection error — please refresh.");
  }
}

async function changeBet(delta) {
  if (spinning || !sessionId) return;
  try {
    const state = await api(`/api/mj/bet/${sessionId}`, {
      method: "POST",
      body: JSON.stringify({ direction: delta > 0 ? "up" : "down" })
    });
    updateStats(state);
  } catch (_) {}
}

async function doSpin() {
  if (spinning || !sessionId) return;
  spinning = true;
  spinBtn.disabled = true;
  winDisplay.classList.add("hidden");
  setMessage("Spinning through the jungle…");

  try {
    const data   = await api(`/api/mj/spin/${sessionId}`, { method: "POST" });
    const result = data.result;
    const highlights = [
      ...(result.winningPositions || []),
      ...(result.swingWild ? result.swingWild.positions || [] : [])
    ];

    await animateSpin(result.grid, highlights);
    updateStats(data.state);
    setMessage(result.message || "");

    const winVal = data.state.lastWin || 0;
    if (winVal > 0) {
      showWin(winVal);
      const isJackpot = (result.message || "").toLowerCase().includes("jackpot");
      playSound(isJackpot ? "jackpot" : "win");
    }

    // Trigger banana bonus if scatter hit 3+
    if ((result.scatters || 0) >= 3 || (result.message || "").toLowerCase().includes("bonus")) {
      setTimeout(openBonus, 800);
    }
  } catch (err) {
    setMessage(err.message || "Spin error.");
  } finally {
    spinning = false;
    spinBtn.disabled = false;
  }
}

/* ── BONUS GAME ─────────────────────────────────── */
let bonusPrizes = [];
let bonusRevealed = 0;

function openBonus() {
  bonusPrizes = [];
  bonusRevealed = 0;

  // Generate 6 prizes (one big, rest smaller)
  const bet = parseInt(betEl.textContent) || 25;
  for (let i = 0; i < 6; i++) {
    const mult = i === 0
      ? Math.floor(8 + Math.random() * 20)
      : Math.floor(1 + Math.random() * 7);
    bonusPrizes.push(bet * mult);
  }
  bonusPrizes.sort(() => Math.random() - 0.5);

  buildBonusGrid();
  document.getElementById("bonus-overlay").classList.remove("hidden");
  document.getElementById("bonus-result").classList.add("hidden");
  document.getElementById("bonus-close").classList.add("hidden");
}

function buildBonusGrid() {
  const bonusGrid = document.getElementById("bonusGrid");
  bonusGrid.innerHTML = "";

  for (let i = 0; i < 6; i++) {
    const variant = CHEST_VARIANTS[i % CHEST_VARIANTS.length];
    const btn = document.createElement("button");
    btn.className = "bonus-chest";
    btn.dataset.index = i;
    btn.innerHTML = `<img src="${CHEST_ASSETS[variant]}" alt="Chest ${i+1}">`;
    btn.addEventListener("click", () => revealChest(btn, i));
    bonusGrid.appendChild(btn);
  }
}

function revealChest(btn, index) {
  if (bonusRevealed >= 3) return;

  const prize = bonusPrizes[index];
  bonusRevealed++;

  // Swap image to open chest
  btn.querySelector("img").src = CHEST_ASSETS.open;
  btn.disabled = true;

  // Show prize label
  const label = document.createElement("div");
  label.style.cssText = "color:#ffd700;font-weight:900;font-size:0.85rem;margin-top:4px;";
  label.textContent = `+${prize}`;
  btn.parentNode.insertBefore(label, btn.nextSibling);
  btn.insertAdjacentElement("afterend", label);

  if (bonusRevealed >= 3) {
    const total = bonusPrizes
      .slice()
      .sort((a, b) => b - a)
      .slice(0, 3)
      .reduce((s, v) => s + v, 0);

    const resultEl = document.getElementById("bonus-result");
    resultEl.textContent = `🎉 Bonus Total: +${total} coins!`;
    resultEl.classList.remove("hidden");
    document.getElementById("bonus-close").classList.remove("hidden");

    // Add to balance display optimistically
    const cur = parseInt(balanceEl.textContent) || 0;
    balanceEl.textContent = cur + total;

    playSound("jackpot");
  }
}

function closeBonus() {
  document.getElementById("bonus-overlay").classList.add("hidden");
}
