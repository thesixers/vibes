import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Clock,
  Disc,
  Flame,
  Music,
  Play,
  Tag,
  User,
} from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { db } from "../data/db";
import { formatListeningDurationCompact, formatListeningDurationLong, resolveTrackArtworkUrl } from "../data/utils";
import { ExpressiveTopBar, SmartArtwork } from "../components/m3/M3Primitives";

const RANGES = [
  ["day", "Today"],
  ["week", "7 Days"],
  ["month", "30 Days"],
  ["year", "Year"],
  ["all", "All Time"],
];

function getCutoff(range) {
  const now = Date.now();
  const day = 86400000;
  if (range === "day") return now - day;
  if (range === "week") return now - 7 * day;
  if (range === "month") return now - 30 * day;
  if (range === "year") return now - 365 * day;
  return 0;
}

export default function StatsScreen() {
  const navigate = useNavigate();
  const { playPlaylist } = usePlayer();

  const [range, setRange] = useState("all");
  const history = useLiveQuery(() => db.playback_history.toArray(), []) || [];
  const engagement = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];
  const songs = useLiveQuery(() => db.songs.toArray(), []) || [];
  const songMap = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);

  const stats = useMemo(() => {
    const cutoff = getCutoff(range);
    const filteredHistory = history.filter((h) => (h.timestamp || 0) >= cutoff);

    // Aggregate per song from filtered history when range != all OR combine with engagement baseline
    const useHistoryOnly = range !== "all" || filteredHistory.length > 0;
    const songTotals = new Map();
    const daySet = new Set();
    const bucketMap = new Map();

    if (useHistoryOnly && filteredHistory.length > 0) {
      for (const h of filteredHistory) {
        const cur = songTotals.get(h.song_id) || { plays: 0, ms: 0 };
        cur.plays += 1;
        cur.ms += Number(h.duration_ms) || 0;
        songTotals.set(h.song_id, cur);

        const d = new Date(h.timestamp);
        const dayKey = d.toISOString().slice(0, 10);
        daySet.add(dayKey);

        const label =
          range === "day"
            ? `${String(d.getHours()).padStart(2, "0")}:00`
            : dayKey.slice(5);
        bucketMap.set(label, (bucketMap.get(label) || 0) + (Number(h.duration_ms) || 0));
      }
    } else if (range === "all") {
      for (const e of engagement) {
        songTotals.set(e.song_id, {
          plays: Number(e.play_count) || 0,
          ms: Number(e.total_duration_ms) || 0,
        });
        if (e.last_played_at) {
          daySet.add(new Date(e.last_played_at).toISOString().slice(0, 10));
        }
      }
    }

    let totalMs = 0;
    let totalPlays = 0;
    const genreMap = new Map();
    const artistMap = new Map();
    const albumMap = new Map();
    const topSongs = [];

    for (const [sid, val] of songTotals.entries()) {
      totalMs += val.ms;
      totalPlays += val.plays;
      const song = songMap.get(sid);
      if (!song) continue;

      topSongs.push({ song, plays: val.plays, ms: val.ms });

      const genre = (song.genre || "Unknown").trim();
      genreMap.set(genre, (genreMap.get(genre) || 0) + val.ms);

      const artist = song.artist || "Unknown Artist";
      const prevA = artistMap.get(artist) || { name: artist, ms: 0, plays: 0, art: resolveTrackArtworkUrl(song) };
      prevA.ms += val.ms;
      prevA.plays += val.plays;
      artistMap.set(artist, prevA);

      const album = song.album || "Unknown Album";
      const prevAlb = albumMap.get(album) || {
        name: album,
        albumId: song.album_id || album,
        ms: 0,
        plays: 0,
        art: resolveTrackArtworkUrl(song),
      };
      prevAlb.ms += val.ms;
      prevAlb.plays += val.plays;
      albumMap.set(album, prevAlb);
    }

    topSongs.sort((a, b) => b.ms - a.ms || b.plays - a.plays);
    const topGenres = Array.from(genreMap.entries())
      .map(([name, ms]) => ({ name, ms }))
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 8);
    const topArtists = Array.from(artistMap.values())
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 8);
    const topAlbums = Array.from(albumMap.values())
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 8);

    // Streaks from active days
    const sortedDays = Array.from(daySet).sort();
    let longestStreak = 0;
    let run = 0;
    let prevTs = null;
    for (const dayStr of sortedDays) {
      const ts = new Date(`${dayStr}T00:00:00Z`).getTime();
      if (prevTs !== null && ts - prevTs === 86400000) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevTs = ts;
    }

    // Track concentration: top 3 tracks share %
    const top3Ms = topSongs.slice(0, 3).reduce((acc, item) => acc + item.ms, 0);
    const concentrationPct = totalMs > 0 ? Math.round((top3Ms / totalMs) * 100) : 0;

    // Timeline bars (last 14 buckets)
    const timeline = Array.from(bucketMap.entries())
      .slice(-14)
      .map(([label, ms]) => ({ label, ms }));

    return {
      totalMs,
      totalPlays,
      uniqueTracks: songTotals.size,
      activeDays: daySet.size,
      longestStreak,
      concentrationPct,
      avgPerDayMs: daySet.size > 0 ? totalMs / daySet.size : 0,
      topGenres,
      topArtists,
      topAlbums,
      topSongs,
      timeline,
    };
  }, [history, engagement, songMap, range]);

  const maxTimelineMs = Math.max(1, ...stats.timeline.map((b) => b.ms));
  const maxGenreMs = Math.max(1, ...stats.topGenres.map((g) => g.ms));

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Listening Stats"
        subtitle="Your listening habits, streaks, and top music"
        onBack={() => navigate(-1)}
      />

      <div className="max-w-5xl mx-auto px-5 pt-5 space-y-6">
        {/* Range Chips */}
        <div className="flex flex-wrap gap-2">
          {RANGES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className="px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor:
                  range === key ? "var(--m3-primary)" : "var(--m3-surface-container-high)",
                color:
                  range === key ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Summary Hero Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div
            className="rounded-3xl p-5 border"
            style={{
              backgroundColor: "var(--m3-primary-container)",
              color: "var(--m3-on-primary-container)",
              borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)",
            }}
          >
            <Clock size={18} className="mb-2 opacity-80" />
            <div className="text-2xl font-extrabold font-display-expressive">
              {formatListeningDurationLong(stats.totalMs)}
            </div>
            <div className="text-xs font-semibold opacity-75 mt-1">Total Listening Time</div>
          </div>

          <div
            className="rounded-3xl p-5 border"
            style={{
              backgroundColor: "var(--m3-secondary-container)",
              color: "var(--m3-on-secondary-container)",
              borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)",
            }}
          >
            <Play size={18} className="mb-2 opacity-80" />
            <div className="text-2xl font-extrabold font-display-expressive">
              {stats.totalPlays}
            </div>
            <div className="text-xs font-semibold opacity-75 mt-1">Total Plays</div>
          </div>

          <div
            className="rounded-3xl p-5 border"
            style={{
              backgroundColor: "var(--m3-tertiary-container)",
              color: "var(--m3-on-tertiary-container)",
              borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)",
            }}
          >
            <Flame size={18} className="mb-2 opacity-80" />
            <div className="text-2xl font-extrabold font-display-expressive">
              {stats.longestStreak} {stats.longestStreak === 1 ? "day" : "days"}
            </div>
            <div className="text-xs font-semibold opacity-75 mt-1">
              Longest Streak ({stats.activeDays} active)
            </div>
          </div>

          <div
            className="rounded-3xl p-5 border"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <Activity size={18} className="mb-2" style={{ color: "var(--m3-primary)" }} />
            <div className="text-2xl font-extrabold font-display-expressive">
              {stats.concentrationPct}%
            </div>
            <div className="text-xs font-semibold opacity-70 mt-1">
              Top-3 Concentration • {stats.uniqueTracks} tracks
            </div>
          </div>
        </section>

        {/* Listening Timeline Chart */}
        <section
          className="rounded-3xl p-5 border space-y-4"
          style={{
            backgroundColor: "var(--m3-surface-container-low)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <BarChart3 size={16} style={{ color: "var(--m3-primary)" }} />
              Listening Timeline
            </h3>
            <span className="text-xs opacity-65">
              Avg/Active Day: {formatListeningDurationCompact(stats.avgPerDayMs)}
            </span>
          </div>

          {stats.timeline.length === 0 ? (
            <p className="text-xs opacity-60 py-6 text-center">
              Play tracks to populate your timeline chart.
            </p>
          ) : (
            <div className="flex items-end gap-2 h-36 pt-4">
              {stats.timeline.map((b) => {
                const pct = Math.max(8, Math.round((b.ms / maxTimelineMs) * 100));
                return (
                  <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                    <div
                      className="w-full rounded-t-xl transition-all"
                      style={{
                        height: `${pct}%`,
                        backgroundColor: "var(--m3-primary)",
                      }}
                      title={`${b.label}: ${formatListeningDurationCompact(b.ms)}`}
                    />
                    <span className="text-[10px] opacity-65 truncate max-w-full">{b.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top Genres & Artists */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section
            className="rounded-3xl p-5 border space-y-3"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Tag size={15} style={{ color: "var(--m3-secondary)" }} />
              Top Genres
            </h3>
            {stats.topGenres.length === 0 ? (
              <p className="text-xs opacity-60">No genre play data yet.</p>
            ) : (
              <div className="space-y-2.5">
                {stats.topGenres.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => navigate(`/genre/${encodeURIComponent(g.name)}`)}
                    className="w-full text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="truncate">{g.name}</span>
                      <span className="opacity-70">{formatListeningDurationCompact(g.ms)}</span>
                    </div>
                    <div
                      className="h-2 rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--m3-surface-container-highest)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(6, Math.round((g.ms / maxGenreMs) * 100))}%`,
                          backgroundColor: "var(--m3-secondary)",
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section
            className="rounded-3xl p-5 border space-y-3"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <User size={15} style={{ color: "var(--m3-tertiary)" }} />
              Top Artists
            </h3>
            {stats.topArtists.length === 0 ? (
              <p className="text-xs opacity-60">No artist play data yet.</p>
            ) : (
              <div className="space-y-2">
                {stats.topArtists.map((a, idx) => (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => navigate(`/artist/${encodeURIComponent(a.name)}`)}
                    className="w-full p-2 rounded-2xl flex items-center gap-3 hover:bg-white/5 text-left cursor-pointer"
                  >
                    <span className="w-5 text-xs font-mono opacity-60">{idx + 1}</span>
                    <SmartArtwork src={a.art} alt={a.name} className="w-9 h-9" rounded="rounded-full" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{a.name}</div>
                      <div className="text-[11px] opacity-65">
                        {a.plays} plays • {formatListeningDurationCompact(a.ms)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Top Albums & Top Songs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section
            className="rounded-3xl p-5 border space-y-3"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Disc size={15} style={{ color: "var(--m3-primary)" }} />
              Top Albums
            </h3>
            {stats.topAlbums.length === 0 ? (
              <p className="text-xs opacity-60">No album play data yet.</p>
            ) : (
              <div className="space-y-2">
                {stats.topAlbums.map((alb, idx) => (
                  <button
                    key={alb.name}
                    type="button"
                    onClick={() => navigate(`/album/${encodeURIComponent(alb.albumId)}`)}
                    className="w-full p-2 rounded-2xl flex items-center gap-3 hover:bg-white/5 text-left cursor-pointer"
                  >
                    <span className="w-5 text-xs font-mono opacity-60">{idx + 1}</span>
                    <SmartArtwork src={alb.art} alt={alb.name} className="w-10 h-10" rounded="rounded-xl" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{alb.name}</div>
                      <div className="text-[11px] opacity-65">
                        {alb.plays} plays • {formatListeningDurationCompact(alb.ms)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section
            className="rounded-3xl p-5 border space-y-3"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Music size={15} style={{ color: "var(--m3-primary)" }} />
              Top Tracks
            </h3>
            {stats.topSongs.length === 0 ? (
              <p className="text-xs opacity-60">No track play data yet.</p>
            ) : (
              <div className="space-y-2">
                {stats.topSongs.slice(0, 12).map(({ song, plays, ms }, idx) => (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() =>
                      playPlaylist(
                        stats.topSongs.map((t) => t.song),
                        idx,
                        { sourceName: "Top Tracks" }
                      )
                    }
                    className="w-full p-2 rounded-2xl flex items-center gap-3 hover:bg-white/5 text-left cursor-pointer"
                  >
                    <span className="w-5 text-xs font-mono opacity-60">{idx + 1}</span>
                    <SmartArtwork
                      src={resolveTrackArtworkUrl(song)}
                      alt={song.title}
                      className="w-10 h-10"
                      rounded="rounded-xl"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate">{song.title}</div>
                      <div className="text-[11px] opacity-65 truncate">
                        {song.artist} • {plays} plays • {formatListeningDurationCompact(ms)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
