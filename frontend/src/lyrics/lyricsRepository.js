import { db } from "../data/db.ts";
import { LYRICS_SOURCE_PREFS } from "../data/preferencesSchema.js";
import { wailsBridge } from "../data/wailsBridge.js";
import { parseLyrics, serializeLyricsToLrc } from "./lyricsParser.js";

function normalizeStr(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreLrclibCandidate(song, item) {
  const songTitle = normalizeStr(song.title);
  const candTitle = normalizeStr(item.trackName || item.name);
  if (!candTitle) return -1000;

  let score = 0;
  if (candTitle === songTitle) score += 60;
  else if (candTitle.includes(songTitle) || songTitle.includes(candTitle)) score += 35;

  const songArtist = normalizeStr(song.artist);
  const candArtist = normalizeStr(item.artistName);
  if (songArtist && candArtist) {
    if (candArtist === songArtist) score += 45;
    else if (candArtist.includes(songArtist) || songArtist.includes(candArtist)) score += 25;
  }

  const songDurSec = (Number(song.duration) || 0) / 1000;
  const candDurSec = Number(item.duration) || 0;
  if (songDurSec > 0 && candDurSec > 0) {
    const diff = Math.abs(songDurSec - candDurSec);
    if (diff <= 3) score += 25;
    else if (diff <= 8) score += 10;
    else score -= Math.min(40, diff);
  }

  if (item.syncedLyrics) score += 20;
  else if (item.plainLyrics) score += 5;

  return score;
}

export async function searchLrclibCandidates(title, artist = "", songForScoring = null) {
  const cleanTitle = String(title || "").trim();
  const cleanArtist = String(artist || "").trim();
  if (!cleanTitle) return [];

  const q = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
  const resp = await wailsBridge.httpRequest({ method: "GET", url });
  if (!resp?.ok || !resp.body) return [];

  let items = [];
  try {
    items = JSON.parse(resp.body);
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];

  const usable = items.filter((it) => it?.syncedLyrics || it?.plainLyrics);
  if (songForScoring) {
    usable.sort((a, b) => scoreLrclibCandidate(songForScoring, b) - scoreLrclibCandidate(songForScoring, a));
  } else {
    usable.sort((a, b) => (b.syncedLyrics ? 1 : 0) - (a.syncedLyrics ? 1 : 0));
  }
  return usable.slice(0, 15);
}

export async function getLyricsForSong(song, prefs) {
  if (!song?.id) return null;

  // 1. Check persisted/cached lyrics in Dexie first
  const cached = await db.lyrics.get(song.id);
  if (cached && ((cached.synced && cached.synced.length > 0) || (cached.plain && cached.plain.length > 0))) {
    return {
      plain: cached.plain || null,
      synced: cached.synced || null,
      areFromRemote: Boolean(cached.are_from_remote),
      source: cached.source || "cache",
    };
  }

  const order = (() => {
    switch (prefs?.lyricsSourcePreference) {
      case LYRICS_SOURCE_PREFS.API_FIRST:
        return ["api", "embedded", "local"];
      case LYRICS_SOURCE_PREFS.LOCAL_FIRST:
        return ["local", "embedded", "api"];
      default:
        return ["embedded", "local", "api"];
    }
  })();

  const rawPath = song.raw_path || String(song.file_path || "").replace(/^\/media/, "");

  for (const src of order) {
    if (src === "embedded" && song.embedded_lyrics) {
      const parsed = parseLyrics(song.embedded_lyrics, false);
      if (parsed.synced || parsed.plain) {
        await persistSongLyrics(song.id, parsed, "embedded");
        return { ...parsed, source: "embedded" };
      }
    }

    if (src === "local" && prefs?.autoScanLrcFiles !== false && rawPath) {
      const sidecar = await wailsBridge.readSidecarLyrics(rawPath);
      if (sidecar?.found && sidecar.content) {
        const parsed = parseLyrics(sidecar.content, false);
        if (parsed.synced || parsed.plain) {
          await persistSongLyrics(song.id, parsed, "sidecar");
          return { ...parsed, source: "sidecar" };
        }
      }
    }

    if (src === "api") {
      try {
        // Exact get first when duration & artist exist
        const durSec = Math.round((song.duration || 0) / 1000);
        if (song.title && song.artist && durSec > 0) {
          const exactUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(song.title)}&artist_name=${encodeURIComponent(song.artist)}&album_name=${encodeURIComponent(song.album || "")}&duration=${durSec}`;
          const exactResp = await wailsBridge.httpRequest({ method: "GET", url: exactUrl });
          if (exactResp?.ok && exactResp.body) {
            const hit = JSON.parse(exactResp.body);
            const rawLrc = hit?.syncedLyrics || hit?.plainLyrics;
            if (rawLrc) {
              const parsed = parseLyrics(rawLrc, true);
              if (parsed.synced || parsed.plain) {
                await persistSongLyrics(song.id, parsed, "lrclib");
                return { ...parsed, source: "lrclib" };
              }
            }
          }
        }

        const cands = await searchLrclibCandidates(song.title, song.artist, song);
        if (cands.length > 0 && scoreLrclibCandidate(song, cands[0]) >= 35) {
          const rawLrc = cands[0].syncedLyrics || cands[0].plainLyrics;
          const parsed = parseLyrics(rawLrc, true);
          if (parsed.synced || parsed.plain) {
            await persistSongLyrics(song.id, parsed, "lrclib");
            return { ...parsed, source: "lrclib" };
          }
        }
      } catch {
        // Offline or network error
      }
    }
  }

  return null;
}

export async function persistSongLyrics(songId, parsedLyrics, source = "manual") {
  if (!songId || !parsedLyrics) return;
  await db.lyrics.put({
    song_id: songId,
    plain: parsedLyrics.plain || undefined,
    synced: parsedLyrics.synced || undefined,
    are_from_remote: Boolean(parsedLyrics.areFromRemote),
    source,
    updated_at: Date.now(),
  });
}

export async function clearSongLyrics(songId) {
  if (!songId) return;
  await db.lyrics.delete(songId);
}

export async function clearAllImportedLyrics() {
  await db.lyrics.clear();
}

export async function saveLyricsToDiskAndFile(song, lyrics, preferSynced = true) {
  const content = serializeLyricsToLrc(
    preferSynced ? lyrics : { plain: lyrics?.plain },
    true
  );
  if (!content) throw new Error("No lyrics to save");

  const rawPath = song?.raw_path || String(song?.file_path || "").replace(/^\/media/, "");
  if (rawPath) {
    const savedPath = await wailsBridge.saveSidecarLyrics(rawPath, content, "lrc");
    // Also attempt updating embedded tags non-fatally if ffmpeg exists
    await wailsBridge
      .updateAudioMetadata({
        path: rawPath,
        title: song.title || "",
        artist: song.artist || "",
        album: song.album || "",
        albumArtist: song.album_artist || "",
        composer: song.composer || "",
        genre: song.genre || "",
        year: song.year || 0,
        trackNumber: song.track_number || 0,
        discNumber: song.disc_number || 1,
        lyrics: content,
      })
      .catch(() => {});
    return savedPath;
  }

  const picked = await wailsBridge.saveFile(
    "Save Lyrics As (.lrc)",
    `${song?.title || "lyrics"}.lrc`,
    "LRC Lyrics (*.lrc)",
    "*.lrc"
  );
  if (!picked) return null;
  await wailsBridge.writeTextFile(picked, content);
  return picked;
}
