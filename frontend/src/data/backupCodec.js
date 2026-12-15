import { DEFAULT_PREFERENCES } from "./preferencesSchema.js";

// Maps Desktop preference keys <-> Mobile DataStore PreferencesKeys
export const MOBILE_KEY_TO_DESKTOP = {
  app_theme_mode: "appThemeMode",
  player_theme_preference_v2: "playerThemePreference",
  album_art_palette_style_v1: "albumArtPaletteStyle",
  album_art_color_accuracy_v1: "albumArtColorAccuracy",
  app_language_tag: "appLanguageTag",
  use_smooth_corners: "useSmoothCorners",
  disable_blur_all_over: "disableBlurAllOver",
  show_scrollbar: "showScrollbar",
  full_player_show_file_info: "showPlayerFileInfo",
  carousel_style: "carouselStyle",
  collage_pattern: "collagePattern",
  collage_auto_rotate: "collageAutoRotate",
  nav_bar_style: "navBarStyle",
  nav_bar_compact_mode: "navBarCompactMode",
  nav_bar_corner_radius: "navBarCornerRadius",
  launch_tab: "launchTab",
  library_navigation_mode: "libraryNavigationMode",
  library_tabs_order: "libraryTabsOrder",
  lyrics_source_preference: "lyricsSourcePreference",
  auto_scan_lrc_files: "autoScanLrcFiles",
  immersive_lyrics_enabled: "immersiveLyricsEnabled",
  immersive_lyrics_timeout: "immersiveLyricsTimeout",
  use_animated_lyrics: "useAnimatedLyrics",
  animated_lyrics_blur_enabled: "animatedLyricsBlurEnabled",
  animated_lyrics_blur_strength: "animatedLyricsBlurStrength",
  lyrics_sync_offsets_json: "lyricsSyncOffsets",
  keep_playing_in_background: "keepPlayingInBackground",
  replaygain_enabled: "replayGainEnabled",
  replaygain_use_album_gain: "replayGainUseAlbumGain",
  pause_on_volume_zero: "pauseOnVolumeZero",
  is_crossfade_enabled: "isCrossfadeEnabled",
  crossfade_duration: "crossfadeDuration",
  global_transition_settings_json: "globalTransitionSettings",
  persistent_shuffle_enabled: "persistentShuffleEnabled",
  show_queue_history: "showQueueHistory",
  min_song_duration_ms: "minSongDurationMs",
  min_tracks_per_album: "minTracksPerAlbum",
  album_art_cache_limit_mb: "albumArtCacheLimitMb",
  hide_local_media: "hideLocalMedia",
  artist_delimiters: "artistDelimiters",
  artist_word_delimiters: "artistWordDelimiters",
  extract_artists_from_title: "extractArtistsFromTitle",
  group_by_album_artist: "groupByAlbumArtist",
  folder_back_gesture_navigation: "folderBackGestureNavigation",
  tap_background_closes_player: "tapBackgroundClosesPlayer",
  haptics_enabled: "hapticsEnabled",
  vibes_server_url: "vibesServerUrl",
  vibes_auto_backup: "vibesAutoBackup",
  equalizer_enabled: "equalizerEnabled",
  equalizer_preset: "equalizerPreset",
  equalizer_view_mode: "equalizerViewMode",
  equalizer_custom_bands: "equalizerCustomBands",
  bass_boost_enabled: "bassBoostEnabled",
  bass_boost_strength: "bassBoostStrength",
  virtualizer_enabled: "virtualizerEnabled",
  virtualizer_strength: "virtualizerStrength",
  loudness_enhancer_enabled: "loudnessEnhancerEnabled",
  loudness_enhancer_strength: "loudnessEnhancerStrength",
  custom_presets_json: "customPresets",
  pinned_presets_json: "pinnedPresets",
  custom_genres: "customGenres",
  custom_genre_icons: "customGenreIcons",
  blocked_directories: "blockedDirectories",
  allowed_directories: "allowedDirectories",
};

const DESKTOP_TO_MOBILE_KEY = Object.fromEntries(
  Object.entries(MOBILE_KEY_TO_DESKTOP).map(([m, d]) => [d, m])
);

export const EQUALIZER_KEYS = new Set([
  "customPresets",
  "pinnedPresets",
  "equalizerEnabled",
  "equalizerPreset",
  "equalizerCustomBands",
  "equalizerViewMode",
  "bassBoostEnabled",
  "bassBoostStrength",
  "virtualizerEnabled",
  "virtualizerStrength",
  "loudnessEnhancerEnabled",
  "loudnessEnhancerStrength",
]);

export const QUICK_FILL_KEYS = new Set(["customGenres", "customGenreIcons"]);

export function encodePreferenceBackupEntry(key, value) {
  const mobileKey = DESKTOP_TO_MOBILE_KEY[key] || key;
  if (typeof value === "boolean") {
    return { key: mobileKey, type: "boolean", booleanValue: value };
  }
  if (typeof value === "number") {
    if (Number.isInteger(value)) {
      return { key: mobileKey, type: "int", intValue: value };
    }
    return { key: mobileKey, type: "float", floatValue: value };
  }
  if (Array.isArray(value) && value.every((x) => typeof x === "string")) {
    if (["customGenres", "allowedDirectories", "blockedDirectories"].includes(key)) {
      return { key: mobileKey, type: "string_set", stringSetValue: value };
    }
    return { key: mobileKey, type: "string", stringValue: JSON.stringify(value) };
  }
  if (typeof value === "object" && value !== null) {
    return { key: mobileKey, type: "string", stringValue: JSON.stringify(value) };
  }
  return { key: mobileKey, type: "string", stringValue: String(value ?? "") };
}

export function decodePreferenceBackupEntry(entry) {
  if (!entry?.key) return null;
  const desktopKey = MOBILE_KEY_TO_DESKTOP[entry.key] || entry.key;
  let value;
  switch (entry.type) {
    case "boolean":
      value = Boolean(entry.booleanValue);
      break;
    case "int":
      value = Number(entry.intValue ?? 0);
      break;
    case "long":
      value = Number(entry.longValue ?? 0);
      break;
    case "float":
      value = Number(entry.floatValue ?? 0);
      break;
    case "double":
      value = Number(entry.doubleValue ?? 0);
      break;
    case "string_set":
      value = Array.isArray(entry.stringSetValue) ? entry.stringSetValue : [];
      break;
    default: {
      const s = entry.stringValue;
      const defaultVal = DEFAULT_PREFERENCES[desktopKey];
      if (
        typeof s === "string" &&
        (Array.isArray(defaultVal) || (typeof defaultVal === "object" && defaultVal !== null))
      ) {
        try {
          value = JSON.parse(s);
        } catch {
          value = s;
        }
      } else {
        value = s;
      }
      break;
    }
  }
  if (!(desktopKey in DEFAULT_PREFERENCES)) return null;
  return { key: desktopKey, value };
}
