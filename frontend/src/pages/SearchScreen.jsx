import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  Clock,
  Disc,
  Grid,
  List,
  ListMusic,
  Play,
  Search,
  Tag,
  Trash2,
  User,
  X,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { db } from "../data/db";
import { getGenreThemeColors } from "../theme/colorRoles";
import { SmartArtwork } from "../components/m3/M3Primitives";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

const FILTER_TYPES = [
  ["ALL", "All"],
  ["SONGS", "Songs"],
  ["ALBUMS", "Albums"],
  ["ARTISTS", "Artists"],
  ["PLAYLISTS", "Playlists"],
];

export default function SearchScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const { currentTrack, isPlaying, playPlaylist } = usePlayer();
  const inputRef = useRef(null);

  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("ALL");
  const [infoSong, setInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistId, setAddPlaylistId] = useState(null);

  const allSongs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];
  const allAlbums = useLiveQuery(() => db.albums.toArray(), []) || [];
  const allArtists = useLiveQuery(() => db.artists.toArray(), []) || [];
  const allPlaylists = useLiveQuery(() => db.playlists.toArray(), []) || [];
  const searchHistory = useLiveQuery(
    () => db.search_history.orderBy("timestamp").reverse().limit(10).toArray(),
    []
  ) || [];

  // Focus input on Ctrl+F or Search nav double-tap
  useEffect(() => {
    const focus = () => inputRef.current?.focus();
    window.addEventListener("vibes:focus-search", focus);
    return () => window.removeEventListener("vibes:focus-search", focus);
  }, []);

  // Save search query into search_history after debounce
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) return;
    const t = setTimeout(async () => {
      const existing = await db.search_history.where("query").equals(clean).first();
      if (existing) await db.search_history.delete(existing.id);
      await db.search_history.add({ query: clean, timestamp: Date.now() });
    }, 800);
    return () => clearTimeout(t);
  }, [query]);

  const genres = useMemo(() => {
    const map = new Map();
    for (const s of allSongs) {
      const g = (s.genre || "Unknown").trim() || "Unknown";
      map.set(g, (map.get(g) || 0) + 1);
    }
    for (const cg of prefs.customGenres || []) {
      if (cg && !map.has(cg)) map.set(cg, 0);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [allSongs, prefs.customGenres]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return {
      songs: allSongs.filter(
        (s) =>
          s.title?.toLowerCase().includes(q) ||
          s.artist?.toLowerCase().includes(q) ||
          s.album?.toLowerCase().includes(q)
      ),
      albums: allAlbums.filter(
        (a) =>
          a.title?.toLowerCase().includes(q) ||
          a.artist_name?.toLowerCase().includes(q)
      ),
      artists: allArtists.filter((a) => a.name?.toLowerCase().includes(q)),
      playlists: allPlaylists.filter((p) => p.title?.toLowerCase().includes(q)),
    };
  }, [query, allSongs, allAlbums, allArtists, allPlaylists]);

  const clearHistoryItem = async (id) => {
    await db.search_history.delete(id);
  };

  return (
    <div
      className="min-h-full pb-28 px-6 sm:px-10 pt-6"
      style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
    >
      <div className="max-w-5xl mx-auto space-y-6">
        <h1 className="text-3xl sm:text-4xl font-extrabold font-display-expressive">
          Search
        </h1>

        {/* M3 Docked Search Input */}
        <div
          className="px-5 py-3.5 rounded-full border flex items-center gap-3 shadow-md"
          style={{
            backgroundColor: "var(--m3-surface-container-high)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <Search size={19} style={{ color: "var(--m3-on-surface-variant)" }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, albums, artists, or playlists..."
            className="flex-1 bg-transparent text-sm font-medium outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="cursor-pointer opacity-70 hover:opacity-100">
              <X size={17} />
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap gap-2">
          {FILTER_TYPES.map(([key, label]) => {
            const active = filterType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilterType(key)}
                className="px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--m3-primary-container)"
                    : "var(--m3-surface-container-low)",
                  color: active
                    ? "var(--m3-on-primary-container)"
                    : "var(--m3-on-surface-variant)",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Empty Query: Recent History + Browse Genres Grid */}
        {!results ? (
          <div className="space-y-8">
            {searchHistory.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider opacity-75 flex items-center gap-2">
                    <Clock size={14} /> Recent Searches
                  </h2>
                  <button
                    type="button"
                    onClick={() => db.search_history.clear()}
                    className="text-xs font-bold cursor-pointer"
                    style={{ color: "var(--m3-primary)" }}
                  >
                    Clear All
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {searchHistory.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-1.5 rounded-full flex items-center gap-2 text-xs font-semibold"
                      style={{ backgroundColor: "var(--m3-surface-container)" }}
                    >
                      <button
                        type="button"
                        onClick={() => setQuery(item.query)}
                        className="cursor-pointer hover:underline"
                      >
                        {item.query}
                      </button>
                      <button
                        type="button"
                        onClick={() => clearHistoryItem(item.id)}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold flex items-center gap-2">
                  <Tag size={17} style={{ color: "var(--m3-primary)" }} /> Browse Genres
                </h2>
                <button
                  type="button"
                  onClick={() => setPref("isGenreGridView", !prefs.isGenreGridView)}
                  className="p-2 rounded-full cursor-pointer"
                  style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                  title="Toggle Grid / List view"
                >
                  {prefs.isGenreGridView ? <List size={16} /> : <Grid size={16} />}
                </button>
              </div>

              <div
                className={
                  prefs.isGenreGridView
                    ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5"
                    : "space-y-2"
                }
              >
                {genres.map((g) => {
                  const colors = getGenreThemeColors(g.name);
                  return (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => navigate(`/genre/${encodeURIComponent(g.name)}`)}
                      style={{
                        backgroundColor: colors.container,
                        color: colors.content,
                      }}
                      className={`text-left rounded-3xl cursor-pointer transition-transform hover:scale-[1.015] ${
                        prefs.isGenreGridView
                          ? "p-5 h-28 flex flex-col justify-between"
                          : "w-full px-5 py-3.5 flex items-center justify-between"
                      }`}
                    >
                      <span className="font-extrabold text-base truncate">{g.name}</span>
                      <span className="text-xs font-bold opacity-80">
                        {g.count} song{g.count === 1 ? "" : "s"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-8">
            {(filterType === "ALL" || filterType === "SONGS") && results.songs.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-sm font-bold uppercase tracking-wider opacity-75">
                  Songs ({results.songs.length})
                </h2>
                <div className="space-y-1.5">
                  {results.songs.slice(0, 40).map((s, idx) => (
                    <SongRow
                      key={s.id}
                      song={s}
                      isCurrent={currentTrack?.id === s.id}
                      isPlaying={isPlaying}
                      onPlay={() =>
                        playPlaylist(results.songs, idx, { sourceName: `Search: ${query}` })
                      }
                      onMore={(song) => setInfoSong(song)}
                    />
                  ))}
                </div>
              </section>
            )}

            {(filterType === "ALL" || filterType === "ALBUMS") && results.albums.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider opacity-75 flex items-center gap-1.5">
                  <Disc size={14} /> Albums ({results.albums.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {results.albums.slice(0, 12).map((alb) => (
                    <div
                      key={alb.id}
                      onClick={() => navigate(`/album/${encodeURIComponent(alb.id)}`)}
                      className="p-3 rounded-3xl cursor-pointer space-y-2"
                      style={{ backgroundColor: "var(--m3-surface-container-low)" }}
                    >
                      <SmartArtwork
                        src={alb.images?.[0]?.url}
                        className="w-full aspect-square"
                        rounded="rounded-2xl"
                      />
                      <div className="text-xs font-bold truncate">{alb.title}</div>
                      <div className="text-[11px] truncate opacity-70">{alb.artist_name}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(filterType === "ALL" || filterType === "ARTISTS") && results.artists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider opacity-75 flex items-center gap-1.5">
                  <User size={14} /> Artists ({results.artists.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {results.artists.slice(0, 12).map((art) => (
                    <div
                      key={art.id}
                      onClick={() => navigate(`/artist/${encodeURIComponent(art.id)}`)}
                      className="p-3 rounded-3xl cursor-pointer flex items-center gap-3"
                      style={{ backgroundColor: "var(--m3-surface-container-low)" }}
                    >
                      <SmartArtwork
                        src={art.images?.[0]?.url}
                        className="w-12 h-12"
                        rounded="rounded-full"
                      />
                      <div className="text-sm font-bold truncate">{art.name}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(filterType === "ALL" || filterType === "PLAYLISTS") &&
              results.playlists.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider opacity-75 flex items-center gap-1.5">
                    <ListMusic size={14} /> Playlists ({results.playlists.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {results.playlists.map((pl) => (
                      <div
                        key={pl.id}
                        onClick={() => navigate(`/playlist/${pl.id}`)}
                        className="p-4 rounded-2xl cursor-pointer flex items-center gap-3"
                        style={{ backgroundColor: "var(--m3-surface-container-low)" }}
                      >
                        <ListMusic size={18} style={{ color: "var(--m3-primary)" }} />
                        <div className="min-w-0">
                          <div className="text-sm font-bold truncate">{pl.title}</div>
                          <div className="text-xs opacity-70">{(pl.song_ids || []).length} songs</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

            {results.songs.length === 0 &&
              results.albums.length === 0 &&
              results.artists.length === 0 &&
              results.playlists.length === 0 && (
                <div className="py-16 text-center text-sm opacity-65">
                  No matches found for &quot;{query}&quot;
                </div>
              )}
          </div>
        )}
      </div>

      <SongInfoBottomSheet
        open={Boolean(infoSong)}
        onClose={() => setInfoSong(null)}
        song={infoSong}
        onAddToPlaylist={(s) => setAddPlaylistId(s.id)}
        onEditMetadata={(s) => setEditSong(s)}
      />
      <EditSongSheet open={Boolean(editSong)} onClose={() => setEditSong(null)} song={editSong} />
      {addPlaylistId && (
        <AddtoPlayList songId={addPlaylistId} onClose={() => setAddPlaylistId(null)} />
      )}
    </div>
  );
}
