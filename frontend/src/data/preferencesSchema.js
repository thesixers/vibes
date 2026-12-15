import { DEFAULT_VIBES_API_URL } from "./utils.js";

export const APP_THEME_MODES = {
  DARK: "DARK",
  LIGHT: "LIGHT",
  FOLLOW_SYSTEM: "FOLLOW_SYSTEM",
};

export const PLAYER_THEME_PREFERENCES = {
  ALBUM_ART: "album_art",
  DYNAMIC: "dynamic",
};

export const ALBUM_ART_PALETTE_STYLES = {
  TONAL_SPOT: "tonal_spot",
  VIBRANT: "vibrant",
  EXPRESSIVE: "expressive",
  FRUIT_SALAD: "fruit_salad",
};

export const CAROUSEL_STYLES = {
  NO_PEEK: "no_peek",
  ONE_PEEK: "one_peek",
  TWO_PEEK: "two_peek",
};

export const NAV_BAR_STYLES = {
  DEFAULT: "default",
  FULL_WIDTH: "full_width",
};

export const LIBRARY_NAV_MODES = {
  TAB_ROW: "tab_row",
  COMPACT_PILL: "compact_pill",
};

export const LAUNCH_TABS = {
  HOME: "Home",
  SEARCH: "Search",
  LIBRARY: "Library",
};

export const STORAGE_FILTERS = {
  ALL: "ALL",
  OFFLINE: "OFFLINE",
  ONLINE: "ONLINE",
  UNRESOLVED: "UNRESOLVED",
};

export const LIBRARY_TABS = {
  SONGS: "SONGS",
  ALBUMS: "ALBUMS",
  ARTISTS: "ARTISTS",
  PLAYLISTS: "PLAYLISTS",
  FOLDERS: "FOLDERS",
  LIKED: "LIKED",
};

export const COLLAGE_PATTERNS = {
  COSMIC_SWIRL: "cosmic_swirl",
  HONEYCOMB_GROOVE: "honeycomb_groove",
  VINYL_STACK: "vinyl_stack",
  PIXEL_MOSAIC: "pixel_mosaic",
  STARDUST_SCATTER: "stardust_scatter",
};

export const LYRICS_SOURCE_PREFS = {
  EMBEDDED_FIRST: "EMBEDDED_FIRST",
  API_FIRST: "API_FIRST",
  LOCAL_FIRST: "LOCAL_FIRST",
};

export const EQUALIZER_VIEW_MODES = {
  SLIDERS: "SLIDERS",
  GRAPH: "GRAPH",
  HYBRID: "HYBRID",
};

export const TRANSITION_MODES = {
  NONE: "NONE",
  FADE_IN_OUT: "FADE_IN_OUT",
  OVERLAP: "OVERLAP",
  SMOOTH: "SMOOTH",
};

export const TRANSITION_CURVES = {
  LINEAR: "LINEAR",
  EXP: "EXP",
  LOG: "LOG",
  S_CURVE: "S_CURVE",
};

export const EQUALIZER_FREQUENCIES = [
  "31Hz",
  "62Hz",
  "125Hz",
  "250Hz",
  "500Hz",
  "1kHz",
  "2kHz",
  "4kHz",
  "8kHz",
  "16kHz",
];

export const EQUALIZER_NUMERIC_HZ = [
  31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
];

export const EQUALIZER_PRESETS = [
  { name: "flat", displayName: "FLAT", bandLevels: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: "rock", displayName: "ROCK", bandLevels: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5] },
  { name: "pop", displayName: "POP", bandLevels: [-1, 2, 4, 5, 5, 4, 2, 1, 2, 2] },
  { name: "hip_hop", displayName: "HIP HOP", bandLevels: [6, 8, 4, 1, -1, -1, 1, 1, 3, 4] },
  { name: "jazz", displayName: "JAZZ", bandLevels: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4] },
  { name: "classical", displayName: "CLASSICAL", bandLevels: [4, 3, 2, 1, -1, -1, 0, 2, 4, 4] },
  { name: "electronic", displayName: "ELECTRONIC", bandLevels: [5, 6, 2, 0, -1, 1, 0, 2, 6, 7] },
  { name: "bass_boost", displayName: "BASS BOOST", bandLevels: [7, 9, 6, 3, 0, 0, 0, 0, 0, 0] },
  { name: "treble_boost", displayName: "TREBLE BOOST", bandLevels: [0, 0, 0, 0, 0, 1, 3, 6, 8, 9] },
  { name: "vocal", displayName: "VOCAL", bandLevels: [-3, -2, -1, 2, 5, 6, 5, 3, 1, 0] },
];

