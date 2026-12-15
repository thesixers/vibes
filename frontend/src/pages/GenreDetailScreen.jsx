import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router-dom";
import { Play, Shuffle, Tag } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { db } from "../data/db";
import { sortSongsList } from "../data/dailyMix";
import { toggleFavoriteSong } from "../data/db_utils";
import { getGenreThemeColors } from "../theme/colorRoles";
import { ExpressiveTopBar, M3Select } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";
import QuickFillDialog from "../components/QuickFillDialog";

export default function GenreDetailScreen() {
  const { id } = useParams();
  const genreName = decodeURIComponent(id || "Unknown");
  const navigate = useNavigate();

  const { prefs, isDarkTheme } = usePreferences();
  const { currentTrack, isPlaying, playPlaylist } = usePlayer();
  const { downloadCloudTrack, insertTrackToBackUp, downloadingIds } = useSync();

  const allSongs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];
  const [sortOption, setSortOption] = useState(prefs.songsSortOption || "song_title_az");
  const [showQuickFill, setShowQuickFill] = useState(false);
  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  const genreSongs = useMemo(() => {
    const targetLower = genreName.toLowerCase();
    const isUnknown = targetLower === "unknown" || targetLower === "unknown genre";
    const matched = allSongs.filter((s) => {
      const g = (s.genre || "").trim().toLowerCase();
      return isUnknown ? !g || g === "unknown" : g === targetLower;
    });
    return sortSongsList(matched, sortOption);
  }, [allSongs, genreName, sortOption]);

  const themeColors = useMemo(
    () => getGenreThemeColors(genreName, isDarkTheme),
    [genreName, isDarkTheme]
  );

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title={genreName}
        subtitle={`${genreSongs.length} ${genreSongs.length === 1 ? "song" : "songs"}`}
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={() => setShowQuickFill(true)}
            className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--m3-tertiary-container)",
              color: "var(--m3-on-tertiary-container)",
            }}
          >
            <Tag size={14} />
            Quick Fill
          </button>
        }
      />

      <div className="max-w-5xl mx-auto px-5 pt-6 space-y-5">
        {/* Genre Banner */}
        <section
          className="rounded-[28px] p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            backgroundColor: themeColors.container,
            color: themeColors.onContainer,
            borderColor: "color-mix(in srgb, var(--m3-outline-variant) 50%, transparent)",
          }}
        >
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-75">
              Genre Collection
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-genre mt-1">{genreName}</h2>
            <p className="text-xs mt-1 opacity-80">{genreSongs.length} playable tracks</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                genreSongs.length && playPlaylist(genreSongs, 0, { sourceName: `Genre • ${genreName}` })
              }
              className="px-5 py-2.5 rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              <Play size={14} fill="currentColor" />
              Play All
            </button>
            <button
              type="button"
              onClick={() => {
                if (!genreSongs.length) return;
                playPlaylist(
                  [...genreSongs].sort(() => Math.random() - 0.5),
                  0,
                  { sourceName: `Genre • ${genreName}` }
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
            <M3Select
              value={sortOption}
              onChange={(val) => setSortOption(val)}
              options={[
                { value: "song_title_az", label: "Title (A-Z)" },
                { value: "song_title_za", label: "Title (Z-A)" },
                { value: "song_artist", label: "Artist" },
                { value: "song_date_added", label: "Date Added" },
                { value: "song_duration", label: "Duration" },
              ]}
            />
          </div>
        </section>

        {/* Songs */}
        <section className="space-y-1.5">
          {genreSongs.map((song, idx) => (
            <SongRow
              key={song.id}
              song={song}
              isCurrent={currentTrack?.id === song.id}
              isPlaying={isPlaying}
              isDownloading={downloadingIds.includes(song.id)}
              onPlay={() => playPlaylist(genreSongs, idx, { sourceName: `Genre • ${genreName}` })}
              onToggleLike={() => toggleFavoriteSong(song.id)}
              onBackup={() => insertTrackToBackUp(song.id)}
              onDownload={() => downloadCloudTrack(song)}
              onMore={() => setActiveInfoSong(song)}
            />
          ))}
        </section>
      </div>

      <QuickFillDialog
        open={showQuickFill}
        onClose={() => setShowQuickFill(false)}
        songs={genreSongs}
      />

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
