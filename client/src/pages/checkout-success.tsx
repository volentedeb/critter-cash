import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Player } from "@shared/schema";
import { queryClient } from "@/lib/queryClient";
import { Coins, CheckCircle, Loader2, XCircle } from "lucide-react";
import { motion } from "framer-motion";
import { addToFund } from "@/lib/fund";
import { TOKEN_PACKAGES } from "@shared/gameConfig";
import { useCoins, writeCoins } from "@/hooks/use-coins";

function formatTokens(amount: number): string {
  return new Intl.NumberFormat("en-US").format(amount);
}

export default function CheckoutSuccess() {
  const [, setLocation] = useLocation();
  const [verifyState, setVerifyState] = useState<"loading" | "success" | "error">("loading");
  const [tokensAwarded, setTokensAwarded] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [coins] = useCoins();

  const { data: player } = useQuery<Player>({ queryKey: ["/api/player"] });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");

    if (!sessionId) {
      setVerifyState("error");
      setErrorMessage("No session ID found");
      return;
    }

    async function verify() {
      try {
        const res = await fetch(`/api/checkout/verify?session_id=${sessionId}`, {
          credentials: "include",
        });
        const data = await res.json();

        if (res.ok && (data.status === "success" || data.status === "already_fulfilled")) {
          setTokensAwarded(data.tokensAwarded);
          setVerifyState("success");
          queryClient.invalidateQueries({ queryKey: ["/api/player"] });
          if (data.status === "success" && typeof data.newBalance === "number") {
            try { writeCoins(data.newBalance); } catch {}
          }
          try {
            const pendingPkgId = localStorage.getItem("jfp_pending_pkg");
            if (pendingPkgId && data.status === "success") {
              const pkg = TOKEN_PACKAGES.find(p => p.id === pendingPkgId);
              if (pkg) addToFund(pkg.priceCents / 100 * 0.10);
              localStorage.removeItem("jfp_pending_pkg");
            }
          } catch {}
        } else {
          setVerifyState("error");
          setErrorMessage(data.message || "Verification failed");
        }
      } catch {
        setVerifyState("error");
        setErrorMessage("Could not verify purchase");
      }
    }

    verify();
  }, []);

  useEffect(() => {
    if (verifyState === "success") {
      const timer = setTimeout(() => setLocation("/shop"), 5000);
      return () => clearTimeout(timer);
    }
  }, [verifyState, setLocation]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="fixed inset-0 pointer-events-none opacity-30"
        style={{ background: "radial-gradient(ellipse at 50% 40%, rgba(68,221,102,0.15) 0%, transparent 60%)" }} />

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="relative max-w-md w-full p-8 rounded-lg text-center"
        style={{
          background: "linear-gradient(135deg, rgba(20,25,35,0.95) 0%, rgba(10,12,20,0.98) 100%)",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
        }}
      >
        {verifyState === "loading" && (
          <div className="flex flex-col items-center gap-4">
            <Loader2 className="w-16 h-16 text-primary animate-spin" />
            <h2 className="font-mono text-lg font-bold tracking-widest text-foreground">
              VERIFYING PURCHASE...
            </h2>
            <p className="text-sm text-muted-foreground/60">
              Please wait while we confirm your payment
            </p>
          </div>
        )}

        {verifyState === "success" && (
          <div className="flex flex-col items-center gap-4">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 10, delay: 0.2 }}
            >
              <CheckCircle className="w-20 h-20" style={{ color: "#44DD66" }} />
            </motion.div>

            <h2 className="font-mono text-xl font-black tracking-widest"
              style={{
                background: "linear-gradient(135deg, #44DD66 0%, #FFD700 100%)",
                backgroundClip: "text", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
              }}
            >
              PURCHASE COMPLETE!
            </h2>

            <div className="flex items-center justify-center gap-2 py-3 px-6 rounded-md"
              style={{ background: "rgba(68,221,102,0.1)", border: "1px solid rgba(68,221,102,0.2)" }}>
              <Coins className="w-6 h-6 text-primary" />
              <span className="font-mono text-2xl font-black text-primary" data-testid="text-tokens-awarded">
                +{formatTokens(tokensAwarded)}
              </span>
              <span className="font-mono text-sm text-muted-foreground/60 ml-1">TOKENS</span>
            </div>

            {verifyState === "success" && (
              <p className="text-sm text-muted-foreground/60">
                New balance: <span className="text-primary font-bold">{formatTokens(coins)}</span>
              </p>
            )}

            <p className="text-xs text-muted-foreground/40 mt-2">
              Redirecting to shop in 5 seconds...
            </p>

            <button
              data-testid="button-back-to-shop"
              className="mt-2 px-6 py-2 rounded-md font-mono text-sm tracking-widest font-bold transition-all"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#ccc" }}
              onClick={() => setLocation("/shop")}
            >
              BACK TO SHOP
            </button>
          </div>
        )}

        {verifyState === "error" && (
          <div className="flex flex-col items-center gap-4">
            <XCircle className="w-16 h-16 text-red-400" />
            <h2 className="font-mono text-lg font-bold tracking-widest text-red-400">
              VERIFICATION FAILED
            </h2>
            <p className="text-sm text-muted-foreground/60">
              {errorMessage}
            </p>
            <button
              data-testid="button-back-to-shop"
              className="mt-2 px-6 py-2 rounded-md font-mono text-sm tracking-widest font-bold transition-all"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#ccc" }}
              onClick={() => setLocation("/shop")}
            >
              BACK TO SHOP
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
