import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCoins, readCoins } from "@/hooks/use-coins";
import { BigWinOverlay, getBigWinLevel, type WinLevel } from "@/components/BigWinOverlay";
import { soundManager } from "@/lib/sounds";
import heroImg from "@assets/E65ED522-AC80-4EE0-82F4-76072B5A27D8_1773252304493.png";
import coopBonusImg from "@assets/39B434D3-4C96-48F9-8F17-AA61B4987BA6_1773761743021.png";
import imgHen from "@assets/generated_images/chicken-coop/hen.png";
import imgChick from "@assets/generated_images/chicken-coop/chick.png";
import imgCorn from "@assets/generated_images/chicken-coop/corn.png";
import imgBasket from "@assets/generated_images/chicken-coop/basket.png";
import imgCoin from "@assets/generated_images/chicken-coop/coin.png";
import imgBonus from "@assets/generated_images/chicken-coop/bonus-heart.png";
import imgWild from "@assets/generated_images/chicken-coop/rooster.png";
import "./ChickenCoopPage.css";
import "@/components/InfoPanels.css";

// ── constants ─────────────────────────────────────────────────
type SymbolKey = "hen" | "chick" | "corn" | "basket" | "coin" | "bonus" | "wild";

const SYMBOL_IMGS: Record<SymbolKey, string> = {
  hen: imgHen, chick: imgChick, corn: imgCorn,
  basket: imgBasket, coin: imgCoin, bonus: imgBonus, wild: imgWild,
};
const SYMBOL_LABEL: Record<SymbolKey, string> = {
  hen: "Hen", chick: "Chick", corn: "Corn", basket: "Basket",
  coin: "Coin", bonus: "BONUS", wild: "WILD",
};

const SYMBOLS: SymbolKey[] = ["hen", "chick", "corn", "basket", "coin", "bonus", "wild"];
const BONUS_SYMBOL: SymbolKey = "bonus";
const WILD_SYMBOL: SymbolKey = "wild";
const PAY_SYMBOLS: SymbolKey[] = ["hen", "chick", "corn", "basket", "coin"];

// Only this symbol triggers the falling-tile cascade
const CASCADE_SYMBOL: SymbolKey = "coin";

const NUM_COLS = 5;
const NUM_ROWS = 3;
const CELL_H       = 76;
const RAND_COUNT   = 20;
const SPIN_START_Y = RAND_COUNT * CELL_H;   // 1520
const LANDING_Y    = 0;
const MAX_SPEED    = 35;
const ACCEL_MS     = 250;
const DECEL_BUFFER = 4 * CELL_H;            // 304
const BOUNCE       = Math.round(CELL_H * 0.25); // 19
const MAX_BLUR     = 10;

// ── bet levels & scaling ─────────────────────────────────────
const BET_LEVELS = [10, 25, 50, 100, 250, 500];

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

// ── helpers ──────────────────────────────────────────────────
const SYMBOL_WEIGHTS: Record<SymbolKey, number> = {
  hen: 18, chick: 18, corn: 18, basket: 32, coin: 32, bonus: 5, wild: 4,
};
const WEIGHT_TOTAL = Object.values(SYMBOL_WEIGHTS).reduce((a, b) => a + b, 0);

function randomSymbol(bet: number = 10): SymbolKey {
  const wildBoost  = bet >= 500 ? 4 : bet >= 250 ? 3 : bet >= 100 ? 2 : bet >= 50 ? 1 : 0;
  const bonusBoost = bet >= 500 ? 2 : bet >= 250 ? 1 : bet >= 100 ? 1 : 0;
  const boosted = { ...SYMBOL_WEIGHTS, wild: SYMBOL_WEIGHTS.wild + wildBoost, bonus: SYMBOL_WEIGHTS.bonus + bonusBoost };
  const total = Object.values(boosted).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const key of SYMBOLS) {
    r -= boosted[key];
    if (r <= 0) return key;
  }
  return "hen";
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

/** Ways for a single specific symbol (used by the cascade) */
function countWaysForSymbol(grid: SymbolKey[][], symbol: SymbolKey): { cols: number; ways: number } {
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
  return { cols, ways };
}

