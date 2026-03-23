import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCoins, readCoins } from "@/hooks/use-coins";
import { BigWinOverlay, getBigWinLevel, type WinLevel } from "@/components/BigWinOverlay";
import { soundManager } from "@/lib/sounds";
import { addSpin } from "@/lib/playerLevel";
import heroImg from "@assets/generated_images/under-the-sea/hero-scene.png";
import jackpotArtImg from "@assets/0A44B67B-C7E2-461E-9F0D-5452D915B7F6_1773666592400.png";
import imgDolphin  from "@assets/generated_images/under-the-sea/dolphin.png";
import imgPearl    from "@assets/generated_images/under-the-sea/pearl.png";
import imgTurtle   from "@assets/generated_images/under-the-sea/turtle.png";
import imgSeahorse from "@assets/generated_images/under-the-sea/seahorse.png";
import imgClownfish from "@assets/generated_images/under-the-sea/clownfish.png";
import imgStarfish from "@assets/generated_images/under-the-sea/starfish.png";
import imgJellyfish from "@assets/generated_images/under-the-sea/jellyfish.png";
import "./UnderTheSeaPage.css";

type SymbolKey = "dolphin" | "pearl" | "turtle" | "seahorse" | "clownfish" | "starfish" | "jellyfish";

const SYMBOL_IMGS: Record<SymbolKey, string> = {
  dolphin: imgDolphin, pearl: imgPearl, turtle: imgTurtle,
  seahorse: imgSeahorse, clownfish: imgClownfish, starfish: imgStarfish, jellyfish: imgJellyfish,
};
const SYMBOL_LABEL: Record<SymbolKey, string> = {
  dolphin: "WILD", pearl: "BONUS", turtle: "Turtle",
  seahorse: "Seahorse", clownfish: "Clownfish", starfish: "Starfish", jellyfish: "Jellyfish",
};

const SYMBOLS: SymbolKey[] = ["dolphin", "pearl", "turtle", "seahorse", "clownfish", "starfish", "jellyfish"];
const BONUS_SYMBOL: SymbolKey = "pearl";
const WILD_SYMBOL: SymbolKey = "dolphin";
const PAY_SYMBOLS: SymbolKey[] = ["turtle", "seahorse", "clownfish", "starfish", "jellyfish"];

const NUM_COLS = 6;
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
  turtle: 33, seahorse: 28, clownfish: 18, starfish: 18, jellyfish: 18, pearl: 5, dolphin: 4,
};
const WEIGHT_TOTAL = Object.values(SYMBOL_WEIGHTS).reduce((a, b) => a + b, 0);

// ── bet levels & scaling ─────────────────────────────────────
const BET_LEVELS = [10, 25, 50, 100, 250, 500];

const BASE_JACKPOTS = { mini: 23, minor: 45, major: 122, grand: 500 };

type JackpotTier = keyof typeof BASE_JACKPOTS;

// Returns which jackpot (if any) is hit this spin — higher bets = better odds
function checkJackpotHit(bet: number): JackpotTier | null {
  const m = getBetMultiplierLocal(bet);
  if (Math.random() < 0.00006 * m) return "grand";
  if (Math.random() < 0.0006  * m) return "major";
  if (Math.random() < 0.004   * m) return "minor";
  if (Math.random() < 0.02    * m) return "mini";
  return null;
}

function getBetMultiplierLocal(bet: number): number {
  if (bet >= 500) return 5.0;
  if (bet >= 250) return 4.0;
  if (bet >= 100) return 3.0;
  if (bet >= 50)  return 2.0;
  if (bet >= 25)  return 1.5;
  return 1.0;
}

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

// Shell game: 3 shells hiding coin prizes, scaled by bet
function getShellRewards(bet: number): number[] {
  return [bet * 10, bet * 20, bet * 35];
}

