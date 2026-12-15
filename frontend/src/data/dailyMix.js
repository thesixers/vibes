// Mirrors PixelPlayer DailyMixManager.kt, SmartPlaylistRule.kt, and SortOption.kt sorting rules.

export function computeDailyMixIds(songs, engagementRows = [], limit = 25) {
  if (!Array.isArray(songs) || songs.length === 0) return [];
  const engMap = new Map(engagementRows.map((e) => [e.song_id, e]));
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const scored = songs.map((song, idx) => {
    const stat = engMap.get(song.id);
    const playCount = stat?.play_count || 0;
    const totalMins = (stat?.total_duration_ms || 0) / 60000;
    const daysSinceLastPlay = stat?.last_played_at
      ? (now - stat.last_played_at) / dayMs
      : 30;
    const daysSinceAdded = song.date_added ? (now - song.date_added) / dayMs : 30;

    // Affinity + novelty + recency curve (prevents single artist domination via bucket pass below)
    const affinity = playCount * 3.0 + Math.min(20, totalMins * 0.4) + (song.is_liked ? 6 : 0);
    const freshness = Math.max(0, 12 - daysSinceAdded) * 0.8;
    const rediscover = playCount > 0 && daysSinceLastPlay > 5 ? 5 : 0;
    const jitter = ((idx * 17 + song.title.length * 13) % 10) * 0.25;
    return { song, score: affinity + freshness + rediscover + jitter };
  });

  scored.sort((a, b) => b.score - a.score);

  // Enforce max 2 tracks per artist / genre diversity pass
  const artistCounts = new Map();
  const picked = [];
  for (const item of scored) {
    if (picked.length >= limit) break;
    const mainArtist = String(item.song.artist || "unknown").split(",")[0].trim().toLowerCase();
    const count = artistCounts.get(mainArtist) || 0;
    if (count < 2) {
      picked.push(item.song.id);
      artistCounts.set(mainArtist, count + 1);
    }
  }
  if (picked.length < limit) {
    for (const item of scored) {
      if (picked.length >= limit) break;
      if (!picked.includes(item.song.id)) picked.push(item.song.id);
    }
  }
  return picked;
}

export function evaluateSmartPlaylistSongs(rule, songs, engagementRows = []) {
  const engMap = new Map(engagementRows.map((e) => [e.song_id, e]));
  const list = [...songs];

  switch (rule) {
    case "top_played":
      return list
        .filter((s) => (engMap.get(s.id)?.play_count || 0) > 0)
        .sort(
          (a, b) =>
            (engMap.get(b.id)?.play_count || 0) - (engMap.get(a.id)?.play_count || 0)
        )
        .slice(0, 50);

    case "recently_played":
      return list
        .filter((s) => (engMap.get(s.id)?.last_played_at || 0) > 0)
        .sort(
          (a, b) =>
            (engMap.get(b.id)?.last_played_at || 0) -
            (engMap.get(a.id)?.last_played_at || 0)
        )
        .slice(0, 50);

    case "forgotten_favorites": {
      const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
      return list
        .filter((s) => {
          if (!s.is_liked) return false;
          const last = engMap.get(s.id)?.last_played_at || 0;
          return last === 0 || last < twoWeeksAgo;
        })
        .sort(
          (a, b) =>
            (engMap.get(a.id)?.last_played_at || 0) -
            (engMap.get(b.id)?.last_played_at || 0)
        )
        .slice(0, 50);
    }

    case "new_gems": {
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      return list
        .filter(
          (s) =>
            (s.date_added || 0) >= thirtyDaysAgo &&
            (engMap.get(s.id)?.play_count || 0) <= 3
        )
        .sort((a, b) => (b.date_added || 0) - (a.date_added || 0))
        .slice(0, 50);
    }

    default:
      return [];
  }
}

export function sortSongsList(songs, sortOption = "song_title_az", engagementRows = []) {
  const arr = [...songs];
  const engMap = new Map(engagementRows.map((e) => [e.song_id, e]));

  switch (sortOption) {
    case "song_title_za":
      return arr.sort((a, b) => String(b.title).localeCompare(String(a.title)));
    case "song_artist":
      return arr.sort((a, b) => String(a.artist || "").localeCompare(String(b.artist || "")));
    case "song_artist_desc":
      return arr.sort((a, b) => String(b.artist || "").localeCompare(String(a.artist || "")));
    case "song_album":
      return arr.sort((a, b) => String(a.album || "").localeCompare(String(b.album || "")));
    case "song_album_desc":
      return arr.sort((a, b) => String(b.album || "").localeCompare(String(a.album || "")));
    case "song_date_added":
      return arr.sort((a, b) => (b.date_added || 0) - (a.date_added || 0));
    case "song_date_added_asc":
      return arr.sort((a, b) => (a.date_added || 0) - (b.date_added || 0));
    case "song_duration":
      return arr.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    case "song_play_count":
      return arr.sort(
        (a, b) => (engMap.get(b.id)?.play_count || 0) - (engMap.get(a.id)?.play_count || 0)
      );
    case "song_title_az":
    default:
      return arr.sort((a, b) => String(a.title).localeCompare(String(b.title)));
  }
}

