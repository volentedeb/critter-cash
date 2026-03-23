import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCoins, readCoins } from "@/hooks/use-coins";
import { BigWinOverlay, getBigWinLevel, type WinLevel } from "@/components/BigWinOverlay";
import heroImg    from "@assets/generated_images/monkey-jungle/game-bg.png";
import jackpotArt from "@assets/generated_images/monkey-jungle/jackpot-art.png";
import imgWild    from "@assets/generated_images/monkey-jungle/wild-monkey.png";
import imgBonus   from "@assets/generated_images/monkey-jungle/bonus-vine.png";
import imgGorilla from "@assets/generated_images/monkey-jungle/gorilla.png";
import imgToucan  from "@assets/generated_images/monkey-jungle/toucan.png";
import imgParrot  from "@assets/generated_images/monkey-jungle/parrot.png";
import imgFrog    from "@assets/generated_images/monkey-jungle/frog.png";
import imgBanana  from "@assets/generated_images/monkey-jungle/banana.png";
import imgLeaf    from "@assets/generated_images/monkey-jungle/leaf.png";
import "./MonkeyJunglePage.css";
import "@/components/InfoPanels.css";

// ── constants ─────────────────────────────────────────────────
type SymbolKey = "wild" | "bonus" | "gorilla" | "toucan" | "parrot" | "frog" | "banana" | "leaf";

const SYMBOL_IMGS: Record<SymbolKey, string> = {
  wild:    imgWild,
  bonus:   imgBonus,
  gorilla: imgGorilla,
  toucan:  imgToucan,
  parrot:  imgParrot,
  frog:    imgFrog,
  banana:  imgBanana,
  leaf:    imgLeaf,
};

const SYMBOL_LABEL: Record<SymbolKey, string> = {
  wild:    "WILD",
  bonus:   "BONUS",
  gorilla: "Gorilla",
  toucan:  "Toucan",
  parrot:  "Parrot",
  frog:    "Tree Frog",
  banana:  "Banana",
  leaf:    "Leaf",
};

const SYMBOL_EMOJI: Record<SymbolKey, string> = {
  wild:    "🐒",
  bonus:   "🌿",
  gorilla: "🦍",
  toucan:  "🦜",
  parrot:  "🦚",
  frog:    "🐸",
  banana:  "🍌",
  leaf:    "🍃",
};

const SYMBOLS: SymbolKey[]     = ["wild", "bonus", "gorilla", "toucan", "parrot", "frog", "banana", "leaf"];
const BONUS_SYMBOL: SymbolKey  = "bonus";
const WILD_SYMBOL: SymbolKey   = "wild";
const PAY_SYMBOLS: SymbolKey[] = ["gorilla", "toucan", "parrot", "frog", "banana", "leaf"];

const NUM_COLS    = 5;
const NUM_ROWS    = 3;
const CELL_H      = 76;
const RAND_COUNT  = 20;
const SPIN_START_Y = RAND_COUNT * CELL_H;
const LANDING_Y   = 0;
const MAX_SPEED   = 35;
const ACCEL_MS    = 250;
const DECEL_BUFFER = 4 * CELL_H;
const BOUNCE      = Math.round(CELL_H * 0.25);
const MAX_BLUR    = 10;

const SYMBOL_WEIGHTS: Record<SymbolKey, number> = {
  leaf: 40, banana: 35, frog: 18, parrot: 13, toucan: 9, gorilla: 6, bonus: 4, wild: 3,
};
const BET_LEVELS = [10, 25, 50, 100, 250, 500];

