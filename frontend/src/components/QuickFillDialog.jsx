import React, { useState } from "react";
import { Check, Plus, Tag } from "lucide-react";
import { db } from "../data/db";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { wailsBridge } from "../data/wailsBridge";
import { M3Modal } from "./m3/M3Primitives";

const BUILTIN_GENRES = [
  "Afrobeats",
  "Pop",
  "Hip Hop",
  "R&B",
  "Rock",
  "Electronic",
  "Jazz",
  "Classical",
  "Soul",
  "Reggae",
  "Indie",
  "Latin",
  "Gospel",
  "Soundtrack",
];

export default function QuickFillDialog({ open, onClose, songs = [] }) {
  const { prefs, setPref } = usePreferences();
  const { showToast } = useToast();

  const [step, setStep] = useState(0); // 0: select songs, 1: select genre
  const [selectedIds, setSelectedIds] = useState(() => songs.map((s) => s.id));
  const [chosenGenre, setChosenGenre] = useState("");
  const [customInput, setCustomInput] = useState("");
  const [saving, setSaving] = useState(false);

  const allGenres = [...new Set([...BUILTIN_GENRES, ...(prefs.customGenres || [])])];

  const handleAddCustom = async () => {
    const clean = customInput.trim();
    if (!clean) return;
    if (!allGenres.includes(clean)) {
      await setPref("customGenres", [...(prefs.customGenres || []), clean]);
    }
    setChosenGenre(clean);
    setCustomInput("");
  };

  const handleApply = async () => {
    if (!chosenGenre || selectedIds.length === 0) return;
    setSaving(true);
    try {
      const targets = songs.filter((s) => selectedIds.includes(s.id));
      for (const s of targets) {
        await db.songs.update(s.id, { genre: chosenGenre });
        const rawPath = s.raw_path || String(s.file_path || "").replace(/^\/media/, "");
        if (rawPath) {
          await wailsBridge
            .updateAudioMetadata({
              path: rawPath,
              title: s.title || "",
              artist: s.artist || "",
              album: s.album || "",
              albumArtist: s.album_artist || "",
              composer: s.composer || "",
              genre: chosenGenre,
              year: s.year || 0,
              trackNumber: s.track_number || 1,
              discNumber: s.disc_number || 1,
            })
            .catch(() => {});
        }
      }
      showToast(`Assigned genre "${chosenGenre}" to ${targets.length} songs.`, "success");
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <M3Modal open={open} onClose={onClose} title="QuickFill Genre Assistant" maxWidth="max-w-lg">
      <div className="p-6 space-y-5">
        {step === 0 ? (
          <>
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Select tracks missing genres ({selectedIds.length}/{songs.length})</span>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === songs.length ? [] : songs.map((s) => s.id)
                  )
                }
                style={{ color: "var(--m3-primary)" }}
                className="cursor-pointer"
              >
                {selectedIds.length === songs.length ? "Deselect All" : "Select All"}
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {songs.map((s) => {
                const picked = selectedIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      setSelectedIds((prev) =>
                        picked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-left text-xs cursor-pointer"
                    style={{
                      backgroundColor: picked
                        ? "var(--m3-primary-container)"
                        : "var(--m3-surface-container-low)",
                    }}
                  >
                    <span className="truncate font-bold">
                      {s.title} <span className="opacity-70 font-normal">• {s.artist}</span>
                    </span>
                    {picked && <Check size={14} />}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => setStep(1)}
                className="px-5 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
              >
                Next: Choose Genre
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {allGenres.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setChosenGenre(g)}
                  className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor:
                      chosenGenre === g ? "var(--m3-primary)" : "var(--m3-surface-container-low)",
                    color: chosenGenre === g ? "var(--m3-on-primary)" : "var(--m3-on-surface)",
                  }}
                >
                  <Tag size={12} /> {g}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Add custom genre..."
                className="flex-1 px-4 py-2 rounded-full text-xs border outline-none"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              />
              <button
                type="button"
                onClick={handleAddCustom}
                className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                <Plus size={13} /> Add
              </button>
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                Back
              </button>
              <button
                type="button"
                disabled={!chosenGenre || saving}
                onClick={handleApply}
                className="px-6 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
              >
                {saving ? "Applying..." : `Apply "${chosenGenre}" to ${selectedIds.length} Songs`}
              </button>
            </div>
          </>
        )}
      </div>
    </M3Modal>
  );
}
