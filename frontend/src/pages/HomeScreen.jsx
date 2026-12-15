import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  ChevronRight,
  Cloud,
  Disc3,
  History,
  MoreHorizontal,
  Play,
  RefreshCw,
  Settings,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { usePreferences } from "../context/PreferencesContext";
import { useSync } from "../context/SyncContext";
import { db } from "../data/db";
import { computeDailyMixIds } from "../data/dailyMix";
import { COLLAGE_PATTERNS } from "../data/preferencesSchema";
import { formatListeningDurationCompact, resolveTrackArtworkUrl } from "../data/utils";
import { AlbumArtCollage, M3Modal, SmartArtwork } from "../components/m3/M3Primitives";
import AiPlaylistSheet from "../components/AiPlaylistSheet";
import SongRow from "../components/SongRow";
import SongInfoBottomSheet from "../components/SongInfoBottomSheet";
import EditSongSheet from "../components/EditSongSheet";
import AddtoPlayList from "../components/AddtoPlayList";

const ALL_PATTERNS = Object.values(COLLAGE_PATTERNS);

export default function HomeScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const { currentTrack, isPlaying, playPlaylist, playTrack } = usePlayer();
  const { syncing, handleSync, downloadCloudTrack, insertTrackToBackUp, downloadingIds } = useSync();

  const [showOptionsModal, setShowOptionsModal] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showBetaInfo, setShowBetaInfo] = useState(false);
  const [showAiSheet, setShowAiSheet] = useState(false);
  const [activeInfoSong, setActiveInfoSong] = useState(null);
  const [editSong, setEditSong] = useState(null);
  const [addPlaylistSongId, setAddPlaylistSongId] = useState(null);

  const songs = useLiveQuery(
    () => db.songs.filter((s) => s.source_type !== "unresolved").toArray(),
    []
  ) || [];
  const engagementStats = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];
  const playbackHistory = useLiveQuery(
    () => db.playback_history.orderBy("timestamp").reverse().limit(25).toArray(),
    []
  ) || [];

  const songMap = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);

  const dailyMixSongs = useMemo(() => {
    const ids = prefs.dailyMixSongIds?.length
      ? prefs.dailyMixSongIds
      : computeDailyMixIds(songs, engagementStats, 25);
    const resolved = ids.map((id) => songMap.get(id)).filter(Boolean);
    return resolved.length > 0 ? resolved : songs.slice(0, 25);
  }, [songs, engagementStats, prefs.dailyMixSongIds, songMap]);

  const yourMixArtUrls = useMemo(() => {
    const urls = [];
    const seen = new Set();
    for (const s of [...dailyMixSongs, ...songs]) {
      const u = resolveTrackArtworkUrl(s);
      if (u && !seen.has(u)) {
        seen.add(u);
        urls.push(u);
      }
      if (urls.length >= 4) break;
    }
    return urls;
  }, [dailyMixSongs, songs]);

  const recentlyPlayedSongs = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const h of playbackHistory) {
      if (seen.has(h.song_id)) continue;
      const s = songMap.get(h.song_id);
      if (s) {
        seen.add(h.song_id);
        out.push(s);
      }
      if (out.length >= 6) break;
    }
    return out;
  }, [playbackHistory, songMap]);

  const statsSummary = useMemo(() => {
    const totalMs = engagementStats.reduce((sum, r) => sum + (r.total_duration_ms || 0), 0);
    const totalPlays = engagementStats.reduce((sum, r) => sum + (r.play_count || 0), 0);
    return { totalMs, totalPlays };
  }, [engagementStats]);

  const handleRefreshMix = async () => {
    const nextIds = computeDailyMixIds(
      [...songs].sort(() => Math.random() - 0.5),
      engagementStats,
      25
    );
    await setPref("dailyMixSongIds", nextIds);
    await setPref("lastDailyMixUpdate", Date.now());
    if (prefs.collageAutoRotate) {
      const idx = ALL_PATTERNS.indexOf(prefs.collagePattern);
      await setPref("collagePattern", ALL_PATTERNS[(idx + 1) % ALL_PATTERNS.length]);
    }
  };

  const handleShuffleAll = () => {
    if (songs.length === 0) return;
    const shuffled = [...songs].sort(() => Math.random() - 0.5);
    playPlaylist(shuffled, 0, { sourceName: "Your Mix" });
  };

  return (
    <div
      className="min-h-full pb-28 px-6 sm:px-10 pt-6"
      style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
    >
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Top Bar (mirrors HomeScreen.kt HomeGradientTopBar) */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl sm:text-4xl font-extrabold font-display-expressive">
              Home
            </h1>
            <button
              type="button"
              onClick={() => setShowBetaInfo(true)}
              className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider cursor-pointer"
              style={{
                backgroundColor: "var(--m3-tertiary-container)",
                color: "var(--m3-on-tertiary-container)",
              }}
            >
              Vibes Desktop
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSync()}
              disabled={syncing}
              className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
              <span>{syncing ? "Syncing..." : "Sync"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowChangelog(true)}
              className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Changelog
            </button>

            <button
              type="button"
              onClick={() => setShowOptionsModal(true)}
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              title="Home Options & DJ Space"
            >
              <MoreHorizontal size={18} />
            </button>

            <button
              type="button"
              onClick={() => navigate("/settings")}
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary-container)", color: "var(--m3-on-primary-container)" }}
              title="Settings"
            >
              <Settings size={17} />
            </button>
          </div>
        </header>

        {/* Your Mix Expressive Hero Card + AlbumArtCollage */}
        <section
          className="rounded-[32px] p-6 sm:p-8 border space-y-6"
          style={{
            backgroundColor: "var(--m3-surface-container-low)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span
                className="text-xs font-bold uppercase tracking-widest"
                style={{ color: "var(--m3-primary)" }}
              >
                Unified Cloud &amp; Local Library
              </span>
              <h2 className="text-4xl sm:text-5xl font-extrabold font-display-expressive mt-1">
                Your Mix
              </h2>
              <p className="text-xs mt-1.5" style={{ color: "var(--m3-on-surface-variant)" }}>
                {songs.length} verified tracks ready for playback
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowAiSheet(true)}
                className="px-4 py-3 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-secondary-container)",
                  color: "var(--m3-on-secondary-container)",
                }}
              >
                <Sparkles size={15} /> AI Mix
              </button>
              <button
                type="button"
                onClick={handleShuffleAll}
                disabled={songs.length === 0}
                className="px-6 py-3 rounded-full text-sm font-bold flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: "var(--m3-primary)",
                  color: "var(--m3-on-primary)",
                }}
              >
                <Shuffle size={16} /> Shuffle All
              </button>
            </div>
          </div>

          <AlbumArtCollage artUrls={yourMixArtUrls} pattern={prefs.collagePattern} />
        </section>

        {/* Daily Mix + Stats Overview Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Daily Mix Card */}
          <section
            className="lg:col-span-2 rounded-[28px] p-6 border space-y-4"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <div className="flex items-center justify-between">
              <div
                onClick={() => navigate("/daily-mix")}
                className="flex items-center gap-2 cursor-pointer group"
              >
                <Sparkles size={19} style={{ color: "var(--m3-secondary)" }} />
                <h2 className="text-xl font-extrabold group-hover:underline">Daily Mix</h2>
                <ChevronRight size={18} className="opacity-65" />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRefreshMix}
                  className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                  title="Regenerate Daily Mix"
                >
                  <RefreshCw size={15} />
                </button>
                <button
                  type="button"
                  disabled={dailyMixSongs.length === 0}
                  onClick={() =>
                    playPlaylist(dailyMixSongs, 0, { sourceName: "Daily Mix" })
                  }
                  className="px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--m3-primary-container)",
                    color: "var(--m3-on-primary-container)",
                  }}
                >
                  <Play size={13} fill="currentColor" /> Play
                </button>
              </div>
            </div>

            {dailyMixSongs.length === 0 ? (
              <div className="py-10 text-center text-sm opacity-65">
                No tracks in library yet. Click Sync above or open Settings → Vibes Sync.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {dailyMixSongs.slice(0, 6).map((song) => (
                  <SongRow
                    key={song.id}
                    song={song}
                    isCurrent={currentTrack?.id === song.id}
                    isPlaying={isPlaying}
                    isDownloading={downloadingIds.includes(song.id)}
                    onPlay={() =>
                      playPlaylist(
                        dailyMixSongs,
                        dailyMixSongs.findIndex((s) => s.id === song.id),
                        { sourceName: "Daily Mix" }
                      )
                    }
                    onBackup={(s) => insertTrackToBackUp(s)}
                    onDownload={(s) => downloadCloudTrack(s)}
                    onMore={(s) => setActiveInfoSong(s)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Stats Overview Card + Vibes Sync Card */}
          <div className="space-y-4">
            <div
              onClick={() => navigate("/stats")}
              className="rounded-[28px] p-6 border space-y-4 cursor-pointer hover:brightness-105 transition"
              style={{
                backgroundColor: "var(--m3-primary-container)",
                color: "var(--m3-on-primary-container)",
                borderColor: "transparent",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider opacity-85">
                  Listening Stats
                </span>
                <BarChart3 size={20} />
              </div>
              <div>
                <div className="text-3xl font-extrabold font-display-expressive">
                  {formatListeningDurationCompact(statsSummary.totalMs)}
                </div>
                <div className="text-xs mt-1 opacity-85">
                  {statsSummary.totalPlays} completed sessions tracked
                </div>
              </div>
              <div className="text-xs font-bold flex items-center gap-1">
                Open Full Analytics <ChevronRight size={14} />
              </div>
            </div>

            <div
              onClick={() => navigate("/settings/vibes")}
              className="rounded-[28px] p-5 border flex items-center justify-between cursor-pointer hover:brightness-105 transition"
              style={{
                backgroundColor: "var(--m3-surface-container)",
                borderColor: "var(--m3-outline-variant)",
              }}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: "var(--m3-secondary-container)",
                    color: "var(--m3-on-secondary-container)",
                  }}
                >
                  <Cloud size={20} />
                </div>
                <div>
                  <div className="text-sm font-bold">Vibes Cloud Sync</div>
                  <div className="text-xs opacity-70 truncate max-w-44">
                    {prefs.vibesServerUrl}
                  </div>
                </div>
              </div>
              <ChevronRight size={18} className="opacity-65" />
            </div>
          </div>
        </div>

        {/* Recently Played Section */}
        {recentlyPlayedSongs.length >= 1 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigate("/recently-played")}
                className="flex items-center gap-2 cursor-pointer group"
              >
                <History size={19} style={{ color: "var(--m3-tertiary)" }} />
                <h2 className="text-xl font-extrabold group-hover:underline">Recently Played</h2>
                <ChevronRight size={18} className="opacity-65" />
              </button>
              <button
                type="button"
                onClick={() => navigate("/recently-played")}
                className="text-xs font-bold cursor-pointer"
                style={{ color: "var(--m3-primary)" }}
              >
                View Timeline
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
              {recentlyPlayedSongs.map((song) => (
                <div
                  key={song.id}
                  onClick={() => playTrack(song)}
                  className="p-3 rounded-3xl border cursor-pointer hover:brightness-110 transition space-y-2.5"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <SmartArtwork
                    src={resolveTrackArtworkUrl(song)}
                    className="w-full aspect-square"
                    rounded="rounded-2xl"
                  />
                  <div>
                    <div className="text-xs font-bold truncate">{song.title}</div>
                    <div className="text-[11px] truncate opacity-70">{song.artist}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Home Options Sheet -> DJ Space */}
      <M3Modal
        open={showOptionsModal}
        onClose={() => setShowOptionsModal(false)}
        title="Home Options"
        maxWidth="max-w-sm"
      >
        <div className="p-4 space-y-2">
          <button
            type="button"
            onClick={() => {
              setShowOptionsModal(false);
              navigate("/dj-space");
            }}
            className="w-full px-4 py-3.5 rounded-2xl flex items-center gap-3 text-sm font-bold hover:bg-white/5 cursor-pointer"
            style={{ backgroundColor: "var(--m3-surface-container-low)" }}
          >
            <Disc3 size={18} style={{ color: "var(--m3-primary)" }} />
            Open DJ Space (Mashup Mode)
          </button>
          <button
            type="button"
            onClick={() => {
              setShowOptionsModal(false);
              setShowAiSheet(true);
            }}
            className="w-full px-4 py-3.5 rounded-2xl flex items-center gap-3 text-sm font-bold hover:bg-white/5 cursor-pointer"
            style={{ backgroundColor: "var(--m3-surface-container-low)" }}
          >
            <Sparkles size={18} style={{ color: "var(--m3-secondary)" }} />
            Generate AI Playlist
          </button>
        </div>
      </M3Modal>

      {/* Changelog Modal */}
      <M3Modal open={showChangelog} onClose={() => setShowChangelog(false)} title="Changelog">
        <div className="p-6 space-y-4 text-sm">
          <div className="space-y-1">
            <div className="font-extrabold" style={{ color: "var(--m3-primary)" }}>
              v2.1.2 — Desktop 1-to-1 Mobile Parity Release
            </div>
            <ul className="list-disc pl-5 text-xs space-y-1.5 opacity-85">
              <li>Material 3 Expressive Plum palette &amp; live dynamic album-art color schemes</li>
              <li>Full 9-step onboarding setup wizard &amp; .pxpl mobile-compatible backup/restore</li>
              <li>Dual-deck crossfade audio engine, 10-band ISO Equalizer &amp; Web Audio DSP effects</li>
              <li>Complete LRCLIB, TTML, Kugou, embedded &amp; sidecar Lyrics system + Romanizer</li>
              <li>Go disk stream cache for Vibes Cloud playback with zero redundant data usage</li>
              <li>Spotify-verified local matching, UNRESOLVED filter, Stats, AI Playlists &amp; DJ Mashup</li>
            </ul>
          </div>
        </div>
      </M3Modal>

      <M3Modal open={showBetaInfo} onClose={() => setShowBetaInfo(false)} title="Vibes Player Desktop">
        <div className="p-6 text-sm space-y-2">
          <p className="opacity-85">
            Vibes Player combines the open-source PixelPlayer UI/UX lineage with your Vibes Server
            cloud catalog, local filesystem scanning, stream caching, and lossless tag management.
          </p>
        </div>
      </M3Modal>

      <AiPlaylistSheet open={showAiSheet} onClose={() => setShowAiSheet(false)} />

      <SongInfoBottomSheet
        open={Boolean(activeInfoSong)}
        onClose={() => setActiveInfoSong(null)}
        song={activeInfoSong}
        onAddToPlaylist={(s) => setAddPlaylistSongId(s.id)}
        onEditMetadata={(s) => setEditSong(s)}
      />

      <EditSongSheet open={Boolean(editSong)} onClose={() => setEditSong(null)} song={editSong} />

      {addPlaylistSongId && (
        <AddtoPlayList songId={addPlaylistSongId} onClose={() => setAddPlaylistSongId(null)} />
      )}
    </div>
  );
}
