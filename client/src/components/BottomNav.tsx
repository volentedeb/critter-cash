import { useLocation } from "wouter";

const NAV_ITEMS = [
  { label: "Shop",        icon: "🛒", path: "/shop",        testId: "nav-shop"        },
  { label: "Tournaments", icon: "🏆", path: "/tournaments", testId: "nav-tournaments" },
  { label: "Collection",  icon: "🐾", path: "/collection",  testId: "nav-collection"  },
  { label: "Charity",     icon: "❤️", path: "/charity",     testId: "nav-charity"     },
];

export function BottomNav() {
  const [location, setLocation] = useLocation();

  return (
    <>
      <style>{`
        .bottom-nav {
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          display: flex;
          gap: 0;
          padding: 6px 8px;
          padding-bottom: max(6px, env(safe-area-inset-bottom));
          background: linear-gradient(135deg, #1a1208, #2a1e10);
          border-top: 2px solid #d4af37;
          z-index: 999;
        }
        .bottom-nav-btn {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          padding: 8px 4px;
          background: none;
          border: none;
          color: #d4af37;
          cursor: pointer;
          -webkit-tap-highlight-color: transparent;
          transition: color 0.15s;
          position: relative;
        }
        .bottom-nav-btn.active {
          color: #fff;
        }
        .bottom-nav-btn.active::after {
          content: '';
          position: absolute;
          bottom: -6px;
          left: 25%;
          right: 25%;
          height: 2px;
          background: #ffe566;
          border-radius: 2px;
        }
        .bottom-nav-btn:active {
          color: #fff;
        }
        .bottom-nav-icon {
          font-size: 20px;
          line-height: 1;
        }
        .bottom-nav-label {
          font-family: monospace;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.05em;
        }
      `}</style>
      {/* Spacer so scrollable content clears the fixed nav bar */}
      <div style={{ height: "calc(62px + env(safe-area-inset-bottom, 0px))" }} aria-hidden="true" />
      <nav className="bottom-nav" role="navigation" aria-label="Main navigation">
        {NAV_ITEMS.map(({ label, icon, path, testId }) => {
          const isActive = location === path || location.startsWith(path + "/");
          return (
            <button
              key={path}
              className={`bottom-nav-btn${isActive ? " active" : ""}`}
              onClick={() => setLocation(path)}
              data-testid={testId}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="bottom-nav-icon">{icon}</span>
              <span className="bottom-nav-label">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
