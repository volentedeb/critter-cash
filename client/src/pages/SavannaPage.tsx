import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCoins, readCoins } from "@/hooks/use-coins";
import { BigWinOverlay, getBigWinLevel, type WinLevel } from "@/components/BigWinOverlay";
import { savannaSounds } from "@/lib/savannaSounds";
import heroImg from "@assets/generated_images/savanna/hero-scene.png";
import lionBonusImg from "@assets/5E5F0E25-9FDA-4319-9CD2-1AA7B4B66D66_1773760182594.png";
import imgLion from "@assets/generated_images/savanna/lion.png";
import imgElephant from "@assets/generated_images/savanna/elephant.png";
import imgBuffalo from "@assets/generated_images/savanna/buffalo.png";
import imgGiraffe from "@assets/generated_images/savanna/giraffe.png";
import imgDrum from "@assets/generated_images/savanna/drum.png";
import imgTrophy from "@assets/generated_images/savanna/trophy.png";
import imgGems from "@assets/generated_images/savanna/gems.png";
import "./SavannaPage.css";
import "@/components/InfoPanels.css";

// ── constants ─────────────────────────────────────────────────
type SymbolKey = "lion" | "elephant" | "buffalo" | "giraffe" | "drum" | "trophy" | "gems";

const SYMBOL_IMGS: Record<SymbolKey, string> = {
  lion: imgLion, elephant: imgElephant, buffalo: imgBuffalo,
  giraffe: imgGiraffe, drum: imgDrum, trophy: imgTrophy, gems: imgGems,
};
const SYMBOL_LABEL: Record<SymbolKey, string> = {
  lion: "WILD", elephant: "Elephant", buffalo: "Buffalo",
  giraffe: "Giraffe", drum: "Drum", trophy: "Trophy", gems: "BONUS",
};

const SYMBOLS: SymbolKey[] = ["lion", "elephant", "buffalo", "giraffe", "drum", "trophy", "gems"];
const BONUS_SYMBOL: SymbolKey = "gems";
const WILD_SYMBOL: SymbolKey = "lion";
const PAY_SYMBOLS: SymbolKey[] = ["elephant", "buffalo", "giraffe", "drum", "trophy"];

const NUM_COLS = 5;
const NUM_ROWS = 3;
const CELL_H       = 76;
const RAND_COUNT   = 20;
const SPIN_START_Y = RAND_COUNT * CELL_H;
const LANDING_Y    = 0;
const MAX_SPEED    = 35;
const ACCEL_MS     = 250;
const DECEL_BUFFER = 4 * CELL_H;
const BOUNCE       = Math.round(CELL_H * 0.25);
const MAX_BLUR     = 10;

const SYMBOL_WEIGHTS: Record<SymbolKey, number> = {
  elephant: 33, buffalo: 28, giraffe: 18, drum: 18, trophy: 18, gems: 5, lion: 4,
};
const WEIGHT_TOTAL = Object.values(SYMBOL_WEIGHTS).reduce((a, b) => a + b, 0);

// ── bet levels & scaling ─────────────────────────────────────
const BET_LEVELS = [10, 25, 50, 100, 250, 500];
const SHIELD_REWARDS_BASE = [10, 15, 20];

function getBetMultiplier(_bet: number): number {
  return 1.0;
}

function getBonusRewards(bet: number): number[] {
  if (bet >= 500) return [12, 18, 25];
  if (bet >= 250) return [10, 15, 20];
  if (bet >= 100) return [8, 12, 18];
  if (bet >= 50)  return [7, 10, 15];
  if (bet >= 25)  return [6, 9, 12];
  return [5, 8, 10];
}

function randomSymbol(bet: number = 10): SymbolKey {
  const wildBoost  = bet >= 500 ? 4 : bet >= 250 ? 3 : bet >= 100 ? 2 : bet >= 50 ? 1 : 0;
  const bonusBoost = bet >= 500 ? 2 : bet >= 250 ? 1 : bet >= 100 ? 1 : 0;
  const boosted = { ...SYMBOL_WEIGHTS, lion: SYMBOL_WEIGHTS.lion + wildBoost, gems: SYMBOL_WEIGHTS.gems + bonusBoost };
  const total = Object.values(boosted).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const key of SYMBOLS) {
    r -= boosted[key];
    if (r <= 0) return key;
  }
  return "elephant";
}

