import { db } from "./db.ts";
import { BACKUP_SECTIONS } from "./preferencesSchema.js";
import { wailsBridge } from "./wailsBridge.js";
import {
  decodePreferenceBackupEntry,
  encodePreferenceBackupEntry,
  EQUALIZER_KEYS,
  MOBILE_KEY_TO_DESKTOP,
  QUICK_FILL_KEYS,
} from "./backupCodec.js";

export {
  decodePreferenceBackupEntry,
  encodePreferenceBackupEntry,
  MOBILE_KEY_TO_DESKTOP,
};

export async function buildBackupModules(selectedKeys, prefs) {
  const modules = {};
  const set = new Set(selectedKeys);

  if (set.has("playlists")) {
    const pls = await db.playlists.toArray();
    const allSongs = await db.songs.toArray();
    const songMap = new Map(allSongs.map((s) => [s.id, s]));
    const songMetadata = {};
    for (const pl of pls) {
      for (const sid of pl.song_ids || []) {
        const s = songMap.get(sid);
        if (s) {
          songMetadata[sid] = {
            id: s.id,
            spotify_id: s.spotify_id || "",
            title: s.title,
            artist: s.artist || "",
            album: s.album || "",
            duration: s.duration || 0,
            file_path: s.file_path || "",
          };
        }
      }
    }
    modules.playlists = JSON.stringify({ playlists: pls, songMetadata });
  }

  if (set.has("global_settings")) {
    const entries = Object.entries(prefs)
      .filter(([k]) => !EQUALIZER_KEYS.has(k) && !QUICK_FILL_KEYS.has(k))
      .map(([k, v]) => encodePreferenceBackupEntry(k, v));
    modules.global_settings = JSON.stringify(entries);
  }

  if (set.has("favorites")) {
    const favs = await db.favorites.toArray();
    const likedSongs = await db.songs.filter((s) => Boolean(s.is_liked)).toArray();
    const merged = new Map(favs.map((f) => [f.song_id, f]));
    likedSongs.forEach((s) => {
      if (!merged.has(s.id)) merged.set(s.id, { song_id: s.id, added_at: Date.now() });
    });
    modules.favorites = JSON.stringify(
      Array.from(merged.values()).map((f) => ({ songId: f.song_id, isFavorite: true, timestamp: f.added_at }))
    );
  }

  if (set.has("lyrics")) {
    const rows = await db.lyrics.toArray();
    modules.lyrics = JSON.stringify(rows);
  }

  if (set.has("search_history")) {
    const rows = await db.search_history.toArray();
    modules.search_history = JSON.stringify(rows);
  }

  if (set.has("transitions")) {
    const rows = await db.transition_rules.toArray();
    modules.transitions = JSON.stringify(rows);
  }

  if (set.has("engagement_stats")) {
    const rows = await db.engagement_stats.toArray();
    modules.engagement_stats = JSON.stringify(rows);
  }

  if (set.has("playback_history")) {
    const rows = await db.playback_history.toArray();
    modules.playback_history = JSON.stringify(rows);
  }

  if (set.has("quick_fill")) {
    const entries = Object.entries(prefs)
      .filter(([k]) => QUICK_FILL_KEYS.has(k))
      .map(([k, v]) => encodePreferenceBackupEntry(k, v));
    modules.quick_fill = JSON.stringify(entries);
  }

  if (set.has("artist_images")) {
    const artists = await db.artists.toArray();
    const cached = artists
      .filter((a) => Array.isArray(a.images) && a.images.length > 0)
      .map((a) => ({ id: a.id, name: a.name, imageUrl: a.images[0].url }));
    modules.artist_images = JSON.stringify(cached);
  }

  if (set.has("equalizer")) {
    const entries = Object.entries(prefs)
      .filter(([k]) => EQUALIZER_KEYS.has(k))
      .map(([k, v]) => encodePreferenceBackupEntry(k, v));
    modules.equalizer = JSON.stringify(entries);
  }

  if (set.has("ai_usage_logs")) {
    const rows = await db.ai_usage.toArray();
    modules.ai_usage_logs = JSON.stringify(rows);
  }

  return modules;
}

