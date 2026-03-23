export const NUM_COLS = 5;
export const NUM_ROWS = 3;

export const PAYLINES: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1],
];

export interface SlotSymbol {
  id: string;
  name: string;
  emoji: string;
  weight: number;
  payout: number;
  color: string;
  isWild?: boolean;
  isScatter?: boolean;
}

export type GameType = "standard" | "cascading";

export interface BonusFeature {
  id: string;
  name: string;
  description: string;
}

export interface SlotGame {
  slug: string;
  name: string;
  description: string;
  minBet: number;
  maxBet: number;
  gradient: string;
  accentColor: string;
  iconName: string;
  symbols: SlotSymbol[];
  freeSpinsCount: number;
  freeSpinsMultiplier: number;
  gameType: GameType;
  bonusFeature: BonusFeature;
}

export interface TokenPackage {
  id: string;
  name: string;
  tokenAmount: number;
  bonusAmount: number;
  priceCents: number;
  priceDisplay: string;
  featured: boolean;
  gradient: string;
}

export const SLOT_GAMES: SlotGame[] = [
  {
    slug: "playful-puppies",
    name: "Playful Puppies",
    description: "Adorable pups with big payouts",
    minBet: 10,
    maxBet: 1000,
    gradient: "linear-gradient(135deg, #6b4423 0%, #3a2210 100%)",
    accentColor: "#E8A54B",
    iconName: "dog",
    freeSpinsCount: 7,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "fetch-bonus", name: "Fetch Bonus", description: "On a losing spin, Buddy may fetch 2-4 random wilds for a free re-spin!" },
    symbols: [
      { id: "wild", name: "Wild Puppy", emoji: "🐶", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🎾", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "dog", name: "Golden Pup", emoji: "🐕", weight: 6, payout: 50, color: "#E8A54B" },
      { id: "bone", name: "Bone", emoji: "🦴", weight: 9, payout: 25, color: "#F5E6CC" },
      { id: "heart", name: "Love", emoji: "❤️", weight: 13, payout: 15, color: "#FF6688" },
      { id: "star", name: "Good Boy", emoji: "⭐", weight: 18, payout: 8, color: "#FFD700" },
      { id: "home", name: "Dog House", emoji: "🏠", weight: 22, payout: 4, color: "#88AACC" },
      { id: "paw", name: "Paw Print", emoji: "🐾", weight: 25, payout: 2, color: "#CC9966" },
    ],
  },
  {
    slug: "cool-cats",
    name: "Cool Cats",
    description: "Purrfect wins await you",
    minBet: 10,
    maxBet: 1000,
    gradient: "linear-gradient(135deg, #4a2a6b 0%, #2a1540 100%)",
    accentColor: "#BB77FF",
    iconName: "cat",
    freeSpinsCount: 8,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "expanding-wilds", name: "Expanding Wilds", description: "Wild cats expand to fill the entire reel when they land!" },
    symbols: [
      { id: "wild", name: "Wild Cat", emoji: "😺", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🧶", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "cat", name: "Lucky Cat", emoji: "🐱", weight: 6, payout: 50, color: "#BB77FF" },
      { id: "fish", name: "Fish", emoji: "🐟", weight: 9, payout: 25, color: "#44BBDD" },
      { id: "moon", name: "Night Prowl", emoji: "🌙", weight: 13, payout: 15, color: "#DDDDFF" },
      { id: "sparkles", name: "Catnip", emoji: "✨", weight: 18, payout: 8, color: "#88FF88" },
      { id: "heart", name: "Purr", emoji: "💜", weight: 22, payout: 4, color: "#FF88AA" },
      { id: "paw", name: "Paw", emoji: "🐾", weight: 25, payout: 2, color: "#DDAA88" },
    ],
  },
  {
    slug: "chicken-coop",
    name: "Chicken Coop",
    description: "Cluck your way to riches",
    minBet: 5,
    maxBet: 500,
    gradient: "linear-gradient(135deg, #8b6b1a 0%, #4a3a0a 100%)",
    accentColor: "#FFD044",
    iconName: "egg",
    freeSpinsCount: 6,
    freeSpinsMultiplier: 3,
    gameType: "cascading",
    bonusFeature: { id: "golden-egg-cascade", name: "Golden Egg Cascade", description: "Winning symbols hatch and disappear! New symbols cascade down with rising multipliers: 1x→2x→3x→5x!" },
    symbols: [
      { id: "wild", name: "Wild Rooster", emoji: "🐓", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🥚", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "chicken", name: "Golden Hen", emoji: "🐔", weight: 6, payout: 55, color: "#FFD700" },
      { id: "chick", name: "Baby Chick", emoji: "🐤", weight: 9, payout: 25, color: "#FFEE44" },
      { id: "feather", name: "Feather", emoji: "🪶", weight: 13, payout: 12, color: "#FFAA44" },
      { id: "sun", name: "Sunrise", emoji: "🌅", weight: 18, payout: 7, color: "#FF8833" },
      { id: "wheat", name: "Feed", emoji: "🌾", weight: 22, payout: 4, color: "#CCAA44" },
      { id: "leaf", name: "Barn", emoji: "🌿", weight: 25, payout: 2, color: "#66AA44" },
    ],
  },
  {
    slug: "happy-cows",
    name: "Happy Cows",
    description: "Moo-ve into big wins",
    minBet: 10,
    maxBet: 800,
    gradient: "linear-gradient(135deg, #2a5a2a 0%, #1a3a1a 100%)",
    accentColor: "#66CC66",
    iconName: "milk",
    freeSpinsCount: 7,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "sticky-wilds", name: "Sticky Wilds", description: "Wild cows stick to the reels for 3 consecutive spins!" },
    symbols: [
      { id: "wild", name: "Wild Cow", emoji: "🐄", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🔔", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "cow", name: "Prize Cow", emoji: "🐮", weight: 6, payout: 50, color: "#FFEEDD" },
      { id: "milk", name: "Golden Milk", emoji: "🥛", weight: 9, payout: 25, color: "#FFD700" },
      { id: "clover", name: "Clover", emoji: "🍀", weight: 13, payout: 14, color: "#44DD44" },
      { id: "sun", name: "Pasture", emoji: "☀️", weight: 18, payout: 7, color: "#FFBB33" },
      { id: "fence", name: "Fence", emoji: "🏡", weight: 22, payout: 4, color: "#AA8855" },
      { id: "grass", name: "Grass", emoji: "🌱", weight: 25, payout: 2, color: "#55AA55" },
    ],
  },
  {
    slug: "wild-horses",
    name: "Wild Horses",
    description: "Gallop to golden glory",
    minBet: 25,
    maxBet: 2500,
    gradient: "linear-gradient(135deg, #5a3a1a 0%, #2a1a0a 100%)",
    accentColor: "#DD8833",
    iconName: "horse",
    freeSpinsCount: 5,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "galloping-wilds", name: "Galloping Wilds", description: "Wild stallions gallop one reel to the left each spin, creating new chances to win!" },
    symbols: [
      { id: "wild", name: "Wild Stallion", emoji: "🐴", weight: 3, payout: 120, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🏇", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "horse", name: "Stallion", emoji: "🐎", weight: 6, payout: 60, color: "#DD8833" },
      { id: "trophy", name: "Trophy", emoji: "🏆", weight: 9, payout: 30, color: "#FFD700" },
      { id: "horseshoe", name: "Horseshoe", emoji: "🧲", weight: 13, payout: 15, color: "#AABB88" },
      { id: "star", name: "Champion", emoji: "⭐", weight: 18, payout: 8, color: "#FFCC44" },
      { id: "flag", name: "Race Flag", emoji: "🏁", weight: 22, payout: 4, color: "#FF4444" },
      { id: "zap", name: "Speed", emoji: "⚡", weight: 25, payout: 2, color: "#44BBFF" },
    ],
  },
  {
    slug: "lion-kingdom",
    name: "Lion Kingdom",
    description: "Rule the savanna like a king",
    minBet: 50,
    maxBet: 5000,
    gradient: "linear-gradient(135deg, #8b5a1a 0%, #3a2505 100%)",
    accentColor: "#FFAA33",
    iconName: "crown",
    freeSpinsCount: 5,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "multiplier-wilds", name: "Multiplier Wilds", description: "Each wild lion carries a random 2x-5x multiplier applied to line wins!" },
    symbols: [
      { id: "wild", name: "Wild Lion", emoji: "🦁", weight: 3, payout: 150, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "👑", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "lion", name: "Lion King", emoji: "🦁", weight: 5, payout: 75, color: "#FFD700" },
      { id: "shield", name: "Pride", emoji: "🛡️", weight: 8, payout: 30, color: "#DD8833" },
      { id: "sun", name: "Savanna Sun", emoji: "☀️", weight: 12, payout: 15, color: "#FF9933" },
      { id: "paw", name: "Lion Paw", emoji: "🐾", weight: 18, payout: 8, color: "#DDAA55" },
      { id: "gem", name: "Treasure", emoji: "💎", weight: 24, payout: 4, color: "#44DDAA" },
      { id: "star", name: "Wild Star", emoji: "⭐", weight: 26, payout: 2, color: "#FFCC66" },
    ],
  },
  {
    slug: "safari-adventure",
    name: "Safari Adventure",
    description: "Explore the African wilderness",
    minBet: 20,
    maxBet: 2000,
    gradient: "linear-gradient(135deg, #6b5a2a 0%, #3a3010 100%)",
    accentColor: "#CCAA44",
    iconName: "binoculars",
    freeSpinsCount: 8,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "stacked-wilds", name: "Stacked Wilds", description: "Wilds appear stacked 2-3 high on the reels for massive coverage!" },
    symbols: [
      { id: "wild", name: "Wild Explorer", emoji: "🧭", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🗺️", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "elephant", name: "Elephant", emoji: "🐘", weight: 6, payout: 55, color: "#AABBCC" },
      { id: "giraffe", name: "Giraffe", emoji: "🦒", weight: 9, payout: 28, color: "#DDAA44" },
      { id: "zebra", name: "Zebra", emoji: "🦓", weight: 13, payout: 14, color: "#EEEEFF" },
      { id: "rhino", name: "Rhino", emoji: "🦏", weight: 18, payout: 7, color: "#8899AA" },
      { id: "sunset", name: "Sunset", emoji: "🌅", weight: 22, payout: 4, color: "#FF8833" },
      { id: "tree", name: "Acacia", emoji: "🌴", weight: 25, payout: 2, color: "#66AA44" },
    ],
  },
  {
    slug: "snake-charmer",
    name: "Snake Charmer",
    description: "Slither into massive jackpots",
    minBet: 15,
    maxBet: 1500,
    gradient: "linear-gradient(135deg, #2a4a2a 0%, #0a2a0a 100%)",
    accentColor: "#44DD66",
    iconName: "snake",
    freeSpinsCount: 6,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "venom-respin", name: "Venom Re-spin", description: "Cobra strikes on wins! Winning symbols lock and remaining reels re-spin once!" },
    symbols: [
      { id: "wild", name: "Wild Cobra", emoji: "🐍", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🪬", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "snake", name: "King Cobra", emoji: "🐍", weight: 6, payout: 55, color: "#44DD66" },
      { id: "gem", name: "Emerald", emoji: "💚", weight: 9, payout: 28, color: "#33CC88" },
      { id: "eye", name: "Snake Eye", emoji: "👁️", weight: 13, payout: 14, color: "#FFDD44" },
      { id: "moon", name: "Moonlit", emoji: "🌙", weight: 18, payout: 7, color: "#AABBDD" },
      { id: "leaf", name: "Jungle", emoji: "🌿", weight: 22, payout: 4, color: "#55AA55" },
      { id: "sparkles", name: "Venom", emoji: "✨", weight: 25, payout: 2, color: "#AAFF44" },
    ],
  },
  {
    slug: "spider-web",
    name: "Spider Web",
    description: "Spin the web of fortune",
    minBet: 10,
    maxBet: 1000,
    gradient: "linear-gradient(135deg, #2a2a3a 0%, #0a0a15 100%)",
    accentColor: "#8877CC",
    iconName: "spider",
    freeSpinsCount: 10,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "web-trap", name: "Web Trap", description: "Spiders trap wilds in webs! Trapped wilds become sticky and stay for all free spins!" },
    symbols: [
      { id: "wild", name: "Wild Spider", emoji: "🕷️", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🕸️", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "spider", name: "Tarantula", emoji: "🕷️", weight: 6, payout: 50, color: "#8877CC" },
      { id: "web", name: "Web", emoji: "🕸️", weight: 9, payout: 25, color: "#DDDDEE" },
      { id: "gem", name: "Crystal", emoji: "💎", weight: 13, payout: 14, color: "#AA66FF" },
      { id: "moon", name: "Dark Moon", emoji: "🌑", weight: 18, payout: 7, color: "#6666AA" },
      { id: "silk", name: "Silk", emoji: "✨", weight: 22, payout: 4, color: "#CCCCDD" },
      { id: "star", name: "Night", emoji: "🌟", weight: 25, payout: 2, color: "#5555AA" },
    ],
  },
  {
    slug: "panda-paradise",
    name: "Panda Paradise",
    description: "Bamboo forests hide great riches",
    minBet: 10,
    maxBet: 1200,
    gradient: "linear-gradient(135deg, #2a4a3a 0%, #0a2a1a 100%)",
    accentColor: "#66DDAA",
    iconName: "panda",
    freeSpinsCount: 8,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "bamboo-multiplier", name: "Bamboo Multiplier", description: "Each consecutive win increases your multiplier! Resets on a losing spin." },
    symbols: [
      { id: "wild", name: "Wild Panda", emoji: "🐼", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🎋", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "panda", name: "Giant Panda", emoji: "🐼", weight: 6, payout: 50, color: "#EEEEFF" },
      { id: "bamboo", name: "Bamboo", emoji: "🎍", weight: 9, payout: 25, color: "#66DD66" },
      { id: "mountain", name: "Mountain", emoji: "🏔️", weight: 13, payout: 14, color: "#AABBCC" },
      { id: "leaf", name: "Leaf", emoji: "🍃", weight: 18, payout: 7, color: "#44BB44" },
      { id: "cherry", name: "Berry", emoji: "🍒", weight: 22, payout: 4, color: "#FF6688" },
      { id: "star", name: "Zen Star", emoji: "⭐", weight: 25, payout: 2, color: "#DDCC88" },
    ],
  },
  {
    slug: "outback-adventure",
    name: "Outback Adventure",
    description: "G'day mate! Spin the Australian wild",
    minBet: 15,
    maxBet: 1500,
    gradient: "linear-gradient(135deg, #8b4a1a 0%, #4a2a0a 100%)",
    accentColor: "#FF7733",
    iconName: "kangaroo",
    freeSpinsCount: 6,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "boomerang-respin", name: "Boomerang Re-spin", description: "Losing spin? The boomerang comes back! Get one free re-spin on non-winning spins!" },
    symbols: [
      { id: "wild", name: "Wild Roo", emoji: "🦘", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🪃", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "kangaroo", name: "Kangaroo", emoji: "🦘", weight: 6, payout: 55, color: "#DD7733" },
      { id: "koala", name: "Koala", emoji: "🐨", weight: 9, payout: 28, color: "#AABB99" },
      { id: "sun", name: "Outback Sun", emoji: "☀️", weight: 13, payout: 14, color: "#FF8833" },
      { id: "boomerang", name: "Boomerang", emoji: "🪃", weight: 18, payout: 7, color: "#CCAA55" },
      { id: "gem", name: "Opal", emoji: "💎", weight: 22, payout: 4, color: "#66CCDD" },
      { id: "star", name: "Southern Cross", emoji: "⭐", weight: 25, payout: 2, color: "#FFDD66" },
    ],
  },
  {
    slug: "alaska-wild",
    name: "Alaska Wild",
    description: "Brave the frozen frontier",
    minBet: 20,
    maxBet: 2000,
    gradient: "linear-gradient(135deg, #1a3a5a 0%, #0a1a30 100%)",
    accentColor: "#66BBEE",
    iconName: "bear",
    freeSpinsCount: 5,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "frozen-wilds", name: "Frozen Wilds", description: "Wilds freeze in place during free spins! They stay locked for the entire bonus round!" },
    symbols: [
      { id: "wild", name: "Wild Bear", emoji: "🐻", weight: 3, payout: 120, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🌌", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "bear", name: "Grizzly Bear", emoji: "🐻", weight: 6, payout: 60, color: "#AA7744" },
      { id: "eagle", name: "Bald Eagle", emoji: "🦅", weight: 9, payout: 28, color: "#FFEEDD" },
      { id: "salmon", name: "Salmon", emoji: "🐟", weight: 13, payout: 14, color: "#FF8877" },
      { id: "mountain", name: "Denali", emoji: "🏔️", weight: 18, payout: 7, color: "#CCDDEE" },
      { id: "snowflake", name: "Snowflake", emoji: "❄️", weight: 22, payout: 4, color: "#AADDFF" },
      { id: "pine", name: "Pine", emoji: "🌲", weight: 25, payout: 2, color: "#448844" },
    ],
  },
  {
    slug: "galapagos-islands",
    name: "Galapagos Islands",
    description: "Discover rare island creatures",
    minBet: 25,
    maxBet: 3000,
    gradient: "linear-gradient(135deg, #1a4a5a 0%, #0a2a35 100%)",
    accentColor: "#44CCAA",
    iconName: "turtle",
    freeSpinsCount: 5,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "mystery-symbols", name: "Mystery Symbols", description: "Mystery shells appear and all reveal as the same random high-value symbol!" },
    symbols: [
      { id: "wild", name: "Wild Tortoise", emoji: "🐢", weight: 3, payout: 140, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🏝️", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "tortoise", name: "Giant Tortoise", emoji: "🐢", weight: 5, payout: 70, color: "#55AA77" },
      { id: "booby", name: "Blue Booby", emoji: "🐦", weight: 8, payout: 30, color: "#4488FF" },
      { id: "iguana", name: "Marine Iguana", emoji: "🦎", weight: 12, payout: 15, color: "#66BB88" },
      { id: "shell", name: "Sea Shell", emoji: "🐚", weight: 18, payout: 8, color: "#FFCCAA" },
      { id: "waves", name: "Ocean Wave", emoji: "🌊", weight: 24, payout: 4, color: "#44AADD" },
      { id: "sun", name: "Equator Sun", emoji: "☀️", weight: 26, payout: 2, color: "#FFAA33" },
    ],
  },
  {
    slug: "hawaii-reef",
    name: "Hawaii Reef",
    description: "Tropical fish and island treasures",
    minBet: 10,
    maxBet: 1000,
    gradient: "linear-gradient(135deg, #0a4a6b 0%, #052a40 100%)",
    accentColor: "#33CCEE",
    iconName: "fish",
    freeSpinsCount: 10,
    freeSpinsMultiplier: 2,
    gameType: "cascading",
    bonusFeature: { id: "tidal-cascade", name: "Tidal Cascade", description: "Ocean waves wash away winning symbols! New ones cascade in with rising tide multipliers: 1x→2x→3x→5x!" },
    symbols: [
      { id: "wild", name: "Wild Fish", emoji: "🐡", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🌺", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "fish", name: "Tropical Fish", emoji: "🐠", weight: 6, payout: 55, color: "#FFAA44" },
      { id: "turtle", name: "Sea Turtle", emoji: "🐢", weight: 9, payout: 25, color: "#44BB88" },
      { id: "waves", name: "Big Wave", emoji: "🌊", weight: 13, payout: 14, color: "#33BBEE" },
      { id: "hibiscus", name: "Hibiscus", emoji: "🌺", weight: 18, payout: 7, color: "#FF5577" },
      { id: "palm", name: "Palm Tree", emoji: "🌴", weight: 22, payout: 4, color: "#44BB44" },
      { id: "starfish", name: "Starfish", emoji: "⭐", weight: 25, payout: 2, color: "#FFDD88" },
    ],
  },
  {
    slug: "antarctic-expedition",
    name: "Antarctic Expedition",
    description: "Icy wins from the frozen south",
    minBet: 20,
    maxBet: 2000,
    gradient: "linear-gradient(135deg, #1a2a4a 0%, #0a1525 100%)",
    accentColor: "#88CCFF",
    iconName: "penguin",
    freeSpinsCount: 6,
    freeSpinsMultiplier: 3,
    gameType: "standard",
    bonusFeature: { id: "avalanche-multiplier", name: "Avalanche Multiplier", description: "Each consecutive winning spin triggers an avalanche! Multiplier grows: 1x→2x→3x→5x→10x!" },
    symbols: [
      { id: "wild", name: "Wild Penguin", emoji: "🐧", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🌠", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "penguin", name: "Emperor Penguin", emoji: "🐧", weight: 6, payout: 55, color: "#EEEEFF" },
      { id: "whale", name: "Blue Whale", emoji: "🐋", weight: 9, payout: 28, color: "#5588CC" },
      { id: "snowflake", name: "Ice Crystal", emoji: "❄️", weight: 13, payout: 14, color: "#AADDFF" },
      { id: "seal", name: "Leopard Seal", emoji: "🦭", weight: 18, payout: 7, color: "#AABBCC" },
      { id: "iceberg", name: "Iceberg", emoji: "🏔️", weight: 22, payout: 4, color: "#CCDDEE" },
      { id: "aurora", name: "Aurora", emoji: "🌟", weight: 25, payout: 2, color: "#77EEBB" },
    ],
  },
  {
    slug: "monkey-jungle",
    name: "Monkey Jungle",
    description: "Swing through the canopy for wild wins",
    minBet: 10,
    maxBet: 1000,
    gradient: "linear-gradient(135deg, #1a3a0a 0%, #0a2200 100%)",
    accentColor: "#88CC44",
    iconName: "monkey",
    freeSpinsCount: 8,
    freeSpinsMultiplier: 2,
    gameType: "standard",
    bonusFeature: { id: "wild-vines", name: "Wild Vines", description: "Expanding wilds swing across the reels covering entire columns!" },
    symbols: [
      { id: "wild", name: "Wild Monkey", emoji: "🐒", weight: 3, payout: 100, color: "#FFD700", isWild: true },
      { id: "scatter", name: "Bonus", emoji: "🌿", weight: 4, payout: 0, color: "#FF4488", isScatter: true },
      { id: "gorilla", name: "Gorilla", emoji: "🦍", weight: 6, payout: 55, color: "#886644" },
      { id: "toucan", name: "Toucan", emoji: "🦜", weight: 9, payout: 28, color: "#FF6622" },
      { id: "parrot", name: "Parrot", emoji: "🦚", weight: 13, payout: 14, color: "#44CC88" },
      { id: "frog", name: "Tree Frog", emoji: "🐸", weight: 18, payout: 7, color: "#55DD44" },
      { id: "banana", name: "Banana", emoji: "🍌", weight: 22, payout: 4, color: "#FFDD44" },
      { id: "leaf", name: "Jungle Leaf", emoji: "🍃", weight: 25, payout: 2, color: "#44AA44" },
    ],
  },
];

export const TOKEN_PACKAGES: TokenPackage[] = [
  {
    id: "bonus-coins",
    name: "Bonus Coins",
    tokenAmount: 500000,
    bonusAmount: 0,
    priceCents: 99,
    priceDisplay: "$0.99",
    featured: false,
    gradient: "linear-gradient(135deg, #3a3520 0%, #2a2510 100%)",
  },
  {
    id: "starter",
    name: "Starter Pack",
    tokenAmount: 2000000,
    bonusAmount: 0,
    priceCents: 299,
    priceDisplay: "$2.99",
    featured: false,
    gradient: "linear-gradient(135deg, #3a4a2a 0%, #253518 100%)",
  },
  {
    id: "four-leaf-clover",
    name: "4-Leaf Clover",
    tokenAmount: 3000000,
    bonusAmount: 0,
    priceCents: 499,
    priceDisplay: "$4.99",
    featured: false,
    gradient: "linear-gradient(135deg, #2a3a20 0%, #1a2a10 100%)",
  },
  {
    id: "kitty-chest",
    name: "Kitty Chest",
    tokenAmount: 10000000,
    bonusAmount: 0,
    priceCents: 799,
    priceDisplay: "$7.99",
    featured: false,
    gradient: "linear-gradient(135deg, #4a3a5a 0%, #352540 100%)",
  },
  {
    id: "rescue",
    name: "Rescue Pack",
    tokenAmount: 7500000,
    bonusAmount: 0,
    priceCents: 999,
    priceDisplay: "$9.99",
    featured: true,
    gradient: "linear-gradient(135deg, #5a4a00 0%, #3a2800 100%)",
  },
  {
    id: "hero",
    name: "Hero Pack",
    tokenAmount: 15000000,
    bonusAmount: 0,
    priceCents: 1999,
    priceDisplay: "$19.99",
    featured: false,
    gradient: "linear-gradient(135deg, #5a2a2a 0%, #3a1515 100%)",
  },
];

export interface Region {
  slug: string;
  name: string;
  emoji: string;
  description: string;
  requiredLevel: number;
  gameSlugs: string[];
}

export interface Mascot {
  id: string;
  name: string;
  emoji: string;
  ability: string;
  abilityDescription: string;
  gameSlug: string;
}

export interface CollectibleAnimal {
  id: string;
  name: string;
  emoji: string;
  rarity: "common" | "uncommon" | "rare" | "legendary";
  dropChance: number;
  gameSlug: string;
  description: string;
}

export const REGIONS: Region[] = [
  {
    slug: "farm",
    name: "Farm",
    emoji: "🏡",
    description: "A cozy countryside farm with friendly animals",
    requiredLevel: 1,
    gameSlugs: ["playful-puppies", "cool-cats", "chicken-coop"],
  },
  {
    slug: "savanna",
    name: "Savanna",
    emoji: "🌾",
    description: "Golden grasslands roamed by majestic creatures",
    requiredLevel: 3,
    gameSlugs: ["happy-cows", "wild-horses", "lion-kingdom"],
  },
  {
    slug: "jungle",
    name: "Jungle",
    emoji: "🌴",
    description: "Dense tropical forests full of mystery",
    requiredLevel: 5,
    gameSlugs: ["safari-adventure", "snake-charmer", "spider-web"],
  },
  {
    slug: "mountains",
    name: "Mountains",
    emoji: "🏔️",
    description: "Towering peaks and rugged wilderness",
    requiredLevel: 8,
    gameSlugs: ["panda-paradise", "outback-adventure", "alaska-wild"],
  },
  {
    slug: "ocean",
    name: "Ocean",
    emoji: "🌊",
    description: "Vast seas teeming with aquatic wonders",
    requiredLevel: 12,
    gameSlugs: ["galapagos-islands", "hawaii-reef", "antarctic-expedition"],
  },
];

export const MASCOTS: Mascot[] = [
  { id: "leo-lion", name: "Leo the Lion", emoji: "🦁", ability: "Jackpot Multiplier", abilityDescription: "Increases jackpot payouts when triggered", gameSlug: "lion-kingdom" },
  { id: "miko-monkey", name: "Miko the Monkey", emoji: "🐒", ability: "Bonus Spins", abilityDescription: "Grants extra bonus spins during free rounds", gameSlug: "safari-adventure" },
  { id: "eldon-elephant", name: "Eldon the Elephant", emoji: "🐘", ability: "Coin Rain", abilityDescription: "Showers bonus coins after big wins", gameSlug: "outback-adventure" },
  { id: "stella-stallion", name: "Stella the Stallion", emoji: "🐴", ability: "Race Jackpots", abilityDescription: "Unlocks racing-themed jackpot rounds", gameSlug: "wild-horses" },
  { id: "panda-pete", name: "Panda Pete", emoji: "🐼", ability: "Lucky Multipliers", abilityDescription: "Randomly multiplies wins during spins", gameSlug: "panda-paradise" },
  { id: "penny-penguin", name: "Penny the Penguin", emoji: "🐧", ability: "Ice Treasure", abilityDescription: "Reveals hidden ice treasures for bonus rewards", gameSlug: "antarctic-expedition" },
  { id: "coco-cat", name: "Coco the Cat", emoji: "🐱", ability: "Night Prowl Bonus", abilityDescription: "Activates nighttime bonus rounds with extra wilds", gameSlug: "cool-cats" },
  { id: "buddy-pup", name: "Buddy the Pup", emoji: "🐶", ability: "Fetch Rewards", abilityDescription: "Fetches random bonus rewards after each spin", gameSlug: "playful-puppies" },
  { id: "goldie-hen", name: "Goldie the Hen", emoji: "🐔", ability: "Golden Eggs", abilityDescription: "Lays golden eggs that hatch into coin prizes", gameSlug: "chicken-coop" },
  { id: "bella-cow", name: "Bella the Cow", emoji: "🐄", ability: "Milk Money", abilityDescription: "Produces steady bonus coin payouts", gameSlug: "happy-cows" },
  { id: "king-cobra", name: "King Cobra", emoji: "🐍", ability: "Venom Strike", abilityDescription: "Strikes with venomous multipliers on winning lines", gameSlug: "snake-charmer" },
  { id: "shadow-spider", name: "Shadow", emoji: "🕷️", ability: "Web Trap Bonus", abilityDescription: "Traps symbols in webs to create sticky wilds", gameSlug: "spider-web" },
  { id: "roo-kangaroo", name: "Roo", emoji: "🦘", ability: "Boomerang Bonus", abilityDescription: "Boomerangs back lost bets as bonus coins", gameSlug: "outback-adventure" },
  { id: "captain-bear", name: "Captain Bear", emoji: "🐻", ability: "Wild Hunt", abilityDescription: "Hunts for wild symbols across the reels", gameSlug: "alaska-wild" },
  { id: "nemo-fish", name: "Nemo", emoji: "🐠", ability: "Reef Treasure", abilityDescription: "Discovers hidden reef treasures during free spins", gameSlug: "hawaii-reef" },
  { id: "sheldon-tortoise", name: "Sheldon", emoji: "🐢", ability: "Island Discovery", abilityDescription: "Discovers new island bonuses with each spin", gameSlug: "galapagos-islands" },
];

export const COLLECTIBLE_ANIMALS: CollectibleAnimal[] = [
  { id: "farm-puppy-golden", name: "Golden Retriever", emoji: "🐕", rarity: "common", dropChance: 0.15, gameSlug: "playful-puppies", description: "A loyal golden retriever with a heart of gold" },
  { id: "farm-puppy-husky", name: "Siberian Husky", emoji: "🐺", rarity: "uncommon", dropChance: 0.05, gameSlug: "playful-puppies", description: "A majestic husky with striking blue eyes" },
  { id: "farm-puppy-dalmatian", name: "Dalmatian", emoji: "🐾", rarity: "rare", dropChance: 0.01, gameSlug: "playful-puppies", description: "A spotted dalmatian with boundless energy" },

  { id: "farm-cat-persian", name: "Persian Cat", emoji: "🐱", rarity: "common", dropChance: 0.15, gameSlug: "cool-cats", description: "An elegant Persian with luxurious fur" },
  { id: "farm-cat-siamese", name: "Siamese Cat", emoji: "😸", rarity: "uncommon", dropChance: 0.05, gameSlug: "cool-cats", description: "A vocal Siamese with sapphire eyes" },
  { id: "farm-cat-black", name: "Shadow Cat", emoji: "😼", rarity: "rare", dropChance: 0.01, gameSlug: "cool-cats", description: "A mysterious black cat bringing luck" },

  { id: "farm-hen-red", name: "Red Hen", emoji: "🐔", rarity: "common", dropChance: 0.15, gameSlug: "chicken-coop", description: "A hardworking red hen that never stops laying" },
  { id: "farm-chick-fluffy", name: "Fluffy Chick", emoji: "🐤", rarity: "uncommon", dropChance: 0.05, gameSlug: "chicken-coop", description: "The fluffiest little chick in the coop" },
  { id: "farm-rooster-king", name: "King Rooster", emoji: "🐓", rarity: "legendary", dropChance: 0.002, gameSlug: "chicken-coop", description: "The legendary rooster who rules the dawn" },

  { id: "savanna-cow-highland", name: "Highland Cow", emoji: "🐮", rarity: "common", dropChance: 0.15, gameSlug: "happy-cows", description: "A shaggy highland cow from the green pastures" },
  { id: "savanna-cow-spotted", name: "Spotted Cow", emoji: "🐄", rarity: "uncommon", dropChance: 0.05, gameSlug: "happy-cows", description: "A beautifully spotted dairy cow" },
  { id: "savanna-bull-golden", name: "Golden Bull", emoji: "🐂", rarity: "rare", dropChance: 0.01, gameSlug: "happy-cows", description: "A powerful golden bull of legend" },

  { id: "savanna-horse-mustang", name: "Wild Mustang", emoji: "🐎", rarity: "common", dropChance: 0.15, gameSlug: "wild-horses", description: "A free-spirited mustang running wild" },
  { id: "savanna-horse-arabian", name: "Arabian Horse", emoji: "🐴", rarity: "uncommon", dropChance: 0.05, gameSlug: "wild-horses", description: "A graceful Arabian with unmatched speed" },
  { id: "savanna-horse-unicorn", name: "Midnight Stallion", emoji: "🏇", rarity: "legendary", dropChance: 0.002, gameSlug: "wild-horses", description: "A legendary black stallion that races the wind" },

  { id: "savanna-lion-cub", name: "Lion Cub", emoji: "🦁", rarity: "common", dropChance: 0.15, gameSlug: "lion-kingdom", description: "An adorable lion cub learning to roar" },
  { id: "savanna-lioness", name: "Lioness", emoji: "🐆", rarity: "uncommon", dropChance: 0.05, gameSlug: "lion-kingdom", description: "A fierce lioness and skilled hunter" },
  { id: "savanna-lion-king", name: "Pride King", emoji: "👑", rarity: "legendary", dropChance: 0.002, gameSlug: "lion-kingdom", description: "The legendary king of all lions" },

  { id: "jungle-elephant", name: "Baby Elephant", emoji: "🐘", rarity: "common", dropChance: 0.15, gameSlug: "safari-adventure", description: "A playful baby elephant splashing in mud" },
  { id: "jungle-giraffe", name: "Tall Giraffe", emoji: "🦒", rarity: "uncommon", dropChance: 0.05, gameSlug: "safari-adventure", description: "The tallest giraffe on the savanna" },
  { id: "jungle-rhino", name: "White Rhino", emoji: "🦏", rarity: "rare", dropChance: 0.01, gameSlug: "safari-adventure", description: "A rare white rhino, guardian of the plains" },

  { id: "jungle-cobra", name: "Green Mamba", emoji: "🐍", rarity: "common", dropChance: 0.15, gameSlug: "snake-charmer", description: "A swift green mamba gliding through grass" },
  { id: "jungle-viper", name: "Golden Viper", emoji: "👁️", rarity: "uncommon", dropChance: 0.05, gameSlug: "snake-charmer", description: "A rare golden viper with hypnotic eyes" },
  { id: "jungle-python", name: "Ancient Python", emoji: "🪬", rarity: "legendary", dropChance: 0.002, gameSlug: "snake-charmer", description: "An ancient python said to guard hidden temples" },

  { id: "jungle-spider-garden", name: "Garden Spider", emoji: "🕷️", rarity: "common", dropChance: 0.15, gameSlug: "spider-web", description: "A colorful garden spider weaving intricate webs" },
  { id: "jungle-spider-widow", name: "Black Widow", emoji: "🕸️", rarity: "uncommon", dropChance: 0.05, gameSlug: "spider-web", description: "A sleek black widow with deadly precision" },
  { id: "jungle-spider-golden", name: "Golden Orb Weaver", emoji: "✨", rarity: "rare", dropChance: 0.01, gameSlug: "spider-web", description: "A magnificent golden orb weaver" },

  { id: "mountain-panda-red", name: "Red Panda", emoji: "🐼", rarity: "common", dropChance: 0.15, gameSlug: "panda-paradise", description: "An adorable red panda munching bamboo" },
  { id: "mountain-panda-baby", name: "Baby Panda", emoji: "🎍", rarity: "uncommon", dropChance: 0.05, gameSlug: "panda-paradise", description: "A tiny baby panda taking its first steps" },
  { id: "mountain-panda-spirit", name: "Spirit Panda", emoji: "🏔️", rarity: "legendary", dropChance: 0.002, gameSlug: "panda-paradise", description: "A mythical spirit panda of the mountain peaks" },

  { id: "mountain-koala", name: "Sleepy Koala", emoji: "🐨", rarity: "common", dropChance: 0.15, gameSlug: "outback-adventure", description: "A drowsy koala napping in a eucalyptus tree" },
  { id: "mountain-platypus", name: "Platypus", emoji: "🦆", rarity: "uncommon", dropChance: 0.05, gameSlug: "outback-adventure", description: "A curious platypus paddling through streams" },
  { id: "mountain-tasmanian", name: "Tasmanian Devil", emoji: "🪃", rarity: "rare", dropChance: 0.01, gameSlug: "outback-adventure", description: "A fierce Tasmanian devil with a wild temper" },

  { id: "mountain-eagle", name: "Bald Eagle", emoji: "🦅", rarity: "common", dropChance: 0.15, gameSlug: "alaska-wild", description: "A majestic bald eagle soaring over mountains" },
  { id: "mountain-wolf", name: "Arctic Wolf", emoji: "🐺", rarity: "uncommon", dropChance: 0.05, gameSlug: "alaska-wild", description: "A ghost-white arctic wolf hunting in the snow" },
  { id: "mountain-moose", name: "Giant Moose", emoji: "🫎", rarity: "rare", dropChance: 0.01, gameSlug: "alaska-wild", description: "A towering moose with magnificent antlers" },

  { id: "ocean-iguana", name: "Marine Iguana", emoji: "🦎", rarity: "common", dropChance: 0.15, gameSlug: "galapagos-islands", description: "A unique marine iguana basking on volcanic rock" },
  { id: "ocean-booby", name: "Blue-Footed Booby", emoji: "🐦", rarity: "uncommon", dropChance: 0.05, gameSlug: "galapagos-islands", description: "A charming bird with bright blue feet" },
  { id: "ocean-tortoise-giant", name: "Giant Tortoise", emoji: "🐢", rarity: "legendary", dropChance: 0.002, gameSlug: "galapagos-islands", description: "A centuries-old giant tortoise of the islands" },

  { id: "ocean-clownfish", name: "Clownfish", emoji: "🐠", rarity: "common", dropChance: 0.15, gameSlug: "hawaii-reef", description: "A vibrant clownfish darting through coral" },
  { id: "ocean-seahorse", name: "Seahorse", emoji: "🐡", rarity: "uncommon", dropChance: 0.05, gameSlug: "hawaii-reef", description: "A delicate seahorse swaying in the current" },
  { id: "ocean-manta", name: "Manta Ray", emoji: "🌊", rarity: "rare", dropChance: 0.01, gameSlug: "hawaii-reef", description: "A graceful manta ray gliding through the reef" },

  { id: "ocean-penguin-emperor", name: "Emperor Penguin", emoji: "🐧", rarity: "common", dropChance: 0.15, gameSlug: "antarctic-expedition", description: "A dignified emperor penguin braving the cold" },
  { id: "ocean-seal-leopard", name: "Leopard Seal", emoji: "🦭", rarity: "uncommon", dropChance: 0.05, gameSlug: "antarctic-expedition", description: "A powerful leopard seal patrolling icy waters" },
  { id: "ocean-whale-blue", name: "Blue Whale", emoji: "🐋", rarity: "rare", dropChance: 0.01, gameSlug: "antarctic-expedition", description: "The magnificent blue whale, largest creature on Earth" },
];

export function getGame(slug: string): SlotGame | undefined {
  return SLOT_GAMES.find((g) => g.slug === slug);
}

export function getRegionForGame(slug: string): Region | undefined {
  return REGIONS.find((r) => r.gameSlugs.includes(slug));
}

export function getMascotForGame(slug: string): Mascot | undefined {
  return MASCOTS.find((m) => m.gameSlug === slug);
}

export function getCollectiblesForGame(slug: string): CollectibleAnimal[] {
  return COLLECTIBLE_ANIMALS.filter((a) => a.gameSlug === slug);
}
