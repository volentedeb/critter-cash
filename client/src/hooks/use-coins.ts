import { useCallback, useEffect, useState } from "react";

const GC_KEY = "cc_gc";
const SC_KEY = "cc_sc";

const DEFAULT_GC = 10000;
const DEFAULT_SC = 0;

function safeReadNumber(key: string, fallback: number) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;

    const value = parseInt(raw, 10);
    if (Number.isNaN(value) || value < 0) return fallback;

    return value;
  } catch {
    return fallback;
  }
}

function safeWriteNumber(key: string, value: number) {
  try {
    const next = Math.max(0, Math.round(value));
    localStorage.setItem(key, String(next));
    window.dispatchEvent(new Event("critter-cash-wallet-updated"));
  } catch {
    // ignore localStorage failures
  }
}

export function readGoldCoins() {
  return safeReadNumber(GC_KEY, DEFAULT_GC);
}

export function writeGoldCoins(value: number) {
  safeWriteNumber(GC_KEY, value);
}

export function readSweepsCoins() {
  return safeReadNumber(SC_KEY, DEFAULT_SC);
}

export function writeSweepsCoins(value: number) {
  safeWriteNumber(SC_KEY, value);
}

export function readCoins() {
  return readGoldCoins();
}

export function writeCoins(value: number) {
  writeGoldCoins(value);
}

export function useGoldCoins() {
  const [coins, setCoinsState] = useState(() => readGoldCoins());

  useEffect(() => {
    const sync = () => setCoinsState(readGoldCoins());

    window.addEventListener("storage", sync);
    window.addEventListener("critter-cash-wallet-updated", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("critter-cash-wallet-updated", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const setCoins = useCallback((value: number | ((prev: number) => number)) => {
    setCoinsState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      const clamped = Math.max(0, Math.round(next));
      writeGoldCoins(clamped);
      return clamped;
    });
  }, []);

  return [coins, setCoins] as const;
}

export function useSweepsCoins() {
  const [coins, setCoinsState] = useState(() => readSweepsCoins());

  useEffect(() => {
    const sync = () => setCoinsState(readSweepsCoins());

    window.addEventListener("storage", sync);
    window.addEventListener("critter-cash-wallet-updated", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("critter-cash-wallet-updated", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const setCoins = useCallback((value: number | ((prev: number) => number)) => {
    setCoinsState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      const clamped = Math.max(0, Math.round(next));
      writeSweepsCoins(clamped);
      return clamped;
    });
  }, []);

  return [coins, setCoins] as const;
}

export function useCoins() {
  return useGoldCoins();
}
