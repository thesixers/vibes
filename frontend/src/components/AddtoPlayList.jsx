import React, { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ListMusic, Music, Plus } from "lucide-react";
import { db } from "../data/db";
import { useToast } from "../context/ToastContext";
import { M3Modal } from "./m3/M3Primitives";

export default function AddtoPlayList({
  songId,
  songIds = null,
  songToAction,
  setSongToAction,
  onClose,
}) {
  const { showToast } = useToast();
  const playlists = useLiveQuery(() => db.playlists.toArray(), []) || [];
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const targetIds = Array.isArray(songIds) && songIds.length > 0
    ? songIds
    : songId
      ? [songId]
      : songToAction
        ? [songToAction]
        : [];

  const closeModal = () => {
    setSongToAction?.(null);
    onClose?.();
  };

  if (targetIds.length === 0) return null;

  const handleTogglePlaylist = async (pl) => {
    const existing = Array.isArray(pl.song_ids) ? pl.song_ids : [];
    const allPresent = targetIds.every((id) => existing.includes(id));

    const nextIds = allPresent
      ? existing.filter((id) => !targetIds.includes(id))
      : [...existing, ...targetIds.filter((id) => !existing.includes(id))];

    await db.playlists.update(pl.id, {
      song_ids: nextIds,
      updated_at: new Date().toISOString(),
    });
    showToast(
      allPresent
        ? `Removed from ${pl.title}`
        : `Added ${targetIds.length} track${targetIds.length > 1 ? "s" : ""} to ${pl.title}`,
      "success"
    );
    if (targetIds.length > 1) closeModal();
  };

  const handleQuickCreate = async (e) => {
    e.preventDefault();
    const title = newName.trim();
    if (!title) return;
    await db.playlists.add({
      title,
      description: "",
      song_ids: targetIds,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    setNewName("");
    setCreating(false);
    showToast(`Created "${title}" with ${targetIds.length} track${targetIds.length > 1 ? "s" : ""}.`, "success");
    closeModal();
  };

  return (
    <M3Modal open={true} onClose={closeModal} title="Add to Playlist" maxWidth="max-w-sm">
      <div className="p-4 space-y-3">
        {creating ? (
          <form onSubmit={handleQuickCreate} className="space-y-2.5 p-2">
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New playlist name"
              className="w-full px-3.5 py-2.5 rounded-2xl text-sm border outline-none"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline)",
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
              >
                Create &amp; Add
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="w-full px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-bold cursor-pointer"
            style={{
              backgroundColor: "var(--m3-primary-container)",
              color: "var(--m3-on-primary-container)",
            }}
          >
            <Plus size={17} /> New Playlist
          </button>
        )}

        <div className="max-h-72 overflow-y-auto space-y-1.5">
          {playlists.length === 0 ? (
            <div className="py-10 text-center text-xs opacity-60 flex flex-col items-center gap-2">
              <Music size={26} />
              <span>No playlists yet</span>
            </div>
          ) : (
            playlists.map((pl) => {
              const allPresent = targetIds.every((id) => (pl.song_ids || []).includes(id));
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleTogglePlaylist(pl)}
                  className="w-full px-3.5 py-3 rounded-2xl flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/5"
                  style={{
                    backgroundColor: allPresent
                      ? "var(--m3-secondary-container)"
                      : "var(--m3-surface-container-low)",
                    color: allPresent
                      ? "var(--m3-on-secondary-container)"
                      : "var(--m3-on-surface)",
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ListMusic size={17} style={{ color: "var(--m3-primary)" }} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{pl.title}</div>
                      <div className="text-[11px] opacity-70">
                        {(pl.song_ids || []).length} tracks
                      </div>
                    </div>
                  </div>
                  {allPresent && <Check size={16} />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </M3Modal>
  );
}