function randomSymbol(bet: number = 10, inFreeSpins: boolean = false): SymbolKey {
  // During free spins, dolphins are very rare so the bonus doesn't keep re-triggering
  const wildBoost  = inFreeSpins ? 0 : (bet >= 500 ? 4 : bet >= 250 ? 3 : bet >= 100 ? 2 : bet >= 50 ? 1 : 0);
  const bonusBoost = bet >= 500 ? 2 : bet >= 250 ? 1 : bet >= 100 ? 1 : 0;
  const dolphinW   = inFreeSpins ? 1 : SYMBOL_WEIGHTS.dolphin + wildBoost;
  const boosted = { ...SYMBOL_WEIGHTS, dolphin: dolphinW, pearl: SYMBOL_WEIGHTS.pearl + bonusBoost };
  const total = Object.values(boosted).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const key of SYMBOLS) {
    r -= boosted[key];
    if (r <= 0) return key;
  }
  return "turtle";
}

function makeGrid(bet: number = 10, inFreeSpins: boolean = false): SymbolKey[][] {
  return Array.from({ length: NUM_COLS }, () =>
    Array.from({ length: NUM_ROWS }, () => randomSymbol(bet, inFreeSpins))
  );
}

function countSymbol(grid: SymbolKey[][], sym: SymbolKey): number {
  let n = 0;
  for (let col = 0; col < NUM_COLS; col++)
    for (let row = 0; row < NUM_ROWS; row++)
      if (grid[col][row] === sym) n++;
  return n;
}

function countWays(grid: SymbolKey[][]): { bestSymbol: SymbolKey | null; bestCols: number; bestWays: number } {
  let bestSymbol: SymbolKey | null = null;
  let bestCols = 0;
  let bestWays = 0;
  for (const symbol of PAY_SYMBOLS) {
    let ways = 1;
    let cols = 0;
    for (let col = 0; col < NUM_COLS; col++) {
      let count = 0;
      for (let row = 0; row < NUM_ROWS; row++) {
        if (grid[col][row] === symbol || grid[col][row] === WILD_SYMBOL) count++;
      }
      if (count === 0) break;
      ways *= count;
      cols++;
    }
    if (cols >= 3 && ways > bestWays) { bestWays = ways; bestCols = cols; bestSymbol = symbol; }
  }
  return { bestSymbol, bestCols, bestWays };
}

function findWinningCells(grid: SymbolKey[][], symbol: SymbolKey, cols: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < NUM_ROWS; r++)
      if (grid[c][r] === symbol || grid[c][r] === WILD_SYMBOL) cells.push([c, r]);
  return cells;
}

function applyCascade(grid: SymbolKey[][], cells: [number, number][]): SymbolKey[][] {
  const next = grid.map(col => [...col]);
  const remove = new Set(cells.map(([c, r]) => `${c},${r}`));
  for (let c = 0; c < NUM_COLS; c++) {
    const survivors = next[c].filter((_, r) => !remove.has(`${c},${r}`));
    while (survivors.length < NUM_ROWS) survivors.push(randomSymbol());
    for (let r = NUM_ROWS - 1, i = 0; r >= 0; r--, i++) next[c][r] = survivors[i];
  }
  return next;
}

