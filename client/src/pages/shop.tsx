import { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useMutation } from "@tanstack/react-query";
import { TOKEN_PACKAGES } from "@shared/gameConfig";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Apple, Smartphone, CreditCard, ArrowLeft, Coins, Volume2, VolumeX } from "lucide-react";
import { soundManager } from "@/lib/sounds";
import { useCoins, readCoins, writeCoins } from "@/hooks/use-coins";
import shopBgImage from "@assets/F6033C89-27A5-481F-BE5E-16A227178FCF_1773843550066.png";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { readFund, formatFund, addToFund, FUND_KEY } from "@/lib/fund";

function formatTokens(amount: number): string {
  return new Intl.NumberFormat("en-US").format(amount);
}

// 4-hour daily bonus cooldown tracking
const BONUS_LS_KEY = "jfp_last_bonus_claim";
const BONUS_COOLDOWN_MS = 4 * 60 * 60 * 1000;

function getLastBonusClaim(): number | null {
  const v = localStorage.getItem(BONUS_LS_KEY);
  return v ? parseInt(v, 10) : null;
}
function setLastBonusClaim(ts: number) {
  localStorage.setItem(BONUS_LS_KEY, ts.toString());
}
function getMsUntilNextBonus(): number {
  const last = getLastBonusClaim();
  if (!last) return 0;
  return Math.max(0, BONUS_COOLDOWN_MS - (Date.now() - last));
}
// Format as H:MM:SS to match the game UI style
function formatCountdown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

// true only in Replit's dev-preview domain (riker.replit.dev)
const IS_REPLIT_DEV = typeof window !== "undefined" && window.location.hostname.includes("replit.dev");

function killRogueNavBars() {
  document.querySelectorAll<HTMLElement>("*").forEach(el => {
    if (el.dataset.shopnav === "true") return;
    if (el.closest('[data-shopnav="true"]')) return;
    if (el.dataset.shopoverlay === "true") return;
    if (el.id === "root" || el.tagName === "BODY" || el.tagName === "HTML") return;
    const r = el.getBoundingClientRect();
    if (r.top < 10 || r.top > 200 || r.height < 20 || r.height > 80) return;
    const inner = el.innerHTML || "";
    // Only match nav-like bars that contain "Lobby" — avoids false positives on fund/price overlays
    const hasLobby = inner.includes("Lobby") || inner.includes("lobby");
    if (hasLobby) {
      el.style.setProperty("display", "none", "important");
      el.style.setProperty("visibility", "hidden", "important");
      el.style.setProperty("height", "0", "important");
      el.style.setProperty("overflow", "hidden", "important");
      el.style.setProperty("padding", "0", "important");
      el.style.setProperty("margin", "0", "important");
    }
  });
}

type ShopZone = { x1: number; y1: number; x2: number; y2: number; packageId: string };

const SHOP_ZONES: ShopZone[] = [
  { x1: 0.01, y1: 0.29, x2: 0.33, y2: 0.64, packageId: "starter" },
  { x1: 0.33, y1: 0.27, x2: 0.67, y2: 0.64, packageId: "rescue" },
  { x1: 0.67, y1: 0.29, x2: 0.99, y2: 0.64, packageId: "hero" },
  { x1: 0.01, y1: 0.68, x2: 0.34, y2: 0.88, packageId: "bonus-coins" },
  { x1: 0.34, y1: 0.68, x2: 0.67, y2: 0.88, packageId: "four-leaf-clover" },
  { x1: 0.67, y1: 0.68, x2: 0.99, y2: 0.88, packageId: "kitty-chest" },
];

