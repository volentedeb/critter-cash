# Jackpots for Paws - Play. Win. Save Animals.

## Overview
A social casino slots game ("Jackpots for Paws") built with React + Express + PostgreSQL. Players spin animal-themed slot machines using virtual tokens. Real-money token purchases powered by Stripe Checkout. 10% of net proceeds go to animal charities. Features progressive jackpots, tournaments, sound system, retention bonuses, and notification settings.

## Tech Stack
- **Frontend:** React, TailwindCSS, Shadcn/UI, Framer Motion, Wouter, TanStack Query
- **Backend:** Express.js, express-session with memorystore
- **Database:** PostgreSQL via Drizzle ORM
- **Payments:** Stripe (Apple Pay, Google Pay via Payment Request API + Stripe Checkout fallback, stripe-replit-sync for webhook/data sync)
- **Audio:** Web Audio API synthesized sounds (no audio files)
- **Styling:** Dark casino theme with gold accents (Montserrat font, Oxanium for display)

## Project Structure
- `shared/schema.ts` - Database schema (players, spin_history, animal_collection, treasure_chests, purchase_history, animal_stories, donations, messages, jackpots, jackpot_wins, tournaments, tournament_entries, notification_settings)
- `shared/gameConfig.ts` - Slot game definitions, symbols, token packages, regions, mascots, collectible animals
- `client/src/lib/sounds.ts` - Web Audio API sound engine (SoundManager singleton) with per-region ambient themes
- `client/src/pages/lobby.tsx` - Game lobby with region-grouped games, jackpot/tournament/settings nav
- `client/src/pages/slot-game.tsx` - Generic slot machine with animated reels, jackpot tickers, jackpot win overlay, sound integration (used by non-custom games)
- `client/src/pages/MonkeyJunglePage.tsx` + `MonkeyJunglePage.css` - Custom Monkey Jungle game with PNG symbol artwork, smooth ReelColumn animations (same pattern as SavannaPage), frontend-only spin logic, 243 ways to win, Wild Monkey bonus pick game
- `client/src/pages/collection.tsx` - Animal collection page with rarity filters and region tabs
- `client/src/pages/shop.tsx` - Image-based token shop with invisible hotspot purchase buttons (6 packs: Bonus Coins $0.99, Starter $2.99, 4-Leaf Clover $4.99, Kitty Chest $7.99, Rescue $9.99, Hero $19.99), Apple Pay/Google Pay via Stripe Payment Request API with card checkout fallback, payment method selection modal, daily bonus
- `client/src/pages/checkout-success.tsx` - Post-payment verification and token fulfillment page
- `client/src/pages/stories.tsx` - Animal rescue stories feed with category filters and donate buttons
- `client/src/pages/charity.tsx` - Charity impact page with stats, donation flow, partner charities
- `client/src/pages/donate-success.tsx` - Post-donation verification page
- `client/src/pages/messages.tsx` - User-to-user messaging system with search, inbox, conversations
- `client/src/pages/tournaments.tsx` - Tournament list, detail view, leaderboards, join flow
- `client/src/pages/settings.tsx` - Notification toggles, sound settings, profile editing, tracking opt-in
- `client/src/lib/avatars.ts` - 12 animal avatar definitions (id, emoji, name, bg color); `getAvatar(id)` helper
- `client/src/pages/AuthPage.tsx` + `AuthPage.css` - Email/password login+register, Google OAuth, "continue as guest" link
- `client/src/pages/ProfilePage.tsx` + `ProfilePage.css` - Player profile: avatar picker (12 animals), editable username, level/XP bar, token+spins stats, sound toggle, account management, logout
- `client/src/components/AvatarBadge.tsx` - Circular avatar button in top-left of lobby screen; navigates to /profile
- `client/src/App.tsx` - Router setup (/, /auth, /profile, /game/:slug, /shop, /collection, /checkout/success, /stories, /charity, /donate/success, /messages, /tournaments, /settings)
- `server/routes.ts` - All API endpoints
- `server/stripeClient.ts` - Stripe client with Replit connector credentials
- `server/webhookHandlers.ts` - Stripe webhook processing
- `server/seedStories.ts` - Seeds 12 animal rescue stories on startup
- `server/seedJackpots.ts` - Seeds 60 jackpots (4 tiers × 15 games) on startup
- `server/seedTournaments.ts` - Seeds 3 sample tournaments on startup
- `server/storage.ts` - Database storage layer with all CRUD operations
- `server/db.ts` - Database connection
- `server/index.ts` - Express app with Stripe init, seeding, startup

