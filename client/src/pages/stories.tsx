import { useState } from "react";
import { Link } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useQuery } from "@tanstack/react-query";
import type { AnimalStory } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Heart, ArrowLeft, Sparkles, HandHeart, Filter,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const categories = [
  { id: "all", label: "All Stories", emoji: "📖" },
  { id: "rescue", label: "Rescue", emoji: "🚑" },
  { id: "sanctuary", label: "Sanctuary", emoji: "🏡" },
  { id: "adoption", label: "Adoption", emoji: "💕" },
  { id: "wildlife", label: "Wildlife", emoji: "🌿" },
];

const categoryColors: Record<string, { bg: string; text: string; border: string }> = {
  rescue: { bg: "rgba(239,68,68,0.12)", text: "#EF4444", border: "rgba(239,68,68,0.3)" },
  sanctuary: { bg: "rgba(34,197,94,0.12)", text: "#22C55E", border: "rgba(34,197,94,0.3)" },
  adoption: { bg: "rgba(168,85,247,0.12)", text: "#A855F7", border: "rgba(168,85,247,0.3)" },
  wildlife: { bg: "rgba(59,130,246,0.12)", text: "#3B82F6", border: "rgba(59,130,246,0.3)" },
};

function StoryCard({ story, featured }: { story: AnimalStory; featured?: boolean }) {
  const colors = categoryColors[story.category] || categoryColors.rescue;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`group rounded-lg overflow-hidden ${featured ? "col-span-full" : ""}`}
      style={{
        background: "linear-gradient(135deg, rgba(20,22,35,0.95) 0%, rgba(15,17,28,0.98) 100%)",
        border: `1px solid ${featured ? "rgba(255,215,0,0.2)" : "rgba(255,255,255,0.06)"}`,
      }}
      data-testid={`card-story-${story.id}`}
    >
      <div className={`${featured ? "flex flex-col md:flex-row" : ""}`}>
        <div className={`relative ${featured ? "md:w-1/3" : ""} overflow-hidden`}>
          <img
            src={story.imageUrl}
            alt={story.animalName}
            className={`w-full ${featured ? "h-48 md:h-full" : "h-40"} object-cover transition-transform duration-500 group-hover:scale-110`}
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          {featured && (
            <div
              className="absolute top-3 left-3 px-2 py-1 rounded-sm text-[10px] font-mono font-bold tracking-wider"
              style={{
                background: "rgba(255,215,0,0.2)",
                color: "#FFD700",
                border: "1px solid rgba(255,215,0,0.4)",
              }}
              data-testid={`badge-featured-${story.id}`}
            >
              <Sparkles className="w-3 h-3 inline mr-1" />
              FEATURED
            </div>
          )}
          <div className="absolute bottom-2 left-2">
            <span className="text-2xl">{story.animalEmoji}</span>
          </div>
        </div>

        <div className={`p-4 ${featured ? "md:flex-1 md:p-6" : ""}`}>
          <div className="flex items-start justify-between gap-2 mb-2">
            <div
              className="px-2 py-0.5 rounded-sm text-[10px] font-mono font-bold tracking-wider"
              style={{ background: colors.bg, color: colors.text, border: `1px solid ${colors.border}` }}
            >
              {story.category.toUpperCase()}
            </div>
            <Heart className="w-4 h-4 text-red-400/50 group-hover:text-red-400 transition-colors cursor-pointer" />
          </div>

          <h3
            className={`font-mono ${featured ? "text-xl" : "text-sm"} font-bold tracking-wide text-foreground mb-1`}
            data-testid={`text-story-title-${story.id}`}
          >
            {story.title}
          </h3>

          <p className="text-[11px] text-muted-foreground/70 mb-2">
            {story.animalEmoji} {story.animalName}
          </p>

          <p className={`text-xs text-muted-foreground leading-relaxed ${featured ? "" : "line-clamp-3"} mb-4`}>
            {story.content}
          </p>

          <div className="flex items-center gap-2">
            <Link href={`/charity?story=${story.id}`}>
              <Button
                size="sm"
                className="font-mono text-xs tracking-wider"
                data-testid={`button-donate-story-${story.id}`}
              >
                <HandHeart className="w-3 h-3 mr-1" />
                DONATE
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function Stories() {
  const [activeCategory, setActiveCategory] = useState("all");

  const { data: stories = [], isLoading } = useQuery<AnimalStory[]>({
    queryKey: ["/api/stories"],
  });

  const filteredStories = activeCategory === "all"
    ? stories
    : stories.filter((s) => s.category === activeCategory);

  const featuredStories = filteredStories.filter((s) => s.featured);
  const regularStories = filteredStories.filter((s) => !s.featured);

  return (
    <div className="min-h-screen bg-background">
      <div
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          background: "radial-gradient(ellipse at 50% 0%, rgba(239,68,68,0.06) 0%, transparent 60%)",
        }}
      />

      <header
        className="sticky top-0 z-50 border-b border-border/40"
        style={{ background: "rgba(10,12,20,0.85)", backdropFilter: "blur(12px)" }}
      >
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button size="icon" variant="ghost" data-testid="button-back">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-red-400" />
              <span className="font-mono text-sm font-bold tracking-widest text-foreground">
                ANIMAL STORIES
              </span>
            </div>
          </div>
          <Link href="/charity">
            <Button size="sm" className="font-mono text-xs" data-testid="button-charity">
              <HandHeart className="w-4 h-4 mr-1" />
              CHARITY
            </Button>
          </Link>
        </div>
      </header>

      <div className="relative max-w-5xl mx-auto px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <h1
            className="font-mono text-2xl md:text-4xl font-black tracking-widest mb-2"
            style={{
              background: "linear-gradient(135deg, #FF6B6B 0%, #FF8E8E 50%, #FFB4B4 100%)",
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 0 15px rgba(255,107,107,0.3))",
            }}
          >
            EVERY ANIMAL HAS A STORY
          </h1>
          <p className="text-muted-foreground text-sm">
            Read their stories. Feel the connection. Make a difference.
          </p>
        </motion.div>

        <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md font-mono text-xs tracking-wider whitespace-nowrap transition-all"
              style={{
                background: activeCategory === cat.id
                  ? "rgba(255,215,0,0.15)"
                  : "rgba(255,255,255,0.04)",
                border: `1px solid ${activeCategory === cat.id ? "rgba(255,215,0,0.3)" : "rgba(255,255,255,0.08)"}`,
                color: activeCategory === cat.id ? "#FFD700" : "rgba(255,255,255,0.6)",
              }}
              data-testid={`button-filter-${cat.id}`}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label.toUpperCase()}</span>
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="text-center py-20">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            >
              <Heart className="w-8 h-8 text-red-400/50 mx-auto" />
            </motion.div>
            <p className="text-sm text-muted-foreground mt-3">Loading stories...</p>
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="text-center py-20">
            <Heart className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground">No stories in this category yet</p>
          </div>
        ) : (
          <div className="space-y-6">
            {featuredStories.length > 0 && (
              <div className="grid grid-cols-1 gap-6">
                {featuredStories.map((story) => (
                  <StoryCard key={story.id} story={story} featured />
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {regularStories.map((story) => (
                <StoryCard key={story.id} story={story} />
              ))}
            </div>
          </div>
        )}

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-12 text-center"
        >
          <div
            className="inline-flex flex-col items-center gap-3 px-8 py-6 rounded-lg"
            style={{
              background: "linear-gradient(135deg, rgba(239,68,68,0.06) 0%, rgba(10,15,40,0.3) 100%)",
              border: "1px solid rgba(239,68,68,0.15)",
            }}
          >
            <HandHeart className="w-8 h-8 text-red-400/70" />
            <p className="font-mono text-sm font-bold text-foreground tracking-wider">
              WANT TO HELP?
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              10% of all token purchases go directly to animal charities. You can also make a direct donation.
            </p>
            <Link href="/charity">
              <Button className="font-mono text-xs" data-testid="button-donate-cta">
                <HandHeart className="w-4 h-4 mr-1" />
                VIEW CHARITY IMPACT
              </Button>
            </Link>
          </div>
        </motion.div>
      </div>
      <BottomNav />
    </div>
  );
}
