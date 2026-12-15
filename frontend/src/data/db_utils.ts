import { db, Song, Image, SongSourceType } from "./db";

export type AddMatchedSongStatus =
  | "added"
  | "upgraded"
  | "already_indexed"
  | "duplicate_song"
  | "invalid";

export function stableLocalHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function parseReplayGainDb(raw?: string | null): number | null {
  if (!raw) return null;
  const match = String(raw).match(/([+-]?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Splits a multi-artist tag/title string respecting configurable character and word delimiters
 * (matching ArtistSettingsScreen & DelimiterConfigScreen in PixelPlayer mobile).
 */
export function splitArtistsWithRules(
  rawArtist: string,
  title = "",
  prefs?: {
    artistDelimiters?: string[];
    artistWordDelimiters?: string[];
    extractArtistsFromTitle?: boolean;
  }
): string[] {
  const charDelims = Array.isArray(prefs?.artistDelimiters) && prefs.artistDelimiters.length > 0
    ? prefs.artistDelimiters
    : [";"];
  const wordDelims = Array.isArray(prefs?.artistWordDelimiters) && prefs.artistWordDelimiters.length > 0
    ? prefs.artistWordDelimiters
    : ["featuring", "feat.", "feat", "ft.", "ft", "vs.", "vs", "versus", "with", "prod.", "prod"];

  const out: string[] = [];
  const seen = new Set<string>();
  const pushName = (name: string) => {
    const clean = name.trim().replace(/^[(\[]+|[)\]]+$/g, "").trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    if (lower === "unknown" || lower === "unknown artist" || lower === "<unknown>") return;
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(clean);
    }
  };

  const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedChar = charDelims.filter(Boolean).map(escapeRegExp);
  const escapedWords = wordDelims
    .filter(Boolean)
    .map((w) => `\\s+${escapeRegExp(w)}\\s+`);
  const splitRegex =
    escapedChar.length > 0 || escapedWords.length > 0
      ? new RegExp([...escapedChar, ...escapedWords].join("|"), "i")
      : null;

  if (rawArtist) {
    const parts = splitRegex ? rawArtist.split(splitRegex) : [rawArtist];
    parts.forEach(pushName);
  }

  if (prefs?.extractArtistsFromTitle !== false && title) {
    const titleFeatMatch = title.match(/\((?:feat\.?|ft\.?|featuring)\s+([^)]+)\)/i);
    if (titleFeatMatch?.[1]) {
      const featParts = splitRegex ? titleFeatMatch[1].split(splitRegex) : [titleFeatMatch[1]];
      featParts.forEach(pushName);
    }
  }

  return out;
}

function buildLocalTechFields(localTrack: any) {
  return {
    raw_path: localTrack.raw_path || String(localTrack.path || "").replace(/^\/media/, ""),
    folder_path: localTrack.folder_path || "",
    bitrate: Number(localTrack.bitrate) || 0,
    sample_rate: Number(localTrack.sample_rate) || 0,
    format: String(localTrack.format || "").toLowerCase(),
    file_size: Number(localTrack.file_size) || 0,
    has_cover: Boolean(localTrack.has_cover),
    embedded_lyrics: localTrack.lyrics || "",
    composer: localTrack.composer || "",
    genre: localTrack.genre || "Unknown",
    year: Number(localTrack.year) || 0,
    disc_number: Number(localTrack.disc_number) || 1,
    date_added: Number(localTrack.modified_at) || Date.now(),
    replay_gain_track: parseReplayGainDb(localTrack.replay_gain_track),
    replay_gain_album: parseReplayGainDb(localTrack.replay_gain_album),
  };
}

/**
 * Persist a single local track that has been verified against Spotify / Vibes server.
 * Merges cloud metadata cleanly into an existing cloud row if present (upgrading it to local+backed_up
 * with zero duplicate tracks!).
 */
export async function addMatchedSong(
  localTrack: any,
  spotifyTrack: any
): Promise<AddMatchedSongStatus> {
  if (!localTrack?.path || !spotifyTrack) return "invalid";

  const songId = String(spotifyTrack.spotify_id || spotifyTrack.id || "").trim();
  if (!songId) return "invalid";

  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    db.favorites,
    async (): Promise<AddMatchedSongStatus> => {
      const existingByPath = await db.songs
        .where("file_path")
        .equals(localTrack.path)
        .first();
      if (existingByPath && existingByPath.source_type !== "unresolved") {
        return "already_indexed";
      }

      const existingById = await db.songs.get(songId);
      const {
        name: songName,
        duration_ms,
        popularity,
        track_number,
        release_date,
        artists,
        album,
      } = spotifyTrack;

      const albumImages: Image[] =
        Array.isArray(album?.images) && album.images.length > 0
          ? album.images
          : Array.isArray(spotifyTrack.images)
            ? spotifyTrack.images
            : [];

      // ── Album ────────────────────────────────────────────────────────────────
      const albumId = String(album?.spotify_id || album?.id || `single:${songId}`);
      const primaryArtistName =
        (Array.isArray(album?.artists) && album.artists[0]?.name) ||
        (Array.isArray(artists) && artists[0]?.name) ||
        localTrack.album_artist ||
        localTrack.artist ||
        "Unknown Artist";

      const existingAlbum = await db.albums.get(albumId);
      if (!existingAlbum) {
        await db.albums.add({
          id: albumId,
          title: album?.name || localTrack.album || "Unknown Album",
          artist_name: primaryArtistName,
          release_date: album?.release_date || release_date || "",
          total_tracks: Number(album?.total_tracks) || 1,
          images: albumImages,
          type: album?.type || "single",
        });
      } else {
        await db.albums.update(albumId, {
          artist_name: primaryArtistName || existingAlbum.artist_name,
          total_tracks: Math.max(Number(album?.total_tracks) || 0, Number(existingAlbum.total_tracks) || 1),
          type: album?.type || existingAlbum.type || "single",
          images: albumImages.length > 0 ? albumImages : existingAlbum.images,
        });
      }

      // ── Artists ──────────────────────────────────────────────────────────────
      const allArtists = [
        ...(Array.isArray(artists) ? artists : []),
        ...(Array.isArray(album?.artists) ? album.artists : []),
      ];

      const artistIds: string[] = [];
      const seenArtistIds = new Set<string>();
      const trackArtistKeys = new Set(
        (Array.isArray(spotifyTrack.artists) ? spotifyTrack.artists : [])
          .map((a: any) => String(a?.spotify_id || a?.id || "").trim())
          .filter(Boolean)
      );
      const displayNames: string[] = [];

      for (const art of allArtists) {
        const artId = String(art?.spotify_id || art?.id || "").trim();
        if (!artId || seenArtistIds.has(artId)) continue;
        seenArtistIds.add(artId);

        const existingArtist = await db.artists.get(artId);
        if (!existingArtist) {
          await db.artists.add({
            id: artId,
            name: art.name || "Unknown Artist",
            genres: Array.isArray(art.genres) ? art.genres : [],
            images: Array.isArray(art.images) ? art.images : [],
          });
        }

        if (trackArtistKeys.has(artId)) {
          artistIds.push(artId);
          if (art.name) displayNames.push(art.name);
        }
      }

      // Remove stale unresolved entry if transitioning unresolved -> matched
      if (existingByPath && existingByPath.source_type === "unresolved") {
        await db.songs.delete(existingByPath.id);
      }

      const tech = buildLocalTechFields(localTrack);
      const genreFallback =
        (Array.isArray(artists) &&
          artists.find((a: any) => Array.isArray(a?.genres) && a.genres.length > 0)?.genres?.[0]) ||
        tech.genre ||
        "Unknown";

      // If an existing cloud record has this spotify_id, upgrade it into a local playable track!
      if (existingById) {
        if (existingById.file_path && existingById.source_type === "local") {
          return "duplicate_song";
        }
        await db.songs.update(songId, {
          ...tech,
          file_path: localTrack.path,
          title: songName || existingById.title,
          artist: displayNames.join(", ") || existingById.artist || primaryArtistName,
          album_artist: localTrack.album_artist || primaryArtistName,
          album: album?.name || existingById.album || localTrack.album || "",
          genre: existingById.genre && existingById.genre !== "Unknown" ? existingById.genre : genreFallback,
          duration: duration_ms ?? Math.round((localTrack.duration ?? 0) * 1000),
          album_id: albumId,
          artist_ids: artistIds.length > 0 ? artistIds : existingById.artist_ids,
          images: albumImages.length > 0 ? albumImages : existingById.images,
          source_type: "local" as SongSourceType,
          is_backed_up: existingById.source_type === "cloud" ? true : existingById.is_backed_up,
        });
        return "upgraded";
      }

      const fav = await db.favorites.get(songId);
      const song: Song = {
        id: songId,
        spotify_id: songId,
        title: songName || localTrack.title || "Untitled",
        file_path: localTrack.path,
        ...tech,
        artist: displayNames.join(", ") || localTrack.artist || "Unknown Artist",
        album_artist: localTrack.album_artist || primaryArtistName,
        album: album?.name || localTrack.album || "",
        genre: genreFallback,
        duration: duration_ms ?? Math.round((localTrack.duration ?? 0) * 1000),
        release_date: release_date ?? album?.release_date ?? "",
        track_number: track_number ?? tech.disc_number ?? localTrack.track_number ?? 1,
        album_id: albumId,
        artist_ids: artistIds,
        images: albumImages,
        is_spotify: true,
        popularity: popularity ?? 50,
        is_liked: Boolean(fav),
        is_backed_up: false,
        source_type: "local",
      };

      await db.songs.add(song);
      return "added";
    }
  );
}