## Auth System
- `POST /api/auth/register` — email + password registration (bcrypt hashed); auto-generates username like "LuckyPanda123"
- `POST /api/auth/login` — email + password login; sets session
- `POST /api/auth/logout` — destroys session
- `GET /api/auth/google` — redirects to Google OAuth (requires GOOGLE_CLIENT_ID env var)
- `GET /api/auth/google/callback` — Google OAuth callback; links to existing account by email or creates new
- Players table has: `email`, `password_hash`, `provider` (guest/email/google), `google_id` columns
- Guests play without registering; registering links progress to account
- Avatar badge in lobby top-left opens `/profile`; profile page has avatar picker, username edit, logout

## Features

### Core Gameplay
- 15 animal-themed slot machine games with AI-generated symbol images (120 total, 8 per game)
- 5x3 reel grid with 9 paylines, premium gold ornate frame
- Left-to-right win detection: 3-match=1x, 4-match=2x, 5-match=5x payout bonuses
- Sequential column-stop animation with spring bounce
- Wild symbols, Scatter/Bonus symbols, Free Spins Bonus Game
- **Cascading Reels:** Chicken Coop and Hawaii Reef use cascading mechanics — winning symbols are removed and new ones drop in, with escalating multipliers (1x, 2x, 3x, 5x, 8x)
- **Unique Bonus Features per Game:** Each of the 15 games has a distinct bonus mechanic (Expanding Wilds, Multiplier Wilds, Stacked Wilds, Mystery Symbols, Fetch Bonus, Boomerang Re-spin, Golden Egg Cascade, Tidal Cascade, Sticky Wilds, Galloping Wilds, Frozen Wilds, Split Symbols, etc.)
- Bonus feature badges displayed in game header and PayTable special section
- Animal World Map with 5 regions (Farm, Savanna, Jungle, Mountains, Ocean)
- 45 collectible animals (3 per game) with 4 rarity tiers
- Treasure Chests (10% chance per spin: bronze/silver/gold)
- Mascot Characters per game

### Progressive Jackpots
- 4 jackpot tiers per game (Mini, Minor, Major, Grand) — 60 total jackpots
- Each bet contributes to jackpot pools: Mini 0.5%, Minor 0.3%, Major 0.15%, Grand 0.05%
- Random jackpot trigger on spin (weighted probability by tier)
- Jackpot ticker display in game UI with animated values
- Dramatic jackpot win overlay with coin shower and rolling counter
- Jackpot resets to seed amount after win (Mini: 1K, Minor: 10K, Major: 100K, Grand: 1M)

### Tournaments
- Time-limited competitions with leaderboards
- 3 seeded tournaments: Daily Sprint (free), Weekend Safari (500 entry), Grand Championship (1,000 entry)
- Score accumulates from wins during tournament-eligible spins
- Live leaderboard with player names, scores, biggest wins
- Gold/silver/bronze rank indicators for top 3

### Sound System
- Web Audio API synthesized sounds (no audio files needed)
- Spin ticks, reel stop thuds, win chimes (3 tiers), coin cascades, bonus flourishes
- 5 region-specific ambient background tones (Farm=warm, Savanna=rhythmic, Jungle=tropical, Mountains=windy, Ocean=waves)
- Global mute toggle, per-category volume (SFX, music), localStorage persistence
- Sound toggle in game header and lobby header

### Retention & Bonuses
- Daily bonus: 1,000 free tokens (24hr cooldown)
- Login streak: Day 1=200, Day 2=400, ... Day 7+=2,000 tokens (resets if day missed)
- Comeback bonus: 3,000 tokens if away 3+ days
- Tracking opt-in bonus: One-time 5,000 tokens for opting into app tracking

