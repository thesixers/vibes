import React, { useRef } from "react";
import { Home, Library, Menu, Minus, RefreshCw, Search, Square, WifiOff, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { LAUNCH_TABS, NAV_BAR_STYLES } from "../data/preferencesSchema";
import { wailsBridge } from "../data/wailsBridge";

const ROOT_TABS = [
  { id: "home", route: "/home", launchKey: LAUNCH_TABS.HOME, label: "Home", icon: Home },
  { id: "search", route: "/search", launchKey: LAUNCH_TABS.SEARCH, label: "Search", icon: Search },
  { id: "library", route: "/library", launchKey: LAUNCH_TABS.LIBRARY, label: "Library", icon: Library },
];

export default function TitleBar({ onOpenDrawer, showNavigation = true }) {
  const { syncing, syncProgress, isOnline } = useSync();
  const { prefs } = usePreferences();
  const navigate = useNavigate();
  const location = useLocation();
  const lastSearchTap = useRef(0);

  const isFullWidth = prefs.navBarStyle === NAV_BAR_STYLES.FULL_WIDTH;
  const compact = Boolean(prefs.navBarCompactMode);
  const cornerRadius = isFullWidth
    ? 8
    : Math.max(6, Math.min(999, Number(prefs.navBarCornerRadius ?? 32)));

  const handleSelectTab = (tab) => {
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
      style={{
        "--wails-draggable": "drag",
        backgroundColor: "var(--m3-surface-container-lowest)",
        borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)",
      }}
      className="h-12 px-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b flex-shrink-0 select-none z-40"
    >
      {/* Left: Drawer Trigger + Sync/Offline Status */}
      <div className="flex items-center gap-2 min-w-0" style={{ "--wails-draggable": "no-drag" }}>
        {showNavigation && (
          <button
            type="button"
            onClick={onOpenDrawer}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
            style={{ color: "var(--m3-on-surface)" }}
            title="Open Navigation Drawer"
          >
            <Menu size={17} />
          </button>
        )}

        {syncing && (
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold min-w-0"
            style={{
              backgroundColor: "var(--m3-primary-container)",
              color: "var(--m3-on-primary-container)",
            }}
          >
            <RefreshCw size={11} className="animate-spin flex-shrink-0" />
            <span className="max-w-36 truncate">
              {syncProgress?.phase || "Syncing..."}
            </span>
          </div>
        )}

        {!isOnline && (
          <div
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold flex-shrink-0"
            style={{
              backgroundColor: "var(--m3-error-container)",
              color: "var(--m3-on-error-container)",
            }}
          >
            <WifiOff size={11} />
            <span>Offline</span>
          </div>
        )}
      </div>

      {/* Center: Navigation Tabs (Centered in TitleBar) */}
      <div className="flex items-center justify-center" style={{ "--wails-draggable": "no-drag" }}>
        {showNavigation && (
          <nav
            aria-label="Primary Navigation"
            style={{
              backgroundColor: "var(--m3-surface-container)",
              borderColor: "color-mix(in srgb, var(--m3-outline-variant) 50%, transparent)",
              borderRadius: `${cornerRadius}px`,
            }}
            className="flex items-center gap-1 p-1 border"
          >
            {ROOT_TABS.map((tab) => {
              const Icon = tab.icon;
              const isLaunchFallback =
                location.pathname === "/" &&
                (prefs.launchTab || LAUNCH_TABS.HOME) === tab.launchKey;
              const active = location.pathname === tab.route || isLaunchFallback;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab)}
                  title={tab.label}
                  style={{
                    backgroundColor: active ? "var(--m3-primary-container)" : "transparent",
                    color: active ? "var(--m3-on-primary-container)" : "var(--m3-on-surface-variant)",
                    borderRadius: `${Math.max(6, cornerRadius - 4)}px`,
                  }}
                  className={`flex items-center gap-1.5 transition-colors cursor-pointer ${
                    compact ? "px-2.5 py-1.5" : "px-3.5 py-1.5"
                  }`}
                >
                  <Icon size={15} strokeWidth={active ? 2.4 : 2} />
                  {!compact && (
                    <span className="text-xs font-bold tracking-tight">{tab.label}</span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Right: Window Controls */}
      <div className="flex items-center justify-end gap-1" style={{ "--wails-draggable": "no-drag" }}>
        <button
          type="button"
          onClick={() => wailsBridge.minimizeWindow()}
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
          style={{ color: "var(--m3-on-surface-variant)" }}
          title="Minimize"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          onClick={() => wailsBridge.maximizeWindow()}
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
          style={{ color: "var(--m3-on-surface-variant)" }}
          title="Maximize"
        >
          <Square size={12} />
        </button>
        <button
          type="button"
          onClick={() => wailsBridge.closeWindow()}
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-red-500/80 hover:text-white transition-colors cursor-pointer"
          style={{ color: "var(--m3-on-surface-variant)" }}
          title="Close"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
