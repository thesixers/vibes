import Dexie, { Table } from "dexie";

export interface Image {
  url: string;
  height: number;
  width: number;
}

export type SongSourceType = "local" | "cloud" | "unresolved";

export interface Song {
  id: string;
  spotify_id?: string;
  title: string;
  artist_ids: string[];
  artist?: string;
  album_artist?: string;
  album?: string;
  composer?: string;
  genre?: string;
  year?: number;
  file_path: string;
  raw_path?: string;
  folder_path?: string;
  duration: number;
  release_date: string;
  track_number: number;
  disc_number?: number;
  album_id: string;
  images: Image[];
  is_spotify: boolean;
  popularity: number;
  is_liked: boolean;
  is_backed_up: boolean;
  source_type?: SongSourceType;
  has_cover?: boolean;
  date_added?: number;
  bitrate?: number;
  sample_rate?: number;
  format?: string;
  file_size?: number;
  embedded_lyrics?: string;
  replay_gain_track?: number | null;
  replay_gain_album?: number | null;
}

export interface Playlist {
  id?: number;
  sync_id?: string;
  title: string;
  description: string;
  cover_image?: Image | string | null;
  song_ids: string[];
  created_at: string;
  updated_at: string;
  is_smart?: boolean;
  smart_rule?: string | null;
  is_ai_generated?: boolean;
  sort_option?: string | null;
  icon_name?: string | null;
  icon_color?: string | null;
  cover_shape?: string | null;
  cover_shape_detail?: Record<string, number> | null;
}

export interface Artist {
  id: string;
  name: string;
  genres: string[];
  images: Image[];
  updated_at?: number;
}

export interface Album {
  id: string;
  title: string;
  artist_name?: string;
  total_tracks: number;
  release_date: string;
  images: Image[];
  type: string;
}

export interface VibesLocalSyncCacheEntry {
  file_path: string;
  status: "matched" | "unresolved";
  spotify_id?: string;
  track_json?: string;
  updated_at: number;
}

export interface LyricsRecord {
  song_id: string;
  plain?: string[];
  synced?: Array<{
    time: number;
    line: string;
    words?: Array<{ time: number; word: string; startsNewWord: boolean }>;
    translation?: string;
    romanization?: string;
  }>;
  are_from_remote: boolean;
  source?: string;
  updated_at: number;
}

export interface AlbumArtThemeRecord {
  art_key: string;
  palette_style: string;
  accuracy: number;
  seed_color: string;
  lava_colors: string[];
  light_scheme: Record<string, string>;
  dark_scheme: Record<string, string>;
  updated_at: number;
}

export interface SearchHistoryEntry {
  id?: number;
  query: string;
  timestamp: number;
}

export interface TransitionRuleRecord {
  id?: number;
  playlist_id: string;
  from_track_id?: string | null;
  to_track_id?: string | null;
  mode: string;
  duration_ms: number;
  curve_in: string;
  curve_out: string;
}

export interface SongEngagementRecord {
  song_id: string;
  play_count: number;
  total_duration_ms: number;
  last_played_at: number;
}

export interface PlaybackHistoryEntry {
  id?: number;
  song_id: string;
  timestamp: number;
  duration_ms: number;
  start_timestamp: number;
  end_timestamp: number;
}

export interface AiUsageLogRecord {
  id?: number;
  provider: string;
  model: string;
  feature: string;
  prompt_tokens: number;
  output_tokens: number;
  thought_tokens: number;
  total_tokens: number;
  timestamp: number;
}

export interface PreferenceRecord {
  key: string;
  value: unknown;
}

class VibeDB extends Dexie {
  artists!: Table<Artist, string>;
  albums!: Table<Album, string>;
  songs!: Table<Song, string>;
  playlists!: Table<Playlist, number>;
  sync_history!: Table<{ file_path: string; synced_at: number }, string>;
  vibes_local_sync_cache!: Table<VibesLocalSyncCacheEntry, string>;
  favorites!: Table<{ song_id: string; added_at: number }, string>;
  lyrics!: Table<LyricsRecord, string>;
  album_art_themes!: Table<AlbumArtThemeRecord, string>;
  search_history!: Table<SearchHistoryEntry, number>;
  transition_rules!: Table<TransitionRuleRecord, number>;
  engagement_stats!: Table<SongEngagementRecord, string>;
  playback_history!: Table<PlaybackHistoryEntry, number>;
  quick_fill_genres!: Table<{ name: string; icon: string }, string>;
  ai_cache!: Table<{ key: string; value: string; updated_at: number }, string>;
  ai_usage!: Table<AiUsageLogRecord, number>;
  preferences!: Table<PreferenceRecord, string>;