/**
 * Persists a Vibes Cloud track from GET /api/tracks/tracks.
 * Avoids duplicating tracks that already exist locally (marks local match as backed up instead).
 */
export async function upsertCloudSong(track: any): Promise<"added" | "updated" | "skipped"> {
  const songId = String(track?.spotify_id || track?.id || "").trim();
  if (!songId) return "skipped";

  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    db.favorites,
    async () => {
      const albumImages: Image[] =
        Array.isArray(track.album?.images) && track.album.images.length > 0
          ? track.album.images
          : Array.isArray(track.images)
            ? track.images
            : [];

      const canonicalAlbumId = String(
        track.album?.spotify_id || track.album?.id || `single:${songId}`
      );
      const albumTitle = track.album?.name || "Unknown Album";
      const primaryArtist =
        track.album?.artists?.[0]?.name || track.artists?.[0]?.name || "Unknown Artist";

      if (canonicalAlbumId) {
        const existingAlbum = await db.albums.get(canonicalAlbumId);
        if (!existingAlbum) {
          await db.albums.add({
            id: canonicalAlbumId,
            title: albumTitle,
            artist_name: primaryArtist,
            release_date: track.album?.release_date || track.release_date || "",
            total_tracks: Number(track.album?.total_tracks) || 1,
            images: albumImages,
            type: track.album?.type || "single",
          });
        } else {
          await db.albums.update(canonicalAlbumId, {
            title: albumTitle || existingAlbum.title,
            artist_name:
              primaryArtist && primaryArtist !== "Unknown Artist"
                ? primaryArtist
                : existingAlbum.artist_name,
            total_tracks: Math.max(
              Number(track.album?.total_tracks) || 0,
              Number(existingAlbum.total_tracks) || 1
            ),
            type: track.album?.type || existingAlbum.type || "single",
            images: albumImages.length > 0 ? albumImages : existingAlbum.images,
          });
        }
      }

      const artistIds: string[] = [];
      const artistNames: string[] = [];
      let firstGenre = "";
      for (const art of track.artists || []) {
        const canonicalArtId = String(art?.spotify_id || art?.id || "").trim();
        if (!canonicalArtId) continue;
        if (!(await db.artists.get(canonicalArtId))) {
          await db.artists.add({
            id: canonicalArtId,
            name: art.name || "Unknown Artist",
            genres: Array.isArray(art.genres) ? art.genres : [],
            images: Array.isArray(art.images) ? art.images : [],
          });
        }
        if (!firstGenre && Array.isArray(art.genres) && art.genres[0]) {
          firstGenre = art.genres[0];
        }
        artistIds.push(canonicalArtId);
        if (art.name) artistNames.push(art.name);
      }

      const existing = await db.songs.get(songId);
      if (existing) {
        await db.songs.update(songId, {
          is_backed_up: true,
          images: albumImages.length > 0 ? albumImages : existing.images,
          album_id: canonicalAlbumId || existing.album_id,
          album: albumTitle || existing.album,
          album_artist: primaryArtist || existing.album_artist,
          artist: artistNames.join(", ") || existing.artist,
          artist_ids: artistIds.length > 0 ? artistIds : existing.artist_ids,
        });
        return "updated";
      }

      const fav = await db.favorites.get(songId);
      await db.songs.add({
        id: songId,
        spotify_id: songId,
        title: track.name || track.title || "Untitled",
        artist: artistNames.join(", ") || "Unknown Artist",
        album_artist: primaryArtist,
        album: albumTitle,
        genre: firstGenre || "Unknown",
        file_path: "",
        raw_path: "",
        duration: Number(track.duration_ms) || 0,
        release_date: track.release_date || track.album?.release_date || "",
        track_number: Number(track.track_number) || 1,
        album_id: canonicalAlbumId,
        artist_ids: artistIds,
        images: albumImages,
        is_spotify: true,
        popularity: Number(track.popularity) || 50,
        is_liked: Boolean(fav),
        is_backed_up: true,
        source_type: "cloud",
        date_added: Date.now(),
      });
      return "added";
    }
  );
}

