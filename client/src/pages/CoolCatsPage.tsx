import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useCoins, readCoins } from "@/hooks/use-coins";
import { BigWinOverlay, getBigWinLevel, type WinLevel } from "@/components/BigWinOverlay";
import heroImg from "@assets/831097A0-3360-4F1A-9BDB-5B5E85228613_1773244548835.png";
import { soundManager } from "@/lib/sounds";
import "./CoolCatsPage.css";

// ── constants ────────────────────────────────────────────────
const SYMBOL_IDS = ["wild", "cat", "fish", "moon", "sparkles", "heart", "paw", "scatter"];
const WEIGHTS    = [   3,    6,     9,    13,       18,         36,      42,      4   ];
const NUM_COLS   = 5;
const NUM_ROWS   = 3;
const CELL_H      = 76;          // px — must match CSS .cc-cell height
const RAND_COUNT  = 20;          // random buffer symbols that cycle during spin
const SPIN_START_Y = RAND_COUNT * CELL_H; // 1520 px — strip cycles from here down to 0
const LANDING_Y   = 0;          // strip lands at 0 → shows final symbols at top
const MAX_SPEED   = 35;         // px / frame ≈ 2100 px/s @ 60 fps (≈ 27 symbols/sec)
const ACCEL_MS    = 250;        // ms to ramp from 0 → MAX_SPEED
const DECEL_BUFFER = 4 * CELL_H; // 304 px — visible decel zone (always in strip bounds)
const BOUNCE      = Math.round(CELL_H * 0.25); // 19 px overshoot for mechanical feel
const MAX_BLUR    = 10;         // px blur during full-speed spin

const SYMBOL_META: Record<string, { name: string; emoji: string; payouts: [number, number][] }> = {
  wild:     { name: "Wild Cat",   emoji: "😺", payouts: [[3,100],[4,250],[5,500]] },
  scatter:  { name: "Bonus Ball", emoji: "🧶", payouts: [[3,50],[4,100],[5,200]] },
  cat:      { name: "Lucky Cat",  emoji: "🐱", payouts: [[3,50],[4,150],[5,400]] },
  fish:     { name: "Fish",       emoji: "🐟", payouts: [[3,25],[4,75],[5,200]] },
  moon:     { name: "Moon",       emoji: "🌙", payouts: [[3,15],[4,40],[5,100]] },
  sparkles: { name: "Catnip",     emoji: "✨", payouts: [[3,8],[4,20],[5,60]] },
  heart:    { name: "Gem Heart",  emoji: "💜", payouts: [[3,4],[4,10],[5,30]] },
  paw:      { name: "Paw Print",  emoji: "🐾", payouts: [[3,2],[4,6],[5,15]] },
};

const AUTO_SPIN_OPTIONS = [5, 10, 25, 50];

// ── bet levels & scaling ─────────────────────────────────────
const BET_LEVELS = [10, 25, 50, 100, 250, 500];

function getBetMultiplier(_bet: number): number {
  return 1.0;
}

// ── helpers ──────────────────────────────────────────────────
// Base wild index=0 weight=3; boost wilds & scatter at higher bets
function weightedRandom(bet: number = 10): string {
  const wildBoost   = bet >= 500 ? 4 : bet >= 250 ? 3 : bet >= 100 ? 2 : bet >= 50 ? 1 : 0;
  const scatterBoost= bet >= 500 ? 2 : bet >= 250 ? 1 : bet >= 100 ? 1 : 0;
  const w = [...WEIGHTS];
  w[0] += wildBoost;   // wild
  w[7] += scatterBoost; // scatter
  const total = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < SYMBOL_IDS.length; i++) {
    r -= w[i];
    if (r <= 0) return SYMBOL_IDS[i];
  }
  return "paw";
}

function makeGrid(bet: number = 10): string[][] {
  return Array.from({ length: NUM_COLS }, () =>
    Array.from({ length: NUM_ROWS }, () => weightedRandom(bet))
  );
}

