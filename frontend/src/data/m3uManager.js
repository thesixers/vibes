import { db } from "./db.ts";
import { wailsBridge } from "./wailsBridge.js";

export function generateM3uContent(songs) {
  const lines = ["#EXTM3U"];
  for (const s of songs || []) {
    const secs = Math.round((Number(s.duration) || 0) / 1000);
    lines.push(`#EXTINF:${secs},${s.artist || "Unknown Artist"} - ${s.title || "Untitled"}`);
    lines.push(s.raw_path || s.file_path || `vibes://track/${s.spotify_id || s.id}`);
  }
  return lines.join("\n");
}

export async function exportPlaylistAsM3u(playlist, songs) {
  const safeName = String(playlist?.title || "playlist").replace(/[/\\:*?"<>|]/g, "-");
  const dest = await wailsBridge.saveFile(
    "Export Playlist (.m3u)",
    `${safeName}.m3u`,
    "M3U Playlist (*.m3u;*.m3u8)",
    "*.m3u;*.m3u8"
  );
  if (!dest) return null;
  await wailsBridge.writeTextFile(dest, generateM3uContent(songs));
  return dest;
}

export async function importPlaylistFromM3u() {
  const filePath = await wailsBridge.selectFile(
    "Import Playlist (.m3u / .m3u8)",
    "M3U Playlists (*.m3u;*.m3u8)",
    "*.m3u;*.m3u8"
  );
  if (!filePath) return null;
  const content = await wailsBridge.readTextFile(filePath);
  if (!content) throw new Error("Selected M3U file is empty.");

  const allSongs = await db.songs.toArray();
  const byRawPath = new Map();
  const byFileName = new Map();
  for (const s of allSongs) {
    const rp = s.raw_path || String(s.file_path || "").replace(/^\/media/, "");
    if (rp) {
      byRawPath.set(rp, s.id);
      const base = rp.split(/[\\/]/).pop();
      if (base) byFileName.set(base, s.id);
    }
  }

  const matchedIds = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const direct = byRawPath.get(line);
    if (direct) {
      matchedIds.push(direct);
      continue;
    }
    const base = line.split(/[\\/]/).pop();
    if (base && byFileName.has(base)) {
      matchedIds.push(byFileName.get(base));
    }
  }

  const stem = filePath
    .split(/[\\/]/)
    .pop()
    .replace(/\.(m3u8?)$/i, "");
  const title = stem || "Imported Playlist";

  const id = await db.playlists.add({
    title,
    description: `Imported from ${stem} (${matchedIds.length} matched tracks)`,
    song_ids: [...new Set(matchedIds)],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  return { id, title, matchedCount: matchedIds.length };
}
