import * as AppBindings from "../../wailsjs/go/main/App.js";

export const hasWailsBackend = () =>
  typeof window !== "undefined" &&
  Boolean(window.go && window.go.main && window.go.main.App);

function safeCall(fn, fallbackValue = null) {
  if (!hasWailsBackend()) {
    return Promise.resolve(fallbackValue);
  }
  return fn();
}

export const wailsBridge = {
  minimizeWindow: () => safeCall(() => AppBindings.MinimizeWindow()),
  maximizeWindow: () => safeCall(() => AppBindings.MaximizeWindow()),
  closeWindow: () => safeCall(() => AppBindings.CloseWindow()),
  forceQuitApp: () => safeCall(() => AppBindings.ForceQuitApp()),
  showMainWindow: () => safeCall(() => AppBindings.ShowMainWindow()),
  setKeepPlayingInBackground: (enabled) =>
    safeCall(() => AppBindings.SetKeepPlayingInBackground(Boolean(enabled))),

  selectDirectory: (title = "Select Music Folder") =>
    safeCall(() => AppBindings.SelectDirectory(title), ""),
  selectFile: (title = "Select File", displayName = "All Files", pattern = "*.*") =>
    safeCall(() => AppBindings.SelectFile(title, displayName, pattern), ""),
  saveFile: (
    title = "Save File",
    defaultFilename = "backup.pxpl",
    displayName = "Files",
    pattern = "*.*"
  ) =>
    safeCall(
      () => AppBindings.SaveFile(title, defaultFilename, displayName, pattern),
      ""
    ),

  readTextFile: (path) => safeCall(() => AppBindings.ReadTextFile(path), ""),
  writeTextFile: (path, content) =>
    safeCall(() => AppBindings.WriteTextFile(path, content)),
  readFileBase64: (path) => safeCall(() => AppBindings.ReadFileBase64(path), ""),
  listSubfolders: (dirPath) =>
    safeCall(() => AppBindings.ListSubfolders(dirPath || ""), []),

  getDefaultMusicDirectories: () =>
    safeCall(() => AppBindings.GetDefaultMusicDirectories(), []),
  loadMusicLibrary: () => safeCall(() => AppBindings.LoadMusicLibrary(), []),
  scanMusicDirectories: (allowedDirs, blockedDirs) =>
    safeCall(
      () => AppBindings.ScanMusicDirectories(allowedDirs || [], blockedDirs || []),
      []
    ),
  getTrackBuffer: (filePath) =>
    safeCall(() => AppBindings.GetTrackBuffer(filePath), null),
  getTrackTechInfo: (filePath) =>
    safeCall(() => AppBindings.GetTrackTechInfo(filePath), null),
  updateAudioMetadata: (req) =>
    safeCall(() => AppBindings.UpdateAudioMetadata(req)),

  readSidecarLyrics: (audioPath) =>
    safeCall(() => AppBindings.ReadSidecarLyrics(audioPath), { found: false }),
  saveSidecarLyrics: (audioPath, content, ext = "lrc") =>
    safeCall(() => AppBindings.SaveSidecarLyrics(audioPath, content, ext), ""),

  exportTracksZip: (paths, destZipPath) =>
    safeCall(() => AppBindings.ExportTracksZip(paths, destZipPath)),
  downloadTrackToLocal: (req) =>
    safeCall(() => AppBindings.DownloadTrackToLocal(req), null),
  revealInFileManager: (path) =>
    safeCall(() => AppBindings.RevealInFileManager(path)),
  deleteLocalFile: (path) => safeCall(() => AppBindings.DeleteLocalFile(path)),

  getCacheStats: () =>
    safeCall(() => AppBindings.GetCacheStats(), {
      stream_cache_bytes: 0,
      stream_cache_count: 0,
      transcode_cache_bytes: 0,
      cache_dir: "",
      limit_mb: 500,
    }),
  setStreamCacheLimitMb: (limitMb) =>
    safeCall(() => AppBindings.SetStreamCacheLimitMb(Number(limitMb) || 500)),
  clearStreamCache: () => safeCall(() => AppBindings.ClearStreamCache()),
  getCachedStreamIds: () =>
    safeCall(() => AppBindings.GetCachedStreamIds(), []),
  getDeviceAudioCapabilities: () =>
    safeCall(() => AppBindings.GetDeviceAudioCapabilities(), null),

  writePxplBackup: (destPath, manifest, modules) =>
    safeCall(() => AppBindings.WritePxplBackup(destPath, manifest, modules)),
  readPxplBackup: (srcPath) =>
    safeCall(() => AppBindings.ReadPxplBackup(srcPath), null),

  httpRequest: async (payload) => {
    if (hasWailsBackend()) {
      return AppBindings.HttpRequest(payload);
    }
    try {
      const resp = await fetch(payload.url, {
        method: payload.method || "GET",
        headers: payload.headers || {},
        body: payload.body || undefined,
      });
      const text = await resp.text();
      return {
        status: resp.status,
        ok: resp.ok,
        body: text,
        headers: {},
        error: "",
      };
    } catch (err) {
      return { status: 0, ok: false, body: "", headers: {}, error: String(err) };
    }
  },
  fetchRemoteImageBase64: (url) =>
    safeCall(() => AppBindings.FetchRemoteImageBase64(url), null),

  updateSystemNowPlaying: (state) =>
    safeCall(() => AppBindings.UpdateSystemNowPlaying(state)),
  setKeepScreenOn: (enable) =>
    safeCall(() => AppBindings.SetKeepScreenOn(Boolean(enable))),
};