function countWins(grid: string[][]): number {
  let wins = 0;
  for (let row = 0; row < NUM_ROWS; row++) {
    const wildCount = grid.reduce((n, col) => n + (col[row] === "wild" ? 1 : 0), 0);
    const counts: Record<string, number> = {};
    for (let col = 0; col < NUM_COLS; col++) {
      const s = grid[col][row];
      if (s !== "wild" && s !== "scatter") counts[s] = (counts[s] || 0) + 1;
    }
    const bestBase = Object.values(counts).length > 0 ? Math.max(...Object.values(counts)) : 0;
    const effective = bestBase > 0 ? bestBase + wildCount : wildCount;
    if (effective >= 3) wins += effective;
  }
  return wins;
}

/** Expanding wilds: any column containing a wild becomes all-wild */
function expandWilds(grid: string[][]): string[][] {
  return grid.map(col =>
    col.some(s => s === "wild")
      ? Array(col.length).fill("wild") as string[]
      : [...col]
  );
}

function countScatters(grid: string[][]): number {
  let count = 0;
  for (let col = 0; col < NUM_COLS; col++)
    for (let row = 0; row < NUM_ROWS; row++)
      if (grid[col][row] === "scatter") count++;
  return count;
}

// ── SymbolImg ─────────────────────────────────────────────────
// Emoji shows instantly; PNG overlays once loaded. Cell is never blank.
function SymbolImg({ id }: { id: string }) {
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState(false);
  return (
    <div className="cc-sym-wrap">
      <span className="cc-sym-emoji">{SYMBOL_META[id]?.emoji ?? "?"}</span>
      {!err && (
        <img
          src={`/images/symbols/cool-cats/${id}.png`}
          alt={id}
          className={`cc-sym-img${loaded ? " cc-sym-img--ready" : ""}`}
          onLoad={() => setLoaded(true)}
          onError={() => setErr(true)}
          draggable={false}
        />
      )}
    </div>
  );
}