function makeGrid(bet: number = 10): SymbolKey[][] {
  return Array.from({ length: NUM_COLS }, () =>
    Array.from({ length: NUM_ROWS }, () => randomSymbol(bet))
  );
}

function countWays(grid: SymbolKey[][]): { bestSymbol: SymbolKey | null; bestCols: number; bestWays: number } {
  let bestSymbol: SymbolKey | null = null;
  let bestCols = 0;
  let bestWays = 0;
  for (const symbol of PAY_SYMBOLS) {
    const perCol: number[] = [];
    for (let col = 0; col < NUM_COLS; col++) {
      let n = 0;
      for (let row = 0; row < NUM_ROWS; row++) {
        if (grid[col][row] === symbol || grid[col][row] === WILD_SYMBOL) n++;
      }
      perCol.push(n);
    }
    let cols = 0, ways = 1;
    for (let i = 0; i < perCol.length; i++) {
      if (perCol[i] > 0) { cols++; ways *= perCol[i]; } else break;
    }
    if (cols >= 3 && ways > bestWays) { bestWays = ways; bestCols = cols; bestSymbol = symbol; }
  }
  return { bestSymbol, bestCols, bestWays };
}

function findWinningCells(grid: SymbolKey[][], symbol: SymbolKey, cols: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < NUM_ROWS; r++) {
      if (grid[c][r] === symbol || grid[c][r] === WILD_SYMBOL) cells.push([c, r]);
    }
  }
  return cells;
}

function applyCascade(grid: SymbolKey[][], winCells: [number, number][]): SymbolKey[][] {
  const next = grid.map(col => [...col]);
  const removeSet = new Set(winCells.map(([c, r]) => `${c}-${r}`));
  for (let c = 0; c < NUM_COLS; c++) {
    const survivors: SymbolKey[] = [];
    for (let r = NUM_ROWS - 1; r >= 0; r--) {
      if (!removeSet.has(`${c}-${r}`)) survivors.push(next[c][r]);
    }
    while (survivors.length < NUM_ROWS) survivors.push(randomSymbol());
    for (let r = NUM_ROWS - 1, i = 0; r >= 0; r--, i++) next[c][r] = survivors[i];
  }
  return next;
}

function countSymbol(grid: SymbolKey[][], symbol: SymbolKey): number {
  let count = 0;
  for (let c = 0; c < NUM_COLS; c++)
    for (let r = 0; r < NUM_ROWS; r++)
      if (grid[c][r] === symbol) count++;
  return count;
}