/** Best win from any symbol EXCEPT the cascade symbol (single pass, no cascade) */
function countWaysExcluding(grid: SymbolKey[][], excluded: SymbolKey): { bestSymbol: SymbolKey | null; bestCols: number; bestWays: number } {
  let bestSymbol: SymbolKey | null = null;
  let bestCols = 0;
  let bestWays = 0;
  for (const symbol of PAY_SYMBOLS) {
    if (symbol === excluded) continue;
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


// ── ReelColumn — identical casino scroll engine as Cool Cats ──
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
    <div ref={viewportRef} className="coop-reel-viewport" data-testid={`reel-col-${col}`}>
      <div ref={stripRef} className="coop-reel-strip">
        {stripSyms.map((key, i) => (
          <div
            key={i}
            className="coop-cell"
            data-testid={i < NUM_ROWS ? `reel-cell-${col}-${i}` : undefined}
          >
            <img src={SYMBOL_IMGS[key]} alt={SYMBOL_LABEL[key]} className="coop-sym-img" />
            {i < NUM_ROWS && key === BONUS_SYMBOL && <em className="symbol-tag bonus">BONUS</em>}
            {i < NUM_ROWS && key === WILD_SYMBOL  && <em className="symbol-tag wild">WILD</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function ChickenCoopPage() {
  const [, setLocation] = useLocation();
  const [coins, setCoins]     = useCoins();
  const [bet, setBet]         = useState(10);
  const [win, setWin]         = useState(0);
  const [bigWinLevel, setBigWinLevel] = useState<WinLevel | null>(null);
  const [showBonusInfo, setShowBonusInfo]         = useState(false);
  const [showPaytable, setShowPaytable]           = useState(false);
  const [showAutoSpinPicker, setShowAutoSpinPicker] = useState(false);
  const [autoSpinCount, setAutoSpinCount]         = useState(0);
  const autoSpinRef  = useRef(0);
  const spinFnRef    = useRef<() => void>(() => {});
  const [message, setMessage] = useState("Falling Tile Bonus + Free Spins");
  const [targetGrid, setTargetGrid] = useState<SymbolKey[][]>(makeGrid);
  const [spinningCols, setSpinningCols] = useState<boolean[]>(Array(NUM_COLS).fill(false));
  const [isSpinning, setIsSpinning]     = useState(false);
  const [showEggPick, setShowEggPick]   = useState(false);
  const [pickedEgg, setPickedEgg]       = useState<number | null>(null);
  const [freeSpins, setFreeSpins]       = useState<number>(() => { const s = localStorage.getItem('jfp_fs_chicken'); return s ? +s : 0; });
  const [multiplier, setMultiplier]     = useState(1);
  const [isCascading, setIsCascading]   = useState(false);
  const [cascadeGrid, setCascadeGrid]   = useState<(SymbolKey | null)[][]>(() => makeGrid());
  const [flashCells, setFlashCells]     = useState<Set<string>>(new Set());
  const [fallingCells, setFallingCells] = useState<Set<string>>(new Set());

  const timersRef       = useRef<ReturnType<typeof setTimeout>[]>([]);
  const cascadeRef      = useRef<(...args: any[]) => void>(() => {});
  const freeSpinsRef    = useRef(0);       // always mirrors freeSpins state
  // Spin context refs — used by stopSpinNow for early-stop evaluation
  const spinGridRef     = useRef<SymbolKey[][]>([]);
  const spinCoinsRef    = useRef(0);
  const spinBetRef      = useRef(0);
  const spinFSRef       = useRef(0);       // free spins active during current spin
  const spinMultRef     = useRef(1);

  // Keep ref in sync so chooseEgg always reads the latest value
  useEffect(() => { freeSpinsRef.current = freeSpins; }, [freeSpins]);
  useEffect(() => {
    if (freeSpins > 0) localStorage.setItem('jfp_fs_chicken', String(freeSpins));
    else localStorage.removeItem('jfp_fs_chicken');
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

  const startEggPick = () => { setPickedEgg(null); setShowEggPick(true); };

  // chooseEgg: always ADDS to remaining free spins (never resets)
  // Uses freeSpinsRef so we always have the latest value regardless of closure staleness
  const chooseEgg = (index: number) => {
    if (pickedEgg !== null) return;
    const reward = getBonusRewards(bet)[index];
    const newTotal = freeSpinsRef.current + reward;
    setPickedEgg(index);
    setFreeSpins(newTotal);
    freeSpinsRef.current = newTotal;
    setMessage(`+${reward} Free Spins! Total: ${newTotal}`);
    // Close overlay and re-enable spin AFTER the pick is confirmed
    setTimeout(() => {
      setShowEggPick(false);
      setIsSpinning(false);  // unlock spin only after egg picked
    }, 1200);
  };

  // Cascade step — stored in ref so it can call itself recursively
  // Re-assigned each render so closures stay fresh
  const runCascadeStep = (
    grid: SymbolKey[][],
    coinsAfterBet: number,
    currentBet: number,
    bonusActive: boolean,
    cascMult: number,
    totalWin: number,
  ) => {
    // Only the cascade symbol keeps the tiles falling
    const cascResult = countWaysForSymbol(grid, CASCADE_SYMBOL);

    if (cascResult.cols < 3) {
      // No more cascade-symbol wins — cascade finished
      setIsCascading(false);
      setFlashCells(new Set());
      setFallingCells(new Set());
      setTargetGrid(grid.map(col => [...col]));
      setIsSpinning(false);
      setCoins(readCoins() + totalWin);
      setWin(totalWin);
      if (totalWin > 0) setBigWinLevel(getBigWinLevel(totalWin, currentBet));
      if (totalWin > 0) setMessage(`Hen House Win! +${totalWin.toLocaleString()}`);
      else if (bonusActive) setMessage("Falling Tile Bonus!");
      else setMessage("Try again");
      return;
    }

    const winCells = findWinningCells(grid, CASCADE_SYMBOL, cascResult.cols);
    const stepWin  = Math.round(cascResult.ways * currentBet * cascMult * 0.65);
    totalWin += stepWin;
    const nextMult = bonusActive ? cascMult + 1 : cascMult;

    setWin(totalWin);
    setMessage(bonusActive ? `💰 Cascade ×${cascMult}! +${stepWin.toLocaleString()}` : `💰 +${stepWin.toLocaleString()}`);

    // Phase 1: flash winning cells (500 ms)
    setFlashCells(new Set(winCells.map(([c, r]) => `${c}-${r}`)));

    addTimer(() => {
      // Phase 2: remove winning cells — show gaps (300 ms)
      const sparse = grid.map(col => [...col] as (SymbolKey | null)[]);
      winCells.forEach(([c, r]) => { sparse[c][r] = null; });
      setCascadeGrid(sparse);
      setFlashCells(new Set());

      addTimer(() => {
        // Phase 3: fill from top — new tiles fall in (450 ms)
        const newGrid = applyCascade(grid, winCells);

        // Mark newly-filled rows (top N rows in each affected column)
        const falling = new Set<string>();
        for (let c = 0; c < NUM_COLS; c++) {
          const n = winCells.filter(([wc]) => wc === c).length;
          for (let r = 0; r < n; r++) falling.add(`${c}-${r}`);
        }

        setCascadeGrid(newGrid.map(col => [...col]));
        setFallingCells(falling);

        addTimer(() => {
          setFallingCells(new Set());
          // Recurse for next cascade step
          cascadeRef.current(newGrid, coinsAfterBet, currentBet, bonusActive, nextMult, totalWin);
        }, 450);
      }, 300);
    }, 500);
  };

  // Keep the ref current every render (same pattern as spinFnRef)
  cascadeRef.current = runCascadeStep;

  const applyOutcome = useCallback((grid: SymbolKey[][], coinsAfterBet: number, currentBet: number, currentFreeSpins: number, currentMultiplier: number) => {
    const bonusCount = countSymbol(grid, BONUS_SYMBOL);
    const wildCount  = countSymbol(grid, WILD_SYMBOL);

    if (wildCount >= 3) {
      startEggPick();
      return; // isSpinning stays true until chooseEgg resolves it
    }

    const bonusActive = bonusCount >= 3;
    const cascMult    = currentFreeSpins > 0 ? Math.max(2, currentMultiplier) : 1;

    // Win from non-cascade symbols (hen/chick/corn/basket) — single pass, no cascade
    const baseResult = countWaysExcluding(grid, CASCADE_SYMBOL);
    const baseWin = baseResult.bestSymbol && baseResult.bestCols >= 3
      ? Math.round(baseResult.bestWays * currentBet * cascMult * 0.65) : 0;

    // Check if the cascade symbol (coin) also won
    const hasCascade = countWaysForSymbol(grid, CASCADE_SYMBOL).cols >= 3;

    if (hasCascade) {
      // Start the visual cascade — base win is already counted in totalWin
      if (bonusActive) setMessage("🐓 Falling Tile Bonus!");
      setIsCascading(true);
      setCascadeGrid(grid.map(col => [...col]));
      cascadeRef.current(grid, coinsAfterBet, currentBet, bonusActive, cascMult, baseWin);
    } else {
      // No cascade — pay base win immediately
      setTargetGrid(grid.map(col => [...col]));
      setIsSpinning(false);
      setCoins(readCoins() + baseWin);
      setWin(baseWin);
      if (baseWin > 0) setBigWinLevel(getBigWinLevel(baseWin, currentBet));
      if (baseWin > 0) setMessage(`Hen House Win! +${baseWin.toLocaleString()}`);
      else setMessage("Try again");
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

    // Store context so stopSpinNow can evaluate the outcome early
    spinGridRef.current    = nextGrid;
    spinCoinsRef.current   = coinsAfterBet;
    spinBetRef.current     = currentBet;
    spinFSRef.current      = currentFreeSpins;
    spinMultRef.current    = currentMultiplier;

    setSpinningCols(Array(NUM_COLS).fill(true));

    // Stagger column stops (same timing as Cool Cats)
    for (let col = 0; col < NUM_COLS; col++) {
      const stopAt = 500 + col * 140;
      const c = col;
      addTimer(() => {
        setSpinningCols(prev => { const n = [...prev]; n[c] = false; return n; });
        if (c === NUM_COLS - 1) {
          addTimer(() => {
            applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current, spinMultRef.current);
          }, 200);
        }
      }, stopAt);
    }
  }, [applyOutcome]);

  const spin = () => {
    if (isSpinning || isCascading || showEggPick) return;
    const currentCoins = readCoins();
    if (freeSpins <= 0 && currentCoins < bet) { setMessage("Not enough coins"); return; }
    doSpin(currentCoins, bet, freeSpins, multiplier);
  };

  useEffect(() => { spinFnRef.current = spin; });
  useEffect(() => {
    if (!isSpinning && !isCascading && !showEggPick && !bigWinLevel && autoSpinRef.current > 0) {
      const n = autoSpinRef.current - 1;
      autoSpinRef.current = n;
      setAutoSpinCount(n);
      const t = setTimeout(() => spinFnRef.current(), 600);
      return () => clearTimeout(t);
    }
    if (!isSpinning && !isCascading && !showEggPick && !bigWinLevel && freeSpins > 0) {
      const t = setTimeout(() => spinFnRef.current(), 1200);
      return () => clearTimeout(t);
    }
  }, [isSpinning, isCascading, showEggPick, bigWinLevel, freeSpins]);

  const stopAutoSpin = () => { autoSpinRef.current = 0; setAutoSpinCount(0); };

  const stopSpinNow = () => {
    if (!isSpinning) return;
    soundManager.playButtonClick();
    // Cancel every pending sequential-stop timer
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    // Stop all columns at once — each ReelColumn decelerates to its final symbols
    setSpinningCols(Array(NUM_COLS).fill(false));
    for (let i = 0; i < NUM_COLS; i++) soundManager.playReelStop(i);
    // Wait for decel animation (700ms) then evaluate outcome
    const t = setTimeout(() => {
      applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current, spinMultRef.current);
    }, 700);
    timersRef.current.push(t);
  };

  return (
    <div className="coop-page">
      <div className="coop-shell">
        <header className="coop-topbar">
          <button className="coop-icon-btn" data-testid="button-back" onClick={() => setLocation("/")}>←</button>
          <div className="coop-titlebar">Lobby</div>
          <div className="coop-coin-pill" data-testid="text-coin-balance">🐾 {coins.toLocaleString()}</div>
          <button className="coop-icon-btn" data-testid="button-sound">🔊</button>
          <button className="coop-icon-btn" data-testid="button-shop">🛒</button>
        </header>

        <section className="coop-jackpots">
          <div className="coop-jp-card mini"  data-testid="jackpot-mini"  style={{ backgroundImage: `url(${heroImg})` }}><div className="coop-jp-bar"><span>MINI</span><strong>{jackpots.mini.toLocaleString()}</strong></div></div>
          <div className="coop-jp-card minor" data-testid="jackpot-minor" style={{ backgroundImage: `url(${heroImg})` }}><div className="coop-jp-bar"><span>MINOR</span><strong>{jackpots.minor.toLocaleString()}</strong></div></div>
          <div className="coop-jp-card major" data-testid="jackpot-major" style={{ backgroundImage: `url(${heroImg})` }}><div className="coop-jp-bar"><span>MAJOR</span><strong>{jackpots.major.toLocaleString()}</strong></div></div>
          <div className="coop-jp-card grand" data-testid="jackpot-grand" style={{ backgroundImage: `url(${heroImg})` }}><div className="coop-jp-bar"><span>GRAND</span><strong>{jackpots.grand.toLocaleString()}</strong></div></div>
        </section>

        <section className="coop-hero">
          <img src={heroImg} alt="Golden Coop" className="coop-hero-img" />
          <div className="coop-hero-overlay">
            <div className="coop-message" data-testid="text-game-message">{message}</div>
          </div>
        </section>

        <section className="coop-machine-wrap">
          <div className="coop-machine">
            <div className="coop-reels-wrap" data-testid="reel-grid" style={{ position: "relative" }}>
              {targetGrid.map((colSyms, col) => (
                <ReelColumn
                  key={col}
                  col={col}
                  finalSymbols={colSyms}
                  spinning={spinningCols[col]}
                />
              ))}

              {/* Cascade overlay — shown after reels stop, while tiles fall */}
              {isCascading && (
                <div className="coop-cascade-overlay">
                  {cascadeGrid.map((colSyms, col) => (
                    <div key={col} className="coop-cascade-col">
                      {colSyms.map((sym, row) => {
                        const key = `${col}-${row}`;
                        return (
                          <div
                            key={row}
                            className={[
                              "coop-cascade-cell",
                              flashCells.has(key) ? "cc-cell-flash" : "",
                              sym === null ? "cc-cell-empty" : "",
                              fallingCells.has(key) ? "cc-cell-fall" : "",
                            ].filter(Boolean).join(" ")}
                          >
                            {sym && (
                              <>
                                <img src={SYMBOL_IMGS[sym]} alt={sym} />
                                {sym === BONUS_SYMBOL && <em className="symbol-tag bonus">BONUS</em>}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="ways-banner">243 WAYS TO WIN</div>
          </div>
        </section>

        <section className="coop-action-row">
          <div className="coop-secondary-grid">
            <button className="secondary-btn" data-testid="button-autospin"
              onClick={() => autoSpinCount > 0 ? stopAutoSpin() : setShowAutoSpinPicker(p => !p)}>
              {autoSpinCount > 0 ? `AUTO: ${autoSpinCount}` : "AUTOSPIN"}
            </button>
            <button className="secondary-btn" data-testid="button-bonus-info" onClick={() => setShowBonusInfo(true)}>BONUS INFO</button>
            <button className="secondary-btn" data-testid="button-paytable" onClick={() => setShowPaytable(true)}>PAYTABLE</button>
          </div>
          <button
            className={`spin-btn${isSpinning && !showEggPick ? " spin-btn-stop" : ""}`}
            data-testid="button-spin"
            onClick={isSpinning && !showEggPick ? stopSpinNow : spin}
            disabled={showEggPick || isCascading}
          >
            {isSpinning && !showEggPick ? "STOP" : "SPIN"}
          </button>
        </section>

        <section className="coop-bet-row">
          <button className="bet-btn" data-testid="button-bet-down" onClick={() => setBet(b => BET_LEVELS[Math.max(0, BET_LEVELS.indexOf(b) - 1)])}>−</button>
          <div className="bet-display"><span>BET</span><strong data-testid="text-bet">{bet}</strong></div>
          <div className="win-display"><span>WIN</span><strong data-testid="text-win">{win.toLocaleString()}</strong></div>
          <button className="bet-btn" data-testid="button-bet-up" onClick={() => setBet(b => BET_LEVELS[Math.min(BET_LEVELS.length - 1, BET_LEVELS.indexOf(b) + 1)])}>+</button>
        </section>

        {freeSpins > 0 && (
          <div className="free-spin-pill" data-testid="free-spin-pill">🐓 FREE SPINS: {freeSpins}</div>
        )}

        {/* AutoSpin picker */}
        {showAutoSpinPicker && (
          <div className="bonus-overlay" data-testid="autospin-overlay" onClick={() => setShowAutoSpinPicker(false)}>
            <div className="bonus-panel" onClick={e => e.stopPropagation()}>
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
          <div className="bonus-overlay" data-testid="bonus-info-overlay" onClick={() => setShowBonusInfo(false)}>
            <div className="bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>🐔 Bonus Guide</h2>
              <div className="info-table">
                <div className="info-row info-header"><span>Trigger</span><span>Reward</span></div>
                <div className="info-row"><span>🐓 Rooster WILD</span><span>Substitutes all pay symbols</span></div>
                <div className="info-row"><span>3+ 🐓 Rooster WILDs</span><span>Egg Pick — 5–20 free spins</span></div>
                <div className="info-row"><span>💜 3+ Bonus hearts</span><span>Cascade multiplier boost</span></div>
                <div className="info-row"><span>Cascade wins</span><span>Symbols removed, new ones fall</span></div>
                <div className="info-row"><span>Free spin wins</span><span>2× multiplier applied</span></div>
              </div>
              <button className="info-close" onClick={() => setShowBonusInfo(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Paytable overlay */}
        {showPaytable && (
          <div className="bonus-overlay" data-testid="paytable-overlay" onClick={() => setShowPaytable(false)}>
            <div className="bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>💰 Paytable</h2>
              <p style={{ color: "rgba(255,220,150,0.7)", fontSize: 11, margin: "0 0 8px" }}>
                Ways wins · match from left · Bet: <strong style={{ color: "#FFE55C" }}>{bet}</strong>
              </p>
              <div className="info-table">
                <div className="info-row info-header"><span>Symbol</span><span>3 ways → 4 → 5</span></div>
                {([
                  { sym: "🥚 Coin",   mults: [2, 5, 12] },
                  { sym: "🧺 Basket", mults: [3, 7, 18] },
                  { sym: "🌽 Corn",   mults: [4, 10, 25] },
                  { sym: "🐣 Chick",  mults: [5, 14, 35] },
                  { sym: "🐔 Hen",    mults: [7, 20, 50] },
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

        {showEggPick && (
          <div className="bonus-overlay coop-egg-bonus-overlay" data-testid="bonus-overlay">
            <img src={coopBonusImg} alt="3 Wild Card Bonus" className="coop-egg-bonus-bg" />
            <div className="coop-egg-btn-row">
              {getBonusRewards(bet).map((reward, index) => (
                <button
                  key={index}
                  className={`coop-egg-btn${pickedEgg === index ? " coop-egg-picked" : ""}`}
                  data-testid={`button-egg-${index}`}
                  onClick={() => chooseEgg(index)}
                >
                  {pickedEgg === index && (
                    <span className="coop-egg-reward">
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