export const AI_PROVIDERS = [
  { id: "GEMINI", displayName: "Google Gemini", defaultModel: "gemini-2.5-flash", hasConfigurableUrl: false, source: "Google AI Studio" },
  { id: "DEEPSEEK", displayName: "DeepSeek", defaultModel: "deepseek-chat", hasConfigurableUrl: false, source: "platform.deepseek.com" },
  { id: "GROQ", displayName: "Groq", defaultModel: "llama-3.3-70b-versatile", hasConfigurableUrl: false, source: "console.groq.com" },
  { id: "MISTRAL", displayName: "Mistral", defaultModel: "mistral-small-latest", hasConfigurableUrl: false, source: "console.mistral.ai" },
  { id: "NVIDIA", displayName: "NVIDIA NIM", defaultModel: "meta/llama-3.1-70b-instruct", hasConfigurableUrl: false, source: "build.nvidia.com" },
  { id: "KIMI", displayName: "Kimi (Moonshot)", defaultModel: "moonshot-v1-8k", hasConfigurableUrl: false, source: "platform.moonshot.cn" },
  { id: "GLM", displayName: "Zhipu GLM", defaultModel: "glm-4-flash", hasConfigurableUrl: false, source: "open.bigmodel.cn" },
  { id: "OPENAI", displayName: "OpenAI", defaultModel: "gpt-4o-mini", hasConfigurableUrl: false, source: "platform.openai.com" },
  { id: "OPENROUTER", displayName: "OpenRouter", defaultModel: "openai/gpt-4o-mini", hasConfigurableUrl: false, source: "openrouter.ai" },
  { id: "OLLAMA", displayName: "Ollama", defaultModel: "llama3.2", hasConfigurableUrl: true, source: "Local / Cloud Ollama" },
  { id: "CUSTOM", displayName: "Custom Provider", defaultModel: "", hasConfigurableUrl: true, source: "OpenAI-Compatible Endpoint" },
];

export const APP_LANGUAGES = [
  { tag: "", label: "Follow System" },
  { tag: "en", label: "English" },
  { tag: "de", label: "Deutsch" },
  { tag: "es", label: "Español" },
  { tag: "fr", label: "Français" },
  { tag: "in", label: "Bahasa Indonesia" },
  { tag: "it", label: "Italiano" },
  { tag: "ko", label: "한국어" },
  { tag: "nb", label: "Norsk bokmål" },
  { tag: "ru", label: "Русский" },
  { tag: "zh-CN", label: "简体中文" },
  { tag: "tr", label: "Türkçe" },
];

export const DEFAULT_SYSTEM_PROMPT =
  "You are Vibes AI, an expert music curator and lyric translator. Return concise, accurate JSON responses matching the user's library taste and requested schema.";

export const BACKUP_SECTIONS = [
  { key: "playlists", label: "Playlists", description: "Your custom playlists and ordering preferences.", sinceVersion: 1 },
  { key: "global_settings", label: "Global Settings", description: "Themes, behavior, playback, and app preferences.", sinceVersion: 1 },
  { key: "favorites", label: "Favorites", description: "Songs marked as favorite.", sinceVersion: 1 },
  { key: "lyrics", label: "Saved Lyrics", description: "Lyrics you've saved or imported.", sinceVersion: 1 },
  { key: "search_history", label: "Search History", description: "Recent search terms in the app.", sinceVersion: 1 },
  { key: "transitions", label: "Transition Rules", description: "Custom transition settings between songs.", sinceVersion: 1 },
  { key: "engagement_stats", label: "Engagement Stats", description: "Play count and listening duration per song.", sinceVersion: 1 },
  { key: "playback_history", label: "Playback History", description: "Timeline-based listening history for stats.", sinceVersion: 1 },
  { key: "quick_fill", label: "QuickFill Genres", description: "Custom genres and their icons.", sinceVersion: 3 },
  { key: "artist_images", label: "Artist Images", description: "Cached artist image URLs from Deezer.", sinceVersion: 3 },
  { key: "equalizer", label: "Equalizer", description: "Your custom equalizer presets and audio profiles.", sinceVersion: 3 },
  { key: "ai_usage_logs", label: "AI Activity Logs", description: "History of AI requests and token consumption.", sinceVersion: 4 },
];

