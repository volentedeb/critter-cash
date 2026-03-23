import { useState, useCallback } from "react";
import { Link } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Player, NotificationSettings } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, Bell, Volume2, VolumeX, User,
  Shield, Trophy, Coins, Gift, MessageCircle,
  Save,
} from "lucide-react";
import { motion } from "framer-motion";
import { soundManager } from "@/lib/sounds";

export default function SettingsPage() {
  const { toast } = useToast();

  const { data: player, isLoading: playerLoading } = useQuery<Player>({
    queryKey: ["/api/player"],
  });

  const { data: notifSettings, isLoading: notifLoading } = useQuery<NotificationSettings>({
    queryKey: ["/api/notifications"],
  });

  const [isMuted, setIsMuted] = useState(soundManager.isMuted);
  const [masterVol, setMasterVol] = useState(soundManager.masterVolume);
  const [sfxVol, setSfxVol] = useState(soundManager.sfxVolume);
  const [musicVol, setMusicVol] = useState(soundManager.musicVolume);

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileInitialized, setProfileInitialized] = useState(false);

  if (!profileInitialized && player) {
    setDisplayName(player.displayName || "");
    setBio(player.bio || "");
    setProfileInitialized(true);
  }

  const trackingMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tracking-optin");
      return res.json();
    },
    onSuccess: (data: { alreadyOptedIn: boolean; bonusAwarded: number }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      if (!data.alreadyOptedIn) {
        toast({ title: "Tracking Enabled", description: `You received ${data.bonusAwarded.toLocaleString()} bonus tokens!` });
      } else {
        toast({ title: "Tracking Updated" });
      }
    },
    onError: () => {
      toast({ title: "Error", variant: "destructive" });
    },
  });

  const notifMutation = useMutation({
    mutationFn: async (settings: Partial<NotificationSettings>) => {
      const res = await apiRequest("PATCH", "/api/notifications", settings);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      toast({ title: "Settings updated" });
    },
    onError: () => {
      toast({ title: "Failed to update settings", variant: "destructive" });
    },
  });

  const profileMutation = useMutation({
    mutationFn: async (data: { displayName: string; bio: string }) => {
      const res = await apiRequest("PATCH", "/api/player/profile", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      setProfileDirty(false);
      toast({ title: "Profile updated" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update profile", description: error.message, variant: "destructive" });
    },
  });

  const handleToggleMute = useCallback(() => {
    soundManager.init();
    const muted = soundManager.toggleMute();
    setIsMuted(muted);
  }, []);

  const handleMasterVolume = useCallback((val: number[]) => {
    soundManager.init();
    soundManager.setMasterVolume(val[0]);
    setMasterVol(val[0]);
  }, []);

  const handleSfxVolume = useCallback((val: number[]) => {
    soundManager.init();
    soundManager.setSfxVolume(val[0]);
    setSfxVol(val[0]);
  }, []);

  const handleMusicVolume = useCallback((val: number[]) => {
    soundManager.init();
    soundManager.setMusicVolume(val[0]);
    setMusicVol(val[0]);
  }, []);

  const handleNotifToggle = useCallback((key: string, value: boolean) => {
    notifMutation.mutate({ [key]: value });
  }, [notifMutation]);

  const handleSaveProfile = useCallback(() => {
    profileMutation.mutate({ displayName: displayName.trim(), bio: bio.trim() });
  }, [displayName, bio, profileMutation]);

  const notifToggles = [
    { key: "dailyBonus", label: "Daily Bonus Reminders", description: "Get reminded to claim your daily bonus", icon: Gift },
    { key: "tournaments", label: "Tournament Alerts", description: "Notifications about tournament starts and results", icon: Trophy },
    { key: "jackpots", label: "Jackpot Wins", description: "Alerts when jackpots are won", icon: Coins },
    { key: "promotions", label: "Promotions", description: "Special offers and promotional events", icon: Bell },
    { key: "messages", label: "Messages", description: "New message notifications from other players", icon: MessageCircle },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div
        className="absolute inset-0 pointer-events-none opacity-30"
        style={{
          background: "radial-gradient(ellipse at 50% 0%, rgba(212,175,55,0.08) 0%, transparent 60%)",
        }}
      />

      <header
        className="sticky top-0 z-50 border-b border-border/40"
        style={{ background: "rgba(10,12,20,0.85)", backdropFilter: "blur(12px)" }}
      >
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button size="icon" variant="ghost" data-testid="button-back-to-lobby">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <h1 className="font-mono text-sm font-bold tracking-widest text-foreground">SETTINGS</h1>
          </div>
        </div>
      </header>

      <div className="relative max-w-3xl mx-auto px-4 py-8 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          data-testid="section-profile"
        >
          <div className="flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-primary" />
            <h2 className="font-mono text-sm font-bold tracking-widest text-foreground">PROFILE</h2>
          </div>
          <div
            className="rounded-md p-5 space-y-4"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div>
              <label className="text-xs text-muted-foreground font-mono tracking-wider block mb-1.5">
                DISPLAY NAME
              </label>
              <Input
                data-testid="input-display-name"
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setProfileDirty(true);
                }}
                maxLength={30}
                placeholder="Enter display name"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-mono tracking-wider block mb-1.5">
                BIO
              </label>
              <Textarea
                data-testid="input-bio"
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value);
                  setProfileDirty(true);
                }}
                maxLength={200}
                placeholder="Tell us about yourself"
                className="resize-none"
                rows={3}
              />
              <p className="text-[10px] text-muted-foreground/50 mt-1 text-right">{bio.length}/200</p>
            </div>
            {profileDirty && (
              <Button
                data-testid="button-save-profile"
                onClick={handleSaveProfile}
                disabled={profileMutation.isPending || !displayName.trim()}
                size="sm"
              >
                <Save className="w-3.5 h-3.5 mr-1.5" />
                {profileMutation.isPending ? "Saving..." : "Save Profile"}
              </Button>
            )}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          data-testid="section-sound"
        >
          <div className="flex items-center gap-2 mb-4">
            <Volume2 className="w-4 h-4 text-primary" />
            <h2 className="font-mono text-sm font-bold tracking-widest text-foreground">SOUND</h2>
          </div>
          <div
            className="rounded-md p-5 space-y-5"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-muted-foreground" />
                ) : (
                  <Volume2 className="w-4 h-4 text-foreground" />
                )}
                <span className="text-sm text-foreground font-mono" data-testid="text-mute-label">
                  {isMuted ? "Sound Off" : "Sound On"}
                </span>
              </div>
              <Switch
                data-testid="switch-mute"
                checked={!isMuted}
                onCheckedChange={() => handleToggleMute()}
              />
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-muted-foreground font-mono tracking-wider">MASTER VOLUME</span>
                  <span className="text-xs text-muted-foreground font-mono" data-testid="text-master-volume">
                    {Math.round(masterVol * 100)}%
                  </span>
                </div>
                <Slider
                  data-testid="slider-master-volume"
                  value={[masterVol]}
                  onValueChange={handleMasterVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={isMuted}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-muted-foreground font-mono tracking-wider">SFX VOLUME</span>
                  <span className="text-xs text-muted-foreground font-mono" data-testid="text-sfx-volume">
                    {Math.round(sfxVol * 100)}%
                  </span>
                </div>
                <Slider
                  data-testid="slider-sfx-volume"
                  value={[sfxVol]}
                  onValueChange={handleSfxVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={isMuted}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-muted-foreground font-mono tracking-wider">MUSIC VOLUME</span>
                  <span className="text-xs text-muted-foreground font-mono" data-testid="text-music-volume">
                    {Math.round(musicVol * 100)}%
                  </span>
                </div>
                <Slider
                  data-testid="slider-music-volume"
                  value={[musicVol]}
                  onValueChange={handleMusicVolume}
                  min={0}
                  max={1}
                  step={0.01}
                  disabled={isMuted}
                />
              </div>
            </div>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          data-testid="section-notifications"
        >
          <div className="flex items-center gap-2 mb-4">
            <Bell className="w-4 h-4 text-primary" />
            <h2 className="font-mono text-sm font-bold tracking-widest text-foreground">NOTIFICATIONS</h2>
          </div>
          <div
            className="rounded-md p-5 space-y-1"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            {notifLoading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">Loading...</div>
            ) : (
              notifToggles.map((toggle) => {
                const IconComp = toggle.icon;
                const currentValue = notifSettings ? (notifSettings as any)[toggle.key] ?? true : true;
                return (
                  <div
                    key={toggle.key}
                    className="flex items-center justify-between gap-4 py-3"
                    data-testid={`row-notif-${toggle.key}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <IconComp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm text-foreground">{toggle.label}</p>
                        <p className="text-[11px] text-muted-foreground/60">{toggle.description}</p>
                      </div>
                    </div>
                    <Switch
                      data-testid={`switch-notif-${toggle.key}`}
                      checked={currentValue}
                      onCheckedChange={(checked) => handleNotifToggle(toggle.key, checked)}
                      disabled={notifMutation.isPending}
                    />
                  </div>
                );
              })
            )}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
          data-testid="section-tracking"
        >
          <div className="flex items-center gap-2 mb-4">
            <Shield className="w-4 h-4 text-primary" />
            <h2 className="font-mono text-sm font-bold tracking-widest text-foreground">APP TRACKING</h2>
          </div>
          <div
            className="rounded-md p-5"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm text-foreground">Allow App Tracking</p>
                <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                  Help us improve the app by sharing anonymous usage data. This data is used solely to enhance your experience.
                </p>
              </div>
              <Switch
                data-testid="switch-tracking"
                checked={player?.trackingOptIn ?? false}
                onCheckedChange={() => {
                  if (!player?.trackingOptIn) {
                    trackingMutation.mutate();
                  }
                }}
                disabled={trackingMutation.isPending || player?.trackingOptIn === true}
              />
            </div>
          </div>
        </motion.section>
      </div>
      <BottomNav />
    </div>
  );
}
