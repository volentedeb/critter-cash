import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { getGame, PAYLINES, NUM_COLS, NUM_ROWS, type SlotGame } from "@shared/gameConfig";
import type { Player, SpinResult, FreeSpinResult } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Coins, ArrowLeft, Minus, Plus, ShoppingCart, Volume2, VolumeX,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { soundManager } from "@/lib/sounds";
const logoImage = "/images/logo-transparent.png";

interface SpinResultExtended extends SpinResult {
  animalUnlocked: { id: string; name: string; emoji: string; rarity: string } | null;
  chestEarned: { id: number; type: string; tokens: number } | null;
  jackpotWin: { type: string; amount: number } | null;
}

interface JackpotData {
  id: number;
  gameSlug: string;
  type: string;
  currentAmount: number;
}

const gameImages: Record<string, string> = {
  "playful-puppies": "/images/games/playful-puppies.png",
  "cool-cats": "/images/games/cool-cats.png",
  "chicken-coop": "/images/games/chicken-coop.png",
  "happy-cows": "/images/games/happy-cows.png",
  "wild-horses": "/images/games/wild-horses.png",
  "lion-kingdom": "/images/games/lion-kingdom.png",
  "safari-adventure": "/images/games/safari-adventure.png",
  "snake-charmer": "/images/games/snake-charmer.png",
  "spider-web": "/images/games/spider-web.png",
  "panda-paradise": "/images/games/panda-paradise.png",
  "outback-adventure": "/images/games/outback-adventure.png",
  "alaska-wild": "/images/games/alaska-wild.png",
  "galapagos-islands": "/images/games/galapagos-islands.png",
  "hawaii-reef": "/images/games/hawaii-reef.png",
  "antarctic-expedition": "/images/games/antarctic-expedition.png",
  "monkey-jungle": "/images/games/monkey-jungle.png",
};

// Dedicated panoramic jackpot art images (sliced 4 ways like UTS reference design)
const jackpotArtImages: Record<string, string> = {
  "monkey-jungle": "/images/jackpot-art-monkey-jungle.png",
};

function formatTokens(amount: number): string {
  return new Intl.NumberFormat("en-US").format(amount);
}

function getSymbolEmoji(symbolId: string, game: SlotGame): string {
  const sym = game.symbols.find((s) => s.id === symbolId);
  return sym?.emoji || "?";
}

function getSymbolColor(symbolId: string, game: SlotGame): string {
  const sym = game.symbols.find((s) => s.id === symbolId);
  return sym?.color || "#fff";
}

function getSymbolName(symbolId: string, game: SlotGame): string {
  const sym = game.symbols.find((s) => s.id === symbolId);
  return sym?.name || "";
}

function isSymbolSpecial(symbolId: string, game: SlotGame): "wild" | "scatter" | null {
  const sym = game.symbols.find((s) => s.id === symbolId);
  if (sym?.isWild) return "wild";
  if (sym?.isScatter) return "scatter";
  return null;
}

function SymbolImage({ symbolId, game, className, style }: { symbolId: string; game: SlotGame; className?: string; style?: React.CSSProperties }) {
  const imgPath = `/images/symbols/${game.slug}/${symbolId}.png`;
  const [imgError, setImgError] = useState(false);
  const emoji = getSymbolEmoji(symbolId, game);
  const color = getSymbolColor(symbolId, game);

  useEffect(() => {
    setImgError(false);
  }, [imgPath]);

  if (imgError) {
    return (
      <span
        className={className || "select-none"}
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "2.2rem", filter: `drop-shadow(0 4px 12px ${color}66)`, ...style }}
      >
        {emoji}
      </span>
    );
  }

  return (
    <img
      src={imgPath}
      alt={getSymbolName(symbolId, game)}
      className={className || "select-none"}
      style={{ objectFit: "contain", display: "block", maxWidth: "100%", maxHeight: "100%", filter: `drop-shadow(0 4px 12px ${color}55)`, ...style }}
      onError={() => setImgError(true)}
      draggable={false}
    />
  );
}

const BASE_CELL_W = 84;
const BASE_CELL_H = 96;

function useReelGrid() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [cellH, setCellH] = useState(BASE_CELL_H);

  useEffect(() => {
    const calc = () => {
      if (containerRef.current) {
        const containerW = containerRef.current.clientWidth;
        const colW = Math.floor(containerW / NUM_COLS);
        const clamped = Math.min(Math.max(colW, 48), BASE_CELL_W);
        setCellH(Math.floor(clamped * (BASE_CELL_H / BASE_CELL_W)));
      } else {
        const frameOverhead = 88;
        const available = Math.min(window.innerWidth, 480) - frameOverhead;
        const colW = Math.floor(available / NUM_COLS);
        const clamped = Math.min(Math.max(colW, 48), BASE_CELL_W);
        setCellH(Math.floor(clamped * (BASE_CELL_H / BASE_CELL_W)));
      }
    };
    calc();
    window.addEventListener("resize", calc);
    const timer = setTimeout(calc, 100);
    return () => { window.removeEventListener("resize", calc); clearTimeout(timer); };
  }, []);

  return { cellH, containerRef };
}

