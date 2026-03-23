import { useState } from "react";
import { useLocation } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Player } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Pencil } from "lucide-react";
import { soundManager } from "@/lib/sounds";
import { AVATARS, getAvatar } from "@/lib/avatars";
import { useCoins } from "@/hooks/use-coins";
import "./ProfilePage.css";

export default function ProfilePage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [pendingAvatar, setPendingAvatar] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [muted, setMuted] = useState(soundManager.isMuted);
  const [coins] = useCoins();

  const { data: player, isLoading } = useQuery<Player>({ queryKey: ["/api/player"] });

  const avatar = getAvatar(player?.avatarEmoji ?? "");

  const profileMutation = useMutation({
    mutationFn: async (body: { displayName?: string; avatarEmoji?: string; bio?: string }) => {
      const currentAvatar = AVATARS.find(a => a.id === player?.avatarEmoji)?.id ?? "";
      const res = await apiRequest("PATCH", "/api/player/profile", {
        displayName: body.displayName ?? player?.displayName ?? "Guest",
        avatarEmoji: body.avatarEmoji ?? currentAvatar,
        bio: body.bio ?? player?.bio ?? "",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Save failed");
      }
      return res.json();
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(["/api/player"], data);
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      if (variables.avatarEmoji) toast({ title: "Avatar saved! 🐾", description: "Your animal buddy has been updated." });
      if (variables.displayName) toast({ title: "Name saved!", description: `Your name is now ${variables.displayName}.` });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/logout", {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      setLocation("/");
    },
  });

  const openAvatarPicker = () => {
    const validId = AVATARS.find(a => a.id === player?.avatarEmoji)?.id ?? AVATARS[0].id;
    setPendingAvatar(validId);
    setShowAvatarPicker(true);
  };

  const saveAvatar = () => {
    const validSelection = AVATARS.find(a => a.id === pendingAvatar);
    if (validSelection) {
      profileMutation.mutate({ avatarEmoji: validSelection.id });
    }
    setShowAvatarPicker(false);
  };

  const saveName = () => {
    const trimmed = nameInput.trim().slice(0, 20);
    if (trimmed) profileMutation.mutate({ displayName: trimmed });
    setEditingName(false);
  };

  const toggleMute = () => {
    const next = soundManager.toggleMute();
    setMuted(next);
  };

  const level = player?.level ?? 1;
  const spins = player?.totalSpins ?? 0;
  const xpProgress = (spins % 50) / 50;
  const isGuest = !player?.email;

  if (isLoading) {
    return (
      <div className="profile-page" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <div style={{ fontSize: 40 }}>🐾</div>
      </div>
    );
  }

  return (
    <div className="profile-page">
      {/* HEADER BAR */}
      <div className="profile-header-bar">
        <button className="profile-back" onClick={() => setLocation("/")} data-testid="button-profile-back">
          <ArrowLeft size={16} /> Lobby
        </button>
        <div className="profile-title">Profile</div>
        <div style={{ width: 60 }} />
      </div>

      {/* HERO CARD */}
      <div className="profile-hero">
        <div className="profile-hero-inner">
          <div className="profile-avatar-wrap">
            <div
              className="profile-avatar-circle"
              style={{ background: avatar.bg }}
              onClick={openAvatarPicker}
              data-testid="button-avatar"
            >
              {avatar.emoji}
            </div>
            <div
              className="profile-avatar-edit"
              onClick={openAvatarPicker}
            >
              ✏️
            </div>
          </div>

          <div className="profile-info">
            <div className="profile-id">ID #{player?.id?.toString().padStart(6, "0")}</div>

            <div style={{ fontSize: 10, color: "rgba(255,247,232,.35)", letterSpacing: 1, textTransform: "uppercase", marginBottom: 2 }}>Username</div>
            {editingName ? (
              <div className="profile-name-edit-row">
                <input
                  className="profile-name-input"
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && saveName()}
                  maxLength={20}
                  autoFocus
                  data-testid="input-username"
                />
                <button className="profile-name-save" onClick={saveName} data-testid="button-save-name">Save</button>
              </div>
            ) : (
              <div className="profile-name-row">
                <div className="profile-name" data-testid="text-username">{player?.displayName}</div>
                <button
                  className="profile-name-edit-btn"
                  onClick={() => { setNameInput(player?.displayName ?? ""); setEditingName(true); }}
                  data-testid="button-edit-name"
                >
                  <Pencil size={11} style={{ marginRight: 4, display: "inline" }} />Edit
                </button>
              </div>
            )}

            <span className={`profile-badge${player?.email ? " verified" : ""}`}>
              {player?.email ? "✓ Verified" : "Guest"}
            </span>

            <div className="profile-level-row">
              <span>Lvl {level}</span>
              <div className="profile-level-bar">
                <div className="profile-level-fill" style={{ width: `${xpProgress * 100}%` }} />
              </div>
              <span>{spins % 50}/50 XP</span>
            </div>
          </div>
        </div>
      </div>

      {/* STATS */}
      <div className="profile-balance">
        <div className="profile-stat-box">
          <div className="profile-stat-label">🐾 Tokens</div>
          <div className="profile-stat-value">{coins.toLocaleString()}</div>
        </div>
        <div className="profile-stat-box">
          <div className="profile-stat-label">🎰 Total Spins</div>
          <div className="profile-stat-value">{spins.toLocaleString()}</div>
        </div>
        <div className="profile-stat-box">
          <div className="profile-stat-label">🏆 Level</div>
          <div className="profile-stat-value green">{level}</div>
        </div>
      </div>

      {/* REGISTER BANNER (guests only) */}
      {isGuest && (
        <button
          className="profile-register-banner"
          onClick={() => setLocation("/auth")}
          data-testid="button-register-banner"
        >
          <span style={{ fontSize: 28 }}>🔐</span>
          <div className="profile-register-text">
            <div className="profile-register-title">Save Your Progress</div>
            <div className="profile-register-sub">Create an account to keep your coins &amp; level</div>
          </div>
          <span style={{ color: "#ffd56b" }}>→</span>
        </button>
      )}

      {/* SETTINGS */}
      <div className="profile-section">
        <div className="profile-section-title">Settings</div>

        <div className="profile-menu-toggle">
          <span className="menu-icon">🔊</span>
          <span className="profile-menu-toggle-label">Sound Effects</span>
          <button
            className={`profile-toggle-switch${muted ? "" : " on"}`}
            onClick={toggleMute}
            data-testid="toggle-sound"
          >
            <div className="profile-toggle-knob" />
          </button>
        </div>
      </div>

      {/* LINKS */}
      <div className="profile-section">
        <div className="profile-section-title">Info</div>

        <button
          className="profile-menu-item"
          onClick={() => { sessionStorage.setItem("jfp_scroll", "partners"); setLocation("/charity"); }}
          data-testid="link-charity"
        >
          <span className="menu-icon">❤️</span>
          <span className="menu-label">Our Charity Partners</span>
          <span className="menu-arrow">›</span>
        </button>

        <button className="profile-menu-item" onClick={() => setLocation("/charity")} data-testid="link-impact">
          <span className="menu-icon">🌍</span>
          <span className="menu-label">Impact &amp; Donations</span>
          <span className="menu-arrow">›</span>
        </button>

        <button className="profile-menu-item" onClick={() => setLocation("/shop")} data-testid="link-shop">
          <span className="menu-icon">🛒</span>
          <span className="menu-label">Get More Tokens</span>
          <span className="menu-arrow">›</span>
        </button>
      </div>

      {/* ACCOUNT */}
      <div className="profile-section">
        <div className="profile-section-title">Account</div>

        {player?.email ? (
          <div className="profile-menu-item" style={{ cursor: "default" }}>
            <span className="menu-icon">📧</span>
            <span className="menu-label">{player.email}</span>
          </div>
        ) : (
          <button className="profile-menu-item" onClick={() => setLocation("/auth")} data-testid="button-link-email">
            <span className="menu-icon">📧</span>
            <span className="menu-label">Link Email to Save Progress</span>
            <span className="menu-arrow">›</span>
          </button>
        )}

        <button
          className="profile-menu-item destructive"
          onClick={() => logoutMutation.mutate()}
          disabled={logoutMutation.isPending}
          data-testid="button-logout"
        >
          <span className="menu-icon">🚪</span>
          <span className="menu-label">{logoutMutation.isPending ? "Signing out…" : "Sign Out"}</span>
        </button>
      </div>

      {/* AVATAR PICKER SHEET */}
      {showAvatarPicker && (
        <div className="avatar-picker-overlay" onClick={() => setShowAvatarPicker(false)}>
          <div className="avatar-picker-sheet" onClick={e => e.stopPropagation()}>
            <div className="avatar-picker-title">Choose Your Animal</div>
            <div className="avatar-grid">
              {AVATARS.map(av => (
                <button
                  key={av.id}
                  className={`avatar-option${pendingAvatar === av.id ? " selected" : ""}`}
                  onClick={() => setPendingAvatar(av.id)}
                  data-testid={`avatar-option-${av.id}`}
                >
                  <div className="avatar-emoji-circle" style={{ background: av.bg }}>
                    {av.emoji}
                  </div>
                  <span className="avatar-name">{av.name}</span>
                </button>
              ))}
            </div>
            <button className="avatar-picker-confirm" onClick={saveAvatar} data-testid="button-confirm-avatar">
              Save Avatar
            </button>
          </div>
        </div>
      )}
      <BottomNav />
    </div>
  );
}
