import React, { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Cloud,
  CloudUpload,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { DEFAULT_VIBES_API_URL, normalizeServerUrl } from "../data/utils";
import { ExpressiveTopBar, SettingsSubsection, SwitchSettingItem } from "../components/m3/M3Primitives";

export default function VibesSettingsScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const {
    syncing,
    backingUpAll,
    syncProgress,
    isOnline,
    handleSync,
    testServerConnection,
    backupAllLocalSongs,
  } = useSync();
  const { showToast } = useToast();

  const songs = useLiveQuery(() => db.songs.toArray(), []) || [];
  const [urlInput, setUrlInput] = useState(prefs.vibesServerUrl || DEFAULT_VIBES_API_URL);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  const cloudTracksCount = songs.filter(
    (s) => s.is_backed_up || !s.raw_path
  ).length;
  const localBackupsCount = songs.filter(
    (s) => Boolean(s.raw_path) && s.is_backed_up
  ).length;
  const pendingBackupCount = songs.filter(
    (s) => Boolean(s.raw_path) && s.source_type !== "unresolved" && !s.is_backed_up
  ).length;

  const handleSaveUrl = async () => {
    const normalized = normalizeServerUrl(urlInput);
    setUrlInput(normalized);
    await setPref("vibesServerUrl", normalized);
    showToast(`Saved Vibes server URL: ${normalized}`, "success");
  };

  const handleResetDefault = async () => {
    setUrlInput(DEFAULT_VIBES_API_URL);
    await setPref("vibesServerUrl", DEFAULT_VIBES_API_URL);
    showToast("Reset to default Vibes API URL.", "info");
  };

  const handleTest = async () => {
    setTesting(true);
    const res = await testServerConnection(normalizeServerUrl(urlInput));
    setTestResult(res);
    setTesting(false);
    if (res.ok) {
      showToast(`Connected to Vibes API (HTTP ${res.status}).`, "success");
    } else {
      showToast(`Connection failed: ${res.error || `HTTP ${res.status}`}`, "error");
    }
  };

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Vibes Sync"
        subtitle="Cloud library sync & automatic backup"
        onBack={() => navigate(-1)}
      />

      <div className="max-w-3xl mx-auto px-5 pt-6 space-y-5">
        {/* Unified Vibes Library Summary Card */}
        <section
          className="rounded-[28px] p-5 border space-y-4"
          style={{
            backgroundColor: "var(--m3-surface-container-low)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div className="flex items-start gap-3.5">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{
                backgroundColor: "var(--m3-primary-container)",
                color: "var(--m3-on-primary-container)",
              }}
            >
              <Cloud size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-extrabold font-display-expressive">
                Unified Vibes Library
              </h2>
              <p className="text-xs opacity-75 truncate">{prefs.vibesServerUrl}</p>
            </div>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              {testing ? "Testing..." : "Test"}
            </button>
          </div>

          {/* 2 Stat Boxes */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className="p-4 rounded-2xl"
              style={{ backgroundColor: "var(--m3-surface-container)" }}
            >
              <div className="text-2xl font-extrabold font-display-expressive">
                {cloudTracksCount}
              </div>
              <div className="text-xs opacity-70 mt-0.5">Cloud Tracks</div>
            </div>
            <div
              className="p-4 rounded-2xl"
              style={{ backgroundColor: "var(--m3-surface-container)" }}
            >
              <div className="text-2xl font-extrabold font-display-expressive">
                {localBackupsCount}
              </div>
              <div className="text-xs opacity-70 mt-0.5">
                Local Backups {pendingBackupCount > 0 ? `(${pendingBackupCount} unbacked)` : ""}
              </div>
            </div>
          </div>

          <div className="text-xs opacity-75 space-y-1">
            <div>
              {prefs.vibesLastSyncTime
                ? `Last synced: ${new Date(prefs.vibesLastSyncTime).toLocaleString()}`
                : "Not synced yet"}
            </div>
            <div>{syncProgress?.phase || (syncing ? "Syncing..." : "Idle")}</div>
          </div>

          <div
            className="px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2"
            style={{
              backgroundColor:
                testResult?.ok === false || !isOnline
                  ? "var(--m3-error-container)"
                  : "var(--m3-primary-container)",
              color:
                testResult?.ok === false || !isOnline
                  ? "var(--m3-on-error-container)"
                  : "var(--m3-on-primary-container)",
            }}
          >
            {testResult?.ok === false || !isOnline ? (
              <WifiOff size={15} />
            ) : (
              <CheckCircle2 size={15} />
            )}
            <span>
              {testResult
                ? testResult.ok
                  ? `Connected cleanly (HTTP ${testResult.status})`
                  : `Connection check failed: ${testResult.error || `HTTP ${testResult.status}`}`
                : isOnline
                  ? syncProgress?.phase || "Vibes Server reachable"
                  : "Network offline — playing cached/local media"}
            </span>
          </div>
        </section>

        {/* Sync & Backup Card */}
        <SettingsSubsection title="Sync & Backup">
          <div className="p-5 space-y-3">
            <button
              type="button"
              disabled={syncing}
              onClick={() => handleSync({ fullRescan: false })}
              className="w-full py-3 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--m3-primary)",
                color: "var(--m3-on-primary)",
              }}
            >
              <RefreshCw size={16} className={syncing ? "animate-spin" : ""} />
              {syncing
                ? `${syncProgress?.phase || "Syncing"} (${syncProgress?.processed || 0}/${syncProgress?.total || "?"})`
                : "Sync Vibes Library"}
            </button>

            <button
              type="button"
              disabled={backingUpAll || syncing}
              onClick={backupAllLocalSongs}
              className="w-full py-3 rounded-full text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              <CloudUpload size={16} />
              {backingUpAll
                ? "Uploading Unbacked Tracks..."
                : `Back Up Local Songs${pendingBackupCount > 0 ? ` (${pendingBackupCount})` : ""}`}
            </button>
          </div>

          <SwitchSettingItem
            title="Auto-backup local songs"
            subtitle="Automatically upload unbacked Spotify-resolved local tracks when connected"
            checked={Boolean(prefs.vibesAutoBackup)}
            onCheckedChange={(v) => setPref("vibesAutoBackup", v)}
          />
        </SettingsSubsection>

        {/* Server Endpoint Card */}
        <SettingsSubsection title="Server Endpoint">
          <div className="p-5 space-y-3">
            <div>
              <label className="text-xs font-bold block mb-1.5 opacity-80">
                Vibes API Base URL
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={DEFAULT_VIBES_API_URL}
                className="w-full px-4 py-3 rounded-2xl text-sm outline-none border"
                style={{
                  backgroundColor: "var(--m3-surface-container)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleSaveUrl}
                className="py-2.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-surface-container-high)",
                  color: "var(--m3-on-surface)",
                }}
              >
                Save URL
              </button>
              <button
                type="button"
                onClick={handleResetDefault}
                className="py-2.5 rounded-full text-xs font-bold border cursor-pointer"
                style={{ borderColor: "var(--m3-outline-variant)" }}
              >
                Use Default
              </button>
            </div>
          </div>
        </SettingsSubsection>
      </div>
    </div>
  );
}
