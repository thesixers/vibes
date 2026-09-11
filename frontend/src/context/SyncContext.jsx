import { createContext, useContext, useState, useEffect, useRef } from "react";
import { db } from "../data/db.ts";
import { addMatchedSong } from "../data/db_utils.ts";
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

  const handleSync = async () => {
    if (!isOnline) {
      showToast("You're offline — sync requires an internet connection.", "info");
      return;
    }
    setSyncing(true);

    try {
      // 1. Load already-indexed paths (songs) + previously-attempted paths (sync_history)
      //    so we never re-query the server for tracks we've already resolved
      const songPaths    = (await db.songs.toArray()).map((s) => s.file_path);
      const historyPaths = (await db.sync_history.toArray()).map((s) => s.file_path);
      const existingPaths = new Set([...songPaths, ...historyPaths]);

      // 2. Scan local ~/Music via Go backend
      const tracks = await LoadMusicLibrary();

      if (!tracks || tracks.length === 0) {
        showToast("No music files found in ~/Music", "info");
        return;
      }

      // 3. For each new track, try up to 4 query variants against the cloud server
      //    Only tracks that pass the match scorer are written to IndexedDB
      let matched = 0;

      for (const track of tracks) {
        if (!track?.path) continue;

        // Skip paths we've already handled
        if (existingPaths.has(track.path)) continue;

        // Build 4 query variants — same strategy as the original app
        const queries = [
          `${track.title || ""} ${track.artist || ""}`,
          track.filename || "",
          track.title   || "",
          `${track.artist || ""} ${track.title || ""}`,
        ];

        let networkError = false;
        let foundMatch  = false;

        for (const query of queries) {
          const q = query.trim();
          if (!q) continue;

          try {
            const res = await fetch(
              `${remoteUrl}/api/tracks/metadata?title=${encodeURIComponent(q)}`,
            );

            if (!res.ok) {
              // 5xx / 429 → network-level failure, don't mark as permanently unmatched
              if (res.status >= 500 || res.status === 429) networkError = true;
              continue;
            }

            const trackData = await res.json();

            if (!verifyMatch(track, trackData)) continue;

            // ✅ Match confirmed — persist with full Spotify metadata
            await addMatchedSong(track, trackData);
            matched++;
            foundMatch = true;
            break; // stop trying other query variants
          } catch {
            networkError = true;
          }
        }

        // Record in sync_history so we never re-query this path on future syncs
        // (only when we completed all queries without a network failure)
        if (!networkError) {
          await db.sync_history.put({
            file_path: track.path,
            synced_at: Date.now(),
          });
        }
      }

      if (matched > 0) {
        showToast(`Added ${matched} matched track${matched !== 1 ? "s" : ""} to your library.`, "success");
      } else {
        showToast("Sync complete — no new matches found.", "info");
      }
    } catch (err) {
      console.error("Error during sync:", err);
      showToast("Sync failed unexpectedly. Check the console.", "error");
    } finally {
      setSyncing(false);
    }
  };

  // Original 5-check match algorithm (threshold 0.75 — same as the Node app)
  const verifyMatch = (localTrack, serverResult) => {
    if (!serverResult) return false;

    const clean = (str) =>
      str
        ?.toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .trim();

    const localTitle  = clean(localTrack.title);
    const serverTitle = clean(serverResult.name);

    const localArtist  = clean((localTrack.artist || "").replaceAll(",", " "));
    const serverArtist = clean(
      (serverResult.artists || [])
        .map((art) => art.name)
        .join(" ")
        .replaceAll(",", " "),
    );

    let totalScore = 0;

    // 1. Title match (weight 0.6)
    if (serverTitle.includes(localTitle) || localTitle.includes(serverTitle)) {
      totalScore += 0.6;
    } else {
      totalScore += stringSimilarity.compareTwoStrings(localTitle, serverTitle) * 0.6;
    }

    // 2. Artist match (weight 0.4)
    if (serverArtist.includes(localArtist) || localArtist.includes(serverArtist)) {
      totalScore += 0.4;
    } else {
      totalScore += stringSimilarity.compareTwoStrings(localArtist, serverArtist) * 0.4;
    }

    // 3. Bonus: ALL individual local artists found in serverArtist (+0.1)
    const localArtistsArray = (localTrack.artist || "").split(" ");
    const allArtistsIncluded = localArtistsArray.every((art) =>
      serverArtist.includes(clean(art)),
    );
    if (allArtistsIncluded) totalScore += 0.1;

    // 4. Bonus: serverTitle contains localArtist (feat. / collab in title) (+0.1)
    if (serverTitle.includes(localArtist) || localArtist.includes(serverTitle)) {
      totalScore += 0.1;
    }

    // 5. Bonus: serverArtist contains localTitle (rare artist-as-title edge case) (+0.1)
    if (serverArtist.includes(localTitle) || localTitle.includes(serverArtist)) {
      totalScore += 0.1;
    }

    return totalScore >= 0.75;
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
