import React, { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ImagePlus, ListMusic, Sparkles, Wand2 } from "lucide-react";
import { db } from "../data/db";
import { useToast } from "../context/ToastContext";
import { evaluateSmartPlaylistSongs } from "../data/dailyMix";
import { wailsBridge } from "../data/wailsBridge";
import { M3Modal, SmartArtwork } from "./m3/M3Primitives";
import AiPlaylistSheet from "./AiPlaylistSheet";

const SMART_RULES = [
  { key: "top_played", title: "Top Played", subtitle: "Your most played tracks." },
  { key: "recently_played", title: "Recently Played", subtitle: "Songs you listened to most recently." },
  { key: "forgotten_favorites", title: "Forgotten Favorites", subtitle: "Favorite tracks you haven't played lately." },
  { key: "new_gems", title: "New Gems", subtitle: "Recently added tracks with low play counts." },
];

const SHAPE_OPTIONS = [
  ["circle", "Circle"],
  ["smooth_rect", "Squircle"],
  ["star", "Starburst"],
];

const COLOR_SWATCHES = ["#AB47BC", "#F06292", "#FF8A65", "#6C4FF5", "#26A69A", "#42A5F5"];

export default function PlaylistCreationModal({ open, onClose, onCreated }) {
  const { showToast } = useToast();
  const songs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];
  const engagementStats = useLiveQuery(() => db.engagement_stats.toArray(), []) || [];

  const [mode, setMode] = useState("manual"); // 'manual' | 'smart'
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedRule, setSelectedRule] = useState("top_played");
  const [shape, setShape] = useState("smooth_rect");
  const [accentColor, setAccentColor] = useState("#AB47BC");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [songQuery, setSongQuery] = useState("");
  const [pickedSongIds, setPickedSongIds] = useState([]);
  const [showAi, setShowAi] = useState(false);

  const handlePickCoverImage = async () => {
    const file = await wailsBridge.selectFile(
      "Choose Playlist Artwork",
      "Images (*.jpg;*.jpeg;*.png;*.webp)",
      "*.jpg;*.jpeg;*.png;*.webp"
    );
    if (!file) return;
    const b64 = await wailsBridge.readFileBase64(file);
    if (!b64) return;
    const mime = file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    setCoverImageUrl(`data:${mime};base64,${b64}`);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (mode === "smart") {
      const ruleObj = SMART_RULES.find((r) => r.key === selectedRule);
      const autoSongs = evaluateSmartPlaylistSongs(selectedRule, songs, engagementStats);
      const id = await db.playlists.add({
        title: title.trim() || ruleObj?.title || "Smart Playlist",
        description: ruleObj?.subtitle || "",
        song_ids: autoSongs.map((s) => s.id),
        is_smart: true,
        smart_rule: selectedRule,
        icon_color: accentColor,
        cover_shape: shape,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      showToast(`Created smart playlist "${title.trim() || ruleObj?.title}"`, "success");
      onCreated?.(id);
      onClose?.();
      return;
    }

    if (!title.trim()) {
      showToast("Please enter a playlist title.", "info");
      return;
    }

    const id = await db.playlists.add({
      title: title.trim(),
      description: description.trim(),
      cover_image: coverImageUrl ? { url: coverImageUrl, width: 600, height: 600 } : null,
      song_ids: pickedSongIds,
      is_smart: false,
      icon_color: accentColor,
      cover_shape: shape,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    showToast(`Created playlist "${title.trim()}".`, "success");
    onCreated?.(id);
    onClose?.();
  };

  const filteredSongs = songs.filter((s) => {
    const q = songQuery.trim().toLowerCase();
    if (!q) return true;
    return s.title?.toLowerCase().includes(q) || s.artist?.toLowerCase().includes(q);
  });

  return (
    <>
      <M3Modal open={open} onClose={onClose} title="Create Playlist" maxWidth="max-w-xl">
        <form onSubmit={handleCreate} className="p-6 space-y-5">
          {/* Manual vs Smart + AI Trigger */}
          <div className="flex items-center justify-between gap-2">
            <div
              className="flex gap-1 p-1 rounded-full"
              style={{ backgroundColor: "var(--m3-surface-container-low)" }}
            >
              {[
                ["manual", "Manual", ListMusic],
                ["smart", "Smart Rule", Wand2],
              ].map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className="px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: mode === id ? "var(--m3-primary)" : "transparent",
                    color: mode === id ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
                  }}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                onClose?.();
                setShowAi(true);
              }}
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-secondary-container)",
                color: "var(--m3-on-secondary-container)",
              }}
            >
              <Sparkles size={13} /> Generate with AI
            </button>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                mode === "smart"
                  ? `${SMART_RULES.find((r) => r.key === selectedRule)?.title} (Optional custom name)`
                  : "Playlist Title"
              }
              className="w-full px-4 py-3 rounded-2xl text-sm border outline-none"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline)",
              }}
            />

            {mode === "manual" && (
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description (optional)"
                className="w-full px-4 py-2.5 rounded-2xl text-xs border outline-none"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              />
            )}
          </div>

          {mode === "smart" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SMART_RULES.map((r) => {
                const active = selectedRule === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setSelectedRule(r.key)}
                    className="p-3.5 rounded-2xl border text-left cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--m3-primary-container)"
                        : "var(--m3-surface-container-low)",
                      borderColor: active ? "var(--m3-primary)" : "var(--m3-outline-variant)",
                      color: active ? "var(--m3-on-primary-container)" : "var(--m3-on-surface)",
                    }}
                  >
                    <div className="text-sm font-bold">{r.title}</div>
                    <div className="text-xs opacity-75 mt-0.5">{r.subtitle}</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Artwork & Shape Customization */}
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handlePickCoverImage}
                  className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                >
                  <ImagePlus size={14} /> {coverImageUrl ? "Change Image" : "Custom Image"}
                </button>
                {coverImageUrl && (
                  <SmartArtwork src={coverImageUrl} className="w-10 h-10" rounded="rounded-xl" />
                )}

                <div className="flex gap-1.5">
                  {SHAPE_OPTIONS.map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setShape(key)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                      style={{
                        backgroundColor:
                          shape === key ? "var(--m3-primary-container)" : "var(--m3-surface-container-low)",
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-1.5">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAccentColor(c)}
                      className="w-5 h-5 rounded-full cursor-pointer border-2"
                      style={{
                        backgroundColor: c,
                        borderColor: accentColor === c ? "#FFFFFF" : "transparent",
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Song Picker */}
              <div className="space-y-2">
                <input
                  type="text"
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                  placeholder={`Pick songs (${pickedSongIds.length} selected)...`}
                  className="w-full px-3.5 py-2 rounded-full text-xs border outline-none"
                  style={{
                    backgroundColor: "var(--m3-surface-container-low)",
                    borderColor: "var(--m3-outline-variant)",
                  }}
                />
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {filteredSongs.slice(0, 60).map((s) => {
                    const checked = pickedSongIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setPickedSongIds((prev) =>
                            checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-left text-xs cursor-pointer hover:bg-white/5"
                        style={{
                          backgroundColor: checked ? "var(--m3-primary-container)" : "transparent",
                        }}
                      >
                        <span className="truncate font-semibold">
                          {s.title} <span className="opacity-65">• {s.artist}</span>
                        </span>
                        {checked && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              Create Playlist
            </button>
          </div>
        </form>
      </M3Modal>

      <AiPlaylistSheet open={showAi} onClose={() => setShowAi(false)} onCreated={onCreated} />
    </>
  );
}
