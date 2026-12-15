import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Check,
  Folder,
  FolderPlus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { computeDailyMixIds } from "../data/dailyMix";
import {
  AI_PROVIDERS,
  APP_LANGUAGES,
  APP_THEME_MODES,
  BACKUP_SECTIONS,
  CAROUSEL_STYLES,
  COLLAGE_PATTERNS,
  DEFAULT_PREFERENCES,
  DEFAULT_SYSTEM_PROMPT,
  LAUNCH_TABS,
  LIBRARY_NAV_MODES,
  LYRICS_SOURCE_PREFS,
  NAV_BAR_STYLES,
  PLAYER_THEME_PREFERENCES,
} from "../data/preferencesSchema";
import { fetchAvailableModels, getProviderConfig } from "../ai/aiClient";
import { applyBackupRestore, exportPxplBackup, pickAndInspectPxplBackup } from "../data/backupManager";
import { clearAllImportedLyrics } from "../lyrics/lyricsRepository";
import { wailsBridge } from "../data/wailsBridge";
import {
  ActionSettingsItem,
  ExpressiveTopBar,
  M3Modal,
  M3Select,
  NavSettingsItem,
  SettingsSubsection,
  SliderSettingsItem,
  SwitchSettingItem,
  ThemeSelectorItem,
} from "../components/m3/M3Primitives";

const CATEGORY_TITLES = {
  library: "Library Settings",
  appearance: "Appearance Settings",
  playback: "Playback & Lyrics",
  behavior: "Behavior Settings",
  ai: "AI Integrations",
  backup_restore: "Backup & Restore",
  developer: "Developer & Cache",
};