/**
 * Persists a local song that could not be matched to Spotify under StorageFilter.UNRESOLVED,
 * using its local ID3/Vorbis metadata and cover endpoint so it remains playable and inspectable.
 */
export async function addUnresolvedLocalSong(
  localTrack: any,
  prefs?: {
    artistDelimiters?: string[];
    artistWordDelimiters?: string[];
    extractArtistsFromTitle?: boolean;
    groupByAlbumArtist?: boolean;
  }
): Promise<"added" | "already_indexed"> {
  if (!localTrack?.path) return "already_indexed";

  return await db.transaction("rw", db.artists, db.albums, db.songs, async () => {
    const existingByPath = await db.songs
      .where("file_path")
      .equals(localTrack.path)
      .first();
    if (existingByPath) return "already_indexed";

    const rawPath = localTrack.raw_path || String(localTrack.path).replace(/^\/media/, "");
    const songId = `local:${stableLocalHash(rawPath)}`;
    const tech = buildLocalTechFields(localTrack);

    const parsedArtists = splitArtistsWithRules(
      localTrack.raw_artist || localTrack.artist || "",
      localTrack.raw_title || localTrack.title || localTrack.filename || "",
      prefs
    );
    // Avoid inventing a bogus "Unknown Artist" entry in db.artists for untagged tracks
    const artistNames = parsedArtists;

    const artistIds: string[] = [];
    for (const aName of artistNames) {
      const artId = `local_artist:${stableLocalHash(aName.toLowerCase())}`;
      if (!(await db.artists.get(artId))) {
        await db.artists.add({
          id: artId,
          name: aName,
          genres: tech.genre && tech.genre !== "Unknown" ? [tech.genre] : [],
          images: [],
        });
      }
      artistIds.push(artId);
    }

    const albumTitle = localTrack.album || "Unknown Album";
    const primaryOwner = artistNames[0] || "Unknown Artist";
    const albumOwner =
      prefs?.groupByAlbumArtist && localTrack.album_artist
        ? localTrack.album_artist
        : primaryOwner;
    const albumId = `local_album:${stableLocalHash(`${albumTitle.toLowerCase()}|${albumOwner.toLowerCase()}`)}`;

    if (!(await db.albums.get(albumId))) {
      await db.albums.add({
        id: albumId,
        title: albumTitle,
        artist_name: albumOwner,
        release_date: tech.year ? String(tech.year) : "",
        total_tracks: 1,
        images: [],
        type: "album",
      });
    }

    await db.songs.put({
      id: songId,
      title: localTrack.raw_title || localTrack.title || localTrack.filename || "Untitled",
      artist: artistNames.join(", ") || "Unknown Artist",
      album_artist: localTrack.album_artist || albumOwner,
      album: albumTitle,
      file_path: localTrack.path,
      ...tech,
      duration: Math.round((localTrack.duration ?? 0) * 1000),
      release_date: tech.year ? String(tech.year) : "",
      track_number: Number(localTrack.track_number) || 1,
      album_id: albumId,
      artist_ids: artistIds,
      images: [],
      is_spotify: false,
      popularity: 0,
      is_liked: false,
      is_backed_up: false,
      source_type: "unresolved",
    });

    return "added";
  });
}