export default function Shop() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [coins] = useCoins();
  const [isMuted, setIsMuted] = useState(soundManager.isMuted);
  const [pendingPackage, setPendingPackage] = useState<string | null>(null);
  const [stripeInstance, setStripeInstance] = useState<Stripe | null>(null);
  const [canApplePay, setCanApplePay] = useState(false);
  const [canGooglePay, setCanGooglePay] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState<string | null>(null);
  const [fundAmount, setFundAmount] = useState<number>(readFund);
  const [bonusCooldownMs, setBonusCooldownMs] = useState<number>(getMsUntilNextBonus);
  const [showCooldownModal, setShowCooldownModal] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const toggleSound = () => {
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
  };

  useLayoutEffect(() => {
    document.body.classList.add("on-shop-page");
    killRogueNavBars();
    return () => document.body.classList.remove("on-shop-page");
  }, []);

  useEffect(() => {
    killRogueNavBars();
    const interval = setInterval(killRogueNavBars, 300);
    const observer = new MutationObserver(killRogueNavBars);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    return () => {
      clearInterval(interval);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/stripe/publishable-key");
        const data = await res.json();
        if (data.publishableKey) {
          const stripe = await loadStripe(data.publishableKey);
          setStripeInstance(stripe);
          if (stripe) {
            const pr = stripe.paymentRequest({
              country: "US", currency: "usd",
              total: { label: "Test", amount: 100 },
              requestPayerName: true, requestPayerEmail: true,
            });
            const result = await pr.canMakePayment();
            if (result) {
              setCanApplePay(!!result.applePay);
              setCanGooglePay(!!result.googlePay);
            }
          }
        }
      } catch (e) {
        console.log("Stripe init skipped:", e);
      }
    })();
  }, []);

  useEffect(() => {
    const iv = setInterval(() => setFundAmount(readFund()), 3000);
    return () => clearInterval(iv);
  }, []);

  // Tick the bonus countdown every second
  useEffect(() => {
    const iv = setInterval(() => setBonusCooldownMs(getMsUntilNextBonus()), 1000);
    return () => clearInterval(iv);
  }, []);

  const handleNativePayment = useCallback(async (packageId: string, method: "apple" | "google") => {
    if (!stripeInstance) return;
    const pkg = TOKEN_PACKAGES.find(p => p.id === packageId);
    if (!pkg) return;
    setPendingPackage(packageId);
    setShowPaymentModal(null);
    try {
      const intentRes = await apiRequest("POST", "/api/create-payment-intent", { packageId });
      const { clientSecret, paymentIntentId } = await intentRes.json();
      const pr = stripeInstance.paymentRequest({
        country: "US", currency: "usd",
        total: { label: `${pkg.name} - ${formatTokens(pkg.tokenAmount + pkg.bonusAmount)} Tokens`, amount: pkg.priceCents },
        requestPayerName: true, requestPayerEmail: true,
      });
      pr.on("paymentmethod", async (ev) => {
        try {
          const { error: confirmError, paymentIntent } = await stripeInstance.confirmCardPayment(
            clientSecret, { payment_method: ev.paymentMethod.id }, { handleActions: false }
          );
          if (confirmError) {
            ev.complete("fail");
            toast({ title: "Payment Failed", description: confirmError.message, variant: "destructive" });
            setPendingPackage(null);
            return;
          }
          if (paymentIntent?.status === "requires_action") {
            ev.complete("success");
            const { error: actionError } = await stripeInstance.confirmCardPayment(clientSecret);
            if (actionError) {
              toast({ title: "Payment Failed", description: actionError.message, variant: "destructive" });
              setPendingPackage(null);
              return;
            }
          } else {
            ev.complete("success");
          }
          const confirmRes = await apiRequest("POST", "/api/confirm-payment", { paymentIntentId });
          const result = await confirmRes.json();
          queryClient.invalidateQueries({ queryKey: ["/api/player"] });
          addToFund(pkg.priceCents / 100 * 0.10);
          toast({ title: "Purchase Complete!", description: `${formatTokens(result.tokensAwarded)} tokens added to your balance!` });
        } catch (err: any) {
          ev.complete("fail");
          toast({ title: "Payment Error", description: err.message, variant: "destructive" });
        } finally {
          setPendingPackage(null);
        }
      });
      pr.on("cancel", () => setPendingPackage(null));
      const canPay = await pr.canMakePayment();
      if (canPay) {
        pr.show();
      } else {
        toast({ title: "Not Available", description: `${method === "apple" ? "Apple Pay" : "Google Pay"} is not available on this device.`, variant: "destructive" });
        setPendingPackage(null);
      }
    } catch (error: any) {
      toast({ title: "Payment Error", description: error.message, variant: "destructive" });
      setPendingPackage(null);
    }
  }, [stripeInstance, toast]);

  const handleCardPayment = useCallback(async (packageId: string) => {
    setPendingPackage(packageId);
    setShowPaymentModal(null);
    try {
      const res = await apiRequest("POST", "/api/checkout", { packageId });
      const data = await res.json();
      if (data.url) {
        try { localStorage.setItem("jfp_pending_pkg", packageId); } catch {}
        window.location.href = data.url;
      }
      setPendingPackage(null);
    } catch (error: any) {
      toast({ title: "Checkout Failed", description: error.message, variant: "destructive" });
      setPendingPackage(null);
    }
  }, [toast]);

  const handleBuy = useCallback((packageId: string) => {
    soundManager.playButtonClick();
    if (canApplePay || canGooglePay) {
      setShowPaymentModal(packageId);
    } else {
      handleCardPayment(packageId);
    }
  }, [canApplePay, canGooglePay, handleCardPayment]);

  const claimMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/daily-bonus");
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to claim");
      }
      return res.json();
    },
    onSuccess: (data: { tokens: number; newBalance: number }) => {
      // Update localStorage balance immediately (server balance + tokens, but use local as base)
      writeCoins(readCoins() + data.tokens);
      // Record claim time and start countdown
      const now = Date.now();
      setLastBonusClaim(now);
      setBonusCooldownMs(BONUS_COOLDOWN_MS);
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      toast({ title: "🐾 Bonus Claimed!", description: `+${formatTokens(data.tokens)} tokens added to your balance!` });
    },
    onError: (error: Error) => {
      // If server says already claimed, start the local cooldown too
      const ms = getMsUntilNextBonus();
      if (ms === 0) {
        setLastBonusClaim(Date.now() - (BONUS_COOLDOWN_MS - 1000));
        setBonusCooldownMs(1000);
      }
      toast({ title: "Already Claimed", description: error.message, variant: "destructive" });
    },
  });

  const canClaimBonus = bonusCooldownMs <= 0 && !claimMutation.isPending;

  const handleImageClick = useCallback((e: React.MouseEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    for (const zone of SHOP_ZONES) {
      if (xPct >= zone.x1 && xPct <= zone.x2 && yPct >= zone.y1 && yPct <= zone.y2) {
        handleBuy(zone.packageId);
        return;
      }
    }
  }, [handleBuy]);

  const selectedPkg = showPaymentModal ? TOKEN_PACKAGES.find(p => p.id === showPaymentModal) : null;

  return (
    <>
    {/* Shop nav bar — lives HERE inside Shop component, not in App.tsx Router */}
    <div data-shopnav="true" style={{
      position: "fixed", top: 0, left: 0, right: 0,
      zIndex: 9999,
      display: "flex",
      alignItems: "center", justifyContent: "space-between",
      padding: "6px 12px",
      background: "rgba(26, 18, 8, 0.97)",
      borderBottom: "1px solid rgba(212,175,55,0.15)",
      height: 44,
    }}>
      <button
        onClick={() => { soundManager.playButtonClick(); setLocation("/"); }}
        style={{ background: "none", border: "none", color: "rgba(255,255,255,0.7)", display: "flex", alignItems: "center", gap: 4, fontSize: 13, cursor: "pointer", padding: "6px 8px" }}
        data-testid="button-back"
      >
        <ArrowLeft size={16} /> Lobby
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 20, background: "rgba(212,175,55,0.1)", border: "1px solid rgba(212,175,55,0.2)" }}>
        <Coins size={14} color="#d4af37" />
        <span style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: "#d4af37" }} data-testid="text-shop-balance">
          {coins.toLocaleString()}
        </span>
      </div>
      <button
        onClick={toggleSound}
        style={{ background: "none", border: "none", color: "rgba(255,255,255,0.7)", display: "flex", alignItems: "center", cursor: "pointer", padding: "6px 8px" }}
        data-testid="button-sound-toggle"
      >
        {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
      </button>
    </div>

    {/* Cover strip: only shown in Replit dev preview to hide the injected toolbar.
        Uses a gradient so it blends into the shop image with no hard seam. */}
    {IS_REPLIT_DEV && (
      <div aria-hidden="true" style={{
        position: "fixed", top: 44, left: 0, right: 0, height: 52,
        background: "linear-gradient(to bottom, #1a1208 55%, transparent 100%)",
        zIndex: 10000, pointerEvents: "none",
      }} />
    )}

    <div style={{ minHeight: "100dvh", background: "#1a1208", display: "flex", flexDirection: "column", paddingTop: 44 }}>
      <style>{`
        .sp-img-wrap {
          position: relative;
          width: 100%;
          max-width: 480px;
          margin: 0 auto;
        }
        .sp-img-wrap img { width: 100%; height: auto; display: block; }
        .sp-fund {
          position: absolute;
          top: 30%;
          left: 50%;
          transform: translateX(-50%);
          font-size: clamp(13px, 3.8vw, 20px);
          font-weight: 900;
          color: #FFD75A;
          text-shadow: 0 0 8px rgba(255,215,90,0.8), 0 1px 3px rgba(0,0,0,0.7);
          white-space: nowrap;
          pointer-events: none;
          letter-spacing: 0.02em;
          font-family: Arial, sans-serif;
          z-index: 5;
        }
        .sp-pending {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0,0,0,0.6);
          border-radius: 8px;
          z-index: 20;
        }
        .sp-pending span {
          font-family: monospace;
          font-size: 11px;
          color: #FFD700;
          font-weight: 700;
          letter-spacing: 0.15em;
          animation: sp-pulse 1.2s ease-in-out infinite;
        }
        @keyframes sp-pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        .sp-bonuses {
          max-width: 480px;
          margin: 0 auto;
          padding: 12px 16px 24px;
          width: 100%;
        }
        .sp-bonus-card {
          background: rgba(212,175,55,0.06);
          border: 1px solid rgba(212,175,55,0.15);
          border-radius: 10px;
          padding: 10px 12px;
          text-align: center;
        }
        .sp-bonus-title {
          font-family: monospace;
          font-size: 10px;
          font-weight: 700;
          color: #d4af37;
          letter-spacing: 0.1em;
          margin-bottom: 4px;
        }
        .sp-bonus-desc {
          font-size: 10px;
          color: rgba(255,255,255,0.4);
          margin-bottom: 8px;
          line-height: 1.3;
        }
        .sp-claim-btn {
          width: 100%;
          padding: 8px;
          border-radius: 8px;
          border: 1px solid rgba(212,175,55,0.3);
          background: linear-gradient(135deg, rgba(212,175,55,0.15), rgba(212,175,55,0.05));
          color: #d4af37;
          font-family: monospace;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.1em;
          cursor: pointer;
        }
        .sp-claim-btn:active { background: linear-gradient(135deg, rgba(212,175,55,0.25), rgba(212,175,55,0.1)); }
        .sp-claim-btn:disabled { opacity: 0.7; cursor: not-allowed; }
        .sp-claim-btn--cooldown {
          background: rgba(255,255,255,0.04);
          border-color: rgba(255,255,255,0.1);
          color: rgba(255,255,255,0.5);
          font-size: 9px;
          letter-spacing: 0.05em;
        }
        .sp-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.7);
          z-index: 10001;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .sp-modal {
          background: linear-gradient(135deg, #2a1e10, #1a1208);
          border: 2px solid rgba(212,175,55,0.3);
          border-radius: 20px;
          padding: 24px 20px;
          width: 100%;
          max-width: 340px;
          text-align: center;
        }
        .sp-modal-title {
          font-family: monospace;
          font-size: 14px;
          font-weight: 700;
          color: #d4af37;
          letter-spacing: 0.1em;
          margin-bottom: 4px;
        }
        .sp-modal-desc {
          font-size: 12px;
          color: rgba(255,255,255,0.5);
          margin-bottom: 20px;
        }
        .sp-pay-btn {
          width: 100%;
          padding: 14px 16px;
          margin-bottom: 10px;
          border-radius: 12px;
          border: 1px solid rgba(212,175,55,0.2);
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          font-family: monospace;
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.05em;
          -webkit-tap-highlight-color: transparent;
        }
        .sp-pay-btn:active { transform: scale(0.98); }
        .sp-pay-btn.apple { background: #000; color: #fff; }
        .sp-pay-btn.google { background: #fff; color: #000; }
        .sp-pay-btn.card {
          background: linear-gradient(135deg, rgba(212,175,55,0.15), rgba(212,175,55,0.05));
          color: #d4af37;
        }
        .sp-cancel {
          width: 100%;
          padding: 12px;
          margin-top: 6px;
          background: none;
          border: none;
          color: rgba(255,255,255,0.4);
          font-family: monospace;
          font-size: 11px;
          cursor: pointer;
          letter-spacing: 0.1em;
        }
        .sp-cancel:active { color: rgba(255,255,255,0.6); }
        .sp-icon { width:28px; height:28px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }

        /* Cooldown / Come-back modal */
        .sp-cd-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.82);
          z-index: 10002;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .sp-cd-card {
          position: relative;
          width: 100%;
          max-width: 340px;
          background: linear-gradient(160deg, #4a2c0a 0%, #2a1600 60%, #1a0e04 100%);
          border-radius: 22px;
          border: 3px solid #8b5e1a;
          box-shadow: 0 0 0 1px rgba(212,175,55,0.2), 0 8px 40px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,255,255,0.06);
          padding: 0 0 24px;
          text-align: center;
          overflow: hidden;
        }
        .sp-cd-top-border {
          height: 6px;
          background: linear-gradient(90deg, transparent, #d4af37 30%, #ffe066 50%, #d4af37 70%, transparent);
          margin-bottom: 0;
        }
        .sp-cd-logo-wrap {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 14px 16px 4px;
          gap: 2px;
        }
        .sp-cd-paw {
          font-size: 28px;
          line-height: 1;
          filter: drop-shadow(0 0 8px rgba(212,175,55,0.7));
        }
        .sp-cd-logo-text {
          font-family: 'Georgia', serif;
          font-size: 26px;
          font-weight: 900;
          background: linear-gradient(180deg, #ffe566 0%, #d4af37 50%, #b8860b 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          line-height: 1.1;
          text-shadow: none;
          letter-spacing: 0.02em;
        }
        .sp-cd-logo-cash {
          font-size: 30px;
          font-weight: 900;
          letter-spacing: 0.04em;
        }
        .sp-cd-divider {
          width: 80%;
          margin: 6px auto;
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(212,175,55,0.4), transparent);
        }
        .sp-cd-headline {
          font-family: 'Georgia', serif;
          font-size: 20px;
          font-weight: 900;
          color: #fff;
          padding: 8px 16px 2px;
          text-shadow: 0 2px 8px rgba(0,0,0,0.8);
        }
        .sp-cd-sub {
          font-size: 13px;
          font-weight: 700;
          color: rgba(255,255,255,0.75);
          padding: 0 16px 4px;
          letter-spacing: 0.05em;
        }
        .sp-cd-sub-highlight {
          color: #5ddc5d;
          font-size: 14px;
        }
        .sp-cd-animals {
          display: flex;
          align-items: flex-end;
          justify-content: center;
          gap: 0;
          padding: 6px 0 0;
          font-size: 52px;
          line-height: 1;
        }
        .sp-cd-animal {
          display: flex;
          flex-direction: column;
          align-items: center;
          position: relative;
        }
        .sp-cd-animal img {
          width: 80px;
          height: 80px;
          object-fit: cover;
          border-radius: 8px;
        }
        .sp-cd-coins {
          font-size: 18px;
          line-height: 1;
          margin-top: -4px;
        }
        .sp-cd-timer-wrap {
          margin: 12px 20px 0;
          background: linear-gradient(90deg, rgba(0,0,0,0.5), rgba(30,20,0,0.8), rgba(0,0,0,0.5));
          border-radius: 999px;
          border: 1.5px solid rgba(212,175,55,0.35);
          padding: 7px 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .sp-cd-timer-label {
          font-size: 11px;
          color: rgba(255,255,255,0.55);
          font-weight: 600;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }
        .sp-cd-timer-value {
          font-family: monospace;
          font-size: 18px;
          font-weight: 900;
          color: #ffe566;
          letter-spacing: 0.08em;
          text-shadow: 0 0 10px rgba(255,200,0,0.5);
        }
        .sp-cd-ok {
          margin: 16px 24px 0;
          width: calc(100% - 48px);
          padding: 13px;
          border-radius: 999px;
          border: 2px solid #2d8c2d;
          background: linear-gradient(180deg, #5ddc5d 0%, #28a028 50%, #1a6e1a 100%);
          color: #fff;
          font-family: 'Georgia', serif;
          font-size: 20px;
          font-weight: 900;
          letter-spacing: 0.05em;
          cursor: pointer;
          box-shadow: 0 4px 16px rgba(0,150,0,0.4), inset 0 1px 0 rgba(255,255,255,0.2);
          text-shadow: 0 1px 4px rgba(0,80,0,0.6);
        }
        .sp-cd-ok:active {
          background: linear-gradient(180deg, #4ac04a 0%, #208020 50%, #145014 100%);
          transform: scale(0.98);
        }
        .sp-cd-sparkles {
          position: absolute;
          top: 0; left: 0; right: 0; bottom: 0;
          pointer-events: none;
          overflow: hidden;
          border-radius: 22px;
        }
        .sp-cd-sparkle {
          position: absolute;
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: rgba(255,220,100,0.8);
          animation: sparkle-float 3s ease-in-out infinite;
        }
        @keyframes sparkle-float {
          0%, 100% { opacity: 0; transform: translateY(0) scale(0.5); }
          50% { opacity: 1; transform: translateY(-20px) scale(1); }
        }
      `}</style>

      <div className="sp-img-wrap">
        <img
          ref={imgRef}
          src={shopBgImage}
          alt="Shop"
          data-testid="img-shop"
          onClick={pendingPackage ? undefined : handleImageClick}
          style={{ cursor: pendingPackage ? "wait" : "pointer", WebkitTapHighlightColor: "transparent" }}
        />

        <div className="sp-fund" data-testid="text-shop-fund" data-shopoverlay="true">
          {formatFund(fundAmount)}
        </div>

        {pendingPackage && (() => {
          const zone = SHOP_ZONES.find(z => z.packageId === pendingPackage);
          if (!zone) return null;
          return (
            <div className="sp-pending" style={{
              left: `${zone.x1 * 100}%`, top: `${zone.y1 * 100}%`,
              width: `${(zone.x2 - zone.x1) * 100}%`, height: `${(zone.y2 - zone.y1) * 100}%`,
              position: "absolute",
            }}>
              <span>PROCESSING...</span>
            </div>
          );
        })()}

        <button style={{ position:"absolute", opacity:0, left:"1%", top:"29%", width:"32%", height:"35%", pointerEvents:"none" }} data-testid="button-buy-starter" aria-label="Buy Starter Pack" />
        <button style={{ position:"absolute", opacity:0, left:"33%", top:"27%", width:"34%", height:"37%", pointerEvents:"none" }} data-testid="button-buy-rescue" aria-label="Buy Rescue Pack" />
        <button style={{ position:"absolute", opacity:0, left:"67%", top:"29%", width:"32%", height:"35%", pointerEvents:"none" }} data-testid="button-buy-hero" aria-label="Buy Hero Pack" />
        <button style={{ position:"absolute", opacity:0, left:"1%", top:"68%", width:"33%", height:"20%", pointerEvents:"none" }} data-testid="button-buy-bonus-coins" aria-label="Buy Bonus Coins" />
        <button style={{ position:"absolute", opacity:0, left:"34%", top:"68%", width:"33%", height:"20%", pointerEvents:"none" }} data-testid="button-buy-four-leaf-clover" aria-label="Buy 4-Leaf Clover" />
        <button style={{ position:"absolute", opacity:0, left:"67%", top:"68%", width:"32%", height:"20%", pointerEvents:"none" }} data-testid="button-buy-kitty-chest" aria-label="Buy Kitty Chest" />
      </div>

      <div className="sp-bonuses">
        <div className="sp-bonus-card">
          <div className="sp-bonus-title">FREE DAILY BONUS</div>
          <div className="sp-bonus-desc">Collect 1,000 free tokens every 4 hours</div>
          <button
            className={`sp-claim-btn${canClaimBonus ? "" : " sp-claim-btn--cooldown"}`}
            onClick={() => {
              if (claimMutation.isPending) return;
              if (!canClaimBonus) { setShowCooldownModal(true); return; }
              soundManager.playButtonClick();
              claimMutation.mutate();
            }}
            data-testid="button-daily-bonus"
          >
            {claimMutation.isPending
              ? "CLAIMING..."
              : canClaimBonus
                ? "🐾 CLAIM 1,000 TOKENS"
                : `⏱ ${formatCountdown(bonusCooldownMs)}`}
          </button>
        </div>
      </div>

      {showPaymentModal && selectedPkg && (
        <div className="sp-modal-overlay" onClick={() => setShowPaymentModal(null)} data-testid="modal-payment">
          <div className="sp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sp-modal-title">{selectedPkg.name}</div>
            <div className="sp-modal-desc">
              {formatTokens(selectedPkg.tokenAmount + selectedPkg.bonusAmount)} tokens &bull; ${(selectedPkg.priceCents / 100).toFixed(2)}
            </div>

            {canApplePay && (
              <button className="sp-pay-btn apple" onClick={() => handleNativePayment(showPaymentModal, "apple")} data-testid="button-pay-apple">
                <div className="sp-icon"><Apple size={22} /></div>
                Pay with Apple Pay
              </button>
            )}

            {canGooglePay && (
              <button className="sp-pay-btn google" onClick={() => handleNativePayment(showPaymentModal, "google")} data-testid="button-pay-google">
                <div className="sp-icon"><Smartphone size={22} /></div>
                Pay with Google Pay
              </button>
            )}

            <button className="sp-pay-btn card" onClick={() => handleCardPayment(showPaymentModal)} data-testid="button-pay-card">
              <div className="sp-icon"><CreditCard size={22} /></div>
              Pay with Card
            </button>

            <button className="sp-cancel" onClick={() => setShowPaymentModal(null)} data-testid="button-pay-cancel">
              CANCEL
            </button>
          </div>
        </div>
      )}

      {showCooldownModal && (
        <div className="sp-cd-overlay" onClick={() => setShowCooldownModal(false)} data-testid="modal-cooldown">
          <div className="sp-cd-card" onClick={(e) => e.stopPropagation()}>
            <div className="sp-cd-top-border" />

            <div className="sp-cd-sparkles">
              {[...Array(8)].map((_, i) => (
                <span key={i} className="sp-cd-sparkle" style={{
                  left: `${10 + i * 11}%`,
                  top: `${15 + (i % 3) * 20}%`,
                  animationDelay: `${i * 0.4}s`,
                  animationDuration: `${2 + (i % 3) * 0.7}s`,
                }} />
              ))}
            </div>

            <div className="sp-cd-logo-wrap">
              <div className="sp-cd-paw">🐾</div>
              <div className="sp-cd-logo-text">
                <span>Critter</span>
                <br />
                <span className="sp-cd-logo-cash">★ CASH ★</span>
              </div>
            </div>

            <div className="sp-cd-divider" />

            <div className="sp-cd-headline">Come Back in 4 Hours!</div>
            <div className="sp-cd-sub">
              Collect more <span className="sp-cd-sub-highlight">FREE TOKENS!</span>
            </div>

            <div className="sp-cd-animals">
              <div className="sp-cd-animal">
                <img src="/images/games/playful-puppies.png" alt="Puppy" />
                <div className="sp-cd-coins">🪙🪙</div>
              </div>
              <div className="sp-cd-animal" style={{ margin: "0 -4px", zIndex: 1 }}>
                <img src="/images/games/cool-cats.png" alt="Cat" style={{ width: 96, height: 96 }} />
                <div className="sp-cd-coins">💎🪙</div>
              </div>
              <div className="sp-cd-animal">
                <img src="/images/games/safari-adventure.png" alt="Safari" />
                <div className="sp-cd-coins">🪙🪙</div>
              </div>
            </div>

            <div className="sp-cd-timer-wrap">
              <span className="sp-cd-timer-label">Next Bonus in:</span>
              <span className="sp-cd-timer-value" data-testid="text-cooldown-timer">{formatCountdown(bonusCooldownMs)}</span>
            </div>

            <button className="sp-cd-ok" onClick={() => setShowCooldownModal(false)} data-testid="button-cooldown-ok">
              OK
            </button>
          </div>
        </div>
      )}
      <BottomNav />
    </div>
    </>
  );
}
