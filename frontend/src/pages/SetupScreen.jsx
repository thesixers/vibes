import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  Folder,
  FolderPlus,
  HardDriveUpload,
  Home,
  LayoutGrid,
  Library,
  Monitor,
  Palette,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import {
  ALBUM_ART_PALETTE_STYLES,
  APP_THEME_MODES,
  BACKUP_SECTIONS,
  LAUNCH_TABS,
  LIBRARY_NAV_MODES,
  NAV_BAR_STYLES,
  PLAYER_THEME_PREFERENCES,
} from "../data/preferencesSchema";
import { applyBackupRestore, pickAndInspectPxplBackup } from "../data/backupManager";
import { normalizeServerUrl } from "../data/utils";
import { wailsBridge } from "../data/wailsBridge";
import { M3Slider, M3Switch, WavySlider } from "../components/m3/M3Primitives";

const SETUP_STEPS = [
  { id: "welcome", title: "Welcome to Vibes Player", subtitle: "Your local music library & Vibes Cloud, unified on desktop" },
  { id: "folders", title: "Choose Music Folders", subtitle: "Pick local directories to scan and exclusions to ignore" },
  { id: "restore", title: "Restore Backup (.pxpl)", subtitle: "Bring playlists, favorites, lyrics, stats & settings from mobile or desktop" },
  { id: "vibes_cloud", title: "Vibes Cloud Sync", subtitle: "Connect to your Vibes API server for metadata matching, streaming & backup" },
  { id: "theme", title: "Theme & Dynamic Colors", subtitle: "Pick your default surface palette and album-art color behavior" },
  { id: "library_layout", title: "Library Navigation Style", subtitle: "Choose how tabs appear inside your Library" },
  { id: "nav_bar", title: "Navigation Bar Layout", subtitle: "Customize floating pill vs full-width dock and corner roundness" },
  { id: "desktop", title: "Desktop Integration", subtitle: "Tray playback, stream caching, crossfade & media key behavior" },
  { id: "finish", title: "All Set", subtitle: "Finish setup and start building your unified library" },
];

