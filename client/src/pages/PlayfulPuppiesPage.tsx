import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCoins, readCoins } from "@/hooks/use-coins";
import { BigWinOverlay, getBigWinLevel, type WinLevel } from "@/components/BigWinOverlay";
import { soundManager } from "@/lib/sounds";
import heroImg from "@assets/generated_images/playful-puppies/hero-scene.png";
import puppyBonusImg from "@assets/D55F38A2-8BAF-4395-A27E-FDF688407826_1773780472613.png";
import imgGolden from "@assets/generated_images/playful-puppies/golden.png";
import imgCorgi from "@assets/generated_images/playful-puppies/corgi.png";
import imgPug from "@assets/generated_images/playful-puppies/pug.png";
import imgBone from "@assets/generated_images/playful-puppies/bone.png";
import imgBall from "@assets/generated_images/playful-puppies/ball.png";
import imgBowl from "@assets/generated_images/playful-puppies/bowl.png";
import imgWild from "@assets/generated_images/playful-puppies/wild.png";
import imgBonus from "@assets/generated_images/playful-puppies/bonus.png";
import "./PlayfulPuppiesPage.css";
import "@/components/InfoPanels.css";

// ── constants ─────────────────────────────────────────────────
type SymbolKey = "golden" | "corgi" | "pug" | "bone" | "ball" | "bowl" | "wild" | "bonus";

const BONUS_SYMBOL: SymbolKey = "bonus";
const WILD_SYMBOL:  SymbolKey = "wild";
const PAY_SYMBOLS:  SymbolKey[] = ["golden","corgi","pug","bone","ball","bowl"];

const SYMBOL_WEIGHTS: Record<SymbolKey, number> = {
  golden: 15, corgi: 15, pug: 15, bone: 30, ball: 15, bowl: 30, wild: 4, bonus: 4,
};
const WEIGHT_TOTAL = Object.values(SYMBOL_WEIGHTS).reduce((a,b)=>a+b,0);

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

const SYMBOL_IMGS: Record<SymbolKey, string> = {
  golden: imgGolden, corgi: imgCorgi, pug: imgPug, bone: imgBone,
  ball: imgBall, bowl: imgBowl, wild: imgWild, bonus: imgBonus,
};
const SYMBOL_EMOJI: Record<SymbolKey, string> = {
  golden:"🐶", corgi:"🐕", pug:"🐩", bone:"🦴", ball:"🎾", bowl:"🍲", wild:"🐾", bonus:"💜",
};

const NUM_COLS    = 6;
const NUM_ROWS    = 3;   // Fixed 3 rows per column — matches reference
const CELL_H      = 82;  // Larger cells so symbols are clearly visible
const RAND_COUNT  = 20;
const SPIN_START_Y = RAND_COUNT * CELL_H;
const MAX_SPEED   = 32;
const ACCEL_MS    = 250;
const DECEL_BUFFER = 4 * CELL_H;
const BOUNCE      = Math.round(CELL_H * 0.25);
const MAX_BLUR    = 10;
const FIXED_HEIGHTS = Array<number>(NUM_COLS).fill(NUM_ROWS);

const BASE_JACKPOTS = { mini: 23, minor: 45, major: 122, grand: 500 };

// ── helpers ──────────────────────────────────────────────────
function weightedRandom(bet: number = 10): SymbolKey {
  const wildBoost  = bet >= 500 ? 4 : bet >= 250 ? 3 : bet >= 100 ? 2 : bet >= 50 ? 1 : 0;
  const bonusBoost = bet >= 500 ? 2 : bet >= 250 ? 1 : bet >= 100 ? 1 : 0;
  const boosted = { ...SYMBOL_WEIGHTS, wild: SYMBOL_WEIGHTS.wild + wildBoost, bonus: SYMBOL_WEIGHTS.bonus + bonusBoost };
  const total = Object.values(boosted).reduce((a,b)=>a+b,0);
  let r = Math.random() * total;
  for (const [key, w] of Object.entries(boosted) as [SymbolKey,number][]) {
    r -= w;
    if (r <= 0) return key;
  }
  return "bowl";
}

