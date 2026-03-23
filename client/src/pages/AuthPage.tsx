import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import { readCoins } from "@/hooks/use-coins";
import type { Player } from "@shared/schema";
import "./AuthPage.css";

type Tab = "login" | "register";

function formatCoins(n: number) {
  return new Intl.NumberFormat("en-US").format(n);
}

export default function AuthPage() {
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<Tab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { data: player } = useQuery<Player>({ queryKey: ["/api/player"] });
  const isGuest = player && !player.email && !player.googleId;
  const guestCoins = readCoins();

  // Pre-select register tab if URL says ?tab=register
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "register") {
      setTab("register");
    }
  }, []);

  const submit = async () => {
    setError("");
    if (!email.trim() || !password.trim()) { setError("Please fill in all fields"); return; }
    setLoading(true);
    try {
      const res = await apiRequest("POST", `/api/auth/${tab}`, { email: email.trim(), password });
      const data = await res.json();
      if (!res.ok) { setError(data.message || "Something went wrong"); return; }
      queryClient.invalidateQueries({ queryKey: ["/api/player"] });
      setLocation("/profile");
    } catch {
      setError("Network error, please try again");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = () => {
    window.location.href = "/api/auth/google";
  };

  return (
    <div className="auth-page">
      <div className="auth-logo">
        <div className="auth-logo-title">CRITTER CASH</div>
        <div className="auth-logo-sub">Casino for a Cause</div>
        <div className="auth-mascots">🐷 🐶 🐱</div>
      </div>

      {isGuest && tab === "register" && guestCoins > 0 && (
        <div className="auth-coins-banner" data-testid="text-coins-preserved-banner">
          <span className="auth-coins-banner-icon">🪙</span>
          <span>
            Your <strong>{formatCoins(guestCoins)} tokens</strong> will be saved to your new account!
          </span>
        </div>
      )}

      <div className="auth-card">
        <div className="auth-tabs">
          <button
            className={`auth-tab${tab === "login" ? " active" : ""}`}
            onClick={() => { setTab("login"); setError(""); }}
            data-testid="tab-login"
          >
            Sign In
          </button>
          <button
            className={`auth-tab${tab === "register" ? " active" : ""}`}
            onClick={() => { setTab("register"); setError(""); }}
            data-testid="tab-register"
          >
            Create Account
          </button>
        </div>

        <div className="auth-field">
          <label className="auth-label">Email</label>
          <input
            className="auth-input"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === "Enter" && submit()}
            data-testid="input-email"
          />
        </div>

        <div className="auth-field">
          <label className="auth-label">Password</label>
          <input
            className="auth-input"
            type="password"
            placeholder={tab === "register" ? "Min 6 characters" : "Your password"}
            value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === "Enter" && submit()}
            data-testid="input-password"
          />
        </div>

        <button
          className="auth-submit"
          onClick={submit}
          disabled={loading}
          data-testid="button-auth-submit"
        >
          {loading ? "Please wait…" : tab === "login" ? "Sign In" : "Create Account"}
        </button>

        {error && <div className="auth-error" data-testid="text-auth-error">{error}</div>}

        <div className="auth-divider">or</div>

        <button
          className="auth-social-btn"
          onClick={handleGoogle}
          data-testid="button-google"
        >
          <span className="auth-social-icon">🔵</span>
          Continue with Google
        </button>

        <button className="auth-social-btn" disabled data-testid="button-apple">
          <span className="auth-social-icon">🍎</span>
          Continue with Apple
          <span style={{ fontSize: 11, opacity: 0.5, marginLeft: 4 }}>(coming soon)</span>
        </button>

        <div className="auth-guest">
          <button
            className="auth-guest-btn"
            onClick={() => setLocation("/")}
            data-testid="button-play-as-guest"
          >
            Continue as guest
          </button>
        </div>
      </div>
    </div>
  );
}