/**
 * Transitions a downloaded cloud song in-place into a verified local song without losing Vibes metadata.
 */
export async function promoteCloudSongToLocal(
  songId: string,
  downloadResult: { path: string; raw_path: string; file_size?: number },
  techInfo?: { SampleRate?: number; Bitrate?: number; Format?: string } | null
) {
  await db.songs.update(songId, {
    file_path: downloadResult.path,
    raw_path: downloadResult.raw_path,
    folder_path: downloadResult.raw_path.split(/[\\/]/).slice(0, -1).join("/"),
    file_size: downloadResult.file_size || 0,
    sample_rate: techInfo?.SampleRate || 0,
    bitrate: techInfo?.Bitrate || 0,
    format: techInfo?.Format || "",
    has_cover: true,
    is_backed_up: true,
    source_type: "local",
  });
}

export async function toggleFavoriteSong(songId: string): Promise<boolean> {
  return await db.transaction("rw", db.songs, db.favorites, async () => {
    const song = await db.songs.get(songId);
    const existingFav = await db.favorites.get(songId);
    const nextLiked = song ? !song.is_liked : !existingFav;
    if (song) {
      await db.songs.update(songId, { is_liked: nextLiked });
    }
    if (nextLiked) {
      await db.favorites.put({ song_id: songId, added_at: Date.now() });
    } else {
      await db.favorites.delete(songId);
    }
    return nextLiked;
  });
}

