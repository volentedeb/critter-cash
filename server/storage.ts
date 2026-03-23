import {
  players, spinHistory, animalCollection, treasureChests, purchaseHistory,
  animalStories, donations, messages, jackpots, jackpotWins, tournaments,
  tournamentEntries, notificationSettings,
  type Player, type InsertPlayer, type InsertSpin, type SpinHistoryRecord,
  type AnimalCollection, type TreasureChest, type PurchaseRecord,
  type AnimalStory, type InsertStory, type Donation, type Message,
  type Jackpot, type JackpotWin, type Tournament, type TournamentEntry,
  type NotificationSettings,
} from "@shared/schema";
import { eq, and, or, desc, sql, ilike, gte, lte, asc } from "drizzle-orm";
import { db } from "./db";

export interface IStorage {
  getPlayerBySessionId(sessionId: string): Promise<Player | undefined>;
  getPlayerById(id: number): Promise<Player | undefined>;
  getPlayerByEmail(email: string): Promise<Player | undefined>;
  getPlayerByGoogleId(googleId: string): Promise<Player | undefined>;
  getPlayerByDisplayName(displayName: string): Promise<Player | undefined>;
  setPlayerAuth(id: number, opts: { email?: string; passwordHash?: string; provider?: string; googleId?: string; displayName?: string; avatarEmoji?: string }): Promise<Player | undefined>;
  createPlayer(player: InsertPlayer): Promise<Player>;
  updatePlayerBalance(id: number, newBalance: number): Promise<Player | undefined>;
  updatePlayerStats(id: number, winAmount: number): Promise<Player | undefined>;
  updatePlayerProfile(id: number, displayName: string, avatarEmoji: string, bio: string): Promise<Player | undefined>;
  searchPlayers(query: string): Promise<Player[]>;
  recordSpin(spin: InsertSpin): Promise<SpinHistoryRecord>;
  getRecentSpins(playerId: number, limit: number): Promise<SpinHistoryRecord[]>;
  processSpinTransaction(playerId: number, betAmount: number, winAmount: number, spin: InsertSpin): Promise<{ player: Player; spinRecord: SpinHistoryRecord } | null>;
  claimDailyBonus(playerId: number, bonusAmount: number): Promise<Player | null>;
  getPlayerAnimals(playerId: number): Promise<AnimalCollection[]>;
  unlockAnimal(playerId: number, animalId: string): Promise<AnimalCollection>;
  hasAnimal(playerId: number, animalId: string): Promise<boolean>;
  createChest(playerId: number, chestType: string, tokenReward: number): Promise<TreasureChest>;
  getUnopenedChests(playerId: number): Promise<TreasureChest[]>;
  openChest(chestId: number, playerId: number): Promise<TreasureChest | null>;
  unlockRegion(playerId: number, regionSlug: string): Promise<Player | undefined>;
  recordPurchase(playerId: number, stripeSessionId: string, packageId: string, tokensAwarded: number, amountPaid: number, currency: string): Promise<PurchaseRecord>;
  getPurchaseBySessionId(stripeSessionId: string): Promise<PurchaseRecord | undefined>;
  fulfillPurchase(playerId: number, stripeSessionId: string, packageId: string, tokensAwarded: number, amountPaid: number, currency: string): Promise<Player | null>;

  getAllStories(): Promise<AnimalStory[]>;
  getFeaturedStories(): Promise<AnimalStory[]>;
  getStoryById(id: number): Promise<AnimalStory | undefined>;
  createStory(story: InsertStory): Promise<AnimalStory>;
  getStoryCount(): Promise<number>;

  recordDonation(playerId: number, stripeSessionId: string, amount: number, recipientName: string, storyId: number | null, message: string | null): Promise<Donation>;
  getDonationBySessionId(stripeSessionId: string): Promise<Donation | undefined>;
  getDonationsByPlayer(playerId: number): Promise<Donation[]>;
  getTotalDonations(): Promise<number>;
  getCharityStats(): Promise<{ totalDonations: number; totalPurchases: number; charityAllocation: number }>;

  sendMessage(senderId: number, recipientId: number, senderName: string, content: string, storyId: number | null): Promise<Message>;
  getMessagesForPlayer(playerId: number): Promise<Message[]>;
  getConversation(player1: number, player2: number): Promise<Message[]>;
  markMessageRead(id: number, playerId: number): Promise<Message | null>;
  getUnreadCount(playerId: number): Promise<number>;

