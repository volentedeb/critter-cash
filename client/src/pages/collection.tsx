import { useState } from "react";
import { useLocation } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useQuery } from "@tanstack/react-query";
import { COLLECTIBLE_ANIMALS, REGIONS, SLOT_GAMES, type CollectibleAnimal, type Region } from "@shared/gameConfig";
import type { Player } from "@shared/schema";
import heroImg from "@assets/image_1773696108508.png";
import { useCoins } from "@/hooks/use-coins";
import "./collection.css";

const RARITY_META: Record<string, { label: string; cls: string; dot: string }> = {
  common:    { label: "Common",    cls: "rarity-common",    dot: "#9ca3af" },
  uncommon:  { label: "Uncommon",  cls: "rarity-uncommon",  dot: "#4ade80" },
  rare:      { label: "Rare",      cls: "rarity-rare",      dot: "#60a5fa" },
  legendary: { label: "Legendary", cls: "rarity-legendary", dot: "#fbbf24" },
};

const GAME_EMOJI: Record<string, string> = {
  "playful-puppies": "🐶",
  "cool-cats":       "🐱",
  "chicken-coop":    "🐔",
  "happy-cows":      "🐄",
  "wild-horses":     "🐎",
  "lion-kingdom":    "🦁",
  "safari-adventure":"🦒",
  "snake-charmer":   "🐍",
  "spider-web":      "🕷️",
  "panda-paradise":  "🐼",
  "outback-adventure":"🦘",
  "alaska-wild":     "🐻",
  "galapagos-islands":"🐢",
  "hawaii-reef":     "🐠",
  "antarctic-expedition":"🐧",
};

const CARD_BG: Record<string, string> = {
  "playful-puppies": "linear-gradient(135deg, #4a2a0a 0%, #2a1506 100%)",
  "cool-cats":       "linear-gradient(135deg, #2a1545 0%, #180d2a 100%)",
  "chicken-coop":    "linear-gradient(135deg, #4a3a0a 0%, #2a2006 100%)",
  "happy-cows":      "linear-gradient(135deg, #0a3a14 0%, #062010 100%)",
  "wild-horses":     "linear-gradient(135deg, #3a1a0a 0%, #200e06 100%)",
  "lion-kingdom":    "linear-gradient(135deg, #4a3a00 0%, #2a2000 100%)",
  "safari-adventure":"linear-gradient(135deg, #3a2a0a 0%, #201806 100%)",
  "galapagos-islands":"linear-gradient(135deg, #0a2a3a 0%, #061820 100%)",
  "hawaii-reef":     "linear-gradient(135deg, #0a2040 0%, #061228 100%)",
  "antarctic-expedition":"linear-gradient(135deg, #0a1e30 0%, #060e1c 100%)",
};

const MILESTONES = [
  { pct: 0.05, emoji: "💰", size: "sm", label: "5%" },
  { pct: 0.15, emoji: "📦", size: "sm", label: "15%" },
  { pct: 0.30, emoji: "🎁", size: "",   label: "30%" },
  { pct: 0.50, emoji: "🏺", size: "",   label: "50%" },
  { pct: 0.75, emoji: "🎀", size: "lg", label: "75%" },
  { pct: 1.00, emoji: "👑", size: "xl", label: "100%" },
];

function AnimalCard({ animal, isCollected }: { animal: CollectibleAnimal; isCollected: boolean }) {
  const rarity = RARITY_META[animal.rarity] ?? RARITY_META.common;
  const game = SLOT_GAMES.find(g => g.slug === animal.gameSlug);
  const bg = CARD_BG[animal.gameSlug] ?? "linear-gradient(135deg, #2a1a06 0%, #160e04 100%)";

  return (
    <div
      className={`col-card ${isCollected ? rarity.cls : "locked"}`}
      data-testid={`card-animal-${animal.id}`}
    >
      <div
        className={`col-card-img ${isCollected ? "" : "locked"}`}
        style={{ background: isCollected ? bg : undefined }}
      >
        <span style={{ filter: isCollected ? `drop-shadow(0 2px 8px rgba(0,0,0,0.5))` : undefined }}>
          {animal.emoji}
        </span>
        {!isCollected && <div className="col-card-img-question">?</div>}
      </div>
      <div className="col-card-info">
        <div
          className={`col-card-name ${isCollected ? "" : "locked"}`}
          data-testid={`text-animal-name-${animal.id}`}
        >
          {isCollected ? animal.name : "???"}
        </div>
        {game && (
          <div className="col-card-source">
            {GAME_EMOJI[animal.gameSlug] ?? "🎰"} {game.name}
          </div>
        )}
        <span
          className={`col-card-rarity ${rarity.cls}`}
          data-testid={`badge-rarity-${animal.id}`}
        >
          {rarity.label}
        </span>
      </div>
    </div>
  );
}

