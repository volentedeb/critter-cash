import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Tournament, TournamentEntry, Player } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import tournamentArt from "@assets/tournaments-page.png";
import "./tournaments.css";

/* ── Types ──────────────────────────────────────────────── */
interface LeaderboardEntry extends TournamentEntry {
  playerName: string;
  playerEmoji: string;
  playerLevel: number;
}
interface TournamentDetail {
  tournament: Tournament;
  leaderboard: LeaderboardEntry[];
}
interface PlayerTournamentEntry {
  entry: TournamentEntry;
  tournament: Tournament;
}

/* ── Helpers ────────────────────────────────────────────── */
function fmt(v: number) {
  return new Intl.NumberFormat("en-US").format(v);
}

function useCountdown(endTime: Date | string) {
  const [t, setT] = useState("");
  useEffect(() => {
    const tick = () => {
      const diff = new Date(endTime).getTime() - Date.now();
      if (diff <= 0) { setT("Ended"); return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setT(d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endTime]);
  return t;
}

function statusCls(s: string) {
  if (s === "active")    return "active";
  if (s === "upcoming")  return "soon";
  if (s === "completed") return "ended";
  return "soon";
}
function statusLabel(s: string) {
  if (s === "active")    return "ACTIVE";
  if (s === "upcoming")  return "COMING SOON";
  if (s === "completed") return "ENDED";
  return s.toUpperCase();
}

/* ── Countdown cell ─────────────────────────────────────── */
function TimeCell({ endTime }: { endTime: Date | string }) {
  return <>{useCountdown(endTime)}</>;
}

/* ── Detail Sheet ───────────────────────────────────────── */
function DetailSheet({
  tournamentId,
  onClose,
  player,
  playerTournaments,
}: {
  tournamentId: number;
  onClose: () => void;
  player?: Player;
  playerTournaments: PlayerTournamentEntry[];
}) {
  const { toast } = useToast();

  const { data, isLoading } = useQuery<TournamentDetail>({
    queryKey: ["/api/tournaments", tournamentId],
    refetchInterval: 10000,
  });

  const joinMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/tournaments/${id}/join`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tournaments", tournamentId] });
      queryClient.invalidateQueries({ queryKey: ["/api/player/tournaments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      toast({ title: "🏆 Successfully joined tournament!" });
    },
    onError: (e: Error) => {
      toast({ title: e.message || "Failed to join", variant: "destructive" });
    },
  });

  const isJoined = playerTournaments.some(pt => pt.tournament.id === tournamentId);
  const playerEntry = playerTournaments.find(pt => pt.tournament.id === tournamentId)?.entry;

  return (
    <div className="detail-overlay" onClick={onClose}>
      <div className="detail-sheet" onClick={e => e.stopPropagation()}>
        <div className="sheet-close">
          <button onClick={onClose} aria-label="Close">✕</button>
        </div>

        {isLoading || !data ? (
          <div style={{ textAlign: "center", padding: "24px 0", color: "#aab0c0" }}>
            Loading…
          </div>
        ) : (() => {
          const { tournament, leaderboard } = data;
          const playerRank = playerEntry
            ? leaderboard.findIndex(e => e.playerId === player?.id) + 1
            : null;

          return (
            <>
              <div className={`sheet-status ${statusCls(tournament.status)}`}>
                {statusLabel(tournament.status)}
              </div>
              <div className="sheet-title">{tournament.name}</div>
              <div className="sheet-desc">{tournament.description}</div>

              <div className="sheet-stats">
                <div className="sheet-stat gold-bg">
                  <span className="sheet-stat-label">Prize Pool</span>
                  <div className="sheet-stat-value">🐾 {fmt(tournament.prizePool)}</div>
                </div>
                <div className="sheet-stat">
                  <span className="sheet-stat-label">Entry Fee</span>
                  <div className={`sheet-stat-value ${tournament.entryFee === 0 ? "free" : ""}`}>
                    {tournament.entryFee === 0 ? "FREE" : `🐾 ${fmt(tournament.entryFee)}`}
                  </div>
                </div>
                <div className="sheet-stat">
                  <span className="sheet-stat-label">Players</span>
                  <div className="sheet-stat-value white">{leaderboard.length} / {tournament.maxPlayers}</div>
                </div>
                <div className="sheet-stat">
                  <span className="sheet-stat-label">Time Left</span>
                  <div className="sheet-stat-value white"><TimeCell endTime={tournament.endTime} /></div>
                </div>
              </div>

              {isJoined ? (
                <div className="sheet-joined-badge">
                  ⭐ YOU'RE IN
                  {playerRank ? ` — RANK #${playerRank}` : ""}
                </div>
              ) : (tournament.status === "active" || tournament.status === "upcoming") ? (
                <button
                  className="sheet-join-btn"
                  disabled={joinMutation.isPending}
                  onClick={() => joinMutation.mutate(tournament.id)}
                  data-testid="button-join-tournament"
                >
                  {joinMutation.isPending
                    ? "JOINING…"
                    : tournament.entryFee > 0
                    ? `⚔️ JOIN — 🐾 ${fmt(tournament.entryFee)}`
                    : "⚔️ JOIN TOURNAMENT (FREE)"}
                </button>
              ) : null}

              {leaderboard.length > 0 && (
                <>
                  <div className="sheet-lb-title">👑 LEADERBOARD</div>
                  {leaderboard.slice(0, 8).map((entry, idx) => {
                    const isMe = entry.playerId === player?.id;
                    const rankCls = idx === 0 ? "gold" : idx === 1 ? "silver" : idx === 2 ? "bronze" : "normal";
                    return (
                      <div key={entry.id} className={`sheet-lb-row ${isMe ? "is-me" : ""}`} data-testid={`row-leaderboard-${idx}`}>
                        <div className={`sheet-lb-rank ${rankCls}`}>{idx + 1}</div>
                        <div className="sheet-lb-emoji">{entry.playerEmoji}</div>
                        <div className="sheet-lb-info">
                          <div className="sheet-lb-name">
                            {entry.playerName}
                            {isMe && <span className="you-tag">(YOU)</span>}
                          </div>
                          <div className="sheet-lb-level">Lvl {entry.playerLevel}</div>
                        </div>
                        <div className="sheet-lb-score" data-testid={`text-score-${idx}`}>
                          {fmt(entry.score)}
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );
}

/* ── Main Page ──────────────────────────────────────────── */
export default function TournamentsPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [detailId, setDetailId] = useState<number | null>(null);
  const [joiningIdx, setJoiningIdx] = useState<number | null>(null);

  const { data: player } = useQuery<Player>({ queryKey: ["/api/player"] });
  const { data: tournaments = [] } = useQuery<Tournament[]>({
    queryKey: ["/api/tournaments"],
    refetchInterval: 30000,
  });
  const { data: playerTournaments = [] } = useQuery<PlayerTournamentEntry[]>({
    queryKey: ["/api/player/tournaments"],
  });

  const joinMutation = useMutation({
    mutationFn: async ({ id }: { id: number; idx: number }) => {
      const res = await apiRequest("POST", `/api/tournaments/${id}/join`, {});
      return res.json();
    },
    onSuccess: (_data, { idx }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tournaments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/player/tournaments"] });
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      toast({ title: "🏆 Successfully joined tournament!" });
      setJoiningIdx(null);
    },
    onError: (e: Error, { idx }) => {
      toast({ title: e.message || "Failed to join", variant: "destructive" });
      setJoiningIdx(null);
    },
  });

  const joinedIds = new Set(playerTournaments.map(pt => pt.tournament.id));

  const handleJoin = (idx: number) => {
    const t = tournaments[idx];
    if (!t) { toast({ title: "Tournament not found", variant: "destructive" }); return; }
    if (joinedIds.has(t.id)) {
      setDetailId(t.id);
      return;
    }
    setJoiningIdx(idx);
    joinMutation.mutate({ id: t.id, idx });
  };

  const handleCard = (idx: number) => {
    const t = tournaments[idx];
    if (!t) return;
    setDetailId(t.id);
  };

  const handleMyTab = () => {
    const joined = tournaments.filter(t => joinedIds.has(t.id));
    if (joined.length === 0) {
      toast({ title: "You haven't joined any tournaments yet." });
    } else {
      setDetailId(joined[0].id);
    }
  };

  return (
    <div className="tourney-page">
      <div className="tourney-phone">
        <div className="tourney-screen">
          <img
            src={tournamentArt}
            alt="Jackpots for Paws Tournaments"
            className="tourney-art"
            data-testid="img-tournaments"
          />

          {/* Back to lobby */}
          <button
            className="tourney-hotspot backBtn"
            onClick={() => setLocation("/")}
            aria-label="Back to Lobby"
            data-testid="button-back-lobby"
          />

          {/* Tabs */}
          <button
            className="tourney-hotspot allTab"
            onClick={() => toast({ title: "Showing all tournaments" })}
            aria-label="All Tournaments"
            data-testid="button-tab-all"
          />

          <button
            className="tourney-hotspot myTab"
            onClick={handleMyTab}
            aria-label="My Tournaments"
            data-testid="button-tab-my"
          />

          {/* Card hotspots */}
          <button
            className="tourney-hotspot card1"
            onClick={() => handleCard(0)}
            aria-label={tournaments[0]?.name ?? "Tournament 1"}
            data-testid="button-card-1"
          />
          <button
            className="tourney-hotspot card2"
            onClick={() => handleCard(1)}
            aria-label={tournaments[1]?.name ?? "Tournament 2"}
            data-testid="button-card-2"
          />
          <button
            className="tourney-hotspot card3"
            onClick={() => handleCard(2)}
            aria-label={tournaments[2]?.name ?? "Tournament 3"}
            data-testid="button-card-3"
          />

          {/* Join buttons */}
          <button
            className="tourney-hotspot join1"
            onClick={() => handleJoin(0)}
            aria-label="Join Tournament 1"
            data-testid="button-join-1"
            disabled={joiningIdx === 0}
          />
          {joiningIdx === 0 && (
            <div className="join-pending-overlay" style={{ left: "72%", top: "39.4%", width: "22%", height: "5.7%" }}>
              <span>…</span>
            </div>
          )}

          <button
            className="tourney-hotspot join2"
            onClick={() => handleJoin(1)}
            aria-label="Join Tournament 2"
            data-testid="button-join-2"
            disabled={joiningIdx === 1}
          />
          {joiningIdx === 1 && (
            <div className="join-pending-overlay" style={{ left: "72%", top: "58.8%", width: "22%", height: "5.7%" }}>
              <span>…</span>
            </div>
          )}

          <button
            className="tourney-hotspot join3"
            onClick={() => handleJoin(2)}
            aria-label="Join Tournament 3"
            data-testid="button-join-3"
            disabled={joiningIdx === 2}
          />
          {joiningIdx === 2 && (
            <div className="join-pending-overlay" style={{ left: "72%", top: "78.3%", width: "22%", height: "5.7%" }}>
              <span>…</span>
            </div>
          )}
        </div>
      </div>

      {/* Detail sheet */}
      {detailId !== null && (
        <DetailSheet
          tournamentId={detailId}
          onClose={() => setDetailId(null)}
          player={player}
          playerTournaments={playerTournaments}
        />
      )}
      <BottomNav />
    </div>
  );
}
