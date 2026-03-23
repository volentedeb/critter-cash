import { useEffect, useRef, useState } from "react";
import "./BigWinOverlay.css";

export type WinLevel = "big" | "super" | "grand";

export function getBigWinLevel(win: number, bet: number): WinLevel | null {
  if (win <= 0) return null;
  const mult = win / Math.max(1, bet);
  if (mult >= 120) return "grand";
  if (mult >= 50) return "super";
  if (mult >= 15) return "big";
  return null;
}

/* ── Coin particles ────────────────────────────────────── */
interface Coin {
  id: number;
  angle: number;
  dist: number;
  size: number;
  delay: number;
  dur: number;
  color: string;
}

const COIN_COLORS = ["#FFD700","#FFC000","#FFE55C","#FFAA00","#FFF176"];
const CHIP_COLORS = ["#E53935","#1E88E5","#43A047","#8E24AA"];

function makeCoins(level: WinLevel): Coin[] {
  const totalCoins = 28;
  const chips = level === "grand" ? 8 : level === "super" ? 5 : 3;
  return Array.from({ length: totalCoins }, (_, i) => {
    const isChip = i < chips;
    const angle = (i / totalCoins) * 360 + Math.random() * 20 - 10;
    const colors = isChip ? CHIP_COLORS : COIN_COLORS;
    return {
      id:    i,
      angle,
      dist:  140 + Math.random() * 140,
      size:  isChip ? 14 + Math.random() * 10 : 10 + Math.random() * 12,
      delay: Math.random() * 0.3,
      dur:   0.7 + Math.random() * 0.8,
      color: colors[Math.floor(Math.random() * colors.length)],
    };
  });
}

/* ── Confetti pieces ───────────────────────────────────── */
interface Confetti {
  x: number; width: number; height: number; color: string;
  delay: number; duration: number; drift: number; spin: number; rot0: number;
  shape: "rect" | "circle" | "ribbon";
}

const CONF_COLORS: Record<WinLevel, string[]> = {
  big:   ["#FFD700","#FFA500","#FFE55C","#FF8C00","#FFEC8B","#FBBF24"],
  super: ["#A855F7","#60A5FA","#818CF8","#C084FC","#38BDF8","#DDD6FE"],
  grand: ["#F43F5E","#FFD700","#FB923C","#FF1493","#FDE68A","#EF4444"],
};

function makeConfetti(level: WinLevel): Confetti[] {
  const colors = CONF_COLORS[level];
  const shapes: Confetti["shape"][] = ["rect","circle","ribbon","rect","rect"];
  return Array.from({ length: 60 }, () => {
    const shape = shapes[Math.floor(Math.random() * shapes.length)];
    const base  = 5 + Math.random() * 8;
    return {
      x:        Math.random() * 110 - 5,
      width:    shape === "ribbon" ? base * 0.4 : base,
      height:   shape === "ribbon" ? base * 3   : base,
      color:    colors[Math.floor(Math.random() * colors.length)],
      delay:    Math.random() * 1.8,
      duration: 1.8 + Math.random() * 2,
      drift:    (Math.random() - 0.5) * 120,
      spin:     (Math.random() - 0.5) * 720,
      rot0:     Math.random() * 360,
      shape,
    };
  });
}

/* ── Count-up hook ─────────────────────────────────────── */
function useCountUp(target: number, duration: number, active: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!active) { setValue(0); return; }
    const start = performance.now();
    let raf: number;
    const tick = (now: number) => {
      const t     = Math.min((now - start) / (duration * 1000), 1);
      const eased = t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2;
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setValue(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, active]);
  return value;
}

/* ── Level text ────────────────────────────────────────── */
const LEVEL_TEXT: Record<WinLevel, { line1: string; line2: string }> = {
  big:   { line1: "BIG",   line2: "WIN"  },
  super: { line1: "SUPER", line2: "WIN"  },
  grand: { line1: "GRAND", line2: "WIN"  },
};

