import { useState, useCallback, useEffect } from "react";

const COINS_KEY = "jfp_coins";
const DEFAULT_COINS = 10_000;

export function readCoins(): number {
  try {
    const stored = localStorage.getItem(COINS_KEY);
    if (stored !== null) {
      const n = parseInt(stored, 10);
      if (!isNaN(n) && n >= 0) return n;
    }
  } catch {}
  return DEFAULT_COINS;
}

export function writeCoins(n: number) {
  try {
    const clamped = Math.max(0, Math.round(n));
    localStorage.setItem(COINS_KEY, String(clamped));
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: COINS_KEY,
        newValue: String(clamped),
      }),
    );
  } catch {}
}

export function useCoins() {
  const [coins, setCoinsState] = useState<number>(() => readCoins());

  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key === COINS_KEY) {
        setCoinsState(readCoins());
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setCoinsState(readCoins());
      }
    };
    window.addEventListener("storage", handler);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("storage", handler);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const setCoins = useCallback((value: number | ((prev: number) => number)) => {
    setCoinsState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      const clamped = Math.max(0, Math.round(next));
      writeCoins(clamped);
      return clamped;
    });
  }, []);

  return [coins, setCoins] as const;
}
