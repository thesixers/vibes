import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { db } from "../data/db";
import { PLAYER_THEME_PREFERENCES } from "../data/preferencesSchema";
import { getCorsSafeArtworkUrl, resolveTrackArtworkUrl } from "../data/utils";
import { usePreferences } from "./PreferencesContext";
import {
  DEFAULT_DARK_SCHEME,
  DEFAULT_LIGHT_SCHEME,
  extractSeedFromImageUrl,
  generateColorSchemeFromSeed,
} from "../theme/colorRoles";

const ThemeContext = createContext(null);

const KEY_TO_CSS_VAR = {
  background: "--m3-bg",
  surface: "--m3-surface",
  surfaceContainerLowest: "--m3-surface-container-lowest",
  surfaceContainerLow: "--m3-surface-container-low",
  surfaceContainer: "--m3-surface-container",
  surfaceContainerHigh: "--m3-surface-container-high",
  surfaceContainerHighest: "--m3-surface-container-highest",
  surfaceVariant: "--m3-surface-variant",
  onSurface: "--m3-on-surface",
  onSurfaceVariant: "--m3-on-surface-variant",
  primary: "--m3-primary",
  onPrimary: "--m3-on-primary",
  primaryContainer: "--m3-primary-container",
  onPrimaryContainer: "--m3-on-primary-container",
  secondary: "--m3-secondary",
  onSecondary: "--m3-on-secondary",
  secondaryContainer: "--m3-secondary-container",
  onSecondaryContainer: "--m3-on-secondary-container",
  tertiary: "--m3-tertiary",
  onTertiary: "--m3-on-tertiary",
  tertiaryContainer: "--m3-tertiary-container",
  onTertiaryContainer: "--m3-on-tertiary-container",
  primaryFixed: "--m3-primary-fixed",
  secondaryFixedDim: "--m3-secondary-fixed-dim",
  onSecondaryFixed: "--m3-on-secondary-fixed",
  tertiaryFixedDim: "--m3-tertiary-fixed-dim",
  onTertiaryFixed: "--m3-on-tertiary-fixed",
  outline: "--m3-outline",
  outlineVariant: "--m3-outline-variant",
  error: "--m3-error",
  onError: "--m3-on-error",
  errorContainer: "--m3-error-container",
  onErrorContainer: "--m3-on-error-container",
};

export function applySchemeCssVars(scheme) {
  if (typeof document === "undefined" || !scheme) return;
  const root = document.documentElement;
  for (const [key, cssVar] of Object.entries(KEY_TO_CSS_VAR)) {
    if (scheme[key]) {
      root.style.setProperty(cssVar, scheme[key]);
    }
  }
}

