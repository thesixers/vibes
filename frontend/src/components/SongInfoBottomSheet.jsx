import React, { useEffect, useState } from "react";
import {
  CloudDownload,
  CloudUpload,
  Disc,
  Edit3,
  FolderOpen,
  Heart,
  Info,
  ListPlus,
  Play,
  PlusSquare,
  Search,
  Share2,
  Trash2,
  User,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { usePlayer } from "../context/PlayerContext";
import { useSync } from "../context/SyncContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { toggleFavoriteSong } from "../data/db_utils";
import { formatAudioMetaLabel, formatDuration, formatFileSize, resolveTrackArtworkUrl } from "../data/utils";
import { wailsBridge } from "../data/wailsBridge";
import { M3Modal, SmartArtwork } from "./m3/M3Primitives";

export default function SongInfoBottomSheet({
  open,
  onClose,
  song,
  onAddToPlaylist,
  onEditMetadata,
  onDeleted,
}) {
  const navigate = useNavigate();
  const { playTrack, addToQueue, playNextInQueue } = usePlayer();
  const { insertTrackToBackUp, downloadCloudTrack, downloadingIds } = useSync();
  const { showToast } = useToast();

  const [tab, setTab] = useState("options"); // 'options' | 'info'
  const [liveSong, setLiveSong] = useState(song);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setLiveSong(song);
    setTab("options");
    setConfirmDelete(false);
    // Probe full sampleRate/bitrate if local & missing
    if (open && song?.raw_path && (!song.sample_rate || !song.bitrate)) {
      wailsBridge.getTrackTechInfo(song.raw_path).then((tech) => {
        if (tech && (tech.SampleRate || tech.Bitrate)) {
          setLiveSong((prev) =>
            prev
              ? {
                  ...prev,
                  sample_rate: tech.SampleRate || prev.sample_rate,
                  bitrate: tech.Bitrate || prev.bitrate,
                  format: tech.Format || prev.format,
                }
              : prev
          );
          db.songs
            .update(song.id, {
              sample_rate: tech.SampleRate || song.sample_rate,
              bitrate: tech.Bitrate || song.bitrate,
              format: tech.Format || song.format,
            })
            .catch(() => {});
        }
      });
    }
  }, [open, song?.id]);

  if (!liveSong) return null;

  const isLocal = Boolean(liveSong.raw_path || liveSong.file_path);
  const isDownloading = downloadingIds.includes(liveSong.id);
  const artUrl = resolveTrackArtworkUrl(liveSong);

  const handleFavorite = async () => {
    const nextLiked = await toggleFavoriteSong(liveSong.id);
    setLiveSong((prev) => ({ ...prev, is_liked: nextLiked }));
  };

  const handleExportZip = async () => {
    if (!isLocal) {
      showToast("Only downloaded/local tracks can be exported.", "info");
      return;
    }
    const dest = await wailsBridge.saveFile(
      "Export Song ZIP",
      `${liveSong.title || "track"}.zip`,
      "ZIP Archive (*.zip)",
      "*.zip"
    );
    if (!dest) return;
    await wailsBridge.exportTracksZip([liveSong.raw_path || liveSong.file_path], dest);
    showToast("Exported track archive.", "success");
  };

  const handleDelete = async () => {
    const targetPath = liveSong.raw_path || liveSong.file_path;
    try {
      if (targetPath) {
        await wailsBridge.deleteLocalFile(targetPath);
      }
      if (liveSong.is_backed_up && liveSong.spotify_id) {
        await db.songs.update(liveSong.id, {
          file_path: "",
          raw_path: "",
          source_type: "cloud",
        });
      } else {
        await db.songs.delete(liveSong.id);
      }
      showToast("Deleted local file.", "info");
      onDeleted?.(liveSong);
      onClose?.();
    } catch (err) {
      showToast(err.message || "Could not delete file.", "error");
    }
  };

  return (
    <M3Modal open={open} onClose={onClose} maxWidth="max-w-lg">
      <div className="p-6 space-y-5">
        {/* Track Header */}
        <div className="flex items-center gap-4">
          <SmartArtwork src={artUrl} className="w-16 h-16" rounded="rounded-2xl" />
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-extrabold truncate">{liveSong.title}</h3>
            <p className="text-xs truncate opacity-75">{liveSong.artist || "Unknown Artist"}</p>
            <div className="flex items-center gap-2 mt-1">
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
                style={{
                  backgroundColor: "var(--m3-primary-container)",
                  color: "var(--m3-on-primary-container)",
                }}
              >
                {liveSong.source_type === "unresolved"
                  ? "Unresolved Local"
                  : isLocal
                    ? liveSong.is_backed_up
                      ? "Local + Cloud"
                      : "Local Only"
                    : "Vibes Cloud"}
              </span>
              {formatAudioMetaLabel(liveSong) && (
                <span className="text-[11px] opacity-65">
                  {formatAudioMetaLabel(liveSong)}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleFavorite}
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: "var(--m3-surface-container-high)",
              color: liveSong.is_liked ? "#F06292" : "var(--m3-on-surface-variant)",
            }}
          >
            <Heart size={18} fill={liveSong.is_liked ? "currentColor" : "none"} />
          </button>
        </div>

        {/* Options / Info Segmented Tabs */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-full"
          style={{ backgroundColor: "var(--m3-surface-container-low)" }}
        >
          {[
            ["options", "Options"],
            ["info", "Details & Info"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="py-2 rounded-full text-xs font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: tab === id ? "var(--m3-primary)" : "transparent",
                color: tab === id ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "options" ? (
          <div className="space-y-2">
            {/* Primary Queue & Playlist Actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  playTrack(liveSong);
                  onClose?.();
                }}
                className="p-3 rounded-2xl flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-primary-container)",
                  color: "var(--m3-on-primary-container)",
                }}
              >
                <Play size={18} /> Play Now
              </button>
              <button
                type="button"
                onClick={() => {
                  playNextInQueue(liveSong);
                  onClose?.();
                }}
                className="p-3 rounded-2xl flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                <PlusSquare size={18} /> Play Next
              </button>
              <button
                type="button"
                onClick={() => {
                  addToQueue(liveSong);
                  onClose?.();
                }}
                className="p-3 rounded-2xl flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                <ListPlus size={18} /> Add Queue
              </button>
            </div>

            <div className="space-y-1 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onAddToPlaylist?.(liveSong);
                }}
                className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold hover:bg-white/5 cursor-pointer"
              >
                <PlusSquare size={17} style={{ color: "var(--m3-primary)" }} />
                Add to Playlist
              </button>

              {/* Vibes Cloud Actions */}
              {!isLocal && liveSong.spotify_id && (
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => downloadCloudTrack(liveSong)}
                  className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold hover:bg-white/5 cursor-pointer disabled:opacity-50"
                >
                  <CloudDownload size={17} style={{ color: "var(--m3-primary)" }} />
                  {isDownloading ? "Downloading to Music/Vibes Downloads..." : "Download to Device"}
                </button>
              )}

              {isLocal && liveSong.source_type === "local" && !liveSong.is_backed_up && (
                <button
                  type="button"
                  onClick={() => {
                    insertTrackToBackUp(liveSong);
                    showToast("Queued for Vibes Cloud backup.", "info");
                    onClose?.();
                  }}
                  className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold hover:bg-white/5 cursor-pointer"
                >
                  <CloudUpload size={17} style={{ color: "var(--m3-secondary)" }} />
                  Back Up to Vibes Cloud
                </button>
              )}

              {isLocal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onEditMetadata?.(liveSong);
                  }}
                  className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold hover:bg-white/5 cursor-pointer"
                >
                  <Edit3 size={17} style={{ color: "var(--m3-tertiary)" }} />
                  Edit Tags &amp; Cover Art
                </button>
              )}

              {isLocal && (
                <button
                  type="button"
                  onClick={() => wailsBridge.revealInFileManager(liveSong.raw_path || liveSong.file_path)}
                  className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold hover:bg-white/5 cursor-pointer"
                >
                  <FolderOpen size={17} /> Reveal in File Manager
                </button>
              )}

              {isLocal && (
                <button
                  type="button"
                  onClick={handleExportZip}
                  className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold hover:bg-white/5 cursor-pointer"
                >
                  <Share2 size={17} /> Export Track as ZIP
                </button>
              )}

              {isLocal && (
                confirmDelete ? (
                  <div className="p-3 rounded-2xl bg-red-500/15 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-red-300">
                      Permanently delete file from disk?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-1 rounded-full text-xs font-bold bg-white/10 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleDelete}
                        className="px-3 py-1 rounded-full text-xs font-bold bg-red-500 text-white cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 size={17} /> Delete From Disk
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            {[
              ["Duration", formatDuration(liveSong.duration)],
              [
                "Album",
                liveSong.album || "Unknown Album",
                liveSong.album_id ? () => { onClose?.(); navigate(`/album/${encodeURIComponent(liveSong.album_id)}`); } : null,
              ],
              [
                "Artist",
                liveSong.artist || "Unknown Artist",
                liveSong.artist_ids?.[0] ? () => { onClose?.(); navigate(`/artist/${encodeURIComponent(liveSong.artist_ids[0])}`); } : null,
              ],
              [
                "Genre",
                liveSong.genre || "Unknown",
                () => { onClose?.(); navigate(`/genre/${encodeURIComponent(liveSong.genre || "Unknown")}`); },
              ],
              ["Track / Disc", `#${liveSong.track_number || 1} • Disc ${liveSong.disc_number || 1}`],
              ["Audio Format", formatAudioMetaLabel(liveSong) || "Cloud Stream"],
              ["File Size", liveSong.file_size ? formatFileSize(liveSong.file_size) : "Streamed / Uncached"],
              ["Location", liveSong.raw_path || liveSong.file_path || `Vibes Server (${liveSong.spotify_id || liveSong.id})`],
            ].map(([label, val, navFn]) => (
              <div
                key={label}
                onClick={() => navFn && navFn()}
                className={`p-3 rounded-2xl flex items-start justify-between gap-4 ${
                  navFn ? "cursor-pointer hover:bg-white/5" : ""
                }`}
                style={{ backgroundColor: "var(--m3-surface-container-low)" }}
              >
                <span className="text-xs font-bold uppercase opacity-60 flex-shrink-0">{label}</span>
                <span
                  className={`text-xs font-semibold text-right break-all ${navFn ? "underline" : ""}`}
                  style={navFn ? { color: "var(--m3-primary)" } : undefined}
                >
                  {val}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </M3Modal>
  );
}