export const DEFAULT_PREFERENCES = {
  // Onboarding & Notices
  initialSetupDone: false,
  betaInfoDismissed: false,
  backupInfoDismissed: false,

  // Library & Directories
  allowedDirectories: [],
  blockedDirectories: [],
  minSongDurationMs: 10000,
  minTracksPerAlbum: 1,
  albumArtCacheLimitMb: 500,
  hideLocalMedia: false,
  autoScanLrcFiles: true,
  lyricsSourcePreference: LYRICS_SOURCE_PREFS.EMBEDDED_FIRST,
  lastLibraryTabIndex: 0,
  libraryTabsOrder: [
    LIBRARY_TABS.SONGS,
    LIBRARY_TABS.ALBUMS,
    LIBRARY_TABS.ARTISTS,
    LIBRARY_TABS.PLAYLISTS,
    LIBRARY_TABS.FOLDERS,
    LIBRARY_TABS.LIKED,
  ],
  lastStorageFilter: STORAGE_FILTERS.ALL,
  foldersSource: "INTERNAL",
  isFoldersPlaylistView: false,
  isAlbumsListView: false,
  isGenreGridView: true,

  // Sort Preferences
  songsSortOption: "song_title_az",
  albumsSortOption: "album_title_az",
  artistsSortOption: "artist_name_az",
  playlistsSortOption: "playlist_name_az",
  foldersSortOption: "folder_name_az",
  likedSongsSortOption: "liked_song_date_liked",

  // Multi-Artist Parsing
  artistDelimiters: [";"],
  artistWordDelimiters: [
    "featuring",
    "feat.",
    "feat",
    "ft.",
    "ft",
    "vs.",
    "vs",
    "versus",
    "with",
    "prod.",
    "prod",
  ],
  extractArtistsFromTitle: true,
  groupByAlbumArtist: false,

  // Appearance & Navigation
  appLanguageTag: "",
  appThemeMode: APP_THEME_MODES.DARK,
  playerThemePreference: PLAYER_THEME_PREFERENCES.ALBUM_ART,
  albumArtPaletteStyle: ALBUM_ART_PALETTE_STYLES.TONAL_SPOT,
  albumArtColorAccuracy: 0,
  useSmoothCorners: true,
  disableBlurAllOver: false,
  showScrollbar: true,
  showPlayerFileInfo: true,
  carouselStyle: CAROUSEL_STYLES.ONE_PEEK,
  collagePattern: COLLAGE_PATTERNS.COSMIC_SWIRL,
  collageAutoRotate: false,
  navBarStyle: NAV_BAR_STYLES.DEFAULT,
  navBarCompactMode: false,
  navBarCornerRadius: 32,
  launchTab: LAUNCH_TABS.HOME,
  libraryNavigationMode: LIBRARY_NAV_MODES.TAB_ROW,

  // Lyrics Screen & Experimental
  immersiveLyricsEnabled: true,
  immersiveLyricsTimeout: 4000,
  showLyricsTranslation: true,
  showLyricsRomanization: true,
  lyricsAlignment: "center",
  lyricsKeepScreenOn: false,
  lyricsSyncOffsets: {},
  useAnimatedLyrics: false,
  animatedLyricsBlurEnabled: true,
  animatedLyricsBlurStrength: 2.5,
  albumArtQuality: "HIGH",
  fullPlayerLoadingTweaks: {
    delayAll: false,
    delayAlbumCarousel: false,
    delaySongMetadata: false,
    delayProgressBar: false,
    delayControls: false,
    showPlaceholders: true,
    transparentPlaceholders: false,
    applyPlaceholdersOnClose: false,
    switchOnDragRelease: true,
    contentAppearThresholdPercent: 98,
    contentCloseThresholdPercent: 0,
  },

  // Playback & Transitions
  keepPlayingInBackground: false,
  replayGainEnabled: false,
  replayGainUseAlbumGain: false,
  pauseOnVolumeZero: false,
  isCrossfadeEnabled: true,
  crossfadeDuration: 2000,
  globalTransitionSettings: {
    mode: TRANSITION_MODES.OVERLAP,
    durationMs: 2000,
    curveIn: TRANSITION_CURVES.S_CURVE,
    curveOut: TRANSITION_CURVES.S_CURVE,
  },
  repeatMode: 0,
  isShuffleOn: false,
  persistentShuffleEnabled: false,
  showQueueHistory: false,

  // Behavior
  folderBackGestureNavigation: true,
  tapBackgroundClosesPlayer: true,
  hapticsEnabled: true,

  // Equalizer
  equalizerEnabled: false,
  equalizerPreset: "flat",
  equalizerCustomBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  equalizerViewMode: EQUALIZER_VIEW_MODES.SLIDERS,
  bassBoostEnabled: false,
  bassBoostStrength: 0,
  virtualizerEnabled: false,
  virtualizerStrength: 0,
  loudnessEnhancerEnabled: false,
  loudnessEnhancerStrength: 0,
  customPresets: [],
  pinnedPresets: [],

  // Vibes Sync
  vibesServerUrl: DEFAULT_VIBES_API_URL,
  vibesAutoBackup: false,
  vibesLastSyncTime: 0,

  // AI Integration
  aiProvider: "GEMINI",
  aiSafeTokenLimit: true,
  aiTemperature: 0.7,
  aiTopP: 0.95,
  aiTopK: 40,
  aiMaxTokens: 2048,
  aiPresencePenalty: 0,
  aiFrequencyPenalty: 0,
  aiSampleSize: 60,
  aiDigestMode: "safe",
  aiIncludeExtendedFields: false,
  aiProviderConfigs: {},

  // Home Mixes & QuickFill
  dailyMixSongIds: [],
  yourMixSongIds: [],
  lastDailyMixUpdate: 0,
  customGenres: [],
  customGenreIcons: {},
};