// Pay multipliers per symbol × columns matched
const PAY_TABLE: Record<string, Record<number, number>> = {
  gorilla: { 3: 10, 4: 28,  5: 70  },
  toucan:  { 3: 7,  4: 17,  5: 42  },
  parrot:  { 3: 4,  4: 10,  5: 24  },
  frog:    { 3: 3,  4: 7,   5: 17  },
  banana:  { 3: 2,  4: 5,   5: 10  },
  leaf:    { 3: 1,  4: 3,   5: 7   },
};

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
  const boosted: Record<SymbolKey, number> = {
    ...SYMBOL_WEIGHTS,
    wild:  SYMBOL_WEIGHTS.wild  + wildBoost,
    bonus: SYMBOL_WEIGHTS.bonus + bonusBoost,
  };
  const total = Object.values(boosted).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const key of SYMBOLS) {
    r -= boosted[key];
    if (r <= 0) return key;
  }
  return "leaf";
}

function makeGrid(bet: number = 10): SymbolKey[][] {
  return Array.from({ length: NUM_COLS }, () =>
    Array.from({ length: NUM_ROWS }, () => randomSymbol(bet))
  );
}

function countSymbol(grid: SymbolKey[][], sym: SymbolKey): number {
  let n = 0;
  for (let c = 0; c < NUM_COLS; c++)
    for (let r = 0; r < NUM_ROWS; r++)
      if (grid[c][r] === sym) n++;
  return n;
}

function evaluateGrid(
  grid: SymbolKey[][],
  bet: number,
  betMult: number,
): {
  winAmount: number;
  winningCells: Set<string>;
  bestSymbol: SymbolKey | null;
  bestCols: number;
} {
  let winAmount = 0;
  const winningCells = new Set<string>();
  let bestSymbol: SymbolKey | null = null;
  let bestCols = 0;

  for (const sym of PAY_SYMBOLS) {
    let cols = 0;
    for (let c = 0; c < NUM_COLS; c++) {
      const hasMatch = grid[c].some((s) => s === sym || s === WILD_SYMBOL);
      if (hasMatch) cols++;
      else break;
    }
    if (cols >= 3) {
      const mult = PAY_TABLE[sym]?.[cols] ?? 0;
      const payout = mult * bet * betMult;
      if (payout > 0) {
        winAmount += payout;
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < NUM_ROWS; r++) {
            if (grid[c][r] === sym || grid[c][r] === WILD_SYMBOL) {
              winningCells.add(`${c}-${r}`);
            }
          }
        }
        if (cols > bestCols) { bestCols = cols; bestSymbol = sym; }
      }
    }
  }

  return { winAmount, winningCells, bestSymbol, bestCols };
}

