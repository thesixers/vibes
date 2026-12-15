export const DEFAULT_VIBES_API_URL = "https://vibesapi.hkai.site";
export const MEDIA_SERVER_BASE = "http://127.0.0.1:38900";

// Mutable fallback used when called outside React hooks; stays synced with PreferencesContext
let activeRemoteUrl = DEFAULT_VIBES_API_URL;
export const remoteUrl = DEFAULT_VIBES_API_URL;

export function getRemoteUrl() {
  return activeRemoteUrl;
}

export function setActiveRemoteUrl(nextUrl) {
  activeRemoteUrl = normalizeServerUrl(nextUrl);
}

export function normalizeServerUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return DEFAULT_VIBES_API_URL;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  return candidate.replace(/\/+$/, "");
}

export function formatDuration(ms) {
  if (!ms || ms < 0 || !Number.isFinite(ms)) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatListeningDurationCompact(ms) {
  if (!ms || ms <= 0) return "0m";
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatListeningDurationLong(ms) {
  if (!ms || ms <= 0) return "0 minutes";
  const totalMins = Math.round(ms / 60000);
  if (totalMins < 1) return `${Math.round(ms / 1000)} seconds`;
  if (totalMins < 60) return `${totalMins} min${totalMins === 1 ? "" : "s"}`;
  const hrs = Math.floor(totalMins / 60);
  const rem = totalMins % 60;
  return `${hrs} hr${hrs === 1 ? "" : "s"}${rem > 0 ? ` ${rem} min` : ""}`;
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val >= 100 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function formatAudioMetaLabel(track) {
  if (!track) return null;
  if (track.source_type === "cloud" && !track.file_path && !track.raw_path) {
    return "Vibes Cloud • Stream";
  }
  const parts = [];
  if (track.sample_rate > 0) {
    parts.push(`${(track.sample_rate / 1000).toFixed(1)} kHz`);
  }
  const fmt = track.format ? String(track.format).toUpperCase() : "";
  if (track.bitrate > 0) {
    const kbps = `${Math.round(track.bitrate / 1000)} kbps`;
    parts.push(fmt ? `${kbps} • ${fmt}` : kbps);
  } else if (fmt) {
    parts.push(fmt);
  }
  return parts.length > 0 ? parts.join(" • ") : null;
}

export function extractLocalRawPath(trackOrPath) {
  const raw =
    typeof trackOrPath === "string"
      ? trackOrPath
      : trackOrPath?.raw_path || trackOrPath?.file_path || trackOrPath?.path || "";
  if (!raw) return "";
  return String(raw).replace(/^file:\/\//, "").replace(/^\/media/, "");
}

export function getLocalAudioUrl(trackOrPath, transcode = "") {
  const rawPath = extractLocalRawPath(trackOrPath);
  if (!rawPath) return "";
  const suffix = transcode ? `&transcode=${encodeURIComponent(transcode)}` : "";
  return `${MEDIA_SERVER_BASE}/media?path=${encodeURIComponent(rawPath)}${suffix}`;
}

export function getLocalCoverUrl(trackOrPath) {
  const rawPath = extractLocalRawPath(trackOrPath);
  if (!rawPath) return "";
  return `${MEDIA_SERVER_BASE}/cover?path=${encodeURIComponent(rawPath)}`;
}

export function getCloudStreamUrl(spotifyId, serverUrl = activeRemoteUrl) {
  const id = String(spotifyId || "").trim();
  if (!id) return "";
  const base = normalizeServerUrl(serverUrl);
  const upstream = `${base}/api/tracks/stream/${encodeURIComponent(id)}`;
  return `${MEDIA_SERVER_BASE}/stream?id=${encodeURIComponent(id)}&url=${encodeURIComponent(upstream)}`;
}

export function getCloudDownloadUrl(spotifyId, serverUrl = activeRemoteUrl) {
  const id = String(spotifyId || "").trim();
  if (!id) return "";
  const base = normalizeServerUrl(serverUrl);
  return `${base}/api/tracks/download/${encodeURIComponent(id)}`;
}

export function resolveTrackArtworkUrl(song, album = null) {
  if (!song && !album) return "";
  const remoteImg =
    song?.images?.[0]?.url ||
    song?.album?.images?.[0]?.url ||
    album?.images?.[0]?.url ||
    "";
  if (remoteImg) return remoteImg;
  const rawPath = extractLocalRawPath(song);
  if (rawPath && song?.has_cover !== false) {
    return getLocalCoverUrl(rawPath);
  }
  return "";
}

export function getCorsSafeArtworkUrl(url) {
  if (!url) return "";
  if (url.startsWith(`${MEDIA_SERVER_BASE}/`) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  if (/^https?:\/\//i.test(url)) {
    return `${MEDIA_SERVER_BASE}/proxy-image?url=${encodeURIComponent(url)}`;
  }
  return url;
}

export function isLocalTrackPlayable(song) {
  return Boolean(song?.raw_path || song?.file_path);
}

export function hasAudioFormatBrowserSupport(extOrFormat) {
  if (typeof document === "undefined") return true;
  const ext = String(extOrFormat || "").toLowerCase().replace(/^\./, "");
  const mimeMap = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
    ogg: "audio/ogg; codecs=vorbis",
    opus: "audio/ogg; codecs=opus",
    alac: "",
    wma: "",
    ape: "",
    wv: "",
    aiff: "audio/aiff",
  };
  const mime = mimeMap[ext];
  if (!mime) return false;
  const audio = document.createElement("audio");
  const can = audio.canPlayType(mime);
  return can === "probably" || can === "maybe";
}