export default function Collection() {
  const [, setLocation] = useLocation();
  const [activeRegion, setActiveRegion] = useState<string>("all");
  const [coins] = useCoins();

  const { data: player, isLoading: playerLoading } = useQuery<Player>({
    queryKey: ["/api/player"],
  });

  const { data: collectedIds = [], isLoading: collectionLoading } = useQuery<string[]>({
    queryKey: ["/api/collection"],
  });

  const isLoading = playerLoading || collectionLoading;
  const collectedSet = new Set(collectedIds);
  const totalAnimals = COLLECTIBLE_ANIMALS.length;
  const collectedCount = collectedIds.length;
  const progressPct = totalAnimals > 0 ? (collectedCount / totalAnimals) * 100 : 0;

  const regionTabs = [
    { slug: "all", name: "All", emoji: "🌍" },
    ...REGIONS.map(r => ({ slug: r.slug, name: r.name, emoji: r.emoji })),
  ];

  const visibleRegions: Region[] =
    activeRegion === "all"
      ? REGIONS
      : REGIONS.filter(r => r.slug === activeRegion);

  return (
    <div className="col-page">
      {/* TOP BAR */}
      <header className="col-topbar">
        <button
          className="col-back-btn"
          data-testid="button-back-lobby"
          onClick={() => setLocation("/")}
        >
          ← Lobby
        </button>
        <span className="col-topbar-title">Animal Collection</span>
        <div className="col-coin-pill" data-testid="text-balance">
          🐾 {isLoading ? "---" : coins.toLocaleString()}
        </div>
      </header>

      {/* HERO */}
      <section className="col-hero">
        <img src={heroImg} alt="Animal Collection" className="col-hero-img" />
        <div className="col-hero-vignette" />
        <div className="col-hero-title">
          <h1>Animal Collection</h1>
          <p>Collect them all — one spin at a time</p>
        </div>
      </section>

      {/* PROGRESS */}
      <div className="col-progress-wrap">
        <div className="col-progress-label">
          <span>🐾 Collection Progress</span>
          <strong data-testid="text-collection-progress">
            {collectedCount} / {totalAnimals} Animals
          </strong>
        </div>
        <div className="col-progress-track">
          <div
            className="col-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="col-paws">
          {"🐾".repeat(Math.min(10, Math.round(progressPct / 10)))}
          {"·".repeat(Math.max(0, 10 - Math.round(progressPct / 10)))}
        </div>
      </div>

      {/* RARITY LEGEND */}
      <div className="col-legend" data-testid="rarity-legend">
        {Object.entries(RARITY_META).map(([key, m]) => (
          <div key={key} className="col-legend-item">
            <div className="col-legend-dot" style={{ background: m.dot }} />
            <span style={{ color: m.dot }}>{m.label}</span>
          </div>
        ))}
      </div>

      {/* REGION TABS */}
      <div className="col-tabs" data-testid="region-tabs">
        {regionTabs.map(tab => {
          const animals =
            tab.slug === "all"
              ? COLLECTIBLE_ANIMALS
              : COLLECTIBLE_ANIMALS.filter(a => {
                  const r = REGIONS.find(r => r.gameSlugs.includes(a.gameSlug));
                  return r?.slug === tab.slug;
                });
          const cnt = animals.filter(a => collectedSet.has(a.id)).length;
          return (
            <button
              key={tab.slug}
              data-testid={`tab-region-${tab.slug}`}
              className={`col-tab${activeRegion === tab.slug ? " active" : ""}`}
              onClick={() => setActiveRegion(tab.slug)}
            >
              {tab.emoji} {tab.name}
              <span style={{ opacity: 0.55, marginLeft: 5, fontSize: 10 }}>
                {cnt}/{animals.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* ANIMAL SECTIONS */}
      {isLoading ? (
        <div className="col-loading-grid">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="col-skeleton" />
          ))}
        </div>
      ) : (
        visibleRegions.map(region => {
          const regionAnimals = COLLECTIBLE_ANIMALS.filter(a =>
            region.gameSlugs.includes(a.gameSlug)
          );
          if (regionAnimals.length === 0) return null;
          const regionCollected = regionAnimals.filter(a => collectedSet.has(a.id)).length;
          const isComplete = regionCollected === regionAnimals.length;

          const sourceGames = region.gameSlugs
            .map(slug => SLOT_GAMES.find(g => g.slug === slug))
            .filter(Boolean);

          return (
            <div key={region.slug} className="col-section">
              <div className="col-section-header">
                <div className="col-section-left">
                  <span className="col-section-icon">{region.emoji}</span>
                  <div>
                    <div
                      className="col-section-name"
                      data-testid={`text-region-${region.slug}`}
                    >
                      {region.name} Animals
                    </div>
                    <div className="col-section-source">
                      From {sourceGames.map(g => g!.name).join(", ")}
                    </div>
                  </div>
                </div>
                <span className={`col-section-count${isComplete ? " complete" : ""}`}>
                  {regionCollected}/{regionAnimals.length} collected
                </span>
              </div>

              <div className="col-section-body">
                <div className="col-section-games">
                  {sourceGames.map(g => (
                    <span key={g!.slug}>
                      {GAME_EMOJI[g!.slug] ?? "🎰"} {g!.name}
                    </span>
                  ))}
                </div>
                <div className="col-cards-grid">
                  {regionAnimals.map(animal => (
                    <AnimalCard
                      key={animal.id}
                      animal={animal}
                      isCollected={collectedSet.has(animal.id)}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })
      )}

      {/* MILESTONE REWARDS */}
      <div className="col-milestones">
        <div className="col-milestones-title">🏆 Collection Milestones</div>
        <div className="col-milestones-row">
          {MILESTONES.map(m => {
            const reached = collectedCount / totalAnimals >= m.pct;
            return (
              <div
                key={m.label}
                className={`col-milestone${reached ? " reached" : ""}`}
                data-testid={`milestone-${m.label}`}
              >
                <span className={`col-milestone-chest ${m.size}`}>{m.emoji}</span>
                <span className="col-milestone-amt">{m.label}</span>
                {reached && <span className="col-milestone-check">✓</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* COMING SOON */}
      <div className="col-coming-soon">
        <p>✨ More Animals Coming Soon! ✨</p>
      </div>
      <BottomNav />
    </div>
  );
}
