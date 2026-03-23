export const FUND_KEY  = "jfp_fund_amount";
export const FUND_BASE = 10_000;

const FUND_VER_KEY = "jfp_fund_ver";
const FUND_VER     = "v2";

function resetIfStale() {
  try {
    if (localStorage.getItem(FUND_VER_KEY) !== FUND_VER) {
      localStorage.setItem(FUND_KEY, String(FUND_BASE));
      localStorage.setItem(FUND_VER_KEY, FUND_VER);
    }
  } catch {}
}

export function readFund(): number {
  resetIfStale();
  try {
    const s = localStorage.getItem(FUND_KEY);
    if (!s) return FUND_BASE;
    const v = parseFloat(s);
    return isNaN(v) ? FUND_BASE : Math.max(v, FUND_BASE);
  } catch {
    return FUND_BASE;
  }
}

export function addToFund(amount: number): number {
  const next = readFund() + amount;
  try { localStorage.setItem(FUND_KEY, String(next)); } catch {}
  return next;
}

export function formatFund(n: number): string {
  return "$" + Math.floor(n).toLocaleString();
}