function ReelStrip({
  symbols,
  game,
  isSpinning,
  stopped,
  colIndex,
  winningCells,
  cellH,
}: {
  symbols: string[];
  game: SlotGame;
  isSpinning: boolean;
  stopped: boolean;
  colIndex: number;
  winningCells?: boolean[];
  cellH: number;
}) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [randomSymbols, setRandomSymbols] = useState<string[]>([]);
  const animFrameRef = useRef<number>(0);
  const offsetRef = useRef(0);

  useEffect(() => {
    const randoms: string[] = [];
    for (let i = 0; i < 30; i++) {
      const idx = Math.floor(Math.random() * game.symbols.length);
      randoms.push(game.symbols[idx].id);
    }
    setRandomSymbols(randoms);
  }, [game.symbols]);

  useEffect(() => {
    if (isSpinning && !stopped && stripRef.current) {
      const speed = 22 + colIndex * 5;
      const totalH = randomSymbols.length * cellH;

      const animate = () => {
        offsetRef.current = (offsetRef.current + speed) % totalH;
        if (stripRef.current) {
          stripRef.current.style.transform = `translateY(-${offsetRef.current}px)`;
        }
        animFrameRef.current = requestAnimationFrame(animate);
      };
      animFrameRef.current = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(animFrameRef.current);
    }
  }, [isSpinning, stopped, randomSymbols.length, colIndex]);

  if (!isSpinning || stopped) {
    return (
      <div className="flex flex-col">
        {symbols.map((symId, row) => {
          const special = isSymbolSpecial(symId, game);
          const isWin = winningCells?.[row] ?? false;
          const color = getSymbolColor(symId, game);
          return (
            <motion.div
              key={`${colIndex}-${row}`}
              initial={stopped ? { scale: 0.5, opacity: 0, rotateX: 30 } : false}
              animate={{ scale: 1, opacity: 1, rotateX: 0 }}
              transition={{
                type: "spring",
                stiffness: 400,
                damping: 20,
                delay: stopped ? (colIndex * 0.08 + row * 0.03) : 0,
              }}
              className="relative flex items-center justify-center w-full"
              style={{
                height: cellH,
                background: isWin
                  ? `radial-gradient(ellipse at center, ${game.accentColor}30 0%, ${game.accentColor}08 60%, rgba(0,0,0,0.2) 100%)`
                  : special === "wild"
                  ? "radial-gradient(ellipse at center, rgba(255,215,0,0.18) 0%, rgba(255,180,0,0.05) 60%, rgba(0,0,0,0.15) 100%)"
                  : special === "scatter"
                  ? "radial-gradient(ellipse at center, rgba(255,68,136,0.18) 0%, rgba(200,50,100,0.05) 60%, rgba(0,0,0,0.15) 100%)"
                  : `radial-gradient(ellipse at center, ${color}08 0%, rgba(0,0,0,0.12) 100%)`,
                borderBottom: row < 2 ? "1px solid rgba(255,255,255,0.03)" : "none",
              }}
              data-testid={`reel-cell-${colIndex}-${row}`}
            >
              {isWin && (
                <>
                  <div className="absolute inset-0 z-0" style={{
                    border: `2px solid ${game.accentColor}cc`,
                    boxShadow: `0 0 16px ${game.accentColor}55, 0 0 32px ${game.accentColor}22, inset 0 0 16px ${game.accentColor}15`,
                    animation: "win-cell-pulse 0.8s ease-in-out infinite",
                  }} />
                  <div className="absolute inset-0 z-0" style={{
                    background: `radial-gradient(ellipse at center, ${game.accentColor}15 0%, transparent 70%)`,
                    animation: "win-glow 1.2s ease-in-out infinite",
                  }} />
                </>
              )}
              {special === "wild" && !isWin && (
                <div className="absolute inset-1 z-0 rounded-sm" style={{
                  border: "1px solid rgba(255,215,0,0.35)",
                  boxShadow: "0 0 12px rgba(255,215,0,0.15), inset 0 0 8px rgba(255,215,0,0.08)",
                  animation: "wild-shimmer 2s ease-in-out infinite",
                }} />
              )}
              {special === "scatter" && !isWin && (
                <div className="absolute inset-1 z-0 rounded-sm" style={{
                  border: "1px solid rgba(255,68,136,0.35)",
                  boxShadow: "0 0 12px rgba(255,68,136,0.15), inset 0 0 8px rgba(255,68,136,0.08)",
                  animation: "scatter-shimmer 1.5s ease-in-out infinite",
                }} />
              )}
              <div className="relative z-10 overflow-hidden flex items-center justify-center p-[2px] w-full" style={{ height: cellH }}>
                <SymbolImage
                  symbolId={symId}
                  game={game}
                  className="select-none w-full h-full rounded-sm"
                  style={{
                    objectFit: "contain",
                    filter: isWin
                      ? `drop-shadow(0 0 16px ${game.accentColor}88) drop-shadow(0 4px 8px ${color}66) brightness(1.15)`
                      : `drop-shadow(0 4px 10px ${color}44)`,
                  }}
                />
                {special && (
                  <span
                    className="absolute bottom-0.5 text-[7px] font-mono font-black tracking-[0.2em] px-1.5 py-[1px] rounded-sm z-20"
                    style={{
                      color: special === "wild" ? "#000" : "#FFF",
                      background: special === "wild"
                        ? "linear-gradient(135deg, #FFD700, #FFA500)"
                        : "linear-gradient(135deg, #FF4488, #CC2266)",
                      textShadow: "none",
                      boxShadow: special === "wild"
                        ? "0 2px 8px rgba(255,215,0,0.5)"
                        : "0 2px 8px rgba(255,68,136,0.5)",
                    }}
                  >
                    {special === "wild" ? "WILD" : "BONUS"}
                  </span>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col overflow-hidden"
      style={{ height: cellH * NUM_ROWS }}
    >
      <div
        ref={stripRef}
        className="flex flex-col will-change-transform"
        style={{ filter: "blur(3px)" }}
      >
        {randomSymbols.map((symId, i) => (
          <div
            key={i}
            className="flex items-center justify-center w-full"
            style={{ height: cellH }}
          >
            <div className="opacity-40 select-none overflow-hidden flex items-center justify-center p-1 w-full" style={{ height: cellH }}>
              <SymbolImage symbolId={symId} game={game} className="select-none w-full h-full" style={{ objectFit: "contain" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CoinShower() {
  const coins = useMemo(() => Array.from({ length: 25 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    delay: Math.random() * 1.5,
    duration: 1.5 + Math.random() * 1.5,
    size: 14 + Math.random() * 12,
  })), []);

  return (
    <div className="fixed inset-0 pointer-events-none z-[90]">
      {coins.map((coin) => (
        <div
          key={coin.id}
          className="absolute"
          style={{
            left: `${coin.left}%`,
            top: "-30px",
            fontSize: `${coin.size}px`,
            animation: `coin-rain ${coin.duration}s ${coin.delay}s ease-in forwards`,
            opacity: 0,
          }}
        >
          <Coins className="text-primary" style={{ width: coin.size, height: coin.size }} />
        </div>
      ))}
    </div>
  );
}

function WinCelebration({
  winAmount,
  winLines,
  accentColor,
}: {
  winAmount: number;
  winLines: { line: number; symbols: string[]; multiplier: number }[];
  accentColor: string;
}) {
  const [displayedWin, setDisplayedWin] = useState(0);

  useEffect(() => {
    let current = 0;
    const step = Math.max(1, Math.floor(winAmount / 30));
    const timer = setInterval(() => {
      current = Math.min(current + step, winAmount);
      setDisplayedWin(current);
      if (current >= winAmount) clearInterval(timer);
    }, 30);
    return () => clearInterval(timer);
  }, [winAmount]);

  return (
    <>
      <CoinShower />
      <motion.div
        initial={{ opacity: 0, scale: 0.5, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.8 }}
        className="text-center py-2 relative"
      >
        <div className="absolute inset-0 -z-10" style={{
          background: `radial-gradient(ellipse at center, ${accentColor}22 0%, transparent 70%)`,
          animation: "pulse-glow 1.5s ease-in-out infinite",
        }} />
        <motion.p
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ duration: 0.5, repeat: Infinity }}
          className="font-mono text-xs tracking-[0.5em] mb-1 font-black"
          style={{
            color: accentColor,
            textShadow: `0 0 15px ${accentColor}88`,
          }}
        >
          YOU WON
        </motion.p>
        <div className="flex items-center justify-center gap-2">
          <Coins className="w-6 h-6 text-primary" style={{ filter: "drop-shadow(0 0 10px rgba(255,215,0,0.6))" }} />
          <span
            className="font-mono text-3xl md:text-4xl font-black tabular-nums"
            style={{
              background: `linear-gradient(135deg, #FFD700 0%, ${accentColor} 30%, #FFF 50%, ${accentColor} 70%, #FFD700 100%)`,
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 0 25px rgba(255,215,0,0.6))",
            }}
            data-testid="text-win-amount"
          >
            {formatTokens(displayedWin)}
          </span>
        </div>
        {winLines.length > 1 && (
          <p className="text-xs text-primary/80 mt-0.5 font-mono font-bold" style={{
            textShadow: "0 0 8px rgba(255,215,0,0.3)",
          }}>
            {winLines.length} winning lines!
          </p>
        )}
      </motion.div>
    </>
  );
}

function FreeSpinsOverlay({
  game,
  betAmount,
  freeSpinsCount,
  freeSpinsMultiplier,
  onComplete,
}: {
  game: SlotGame;
  betAmount: number;
  freeSpinsCount: number;
  freeSpinsMultiplier: number;
  onComplete: (totalWin: number) => void;
}) {
  const { cellH } = useReelGrid();
  const [phase, setPhase] = useState<"intro" | "spinning" | "result" | "complete">("intro");
  const [currentSpin, setCurrentSpin] = useState(0);
  const [totalWin, setTotalWin] = useState(0);
  const [currentReels, setCurrentReels] = useState<string[][]>([]);
  const [currentWin, setCurrentWin] = useState(0);
  const [isReelSpinning, setIsReelSpinning] = useState(false);
  const [stoppedCols, setStoppedCols] = useState(Array(NUM_COLS).fill(false));
  const timerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => timerRef.current.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (phase === "intro") {
      const t = setTimeout(() => setPhase("spinning"), 2500);
      timerRef.current.push(t);
    }
  }, [phase]);

  useEffect(() => {
    if (phase === "spinning" && currentSpin < freeSpinsCount) {
      doFreeSpin();
    } else if (phase === "spinning" && currentSpin >= freeSpinsCount) {
      setPhase("complete");
    }
  }, [phase, currentSpin]);

  const doFreeSpin = async () => {
    setIsReelSpinning(true);
    setStoppedCols(Array(NUM_COLS).fill(false));
    setCurrentWin(0);

    try {
      const res = await apiRequest("POST", "/api/free-spin", {});
      const data = (await res.json()) as FreeSpinResult;

      const timers: ReturnType<typeof setTimeout>[] = [];
      for (let c = 0; c < NUM_COLS; c++) {
        const t = setTimeout(() => {
          if (c === 0) setCurrentReels(data.reels);
          setStoppedCols((prev) => {
            const next = [...prev];
            next[c] = true;
            return next;
          });
          if (c === NUM_COLS - 1) {
            setIsReelSpinning(false);
            setCurrentWin(data.winAmount);
            setTotalWin((prev) => prev + data.winAmount);
            queryClient.invalidateQueries({ queryKey: ["/api/player"] });
            const t4 = setTimeout(() => setCurrentSpin((prev) => prev + 1), 1200);
            timerRef.current.push(t4);
          }
        }, 400 + c * 220);
        timers.push(t);
      }
      timerRef.current.push(...timers);
    } catch {
      setIsReelSpinning(false);
      setCurrentSpin((prev) => prev + 1);
    }
  };

  if (phase === "intro") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-[100] flex items-center justify-center"
        style={{ background: "rgba(10,15,40,0.92)", backdropFilter: "blur(12px)" }}
      >
        <motion.div
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="text-center p-8 rounded-2xl max-w-sm mx-4"
          style={{
            background: `linear-gradient(135deg, rgba(255,68,136,0.12) 0%, rgba(15,20,45,0.7) 100%)`,
            border: "2px solid rgba(255,68,136,0.4)",
            boxShadow: "0 0 80px rgba(255,68,136,0.2), 0 20px 60px rgba(10,15,40,0.5)",
          }}
        >
          <motion.div
            animate={{ rotate: [0, 10, -10, 0], scale: [1, 1.2, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="text-7xl mb-4"
          >
            🎰
          </motion.div>
          <h2
            className="font-mono text-2xl font-black tracking-widest mb-2"
            style={{
              background: "linear-gradient(135deg, #FF4488 0%, #FFD700 50%, #FF4488 100%)",
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            BONUS ROUND!
          </h2>
          <p className="text-white/70 text-sm mb-2">
            {freeSpinsCount} Free Spins with {freeSpinsMultiplier}x Multiplier!
          </p>
          <motion.p
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1, repeat: Infinity }}
            className="text-xs text-white/40 font-mono"
          >
            GET READY...
          </motion.p>
        </motion.div>
      </motion.div>
    );
  }

  if (phase === "complete") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-[100] flex items-center justify-center"
        style={{ background: "rgba(10,15,40,0.92)", backdropFilter: "blur(12px)" }}
      >
        <motion.div
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="text-center p-8 rounded-2xl max-w-sm mx-4"
          style={{
            background: "linear-gradient(135deg, rgba(255,215,0,0.12) 0%, rgba(15,20,45,0.7) 100%)",
            border: "2px solid rgba(255,215,0,0.4)",
            boxShadow: "0 0 80px rgba(255,215,0,0.2), 0 20px 60px rgba(10,15,40,0.5)",
          }}
        >
          <motion.div
            animate={{ scale: [1, 1.3, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
            className="text-7xl mb-4"
          >
            🏆
          </motion.div>
          <h2
            className="font-mono text-xl font-black tracking-widest mb-2"
            style={{
              background: "linear-gradient(135deg, #FFD700 0%, #FFA500 50%, #FFD700 100%)",
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            BONUS COMPLETE!
          </h2>
          <p className="text-xs text-white/50 font-mono tracking-widest mb-2">TOTAL BONUS WIN</p>
          <div className="flex items-center justify-center gap-2 mb-4">
            <Coins className="w-6 h-6 text-primary" />
            <span
              className="font-mono text-4xl font-black"
              style={{
                background: "linear-gradient(135deg, #FFD700 0%, #FFA500 100%)",
                backgroundClip: "text",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
              data-testid="text-bonus-total"
            >
              {formatTokens(totalWin)}
            </span>
          </div>
          <button
            data-testid="button-bonus-collect"
            className="px-8 py-3 rounded-xl font-mono text-sm tracking-widest font-bold"
            style={{
              background: "linear-gradient(135deg, #FFD700 0%, #FFA500 100%)",
              color: "#000",
              border: "2px solid #FFD700",
              boxShadow: "0 0 30px rgba(255,215,0,0.3), 0 4px 12px rgba(10,15,40,0.5)",
            }}
            onClick={() => onComplete(totalWin)}
          >
            COLLECT
          </button>
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center"
      style={{ background: "rgba(10,15,40,0.92)", backdropFilter: "blur(12px)" }}
    >
      <div className="text-center mb-3">
        <div className="flex items-center justify-center gap-3 mb-1">
          <span className="font-mono text-sm text-white/50 tracking-widest">FREE SPIN</span>
          <span
            className="font-mono text-xl font-black"
            style={{ color: game.accentColor }}
            data-testid="text-free-spin-count"
          >
            {currentSpin + 1}/{freeSpinsCount}
          </span>
          <span
            className="px-2 py-0.5 rounded text-xs font-mono font-bold"
            style={{ background: "rgba(255,68,136,0.2)", color: "#FF4488", border: "1px solid rgba(255,68,136,0.3)" }}
          >
            {freeSpinsMultiplier}x
          </span>
        </div>
        <p className="text-sm font-mono" style={{ color: "#FFD700" }}>
          Total: {formatTokens(totalWin)}
        </p>
      </div>

      <div
        className="rounded-xl p-1 mb-3"
        style={{
          background: `linear-gradient(135deg, ${game.accentColor}44, rgba(255,68,136,0.25), ${game.accentColor}44)`,
        }}
      >
        <div
          className="rounded-xl p-3"
          style={{
            background: "linear-gradient(180deg, rgba(10,12,20,0.98) 0%, rgba(15,18,30,0.99) 100%)",
            boxShadow: `0 0 40px ${game.accentColor}15`,
          }}
        >
          <div className="flex gap-0.5 justify-center">
            {Array.from({ length: NUM_COLS }, (_, col) => (
              <ReelStrip
                key={col}
                symbols={currentReels[col] || [game.symbols[0].id, game.symbols[1].id, game.symbols[2].id]}
                game={game}
                isSpinning={isReelSpinning}
                stopped={stoppedCols[col]}
                colIndex={col}
                cellH={cellH}
              />
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {currentWin > 0 && !isReelSpinning && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2"
          >
            <Coins className="w-5 h-5 text-primary" />
            <span className="font-mono text-2xl font-black text-primary">
              +{formatTokens(currentWin)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function AnimalUnlockOverlay({
  animal,
  onDismiss,
}: {
  animal: { id: string; name: string; emoji: string; rarity: string };
  onDismiss: () => void;
}) {
  const rarityColors: Record<string, { bg: string; border: string; text: string }> = {
    common: { bg: "rgba(156,163,175,0.2)", border: "rgba(156,163,175,0.5)", text: "#9CA3AF" },
    uncommon: { bg: "rgba(74,222,128,0.2)", border: "rgba(74,222,128,0.5)", text: "#4ADE80" },
    rare: { bg: "rgba(96,165,250,0.2)", border: "rgba(96,165,250,0.5)", text: "#60A5FA" },
    legendary: { bg: "rgba(255,215,0,0.2)", border: "rgba(255,215,0,0.5)", text: "#FFD700" },
  };

  const colors = rarityColors[animal.rarity] || rarityColors.common;

  useEffect(() => {
    const timer = setTimeout(onDismiss, 3000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center cursor-pointer"
      style={{ background: "rgba(10,15,40,0.88)", backdropFilter: "blur(10px)" }}
      onClick={onDismiss}
      data-testid="overlay-animal-unlock"
    >
      <motion.div
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.5, opacity: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 15 }}
        className="text-center p-8 rounded-2xl max-w-xs mx-4"
        style={{
          background: `linear-gradient(135deg, ${colors.bg} 0%, rgba(15,20,45,0.7) 100%)`,
          border: `2px solid ${colors.border}`,
          boxShadow: `0 0 80px ${colors.bg}, 0 0 40px ${colors.bg}, 0 20px 60px rgba(10,15,40,0.5)`,
        }}
      >
        <motion.p
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1, repeat: Infinity }}
          className="font-mono text-xs tracking-[0.4em] mb-3"
          style={{ color: colors.text }}
        >
          NEW ANIMAL UNLOCKED!
        </motion.p>
        <motion.div
          animate={{ scale: [1, 1.2, 1], rotate: [0, 5, -5, 0] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className="text-7xl mb-4"
          style={{ filter: `drop-shadow(0 0 20px ${colors.border})` }}
        >
          {animal.emoji}
        </motion.div>
        <h3 className="font-mono text-lg font-bold text-white mb-2">{animal.name}</h3>
        <span
          className="inline-block px-3 py-1 rounded-sm text-xs font-mono font-bold tracking-wider"
          style={{ background: colors.bg, color: colors.text, border: `1px solid ${colors.border}` }}
          data-testid="badge-animal-rarity"
        >
          {animal.rarity.toUpperCase()}
        </span>
        <p className="text-xs text-white/40 mt-4 font-mono">Tap to dismiss</p>
      </motion.div>
    </motion.div>
  );
}

function ChestEarnedOverlay({
  chest,
  onDismiss,
}: {
  chest: { id: number; type: string; tokens: number };
  onDismiss: () => void;
}) {
  const chestConfig: Record<string, { icon: string; color: string; bg: string; border: string }> = {
    bronze: { icon: "🪙", color: "#CD7F32", bg: "rgba(205,127,50,0.15)", border: "rgba(205,127,50,0.4)" },
    silver: { icon: "💰", color: "#C0C0C0", bg: "rgba(192,192,192,0.15)", border: "rgba(192,192,192,0.4)" },
    gold: { icon: "👑", color: "#FFD700", bg: "rgba(255,215,0,0.15)", border: "rgba(255,215,0,0.4)" },
  };

  const config = chestConfig[chest.type] || chestConfig.bronze;

  useEffect(() => {
    const timer = setTimeout(onDismiss, 2000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center cursor-pointer"
      style={{ background: "rgba(10,15,40,0.88)", backdropFilter: "blur(10px)" }}
      onClick={onDismiss}
      data-testid="overlay-chest-earned"
    >
      <motion.div
        initial={{ scale: 0.2, opacity: 0, y: 40 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.5, opacity: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 15 }}
        className="text-center p-8 rounded-2xl max-w-xs mx-4"
        style={{
          background: `linear-gradient(135deg, ${config.bg} 0%, rgba(15,20,45,0.7) 100%)`,
          border: `2px solid ${config.border}`,
          boxShadow: `0 0 60px ${config.bg}, 0 20px 60px rgba(10,15,40,0.5)`,
        }}
      >
        <motion.p
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 0.8, repeat: Infinity }}
          className="font-mono text-xs tracking-[0.4em] mb-3"
          style={{ color: config.color }}
        >
          TREASURE CHEST!
        </motion.p>
        <motion.div
          animate={{ rotate: [-3, 3, -3], scale: [1, 1.1, 1] }}
          transition={{ duration: 0.3, repeat: 6, repeatType: "mirror" }}
          className="text-6xl mb-3"
        >
          {config.icon}
        </motion.div>
        <p className="font-mono text-xs text-white/60 tracking-wider mb-1">
          {chest.type.toUpperCase()} CHEST
        </p>
        <div className="flex items-center justify-center gap-2">
          <Coins className="w-5 h-5 text-primary" />
          <span
            className="font-mono text-2xl font-black"
            style={{ color: config.color }}
            data-testid="text-chest-reward"
          >
            +{formatTokens(chest.tokens)}
          </span>
        </div>
        <p className="text-xs text-white/40 mt-3 font-mono">Tap to dismiss</p>
      </motion.div>
    </motion.div>
  );
}

function FloatingParticles() {
  const particles = useMemo(() => Array.from({ length: 15 }, (_, i) => ({
    id: i,
    left: 5 + (i * 6.3) % 90,
    size: 2 + (i % 5),
    opacity: 0.25 + (i % 4) * 0.08,
    duration: 8 + (i % 5) * 2,
    delay: (i % 7) * 0.8,
  })), []);

  return (
    <div className="fixed inset-0 z-[1] pointer-events-none overflow-hidden">
      {particles.map((p) => (
        <div
          key={`particle-${p.id}`}
          className="absolute"
          style={{
            left: `${p.left}%`,
            bottom: "-10px",
            width: `${p.size}px`,
            height: `${p.size}px`,
            borderRadius: "50%",
            background: `radial-gradient(circle, rgba(255,215,0,${p.opacity}) 0%, transparent 70%)`,
            animation: `float-particle ${p.duration}s ${p.delay}s ease-in-out infinite`,
          }}
        />
      ))}
    </div>
  );
}

function PayTable({ game }: { game: SlotGame }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="w-full max-w-lg mx-auto mt-2">
      <button
        data-testid="button-paytable-toggle"
        className="w-full text-center text-sm py-3 font-mono tracking-wider rounded-xl transition-colors"
        style={{
          background: "rgba(255,215,0,0.1)",
          border: "1px solid rgba(255,215,0,0.25)",
          color: "#FFD700",
        }}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? "HIDE PAYTABLE" : "SHOW PAYTABLE"}
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div
              className="p-4 rounded-xl mt-1"
              style={{ background: "rgba(15,20,45,0.6)", border: "1px solid rgba(255,255,255,0.06)", backdropFilter: "blur(8px)" }}
            >
              <h4 className="font-mono text-xs font-bold text-muted-foreground tracking-widest mb-3 text-center">
                PAYTABLE - {PAYLINES.length} PAYLINES
              </h4>
              <div className="space-y-1">
                {[...game.symbols]
                  .filter((s) => !s.isScatter)
                  .sort((a, b) => b.payout - a.payout)
                  .map((symbol) => (
                    <div
                      key={symbol.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg"
                      style={{ background: "rgba(255,255,255,0.03)" }}
                    >
                      <div className="flex items-center gap-3">
                        <SymbolImage symbolId={symbol.id} game={game} style={{ width: 28, height: 28 }} />
                        <div>
                          <span className="text-xs text-foreground/80">{symbol.name}</span>
                          {symbol.isWild && (
                            <span className="ml-2 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded"
                              style={{ background: "linear-gradient(135deg, rgba(255,215,0,0.2), rgba(255,180,0,0.1))", color: "#FFD700" }}>
                              WILD
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-3 font-mono text-xs font-bold">
                        <span style={{ color: `${symbol.color}66` }}>x3: {symbol.payout}x</span>
                        <span style={{ color: `${symbol.color}99` }}>x4: {symbol.payout * 2}x</span>
                        <span style={{ color: symbol.color }}>x5: {symbol.payout * 5}x</span>
                      </div>
                    </div>
                  ))}
                <div className="border-t border-white/5 pt-2 mt-2">
                  {game.symbols.filter((s) => s.isScatter).map((symbol) => (
                    <div
                      key={symbol.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg"
                      style={{ background: "rgba(255,68,136,0.06)" }}
                    >
                      <div className="flex items-center gap-3">
                        <SymbolImage symbolId={symbol.id} game={game} style={{ width: 28, height: 28 }} />
                        <div>
                          <span className="text-xs text-foreground/80">{symbol.name}</span>
                          <span className="ml-2 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded"
                            style={{ background: "linear-gradient(135deg, rgba(255,68,136,0.2), rgba(200,50,100,0.1))", color: "#FF4488" }}>
                            SCATTER
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold" style={{ color: "#FF4488" }}>
                        3+ = {game.freeSpinsCount} FREE SPINS
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-white/5 pt-3 mt-3">
                  <div className="px-3 py-2.5 rounded-lg" style={{
                    background: `linear-gradient(135deg, ${game.accentColor}11, ${game.accentColor}06)`,
                    border: `1px solid ${game.accentColor}22`,
                  }}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded" style={{
                        background: `linear-gradient(135deg, ${game.accentColor}30, ${game.accentColor}15)`,
                        color: game.accentColor,
                      }}>
                        SPECIAL
                      </span>
                      <span className="font-mono text-xs font-bold" style={{ color: game.accentColor }}>
                        {game.bonusFeature.name}
                      </span>
                    </div>
                    <p className="text-[10px] text-white/50 leading-relaxed">
                      {game.bonusFeature.description}
                    </p>
                    {game.gameType === "cascading" && (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded" style={{
                          background: "linear-gradient(135deg, rgba(255,215,0,0.2), rgba(255,180,0,0.1))",
                          color: "#FFD700",
                        }}>
                          CASCADE
                        </span>
                        <span className="text-[10px] text-white/40 font-mono">1x → 2x → 3x → 5x → 8x</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SpinButton({
  isSpinning,
  canAfford,
  accentColor,
  onSpin,
  onStop,
}: {
  isSpinning: boolean;
  canAfford: boolean;
  accentColor: string;
  onSpin: () => void;
  onStop: () => void;
}) {
  const buttonSize = 88;
  const disabled = !isSpinning && !canAfford;

  return (
    <div className="relative" style={{ width: buttonSize, height: buttonSize }}>
      {!isSpinning && canAfford && (
        <div className="absolute -inset-3 rounded-full" style={{
          background: `${accentColor}`,
          filter: "blur(16px)",
          opacity: 0.3,
          animation: "spin-btn-glow 2s ease-in-out infinite",
        }} />
      )}

      {isSpinning && (
        <div className="absolute -inset-2 rounded-full" style={{
          border: `3px solid transparent`,
          borderTopColor: accentColor,
          borderRightColor: `${accentColor}66`,
          animation: "spin-ring 0.8s linear infinite",
        }} />
      )}

      <div className="absolute inset-0 rounded-full" style={{
        background: "linear-gradient(180deg, rgba(60,60,60,0.8) 0%, rgba(20,20,20,0.9) 100%)",
        boxShadow: "0 4px 20px rgba(10,15,40,0.8), inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -2px 0 rgba(10,15,40,0.5)",
      }} />

      <div className="absolute inset-[3px] rounded-full" style={{
        background: isSpinning
          ? "linear-gradient(180deg, #2a2a2a 0%, #1a1a1a 100%)"
          : disabled
          ? "linear-gradient(180deg, #333 0%, #222 100%)"
          : `linear-gradient(180deg, ${accentColor} 0%, ${accentColor}bb 40%, ${accentColor}99 100%)`,
        boxShadow: isSpinning
          ? "inset 0 2px 8px rgba(10,15,40,0.5)"
          : disabled
          ? "inset 0 2px 8px rgba(10,15,40,0.5)"
          : `inset 0 2px 4px rgba(255,255,255,0.25), inset 0 -2px 4px rgba(0,0,0,0.3), 0 0 20px ${accentColor}44`,
      }} />

      {!isSpinning && canAfford && (
        <div className="absolute inset-[3px] rounded-full overflow-hidden">
          <div className="absolute inset-0 opacity-30"
            style={{
              background: "linear-gradient(135deg, transparent 40%, rgba(255,255,255,0.6) 50%, transparent 60%)",
              animation: "btn-shimmer 3s infinite",
            }}
          />
        </div>
      )}

      <button
        data-testid="button-spin"
        className="absolute inset-0 rounded-full flex items-center justify-center cursor-pointer disabled:cursor-not-allowed z-10"
        onClick={isSpinning ? onStop : onSpin}
        disabled={disabled}
        style={{ WebkitTapHighlightColor: "transparent" }}
      >
        {isSpinning ? (
          <div className="flex flex-col items-center">
            <span className="font-mono text-sm font-black tracking-[0.15em]" style={{
              color: accentColor,
              textShadow: `0 0 12px ${accentColor}88`,
            }}>
              STOP
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <span className="font-mono text-lg font-black tracking-[0.2em]" style={{
              color: disabled ? "rgba(255,255,255,0.2)" : "#000",
              textShadow: disabled ? "none" : "0 1px 2px rgba(0,0,0,0.3)",
            }}>
              SPIN
            </span>
          </div>
        )}
      </button>
    </div>
  );
}

const JP_TIERS = [
  { key: "mini",  label: "MINI",  color: "#0099ff", glow: "rgba(0,153,255,0.7)",   bgPos: "0%",     animName: "sg-jp-glow-mini"  },
  { key: "minor", label: "MINOR", color: "#00cc55", glow: "rgba(0,204,85,0.7)",    bgPos: "33.33%", animName: "sg-jp-glow-minor" },
  { key: "major", label: "MAJOR", color: "#ffaa00", glow: "rgba(255,170,0,0.8)",   bgPos: "66.67%", animName: "sg-jp-glow-major" },
  { key: "grand", label: "GRAND", color: "#cc44ff", glow: "rgba(204,68,255,0.8)",  bgPos: "100%",   animName: "sg-jp-glow-grand" },
] as const;

function JackpotTicker({ gameSlug }: { gameSlug: string }) {
  const { data: serverJackpots = [] } = useQuery<JackpotData[]>({
    queryKey: ["/api/jackpots", gameSlug],
    refetchInterval: 30000,
  });

  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const loaded = useRef(false);

  useEffect(() => {
    if (serverJackpots.length > 0 && !loaded.current) {
      loaded.current = true;
      const init: Record<string, number> = {};
      serverJackpots.forEach(jp => { init[jp.type] = jp.currentAmount; });
      setAmounts(init);
    }
  }, [serverJackpots]);

  useEffect(() => {
    const iv = setInterval(() => {
      setAmounts(prev => {
        if (Object.keys(prev).length === 0) return prev;
        return {
          mini:  (prev.mini  || 0) + Math.random() * 0.04 + 0.01,
          minor: (prev.minor || 0) + Math.random() * 0.08 + 0.02,
          major: (prev.major || 0) + Math.random() * 0.5  + 0.1,
          grand: (prev.grand || 0) + Math.random() * 2    + 0.5,
        };
      });
    }, 2000);
    return () => clearInterval(iv);
  }, []);

  if (serverJackpots.length === 0) return null;

  const bgImg = jackpotArtImages[gameSlug];

  return (
    <div className="relative z-10 w-full px-2 mt-2" data-testid="jackpot-ticker">
      <style>{`
        @keyframes sg-jp-glow-mini  { 0%,100%{box-shadow:0 0 8px rgba(0,140,255,0.4)}  50%{box-shadow:0 0 22px rgba(0,170,255,0.95)} }
        @keyframes sg-jp-glow-minor { 0%,100%{box-shadow:0 0 8px rgba(0,180,60,0.4)}   50%{box-shadow:0 0 22px rgba(0,220,80,0.95)} }
        @keyframes sg-jp-glow-major { 0%,100%{box-shadow:0 0 9px rgba(220,150,0,0.45)} 50%{box-shadow:0 0 26px rgba(255,190,0,0.95)} }
        @keyframes sg-jp-glow-grand { 0%,100%{box-shadow:0 0 10px rgba(170,40,255,0.45)} 50%{box-shadow:0 0 28px rgba(210,60,255,0.95)} }
      `}</style>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "4px" }}>
        {JP_TIERS.map(({ key, label, color, bgPos, animName }) => {
          const amount = amounts[key] || 0;
          return (
            <div key={key} data-testid={`jackpot-${key}`}
              style={{
                position: "relative",
                height: "40px",
                borderRadius: "8px",
                overflow: "hidden",
                border: `1.5px solid ${color}`,
                animation: `${animName} ${key === "mini" ? 3.2 : key === "minor" ? 2.9 : key === "major" ? 2.6 : 2.3}s ease-in-out infinite`,
                background: "#080614",
              }}
            >
              <div style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "1px",
                padding: "3px 5px",
              }}>
                <span style={{
                  fontSize: "7px", fontWeight: 900, letterSpacing: "0.14em",
                  color, textTransform: "uppercase", lineHeight: 1,
                  textShadow: `0 0 8px ${color}`,
                }}>{label}</span>
                <strong style={{
                  fontSize: "clamp(10px,2.8vw,13px)", fontWeight: 900,
                  color: "#fff", textShadow: `0 0 14px ${color}`,
                  whiteSpace: "nowrap", lineHeight: 1, display: "block",
                }}>
                  {Math.floor(amount).toLocaleString()}
                </strong>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function JackpotWinOverlay({ type, amount, onClose }: { type: string; amount: number; onClose: () => void }) {
  const tierColors: Record<string, string> = {
    mini: "#C0C0C0", minor: "#4ADE80", major: "#60A5FA", grand: "#FFD700",
  };
  const color = tierColors[type] || "#FFD700";
  const [displayedAmount, setDisplayedAmount] = useState(0);

  useEffect(() => {
    let start = 0;
    const target = amount;
    const duration = 2000;
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      setDisplayedAmount(Math.floor(target * progress));
      if (progress >= 1) clearInterval(interval);
    }, 30);
    return () => clearInterval(interval);
  }, [amount]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex items-center justify-center cursor-pointer"
      style={{ background: "rgba(10,15,40,0.92)", backdropFilter: "blur(12px)" }}
      onClick={onClose}
      data-testid="overlay-jackpot-win"
    >
      <CoinShower />
      <motion.div
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", delay: 0.2 }}
        className="relative text-center"
      >
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className="mb-4"
        >
          <span className="text-6xl">🏆</span>
        </motion.div>

        <h2
          className="font-mono text-3xl md:text-5xl font-black tracking-[0.3em] mb-2"
          style={{
            background: `linear-gradient(135deg, ${color} 0%, #FFF 50%, ${color} 100%)`,
            backgroundClip: "text", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            filter: `drop-shadow(0 0 30px ${color})`,
          }}
        >
          {type.toUpperCase()} JACKPOT!
        </h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="font-mono text-5xl md:text-7xl font-black"
          style={{
            color,
            textShadow: `0 0 40px ${color}, 0 0 80px ${color}88`,
          }}
          data-testid="text-jackpot-amount"
        >
          {displayedAmount.toLocaleString()}
        </motion.p>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5 }}
          className="text-sm text-white/50 mt-6 font-mono"
        >
          TAP TO CONTINUE
        </motion.p>
      </motion.div>
    </motion.div>
  );
}

export default function SlotGamePage() {
  const [, params] = useRoute("/game/:slug");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const slug = params?.slug || "";
  const game = getGame(slug);
  const [isMuted, setIsMuted] = useState(soundManager.isMuted);
  const { cellH, containerRef } = useReelGrid();

  const { data: player, isLoading: playerLoading } = useQuery<Player>({
    queryKey: ["/api/player"],
  });

  useEffect(() => {
    soundManager.stopLobbyAmbient();
    if (slug) {
      soundManager.init();
      soundManager.startAmbient(slug);
    }
    return () => {
      soundManager.stopAmbient();
      soundManager.stopSpinSound();
    };
  }, [slug]);

  const handleToggleSound = useCallback(() => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
    if (!muted && slug) {
      soundManager.startAmbient(slug);
    }
  }, [slug]);

  const [betAmount, setBetAmount] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [reels, setReels] = useState<string[][]>([]);
  const [winLines, setWinLines] = useState<{ line: number; symbols: string[]; multiplier: number; positions?: number[] }[]>([]);
  const [winAmount, setWinAmount] = useState(0);
  const [showWin, setShowWin] = useState(false);
  const [stoppedCols, setStoppedCols] = useState(Array(NUM_COLS).fill(false));
  const [showFreeSpins, setShowFreeSpins] = useState(false);
  const [freeSpinsData, setFreeSpinsData] = useState<{count: number; multiplier: number} | null>(null);
  const [animalUnlocked, setAnimalUnlocked] = useState<{ id: string; name: string; emoji: string; rarity: string } | null>(null);
  const [chestEarned, setChestEarned] = useState<{ id: number; type: string; tokens: number } | null>(null);
  const [jackpotWin, setJackpotWin] = useState<{ type: string; amount: number } | null>(null);
  const [cascadeStep, setCascadeStep] = useState<number>(0);
  const [cascadeMultiplier, setCascadeMultiplier] = useState<number>(1);
  const [isCascading, setIsCascading] = useState(false);
  const [bonusFeatureBanner, setBonusFeatureBanner] = useState<string | null>(null);
  const spinTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pendingResultRef = useRef<SpinResultExtended | null>(null);
  const hasResolvedRef = useRef(false);

  useEffect(() => {
    return () => {
      spinTimersRef.current.forEach(clearTimeout);
      spinTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (game) {
      setBetAmount(game.minBet);
      const initialReels: string[][] = [];
      for (let col = 0; col < NUM_COLS; col++) {
        const reel: string[] = [];
        for (let row = 0; row < NUM_ROWS; row++) {
          const nonSpecial = game.symbols.filter((s) => !s.isWild && !s.isScatter);
          const idx = Math.floor(Math.random() * nonSpecial.length);
          reel.push(nonSpecial[idx].id);
        }
        initialReels.push(reel);
      }
      setReels(initialReels);
    }
  }, [game]);

  const resolveResult = useCallback((data: SpinResultExtended) => {
    if (hasResolvedRef.current) return;
    hasResolvedRef.current = true;

    spinTimersRef.current.forEach(clearTimeout);
    spinTimersRef.current = [];

    soundManager.stopSpinSound();

    if (data.bonusFeatureActivated && data.bonusFeatureName) {
      setBonusFeatureBanner(data.bonusFeatureName);
      setTimeout(() => setBonusFeatureBanner(null), 2500);
    }

    if (data.cascades && data.cascades.length > 1) {
      setIsCascading(true);
      setCascadeStep(0);
      let totalCascadeWin = 0;

      data.cascades.forEach((cascade, idx) => {
        const delay = idx * 1200;
        const t = setTimeout(() => {
          setReels(cascade.reels);
          setWinLines(cascade.winLines);
          setCascadeStep(idx);
          setCascadeMultiplier(cascade.cascadeMultiplier);
          totalCascadeWin += cascade.winAmount;
          setWinAmount(totalCascadeWin);

          if (cascade.winLines.length > 0) {
            setShowWin(true);
            soundManager.playSmallWin();
            soundManager.playCoinCascade();
          }

          if (idx === data.cascades!.length - 1) {
            setStoppedCols(Array(NUM_COLS).fill(true));
            setIsSpinning(false);
            setIsCascading(false);
            setCascadeMultiplier(1);
            queryClient.invalidateQueries({ queryKey: ["/api/player"] });

            let rewardDelay = 1200;
            if (data.animalUnlocked) {
              const ta = setTimeout(() => {
                setAnimalUnlocked(data.animalUnlocked);
                queryClient.invalidateQueries({ queryKey: ["/api/collection"] });
              }, rewardDelay);
              spinTimersRef.current.push(ta);
              rewardDelay += 3200;
            }
            if (data.chestEarned) {
              const tc = setTimeout(() => {
                setChestEarned(data.chestEarned);
                queryClient.invalidateQueries({ queryKey: ["/api/chests"] });
              }, rewardDelay);
              spinTimersRef.current.push(tc);
              rewardDelay += 2200;
            }
            if (data.jackpotWin) {
              const tj = setTimeout(() => {
                setJackpotWin(data.jackpotWin);
                soundManager.playJackpotWin();
                queryClient.invalidateQueries({ queryKey: ["/api/player"] });
                queryClient.invalidateQueries({ queryKey: ["/api/jackpots", slug] });
              }, rewardDelay);
              spinTimersRef.current.push(tj);
              rewardDelay += 5000;
            }
            if (data.bonusTriggered && data.freeSpinsAwarded > 0) {
              const tb = setTimeout(() => {
                soundManager.playBonusTrigger();
                setFreeSpinsData({ count: data.freeSpinsAwarded, multiplier: data.freeSpinsMultiplier });
                setShowFreeSpins(true);
              }, rewardDelay);
              spinTimersRef.current.push(tb);
            }
          }
        }, delay);
        spinTimersRef.current.push(t);
      });
      return;
    }

    setReels(data.reels);
    setStoppedCols(Array(NUM_COLS).fill(true));
    setIsSpinning(false);
    setWinLines(data.winLines);
    setWinAmount(data.winAmount);
    if (data.winAmount > 0) {
      setShowWin(true);
      if (data.winAmount >= betAmount * 20) {
        soundManager.playJackpotWin();
      } else if (data.winAmount >= betAmount * 5) {
        soundManager.playBigWin();
      } else {
        soundManager.playSmallWin();
      }
      soundManager.playCoinCascade();
    }
    queryClient.invalidateQueries({ queryKey: ["/api/player"] });

    let rewardDelay = data.winAmount > 0 ? 1800 : 600;

    if (data.animalUnlocked) {
      const t5 = setTimeout(() => {
        setAnimalUnlocked(data.animalUnlocked);
        queryClient.invalidateQueries({ queryKey: ["/api/collection"] });
      }, rewardDelay);
      spinTimersRef.current.push(t5);
      rewardDelay += 3200;
    }

    if (data.chestEarned) {
      const t6 = setTimeout(() => {
        setChestEarned(data.chestEarned);
        queryClient.invalidateQueries({ queryKey: ["/api/chests"] });
      }, rewardDelay);
      spinTimersRef.current.push(t6);
      rewardDelay += 2200;
    }

    if (data.jackpotWin) {
      const t7 = setTimeout(() => {
        setJackpotWin(data.jackpotWin);
        soundManager.playJackpotWin();
        queryClient.invalidateQueries({ queryKey: ["/api/player"] });
        queryClient.invalidateQueries({ queryKey: ["/api/jackpots", slug] });
      }, rewardDelay);
      spinTimersRef.current.push(t7);
      rewardDelay += 5000;
    }

    if (data.bonusTriggered && data.freeSpinsAwarded > 0) {
      const t4 = setTimeout(() => {
        soundManager.playBonusTrigger();
        setFreeSpinsData({
          count: data.freeSpinsAwarded,
          multiplier: data.freeSpinsMultiplier,
        });
        setShowFreeSpins(true);
      }, rewardDelay);
      spinTimersRef.current.push(t4);
    }
  }, [betAmount, slug]);

  const spinMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/spin", { gameSlug: slug, betAmount });
      return res.json() as Promise<SpinResultExtended>;
    },
    onSuccess: (data) => {
      pendingResultRef.current = data;

      if (hasResolvedRef.current) {
        resolveResult(data);
        return;
      }

      spinTimersRef.current.forEach(clearTimeout);
      spinTimersRef.current = [];
      setStoppedCols(Array(NUM_COLS).fill(false));

      const timers: ReturnType<typeof setTimeout>[] = [];
      for (let c = 0; c < NUM_COLS; c++) {
        const t = setTimeout(() => {
          if (hasResolvedRef.current) return;
          if (c === 0) setReels(data.reels);
          soundManager.playReelStop(c);
          setStoppedCols((prev) => {
            const next = [...prev];
            next[c] = true;
            return next;
          });

          if (c === NUM_COLS - 1) {
            resolveResult(data);
          }
        }, 500 + c * 160);
        timers.push(t);
      }
      spinTimersRef.current = timers;
    },
    onError: (error: Error) => {
      setIsSpinning(false);
      setStoppedCols(Array(NUM_COLS).fill(true));
      hasResolvedRef.current = false;
      pendingResultRef.current = null;
      toast({ title: "Spin Failed", description: error.message, variant: "destructive" });
    },
  });

  const handleSpin = useCallback(() => {
    if (isSpinning || !game || !player) return;
    if (player.tokenBalance < betAmount) {
      toast({ title: "Not enough tokens", description: "Visit the shop to get more tokens!", variant: "destructive" });
      return;
    }
    hasResolvedRef.current = false;
    pendingResultRef.current = null;
    setIsSpinning(true);
    setShowWin(false);
    setWinLines([]);
    setWinAmount(0);
    setStoppedCols(Array(NUM_COLS).fill(false));
    soundManager.playButtonClick();
    soundManager.startSpinSound();
    spinMutation.mutate();
  }, [isSpinning, game, player, betAmount, spinMutation, toast]);

  const handleStop = useCallback(() => {
    if (!isSpinning) return;
    const data = pendingResultRef.current;
    if (data) {
      resolveResult(data);
    } else {
      hasResolvedRef.current = true;
    }
  }, [isSpinning, resolveResult]);

  const adjustBet = useCallback((direction: "up" | "down") => {
    if (!game) return;
    const steps = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
    const validSteps = steps.filter((s) => s >= game.minBet && s <= game.maxBet);
    const currentIndex = validSteps.indexOf(betAmount);
    if (direction === "up" && currentIndex < validSteps.length - 1) setBetAmount(validSteps[currentIndex + 1]);
    if (direction === "down" && currentIndex > 0) setBetAmount(validSteps[currentIndex - 1]);
  }, [game, betAmount]);

  const handleBonusComplete = useCallback((totalBonusWin: number) => {
    setShowFreeSpins(false);
    setFreeSpinsData(null);
    queryClient.invalidateQueries({ queryKey: ["/api/player"] });
    if (totalBonusWin > 0) {
      toast({ title: `Bonus Complete! Won ${formatTokens(totalBonusWin)} tokens!` });
    }
  }, [toast]);

  if (!game) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="font-mono text-xl text-foreground mb-4">Game not found</h2>
          <Button onClick={() => setLocation("/")} data-testid="button-back-lobby">Back to Lobby</Button>
        </div>
      </div>
    );
  }

  const bgImage = gameImages[slug];

  const getWinningCellsForCol = (col: number): boolean[] => {
    if (!showWin) return [false, false, false];
    return [0, 1, 2].map((row) => {
      return winLines.some((wl) => {
        const payline = PAYLINES[wl.line];
        if (!payline) return false;
        const positions = wl.positions || payline;
        if (col >= positions.length) return false;
        return payline[col] === row;
      });
    });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-x-hidden overflow-y-auto">
      {bgImage && (
        <div className="fixed inset-0 z-0 overflow-hidden">
          <img src={bgImage} alt="" className="w-full h-full object-cover"
            style={{ filter: "brightness(0.62) saturate(1.25)" }}
          />
          {/* Dark overlay — lets background show through atmospherically */}
          <div className="absolute inset-0" style={{
            background: "linear-gradient(180deg, rgba(5,8,15,0.62) 0%, rgba(5,8,15,0.42) 30%, rgba(5,8,15,0.50) 65%, rgba(5,8,15,0.72) 100%)",
          }} />
          {/* Edge vignette */}
          <div className="absolute inset-0" style={{
            background: "radial-gradient(ellipse 85% 65% at 50% 45%, transparent 25%, rgba(5,8,20,0.55) 100%)",
          }} />
        </div>
      )}

      <FloatingParticles />

      <div className="fixed inset-0 z-[1] pointer-events-none" style={{
        background: `radial-gradient(ellipse 50% 40% at 50% 50%, ${game.accentColor}0c 0%, transparent 100%)`,
      }} />

      <header className="sticky top-0 z-50 border-b border-white/5"
        style={{ background: "rgba(5,8,15,0.6)", backdropFilter: "blur(20px)" }}>
        <div className="max-w-5xl mx-auto px-3 h-11 flex items-center justify-between gap-3">
          <Button size="sm" variant="ghost" onClick={() => setLocation("/")} data-testid="button-back"
            className="text-white/60 text-xs px-2 h-8">
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Lobby
          </Button>
          <div className="flex items-center gap-1.5">
            <img src={logoImage} alt="Jackpots For Paws" className="h-8 w-auto object-contain" style={{ minWidth: "30px" }} data-testid="img-logo" />
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="icon" variant="ghost" onClick={handleToggleSound} data-testid="button-sound-toggle"
              className="text-white/40 w-7 h-7">
              {isMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </Button>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full"
              style={{ background: "rgba(212,175,55,0.08)", border: "1px solid rgba(212,175,55,0.15)" }}>
              <Coins className="w-3 h-3 text-primary" />
              <span className="font-mono text-xs font-bold text-primary" data-testid="text-game-balance">
                {playerLoading ? "---" : formatTokens(player?.tokenBalance ?? 0)}
              </span>
            </div>
            <Button size="icon" variant="ghost" onClick={() => setLocation("/shop")} data-testid="button-shop-link"
              className="text-white/40 w-7 h-7">
              <ShoppingCart className="w-3 h-3" />
            </Button>
          </div>
        </div>
      </header>

      <JackpotTicker gameSlug={slug} />

      <div className="flex-1 flex flex-col items-center justify-center px-2 py-2 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative mb-1"
        >
          <div className="px-10 py-1.5 relative" style={{
            background: `linear-gradient(135deg, rgba(10,15,40,0.5) 0%, rgba(0,0,0,0.3) 100%)`,
            borderBottom: `2px solid ${game.accentColor}55`,
            borderRadius: "12px 12px 0 0",
            boxShadow: `0 -4px 20px ${game.accentColor}15`,
          }}>
            <div className="absolute inset-x-0 top-0 h-[1px]" style={{
              background: `linear-gradient(90deg, transparent, ${game.accentColor}55, transparent)`,
            }} />
            <h2
              className="font-mono text-xl md:text-2xl font-black tracking-[0.2em] text-center"
              style={{
                background: `linear-gradient(135deg, ${game.accentColor} 0%, #FFD700 35%, #FFF8DC 50%, #FFD700 65%, ${game.accentColor} 100%)`,
                backgroundClip: "text", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
                filter: `drop-shadow(0 0 15px ${game.accentColor}66)`,
              }}
              data-testid="text-game-title"
            >
              {game.name.toUpperCase()}
            </h2>
            <div className="flex items-center justify-center gap-2 mt-0.5 pb-0.5">
              <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded-full" style={{
                background: `${game.accentColor}18`,
                color: `${game.accentColor}cc`,
                border: `1px solid ${game.accentColor}22`,
              }} data-testid="text-bonus-feature-badge">
                {game.bonusFeature.name}
              </span>
              {game.gameType === "cascading" && (
                <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded-full" style={{
                  background: "rgba(255,215,0,0.1)",
                  color: "rgba(255,215,0,0.7)",
                  border: "1px solid rgba(255,215,0,0.15)",
                }}>
                  CASCADE
                </span>
              )}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="relative w-full max-w-[480px] px-1"
        >
          <div className="absolute -inset-1 rounded-2xl" style={{
            background: `radial-gradient(ellipse at center, ${game.accentColor}12 0%, transparent 70%)`,
            filter: "blur(20px)",
          }} />

          <div className="rounded-2xl p-[5px] relative" style={{
            background: `linear-gradient(180deg, #D4A843 0%, #7B5912 15%, #E8C05A 25%, #8B6914 40%, #C5943A 55%, #6B4F10 70%, #D4A843 85%, #8B6914 100%)`,
            boxShadow: `0 0 50px rgba(197,148,58,0.35), 0 16px 48px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.15)`,
          }}>
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-12 h-2 rounded-b-full" style={{
              background: "linear-gradient(180deg, #E8C05A, #9B7420)",
              boxShadow: "0 2px 8px rgba(197,148,58,0.4)",
            }} />
            <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-12 h-2 rounded-t-full" style={{
              background: "linear-gradient(0deg, #E8C05A, #9B7420)",
              boxShadow: "0 -2px 8px rgba(197,148,58,0.4)",
            }} />
            <div className="absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-12 rounded-r-full" style={{
              background: "linear-gradient(90deg, #E8C05A, #9B7420)",
              boxShadow: "2px 0 8px rgba(197,148,58,0.4)",
            }} />
            <div className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-12 rounded-l-full" style={{
              background: "linear-gradient(-90deg, #E8C05A, #9B7420)",
              boxShadow: "-2px 0 8px rgba(197,148,58,0.4)",
            }} />

            <div className="rounded-xl p-[2px]" style={{
              background: "linear-gradient(180deg, #0d0a14 0%, #1a1525 50%, #0d0a14 100%)",
            }}>
              <div className="rounded-xl p-[3px]" style={{
                background: `linear-gradient(180deg, #9B7420 0%, #5B4410 30%, #7B5912 50%, #5B4410 70%, #9B7420 100%)`,
              }}>
                <div
                  className="rounded-lg relative overflow-hidden"
                  style={{
                    background: `linear-gradient(180deg, rgba(12,8,22,0.98) 0%, rgba(18,14,28,0.99) 30%, rgba(12,10,20,0.99) 70%, rgba(12,8,22,0.98) 100%)`,
                    boxShadow: `inset 0 0 80px rgba(0,0,0,0.95), inset 0 0 30px ${game.accentColor}05`,
                  }}
                >
                  <div className="absolute top-0 left-0 right-0 h-8 z-20 pointer-events-none" style={{
                    background: "linear-gradient(180deg, rgba(0,0,0,0.4) 0%, transparent 100%)",
                  }} />
                  <div className="absolute bottom-0 left-0 right-0 h-8 z-20 pointer-events-none" style={{
                    background: "linear-gradient(0deg, rgba(0,0,0,0.4) 0%, transparent 100%)",
                  }} />

                  <div className="absolute top-0 left-0 right-0 h-[1px] z-20"
                    style={{ background: `linear-gradient(90deg, transparent 5%, ${game.accentColor}44 50%, transparent 95%)` }} />
                  <div className="absolute bottom-0 left-0 right-0 h-[1px] z-20"
                    style={{ background: `linear-gradient(90deg, transparent 5%, ${game.accentColor}44 50%, transparent 95%)` }} />

                  <div ref={containerRef} className="grid py-1 px-0.5 relative" style={{ gridTemplateColumns: `repeat(${NUM_COLS}, 1fr)` }}>
                    {Array.from({ length: NUM_COLS }, (_, col) => (
                      <div key={col} className="relative">
                        <ReelStrip
                          symbols={reels[col] || [game.symbols[2].id, game.symbols[3].id, game.symbols[4].id]}
                          game={game}
                          isSpinning={isSpinning}
                          stopped={stoppedCols[col]}
                          colIndex={col}
                          winningCells={getWinningCellsForCol(col)}
                          cellH={cellH}
                        />
                        {col < NUM_COLS - 1 && (
                          <div className="absolute top-0 bottom-0 right-0 w-[1px] z-10" style={{
                            background: `linear-gradient(180deg, transparent 5%, rgba(197,148,58,0.12) 20%, rgba(255,215,0,0.08) 50%, rgba(197,148,58,0.12) 80%, transparent 95%)`,
                          }} />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="absolute left-0 right-0 pointer-events-none z-10" style={{ top: `${100/3}%` }}>
                    <div className="h-[1px]" style={{
                      background: `linear-gradient(90deg, transparent 5%, rgba(255,255,255,0.04) 50%, transparent 95%)`,
                    }} />
                  </div>
                  <div className="absolute left-0 right-0 pointer-events-none z-10" style={{ top: `${200/3}%` }}>
                    <div className="h-[1px]" style={{
                      background: `linear-gradient(90deg, transparent 5%, rgba(255,255,255,0.04) 50%, transparent 95%)`,
                    }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        <AnimatePresence>
          {bonusFeatureBanner && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8, y: -10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: -10 }}
              className="w-full max-w-[480px] mt-1"
            >
              <div className="px-4 py-2 rounded-xl text-center" style={{
                background: `linear-gradient(135deg, ${game.accentColor}33, ${game.accentColor}11)`,
                border: `1px solid ${game.accentColor}55`,
                boxShadow: `0 0 20px ${game.accentColor}22`,
              }}>
                <span className="font-mono text-xs font-black tracking-wider" style={{ color: game.accentColor }}>
                  {bonusFeatureBanner} ACTIVATED!
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isCascading && cascadeMultiplier > 1 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-[480px] mt-1"
            >
              <div className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl" style={{
                background: "linear-gradient(135deg, rgba(255,215,0,0.15), rgba(255,180,0,0.08))",
                border: "1px solid rgba(255,215,0,0.3)",
              }}>
                <span className="font-mono text-xs font-bold text-white/70">CASCADE</span>
                <span className="font-mono text-lg font-black" style={{ color: "#FFD700" }}>
                  {cascadeMultiplier}x
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-1.5 w-full max-w-[480px]">
          <div className="px-3 py-0.5 rounded-lg" style={{
            background: "linear-gradient(135deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 100%)",
            border: `1px solid ${game.accentColor}10`,
          }}>
            <div className="min-h-[48px] flex items-center justify-center">
              <AnimatePresence mode="wait">
                {showWin && winAmount > 0 ? (
                  <WinCelebration
                    key="win"
                    winAmount={winAmount}
                    winLines={winLines}
                    accentColor={game.accentColor}
                  />
                ) : (
                  <motion.div key="win-label" className="flex items-center gap-6">
                    <span className="font-mono text-[10px] tracking-[0.3em] font-bold" style={{ color: `${game.accentColor}33` }}>
                      {PAYLINES.length} LINES
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.4em] font-bold" style={{ color: `${game.accentColor}33` }}>
                      {game.gameType === "cascading" ? "CASCADE" : "WIN"}
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.3em] font-bold" style={{ color: `${game.accentColor}33` }}>
                      5 REELS
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 w-full max-w-[480px] mt-2">
          <div className="flex items-center gap-2 flex-1">
            <Button size="icon" variant="secondary" onClick={() => adjustBet("down")}
              disabled={isSpinning || betAmount <= game.minBet} data-testid="button-bet-down"
              className="rounded-full w-9 h-9 bg-black/40 border border-white/10 hover:bg-white/10">
              <Minus className="w-3.5 h-3.5" />
            </Button>

            <div className="flex items-center gap-1.5 px-4 py-2.5 rounded-full flex-1 justify-center"
              style={{ background: "rgba(10,15,40,0.5)", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "inset 0 2px 6px rgba(0,0,0,0.4)" }}>
              <Coins className="w-3.5 h-3.5 text-primary" />
              <span className="font-mono text-sm font-bold text-foreground" data-testid="text-bet-amount">
                {formatTokens(betAmount)}
              </span>
            </div>

            <Button size="icon" variant="secondary" onClick={() => adjustBet("up")}
              disabled={isSpinning || betAmount >= game.maxBet} data-testid="button-bet-up"
              className="rounded-full w-9 h-9 bg-black/40 border border-white/10 hover:bg-white/10">
              <Plus className="w-3.5 h-3.5" />
            </Button>
          </div>

          <SpinButton
            isSpinning={isSpinning}
            canAfford={(player?.tokenBalance ?? 0) >= betAmount}
            accentColor={game.accentColor}
            onSpin={handleSpin}
            onStop={handleStop}
          />
        </div>

        {(player?.tokenBalance ?? 0) < betAmount && !isSpinning && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center mt-2">
            <p className="text-xs text-destructive mb-1">Not enough tokens</p>
            <Button size="sm" variant="secondary" onClick={() => setLocation("/shop")} data-testid="button-get-tokens"
              className="rounded-full">
              <ShoppingCart className="w-3 h-3 mr-1" /> Get More Tokens
            </Button>
          </motion.div>
        )}

        <PayTable game={game} />
      </div>

      <AnimatePresence>
        {animalUnlocked && (
          <AnimalUnlockOverlay
            key="animal-unlock"
            animal={animalUnlocked}
            onDismiss={() => setAnimalUnlocked(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {chestEarned && (
          <ChestEarnedOverlay
            key="chest-earned"
            chest={chestEarned}
            onDismiss={() => setChestEarned(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {jackpotWin && (
          <JackpotWinOverlay
            key="jackpot-win"
            type={jackpotWin.type}
            amount={jackpotWin.amount}
            onClose={() => setJackpotWin(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showFreeSpins && freeSpinsData && (
          <FreeSpinsOverlay
            key="free-spins"
            game={game}
            betAmount={betAmount}
            freeSpinsCount={freeSpinsData.count}
            freeSpinsMultiplier={freeSpinsData.multiplier}
            onComplete={handleBonusComplete}
          />
        )}
      </AnimatePresence>

      <style>{`
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes btn-shimmer {
          0% { transform: translateX(-150%) rotate(25deg); }
          100% { transform: translateX(150%) rotate(25deg); }
        }
        @keyframes float-particle {
          0% { transform: translateY(0) translateX(0); opacity: 0; }
          10% { opacity: 0.8; }
          50% { transform: translateY(-50vh) translateX(20px); opacity: 0.5; }
          90% { opacity: 0.2; }
          100% { transform: translateY(-100vh) translateX(-10px); opacity: 0; }
        }
        @keyframes pulse-glow {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.02); }
        }
        @keyframes spin-btn-glow {
          0%, 100% { opacity: 0.2; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(1.08); }
        }
        @keyframes coin-rain {
          0% { transform: translateY(0) rotate(0deg); opacity: 0; }
          10% { opacity: 1; }
          80% { opacity: 0.8; }
          100% { transform: translateY(100vh) rotate(720deg); opacity: 0; }
        }
        @keyframes win-cell-pulse {
          0%, 100% { opacity: 0.7; }
          50% { opacity: 1; }
        }
        @keyframes win-glow {
          0%, 100% { opacity: 0.5; transform: scale(0.95); }
          50% { opacity: 1; transform: scale(1.05); }
        }
        @keyframes wild-shimmer {
          0%, 100% { opacity: 0.5; box-shadow: 0 0 8px rgba(255,215,0,0.1); }
          50% { opacity: 1; box-shadow: 0 0 16px rgba(255,215,0,0.25); }
        }
        @keyframes scatter-shimmer {
          0%, 100% { opacity: 0.5; box-shadow: 0 0 8px rgba(255,68,136,0.1); }
          50% { opacity: 1; box-shadow: 0 0 16px rgba(255,68,136,0.25); }
        }
        @keyframes neon-pulse {
          0%, 100% { opacity: 0.6; box-shadow: inset 0 0 8px currentColor; }
          50% { opacity: 1; box-shadow: inset 0 0 16px currentColor, 0 0 12px currentColor; }
        }
        @keyframes spin-ring {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
