import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  Eye,
  Heart,
  Languages,
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Save,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { usePlayer } from "../../context/PlayerContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { formatDuration } from "../../data/utils";
import { wailsBridge } from "../../data/wailsBridge";
import { translateLyricsViaAi } from "../../ai/aiClient";
import {
  clearSongLyrics,
  getLyricsForSong,
  persistSongLyrics,
  saveLyricsToDiskAndFile,
} from "../../lyrics/lyricsRepository";
import FetchLyricsDialog from "../../lyrics/FetchLyricsDialog";
import { M3Modal, M3Switch, WavySlider } from "../m3/M3Primitives";

const FONT_SCALES = [
  { key: "S", label: "S", scale: 0.85 },
  { key: "M", label: "M", scale: 1.0 },
  { key: "L", label: "L", scale: 1.2 },
  { key: "XL", label: "XL", scale: 1.42 },
];

export default function LyricsSheet({ open, onClose }) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeat,
    togglePlay,
    seek,
    nextTrack,
    prevTrack,
    toggleShuffle,
    toggleRepeat,
    toggleCurrentFavorite,
  } = usePlayer();
  const { prefs, setPref, setLyricsSyncOffset } = usePreferences();
  const { playerScheme } = useTheme();
  const { showToast } = useToast();

  const [lyrics, setLyrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState("synced"); // 'synced' | 'plain'
  const [fontScaleKey, setFontScaleKey] = useState("M");
  const [showSyncControls, setShowSyncControls] = useState(false);
  const [showMoreModal, setShowMoreModal] = useState(false);
  const [showFetchModal, setShowFetchModal] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [immersiveTempDisabled, setImmersiveTempDisabled] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);

  const lineRefs = useRef([]);
  const hideTimerRef = useRef(null);

  const syncOffsetMs = Number(
    (currentTrack?.id && prefs.lyricsSyncOffsets?.[currentTrack.id]) || 0
  );

  // Manage desktop keep-screen-on power inhibit while LyricsSheet open + toggle enabled
  useEffect(() => {
    if (open && prefs.lyricsKeepScreenOn && isPlaying) {
      wailsBridge.setKeepScreenOn(true);
    } else {
      wailsBridge.setKeepScreenOn(false);
    }
    return () => wailsBridge.setKeepScreenOn(false);
  }, [open, prefs.lyricsKeepScreenOn, isPlaying]);

  // Load lyrics whenever open/currentTrack changes
  useEffect(() => {
    if (!open || !currentTrack) return;
    let cancelled = false;
    setLoading(true);
    setLyrics(null);
    getLyricsForSong(currentTrack, prefs)
      .then((res) => {
        if (!cancelled) {
          setLyrics(res);
          setViewMode(res?.synced?.length ? "synced" : "plain");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, currentTrack?.id]);

  // Immersive auto-hide timer
  const resetChromeTimer = () => {
    setChromeVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (!prefs.immersiveLyricsEnabled || immersiveTempDisabled || showMoreModal || showFetchModal) {
      return;
    }
    hideTimerRef.current = setTimeout(() => {
      setChromeVisible(false);
    }, Number(prefs.immersiveLyricsTimeout || 4000));
  };

  useEffect(() => {
    if (open) resetChromeTimer();
    return () => hideTimerRef.current && clearTimeout(hideTimerRef.current);
  }, [open, prefs.immersiveLyricsEnabled, prefs.immersiveLyricsTimeout, immersiveTempDisabled, showMoreModal, showFetchModal]);

  const effectiveTimeMs = currentTime * 1000 + syncOffsetMs;

  const activeLineIndex = useMemo(() => {
    const lines = lyrics?.synced;
    if (!Array.isArray(lines) || lines.length === 0) return -1;
    let active = -1;
    for (let i = 0; i < lines.length; i++) {
      if (effectiveTimeMs >= lines[i].time) active = i;
      else break;
    }
    return active;
  }, [lyrics?.synced, effectiveTimeMs]);

  useEffect(() => {
    if (viewMode === "synced" && activeLineIndex >= 0 && lineRefs.current[activeLineIndex]) {
      lineRefs.current[activeLineIndex].scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeLineIndex, viewMode]);

  const fontScale = FONT_SCALES.find((f) => f.key === fontScaleKey)?.scale || 1.0;
  const alignment = prefs.lyricsAlignment || "center";
  const textAlignClass =
    alignment === "left" ? "text-left" : alignment === "right" ? "text-right" : "text-center";

  const hasTranslations = Boolean(lyrics?.synced?.some((l) => l.translation));
  const hasRomanizations = Boolean(lyrics?.synced?.some((l) => l.romanization));

  const handleSaveAsLrc = async () => {
    try {
      const saved = await saveLyricsToDiskAndFile(currentTrack, lyrics, true);
      if (saved) showToast(`Saved lyrics to ${saved}`, "success");
    } catch (err) {
      showToast(err.message || "Failed saving lyrics.", "error");
    }
  };

  const handleResetImported = async () => {
    await clearSongLyrics(currentTrack.id);
    setLyrics(null);
    setShowMoreModal(false);
    showToast("Cleared saved lyrics for this song.", "info");
  };

  const handleTranslateAi = async () => {
    setTranslating(true);
    try {
      const updated = await translateLyricsViaAi({
        lyrics,
        targetLang: "English",
        prefs,
      });
      await persistSongLyrics(currentTrack.id, updated, lyrics?.source || "ai");
      setLyrics(updated);
      await setPref("showLyricsTranslation", true);
      showToast("Lyrics translated with Vibes AI.", "success");
    } catch (err) {
      showToast(err.message || "Translation failed.", "error");
    } finally {
      setTranslating(false);
    }
  };

  const cycleFontScale = () => {
    const idx = FONT_SCALES.findIndex((f) => f.key === fontScaleKey);
    setFontScaleKey(FONT_SCALES[(idx + 1) % FONT_SCALES.length].key);
  };

  const bgColor = playerScheme?.primaryContainer || "#2A1F40";
  const fgColor = playerScheme?.onPrimaryContainer || "#F5D9FF";
  const accentColor = playerScheme?.primary || "#AB47BC";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", stiffness: 320, damping: 32 }}
          onMouseMove={resetChromeTimer}
          onClick={() => !chromeVisible && resetChromeTimer()}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden"
          style={{ backgroundColor: bgColor, color: fgColor }}
        >
          {/* Top Toolbar (auto-hides in Immersive Mode) */}
          <motion.header
            animate={{ opacity: chromeVisible ? 1 : 0, y: chromeVisible ? 0 : -16 }}
            className="px-6 pt-5 pb-3 flex items-center justify-between gap-4 z-20"
            style={{ pointerEvents: chromeVisible ? "auto" : "none" }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer hover:opacity-90"
                style={{ backgroundColor: "rgba(0,0,0,0.22)" }}
              >
                <ChevronDown size={20} />
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold truncate">{currentTrack?.title}</h2>
                <p className="text-xs truncate opacity-75">{currentTrack?.artist}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {lyrics?.synced?.length > 0 && (
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === "synced" ? "plain" : "synced"))}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: "rgba(0,0,0,0.25)" }}
                >
                  {viewMode === "synced" ? "Synced" : "Static"}
                </button>
              )}
              <button
                type="button"
                onClick={cycleFontScale}
                className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{ backgroundColor: "rgba(0,0,0,0.25)" }}
                title="Cycle lyrics text size"
              >
                Size: {fontScaleKey}
              </button>
              <button
                type="button"
                onClick={() => setShowFetchModal(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: "rgba(0,0,0,0.25)" }}
                title="Search / Import Lyrics"
              >
                <Search size={16} />
              </button>
              <button
                type="button"
                onClick={() => setShowMoreModal(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: "rgba(0,0,0,0.25)" }}
                title="Lyrics Options"
              >
                <MoreVertical size={17} />
              </button>
            </div>
          </motion.header>

          {/* Immersive Reveal Floating Chip when controls are hidden */}
          {!chromeVisible && (
            <button
              type="button"
              onClick={resetChromeTimer}
              className="fixed top-5 right-6 z-30 w-10 h-10 rounded-full flex items-center justify-center shadow-lg cursor-pointer opacity-75 hover:opacity-100"
              style={{ backgroundColor: "rgba(0,0,0,0.35)", color: fgColor }}
              title="Show Lyrics Controls"
            >
              <Eye size={17} />
            </button>
          )}

          {/* Lyrics Scroll Container (uses platform font for complete Unicode coverage) */}
          <div className="flex-1 overflow-y-auto px-8 sm:px-20 py-14 font-lyrics no-scrollbar">
            {loading ? (
              <div className="h-full flex items-center justify-center text-sm opacity-75">
                Loading lyrics...
              </div>
            ) : !lyrics || (!lyrics.synced?.length && !lyrics.plain?.length) ? (
              <div className="h-full flex flex-col items-center justify-center gap-4 text-center">
                <p className="text-lg font-bold opacity-80">No lyrics found for this track.</p>
                <button
                  type="button"
                  onClick={() => setShowFetchModal(true)}
                  className="px-6 py-3 rounded-full text-sm font-bold cursor-pointer shadow-lg"
                  style={{ backgroundColor: accentColor, color: "#FFFFFF" }}
                >
                  Search Online or Import .lrc / .ttml
                </button>
              </div>
            ) : viewMode === "synced" && lyrics.synced?.length ? (
              <div className={`max-w-3xl mx-auto space-y-6 py-24 ${textAlignClass}`}>
                {lyrics.synced.map((item, idx) => {
                  const isActive = idx === activeLineIndex;
                  const isPast = idx < activeLineIndex;
                  const blurInactive =
                    prefs.useAnimatedLyrics &&
                    prefs.animatedLyricsBlurEnabled &&
                    !isActive &&
                    Math.abs(idx - activeLineIndex) > 1;
                  const blurPx = blurInactive
                    ? Math.min(4, Number(prefs.animatedLyricsBlurStrength || 2))
                    : 0;

                  return (
                    <div
                      key={`${item.time}-${idx}`}
                      ref={(el) => (lineRefs.current[idx] = el)}
                      onClick={() => seek(Math.max(0, (item.time - syncOffsetMs) / 1000))}
                      style={{
                        fontSize: `${(isActive ? 1.85 : 1.45) * fontScale}rem`,
                        lineHeight: 1.32,
                        filter: blurPx > 0 ? `blur(${blurPx}px)` : "none",
                        opacity: isActive ? 1 : isPast ? 0.52 : 0.36,
                        transform: isActive && prefs.useAnimatedLyrics ? "scale(1.03)" : "scale(1)",
                      }}
                      className="cursor-pointer transition-all duration-300 font-bold"
                    >
                      {/* Word-by-word karaoke highlight if Enhanced LRC / TTML present */}
                      {Array.isArray(item.words) && item.words.length > 0 && isActive ? (
                        <span>
                          {item.words.map((w, wi) => {
                            const lit = effectiveTimeMs >= w.time;
                            return (
                              <span
                                key={wi}
                                style={{ opacity: lit ? 1 : 0.42 }}
                                className="transition-opacity duration-100"
                              >
                                {w.word}
                              </span>
                            );
                          })}
                        </span>
                      ) : (
                        <span>{item.line}</span>
                      )}

                      {prefs.showLyricsRomanization && item.romanization && (
                        <div className="text-sm font-medium mt-1.5 opacity-80">
                          {item.romanization}
                        </div>
                      )}
                      {prefs.showLyricsTranslation && item.translation && (
                        <div className="text-sm font-semibold mt-1 opacity-85 italic">
                          {item.translation}
                        </div>
                      )}
                    </div>
                  );
                })}
                {lyrics.areFromRemote && (
                  <div className="text-[11px] opacity-45 pt-6">Lyrics provided by LRCLIB</div>
                )}
              </div>
            ) : (
              <div className={`max-w-3xl mx-auto space-y-4 py-8 ${textAlignClass}`}>
                {(lyrics.plain || []).map((line, i) => (
                  <p
                    key={i}
                    style={{ fontSize: `${1.35 * fontScale}rem`, lineHeight: 1.5 }}
                    className="font-semibold opacity-90"
                  >
                    {line}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Sync Offset Bar & Bottom Playback Dock */}
          <motion.footer
            animate={{ opacity: chromeVisible ? 1 : 0, y: chromeVisible ? 0 : 20 }}
            className="px-6 sm:px-16 pb-6 pt-3 space-y-3 z-20"
            style={{ pointerEvents: chromeVisible ? "auto" : "none" }}
          >
            {showSyncControls && lyrics?.synced?.length > 0 && (
              <div
                className="max-w-xl mx-auto h-12 px-2 rounded-full flex items-center justify-between gap-2 shadow-xl"
                style={{ backgroundColor: "rgba(0,0,0,0.32)" }}
              >
                {[
                  ["-0.5s", -500],
                  ["-0.1s", -100],
                ].map(([label, delta]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setLyricsSyncOffset(currentTrack.id, syncOffsetMs + delta)}
                    className="flex-1 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: accentColor, color: "#FFFFFF" }}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setLyricsSyncOffset(currentTrack.id, 0)}
                  className="px-4 py-1.5 rounded-full text-xs font-mono font-bold cursor-pointer"
                  style={{
                    backgroundColor: syncOffsetMs !== 0 ? accentColor : "transparent",
                    color: syncOffsetMs !== 0 ? "#FFFFFF" : fgColor,
                  }}
                >
                  {syncOffsetMs === 0 ? "0.0s" : `${(syncOffsetMs / 1000).toFixed(1)}s`}
                </button>
                {[
                  ["+0.1s", 100],
                  ["+0.5s", 500],
                ].map(([label, delta]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setLyricsSyncOffset(currentTrack.id, syncOffsetMs + delta)}
                    className="flex-1 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: accentColor, color: "#FFFFFF" }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="max-w-2xl mx-auto space-y-1.5">
              <WavySlider
                value={currentTime}
                max={duration || 100}
                isPlaying={isPlaying}
                activeColor={fgColor}
                onSeek={seek}
              />
              <div className="flex justify-between text-[11px] font-mono opacity-75">
                <span>{formatDuration(currentTime * 1000)}</span>
                <span>{formatDuration(duration * 1000)}</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={prevTrack}
                className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: "rgba(0,0,0,0.22)" }}
              >
                <SkipBack size={20} />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="w-16 h-14 rounded-3xl flex items-center justify-center shadow-xl cursor-pointer transition-transform active:scale-95"
                style={{ backgroundColor: fgColor, color: bgColor }}
              >
                {isPlaying ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={() => nextTrack()}
                className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: "rgba(0,0,0,0.22)" }}
              >
                <SkipForward size={20} />
              </button>
            </div>
          </motion.footer>

          {/* LyricsMoreBottomSheet equivalent */}
          <M3Modal
            open={showMoreModal}
            onClose={() => setShowMoreModal(false)}
            title="Lyrics Options"
            maxWidth="max-w-md"
          >
            <div className="p-5 space-y-4">
              {/* Alignment */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">Text Alignment</span>
                <div className="flex gap-1.5">
                  {[
                    ["left", AlignLeft],
                    ["center", AlignCenter],
                    ["right", AlignRight],
                  ].map(([key, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPref("lyricsAlignment", key)}
                      className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
                      style={{
                        backgroundColor:
                          alignment === key
                            ? "var(--m3-primary)"
                            : "var(--m3-surface-container-high)",
                        color: alignment === key ? "var(--m3-on-primary)" : "var(--m3-on-surface)",
                      }}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                </div>
              </div>

              {lyrics?.synced?.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold flex items-center gap-2">
                    <SlidersHorizontal size={16} /> Sync Offset Controls
                  </span>
                  <M3Switch checked={showSyncControls} onChange={setShowSyncControls} />
                </div>
              )}

              {hasRomanizations && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold flex items-center gap-2">
                    <Languages size={16} /> Show Romanization
                  </span>
                  <M3Switch
                    checked={Boolean(prefs.showLyricsRomanization)}
                    onChange={(v) => setPref("showLyricsRomanization", v)}
                  />
                </div>
              )}

              {hasTranslations && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold flex items-center gap-2">
                    <Languages size={16} /> Show Translation
                  </span>
                  <M3Switch
                    checked={Boolean(prefs.showLyricsTranslation)}
                    onChange={(v) => setPref("showLyricsTranslation", v)}
                  />
                </div>
              )}

              {prefs.immersiveLyricsEnabled && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Pause Immersive Auto-Hide</span>
                  <M3Switch checked={immersiveTempDisabled} onChange={setImmersiveTempDisabled} />
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold flex items-center gap-2">
                  <Sun size={16} /> Keep Screen Awake
                </span>
                <M3Switch
                  checked={Boolean(prefs.lyricsKeepScreenOn)}
                  onChange={(v) => setPref("lyricsKeepScreenOn", v)}
                />
              </div>

              <div className="h-px" style={{ backgroundColor: "var(--m3-outline-variant)" }} />

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={!lyrics}
                  onClick={handleSaveAsLrc}
                  className="px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2.5 hover:bg-white/5 cursor-pointer disabled:opacity-45"
                >
                  <Save size={16} style={{ color: "var(--m3-primary)" }} />
                  Save Lyrics to .lrc &amp; File Tags
                </button>
                <button
                  type="button"
                  disabled={!lyrics || translating}
                  onClick={handleTranslateAi}
                  className="px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2.5 hover:bg-white/5 cursor-pointer disabled:opacity-45"
                >
                  <Sparkles size={16} style={{ color: "var(--m3-tertiary)" }} />
                  {translating ? "Translating via AI..." : "Translate Lyrics via Vibes AI"}
                </button>
                <button
                  type="button"
                  onClick={handleResetImported}
                  className="px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2.5 hover:bg-red-500/15 text-red-400 cursor-pointer"
                >
                  <Trash2 size={16} /> Reset Saved Lyrics for Song
                </button>
              </div>

              {/* Bottom Toggle Row */}
              <div
                className="p-2 rounded-full flex items-center justify-around gap-2"
                style={{ backgroundColor: "var(--m3-surface-container-low)" }}
              >
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className="flex-1 py-2 rounded-full flex justify-center cursor-pointer"
                  style={{
                    backgroundColor: shuffle ? "var(--m3-primary)" : "transparent",
                    color: shuffle ? "var(--m3-on-primary)" : "inherit",
                  }}
                >
                  <Shuffle size={17} />
                </button>
                <button
                  type="button"
                  onClick={toggleRepeat}
                  className="flex-1 py-2 rounded-full flex justify-center cursor-pointer"
                  style={{
                    backgroundColor: repeat !== 0 ? "var(--m3-secondary)" : "transparent",
                    color: repeat !== 0 ? "var(--m3-on-secondary)" : "inherit",
                  }}
                >
                  {repeat === 1 ? <Repeat1 size={17} /> : <Repeat size={17} />}
                </button>
                <button
                  type="button"
                  onClick={toggleCurrentFavorite}
                  className="flex-1 py-2 rounded-full flex justify-center cursor-pointer"
                  style={{
                    color: currentTrack?.is_liked ? "#F06292" : "inherit",
                  }}
                >
                  <Heart size={17} fill={currentTrack?.is_liked ? "currentColor" : "none"} />
                </button>
              </div>
            </div>
          </M3Modal>

          <FetchLyricsDialog
            open={showFetchModal}
            onClose={() => setShowFetchModal(false)}
            song={currentTrack}
            onLyricsLoaded={(res) => {
              setLyrics(res);
              setViewMode(res?.synced?.length ? "synced" : "plain");
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
