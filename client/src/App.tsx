import { useLocation } from "wouter";
import { useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Lobby from "@/pages/lobby";
import { readCoins, writeCoins } from "@/hooks/use-coins";
import type { Player } from "@shared/schema";
import CoolCatsPage from "@/pages/CoolCatsPage";
import ChickenCoopPage from "@/pages/ChickenCoopPage";
import PlayfulPuppiesPage from "@/pages/PlayfulPuppiesPage";
import SavannaPage from "@/pages/SavannaPage";
import UnderTheSeaPage from "@/pages/UnderTheSeaPage";
import MonkeyJunglePage from "@/pages/MonkeyJunglePage";
import Shop from "@/pages/shop";
import Collection from "@/pages/collection";
import CheckoutSuccess from "@/pages/checkout-success";
import Stories from "@/pages/stories";
import Charity from "@/pages/charity";
import DonateSuccess from "@/pages/donate-success";
import MessagesPage from "@/pages/messages";
import SettingsPage from "@/pages/settings";
import TournamentsPage from "@/pages/tournaments";
import AuthPage from "@/pages/AuthPage";
import ProfilePage from "@/pages/ProfilePage";
import { GuestSaveModal } from "@/components/GuestSaveModal";

async function pushBalanceToServer() {
  try {
    const local = readCoins();
    const res = await fetch("/api/player/balance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ balance: local }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.tokenBalance > local) {
        writeCoins(data.tokenBalance);
      }
      queryClient.setQueryData(["/api/player"], (old: Player | undefined) =>
        old ? { ...old, tokenBalance: data.tokenBalance } : old,
      );
    }
  } catch {}
}

function TokenSync() {
  const { data: player } = useQuery<Player>({ queryKey: ["/api/player"] });

  useEffect(() => {
    if (player?.tokenBalance != null) {
      const local = readCoins();
      if (player.tokenBalance > local) {
        writeCoins(player.tokenBalance);
      } else if (local > player.tokenBalance) {
        pushBalanceToServer();
      }
    }
  }, [player?.tokenBalance]);

  useEffect(() => {
    const interval = setInterval(pushBalanceToServer, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") pushBalanceToServer();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);
  return null;
}

function Router() {
  const [location] = useLocation();
  const Page =
    location === "/"
      ? Lobby
      : location === "/game/cool-cats"
        ? CoolCatsPage
        : location === "/game/chicken-coop"
          ? ChickenCoopPage
          : location === "/game/playful-puppies"
            ? PlayfulPuppiesPage
            : location === "/game/savanna"
              ? SavannaPage
              : location === "/game/under-the-sea"
                ? UnderTheSeaPage
                : location === "/game/monkey-jungle"
                  ? MonkeyJunglePage
                  : location === "/shop"
                    ? Shop
                    : location === "/collection"
                      ? Collection
                      : location === "/checkout/success"
                        ? CheckoutSuccess
                        : location === "/stories"
                          ? Stories
                          : location === "/charity"
                            ? Charity
                            : location === "/donate/success"
                              ? DonateSuccess
                              : location === "/messages"
                                ? MessagesPage
                                : location === "/settings"
                                  ? SettingsPage
                                  : location === "/tournaments"
                                    ? TournamentsPage
                                    : location === "/auth"
                                      ? AuthPage
                                      : location === "/profile"
                                        ? ProfilePage
                                        : NotFound;

  return (
    <>
      <ScrollToTop />
      <Page key={location} />
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <TokenSync />
        <GuestSaveModal />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
