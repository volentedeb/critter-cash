import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { BottomNav } from "@/components/BottomNav";
import { ArrowLeft } from "lucide-react";
import "./charity-impact.css";
import { readFund, addToFund, formatFund, FUND_KEY, FUND_BASE } from "@/lib/fund";

const DIRECT_KEY = "jfp_fund_direct";
function readDirect(): number {
  try { const s = localStorage.getItem(DIRECT_KEY); return s ? parseFloat(s) : 0; }
  catch { return 0; }
}

const charities = [
  {
    name: "ASPCA",
    desc: "Helping animals through rescue, protection, and advocacy.",
    icon: "🐶",
    glow: "gold",
    url: "https://www.aspca.org",
  },
  {
    name: "World Wildlife Fund",
    desc: "Protecting wildlife and conserving nature globally.",
    icon: "🐼",
    glow: "green",
    url: "https://www.worldwildlife.org",
  },
  {
    name: "Best Friends Animal Society",
    desc: "Working to save dogs and cats in shelters.",
    icon: "🐱",
    glow: "pink",
    url: "https://bestfriends.org/",
  },
  {
    name: "Ocean Conservancy",
    desc: "Protecting oceans and marine life for future generations.",
    icon: "🐬",
    glow: "blue",
    url: "https://oceanconservancy.org",
  },
];