export async function exportPxplBackup({ selectedKeys, prefs }) {
  const stamp = new Date().toISOString().slice(0, 10);
  const destPath = await wailsBridge.saveFile(
    "Export Vibes Player Backup",
    `vibes_backup_${stamp}.pxpl`,
    "PixelPlayer / Vibes Backup (*.pxpl)",
    "*.pxpl"
  );
  if (!destPath) return null;

  const keysToExport = selectedKeys?.length
    ? selectedKeys
    : BACKUP_SECTIONS.map((s) => s.key);
  const modules = await buildBackupModules(keysToExport, prefs);
  const manifest = {
    schemaVersion: 4,
    appVersion: "2.1.2",
    appVersionCode: 212,
    createdAt: Date.now(),
    deviceInfo: {
      manufacturer: "Desktop",
      model: typeof navigator !== "undefined" ? navigator.platform || "Desktop" : "Desktop",
      androidVersion: 0,
    },
    modules: {},
  };

  await wailsBridge.writePxplBackup(destPath, manifest, modules);
  return { destPath, moduleCount: Object.keys(modules).length };
}

export async function pickAndInspectPxplBackup() {
  const srcPath = await wailsBridge.selectFile(
    "Select Backup File (.pxpl)",
    "PixelPlayer / Vibes Backup (*.pxpl;*.json;*.gz)",
    "*.pxpl;*.json;*.gz"
  );
  if (!srcPath) return null;
  const parsed = await wailsBridge.readPxplBackup(srcPath);
  if (!parsed) throw new Error("Unable to read backup file");
  return { srcPath, ...parsed };
}

