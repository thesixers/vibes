import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { db } from "../data/db";
import { APP_THEME_MODES, DEFAULT_PREFERENCES } from "../data/preferencesSchema";
import { setActiveRemoteUrl, normalizeServerUrl } from "../data/utils";
import { wailsBridge } from "../data/wailsBridge";

const PreferencesContext = createContext(null);

export function PreferencesProvider({ children }) {
  const [prefs, setPrefs] = useState(DEFAULT_PREFERENCES);
  const [isLoaded, setIsLoaded] = useState(false);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true
  );

  // Watch OS system color scheme changes
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e) => setSystemDark(e.matches);
    mql.addEventListener?.("change", listener);
    return () => mql.removeEventListener?.("change", listener);
  }, []);

  // Load persisted preferences from Dexie + seed default ~/Music directory if missing
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await db.preferences.toArray();
        const merged = { ...DEFAULT_PREFERENCES };
        for (const row of rows) {
          if (row && row.key in DEFAULT_PREFERENCES && row.value !== undefined) {
            merged[row.key] = row.value;
          }
        }

        // Seed OS Music directory on first run
        if (!Array.isArray(merged.allowedDirectories) || merged.allowedDirectories.length === 0) {
          const defaults = await wailsBridge.getDefaultMusicDirectories();
          if (Array.isArray(defaults) && defaults.length > 0) {
            merged.allowedDirectories = defaults;
            await db.preferences.put({ key: "allowedDirectories", value: defaults });
          }
        }

        // Also treat existing users with indexed songs as having setup complete only if explicitly set;
        // first-time desktop users get the full 9-step Onboarding Setup wizard!
        if (!active) return;
        setActiveRemoteUrl(merged.vibesServerUrl);
        wailsBridge.setKeepPlayingInBackground(Boolean(merged.keepPlayingInBackground));
        wailsBridge.setStreamCacheLimitMb(Number(merged.albumArtCacheLimitMb) || 500);
        setPrefs(merged);
      } catch (err) {
        console.warn("Failed loading preferences:", err);
      } finally {
        if (active) setIsLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setPref = useCallback(async (key, value) => {
    setPrefs((prev) => {
      const nextValue = typeof value === "function" ? value(prev[key]) : value;
      const updated = { ...prev, [key]: nextValue };

      if (key === "vibesServerUrl") {
        setActiveRemoteUrl(nextValue);
      } else if (key === "keepPlayingInBackground") {
        wailsBridge.setKeepPlayingInBackground(Boolean(nextValue));
      } else if (key === "albumArtCacheLimitMb") {
        wailsBridge.setStreamCacheLimitMb(Number(nextValue) || 500);
      }

      db.preferences.put({ key, value: nextValue }).catch((err) => {
        console.warn("Failed saving preference", key, err);
      });
      return updated;
    });
  }, []);

  const updatePrefs = useCallback(async (patch) => {
    setPrefs((prev) => {
      const updated = { ...prev, ...patch };
      if ("vibesServerUrl" in patch) {
        updated.vibesServerUrl = normalizeServerUrl(patch.vibesServerUrl);
        setActiveRemoteUrl(updated.vibesServerUrl);
      }
      if ("keepPlayingInBackground" in patch) {
        wailsBridge.setKeepPlayingInBackground(Boolean(patch.keepPlayingInBackground));
      }
      if ("albumArtCacheLimitMb" in patch) {
        wailsBridge.setStreamCacheLimitMb(Number(patch.albumArtCacheLimitMb) || 500);
      }
      const rows = Object.entries(patch).map(([key, value]) => ({
        key,
        value: key === "vibesServerUrl" ? normalizeServerUrl(value) : value,
      }));
      db.preferences.bulkPut(rows).catch((err) => {
        console.warn("Failed bulk saving preferences:", err);
      });
      return updated;
    });
  }, []);

  const isDarkTheme = useMemo(() => {
    if (prefs.appThemeMode === APP_THEME_MODES.LIGHT) return false;
    if (prefs.appThemeMode === APP_THEME_MODES.FOLLOW_SYSTEM) return systemDark;
    return true;
  }, [prefs.appThemeMode, systemDark]);

  const setLyricsSyncOffset = useCallback(
    async (songId, offsetMs) => {
      if (!songId) return;
      await setPref("lyricsSyncOffsets", (curr) => {
        const next = { ...(curr || {}) };
        if (offsetMs === 0) {
          delete next[songId];
        } else {
          next[songId] = offsetMs;
        }
        return next;
      });
    },
    [setPref]
  );

  const exportPreferencesMap = useCallback(() => {
    const out = {};
    for (const [k, v] of Object.entries(prefs)) {
      out[k] = v;
    }
    return out;
  }, [prefs]);

  const value = useMemo(
    () => ({
      prefs,
      isLoaded,
      isDarkTheme,
      setPref,
      updatePrefs,
      setLyricsSyncOffset,
      exportPreferencesMap,
    }),
    [prefs, isLoaded, isDarkTheme, setPref, updatePrefs, setLyricsSyncOffset, exportPreferencesMap]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return ctx;
}