  getJackpots(): Promise<Jackpot[]>;
  getJackpotsByGame(gameSlug: string): Promise<Jackpot[]>;
  getJackpotCount(): Promise<number>;
  createJackpot(gameSlug: string, type: string, seedAmount: number, contributionRate: number): Promise<Jackpot>;
  contributeToJackpot(gameSlug: string, betAmount: number): Promise<void>;
  triggerJackpotWin(playerId: number, jackpotId: number): Promise<{ jackpotWin: JackpotWin; amount: number } | null>;
  getJackpotWins(playerId: number): Promise<JackpotWin[]>;

  getActiveTournaments(): Promise<Tournament[]>;
  getTournament(id: number): Promise<Tournament | undefined>;
  getTournamentCount(): Promise<number>;
  createTournament(data: { name: string; description: string; gameSlug: string | null; startTime: Date; endTime: Date; entryFee: number; prizePool: number; status: string; maxPlayers: number }): Promise<Tournament>;
  joinTournament(tournamentId: number, playerId: number): Promise<TournamentEntry | null>;
  updateTournamentScore(tournamentId: number, playerId: number, winAmount: number): Promise<void>;
  getTournamentLeaderboard(tournamentId: number): Promise<TournamentEntry[]>;
  getPlayerTournaments(playerId: number): Promise<{ entry: TournamentEntry; tournament: Tournament }[]>;
  getPlayerTournamentEntry(tournamentId: number, playerId: number): Promise<TournamentEntry | undefined>;

  getNotificationSettings(playerId: number): Promise<NotificationSettings | null>;
  updateNotificationSettings(playerId: number, settings: Partial<{ dailyBonus: boolean; tournaments: boolean; jackpots: boolean; promotions: boolean; messages: boolean; trackingOptIn: boolean }>): Promise<NotificationSettings>;

  updateLoginStreak(playerId: number): Promise<{ streak: number; bonusAmount: number; alreadyClaimed: boolean }>;
  setTrackingOptIn(playerId: number): Promise<{ alreadyOptedIn: boolean; bonusAwarded: number }>;
  checkComebackBonus(playerId: number): Promise<{ eligible: boolean; daysAway: number }>;
  claimComebackBonus(playerId: number): Promise<Player | null>;
}