export default function SettingsCategoryScreen() {
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const { prefs, setPref, updatePrefs } = usePreferences();
  const { rebuildDatabase, clearSyncCache } = useSync();
  const { regenerateAllPalettes } = useTheme();
  const { showToast } = useToast();

  // Local states for AI / Backup / QuickFill forms
  const [modelsByProvider, setModelsByProvider] = useState({});
  const [fetchingModels, setFetchingModels] = useState(false);
  const [selectedBackupSections, setSelectedBackupSections] = useState(() =>
    BACKUP_SECTIONS.map((s) => s.key)
  );
  const [backupWorking, setBackupWorking] = useState(false);
  const [inspectBackup, setInspectBackup] = useState(null);
  const [restoreSections, setRestoreSections] = useState([]);
  const [newGenreInput, setNewGenreInput] = useState("");

  const aiLogs = useLiveQuery(() => db.ai_usage_logs.orderBy("timestamp").reverse().limit(40).toArray(), []) || [];
  const songs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];
  const engagementRows = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];

  const title = CATEGORY_TITLES[categoryId] || "Settings";

  // Helper to update nested AI provider config cleanly
  const activeProviderMeta = useMemo(
    () => AI_PROVIDERS.find((p) => p.id === prefs.aiProvider) || AI_PROVIDERS[0],
    [prefs.aiProvider]
  );
  const activeProviderCfg = useMemo(
    () => getProviderConfig(prefs, prefs.aiProvider),
    [prefs, prefs.aiProvider]
  );

  const updateProviderField = async (field, value) => {
    const prevAll = prefs.aiProviderConfigs || {};
    const prevOne = prevAll[prefs.aiProvider] || {};
    await setPref("aiProviderConfigs", {
      ...prevAll,
      [prefs.aiProvider]: {
        ...prevOne,
        [field]: value,
      },
    });
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    try {
      const models = await fetchAvailableModels(
        prefs.aiProvider,
        activeProviderCfg.apiKey,
        activeProviderCfg.baseUrl
      );
      setModelsByProvider((prev) => ({ ...prev, [prefs.aiProvider]: models }));
      showToast(`Fetched ${models.length} models for ${activeProviderMeta.displayName}.`, "success");
    } catch (err) {
      showToast(`Model fetch failed: ${err?.message || err}`, "error");
    } finally {
      setFetchingModels(false);
    }
  };

  const handleExportPxpl = async () => {
    setBackupWorking(true);
    try {
      const res = await exportPxplBackup({ selectedKeys: selectedBackupSections, prefs });
      if (res?.saved) {
        showToast(`Exported .pxpl backup (${res.bytes} bytes).`, "success");
      }
    } catch (err) {
      showToast(`Export failed: ${err?.message || err}`, "error");
    } finally {
      setBackupWorking(false);
    }
  };

  const handlePickRestorePxpl = async () => {
    try {
      const res = await pickAndInspectPxplBackup();
      if (!res || res.canceled) return;
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      setInspectBackup(res);
      setRestoreSections(Object.keys(res.modules || {}));
    } catch (err) {
      showToast(`Inspect failed: ${err?.message || err}`, "error");
    }
  };

  const handleConfirmRestore = async () => {
    if (!inspectBackup) return;
    setBackupWorking(true);
    try {
      await applyBackupRestore({
        modules: inspectBackup.modules,
        selectedKeys: restoreSections,
        updatePrefs,
      });
      setInspectBackup(null);
      showToast("Backup restored cleanly.", "success");
    } catch (err) {
      showToast(`Restore failed: ${err?.message || err}`, "error");
    } finally {
      setBackupWorking(false);
    }
  };

  const renderLibrary = () => (
    <div className="space-y-6">
      <SettingsSubsection title="Music Folders">
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-75">Allowed Music Folders</span>
            <button
              type="button"
              onClick={async () => {
                const picked = await wailsBridge.selectDirectory();
                if (!picked) return;
                const next = [...new Set([...(prefs.allowedDirectories || []), picked])];
                await setPref("allowedDirectories", next);
                showToast("Added music folder.", "success");
              }}
              className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary-container)",
                color: "var(--m3-on-primary-container)",
              }}
            >
              <FolderPlus size={14} /> Add Folder
            </button>
          </div>
          {(prefs.allowedDirectories || []).map((dir) => (
            <div
              key={dir}
              className="px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs"
              style={{ backgroundColor: "var(--m3-surface-container)" }}
            >
              <span className="truncate font-mono">{dir}</span>
              <button
                type="button"
                onClick={() =>
                  setPref(
                    "allowedDirectories",
                    (prefs.allowedDirectories || []).filter((d) => d !== dir)
                  )
                }
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-75">Blocked Folders</span>
            <button
              type="button"
              onClick={async () => {
                const picked = await wailsBridge.selectDirectory();
                if (!picked) return;
                const next = [...new Set([...(prefs.blockedDirectories || []), picked])];
                await setPref("blockedDirectories", next);
              }}
              className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              <Folder size={14} /> Block Folder
            </button>
          </div>
          {(prefs.blockedDirectories || []).map((dir) => (
            <div
              key={dir}
              className="px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs"
              style={{ backgroundColor: "var(--m3-surface-container)" }}
            >
              <span className="truncate font-mono">{dir}</span>
              <button
                type="button"
                onClick={() =>
                  setPref(
                    "blockedDirectories",
                    (prefs.blockedDirectories || []).filter((d) => d !== dir)
                  )
                }
                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </SettingsSubsection>

      <SettingsSubsection title="Library Scan & Filters">
        <ActionSettingsItem
          title="Refresh & Re-scan Local Folders"
          subtitle="Clear resolution cache and re-scan music directories while preserving playlists"
          primaryLabel="Rescan"
          onPrimaryAction={clearSyncCache}
        />
        <ActionSettingsItem
          title="Rebuild Library Database"
          subtitle="Rebuild local and cloud track index from scratch"
          primaryLabel="Rebuild"
          onPrimaryAction={rebuildDatabase}
        />
        <SwitchSettingItem
          title="Hide Local Media"
          subtitle="Show cloud/backed-up catalog only in default library views"
          checked={Boolean(prefs.hideLocalMedia)}
          onCheckedChange={(v) => setPref("hideLocalMedia", v)}
        />
        <SliderSettingsItem
          label="Minimum Song Duration"
          value={Math.round((prefs.minSongDurationMs || 10000) / 1000)}
          min={0}
          max={120}
          step={5}
          valueDisplayText={`${Math.round((prefs.minSongDurationMs || 10000) / 1000)}s`}
          onValueChange={(s) => setPref("minSongDurationMs", s * 1000)}
        />
        <SliderSettingsItem
          label="Minimum Tracks Per Album"
          value={Number(prefs.minTracksPerAlbum || 1)}
          min={1}
          max={10}
          step={1}
          valueDisplayText={`${Number(prefs.minTracksPerAlbum || 1)}`}
          onValueChange={(v) => setPref("minTracksPerAlbum", v)}
        />
      </SettingsSubsection>

      <SettingsSubsection title="Lyrics & Multi-Artist Parsing">
        <SwitchSettingItem
          title="Auto-Scan Sidecar .lrc Files"
          subtitle="Load companion .lrc/.ttml files sitting next to local audio files"
          checked={Boolean(prefs.autoScanLrcFiles)}
          onCheckedChange={(v) => setPref("autoScanLrcFiles", v)}
        />
        <ThemeSelectorItem
          label="Lyrics Source Priority"
          options={{
            [LYRICS_SOURCE_PREFS.EMBEDDED_FIRST]: "Embedded First",
            [LYRICS_SOURCE_PREFS.API_FIRST]: "Online LRCLIB First",
            [LYRICS_SOURCE_PREFS.LOCAL_ONLY]: "Local Files Only",
          }}
          selectedKey={prefs.lyricsSourcePreference}
          onSelectionChanged={(v) => setPref("lyricsSourcePreference", v)}
        />
        <NavSettingsItem
          title="Multi-Artist Parsing & Delimiters"
          subtitle="Album Artist grouping, title extraction, character & word splitters"
          onClick={() => navigate("/settings/artists")}
        />
      </SettingsSubsection>

      <SettingsSubsection title="QuickFill Custom Genres">
        <div className="p-4 space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newGenreInput}
              onChange={(e) => setNewGenreInput(e.target.value)}
              placeholder="Add custom genre label..."
              className="flex-1 px-3.5 py-2 rounded-full text-xs outline-none border"
              style={{
                backgroundColor: "var(--m3-surface-container)",
                borderColor: "var(--m3-outline-variant)",
              }}
            />
            <button
              type="button"
              onClick={() => {
                const clean = newGenreInput.trim();
                if (!clean) return;
                setPref("customGenres", [...new Set([...(prefs.customGenres || []), clean])]);
                setNewGenreInput("");
              }}
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              <Plus size={14} /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(prefs.customGenres || []).map((g) => (
              <span
                key={g}
                className="px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                {g}
                <button
                  type="button"
                  onClick={() =>
                    setPref(
                      "customGenres",
                      (prefs.customGenres || []).filter((x) => x !== g)
                    )
                  }
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      </SettingsSubsection>
    </div>
  );

  const renderAppearance = () => (
    <div className="space-y-6">
      <SettingsSubsection title="Theme & Dynamic Color">
        <ThemeSelectorItem
          label="App Theme Mode"
          options={{
            [APP_THEME_MODES.SYSTEM]: "System",
            [APP_THEME_MODES.LIGHT]: "Light",
            [APP_THEME_MODES.DARK]: "Dark",
          }}
          selectedKey={prefs.appThemeMode}
          onSelectionChanged={(v) => setPref("appThemeMode", v)}
        />
        <ThemeSelectorItem
          label="Player Sheet Theme"
          options={{
            [PLAYER_THEME_PREFERENCES.ALBUM_ART]: "Album Art",
            [PLAYER_THEME_PREFERENCES.DYNAMIC]: "Dynamic App",
            [PLAYER_THEME_PREFERENCES.DARK]: "Always Dark",
            [PLAYER_THEME_PREFERENCES.LIGHT]: "Always Light",
          }}
          selectedKey={prefs.playerThemePreference}
          onSelectionChanged={(v) => setPref("playerThemePreference", v)}
        />
        <NavSettingsItem
          title="Album Art Palette Style & Accuracy"
          subtitle={`Current: ${prefs.albumArtPaletteStyle} • Preview live scheme`}
          onClick={() => navigate("/settings/palette-style")}
        />
        <div className="px-5 py-4 flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-[15px]">App Language</div>
            <div className="text-xs opacity-70">Preferred locale label tag</div>
          </div>
          <M3Select
            value={prefs.appLanguageTag || ""}
            onChange={(val) => setPref("appLanguageTag", val)}
            options={APP_LANGUAGES.map((l) => ({ value: l.tag, label: l.label }))}
          />
        </div>
      </SettingsSubsection>

      <SettingsSubsection title="Navigation & Surface Layout">
        <ThemeSelectorItem
          label="Top Navigation Style"
          options={{
            [NAV_BAR_STYLES.DEFAULT]: "Floating Pill",
            [NAV_BAR_STYLES.FULL_WIDTH]: "Compact Square",
          }}
          selectedKey={prefs.navBarStyle}
          onSelectionChanged={(v) => setPref("navBarStyle", v)}
        />
        <NavSettingsItem
          title="Nav Bar Corner Radius"
          subtitle={`${prefs.navBarCornerRadius ?? 32}px rounded pill corners`}
          onClick={() => navigate("/settings/navbar-corner-radius")}
        />
        <SwitchSettingItem
          title="Compact Navigation Bar"
          subtitle="Hide text labels inside floating nav pill"
          checked={Boolean(prefs.navBarCompactMode)}
          onCheckedChange={(v) => setPref("navBarCompactMode", v)}
        />
        <ThemeSelectorItem
          label="Library Navigation Mode"
          options={{
            [LIBRARY_NAV_MODES.TAB_ROW]: "Scrollable Tabs",
            [LIBRARY_NAV_MODES.COMPACT_PILL]: "Compact Menu Pill",
          }}
          selectedKey={prefs.libraryNavigationMode}
          onSelectionChanged={(v) => setPref("libraryNavigationMode", v)}
        />
        <ThemeSelectorItem
          label="Default Launch Tab"
          options={{
            [LAUNCH_TABS.HOME]: "Home",
            [LAUNCH_TABS.SEARCH]: "Search",
            [LAUNCH_TABS.LIBRARY]: "Library",
          }}
          selectedKey={prefs.launchTab}
          onSelectionChanged={(v) => setPref("launchTab", v)}
        />
      </SettingsSubsection>

      <SettingsSubsection title="Player & Home Aesthetics">
        <ThemeSelectorItem
          label="Full Player Carousel Style"
          options={{
            [CAROUSEL_STYLES.NO_PEEK]: "No Peek",
            [CAROUSEL_STYLES.ONE_PEEK]: "One Peek",
            [CAROUSEL_STYLES.TWO_PEEK]: "Two Peek",
          }}
          selectedKey={prefs.carouselStyle}
          onSelectionChanged={(v) => setPref("carouselStyle", v)}
        />
        <ThemeSelectorItem
          label="Home Mix Collage Pattern"
          options={{
            [COLLAGE_PATTERNS.COSMIC_SWIRL]: "Cosmic Swirl",
            [COLLAGE_PATTERNS.HONEYCOMB_GROOVE]: "Honeycomb",
            [COLLAGE_PATTERNS.VINYL_STACK]: "Vinyl Stack",
            [COLLAGE_PATTERNS.PIXEL_MOSAIC]: "Pixel Mosaic",
            [COLLAGE_PATTERNS.STARDUST_SCATTER]: "Stardust",
          }}
          selectedKey={prefs.collagePattern}
          onSelectionChanged={(v) => setPref("collagePattern", v)}
        />
        <SwitchSettingItem
          title="Auto-Rotate Collage Pattern"
          subtitle="Cycle through collage patterns on home launch"
          checked={Boolean(prefs.collageAutoRotate)}
          onCheckedChange={(v) => setPref("collageAutoRotate", v)}
        />
        <SwitchSettingItem
          title="Use Smooth Corners"
          subtitle="Apply expressive rounded squircle card geometry"
          checked={Boolean(prefs.useSmoothCorners)}
          onCheckedChange={(v) => setPref("useSmoothCorners", v)}
        />
        <SwitchSettingItem
          title="Reduce Blur Effects"
          subtitle="Disable frosted backdrop blurs for maximum performance"
          checked={Boolean(prefs.disableBlurAllOver)}
          onCheckedChange={(v) => setPref("disableBlurAllOver", v)}
        />
        <SwitchSettingItem
          title="Show Audio File Technical Info"
          subtitle="Show FLAC/MP3 sample rate & bitrate inside Full Player"
          checked={Boolean(prefs.showPlayerFileInfo)}
          onCheckedChange={(v) => setPref("showPlayerFileInfo", v)}
        />
        <SwitchSettingItem
          title="Show Custom Scrollbars"
          checked={Boolean(prefs.showScrollbar)}
          onCheckedChange={(v) => setPref("showScrollbar", v)}
        />
      </SettingsSubsection>
    </div>
  );

  const renderPlayback = () => {
    const moveTab = (idx, delta) => {
      const arr = [...(prefs.libraryTabsOrder || [])];
      const next = idx + delta;
      if (next < 0 || next >= arr.length) return;
      const [item] = arr.splice(idx, 1);
      arr.splice(next, 0, item);
      setPref("libraryTabsOrder", arr);
    };

    return (
      <div className="space-y-6">
        <SettingsSubsection title="Crossfade, Audio & Window">
          <SwitchSettingItem
            title="Keep Playing in Background"
            subtitle="Minimize window to tray on close while continuing audio playback"
            checked={Boolean(prefs.keepPlayingInBackground)}
            onCheckedChange={(v) => setPref("keepPlayingInBackground", v)}
          />
          <SwitchSettingItem
            title="Crossfade Between Tracks"
            subtitle="Smooth dual-deck audio transitions at track end"
            checked={Boolean(prefs.isCrossfadeEnabled)}
            onCheckedChange={(v) => setPref("isCrossfadeEnabled", v)}
          />
          <SliderSettingsItem
            label="Default Crossfade Duration"
            value={Math.round((prefs.crossfadeDuration || 2000) / 1000)}
            min={0}
            max={12}
            step={1}
            valueDisplayText={`${Math.round((prefs.crossfadeDuration || 2000) / 1000)}s`}
            onValueChange={(s) =>
              updatePrefs({
                crossfadeDuration: s * 1000,
                globalTransitionSettings: {
                  ...(prefs.globalTransitionSettings || {}),
                  durationMs: s * 1000,
                },
              })
            }
          />
          <NavSettingsItem
            title="Global Transition Rules Editor"
            subtitle="Customize mode and fade-in / fade-out curves"
            onClick={() => navigate("/transitions")}
          />
          <NavSettingsItem
            title="10-Band Equalizer & Effects"
            subtitle="Bass boost, virtualizer, loudness enhancer & presets"
            onClick={() => navigate("/equalizer")}
          />
        </SettingsSubsection>

        <SettingsSubsection title="ReplayGain & Queue Behavior">
          <SwitchSettingItem
            title="Enable ReplayGain Normalization"
            subtitle="Normalize loudness across quiet & loud albums using ReplayGain tags"
            checked={Boolean(prefs.replayGainEnabled)}
            onCheckedChange={(v) => setPref("replayGainEnabled", v)}
          />
          <SwitchSettingItem
            title="Prefer Album Gain over Track Gain"
            checked={Boolean(prefs.replayGainUseAlbumGain)}
            onCheckedChange={(v) => setPref("replayGainUseAlbumGain", v)}
          />
          <SwitchSettingItem
            title="Pause When Volume Hits Zero"
            checked={Boolean(prefs.pauseOnVolumeZero)}
            onCheckedChange={(v) => setPref("pauseOnVolumeZero", v)}
          />
          <SwitchSettingItem
            title="Persistent Shuffle State"
            subtitle="Remember shuffle mode between app sessions"
            checked={Boolean(prefs.persistentShuffleEnabled)}
            onCheckedChange={(v) => setPref("persistentShuffleEnabled", v)}
          />
          <SwitchSettingItem
            title="Show History in Queue Sheet"
            checked={Boolean(prefs.showQueueHistory)}
            onCheckedChange={(v) => setPref("showQueueHistory", v)}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Lyrics Experience">
          <SwitchSettingItem
            title="Immersive Lyrics Mode"
            subtitle="Fade controls automatically after inactivity in fullscreen lyrics"
            checked={Boolean(prefs.immersiveLyricsEnabled)}
            onCheckedChange={(v) => setPref("immersiveLyricsEnabled", v)}
          />
          <SliderSettingsItem
            label="Immersive Hide Delay"
            value={Math.round((prefs.immersiveLyricsTimeout || 4000) / 1000)}
            min={2}
            max={12}
            step={1}
            valueDisplayText={`${Math.round((prefs.immersiveLyricsTimeout || 4000) / 1000)}s`}
            onValueChange={(s) => setPref("immersiveLyricsTimeout", s * 1000)}
          />
          <SwitchSettingItem
            title="Show Lyrics Translations"
            checked={Boolean(prefs.showLyricsTranslation)}
            onCheckedChange={(v) => setPref("showLyricsTranslation", v)}
          />
          <SwitchSettingItem
            title="Show Lyrics Romanization"
            subtitle="Offline Hangul, Kana & Cyrillic phonetic guides"
            checked={Boolean(prefs.showLyricsRomanization)}
            onCheckedChange={(v) => setPref("showLyricsRomanization", v)}
          />
          <ThemeSelectorItem
            label="Lyrics Text Alignment"
            options={{ left: "Left", center: "Center", right: "Right" }}
            selectedKey={prefs.lyricsAlignment}
            onSelectionChanged={(v) => setPref("lyricsAlignment", v)}
          />
          <SwitchSettingItem
            title="Keep Screen Awake During Lyrics"
            subtitle="Inhibits OS screensaver while synced lyrics sheet is open"
            checked={Boolean(prefs.lyricsKeepScreenOn)}
            onCheckedChange={(v) => setPref("lyricsKeepScreenOn", v)}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Library Tab Ordering">
          <div className="p-4 space-y-2">
            {(prefs.libraryTabsOrder || []).map((tabId, idx) => (
              <div
                key={tabId}
                className="px-4 py-2.5 rounded-2xl flex items-center justify-between"
                style={{ backgroundColor: "var(--m3-surface-container)" }}
              >
                <span className="text-sm font-bold">{tabId}</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveTab(idx, -1)}
                    className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === (prefs.libraryTabsOrder || []).length - 1}
                    onClick={() => moveTab(idx, 1)}
                    className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SettingsSubsection>
      </div>
    );
  };

  const renderBehavior = () => (
    <div className="space-y-6">
      <SettingsSubsection title="Interaction & Window">
        <SwitchSettingItem
          title="Tap Backdrop to Minimize Player"
          checked={Boolean(prefs.tapBackgroundClosesPlayer)}
          onCheckedChange={(v) => setPref("tapBackgroundClosesPlayer", v)}
        />
        <SwitchSettingItem
          title="Folder Back Navigation Gesture"
          checked={Boolean(prefs.folderBackGestureNavigation)}
          onCheckedChange={(v) => setPref("folderBackGestureNavigation", v)}
        />
        <SwitchSettingItem
          title="UI Micro-Feedback Effects"
          checked={Boolean(prefs.hapticsEnabled)}
          onCheckedChange={(v) => setPref("hapticsEnabled", v)}
        />
      </SettingsSubsection>

      <SettingsSubsection title="Onboarding & Notices">
        <ActionSettingsItem
          title="Launch Onboarding Setup Wizard"
          subtitle="Walk through folders, theme palette, Vibes URL, and .pxpl restore again"
          primaryLabel="Launch Setup"
          onPrimaryAction={() => setPref("initialSetupDone", false)}
        />
        <ActionSettingsItem
          title="Restore Dismissed Home Notices"
          subtitle="Show beta & backup reminder banners again"
          primaryLabel="Reset Banners"
          onPrimaryAction={() => {
            updatePrefs({ betaInfoDismissed: false, backupInfoDismissed: false });
            showToast("Notices reset.", "info");
          }}
        />
      </SettingsSubsection>
    </div>
  );

  const renderAi = () => {
    const models = modelsByProvider[prefs.aiProvider] || [];
    return (
      <div className="space-y-6">
        <SettingsSubsection title="Provider Selection">
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {AI_PROVIDERS.map((p) => {
                const active = prefs.aiProvider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPref("aiProvider", p.id)}
                    className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--m3-primary)"
                        : "var(--m3-surface-container-high)",
                      color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
                    }}
                  >
                    {p.displayName}
                  </button>
                );
              })}
            </div>

            <div className="text-xs opacity-70">
              Source: {activeProviderMeta.source} • Default model: {activeProviderMeta.defaultModel || "custom"}
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold block mb-1">API Key</label>
                <input
                  type="password"
                  value={activeProviderCfg.apiKey || ""}
                  onChange={(e) => updateProviderField("apiKey", e.target.value)}
                  placeholder={prefs.aiProvider === "OLLAMA" ? "Optional for local Ollama" : "Paste API key..."}
                  className="w-full px-4 py-2.5 rounded-xl text-sm outline-none border"
                  style={{
                    backgroundColor: "var(--m3-surface-container)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                />
              </div>

              {activeProviderMeta.hasConfigurableUrl && (
                <div>
                  <label className="text-xs font-bold block mb-1">Base Endpoint URL</label>
                  <input
                    type="url"
                    value={activeProviderCfg.baseUrl || ""}
                    onChange={(e) => updateProviderField("baseUrl", e.target.value)}
                    placeholder="http://localhost:11434/v1"
                    className="w-full px-4 py-2.5 rounded-xl text-sm outline-none border"
                    style={{
                      backgroundColor: "var(--m3-surface-container)",
                      borderColor: "var(--m3-outline-variant)",
                    }}
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold">Model Name</label>
                  <button
                    type="button"
                    onClick={handleFetchModels}
                    disabled={fetchingModels}
                    className="text-xs font-bold flex items-center gap-1 cursor-pointer"
                    style={{ color: "var(--m3-primary)" }}
                  >
                    <RefreshCw size={12} className={fetchingModels ? "animate-spin" : ""} />
                    {fetchingModels ? "Fetching..." : "Fetch Live Models"}
                  </button>
                </div>
                <input
                  type="text"
                  value={activeProviderCfg.model || activeProviderMeta.defaultModel || ""}
                  onChange={(e) => updateProviderField("model", e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl text-sm outline-none border"
                  style={{
                    backgroundColor: "var(--m3-surface-container)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                />
                {models.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {models.slice(0, 12).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updateProviderField("model", m)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer"
                        style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">System Prompt</label>
                <textarea
                  rows={3}
                  value={activeProviderCfg.systemPrompt ?? DEFAULT_SYSTEM_PROMPT}
                  onChange={(e) => updateProviderField("systemPrompt", e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl text-xs outline-none border"
                  style={{
                    backgroundColor: "var(--m3-surface-container)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                />
              </div>
            </div>
          </div>
        </SettingsSubsection>

        <SettingsSubsection title="Generation Parameters & Library Digest">
          <SwitchSettingItem
            title="Safe Token Limit"
            subtitle="Cap prompt library digest to avoid rate limits & context overflows"
            checked={Boolean(prefs.aiSafeTokenLimit)}
            onCheckedChange={(v) => setPref("aiSafeTokenLimit", v)}
          />
          <SliderSettingsItem
            label="Temperature"
            value={Number(prefs.aiTemperature ?? 0.7)}
            min={0}
            max={2}
            step={0.05}
            valueDisplayText={Number(prefs.aiTemperature ?? 0.7).toFixed(2)}
            onValueChange={(v) => setPref("aiTemperature", v)}
          />
          <SliderSettingsItem
            label="Top-P"
            value={Number(prefs.aiTopP ?? 0.95)}
            min={0.1}
            max={1}
            step={0.05}
            valueDisplayText={Number(prefs.aiTopP ?? 0.95).toFixed(2)}
            onValueChange={(v) => setPref("aiTopP", v)}
          />
          <SliderSettingsItem
            label="Max Output Tokens"
            value={Number(prefs.aiMaxTokens ?? 2048)}
            min={256}
            max={8192}
            step={256}
            valueDisplayText={`${Number(prefs.aiMaxTokens ?? 2048)}`}
            onValueChange={(v) => setPref("aiMaxTokens", v)}
          />
          <SliderSettingsItem
            label="Library Sample Size"
            value={Number(prefs.aiSampleSize ?? 60)}
            min={15}
            max={150}
            step={5}
            valueDisplayText={`${Number(prefs.aiSampleSize ?? 60)} songs`}
            onValueChange={(v) => setPref("aiSampleSize", v)}
          />
          <ThemeSelectorItem
            label="AI Digest Privacy Mode"
            options={{ safe: "Safe Metadata", balanced: "Balanced", full: "Full Detail" }}
            selectedKey={prefs.aiDigestMode}
            onSelectionChanged={(v) => setPref("aiDigestMode", v)}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Recent AI Usage Logs">
          <div className="p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs opacity-70">{aiLogs.length} logged requests</span>
              {aiLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => db.ai_usage_logs.clear()}
                  className="text-xs font-bold cursor-pointer"
                  style={{ color: "var(--m3-error)" }}
                >
                  Clear Logs
                </button>
              )}
            </div>
            {aiLogs.length === 0 ? (
              <p className="text-xs opacity-60 py-2">No AI requests logged yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {aiLogs.map((log) => (
                  <div
                    key={log.id}
                    className="px-3 py-2 rounded-xl flex items-center justify-between text-xs"
                    style={{ backgroundColor: "var(--m3-surface-container)" }}
                  >
                    <div>
                      <span className="font-bold">{log.provider}</span> • {log.feature} ({log.model})
                    </div>
                    <span className="font-mono opacity-75">{log.total_tokens} tok</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SettingsSubsection>
      </div>
    );
  };

  const renderBackup = () => (
    <div className="space-y-6">
      <SettingsSubsection title="Export .pxpl Archive (Mobile & Desktop Compatible)">
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold opacity-75">
              Select sections ({selectedBackupSections.length}/{BACKUP_SECTIONS.length})
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedBackupSections(
                  selectedBackupSections.length === BACKUP_SECTIONS.length
                    ? []
                    : BACKUP_SECTIONS.map((s) => s.key)
                )
              }
              className="text-xs font-bold cursor-pointer"
              style={{ color: "var(--m3-primary)" }}
            >
              {selectedBackupSections.length === BACKUP_SECTIONS.length
                ? "Unselect All"
                : "Select All"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {BACKUP_SECTIONS.map((sec) => {
              const checked = selectedBackupSections.includes(sec.key);
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() =>
                    setSelectedBackupSections((prev) =>
                      prev.includes(sec.key)
                        ? prev.filter((k) => k !== sec.key)
                        : [...prev, sec.key]
                    )
                  }
                  className="p-3 rounded-2xl flex items-start gap-2.5 text-left border cursor-pointer"
                  style={{
                    backgroundColor: checked
                      ? "var(--m3-primary-container)"
                      : "var(--m3-surface-container)",
                    color: checked
                      ? "var(--m3-on-primary-container)"
                      : "var(--m3-on-surface)",
                    borderColor: checked ? "var(--m3-primary)" : "transparent",
                  }}
                >
                  <div className="mt-0.5 flex-shrink-0">
                    <Check size={14} className={checked ? "opacity-100" : "opacity-20"} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{sec.label}</div>
                    <div className="text-[11px] opacity-70">{sec.description}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={backupWorking || selectedBackupSections.length === 0}
            onClick={handleExportPxpl}
            className="w-full py-3 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
          >
            <ArchiveRestore size={16} />
            {backupWorking ? "Creating .pxpl Archive..." : "Export .pxpl Backup"}
          </button>
        </div>
      </SettingsSubsection>

      <SettingsSubsection title="Restore from .pxpl Backup">
        <ActionSettingsItem
          title="Import .pxpl Archive"
          subtitle="Supports PXPL v3 ZIP, PXPL v2 Gzip, and Legacy Android backups"
          primaryLabel="Choose .pxpl File"
          onPrimaryAction={handlePickRestorePxpl}
        />
      </SettingsSubsection>
    </div>
  );

  const renderDeveloper = () => (
    <div className="space-y-6">
      <SettingsSubsection title="Experimental & Diagnostics">
        <NavSettingsItem
          title="Experimental Full Player & Lyrics Tweaks"
          subtitle="Animated lyrics blur strength, album art quality, deferred load gates"
          onClick={() => navigate("/settings/experimental")}
        />
        <NavSettingsItem
          title="Device Audio Capabilities & Cache"
          subtitle="Inspect supported codecs, FFmpeg fallback & stream disk cache"
          onClick={() => navigate("/device-capabilities")}
        />
      </SettingsSubsection>

      <SettingsSubsection title="Regenerate & Clean">
        <ActionSettingsItem
          title="Regenerate Daily Mix & Your Mix"
          subtitle="Recompute personalized mixes immediately"
          primaryLabel="Regenerate"
          onPrimaryAction={() => {
            const daily = computeDailyMixIds(songs, engagementRows, 25);
            const yours = computeDailyMixIds(
              [...songs].sort((a, b) => (b.is_liked ? 1 : 0) - (a.is_liked ? 1 : 0)),
              engagementRows,
              25
            );
            updatePrefs({
              dailyMixSongIds: daily,
              yourMixSongIds: yours,
              lastDailyMixUpdate: Date.now(),
            });
            showToast("Regenerated Daily Mix & Your Mix.", "success");
          }}
        />
        <ActionSettingsItem
          title="Regenerate All Cached Album Art Palettes"
          subtitle="Clear palette DB cache and re-extract current track colors"
          primaryLabel="Refresh Palettes"
          onPrimaryAction={async () => {
            await regenerateAllPalettes();
            showToast("Cleared cached palettes.", "success");
          }}
        />
        <ActionSettingsItem
          title="Clear Imported Lyrics Cache"
          primaryLabel="Clear Lyrics"
          onPrimaryAction={async () => {
            await clearAllImportedLyrics();
            showToast("Cleared imported lyrics.", "info");
          }}
        />
        <ActionSettingsItem
          title="Clear Playback & Search History"
          primaryLabel="Clear"
          onPrimaryAction={async () => {
            await db.playback_history.clear();
            await db.search_history.clear();
            showToast("Cleared playback and search history.", "info");
          }}
        />
        <ActionSettingsItem
          title="Reset Preferences to Defaults"
          subtitle="Restore theme, playback, layout, and behavior defaults (keeps setup flag)"
          primaryLabel="Reset"
          onPrimaryAction={async () => {
            await updatePrefs({ ...DEFAULT_PREFERENCES, initialSetupDone: true });
            showToast("Preferences restored to defaults.", "info");
          }}
        />
      </SettingsSubsection>
    </div>
  );

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title={title}
        subtitle={`Settings / ${categoryId}`}
        onBack={() => navigate("/settings")}
      />

      <div className="max-w-3xl mx-auto px-5 pt-6">
        {categoryId === "library" && renderLibrary()}
        {categoryId === "appearance" && renderAppearance()}
        {categoryId === "playback" && renderPlayback()}
        {categoryId === "behavior" && renderBehavior()}
        {categoryId === "ai" && renderAi()}
        {categoryId === "backup_restore" && renderBackup()}
        {categoryId === "developer" && renderDeveloper()}
      </div>

      {/* Restore Preview Modal */}
      <M3Modal
        open={Boolean(inspectBackup)}
        onClose={() => setInspectBackup(null)}
        title="Inspect & Restore .pxpl Archive"
      >
        <div className="p-6 space-y-4">
          {inspectBackup?.manifest && (
            <div
              className="p-3.5 rounded-2xl text-xs space-y-1"
              style={{ backgroundColor: "var(--m3-surface-container-low)" }}
            >
              <div className="font-bold">
                Format: {inspectBackup.format} • App v{inspectBackup.manifest.appVersion || "?"}
              </div>
              <div className="opacity-75">
                Device: {inspectBackup.manifest.deviceModel || "Desktop"} • Created{" "}
                {inspectBackup.manifest.createdAt
                  ? new Date(inspectBackup.manifest.createdAt).toLocaleString()
                  : "Unknown"}
              </div>
            </div>
          )}

          {inspectBackup?.warnings?.length > 0 && (
            <div
              className="p-3 rounded-xl text-xs"
              style={{
                backgroundColor: "var(--m3-error-container)",
                color: "var(--m3-on-error-container)",
              }}
            >
              {inspectBackup.warnings.join(" • ")}
            </div>
          )}

          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {Object.keys(inspectBackup?.modules || {}).map((k) => {
              const checked = restoreSections.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() =>
                    setRestoreSections((prev) =>
                      prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: checked
                      ? "var(--m3-primary-container)"
                      : "var(--m3-surface-container-low)",
                  }}
                >
                  <span>{k}</span>
                  <Check size={14} className={checked ? "opacity-100" : "opacity-20"} />
                </button>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInspectBackup(null)}
              className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={backupWorking || restoreSections.length === 0}
              onClick={handleConfirmRestore}
              className="px-5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              <Sparkles size={13} />
              Restore Selected
            </button>
          </div>
        </div>
      </M3Modal>
    </div>
  );
}