// ── Reel column component ─────────────────────────────────────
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
    <div ref={viewportRef} className="uts-reel-viewport" data-testid={`reel-col-${col}`}>
      <div ref={stripRef} className="uts-reel-strip">
        {stripSyms.map((key, i) => (
          <div
            key={i}
            className="uts-cell"
            data-testid={i < NUM_ROWS ? `reel-cell-${col}-${i}` : undefined}
          >
            <img src={SYMBOL_IMGS[key]} alt={SYMBOL_LABEL[key]} className="uts-sym-img" />
            {i < NUM_ROWS && key === BONUS_SYMBOL && <em className="uts-tag bonus">BONUS</em>}
            {i < NUM_ROWS && key === WILD_SYMBOL  && <em className="uts-tag wild">WILD</em>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function UnderTheSeaPage() {
  const [, setLocation] = useLocation();
  const [coins, setCoins]           = useCoins();
  const [bet, setBet]               = useState(10);
  const [win, setWin]               = useState(0);
  const [bigWinLevel, setBigWinLevel] = useState<WinLevel | null>(null);
  const [message, setMessage]       = useState("Dive Deep • Win Big!");
  const [targetGrid, setTargetGrid] = useState<SymbolKey[][]>(makeGrid);
  const [spinningCols, setSpinningCols] = useState<boolean[]>(Array(NUM_COLS).fill(false));
  const [isSpinning, setIsSpinning]     = useState(false);
  const [showBubblePick, setShowBubblePick] = useState(false);
  const [pickedBubble, setPickedBubble]     = useState<number | null>(null);
  const [showShellPick, setShowShellPick]   = useState(false);
  const [pickedShell, setPickedShell]       = useState<number | null>(null);
  const [freeSpins, setFreeSpins]   = useState<number>(() => { const s = localStorage.getItem('jfp_fs_sea'); return s ? +s : 0; });
  const [showFSInfo, setShowFSInfo]         = useState(false);
  const [showBonusInfoPanel, setShowBonusInfoPanel] = useState(false);
  const [showPaytablePanel, setShowPaytablePanel]   = useState(false);
  const [multiplier, setMultiplier] = useState(1);
  const [isMuted, setIsMuted]       = useState(false);
  const [levelMsg, setLevelMsg]     = useState<string | null>(null);

  const timersRef    = useRef<ReturnType<typeof setTimeout>[]>([]);
  const freeSpinsRef = useRef(0);
  const spinGridRef  = useRef<SymbolKey[][]>([]);
  const spinCoinsRef = useRef(0);
  const spinBetRef   = useRef(0);
  const spinFSRef    = useRef(0);
  const spinMultRef  = useRef(1);
  // ref so applyOutcome can call doSpin without circular dependency
  const doSpinRef    = useRef<(coins: number, bet: number, fs: number, mult: number) => void>(() => {});
  const spinFnRef    = useRef<() => void>(() => {});
  // tracks actual coin balance after applyOutcome runs, for shell/bubble pick continuations
  const outcomeCoinsRef = useRef(10000);

  useEffect(() => {
    soundManager.init();
    soundManager.startAmbient("under-the-sea");
    return () => { soundManager.stopAmbient(); };
  }, []);

  const toggleMute = () => {
    const nowMuted = !isMuted;
    setIsMuted(nowMuted);
    soundManager.toggleMute();
  };

  useEffect(() => { freeSpinsRef.current = freeSpins; }, [freeSpins]);
  useEffect(() => {
    if (freeSpins > 0) localStorage.setItem('jfp_fs_sea', String(freeSpins));
    else localStorage.removeItem('jfp_fs_sea');
  }, [freeSpins]);

  const addTimer = (fn: () => void, delay: number) => {
    const t = setTimeout(fn, delay);
    timersRef.current.push(t);
    return t;
  };

  useEffect(() => () => { timersRef.current.forEach(clearTimeout); }, []);

  const [jackpots, setJackpots] = useState({ ...BASE_JACKPOTS });
  const jackpotsRef = useRef(jackpots);
  useEffect(() => { jackpotsRef.current = jackpots; }, [jackpots]);

  // Live jackpot ticker — simulates network-wide pool growth
  useEffect(() => {
    const id = setInterval(() => {
      setJackpots(prev => ({
        mini:  prev.mini  + Math.random() * 0.04 + 0.01,
        minor: prev.minor + Math.random() * 0.08 + 0.02,
        major: prev.major + Math.random() * 0.5  + 0.1,
        grand: prev.grand + Math.random() * 2    + 0.5,
      }));
    }, 2000);
    return () => clearInterval(id);
  }, []);

  const startBubblePick = () => {
    setPickedBubble(null);
    setShowBubblePick(true);
    soundManager.playBonusTrigger();
  };

  const chooseBubble = (index: number) => {
    if (pickedBubble !== null) return;
    const reward = getBonusRewards(bet)[index];
    const newTotal = freeSpinsRef.current + reward;
    setPickedBubble(index);
    setFreeSpins(newTotal);
    freeSpinsRef.current = newTotal;
    setMessage(`🐬 +${reward} Free Spins! Get ready…`);
    addTimer(() => {
      setShowBubblePick(false);
      // Auto-launch the first free spin — passes newTotal so the spin uses it
      doSpin(spinCoinsRef.current, spinBetRef.current, newTotal, spinMultRef.current);
    }, 1400);
  };

  const startShellPick = () => {
    setPickedShell(null);
    setShowShellPick(true);
    soundManager.playBonusTrigger();
  };

  const chooseShell = (index: number) => {
    if (pickedShell !== null) return;
    const rewards = getShellRewards(bet);
    const reward  = rewards[index];
    setPickedShell(index);
    const newCoins = outcomeCoinsRef.current + reward;
    setCoins(newCoins);
    outcomeCoinsRef.current = newCoins;
    setWin(reward);
    setMessage(`🐚 You found ${reward.toLocaleString()} coins!`);
    soundManager.playBigWin();
    addTimer(() => {
      setShowShellPick(false);
      const remainingFS = freeSpinsRef.current;
      if (remainingFS > 0) {
        // Continue free-spin chain
        doSpinRef.current(newCoins, spinBetRef.current, remainingFS, spinMultRef.current);
      }
      // if no free spins, isSpinning is already false — player spins manually
    }, 1800);
  };

  const applyOutcome = useCallback((grid: SymbolKey[][], coinsAfterBet: number, currentBet: number, currentFreeSpins: number, currentMultiplier: number) => {
    const bonusCount = countSymbol(grid, BONUS_SYMBOL);
    const wildCount  = countSymbol(grid, WILD_SYMBOL);

    if (wildCount >= 3) {
      startBubblePick();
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
    setMultiplier(cascMult);
    const newCoins = readCoins() + totalWin;
    setCoins(newCoins);
    outcomeCoinsRef.current = newCoins;
    setWin(totalWin);
    if (totalWin > 0) setBigWinLevel(getBigWinLevel(totalWin, currentBet));

    // Pearl bonus: 3+ shells → show shell pick game for a coin prize
    if (bonusCount >= 3) {
      if (totalWin > 0) {
        setMessage(`🐚 Pearl Bonus! +${totalWin.toLocaleString()} — Pick a shell!`);
        soundManager.playSmallWin();
      } else {
        setMessage("🐚 Pearl Bonus! Pick a shell for coins!");
      }
      const t = setTimeout(() => startShellPick(), 900);
      timersRef.current.push(t);
      return; // shell pick handler resumes the game
    }

    // Jackpot hit check — runs every spin, higher bets = better odds
    const jackpotHit = checkJackpotHit(currentBet);
    if (jackpotHit) {
      const prize = jackpotsRef.current[jackpotHit];
      setCoins(c => c + prize);
      outcomeCoinsRef.current += prize;
      setJackpots(prev => ({ ...prev, [jackpotHit]: BASE_JACKPOTS[jackpotHit] }));
      setMessage(`🏆 ${jackpotHit.toUpperCase()} JACKPOT! +${prize.toLocaleString()}`);
      soundManager.playJackpotWin();
    } else if (totalWin > 0) {
      setMessage(`Ocean Win! +${totalWin.toLocaleString()}`);
      if (totalWin >= currentBet * 20) soundManager.playJackpotWin();
      else if (totalWin >= currentBet * 5) soundManager.playBigWin();
      else soundManager.playSmallWin();
    } else {
      setMessage("Dive again!");
    }

    // Auto-continue free spins — capture remaining count right now before the timer fires
    const remainingFS = freeSpinsRef.current;
    if (remainingFS > 0) {
      const nextCoins = coinsAfterBet + totalWin;
      const nextMult  = cascMult;
      const t = setTimeout(() => {
        doSpinRef.current(nextCoins, currentBet, remainingFS, nextMult);
      }, 1400);
      timersRef.current.push(t);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSpin = useCallback((currentCoins: number, currentBet: number, currentFreeSpins: number, currentMultiplier: number) => {
    const nextGrid = makeGrid(currentBet, currentFreeSpins > 0);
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
      // Each bet contributes to the jackpot pools
      setJackpots(prev => ({
        mini:  prev.mini  + Math.floor(currentBet * 0.02),
        minor: prev.minor + Math.floor(currentBet * 0.06),
        major: prev.major + Math.floor(currentBet * 0.18),
        grand: prev.grand + Math.floor(currentBet * 0.60),
      }));
    }

    spinGridRef.current    = nextGrid;
    spinCoinsRef.current   = coinsAfterBet;
    spinBetRef.current     = currentBet;
    spinFSRef.current      = currentFreeSpins;
    spinMultRef.current    = currentMultiplier;

    soundManager.playButtonClick();
    setSpinningCols(Array(NUM_COLS).fill(true));

    const { leveledUp, level } = addSpin();
    if (leveledUp) {
      setLevelMsg(`Level Up! Now Level ${level} 🎉`);
      setTimeout(() => setLevelMsg(null), 3000);
    }

    for (let col = 0; col < NUM_COLS; col++) {
      const stopAt = 500 + col * 200;
      const c = col;
      addTimer(() => {
        setSpinningCols(prev => { const n = [...prev]; n[c] = false; return n; });
        soundManager.playReelStop(c);
        if (c === NUM_COLS - 1) {
          addTimer(() => {
            applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current, spinMultRef.current);
          }, 200);
        }
      }, stopAt);
    }
  }, [applyOutcome]);

  // Keep the ref current so applyOutcome can always call the latest doSpin
  doSpinRef.current = doSpin;

  const spin = () => {
    if (isSpinning || showBubblePick || showShellPick) return;
    const currentCoins = readCoins();
    if (freeSpins <= 0 && currentCoins < bet) { setMessage("Not enough coins!"); return; }
    doSpin(currentCoins, bet, freeSpins, multiplier);
  };

  spinFnRef.current = spin;

  useEffect(() => {
    if (!isSpinning && !showBubblePick && !showShellPick && !bigWinLevel && freeSpins > 0) {
      const t = setTimeout(() => spinFnRef.current(), 1200);
      return () => clearTimeout(t);
    }
  }, [isSpinning, showBubblePick, showShellPick, bigWinLevel, freeSpins]);

  const stopSpinNow = () => {
    if (!isSpinning) return;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setSpinningCols(Array(NUM_COLS).fill(false));
    for (let i = 0; i < NUM_COLS; i++) soundManager.playReelStop(i);
    const t = setTimeout(() => {
      applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current, spinMultRef.current);
    }, 700);
    timersRef.current.push(t);
  };

  return (
    <div className="uts-page">
      <div className="uts-shell">
        <header className="uts-topbar">
          <button className="uts-icon-btn" data-testid="button-back" onClick={() => setLocation("/")}>←</button>
          <div className="uts-titlebar">🌊 UNDER THE SEA</div>
          <div className="uts-coin-pill" data-testid="text-coin-balance">🐾 {coins.toLocaleString()}</div>
          <button className="uts-icon-btn" data-testid="button-sound" onClick={toggleMute}>{isMuted ? "🔇" : "🔊"}</button>
        </header>

        <section className="uts-jackpots">
          {/* Each card gets its own slice of the art image as background */}
          <div className="uts-jp-card mini" data-testid="jackpot-mini" style={{ backgroundImage: `url(${jackpotArtImg})` }}>
            <div className="uts-jp-bar"><span>MINI</span><strong>{jackpots.mini.toLocaleString()}</strong></div>
          </div>
          <div className="uts-jp-card minor" data-testid="jackpot-minor" style={{ backgroundImage: `url(${jackpotArtImg})` }}>
            <div className="uts-jp-bar"><span>MINOR</span><strong>{jackpots.minor.toLocaleString()}</strong></div>
          </div>
          <div className="uts-jp-card major" data-testid="jackpot-major" style={{ backgroundImage: `url(${jackpotArtImg})` }}>
            <div className="uts-jp-bar"><span>MAJOR</span><strong>{jackpots.major.toLocaleString()}</strong></div>
          </div>
          <div className="uts-jp-card grand" data-testid="jackpot-grand" style={{ backgroundImage: `url(${jackpotArtImg})` }}>
            <div className="uts-jp-bar"><span>GRAND</span><strong>{jackpots.grand.toLocaleString()}</strong></div>
          </div>
        </section>

        <section className="uts-hero">
          <img src={heroImg} alt="Under the Sea" className="uts-hero-img" />
          <div className="uts-hero-overlay">
            <div className="uts-message" data-testid="text-game-message">{message}</div>
          </div>
        </section>

        <section className="uts-machine-wrap">
          <div className="uts-machine">
            <div className="uts-reels-wrap" data-testid="reel-grid">
              {targetGrid.map((colSyms, col) => (
                <ReelColumn
                  key={col}
                  col={col}
                  finalSymbols={colSyms}
                  spinning={spinningCols[col]}
                />
              ))}
            </div>
            <div className="uts-ways-banner">729 WAYS TO WIN</div>
          </div>
        </section>

        <section className="uts-action-row">
          <div className="uts-secondary-grid">
            <button className="uts-secondary-btn" data-testid="button-free-spins" onClick={() => setShowFSInfo(true)}>FREE SPINS</button>
            <button className="uts-secondary-btn" data-testid="button-bonus-info" onClick={() => setShowBonusInfoPanel(true)}>BONUS INFO</button>
            <button className="uts-secondary-btn" data-testid="button-paytable" onClick={() => setShowPaytablePanel(true)}>PAYTABLE</button>
          </div>
          <button
            className={`uts-spin-btn${isSpinning && !showBubblePick && !showShellPick ? " uts-spin-stop" : ""}`}
            data-testid="button-spin"
            onClick={isSpinning && !showBubblePick && !showShellPick ? stopSpinNow : spin}
            disabled={showBubblePick || showShellPick}
          >
            {isSpinning && !showBubblePick && !showShellPick ? "STOP" : "SPIN"}
          </button>
        </section>

        <section className="uts-bet-row">
          <button className="uts-bet-btn" data-testid="button-bet-down" onClick={() => setBet(b => BET_LEVELS[Math.max(0, BET_LEVELS.indexOf(b) - 1)])}>−</button>
          <div className="uts-bet-display"><span>BET</span><strong data-testid="text-bet">{bet}</strong></div>
          <div className="uts-win-display"><span>WIN</span><strong data-testid="text-win">{win.toLocaleString()}</strong></div>
          <button className="uts-bet-btn" data-testid="button-bet-up" onClick={() => setBet(b => BET_LEVELS[Math.min(BET_LEVELS.length - 1, BET_LEVELS.indexOf(b) + 1)])}>+</button>
        </section>

        {freeSpins > 0 && (
          <div className="uts-free-spin-pill" data-testid="free-spin-pill">🐬 FREE SPINS: {freeSpins}</div>
        )}

        {levelMsg && (
          <div className="uts-level-toast" data-testid="level-up-toast">{levelMsg}</div>
        )}

        {showBubblePick && (
          <div className="uts-bonus-overlay" data-testid="bonus-overlay">
            <div className="uts-bonus-panel">
              <h2>🐬 Dolphin Bonus!</h2>
              <p>Pop a bubble to reveal your free spins</p>
              <div className="uts-bubble-grid">
                {getBonusRewards(bet).map((reward, index) => (
                  <button key={index} className="uts-bubble-pick" data-testid={`button-bubble-${index}`} onClick={() => chooseBubble(index)}>
                    {pickedBubble === index ? `${reward} Spins` : "🫧"}
                  </button>
                ))}
              </div>
              <div className="uts-bonus-note">
                3+ Dolphins trigger the free spin bubble pick!
              </div>
            </div>
          </div>
        )}

        {showShellPick && (
          <div className="uts-bonus-overlay" data-testid="shell-overlay">
            <div className="uts-bonus-panel uts-shell-panel">
              <h2>🐚 Pearl Shell Bonus!</h2>
              <p>Pick a shell to reveal hidden coins</p>
              <div className="uts-shell-grid">
                {getShellRewards(bet).map((reward, index) => (
                  <button
                    key={index}
                    className={`uts-shell-pick${pickedShell === index ? " uts-shell-revealed" : ""}`}
                    data-testid={`button-shell-${index}`}
                    onClick={() => chooseShell(index)}
                    disabled={pickedShell !== null}
                  >
                    {pickedShell === index ? (
                      <span className="uts-shell-coins">🐠 {reward.toLocaleString()}</span>
                    ) : (
                      <span className="uts-shell-icon">🐚</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="uts-bonus-note">
                3+ Pearl symbols reveal the Shell Bonus — pick the biggest prize!
              </div>
            </div>
          </div>
        )}

        {/* Free Spins Info */}
        {showFSInfo && (
          <div className="uts-bonus-overlay" data-testid="fs-info-overlay" onClick={() => setShowFSInfo(false)}>
            <div className="uts-bonus-panel uts-info-panel" onClick={e => e.stopPropagation()}>
              <h2>🐬 Free Spins</h2>
              {freeSpins > 0 && (
                <div className="uts-info-highlight">You have <strong>{freeSpins}</strong> free spins remaining!</div>
              )}
              <div className="uts-info-table">
                <div className="uts-info-row-item"><span>3+ Dolphins</span><span>Bubble pick for free spins</span></div>
                <div className="uts-info-row-item"><span>Free spin wins</span><span>2× multiplier minimum</span></div>
                <div className="uts-info-row-item"><span>Higher bet</span><span>More free spins on offer</span></div>
                <div className="uts-info-row-item"><span>During free spins</span><span>Dolphins appear much less</span></div>
              </div>
              <button className="uts-info-close" onClick={() => setShowFSInfo(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Bonus Info */}
        {showBonusInfoPanel && (
          <div className="uts-bonus-overlay" data-testid="bonus-info-overlay" onClick={() => setShowBonusInfoPanel(false)}>
            <div className="uts-bonus-panel uts-info-panel" onClick={e => e.stopPropagation()}>
              <h2>🌊 Bonus Guide</h2>
              <div className="uts-info-table">
                <div className="uts-info-row-item uts-info-header"><span>Trigger</span><span>Reward</span></div>
                <div className="uts-info-row-item"><span>🐬 3+ Dolphins</span><span>Pick bubble → free spins</span></div>
                <div className="uts-info-row-item"><span>🐚 3+ Pearls</span><span>Shell game — win coins</span></div>
                <div className="uts-info-row-item"><span>🐬 WILD</span><span>Substitutes any pay symbol</span></div>
                <div className="uts-info-row-item"><span>Cascade wins</span><span>Winners removed, new drop in</span></div>
                <div className="uts-info-row-item"><span>Free spin cascades</span><span>2× multiplier on all wins</span></div>
              </div>
              <button className="uts-info-close" onClick={() => setShowBonusInfoPanel(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Paytable */}
        {showPaytablePanel && (
          <div className="uts-bonus-overlay" data-testid="paytable-overlay" onClick={() => setShowPaytablePanel(false)}>
            <div className="uts-bonus-panel uts-info-panel" onClick={e => e.stopPropagation()}>
              <h2>💰 Paytable</h2>
              <p style={{ color: "rgba(150,220,255,0.7)", fontSize: 11, margin: "0 0 10px" }}>Ways wins — match from left · Bet: <strong style={{color:"#7eeeff"}}>{bet}</strong></p>
              <div className="uts-info-table">
                <div className="uts-info-row-item uts-info-header"><span>Symbol</span><span>3→4→5→6 cols</span></div>
                {([
                  { sym: "🐢 Turtle",    mults: [2, 5, 12, 30] },
                  { sym: "🐠 Clownfish", mults: [2, 5, 12, 30] },
                  { sym: "🌟 Starfish",  mults: [3, 6, 15, 40] },
                  { sym: "🦀 Seahorse",  mults: [3, 6, 15, 40] },
                  { sym: "🪼 Jellyfish", mults: [4, 8, 20, 50] },
                ] as const).map(({ sym, mults }) => (
                  <div key={sym} className="uts-info-row-item">
                    <span>{sym}</span>
                    <span>{mults.map(m => (m * bet).toLocaleString()).join(" · ")}</span>
                  </div>
                ))}
              </div>
              <button className="uts-info-close" onClick={() => setShowPaytablePanel(false)}>CLOSE</button>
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
