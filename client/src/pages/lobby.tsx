import "./lobby.css";
import homeArt from "../assets/critter-cash-home.png";
import { useLocation } from "wouter";
import { useEffect, useState, useCallback, useRef } from "react";
import { soundManager } from "@/lib/sounds";
import { getLevel, isUnderTheSeaUnlocked, UNDER_THE_SEA_UNLOCK_LEVEL } from "@/lib/playerLevel";
import { Volume2, VolumeX, Lock } from "lucide-react";
import { readFund, formatFund, FUND_KEY } from "@/lib/fund";
import AvatarBadge from "@/components/AvatarBadge";
import { useCoins } from "@/hooks/use-coins";
import { BottomNav } from "@/components/BottomNav";

type HitZone = {
  x1: number; y1: number; x2: number; y2: number;
  path: string;
  label: string;
};

const HIT_ZONES: HitZone[] = [
  { x1: 0.03, y1: 0.22, x2: 0.97, y2: 0.44, path: "/charity",              label: "rescue-fund" },
  { x1: 0.01, y1: 0.50, x2: 0.35, y2: 0.74, path: "/game/playful-puppies", label: "puppies" },
  { x1: 0.35, y1: 0.50, x2: 0.65, y2: 0.74, path: "/game/cool-cats",       label: "cats" },
  { x1: 0.65, y1: 0.50, x2: 0.99, y2: 0.74, path: "/game/chicken-coop",    label: "chickens" },
  { x1: 0.01, y1: 0.74, x2: 0.33, y2: 0.90, path: "/game/playful-puppies", label: "spin" },
  { x1: 0.33, y1: 0.74, x2: 0.65, y2: 0.90, path: "/tournaments",          label: "win-big" },
  { x1: 0.65, y1: 0.74, x2: 0.99, y2: 0.90, path: "/shop",                 label: "shop" },
  { x1: 0.01, y1: 0.90, x2: 0.99, y2: 1.00, path: "/game/savanna",         label: "savanna" },
];

export default function Lobby() {
  const [, setLocation] = useLocation();
  const [isMuted, setIsMuted]     = useState(soundManager.isMuted);
  const [unlocked, setUnlocked]   = useState(false);
  const [level, setLevel]         = useState(1);
  const [fundAmount, setFundAmount] = useState<number>(readFund);
  const [coins] = useCoins();
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    soundManager.init();
    soundManager.startLobbyAmbient();
    setUnlocked(isUnderTheSeaUnlocked());
    setLevel(getLevel());

    const resumeOnInteraction = () => {
      soundManager.unlockAudio();
      document.removeEventListener("click", resumeOnInteraction);
      document.removeEventListener("touchstart", resumeOnInteraction);
    };
    document.addEventListener("click", resumeOnInteraction);
    document.addEventListener("touchstart", resumeOnInteraction);

    return () => {
      soundManager.stopLobbyAmbient();
      document.removeEventListener("click", resumeOnInteraction);
      document.removeEventListener("touchstart", resumeOnInteraction);
    };
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FUND_KEY) setFundAmount(readFund());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const go = useCallback((path: string) => {
    soundManager.playButtonClick();
    setLocation(path);
  }, [setLocation]);

  const toggleMute = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
    if (!muted) soundManager.startLobbyAmbient();
  };

  const handleImageClick = useCallback((e: React.MouseEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    for (const zone of HIT_ZONES) {
      if (xPct >= zone.x1 && xPct <= zone.x2 && yPct >= zone.y1 && yPct <= zone.y2) {
        go(zone.path);
        return;
      }
    }
  }, [go]);

  const handleUnderTheSeaClick = () => go("/game/under-the-sea");
  const spinsNeeded = Math.max(0, (UNDER_THE_SEA_UNLOCK_LEVEL - level) * 8);

  return (
    <div className="page" style={{ background: "#1a0a02" }}>
      <div className="phone" style={{ display: "flex", flexDirection: "column", gap: 0 }}>

        <div className="screen" style={{ lineHeight: 0, fontSize: 0 }}>
          <img
            ref={imgRef}
            src={homeArt}
            alt="Critter Cash home screen"
            className="art"
            onClick={handleImageClick}
            data-testid="img-home"
            style={{ display: "block", width: "100%", height: "auto", verticalAlign: "bottom" }}
          />

          <div className="fund-overlay" data-testid="text-fund-amount">
            {formatFund(fundAmount)}
          </div>


          <AvatarBadge />

          <button
            className="sound-toggle"
            onClick={toggleMute}
            data-testid="button-sound-toggle"
            style={{
              position: "absolute",
              top: "2%",
              right: "3%",
              width: "38px",
              height: "38px",
              background: "none",
              border: "none",
              borderRadius: "50%",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 10,
              color: isMuted ? "rgba(255,255,255,0.5)" : "transparent",
              padding: 0,
            }}
          >
            {isMuted ? <VolumeX size={20} /> : null}
          </button>
        </div>

        <div className="lobby-balance-bar">
          <div className="lobby-balance-left">
            <span className="lobby-balance-icon">🐾</span>
            <span className="lobby-balance-amount" data-testid="text-lobby-balance">{coins.toLocaleString()}</span>
            <span className="lobby-balance-label">TOKENS</span>
          </div>

        </div>

        <div className="lobby-cards-row" style={{ marginTop: 0, background: "#1a0a02" }}>

          <button
            className="lobby-img-card"
            onClick={() => { soundManager.playButtonClick(); go("/game/monkey-jungle"); }}
            data-testid="card-monkey-jungle"
          >
            <img src="/images/card-monkey-jungle.png" alt="Monkey Jungle" className="lobby-card-img" />
            <div className="lobby-card-overlay">
              <span className="lobby-card-play">PLAY</span>
            </div>
          </button>

          <button
            className={`lobby-img-card${unlocked ? "" : " lobby-img-card--locked"}`}
            onClick={handleUnderTheSeaClick}
            data-testid="card-under-the-sea"
          >
            <img src="/images/card-under-the-sea.png" alt="Under the Sea" className="lobby-card-img" />
            <div className="lobby-card-overlay">
              {unlocked ? (
                <span className="lobby-card-play">PLAY</span>
              ) : (
                <div className="lobby-card-lock">
                  <Lock size={20} color="#ffd700" />
                  <span className="lobby-card-lock-text">Reach Level {UNDER_THE_SEA_UNLOCK_LEVEL}</span>
                  <div className="lobby-card-prog-bar">
                    <div
                      className="lobby-card-prog-fill"
                      style={{ width: `${Math.min(100, (level / UNDER_THE_SEA_UNLOCK_LEVEL) * 100)}%` }}
                    />
                  </div>
                  <span className="lobby-card-spins">~{spinsNeeded} spins away</span>
                </div>
              )}
            </div>
          </button>

        </div>
      </div>

      <BottomNav />
    </div>
  );
}
