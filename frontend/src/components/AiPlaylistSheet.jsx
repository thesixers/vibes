import React, { useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { usePreferences } from "../context/PreferencesContext";
import { usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { generateAiPlaylist } from "../ai/aiClient";
import { M3Modal, M3Slider } from "./m3/M3Primitives";

export default function AiPlaylistSheet({ open, onClose, onCreated }) {
  const { prefs } = usePreferences();
  const { playPlaylist } = usePlayer();
  const { showToast } = useToast();
  const songs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];

  const [prompt, setPrompt] = useState("Late night smooth afro-fusion & chill R&B drive");
  const [targetCount, setTargetCount] = useState(15);
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || songs.length === 0) return;
    setGenerating(true);
    try {
      const result = await generateAiPlaylist({
        prompt: prompt.trim(),
        songs,
        prefs,
        minLength: Math.max(5, targetCount - 3),
        maxLength: targetCount + 3,
      });

      const newId = await db.playlists.add({
        title: result.title,
        description: result.description,
        song_ids: result.songIds,
        is_ai_generated: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const chosenSongs = songs.filter((s) => result.songIds.includes(s.id));
      showToast(`Generated "${result.title}" (${chosenSongs.length} songs).`, "success");
      onCreated?.(newId);
      onClose?.();
      if (chosenSongs.length > 0) {
        playPlaylist(chosenSongs, 0, { sourceName: result.title, playlistId: newId });
      }
    } catch (err) {
      showToast(err.message || "AI generation failed.", "error");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <M3Modal open={open} onClose={onClose} title="Vibes AI Playlist Generator" maxWidth="max-w-lg">
      <form onSubmit={handleGenerate} className="p-6 space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase opacity-70">
            Describe the mood, activity, or genres
          </label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. High energy workout rap, soulful sunday morning..."
            className="w-full px-4 py-3 rounded-2xl text-sm border outline-none"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline)",
            }}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-bold">
            <span>Target Playlist Length</span>
            <span>{targetCount} songs</span>
          </div>
          <M3Slider value={targetCount} min={5} max={40} step={1} onChange={setTargetCount} />
        </div>

        <div className="text-xs opacity-65">
          Using provider: <strong>{prefs.aiProvider}</strong> ({songs.length} eligible tracks in library)
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer"
            style={{ backgroundColor: "var(--m3-surface-container-high)" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={generating || songs.length === 0}
            className="px-6 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
          >
            {generating ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Sparkles size={14} />
            )}
            {generating ? "Generating..." : "Create AI Playlist"}
          </button>
        </div>
      </form>
    </M3Modal>
  );
}