export async function updateSongWithSpotify(filePath: string, spotifyTrack: any) {
  return addMatchedSong({ path: filePath }, spotifyTrack);
}

export async function addFullSong(track: any) {
  return upsertCloudSong(track);
}

/**
 * Idempotent repair helper for songs migrated from earlier DB versions (missing inline artist/album fields).
 */
export async function backfillLegacySongMetadata(): Promise<number> {
  const isUnknownLabel = (val?: string) => {
    const low = String(val || "").trim().toLowerCase();
    return !low || low === "unknown" || low === "unknown artist" || low === "<unknown>";
  };

  const candidates = await db.songs
    .filter((s) => isUnknownLabel(s.artist) || !s.album || isUnknownLabel(s.album_artist))
    .toArray();
  if (candidates.length === 0) return 0;

  const artistsArr = await db.artists.toArray();
  const albumsArr = await db.albums.toArray();
  const artistsMap = new Map(artistsArr.map((a) => [a.id, a]));
  const albumsMap = new Map(albumsArr.map((a) => [a.id, a]));

  let fixed = 0;
  await db.transaction("rw", db.songs, db.albums, async () => {
    for (const song of candidates) {
      const linkedArtists = Array.isArray(song.artist_ids)
        ? song.artist_ids.map((id) => artistsMap.get(id)).filter(Boolean)
        : [];
      const linkedNames = linkedArtists
        .map((a: any) => String(a.name || "").trim())
        .filter((n: string) => !isUnknownLabel(n));
      const alb = song.album_id ? albumsMap.get(song.album_id) : null;

      const patch: Record<string, any> = {};
      if (isUnknownLabel(song.artist) && linkedNames.length > 0) {
        patch.artist = linkedNames.join(", ");
      }
      if ((!song.album || song.album === "Unknown Album") && alb?.title) {
        patch.album = alb.title;
      }
      if (isUnknownLabel(song.album_artist)) {
        const candidate = alb?.artist_name || linkedNames[0] || patch.artist;
        if (candidate && !isUnknownLabel(candidate)) {
          patch.album_artist = candidate;
        }
      }
      if ((!song.genre || song.genre === "Unknown") && linkedArtists.length > 0) {
        const gArt = linkedArtists.find((a: any) => Array.isArray(a.genres) && a.genres.length > 0);
        if (gArt?.genres?.[0]) patch.genre = gArt.genres[0];
      }

      if (Object.keys(patch).length > 0) {
        await db.songs.update(song.id, patch);
        fixed++;
      }

      if (alb && isUnknownLabel(alb.artist_name) && (linkedNames[0] || patch.artist)) {
        await db.albums.update(alb.id, { artist_name: linkedNames[0] || patch.artist });
      }
    }
  });

  return fixed;
}