// ── ReelColumn ─────────────────────────────────────────────────
function ReelColumn({
  col,
  finalSymbols,
  spinning,
  winningCells,
}: {
  col: number;
  finalSymbols: SymbolKey[];
  spinning: boolean;
  winningCells: Set<string>;
}) {
  const viewportRef  = useRef<HTMLDivElement>(null);
  const stripRef     = useRef<HTMLDivElement>(null);
  const yRef         = useRef<number>(LANDING_Y);
  const rafRef       = useRef<number | null>(null);
  const phaseRef     = useRef<"idle" | "spinning" | "stopping">("idle");
  const stripSymsRef = useRef<SymbolKey[]>([
    ...finalSymbols,
    ...Array.from({ length: RAND_COUNT }, () => randomSymbol()),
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
        ...Array.from({ length: RAND_COUNT }, () => randomSymbol()),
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
    <div ref={viewportRef} className="mj-reel-viewport" data-testid={`reel-col-${col}`}>
      <div ref={stripRef} className="mj-reel-strip">
        {stripSyms.map((key, i) => {
          const isVisible = i < NUM_ROWS;
          const isWin = isVisible && winningCells.has(`${col}-${i}`);
          return (
            <div
              key={i}
              className={`mj-cell${isWin ? " win-cell" : ""}`}
              data-testid={isVisible ? `reel-cell-${col}-${i}` : undefined}
            >
              <img
                src={SYMBOL_IMGS[key]}
                alt={SYMBOL_LABEL[key]}
                className={`mj-sym-img${isWin ? " win" : ""}`}
                loading="eager"
                decoding="auto"
                onError={(e) => {
                  const el = e.currentTarget;
                  el.style.display = "none";
                  const fb = el.nextElementSibling as HTMLElement | null;
                  if (fb && fb.classList.contains("mj-sym-fallback")) fb.style.display = "flex";
                }}
              />
              <span className="mj-sym-fallback" aria-hidden="true">{SYMBOL_EMOJI[key]}</span>
              {isVisible && key === BONUS_SYMBOL && <em className="mj-tag bonus">BONUS</em>}
              {isVisible && key === WILD_SYMBOL   && <em className="mj-tag wild">WILD</em>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function MonkeyJunglePage() {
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
  const [message, setMessage] = useState("Wild Monkeys + Free Spins!");
  const [targetGrid, setTargetGrid] = useState<SymbolKey[][]>(makeGrid);
  const [spinningCols, setSpinningCols] = useState<boolean[]>(Array(NUM_COLS).fill(false));
  const [isSpinning, setIsSpinning]     = useState(false);
  const [winningCells, setWinningCells] = useState<Set<string>>(new Set());
  const [showBonusPick, setShowBonusPick]   = useState(false);
  const [pickedVine, setPickedVine]         = useState<number | null>(null);
  const [freeSpins, setFreeSpins]           = useState<number>(() => { const s = localStorage.getItem('jfp_fs_monkey'); return s ? +s : 0; });
  const [isMuted, setIsMuted]               = useState(false);

  const [jackpots, setJackpots] = useState({
    mini: 23, minor: 45, major: 122, grand: 500,
  });

  const timersRef    = useRef<ReturnType<typeof setTimeout>[]>([]);
  const freeSpinsRef = useRef(0);
  const spinGridRef  = useRef<SymbolKey[][]>([]);
  const spinCoinsRef = useRef(0);
  const spinBetRef   = useRef(0);
  const doSpinRef    = useRef<((coins: number, bet: number, fs: number) => void) | null>(null);

  useEffect(() => { freeSpinsRef.current = freeSpins; }, [freeSpins]);
  useEffect(() => {
    if (freeSpins > 0) localStorage.setItem('jfp_fs_monkey', String(freeSpins));
    else localStorage.removeItem('jfp_fs_monkey');
  }, [freeSpins]);
  useEffect(() => () => { timersRef.current.forEach(clearTimeout); }, []);

  useEffect(() => {
    Object.values(SYMBOL_IMGS).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      setJackpots((p) => ({
        mini:  p.mini  + Math.random() * 0.04 + 0.01,
        minor: p.minor + Math.random() * 0.08 + 0.02,
        major: p.major + Math.random() * 0.5  + 0.1,
        grand: p.grand + Math.random() * 2    + 0.5,
      }));
    }, 2000);
    return () => clearInterval(iv);
  }, []);

  const addTimer = (fn: () => void, delay: number) => {
    const t = setTimeout(fn, delay);
    timersRef.current.push(t);
    return t;
  };

  const toggleMute = () => setIsMuted((m) => !m);

  const startBonusPick = () => {
    setPickedVine(null);
    setShowBonusPick(true);
  };

  const chooseVine = (index: number) => {
    if (pickedVine !== null) return;
    const reward = getBonusRewards(spinBetRef.current)[index];
    const newTotal = Math.min(8, freeSpinsRef.current + reward);
    setPickedVine(index);
    setFreeSpins(newTotal);
    freeSpinsRef.current = newTotal;
    setMessage(`+${reward} Free Spins! Total: ${newTotal}`);
    setTimeout(() => {
      setShowBonusPick(false);
      setIsSpinning(false);
    }, 1200);
  };

  const applyOutcome = useCallback((
    grid: SymbolKey[][],
    coinsAfterBet: number,
    currentBet: number,
    currentFreeSpins: number,
  ) => {
    const bonusCount = countSymbol(grid, BONUS_SYMBOL);
    const wildCount  = countSymbol(grid, WILD_SYMBOL);

    if (wildCount >= 3) {
      startBonusPick();
      return;
    }

    setIsSpinning(false);

    const betMult = getBetMultiplier(currentBet) * (currentFreeSpins > 0 ? 2 : 1);
    const { winAmount, winningCells: wCells } = evaluateGrid(grid, currentBet, betMult);
    const newCoins = readCoins() + winAmount;

    setWinningCells(wCells);
    setCoins(newCoins);
    setWin(winAmount);
    if (winAmount > 0) setBigWinLevel(getBigWinLevel(winAmount, currentBet));

    if (currentFreeSpins > 0) {
      const remaining = currentFreeSpins;
      setMessage(winAmount > 0
        ? `Free Spin Win! +${winAmount.toLocaleString()} · ${remaining} left`
        : `${remaining} Free Spin${remaining !== 1 ? "s" : ""} remaining…`
      );
      if (wCells.size > 0) {
        setTimeout(() => setWinningCells(new Set()), 800);
      }
      addTimer(() => {
        doSpinRef.current?.(newCoins, currentBet, currentFreeSpins);
      }, winAmount > 0 ? 1600 : 900);
      return;
    }

    if (winAmount > 0) {
      setMessage(`Jungle Win! +${winAmount.toLocaleString()}`);
      if (wCells.size > 0) {
        setTimeout(() => setWinningCells(new Set()), 2400);
      }
    } else if (bonusCount >= 3) {
      setMessage("Vine Bonus Activated!");
    } else {
      setMessage("Spin again!");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSpin = useCallback((
    currentCoins: number,
    currentBet: number,
    currentFreeSpins: number,
  ) => {
    const nextGrid = makeGrid(currentBet);
    setTargetGrid(nextGrid);
    setIsSpinning(true);
    setWin(0);
    setWinningCells(new Set());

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

    spinGridRef.current  = nextGrid;
    spinCoinsRef.current = coinsAfterBet;
    spinBetRef.current   = currentBet;

    setSpinningCols(Array(NUM_COLS).fill(true));

    for (let col = 0; col < NUM_COLS; col++) {
      const stopAt = 500 + col * 140;
      const c = col;
      addTimer(() => {
        setSpinningCols((prev) => { const n = [...prev]; n[c] = false; return n; });
        if (c === NUM_COLS - 1) {
          addTimer(() => {
            applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, freeSpinsRef.current);
          }, 200);
        }
      }, stopAt);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyOutcome]);

  useEffect(() => { doSpinRef.current = doSpin; }, [doSpin]);

  const spin = () => {
    if (isSpinning || showBonusPick) return;
    const currentCoins = readCoins();
    if (freeSpins <= 0 && currentCoins < bet) { setMessage("Not enough coins!"); return; }
    doSpin(currentCoins, bet, freeSpins);
  };

  useEffect(() => { spinFnRef.current = spin; });
  useEffect(() => {
    if (!isSpinning && !showBonusPick && !bigWinLevel && autoSpinRef.current > 0) {
      const n = autoSpinRef.current - 1;
      autoSpinRef.current = n;
      setAutoSpinCount(n);
      const t = setTimeout(() => spinFnRef.current(), 600);
      return () => clearTimeout(t);
    }
    if (!isSpinning && !showBonusPick && !bigWinLevel && freeSpins > 0) {
      const t = setTimeout(() => spinFnRef.current(), 1200);
      return () => clearTimeout(t);
    }
  }, [isSpinning, showBonusPick, bigWinLevel, freeSpins]);

  const stopAutoSpin = () => { autoSpinRef.current = 0; setAutoSpinCount(0); };

  const stopSpinNow = () => {
    if (!isSpinning) return;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setSpinningCols(Array(NUM_COLS).fill(false));
    addTimer(() => {
      applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, freeSpinsRef.current);
    }, 700);
  };

  const fmtJp = (n: number) => Math.floor(n).toLocaleString();

  return (
    <div className="mj-page">
      <div className="mj-shell">

        {/* Topbar */}
        <header className="mj-topbar">
          <button className="mj-icon-btn" data-testid="button-back" onClick={() => setLocation("/")}>←</button>
          <div className="mj-titlebar">🐒 Monkey Jungle</div>
          <div className="mj-coin-pill" data-testid="text-coin-balance">🐾 {coins.toLocaleString()}</div>
          <button className="mj-icon-btn" data-testid="button-sound" onClick={toggleMute}>{isMuted ? "🔇" : "🔊"}</button>
          <button className="mj-icon-btn" data-testid="button-shop" onClick={() => setLocation("/shop")}>🛒</button>
        </header>

        {/* Jackpot cards — sliced from jackpot-art.png */}
        <section className="mj-jackpots">
          {(["mini","minor","major","grand"] as const).map((tier) => (
            <div
              key={tier}
              className={`mj-jp-card ${tier}`}
              data-testid={`jackpot-${tier}`}
              style={{ backgroundImage: `url(${jackpotArt})` }}
            >
              <div className="mj-jp-bar">
                <span>{tier.toUpperCase()}</span>
                <strong>{fmtJp(jackpots[tier])}</strong>
              </div>
            </div>
          ))}
        </section>

        {/* Hero banner */}
        <section className="mj-hero">
          <img src={heroImg} alt="Monkey Jungle" className="mj-hero-img" />
          <div className="mj-hero-overlay">
            <div className="mj-message" data-testid="text-game-message">{message}</div>
          </div>
        </section>

        {/* Slot machine */}
        <section className="mj-machine-wrap">
          <div className="mj-machine">
            <div className="mj-reels-wrap" data-testid="reel-grid">
              {targetGrid.map((colSyms, col) => (
                <ReelColumn
                  key={col}
                  col={col}
                  finalSymbols={colSyms}
                  spinning={spinningCols[col]}
                  winningCells={winningCells}
                />
              ))}
            </div>
            <div className="mj-ways-banner">243 WAYS TO WIN</div>
          </div>
        </section>

        {/* Win display */}
        {win > 0 && !isSpinning && (
          <div className="mj-win-overlay" data-testid="win-display">
            <span>YOU WON</span>
            <strong>+{win.toLocaleString()}</strong>
          </div>
        )}

        {/* Action row */}
        <section className="mj-action-row">
          <div className="mj-secondary-grid">
            <button className="mj-secondary-btn" data-testid="button-autospin"
              onClick={() => autoSpinCount > 0 ? stopAutoSpin() : setShowAutoSpinPicker(p => !p)}>
              {autoSpinCount > 0 ? `AUTO: ${autoSpinCount}` : "AUTOSPIN"}
            </button>
            <button className="mj-secondary-btn" data-testid="button-bonus-info" onClick={() => setShowBonusInfo(true)}>BONUS INFO</button>
            <button className="mj-secondary-btn" data-testid="button-paytable" onClick={() => setShowPaytable(true)}>PAYTABLE</button>
          </div>
          <button
            className={`mj-spin-btn${isSpinning && !showBonusPick ? " mj-spin-stop" : ""}`}
            data-testid="button-spin"
            onClick={isSpinning && !showBonusPick ? stopSpinNow : spin}
            disabled={showBonusPick}
          >
            {isSpinning && !showBonusPick ? "STOP" : "SPIN"}
          </button>
        </section>

        {/* Bet row */}
        <section className="mj-bet-row">
          <button
            className="mj-bet-btn"
            data-testid="button-bet-down"
            onClick={() => setBet((b) => BET_LEVELS[Math.max(0, BET_LEVELS.indexOf(b) - 1)])}
            disabled={isSpinning}
          >−</button>
          <div className="mj-bet-display">
            <span>BET</span>
            <strong data-testid="text-bet">{bet}</strong>
          </div>
          <div className="mj-win-display">
            <span>WIN</span>
            <strong data-testid="text-win">{win.toLocaleString()}</strong>
          </div>
          <button
            className="mj-bet-btn"
            data-testid="button-bet-up"
            onClick={() => setBet((b) => BET_LEVELS[Math.min(BET_LEVELS.length - 1, BET_LEVELS.indexOf(b) + 1)])}
            disabled={isSpinning}
          >+</button>
        </section>

        {/* Free spins indicator */}
        {freeSpins > 0 && (
          <div className="mj-free-spin-pill" data-testid="free-spin-pill">
            🐒 FREE SPINS: {freeSpins}
          </div>
        )}

        {/* AutoSpin picker */}
        {showAutoSpinPicker && (
          <div className="mj-bonus-overlay" data-testid="autospin-overlay" onClick={() => setShowAutoSpinPicker(false)}>
            <div className="mj-bonus-panel" onClick={e => e.stopPropagation()}>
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
          <div className="mj-bonus-overlay" data-testid="bonus-info-overlay" onClick={() => setShowBonusInfo(false)}>
            <div className="mj-bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>🐒 Bonus Guide</h2>
              <div className="info-table">
                <div className="info-row info-header"><span>Trigger</span><span>Reward</span></div>
                <div className="info-row"><span>🌿 Vine WILD</span><span>Substitutes all pay symbols</span></div>
                <div className="info-row"><span>3+ 🌿 Vine WILDs</span><span>Monkey Pick — free spins</span></div>
                <div className="info-row"><span>Payline wins</span><span>243 ways to win</span></div>
                <div className="info-row"><span>Free spin wins</span><span>Extra wilds added to reels</span></div>
              </div>
              <button className="info-close" onClick={() => setShowBonusInfo(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Paytable overlay */}
        {showPaytable && (
          <div className="mj-bonus-overlay" data-testid="paytable-overlay" onClick={() => setShowPaytable(false)}>
            <div className="mj-bonus-panel" onClick={e => e.stopPropagation()}>
              <h2>💰 Paytable</h2>
              <p style={{ color: "rgba(255,220,150,0.7)", fontSize: 11, margin: "0 0 8px" }}>
                3 → 4 → 5 of a kind · Bet: <strong style={{ color: "#FFE55C" }}>{bet}</strong>
              </p>
              <div className="info-table">
                <div className="info-row info-header"><span>Symbol</span><span>3× → 4× → 5×</span></div>
                {(["gorilla","toucan","parrot","frog","banana","leaf"] as const).map(sym => (
                  <div key={sym} className="info-row">
                    <span>{SYMBOL_LABEL[sym]}</span>
                    <span>{[3,4,5].map(c => (PAY_TABLE[sym][c] * bet).toLocaleString()).join(" · ")}</span>
                  </div>
                ))}
              </div>
              <button className="info-close" onClick={() => setShowPaytable(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Wild vine bonus overlay */}
        {showBonusPick && (
          <div className="mj-bonus-overlay" data-testid="bonus-overlay">
            <div className="mj-bonus-panel">
              <h2>🐒 Wild Monkey Bonus!</h2>
              <p>Pick a vine to reveal your free spins</p>
              <div className="mj-vine-grid">
                {getBonusRewards(bet).map((reward, index) => (
                  <button
                    key={index}
                    className="mj-vine-btn"
                    data-testid={`button-vine-${index}`}
                    onClick={() => chooseVine(index)}
                  >
                    {pickedVine === index ? `${reward} FS` : "🌿"}
                  </button>
                ))}
              </div>
              <div className="mj-bonus-note">
                3+ Wild Monkeys trigger the free-spin vine pick. 3+ Bonus Vines activate the cascade multiplier.
              </div>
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