  constructor() {
    super("vibesDB");

    const SCHEMA_V3 = {
      artists: "id, name, *genres",
      albums: "id, title, total_tracks, release_date, type",
      songs:
        "id, spotify_id, title, file_path, raw_path, folder_path, duration, release_date, track_number, disc_number, *artist_ids, artist, album_artist, album, genre, year, is_spotify, popularity, album_id, is_liked, is_backed_up, source_type, date_added",
      playlists:
        "++id, sync_id, title, *song_ids, created_at, updated_at, is_smart",
      sync_history: "file_path",
      vibes_local_sync_cache: "file_path, status, spotify_id, updated_at",
      favorites: "song_id, added_at",
      lyrics: "song_id, source, updated_at",
      album_art_themes: "art_key, palette_style, updated_at",
      search_history: "++id, query, timestamp",
      transition_rules: "++id, playlist_id, from_track_id, to_track_id",
      engagement_stats: "song_id, play_count, total_duration_ms, last_played_at",
      playback_history: "++id, song_id, timestamp, start_timestamp",
      quick_fill_genres: "name",
      ai_cache: "key, updated_at",
      ai_usage: "++id, provider, model, feature, timestamp",
      preferences: "key",
    };

    this.version(1).stores({
      artists: "id, name, genres",
      albums: "id, title, total_tracks, release_date, type",
      songs:
        "id, title, file_path, duration, release_date, track_number, *artist_ids, is_spotify, popularity, album_id, is_liked, is_backed_up",
      playlists:
        "++id, title, description, cover_image, *songs, created_at, updated_at",
    });

    this.version(2).stores({
      sync_history: "file_path",
    });

    this.version(3)
      .stores(SCHEMA_V3)
      .upgrade(async (tx) => {
        // Safely migrate existing v2 songs and liked state into v3
        await tx
          .table("songs")
          .toCollection()
          .modify((song: any) => {
            if (!song.source_type) {
              song.source_type = song.file_path ? "local" : "cloud";
            }
            if (!song.spotify_id && song.is_spotify && song.id) {
              song.spotify_id = song.id;
            }
            if (!song.raw_path && song.file_path) {
              song.raw_path = String(song.file_path)
                .replace(/^file:\/\//, "")
                .replace(/^\/media/, "");
            }
            if (!song.date_added) {
              song.date_added = Date.now();
            }
          });
        await tx
          .table("playlists")
          .toCollection()
          .modify((pl: any) => {
            if (!Array.isArray(pl.song_ids)) {
              pl.song_ids = Array.isArray(pl.songs) ? pl.songs : [];
            }
          });
      });

    this.version(4)
      .stores(SCHEMA_V3)
      .upgrade(async (tx) => {
        // Backfill artist, album, album_artist, genre, and album.artist_name for rows migrated from v1/v2
        const artistsArr = await tx.table("artists").toArray();
        const albumsArr = await tx.table("albums").toArray();
        const artistsMap = new Map<string, any>(artistsArr.map((a: any) => [a.id, a]));
        const albumsMap = new Map<string, any>(albumsArr.map((a: any) => [a.id, a]));
        const albumArtistById = new Map<string, string>();
        const isUnknownLabel = (val?: string) => {
          const low = String(val || "").trim().toLowerCase();
          return !low || low === "unknown" || low === "unknown artist" || low === "<unknown>";
        };

        await tx
          .table("songs")
          .toCollection()
          .modify((song: any) => {
            if (!song.source_type) {
              song.source_type = song.file_path ? "local" : "cloud";
            }
            if (!song.spotify_id && song.is_spotify && song.id) {
              song.spotify_id = song.id;
            }
            if (!song.raw_path && song.file_path) {
              song.raw_path = String(song.file_path)
                .replace(/^file:\/\//, "")
                .replace(/^\/media/, "");
            }

            const linkedArtists = Array.isArray(song.artist_ids)
              ? song.artist_ids
                  .map((id: string) => artistsMap.get(id))
                  .filter(Boolean)
              : [];
            const linkedNames = linkedArtists
              .map((a: any) => String(a.name || "").trim())
              .filter((n: string) => !isUnknownLabel(n));

            if (isUnknownLabel(song.artist) && linkedNames.length > 0) {
              song.artist = linkedNames.join(", ");
            }

            const alb = song.album_id ? albumsMap.get(song.album_id) : null;
            if ((!song.album || song.album === "Unknown Album") && alb?.title) {
              song.album = alb.title;
            }
            if (isUnknownLabel(song.album_artist)) {
              const candidate =
                alb?.artist_name || linkedNames[0] || (!isUnknownLabel(song.artist) ? song.artist : "");
              if (candidate) song.album_artist = candidate;
            }
            if (!song.genre || song.genre === "Unknown") {
              const artWithGenre = linkedArtists.find(
                (a: any) => Array.isArray(a.genres) && a.genres.length > 0
              );
              if (artWithGenre) song.genre = artWithGenre.genres[0];
            }
            if ((!Array.isArray(song.images) || song.images.length === 0) && Array.isArray(alb?.images) && alb.images.length > 0) {
              song.images = alb.images;
            }
            if (song.album_id && !isUnknownLabel(linkedNames[0] || song.artist)) {
              if (!albumArtistById.has(song.album_id)) {
                albumArtistById.set(song.album_id, linkedNames[0] || song.artist);
              }
            }
          });

        await tx
          .table("albums")
          .toCollection()
          .modify((alb: any) => {
            if (isUnknownLabel(alb.artist_name) && albumArtistById.has(alb.id)) {
              alb.artist_name = albumArtistById.get(alb.id);
            }
          });
      });
  }
}

export const db = new VibeDB();
