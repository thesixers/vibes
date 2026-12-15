import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArchiveRestore,
  ChevronRight,
  Cloud,
  Code2,
  Cpu,
  FolderCog,
  Info,
  Palette,
  PlayCircle,
  Search,
  Sliders,
  Sparkles,
  Wrench,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { SETTINGS_CATEGORY_COLORS } from "../theme/colorRoles";
import { ExpressiveTopBar } from "../components/m3/M3Primitives";

const CATEGORIES = [
  {
    id: "vibes",
    route: "/settings/vibes",
    title: "Vibes Cloud & Sync",
    subtitle: "Server endpoint, auto-backup, cloud & local library sync",
    icon: Cloud,
    featured: true,
  },
  {
    id: "library",
    route: "/settings/category/library",
    title: "Library",
    subtitle: "Music folders, blocked paths, rescan, duration filter, artist rules",
    icon: FolderCog,
  },
  {
    id: "appearance",
    route: "/settings/category/appearance",
    title: "Appearance",
    subtitle: "App theme, album art palette, nav bar shape, language, layout",
    icon: Palette,
  },
  {
    id: "playback",
    route: "/settings/category/playback",
    title: "Playback & Lyrics",
    subtitle: "Crossfade, ReplayGain, lyrics sync & display, background tray",
    icon: PlayCircle,
  },
  {
    id: "equalizer",
    route: "/equalizer",
    title: "Equalizer & Effects",
    subtitle: "10-band EQ, bass boost, virtualizer, loudness enhancer, presets",
    icon: Sliders,
  },
  {
    id: "behavior",
    route: "/settings/category/behavior",
    title: "Behavior",
    subtitle: "Gestures, setup wizard, player interactions",
    icon: Wrench,
  },
  {
    id: "ai",
    route: "/settings/category/ai",
    title: "AI Integrations",
    subtitle: "11 LLM providers, API keys, models, Smart Playlist & translation parameters",
    icon: Sparkles,
  },
  {
    id: "backup_restore",
    route: "/settings/category/backup_restore",
    title: "Backup & Restore",
    subtitle: "Export & restore mobile-compatible .pxpl archives",
    icon: ArchiveRestore,
  },
  {
    id: "developer",
    route: "/settings/category/developer",
    title: "Developer & Cache",
    subtitle: "Experimental tweaks, mix & palette regeneration, history cleanup",
    icon: Code2,
  },
  {
    id: "device_capabilities",
    route: "/device-capabilities",
    title: "Device Audio Capabilities",
    subtitle: "Native codecs, FFmpeg fallback, stream disk cache inspector",
    icon: Cpu,
  },
  {
    id: "about",
    route: "/about",
    title: "About Vibes Player",
    subtitle: "Version, credits, open-source licenses",
    icon: Info,
  },
];

export default function SettingsScreen() {
  const navigate = useNavigate();
  const { prefs, isDarkTheme } = usePreferences();
  const { isOnline } = useSync();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q)
    );
  }, [query]);

  const themeKey = isDarkTheme ? "dark" : "light";

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Settings"
        subtitle="Customize Vibes Player Desktop"
        onBack={() => navigate(-1)}
      />

      <div className="max-w-3xl mx-auto px-5 pt-5 space-y-5">
        {/* Search Bar */}
        <div
          className="px-4 py-2.5 rounded-full flex items-center gap-3 border"
          style={{
            backgroundColor: "var(--m3-surface-container-high)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <Search size={17} style={{ color: "var(--m3-on-surface-variant)" }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search settings categories..."
            className="flex-1 bg-transparent outline-none text-sm"
          />
        </div>

        {/* Category Cards */}
        <div className="space-y-2.5">
          {filtered.map((cat) => {
            const Icon = cat.icon;
            const palette = SETTINGS_CATEGORY_COLORS[cat.id]?.[themeKey] || {
              bg: "var(--m3-primary-container)",
              fg: "var(--m3-on-primary-container)",
            };

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(cat.route)}
                className="w-full p-4 rounded-[26px] flex items-center gap-4 text-left border transition-transform active:scale-[0.99] hover:brightness-105 cursor-pointer"
                style={{
                  backgroundColor: cat.featured
                    ? "color-mix(in srgb, var(--m3-primary-container) 35%, var(--m3-surface-container-low))"
                    : "var(--m3-surface-container-low)",
                  borderColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)",
                }}
              >
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: palette.bg, color: palette.fg }}
                >
                  <Icon size={22} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base truncate">{cat.title}</span>
                    {cat.id === "vibes" && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{
                          backgroundColor: isOnline
                            ? "var(--m3-primary-container)"
                            : "var(--m3-error-container)",
                          color: isOnline
                            ? "var(--m3-on-primary-container)"
                            : "var(--m3-on-error-container)",
                        }}
                      >
                        {isOnline ? "Online" : "Offline"}
                      </span>
                    )}
                  </div>
                  <p
                    className="text-xs truncate mt-0.5"
                    style={{ color: "var(--m3-on-surface-variant)" }}
                  >
                    {cat.id === "vibes" ? prefs.vibesServerUrl : cat.subtitle}
                  </p>
                </div>

                <ChevronRight
                  size={19}
                  style={{ color: "var(--m3-on-surface-variant)" }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
