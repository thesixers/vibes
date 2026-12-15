import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  ListMusic,
  Play,
  Plus,
  RefreshCw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { evaluateSmartPlaylistSongs, sortSongsList } from "../data/dailyMix";
import { toggleFavoriteSong } from "../data/db_utils";
import { exportPlaylistAsM3u } from "../data/m3uManager";
import { formatListeningDurationLong, resolveTrackArtworkUrl } from "../data/utils";
import { ExpressiveTopBar, M3Modal, M3Select, SmartArtwork } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

export default function PlaylistDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { currentTrack, isPlaying, playPlaylist } = usePlayer();
  const { downloadCloudTrack, insertTrackToBackUp, downloadingIds } = useSync();

  const numericId = Number(id);
  const playlist = useLiveQuery(
    async () => {
      if (Number.isFinite(numericId)) {
        const byId = await db.playlists.get(numericId);
        if (byId) return byId;
      }
      return db.playlists.where("sync_id").equals(String(id || "")).first();
    },
    [id]
  );

  const allSongs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];
  const engagementRows = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];

  const [sortOption, setSortOption] = useState("custom");
  const [showEditModal, setShowEditModal] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [showAddSongsModal, setShowAddSongsModal] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  const resolvedSongs = useMemo(() => {
    if (!playlist) return [];
    const byId = new Map(allSongs.map((s) => [s.id, s]));
    let list = [];
    if (playlist.is_smart && playlist.smart_rule) {
      list = evaluateSmartPlaylistSongs(playlist.smart_rule, allSongs, engagementRows);
    } else {
      list = (playlist.song_ids || []).map((sid) => byId.get(sid)).filter(Boolean);
    }
    if (sortOption !== "custom") {
      return sortSongsList(list, sortOption, engagementRows);
    }
    return list;
  }, [playlist, allSongs, engagementRows, sortOption]);

  const totalDurationMs = useMemo(
    () => resolvedSongs.reduce((acc, s) => acc + (Number(s.duration) || 0), 0),
    [resolvedSongs]
  );

  if (!playlist) {
    return (
      <div className="min-h-full pb-36">
        <ExpressiveTopBar title="Playlist" onBack={() => navigate("/library")} />
        <div className="p-10 text-center text-sm opacity-70">Loading playlist...</div>
      </div>
    );
  }

  const heroArt =
    (typeof playlist.cover_image === "string"
      ? playlist.cover_image
      : playlist.cover_image?.url) ||
    (resolvedSongs[0] ? resolveTrackArtworkUrl(resolvedSongs[0]) : null);

  const handleRefreshSmart = async () => {
    if (!playlist.smart_rule) return;
    const next = evaluateSmartPlaylistSongs(playlist.smart_rule, allSongs, engagementRows);
    await db.playlists.update(playlist.id, {
      song_ids: next.map((s) => s.id),
      updated_at: new Date().toISOString(),
    });
    showToast(`Smart playlist refreshed (${next.length} songs).`, "success");
  };

  const handleMoveSong = async (idx, delta) => {
    const nextIdx = idx + delta;
    const ids = [...(playlist.song_ids || [])];
    if (nextIdx < 0 || nextIdx >= ids.length) return;
    const [item] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, item);
    await db.playlists.update(playlist.id, {
      song_ids: ids,
      updated_at: new Date().toISOString(),
    });
  };

  const handleRemoveSong = async (songId) => {
    const nextIds = (playlist.song_ids || []).filter((sid) => sid !== songId);
    await db.playlists.update(playlist.id, {
      song_ids: nextIds,
      updated_at: new Date().toISOString(),
    });
    showToast("Removed from playlist.", "info");
  };

  const handleAddSong = async (songId) => {
    const cur = playlist.song_ids || [];
    if (cur.includes(songId)) return;
    await db.playlists.update(playlist.id, {
      song_ids: [...cur, songId],
      updated_at: new Date().toISOString(),
    });
    showToast("Added to playlist.", "success");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    await db.playlists.update(playlist.id, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      updated_at: new Date().toISOString(),
    });
    setShowEditModal(false);
    showToast("Playlist updated.", "success");
  };

  const handleDeletePlaylist = async () => {
    await db.playlists.delete(playlist.id);
    showToast(`Deleted "${playlist.title}".`, "info");
    navigate("/library");
  };

  const handleExportM3u = async () => {
    const res = await exportPlaylistAsM3u(playlist, resolvedSongs);
    if (res?.saved) {
      showToast("Exported M3U playlist.", "success");
    }
  };

  const addCandidates = allSongs
    .filter((s) => !(playlist.song_ids || []).includes(s.id))
    .filter((s) => {
      if (!addSearch.trim()) return true;
      const q = addSearch.toLowerCase();
      return (
        (s.title || "").toLowerCase().includes(q) ||
        (s.artist || "").toLowerCase().includes(q)
      );
    })
    .slice(0, 60);

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title={playlist.title}
        subtitle={`${resolvedSongs.length} songs${playlist.is_smart ? " • Smart Playlist" : ""}`}
        onBack={() => navigate(-1)}
        rightActions={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate(`/transitions?playlistId=${playlist.id}`)}
              className="px-3 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
              title="Edit Crossfade Transition Rule"
            >
              <SlidersHorizontal size={14} />
              Transitions
            </button>
            <button
              type="button"
              onClick={handleExportM3u}
              className="px-3 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              <Download size={14} />
              M3U
            </button>
          </div>
        }
      />

      <div className="max-w-5xl mx-auto px-5 pt-6 space-y-6">
        {/* Hero */}
        <section
          className="rounded-[28px] p-6 border flex flex-col sm:flex-row gap-6 items-center"
          style={{
            background: "linear-gradient(135deg, var(--m3-primary-container) 0%, var(--m3-surface-container-low) 100%)",
            borderColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)",
            color: "var(--m3-on-primary-container)",
          }}
        >
          <SmartArtwork
            src={heroArt}
            alt={playlist.title}
            className="w-40 h-40 shadow-2xl"
            rounded={playlist.cover_shape === "circle" ? "rounded-full" : "rounded-[24px]"}
            iconSize={44}
          />
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-2 bg-black/20">
              {playlist.is_smart ? <Sparkles size={11} /> : <ListMusic size={11} />}
              {playlist.is_smart ? `Smart • ${playlist.smart_rule}` : "Playlist"}
            </div>
            <h2 className="text-3xl font-extrabold font-display-expressive truncate">
              {playlist.title}
            </h2>
            {playlist.description && (
              <p className="text-xs mt-1 opacity-80 line-clamp-2">{playlist.description}</p>
            )}
            <p className="text-xs mt-1.5 opacity-75">
              {resolvedSongs.length} songs
              {totalDurationMs > 0 ? ` • ${formatListeningDurationLong(totalDurationMs)}` : ""}
            </p>

            <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-4">
              <button
                type="button"
                onClick={() =>
                  resolvedSongs.length &&
                  playPlaylist(resolvedSongs, 0, { sourceName: `Playlist • ${playlist.title}` })
                }
                className="px-5 py-2.5 rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
              >
                <Play size={14} fill="currentColor" />
                Play
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!resolvedSongs.length) return;
                  playPlaylist(
                    [...resolvedSongs].sort(() => Math.random() - 0.5),
                    0,
                    { sourceName: `Playlist • ${playlist.title}` }
                  );
                }}
                className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-surface-container-high)",
                  color: "var(--m3-on-surface)",
                }}
              >
                <Shuffle size={14} />
                Shuffle
              </button>
              {playlist.is_smart ? (
                <button
                  type="button"
                  onClick={handleRefreshSmart}
                  className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--m3-surface-container-high)",
                    color: "var(--m3-on-surface)",
                  }}
                >
                  <RefreshCw size={14} />
                  Refresh Smart Mix
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddSongsModal(true)}
                  className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--m3-surface-container-high)",
                    color: "var(--m3-on-surface)",
                  }}
                >
                  <Plus size={14} />
                  Add Songs
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditTitle(playlist.title);
                  setEditDesc(playlist.description || "");
                  setShowEditModal(true);
                }}
                className="p-2.5 rounded-full cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-surface-container-high)",
                  color: "var(--m3-on-surface)",
                }}
                title="Edit Playlist Info"
              >
                <Edit3 size={14} />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="p-2.5 rounded-full cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-error-container)",
                  color: "var(--m3-on-error-container)",
                }}
                title="Delete Playlist"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        </section>

        {/* Sort & Reorder Notice */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold opacity-70">
            {resolvedSongs.length} {resolvedSongs.length === 1 ? "track" : "tracks"}
          </span>
          <M3Select
            value={sortOption}
            onChange={(val) => setSortOption(val)}
            options={[
              { value: "custom", label: "Custom Order" },
              { value: "song_title_az", label: "Title (A-Z)" },
              { value: "song_artist", label: "Artist" },
              { value: "song_duration", label: "Duration" },
              { value: "song_play_count", label: "Play Count" },
            ]}
          />
        </div>

        {/* Song Rows */}
        <section className="space-y-1.5">
          {resolvedSongs.map((song, idx) => (
            <div key={`${song.id}-${idx}`} className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <SongRow
                  song={song}
                  leadingIndex={idx + 1}
                  isCurrent={currentTrack?.id === song.id}
                  isPlaying={isPlaying}
                  isDownloading={downloadingIds.includes(song.id)}
                  onPlay={() =>
                    playPlaylist(resolvedSongs, idx, { sourceName: `Playlist • ${playlist.title}` })
                  }
                  onToggleLike={() => toggleFavoriteSong(song.id)}
                  onBackup={() => insertTrackToBackUp(song.id)}
                  onDownload={() => downloadCloudTrack(song)}
                  onMore={() => setActiveInfoSong(song)}
                />
              </div>
              {!playlist.is_smart && sortOption === "custom" && (
                <div className="flex flex-col gap-0.5 flex-shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSong(idx, -1)}
                    className="p-1 rounded-lg hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === resolvedSongs.length - 1}
                    onClick={() => handleMoveSong(idx, 1)}
                    className="p-1 rounded-lg hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown size={13} />
                  </button>
                </div>
              )}
              {!playlist.is_smart && (
                <button
                  type="button"
                  onClick={() => handleRemoveSong(song.id)}
                  className="p-2 rounded-full hover:bg-white/10 opacity-60 hover:opacity-100 cursor-pointer flex-shrink-0"
                  title="Remove from playlist"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </section>
      </div>

      {/* Edit Playlist Modal */}
      <M3Modal open={showEditModal} onClose={() => setShowEditModal(false)} title="Edit Playlist">
        <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
          <div>
            <label className="text-xs font-bold block mb-1">Title</label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline-variant)",
              }}
            />
          </div>
          <div>
            <label className="text-xs font-bold block mb-1">Description</label>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none border"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline-variant)",
              }}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditModal(false)}
              className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              Save
            </button>
          </div>
        </form>
      </M3Modal>

      {/* Add Songs Modal */}
      <M3Modal open={showAddSongsModal} onClose={() => setShowAddSongsModal(false)} title="Add Songs to Playlist">
        <div className="p-5 space-y-3">
          <input
            type="text"
            value={addSearch}
            onChange={(e) => setAddSearch(e.target.value)}
            placeholder="Search library..."
            className="w-full px-3.5 py-2 rounded-full text-sm outline-none border"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          />
          <div className="max-h-72 overflow-y-auto space-y-1">
            {addCandidates.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleAddSong(s.id)}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-left hover:bg-white/5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{s.title}</div>
                  <div className="text-xs opacity-65 truncate">{s.artist}</div>
                </div>
                <Plus size={16} style={{ color: "var(--m3-primary)" }} />
              </button>
            ))}
          </div>
        </div>
      </M3Modal>

      {/* Delete Confirmation Modal */}
      <M3Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete Playlist?" maxWidth="max-w-sm">
        <div className="p-6 space-y-4">
          <p className="text-xs opacity-80">
            Delete &ldquo;{playlist.title}&rdquo;? The audio files in your library will not be deleted.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeletePlaylist}
              className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--m3-error)",
                color: "var(--m3-on-error)",
              }}
            >
              Delete
            </button>
          </div>
        </div>
      </M3Modal>

      <SongInfoBottomSheet
        open={Boolean(activeInfoSong)}
        onClose={() => setActiveInfoSong(null)}
        song={activeInfoSong}
        onAddToPlaylist={(s) => setAddPlaylistSongId(s.id)}
        onEditMetadata={(s) => setEditSong(s)}
      />

      <EditSongSheet
        open={Boolean(editSong)}
        onClose={() => setEditSong(null)}
        song={editSong}
      />

      <AddtoPlayList
        songId={addPlaylistSongId}
        onClose={() => setAddPlaylistSongId(null)}
      />
    </div>
  );
}
