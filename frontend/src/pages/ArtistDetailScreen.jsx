import React, { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate, useParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Disc,
  Play,
  Shuffle,
  User,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { db } from "../data/db";
import { filterSongsForArtistDetail } from "../data/dailyMix";
import { toggleFavoriteSong } from "../data/db_utils";
import { formatListeningDurationLong, getCorsSafeArtworkUrl, resolveTrackArtworkUrl } from "../data/utils";
import { extractSeedFromImageUrl, generateColorSchemeFromSeed } from "../theme/colorRoles";
import { ExpressiveTopBar, SmartArtwork } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

export default function ArtistDetailScreen() {
  const { id } = useParams();
  const artistParam = decodeURIComponent(id || "");
  const navigate = useNavigate();

  const { prefs, isDarkTheme } = usePreferences();
  const { currentTrack, isPlaying, playPlaylist } = usePlayer();
  const { downloadCloudTrack, insertTrackToBackUp, downloadingIds, hydrateArtistImageIfNeeded } = useSync();

  const artists = useLiveQuery(() => db.artists.toArray(), []) || [];
  const allAlbums = useLiveQuery(() => db.albums.toArray(), []) || [];
  const allSongs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];

  const artist = useMemo(
    () =>
      artists.find(
        (a) =>
          a.id === artistParam ||
          a.name.toLowerCase() === artistParam.toLowerCase()
      ) || null,
    [artists, artistParam]
  );

  const artistName = artist?.name || artistParam || "Unknown Artist";

  useEffect(() => {
    if (artist) {
      hydrateArtistImageIfNeeded(artist);
    }
  }, [artist, hydrateArtistImageIfNeeded]);

  const artistSongs = useMemo(
    () =>
      filterSongsForArtistDetail({
        songs: allSongs,
        albums: allAlbums,
        artistName,
        artistId: artist?.id,
        prefs,
      }),
    [allSongs, allAlbums, artistName, artist?.id, prefs]
  );

  const albumsById = useMemo(
    () => new Map(allAlbums.map((a) => [a.id, a])),
    [allAlbums]
  );

  // Group into albums
  const albumGroups = useMemo(() => {
    const map = new Map();
    for (const song of artistSongs) {
      const alb = song.album_id ? albumsById.get(song.album_id) : null;
      const albumTitle = alb?.title || song.album || "Singles & Unassigned";
      const key = song.album_id || albumTitle;
      if (!map.has(key)) {
        map.set(key, {
          albumId: song.album_id || albumTitle,
          title: albumTitle,
          artwork: alb?.images?.[0]?.url || resolveTrackArtworkUrl(song),
          releaseDate: alb?.release_date || song.release_date || "",
          songs: [],
        });
      }
      map.get(key).songs.push(song);
    }
    return Array.from(map.values()).map((grp) => ({
      ...grp,
      songs: grp.songs.sort(
        (a, b) => (Number(a.track_number) || 999) - (Number(b.track_number) || 999)
      ),
    }));
  }, [artistSongs, albumsById]);

  const heroArtUrl =
    artist?.images?.[0]?.url ||
    (artistSongs[0] ? resolveTrackArtworkUrl(artistSongs[0]) : null);

  const totalDurationMs = useMemo(
    () => artistSongs.reduce((acc, s) => acc + (Number(s.duration) || 0), 0),
    [artistSongs]
  );

  const [artistPalette, setArtistPalette] = useState(null);
  const [collapsedAlbums, setCollapsedAlbums] = useState({});
  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!heroArtUrl) {
      setArtistPalette(null);
      return;
    }
    extractSeedFromImageUrl(getCorsSafeArtworkUrl(heroArtUrl), prefs.albumArtColorAccuracy)
      .then((seed) => {
        if (!cancelled) {
          setArtistPalette(generateColorSchemeFromSeed(seed, isDarkTheme, prefs.albumArtPaletteStyle));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [heroArtUrl, isDarkTheme, prefs.albumArtPaletteStyle, prefs.albumArtColorAccuracy]);

  const toggleAlbumCollapse = (albumTitle) => {
    setCollapsedAlbums((prev) => ({ ...prev, [albumTitle]: !prev[albumTitle] }));
  };

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title={artistName}
        subtitle={`${artistSongs.length} songs • ${albumGroups.length} releases`}
        onBack={() => navigate(-1)}
      />

      <div className="max-w-5xl mx-auto px-5 pt-6 space-y-6">
        {/* Hero */}
        <section
          className="rounded-[28px] p-6 border flex flex-col sm:flex-row gap-6 items-center"
          style={{
            background: `linear-gradient(135deg, ${
              artistPalette?.secondaryContainer || "var(--m3-secondary-container)"
            } 0%, var(--m3-surface-container-low) 100%)`,
            borderColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)",
            color: artistPalette?.onSecondaryContainer || "var(--m3-on-secondary-container)",
          }}
        >
          <SmartArtwork
            src={heroArtUrl}
            alt={artistName}
            className="w-36 h-36 shadow-2xl"
            rounded="rounded-full"
            iconSize={44}
          />
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider mb-2 bg-black/20">
              <User size={11} />
              Artist
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-display-expressive truncate">
              {artistName}
            </h2>
            <p className="text-xs mt-1.5 opacity-80">
              {artistSongs.length} tracks across {albumGroups.length}{" "}
              {albumGroups.length === 1 ? "album" : "albums"}
              {totalDurationMs > 0 ? ` • ${formatListeningDurationLong(totalDurationMs)}` : ""}
            </p>
            <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 mt-4">
              <button
                type="button"
                onClick={() =>
                  artistSongs.length &&
                  playPlaylist(artistSongs, 0, { sourceName: `Artist • ${artistName}` })
                }
                className="px-6 py-2.5 rounded-full text-xs font-extrabold flex items-center gap-2 shadow-lg cursor-pointer"
                style={{
                  backgroundColor: artistPalette?.primary || "var(--m3-primary)",
                  color: artistPalette?.onPrimary || "var(--m3-on-primary)",
                }}
              >
                <Play size={15} fill="currentColor" />
                Play All
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!artistSongs.length) return;
                  const shuffled = [...artistSongs].sort(() => Math.random() - 0.5);
                  playPlaylist(shuffled, 0, { sourceName: `Artist • ${artistName}` });
                }}
                className="px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-surface-container-high)",
                  color: "var(--m3-on-surface)",
                }}
              >
                <Shuffle size={14} />
                Shuffle
              </button>
            </div>
          </div>
        </section>

        {/* Collapsible Per-Album Sections */}
        <section className="space-y-4">
          {albumGroups.map((grp) => {
            const isCollapsed = Boolean(collapsedAlbums[grp.title]);
            return (
              <div
                key={grp.title}
                className="rounded-3xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "color-mix(in srgb, var(--m3-outline-variant) 50%, transparent)",
                }}
              >
                <div className="p-4 flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => toggleAlbumCollapse(grp.title)}
                    className="flex-1 flex items-center gap-3.5 text-left min-w-0 cursor-pointer"
                  >
                    <SmartArtwork src={grp.artwork} alt={grp.title} className="w-12 h-12" rounded="rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm truncate flex items-center gap-1.5">
                        <Disc size={14} style={{ color: "var(--m3-primary)" }} />
                        {grp.title}
                      </div>
                      <div className="text-xs opacity-70">
                        {grp.songs.length} {grp.songs.length === 1 ? "track" : "tracks"}
                        {grp.releaseDate ? ` • ${String(grp.releaseDate).slice(0, 4)}` : ""}
                      </div>
                    </div>
                    {isCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                  </button>

                  {grp.albumId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/album/${encodeURIComponent(grp.albumId)}`)}
                      className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                      style={{
                        backgroundColor: "var(--m3-surface-container-high)",
                        color: "var(--m3-on-surface)",
                      }}
                    >
                      Open Album
                    </button>
                  )}
                </div>

                {!isCollapsed && (
                  <div className="px-3 pb-3 space-y-1">
                    {grp.songs.map((song, idx) => (
                      <SongRow
                        key={song.id}
                        song={song}
                        leadingIndex={song.track_number || idx + 1}
                        isCurrent={currentTrack?.id === song.id}
                        isPlaying={isPlaying}
                        isDownloading={downloadingIds.includes(song.id)}
                        onPlay={() =>
                          playPlaylist(grp.songs, idx, {
                            sourceName: `${artistName} • ${grp.title}`,
                          })
                        }
                        onToggleLike={() => toggleFavoriteSong(song.id)}
                        onBackup={() => insertTrackToBackUp(song.id)}
                        onDownload={() => downloadCloudTrack(song)}
                        onMore={() => setActiveInfoSong(song)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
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
