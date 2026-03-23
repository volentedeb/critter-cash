import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import path from "path";
import fs from "fs";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import bcrypt from "bcryptjs";
import { storage } from "./storage";
import { spinRequestSchema } from "@shared/schema";
import { getGame, TOKEN_PACKAGES, REGIONS, getCollectiblesForGame, getRegionForGame, NUM_COLS, NUM_ROWS, PAYLINES, type SlotSymbol } from "@shared/gameConfig";
import { getUncachableStripeClient, getStripePublishableKey } from "./stripeClient";

const PgStore = connectPgSimple(session);

declare module "express-session" {
  interface SessionData {
    playerId: number;
    bonusState?: {
      gameSlug: string;
      betAmount: number;
      freeSpinsRemaining: number;
      freeSpinsMultiplier: number;
      totalBonusWin: number;
    };
  }
}

function pickWeightedSymbol(symbols: SlotSymbol[]): string {
  const totalWeight = symbols.reduce((sum, s) => sum + s.weight, 0);
  let random = Math.random() * totalWeight;
  for (const symbol of symbols) {
    random -= symbol.weight;
    if (random <= 0) return symbol.id;
  }
  return symbols[symbols.length - 1].id;
}

function checkLineWinFromLeft(
  symbolIds: string[],
  symbols: SlotSymbol[]
): { matched: boolean; symbolId: string; matchCount: number; multiplier: number } {
  const syms = symbolIds.map((id) => symbols.find((s) => s.id === id)!);

  let targetId = "";
  let matchCount = 0;

  for (let i = 0; i < syms.length; i++) {
    const s = syms[i];
    if (s.isScatter) break;
    if (s.isWild) {
      if (!targetId) {
        matchCount++;
        continue;
      }
      matchCount++;
      continue;
    }
    if (!targetId) {
      targetId = s.id;
      matchCount++;
    } else if (s.id === targetId) {
      matchCount++;
    } else {
      break;
    }
  }

  if (!targetId) {
    const wildSym = symbols.find((s) => s.isWild);
    if (wildSym && matchCount >= 3) {
      const countBonus = matchCount === 5 ? 5 : matchCount === 4 ? 2 : 1;
      return { matched: true, symbolId: wildSym.id, matchCount, multiplier: wildSym.payout * countBonus };
    }
    return { matched: false, symbolId: "", matchCount: 0, multiplier: 0 };
  }

  if (matchCount >= 3) {
    const targetSym = symbols.find((s) => s.id === targetId)!;
    const countBonus = matchCount === 5 ? 5 : matchCount === 4 ? 2 : 1;
    return { matched: true, symbolId: targetId, matchCount, multiplier: targetSym.payout * countBonus };
  }

  return { matched: false, symbolId: "", matchCount: 0, multiplier: 0 };
}

interface CascadeStep {
  reels: string[][];
  winLines: { line: number; symbols: string[]; multiplier: number; positions: number[] }[];
  winAmount: number;
  cascadeMultiplier: number;
}

function applyBonusFeatureToReels(reels: string[][], game: ReturnType<typeof getGame>, bonusFeatureId: string): { reels: string[][]; featureActivated: boolean; featureData?: any } {
  if (!game) return { reels, featureActivated: false };

  const newReels = reels.map(col => [...col]);

  switch (bonusFeatureId) {
    case "expanding-wilds": {
      let activated = false;
      for (let col = 0; col < NUM_COLS; col++) {
        const hasWild = newReels[col].some(id => {
          const sym = game.symbols.find(s => s.id === id);
          return sym?.isWild;
        });
        if (hasWild) {
          const wildId = game.symbols.find(s => s.isWild)?.id || "wild";
          for (let row = 0; row < NUM_ROWS; row++) {
            newReels[col][row] = wildId;
          }
          activated = true;
        }
      }
      return { reels: newReels, featureActivated: activated, featureData: { expandedCols: activated ? newReels.map((col, i) => col.every(id => game.symbols.find(s => s.id === id)?.isWild) ? i : -1).filter(i => i >= 0) : [] } };
    }

    case "multiplier-wilds": {
      const wildMultipliers: { col: number; row: number; multiplier: number }[] = [];
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          const sym = game.symbols.find(s => s.id === newReels[col][row]);
          if (sym?.isWild) {
            wildMultipliers.push({ col, row, multiplier: [2, 2, 3, 3, 5][Math.floor(Math.random() * 5)] });
          }
        }
      }
      return { reels: newReels, featureActivated: wildMultipliers.length > 0, featureData: { wildMultipliers } };
    }

    case "stacked-wilds": {
      let activated = false;
      for (let col = 0; col < NUM_COLS; col++) {
        const hasWild = newReels[col].some(id => game.symbols.find(s => s.id === id)?.isWild);
        if (hasWild && Math.random() < 0.4) {
          const wildId = game.symbols.find(s => s.isWild)?.id || "wild";
          const stackSize = Math.random() < 0.3 ? 3 : 2;
          const startRow = Math.floor(Math.random() * (NUM_ROWS - stackSize + 1));
          for (let r = startRow; r < startRow + stackSize; r++) {
            newReels[col][r] = wildId;
          }
          activated = true;
        }
      }
      return { reels: newReels, featureActivated: activated };
    }

    case "mystery-symbols": {
      const mysteryPositions: { col: number; row: number }[] = [];
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          if (Math.random() < 0.08) {
            mysteryPositions.push({ col, row });
          }
        }
      }
      if (mysteryPositions.length >= 2) {
        const highSymbols = game.symbols.filter(s => !s.isWild && !s.isScatter && s.payout >= 14);
        if (highSymbols.length > 0) {
          const chosen = highSymbols[Math.floor(Math.random() * highSymbols.length)];
          for (const pos of mysteryPositions) {
            newReels[pos.col][pos.row] = chosen.id;
          }
          return { reels: newReels, featureActivated: true, featureData: { mysterySymbol: chosen.id, positions: mysteryPositions } };
        }
      }
      return { reels: newReels, featureActivated: false };
    }

    case "sticky-wilds": {
      let activated = false;
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          const sym = game.symbols.find(s => s.id === newReels[col][row]);
          if (sym?.isWild) {
            activated = true;
          }
        }
      }
      return { reels: newReels, featureActivated: activated, featureData: activated ? { type: "sticky-wilds", message: "Wilds stick for 3 spins!" } : undefined };
    }

    case "galloping-wilds": {
      let activated = false;
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          const sym = game.symbols.find(s => s.id === newReels[col][row]);
          if (sym?.isWild) {
            activated = true;
          }
        }
      }
      return { reels: newReels, featureActivated: activated, featureData: activated ? { type: "galloping-wilds" } : undefined };
    }

    case "venom-respin":
    case "web-trap": {
      let hasWild = false;
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          const sym = game.symbols.find(s => s.id === newReels[col][row]);
          if (sym?.isWild) hasWild = true;
        }
      }
      if (hasWild && Math.random() < 0.3) {
        const wildId = game.symbols.find(s => s.isWild)?.id || "wild";
        const extraCol = Math.floor(Math.random() * NUM_COLS);
        const extraRow = Math.floor(Math.random() * NUM_ROWS);
        newReels[extraCol][extraRow] = wildId;
        return { reels: newReels, featureActivated: true, featureData: { type: bonusFeatureId, extraWild: { col: extraCol, row: extraRow } } };
      }
      return { reels: newReels, featureActivated: false };
    }

    case "bamboo-multiplier": {
      let activated = false;
      const positions: { col: number; row: number }[] = [];
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          if (Math.random() < 0.06) {
            const highSymbols = game.symbols.filter(s => !s.isWild && !s.isScatter && s.payout >= 10);
            if (highSymbols.length > 0) {
              newReels[col][row] = highSymbols[Math.floor(Math.random() * highSymbols.length)].id;
              positions.push({ col, row });
              activated = true;
            }
          }
        }
      }
      return { reels: newReels, featureActivated: activated, featureData: activated ? { type: "bamboo-multiplier", positions } : undefined };
    }

    case "frozen-wilds": {
      let activated = false;
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          const sym = game.symbols.find(s => s.id === newReels[col][row]);
          if (sym?.isWild) activated = true;
        }
      }
      return { reels: newReels, featureActivated: activated, featureData: activated ? { type: "frozen-wilds", message: "Wilds frozen in place!" } : undefined };
    }

    case "avalanche-multiplier": {
      return { reels: newReels, featureActivated: false };
    }

    case "expanding-reels": {
      return { reels: newReels, featureActivated: false };
    }

    case "split-symbols": {
      let activated = false;
      for (let col = 0; col < NUM_COLS; col++) {
        for (let row = 0; row < NUM_ROWS; row++) {
          const sym = game.symbols.find(s => s.id === newReels[col][row]);
          if (sym && !sym.isWild && !sym.isScatter && sym.payout >= 14 && Math.random() < 0.12) {
            const adjacentRow = row < NUM_ROWS - 1 ? row + 1 : row - 1;
            if (adjacentRow >= 0 && adjacentRow < NUM_ROWS) {
              newReels[col][adjacentRow] = sym.id;
              activated = true;
            }
          }
        }
      }
      return { reels: newReels, featureActivated: activated, featureData: activated ? { type: "split-symbols" } : undefined };
    }

    case "golden-egg-cascade":
    case "tidal-cascade": {
      return { reels: newReels, featureActivated: false };
    }

    default:
      return { reels: newReels, featureActivated: false };
  }
}

