import React, { useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";

import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GuestSaveModal } from "@/components/GuestSaveModal";

import Lobby from "@/pages/lobby";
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
import NotFound from "@/pages/not-found";

import { readCoins, writeCoins } from "@/hooks/use-coins";
import type { Player } from "@shared/schema";

async function pushBalanceToServer() {
  try {
    const local = readCoins();

    const res = await fetch("/api/player/balance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ balance: local }),
    });

    if (!res.ok) return;

    const data = await res.json();

    if (data.tokenBalance > local) {
      writeCoins(data.tokenBalance);
    }

    queryClient.setQueryData(["/api/player"], (old: Player | undefined) =>
      old ? { ...old, tokenBalance: data.tokenBalance } : old,
    );
  } catch {
    // ignore temporary sync failures
  }
}

function TokenSync() {
  const { data: player } = useQuery<Player | undefined>({
    queryKey: ["/api/player"],
  });

  useEffect(() => {
    if (player?.tokenBalance == null) return;

    const local = readCoins();

    if (player.tokenBalance > local) {
      writeCoins(player.tokenBalance);
    } else if (local > player.tokenBalance) {
      pushBalanceToServer();
    }
  }, [player?.tokenBalance]);

  useEffect(() => {
    const interval = setInterval(pushBalanceToServer, 60_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        pushBalanceToServer();
      }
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

function AppRoutes() {
  return (
    <Switch>
      <Route path="/" component={Lobby} />
      <Route path="/game/cool-cats" component={CoolCatsPage} />
      <Route path="/game/chicken-coop" component={ChickenCoopPage} />
      <Route path="/game/playful-puppies" component={PlayfulPuppiesPage} />
      <Route path="/game/savanna" component={SavannaPage} />
      <Route path="/game/under-the-sea" component={UnderTheSeaPage} />
      <Route path="/game/monkey-jungle" component={MonkeyJunglePage} />
      <Route path="/shop" component={Shop} />
      <Route path="/collection" component={Collection} />
      <Route path="/checkout/success" component={CheckoutSuccess} />
      <Route path="/stories" component={Stories} />
      <Route path="/charity" component={Charity} />
      <Route path="/donate/success" component={DonateSuccess} />
      <Route path="/messages" component={MessagesPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/tournaments" component={TournamentsPage} />
      <Route path="/auth" component={AuthPage} />
      <Route path="/profile" component={ProfilePage} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <TokenSync />
        <ScrollToTop />
        <AppRoutes />
        <GuestSaveModal />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
