import { db, Song, Album, Artist, Image } from "./db";

/**
 * Persist a single track that has been verified against the cloud (Spotify).
 * Merges the Spotify metadata (album, artists, artwork) with the local file path.
 * Skips silently if the file_path is already in the DB.
 */
export async function addMatchedSong(localTrack: any, spotifyTrack: any) {
  if (!localTrack?.path || !spotifyTrack) return;

  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    async () => {
      // Skip if already stored
      const existing = await db.songs
        .where("file_path")
        .equals(localTrack.path)
        .first();
      if (existing) return;

      // ─────────────────────────────────────────────────────────────────────────
      // The server returns:
      //
      //  Live Spotify fetch (fetchSongMetadata):
      //  {
      //   id, name, duration_ms, popularity, track_number, release_date,
      //   artists: [{id, name, images, genres}],
      //   album: { id, name, total_tracks, release_date, type, images, artists: [{ name: a.name, id: a.id }] }
      // }

      // Song name — always from server
      const {
        id: songId,
        name: songName,
        duration_ms,
        explicit,
        popularity,
        track_number,
        disc_number,
        release_date,
        artists,
        album,
      } = spotifyTrack;

      // Images — server album images or track images
      const albumImages: Image[] =
        Array.isArray(album?.images) && album.images.length > 0
          ? album.images
          : [];

      // ── Album ────────────────────────────────────────────────────────────────
      const existingAlbum = await db.albums.get(album.id);

      if (!existingAlbum) {
        await db.albums.add({
          id: album?.id,
          title: album?.name,
          release_date: album?.release_date,
          total_tracks: album?.total_tracks || 1,
          images: albumImages,
          type: album?.type,
        });
      }

      // ── Artists ──────────────────────────────────────────────────────────────
      // Combine track artists and album artists from server response
      const allArtists = [
        ...(Array.isArray(artists) ? artists : []),
        ...(Array.isArray(album?.artists) ? album.artists : []),
      ];

      const artistIds: string[] = [];
      const seenArtistIds = new Set<string>();

      for (const art of allArtists) {
        const artId = String(art.id) ?? "";

        if (!artId) continue;

        if (seenArtistIds.has(artId)) continue;

        seenArtistIds.add(artId);

        let existingArtist = await db.artists.get(artId);

        if (!existingArtist) {
          await db.artists.add({
            id: artId,
            name: art.name,
            genres: Array.isArray(art.genres) ? art.genres : [],
            images:
              Array.isArray(art.images) && art.images.length > 0
                ? art.images
                : [],
          });
        }

        // Only track artists belong to song.artist_ids
        if (
          Array.isArray(spotifyTrack.artists) &&
          spotifyTrack.artists.some((a: any) => String(a.id) === artId)
        ) {
          artistIds.push(artId);
        }
      }

      // ── Song ─────────────────────────────────────────────────────────────────
      const song: Song = {
        id: songId,
        title: songName,
        file_path: localTrack.path,
        duration: duration_ms ?? Math.round((localTrack.duration ?? 0) * 1000),
        release_date: release_date ?? album.release_date,
        track_number: track_number ?? 1,
        album_id: album.id,
        artist_ids: artistIds, // ← server artist IDs
        images: albumImages,
        is_spotify: true,
        popularity: popularity ?? 50,
        is_liked: false,
        is_backed_up: false,
      };

      await db.songs.add(song);
    }
  );
}

export async function updateSongWithSpotify(
  filePath: string,
  spotifyTrack: any
) {
  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    async () => {
      const song = await db.songs.where("file_path").equals(filePath).first();
      if (!song) return;

      // 1. Add/Find Album
      let albumId = spotifyTrack.album?.id || song?.album_id;

      const albumTitle = spotifyTrack.album?.name || "";

      if (albumId && albumTitle) {
        const existingAlbum = await db.albums.get(albumId);

        if (!existingAlbum) {
          await db.albums.add({
            id: albumId,
            title: albumTitle,
            release_date:
              spotifyTrack.album?.release_date ||
              spotifyTrack.release_date ||
              "",
            total_tracks: Number(spotifyTrack.album?.total_tracks) || 1,
            images: spotifyTrack.album?.images || spotifyTrack.images || [],
            type: spotifyTrack.album?.type || "album",
          });
        }
      }

      // 2. Add/Find Artists
      const artistIds: string[] = [];

      if (spotifyTrack.artists && Array.isArray(spotifyTrack.artists)) {
        for (const art of spotifyTrack.artists) {
          const artId = art.id ?? "";

          if (!artId) continue;

          let artistExists = await db.artists.get(artId);

          if (!artistExists) {
            await db.artists.add({
              id: artId,
              name: art.name,
              genres: art.genres || [],
              images: art.images || [],
            });
          }

          artistIds.push(artId);
        }
      }

      // 3. Update Song
      await db.songs.update(song.id, {
        title: spotifyTrack.name || song.title,
        duration: spotifyTrack.duration_ms || song.duration,
        release_date: spotifyTrack.album?.release_date || song.release_date,
        track_number: spotifyTrack.track_number || song.track_number,
        album_id: albumId,
        artist_ids: artistIds.length > 0 ? artistIds : song.artist_ids,
        images: spotifyTrack.album?.images?.length
          ? spotifyTrack.album.images
          : song.images,
        is_spotify: true,
        popularity: spotifyTrack.popularity ?? song.popularity,
      });
    }
  );
}

export async function addFullSong(track: any) {
  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    async () => {
      // 1. Add/Find the Album first
      let albumId = await db.albums
        .where("id")
        .equals(track.album.id)
        .first()
        .then((a) => a?.id);

      if (!albumId) {
        albumId = await db.albums.add({
          id: track.album.id,
          title: track.album.name,
          release_date: track.album.release_date,
          total_tracks: track.album.total_tracks,
          images: track.album.images,
          type: track.album.type,
        });
      }

      // 2. Add/Find all Artists and collect IDs
      const artistIds: string[] = [];
      for (const art of track.artists) {
        let aId = await db.artists
          .where("id")
          .equals(art.id)
          .first()
          .then((a) => a?.id);

        if (!aId) {
          aId = await db.artists.add({
            id: art.id,
            name: art.name,
            genres: art.genres,
            images: art.images,
          });
        }
        artistIds.push(aId);
      }

      // 3. Finally, Add the Song linking them
      await db.songs.add({
        id: track.id,
        title: track.name,
        file_path: track.file_path,
        duration: track.duration_ms,
        release_date: track.release_date,
        track_number: track.track_number,
        album_id: albumId,
        artist_ids: artistIds,
        images: track.album.images,
        is_spotify: track.is_spotify,
        popularity: track.popularity,
        is_liked: false,
        is_backed_up: false,
      });
    }
  );
}
