import { db, Song, Album, Artist, Image } from "./db";

export async function addLocalSongs(tracks: any[]) {
  if (!tracks || tracks.length === 0) return;

  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    async () => {
      const existingSongs = await db.songs.toArray();
      const existingPaths = new Set(existingSongs.map((s) => s.file_path));

      const existingArtists = await db.artists.toArray();
      const artistsByName = new Map<string, Artist>();
      existingArtists.forEach((a) => artistsByName.set(a.name.toLowerCase().trim(), a));

      const existingAlbums = await db.albums.toArray();
      const albumsByTitle = new Map<string, Album>();
      existingAlbums.forEach((a) => albumsByTitle.set(a.title.toLowerCase().trim(), a));

      const newSongs: Song[] = [];

      for (const track of tracks) {
        if (!track.path) continue;

        const artistName = track.artist?.trim() || "Unknown Artist";
        const albumTitle = track.album?.trim() || "Local Music";
        const songTitle = track.title?.trim() || track.filename?.trim() || "Untitled Track";

        // Stripping /media for the local cover endpoint
        const rawFsPath = track.path.replace(/^\/media/, "");
        const coverUrl = track.has_cover
          ? `http://127.0.0.1:38900/cover?path=${encodeURIComponent(rawFsPath)}`
          : "/assets/icon.png";

        // Provide 3 sizes so components reading images[0], [1], or [2] always succeed
        const images: Image[] = [
          { url: coverUrl, width: 640, height: 640 },
          { url: coverUrl, width: 300, height: 300 },
          { url: coverUrl, width: 64, height: 64 },
        ];

        // If song already exists in Dexie, update its images to ensure all 3 sizes and the local cover server are active
        if (existingPaths.has(track.path)) {
          const existingSong = existingSongs.find((s) => s.file_path === track.path);
          if (existingSong && (!existingSong.images || existingSong.images.length < 3 || existingSong.images[0]?.url?.startsWith("/cover"))) {
            await db.songs.update(existingSong.id, { images });
          }
          continue;
        }

        // Find or create Artist
        const artistKey = artistName.toLowerCase().trim();
        let artist = artistsByName.get(artistKey);
        let artistId: string;
        if (!artist) {
          artistId = "local_art_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
          const newArtist: Artist = {
            id: artistId,
            name: artistName,
            genres: ["Local"],
            images,
          };
          artistsByName.set(artistKey, newArtist);
          await db.artists.add(newArtist);
        } else {
          artistId = artist.id;
          if (!artist.images || artist.images.length < 3 || artist.images[0]?.url?.startsWith("/cover")) {
            await db.artists.update(artistId, { images });
          }
        }

        // Find or create Album
        const albumKey = (albumTitle + " - " + artistName).toLowerCase().trim();
        let album = albumsByTitle.get(albumKey);
        let albumId: string;
        if (!album) {
          albumId = "local_alb_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
          const newAlbum: Album = {
            id: albumId,
            title: albumTitle,
            release_date: new Date().getFullYear().toString(),
            total_tracks: 1,
            images,
            type: "album",
          };
          albumsByTitle.set(albumKey, newAlbum);
          await db.albums.add(newAlbum);
        } else {
          albumId = album.id;
          album.total_tracks = (album.total_tracks || 1) + 1;
          await db.albums.update(albumId, {
            total_tracks: album.total_tracks,
            ...(album.images?.length < 3 || album.images[0]?.url?.startsWith("/cover") ? { images } : {}),
          });
        }

        // Create Song
        const songId = "local_sng_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
        newSongs.push({
          id: songId,
          title: songTitle,
          file_path: track.path,
          duration: track.duration ? Math.round(track.duration * 1000) : 0,
          release_date: new Date().getFullYear().toString(),
          track_number: 1,
          album_id: albumId,
          artist_ids: [artistId],
          images,
          is_spotify: false,
          popularity: 50,
          is_liked: false,
          is_backed_up: false,
        });

        existingPaths.add(track.path);
      }

      if (newSongs.length > 0) {
        await db.songs.bulkAdd(newSongs);
      }
    }
  );
}

export async function updateSongWithSpotify(filePath: string, spotifyTrack: any) {
  return await db.transaction(
    "rw",
    db.artists,
    db.albums,
    db.songs,
    async () => {
      const song = await db.songs.where("file_path").equals(filePath).first();
      if (!song) return;

      // 1. Add/Find Album
      let albumId = spotifyTrack.album?.id;
      if (albumId) {
        const existingAlbum = await db.albums.get(albumId);
        if (!existingAlbum) {
          await db.albums.add({
            id: albumId,
            title: spotifyTrack.album.name,
            release_date: spotifyTrack.album.release_date || "",
            total_tracks: spotifyTrack.album.total_tracks || 1,
            images: spotifyTrack.album.images || [],
            type: spotifyTrack.album.type || "album",
          });
        }
      } else {
        albumId = song.album_id;
      }

      // 2. Add/Find Artists
      const artistIds: string[] = [];
      if (spotifyTrack.artists && Array.isArray(spotifyTrack.artists)) {
        for (const art of spotifyTrack.artists) {
          if (!art.id) continue;
          let a = await db.artists.get(art.id);
          if (!a) {
            await db.artists.add({
              id: art.id,
              name: art.name,
              genres: art.genres || [],
              images: art.images || [],
            });
          }
          artistIds.push(art.id);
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
        images: spotifyTrack.album?.images?.length ? spotifyTrack.album.images : song.images,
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