export default function SetupScreen({ onComplete }) {
  const { prefs, setPref, updatePrefs } = usePreferences();
  const { testServerConnection, handleSync } = useSync();
  const { showToast } = useToast();

  const [stepIdx, setStepIdx] = useState(0);
  const [cloudOnlyMode, setCloudOnlyMode] = useState(false);
  const [urlInput, setUrlInput] = useState(prefs.vibesServerUrl || "https://vibesapi.hkai.site");
  const [connState, setConnState] = useState(null);
  const [testingConn, setTestingConn] = useState(false);

  const [backupPreview, setBackupPreview] = useState(null);
  const [selectedBackupModules, setSelectedBackupModules] = useState([]);
  const [restoring, setRestoring] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const step = SETUP_STEPS[stepIdx];
  const isLast = stepIdx === SETUP_STEPS.length - 1;

  const canProceedFolders =
    step.id !== "folders" ||
    cloudOnlyMode ||
    (Array.isArray(prefs.allowedDirectories) && prefs.allowedDirectories.length > 0);

  const handleAddFolder = async () => {
    const dir = await wailsBridge.selectDirectory("Add Music Folder");
    if (!dir) return;
    const curr = Array.isArray(prefs.allowedDirectories) ? prefs.allowedDirectories : [];
    if (!curr.includes(dir)) {
      await setPref("allowedDirectories", [...curr, dir]);
    }
    setCloudOnlyMode(false);
  };

  const handleRemoveFolder = async (dir) => {
    const curr = Array.isArray(prefs.allowedDirectories) ? prefs.allowedDirectories : [];
    await setPref(
      "allowedDirectories",
      curr.filter((d) => d !== dir)
    );
  };

  const handleAddBlockedFolder = async () => {
    const dir = await wailsBridge.selectDirectory("Exclude Folder From Scans");
    if (!dir) return;
    const curr = Array.isArray(prefs.blockedDirectories) ? prefs.blockedDirectories : [];
    if (!curr.includes(dir)) {
      await setPref("blockedDirectories", [...curr, dir]);
    }
  };

  const handleRemoveBlocked = async (dir) => {
    const curr = Array.isArray(prefs.blockedDirectories) ? prefs.blockedDirectories : [];
    await setPref(
      "blockedDirectories",
      curr.filter((d) => d !== dir)
    );
  };

  const handlePickBackup = async () => {
    try {
      const inspected = await pickAndInspectPxplBackup();
      if (!inspected) return;
      setBackupPreview(inspected);
      setSelectedBackupModules(Object.keys(inspected.modules || {}));
    } catch (err) {
      showToast(err.message || "Invalid backup file", "error");
    }
  };

  const handleApplyBackup = async () => {
    if (!backupPreview) return;
    setRestoring(true);
    try {
      await applyBackupRestore({
        modules: backupPreview.modules,
        selectedKeys: selectedBackupModules,
        updatePrefs,
      });
      showToast("Backup restored! Jumping to finish.", "success");
      setStepIdx(SETUP_STEPS.length - 1);
    } catch (err) {
      showToast(err.message || "Restore failed", "error");
    } finally {
      setRestoring(false);
    }
  };

  const handleTestVibes = async () => {
    setTestingConn(true);
    const normalized = normalizeServerUrl(urlInput);
    await setPref("vibesServerUrl", normalized);
    setUrlInput(normalized);
    const res = await testServerConnection(normalized);
    setConnState(res);
    setTestingConn(false);
  };

  const handleFinish = async () => {
    setFinishing(true);
    const normalized = normalizeServerUrl(urlInput);
    await updatePrefs({
      vibesServerUrl: normalized,
      initialSetupDone: true,
    });
    setFinishing(false);
    onComplete?.();
    handleSync({ silent: true });
  };

  const progressPct = useMemo(
    () => Math.round(((stepIdx + 1) / SETUP_STEPS.length) * 100),
    [stepIdx]
  );

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
    >
      {/* Top progress bar */}
      <div
        className="h-1.5 w-full"
        style={{ backgroundColor: "var(--m3-surface-container-highest)" }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${progressPct}%`, backgroundColor: "var(--m3-primary)" }}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-8 flex items-center justify-center">
        <div className="w-full max-w-3xl space-y-6">
          <div className="flex items-center justify-between">
            <span
              className="text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full"
              style={{
                backgroundColor: "var(--m3-primary-container)",
                color: "var(--m3-on-primary-container)",
              }}
            >
              Step {stepIdx + 1} of {SETUP_STEPS.length}
            </span>
            {!isLast && step.id !== "welcome" && (
              <button
                type="button"
                onClick={handleFinish}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: "var(--m3-on-surface-variant)" }}
              >
                Skip remaining steps
              </button>
            )}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step.id}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.22 }}
              className="space-y-6"
            >
              <div>
                <h1 className="text-3xl sm:text-4xl font-extrabold font-display-expressive">
                  {step.title}
                </h1>
                <p className="text-sm mt-1.5" style={{ color: "var(--m3-on-surface-variant)" }}>
                  {step.subtitle}
                </p>
              </div>

              {/* STEP 1: WELCOME */}
              {step.id === "welcome" && (
                <div
                  className="rounded-[28px] p-8 space-y-6 border"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <div className="flex items-center gap-5">
                    <img
                      src="/logo_w.jpg"
                      alt="Vibes Player"
                      className="w-20 h-20 rounded-3xl object-cover shadow-xl"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-extrabold">Vibes Player</span>
                        <span
                          className="text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase"
                          style={{
                            backgroundColor: "var(--m3-tertiary-container)",
                            color: "var(--m3-on-tertiary-container)",
                          }}
                        >
                          Desktop Edition
                        </span>
                      </div>
                      <p className="text-sm mt-1" style={{ color: "var(--m3-on-surface-variant)" }}>
                        Expressive Material 3 aesthetic, unified Vibes Cloud &amp; local folders,
                        Spotify-verified matching, synced lyrics, 10-band EQ &amp; smooth transitions.
                      </p>
                    </div>
                  </div>
                  <WavySlider value={68} max={100} isPlaying={true} />
                </div>
              )}

              {/* STEP 2: MUSIC FOLDERS */}
              {step.id === "folders" && (
                <div className="space-y-4">
                  <div
                    className="rounded-3xl p-5 border space-y-4"
                    style={{
                      backgroundColor: "var(--m3-surface-container-low)",
                      borderColor: "var(--m3-outline-variant)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="font-bold flex items-center gap-2">
                        <Folder size={18} style={{ color: "var(--m3-primary)" }} />
                        Music Directories
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddFolder}
                        className="px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: "var(--m3-primary)",
                          color: "var(--m3-on-primary)",
                        }}
                      >
                        <FolderPlus size={15} /> Add Folder
                      </button>
                    </div>

                    {(prefs.allowedDirectories || []).length === 0 ? (
                      <p className="text-xs py-2" style={{ color: "var(--m3-on-surface-variant)" }}>
                        No folders selected yet. Add a folder or enable Cloud-Only mode below.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {prefs.allowedDirectories.map((dir) => (
                          <div
                            key={dir}
                            className="px-4 py-2.5 rounded-2xl flex items-center justify-between text-sm"
                            style={{ backgroundColor: "var(--m3-surface-container)" }}
                          >
                            <span className="truncate font-mono text-xs">{dir}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFolder(dir)}
                              className="p-1.5 rounded-full hover:bg-red-500/20 text-red-400 cursor-pointer"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: "var(--m3-outline-variant)" }}>
                      <div>
                        <div className="text-sm font-semibold">Excluded Subfolders ({(prefs.blockedDirectories || []).length})</div>
                        <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                          Optional directories to skip during scans
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddBlockedFolder}
                        className="px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--m3-surface-container-high)",
                          color: "var(--m3-on-surface)",
                        }}
                      >
                        Exclude Folder
                      </button>
                    </div>
                    {(prefs.blockedDirectories || []).map((dir) => (
                      <div
                        key={dir}
                        className="px-4 py-2 rounded-2xl flex items-center justify-between text-xs"
                        style={{ backgroundColor: "var(--m3-error-container)", color: "var(--m3-on-error-container)" }}
                      >
                        <span className="truncate font-mono">{dir}</span>
                        <button type="button" onClick={() => handleRemoveBlocked(dir)} className="cursor-pointer font-bold">
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCloudOnlyMode((v) => !v)}
                    className="w-full px-5 py-3.5 rounded-2xl border flex items-center justify-between text-sm cursor-pointer"
                    style={{
                      backgroundColor: cloudOnlyMode
                        ? "var(--m3-primary-container)"
                        : "var(--m3-surface-container-low)",
                      borderColor: cloudOnlyMode ? "var(--m3-primary)" : "var(--m3-outline-variant)",
                    }}
                  >
                    <span>Use Vibes Cloud Only (No local music folders required right now)</span>
                    <Check size={17} style={{ opacity: cloudOnlyMode ? 1 : 0.25 }} />
                  </button>
                </div>
              )}

              {/* STEP 3: BACKUP RESTORE */}
              {step.id === "restore" && (
                <div
                  className="rounded-3xl p-6 border space-y-5"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <HardDriveUpload size={22} style={{ color: "var(--m3-primary)" }} />
                      <div>
                        <div className="font-bold">Import a .pxpl Backup</div>
                        <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                          Compatible with backups created on Vibes Player Mobile &amp; Desktop
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handlePickBackup}
                      className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer"
                      style={{
                        backgroundColor: "var(--m3-primary)",
                        color: "var(--m3-on-primary)",
                      }}
                    >
                      Choose .pxpl File
                    </button>
                  </div>

                  {backupPreview && (
                    <div className="space-y-3 pt-3 border-t" style={{ borderColor: "var(--m3-outline-variant)" }}>
                      <div className="text-xs font-semibold" style={{ color: "var(--m3-primary)" }}>
                        Detected {backupPreview.format} • Created{" "}
                        {backupPreview.manifest?.createdAt
                          ? new Date(backupPreview.manifest.createdAt).toLocaleDateString()
                          : "Unknown"}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {BACKUP_SECTIONS.filter((sec) => backupPreview.modules?.[sec.key]).map((sec) => {
                          const selected = selectedBackupModules.includes(sec.key);
                          return (
                            <button
                              key={sec.key}
                              type="button"
                              onClick={() =>
                                setSelectedBackupModules((prev) =>
                                  selected ? prev.filter((k) => k !== sec.key) : [...prev, sec.key]
                                )
                              }
                              className="px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2 cursor-pointer"
                              style={{
                                backgroundColor: selected
                                  ? "var(--m3-primary-container)"
                                  : "var(--m3-surface-container)",
                                color: selected
                                  ? "var(--m3-on-primary-container)"
                                  : "var(--m3-on-surface-variant)",
                              }}
                            >
                              <Check size={14} style={{ opacity: selected ? 1 : 0.2 }} />
                              <span>{sec.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        disabled={restoring || selectedBackupModules.length === 0}
                        onClick={handleApplyBackup}
                        className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--m3-secondary)",
                          color: "var(--m3-on-secondary)",
                        }}
                      >
                        {restoring ? "Restoring..." : "Restore Selected Modules"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 4: VIBES CLOUD */}
              {step.id === "vibes_cloud" && (
                <div
                  className="rounded-3xl p-6 border space-y-5"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Cloud size={22} style={{ color: "var(--m3-primary)" }} />
                    <div>
                      <div className="font-bold">Vibes API Base URL</div>
                      <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                        Used to sync your cloud tracks, resolve Spotify metadata, stream &amp; back up
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      className="flex-1 px-4 py-3 rounded-2xl text-sm outline-none border"
                      style={{
                        backgroundColor: "var(--m3-surface-container)",
                        borderColor: "var(--m3-outline)",
                        color: "var(--m3-on-surface)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleTestVibes}
                      disabled={testingConn}
                      className="px-5 py-3 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: "var(--m3-primary)",
                        color: "var(--m3-on-primary)",
                      }}
                    >
                      <RefreshCw size={14} className={testingConn ? "animate-spin" : ""} />
                      Test &amp; Save
                    </button>
                  </div>
                  {connState && (
                    <div
                      className="px-4 py-2.5 rounded-2xl text-xs font-semibold"
                      style={{
                        backgroundColor: connState.ok
                          ? "var(--m3-primary-container)"
                          : "var(--m3-error-container)",
                        color: connState.ok
                          ? "var(--m3-on-primary-container)"
                          : "var(--m3-on-error-container)",
                      }}
                    >
                      {connState.ok
                        ? `Connected successfully to ${connState.url}`
                        : `Could not reach ${connState.url} (${connState.error || connState.status})`}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <div>
                      <div className="text-sm font-semibold">Auto-backup local resolved songs</div>
                      <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                        Automatically upload unbacked local matches to your Vibes server
                      </div>
                    </div>
                    <M3Switch
                      checked={Boolean(prefs.vibesAutoBackup)}
                      onChange={(v) => setPref("vibesAutoBackup", v)}
                    />
                  </div>
                </div>
              )}

              {/* STEP 5: THEME */}
              {step.id === "theme" && (
                <div className="space-y-4">
                  <div
                    className="rounded-3xl p-5 border space-y-4"
                    style={{
                      backgroundColor: "var(--m3-surface-container-low)",
                      borderColor: "var(--m3-outline-variant)",
                    }}
                  >
                    <div className="font-bold flex items-center gap-2">
                      <Palette size={18} style={{ color: "var(--m3-primary)" }} />
                      App Color Mode
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        [APP_THEME_MODES.DARK, "Dark Plum"],
                        [APP_THEME_MODES.LIGHT, "Light Lavender"],
                        [APP_THEME_MODES.FOLLOW_SYSTEM, "Follow System"],
                      ].map(([mode, label]) => {
                        const active = prefs.appThemeMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setPref("appThemeMode", mode)}
                            className="p-4 rounded-2xl border text-left transition-all cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--m3-primary-container)"
                                : "var(--m3-surface-container)",
                              borderColor: active ? "var(--m3-primary)" : "transparent",
                              color: active
                                ? "var(--m3-on-primary-container)"
                                : "var(--m3-on-surface)",
                            }}
                          >
                            <div className="font-bold text-sm">{label}</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="font-bold pt-2">Player Dynamic Theme &amp; Palette Style</div>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        [PLAYER_THEME_PREFERENCES.ALBUM_ART, "Album Art Colors (Player Only)"],
                        [PLAYER_THEME_PREFERENCES.DYNAMIC, "Global Static / Dynamic"],
                      ].map(([val, label]) => {
                        const active = prefs.playerThemePreference === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setPref("playerThemePreference", val)}
                            className="p-3.5 rounded-2xl text-xs font-bold border text-left cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--m3-secondary-container)"
                                : "var(--m3-surface-container)",
                              borderColor: active ? "var(--m3-secondary)" : "transparent",
                            }}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        [ALBUM_ART_PALETTE_STYLES.TONAL_SPOT, "Tonal Spot"],
                        [ALBUM_ART_PALETTE_STYLES.VIBRANT, "Vibrant"],
                        [ALBUM_ART_PALETTE_STYLES.EXPRESSIVE, "Expressive"],
                        [ALBUM_ART_PALETTE_STYLES.FRUIT_SALAD, "Fruit Salad"],
                      ].map(([key, label]) => {
                        const active = prefs.albumArtPaletteStyle === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setPref("albumArtPaletteStyle", key)}
                            className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--m3-primary)"
                                : "var(--m3-surface-container-high)",
                              color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface)",
                            }}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 6: LIBRARY LAYOUT */}
              {step.id === "library_layout" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    [
                      LIBRARY_NAV_MODES.TAB_ROW,
                      "Classic Tab Row",
                      "Scrollable horizontal tabs for Songs, Albums, Artists, Playlists, Folders & Liked",
                    ],
                    [
                      LIBRARY_NAV_MODES.COMPACT_PILL,
                      "Compact Navigation Pill",
                      "Animated M3 floating section pill with quick modal switcher",
                    ],
                  ].map(([mode, label, desc]) => {
                    const active = prefs.libraryNavigationMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPref("libraryNavigationMode", mode)}
                        className="p-5 rounded-3xl border text-left space-y-4 cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--m3-primary-container)"
                            : "var(--m3-surface-container-low)",
                          borderColor: active ? "var(--m3-primary)" : "var(--m3-outline-variant)",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-base">{label}</span>
                          <LayoutGrid size={18} />
                        </div>
                        <p className="text-xs opacity-80">{desc}</p>
                        {/* Mini Live Header Preview */}
                        <div
                          className="p-3 rounded-2xl flex items-center gap-2 text-[11px] font-bold"
                          style={{ backgroundColor: "var(--m3-surface-container)" }}
                        >
                          {mode === LIBRARY_NAV_MODES.TAB_ROW ? (
                            <>
                              <span className="px-2.5 py-1 rounded-full" style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}>Songs</span>
                              <span className="opacity-65">Albums</span>
                              <span className="opacity-65">Artists</span>
                              <span className="opacity-65">Playlists</span>
                            </>
                          ) : (
                            <span className="px-3.5 py-1.5 rounded-full flex items-center gap-1.5" style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}>
                              Songs ▾
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* STEP 7: NAVBAR LAYOUT */}
              {step.id === "nav_bar" && (
                <div
                  className="rounded-3xl p-6 border space-y-5"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      [NAV_BAR_STYLES.DEFAULT, "Floating Pill Bar"],
                      [NAV_BAR_STYLES.FULL_WIDTH, "Full-Width Dock Bar"],
                    ].map(([val, label]) => {
                      const active = prefs.navBarStyle === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setPref("navBarStyle", val)}
                          className="p-4 rounded-2xl border text-left font-bold text-sm cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--m3-primary-container)"
                              : "var(--m3-surface-container)",
                            borderColor: active ? "var(--m3-primary)" : "transparent",
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Preview */}
                  <div className="flex justify-center py-2">
                    <div
                      className={`px-6 py-2.5 flex items-center justify-around gap-8 shadow-lg transition-all ${
                        prefs.navBarStyle === NAV_BAR_STYLES.FULL_WIDTH ? "w-full" : "w-72"
                      }`}
                      style={{
                        backgroundColor: "var(--m3-surface-container-highest)",
                        borderRadius:
                          prefs.navBarStyle === NAV_BAR_STYLES.FULL_WIDTH
                            ? 0
                            : `${prefs.navBarCornerRadius}px`,
                      }}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--m3-primary)" }}>
                        <Home size={16} /> {!prefs.navBarCompactMode && "Home"}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs opacity-70">
                        <Search size={16} /> {!prefs.navBarCompactMode && "Search"}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs opacity-70">
                        <Library size={16} /> {!prefs.navBarCompactMode && "Library"}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Floating Pill Corner Radius</span>
                      <span>{prefs.navBarCornerRadius}px</span>
                    </div>
                    <M3Slider
                      value={prefs.navBarCornerRadius}
                      min={0}
                      max={60}
                      onChange={(v) => setPref("navBarCornerRadius", v)}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">Compact Nav Bar Mode (Hide labels)</span>
                    <M3Switch
                      checked={Boolean(prefs.navBarCompactMode)}
                      onChange={(v) => setPref("navBarCompactMode", v)}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-semibold">Default Launch Tab</span>
                    <div className="flex gap-2">
                      {[LAUNCH_TABS.HOME, LAUNCH_TABS.SEARCH, LAUNCH_TABS.LIBRARY].map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setPref("launchTab", tab)}
                          className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                          style={{
                            backgroundColor:
                              prefs.launchTab === tab
                                ? "var(--m3-primary)"
                                : "var(--m3-surface-container-high)",
                            color:
                              prefs.launchTab === tab
                                ? "var(--m3-on-primary)"
                                : "var(--m3-on-surface)",
                          }}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 8: DESKTOP INTEGRATION */}
              {step.id === "desktop" && (
                <div
                  className="rounded-3xl p-6 border space-y-5"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Monitor size={20} style={{ color: "var(--m3-primary)" }} />
                    <span className="font-bold">Desktop Media &amp; Caching</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">Keep playing in background on window close</div>
                      <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                        Hides window instead of quitting so MPRIS &amp; audio continue uninterrupted
                      </div>
                    </div>
                    <M3Switch
                      checked={Boolean(prefs.keepPlayingInBackground)}
                      onChange={(v) => setPref("keepPlayingInBackground", v)}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold">Smooth Crossfade Transitions</div>
                      <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                        Overlap tracks smoothly between songs using dual audio decks
                      </div>
                    </div>
                    <M3Switch
                      checked={Boolean(prefs.isCrossfadeEnabled)}
                      onChange={(v) => setPref("isCrossfadeEnabled", v)}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Cloud Stream &amp; Artwork Cache Limit</span>
                      <span>{prefs.albumArtCacheLimitMb} MB</span>
                    </div>
                    <M3Slider
                      value={prefs.albumArtCacheLimitMb}
                      min={100}
                      max={1500}
                      step={50}
                      onChange={(v) => setPref("albumArtCacheLimitMb", v)}
                    />
                  </div>
                </div>
              )}

              {/* STEP 9: FINISH */}
              {step.id === "finish" && (
                <div
                  className="rounded-3xl p-8 border space-y-4 text-center"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <div
                    className="w-16 h-16 mx-auto rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: "var(--m3-primary-container)",
                      color: "var(--m3-on-primary-container)",
                    }}
                  >
                    <Sparkles size={28} />
                  </div>
                  <h2 className="text-2xl font-extrabold">Ready to Listen!</h2>
                  <p className="text-sm max-w-md mx-auto" style={{ color: "var(--m3-on-surface-variant)" }}>
                    Your folders, Vibes Cloud sync ({urlInput}), dynamic album-art palette, and desktop audio engine are configured.
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Bottom Nav Actions */}
          <div className="flex items-center justify-between pt-4">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="px-5 py-3 rounded-full text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-35"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              <ArrowLeft size={16} /> Previous
            </button>

            {isLast ? (
              <button
                type="button"
                disabled={finishing}
                onClick={handleFinish}
                className="px-7 py-3 rounded-full text-sm font-bold flex items-center gap-2 shadow-lg cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-primary)",
                  color: "var(--m3-on-primary)",
                }}
              >
                <Check size={17} /> {finishing ? "Starting..." : "Finish & Sync Library"}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canProceedFolders}
                onClick={() => setStepIdx((i) => Math.min(SETUP_STEPS.length - 1, i + 1))}
                className="px-7 py-3 rounded-full text-sm font-bold flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: "var(--m3-primary)",
                  color: "var(--m3-on-primary)",
                }}
              >
                Next <ArrowRight size={17} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
