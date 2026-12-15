import React, { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Crosshair,
  History,
  ListMusic,
  Moon,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import { usePlayer } from "../../context/PlayerContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { db } from "../../data/db";
import { formatDuration, resolveTrackArtworkUrl } from "../../data/utils";
import { M3Modal, PlayingEqBars, SmartArtwork } from "../m3/M3Primitives";

export default function QueueSheet({ open, onClose, onOpenTimer }) {
  const {
    queue,
    queueSourceName,
    playedHistory,
    currentTrack,
    currentIndex,
    isPlaying,
    shuffle,
    repeat,
    sleepTimerMode,
    playTrack,
    toggleShuffle,
    toggleRepeat,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
  } = usePlayer();
  const { prefs } = usePreferences();
  const { showToast } = useToast();

  const [query, setQuery] = useState("");
  const [showSavePlaylist, setShowSavePlaylist] = useState(false);
  const [playlistTitle, setPlaylistTitle] = useState("");
  const [selectedSaveIds, setSelectedSaveIds] = useState([]);
  const currentRowRef = useRef(null);

  const filteredQueue = useMemo(() => {
    const q = query.trim().toLowerCase();
    return queue
      .map((song, idx) => ({ song, idx }))
      .filter(({ song }) => {
        if (!q) return true;
        return (
          song.title?.toLowerCase().includes(q) ||
          song.artist?.toLowerCase().includes(q) ||
          song.album?.toLowerCase().includes(q)
        );
      });
  }, [queue, query]);

  const locateCurrentSong = () => {
    currentRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const openSaveDialog = () => {
    setPlaylistTitle(queueSourceName ? `${queueSourceName} Mix` : "Queue Playlist");
    setSelectedSaveIds(queue.map((s) => s.id));
    setShowSavePlaylist(true);
  };

  const handleSaveAsPlaylist = async (e) => {
    e.preventDefault();
    const clean = playlistTitle.trim();
    if (!clean || selectedSaveIds.length === 0) return;
    await db.playlists.add({
      title: clean,
      description: `Saved from queue (${selectedSaveIds.length} songs)`,
      song_ids: selectedSaveIds,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    setShowSavePlaylist(false);
    showToast(`Saved "${clean}" (${selectedSaveIds.length} songs).`, "success");
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end"
          >
            <motion.aside
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ type: "spring", stiffness: 350, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full flex flex-col border-l shadow-2xl"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline-variant)",
                color: "var(--m3-on-surface)",
              }}
            >
              {/* Header */}
              <div
                className="px-5 py-4 border-b flex items-center justify-between gap-3"
                style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 50%, transparent)" }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ListMusic size={18} style={{ color: "var(--m3-primary)" }} />
                    <h2 className="text-lg font-extrabold truncate">Playback Queue</h2>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: "var(--m3-primary-container)",
                        color: "var(--m3-on-primary-container)",
                      }}
                    >
                      {queueSourceName}
                    </span>
                    <span className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                      {queue.length} track{queue.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={locateCurrentSong}
                    title="Locate currently playing song"
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <Crosshair size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={openSaveDialog}
                    disabled={queue.length === 0}
                    title="Save queue as playlist"
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer disabled:opacity-40"
                  >
                    <BookmarkPlus size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={clearQueue}
                    disabled={queue.length === 0}
                    title="Clear queue"
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-red-500/20 text-red-400 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="px-4 py-3">
                <div
                  className="flex items-center gap-2 px-3.5 py-2 rounded-full border"
                  style={{
                    backgroundColor: "var(--m3-surface-container)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                >
                  <Search size={15} style={{ color: "var(--m3-on-surface-variant)" }} />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter queue..."
                    className="flex-1 bg-transparent text-xs outline-none"
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery("")} className="cursor-pointer">
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* Queue Items */}
              <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-3">
                {prefs.showQueueHistory && playedHistory.length > 0 && !query && (
                  <div className="space-y-1.5">
                    <div
                      className="px-2 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5"
                      style={{ color: "var(--m3-on-surface-variant)" }}
                    >
                      <History size={12} /> Recently Played ({playedHistory.length})
                    </div>
                    {playedHistory.slice(0, 5).map((song, i) => (
                      <button
                        key={`hist-${song.id}-${i}`}
                        type="button"
                        onClick={() => playTrack(song)}
                        className="w-full px-3 py-2 rounded-2xl flex items-center gap-3 text-left opacity-65 hover:opacity-100 hover:bg-white/5 cursor-pointer"
                      >
                        <SmartArtwork
                          src={resolveTrackArtworkUrl(song)}
                          className="w-9 h-9"
                          rounded="rounded-lg"
                          iconSize={14}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold truncate">{song.title}</div>
                          <div className="text-[11px] truncate opacity-75">{song.artist}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {filteredQueue.length === 0 ? (
                  <div className="py-16 text-center text-sm opacity-60">
                    Queue is empty
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredQueue.map(({ song, idx }) => {
                      const isCurr = idx === currentIndex || currentTrack?.id === song.id;
                      return (
                        <div
                          key={`${song.id}-${idx}`}
                          ref={isCurr ? currentRowRef : null}
                          onClick={() => playTrack(song)}
                          className="group px-3 py-2.5 rounded-2xl flex items-center gap-3 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: isCurr
                              ? "var(--m3-primary-container)"
                              : "transparent",
                            color: isCurr
                              ? "var(--m3-on-primary-container)"
                              : "var(--m3-on-surface)",
                          }}
                        >
                          <div className="relative flex-shrink-0">
                            <SmartArtwork
                              src={resolveTrackArtworkUrl(song)}
                              className="w-11 h-11"
                              rounded="rounded-xl"
                            />
                            {isCurr && (
                              <div className="absolute inset-0 bg-black/45 rounded-xl flex items-center justify-center">
                                <PlayingEqBars active={isPlaying} color="#FFFFFF" />
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-bold truncate">{song.title}</div>
                            <div className="text-xs truncate opacity-75">{song.artist}</div>
                          </div>

                          <div
                            className="hidden group-hover:flex items-center gap-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveQueueItem(idx, idx - 1)}
                              className="p-1 rounded-full hover:bg-black/20 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === queue.length - 1}
                              onClick={() => moveQueueItem(idx, idx + 1)}
                              className="p-1 rounded-full hover:bg-black/20 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromQueue(idx)}
                              className="p-1 rounded-full hover:bg-red-500/20 text-red-400 cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          </div>

                          <span className="text-[11px] font-mono opacity-70 group-hover:hidden">
                            {formatDuration(song.duration)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom Expressive Toolbar (Shuffle, Repeat, Sleep Timer) */}
              <div
                className="p-3 border-t flex items-center justify-around gap-2"
                style={{
                  backgroundColor: "var(--m3-surface-container)",
                  borderColor: "color-mix(in srgb, var(--m3-outline-variant) 50%, transparent)",
                }}
              >
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className="flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: shuffle
                      ? "var(--m3-primary)"
                      : "var(--m3-surface-container-high)",
                    color: shuffle ? "var(--m3-on-primary)" : "var(--m3-on-surface)",
                  }}
                >
                  <Shuffle size={14} /> Shuffle
                </button>
                <button
                  type="button"
                  onClick={toggleRepeat}
                  className="flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor:
                      repeat !== 0
                        ? "var(--m3-secondary)"
                        : "var(--m3-surface-container-high)",
                    color: repeat !== 0 ? "var(--m3-on-secondary)" : "var(--m3-on-surface)",
                  }}
                >
                  {repeat === 1 ? <Repeat1 size={14} /> : <Repeat size={14} />}
                  {repeat === 1 ? "One" : repeat === 2 ? "All" : "Repeat"}
                </button>
                <button
                  type="button"
                  onClick={onOpenTimer}
                  className="flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: sleepTimerMode
                      ? "var(--m3-tertiary)"
                      : "var(--m3-surface-container-high)",
                    color: sleepTimerMode
                      ? "var(--m3-on-tertiary)"
                      : "var(--m3-on-surface)",
                  }}
                >
                  <Moon size={14} /> Timer
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Save Queue As Playlist Modal */}
      <M3Modal
        open={showSavePlaylist}
        onClose={() => setShowSavePlaylist(false)}
        title="Save Queue as Playlist"
      >
        <form onSubmit={handleSaveAsPlaylist} className="p-6 space-y-4">
          <input
            type="text"
            value={playlistTitle}
            onChange={(e) => setPlaylistTitle(e.target.value)}
            placeholder="Playlist name"
            className="w-full px-4 py-3 rounded-2xl text-sm border outline-none"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline)",
            }}
          />
          <div className="max-h-56 overflow-y-auto space-y-1.5">
            {queue.map((song) => {
              const checked = selectedSaveIds.includes(song.id);
              return (
                <label
                  key={song.id}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer hover:bg-white/5"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedSaveIds((prev) =>
                        checked ? prev.filter((id) => id !== song.id) : [...prev, song.id]
                      )
                    }
                  />
                  <span className="text-xs font-semibold truncate flex-1">{song.title}</span>
                  <span className="text-[11px] opacity-65 truncate">{song.artist}</span>
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowSavePlaylist(false)}
              className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary)",
                color: "var(--m3-on-primary)",
              }}
            >
              Save Playlist ({selectedSaveIds.length})
            </button>
          </div>
        </form>
      </M3Modal>
    </>
  );
}
