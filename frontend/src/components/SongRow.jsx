import React from "react";
import { Check, Cloud, CloudCheck, CloudDownload, CloudUpload, Heart, MoreVertical } from "lucide-react";
import { formatDuration, resolveTrackArtworkUrl } from "../data/utils";
import { PlayingEqBars, SmartArtwork } from "./m3/M3Primitives";

export default function SongRow({
  song,
  isCurrent = false,
  isPlaying = false,
  selectionMode = false,
  selected = false,
  isDownloading = false,
  onSelect,
  onPlay,
  onLongPressOrToggleSelect,
  onToggleLike,
  onBackup,
  onDownload,
  onMore,
  leadingIndex = null,
}) {
  const isLocal = Boolean(song.raw_path || song.file_path);
  const isUnresolved = song.source_type === "unresolved";
  const artUrl = resolveTrackArtworkUrl(song);

  return (
    <div
      onClick={(e) => {
        if (selectionMode || e.ctrlKey || e.metaKey) {
          onSelect?.(song);
        } else {
          onPlay?.(song);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (onLongPressOrToggleSelect) onLongPressOrToggleSelect(song);
        else onMore?.(song);
      }}
      className="group px-3.5 py-2.5 rounded-2xl flex items-center gap-3.5 cursor-pointer transition-all"
      style={{
        backgroundColor: selected
          ? "var(--m3-secondary-container)"
          : isCurrent
            ? "var(--m3-primary-container)"
            : "var(--m3-surface-container-low)",
        color: selected
          ? "var(--m3-on-secondary-container)"
          : isCurrent
            ? "var(--m3-on-primary-container)"
            : "var(--m3-on-surface)",
      }}
    >
      {selectionMode && (
        <div
          className="w-5 h-5 rounded-md flex items-center justify-center border flex-shrink-0"
          style={{
            backgroundColor: selected ? "var(--m3-primary)" : "transparent",
            borderColor: selected ? "var(--m3-primary)" : "var(--m3-outline)",
            color: "var(--m3-on-primary)",
          }}
        >
          {selected && <Check size={13} strokeWidth={3} />}
        </div>
      )}

      {leadingIndex !== null && (
        <span className="w-6 text-center text-xs font-mono opacity-60 flex-shrink-0">
          {leadingIndex}
        </span>
      )}

      <div className="relative flex-shrink-0">
        <SmartArtwork src={artUrl} alt={song.title} className="w-12 h-12" rounded="rounded-xl" />
        {isCurrent && (
          <div className="absolute inset-0 bg-black/45 rounded-xl flex items-center justify-center">
            <PlayingEqBars active={isPlaying} color="#FFFFFF" />
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm truncate">{song.title}</span>
          {isUnresolved && (
            <span
              className="px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase flex-shrink-0"
              style={{
                backgroundColor: "var(--m3-tertiary-container)",
                color: "var(--m3-on-tertiary-container)",
              }}
            >
              Unresolved
            </span>
          )}
        </div>
        <div className="text-xs truncate opacity-75">
          {song.artist || "Unknown Artist"}
          {song.album ? ` • ${song.album}` : ""}
        </div>
      </div>

      {/* Right actions */}
      <div
        className="flex items-center gap-1 flex-shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {!isLocal && song.spotify_id && onDownload && (
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => onDownload(song)}
            className="p-2 rounded-full hover:bg-black/15 cursor-pointer disabled:opacity-45"
            title="Download to device"
          >
            <CloudDownload size={15} className={isDownloading ? "animate-bounce" : ""} />
          </button>
        )}

        {isLocal && song.source_type === "local" && !song.is_backed_up && onBackup && (
          <button
            type="button"
            onClick={() => onBackup(song)}
            className="p-2 rounded-full opacity-0 group-hover:opacity-100 hover:bg-black/15 cursor-pointer transition-opacity"
            title="Back up to Vibes Cloud"
          >
            <CloudUpload size={15} />
          </button>
        )}

        {song.is_backed_up && (
          <span
            className="p-1.5 opacity-65"
            title={isLocal ? "Local + Backed up on Vibes" : "Vibes Cloud track"}
          >
            {isLocal ? <CloudCheck size={14} /> : <Cloud size={14} />}
          </span>
        )}

        {onToggleLike && (
          <button
            type="button"
            onClick={() => onToggleLike(song)}
            className={`p-2 rounded-full hover:bg-black/15 cursor-pointer ${
              song.is_liked ? "text-pink-400" : "opacity-0 group-hover:opacity-80"
            }`}
            title="Favorite"
          >
            <Heart size={15} fill={song.is_liked ? "currentColor" : "none"} />
          </button>
        )}

        <span className="text-[11px] font-mono opacity-65 px-1.5 hidden sm:inline">
          {formatDuration(song.duration)}
        </span>

        {onMore && (
          <button
            type="button"
            onClick={() => onMore(song)}
            className="p-2 rounded-full hover:bg-black/15 cursor-pointer"
            title="Options & Info"
          >
            <MoreVertical size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
