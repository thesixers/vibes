import { createContext, useContext, useState, useEffect, useRef } from "react";
import { db } from "../data/db.ts";
import { addLocalSongs, updateSongWithSpotify } from "../data/db_utils.ts";
import stringSimilarity from "string-similarity";
import useOnlineStatus from "../hooks/useOnlineStatus.jsx";
import { remoteUrl } from "../data/utils.js";
import { useToast } from "./ToastContext";
import { LoadMusicLibrary, GetTrackBuffer } from "../../wailsjs/go/main/App";

const SyncContext = createContext();

export const SyncProvider = ({ children }) => {
  const { showToast } = useToast();
  const [syncing, setSyncing] = useState(false);
  const [showPlaylistForm, setShowPlaylistForm] = useState(false);
  const [backUpIdList, setBackUpIdList] = useState([]);
  const isOnline = useOnlineStatus();
  const backUpMap = useRef(new Map());

  // Function to sync local music library immediately, then enrich with Spotify metadata if online
  const handleSync = async () => {
    setSyncing(true);

    try {
      // 1. Instantly scan local audio files from the OS Music folder
      const tracks = await LoadMusicLibrary();

      if (!tracks || tracks.length === 0) {
        showToast("No music files found in ~/Music", "info");
        setSyncing(false);
        return;
      }

      // 2. Immediately ingest local tracks into Dexie so they appear on screen instantly!
      await addLocalSongs(tracks);
      showToast(`Synced ${tracks.length} tracks from ~/Music`, "success");

      // 3. If offline, local sync is completely done
      if (!isOnline) {
        setSyncing(false);
        return;
      }

      // 4. Quick health check on remote Spotify metadata server (2s timeout)
      let serverAvailable = false;
      try {
        const pingCtrl = new AbortController();
        const pingTimer = setTimeout(() => pingCtrl.abort(), 2000);
        const testRes = await fetch(`${remoteUrl}/api/tracks/metadata?title=test`, {
          signal: pingCtrl.signal,
        });
        clearTimeout(pingTimer);
        if (testRes.ok || testRes.status < 500) {
          serverAvailable = true;
        }
      } catch {
        serverAvailable = false;
      }

      if (!serverAvailable) {
        // Metadata server is offline/unreachable; local library is already active and ready
        setSyncing(false);
        return;
      }

      // 5. In the background, enrich tracks that have not been matched with Spotify yet
      const allSongs = await db.songs.toArray();
      const unSynced = allSongs.filter((s) => !s.is_spotify);

      for (const song of unSynced) {
        const queries = [song.title].filter(Boolean);

        for (const query of queries) {
          try {
            const reqCtrl = new AbortController();
            const reqTimer = setTimeout(() => reqCtrl.abort(), 3000);
            const res = await fetch(
              `${remoteUrl}/api/tracks/metadata?title=${encodeURIComponent(query)}`,
              { signal: reqCtrl.signal }
            );
            clearTimeout(reqTimer);

            if (!res.ok) continue;

            const trackData = await res.json();
            if (trackData && newVerifyMatch(song, trackData)) {
              await updateSongWithSpotify(song.file_path, trackData);
              break;
            }
          } catch {
            // Timeout or network error, skip gracefully
          }
        }
      }
    } catch (err) {
      console.error("Error during sync:", err);
    } finally {
      setSyncing(false);
    }
  };

  // Verify match function to check if server result matches local track
  const newVerifyMatch = (localTrack, serverResult) => {
    if (!serverResult) return false;

    const clean = (str) =>
      str
        ?.toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .trim();

    const localTitle = clean(localTrack.title);
    const serverTitle = clean(serverResult.name);

    const localArtist = clean((localTrack.artist || "").replaceAll(",", " "));
    const serverArtist = clean(
      (serverResult.artists || [])
        .map((art) => art.name)
        .join(" ")
        .replaceAll(",", " "),
    );

    let totalScore = 0;

    // Check if localTitle is included in serverTitle
    if (serverTitle.includes(localTitle) || localTitle.includes(serverTitle)) {
      totalScore += 0.6;
    } else {
      const titleScore = stringSimilarity.compareTwoStrings(
        localTitle,
        serverTitle,
      );
      totalScore += titleScore * 0.6;
    }

    // Check if localArtist is included in serverArtist
    if (
      serverArtist.includes(localArtist) ||
      localArtist.includes(serverArtist)
    ) {
      totalScore += 0.4;
    } else {
      const artistScore = stringSimilarity.compareTwoStrings(
        localArtist,
        serverArtist,
      );
      totalScore += artistScore * 0.4;
    }

    return totalScore >= 0.7;
  };

  const insertTrackToBackUp = (track) => {
    if (!track) return;
    setBackUpIdList([...backUpIdList, track.id]);
    backUpMap.current.set(track.id, { ...track, status: "pending" });
  };

  const backUpTrack = async (trackId) => {
    const track = backUpMap.current.get(trackId);
    if (!track || track.status !== "pending" || track.is_backed_up) return;

    try {
      // check if the song is already backedup
      const isBackedUp = await fetch(
        `${remoteUrl}/api/tracks/checkbackup/${track.id}`,
      );
      const { isUploaded } = await isBackedUp.json();

      if (isBackedUp.ok && isUploaded) {
        updateBackupState(track, "complete");
        return;
      }

      if (!isBackedUp.ok) throw new Error("something happened");

      const { buffer, contentType, fileName } =
        await GetTrackBuffer(track.file_path);

      if (!buffer) {
        showToast(
          "File not found for backup. It may have been moved or deleted.",
          "error",
        );
        return;
      }

      let rawBuffer = buffer;
      if (typeof buffer === "string") {
        const binaryStr = atob(buffer);
        const len = binaryStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        rawBuffer = bytes.buffer;
      }

      const blob = new Blob([rawBuffer], { type: contentType });
      const formData = new FormData();
      formData.append("file", blob, fileName);
      formData.append(
        "metadata",
        JSON.stringify({ ...track, file_path: null, fileName }),
      );

      const res = await fetch(`${remoteUrl}/api/tracks/upload`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        updateBackupState(track, "complete");
      } else {
        throw new Error(`Backup failed with status ${res.status}`);
      }
    } catch (err) {
      console.warn("Backup failed for track:", track.title, err);
      updateBackupState(track, "failed");
    }
  };

  const updateBackupState = async (track, status) => {
    backUpMap.current.set(track.id, { ...track, status });
    setBackUpIdList((prev) => prev.filter((id) => id !== track.id));
    if (status == "complete")
      await db.songs.update(track.id, { is_backed_up: true });
  };

  const removeTrackFromBackUp = (trackId) => {
    backUpMap.current.delete(trackId);
  };

  const getTrackBackUpStatus = (trackId) => {
    const track = backUpMap.current.get(trackId);
    return track ? track.status : null;
  };

  useEffect(() => {
    if (!backUpIdList.length || !isOnline) return;
    const syncBackUpTracks = async () => {
      const treshHold = 3;
      const tracksToBackUp = backUpIdList.slice(0, treshHold);

      await Promise.all(tracksToBackUp.map((id) => backUpTrack(id)));
    };

    syncBackUpTracks();
  }, [backUpIdList, isOnline]);

  const clearSyncCache = async () => {
    await db.songs.clear();
    await db.albums.clear();
    await db.artists.clear();
    await db.sync_history.clear();
    showToast("Library cleared. Re-syncing fresh data...", "success");
    await handleSync();
  };

  const value = {
    syncing,
    setSyncing,
    showPlaylistForm,
    setShowPlaylistForm,
    isOnline,
    handleSync,
    insertTrackToBackUp,
    backUpIdList,
    getTrackBackUpStatus,
    removeTrackFromBackUp,
    clearSyncCache,
  };

  useEffect(() => {
    handleSync();
  }, []);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
};

export const useSync = () => useContext(SyncContext);
