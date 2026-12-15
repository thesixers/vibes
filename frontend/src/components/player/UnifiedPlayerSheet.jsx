import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  Cloud,
  FileText,
  Heart,
  ListMusic,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { usePlayer } from "../../context/PlayerContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useTheme } from "../../context/ThemeContext";
import { CAROUSEL_STYLES } from "../../data/preferencesSchema";
import { formatAudioMetaLabel, formatDuration, resolveTrackArtworkUrl } from "../../data/utils";
import { M3Modal, M3Slider, SmartArtwork, WavySlider } from "../m3/M3Primitives";
import QueueSheet from "./QueueSheet";
import TimerOptionsSheet from "./TimerOptionsSheet";
import LyricsSheet from "./LyricsSheet";
import SongInfoBottomSheet from "../SongInfoBottomSheet";
import EditSongSheet from "../EditSongSheet";
import AddtoPlayList from "../AddtoPlayList";

export default function UnifiedPlayerSheet() {
  const navigate = useNavigate();
  const {
    currentTrack,
    queue,
    currentIndex,
    isPlaying,
    isPreparing,
    duration,
    currentTime,
    volume,
    isMuted,
    shuffle,
    repeat,
    isFullPlayerOpen,
    setIsFullPlayerOpen,
    dismissedSnapshot,
    undoDismissQueue,
    clearDismissedSnapshot,
    togglePlay,
    seek,
    nextTrack,
    prevTrack,
    setVolume,
    toggleMute,
    toggleShuffle,
    toggleRepeat,
    toggleCurrentFavorite,
    clearQueue,
    sleepTimerMode,
  } = usePlayer();
  const { prefs } = usePreferences();
  const { playerScheme, lavaColors } = useTheme();

  const [showQueue, setShowQueue] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [showEditSong, setShowEditSong] = useState(false);
  const [showAddPlaylist, setShowAddPlaylist] = useState(false);
  const [showArtistPicker, setShowArtistPicker] = useState(false);

  const carouselItems = useMemo(() => {
    if (!currentTrack) return { prev: null, curr: currentTrack, next: null };
    if (queue.length === 0 || currentIndex < 0) return { prev: null, curr: currentTrack, next: null };
    return {
      prev: currentIndex > 0 ? queue[currentIndex - 1] : null,
      curr: currentTrack,
      next: currentIndex + 1 < queue.length ? queue[currentIndex + 1] : null,
    };
  }, [queue, currentIndex, currentTrack]);

  const artistNamesList = useMemo(() => {
    if (!currentTrack?.artist) return [];
    return String(currentTrack.artist)
      .split(",")
      .map((s, idx) => ({
        name: s.trim(),
        id: currentTrack.artist_ids?.[idx] || currentTrack.artist_ids?.[0] || "",
      }))
      .filter((a) => a.name);
  }, [currentTrack]);

  const handleArtistClick = () => {
    if (artistNamesList.length > 1) {
      setShowArtistPicker(true);
    } else if (artistNamesList[0]?.id) {
      setIsFullPlayerOpen(false);
      navigate(`/artist/${encodeURIComponent(artistNamesList[0].id)}`);
    }
  };

  const handleAlbumClick = () => {
    if (!currentTrack?.album_id) return;
    setIsFullPlayerOpen(false);
    navigate(`/album/${encodeURIComponent(currentTrack.album_id)}`);
  };

  const artUrl = resolveTrackArtworkUrl(currentTrack);
  const metaBadge = prefs.showPlayerFileInfo ? formatAudioMetaLabel(currentTrack) : null;
  const isCloudTrack = currentTrack?.source_type === "cloud" && !currentTrack?.file_path;

  return (
    <>
      {/* Dismiss Undo Bar (matching DismissUndoBar.kt) */}
      <AnimatePresence>
        {!currentTrack && dismissedSnapshot && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className="fixed left-1/2 -translate-x-1/2 z-30 px-5 py-3 rounded-full shadow-2xl border flex items-center gap-4 bottom-6"
            style={{
              backgroundColor: "var(--m3-surface-container-highest)",
              borderColor: "var(--m3-outline-variant)",
              color: "var(--m3-on-surface)",
            }}
          >
            <span className="text-xs font-semibold">Queue dismissed</span>
            <button
              type="button"
              onClick={undoDismissQueue}
              className="text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{ color: "var(--m3-primary)" }}
            >
              <RotateCcw size={13} /> Undo
            </button>
            <button
              type="button"
              onClick={clearDismissedSnapshot}
              className="opacity-65 hover:opacity-100 cursor-pointer"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FLOATING MINI PLAYER (64px pill floating cleanly near bottom edge) */}
      <AnimatePresence>
        {currentTrack && !isFullPlayerOpen && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className="fixed left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-2xl bottom-4"
          >
            <div
              onClick={() => setIsFullPlayerOpen(true)}
              style={{
                backgroundColor: playerScheme?.primaryContainer || "var(--m3-primary-container)",
                color: playerScheme?.onPrimaryContainer || "var(--m3-on-primary-container)",
              }}
              className="h-16 px-3 rounded-full shadow-2xl border border-white/10 flex items-center justify-between gap-3 cursor-pointer backdrop-blur-xl transition-transform hover:scale-[1.006]"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <SmartArtwork
                  src={artUrl}
                  alt={currentTrack.title}
                  className="w-11 h-11 shadow-md"
                  rounded="rounded-full"
                  iconSize={18}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold truncate">{currentTrack.title}</div>
                  <div className="text-xs truncate opacity-80">
                    {isPreparing ? "Preparing playback..." : currentTrack.artist || "Unknown Artist"}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center gap-1.5 flex-shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={prevTrack}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/15 cursor-pointer"
                  aria-label="Previous"
                >
                  <SkipBack size={17} />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-11 h-11 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: playerScheme?.primary || "var(--m3-primary)",
                    color: playerScheme?.onPrimary || "var(--m3-on-primary)",
                  }}
                  aria-label={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? (
                    <Pause size={19} fill="currentColor" />
                  ) : (
                    <Play size={19} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => nextTrack()}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/15 cursor-pointer"
                  aria-label="Next"
                >
                  <SkipForward size={17} />
                </button>
                <button
                  type="button"
                  onClick={clearQueue}
                  className="w-8 h-8 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/15 cursor-pointer"
                  title="Dismiss Queue"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EXPANDED FULL PLAYER (Mobile-mirrored + responsive desktop widescreen layout) */}
      <AnimatePresence>
        {currentTrack && isFullPlayerOpen && (
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            onClick={() => prefs.tapBackgroundClosesPlayer && setIsFullPlayerOpen(false)}
            className="fixed inset-0 z-40 flex flex-col overflow-hidden"
            style={{
              backgroundColor: playerScheme?.background || "#1E1234",
              color: playerScheme?.onSurface || "#F4EDFF",
            }}
          >
            {/* Atmospheric Reactive Lava Lamp Background */}
            {!prefs.disableBlurAllOver && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-45">
                <div
                  className="absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full blur-[120px]"
                  style={{ backgroundColor: lavaColors[0] }}
                />
                <div
                  className="absolute top-1/3 right-[-120px] w-[420px] h-[420px] rounded-full blur-[130px]"
                  style={{ backgroundColor: lavaColors[1] }}
                />
                <div
                  className="absolute -bottom-36 left-1/3 w-[440px] h-[440px] rounded-full blur-[130px]"
                  style={{ backgroundColor: lavaColors[2] }}
                />
              </div>
            )}

            {/* Top Header */}
            <header
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 px-6 sm:px-10 pt-5 pb-3 flex items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => setIsFullPlayerOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: playerScheme?.surfaceContainerHigh || "var(--m3-surface-container-high)",
                  color: playerScheme?.onSurface,
                }}
              >
                <ChevronDown size={20} />
              </button>

              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-widest opacity-80">
                  Now Playing
                </span>
                {isCloudTrack && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1"
                    style={{
                      backgroundColor: playerScheme?.primaryContainer,
                      color: playerScheme?.onPrimaryContainer,
                    }}
                  >
                    <Cloud size={11} /> Vibes Cloud
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFullPlayerOpen(false);
                    navigate("/device-capabilities");
                  }}
                  className="hidden sm:flex px-3 py-1.5 rounded-full text-xs font-bold items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: playerScheme?.surfaceContainerHigh,
                    color: playerScheme?.onSurface,
                  }}
                >
                  Desktop Audio
                </button>
                <button
                  type="button"
                  onClick={() => setShowTimer(true)}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                  style={{
                    backgroundColor: sleepTimerMode
                      ? playerScheme?.tertiaryContainer
                      : playerScheme?.surfaceContainerHigh,
                    color: sleepTimerMode
                      ? playerScheme?.onTertiaryContainer
                      : playerScheme?.onSurface,
                  }}
                  title="Sleep Timer"
                >
                  <Moon size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowQueue(true)}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: playerScheme?.surfaceContainerHigh }}
                  title="Playback Queue"
                >
                  <ListMusic size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInfoSheet(true)}
                  className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                  style={{ backgroundColor: playerScheme?.surfaceContainerHigh }}
                  title="Track Info & Options"
                >
                  <MoreHorizontal size={18} />
                </button>
              </div>
            </header>

            {/* Body: Responsive Two-Column Desktop Split / Portrait Stack */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 flex-1 overflow-y-auto px-6 sm:px-12 pb-8 flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-16 max-w-6xl mx-auto w-full"
            >
              {/* Left Column: Parallax Carousel Artwork */}
              <div className="flex flex-col items-center justify-center w-full max-w-md flex-shrink-0">
                <div className="relative flex items-center justify-center w-full h-72 sm:h-96 gap-4">
                  {prefs.carouselStyle !== CAROUSEL_STYLES.NO_PEEK && carouselItems.prev && (
                    <button
                      type="button"
                      onClick={prevTrack}
                      className="hidden sm:block w-20 h-60 opacity-45 hover:opacity-75 transition-all cursor-pointer flex-shrink-0"
                    >
                      <SmartArtwork
                        src={resolveTrackArtworkUrl(carouselItems.prev)}
                        className="w-full h-full shadow-lg"
                        rounded="rounded-3xl"
                      />
                    </button>
                  )}

                  <div
                    onClick={handleAlbumClick}
                    className="w-72 h-72 sm:w-88 sm:h-88 shadow-2xl cursor-pointer transition-transform hover:scale-[1.015] flex-shrink-0"
                  >
                    <SmartArtwork
                      src={artUrl}
                      alt={currentTrack.title}
                      className="w-full h-full"
                      rounded="rounded-[34px]"
                      iconSize={64}
                    />
                  </div>

                  {(prefs.carouselStyle === CAROUSEL_STYLES.ONE_PEEK ||
                    prefs.carouselStyle === CAROUSEL_STYLES.TWO_PEEK) &&
                    carouselItems.next && (
                      <button
                        type="button"
                        onClick={() => nextTrack()}
                        className="hidden sm:block w-20 h-60 opacity-45 hover:opacity-75 transition-all cursor-pointer flex-shrink-0"
                      >
                        <SmartArtwork
                          src={resolveTrackArtworkUrl(carouselItems.next)}
                          className="w-full h-full shadow-lg"
                          rounded="rounded-3xl"
                        />
                      </button>
                    )}
                </div>

                {metaBadge && (
                  <span
                    className="mt-4 px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wide"
                    style={{
                      backgroundColor: playerScheme?.surfaceContainerHigh,
                      color: playerScheme?.onSurfaceVariant,
                    }}
                  >
                    {metaBadge}
                  </span>
                )}
              </div>

              {/* Right Column: Metadata, Lyrics CTA, Wavy Scrubber, Playback Controls, Toggle Capsule */}
              <div className="w-full max-w-md space-y-6">
                {/* Title + Artist + Lyrics Pill */}
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-2xl sm:text-3xl font-extrabold truncate font-display-expressive">
                      {currentTrack.title}
                    </h2>
                    <button
                      type="button"
                      onClick={handleArtistClick}
                      className="text-sm sm:text-base font-semibold truncate opacity-80 hover:opacity-100 hover:underline cursor-pointer block text-left max-w-full"
                    >
                      {currentTrack.artist || "Unknown Artist"}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowLyrics(true)}
                    className="h-12 px-4 rounded-2xl flex items-center gap-2 text-xs font-bold flex-shrink-0 cursor-pointer shadow-md"
                    style={{
                      backgroundColor: playerScheme?.primaryContainer,
                      color: playerScheme?.onPrimaryContainer,
                    }}
                  >
                    <FileText size={16} /> Lyrics
                  </button>
                </div>

                {/* Wavy Progress Bar */}
                <div className="space-y-1.5">
                  <WavySlider
                    value={currentTime}
                    max={duration || 100}
                    isPlaying={isPlaying}
                    activeColor={playerScheme?.primary || "#AB47BC"}
                    trackColor="rgba(255,255,255,0.18)"
                    onSeek={seek}
                  />
                  <div className="flex justify-between text-xs font-mono opacity-75">
                    <span>{formatDuration(currentTime * 1000)}</span>
                    <span>{formatDuration(duration * 1000)}</span>
                  </div>
                </div>

                {/* Expressive Morphing Playback Controls */}
                <div className="flex items-center justify-center gap-5">
                  <button
                    type="button"
                    onClick={prevTrack}
                    className="w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    style={{
                      backgroundColor: playerScheme?.surfaceContainerHigh,
                      color: playerScheme?.onSurface,
                    }}
                  >
                    <SkipBack size={22} />
                  </button>

                  <motion.button
                    type="button"
                    onClick={togglePlay}
                    animate={{
                      borderRadius: isPlaying ? "24px" : "9999px",
                      width: isPlaying ? 92 : 76,
                    }}
                    transition={{ type: "spring", stiffness: 360, damping: 24 }}
                    className="h-[72px] flex items-center justify-center shadow-2xl cursor-pointer"
                    style={{
                      backgroundColor: playerScheme?.primary,
                      color: playerScheme?.onPrimary,
                    }}
                  >
                    {isPlaying ? (
                      <Pause size={30} fill="currentColor" />
                    ) : (
                      <Play size={30} fill="currentColor" className="ml-0.5" />
                    )}
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => nextTrack()}
                    className="w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    style={{
                      backgroundColor: playerScheme?.surfaceContainerHigh,
                      color: playerScheme?.onSurface,
                    }}
                  >
                    <SkipForward size={22} />
                  </button>
                </div>

                {/* BottomToggleRow Capsule (Shuffle, Repeat, Favorite) */}
                <div
                  className="p-2 rounded-full flex items-center gap-2 shadow-lg"
                  style={{ backgroundColor: playerScheme?.surfaceContainer }}
                >
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    className="flex-1 py-3 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor: shuffle
                        ? playerScheme?.primary
                        : playerScheme?.surfaceContainerHighest,
                      color: shuffle
                        ? playerScheme?.onPrimary
                        : playerScheme?.onSurfaceVariant,
                    }}
                    title="Shuffle"
                  >
                    <Shuffle size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={toggleRepeat}
                    className="flex-1 py-3 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor:
                        repeat !== 0
                          ? playerScheme?.secondary
                          : playerScheme?.surfaceContainerHighest,
                      color:
                        repeat !== 0
                          ? playerScheme?.onSecondary
                          : playerScheme?.onSurfaceVariant,
                    }}
                    title="Repeat"
                  >
                    {repeat === 1 ? <Repeat1 size={18} /> : <Repeat size={18} />}
                  </button>

                  <button
                    type="button"
                    onClick={toggleCurrentFavorite}
                    className="flex-1 py-3 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                    style={{
                      backgroundColor: currentTrack.is_liked
                        ? playerScheme?.tertiary
                        : playerScheme?.surfaceContainerHighest,
                      color: currentTrack.is_liked
                        ? playerScheme?.onTertiary
                        : playerScheme?.onSurfaceVariant,
                    }}
                    title="Favorite"
                  >
                    <Heart size={18} fill={currentTrack.is_liked ? "currentColor" : "none"} />
                  </button>
                </div>

                {/* Desktop Volume & Equalizer Quick Strip */}
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                  >
                    {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
                  </button>
                  <M3Slider
                    value={Math.round((isMuted ? 0 : volume) * 100)}
                    min={0}
                    max={100}
                    onChange={(v) => setVolume(v / 100)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullPlayerOpen(false);
                      navigate("/equalizer");
                    }}
                    className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                    title="Equalizer"
                  >
                    <Sliders size={16} />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals & Sub-Sheets */}
      <QueueSheet
        open={showQueue}
        onClose={() => setShowQueue(false)}
        onOpenTimer={() => setShowTimer(true)}
      />
      <TimerOptionsSheet open={showTimer} onClose={() => setShowTimer(false)} />
      <LyricsSheet open={showLyrics} onClose={() => setShowLyrics(false)} />

      <SongInfoBottomSheet
        open={showInfoSheet}
        onClose={() => setShowInfoSheet(false)}
        song={currentTrack}
        onAddToPlaylist={() => setShowAddPlaylist(true)}
        onEditMetadata={() => setShowEditSong(true)}
      />

      <EditSongSheet
        open={showEditSong}
        onClose={() => setShowEditSong(false)}
        song={currentTrack}
      />

      {showAddPlaylist && currentTrack && (
        <AddtoPlayList
          songId={currentTrack.id}
          onClose={() => setShowAddPlaylist(false)}
        />
      )}

      {/* Multi-Artist Picker Sheet */}
      <M3Modal
        open={showArtistPicker}
        onClose={() => setShowArtistPicker(false)}
        title="Select Artist"
        maxWidth="max-w-sm"
      >
        <div className="p-4 space-y-2">
          {artistNamesList.map((a, idx) => (
            <button
              key={`${a.id}-${idx}`}
              type="button"
              onClick={() => {
                setShowArtistPicker(false);
                setIsFullPlayerOpen(false);
                if (a.id) navigate(`/artist/${encodeURIComponent(a.id)}`);
              }}
              className="w-full px-4 py-3 rounded-2xl text-left text-sm font-bold hover:bg-white/5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-low)" }}
            >
              {a.name}
            </button>
          ))}
        </div>
      </M3Modal>
    </>
  );
}
