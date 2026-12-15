import React, { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  Disc3,
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import {
  formatDuration,
  getCloudStreamUrl,
  getLocalAudioUrl,
  hasAudioFormatBrowserSupport,
  resolveTrackArtworkUrl,
} from "../data/utils";
import { ExpressiveTopBar, M3Modal, M3Slider, SmartArtwork } from "../components/m3/M3Primitives";

function buildPlayableUrl(song, serverUrl) {
  if (!song) return "";
  if (song.raw_path) {
    const ext = song.raw_path.split(".").pop()?.toLowerCase() || "";
    const needsTranscode = !hasAudioFormatBrowserSupport(ext);
    return getLocalAudioUrl(song.raw_path, needsTranscode ? "mp3" : "");
  }
  const sid = song.spotify_id || song.id;
  return sid ? getCloudStreamUrl(sid, serverUrl) : "";
}

export default function MashupScreen() {
  const navigate = useNavigate();
  const { prefs } = usePreferences();
  const { showToast } = useToast();

  const songs = useLiveQuery(() => db.songs.filter((s) => s.source_type !== "unresolved").toArray(), []) || [];

  const deckARef = useRef(null);
  const deckBRef = useRef(null);

  const [crossfade, setCrossfade] = useState(0); // -1 Deck A .. +1 Deck B
  const [pickerDeck, setPickerDeck] = useState(null); // 'A' | 'B' | null
  const [pickerSearch, setPickerSearch] = useState("");

  const [deckA, setDeckA] = useState({
    song: null,
    isPlaying: false,
    pos: 0,
    dur: 0,
    volume: 1,
    speed: 1,
  });
  const [deckB, setDeckB] = useState({
    song: null,
    isPlaying: false,
    pos: 0,
    dur: 0,
    volume: 1,
    speed: 1,
  });

  // Setup dual HTML5 decks directly (native WebKitGTK-safe output)
  useEffect(() => {
    const elA = new Audio();
    const elB = new Audio();
    elA.preload = "auto";
    elB.preload = "auto";
    deckARef.current = elA;
    deckBRef.current = elB;

    const bindEvents = (el, setter) => {
      const onTime = () =>
        setter((prev) => ({
          ...prev,
          pos: el.currentTime || 0,
          dur: Number.isFinite(el.duration) ? el.duration : prev.dur,
        }));
      const onEnd = () => setter((prev) => ({ ...prev, isPlaying: false }));
      el.addEventListener("timeupdate", onTime);
      el.addEventListener("loadedmetadata", onTime);
      el.addEventListener("ended", onEnd);
      return () => {
        el.removeEventListener("timeupdate", onTime);
        el.removeEventListener("loadedmetadata", onTime);
        el.removeEventListener("ended", onEnd);
      };
    };

    const offA = bindEvents(elA, setDeckA);
    const offB = bindEvents(elB, setDeckB);

    return () => {
      offA();
      offB();
      elA.pause();
      elB.pause();
    };
  }, []);

  // Sync equal-power crossfade + per-deck volume + playback rate
  useEffect(() => {
    const t = (crossfade + 1) / 2; // 0 -> A, 1 -> B
    const xfA = Math.cos((t * Math.PI) / 2);
    const xfB = Math.sin((t * Math.PI) / 2);

    const effectiveA = Math.max(0, Math.min(1, xfA * deckA.volume));
    const effectiveB = Math.max(0, Math.min(1, xfB * deckB.volume));

    if (deckARef.current) {
      deckARef.current.muted = false;
      deckARef.current.volume = effectiveA;
      deckARef.current.playbackRate = deckA.speed;
    }
    if (deckBRef.current) {
      deckBRef.current.muted = false;
      deckBRef.current.volume = effectiveB;
      deckBRef.current.playbackRate = deckB.speed;
    }
  }, [crossfade, deckA.volume, deckA.speed, deckB.volume, deckB.speed]);

  const loadSongOnDeck = (which, song) => {
    const url = buildPlayableUrl(song, prefs.vibesServerUrl);
    if (!url) {
      showToast("Track URL unavailable.", "error");
      return;
    }
    const el = which === "A" ? deckARef.current : deckBRef.current;
    const setter = which === "A" ? setDeckA : setDeckB;
    el.pause();
    el.src = url;
    el.load();
    setter((prev) => ({
      ...prev,
      song,
      isPlaying: false,
      pos: 0,
      dur: (song.duration || 0) / 1000,
    }));
    setPickerDeck(null);
  };

  const toggleDeckPlay = async (which) => {
    const el = which === "A" ? deckARef.current : deckBRef.current;
    const state = which === "A" ? deckA : deckB;
    const setter = which === "A" ? setDeckA : setDeckB;
    if (!state.song) {
      setPickerDeck(which);
      return;
    }
    if (state.isPlaying) {
      el.pause();
      setter((p) => ({ ...p, isPlaying: false }));
    } else {
      await el.play().catch((err) => showToast(`Play failed: ${err?.message || err}`, "error"));
      setter((p) => ({ ...p, isPlaying: true }));
    }
  };

  const nudgeDeck = (which, deltaSec) => {
    const el = which === "A" ? deckARef.current : deckBRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, (el.currentTime || 0) + deltaSec);
  };

  const seekDeck = (which, sec) => {
    const el = which === "A" ? deckARef.current : deckBRef.current;
    if (!el) return;
    el.currentTime = sec;
  };

  const renderDeck = (label, state, setter, accentVar) => (
    <section
      className="rounded-[28px] p-5 border space-y-4 flex flex-col justify-between"
      style={{
        backgroundColor: "var(--m3-surface-container-low)",
        borderColor: state.isPlaying ? accentVar : "var(--m3-outline-variant)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider"
          style={{ backgroundColor: accentVar, color: "var(--m3-on-primary)" }}
        >
          Deck {label}
        </span>
        <button
          type="button"
          onClick={() => setPickerDeck(label)}
          className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer"
          style={{
            backgroundColor: "var(--m3-surface-container-high)",
            color: "var(--m3-on-surface)",
          }}
        >
          {state.song ? "Swap Track" : "Choose Track"}
        </button>
      </div>

      {/* Track Header */}
      <div className="flex items-center gap-4">
        <SmartArtwork
          src={state.song ? resolveTrackArtworkUrl(state.song) : null}
          alt={state.song?.title || `Deck ${label}`}
          className={`w-20 h-20 shadow-lg ${state.isPlaying ? "animate-[spin_9s_linear_infinite]" : ""}`}
          rounded="rounded-full"
          iconSize={28}
        />
        <div className="flex-1 min-w-0">
          <div className="font-extrabold text-lg truncate font-display-expressive">
            {state.song?.title || `Load a track on Deck ${label}`}
          </div>
          <div className="text-xs opacity-70 truncate">
            {state.song?.artist || "Supports MP3, FLAC, WAV, OGG, and Cloud streams"}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={() => toggleDeckPlay(label)}
              className="px-4 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: accentVar, color: "var(--m3-on-primary)" }}
            >
              {state.isPlaying ? <Pause size={13} /> : <Play size={13} fill="currentColor" />}
              {state.isPlaying ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={() => nudgeDeck(label, -0.1)}
              className="px-2.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              title="Nudge backward 100ms"
            >
              -100ms
            </button>
            <button
              type="button"
              onClick={() => nudgeDeck(label, 0.1)}
              className="px-2.5 py-1.5 rounded-full text-[11px] font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              title="Nudge forward 100ms"
            >
              +100ms
            </button>
          </div>
        </div>
      </div>

      {/* Scrub Progress */}
      <div className="space-y-1">
        <M3Slider
          value={state.pos}
          min={0}
          max={Math.max(1, state.dur)}
          step={0.1}
          disabled={!state.song}
          onChange={(v) => seekDeck(label, v)}
        />
        <div className="flex justify-between text-[11px] font-mono opacity-65">
          <span>{formatDuration(state.pos * 1000)}</span>
          <span>{formatDuration(state.dur * 1000)}</span>
        </div>
      </div>

      {/* Volume & Speed */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t" style={{ borderColor: "var(--m3-outline-variant)" }}>
        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span className="flex items-center gap-1">
              <Volume2 size={13} /> Deck Volume
            </span>
            <span>{Math.round(state.volume * 100)}%</span>
          </div>
          <M3Slider
            value={state.volume}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setter((p) => ({ ...p, volume: v }))}
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-semibold">
            <span>Tempo / Speed</span>
            <button
              type="button"
              onClick={() => setter((p) => ({ ...p, speed: 1 }))}
              className="flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
              style={{ color: accentVar }}
            >
              {state.speed.toFixed(2)}x
              <RotateCcw size={11} />
            </button>
          </div>
          <M3Slider
            value={state.speed}
            min={0.5}
            max={2}
            step={0.05}
            onChange={(v) => setter((p) => ({ ...p, speed: v }))}
          />
        </div>
      </div>
    </section>
  );

  const pickerList = songs
    .filter((s) => {
      if (!pickerSearch.trim()) return true;
      const q = pickerSearch.toLowerCase();
      return (
        (s.title || "").toLowerCase().includes(q) ||
        (s.artist || "").toLowerCase().includes(q)
      );
    })
    .slice(0, 60);

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="DJ Space"
        subtitle="Dual-deck live mashup & beatmatching mixer"
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={async () => {
              if (deckA.song && !deckA.isPlaying) await toggleDeckPlay("A");
              if (deckB.song && !deckB.isPlaying) await toggleDeckPlay("B");
            }}
            className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
          >
            <Disc3 size={14} />
            Sync Start Both
          </button>
        }
      />

      <div className="max-w-5xl mx-auto px-5 pt-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {renderDeck("A", deckA, setDeckA, "var(--m3-primary)")}
          {renderDeck("B", deckB, setDeckB, "var(--m3-tertiary)")}
        </div>

        {/* Center Crossfader */}
        <section
          className="rounded-3xl p-5 border space-y-3"
          style={{
            backgroundColor: "var(--m3-surface-container)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span style={{ color: "var(--m3-primary)" }}>DECK A</span>
            <button
              type="button"
              onClick={() => setCrossfade(0)}
              className="px-3 py-1 rounded-full cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Center ({crossfade.toFixed(2)})
            </button>
            <span style={{ color: "var(--m3-tertiary)" }}>DECK B</span>
          </div>
          <M3Slider
            value={crossfade}
            min={-1}
            max={1}
            step={0.02}
            onChange={(v) => setCrossfade(v)}
          />
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCrossfade(-1)}
              className="px-3 py-1 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Cut A
            </button>
            <button
              type="button"
              onClick={() => setCrossfade((v) => -v)}
              className="px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              <ArrowLeftRight size={13} />
              Flip Fader
            </button>
            <button
              type="button"
              onClick={() => setCrossfade(1)}
              className="px-3 py-1 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Cut B
            </button>
          </div>
        </section>
      </div>

      {/* Deck Track Picker */}
      <M3Modal
        open={Boolean(pickerDeck)}
        onClose={() => setPickerDeck(null)}
        title={`Load Track into Deck ${pickerDeck || ""}`}
      >
        <div className="p-5 space-y-3">
          <input
            type="text"
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
            placeholder="Filter songs by title or artist..."
            className="w-full px-4 py-2 rounded-full text-sm outline-none border"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          />
          <div className="max-h-72 overflow-y-auto space-y-1">
            {pickerList.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => loadSongOnDeck(pickerDeck, s)}
                className="w-full px-3 py-2 rounded-xl flex items-center gap-3 hover:bg-white/5 text-left cursor-pointer"
              >
                <SmartArtwork src={resolveTrackArtworkUrl(s)} alt={s.title} className="w-9 h-9" rounded="rounded-lg" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold truncate">{s.title}</div>
                  <div className="text-xs opacity-65 truncate">{s.artist}</div>
                </div>
                <Music size={14} className="opacity-50" />
              </button>
            ))}
          </div>
        </div>
      </M3Modal>
    </div>
  );
}
