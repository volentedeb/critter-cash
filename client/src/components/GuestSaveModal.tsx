import { useEffect, useState, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import type { Player } from "@shared/schema";
import { readCoins } from "@/hooks/use-coins";

const SESSION_KEY = "jfp_guest_save_shown";
const MIN_COINS_TO_PROMPT = 12000;

export function GuestSaveModal() {
  const { data: player } = useQuery<Player>({ queryKey: ["/api/player"] });
  const [, setLocation] = useLocation();
  const [visible, setVisible] = useState(false);

  const isGuest = player !== undefined && !player?.email && !player?.googleId;
  const coins = readCoins();
  const shouldPrompt = isGuest && coins >= MIN_COINS_TO_PROMPT;

  const showModal = useCallback(() => {
    if (!shouldPrompt) return;
    if (sessionStorage.getItem(SESSION_KEY)) return;
    setVisible(true);
  }, [shouldPrompt]);

  const dismiss = () => {
    sessionStorage.setItem(SESSION_KEY, "1");
    setVisible(false);
  };

  const goRegister = () => {
    sessionStorage.setItem(SESSION_KEY, "1");
    setVisible(false);
    setLocation("/auth?tab=register");
  };

  // Trigger when the user switches away (mobile home button / tab switch)
  useEffect(() => {
    if (!shouldPrompt) return;
    let triggered = false;

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        triggered = true;
      } else if (document.visibilityState === "visible" && triggered) {
        triggered = false;
        showModal();
      }
    };
    const handlePageHide = () => { triggered = true; };
    const handlePageShow = () => {
      if (triggered) { triggered = false; showModal(); }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [shouldPrompt, showModal]);

  // Show proactively once (after a delay) when coins qualify this session
  useEffect(() => {
    if (!shouldPrompt) return;
    if (sessionStorage.getItem(SESSION_KEY)) return;
    const t = setTimeout(showModal, 8000);
    return () => clearTimeout(t);
  }, [shouldPrompt, showModal]);

  if (!visible) return null;

  return (
    <>
      <style>{`
        .gsm-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.82);
          z-index: 99999;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          animation: gsm-fade 0.2s ease;
        }
        @keyframes gsm-fade {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        .gsm-frame {
          position: relative;
          width: 100%;
          max-width: 340px;
          border-radius: 20px;
          overflow: hidden;
          box-shadow: 0 0 0 3px #8b5e1a, 0 12px 60px rgba(0,0,0,0.95);
          animation: gsm-pop 0.32s cubic-bezier(0.34,1.56,0.64,1);
        }
        @keyframes gsm-pop {
          from { transform: scale(0.82); opacity: 0; }
          to   { transform: scale(1);    opacity: 1; }
        }
        .gsm-img {
          display: block;
          width: 100%;
          height: auto;
          user-select: none;
          pointer-events: none;
          -webkit-user-drag: none;
        }
        /* Invisible hit areas positioned over the baked-in buttons in the artwork */
        .gsm-hit-save {
          position: absolute;
          left: 6%;
          right: 6%;
          bottom: 13%;
          height: 9%;
          cursor: pointer;
          border-radius: 999px;
          -webkit-tap-highlight-color: transparent;
        }
        .gsm-hit-leave {
          position: absolute;
          left: 12%;
          right: 12%;
          bottom: 4.5%;
          height: 7.5%;
          cursor: pointer;
          border-radius: 999px;
          -webkit-tap-highlight-color: transparent;
        }
        .gsm-hit-save:active,
        .gsm-hit-leave:active {
          background: rgba(255,255,255,0.08);
        }
      `}</style>

      <div className="gsm-overlay" onClick={dismiss}>
        <div className="gsm-frame" onClick={(e) => e.stopPropagation()}>
          <img
            className="gsm-img"
            src="/guest-exit-modal.png"
            alt="Don't lose your progress — create an account to save your coins!"
            draggable={false}
          />
          {/* Invisible clickable area over the green "Save My Progress" button */}
          <div
            className="gsm-hit-save"
            onClick={goRegister}
            role="button"
            aria-label="Save My Progress — create a free account"
            data-testid="button-guest-save-register"
          />
          {/* Invisible clickable area over the purple "Leave Anyway" button */}
          <div
            className="gsm-hit-leave"
            onClick={dismiss}
            role="button"
            aria-label="Leave Anyway"
            data-testid="button-guest-save-dismiss"
          />
        </div>
      </div>
    </>
  );
}
