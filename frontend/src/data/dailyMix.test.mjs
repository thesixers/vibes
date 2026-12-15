import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDailyMixIds,
  evaluateSmartPlaylistSongs,
  filterSongsForArtistDetail,
  sortSongsList,
} from "./dailyMix.js";

test("computeDailyMixIds prioritizes affinity and caps repeated single artist", () => {
  const songs = [
    { id: "1", title: "A1", artist: "Artist X", is_liked: true },
    { id: "2", title: "A2", artist: "Artist X", is_liked: true },
    { id: "3", title: "A3", artist: "Artist X", is_liked: true },
    { id: "4", title: "B1", artist: "Artist Y", is_liked: false },
  ];
  const eng = [
    { song_id: "1", play_count: 10, total_duration_ms: 600000, last_played_at: Date.now() },
    { song_id: "2", play_count: 9, total_duration_ms: 500000, last_played_at: Date.now() },
    { song_id: "3", play_count: 8, total_duration_ms: 400000, last_played_at: Date.now() },
    { song_id: "4", play_count: 2, total_duration_ms: 100000, last_played_at: Date.now() },
  ];

  const mix = computeDailyMixIds(songs, eng, 3);
  assert.deepEqual(mix, ["1", "2", "4"]);
});

test("evaluateSmartPlaylistSongs and sortSongsList behave accurately", () => {
  const songs = [
    { id: "s1", title: "Beta", is_liked: true, date_added: 100 },
    { id: "s2", title: "Alpha", is_liked: false, date_added: Date.now() },
  ];
  const eng = [{ song_id: "s1", play_count: 15, last_played_at: 1000 }];

  const top = evaluateSmartPlaylistSongs("top_played", songs, eng);
  assert.equal(top.length, 1);
  assert.equal(top[0].id, "s1");

  const sorted = sortSongsList(songs, "song_title_az", eng);
  assert.equal(sorted[0].id, "s2");
});

test("filterSongsForArtistDetail keeps multi-track albums only under main artist while allowing featured singles", () => {
  const albums = [
    { id: "alb-27", title: "27", artist_name: "Falz", type: "album", total_tracks: 17 },
    { id: "alb-good", title: "A Good Time", artist_name: "Davido", type: "album", total_tracks: 17 },
    { id: "sgl-collab", title: "Single Collab", artist_name: "Falz", type: "single", total_tracks: 1 },
  ];
  const songs = [
    {
      id: "bbb",
      title: "Bahd Baddo Baddest",
      artist: "Falz, Olamide, Davido",
      album_artist: "Falz",
      album: "27",
      album_id: "alb-27",
      artist_ids: ["art-falz", "art-olamide", "art-davido"],
    },
    {
      id: "risky",
      title: "Risky",
      artist: "Davido, Popcaan",
      album_artist: "Davido",
      album: "A Good Time",
      album_id: "alb-good",
      artist_ids: ["art-davido", "art-popcaan"],
    },
    {
      id: "single1",
      title: "Single Collab (feat. Davido)",
      artist: "Falz, Davido",
      album_artist: "Falz",
      album: "Single Collab",
      album_id: "sgl-collab",
      artist_ids: ["art-falz", "art-davido"],
    },
  ];

  // Davido sees his own album "A Good Time" and the collaboration single, NOT Falz's "27" album!
  const davidoSongs = filterSongsForArtistDetail({
    songs,
    albums,
    artistName: "Davido",
    artistId: "art-davido",
  });
  assert.deepEqual(
    davidoSongs.map((s) => s.id),
    ["risky", "single1"]
  );

  // Falz sees BOTH "27" (his album) and "Single Collab"
  const falzSongs = filterSongsForArtistDetail({
    songs,
    albums,
    artistName: "Falz",
    artistId: "art-falz",
  });
  assert.deepEqual(
    falzSongs.map((s) => s.id),
    ["bbb", "single1"]
  );
});
