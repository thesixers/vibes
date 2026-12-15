import React, { useRef } from "react";
import { Home, Library, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { usePreferences } from "../context/PreferencesContext";
import { NAV_BAR_STYLES } from "../data/preferencesSchema";

const ROOT_TABS = [
  { id: "home", route: "/home", label: "Home", icon: Home },
  { id: "search", route: "/search", label: "Search", icon: Search },
  { id: "library", route: "/library", label: "Library", icon: Library },
];

const VISIBLE_ROOTS = new Set(["/", "/home", "/search", "/library"]);

export default function BottomNavBar({ hasMiniPlayer = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { prefs } = usePreferences();
  const lastSearchTap = useRef(0);

  if (!VISIBLE_ROOTS.has(location.pathname)) {
    return null;
  }

  const isFullWidth = prefs.navBarStyle === NAV_BAR_STYLES.FULL_WIDTH;
  const compact = Boolean(prefs.navBarCompactMode);
  const cornerRadius = isFullWidth ? 0 : Math.max(0, Math.min(60, Number(prefs.navBarCornerRadius ?? 32)));

  const handleSelect = (tab) => {
    if (tab.id === "search") {
      const now = Date.now();
      if (now - lastSearchTap.current < 380) {
        window.dispatchEvent(new CustomEvent("vibes:focus-search"));
      }
      lastSearchTap.current = now;
    }
    navigate(tab.route);
  };

  return (
    <div
      className={`fixed left-0 right-0 z-30 flex justify-center pointer-events-none ${
        isFullWidth ? "bottom-0" : hasMiniPlayer ? "bottom-3" : "bottom-4"
      }`}
    >
      <nav
        style={{
          backgroundColor: "color-mix(in srgb, var(--m3-surface-container-high) 94%, transparent)",
          borderColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)",
          borderRadius: `${cornerRadius}px`,
        }}
        className={`pointer-events-auto backdrop-blur-xl border shadow-2xl transition-all duration-200 flex items-center justify-around ${
          isFullWidth
            ? `w-full px-8 ${compact ? "h-14" : "h-16"} rounded-none border-x-0 border-b-0`
            : `${compact ? "h-14 px-4 gap-3" : "h-16 px-5 gap-4"} min-w-[310px] sm:min-w-[360px]`
        }`}
      >
        {ROOT_TABS.map((tab) => {
          const Icon = tab.icon;
          const active =
            location.pathname === tab.route ||
            (location.pathname === "/" && tab.id === "home");

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelect(tab)}
              className="flex flex-col items-center justify-center gap-0.5 px-4 py-1.5 rounded-full transition-all cursor-pointer"
            >
              <div
                className="px-4 py-1 rounded-full transition-colors flex items-center justify-center"
                style={{
                  backgroundColor: active ? "var(--m3-primary-container)" : "transparent",
                  color: active ? "var(--m3-on-primary-container)" : "var(--m3-on-surface-variant)",
                }}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 2} />
              </div>
              {!compact && (
                <span
                  className="text-[11px] font-bold tracking-tight"
                  style={{
                    color: active ? "var(--m3-primary)" : "var(--m3-on-surface-variant)",
                  }}
                >
                  {tab.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
