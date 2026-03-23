import { storage } from "./storage";
import { SLOT_GAMES } from "@shared/gameConfig";

const JACKPOT_TIERS = [
  { type: "mini", seedAmount: 23, contributionRate: 50 },
  { type: "minor", seedAmount: 45, contributionRate: 30 },
  { type: "major", seedAmount: 122, contributionRate: 15 },
  { type: "grand", seedAmount: 500, contributionRate: 5 },
];

export async function seedJackpots() {
  try {
    const count = await storage.getJackpotCount();
    if (count > 0) {
      console.log(`Jackpots already seeded (${count} found), skipping...`);
      return;
    }

    for (const game of SLOT_GAMES) {
      for (const tier of JACKPOT_TIERS) {
        await storage.createJackpot(game.slug, tier.type, tier.seedAmount, tier.contributionRate);
      }
    }
    console.log(`Seeded ${SLOT_GAMES.length * JACKPOT_TIERS.length} jackpots`);
  } catch (error) {
    console.error("Error seeding jackpots:", error);
  }
}