function evaluateReels(reels: string[][], symbols: SlotSymbol[]) {
  const winLines: { line: number; symbols: string[]; multiplier: number; positions: number[] }[] = [];
  for (let lineIdx = 0; lineIdx < PAYLINES.length; lineIdx++) {
    const payline = PAYLINES[lineIdx];
    const lineSymbols = payline.map((row, col) => reels[col][row]);
    const result = checkLineWinFromLeft(lineSymbols, symbols);
    if (result.matched) {
      winLines.push({
        line: lineIdx,
        symbols: lineSymbols,
        multiplier: result.multiplier,
        positions: payline.slice(0, result.matchCount),
      });
    }
  }

  let scatterCount = 0;
  for (let col = 0; col < NUM_COLS; col++) {
    for (let row = 0; row < NUM_ROWS; row++) {
      const sym = symbols.find(s => s.id === reels[col][row]);
      if (sym?.isScatter) scatterCount++;
    }
  }

  return { winLines, scatterCount };
}

function cascadeReels(reels: string[][], winLines: { positions: number[]; line: number }[], symbols: SlotSymbol[]): string[][] {
  const newReels = reels.map(col => [...col]);
  const toRemove = new Set<string>();

  for (const wl of winLines) {
    const payline = PAYLINES[wl.line];
    for (let col = 0; col < wl.positions.length; col++) {
      toRemove.add(`${col},${payline[col]}`);
    }
  }

  for (let col = 0; col < NUM_COLS; col++) {
    const kept: string[] = [];
    for (let row = 0; row < NUM_ROWS; row++) {
      if (!toRemove.has(`${col},${row}`)) {
        kept.push(newReels[col][row]);
      }
    }
    const needed = NUM_ROWS - kept.length;
    const newSymbols: string[] = [];
    for (let i = 0; i < needed; i++) {
      newSymbols.push(pickWeightedSymbol(symbols));
    }
    newReels[col] = [...newSymbols, ...kept];
  }

  return newReels;
}

const CASCADE_MULTIPLIERS = [1, 2, 3, 5, 8];

function calculateSpin(gameSlug: string, betAmount: number, multiplierOverride?: number) {
  const game = getGame(gameSlug);
  if (!game) throw new Error("Game not found");

  const reels: string[][] = [];
  for (let col = 0; col < NUM_COLS; col++) {
    const reel: string[] = [];
    for (let row = 0; row < NUM_ROWS; row++) {
      reel.push(pickWeightedSymbol(game.symbols));
    }
    reels.push(reel);
  }

  const bonusFeatureId = game.bonusFeature.id;
  const featureResult = applyBonusFeatureToReels(reels, game, bonusFeatureId);
  const processedReels = featureResult.reels;

  if (game.gameType === "cascading") {
    return calculateCascadingSpin(game, processedReels, betAmount, multiplierOverride, featureResult);
  }

  const { winLines, scatterCount } = evaluateReels(processedReels, game.symbols);

  let totalMultiplier = winLines.reduce((sum, wl) => sum + wl.multiplier, 0);

  if (bonusFeatureId === "multiplier-wilds" && featureResult.featureData?.wildMultipliers?.length > 0) {
    for (const wl of winLines) {
      const payline = PAYLINES[wl.line];
      let lineWildMult = 1;
      for (const wm of featureResult.featureData.wildMultipliers) {
        const rowOnLine = payline[wm.col];
        if (rowOnLine === wm.row) {
          lineWildMult *= wm.multiplier;
        }
      }
      if (lineWildMult > 1) {
        totalMultiplier += wl.multiplier * (lineWildMult - 1);
      }
    }
  }

  const appliedMultiplier = multiplierOverride || 1;
  let winAmount = betAmount * totalMultiplier * appliedMultiplier;

  let boomerangRespin = false;
  if (bonusFeatureId === "boomerang-respin" && winAmount === 0 && Math.random() < 0.25) {
    const respinReels: string[][] = [];
    for (let col = 0; col < NUM_COLS; col++) {
      const reel: string[] = [];
      for (let row = 0; row < NUM_ROWS; row++) {
        reel.push(pickWeightedSymbol(game.symbols));
      }
      respinReels.push(reel);
    }
    const respinResult = evaluateReels(respinReels, game.symbols);
    const respinMultiplier = respinResult.winLines.reduce((sum, wl) => sum + wl.multiplier, 0);
    if (respinMultiplier > 0) {
      boomerangRespin = true;
      winAmount = betAmount * respinMultiplier * appliedMultiplier;
      return {
        reels: respinReels,
        winLines: respinResult.winLines,
        winAmount,
        scatterCount: respinResult.scatterCount,
        bonusTriggered: respinResult.scatterCount >= 3,
        bonusType: respinResult.scatterCount >= 3 ? "freeSpins" as const : null,
        freeSpinsAwarded: respinResult.scatterCount >= 3 ? game.freeSpinsCount : 0,
        freeSpinsMultiplier: respinResult.scatterCount >= 3 ? game.freeSpinsMultiplier : 1,
        cascades: null,
        bonusFeatureActivated: true,
        bonusFeatureName: game.bonusFeature.name,
        bonusFeatureData: { type: "boomerang-respin" },
      };
    }
  }

  let fetchBonus = false;
  if (bonusFeatureId === "fetch-bonus" && winAmount === 0 && Math.random() < 0.15) {
    const wildId = game.symbols.find(s => s.isWild)?.id || "wild";
    const wildCount = 2 + Math.floor(Math.random() * 3);
    const positions: { col: number; row: number }[] = [];
    const available: { col: number; row: number }[] = [];
    for (let c = 0; c < NUM_COLS; c++) {
      for (let r = 0; r < NUM_ROWS; r++) {
        if (!game.symbols.find(s => s.id === processedReels[c][r])?.isWild) {
          available.push({ col: c, row: r });
        }
      }
    }
    for (let i = 0; i < Math.min(wildCount, available.length); i++) {
      const idx = Math.floor(Math.random() * available.length);
      const pos = available.splice(idx, 1)[0];
      processedReels[pos.col][pos.row] = wildId;
      positions.push(pos);
    }
    const fetchResult = evaluateReels(processedReels, game.symbols);
    const fetchMult = fetchResult.winLines.reduce((sum, wl) => sum + wl.multiplier, 0);
    if (fetchMult > 0) {
      fetchBonus = true;
      return {
        reels: processedReels,
        winLines: fetchResult.winLines,
        winAmount: betAmount * fetchMult * appliedMultiplier,
        scatterCount: fetchResult.scatterCount,
        bonusTriggered: fetchResult.scatterCount >= 3,
        bonusType: fetchResult.scatterCount >= 3 ? "freeSpins" as const : null,
        freeSpinsAwarded: fetchResult.scatterCount >= 3 ? game.freeSpinsCount : 0,
        freeSpinsMultiplier: fetchResult.scatterCount >= 3 ? game.freeSpinsMultiplier : 1,
        cascades: null,
        bonusFeatureActivated: true,
        bonusFeatureName: game.bonusFeature.name,
        bonusFeatureData: { type: "fetch-bonus", wildPositions: positions },
      };
    }
  }

  const bonusTriggered = scatterCount >= 3;

  return {
    reels: processedReels,
    winLines,
    winAmount,
    scatterCount,
    bonusTriggered,
    bonusType: bonusTriggered ? "freeSpins" as const : null,
    freeSpinsAwarded: bonusTriggered ? game.freeSpinsCount : 0,
    freeSpinsMultiplier: bonusTriggered ? game.freeSpinsMultiplier : 1,
    cascades: null,
    bonusFeatureActivated: featureResult.featureActivated,
    bonusFeatureName: featureResult.featureActivated ? game.bonusFeature.name : null,
    bonusFeatureData: featureResult.featureActivated ? featureResult.featureData : null,
  };
}

