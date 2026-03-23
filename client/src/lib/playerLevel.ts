const SPINS_KEY = "jpaws_spins";
const SPINS_PER_LEVEL = 8;

export function getSpins(): number {
  return parseInt(localStorage.getItem(SPINS_KEY) ?? "0", 10);
}

export function getLevel(): number {
  return Math.floor(getSpins() / SPINS_PER_LEVEL) + 1;
}

export function addSpin(): { spins: number; level: number; leveledUp: boolean } {
  const prev = getSpins();
  const prevLevel = Math.floor(prev / SPINS_PER_LEVEL) + 1;
  const next = prev + 1;
  localStorage.setItem(SPINS_KEY, String(next));
  const newLevel = Math.floor(next / SPINS_PER_LEVEL) + 1;
  return { spins: next, level: newLevel, leveledUp: newLevel > prevLevel };
}

export const UNDER_THE_SEA_UNLOCK_LEVEL = 5;

export function isUnderTheSeaUnlocked(): boolean {
  return getLevel() >= UNDER_THE_SEA_UNLOCK_LEVEL;
}