export function filterSongsByStorageAndPrefs(songs, storageFilter, prefs) {
  const minDur = Number(prefs?.minSongDurationMs || 0);
  const hideLocal = Boolean(prefs?.hideLocalMedia);

  return songs.filter((s) => {
    const isLocal = Boolean(s.raw_path || s.file_path);
    const isUnresolved = s.source_type === "unresolved";
    const isCloudOnly = !isLocal;

    if (isLocal && minDur > 0 && (s.duration || 0) > 0 && s.duration < minDur) {
      return false;
    }

    if (hideLocal && isLocal && !s.is_backed_up) {
      // keep consistent with hideLocalMedia hiding purely local items unless cloud
    }

    switch (storageFilter) {
      case "OFFLINE":
        return isLocal && !isUnresolved;
      case "ONLINE":
        return isCloudOnly || s.is_backed_up;
      case "UNRESOLVED":
        return isUnresolved;
      case "ALL":
      default:
        return hideLocal ? !isLocal : !isUnresolved;
    }
  });
}

function splitArtistTokensForMatch(raw, prefs) {
  if (!raw) return [];
  const charDelims = Array.isArray(prefs?.artistDelimiters) && prefs.artistDelimiters.length > 0
    ? prefs.artistDelimiters
    : [";"];
  const wordDelims = Array.isArray(prefs?.artistWordDelimiters) && prefs.artistWordDelimiters.length > 0
    ? prefs.artistWordDelimiters
    : ["featuring", "feat.", "feat", "ft.", "ft", "vs.", "vs", "versus", "with", "prod.", "prod"];

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const allDelims = [
    ...new Set([",", ...charDelims.filter(Boolean)]),
  ].map(esc);
  const wordParts = wordDelims.filter(Boolean).map((w) => `\\s+${esc(w)}\\s+`);
  const regex = new RegExp([...allDelims, ...wordParts].join("|"), "i");

  return String(raw)
    .split(regex)
    .map((p) => p.trim().replace(/^[([ ]+|[)\] ]+$/g, "").trim())
    .filter((p) => {
      const low = p.toLowerCase();
      return Boolean(p) && low !== "unknown" && low !== "unknown artist" && low !== "<unknown>";
    });
}

/**
 * Filters songs for an Artist detail page:
 * - Multi-track albums (alb.type === "album", total_tracks > 1, or >1 songs in library)
 *   appear ONLY on the main album artist's page (`alb.artist_name` / `song.album_artist`),
 *   so guest features on someone else's album don't clutter the featured artist's album list.
 * - Singles (total_tracks <= 1 && type !== "album" && libraryCount <= 1) remain visible for all credited artists.
 */
export function filterSongsForArtistDetail({
  songs = [],
  albums = [],
  artistName = "",
  artistId = "",
  prefs = {},
}) {
  const targetLower = String(artistName || "").trim().toLowerCase();
  if (!targetLower) return [];

  const albumsById = new Map((albums || []).map((a) => [a.id, a]));
  const countsByAlbumKey = new Map();
  for (const s of songs) {
    const key = s.album_id || (s.album ? String(s.album).trim().toLowerCase() : "");
    if (key) countsByAlbumKey.set(key, (countsByAlbumKey.get(key) || 0) + 1);
  }

  return songs
    .filter((song) => {
      const artistMatchedById =
        Boolean(artistId) &&
        Array.isArray(song.artist_ids) &&
        song.artist_ids.includes(artistId);

      const creditedNames = new Set([
        ...splitArtistTokensForMatch(song.artist, prefs).map((n) => n.toLowerCase()),
        ...splitArtistTokensForMatch(song.album_artist, prefs).map((n) => n.toLowerCase()),
      ]);
      if (prefs?.extractArtistsFromTitle !== false && song.title) {
        const feat = String(song.title).match(/\((?:feat\.?|ft\.?|featuring)\s+([^)]+)\)/i);
        if (feat?.[1]) {
          for (const n of splitArtistTokensForMatch(feat[1], prefs)) {
            creditedNames.add(n.toLowerCase());
          }
        }
      }

      if (!artistMatchedById && !creditedNames.has(targetLower)) {
        return false;
      }

      const alb = song.album_id ? albumsById.get(song.album_id) : null;
      const albTitle = String(alb?.title || song.album || "").trim();
      const albTitleLow = albTitle.toLowerCase();
      const isNamedAlbum = Boolean(
        albTitle &&
          albTitleLow !== "unknown album" &&
          albTitleLow !== "singles & unassigned" &&
          !String(song.album_id || "").startsWith("single:")
      );

      const key = song.album_id || albTitleLow;
      const albumSongCount = Math.max(
        Number(alb?.total_tracks) || 0,
        key ? countsByAlbumKey.get(key) || 0 : 0
      );
      const isActualAlbum =
        isNamedAlbum && (alb?.type === "album" || albumSongCount > 1);

      if (!isActualAlbum) {
        return true;
      }

      const rawOwner =
        String(alb?.artist_name || song.album_artist || "").trim() ||
        splitArtistTokensForMatch(song.artist, prefs)[0] ||
        "";

      const ownerTokens = splitArtistTokensForMatch(rawOwner, prefs).map((n) => n.toLowerCase());
      return ownerTokens.includes(targetLower);
    })
    .sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
}