export class DatabaseStorage implements IStorage {
  async getPlayerBySessionId(sessionId: string): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.sessionId, sessionId)).limit(1);
    return player;
  }

  async getPlayerById(id: number): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.id, id)).limit(1);
    return player;
  }

  async getPlayerByEmail(email: string): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.email, email)).limit(1);
    return player;
  }

  async getPlayerByGoogleId(googleId: string): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.googleId, googleId)).limit(1);
    return player;
  }

  async getPlayerByDisplayName(displayName: string): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.displayName, displayName)).limit(1);
    return player;
  }

  async setPlayerAuth(id: number, opts: { email?: string; passwordHash?: string; provider?: string; googleId?: string; displayName?: string; avatarEmoji?: string }): Promise<Player | undefined> {
    const [updated] = await db.update(players).set(opts).where(eq(players.id, id)).returning();
    return updated;
  }

  async createPlayer(player: InsertPlayer): Promise<Player> {
    const [created] = await db.insert(players).values(player).returning();
    return created;
  }

  async updatePlayerBalance(id: number, newBalance: number): Promise<Player | undefined> {
    const [updated] = await db
      .update(players)
      .set({ tokenBalance: newBalance })
      .where(eq(players.id, id))
      .returning();
    return updated;
  }

  async updatePlayerStats(id: number, winAmount: number): Promise<Player | undefined> {
    const player = await db.select().from(players).where(eq(players.id, id)).limit(1);
    if (!player[0]) return undefined;

    const [updated] = await db
      .update(players)
      .set({
        totalSpins: player[0].totalSpins + 1,
        totalWinnings: player[0].totalWinnings + winAmount,
        level: Math.floor((player[0].totalSpins + 1) / 50) + 1,
      })
      .where(eq(players.id, id))
      .returning();
    return updated;
  }

  async updatePlayerProfile(id: number, displayName: string, avatarEmoji: string, bio: string): Promise<Player | undefined> {
    const [updated] = await db
      .update(players)
      .set({ displayName, avatarEmoji, bio })
      .where(eq(players.id, id))
      .returning();
    return updated;
  }

  async searchPlayers(query: string): Promise<Player[]> {
    return db
      .select()
      .from(players)
      .where(ilike(players.displayName, `%${query}%`))
      .limit(20);
  }

  async recordSpin(spin: InsertSpin): Promise<SpinHistoryRecord> {
    const [record] = await db.insert(spinHistory).values(spin).returning();
    return record;
  }

  async getRecentSpins(playerId: number, limit: number): Promise<SpinHistoryRecord[]> {
    return db
      .select()
      .from(spinHistory)
      .where(eq(spinHistory.playerId, playerId))
      .orderBy(spinHistory.id)
      .limit(limit);
  }

  async processSpinTransaction(
    playerId: number,
    betAmount: number,
    winAmount: number,
    spin: InsertSpin
  ): Promise<{ player: Player; spinRecord: SpinHistoryRecord } | null> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player || player.tokenBalance < betAmount) return null;

    const newBalance = player.tokenBalance - betAmount + winAmount;
    const [updated] = await db
      .update(players)
      .set({
        tokenBalance: newBalance,
        totalSpins: player.totalSpins + 1,
        totalWinnings: player.totalWinnings + winAmount,
        level: Math.floor((player.totalSpins + 1) / 50) + 1,
      })
      .where(eq(players.id, playerId))
      .returning();

    const [spinRecord] = await db.insert(spinHistory).values(spin).returning();
    return { player: updated, spinRecord };
  }

  async claimDailyBonus(playerId: number, bonusAmount: number): Promise<Player | null> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return null;

    if (player.lastBonusClaim) {
      const now = new Date();
      const lastClaim = new Date(player.lastBonusClaim);
      const hoursSince = (now.getTime() - lastClaim.getTime()) / (1000 * 60 * 60);
      if (hoursSince < 4) return null;
    }

    const [updated] = await db
      .update(players)
      .set({
        tokenBalance: player.tokenBalance + bonusAmount,
        lastBonusClaim: new Date(),
      })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async getPlayerAnimals(playerId: number): Promise<AnimalCollection[]> {
    return db.select().from(animalCollection).where(eq(animalCollection.playerId, playerId));
  }

  async unlockAnimal(playerId: number, animalId: string): Promise<AnimalCollection> {
    const [record] = await db.insert(animalCollection).values({ playerId, animalId }).returning();
    return record;
  }

  async hasAnimal(playerId: number, animalId: string): Promise<boolean> {
    const [record] = await db
      .select()
      .from(animalCollection)
      .where(and(eq(animalCollection.playerId, playerId), eq(animalCollection.animalId, animalId)))
      .limit(1);
    return !!record;
  }

  async createChest(playerId: number, chestType: string, tokenReward: number): Promise<TreasureChest> {
    const [chest] = await db.insert(treasureChests).values({ playerId, chestType, tokenReward }).returning();
    return chest;
  }

  async getUnopenedChests(playerId: number): Promise<TreasureChest[]> {
    return db
      .select()
      .from(treasureChests)
      .where(and(eq(treasureChests.playerId, playerId), eq(treasureChests.opened, false)));
  }

  async openChest(chestId: number, playerId: number): Promise<TreasureChest | null> {
    const [updated] = await db
      .update(treasureChests)
      .set({ opened: true })
      .where(and(eq(treasureChests.id, chestId), eq(treasureChests.playerId, playerId), eq(treasureChests.opened, false)))
      .returning();
    if (!updated) return null;

    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return updated;

    await db
      .update(players)
      .set({ tokenBalance: player.tokenBalance + updated.tokenReward })
      .where(eq(players.id, playerId));

    return updated;
  }

  async unlockRegion(playerId: number, regionSlug: string): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return undefined;

    const currentRegions = player.unlockedRegions || ["farm"];
    if (currentRegions.includes(regionSlug)) return player;

    const [updated] = await db
      .update(players)
      .set({ unlockedRegions: [...currentRegions, regionSlug] })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async recordPurchase(playerId: number, stripeSessionId: string, packageId: string, tokensAwarded: number, amountPaid: number, currency: string): Promise<PurchaseRecord> {
    const [record] = await db.insert(purchaseHistory).values({
      playerId,
      stripeSessionId,
      packageId,
      tokensAwarded,
      amountPaid,
      currency,
      status: "completed",
    }).returning();
    return record;
  }

  async getPurchaseBySessionId(stripeSessionId: string): Promise<PurchaseRecord | undefined> {
    const [record] = await db.select().from(purchaseHistory).where(eq(purchaseHistory.stripeSessionId, stripeSessionId)).limit(1);
    return record;
  }

  async fulfillPurchase(playerId: number, stripeSessionId: string, packageId: string, tokensAwarded: number, amountPaid: number, currency: string): Promise<Player | null> {
    const existing = await this.getPurchaseBySessionId(stripeSessionId);
    if (existing) return null;

    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return null;

    await this.recordPurchase(playerId, stripeSessionId, packageId, tokensAwarded, amountPaid, currency);

    const [updated] = await db
      .update(players)
      .set({ tokenBalance: player.tokenBalance + tokensAwarded })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async getAllStories(): Promise<AnimalStory[]> {
    return db.select().from(animalStories).orderBy(desc(animalStories.featured), desc(animalStories.createdAt));
  }

  async getFeaturedStories(): Promise<AnimalStory[]> {
    return db.select().from(animalStories).where(eq(animalStories.featured, true));
  }

  async getStoryById(id: number): Promise<AnimalStory | undefined> {
    const [story] = await db.select().from(animalStories).where(eq(animalStories.id, id)).limit(1);
    return story;
  }

  async createStory(story: InsertStory): Promise<AnimalStory> {
    const [created] = await db.insert(animalStories).values(story).returning();
    return created;
  }

  async getStoryCount(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(animalStories);
    return Number(result[0]?.count || 0);
  }

  async recordDonation(playerId: number, stripeSessionId: string, amount: number, recipientName: string, storyId: number | null, message: string | null): Promise<Donation> {
    const [record] = await db.insert(donations).values({
      playerId,
      stripeSessionId,
      amount,
      recipientName,
      storyId,
      message,
      status: "completed",
    }).returning();
    return record;
  }

  async getDonationBySessionId(stripeSessionId: string): Promise<Donation | undefined> {
    const [record] = await db.select().from(donations).where(eq(donations.stripeSessionId, stripeSessionId)).limit(1);
    return record;
  }

  async getDonationsByPlayer(playerId: number): Promise<Donation[]> {
    return db.select().from(donations).where(eq(donations.playerId, playerId)).orderBy(desc(donations.createdAt));
  }

  async getTotalDonations(): Promise<number> {
    const result = await db.select({ total: sql<number>`COALESCE(sum(${donations.amount}), 0)` }).from(donations);
    return Number(result[0]?.total || 0);
  }

  async getCharityStats(): Promise<{ totalDonations: number; totalPurchases: number; charityAllocation: number }> {
    const donationResult = await db.select({ total: sql<number>`COALESCE(sum(${donations.amount}), 0)` }).from(donations);
    const purchaseResult = await db.select({ total: sql<number>`COALESCE(sum(${purchaseHistory.amountPaid}), 0)` }).from(purchaseHistory);

    const totalDonations = Number(donationResult[0]?.total || 0);
    const totalPurchases = Number(purchaseResult[0]?.total || 0);
    const charityAllocation = Math.floor(totalPurchases * 0.10);

    return { totalDonations, totalPurchases, charityAllocation };
  }

  async sendMessage(senderId: number, recipientId: number, senderName: string, content: string, storyId: number | null): Promise<Message> {
    const [msg] = await db.insert(messages).values({
      senderId,
      recipientId,
      senderName,
      content,
      storyId,
    }).returning();
    return msg;
  }

  async getMessagesForPlayer(playerId: number): Promise<Message[]> {
    return db
      .select()
      .from(messages)
      .where(or(eq(messages.senderId, playerId), eq(messages.recipientId, playerId)))
      .orderBy(desc(messages.createdAt))
      .limit(100);
  }

  async getConversation(player1: number, player2: number): Promise<Message[]> {
    return db
      .select()
      .from(messages)
      .where(
        or(
          and(eq(messages.senderId, player1), eq(messages.recipientId, player2)),
          and(eq(messages.senderId, player2), eq(messages.recipientId, player1))
        )
      )
      .orderBy(messages.createdAt)
      .limit(50);
  }

  async markMessageRead(id: number, playerId: number): Promise<Message | null> {
    const [updated] = await db
      .update(messages)
      .set({ read: true })
      .where(and(eq(messages.id, id), eq(messages.recipientId, playerId)))
      .returning();
    return updated || null;
  }

  async getUnreadCount(playerId: number): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)` })
      .from(messages)
      .where(and(eq(messages.recipientId, playerId), eq(messages.read, false)));
    return Number(result[0]?.count || 0);
  }

  async getJackpots(): Promise<Jackpot[]> {
    return db.select().from(jackpots).orderBy(jackpots.gameSlug, jackpots.type);
  }

  async getJackpotsByGame(gameSlug: string): Promise<Jackpot[]> {
    return db.select().from(jackpots).where(eq(jackpots.gameSlug, gameSlug)).orderBy(jackpots.type);
  }

  async getJackpotCount(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(jackpots);
    return Number(result[0]?.count || 0);
  }

  async createJackpot(gameSlug: string, type: string, seedAmount: number, contributionRate: number): Promise<Jackpot> {
    const [created] = await db.insert(jackpots).values({
      gameSlug, type, currentAmount: seedAmount, seedAmount, contributionRate,
    }).returning();
    return created;
  }

  async contributeToJackpot(gameSlug: string, betAmount: number): Promise<void> {
    const gameJackpots = await this.getJackpotsByGame(gameSlug);
    for (const jp of gameJackpots) {
      const contribution = Math.max(1, Math.floor(betAmount * jp.contributionRate / 10000));
      await db.update(jackpots)
        .set({ currentAmount: sql`${jackpots.currentAmount} + ${contribution}` })
        .where(eq(jackpots.id, jp.id));
    }
  }

  async triggerJackpotWin(playerId: number, jackpotId: number): Promise<{ jackpotWin: JackpotWin; amount: number } | null> {
    const [jp] = await db.select().from(jackpots).where(eq(jackpots.id, jackpotId)).limit(1);
    if (!jp) return null;

    const amount = jp.currentAmount;
    const [win] = await db.insert(jackpotWins).values({
      playerId, jackpotId, gameSlug: jp.gameSlug, type: jp.type, amount,
    }).returning();

    await db.update(jackpots).set({
      currentAmount: jp.seedAmount,
      lastWonBy: playerId,
      lastWonAt: new Date(),
    }).where(eq(jackpots.id, jackpotId));

    await db.update(players).set({
      tokenBalance: sql`${players.tokenBalance} + ${amount}`,
    }).where(eq(players.id, playerId));

    return { jackpotWin: win, amount };
  }

  async getJackpotWins(playerId: number): Promise<JackpotWin[]> {
    return db.select().from(jackpotWins).where(eq(jackpotWins.playerId, playerId)).orderBy(desc(jackpotWins.createdAt));
  }

  async getActiveTournaments(): Promise<Tournament[]> {
    const now = new Date();
    return db.select().from(tournaments)
      .where(or(eq(tournaments.status, "active"), eq(tournaments.status, "upcoming")))
      .orderBy(asc(tournaments.startTime));
  }

  async getTournament(id: number): Promise<Tournament | undefined> {
    const [t] = await db.select().from(tournaments).where(eq(tournaments.id, id)).limit(1);
    return t;
  }

  async getTournamentCount(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(tournaments);
    return Number(result[0]?.count || 0);
  }

  async createTournament(data: { name: string; description: string; gameSlug: string | null; startTime: Date; endTime: Date; entryFee: number; prizePool: number; status: string; maxPlayers: number }): Promise<Tournament> {
    const [created] = await db.insert(tournaments).values(data).returning();
    return created;
  }

  async joinTournament(tournamentId: number, playerId: number): Promise<TournamentEntry | null> {
    const existing = await this.getPlayerTournamentEntry(tournamentId, playerId);
    if (existing) return null;

    const tournament = await this.getTournament(tournamentId);
    if (!tournament || tournament.status === "completed") return null;

    if (tournament.entryFee > 0) {
      const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
      if (!player || player.tokenBalance < tournament.entryFee) return null;
      await db.update(players).set({ tokenBalance: player.tokenBalance - tournament.entryFee }).where(eq(players.id, playerId));
    }

    const [entry] = await db.insert(tournamentEntries).values({ tournamentId, playerId }).returning();
    return entry;
  }

  async updateTournamentScore(tournamentId: number, playerId: number, winAmount: number): Promise<void> {
    const entry = await this.getPlayerTournamentEntry(tournamentId, playerId);
    if (!entry) return;

    await db.update(tournamentEntries).set({
      score: entry.score + winAmount,
      totalSpins: entry.totalSpins + 1,
      biggestWin: winAmount > entry.biggestWin ? winAmount : entry.biggestWin,
    }).where(eq(tournamentEntries.id, entry.id));
  }

  async getTournamentLeaderboard(tournamentId: number): Promise<TournamentEntry[]> {
    return db.select().from(tournamentEntries)
      .where(eq(tournamentEntries.tournamentId, tournamentId))
      .orderBy(desc(tournamentEntries.score))
      .limit(50);
  }

  async getPlayerTournaments(playerId: number): Promise<{ entry: TournamentEntry; tournament: Tournament }[]> {
    const entries = await db.select().from(tournamentEntries).where(eq(tournamentEntries.playerId, playerId));
    const results: { entry: TournamentEntry; tournament: Tournament }[] = [];
    for (const entry of entries) {
      const tournament = await this.getTournament(entry.tournamentId);
      if (tournament) results.push({ entry, tournament });
    }
    return results;
  }

  async getPlayerTournamentEntry(tournamentId: number, playerId: number): Promise<TournamentEntry | undefined> {
    const [entry] = await db.select().from(tournamentEntries)
      .where(and(eq(tournamentEntries.tournamentId, tournamentId), eq(tournamentEntries.playerId, playerId)))
      .limit(1);
    return entry;
  }

  async getNotificationSettings(playerId: number): Promise<NotificationSettings | null> {
    const [settings] = await db.select().from(notificationSettings).where(eq(notificationSettings.playerId, playerId)).limit(1);
    return settings || null;
  }

  async updateNotificationSettings(playerId: number, settings: Partial<{ dailyBonus: boolean; tournaments: boolean; jackpots: boolean; promotions: boolean; messages: boolean; trackingOptIn: boolean }>): Promise<NotificationSettings> {
    const existing = await this.getNotificationSettings(playerId);
    if (existing) {
      const [updated] = await db.update(notificationSettings).set(settings).where(eq(notificationSettings.playerId, playerId)).returning();
      return updated;
    }
    const [created] = await db.insert(notificationSettings).values({ playerId, ...settings }).returning();
    return created;
  }

  async updateLoginStreak(playerId: number): Promise<{ streak: number; bonusAmount: number; alreadyClaimed: boolean }> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return { streak: 0, bonusAmount: 0, alreadyClaimed: false };

    const today = new Date().toISOString().split("T")[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

    if (player.lastLoginDate === today) {
      const streakBonuses = [0, 200, 400, 600, 800, 1000, 1500, 2000];
      const bonus = streakBonuses[Math.min(player.loginStreak, 7)] || 2000;
      return { streak: player.loginStreak, bonusAmount: bonus, alreadyClaimed: true };
    }

    let newStreak = 1;
    if (player.lastLoginDate === yesterday) {
      newStreak = player.loginStreak + 1;
    }

    const streakBonuses = [0, 200, 400, 600, 800, 1000, 1500, 2000];
    const bonus = streakBonuses[Math.min(newStreak, 7)] || 2000;

    await db.update(players).set({
      loginStreak: newStreak,
      lastLoginDate: today,
      tokenBalance: player.tokenBalance + bonus,
      comebackBonus: false,
    }).where(eq(players.id, playerId));

    return { streak: newStreak, bonusAmount: bonus, alreadyClaimed: false };
  }

  async setTrackingOptIn(playerId: number): Promise<{ alreadyOptedIn: boolean; bonusAwarded: number }> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return { alreadyOptedIn: false, bonusAwarded: 0 };

    if (player.trackingOptIn) {
      return { alreadyOptedIn: true, bonusAwarded: 0 };
    }

    const bonus = 5000;
    await db.update(players).set({
      trackingOptIn: true,
      tokenBalance: player.tokenBalance + bonus,
    }).where(eq(players.id, playerId));

    return { alreadyOptedIn: false, bonusAwarded: bonus };
  }

  async checkComebackBonus(playerId: number): Promise<{ eligible: boolean; daysAway: number }> {
    const [player] = await db.select().from(players).where(eq(players.id, playerId)).limit(1);
    if (!player) return { eligible: false, daysAway: 0 };

    if (!player.lastLoginDate) return { eligible: false, daysAway: 0 };

    const lastLogin = new Date(player.lastLoginDate);
    const now = new Date();
    const daysAway = Math.floor((now.getTime() - lastLogin.getTime()) / 86400000);

    if (daysAway >= 3 && !player.comebackBonus) {
      return { eligible: true, daysAway };
    }
    return { eligible: false, daysAway };
  }

  async claimComebackBonus(playerId: number): Promise<Player | null> {
    const { eligible } = await this.checkComebackBonus(playerId);
    if (!eligible) return null;

    const bonus = 3000;
    const [updated] = await db.update(players).set({
      tokenBalance: sql`${players.tokenBalance} + ${bonus}`,
      comebackBonus: true,
    }).where(eq(players.id, playerId)).returning();
    return updated || null;
  }
}

export const storage = new DatabaseStorage();
