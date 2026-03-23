import { storage } from "./storage";

export async function seedTournaments() {
  try {
    const count = await storage.getTournamentCount();
    if (count > 0) {
      console.log(`Tournaments already seeded (${count} found), skipping...`);
      return;
    }

    const now = new Date();

    await storage.createTournament({
      name: "Daily Sprint",
      description: "Race to the top in any game! Free entry, daily prizes for the fastest spinners.",
      gameSlug: null,
      startTime: now,
      endTime: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      entryFee: 0,
      prizePool: 10000,
      status: "active",
      maxPlayers: 100,
    });

    await storage.createTournament({
      name: "Weekend Safari Challenge",
      description: "Conquer the savanna games for massive rewards! Entry fee required.",
      gameSlug: "safari-adventure",
      startTime: now,
      endTime: new Date(now.getTime() + 48 * 60 * 60 * 1000),
      entryFee: 500,
      prizePool: 50000,
      status: "active",
      maxPlayers: 100,
    });

    await storage.createTournament({
      name: "Grand Championship",
      description: "The ultimate tournament! Play any game over 7 days for the grand prize.",
      gameSlug: null,
      startTime: now,
      endTime: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      entryFee: 1000,
      prizePool: 500000,
      status: "active",
      maxPlayers: 100,
    });

    console.log("Seeded 3 tournaments");
  } catch (error) {
    console.error("Error seeding tournaments:", error);
  }
}
