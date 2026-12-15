import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import { History, Play, Trash2 } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { toggleFavoriteSong } from "../data/db_utils";
import { formatListeningDurationCompact } from "../data/utils";
import { ExpressiveTopBar } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

const TIME_RANGES = [
  ["day", "Today"],
  ["week", "7 Days"],
  ["month", "30 Days"],
  ["year", "Year"],
  ["all", "All Time"],
];

function getRangeCutoff(rangeKey) {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  switch (rangeKey) {
    case "day":
      return now - day;
    case "week":
      return now - 7 * day;
    case "month":
      return now - 30 * day;
    case "year":
      return now - 365 * day;
    default:
      return 0;
  }
}

export default function RecentlyPlayedScreen() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { currentTrack, isPlaying, playPlaylist } = usePlayer();
  const { downloadCloudTrack, insertTrackToBackUp, downloadingIds } = useSync();

  const [range, setRange] = useState("all");
  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  const history = useLiveQuery(
    () => db.playback_history.orderBy("timestamp").reverse().limit(400).toArray(),
    []
  ) || [];
  const songs = useLiveQuery(() => db.songs.toArray(), []) || [];
  const songMap = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);

  const filteredEntries = useMemo(() => {
    const cutoff = getRangeCutoff(range);
    const out = [];
    for (const h of history) {
      if ((h.timestamp || 0) < cutoff) continue;
      const song = songMap.get(h.song_id);
      if (song) out.push({ entry: h, song });
    }
    return out;
  }, [history, range, songMap]);

  const uniqueSongs = useMemo(() => {
    const seen = new Set();
    return filteredEntries
      .map((item) => item.song)
      .filter((s) => {
        if (seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
      });
  }, [filteredEntries]);

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Recently Played"
        subtitle={`${filteredEntries.length} listening sessions`}
        onBack={() => navigate(-1)}
        rightActions={
          <div className="flex gap-2">
            {uniqueSongs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  playPlaylist(uniqueSongs, 0, { sourceName: "Recently Played" })
                }
                className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
              >
                <Play size={14} fill="currentColor" />
                Play Recent
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await db.playback_history.clear();
                showToast("Playback history cleared.", "info");
              }}
              className="px-3 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        }
      />

      <div className="max-w-4xl mx-auto px-5 pt-5 space-y-5">
        <div className="flex flex-wrap gap-2">
          {TIME_RANGES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor:
                  range === key ? "var(--m3-primary-container)" : "var(--m3-surface-container-high)",
                color:
                  range === key ? "var(--m3-on-primary-container)" : "var(--m3-on-surface-variant)",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {filteredEntries.length === 0 ? (
          <div
            className="p-12 rounded-3xl text-center border"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <History size={32} className="mx-auto mb-2 opacity-50" />
            <p className="font-bold text-sm">No listening history in this time window.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredEntries.map(({ entry, song }) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex items-center justify-between px-3 text-[11px] opacity-60">
                  <span>{new Date(entry.timestamp).toLocaleString()}</span>
                  <span>Listened {formatListeningDurationCompact(entry.duration_ms || 0)}</span>
                </div>
                <SongRow
                  song={song}
                  isCurrent={currentTrack?.id === song.id}
                  isPlaying={isPlaying}
                  isDownloading={downloadingIds.includes(song.id)}
                  onPlay={() =>
                    playPlaylist(
                      uniqueSongs,
                      Math.max(0, uniqueSongs.findIndex((s) => s.id === song.id)),
                      { sourceName: "Recently Played" }
                    )
                  }
                  onToggleLike={() => toggleFavoriteSong(song.id)}
                  onBackup={() => insertTrackToBackUp(song.id)}
                  onDownload={() => downloadCloudTrack(song)}
                  onMore={() => setActiveInfoSong(song)}
                />
              </div>
            ))}
          </div>
        )}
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