/* ── Component ─────────────────────────────────────────── */
interface Props {
  level: WinLevel;
  winAmount: number;
  onDismiss: () => void;
  freeSpinsRemaining?: number;
}

export function BigWinOverlay({ level, winAmount, onDismiss, freeSpinsRemaining }: Props) {
  const [coins]   = useState(() => makeCoins(level));
  const [confetti]= useState(() => makeConfetti(level));
  const [phase, setPhase] = useState<"enter" | "show">("enter");
  const timerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count     = useCountUp(winAmount, 1.8, phase === "show");
  const { line1, line2 } = LEVEL_TEXT[level];

  useEffect(() => {
    const t = setTimeout(() => setPhase("show"), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    timerRef.current = setTimeout(onDismiss, 5500);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [onDismiss]);

  return (
    <div
      className={`bw-backdrop bw-lv-${level}`}
      onClick={onDismiss}
      data-testid="big-win-overlay"
    >
      {/* White entry flash */}
      <div className="bw-flash" />

      {/* Confetti rain */}
      {confetti.map((c, i) => (
        <div
          key={i}
          className="bw-piece"
          style={{
            left:              `${c.x}%`,
            width:             `${c.width}px`,
            height:            `${c.height}px`,
            background:        c.color,
            borderRadius:      c.shape === "circle" ? "50%" : "2px",
            animationDelay:    `${c.delay}s`,
            animationDuration: `${c.duration}s`,
            "--drift": `${c.drift}px`,
            "--spin":  `${c.spin}deg`,
            "--rot0":  `${c.rot0}deg`,
            transform: `rotate(${c.rot0}deg)`,
            boxShadow: `0 0 4px ${c.color}99`,
          } as React.CSSProperties}
        />
      ))}

      {/* Spinning background rays */}
      <div className={`bw-rays bw-rays-${level}`} />

      {/* Coin/chip burst particles */}
      {phase === "show" && coins.map(c => (
        <div
          key={c.id}
          className={`bw-coin${c.id < (level === "grand" ? 8 : level === "super" ? 5 : 3) ? " bw-chip" : ""}`}
          style={{
            background: c.color,
            width:  `${c.size}px`,
            height: `${c.size}px`,
            "--tx":    `${Math.cos(c.angle * Math.PI / 180) * c.dist}px`,
            "--ty":    `${Math.sin(c.angle * Math.PI / 180) * c.dist}px`,
            animationDelay:    `${c.delay}s`,
            animationDuration: `${c.dur}s`,
          } as React.CSSProperties}
        />
      ))}

      {/* Central stage */}
      <div className={`bw-stage ${phase === "show" ? "bw-stage-in" : ""}`}>

        {/* Glow burst behind text */}
        <div className={`bw-burst bw-burst-${level}`} />

        {/* Pulsing rings */}
        <div className="bw-ring bw-ring-1" />
        <div className="bw-ring bw-ring-2" />
        <div className="bw-ring bw-ring-3" />

        {/* WIN level text */}
        <div className={`bw-text-block bw-text-${level}`}>
          <span className="bw-line1">{line1}</span>
          <span className="bw-line2">{line2}</span>
        </div>

        {/* Coin counter */}
        <div className={`bw-counter-wrap ${phase === "show" ? "bw-counter-in" : ""}`}>
          <div className={`bw-amount bw-amount-${level}`}>
            +{count.toLocaleString()}
          </div>
          <div className="bw-coins-tag">COINS</div>
        </div>
      </div>

      {/* Free spins remaining badge */}
      {freeSpinsRemaining !== undefined && freeSpinsRemaining > 0 && (
        <div className="bw-free-spins-badge" data-testid="bw-free-spins-remaining">
          🎰 {freeSpinsRemaining} FREE SPIN{freeSpinsRemaining !== 1 ? "S" : ""} REMAINING
        </div>
      )}

      {/* Tap hint */}
      <span className="bw-hint">TAP ANYWHERE TO CONTINUE</span>
    </div>
  );
}
