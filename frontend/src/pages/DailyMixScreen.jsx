import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import { Heart, ListPlus, Play, RefreshCw, Shuffle, Sparkles } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { computeDailyMixIds } from "../data/dailyMix";
import { toggleFavoriteSong } from "../data/db_utils";
import { ExpressiveTopBar } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

export default function DailyMixScreen() {
  const navigate = useNavigate();
  const { prefs, updatePrefs } = usePreferences();
  const { currentTrack, isPlaying, playPlaylist } = usePlayer();
  const { downloadCloudTrack, insertTrackToBackUp, downloadingIds } = useSync();
  const { showToast } = useToast();

  const songs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];
  const engagementRows = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];

  const [mixTab, setMixTab] = useState("daily"); // 'daily' | 'yours'
  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  const byId = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);

  const dailyMixSongs = useMemo(() => {
    const savedIds = prefs.dailyMixSongIds || [];
    const resolved = savedIds.map((id) => byId.get(id)).filter(Boolean);
    if (resolved.length > 0) return resolved;
    return computeDailyMixIds(songs, engagementRows, 25).map((id) => byId.get(id)).filter(Boolean);
  }, [prefs.dailyMixSongIds, byId, songs, engagementRows]);

  const yourMixSongs = useMemo(() => {
    const savedIds = prefs.yourMixSongIds || [];
    const resolved = savedIds.map((id) => byId.get(id)).filter(Boolean);
    if (resolved.length > 0) return resolved;
    const liked = songs.filter((s) => s.is_liked);
    const base = liked.length >= 10 ? liked : songs;
    return base.slice(0, 25);
  }, [prefs.yourMixSongIds, byId, songs]);

  const activeList = mixTab === "daily" ? dailyMixSongs : yourMixSongs;

  const handleRegenerate = async () => {
    const shuffled = [...songs].sort(() => Math.random() - 0.5);
    const nextDaily = computeDailyMixIds(shuffled, engagementRows, 25);
    const favFirst = [...songs].sort((a, b) => (b.is_liked ? 1 : 0) - (a.is_liked ? 1 : 0));
    const nextYours = computeDailyMixIds(favFirst, engagementRows, 25);
    await updatePrefs({
      dailyMixSongIds: nextDaily,
      yourMixSongIds: nextYours,
      lastDailyMixUpdate: Date.now(),
    });
    showToast("Fresh Daily Mix & Your Mix generated!", "success");
  };

  const handleSaveAsPlaylist = async () => {
    if (activeList.length === 0) return;
    const name = mixTab === "daily"
      ? `Daily Mix • ${new Date().toLocaleDateString()}`
      : `Your Mix • ${new Date().toLocaleDateString()}`;
    const newId = await db.playlists.add({
      title: name,
      description: "Saved from Daily Mix generator.",
      song_ids: activeList.map((s) => s.id),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_ai_generated: false,
    });
    showToast(`Saved "${name}".`, "success");
    navigate(`/playlist/${newId}`);
  };

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Your Mixes"
        subtitle={
          prefs.lastDailyMixUpdate
            ? `Updated ${new Date(prefs.lastDailyMixUpdate).toLocaleDateString()}`
            : "Personalized mixes from your plays & likes"
        }
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={handleRegenerate}
            className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--m3-primary-container)",
              color: "var(--m3-on-primary-container)",
            }}
          >
            <RefreshCw size={14} />
            Regenerate
          </button>
        }
      />

      <div className="max-w-4xl mx-auto px-5 pt-6 space-y-5">
        {/* Mix Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMixTab("daily")}
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor:
                  mixTab === "daily" ? "var(--m3-primary)" : "var(--m3-surface-container-high)",
                color:
                  mixTab === "daily" ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
              }}
            >
              <Sparkles size={14} />
              Daily Mix ({dailyMixSongs.length})
            </button>
            <button
              type="button"
              onClick={() => setMixTab("yours")}
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor:
                  mixTab === "yours" ? "var(--m3-secondary)" : "var(--m3-surface-container-high)",
                color:
                  mixTab === "yours" ? "var(--m3-on-secondary)" : "var(--m3-on-surface-variant)",
              }}
            >
              <Heart size={14} />
              Your Mix ({yourMixSongs.length})
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                activeList.length &&
                playPlaylist(activeList, 0, {
                  sourceName: mixTab === "daily" ? "Daily Mix" : "Your Mix",
                })
              }
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              <Play size={14} fill="currentColor" />
              Play
            </button>
            <button
              type="button"
              onClick={() =>
                activeList.length &&
                playPlaylist(
                  [...activeList].sort(() => Math.random() - 0.5),
                  0,
                  { sourceName: mixTab === "daily" ? "Daily Mix" : "Your Mix" }
                )
              }
              className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              <Shuffle size={14} />
              Shuffle
            </button>
            <button
              type="button"
              onClick={handleSaveAsPlaylist}
              className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              <ListPlus size={14} />
              Save Playlist
            </button>
          </div>
        </div>

        {/* Tracks */}
        <section className="space-y-1.5">
          {activeList.map((song, idx) => (
            <SongRow
              key={song.id}
              song={song}
              leadingIndex={idx + 1}
              isCurrent={currentTrack?.id === song.id}
              isPlaying={isPlaying}
              isDownloading={downloadingIds.includes(song.id)}
              onPlay={() =>
                playPlaylist(activeList, idx, {
                  sourceName: mixTab === "daily" ? "Daily Mix" : "Your Mix",
                })
              }
              onToggleLike={() => toggleFavoriteSong(song.id)}
              onBackup={() => insertTrackToBackUp(song.id)}
              onDownload={() => downloadCloudTrack(song)}
              onMore={() => setActiveInfoSong(song)}
            />
          ))}
        </section>
      </div>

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