// ── ReelColumn — authentic casino-style scrolling reel ────────
function ReelColumn({
  col,
  finalSymbols,
  spinning,
  isExpanding,
}: {
  col: number;
  finalSymbols: string[];
  spinning: boolean;
  isExpanding?: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stripRef    = useRef<HTMLDivElement>(null);

  const yRef     = useRef<number>(LANDING_Y);
  const rafRef   = useRef<number | null>(null);
  const phaseRef = useRef<"idle" | "spinning" | "stopping">("idle");

  // Strip layout: [final×3 at TOP, random×RAND_COUNT below]
  // y=0 (landing) → viewport shows index 0-2 = final symbols
  const stripSymsRef = useRef<string[]>([
    ...finalSymbols,
    ...Array.from({ length: RAND_COUNT }, weightedRandom),
  ]);
  const [stripSyms, setStripSyms] = useState<string[]>(stripSymsRef.current);

  // Write transform directly to DOM — zero React overhead per frame
  const applyY = (y: number) => {
    yRef.current = y;
    if (stripRef.current) {
      stripRef.current.style.transform = `translateY(${-y}px)`;
    }
  };

  // Drive CSS blur on the viewport element
  const applyBlur = (px: number) => {
    if (viewportRef.current) {
      viewportRef.current.style.filter = px > 0.3 ? `blur(${px.toFixed(1)}px)` : "";
    }
  };

  const cancelRaf = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    if (spinning && phaseRef.current !== "spinning") {
      // ── START SPIN ─────────────────────────────────────────────
      phaseRef.current = "spinning";
      cancelRaf();

      // Build fresh strip: final at TOP, randoms below
      const newStrip = [
        ...finalSymbols,
        ...Array.from({ length: RAND_COUNT }, weightedRandom),
      ];
      stripSymsRef.current = newStrip;
      setStripSyms([...newStrip]);

      // Blur on immediately — makes the "position reset" trick invisible
      applyBlur(MAX_BLUR);

      // Jump strip to the far end (random section visible)
      applyY(SPIN_START_Y);

      const spinStart = performance.now();

      const tick = (now: number) => {
        if (phaseRef.current !== "spinning") return;

        // Ease-in acceleration over ACCEL_MS, then hold at MAX_SPEED
        const elapsed = now - spinStart;
        const t = Math.min(elapsed / ACCEL_MS, 1);
        const speed = MAX_SPEED * (t < 1 ? t * t : 1); // ease-in-quad ramp

        let nextY = yRef.current - speed;

        // When the strip runs past the landing zone, loop it back to
        // SPIN_START_Y — the blur makes this position reset invisible
        if (nextY <= 0) nextY = SPIN_START_Y;

        applyY(nextY);
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);

    } else if (!spinning && phaseRef.current === "spinning") {
      // ── STOP SPIN ──────────────────────────────────────────────
      // Technique: while still fully blurred, snap the strip to a fixed
      // "decel zone" (DECEL_BUFFER px above landing). The snap is invisible.
      // Then RAF-animate from there to LANDING_Y with blur fading out.
      phaseRef.current = "stopping";
      cancelRaf();

      // Update final symbols at the top of the strip
      const updated = [...stripSymsRef.current];
      updated[0] = finalSymbols[0];
      updated[1] = finalSymbols[1];
      updated[2] = finalSymbols[2];
      stripSymsRef.current = updated;
      setStripSyms([...updated]);

      // Snap to decel start (still blurred → invisible transition)
      applyY(DECEL_BUFFER);
      applyBlur(MAX_BLUR);

      // Two-phase deceleration:
      //   Phase 1 (0→75 %): ease-out-cubic  DECEL_BUFFER → -BOUNCE (overshoot)
      //   Phase 2 (75→100%): ease-out-quad  -BOUNCE → 0 (spring back)
      // Initial velocity ≈ MAX_SPEED so the handoff from spin is seamless.
      const duration  = 700; // ms total
      const startTime = performance.now();

      const decel = (now: number) => {
        if (phaseRef.current !== "stopping") return;

        const t = Math.min((now - startTime) / duration, 1);

        let y: number;
        if (t < 0.75) {
          // Phase 1 — ease-out-cubic deceleration to just past landing
          const t1 = t / 0.75;
          const eased = 1 - Math.pow(1 - t1, 3);
          y = DECEL_BUFFER + (-BOUNCE - DECEL_BUFFER) * eased; // 304 → -19
        } else {
          // Phase 2 — ease-out-quad spring back from overshoot to landing
          const t2 = (t - 0.75) / 0.25;
          const eased = 1 - Math.pow(1 - t2, 2);
          y = -BOUNCE + BOUNCE * eased;                        // -19 → 0
        }

        applyY(y);

        // Blur fades out quadratically — symbols sharpen as reel slows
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

  // While idle, keep strip in sync with any external finalSymbols change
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
    <div
      ref={viewportRef}
      className={`cc-reel-viewport${isExpanding ? " cc-col-expanding" : ""}`}
      data-testid={`reel-col-${col}`}
    >
      <div ref={stripRef} className="cc-reel-strip-inner">
        {stripSyms.map((id, i) => (
          <div
            key={i}
            className="cc-cell"
            data-testid={i < NUM_ROWS ? `reel-cell-${col}-${i}` : undefined}
          >
            <SymbolImg id={id} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── BottomSheet ───────────────────────────────────────────────
function BottomSheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  return (
    <div className={`cc-sheet-backdrop${open ? " cc-sheet-open" : ""}`} onClick={onClose}>
      <div className="cc-sheet" onClick={e => e.stopPropagation()}>
        <div className="cc-sheet-handle" />
        <div className="cc-sheet-header">
          <span className="cc-sheet-title">{title}</span>
          <button className="cc-sheet-close" onClick={onClose}>✕</button>
        </div>
        <div className="cc-sheet-body">{children}</div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────
export default function CoolCatsPage() {
  const [, setLocation] = useLocation();
  const [coins, setCoins]   = useCoins();
  const [bet,   setBet]     = useState(10);
  const [win,   setWin]     = useState(0);
  const [bigWinLevel, setBigWinLevel] = useState<WinLevel | null>(null);
  const [message, setMessage] = useState("Expanding Wilds");
  const [isMuted, setIsMuted] = useState(soundManager.isMuted);

  // targetGrid: next spin's symbols — passed to columns BEFORE they stop
  const [targetGrid, setTargetGrid] = useState<string[][]>(makeGrid);

  // Which columns are spinning right now
  const [spinningCols, setSpinningCols] = useState<boolean[]>(Array(NUM_COLS).fill(false));
  const [isSpinning, setIsSpinning]     = useState(false);
  const [expandingCols, setExpandingCols] = useState<Set<number>>(new Set());

  // Auto-spin
  const [autoSpinRemaining, setAutoSpinRemaining] = useState(0);
  const [showAutoSpinPicker, setShowAutoSpinPicker] = useState(false);
  const autoSpinRef  = useRef(0);
  const bigWinRef    = useRef<WinLevel | null>(null);

  // Modals
  const [modal, setModal] = useState<"paytable" | "bonus" | null>(null);

  const timersRef    = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Track active spin context for early-stop evaluation
  const spinCoinsRef = useRef(0);
  const spinBetRef   = useRef(0);
  const spinGridRef  = useRef<string[][]>([]); // mirrors targetGrid for closure access
  const spinFSRef    = useRef(-1);             // -1 = regular spin; >=0 = free spins remaining

  // Free spins
  const [freeSpins, setFreeSpins] = useState<number>(() => { const s = localStorage.getItem('jfp_fs_coolcats'); return s ? +s : 0; });
  const freeSpinsRef = useRef(0);
  const spinFnRef    = useRef<() => void>(() => {});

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

  useEffect(() => { bigWinRef.current = bigWinLevel; }, [bigWinLevel]);
  useEffect(() => { freeSpinsRef.current = freeSpins; }, [freeSpins]);
  useEffect(() => {
    if (freeSpins > 0) localStorage.setItem('jfp_fs_coolcats', String(freeSpins));
    else localStorage.removeItem('jfp_fs_coolcats');
  }, [freeSpins]);

  useEffect(() => {
    soundManager.init();
    soundManager.startAmbient("cool-cats");
    return () => {
      soundManager.stopAmbient();
      soundManager.stopSpinSound();
      timersRef.current.forEach(clearTimeout);
    };
  }, []);

  const addTimer = (fn: () => void, delay: number) => {
    const t = setTimeout(fn, delay);
    timersRef.current.push(t);
    return t;
  };

  // Evaluate and apply the outcome of a spin (shared by normal stop + early stop)
  // currentFreeSpins: -1 = regular spin; >=0 = free spin (value = spins remaining after this one)
  const applyOutcome = useCallback((nextGrid: string[][], currentCoins: number, currentBet: number, currentFreeSpins: number, onDone?: (newCoins: number) => void) => {
    soundManager.stopSpinSound();
    setIsSpinning(false);
    setSpinningCols(Array(NUM_COLS).fill(false));

    // Check scatter before expanding (scatter columns don't expand)
    const scatterCount = countScatters(nextGrid);
    const isFree   = currentFreeSpins >= 0;
    const mult     = isFree ? 2 : 1;

    // Which columns partially expand (have ≥1 wild but not a full wild column already)
    const colsToExpand: number[] = [];
    for (let c = 0; c < nextGrid.length; c++) {
      const wc = nextGrid[c].filter(s => s === "wild").length;
      if (wc > 0 && wc < NUM_ROWS) colsToExpand.push(c);
    }

    const expandedGrid = expandWilds(nextGrid);

    const finishOutcome = (grid: string[][]) => {
      const finalGrid = grid;
      const matches  = countWins(finalGrid);
      const payout   = matches > 0 ? Math.round(matches * currentBet * 1.3 * mult) : 0;
      const newCoins = readCoins() + payout;
      setWin(payout);
      setCoins(newCoins);
      if (payout > 0) setBigWinLevel(getBigWinLevel(payout, currentBet));

      if (!isFree && scatterCount >= 3) {
        const awarded = scatterCount >= 5 ? 15 : scatterCount === 4 ? 12 : 8;
        freeSpinsRef.current = awarded;
        setFreeSpins(awarded);
        soundManager.playBonusTrigger();
        setMessage(`🐱 ${awarded} FREE SPINS! 2× Multiplier!`);
        onDone?.(newCoins);
        return;
      }

      const rem = currentFreeSpins;
      if (payout >= currentBet * 20) {
        setMessage(`🎉 BIG WIN! +${payout.toLocaleString()}`);
        soundManager.playBigWin();
        soundManager.playCoinCascade();
      } else if (payout > 0) {
        const tag = isFree ? "Free Spin! " : "Purr-fect! ";
        const suffix = isFree && rem > 0 ? ` · ${rem} left` : "";
        setMessage(`${tag}+${payout.toLocaleString()}${suffix}`);
        soundManager.playSmallWin();
        soundManager.playCoinCascade();
      } else {
        if (isFree && rem === 0) setMessage("Free Spins Complete!");
        else if (isFree) setMessage(`${rem} Free Spin${rem !== 1 ? "s" : ""} remaining…`);
        else setMessage("Try again...");
      }
      onDone?.(newCoins);
    };

    if (colsToExpand.length > 0) {
      setExpandingCols(new Set(colsToExpand));
      setMessage("😺 Wild Expanding!");

      // Swap grid at glow peak — hidden by the flash
      const t1 = setTimeout(() => {
        setTargetGrid(expandedGrid.map(col => [...col]));
      }, 550);

      // Clear glow and calculate wins
      const t2 = setTimeout(() => {
        setExpandingCols(new Set());
        finishOutcome(expandedGrid);
      }, 1300);

      timersRef.current.push(t1, t2);
    } else {
      finishOutcome(expandedGrid);
    }
  }, []);

  // Core spin logic — accepts current coins to avoid stale closure
  // currentFreeSpins: -1 = regular spin; >=0 = free spin (value = spins remaining after this one)
  const doSpin = useCallback((currentCoins: number, currentBet: number, currentFreeSpins: number, onDone?: (newCoins: number) => void) => {
    soundManager.init();
    soundManager.startSpinSound();

    // Decide what the reels will land on
    const nextGrid = makeGrid(currentBet);
    setTargetGrid(nextGrid);

    // Store context so early-stop can evaluate the outcome
    spinCoinsRef.current = currentCoins;
    spinBetRef.current   = currentBet;
    spinGridRef.current  = nextGrid;
    spinFSRef.current    = currentFreeSpins;

    setIsSpinning(true);
    setWin(0);
    setMessage(currentFreeSpins >= 0 ? "Free Spin!" : "Spinning...");
    setSpinningCols(Array(NUM_COLS).fill(true));

    // Stagger each column stopping
    for (let col = 0; col < NUM_COLS; col++) {
      const stopAt = 500 + col * 140;
      const c = col;
      addTimer(() => {
        soundManager.playReelStop(c);
        setSpinningCols(prev => {
          const n = [...prev];
          n[c] = false;
          return n;
        });

        // Last column: evaluate outcome
        if (c === NUM_COLS - 1) {
          addTimer(() => {
            applyOutcome(nextGrid, currentCoins, currentBet, currentFreeSpins, onDone);
          }, 100);
        }
      }, stopAt);
    }
  }, []);

  const spin = () => {
    if (isSpinning) return;
    soundManager.playButtonClick();
    const currentFS = freeSpinsRef.current;
    const currentCoins = readCoins();
    if (currentFS > 0) {
      // Free spin: decrement counter, no coin cost
      const newFS = currentFS - 1;
      freeSpinsRef.current = newFS;
      setFreeSpins(newFS);
      doSpin(currentCoins, bet, newFS);
    } else {
      if (currentCoins < bet) { setMessage("Not enough coins!"); return; }
      const afterBet = currentCoins - bet;
      setCoins(afterBet);
      doSpin(afterBet, bet, -1);
    }
  };

  useEffect(() => { spinFnRef.current = spin; });
  useEffect(() => {
    if (!isSpinning && !bigWinLevel && freeSpins > 0) {
      const t = setTimeout(() => spinFnRef.current(), 1200);
      return () => clearTimeout(t);
    }
  }, [isSpinning, bigWinLevel, freeSpins]);

  // Stop all reels immediately (triggered by pressing SPIN during spin)
  const stopSpinNow = () => {
    if (!isSpinning) return;
    soundManager.playButtonClick();

    // Cancel every pending sequential-stop timer
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    // Stop all columns at once — each ReelColumn will decelerate to its final symbols
    setSpinningCols(Array(NUM_COLS).fill(false));
    for (let i = 0; i < NUM_COLS; i++) soundManager.playReelStop(i);

    // Also cancel any auto-spin chain
    autoSpinRef.current = 0;
    setAutoSpinRemaining(0);

    // Wait for the deceleration animation (640ms) then apply outcome
    const t = setTimeout(() => {
      applyOutcome(spinGridRef.current, spinCoinsRef.current, spinBetRef.current, spinFSRef.current);
    }, 700);
    timersRef.current.push(t);
  };

  // Auto-spin engine
  const startAutoSpin = (count: number) => {
    soundManager.playButtonClick();
    setShowAutoSpinPicker(false);
    autoSpinRef.current = count;
    setAutoSpinRemaining(count);

    const runNext = (remainingCoins: number, remaining: number) => {
      if (remaining <= 0 || autoSpinRef.current <= 0) {
        autoSpinRef.current = 0;
        setAutoSpinRemaining(0);
        setMessage("Auto-spin done!");
        return;
      }
      if (remainingCoins < bet) {
        autoSpinRef.current = 0;
        setAutoSpinRemaining(0);
        setMessage("Not enough coins!");
        return;
      }
      if (bigWinRef.current) {
        addTimer(() => runNext(remainingCoins, remaining), 400);
        return;
      }
      const afterBet = remainingCoins - bet;
      setCoins(afterBet);
      const newRemaining = remaining - 1;
      autoSpinRef.current = newRemaining;
      setAutoSpinRemaining(newRemaining);

      doSpin(afterBet, bet, -1, (newCoins) => {
        addTimer(() => runNext(newCoins, newRemaining), 600);
      });
    };

    runNext(readCoins(), count);
  };

  const stopAutoSpin = () => {
    soundManager.playButtonClick();
    autoSpinRef.current = 0;
    setAutoSpinRemaining(0);
    setMessage("Auto-spin stopped");
  };

  const toggleMute = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
    if (!muted) soundManager.startAmbient("cool-cats");
  };

  const isAutoSpinning = autoSpinRemaining > 0;

  return (
    <div className="cc-page">
      <div className="cc-shell">

        {/* Top bar */}
        <header className="cc-topbar">
          <button className="cc-back-btn" data-testid="button-back-lobby"
            onClick={() => { soundManager.playButtonClick(); setLocation("/"); }}>
            ← Lobby
          </button>
          <div className="cc-coin-pill" data-testid="text-coin-balance">
            <span>🐾</span>{coins.toLocaleString()}
          </div>
          <div className="cc-top-icons">
            <button className="cc-icon-btn" data-testid="button-sound" onClick={toggleMute}>
              {isMuted ? "🔇" : "🔊"}
            </button>
            <button className="cc-icon-btn" data-testid="button-shop"
              onClick={() => { soundManager.playButtonClick(); setLocation("/shop"); }}>
              🛒
            </button>
          </div>
        </header>

        {/* Jackpots */}
        <section className="cc-jackpot-bar">
          <div className="cc-jp-card mini"  data-testid="jackpot-mini"  style={{ backgroundImage: `url(${heroImg})` }}><div className="cc-jp-bar"><span>MINI</span><strong>{jackpots.mini.toLocaleString()}</strong></div></div>
          <div className="cc-jp-card minor" data-testid="jackpot-minor" style={{ backgroundImage: `url(${heroImg})` }}><div className="cc-jp-bar"><span>MINOR</span><strong>{jackpots.minor.toLocaleString()}</strong></div></div>
          <div className="cc-jp-card major" data-testid="jackpot-major" style={{ backgroundImage: `url(${heroImg})` }}><div className="cc-jp-bar"><span>MAJOR</span><strong>{jackpots.major.toLocaleString()}</strong></div></div>
          <div className="cc-jp-card grand" data-testid="jackpot-grand" style={{ backgroundImage: `url(${heroImg})` }}><div className="cc-jp-bar"><span>GRAND</span><strong>{jackpots.grand.toLocaleString()}</strong></div></div>
        </section>

        {/* Hero */}
        <section className="cc-hero">
          <img src={heroImg} alt="Cool Cats" className="cc-hero-img" />
          <div className="cc-hero-overlay">
            <h1 className="cc-title">COOL CATS</h1>
            <div className="cc-subtitle" data-testid="text-game-message">{message}</div>
          </div>
        </section>

        {/* Slot machine */}
        <section className="cc-machine-wrap">
          <div className="cc-machine">
            <div className="cc-reels-wrap" data-testid="slot-reels">
              {targetGrid.map((colSyms, col) => (
                <ReelColumn
                  key={col}
                  col={col}
                  finalSymbols={colSyms}
                  spinning={spinningCols[col]}
                  isExpanding={expandingCols.has(col)}
                />
              ))}
            </div>
            <div className="cc-ways-banner">108 WAYS TO WIN</div>
          </div>
        </section>

        {/* Free spins banner */}
        {freeSpins > 0 && (
          <div className="cc-freespins-banner" data-testid="text-free-spins-remaining">
            <span className="cc-fs-icon">🐱</span>
            <span className="cc-fs-label">FREE SPINS</span>
            <span className="cc-fs-count">{freeSpins}</span>
            <span className="cc-fs-mult">2×</span>
          </div>
        )}

        {/* Controls: stacked action buttons + spin button */}
        <section className="cc-controls-row">
          <div className="cc-secondary-grid">
            {isAutoSpinning ? (
              <button className="cc-secondary cc-secondary-active" data-testid="button-stop-autospin"
                onClick={stopAutoSpin}>
                STOP ({autoSpinRemaining})
              </button>
            ) : (
              <button className="cc-secondary" data-testid="button-autospin"
                onClick={() => { soundManager.playButtonClick(); setShowAutoSpinPicker(p => !p); }}>
                AUTOSPIN
              </button>
            )}
            <button className="cc-secondary" data-testid="button-bonus-info"
              onClick={() => { soundManager.playButtonClick(); soundManager.playBonusTrigger(); setModal("bonus"); }}>
              BONUS INFO
            </button>
            <button className="cc-secondary" data-testid="button-paytable"
              onClick={() => { soundManager.playButtonClick(); setModal("paytable"); }}>
              PAYTABLE
            </button>
          </div>
          <button
            className={`cc-spin-btn${isSpinning ? " cc-spin-stop" : ""}${freeSpins > 0 && !isSpinning ? " cc-spin-free" : ""}`}
            data-testid="button-spin"
            onClick={isSpinning ? stopSpinNow : spin}
            disabled={isAutoSpinning && !isSpinning}
          >
            {isSpinning ? "STOP" : freeSpins > 0 ? "FREE" : "SPIN"}
          </button>
        </section>

        {/* Bet row */}
        <section className="cc-bet-row">
          <button className="cc-adj" data-testid="button-bet-down"
            disabled={isSpinning || isAutoSpinning || freeSpins > 0}
            onClick={() => { soundManager.playButtonClick(); setBet(b => BET_LEVELS[Math.max(0, BET_LEVELS.indexOf(b) - 1)]); }}>−</button>
          <div className="cc-stat">
            <span>BET</span><strong data-testid="text-bet-amount">{bet}</strong>
          </div>
          <div className="cc-stat">
            <span>WIN</span>
            <strong data-testid="text-win-amount" className={win > 0 ? "cc-win-glow" : ""}>
              {win.toLocaleString()}
            </strong>
          </div>
          <button className="cc-adj" data-testid="button-bet-up"
            disabled={isSpinning || isAutoSpinning || freeSpins > 0}
            onClick={() => { soundManager.playButtonClick(); setBet(b => BET_LEVELS[Math.min(BET_LEVELS.length - 1, BET_LEVELS.indexOf(b) + 1)]); }}>+</button>
        </section>

        {/* Auto-spin picker */}
        {showAutoSpinPicker && !isAutoSpinning && (
          <div className="cc-autospin-picker">
            <p className="cc-picker-label">Choose auto-spin count:</p>
            <div className="cc-picker-grid">
              {AUTO_SPIN_OPTIONS.map(n => (
                <button key={n} className="cc-picker-btn" data-testid={`autospin-option-${n}`}
                  onClick={() => startAutoSpin(n)}>
                  {n}
                </button>
              ))}
            </div>
            <button className="cc-picker-cancel"
              onClick={() => { soundManager.playButtonClick(); setShowAutoSpinPicker(false); }}>
              Cancel
            </button>
          </div>
        )}

      </div>

      {/* PAYTABLE */}
      <BottomSheet open={modal === "paytable"} onClose={() => setModal(null)} title="📊 PAYTABLE">
        <p className="cc-modal-subtitle">Match symbols across any line to win!</p>
        <div className="cc-paytable">
          {SYMBOL_IDS.map(id => {
            const meta = SYMBOL_META[id];
            return (
              <div key={id} className="cc-pay-row">
                <div className="cc-pay-sym">
                  <img src={`/images/symbols/cool-cats/${id}.png`} alt={id}
                    className="cc-pay-img"
                    onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                  <span className="cc-pay-name">{meta.name}</span>
                </div>
                <div className="cc-pay-amounts">
                  {meta.payouts.map(([count, amount]) => (
                    <div key={count} className="cc-pay-tier">
                      <span>{count}x</span>
                      <strong>🐾 {amount}</strong>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </BottomSheet>

      {/* BONUS INFO */}
      <BottomSheet open={modal === "bonus"} onClose={() => setModal(null)} title="⚡ BONUS FEATURE">
        <div className="cc-bonus-info">
          <div className="cc-bonus-feature">
            <div className="cc-bonus-icon">🐈‍⬛</div>
            <div>
              <h3 className="cc-bonus-title">Expanding Wilds</h3>
              <p className="cc-bonus-desc">
                When a Wild Cat lands on any reel, it expands to fill the entire reel —
                replacing all symbols and boosting your chances of a winning combination!
              </p>
            </div>
          </div>
          <div className="cc-bonus-feature">
            <div className="cc-bonus-icon">🧶</div>
            <div>
              <h3 className="cc-bonus-title">Bonus Scatter</h3>
              <p className="cc-bonus-desc">
                Land 3 or more Bonus Balls anywhere on the reels to trigger
                <strong> 8 Free Spins</strong> with a <strong>2× multiplier</strong> on all wins!
              </p>
            </div>
          </div>
          <div className="cc-bonus-feature">
            <div className="cc-bonus-icon">🏆</div>
            <div>
              <h3 className="cc-bonus-title">108 Ways to Win</h3>
              <p className="cc-bonus-desc">
                No paylines needed — matching symbols on adjacent reels from left to right
                always count as a win across all 108 ways!
              </p>
            </div>
          </div>
          <div className="cc-bonus-jackpots">
            <p className="cc-bonus-jp-title">JACKPOT PRIZES</p>
            <div className="cc-bonus-jp-row">
              <span className="cc-jp-mini">MINI · 23</span>
              <span className="cc-jp-minor">MINOR · 45</span>
              <span className="cc-jp-major">MAJOR · 122</span>
              <span className="cc-jp-grand">GRAND · 500</span>
            </div>
          </div>
        </div>
      </BottomSheet>

      {bigWinLevel && (
        <BigWinOverlay level={bigWinLevel} winAmount={win} freeSpinsRemaining={freeSpins} onDismiss={() => setBigWinLevel(null)} />
      )}
    </div>
  );
}