export async function applyBackupRestore({ modules, selectedKeys, updatePrefs }) {
  const keys = selectedKeys?.length ? selectedKeys : Object.keys(modules || {});
  const prefUpdates = {};

  for (const key of keys) {
    const raw = modules?.[key];
    if (!raw) continue;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }

    switch (key) {
      case "global_settings":
      case "equalizer":
      case "quick_fill": {
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            const decoded = decodePreferenceBackupEntry(entry);
            if (decoded) prefUpdates[decoded.key] = decoded.value;
          }
        }
        break;
      }
      case "playlists": {
        const list = Array.isArray(parsed) ? parsed : parsed?.playlists || [];
        if (Array.isArray(list)) {
          await db.playlists.clear();
          for (const pl of list) {
            const { id: _ignore, ...rest } = pl;
            await db.playlists.add({
              title: rest.title || rest.name || "Restored Playlist",
              description: rest.description || "",
              cover_image: rest.cover_image || null,
              song_ids: Array.isArray(rest.song_ids) ? rest.song_ids : rest.songs || [],
              created_at: rest.created_at || new Date().toISOString(),
              updated_at: new Date().toISOString(),
              is_smart: Boolean(rest.is_smart),
              smart_rule: rest.smart_rule || null,
              is_ai_generated: Boolean(rest.is_ai_generated),
              sort_option: rest.sort_option || null,
              icon_name: rest.icon_name || null,
              icon_color: rest.icon_color || null,
              cover_shape: rest.cover_shape || null,
              cover_shape_detail: rest.cover_shape_detail || null,
            });
          }
        }
        break;
      }
      case "favorites": {
        if (Array.isArray(parsed)) {
          await db.favorites.clear();
          const favIds = new Set();
          for (const item of parsed) {
            const sid = String(item?.songId ?? item?.song_id ?? "");
            if (!sid || item?.isFavorite === false) continue;
            favIds.add(sid);
            await db.favorites.put({
              song_id: sid,
              added_at: Number(item?.timestamp || item?.added_at || Date.now()),
            });
          }
          await db.songs.toCollection().modify((s) => {
            s.is_liked = favIds.has(s.id);
          });
        }
        break;
      }
      case "lyrics": {
        if (Array.isArray(parsed)) {
          await db.lyrics.clear();
          for (const row of parsed) {
            const songId = String(row?.song_id ?? row?.songId ?? "");
            if (!songId) continue;
            await db.lyrics.put({
              song_id: songId,
              plain: row.plain || undefined,
              synced: row.synced || undefined,
              are_from_remote: Boolean(row.are_from_remote ?? row.areFromRemote),
              source: row.source || "backup",
              updated_at: Date.now(),
            });
          }
        }
        break;
      }
      case "search_history": {
        if (Array.isArray(parsed)) {
          await db.search_history.clear();
          for (const item of parsed) {
            if (item?.query) {
              await db.search_history.add({
                query: String(item.query),
                timestamp: Number(item.timestamp || Date.now()),
              });
            }
          }
        }
        break;
      }
      case "transitions": {
        if (Array.isArray(parsed)) {
          await db.transition_rules.clear();
          for (const tr of parsed) {
            await db.transition_rules.add({
              playlist_id: String(tr.playlist_id ?? tr.playlistId ?? "global"),
              from_track_id: tr.from_track_id ?? tr.fromTrackId ?? null,
              to_track_id: tr.to_track_id ?? tr.toTrackId ?? null,
              mode: tr.mode || tr.settings?.mode || "OVERLAP",
              duration_ms: Number(tr.duration_ms ?? tr.settings?.durationMs ?? 2000),
              curve_in: tr.curve_in ?? tr.settings?.curveIn ?? "S_CURVE",
              curve_out: tr.curve_out ?? tr.settings?.curveOut ?? "S_CURVE",
            });
          }
        }
        break;
      }
      case "engagement_stats": {
        if (Array.isArray(parsed)) {
          await db.engagement_stats.clear();
          for (const st of parsed) {
            const sid = String(st?.song_id ?? st?.songId ?? "");
            if (!sid) continue;
            await db.engagement_stats.put({
              song_id: sid,
              play_count: Number(st.play_count ?? st.playCount ?? 0),
              total_duration_ms: Number(st.total_duration_ms ?? st.totalPlayDurationMs ?? 0),
              last_played_at: Number(st.last_played_at ?? st.lastPlayedTimestamp ?? 0),
            });
          }
        }
        break;
      }
      case "playback_history": {
        if (Array.isArray(parsed)) {
          await db.playback_history.clear();
          for (const ph of parsed) {
            const sid = String(ph?.song_id ?? ph?.songId ?? "");
            if (!sid) continue;
            await db.playback_history.add({
              song_id: sid,
              timestamp: Number(ph.timestamp ?? Date.now()),
              duration_ms: Number(ph.duration_ms ?? ph.durationMs ?? 0),
              start_timestamp: Number(ph.start_timestamp ?? ph.startTimestamp ?? ph.timestamp ?? Date.now()),
              end_timestamp: Number(ph.end_timestamp ?? ph.endTimestamp ?? Date.now()),
            });
          }
        }
        break;
      }
      case "artist_images": {
        if (Array.isArray(parsed)) {
          for (const art of parsed) {
            if (!art?.id || !art?.imageUrl) continue;
            await db.artists.update(String(art.id), {
              images: [{ url: art.imageUrl, width: 500, height: 500 }],
              updated_at: Date.now(),
            });
          }
        }
        break;
      }
      case "ai_usage_logs": {
        if (Array.isArray(parsed)) {
          await db.ai_usage.clear();
          for (const log of parsed) {
            await db.ai_usage.add({
              provider: String(log.provider || "GEMINI"),
              model: String(log.model || ""),
              feature: String(log.feature || "playlist"),
              prompt_tokens: Number(log.prompt_tokens ?? log.promptTokens ?? 0),
              output_tokens: Number(log.output_tokens ?? log.outputTokens ?? 0),
              thought_tokens: Number(log.thought_tokens ?? log.thoughtTokens ?? 0),
              total_tokens: Number(log.total_tokens ?? log.totalTokens ?? 0),
              timestamp: Number(log.timestamp ?? Date.now()),
            });
          }
        }
        break;
      }
      default:
        break;
    }
  }

  if (Object.keys(prefUpdates).length > 0 && updatePrefs) {
    await updatePrefs(prefUpdates);
  }
  return keys.length;
}