// ── ReelColumn ─────────────────────────────────────────────────
function ReelColumn({
  col, finalSymbols, spinning,
}: { col: number; finalSymbols: SymbolKey[]; spinning: boolean }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stripRef    = useRef<HTMLDivElement>(null);
  const yRef        = useRef<number>(LANDING_Y);
  const rafRef      = useRef<number | null>(null);
  const phaseRef    = useRef<"idle" | "spinning" | "stopping">("idle");
  const stripSymsRef = useRef<SymbolKey[]>([
    ...finalSymbols,
    ...Array.from({ length: RAND_COUNT }, randomSymbol),
  ]);
  const [stripSyms, setStripSyms] = useState<SymbolKey[]>(stripSymsRef.current);

  const applyY = (y: number) => {
    yRef.current = y;
    if (stripRef.current) stripRef.current.style.transform = `translateY(${-y}px)`;
  };
  const applyBlur = (px: number) => {
    if (viewportRef.current)
      viewportRef.current.style.filter = px > 0.3 ? `blur(${px.toFixed(1)}px)` : "";
  };
  const cancelRaf = () => {
    if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
  };

  useEffect(() => {
    if (spinning && phaseRef.current !== "spinning") {
      phaseRef.current = "spinning";
      cancelRaf();
      const newStrip: SymbolKey[] = [
        ...finalSymbols,
        ...Array.from({ length: RAND_COUNT }, randomSymbol),
      ];
      stripSymsRef.current = newStrip;
      setStripSyms([...newStrip]);
      applyBlur(MAX_BLUR);
      applyY(SPIN_START_Y);
      const spinStart = performance.now();
      const tick = (now: number) => {
        if (phaseRef.current !== "spinning") return;
        const elapsed = now - spinStart;
        const t = Math.min(elapsed / ACCEL_MS, 1);
        const speed = MAX_SPEED * (t < 1 ? t * t : 1);
        let nextY = yRef.current - speed;
        if (nextY <= 0) nextY = SPIN_START_Y;
        applyY(nextY);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

    } else if (!spinning && phaseRef.current === "spinning") {
      phaseRef.current = "stopping";
      cancelRaf();
      const updated = [...stripSymsRef.current];
      updated[0] = finalSymbols[0];
      updated[1] = finalSymbols[1];
      updated[2] = finalSymbols[2];
      stripSymsRef.current = updated;
      setStripSyms([...updated]);
      applyY(DECEL_BUFFER);
      applyBlur(MAX_BLUR);
      const duration  = 700;
      const startTime = performance.now();
      const decel = (now: number) => {
        if (phaseRef.current !== "stopping") return;
        const t = Math.min((now - startTime) / duration, 1);
        let y: number;
        if (t < 0.75) {
          const t1 = t / 0.75;
          const eased = 1 - Math.pow(1 - t1, 3);
          y = DECEL_BUFFER + (-BOUNCE - DECEL_BUFFER) * eased;
        } else {
          const t2 = (t - 0.75) / 0.25;
          const eased = 1 - Math.pow(1 - t2, 2);
          y = -BOUNCE + BOUNCE * eased;
        }
        applyY(y);
        applyBlur(MAX_BLUR * Math.pow(1 - t, 2));
        if (t < 1) {
          rafRef.current = requestAnimationFrame(decel);
        } else {
          applyY(LANDING_Y);
          applyBlur(0);
          phaseRef.current = "idle";
        }
      };
      rafRef.current = requestAnimationFrame(decel);
    }
    return cancelRaf;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning]);

  useEffect(() => {
    if (phaseRef.current === "idle") {
      const updated = [...stripSymsRef.current];
      updated[0] = finalSymbols[0];
      updated[1] = finalSymbols[1];
      updated[2] = finalSymbols[2];
      stripSymsRef.current = updated;
      setStripSyms([...updated]);
      applyY(LANDING_Y);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalSymbols]);

  return (
    <div ref={viewportRef} className="sv-reel-viewport" data-testid={`reel-col-${col}`}>
      <div ref={stripRef} className="sv-reel-strip">
        {stripSyms.map((key, i) => (
          <div
            key={i}
            className="sv-cell"
            data-testid={i < NUM_ROWS ? `reel-cell-${col}-${i}` : undefined}
          >
            <img src={SYMBOL_IMGS[key]} alt={SYMBOL_LABEL[key]} className="sv-sym-img" />
            {i < NUM_ROWS && key === BONUS_SYMBOL && <em className="sv-tag bonus">BONUS</em>}
            {i < NUM_ROWS && key === WILD_SYMBOL  && <em className="sv-tag wild">WILD</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function SavannaPage() {
  const [, setLocation] = useLocation();
  const [coins, setCoins]       = useCoins();
  const [bet, setBet]           = useState(10);
  const [win, setWin]           = useState(0);
  const [bigWinLevel, setBigWinLevel] = useState<WinLevel | null>(null);
  const [showBonusInfo, setShowBonusInfo]         = useState(false);
  const [showPaytable, setShowPaytable]           = useState(false);
  const [showAutoSpinPicker, setShowAutoSpinPicker] = useState(false);
  const [autoSpinCount, setAutoSpinCount]         = useState(0);
  const autoSpinRef  = useRef(0);
  const spinFnRef    = useRef<() => void>(() => {});
  const [message, setMessage]   = useState("Wild Lions + Free Spins");
  const [targetGrid, setTargetGrid] = useState<SymbolKey[][]>(makeGrid);
  const [spinningCols, setSpinningCols] = useState<boolean[]>(Array(NUM_COLS).fill(false));
  const [isSpinning, setIsSpinning]     = useState(false);
  const [showShieldPick, setShowShieldPick] = useState(false);
  const [pickedShield, setPickedShield]     = useState<number | null>(null);
  const [freeSpins, setFreeSpins]       = useState<number>(() => { const s = localStorage.getItem('jfp_fs_savanna'); return s ? +s : 0; });
  const [multiplier, setMultiplier]     = useState(1);
  const [isMuted, setIsMuted]           = useState(false);

  const timersRef      = useRef<ReturnType<typeof setTimeout>[]>([]);
  const freeSpinsRef   = useRef(0);
  const spinGridRef    = useRef<SymbolKey[][]>([]);
  const spinCoinsRef   = useRef(0);
  const spinBetRef     = useRef(0);
  const spinFSRef      = useRef(0);
  const spinMultRef    = useRef(1);

  // Start Serengeti ambient music on mount, stop on unmount
  useEffect(() => {
    savannaSounds.start();
    return () => { savannaSounds.stop(); };
  }, []);

  const toggleMute = () => {
    const nowMuted = !isMuted;
    setIsMuted(nowMuted);
    savannaSounds.setMuted(nowMuted);
  };

  useEffect(() => { freeSpinsRef.current = freeSpins; }, [freeSpins]);
  useEffect(() => {
    if (freeSpins > 0) localStorage.setItem('jfp_fs_savanna', String(freeSpins));
    else localStorage.removeItem('jfp_fs_savanna');
  }, [freeSpins]);

  const addTimer = (fn: () => void, delay: number) => {
    const t = setTimeout(fn, delay);
    timersRef.current.push(t);
    return t;
  };

  useEffect(() => () => { timersRef.current.forEach(clearTimeout); }, []);

  const [jackpots, setJackpots] = useState({ mini: 23, minor: 45, major: 122, grand: 500 });

  useEffect(() => {
    const iv = setInterval(() => {
      setJackpots(prev => ({
        mini:  prev.mini  + Math.random() * 0.04 + 0.01,
        minor: prev.minor + Math.random() * 0.08 + 0.02,
        major: prev.major + Math.random() * 0.5  + 0.1,
        grand: prev.grand + Math.random() * 2    + 0.5,
      }));
    }, 2000);
    return () => clearInterval(iv);
  }, []);

  const startShieldPick = () => {
    setPickedShield(null);
    setShowShieldPick(true);
    savannaSounds.bonusTrigger();
  };

  const chooseShield = (index: number) => {
    if (pickedShield !== null) return;
    const reward = getBonusRewards(bet)[index];
    const newTotal = freeSpinsRef.current + reward;
    setPickedShield(index);
    setFreeSpins(newTotal);
    freeSpinsRef.current = newTotal;
    setMessage(`+${reward} Free Spins! Total: ${newTotal}`);
    setTimeout(() => {
      setShowShieldPick(false);
      setIsSpinning(false);
    }, 1200);
  };

  const applyOutcome = useCallback((grid: SymbolKey[][], coinsAfterBet: number, currentBet: number, currentFreeSpins: number, currentMultiplier: number) => {
    const bonusCount = countSymbol(grid, BONUS_SYMBOL);
    const wildCount  = countSymbol(grid, WILD_SYMBOL);

    if (wildCount >= 3) {
      startShieldPick();
      return;
    }

    setIsSpinning(false);

    let totalWin = 0;
    let cascMult = currentFreeSpins > 0 ? Math.max(2, currentMultiplier) : 1;
    let workGrid = grid.map(col => [...col]);

    let safety = 0;
    while (safety < 6) {
      const result = countWays(workGrid);
      if (!result.bestSymbol || result.bestCols < 3) break;
      const winCells = findWinningCells(workGrid, result.bestSymbol, result.bestCols);
      totalWin += Math.round(result.bestWays * currentBet * cascMult * 0.65);
      workGrid = applyCascade(workGrid, winCells);
      if (bonusCount >= 3) cascMult += 1;
      safety++;
    }

    setTargetGrid(workGrid.map(col => [...col]));
    setCoins(readCoins() + totalWin);
    setWin(totalWin);
    if (totalWin > 0) setBigWinLevel(getBigWinLevel(totalWin, currentBet));

    if (totalWin > 0) {
      setMessage(`Savanna Win! +${totalWin.toLocaleString()}`);
      if (totalWin >= currentBet * 20) savannaSounds.bigWin();
      else savannaSounds.smallWin();
    } else if (bonusCount >= 3) {
      setMessage("Gem Bonus Activated!");
      savannaSounds.bonusTrigger();
    } else {
      setMessage("Spin again!");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSpin = useCallback((currentCoins: number, currentBet: number, currentFreeSpins: number, currentMultiplier: number) => {
    const nextGrid = makeGrid(currentBet);
    setTargetGrid(nextGrid);
    setIsSpinning(true);
    setWin(0);

    let coinsAfterBet = currentCoins;
    let newFreeSpins  = currentFreeSpins;
    if (currentFreeSpins > 0) {
      newFreeSpins = currentFreeSpins - 1;
      setFreeSpins(newFreeSpins);
      freeSpinsRef.current = newFreeSpins;
      setMessage(`Free Spin! ${newFreeSpins} left`);
    } else {
      coinsAfterBet = currentCoins - currentBet;
      setCoins(coinsAfterBet);
      setMessage("Spinning...");
    }

    spinGridRef.current    = nextGrid;
    spinCoinsRef.current   = coinsAfterBet;
    spinBetRef.current     = currentBet;
    spinFSRef.current      = currentFreeSpins;
    spinMultRef.current    = currentMultiplier;

    savannaSounds.startSpin();
    setSpinningCols(Array(NUM_COLS).fill(true));

    for (let col = 0; col < NUM_COLS; col++) {
      const stopAt = 500 + col * 140;
      const c = col;
      addTimer(() => {
        setSpinningCols(prev => { const n = [...prev]; n[c] = false; return n; });
        savannaSounds.reelStop(c);
        if (c === NUM_COLS - 1) {
          addTimer(() => {
            applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current, spinMultRef.current);
          }, 200);
        }
      }, stopAt);
    }
  }, [applyOutcome]);

  const spin = () => {
    if (isSpinning || showShieldPick) return;
    const currentCoins = readCoins();
    if (freeSpins <= 0 && currentCoins < bet) { setMessage("Not enough coins"); return; }
    doSpin(currentCoins, bet, freeSpins, multiplier);
  };

  useEffect(() => { spinFnRef.current = spin; });
  useEffect(() => {
    if (!isSpinning && !showShieldPick && !bigWinLevel && autoSpinRef.current > 0) {
      const n = autoSpinRef.current - 1;
      autoSpinRef.current = n;
      setAutoSpinCount(n);
      const t = setTimeout(() => spinFnRef.current(), 600);
      return () => clearTimeout(t);
    }
    if (!isSpinning && !showShieldPick && !bigWinLevel && freeSpins > 0) {
      const t = setTimeout(() => spinFnRef.current(), 1200);
      return () => clearTimeout(t);
    }
  }, [isSpinning, showShieldPick, bigWinLevel, freeSpins]);

  const stopAutoSpin = () => { autoSpinRef.current = 0; setAutoSpinCount(0); };

  const stopSpinNow = () => {
    if (!isSpinning) return;
    savannaSounds.buttonClick();
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setSpinningCols(Array(NUM_COLS).fill(false));
    for (let i = 0; i < NUM_COLS; i++) savannaSounds.reelStop(i);
    const t = setTimeout(() => {
      applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current, spinMultRef.current);
    }, 700);
    timersRef.current.push(t);
  };

  return (
    <div className="sv-page">
      <div className="sv-shell">
        <header className="sv-topbar">
          <button className="sv-icon-btn" data-testid="button-back" onClick={() => setLocation("/")}>←</button>
          <div className="sv-titlebar">Lobby</div>
          <div className="sv-coin-pill" data-testid="text-coin-balance">🐾 {coins.toLocaleString()}</div>
          <button className="sv-icon-btn" data-testid="button-sound" onClick={toggleMute}>{isMuted ? "🔇" : "🔊"}</button>
          <button className="sv-icon-btn" data-testid="button-shop">🛒</button>
        </header>

        <section className="sv-jackpots">
          <div className="sv-jp-card mini"  data-testid="jackpot-mini"  style={{ backgroundImage: `url(${heroImg})` }}><div className="sv-jp-bar"><span>MINI</span><strong>{jackpots.mini.toLocaleString()}</strong></div></div>
          <div className="sv-jp-card minor" data-testid="jackpot-minor" style={{ backgroundImage: `url(${heroImg})` }}><div className="sv-jp-bar"><span>MINOR</span><strong>{jackpots.minor.toLocaleString()}</strong></div></div>
          <div className="sv-jp-card major" data-testid="jackpot-major" style={{ backgroundImage: `url(${heroImg})` }}><div className="sv-jp-bar"><span>MAJOR</span><strong>{jackpots.major.toLocaleString()}</strong></div></div>
          <div className="sv-jp-card grand" data-testid="jackpot-grand" style={{ backgroundImage: `url(${heroImg})` }}><div className="sv-jp-bar"><span>GRAND</span><strong>{jackpots.grand.toLocaleString()}</strong></div></div>
        </section>

        <section className="sv-hero">
          <img src={heroImg} alt="Savanna" className="sv-hero-img" />
          <div className="sv-hero-overlay">
            <div className="sv-message" data-testid="text-game-message">{message}</div>
          </div>
        </section>

        <section className="sv-machine-wrap">
          <div className="sv-machine">
            <div className="sv-reels-wrap" data-testid="reel-grid">
              {targetGrid.map((colSyms, col) => (
                <ReelColumn
                  key={col}
                  col={col}
                  finalSymbols={colSyms}
                  spinning={spinningCols[col]}
                />
              ))}
            </div>
            <div className="sv-ways-banner">243 WAYS TO WIN</div>
          </div>
        </section>

        <section className="sv-action-row">
          <div className="sv-secondary-grid">
            <button className="sv-secondary-btn" data-testid="button-autospin"
              onClick={() => autoSpinCount > 0 ? stopAutoSpin() : setShowAutoSpinPicker(p => !p)}>
              {autoSpinCount > 0 ? `AUTO: ${autoSpinCount}` : "AUTOSPIN"}
            </button>
            <button className="sv-secondary-btn" data-testid="button-bonus-info" onClick={() => setShowBonusInfo(true)}>BONUS INFO</button>
            <button className="sv-secondary-btn" data-testid="button-paytable" onClick={() => setShowPaytable(true)}>PAYTABLE</button>
          </div>
          <button
            className={`sv-spin-btn${isSpinning && !showShieldPick ? " sv-spin-stop" : ""}`}
            data-testid="button-spin"
            onClick={isSpinning && !showShieldPick ? stopSpinNow : spin}
            disabled={showShieldPick}
          >
            {isSpinning && !showShieldPick ? "STOP" : "SPIN"}
          </button>
        </section>

        <section className="sv-bet-row">
          <button className="sv-bet-btn" data-testid="button-bet-down" onClick={() => setBet(b => BET_LEVELS[Math.max(0, BET_LEVELS.indexOf(b) - 1)])}>−</button>
          <div className="sv-bet-display"><span>BET</span><strong data-testid="text-bet">{bet}</strong></div>
          <div className="sv-win-display"><span>WIN</span><strong data-testid="text-win">{win.toLocaleString()}</strong></div>
          <button className="sv-bet-btn" data-testid="button-bet-up" onClick={() => setBet(b => BET_LEVELS[Math.min(BET_LEVELS.length - 1, BET_LEVELS.indexOf(b) + 1)])}>+</button>
        </section>

        {freeSpins > 0 && (
          <div className="sv-free-spin-pill" data-testid="free-spin-pill">🦁 FREE SPINS: {freeSpins}</div>
        )}

        {/* AutoSpin picker */}
        {showAutoSpinPicker && (
          <div className="sv-bonus-overlay" data-testid="autospin-overlay" onClick={() => setShowAutoSpinPicker(false)}>
            <div className="sv-bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>⚡ Auto Spin</h2>
              <p style={{ color: "rgba(255,220,150,0.7)", fontSize: 12, margin: "0 0 8px" }}>Select number of spins</p>
              <div className="autospin-grid">
                {[5, 10, 25, 50].map(n => (
                  <button key={n} className="autospin-btn" data-testid={`autospin-option-${n}`}
                    onClick={() => { setShowAutoSpinPicker(false); autoSpinRef.current = n; setAutoSpinCount(n); spinFnRef.current(); }}>{n}</button>
                ))}
              </div>
              <button className="info-close" style={{ marginTop: 8 }} onClick={() => setShowAutoSpinPicker(false)}>CANCEL</button>
            </div>
          </div>
        )}

        {/* Bonus info overlay */}
        {showBonusInfo && (
          <div className="sv-bonus-overlay" data-testid="bonus-info-overlay" onClick={() => setShowBonusInfo(false)}>
            <div className="sv-bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>🦁 Bonus Guide</h2>
              <div className="info-table">
                <div className="info-row info-header"><span>Trigger</span><span>Reward</span></div>
                <div className="info-row"><span>🛡️ Shield WILD</span><span>Substitutes all pay symbols</span></div>
                <div className="info-row"><span>3+ 🛡️ Shield WILDs</span><span>Shield Pick — 5–20 free spins</span></div>
                <div className="info-row"><span>💜 3+ Bonus icons</span><span>Cascade multiplier boost</span></div>
                <div className="info-row"><span>Cascade wins</span><span>Symbols removed, new ones fall</span></div>
                <div className="info-row"><span>Free spin wins</span><span>2× multiplier applied</span></div>
              </div>
              <button className="info-close" onClick={() => setShowBonusInfo(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Paytable overlay */}
        {showPaytable && (
          <div className="sv-bonus-overlay" data-testid="paytable-overlay" onClick={() => setShowPaytable(false)}>
            <div className="sv-bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>💰 Paytable</h2>
              <p style={{ color: "rgba(255,220,150,0.7)", fontSize: 11, margin: "0 0 8px" }}>
                Ways wins · match from left · Bet: <strong style={{ color: "#FFE55C" }}>{bet}</strong>
              </p>
              <div className="info-table">
                <div className="info-row info-header"><span>Symbol</span><span>3 ways → 4 → 5</span></div>
                {([
                  { sym: "💎 Gems",     mults: [2, 5, 12] },
                  { sym: "🏆 Trophy",   mults: [3, 7, 18] },
                  { sym: "🥁 Drum",     mults: [4, 10, 25] },
                  { sym: "🦒 Giraffe",  mults: [5, 14, 35] },
                  { sym: "🐃 Buffalo",  mults: [6, 18, 45] },
                  { sym: "🐘 Elephant", mults: [8, 22, 60] },
                  { sym: "🦁 Lion",     mults: [10, 30, 80] },
                ] as const).map(({ sym, mults }) => (
                  <div key={sym} className="info-row">
                    <span>{sym}</span>
                    <span>{mults.map(m => (m * bet).toLocaleString()).join(" · ")}</span>
                  </div>
                ))}
              </div>
              <button className="info-close" onClick={() => setShowPaytable(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {showShieldPick && (
          <div className="sv-bonus-overlay sv-lion-bonus-overlay" data-testid="bonus-overlay">
            <img src={lionBonusImg} alt="Wild Lion Bonus" className="sv-lion-bonus-bg" />
            <div className="sv-lion-shield-row">
              {getBonusRewards(bet).map((reward, index) => (
                <button
                  key={index}
                  className={`sv-lion-shield-btn${pickedShield === index ? " sv-lion-shield-picked" : ""}`}
                  data-testid={`button-shield-${index}`}
                  onClick={() => chooseShield(index)}
                >
                  {pickedShield === index && (
                    <span className="sv-lion-reward">
                      <strong>{reward}</strong>
                      <span>FREE SPINS</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {bigWinLevel && (
          <BigWinOverlay level={bigWinLevel} winAmount={win} onDismiss={() => setBigWinLevel(null)} freeSpinsRemaining={freeSpins} />
        )}
      </div>
    </div>
  );
}