function makeGrid(bet: number = 10): SymbolKey[][] {
  return Array.from({ length: NUM_COLS }, () =>
    Array.from({ length: NUM_ROWS }, () => weightedRandom(bet))
  );
}

// 6 columns × 3 rows all-ways = 216 ways to win (matches reference)
const WAYS_COUNT = 216;

function countSymbol(grid: SymbolKey[][], sym: SymbolKey) {
  return grid.reduce((acc,col) => acc + col.filter(s=>s===sym).length, 0);
}

function countMegaways(grid: SymbolKey[][]): { bestSymbol: SymbolKey|null; bestWays:number; bestCols:number } {
  let bestWays=0, bestCols=0;
  let bestSymbol: SymbolKey|null = null;
  for (const sym of PAY_SYMBOLS) {
    let ways=1, cols=0;
    for (let c=0; c<grid.length; c++) {
      const n = grid[c].filter(s=>s===sym||s===WILD_SYMBOL).length;
      if (n>0) { ways*=n; cols++; } else break;
    }
    if (cols>=3 && ways>bestWays) { bestWays=ways; bestSymbol=sym; bestCols=cols; }
  }
  return { bestSymbol, bestWays, bestCols };
}

function findWinningCells(grid: SymbolKey[][], sym: SymbolKey, cols: number): [number,number][] {
  const hits: [number,number][] = [];
  for (let c=0; c<cols; c++)
    for (let r=0; r<grid[c].length; r++)
      if (grid[c][r]===sym||grid[c][r]===WILD_SYMBOL) hits.push([c,r]);
  return hits;
}

function applyCascade(grid: SymbolKey[][], hits: [number,number][]): SymbolKey[][] {
  const rm = new Set(hits.map(([c,r])=>`${c}-${r}`));
  return grid.map((col,c) => {
    const survivors = col.filter((_,r)=>!rm.has(`${c}-${r}`));
    while (survivors.length < col.length) survivors.unshift(weightedRandom());
    return survivors;
  });
}

/** Expanding wilds: any column containing a wild becomes all-wild */
function expandWilds(grid: SymbolKey[][]): SymbolKey[][] {
  return grid.map(col =>
    col.some(s => s === WILD_SYMBOL)
      ? (Array(col.length).fill(WILD_SYMBOL) as SymbolKey[])
      : [...col]
  );
}

// ── SymbolImg ─────────────────────────────────────────────────
function SymbolImg({ id }: { id: SymbolKey }) {
  const [err, setErr] = useState(false);
  if (err) return <span className="pp-sym-emoji">{SYMBOL_EMOJI[id]}</span>;
  return (
    <img src={SYMBOL_IMGS[id]} alt={id} className="pp-sym-img"
      onError={()=>setErr(true)} draggable={false} />
  );
}