function calculateCascadingSpin(game: NonNullable<ReturnType<typeof getGame>>, initialReels: string[][], betAmount: number, multiplierOverride?: number, featureResult?: { featureActivated: boolean; featureData?: any }) {
  const appliedMultiplier = multiplierOverride || 1;
  const cascades: CascadeStep[] = [];
  let currentReels = initialReels;
  let totalWin = 0;
  let cascadeIndex = 0;

  const { scatterCount: initialScatterCount } = evaluateReels(initialReels, game.symbols);

  while (cascadeIndex < 10) {
    const { winLines } = evaluateReels(currentReels, game.symbols);

    if (winLines.length === 0) break;

    const cascadeMult = CASCADE_MULTIPLIERS[Math.min(cascadeIndex, CASCADE_MULTIPLIERS.length - 1)];
    const stepMultiplier = winLines.reduce((sum, wl) => sum + wl.multiplier, 0);
    const stepWin = betAmount * stepMultiplier * appliedMultiplier * cascadeMult;

    cascades.push({
      reels: currentReels.map(col => [...col]),
      winLines,
      winAmount: stepWin,
      cascadeMultiplier: cascadeMult,
    });

    totalWin += stepWin;
    currentReels = cascadeReels(currentReels, winLines, game.symbols);
    cascadeIndex++;
  }

  if (cascades.length === 0) {
    cascades.push({
      reels: currentReels.map(col => [...col]),
      winLines: [],
      winAmount: 0,
      cascadeMultiplier: 1,
    });
  }

  const bonusTriggered = initialScatterCount >= 3;

  return {
    reels: cascades[0].reels,
    winLines: cascades[0].winLines,
    winAmount: totalWin,
    scatterCount: initialScatterCount,
    bonusTriggered,
    bonusType: bonusTriggered ? "freeSpins" as const : null,
    freeSpinsAwarded: bonusTriggered ? game.freeSpinsCount : 0,
    freeSpinsMultiplier: bonusTriggered ? game.freeSpinsMultiplier : 1,
    cascades: cascades.length > 1 ? cascades : null,
    bonusFeatureActivated: (featureResult?.featureActivated || cascades.length > 1) ? true : false,
    bonusFeatureName: (featureResult?.featureActivated || cascades.length > 1) ? game.bonusFeature.name : null,
    bonusFeatureData: cascades.length > 1 ? { type: "cascade", totalCascades: cascades.length } : null,
  };
}

// ─── Username generation ──────────────────────────────────────────────────────
const ADJECTIVES = ["Lucky","Golden","Swift","Brave","Mighty","Happy","Clever","Wild","Fluffy","Speedy","Daring","Noble","Gentle","Fierce","Cosmic","Royal","Zippy","Bouncy","Snappy","Peppy"];
const ANIMALS    = ["Panda","Fox","Dolphin","Lion","Koala","Puppy","Kitten","Piglet","Monkey","Bunny","Otter","Gecko","Parrot","Alpaca","Penguin","Hamster","Ferret","Lemur","Quokka","Axolotl"];
async function generateUniqueUsername(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const ani = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
    const num = Math.floor(Math.random() * 9000) + 1000;
    const name = `${adj}${ani}${num}`;
    const existing = await storage.getPlayerByDisplayName(name);
    if (!existing) return name;
  }
  // Fallback: timestamp suffix guarantees uniqueness
  return `Critter${Date.now().toString().slice(-6)}`;
}
// ──────────────────────────────────────────────────────────────────────────────

