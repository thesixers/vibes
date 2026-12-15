import React, { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router-dom";
import {
  Disc,
  ListPlus,
  Play,
  PlusSquare,
  Shuffle,
  User,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { toggleFavoriteSong } from "../data/db_utils";
import { formatListeningDurationLong, getCorsSafeArtworkUrl, resolveTrackArtworkUrl } from "../data/utils";
import { extractSeedFromImageUrl, generateColorSchemeFromSeed } from "../theme/colorRoles";
import { ExpressiveTopBar, SmartArtwork } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

export default function AlbumDetailScreen() {
  const { id } = useParams();
  const albumId = decodeURIComponent(id || "");
  const navigate = useNavigate();

  const { prefs } = usePreferences();
  const { isDarkTheme } = usePreferences();
  const { currentTrack, isPlaying, playPlaylist, addToQueue } = usePlayer();
  const { downloadCloudTrack, insertTrackToBackUp, downloadingIds } = useSync();
  const { showToast } = useToast();

  const album = useLiveQuery(() => db.albums.get(albumId), [albumId]);
  const allSongs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];

  const [albumPalette, setAlbumPalette] = useState(null);
  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  const albumSongs = useMemo(() => {
    const matched = allSongs.filter(
      (s) =>
        s.album_id === albumId ||
        (album?.title && (s.album || "").toLowerCase() === album.title.toLowerCase()) ||
        s.album === albumId
    );
    return matched.sort((a, b) => {
      const discDiff = (Number(a.disc_number) || 1) - (Number(b.disc_number) || 1);
      if (discDiff !== 0) return discDiff;
      const trackDiff = (Number(a.track_number) || 999) - (Number(b.track_number) || 999);
      if (trackDiff !== 0) return trackDiff;
      return String(a.title || "").localeCompare(String(b.title || ""));
    });
  }, [allSongs, albumId, album]);

  const displayTitle = album?.title || albumSongs[0]?.album || albumId || "Unknown Album";
  const displayArtist = album?.artist_name || albumSongs[0]?.album_artist || albumSongs[0]?.artist || "Unknown Artist";
  const releaseYear = album?.release_date || albumSongs[0]?.release_date || "";
  const heroArtUrl =
    album?.images?.[0]?.url || (albumSongs[0] ? resolveTrackArtworkUrl(albumSongs[0]) : null);

  const totalDurationMs = useMemo(
    () => albumSongs.reduce((acc, s) => acc + (Number(s.duration) || 0), 0),
    [albumSongs]
  );

  // Extract album-specific color palette on mount/artwork change
  useEffect(() => {
    let cancelled = false;
    if (!heroArtUrl) {
      setAlbumPalette(null);
      return;
    }
    extractSeedFromImageUrl(getCorsSafeArtworkUrl(heroArtUrl), prefs.albumArtColorAccuracy)
      .then((seed) => {
        if (cancelled) return;
        const scheme = generateColorSchemeFromSeed(
          seed,
          isDarkTheme,
          prefs.albumArtPaletteStyle
        );
        setAlbumPalette(scheme);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [heroArtUrl, isDarkTheme, prefs.albumArtPaletteStyle, prefs.albumArtColorAccuracy]);

  const accentBg = albumPalette?.primaryContainer || "var(--m3-primary-container)";
  const accentFg = albumPalette?.onPrimaryContainer || "var(--m3-on-primary-container)";
  const accentBtnBg = albumPalette?.primary || "var(--m3-primary)";
  const accentBtnFg = albumPalette?.onPrimary || "var(--m3-on-primary)";

  const handlePlayAll = (shuffle = false) => {
    if (albumSongs.length === 0) return;
    const list = shuffle ? [...albumSongs].sort(() => Math.random() - 0.5) : albumSongs;
    playPlaylist(list, 0, { sourceName: `Album • ${displayTitle}` });
  };

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title={displayTitle}
        subtitle={`${displayArtist}${releaseYear ? ` • ${String(releaseYear).slice(0, 4)}` : ""}`}
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={() => {
              albumSongs.forEach((s) => addToQueue(s));
              showToast(`Added ${albumSongs.length} tracks to queue.`, "success");
            }}
            className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: "var(--m3-surface-container-high)" }}
          >
            <ListPlus size={15} />
            Queue Album
          </button>
        }
      />

      <div className="max-w-5xl mx-auto px-5 pt-6 space-y-6">
        {/* Hero Card */}
        <section
          className="rounded-[28px] p-6 border flex flex-col sm:flex-row gap-6 items-center sm:items-end transition-colors"
          style={{
            background: `linear-gradient(135deg, ${accentBg} 0%, var(--m3-surface-container-low) 100%)`,
            borderColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)",
            color: accentFg,
          }}
        >
          <SmartArtwork
            src={heroArtUrl}
            alt={displayTitle}
            className="w-44 h-44 shadow-2xl"
            rounded="rounded-[24px]"
            iconSize={48}
          />
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-2 bg-black/20">
              <Disc size={11} />
              {album?.type || "Album"}
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-display-expressive truncate">
              {displayTitle}
            </h2>
            <button
              type="button"
              onClick={() => navigate(`/artist/${encodeURIComponent(displayArtist)}`)}
              className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold opacity-85 hover:underline cursor-pointer"
            >
              <User size={14} />
              {displayArtist}
            </button>
            <p className="text-xs mt-1.5 opacity-75">
              {albumSongs.length} {albumSongs.length === 1 ? "song" : "songs"}
              {totalDurationMs > 0 ? ` • ${formatListeningDurationLong(totalDurationMs)}` : ""}
              {releaseYear ? ` • ${String(releaseYear).slice(0, 10)}` : ""}
            </p>

            <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => handlePlayAll(false)}
                className="px-6 py-2.5 rounded-full text-xs font-extrabold flex items-center gap-2 shadow-lg cursor-pointer"
                style={{ backgroundColor: accentBtnBg, color: accentBtnFg }}
              >
                <Play size={15} fill="currentColor" />
                Play Album
              </button>
              <button
                type="button"
                onClick={() => handlePlayAll(true)}
                className="px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-surface-container-high)",
                  color: "var(--m3-on-surface)",
                }}
              >
                <Shuffle size={14} />
                Shuffle
              </button>
              {albumSongs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAddPlaylistSongId(albumSongs.map((s) => s.id))}
                  className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--m3-surface-container-high)",
                    color: "var(--m3-on-surface)",
                  }}
                >
                  <PlusSquare size={14} />
                  Add to Playlist
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Tracklist */}
        <section className="space-y-1.5">
          {albumSongs.length === 0 ? (
            <div
              className="p-10 rounded-3xl text-center border"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline-variant)",
              }}
            >
              <p className="font-bold text-sm">No playable tracks found in this album.</p>
            </div>
          ) : (
            albumSongs.map((song, idx) => (
              <SongRow
                key={song.id}
                song={song}
                leadingIndex={song.track_number || idx + 1}
                isCurrent={currentTrack?.id === song.id}
                isPlaying={isPlaying}
                isDownloading={downloadingIds.includes(song.id)}
                onPlay={() => playPlaylist(albumSongs, idx, { sourceName: `Album • ${displayTitle}` })}
                onToggleLike={() => toggleFavoriteSong(song.id)}
                onBackup={() => insertTrackToBackUp(song.id)}
                onDownload={() => downloadCloudTrack(song)}
                onMore={() => setActiveInfoSong(song)}
              />
            ))
          )}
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
        songId={Array.isArray(addPlaylistSongId) ? null : addPlaylistSongId}
        songIds={Array.isArray(addPlaylistSongId) ? addPlaylistSongId : null}
        onClose={() => setAddPlaylistSongId(null)}
      />
    </div>
  );
}