// ── ReelColumn (Megaways — variable height per spin) ──────────
function ReelColumn({ col, numRows, finalSymbols, spinning, highlighted, isExpanding }: {
  col: number;
  numRows: number;
  finalSymbols: SymbolKey[];
  spinning: boolean;
  highlighted: [number,number][];
  isExpanding?: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stripRef    = useRef<HTMLDivElement>(null);
  const yRef        = useRef(0);
  const rafRef      = useRef<number|null>(null);
  const phaseRef    = useRef<"idle"|"spinning"|"stopping">("idle");

  const stripSymsRef = useRef<SymbolKey[]>([
    ...finalSymbols,
    ...Array.from({ length: RAND_COUNT }, weightedRandom),
  ]);
  const [stripSyms, setStripSyms] = useState<SymbolKey[]>(stripSymsRef.current);

  const applyY = (y: number) => {
    yRef.current = y;
    if (stripRef.current) stripRef.current.style.transform = `translateY(${-y}px)`;
  };
  const applyBlur = (px: number) => {
    if (viewportRef.current)
      viewportRef.current.style.filter = px>0.3 ? `blur(${px.toFixed(1)}px)` : "";
  };
  const cancelRaf = () => {
    if (rafRef.current!==null) { cancelAnimationFrame(rafRef.current); rafRef.current=null; }
  };

  useEffect(() => {
    if (spinning && phaseRef.current !== "spinning") {
      phaseRef.current = "spinning";
      cancelRaf();

      const newStrip: SymbolKey[] = [
        ...finalSymbols,
        ...Array.from({ length: RAND_COUNT }, weightedRandom),
      ];
      stripSymsRef.current = newStrip;
      setStripSyms([...newStrip]);
      applyBlur(MAX_BLUR);
      applyY(SPIN_START_Y);

      const spinStart = performance.now();
      const tick = (now: number) => {
        if (phaseRef.current !== "spinning") return;
        const t = Math.min((now-spinStart)/ACCEL_MS, 1);
        const speed = MAX_SPEED * (t<1 ? t*t : 1);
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
      for (let r=0; r<numRows && r<finalSymbols.length; r++) updated[r]=finalSymbols[r];
      stripSymsRef.current = updated;
      setStripSyms([...updated]);
      applyY(DECEL_BUFFER);
      applyBlur(MAX_BLUR);

      const duration=700, startTime=performance.now();
      const decel = (now: number) => {
        if (phaseRef.current !== "stopping") return;
        const t = Math.min((now-startTime)/duration, 1);
        let y: number;
        if (t<0.75) {
          const t1=t/0.75, eased=1-Math.pow(1-t1,3);
          y = DECEL_BUFFER + (-BOUNCE-DECEL_BUFFER)*eased;
        } else {
          const t2=(t-0.75)/0.25, eased=1-Math.pow(1-t2,2);
          y = -BOUNCE + BOUNCE*eased;
        }
        applyY(y);
        applyBlur(MAX_BLUR*Math.pow(1-t,2));
        if (t<1) { rafRef.current = requestAnimationFrame(decel); }
        else { applyY(0); applyBlur(0); phaseRef.current="idle"; }
      };
      rafRef.current = requestAnimationFrame(decel);
    }
    return cancelRaf;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning]);

  useEffect(() => {
    if (phaseRef.current === "idle") {
      const updated = [...stripSymsRef.current];
      for (let r=0; r<numRows && r<finalSymbols.length; r++) updated[r]=finalSymbols[r];
      stripSymsRef.current = updated;
      setStripSyms([...updated]);
      applyY(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalSymbols, numRows]);

  return (
    <div
      ref={viewportRef}
      className={`pp-reel-viewport${isExpanding ? " pp-col-expanding" : ""}`}
      data-testid={`reel-col-${col}`}
      style={{ height: numRows * CELL_H }}
    >
      <div ref={stripRef} className="pp-reel-strip">
        {stripSyms.map((sym, i) => {
          const isHot = i < numRows && highlighted.some(([c,r])=>c===col&&r===i);
          return (
            <div
              key={i}
              className={`pp-cell${isHot?" pp-cell-hot":""}${sym===BONUS_SYMBOL?" pp-cell-bonus":""}${sym===WILD_SYMBOL?" pp-cell-wild":""}`}
              data-testid={i < numRows ? `reel-cell-${col}-${i}` : undefined}
            >
              <SymbolImg id={sym} />
              {sym===BONUS_SYMBOL && <em className="pp-sym-tag pp-sym-bonus">BONUS</em>}
              {sym===WILD_SYMBOL  && <em className="pp-sym-tag pp-sym-wild">WILD</em>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function PlayfulPuppiesPage() {
  const [, setLocation] = useLocation();

  const [coins, setCoins]             = useCoins();
  const [bet, setBet]                 = useState(10);
  const [win, setWin]                 = useState(0);
  const [bigWinLevel, setBigWinLevel] = useState<WinLevel | null>(null);
  const [showBonusInfo, setShowBonusInfo]         = useState(false);
  const [showPaytable, setShowPaytable]           = useState(false);
  const [showAutoSpinPicker, setShowAutoSpinPicker] = useState(false);
  const [autoSpinCount, setAutoSpinCount]         = useState(0);
  const autoSpinRef  = useRef(0);
  const spinFnRef    = useRef<() => void>(() => {});
  const [message, setMessage]         = useState("Expanding Wilds + Free Spins");
  const [isSpinning, setIsSpinning]   = useState(false);
  const [spinningCols, setSpinningCols] = useState<boolean[]>(Array(NUM_COLS).fill(false));
  const [targetGrid, setTargetGrid]   = useState<SymbolKey[][]>(() => makeGrid());
  const [highlighted, setHighlighted] = useState<[number,number][]>([]);
  const [expandingCols, setExpandingCols] = useState<Set<number>>(new Set());
  const [freeSpins, setFreeSpins]     = useState<number>(() => { const s = localStorage.getItem('jfp_fs_puppies'); return s ? +s : 0; });
  const [multiplier, setMultiplier]   = useState(1);
  const [showPuppyPick, setShowPuppyPick] = useState(false);
  const [pickedPuppy, setPickedPuppy] = useState<number|null>(null);

  const [jackpots, setJackpots] = useState({ ...BASE_JACKPOTS });

  const timersRef    = useRef<ReturnType<typeof setTimeout>[]>([]);
  const freeSpinsRef = useRef(0);
  const spinGridRef  = useRef<SymbolKey[][]>([]);
  const spinCoinsRef = useRef(0);
  const spinBetRef   = useRef(0);
  const spinFSRef    = useRef(0);
  const spinMultRef  = useRef(1);

  useEffect(() => { freeSpinsRef.current = freeSpins; }, [freeSpins]);
  useEffect(() => {
    if (freeSpins > 0) localStorage.setItem('jfp_fs_puppies', String(freeSpins));
    else localStorage.removeItem('jfp_fs_puppies');
  }, [freeSpins]);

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

  const addTimer = (fn: ()=>void, ms: number) => {
    const t = setTimeout(fn, ms);
    timersRef.current.push(t);
    return t;
  };

  useEffect(() => { soundManager.init(); }, []);
  useEffect(() => {
    soundManager.startAmbient("playful-puppies");
    return () => soundManager.stopAmbient();
  }, []);

  const startPuppyPick = useCallback(() => {
    soundManager.playBonusTrigger();
    setPickedPuppy(null);
    setShowPuppyPick(true);
  }, []);

  const choosePuppy = (index: number) => {
    if (pickedPuppy !== null) return;
    const reward = getBonusRewards(bet)[index];
    setPickedPuppy(index);
    const newTotal = freeSpinsRef.current + reward;
    setFreeSpins(newTotal);
    freeSpinsRef.current = newTotal;
    setMessage(`${reward} Free Spins Won!`);
    addTimer(() => {
      setShowPuppyPick(false);
      setIsSpinning(false);
    }, 1200);
  };

  const applyOutcome = useCallback((
    grid: SymbolKey[][],
    coinsAfterBet: number, currentBet: number,
    currentFreeSpins: number, currentMult: number
  ) => {
    const bonusCount = countSymbol(grid, BONUS_SYMBOL);

    if (bonusCount >= 3) {
      startPuppyPick();
      return;
    }

    setIsSpinning(false);
    setHighlighted([]);

    // Which columns have at least 1 wild that isn't already a full column of wilds?
    const colsToExpand: number[] = [];
    for (let c = 0; c < grid.length; c++) {
      const wildCount = grid[c].filter(s => s === WILD_SYMBOL).length;
      if (wildCount > 0 && wildCount < NUM_ROWS) colsToExpand.push(c);
    }

    const expandedGrid = expandWilds(grid);

    const computeWins = (g: SymbolKey[][]) => {
      let totalWin = 0;
      let cascMult = currentFreeSpins > 0 ? Math.max(2, currentMult) : 1;
      let workGrid  = g.map(col => [...col]);
      let safety = 0;

      while (safety < 8) {
        const result = countMegaways(workGrid);
        if (!result.bestSymbol || result.bestCols < 3) break;
        const winCells = findWinningCells(workGrid, result.bestSymbol, result.bestCols);
        totalWin += Math.round(result.bestWays * currentBet * cascMult * 0.65);
        setHighlighted(winCells);
        workGrid = applyCascade(workGrid, winCells);
        cascMult++;
        safety++;
      }

      setCoins(readCoins() + totalWin);
      setWin(totalWin);
      if (totalWin > 0) setBigWinLevel(getBigWinLevel(totalWin, currentBet));
      setMultiplier(cascMult);

      if (totalWin >= currentBet * 50) soundManager.playJackpotWin();
      else if (totalWin >= currentBet * 10) soundManager.playBigWin();
      else if (totalWin > 0) soundManager.playSmallWin();

      if (totalWin > 0) setMessage(`Puppy Payout! +${totalWin.toLocaleString()}`);
      else setMessage("Try again!");
    };

    if (colsToExpand.length > 0) {
      // Step 1: flash the expanding columns gold
      setExpandingCols(new Set(colsToExpand));
      setMessage("🐾 Wild Expanding!");

      // Step 2: swap symbols at peak brightness so the transition is hidden by the flash
      const t1 = setTimeout(() => {
        setTargetGrid(expandedGrid.map(col => [...col]));
      }, 550);

      // Step 3: after full animation clear the glow and calculate wins
      const t2 = setTimeout(() => {
        setExpandingCols(new Set());
        computeWins(expandedGrid);
      }, 1300);

      timersRef.current.push(t1, t2);
    } else {
      computeWins(expandedGrid);
    }
  }, [startPuppyPick]);

  const doSpin = useCallback((
    currentCoins: number, currentBet: number,
    currentFreeSpins: number, currentMult: number
  ) => {
    const nextGrid = makeGrid(currentBet);

    setTargetGrid(nextGrid);
    setIsSpinning(true);
    setWin(0);
    setHighlighted([]);
    soundManager.startSpinSound();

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
    spinFSRef.current    = currentFreeSpins;
    spinMultRef.current  = currentMult;

    setSpinningCols(Array(NUM_COLS).fill(true));

    for (let col=0; col<NUM_COLS; col++) {
      const stopAt = 500 + col * 140;
      const c = col;
      addTimer(() => {
        setSpinningCols(prev => { const n=[...prev]; n[c]=false; return n; });
        soundManager.playReelStop(c);
        if (c === NUM_COLS-1) {
          addTimer(() => {
            soundManager.stopSpinSound();
            applyOutcome(
              spinGridRef.current,
              spinCoinsRef.current, spinBetRef.current,
              spinFSRef.current, spinMultRef.current
            );
          }, 100);
        }
      }, stopAt);
    }
  }, [applyOutcome]);

  const spin = () => {
    if (isSpinning || showPuppyPick) return;
    const currentCoins = readCoins();
    if (freeSpins <= 0 && currentCoins < bet) { setMessage("Not enough coins!"); return; }
    doSpin(currentCoins, bet, freeSpins, multiplier);
  };

  useEffect(() => { spinFnRef.current = spin; });
  useEffect(() => {
    if (!isSpinning && !showPuppyPick && !bigWinLevel && autoSpinRef.current > 0) {
      const n = autoSpinRef.current - 1;
      autoSpinRef.current = n;
      setAutoSpinCount(n);
      const t = setTimeout(() => spinFnRef.current(), 600);
      return () => clearTimeout(t);
    }
    if (!isSpinning && !showPuppyPick && !bigWinLevel && freeSpins > 0) {
      const t = setTimeout(() => spinFnRef.current(), 1200);
      return () => clearTimeout(t);
    }
  }, [isSpinning, showPuppyPick, bigWinLevel, freeSpins]);

  const stopAutoSpin = () => { autoSpinRef.current = 0; setAutoSpinCount(0); };

  const stopSpinNow = () => {
    if (!isSpinning) return;
    soundManager.playButtonClick();
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setSpinningCols(Array(NUM_COLS).fill(false));
    for (let i=0; i<NUM_COLS; i++) soundManager.playReelStop(i);
    soundManager.stopSpinSound();
    const t = setTimeout(() => {
      applyOutcome(
        spinGridRef.current,
        spinCoinsRef.current, spinBetRef.current,
        spinFSRef.current, spinMultRef.current
      );
    }, 700);
    timersRef.current.push(t);
  };

  return (
    <div className="pp-page">
      <div className="pp-shell">

        {/* Top bar */}
        <header className="pp-topbar">
          <button className="pp-back-btn" data-testid="button-back"
            onClick={() => setLocation("/")}>← Lobby</button>
          <div className="pp-coin-pill" data-testid="text-coins">
            🐾 {coins.toLocaleString()}
          </div>
          <div className="pp-topbar-icons">
            <button className="pp-icon-btn" data-testid="button-sound"
              onClick={() => soundManager.toggleMute()}>🔊</button>
            <button className="pp-icon-btn" data-testid="button-shop"
              onClick={() => setLocation("/shop")}>🛒</button>
          </div>
        </header>

        {/* Jackpots — sliced hero image, one quarter per card */}
        <section className="pp-jackpots">
          <div className="pp-jp-card mini" data-testid="jackpot-mini" style={{ backgroundImage: `url(${heroImg})` }}>
            <div className="pp-jp-bar"><span>MINI</span><strong>{jackpots.mini.toLocaleString()}</strong></div>
          </div>
          <div className="pp-jp-card minor" data-testid="jackpot-minor" style={{ backgroundImage: `url(${heroImg})` }}>
            <div className="pp-jp-bar"><span>MINOR</span><strong>{jackpots.minor.toLocaleString()}</strong></div>
          </div>
          <div className="pp-jp-card major" data-testid="jackpot-major" style={{ backgroundImage: `url(${heroImg})` }}>
            <div className="pp-jp-bar"><span>MAJOR</span><strong>{jackpots.major.toLocaleString()}</strong></div>
          </div>
          <div className="pp-jp-card grand" data-testid="jackpot-grand" style={{ backgroundImage: `url(${heroImg})` }}>
            <div className="pp-jp-bar"><span>GRAND</span><strong>{jackpots.grand.toLocaleString()}</strong></div>
          </div>
        </section>

        {/* Hero — shows the top portion of the reference art (garden + puppies + title) */}
        <section className="pp-hero">
          <img src={heroImg} alt="Playful Puppies" className="pp-hero-img" />
        </section>

        {/* Reel machine */}
        <section className="pp-machine-wrap">
          <div className="pp-machine">
            <div className="pp-reels" data-testid="reels-container">
              {targetGrid.map((col, c) => (
                <ReelColumn
                  key={c}
                  col={c}
                  numRows={NUM_ROWS}
                  finalSymbols={col}
                  spinning={spinningCols[c]}
                  highlighted={highlighted}
                  isExpanding={expandingCols.has(c)}
                />
              ))}
            </div>
            <div className="pp-ways-banner" data-testid="text-ways">
              🐾 {WAYS_COUNT} WAYS TO WIN
            </div>
          </div>
        </section>

        {/* Controls row: stacked action buttons + spin button */}
        <section className="pp-controls">
          <div className="pp-secondary-grid">
            <button className="pp-secondary-btn" data-testid="button-autospin"
              onClick={() => autoSpinCount > 0 ? stopAutoSpin() : setShowAutoSpinPicker(p => !p)}>
              {autoSpinCount > 0 ? `AUTO: ${autoSpinCount}` : "AUTOSPIN"}
            </button>
            <button className="pp-secondary-btn" data-testid="button-bonus-info" onClick={() => setShowBonusInfo(true)}>BONUS INFO</button>
            <button className="pp-secondary-btn" data-testid="button-paytable" onClick={() => setShowPaytable(true)}>PAYTABLE</button>
          </div>

          <button
            className={`pp-spin-btn${isSpinning && !showPuppyPick ? " pp-spin-stop" : ""}`}
            data-testid="button-spin"
            onClick={isSpinning && !showPuppyPick ? stopSpinNow : spin}
            disabled={showPuppyPick}
          >
            {isSpinning && !showPuppyPick ? (
              <span className="pp-spin-label">STOP</span>
            ) : (
              <>
                <span className="pp-spin-paw">🐾</span>
                <span className="pp-spin-label">SPIN</span>
              </>
            )}
          </button>
        </section>

        {/* Bet row */}
        <section className="pp-bet-row">
          <button className="pp-bet-btn" data-testid="button-bet-down"
            onClick={() => setBet(b => BET_LEVELS[Math.max(0, BET_LEVELS.indexOf(b) - 1)])}>−</button>
          <div className="pp-bet-display">
            <span>BET</span><strong data-testid="text-bet">{bet}</strong>
          </div>
          <div className="pp-win-display">
            <span>WIN</span><strong data-testid="text-win">{win.toLocaleString()}</strong>
          </div>
          <button className="pp-bet-btn" data-testid="button-bet-up"
            onClick={() => setBet(b => BET_LEVELS[Math.min(BET_LEVELS.length - 1, BET_LEVELS.indexOf(b) + 1)])}>+</button>
        </section>

        {freeSpins > 0 && (
          <div className="pp-free-spin-pill" data-testid="free-spin-pill">
            🐾 FREE SPINS: {freeSpins}
          </div>
        )}

        {/* AutoSpin picker */}
        {showAutoSpinPicker && (
          <div className="pp-bonus-overlay" data-testid="autospin-overlay" onClick={() => setShowAutoSpinPicker(false)}>
            <div className="pp-bonus-pick-panel" onClick={e => e.stopPropagation()}>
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
          <div className="pp-bonus-overlay" data-testid="bonus-info-overlay" onClick={() => setShowBonusInfo(false)}>
            <div className="pp-bonus-pick-panel" onClick={e => e.stopPropagation()}>
              <h2>🐾 Bonus Guide</h2>
              <div className="info-table">
                <div className="info-row info-header"><span>Trigger</span><span>Reward</span></div>
                <div className="info-row"><span>🐾 Paw WILD</span><span>Substitutes all pay symbols</span></div>
                <div className="info-row"><span>3+ 💜 Bonus icons</span><span>Puppy Pick — free spins</span></div>
                <div className="info-row"><span>Megaways™ wins</span><span>Up to 46,656 ways to win</span></div>
                <div className="info-row"><span>Free spin wins</span><span>Bonus win multipliers apply</span></div>
              </div>
              <button className="info-close" onClick={() => setShowBonusInfo(false)}>CLOSE</button>
            </div>
          </div>
        )}

        {/* Paytable overlay */}
        {showPaytable && (
          <div className="pp-bonus-overlay" data-testid="paytable-overlay" onClick={() => setShowPaytable(false)}>
            <div className="pp-bonus-pick-panel" onClick={e => e.stopPropagation()}>
              <h2>💰 Paytable</h2>
              <p style={{ color: "rgba(255,220,150,0.7)", fontSize: 11, margin: "0 0 8px" }}>
                Ways wins · match from left · Bet: <strong style={{ color: "#FFE55C" }}>{bet}</strong>
              </p>
              <div className="info-table">
                <div className="info-row info-header"><span>Symbol</span><span>3 ways → 4 → 5</span></div>
                {([
                  { sym: "🍲 Bowl",    mults: [2, 5, 10] },
                  { sym: "🎾 Ball",    mults: [3, 7, 15] },
                  { sym: "🦴 Bone",    mults: [4, 10, 22] },
                  { sym: "🐩 Pug",     mults: [5, 14, 30] },
                  { sym: "🐕 Corgi",   mults: [7, 20, 45] },
                  { sym: "🐶 Golden",  mults: [10, 28, 65] },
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

        {/* Puppy Pick bonus overlay */}
        {showPuppyPick && (
          <div className="pp-bonus-overlay pp-puppy-bonus-overlay" data-testid="bonus-overlay">
            <img src={puppyBonusImg} alt="Pick a Puppy Bonus" className="pp-puppy-bonus-bg" />
            <div className="pp-puppy-gift-row">
              {getBonusRewards(bet).map((reward, index) => (
                <button
                  key={index}
                  className={`pp-puppy-gift-btn${pickedPuppy === index ? " pp-puppy-picked" : ""}`}
                  data-testid={`button-puppy-${index}`}
                  onClick={() => choosePuppy(index)}
                >
                  {pickedPuppy === index && (
                    <span className="pp-puppy-reward">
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