async function ensurePlayer(req: Request): Promise<number> {
  if (req.session.playerId) {
    const existing = await storage.getPlayerBySessionId(req.sessionID);
    if (existing) return existing.id;
  }

  let player = await storage.getPlayerBySessionId(req.sessionID);
  if (!player) {
    try {
      player = await storage.createPlayer({
        sessionId: req.sessionID,
        displayName: await generateUniqueUsername(),
        tokenBalance: 10000,
        level: 1,
        totalWinnings: 0,
        totalSpins: 0,
      });
    } catch {
      player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) throw new Error("Failed to create or find player");
    }
  }

  req.session.playerId = player.id;
  return player.id;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const isProduction = process.env.NODE_ENV === "production";
  app.use(
    session({
      store: new PgStore({
        conString: process.env.DATABASE_URL,
        createTableIfMissing: true,
        ttl: 90 * 24 * 60 * 60, // 90 days in seconds
      }),
      secret: process.env.SESSION_SECRET || "royal-jackpot-casino-secret",
      resave: false,
      saveUninitialized: true,
      cookie: {
        maxAge: 90 * 24 * 60 * 60 * 1000, // 90 days
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        httpOnly: true,
      },
    })
  );


  // ─── AUTH ROUTES ─────────────────────────────────────────────────────────────

  function getRedirectBase(req: Request) {
    const proto = req.headers["x-forwarded-proto"] || req.protocol;
    const host  = req.headers["x-forwarded-host"] || req.headers.host;
    return `${proto}://${host}`;
  }

  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) return res.status(400).json({ message: "Email and password required" });
      if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });

      const existing = await storage.getPlayerByEmail(email.toLowerCase().trim());
      if (existing) return res.status(409).json({ message: "Email already registered" });

      const playerId = await ensurePlayer(req);
      const hash = await bcrypt.hash(password, 10);
      const player = await storage.setPlayerAuth(playerId, {
        email: email.toLowerCase().trim(),
        passwordHash: hash,
        provider: "email",
      });
      res.json({ ok: true, player });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) return res.status(400).json({ message: "Email and password required" });

      const player = await storage.getPlayerByEmail(email.toLowerCase().trim());
      if (!player || !player.passwordHash) return res.status(401).json({ message: "Invalid email or password" });

      const match = await bcrypt.compare(password, player.passwordHash);
      if (!match) return res.status(401).json({ message: "Invalid email or password" });

      req.session.playerId = player.id;
      res.json({ ok: true, player });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/auth/logout", (req: Request, res: Response) => {
    req.session.destroy(() => res.json({ ok: true }));
  });

  app.get("/api/auth/google", (req: Request, res: Response) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) return res.status(501).json({ message: "Google login not configured" });
    const base = getRedirectBase(req);
    const redirectUri = encodeURIComponent(`${base}/api/auth/google/callback`);
    const scope = encodeURIComponent("email profile");
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}`);
  });

  app.get("/api/auth/google/callback", async (req: Request, res: Response) => {
    try {
      const clientId     = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      if (!clientId || !clientSecret) return res.redirect("/?auth_error=not_configured");

      const code = req.query.code as string;
      const base = getRedirectBase(req);
      const redirectUri = `${base}/api/auth/google/callback`;

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
      });
      const tokens: any = await tokenRes.json();
      if (!tokens.access_token) return res.redirect("/?auth_error=token_failed");

      const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      const profile: any = await profileRes.json();
      const googleId = profile.sub;
      const email    = profile.email?.toLowerCase().trim();
      let player = await storage.getPlayerByGoogleId(googleId);
      if (!player && email) player = await storage.getPlayerByEmail(email);

      if (player) {
        await storage.setPlayerAuth(player.id, { googleId, provider: "google" });
        req.session.playerId = player.id;
      } else {
        const playerId = await ensurePlayer(req);
        await storage.setPlayerAuth(playerId, { googleId, email, provider: "google" });
        req.session.playerId = playerId;
      }
      res.redirect("/");
    } catch (err: any) {
      res.redirect(`/?auth_error=${encodeURIComponent(err.message)}`);
    }
  });

  // ─── END AUTH ROUTES ──────────────────────────────────────────────────────────

  app.get("/api/player", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }
      res.json(player);
    } catch (error) {
      console.error("Error getting player:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/spin", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const parsed = spinRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Invalid request" });
      }

      const { gameSlug, betAmount } = parsed.data;
      const game = getGame(gameSlug);
      if (!game) {
        return res.status(404).json({ message: "Game not found" });
      }

      if (betAmount < game.minBet || betAmount > game.maxBet) {
        return res.status(400).json({ message: `Bet must be between ${game.minBet} and ${game.maxBet}` });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      if (player.tokenBalance < betAmount) {
        return res.status(400).json({ message: "Insufficient tokens" });
      }

      const gameRegion = getRegionForGame(gameSlug);
      if (gameRegion && !(player.unlockedRegions || ["farm"]).includes(gameRegion.slug)) {
        return res.status(403).json({ message: `Region "${gameRegion.name}" is locked. Reach level ${gameRegion.requiredLevel} to unlock it.` });
      }

      const result = calculateSpin(gameSlug, betAmount);

      const txResult = await storage.processSpinTransaction(
        player.id,
        betAmount,
        result.winAmount,
        {
          playerId: player.id,
          gameSlug,
          betAmount,
          winAmount: result.winAmount,
          result: result as any,
        }
      );

      if (!txResult) {
        return res.status(400).json({ message: "Insufficient tokens or player not found" });
      }

      if (result.bonusTriggered) {
        req.session.bonusState = {
          gameSlug,
          betAmount,
          freeSpinsRemaining: result.freeSpinsAwarded,
          freeSpinsMultiplier: result.freeSpinsMultiplier,
          totalBonusWin: 0,
        };
      }

      for (const region of REGIONS) {
        if (txResult.player.level >= region.requiredLevel && !(txResult.player.unlockedRegions || ["farm"]).includes(region.slug)) {
          await storage.unlockRegion(txResult.player.id, region.slug);
        }
      }

      let animalUnlocked: { id: string; name: string; emoji: string; rarity: string } | null = null;
      const collectibles = getCollectiblesForGame(gameSlug);
      for (const animal of collectibles) {
        if (Math.random() < animal.dropChance) {
          const alreadyHas = await storage.hasAnimal(player.id, animal.id);
          if (!alreadyHas) {
            await storage.unlockAnimal(player.id, animal.id);
            animalUnlocked = { id: animal.id, name: animal.name, emoji: animal.emoji, rarity: animal.rarity };
          }
          break;
        }
      }

      let chestEarned: { id: number; type: string; tokens: number } | null = null;
      if (Math.random() < 0.10) {
        const roll = Math.random();
        let chestType: string;
        let tokenReward: number;
        if (roll < 0.60) {
          chestType = "bronze";
          tokenReward = Math.floor(Math.random() * 151) + 50;
        } else if (roll < 0.90) {
          chestType = "silver";
          tokenReward = Math.floor(Math.random() * 801) + 200;
        } else {
          chestType = "gold";
          tokenReward = Math.floor(Math.random() * 4001) + 1000;
        }
        const chest = await storage.createChest(player.id, chestType, tokenReward);
        chestEarned = { id: chest.id, type: chestType, tokens: tokenReward };
      }

      await storage.contributeToJackpot(gameSlug, betAmount);

      let jackpotWin: { type: string; amount: number } | null = null;
      const gameJackpots = await storage.getJackpotsByGame(gameSlug);
      if (gameJackpots.length > 0) {
        const jackpotRoll = Math.random();
        let selectedJackpot = null;
        if (jackpotRoll < 0.00005) {
          selectedJackpot = gameJackpots.find(j => j.type === "grand");
        } else if (jackpotRoll < 0.0003) {
          selectedJackpot = gameJackpots.find(j => j.type === "major");
        } else if (jackpotRoll < 0.002) {
          selectedJackpot = gameJackpots.find(j => j.type === "minor");
        } else if (jackpotRoll < 0.01) {
          selectedJackpot = gameJackpots.find(j => j.type === "mini");
        }
        if (selectedJackpot) {
          const winResult = await storage.triggerJackpotWin(player.id, selectedJackpot.id);
          if (winResult) {
            jackpotWin = { type: selectedJackpot.type, amount: winResult.amount };
          }
        }
      }

      const playerTournaments = await storage.getPlayerTournaments(player.id);
      for (const { entry, tournament } of playerTournaments) {
        if (tournament.status === "active") {
          const matchesGame = !tournament.gameSlug || tournament.gameSlug === gameSlug;
          if (matchesGame) {
            await storage.updateTournamentScore(tournament.id, player.id, result.winAmount);
          }
        }
      }

      const updatedPlayer = await storage.getPlayerById(player.id);

      res.json({
        reels: result.reels,
        winLines: result.winLines,
        winAmount: result.winAmount,
        newBalance: updatedPlayer?.tokenBalance ?? txResult.player.tokenBalance,
        scatterCount: result.scatterCount,
        bonusTriggered: result.bonusTriggered,
        bonusType: result.bonusType,
        freeSpinsAwarded: result.freeSpinsAwarded,
        freeSpinsMultiplier: result.freeSpinsMultiplier,
        animalUnlocked,
        chestEarned,
        jackpotWin,
        cascades: result.cascades || null,
        bonusFeatureActivated: result.bonusFeatureActivated || false,
        bonusFeatureName: result.bonusFeatureName || null,
        bonusFeatureData: result.bonusFeatureData || null,
      });
    } catch (error) {
      console.error("Error spinning:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/free-spin", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);

      const bonusState = req.session.bonusState;
      if (!bonusState || bonusState.freeSpinsRemaining <= 0) {
        return res.status(400).json({ message: "No free spins available" });
      }

      const game = getGame(bonusState.gameSlug);
      if (!game) {
        return res.status(404).json({ message: "Game not found" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      const result = calculateSpin(
        bonusState.gameSlug,
        bonusState.betAmount,
        bonusState.freeSpinsMultiplier
      );

      bonusState.freeSpinsRemaining--;
      bonusState.totalBonusWin += result.winAmount;

      if (result.winAmount > 0) {
        await storage.updatePlayerBalance(player.id, player.tokenBalance + result.winAmount);
        await storage.updatePlayerStats(player.id, result.winAmount);
      }

      await storage.recordSpin({
        playerId: player.id,
        gameSlug: bonusState.gameSlug,
        betAmount: 0,
        winAmount: result.winAmount,
        result: result as any,
      });

      if (bonusState.freeSpinsRemaining <= 0) {
        delete req.session.bonusState;
      }

      const updatedPlayer = await storage.getPlayerBySessionId(req.sessionID);

      res.json({
        reels: result.reels,
        winLines: result.winLines,
        winAmount: result.winAmount,
        newBalance: updatedPlayer?.tokenBalance ?? player.tokenBalance,
        freeSpinsRemaining: bonusState.freeSpinsRemaining ?? 0,
        cascades: result.cascades || null,
        bonusFeatureActivated: result.bonusFeatureActivated || false,
        bonusFeatureName: result.bonusFeatureName || null,
        bonusFeatureData: result.bonusFeatureData || null,
      });
    } catch (error) {
      console.error("Error free spinning:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/stripe/publishable-key", async (_req: Request, res: Response) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error) {
      console.error("Error getting Stripe key:", error);
      res.status(500).json({ message: "Stripe not configured" });
    }
  });

  app.post("/api/create-payment-intent", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { packageId } = req.body;

      const pkg = TOKEN_PACKAGES.find((p) => p.id === packageId);
      if (!pkg) {
        return res.status(404).json({ message: "Package not found" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      const stripe = await getUncachableStripeClient();

      const paymentIntent = await stripe.paymentIntents.create({
        amount: pkg.priceCents,
        currency: 'usd',
        automatic_payment_methods: {
          enabled: true,
        },
        metadata: {
          playerId: player.id.toString(),
          packageId: pkg.id,
          tokensToAward: (pkg.tokenAmount + pkg.bonusAmount).toString(),
        },
        description: `${pkg.name} - ${new Intl.NumberFormat("en-US").format(pkg.tokenAmount + pkg.bonusAmount)} Tokens`,
      });

      res.json({
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
      });
    } catch (error) {
      console.error("Error creating payment intent:", error);
      res.status(500).json({ message: "Failed to create payment intent" });
    }
  });

  app.post("/api/confirm-payment", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { paymentIntentId } = req.body;

      if (!paymentIntentId) {
        return res.status(400).json({ message: "Missing paymentIntentId" });
      }

      const existingPurchase = await storage.getPurchaseBySessionId(paymentIntentId);
      if (existingPurchase) {
        if (existingPurchase.playerId !== playerId) {
          return res.status(403).json({ message: "Unauthorized" });
        }
        const player = await storage.getPlayerBySessionId(req.sessionID);
        return res.json({
          status: "already_fulfilled",
          tokensAwarded: existingPurchase.tokensAwarded,
          newBalance: player?.tokenBalance ?? 0,
        });
      }

      const stripe = await getUncachableStripeClient();
      const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

      if (paymentIntent.status !== 'succeeded') {
        return res.status(400).json({ message: "Payment not completed", status: paymentIntent.status });
      }

      const pkgId = paymentIntent.metadata?.packageId;
      const metaPlayerId = parseInt(paymentIntent.metadata?.playerId || "0", 10);
      const tokensToAward = parseInt(paymentIntent.metadata?.tokensToAward || "0", 10);

      if (!pkgId || !tokensToAward || metaPlayerId !== playerId) {
        return res.status(400).json({ message: "Invalid payment metadata" });
      }

      const updated = await storage.fulfillPurchase(
        playerId,
        paymentIntentId,
        pkgId,
        tokensToAward,
        paymentIntent.amount || 0,
        paymentIntent.currency || "usd"
      );

      if (!updated) {
        const player = await storage.getPlayerBySessionId(req.sessionID);
        return res.json({
          status: "already_fulfilled",
          tokensAwarded: tokensToAward,
          newBalance: player?.tokenBalance ?? 0,
        });
      }

      res.json({
        status: "success",
        tokensAwarded: tokensToAward,
        newBalance: updated.tokenBalance,
      });
    } catch (error) {
      console.error("Error confirming payment:", error);
      res.status(500).json({ message: "Failed to confirm payment" });
    }
  });

  app.post("/api/checkout", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { packageId } = req.body;

      const pkg = TOKEN_PACKAGES.find((p) => p.id === packageId);
      if (!pkg) {
        return res.status(404).json({ message: "Package not found" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      const stripe = await getUncachableStripeClient();
      const replitDomain = process.env.REPLIT_DOMAINS?.split(',')[0];
      const domain = replitDomain ? `https://${replitDomain}` : `${req.protocol}://${req.get('host')}`;

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `${pkg.name} - ${new Intl.NumberFormat("en-US").format(pkg.tokenAmount + pkg.bonusAmount)} Tokens`,
                description: pkg.bonusAmount > 0
                  ? `${new Intl.NumberFormat("en-US").format(pkg.tokenAmount)} tokens + ${new Intl.NumberFormat("en-US").format(pkg.bonusAmount)} bonus tokens`
                  : `${new Intl.NumberFormat("en-US").format(pkg.tokenAmount)} virtual tokens for Jackpots for Paws`,
              },
              unit_amount: pkg.priceCents,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${domain}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${domain}/shop`,
        metadata: {
          playerId: player.id.toString(),
          packageId: pkg.id,
          tokensToAward: (pkg.tokenAmount + pkg.bonusAmount).toString(),
        },
      });

      res.json({ url: session.url });
    } catch (error) {
      console.error("Error creating checkout:", error);
      res.status(500).json({ message: "Failed to create checkout session" });
    }
  });

  app.get("/api/checkout/verify", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const sessionId = req.query.session_id as string;

      if (!sessionId) {
        return res.status(400).json({ message: "Missing session_id" });
      }

      const existingPurchase = await storage.getPurchaseBySessionId(sessionId);
      if (existingPurchase) {
        if (existingPurchase.playerId !== playerId) {
          return res.status(403).json({ message: "Unauthorized" });
        }
        const player = await storage.getPlayerBySessionId(req.sessionID);
        return res.json({
          status: "already_fulfilled",
          tokensAwarded: existingPurchase.tokensAwarded,
          newBalance: player?.tokenBalance ?? 0,
        });
      }

      const stripe = await getUncachableStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status !== 'paid') {
        return res.status(400).json({ message: "Payment not completed", status: session.payment_status });
      }

      const pkgId = session.metadata?.packageId;
      const metaPlayerId = parseInt(session.metadata?.playerId || "0", 10);
      const tokensToAward = parseInt(session.metadata?.tokensToAward || "0", 10);

      if (!pkgId || !tokensToAward || metaPlayerId !== playerId) {
        return res.status(400).json({ message: "Invalid session metadata" });
      }

      const updated = await storage.fulfillPurchase(
        playerId,
        sessionId,
        pkgId,
        tokensToAward,
        session.amount_total || 0,
        session.currency || "usd"
      );

      if (!updated) {
        const player = await storage.getPlayerBySessionId(req.sessionID);
        return res.json({
          status: "already_fulfilled",
          tokensAwarded: tokensToAward,
          newBalance: player?.tokenBalance ?? 0,
        });
      }

      res.json({
        status: "success",
        tokensAwarded: tokensToAward,
        newBalance: updated.tokenBalance,
      });
    } catch (error) {
      console.error("Error verifying checkout:", error);
      res.status(500).json({ message: "Failed to verify purchase" });
    }
  });

  app.post("/api/purchase", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { packageId } = req.body;

      const pkg = TOKEN_PACKAGES.find((p) => p.id === packageId);
      if (!pkg) {
        return res.status(404).json({ message: "Package not found" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      const tokensToAdd = pkg.tokenAmount + pkg.bonusAmount;
      const newBalance = player.tokenBalance + tokensToAdd;
      await storage.updatePlayerBalance(player.id, newBalance);

      res.json({ newBalance, tokensAdded: tokensToAdd });
    } catch (error) {
      console.error("Error purchasing:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/daily-bonus", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      const bonusTokens = 1000;
      const updated = await storage.claimDailyBonus(player.id, bonusTokens);
      if (!updated) {
        return res.status(409).json({ message: "Daily bonus already claimed. Come back tomorrow!" });
      }

      res.json({ tokens: bonusTokens, newBalance: updated.tokenBalance });
    } catch (error) {
      console.error("Error claiming bonus:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/collection", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const animals = await storage.getPlayerAnimals(playerId);
      res.json(animals.map((a) => a.animalId));
    } catch (error) {
      console.error("Error getting collection:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/chests", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const chests = await storage.getUnopenedChests(playerId);
      res.json(chests);
    } catch (error) {
      console.error("Error getting chests:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/chests/:id/open", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const chestId = parseInt(req.params.id as string, 10);
      if (isNaN(chestId)) {
        return res.status(400).json({ message: "Invalid chest ID" });
      }

      const chest = await storage.openChest(chestId, playerId);
      if (!chest) {
        return res.status(404).json({ message: "Chest not found or already opened" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      res.json({ chest, newBalance: player?.tokenBalance ?? 0 });
    } catch (error) {
      console.error("Error opening chest:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/player/profile", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { displayName, avatarEmoji, bio } = req.body;

      if (!displayName || typeof displayName !== "string" || displayName.trim().length === 0 || displayName.trim().length > 30) {
        return res.status(400).json({ message: "displayName is required and must be 1-30 characters" });
      }

      const updated = await storage.updatePlayerProfile(
        playerId,
        displayName.trim(),
        (avatarEmoji || "🐾").slice(0, 20),
        (bio || "").slice(0, 200)
      );
      if (!updated) {
        return res.status(404).json({ message: "Player not found" });
      }
      res.json(updated);
    } catch (error) {
      console.error("Error updating profile:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/player/balance", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { balance } = req.body;
      if (typeof balance !== "number" || balance < 0 || !Number.isFinite(balance)) {
        return res.status(400).json({ message: "Invalid balance" });
      }
      const player = await storage.getPlayerById(playerId);
      if (!player) return res.status(404).json({ message: "Player not found" });
      if (Math.round(balance) <= player.tokenBalance) {
        return res.json({ tokenBalance: player.tokenBalance });
      }
      const updated = await storage.updatePlayerBalance(playerId, Math.round(balance));
      res.json({ tokenBalance: updated?.tokenBalance ?? player.tokenBalance });
    } catch (error) {
      console.error("Error updating balance:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/players/search", async (req: Request, res: Response) => {
    try {
      await ensurePlayer(req);
      const query = (req.query.q as string) || "";
      if (query.length < 1) {
        return res.json([]);
      }
      const results = await storage.searchPlayers(query);
      res.json(results.map((p) => ({ id: p.id, displayName: p.displayName, avatarEmoji: p.avatarEmoji, level: p.level })));
    } catch (error) {
      console.error("Error searching players:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/players/:id", async (req: Request, res: Response) => {
    try {
      await ensurePlayer(req);
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid player ID" });
      }
      const player = await storage.getPlayerById(id);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }
      res.json({
        id: player.id,
        displayName: player.displayName,
        avatarEmoji: player.avatarEmoji,
        bio: player.bio,
        level: player.level,
        totalSpins: player.totalSpins,
      });
    } catch (error) {
      console.error("Error getting player:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/stories", async (_req: Request, res: Response) => {
    try {
      const stories = await storage.getAllStories();
      res.json(stories);
    } catch (error) {
      console.error("Error getting stories:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/stories/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid story ID" });
      }
      const story = await storage.getStoryById(id);
      if (!story) {
        return res.status(404).json({ message: "Story not found" });
      }
      res.json(story);
    } catch (error) {
      console.error("Error getting story:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/donate", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { amount, storyId, recipientName, message } = req.body;

      if (!amount || typeof amount !== "number" || amount < 100) {
        return res.status(400).json({ message: "Minimum donation is $1.00" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      const stripe = await getUncachableStripeClient();
      const replitDomain = process.env.REPLIT_DOMAINS?.split(',')[0];
      const domain = replitDomain ? `https://${replitDomain}` : `${req.protocol}://${req.get('host')}`;

      const donationName = recipientName || "Animal Charities";
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `Donation to ${donationName}`,
                description: `Your generous donation helps save animal lives. 100% of your donation goes to animal charities.`,
              },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${domain}/donate/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${domain}/charity`,
        metadata: {
          type: "donation",
          playerId: player.id.toString(),
          storyId: storyId?.toString() || "",
          recipientName: donationName,
          message: message || "",
        },
      });

      res.json({ url: session.url });
    } catch (error) {
      console.error("Error creating donation:", error);
      res.status(500).json({ message: "Failed to create donation session" });
    }
  });

  app.get("/api/donate/verify", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const sessionId = req.query.session_id as string;

      if (!sessionId) {
        return res.status(400).json({ message: "Missing session_id" });
      }

      const existingDonation = await storage.getDonationBySessionId(sessionId);
      if (existingDonation) {
        if (existingDonation.playerId !== playerId) {
          return res.status(403).json({ message: "Unauthorized" });
        }
        return res.json({
          status: "already_fulfilled",
          amount: existingDonation.amount,
          recipientName: existingDonation.recipientName,
        });
      }

      const stripe = await getUncachableStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status !== 'paid') {
        return res.status(400).json({ message: "Payment not completed", status: session.payment_status });
      }

      const metaPlayerId = parseInt(session.metadata?.playerId || "0", 10);
      if (metaPlayerId !== playerId) {
        return res.status(403).json({ message: "Unauthorized" });
      }

      const donation = await storage.recordDonation(
        playerId,
        sessionId,
        session.amount_total || 0,
        session.metadata?.recipientName || "Animal Charities",
        session.metadata?.storyId ? parseInt(session.metadata.storyId, 10) : null,
        session.metadata?.message || null
      );

      res.json({
        status: "success",
        amount: donation.amount,
        recipientName: donation.recipientName,
      });
    } catch (error) {
      console.error("Error verifying donation:", error);
      res.status(500).json({ message: "Failed to verify donation" });
    }
  });

  app.get("/api/charity-stats", async (_req: Request, res: Response) => {
    try {
      const stats = await storage.getCharityStats();
      res.json(stats);
    } catch (error) {
      console.error("Error getting charity stats:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/messages", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { recipientId, content, storyId } = req.body;

      const parsedRecipientId = typeof recipientId === "number" ? recipientId : parseInt(recipientId, 10);
      if (!parsedRecipientId || isNaN(parsedRecipientId)) {
        return res.status(400).json({ message: "Valid recipientId is required" });
      }

      if (!content || typeof content !== "string" || content.trim().length === 0) {
        return res.status(400).json({ message: "content is required" });
      }

      if (content.length > 500) {
        return res.status(400).json({ message: "Message must be under 500 characters" });
      }

      if (parsedRecipientId === playerId) {
        return res.status(400).json({ message: "Cannot message yourself" });
      }

      const sender = await storage.getPlayerById(playerId);
      if (!sender) {
        return res.status(404).json({ message: "Sender not found" });
      }

      const recipient = await storage.getPlayerById(parsedRecipientId);
      if (!recipient) {
        return res.status(404).json({ message: "Recipient not found" });
      }

      const msg = await storage.sendMessage(
        playerId,
        parsedRecipientId,
        sender.displayName,
        content.trim(),
        storyId ? parseInt(storyId, 10) || null : null
      );
      res.json(msg);
    } catch (error) {
      console.error("Error sending message:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/messages", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const msgs = await storage.getMessagesForPlayer(playerId);
      res.json(msgs);
    } catch (error) {
      console.error("Error getting messages:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/messages/unread-count", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const count = await storage.getUnreadCount(playerId);
      res.json({ count });
    } catch (error) {
      console.error("Error getting unread count:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/messages/:playerId", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const otherPlayerId = parseInt(req.params.playerId, 10);
      if (isNaN(otherPlayerId)) {
        return res.status(400).json({ message: "Invalid player ID" });
      }
      const msgs = await storage.getConversation(playerId, otherPlayerId);
      res.json(msgs);
    } catch (error) {
      console.error("Error getting conversation:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/messages/:id/read", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const msgId = parseInt(req.params.id, 10);
      if (isNaN(msgId)) {
        return res.status(400).json({ message: "Invalid message ID" });
      }
      const msg = await storage.markMessageRead(msgId, playerId);
      if (!msg) {
        return res.status(404).json({ message: "Message not found" });
      }
      res.json(msg);
    } catch (error) {
      console.error("Error marking message read:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/jackpots", async (_req: Request, res: Response) => {
    try {
      const allJackpots = await storage.getJackpots();
      res.json(allJackpots);
    } catch (error) {
      console.error("Error fetching jackpots:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/jackpots/:gameSlug", async (req: Request, res: Response) => {
    try {
      const gameJackpots = await storage.getJackpotsByGame(req.params.gameSlug);
      res.json(gameJackpots);
    } catch (error) {
      console.error("Error fetching game jackpots:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/tournaments", async (_req: Request, res: Response) => {
    try {
      const activeTournaments = await storage.getActiveTournaments();
      res.json(activeTournaments);
    } catch (error) {
      console.error("Error fetching tournaments:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/tournaments/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid tournament ID" });

      const tournament = await storage.getTournament(id);
      if (!tournament) return res.status(404).json({ message: "Tournament not found" });

      const leaderboard = await storage.getTournamentLeaderboard(id);

      const leaderboardWithNames = await Promise.all(
        leaderboard.map(async (entry) => {
          const player = await storage.getPlayerById(entry.playerId);
          return {
            ...entry,
            playerName: player?.displayName || "Unknown",
            playerEmoji: player?.avatarEmoji || "🐾",
            playerLevel: player?.level || 1,
          };
        })
      );

      res.json({ tournament, leaderboard: leaderboardWithNames });
    } catch (error) {
      console.error("Error fetching tournament:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/tournaments/:id/join", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid tournament ID" });

      const entry = await storage.joinTournament(id, playerId);
      if (!entry) {
        return res.status(400).json({ message: "Cannot join tournament. You may already be entered, lack funds for entry fee, or the tournament is closed." });
      }
      res.json(entry);
    } catch (error) {
      console.error("Error joining tournament:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/player/tournaments", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const playerTournaments = await storage.getPlayerTournaments(playerId);
      res.json(playerTournaments);
    } catch (error) {
      console.error("Error fetching player tournaments:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/login-streak", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const result = await storage.updateLoginStreak(playerId);
      res.json(result);
    } catch (error) {
      console.error("Error updating login streak:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/tracking-optin", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const result = await storage.setTrackingOptIn(playerId);
      res.json(result);
    } catch (error) {
      console.error("Error opting in to tracking:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/comeback-bonus", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const result = await storage.checkComebackBonus(playerId);
      res.json(result);
    } catch (error) {
      console.error("Error checking comeback bonus:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/comeback-bonus", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const player = await storage.claimComebackBonus(playerId);
      if (!player) {
        return res.status(400).json({ message: "Comeback bonus not available" });
      }
      res.json({ bonusAwarded: 3000, newBalance: player.tokenBalance });
    } catch (error) {
      console.error("Error claiming comeback bonus:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get("/api/notifications", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      let settings = await storage.getNotificationSettings(playerId);
      if (!settings) {
        settings = await storage.updateNotificationSettings(playerId, {});
      }
      res.json(settings);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch("/api/notifications", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const allowedKeys = ["dailyBonus", "tournaments", "jackpots", "promotions", "messages", "trackingOptIn"];
      const updates: Record<string, boolean> = {};
      for (const key of allowedKeys) {
        if (typeof req.body[key] === "boolean") {
          updates[key] = req.body[key];
        }
      }
      const settings = await storage.updateNotificationSettings(playerId, updates);
      res.json(settings);
    } catch (error) {
      console.error("Error updating notifications:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post("/api/regions/unlock", async (req: Request, res: Response) => {
    try {
      const playerId = await ensurePlayer(req);
      const { regionSlug } = req.body;

      if (!regionSlug || typeof regionSlug !== "string") {
        return res.status(400).json({ message: "regionSlug is required" });
      }

      const region = REGIONS.find((r) => r.slug === regionSlug);
      if (!region) {
        return res.status(404).json({ message: "Region not found" });
      }

      const player = await storage.getPlayerBySessionId(req.sessionID);
      if (!player) {
        return res.status(404).json({ message: "Player not found" });
      }

      if (player.level < region.requiredLevel) {
        return res.status(403).json({ message: `Level ${region.requiredLevel} required to unlock ${region.name}` });
      }

      const updated = await storage.unlockRegion(player.id, regionSlug);
      if (!updated) {
        return res.status(500).json({ message: "Failed to unlock region" });
      }

      res.json(updated);
    } catch (error) {
      console.error("Error unlocking region:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // ── Monkey Jungle Game API (/api/mj/) ───────────────────────────
  const MJ_REELS = 6;
  const MJ_ROWS = 5;
  const MJ_BANANA_MAX = 12;
  const MJ_START_BALANCE = 1000;

  const mjSymbols = [
    { key: "banana",  icon: "🍌", weight: 20, payout3: 1.5, payout4: 2,  payout5: 3,  payout6: 4  },
    { key: "coconut", icon: "🥥", weight: 18, payout3: 1.2, payout4: 1.8,payout5: 2.5,payout6: 3.5},
    { key: "flower",  icon: "🌺", weight: 18, payout3: 1.2, payout4: 1.8,payout5: 2.5,payout6: 3.5},
    { key: "parrot",  icon: "🦜", weight: 12, payout3: 2.5, payout4: 5,  payout5: 8,  payout6: 10 },
    { key: "jaguar",  icon: "🐆", weight: 9,  payout3: 4,   payout4: 7,  payout5: 12, payout6: 16 },
    { key: "idol",    icon: "🗿", weight: 6,  payout3: 6,   payout4: 10, payout5: 18, payout6: 25 },
    { key: "wild",    icon: "🐒", weight: 3,  payout3: 0,   payout4: 0,  payout5: 0,  payout6: 0  },
    { key: "scatter", icon: "⭐", weight: 4,  payout3: 0,   payout4: 0,  payout5: 0,  payout6: 0  },
  ] as const;

  type MjSymbol = typeof mjSymbols[number];
  interface MjSession {
    id: string; balance: number; bet: number; minBet: number; maxBet: number;
    lastWin: number; freeSpins: number; bananaMeter: number; bananaMeterMax: number;
    habitatFundLabel: string; habitatFundMessage: string; habitatFundRaised: number;
    spinsPlayed: number;
  }

  const mjSessions = new Map<string, MjSession>();

  function mjCreateSession(): MjSession {
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    return { id, balance: MJ_START_BALANCE, bet: 10, minBet: 10, maxBet: 500,
      lastWin: 0, freeSpins: 0, bananaMeter: 0, bananaMeterMax: MJ_BANANA_MAX,
      habitatFundLabel: "Jungle Habitat Fund",
      habitatFundMessage: "Your play helps protect rainforest wildlife.",
      habitatFundRaised: 0, spinsPlayed: 0 };
  }

  function mjGetSession(id: string): MjSession {
    if (!id || !mjSessions.has(id)) {
      const s = mjCreateSession(); mjSessions.set(s.id, s); return s;
    }
    return mjSessions.get(id)!;
  }

  function mjBetMultiplier(bet: number) {
    return bet >= 500 ? 5.0 : bet >= 250 ? 4.0 : bet >= 100 ? 3.0 : bet >= 50 ? 2.0 : bet >= 25 ? 1.5 : 1.0;
  }

  function mjWeightedPick(bet: number = 10): MjSymbol {
    const wildBoost  = bet >= 500 ? 8 : bet >= 250 ? 6 : bet >= 100 ? 4 : bet >= 50 ? 2 : bet >= 25 ? 1 : 0;
    const weights    = mjSymbols.map(s => s.key === "wild" ? s.weight + wildBoost : s.weight);
    const total      = weights.reduce((a,b) => a+b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < mjSymbols.length; i++) { r -= weights[i]; if (r <= 0) return mjSymbols[i]; }
    return mjSymbols[0];
  }

  function mjGrid(bet: number = 10): MjSymbol[][] {
    return Array.from({ length: MJ_REELS }, () =>
      Array.from({ length: MJ_ROWS }, () => mjWeightedPick(bet)));
  }

  function mjCountSym(grid: MjSymbol[][], key: string) {
    return grid.flat().filter(s => s.key === key).length;
  }

  function mjSwingWild(grid: MjSymbol[][]) {
    if (Math.random() >= 0.28) return { triggered: false, positions: [] as {col:number;row:number}[] };
    const drops = 1 + Math.floor(Math.random() * 3);
    const positions: {col:number;row:number}[] = [];
    const wildSym = mjSymbols.find(s => s.key === "wild")!;
    for (let i = 0; i < drops; i++) {
      const col = Math.floor(Math.random() * MJ_REELS);
      const row = Math.floor(Math.random() * MJ_ROWS);
      if (grid[col][row].key !== "scatter") { grid[col][row] = wildSym; positions.push({ col, row }); }
    }
    return { triggered: true, positions };
  }

  function mjEvalWays(grid: MjSymbol[][], bet: number) {
    const pays = mjSymbols.filter(s => !["wild","scatter"].includes(s.key));
    let totalWin = 0; const winPos: {col:number;row:number}[] = [];
    for (const ps of pays) {
      let ways = 1, reels = 0;
      const cur: {col:number;row:number}[] = [];
      for (let col = 0; col < MJ_REELS; col++) {
        let hits = 0;
        for (let row = 0; row < MJ_ROWS; row++) {
          if (grid[col][row].key === ps.key || grid[col][row].key === "wild") { hits++; cur.push({col,row}); }
        }
        if (hits > 0) { reels++; ways *= hits; } else break;
      }
      if (reels >= 3) {
        const mult = (ps as any)[`payout${reels}`] || 0;
        totalWin += Math.round((mult * bet * ways * mjBetMultiplier(bet)) / 5);
        winPos.push(...cur);
      }
    }
    return { totalWin, winningPositions: winPos };
  }

  function mjEvalScatters(grid: MjSymbol[][]) {
    const count = mjCountSym(grid, "scatter");
    let fs = 0;
    if (count >= 3) fs = 10; if (count >= 4) fs = 12;
    if (count >= 5) fs = 15; if (count >= 6) fs = 20;
    return { count, freeSpinsAwarded: fs };
  }

  function mjEvalBananas(grid: MjSymbol[][], cur: number) {
    const bananas = mjCountSym(grid, "banana");
    let meter = cur + bananas;
    const jackpot = meter >= MJ_BANANA_MAX;
    if (jackpot) meter -= MJ_BANANA_MAX;
    return { bananas, newMeter: meter, jackpotTriggered: jackpot };
  }

  app.get("/api/mj/config", (_req, res) => res.json({
    title: "Monkey Jungle", subtitle: "108 Jungle Ways to Win",
    reels: MJ_REELS, rows: MJ_ROWS, bananaMeterMax: MJ_BANANA_MAX,
    habitatFundLabel: "Jungle Habitat Fund",
    habitatFundMessage: "Your play helps protect rainforest wildlife.",
  }));

  app.post("/api/mj/session", (_req, res) => {
    const s = mjCreateSession(); mjSessions.set(s.id, s); res.json(s);
  });

  app.get("/api/mj/state/:id", (req, res) => res.json(mjGetSession(req.params.id)));

  app.post("/api/mj/reset/:id", (req, res) => {
    const old = mjGetSession(req.params.id);
    const fresh = mjCreateSession(); fresh.id = old.id;
    mjSessions.set(old.id, fresh); res.json(fresh);
  });

  const MJ_BET_LEVELS = [10, 25, 50, 100, 250, 500];
  app.post("/api/mj/bet/:id", (req, res) => {
    const s = mjGetSession(req.params.id);
    const idx = MJ_BET_LEVELS.indexOf(s.bet);
    const cur = idx === -1 ? 0 : idx;
    if (req.body.direction === "up") s.bet = MJ_BET_LEVELS[Math.min(MJ_BET_LEVELS.length - 1, cur + 1)];
    else if (req.body.direction === "down") s.bet = MJ_BET_LEVELS[Math.max(0, cur - 1)];
    res.json(s);
  });

  app.post("/api/mj/spin/:id", (req, res) => {
    const s = mjGetSession(req.params.id);
    if (s.balance < s.bet && s.freeSpins <= 0)
      return res.status(400).json({ error: "Not enough balance to spin." });

    const isFS = s.freeSpins > 0;
    if (isFS) s.freeSpins -= 1; else s.balance -= s.bet;
    s.spinsPlayed += 1; s.lastWin = 0;

    const grid = mjGrid(s.bet);
    const swing = mjSwingWild(grid);
    const ways  = mjEvalWays(grid, s.bet);
    const scats = mjEvalScatters(grid);
    const banas = mjEvalBananas(grid, s.bananaMeter);

    let win = isFS ? Math.round(ways.totalWin * 1.25) : ways.totalWin;
    let jackpot: { multiplier: number; amount: number } | null = null;
    if (banas.jackpotTriggered) {
      const mults = [8,10,12,15,20];
      const mult = mults[Math.floor(Math.random() * mults.length)];
      jackpot = { multiplier: mult, amount: s.bet * mult };
      win += jackpot.amount;
    }

    s.bananaMeter = banas.newMeter;
    s.freeSpins += scats.freeSpinsAwarded;
    s.lastWin = win; s.balance += win;
    s.habitatFundRaised += 1 + Math.floor(Math.random() * 4);

    const msgs: string[] = [];
    if (isFS) msgs.push("Free spin played.");
    if (swing.triggered) msgs.push(`Monkey swing dropped ${swing.positions.length} wild(s).`);
    if (scats.freeSpinsAwarded > 0) msgs.push(`${scats.freeSpinsAwarded} free spins awarded!`);
    if (banas.bananas > 0) msgs.push(`${banas.bananas} bananas collected.`);
    if (jackpot) msgs.push(`🎰 Jungle Jackpot! +${jackpot.amount} coins!`);
    if (win > 0) msgs.push(`You won ${win} coins.`);
    if (msgs.length === 0) msgs.push("No win this spin.");

    res.json({
      state: s,
      result: {
        grid, isFreeSpin: isFS, swingWild: swing,
        waysWin: ways.totalWin, scatterCount: scats.count,
        freeSpinsAwarded: scats.freeSpinsAwarded,
        bananasCollected: banas.bananas, jackpot, totalWin: win,
        winningPositions: ways.winningPositions,
        message: msgs.join(" "),
      },
    });
  });
  // ── End Monkey Jungle ────────────────────────────────────────

  return httpServer;
}