export function ThemeProvider({ children, currentTrack = null }) {
  const { prefs, isDarkTheme } = usePreferences();
  const [albumThemeData, setAlbumThemeData] = useState(null);
  const memCache = useRef(new Map());

  const defaultScheme = useMemo(
    () => (isDarkTheme ? DEFAULT_DARK_SCHEME : DEFAULT_LIGHT_SCHEME),
    [isDarkTheme]
  );

  // Resolve artwork palette when currentTrack changes or palette settings change
  useEffect(() => {
    let cancelled = false;
    const rawArtUrl = resolveTrackArtworkUrl(currentTrack);
    if (!rawArtUrl) {
      setAlbumThemeData(null);
      return;
    }

    const cacheKey = `${rawArtUrl}|${prefs.albumArtPaletteStyle}|${prefs.albumArtColorAccuracy}`;
    if (memCache.current.has(cacheKey)) {
      setAlbumThemeData(memCache.current.get(cacheKey));
      return;
    }

    (async () => {
      try {
        const cachedDb = await db.album_art_themes.get(cacheKey);
        if (cachedDb) {
          if (!cancelled) {
            memCache.current.set(cacheKey, cachedDb);
            setAlbumThemeData(cachedDb);
          }
          return;
        }

        const corsUrl = getCorsSafeArtworkUrl(rawArtUrl);
        const seedHex = await extractSeedFromImageUrl(
          corsUrl,
          prefs.albumArtColorAccuracy
        );
        const generated = generateColorSchemeFromSeed(
          seedHex,
          prefs.albumArtPaletteStyle
        );
        const entry = {
          art_key: cacheKey,
          palette_style: prefs.albumArtPaletteStyle,
          accuracy: prefs.albumArtColorAccuracy,
          seed_color: seedHex,
          lava_colors: generated.lavaColors,
          light_scheme: generated.light,
          dark_scheme: generated.dark,
          updated_at: Date.now(),
        };

        await db.album_art_themes.put(entry).catch(() => {});
        if (memCache.current.size > 96) {
          const oldest = memCache.current.keys().next().value;
          memCache.current.delete(oldest);
        }
        memCache.current.set(cacheKey, entry);
        if (!cancelled) {
          setAlbumThemeData(entry);
        }
      } catch {
        if (!cancelled) setAlbumThemeData(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.id,
    currentTrack?.file_path,
    currentTrack?.images?.[0]?.url,
    prefs.albumArtPaletteStyle,
    prefs.albumArtColorAccuracy,
  ]);

  const playerScheme = useMemo(() => {
    if (
      prefs.playerThemePreference === PLAYER_THEME_PREFERENCES.DYNAMIC ||
      !albumThemeData
    ) {
      return defaultScheme;
    }
    return isDarkTheme
      ? albumThemeData.dark_scheme || defaultScheme
      : albumThemeData.light_scheme || defaultScheme;
  }, [prefs.playerThemePreference, albumThemeData, isDarkTheme, defaultScheme]);

  const appScheme = useMemo(() => {
    if (
      prefs.playerThemePreference === PLAYER_THEME_PREFERENCES.DYNAMIC &&
      albumThemeData
    ) {
      return isDarkTheme
        ? albumThemeData.dark_scheme || defaultScheme
        : albumThemeData.light_scheme || defaultScheme;
    }
    return defaultScheme;
  }, [prefs.playerThemePreference, albumThemeData, isDarkTheme, defaultScheme]);

  const lavaColors = useMemo(() => {
    if (albumThemeData?.lava_colors?.length === 3) {
      return albumThemeData.lava_colors;
    }
    return [appScheme.primary, appScheme.secondary, appScheme.tertiary];
  }, [albumThemeData, appScheme]);

  useEffect(() => {
    applySchemeCssVars(appScheme);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", isDarkTheme);
      document.documentElement.style.colorScheme = isDarkTheme ? "dark" : "light";
      document.documentElement.classList.toggle(
        "no-blur-all-over",
        Boolean(prefs.disableBlurAllOver)
      );
      document.documentElement.style.setProperty(
        "--m3-smooth-factor",
        prefs.useSmoothCorners ? "1" : "0.65"
      );
    }
  }, [appScheme, isDarkTheme, prefs.disableBlurAllOver, prefs.useSmoothCorners]);

  const extractThemeForArtworkUrl = async (rawArtUrl, styleOverride, accuracyOverride) => {
    if (!rawArtUrl) return { light: DEFAULT_LIGHT_SCHEME, dark: DEFAULT_DARK_SCHEME, lavaColors: [DEFAULT_DARK_SCHEME.primary, DEFAULT_DARK_SCHEME.secondary, DEFAULT_DARK_SCHEME.tertiary] };
    const corsUrl = getCorsSafeArtworkUrl(rawArtUrl);
    const seed = await extractSeedFromImageUrl(
      corsUrl,
      accuracyOverride ?? prefs.albumArtColorAccuracy
    );
    return generateColorSchemeFromSeed(
      seed,
      styleOverride ?? prefs.albumArtPaletteStyle
    );
  };

  const regenerateAllPalettes = async () => {
    memCache.current.clear();
    await db.album_art_themes.clear();
    setAlbumThemeData(null);
  };

  const value = useMemo(
    () => ({
      isDarkTheme,
      appScheme,
      playerScheme,
      lavaColors,
      albumThemeData,
      extractThemeForArtworkUrl,
      regenerateAllPalettes,
    }),
    [isDarkTheme, appScheme, playerScheme, lavaColors, albumThemeData]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
