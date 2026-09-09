import { createContext, useContext, useState, useEffect, useRef } from "react";
import { db } from "../data/db.ts";
import { addFullSong } from "../data/db_utils.ts";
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

  // function to sync local music library with spotify database from my server
  const handleSync = async () => {
    if (!isOnline) return;
    setSyncing(true);

    // Load paths from both songs and history
    const songPaths = (await db.songs.toArray()).map((s) => s.file_path);
    const historyPaths = (await db.sync_history.toArray()).map(
      (s) => s.file_path,
    );

    // Use a Set for O(1) lookups
    const existingPaths = new Set([...songPaths, ...historyPaths]);

    const tracks = await LoadMusicLibrary();

    for (const track of tracks) {
      // skip already indexed songs
      if (existingPaths.has(track.path)) continue;

      const queries = [
        `${track.title || ""} ${track.artist || ""}`,
        track.filename || "",
        track.title || "",
        `${track.artist || ""} ${track.title || ""}`,
      ];

      let networkError = false;

      for (let index = 0; index < queries.length; index++) {
        const query = queries[index].trim();
        if (!query) continue;
        try {
          const res = await fetch(
            `${remoteUrl}/api/tracks/metadata?title=${encodeURIComponent(query)}`,
          );

          if (!res.ok) {
            // Track standard server errors to avoid incorrectly marking as permanently unmatchable
            if (res.status >= 500 || res.status === 429) {
              networkError = true;
            }
            continue;
          }

          const trackData = await res.json();

          if (!newVerifyMatch(track, trackData)) continue;

          // if match was found
          await addFullSong({
            ...trackData,
            file_path: track.path,
            is_spotify: true,
          });

          break; // stop querying once matched
        } catch (err) {
          networkError = true;
          // console.warn("Spotify lookup failed:", query, err);
        }
      }

      // Record in history if we completed queries successfully, regardless of match status
      if (!networkError) {
        await db.sync_history.put({
          file_path: track.path,
          synced_at: Date.now(),
        });
      }
    }

    setSyncing(false);
  };

  // this is the new verify match function edit it as you like to improve matching
  const newVerifyMatch = (localTrack, serverResult) => {
    if (!serverResult) return false;

    const clean = (str) =>
      str
        ?.toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .trim();

    const localTitle = clean(localTrack.title);
    const serverTitle = clean(serverResult.name);

    const localArtist = clean(localTrack.artist.replaceAll(",", " "));
    const serverArtist = clean(
      serverResult.artists
        .map((art) => art.name)
        .join(" ")
        .replaceAll(",", " "),
    );

    let totalScore = 0;

    // check if localTitle is included in serverTitle
    if (serverTitle.includes(localTitle) || localTitle.includes(serverTitle)) {
      totalScore += 0.6;
    } else {
      const titleScore = stringSimilarity.compareTwoStrings(
        localTitle,
        serverTitle,
      );
      totalScore += titleScore * 0.6;
    }

    // check if localArtist is included in serverArtist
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

    // check if serverArtist includes all localTrack artists
    const localArtistsArray = localTrack.artist.split(" ");
    let allArtistsIncluded = true;
    for (const art of localArtistsArray) {
      if (!serverArtist.includes(art)) {
        allArtistsIncluded = false;
        break;
      }
    }
    if (allArtistsIncluded) {
      totalScore += 0.1;
    }

    // check if serverTitle includes localArtist
    if (
      serverTitle.includes(localArtist) ||
      localArtist.includes(serverTitle)
    ) {
      totalScore += 0.1;
    }

    // check if serverArtist includes localTitle
    if (
      serverArtist.includes(localTitle) ||
      localTitle.includes(serverArtist)
    ) {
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
    await db.sync_history.clear();
    showToast("Sync cache cleared", "success");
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
