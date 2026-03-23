import {
  pgTable,
  text,
  integer,
  serial,
  timestamp,
  jsonb,
  boolean,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  sessionId: text("session_id").notNull().unique(),
  displayName: text("display_name").notNull().default("Guest"),
  avatarEmoji: text("avatar_emoji").notNull().default("🐾"),
  bio: text("bio").notNull().default(""),
  tokenBalance: integer("token_balance").notNull().default(10000),
  level: integer("level").notNull().default(1),
  totalWinnings: integer("total_winnings").notNull().default(0),
  totalSpins: integer("total_spins").notNull().default(0),
  unlockedRegions: text("unlocked_regions").array().notNull().default(["farm"]),
  lastBonusClaim: timestamp("last_bonus_claim"),
  loginStreak: integer("login_streak").notNull().default(0),
  lastLoginDate: text("last_login_date"),
  comebackBonus: boolean("comeback_bonus").notNull().default(false),
  trackingOptIn: boolean("tracking_opt_in").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
  // Auth fields
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  provider: text("provider").notNull().default("guest"),
  googleId: text("google_id").unique(),
});

export const spinHistory = pgTable("spin_history", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  gameSlug: text("game_slug").notNull(),
  betAmount: integer("bet_amount").notNull(),
  winAmount: integer("win_amount").notNull(),
  result: jsonb("result").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const animalCollection = pgTable(
  "animal_collection",
  {
    id: serial("id").primaryKey(),
    playerId: integer("player_id").notNull(),
    animalId: text("animal_id").notNull(),
    unlockedAt: timestamp("unlocked_at").defaultNow(),
  },
  (table) => ({
    uniquePlayerAnimal: uniqueIndex("unique_player_animal").on(
      table.playerId,
      table.animalId,
    ),
  }),
);

export const treasureChests = pgTable("treasure_chests", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  chestType: text("chest_type").notNull(),
  tokenReward: integer("token_reward").notNull(),
  opened: boolean("opened").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const purchaseHistory = pgTable("purchase_history", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  packageId: text("package_id").notNull(),
  tokensAwarded: integer("tokens_awarded").notNull(),
  amountPaid: integer("amount_paid").notNull(),
  currency: text("currency").notNull().default("usd"),
  status: text("status").notNull().default("completed"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const animalStories = pgTable("animal_stories", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  animalName: text("animal_name").notNull(),
  animalEmoji: text("animal_emoji").notNull(),
  imageUrl: text("image_url").notNull(),
  category: text("category").notNull().default("rescue"),
  featured: boolean("featured").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const donations = pgTable("donations", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  amount: integer("amount").notNull(),
  recipientName: text("recipient_name").notNull().default("Animal Charities"),
  storyId: integer("story_id"),
  message: text("message"),
  status: text("status").notNull().default("completed"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  senderId: integer("sender_id").notNull(),
  recipientId: integer("recipient_id").notNull(),
  senderName: text("sender_name").notNull(),
  content: text("content").notNull(),
  storyId: integer("story_id"),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const jackpots = pgTable("jackpots", {
  id: serial("id").primaryKey(),
  gameSlug: text("game_slug").notNull(),
  type: text("type").notNull(),
  currentAmount: integer("current_amount").notNull().default(1000),
  seedAmount: integer("seed_amount").notNull().default(1000),
  contributionRate: integer("contribution_rate").notNull().default(50),
  lastWonBy: integer("last_won_by"),
  lastWonAt: timestamp("last_won_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const jackpotWins = pgTable("jackpot_wins", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull(),
  jackpotId: integer("jackpot_id").notNull(),
  gameSlug: text("game_slug").notNull(),
  type: text("type").notNull(),
  amount: integer("amount").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const tournaments = pgTable("tournaments", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  gameSlug: text("game_slug"),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  entryFee: integer("entry_fee").notNull().default(0),
  prizePool: integer("prize_pool").notNull(),
  status: text("status").notNull().default("upcoming"),
  maxPlayers: integer("max_players").notNull().default(100),
  createdAt: timestamp("created_at").defaultNow(),
});

export const tournamentEntries = pgTable("tournament_entries", {
  id: serial("id").primaryKey(),
  tournamentId: integer("tournament_id").notNull(),
  playerId: integer("player_id").notNull(),
  score: integer("score").notNull().default(0),
  totalSpins: integer("total_spins").notNull().default(0),
  biggestWin: integer("biggest_win").notNull().default(0),
  joinedAt: timestamp("joined_at").defaultNow(),
});

export const notificationSettings = pgTable("notification_settings", {
  id: serial("id").primaryKey(),
  playerId: integer("player_id").notNull().unique(),
  dailyBonus: boolean("daily_bonus").notNull().default(true),
  tournaments: boolean("tournaments").notNull().default(true),
  jackpots: boolean("jackpots").notNull().default(true),
  promotions: boolean("promotions").notNull().default(true),
  messages: boolean("messages").notNull().default(true),
  trackingOptIn: boolean("tracking_opt_in").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPlayerSchema = createInsertSchema(players).omit({
  id: true,
  createdAt: true,
});
export const insertSpinSchema = createInsertSchema(spinHistory).omit({
  id: true,
  createdAt: true,
});
export const insertAnimalCollectionSchema = createInsertSchema(
  animalCollection,
).omit({ id: true, unlockedAt: true });
export const insertTreasureChestSchema = createInsertSchema(
  treasureChests,
).omit({ id: true, createdAt: true, opened: true });
export const insertStorySchema = createInsertSchema(animalStories).omit({
  id: true,
  createdAt: true,
});
export const insertDonationSchema = createInsertSchema(donations).omit({
  id: true,
  createdAt: true,
});
export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
  read: true,
});
export const insertJackpotSchema = createInsertSchema(jackpots).omit({
  id: true,
  createdAt: true,
});
export const insertJackpotWinSchema = createInsertSchema(jackpotWins).omit({
  id: true,
  createdAt: true,
});
export const insertTournamentSchema = createInsertSchema(tournaments).omit({
  id: true,
  createdAt: true,
});
export const insertTournamentEntrySchema = createInsertSchema(
  tournamentEntries,
).omit({ id: true, joinedAt: true });
export const insertNotificationSettingsSchema = createInsertSchema(
  notificationSettings,
).omit({ id: true, createdAt: true });

export type Player = typeof players.$inferSelect;
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type SpinHistoryRecord = typeof spinHistory.$inferSelect;
export type InsertSpin = z.infer<typeof insertSpinSchema>;
export type AnimalCollection = typeof animalCollection.$inferSelect;
export type InsertAnimalCollection = z.infer<
  typeof insertAnimalCollectionSchema
>;
export type TreasureChest = typeof treasureChests.$inferSelect;
export type InsertTreasureChest = z.infer<typeof insertTreasureChestSchema>;
export type PurchaseRecord = typeof purchaseHistory.$inferSelect;
export type AnimalStory = typeof animalStories.$inferSelect;
export type InsertStory = z.infer<typeof insertStorySchema>;
export type Donation = typeof donations.$inferSelect;
export type InsertDonation = z.infer<typeof insertDonationSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Jackpot = typeof jackpots.$inferSelect;
export type InsertJackpot = z.infer<typeof insertJackpotSchema>;
export type JackpotWin = typeof jackpotWins.$inferSelect;
export type InsertJackpotWin = z.infer<typeof insertJackpotWinSchema>;
export type Tournament = typeof tournaments.$inferSelect;
export type InsertTournament = z.infer<typeof insertTournamentSchema>;
export type TournamentEntry = typeof tournamentEntries.$inferSelect;
export type InsertTournamentEntry = z.infer<typeof insertTournamentEntrySchema>;
export type NotificationSettings = typeof notificationSettings.$inferSelect;
export type InsertNotificationSettings = z.infer<
  typeof insertNotificationSettingsSchema
>;

export const spinRequestSchema = z.object({
  gameSlug: z.string(),
  betAmount: z.number().int().positive(),
});

export type SpinRequest = z.infer<typeof spinRequestSchema>;

export interface CascadeStep {
  reels: string[][];
  winLines: {
    line: number;
    symbols: string[];
    multiplier: number;
    positions: number[];
  }[];
  winAmount: number;
  cascadeMultiplier: number;
}

export interface SpinResult {
  reels: string[][];
  winLines: {
    line: number;
    symbols: string[];
    multiplier: number;
    positions?: number[];
  }[];
  winAmount: number;
  newBalance: number;
  scatterCount: number;
  bonusTriggered: boolean;
  bonusType: "freeSpins" | null;
  freeSpinsAwarded: number;
  freeSpinsMultiplier: number;
  cascades: CascadeStep[] | null;
  bonusFeatureActivated: boolean;
  bonusFeatureName: string | null;
  bonusFeatureData: any | null;
}

export interface FreeSpinResult {
  reels: string[][];
  winLines: { line: number; symbols: string[]; multiplier: number }[];
  winAmount: number;
  newBalance: number;
}
