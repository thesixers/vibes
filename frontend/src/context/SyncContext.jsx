import { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { db } from "../data/db";
import {
  addMatchedSong,
  addUnresolvedLocalSong,
  backfillLegacySongMetadata,
  promoteCloudSongToLocal,
  upsertCloudSong,
} from "../data/db_utils";
import { buildSearchQueries, verifyMatch } from "../data/trackMatcher.js";
import useOnlineStatus from "../hooks/useOnlineStatus";
import {
  DEFAULT_VIBES_API_URL,
  getCloudDownloadUrl,
  normalizeServerUrl,
} from "../data/utils";
import { usePreferences } from "./PreferencesContext";
import { useToast } from "./ToastContext";
import { wailsBridge } from "../data/wailsBridge";

const SyncContext = createContext(null);

export const SyncProvider = ({ children }) => {
  const { showToast } = useToast();
  const { prefs, setPref } = usePreferences();
  const isOnline = useOnlineStatus();

  const [syncing, setSyncing] = useState(false);
  const [backingUpAll, setBackingUpAll] = useState(false);
  const [syncProgress, setSyncProgress] = useState({
    phase: "",
    processed: 0,
    total: 0,
    percent: 0,
  });
  const [showPlaylistForm, setShowPlaylistForm] = useState(false);
  const [backUpIdList, setBackUpIdList] = useState([]);
  const [downloadingIds, setDownloadingIds] = useState([]);

  const backUpMap = useRef(new Map());
  const syncLockRef = useRef(false);
  const backupAllLockRef = useRef(false);
  const initialTriggeredRef = useRef(false);

  const serverUrl = normalizeServerUrl(prefs.vibesServerUrl || DEFAULT_VIBES_API_URL);

  const testServerConnection = useCallback(
    async (candidateUrl) => {
      const target = normalizeServerUrl(candidateUrl || serverUrl);
      try {
        const res = await fetch(`${target}/api/tracks/tracks?page=1&limit=1`);
        return { ok: res.ok, status: res.status, url: target };
      } catch (err) {
        return { ok: false, status: 0, error: String(err), url: target };
      }
    },
    [serverUrl]
  );

  const fetchCloudCatalog = useCallback(
    async (baseUrl) => {
      let page = 1;
      const limit = 100;
      let totalPages = 1;
      let synced = 0;

      while (page <= totalPages) {
        const res = await fetch(
          `${baseUrl}/api/tracks/tracks?page=${page}&limit=${limit}`
        );
        if (!res.ok) {
          throw new Error(`Vibes server responded with ${res.status}`);
        }
        const payload = await res.json();
        const items = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.tracks)
            ? payload.tracks
            : Array.isArray(payload?.data)
              ? payload.data
              : [];
        totalPages = Number(payload?.totalPages || payload?.pagination?.totalPages || 1);

        for (const track of items) {
          const outcome = await upsertCloudSong(track);
          if (outcome === "added") synced++;
        }
        page++;
        if (items.length === 0) break;
      }
      return synced;
    },
    []
  );

  const hydrateArtistImageIfNeeded = useCallback(async (artist) => {
    if (!artist || (Array.isArray(artist.images) && artist.images.length > 0)) return;
    if (Date.now() - (artist.updated_at || 0) < 7 * 24 * 60 * 60 * 1000) return;
    try {
      const resp = await wailsBridge.httpRequest({
        method: "GET",
        url: `https://api.deezer.com/search/artist?q=${encodeURIComponent(artist.name)}&limit=1`,
      });
      if (resp?.ok && resp.body) {
        const parsed = JSON.parse(resp.body);
        const hit = parsed?.data?.[0];
        const imgUrl = hit?.picture_xl || hit?.picture_big || hit?.picture_medium;
        if (imgUrl) {
          await db.artists.update(artist.id, {
            images: [{ url: imgUrl, width: 500, height: 500 }],
            updated_at: Date.now(),
          });
        }
      }
    } catch {
      // Best-effort only
    }
  }, []);

  const handleSync = useCallback(
    async ({ fullRescan = false, silent = false } = {}) => {
      if (syncLockRef.current) return;
      syncLockRef.current = true;
      setSyncing(true);

      let matched = 0;
      let cloudAdded = 0;
      let unresolvedAdded = 0;

      try {
        // 1. Pull Vibes Cloud catalog when online
        if (isOnline) {
          setSyncProgress({ phase: "Syncing Vibes Cloud library...", processed: 0, total: 1, percent: 8 });
          try {
            cloudAdded = await fetchCloudCatalog(serverUrl);
            await setPref("vibesLastSyncTime", Date.now());
          } catch (cloudErr) {
            console.warn("Vibes cloud catalog sync skipped:", cloudErr);
          }
        }

        // 2. Scan allowed local folders excluding blocked subdirectories
        setSyncProgress({ phase: "Scanning local music folders...", processed: 0, total: 1, percent: 22 });
        const scannedTracks = await wailsBridge.scanMusicDirectories(
          prefs.allowedDirectories,
          prefs.blockedDirectories
        );

        const activePathSet = new Set(
          (scannedTracks || []).map((t) => t?.path).filter(Boolean)
        );

        // Clean deleted local paths cleanly (cloud-backed songs fall back to cloud, unbacked removed)
        const existingLocalSongs = await db.songs
          .filter((s) => Boolean(s.file_path))
          .toArray();
        for (const existing of existingLocalSongs) {
          if (!activePathSet.has(existing.file_path)) {
            if (existing.is_backed_up && existing.spotify_id) {
              await db.songs.update(existing.id, {
                file_path: "",
                raw_path: "",
                source_type: "cloud",
              });
            } else {
              await db.songs.delete(existing.id);
            }
            await db.vibes_local_sync_cache.delete(existing.file_path);
          }
        }

        if (!scannedTracks || scannedTracks.length === 0) {
          if (!silent) {
            showToast(
              cloudAdded > 0
                ? `Synced ${cloudAdded} cloud track${cloudAdded === 1 ? "" : "s"}.`
                : "Sync complete.",
              "info"
            );
          }
          return;
        }

        const cacheRows = fullRescan ? [] : await db.vibes_local_sync_cache.toArray();
        const cacheMap = new Map(cacheRows.map((c) => [c.file_path, c]));
        const existingUnresolvedByPath = new Set(
          existingLocalSongs
            .filter((s) => s.source_type === "unresolved")
            .map((s) => s.file_path)
        );
        const indexedSongsByPath = new Set(
          (await db.songs.filter((s) => Boolean(s.file_path)).toArray())
            .filter((s) => !(fullRescan && existingUnresolvedByPath.has(s.file_path)))
            .map((s) => s.file_path)
        );

        if (fullRescan && existingUnresolvedByPath.size > 0) {
          for (const uPath of existingUnresolvedByPath) {
            const stale = await db.songs.where("file_path").equals(uPath).first();
            if (stale && stale.source_type === "unresolved") {
              await db.songs.delete(stale.id);
            }
          }
        }

        const pendingTracks = [];
        for (const track of scannedTracks) {
          if (!track?.path || indexedSongsByPath.has(track.path)) continue;
          const cached = cacheMap.get(track.path);
          if (cached?.status === "matched" && cached.track_json) {
            try {
              const parsed = JSON.parse(cached.track_json);
              const out = await addMatchedSong(track, parsed);
              if (out === "added" || out === "upgraded") matched++;
              continue;
            } catch {
              // Fall through to re-resolve
            }
          } else if (cached?.status === "unresolved") {
            const out = await addUnresolvedLocalSong(track, prefs);
            if (out === "added") unresolvedAdded++;
            continue;
          }
          pendingTracks.push(track);
        }

        // 3. Resolve unindexed local tracks online, or place offline/unmatched tracks under UNRESOLVED cleanly
        const total = pendingTracks.length;
        let processed = 0;

        if (!isOnline) {
          for (const track of pendingTracks) {
            const out = await addUnresolvedLocalSong(track, prefs);
            if (out === "added") unresolvedAdded++;
            processed++;
            setSyncProgress({
              phase: "Indexing local library (offline)...",
              processed,
              total,
              percent: 30 + Math.round((processed / Math.max(total, 1)) * 68),
            });
          }
        } else {
          const CONCURRENCY = 3;
          let cursor = 0;

          const resolveOneTrack = async (track) => {
            const queries = buildSearchQueries(track);
            let networkError = false;
            let matchedData = null;

            for (const q of queries) {
              try {
                const res = await fetch(
                  `${serverUrl}/api/tracks/metadata?title=${encodeURIComponent(q)}`
                );
                if (!res.ok) {
                  if (res.status === 429) {
                    networkError = true;
                    await new Promise((r) => setTimeout(r, 1200));
                    break;
                  }
                  if (res.status >= 500) networkError = true;
                  continue;
                }
                const trackData = await res.json();
                if (!verifyMatch(track, trackData)) continue;
                matchedData = trackData;
                break;
              } catch {
                networkError = true;
                break;
              }
            }

            if (matchedData) {
              const outcome = await addMatchedSong(track, matchedData);
              if (outcome === "added" || outcome === "upgraded") matched++;
              await db.vibes_local_sync_cache.put({
                file_path: track.path,
                status: "matched",
                spotify_id: String(matchedData.spotify_id || matchedData.id || ""),
                track_json: JSON.stringify(matchedData),
                updated_at: Date.now(),
              });
            } else {
              const out = await addUnresolvedLocalSong(track, prefs);
              if (out === "added") unresolvedAdded++;
              if (!networkError) {
                await db.vibes_local_sync_cache.put({
                  file_path: track.path,
                  status: "unresolved",
                  updated_at: Date.now(),
                });
              }
            }

            processed++;
            setSyncProgress({
              phase: "Resolving tracks against Vibes & Spotify...",
              processed,
              total,
              percent: 30 + Math.round((processed / Math.max(total, 1)) * 68),
            });
          };

          const workers = Array.from(
            { length: Math.min(CONCURRENCY, pendingTracks.length) },
            async () => {
              while (cursor < pendingTracks.length) {
                const next = pendingTracks[cursor++];
                await resolveOneTrack(next);
              }
            }
          );
          await Promise.all(workers);
        }

        // Auto-backup newly matched tracks if enabled
        if (isOnline && prefs.vibesAutoBackup) {
          const candidates = await db.songs
            .filter(
              (s) =>
                s.source_type === "local" &&
                Boolean(s.spotify_id) &&
                Boolean(s.file_path) &&
                !s.is_backed_up
            )
            .toArray();
          if (candidates.length > 0) {
            setBackUpIdList((prev) => [
              ...new Set([...prev, ...candidates.map((c) => c.id)]),
            ]);
            candidates.forEach((c) => {
              backUpMap.current.set(c.id, { ...c, status: "pending" });
            });
          }
        }

        if (!silent) {
          const parts = [];
          if (cloudAdded > 0) parts.push(`${cloudAdded} cloud`);
          if (matched > 0) parts.push(`${matched} matched local`);
          if (unresolvedAdded > 0) parts.push(`${unresolvedAdded} unresolved`);
          showToast(
            parts.length > 0
              ? `Synced ${parts.join(", ")} track${parts.length > 1 ? "s" : ""}.`
              : "Library is up to date.",
            parts.length > 0 ? "success" : "info"
          );
        }
      } catch (err) {
        console.error("Error during sync:", err);
        if (!silent) showToast("Sync failed unexpectedly.", "error");
      } finally {
        syncLockRef.current = false;
        setSyncing(false);
        setSyncProgress({ phase: "", processed: 0, total: 0, percent: 0 });
      }
    },
    [isOnline, serverUrl, prefs, setPref, fetchCloudCatalog, showToast]
  );

  const insertTrackToBackUp = useCallback((track) => {
    if (!track) return;
    setBackUpIdList((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
    backUpMap.current.set(track.id, { ...track, status: "pending" });
  }, []);

  const updateBackupState = useCallback(async (track, status) => {
    backUpMap.current.set(track.id, { ...track, status });
    setBackUpIdList((prev) => prev.filter((id) => id !== track.id));
    if (status === "complete") {
      await db.songs.update(track.id, { is_backed_up: true });
    }
  }, []);

  const backUpTrack = useCallback(
    async (trackOrId) => {
      const id = typeof trackOrId === "string" ? trackOrId : trackOrId?.id;
      const track =
        (typeof trackOrId === "object" ? trackOrId : null) ||
        backUpMap.current.get(id) ||
        (id ? await db.songs.get(id) : null);

      if (!track || track.is_backed_up) return false;
      const spotifyId = String(track.spotify_id || "").trim();
      if (!spotifyId || !track.file_path) {
        updateBackupState(track, "failed");
        return false;
      }

      try {
        const checkResp = await fetch(
          `${serverUrl}/api/tracks/checkbackup/${encodeURIComponent(spotifyId)}`
        );
        if (checkResp.ok) {
          const { isUploaded } = await checkResp.json();
          if (isUploaded) {
            await updateBackupState(track, "complete");
            return true;
          }
        }

        const bufPayload = await wailsBridge.getTrackBuffer(
          track.raw_path || track.file_path
        );
        if (!bufPayload?.buffer) {
          await updateBackupState(track, "failed");
          return false;
        }

        let rawBuffer = bufPayload.buffer;
        if (typeof bufPayload.buffer === "string") {
          const binaryStr = atob(bufPayload.buffer);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          rawBuffer = bytes.buffer;
        } else if (Array.isArray(bufPayload.buffer)) {
          rawBuffer = new Uint8Array(bufPayload.buffer).buffer;
        }

        const blob = new Blob([rawBuffer], {
          type: bufPayload.contentType || "audio/mpeg",
        });
        const formData = new FormData();
        formData.append("file", blob, bufPayload.fileName);
        formData.append(
          "metadata",
          JSON.stringify({
            ...track,
            spotify_id: spotifyId,
            file_path: null,
            fileName: bufPayload.fileName,
          })
        );

        const uploadRes = await fetch(`${serverUrl}/api/tracks/upload`, {
          method: "POST",
          body: formData,
        });
        if (!uploadRes.ok) {
          await updateBackupState(track, "failed");
          return false;
        }

        await updateBackupState(track, "complete");
        return true;
      } catch (err) {
        console.warn("Backup failed:", track.title, err);
        await updateBackupState(track, "failed");
        return false;
      }
    },
    [serverUrl, updateBackupState]
  );

  const backupAllLocalSongs = useCallback(async () => {
    if (!isOnline) {
      showToast("Connect to the internet to back up local songs.", "info");
      return;
    }
    if (backupAllLockRef.current) return;
    backupAllLockRef.current = true;
    setBackingUpAll(true);

    try {
      const pending = await db.songs
        .filter(
          (s) =>
            s.source_type === "local" &&
            Boolean(s.spotify_id) &&
            Boolean(s.file_path) &&
            !s.is_backed_up
        )
        .toArray();

      let uploaded = 0;
      let failed = 0;
      for (let i = 0; i < pending.length; i++) {
        setSyncProgress({
          phase: `Backing up (${i + 1}/${pending.length})...`,
          processed: i + 1,
          total: pending.length,
          percent: Math.round(((i + 1) / Math.max(pending.length, 1)) * 100),
        });
        const ok = await backUpTrack(pending[i]);
        if (ok) uploaded++;
        else failed++;
      }

      showToast(
        pending.length === 0
          ? "All resolved local songs are already backed up."
          : `Backed up ${uploaded} track${uploaded === 1 ? "" : "s"}${failed > 0 ? ` (${failed} failed)` : ""}.`,
        failed > 0 ? "info" : "success"
      );
    } finally {
      backupAllLockRef.current = false;
      setBackingUpAll(false);
      setSyncProgress({ phase: "", processed: 0, total: 0, percent: 0 });
    }
  }, [isOnline, backUpTrack, showToast]);

  const downloadCloudTrack = useCallback(
    async (song) => {
      if (!song) return null;
      const spotifyId = String(song.spotify_id || song.id || "").trim();
      if (!spotifyId) return null;
      if (downloadingIds.includes(song.id)) return null;

      setDownloadingIds((prev) => [...prev, song.id]);
      try {
        const res = await wailsBridge.downloadTrackToLocal({
          url: getCloudDownloadUrl(spotifyId, serverUrl),
          spotifyId,
          title: song.title || "Untitled",
          artist: song.artist || "",
          album: song.album || "",
          albumArtist: song.album_artist || song.artist || "",
          genre: song.genre || "",
          releaseDate: song.release_date || "",
          trackNumber: Number(song.track_number) || 1,
          artworkUrl: song.images?.[0]?.url || "",
          targetDir: "",
        });
        if (!res?.raw_path) {
          throw new Error("Download failed");
        }
        const tech = await wailsBridge.getTrackTechInfo(res.raw_path);
        await promoteCloudSongToLocal(song.id, res, tech);
        showToast(`Downloaded "${song.title}" for offline playback.`, "success");
        return res;
      } catch (err) {
        console.error("Download track failed:", err);
        showToast(`Could not download "${song.title}".`, "error");
        return null;
      } finally {
        setDownloadingIds((prev) => prev.filter((id) => id !== song.id));
      }
    },
    [serverUrl, downloadingIds, showToast]
  );

  const removeTrackFromBackUp = (trackId) => backUpMap.current.delete(trackId);
  const getTrackBackUpStatus = (trackId) =>
    backUpMap.current.get(trackId)?.status || null;

  useEffect(() => {
    if (!backUpIdList.length || !isOnline) return;
    const batch = backUpIdList.slice(0, 3);
    Promise.all(batch.map((id) => backUpTrack(id)));
  }, [backUpIdList, isOnline, backUpTrack]);

  const clearSyncCache = useCallback(async () => {
    await db.vibes_local_sync_cache.clear();
    await db.sync_history.clear();
    showToast("Rebuild started — re-scanning library...", "info");
    await handleSync({ fullRescan: true });
  }, [handleSync, showToast]);

  const rebuildDatabase = useCallback(async () => {
    await db.songs.clear();
    await db.albums.clear();
    await db.artists.clear();
    await db.vibes_local_sync_cache.clear();
    await db.sync_history.clear();
    showToast("Library rebuilt from scratch...", "info");
    await handleSync({ fullRescan: true });
  }, [handleSync, showToast]);

  useEffect(() => {
    if (!initialTriggeredRef.current && prefs.initialSetupDone) {
      initialTriggeredRef.current = true;
      backfillLegacySongMetadata()
        .catch(() => {})
        .finally(() => {
          handleSync({ silent: true });
        });
    }
  }, [prefs.initialSetupDone, handleSync]);

  const value = {
    syncing,
    backingUpAll,
    syncProgress,
    setSyncing,
    showPlaylistForm,
    setShowPlaylistForm,
    isOnline,
    handleSync,
    testServerConnection,
    insertTrackToBackUp,
    backUpTrack,
    backupAllLocalSongs,
    downloadCloudTrack,
    downloadingIds,
    backUpIdList,
    getTrackBackUpStatus,
    removeTrackFromBackUp,
    clearSyncCache,
    rebuildDatabase,
    hydrateArtistImageIfNeeded,
  };

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
};

export const useSync = () => useContext(SyncContext);