export default function Charity() {
  const [, setLocation] = useLocation();
  const [selectedAmount, setSelectedAmount] = useState(10);
  const [fundAmount, setFundAmount] = useState<number>(readFund);
  const [directDonations, setDirectDonations] = useState<number>(readDirect);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FUND_KEY) setFundAmount(readFund());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const target = sessionStorage.getItem("jfp_scroll");
    if (target) {
      sessionStorage.removeItem("jfp_scroll");
      const timer = setTimeout(() => {
        const el = document.getElementById(target);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
      return () => clearTimeout(timer);
    }
  }, []);

  const donateNow = () => {
    const next = addToFund(selectedAmount);
    setFundAmount(next);
    const nextDirect = readDirect() + selectedAmount;
    try { localStorage.setItem(DIRECT_KEY, String(nextDirect)); } catch {}
    setDirectDonations(nextDirect);
  };

  const gameplayContribution = Math.max(0, fundAmount - FUND_BASE - directDonations);

  return (
    <div className="cc-impact-page">
      <div className="cc-stars" />

      <div className="cc-page-shell">

        <button
          className="cc-back-nav"
          onClick={() => setLocation("/")}
          data-testid="button-back"
        >
          <ArrowLeft size={16} /> Lobby
        </button>

        {/* HERO — top-left panel */}
        <section className="cc-hero-wrap">
          <div className="cc-hero-art">
            <img
              src="/images/critter-cash-impact-hero.png"
              alt="Critter Cash charity impact"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
                const fallback = e.currentTarget.nextSibling as HTMLElement;
                if (fallback) fallback.style.display = "grid";
              }}
            />
            <div className="cc-hero-fallback" style={{ display: "none" }}>
              <div className="cc-logo">CRITTER CASH</div>
              <div className="cc-mascots">🐷 🐶 🐱</div>
              <div className="cc-fallback-cta">Donate &amp; Save Lives</div>
            </div>
          </div>
        </section>

        {/* COUNTER */}
        <section className="cc-counter-shell">
          <div className="cc-counter-label">Raised for Animals</div>
          <div className="cc-counter-value" data-testid="text-total-raised">
            {formatFund(fundAmount)}
          </div>
          <div className="cc-counter-sub">
            Includes {formatFund(FUND_BASE)} founders contribution
          </div>
          <div className="cc-progress">
            <div
              className="cc-progress-fill"
              style={{ width: `${Math.min((fundAmount / 50000) * 100, 100)}%` }}
            />
          </div>
        </section>

        <section className="cc-impact-cards">
          <div className="cc-card cc-card-green">
            <div className="cc-card-icon">🌍</div>
            <div className="cc-card-title">Total for Animals</div>
            <div className="cc-card-value" data-testid="text-card-total">
              {formatFund(fundAmount)}
            </div>
          </div>
          <div className="cc-card cc-card-blue">
            <div className="cc-card-icon">🎰</div>
            <div className="cc-card-title">From Gameplay (10%)</div>
            <div className="cc-card-value">{formatFund(gameplayContribution)}</div>
          </div>
          <div className="cc-card cc-card-pink">
            <div className="cc-card-icon">❤️</div>
            <div className="cc-card-title">Direct Donations</div>
            <div className="cc-card-value" data-testid="text-direct-donations">
              {formatFund(directDonations)}
            </div>
          </div>
        </section>

        {/* DONATE */}
        <section className="cc-panel">
          <h2 className="cc-section-title">Make a Donation</h2>
          <p className="cc-section-copy">
            100% of direct donations go to animal charities. Choose an amount and boost the impact.
          </p>
          <div className="cc-amount-row">
            {[5, 10, 25, 50, 100].map((amount) => (
              <button
                key={amount}
                className={`cc-amount-btn${selectedAmount === amount ? " active" : ""}`}
                onClick={() => setSelectedAmount(amount)}
                data-testid={`button-amount-${amount}`}
              >
                ${amount}
              </button>
            ))}
          </div>
          <div className="cc-donate-btn-wrap">
            <button className="cc-donate-btn" onClick={donateNow} data-testid="button-donate">
              ❤️ Donate ${selectedAmount}
            </button>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="cc-panel">
          <h2 className="cc-section-title">How It Works</h2>
          <div className="cc-steps">
            <div className="cc-step">
              <div className="cc-step-num">01</div>
              <div className="cc-step-icon">🎮</div>
              <h3>You Play</h3>
              <p>Buy tokens and enjoy animal-themed casino games.</p>
            </div>
            <div className="cc-step">
              <div className="cc-step-num">02</div>
              <div className="cc-step-icon">💰</div>
              <h3>10% Is Allocated</h3>
              <p>Part of eligible gameplay proceeds supports the charity fund.</p>
            </div>
            <div className="cc-step">
              <div className="cc-step-num">03</div>
              <div className="cc-step-icon">🐾</div>
              <h3>Animals Get Help</h3>
              <p>Funds support verified rescue, wildlife, and ocean charities.</p>
            </div>
          </div>
        </section>

        <section className="cc-panel" id="partners">
          <h2 className="cc-section-title">Partner Charities</h2>
          <div className="cc-charity-list">
            {charities.map((charity) => {
              const inner = (
                <>
                  <div className="cc-charity-icon">{charity.icon}</div>
                  <div className="cc-charity-copy">
                    <div className="cc-charity-name">
                      {charity.name}
                      {"url" in charity && <span className="cc-charity-link-icon"> ↗</span>}
                    </div>
                    <div className="cc-charity-desc">{charity.desc}</div>
                  </div>
                </>
              );
              return "url" in charity ? (
                <a
                  key={charity.name}
                  href={(charity as any).url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`cc-charity-card cc-${charity.glow} cc-charity-link`}
                  data-testid={`card-charity-${charity.name.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  {inner}
                </a>
              ) : (
                <div
                  key={charity.name}
                  className={`cc-charity-card cc-${charity.glow}`}
                  data-testid={`card-charity-${charity.name.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  {inner}
                </div>
              );
            })}
          </div>
        </section>

        <section className="cc-panel">
          <div className="cc-transparency-head">Transparency Is Our Priority</div>
          <p className="cc-section-copy cc-center">
            Every donation is tracked and reported. Our goal is a fun casino experience with real support for animal causes.
          </p>
          <div className="cc-badges">
            <span>✔ Verified Donations</span>
            <span>✔ Impact Tracking</span>
            <span>✔ Quarterly Reporting</span>
          </div>
        </section>

      </div>
      <BottomNav />
    </div>
  );
}
