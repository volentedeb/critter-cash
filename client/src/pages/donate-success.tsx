import { useEffect } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { HandHeart, ArrowLeft, CheckCircle, Heart } from "lucide-react";
import { motion } from "framer-motion";

function formatCurrency(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function DonateSuccess() {
  const searchString = useSearch();
  const params = new URLSearchParams(searchString);
  const sessionId = params.get("session_id");

  const { data, isLoading, error } = useQuery<{
    status: string;
    amount: number;
    recipientName: string;
  }>({
    queryKey: ["/api/donate/verify", `?session_id=${sessionId}`],
    enabled: !!sessionId,
  });

  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          background: "radial-gradient(ellipse at 50% 50%, rgba(34,197,94,0.08) 0%, transparent 60%)",
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative w-full max-w-md mx-4 rounded-xl p-8 text-center"
        style={{
          background: "linear-gradient(180deg, rgba(15,18,30,0.98) 0%, rgba(10,12,20,0.99) 100%)",
          border: "1px solid rgba(34,197,94,0.2)",
          boxShadow: "0 0 40px rgba(0,0,0,0.5)",
        }}
      >
        {!sessionId ? (
          <div>
            <Heart className="w-12 h-12 text-red-400/50 mx-auto mb-4" />
            <p className="font-mono text-sm text-red-400 mb-2">No donation session found.</p>
            <p className="text-xs text-muted-foreground mb-4">
              If you just completed a donation, please check your email for confirmation.
            </p>
            <Link href="/charity">
              <Button variant="ghost" className="font-mono text-xs">
                <ArrowLeft className="w-4 h-4 mr-1" />
                BACK TO CHARITY
              </Button>
            </Link>
          </div>
        ) : isLoading ? (
          <div>
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="mb-4"
            >
              <HandHeart className="w-12 h-12 text-green-400/50 mx-auto" />
            </motion.div>
            <p className="font-mono text-sm text-muted-foreground">Verifying your donation...</p>
          </div>
        ) : error ? (
          <div>
            <Heart className="w-12 h-12 text-red-400/50 mx-auto mb-4" />
            <p className="font-mono text-sm text-red-400 mb-4">Something went wrong verifying your donation.</p>
            <Link href="/charity">
              <Button variant="ghost" className="font-mono text-xs">
                <ArrowLeft className="w-4 h-4 mr-1" />
                BACK TO CHARITY
              </Button>
            </Link>
          </div>
        ) : (
          <div>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", delay: 0.2 }}
            >
              <CheckCircle className="w-16 h-16 text-green-400 mx-auto mb-4" />
            </motion.div>

            <h1
              className="font-mono text-2xl font-black tracking-widest mb-2"
              style={{
                background: "linear-gradient(135deg, #22C55E 0%, #4ADE80 100%)",
                backgroundClip: "text",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
              data-testid="text-donation-success"
            >
              THANK YOU!
            </h1>

            <p className="text-muted-foreground text-sm mb-6">
              Your generous donation makes a real difference for animals in need.
            </p>

            <div
              className="rounded-lg p-4 mb-6"
              style={{
                background: "rgba(34,197,94,0.08)",
                border: "1px solid rgba(34,197,94,0.2)",
              }}
            >
              <p className="text-[10px] text-muted-foreground tracking-wider uppercase mb-1">Donation Amount</p>
              <p className="font-mono text-3xl font-black text-green-400" data-testid="text-donation-amount">
                {formatCurrency(data?.amount || 0)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                to {data?.recipientName || "Animal Charities"}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Link href="/">
                <Button className="w-full font-mono text-xs" data-testid="button-back-lobby">
                  BACK TO GAMES
                </Button>
              </Link>
              <Link href="/charity">
                <Button variant="ghost" className="w-full font-mono text-xs" data-testid="button-back-charity">
                  VIEW CHARITY IMPACT
                </Button>
              </Link>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
