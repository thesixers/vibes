import React, { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckSquare,
  ChevronDown,
  CloudDownload,
  CloudUpload,
  Crosshair,
  Disc,
  Edit3,
  FileUp,
  Folder,
  FolderMinus,
  Grid,
  Heart,
  Layers,
  List,
  ListMusic,
  Music,
  Play,
  Plus,
  PlusSquare,
  RefreshCw,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  User,
  X,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { toggleFavoriteSong } from "../data/db_utils";
import { filterSongsByStorageAndPrefs, sortSongsList } from "../data/dailyMix";
import { importPlaylistFromM3u } from "../data/m3uManager";
import {
  LIBRARY_NAV_MODES,
  LIBRARY_TABS,
  STORAGE_FILTERS,
} from "../data/preferencesSchema";
import { resolveTrackArtworkUrl } from "../data/utils";
import { wailsBridge } from "../data/wailsBridge";
import { M3Modal, SmartArtwork } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";
import PlaylistCreationModal from "../components/PlaylistCreationModal";

const TAB_LABELS = {
  [LIBRARY_TABS.SONGS]: "Songs",
  [LIBRARY_TABS.ALBUMS]: "Albums",
  [LIBRARY_TABS.ARTISTS]: "Artists",
  [LIBRARY_TABS.PLAYLISTS]: "Playlists",
  [LIBRARY_TABS.FOLDERS]: "Folders",
  [LIBRARY_TABS.LIKED]: "Liked",
};

const STORAGE_LABELS = {
  [STORAGE_FILTERS.ALL]: "All",
  [STORAGE_FILTERS.OFFLINE]: "Local",
  [STORAGE_FILTERS.ONLINE]: "Cloud",
  [STORAGE_FILTERS.UNRESOLVED]: "Unresolved",
};

export default function LibraryScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const {
    currentTrack,
    isPlaying,
    playPlaylist,
    addToQueue,
    playNextInQueue,
  } = usePlayer();
  const {
    syncing,
    handleSync,
    insertTrackToBackUp,
    downloadCloudTrack,
    downloadingIds,
  } = useSync();
  const { showToast } = useToast();

  const tabOrder = Array.isArray(prefs.libraryTabsOrder) && prefs.libraryTabsOrder.length
    ? prefs.libraryTabsOrder
    : Object.values(LIBRARY_TABS);

  const [activeTab, setActiveTab] = useState(
    tabOrder[prefs.lastLibraryTabIndex] || LIBRARY_TABS.SONGS
  );
  const [storageFilter, setStorageFilter] = useState(
    prefs.lastStorageFilter || STORAGE_FILTERS.ALL
  );
  const [currentFolder, setCurrentFolder] = useState("");

  // Multi-selection state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedSongIds, setSelectedSongIds] = useState([]);

  // Sheets & Modals
  const [showTabPillModal, setShowTabPillModal] = useState(false);
  const [showReorderTabs, setShowReorderTabs] = useState(false);
  const [showSortModal, setShowSortModal] = useState(false);
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [infoSong, setInfoSong] = useState(null);
  const [editSongs, setEditSongs] = useState(null);
  const [addPlaylistIds, setAddPlaylistIds] = useState(null);

  const listTopRef = useRef(null);

  const allSongs = useLiveQuery(() => db.songs.toArray(), []) || [];
  const allAlbums = useLiveQuery(() => db.albums.toArray(), []) || [];
  const allArtists = useLiveQuery(() => db.artists.toArray(), []) || [];
  const allPlaylists = useLiveQuery(() => db.playlists.toArray(), []) || [];
  const engagementRows = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];

  const selectTab = (tabId, idx) => {
    setActiveTab(tabId);
    setSelectionMode(false);
    setSelectedSongIds([]);
    setPref("lastLibraryTabIndex", idx);
  };

  const cycleStorageFilter = (next) => {
    setStorageFilter(next);
    setPref("lastStorageFilter", next);
  };

  // Filtered + Sorted Songs
  const filteredSongs = useMemo(() => {
    const base = filterSongsByStorageAndPrefs(allSongs, storageFilter, prefs);
    return sortSongsList(base, prefs.songsSortOption, engagementRows);
  }, [allSongs, storageFilter, prefs, engagementRows]);

  const likedSongs = useMemo(() => {
    const liked = filteredSongs.filter((s) => Boolean(s.is_liked));
    return sortSongsList(liked, prefs.songsSortOption, engagementRows);
  }, [filteredSongs, prefs.songsSortOption, engagementRows]);

  // Albums respecting minTracksPerAlbum & StorageFilter
  const filteredAlbums = useMemo(() => {
    const songsByAlbum = new Map();
    for (const s of filteredSongs) {
      if (!s.album_id) continue;
      const arr = songsByAlbum.get(s.album_id) || [];
      arr.push(s);
      songsByAlbum.set(s.album_id, arr);
    }
    const minTracks = Number(prefs.minTracksPerAlbum || 1);
    const enriched = allAlbums
      .map((alb) => ({
        ...alb,
        tracks: songsByAlbum.get(alb.id) || [],
      }))
      .filter((alb) => alb.tracks.length >= minTracks);

    const opt = prefs.albumsSortOption || "album_title_az";
    return enriched.sort((a, b) => {
      if (opt === "album_title_za") return b.title.localeCompare(a.title);
      if (opt === "album_release_date") {
        return String(b.release_date || "").localeCompare(String(a.release_date || ""));
      }
      return a.title.localeCompare(b.title);
    });
  }, [allAlbums, filteredSongs, prefs.minTracksPerAlbum, prefs.albumsSortOption]);

  // Artists matching filtered songs (excluding empty/Unknown Artist placeholders unless viewing Unresolved)
  const filteredArtists = useMemo(() => {
    const countsById = new Map();
    const countsByName = new Map();
    const isUnknown = (n) => {
      const low = String(n || "").trim().toLowerCase();
      return !low || low === "unknown" || low === "unknown artist" || low === "<unknown>";
    };

    for (const s of filteredSongs) {
      if (Array.isArray(s.artist_ids) && s.artist_ids.length > 0) {
        for (const aId of s.artist_ids) {
          countsById.set(aId, (countsById.get(aId) || 0) + 1);
        }
      } else if (!isUnknown(s.artist)) {
        for (const part of String(s.artist).split(/\s*,\s*/)) {
          const clean = part.trim().toLowerCase();
          if (clean) countsByName.set(clean, (countsByName.get(clean) || 0) + 1);
        }
      }
    }

    const list = allArtists
      .filter((a) => {
        if (isUnknown(a.name) && storageFilter !== STORAGE_FILTERS.UNRESOLVED) return false;
        const c = (countsById.get(a.id) || 0) + (countsByName.get((a.name || "").trim().toLowerCase()) || 0);
        return c > 0;
      })
      .map((a) => ({
        ...a,
        songCount:
          (countsById.get(a.id) || 0) +
          (countsByName.get((a.name || "").trim().toLowerCase()) || 0),
      }));
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [allArtists, filteredSongs, storageFilter]);

  // Folders grouped map
  const folderGroups = useMemo(() => {
    const map = new Map();
    for (const s of allSongs) {
      if (!(s.raw_path || s.file_path)) continue;
      if (storageFilter === STORAGE_FILTERS.UNRESOLVED && s.source_type !== "unresolved") continue;
      if (storageFilter !== STORAGE_FILTERS.UNRESOLVED && s.source_type === "unresolved") continue;
      const folder = s.folder_path || "Local Music";
      const arr = map.get(folder) || [];
      arr.push(s);
      map.set(folder, arr);
    }
    return Array.from(map.entries())
      .map(([path, tracks]) => ({
        path,
        name: path.split(/[\\/]/).filter(Boolean).pop() || path,
        tracks,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allSongs, storageFilter]);

  const activeFolderTracks = useMemo(() => {
    if (!currentFolder) return [];
    const hit = folderGroups.find((f) => f.path === currentFolder);
    return hit ? hit.tracks : [];
  }, [folderGroups, currentFolder]);

  // Selection helpers
  const toggleSongSelected = (song) => {
    setSelectedSongIds((prev) =>
      prev.includes(song.id) ? prev.filter((id) => id !== song.id) : [...prev, song.id]
    );
  };

  const visibleSongList =
    activeTab === LIBRARY_TABS.LIKED
      ? likedSongs
      : activeTab === LIBRARY_TABS.FOLDERS && currentFolder
        ? activeFolderTracks
        : filteredSongs;

  const selectedSongsObjects = useMemo(
    () => visibleSongList.filter((s) => selectedSongIds.includes(s.id)),
    [visibleSongList, selectedSongIds]
  );

  // Batch Operations
  const handleBatchLike = async () => {
    const allLiked = selectedSongsObjects.every((s) => s.is_liked);
    for (const s of selectedSongsObjects) {
      if (allLiked || !s.is_liked) {
        await toggleFavoriteSong(s.id);
      }
    }
    showToast(allLiked ? "Removed from favorites." : "Added selection to favorites.", "success");
  };

  const handleBatchExportZip = async () => {
    const paths = selectedSongsObjects
      .map((s) => s.raw_path || s.file_path)
      .filter(Boolean);
    if (paths.length === 0) {
      showToast("None of the selected tracks have local files.", "info");
      return;
    }
    const dest = await wailsBridge.saveFile(
      "Export Selected Tracks (.zip)",
      "vibes_selection.zip",
      "ZIP Archive (*.zip)",
      "*.zip"
    );
    if (!dest) return;
    await wailsBridge.exportTracksZip(paths, dest);
    showToast(`Exported ${paths.length} tracks to ZIP.`, "success");
  };

  const handleBatchBackupOrDownload = async () => {
    for (const s of selectedSongsObjects) {
      if ((s.raw_path || s.file_path) && s.source_type === "local" && !s.is_backed_up) {
        insertTrackToBackUp(s);
      } else if (!(s.raw_path || s.file_path) && s.spotify_id) {
        await downloadCloudTrack(s);
      }
    }
    showToast("Started batch Vibes Cloud sync operations.", "info");
  };

  const handleImportM3u = async () => {
    try {
      const res = await importPlaylistFromM3u();
      if (res) {
        showToast(`Imported "${res.title}" (${res.matchedCount} matched songs).`, "success");
      }
    } catch (err) {
      showToast(err.message || "M3U import failed.", "error");
    }
  };

  const handleExcludeFolder = async (folderPath) => {
    const blocked = Array.isArray(prefs.blockedDirectories) ? prefs.blockedDirectories : [];
    if (!blocked.includes(folderPath)) {
      await setPref("blockedDirectories", [...blocked, folderPath]);
      showToast(`Excluded ${folderPath}. Rescanning...`, "info");
      await handleSync({ fullRescan: true, silent: true });
    }
  };

  const handleLocateCurrent = () => {
    if (!currentTrack) return;
    const el = document.getElementById(`lib-song-${currentTrack.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleMainAction = () => {
    if (activeTab === LIBRARY_TABS.PLAYLISTS) {
      setShowCreatePlaylist(true);
      return;
    }
    if (activeTab === LIBRARY_TABS.LIKED) {
      if (likedSongs.length) {
        playPlaylist([...likedSongs].sort(() => Math.random() - 0.5), 0, { sourceName: "Liked Songs" });
      }
      return;
    }
    if (activeTab === LIBRARY_TABS.ALBUMS) {
      if (filteredAlbums.length) {
        const randAlb = filteredAlbums[Math.floor(Math.random() * filteredAlbums.length)];
        playPlaylist(randAlb.tracks, 0, { sourceName: randAlb.title });
      }
      return;
    }
    if (activeTab === LIBRARY_TABS.ARTISTS) {
      if (filteredArtists.length) {
        const randArt = filteredArtists[Math.floor(Math.random() * filteredArtists.length)];
        const artSongs = filteredSongs.filter((s) => (s.artist_ids || []).includes(randArt.id));
        if (artSongs.length) playPlaylist(artSongs, 0, { sourceName: randArt.name });
      }
      return;
    }
    if (visibleSongList.length) {
      playPlaylist([...visibleSongList].sort(() => Math.random() - 0.5), 0, { sourceName: "Library Shuffle" });
    }
  };

  const moveTabOrder = async (idx, delta) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= tabOrder.length) return;
    const copy = [...tabOrder];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    await setPref("libraryTabsOrder", copy);
  };

  return (
    <div
      className="min-h-full pb-28 px-6 sm:px-10 pt-6"
      style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
    >
      <div ref={listTopRef} className="max-w-6xl mx-auto space-y-5">
        {/* Top Library Header & Tab Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl sm:text-4xl font-extrabold font-display-expressive">
              Library
            </h1>

            {prefs.libraryNavigationMode === LIBRARY_NAV_MODES.COMPACT_PILL && (
              <button
                type="button"
                onClick={() => setShowTabPillModal(true)}
                className="px-4 py-2 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-primary-container)",
                  color: "var(--m3-on-primary-container)",
                }}
              >
                <span>{TAB_LABELS[activeTab]}</span>
                <ChevronDown size={15} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* StorageFilter Pills (ALL, OFFLINE, ONLINE, UNRESOLVED) */}
            <div
              className="flex items-center p-1 rounded-full border"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline-variant)",
              }}
            >
              {Object.values(STORAGE_FILTERS).map((sf) => {
                const active = storageFilter === sf;
                return (
                  <button
                    key={sf}
                    type="button"
                    onClick={() => cycleStorageFilter(sf)}
                    className="px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? "var(--m3-primary)" : "transparent",
                      color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
                    }}
                  >
                    {STORAGE_LABELS[sf]}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowReorderTabs(true)}
              className="p-2 rounded-full cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              title="Reorder Library Tabs"
            >
              <Layers size={16} />
            </button>
          </div>
        </header>

        {/* TAB_ROW Mode (Default) */}
        {prefs.libraryNavigationMode !== LIBRARY_NAV_MODES.COMPACT_PILL && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {tabOrder.map((tabId, idx) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => selectTab(tabId, idx)}
                  className="px-5 py-2.5 rounded-full text-xs font-bold flex-shrink-0 cursor-pointer transition-all"
                  style={{
                    backgroundColor: active
                      ? "var(--m3-primary)"
                      : "var(--m3-surface-container-low)",
                    color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
                  }}
                >
                  {TAB_LABELS[tabId]}
                </button>
              );
            })}
          </div>
        )}

        {/* Action Row OR Selection Action Row */}
        {selectionMode ? (
          <div
            className="px-4 py-3 rounded-3xl flex flex-wrap items-center justify-between gap-3 sticky top-2 z-20 shadow-xl border"
            style={{
              backgroundColor: "var(--m3-primary-container)",
              color: "var(--m3-on-primary-container)",
              borderColor: "var(--m3-primary)",
            }}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectionMode(false);
                  setSelectedSongIds([]);
                }}
                className="p-1.5 rounded-full hover:bg-black/15 cursor-pointer"
              >
                <X size={17} />
              </button>
              <span className="text-sm font-extrabold">
                {selectedSongIds.length} Selected
              </span>
              <button
                type="button"
                onClick={() =>
                  setSelectedSongIds(
                    selectedSongIds.length === visibleSongList.length
                      ? []
                      : visibleSongList.map((s) => s.id)
                  )
                }
                className="text-xs font-bold underline cursor-pointer"
              >
                {selectedSongIds.length === visibleSongList.length ? "None" : "Select All"}
              </button>
            </div>

            {selectedSongsObjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    playPlaylist(selectedSongsObjects, 0, { sourceName: "Selected Songs" })
                  }
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <Play size={13} /> Play
                </button>
                <button
                  type="button"
                  onClick={() => addToQueue(selectedSongsObjects)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <PlusSquare size={13} /> Queue
                </button>
                <button
                  type="button"
                  onClick={() => setAddPlaylistIds(selectedSongIds)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <ListMusic size={13} /> Playlist
                </button>
                <button
                  type="button"
                  onClick={handleBatchLike}
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <Heart size={13} /> Like
                </button>
                <button
                  type="button"
                  onClick={() => setEditSongs(selectedSongsObjects)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <Edit3 size={13} /> Edit Tags
                </button>
                <button
                  type="button"
                  onClick={handleBatchExportZip}
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <Share2 size={13} /> ZIP
                </button>
                <button
                  type="button"
                  onClick={handleBatchBackupOrDownload}
                  className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 bg-white/15 cursor-pointer"
                >
                  <CloudUpload size={13} /> Cloud
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleMainAction}
                className="px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md"
                style={{
                  backgroundColor: "var(--m3-primary)",
                  color: "var(--m3-on-primary)",
                }}
              >
                {activeTab === LIBRARY_TABS.PLAYLISTS ? (
                  <>
                    <Plus size={15} /> New Playlist
                  </>
                ) : (
                  <>
                    <Shuffle size={15} /> Shuffle
                  </>
                )}
              </button>

              {activeTab === LIBRARY_TABS.PLAYLISTS && (
                <button
                  type="button"
                  onClick={handleImportM3u}
                  className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                >
                  <FileUp size={14} /> Import .m3u
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowSortModal(true)}
                className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                <ArrowUpDown size={14} /> Sort &amp; View
              </button>

              {(activeTab === LIBRARY_TABS.SONGS ||
                activeTab === LIBRARY_TABS.LIKED ||
                activeTab === LIBRARY_TABS.FOLDERS) && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectionMode(true)}
                    className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                  >
                    <CheckSquare size={14} /> Select
                  </button>
                  {currentTrack && (
                    <button
                      type="button"
                      onClick={handleLocateCurrent}
                      className="p-2.5 rounded-full cursor-pointer"
                      style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                      title="Locate current playing song"
                    >
                      <Crosshair size={15} />
                    </button>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleSync()}
              disabled={syncing}
              className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container)" }}
            >
              <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
              <span>Rescan</span>
            </button>
          </div>
        )}

        {/* TAB CONTENT */}
        {(activeTab === LIBRARY_TABS.SONGS || activeTab === LIBRARY_TABS.LIKED) && (
          <div className="space-y-1.5">
            {visibleSongList.length === 0 ? (
              <div className="py-20 text-center text-sm opacity-65 space-y-2">
                <Music size={34} className="mx-auto opacity-45" />
                <div>
                  {storageFilter === STORAGE_FILTERS.UNRESOLVED
                    ? "No unresolved local files — every local song matched Spotify!"
                    : "No songs match this tab & storage filter."}
                </div>
              </div>
            ) : (
              visibleSongList.map((song, idx) => (
                <div id={`lib-song-${song.id}`} key={song.id}>
                  <SongRow
                    song={song}
                    isCurrent={currentTrack?.id === song.id}
                    isPlaying={isPlaying}
                    selectionMode={selectionMode}
                    selected={selectedSongIds.includes(song.id)}
                    isDownloading={downloadingIds.includes(song.id)}
                    onSelect={toggleSongSelected}
                    onLongPressOrToggleSelect={(s) => {
                      setSelectionMode(true);
                      toggleSongSelected(s);
                    }}
                    onPlay={() =>
                      playPlaylist(visibleSongList, idx, {
                        sourceName:
                          activeTab === LIBRARY_TABS.LIKED ? "Liked Songs" : "Library Songs",
                      })
                    }
                    onToggleLike={(s) => toggleFavoriteSong(s.id)}
                    onBackup={(s) => insertTrackToBackUp(s)}
                    onDownload={(s) => downloadCloudTrack(s)}
                    onMore={(s) => setInfoSong(s)}
                  />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === LIBRARY_TABS.ALBUMS && (
          <div
            className={
              prefs.isAlbumsListView
                ? "space-y-2"
                : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4"
            }
          >
            {filteredAlbums.map((alb) => (
              <div
                key={alb.id}
                onClick={() => navigate(`/album/${encodeURIComponent(alb.id)}`)}
                className={`rounded-3xl border cursor-pointer hover:brightness-110 transition ${
                  prefs.isAlbumsListView
                    ? "p-3 flex items-center gap-4"
                    : "p-3.5 space-y-2.5"
                }`}
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              >
                <SmartArtwork
                  src={alb.images?.[0]?.url || resolveTrackArtworkUrl(alb.tracks[0])}
                  className={prefs.isAlbumsListView ? "w-14 h-14" : "w-full aspect-square"}
                  rounded="rounded-2xl"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold truncate">{alb.title}</div>
                  <div className="text-xs truncate opacity-75">
                    {alb.artist_name || "Unknown Artist"} • {alb.tracks.length} tracks
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === LIBRARY_TABS.ARTISTS && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {filteredArtists.map((art) => (
              <div
                key={art.id}
                onClick={() => navigate(`/artist/${encodeURIComponent(art.id)}`)}
                className="p-4 rounded-3xl border flex items-center gap-3.5 cursor-pointer hover:brightness-110 transition"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              >
                <SmartArtwork
                  src={art.images?.[0]?.url}
                  className="w-14 h-14"
                  rounded="rounded-full"
                  iconSize={20}
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">{art.name}</div>
                  <div className="text-xs opacity-70">{art.songCount} tracks</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === LIBRARY_TABS.PLAYLISTS && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {allPlaylists.map((pl) => (
              <div
                key={pl.id}
                onClick={() => navigate(`/playlist/${pl.id}`)}
                className="p-4 rounded-3xl border flex items-center gap-4 cursor-pointer hover:brightness-110 transition"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              >
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                  style={{
                    backgroundColor: pl.icon_color || "var(--m3-primary-container)",
                    color: "#FFFFFF",
                  }}
                >
                  {pl.cover_image?.url ? (
                    <img src={pl.cover_image.url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <ListMusic size={22} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold truncate">{pl.title}</div>
                  <div className="text-xs opacity-70">
                    {(pl.song_ids || []).length} tracks
                    {pl.is_smart ? " • Smart" : pl.is_ai_generated ? " • AI Mix" : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === LIBRARY_TABS.FOLDERS && (
          <div className="space-y-4">
            {currentFolder && (
              <button
                type="button"
                onClick={() => setCurrentFolder("")}
                className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                ← All Folders ({currentFolder})
              </button>
            )}

            {!currentFolder ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {folderGroups.map((f) => (
                  <div
                    key={f.path}
                    onClick={() => setCurrentFolder(f.path)}
                    className="p-4 rounded-3xl border flex items-center justify-between gap-3 cursor-pointer hover:brightness-110 transition"
                    style={{
                      backgroundColor: "var(--m3-surface-container-low)",
                      borderColor: "var(--m3-outline-variant)",
                    }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                        style={{
                          backgroundColor: "var(--m3-primary-container)",
                          color: "var(--m3-on-primary-container)",
                        }}
                      >
                        <Folder size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold truncate">{f.name}</div>
                        <div className="text-xs opacity-70 truncate">{f.tracks.length} songs</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleExcludeFolder(f.path);
                      }}
                      className="p-2 rounded-full hover:bg-red-500/20 text-red-400 cursor-pointer"
                      title="Exclude folder from scans"
                    >
                      <FolderMinus size={16} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                {activeFolderTracks.map((song, idx) => (
                  <SongRow
                    key={song.id}
                    song={song}
                    isCurrent={currentTrack?.id === song.id}
                    isPlaying={isPlaying}
                    selectionMode={selectionMode}
                    selected={selectedSongIds.includes(song.id)}
                    onSelect={toggleSongSelected}
                    onPlay={() =>
                      playPlaylist(activeFolderTracks, idx, { sourceName: currentFolder })
                    }
                    onMore={(s) => setInfoSong(s)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact Pill Switcher Modal */}
      <M3Modal
        open={showTabPillModal}
        onClose={() => setShowTabPillModal(false)}
        title="Library Section"
        maxWidth="max-w-sm"
      >
        <div className="p-4 grid grid-cols-2 gap-2.5">
          {tabOrder.map((tabId, idx) => (
            <button
              key={tabId}
              type="button"
              onClick={() => {
                selectTab(tabId, idx);
                setShowTabPillModal(false);
              }}
              className="p-4 rounded-2xl font-bold text-sm cursor-pointer"
              style={{
                backgroundColor:
                  activeTab === tabId
                    ? "var(--m3-primary)"
                    : "var(--m3-surface-container-low)",
                color: activeTab === tabId ? "var(--m3-on-primary)" : "var(--m3-on-surface)",
              }}
            >
              {TAB_LABELS[tabId]}
            </button>
          ))}
        </div>
      </M3Modal>

      {/* Reorder Library Tabs Modal */}
      <M3Modal
        open={showReorderTabs}
        onClose={() => setShowReorderTabs(false)}
        title="Reorder Library Tabs"
        maxWidth="max-w-sm"
      >
        <div className="p-4 space-y-2">
          {tabOrder.map((tabId, idx) => (
            <div
              key={tabId}
              className="px-4 py-3 rounded-2xl flex items-center justify-between"
              style={{ backgroundColor: "var(--m3-surface-container-low)" }}
            >
              <span className="font-bold text-sm">{TAB_LABELS[tabId]}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveTabOrder(idx, -1)}
                  className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  disabled={idx === tabOrder.length - 1}
                  onClick={() => moveTabOrder(idx, 1)}
                  className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </M3Modal>

      {/* Sort & View Options Modal */}
      <M3Modal
        open={showSortModal}
        onClose={() => setShowSortModal(false)}
        title="Sort & View Options"
        maxWidth="max-w-sm"
      >
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-bold uppercase opacity-65">Sort Songs By</div>
            {[
              ["song_title_az", "Title (A - Z)"],
              ["song_title_za", "Title (Z - A)"],
              ["song_artist", "Artist (A - Z)"],
              ["song_album", "Album (A - Z)"],
              ["song_date_added", "Newest Added"],
              ["song_duration", "Duration (Longest)"],
              ["song_play_count", "Most Played"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setPref("songsSortOption", key);
                  setShowSortModal(false);
                }}
                className="w-full px-4 py-2.5 rounded-2xl text-left text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor:
                    prefs.songsSortOption === key
                      ? "var(--m3-primary-container)"
                      : "var(--m3-surface-container-low)",
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: "var(--m3-outline-variant)" }}>
            <span className="text-xs font-bold">Albums List View</span>
            <button
              type="button"
              onClick={() => setPref("isAlbumsListView", !prefs.isAlbumsListView)}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              {prefs.isAlbumsListView ? <List size={14} /> : <Grid size={14} />}
              {prefs.isAlbumsListView ? "List" : "Grid"}
            </button>
          </div>
        </div>
      </M3Modal>

      <PlaylistCreationModal
        open={showCreatePlaylist}
        onClose={() => setShowCreatePlaylist(false)}
      />

      <SongInfoBottomSheet
        open={Boolean(infoSong)}
        onClose={() => setInfoSong(null)}
        song={infoSong}
        onAddToPlaylist={(s) => setAddPlaylistIds([s.id])}
        onEditMetadata={(s) => setEditSongs([s])}
      />

      <EditSongSheet
        open={Boolean(editSongs)}
        onClose={() => setEditSongs(null)}
        song={editSongs?.length === 1 ? editSongs[0] : null}
        songs={editSongs || []}
      />

      {addPlaylistIds && (
        <AddtoPlayList
          songIds={addPlaylistIds}
          onClose={() => setAddPlaylistIds(null)}
        />
      )}
    </div>
  );
}