### Payments & Charity
- Apple Pay and Google Pay via Stripe Payment Request API (native payment sheets on supported devices)
- Card payments via Stripe Checkout redirect (fallback for all browsers)
- Payment method selection modal when mobile wallets are available
- 6 token packages ($0.99–$19.99)
- 10% of net purchases allocated to animal charities
- Direct donation flow via Stripe Checkout (100% to charities)
- Charity impact page with stats, partner charities (ASPCA, WWF, Humane Society, etc.)
- 12 pre-seeded animal rescue stories with categories

### Social Features
- User-to-user messaging with inbox, conversations, unread counts
- Player profiles (display name, avatar emoji, bio)
- Player search for messaging

### Settings
- Notification preferences: daily bonus, tournaments, jackpots, promotions, messages
- Sound controls: mute, master volume, SFX volume, music volume
- Profile editing
- Tracking opt-in toggle

## API Endpoints
- `GET /api/player` - Get/create player for current session
- `PATCH /api/player/profile` - Update display name, avatar emoji, bio
- `GET /api/players/search?q=` - Search players by name
- `GET /api/players/:id` - Get public player profile
- `POST /api/spin` - Spin (integrates jackpot contribution + tournament score update)
- `POST /api/free-spin` - Execute a free spin during bonus round
- `POST /api/create-payment-intent` - Create Stripe PaymentIntent for Apple Pay/Google Pay
- `POST /api/confirm-payment` - Verify PaymentIntent & fulfill tokens (for native mobile payments)
- `POST /api/checkout` - Create Stripe Checkout session for card payment (fallback)
- `GET /api/checkout/verify` - Verify Checkout session & fulfill tokens
- `GET /api/stripe/publishable-key` - Get Stripe publishable key
- `POST /api/daily-bonus` - Claim daily free tokens
- `POST /api/login-streak` - Claim login streak bonus
- `GET /api/comeback-bonus` - Check comeback bonus eligibility
- `POST /api/comeback-bonus` - Claim comeback bonus
- `POST /api/tracking-optin` - Opt in to tracking + claim 5,000 token bonus
- `GET /api/collection` - Get player's collected animal IDs
- `GET /api/chests` - Get player's unopened treasure chests
- `POST /api/chests/:id/open` - Open a chest
- `POST /api/regions/unlock` - Unlock a region
- `GET /api/jackpots` - All jackpots
- `GET /api/jackpots/:gameSlug` - Jackpots for specific game
- `GET /api/tournaments` - Active/upcoming tournaments
- `GET /api/tournaments/:id` - Tournament detail with leaderboard
- `POST /api/tournaments/:id/join` - Join a tournament
- `GET /api/player/tournaments` - Player's tournament entries
- `GET /api/notifications` - Get notification settings
- `PATCH /api/notifications` - Update notification settings
- `GET /api/stories` - Get all animal stories
- `GET /api/stories/:id` - Get single story
- `POST /api/donate` - Create Stripe Checkout for donation
- `GET /api/donate/verify` - Verify donation payment
- `GET /api/charity-stats` - Charity stats
- `POST /api/messages` - Send a message
- `GET /api/messages` - Get inbox messages
- `GET /api/messages/unread-count` - Get unread count
- `GET /api/messages/:playerId` - Get conversation
- `POST /api/messages/:id/read` - Mark message as read

## Database Tables
- `players` - Accounts with tokenBalance, level, stats, unlockedRegions, avatarEmoji, bio, loginStreak, lastLoginDate, comebackBonus, trackingOptIn
- `spin_history` - Record of all spins with results
- `animal_collection` - Collected animals per player
- `treasure_chests` - Earned chests with type, reward, opened status
- `purchase_history` - Stripe purchase records
- `animal_stories` - Pre-seeded rescue stories with categories
- `donations` - Direct donation records
- `messages` - Player-to-player messages
- `jackpots` - Progressive jackpot pools (4 tiers × 15 games)
- `jackpot_wins` - Jackpot win history
- `tournaments` - Tournament definitions with schedule, prizes, entry fees
- `tournament_entries` - Player entries with score, totalSpins, biggestWin
- `notification_settings` - Per-player notification preferences
- `stripe.*` - Managed by stripe-replit-sync — DO NOT modify directly

## Theme
- Dark casino aesthetic with gold primary color
- Montserrat body font, Oxanium display font
- Each game has unique gradient and accent color
- Jackpot tiers: Mini=silver, Minor=green, Major=blue, Grand=gold
