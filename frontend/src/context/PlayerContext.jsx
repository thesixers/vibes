import { createContext, useContext, useState, useRef, useEffect, useCallback } from "react";
import { db } from "../data/db";
import { toggleFavoriteSong } from "../data/db_utils";
import {
  EQUALIZER_NUMERIC_HZ,
  EQUALIZER_PRESETS,
  TRANSITION_MODES,
} from "../data/preferencesSchema";
import {
  getCloudStreamUrl,
  getLocalAudioUrl,
  hasAudioFormatBrowserSupport,
  normalizeServerUrl,
  resolveTrackArtworkUrl,
} from "../data/utils";
import { dbToLinearGain, evaluateTransitionGains } from "../audio/transitionMath";
import { usePreferences } from "./PreferencesContext";
import { useToast } from "./ToastContext";
import { wailsBridge } from "../data/wailsBridge";

const PlayerContext = createContext(null);

export const PlayerProvider = ({ children }) => {
  const { prefs, setPref } = usePreferences();
  const { showToast } = useToast();

  // Primary UI state
  const [currentTrack, setCurrentTrack] = useState(null);
  const [queue, setQueue] = useState([]);
  const [queueSourceName, setQueueSourceName] = useState("Library");
  const [currentPlaylistId, setCurrentPlaylistId] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [playedHistory, setPlayedHistory] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolumeState] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(0); // 0: off, 1: one, 2: all
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState(false);

  // Dismissed queue undo bar
  const [dismissedSnapshot, setDismissedSnapshot] = useState(null);

  // Sleep Timer state
  const [sleepTimerMode, setSleepTimerMode] = useState(null); // null | 'minutes' | 'tracks' | 'eot' | 'clock'
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState(0);
  const [sleepTimerTracksRemaining, setSleepTimerTracksRemaining] = useState(0);
  const [sleepTimerTargetTime, setSleepTimerTargetTime] = useState(null);

  // Dual Audio Decks + Optional Lazy Web Audio DSP Graph refs
  const deckARef = useRef(null);
  const deckBRef = useRef(null);
  const activeDeckRef = useRef("A");
  const dspAttachedRef = useRef(false);
  const audioCtxRef = useRef(null);
  const gainARef = useRef(null);
  const gainBRef = useRef(null);
  const replayGainNodeRef = useRef(null);
  const eqFiltersRef = useRef([]);
  const bassBoostFilterRef = useRef(null);
  const virtualizerDryRef = useRef(null);
  const virtualizerWetRef = useRef(null);
  const loudnessCompRef = useRef(null);
  const loudnessGainRef = useRef(null);
  const masterGainRef = useRef(null);
  const crossfadeIntervalRef = useRef(null);
  const crossfadeStartedForTrackRef = useRef(null);
  const playSeqRef = useRef(0);
  const stateLoadedRef = useRef(false);
  const deckWeightARef = useRef(1);
  const deckWeightBRef = useRef(0);
  const replayGainFactorRef = useRef(1);
  const durationRef = useRef(0);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);

  // Session Engagement tracking
  const sessionRef = useRef({
    songId: null,
    startedAt: 0,
    accumulatedMs: 0,
    lastTickAt: 0,
  });

  const isPlayingRef = useRef(isPlaying);
  const queueRef = useRef(queue);
  const currentIndexRef = useRef(currentIndex);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const currentTrackRef = useRef(currentTrack);
  const prefsRef = useRef(prefs);
  const sleepEotRef = useRef(false);
  const sleepTracksRef = useRef(0);

  durationRef.current = duration;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  isPlayingRef.current = isPlaying;
  queueRef.current = queue;
  currentIndexRef.current = currentIndex;
  shuffleRef.current = shuffle;
  repeatRef.current = repeat;
  currentTrackRef.current = currentTrack;
  prefsRef.current = prefs;
  sleepEotRef.current = sleepTimerMode === "eot";
  sleepTracksRef.current = sleepTimerMode === "tracks" ? sleepTimerTracksRemaining : 0;

  // Hydrate initial shuffle/repeat preferences once loaded
  useEffect(() => {
    setShuffle(Boolean(prefs.isShuffleOn));
    setRepeat(Number(prefs.repeatMode) || 0);
  }, [prefs.isShuffleOn, prefs.repeatMode]);

  const syncDeckVolumes = useCallback(() => {
    const master = isMutedRef.current ? 0 : Math.max(0, Math.min(1, volumeRef.current));
    const rg = prefsRef.current.replayGainEnabled ? replayGainFactorRef.current : 1.0;

    if (dspAttachedRef.current && masterGainRef.current && gainARef.current && gainBRef.current) {
      gainARef.current.gain.value = deckWeightARef.current;
      gainBRef.current.gain.value = deckWeightBRef.current;
      if (replayGainNodeRef.current) replayGainNodeRef.current.gain.value = rg;
      masterGainRef.current.gain.value = master;
      if (deckARef.current) {
        deckARef.current.muted = false;
        deckARef.current.volume = 1;
      }
      if (deckBRef.current) {
        deckBRef.current.muted = false;
        deckBRef.current.volume = 1;
      }
    } else {
      if (deckARef.current) {
        deckARef.current.muted = false;
        deckARef.current.volume = Math.max(
          0,
          Math.min(1, deckWeightARef.current * master * rg)
        );
      }
      if (deckBRef.current) {
        deckBRef.current.muted = false;
        deckBRef.current.volume = Math.max(
          0,
          Math.min(1, deckWeightBRef.current * master * rg)
        );
      }
    }
  }, []);

  // Initialize Dual HTML5 Audio Decks directly (pure native audio by default for WebKitGTK reliability;
  // lazily attaches Web Audio 10-band EQ & DSP nodes only when EQ/Effects are enabled).
  const ensureAudioGraph = useCallback(
    async ({ attachDsp = false } = {}) => {
      if (typeof window === "undefined") return;
      if (!deckARef.current) {
        deckARef.current = new Audio();
        deckARef.current.preload = "auto";
      }
      if (!deckBRef.current) {
        deckBRef.current = new Audio();
        deckBRef.current.preload = "auto";
      }

      if (attachDsp && !dspAttachedRef.current) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
          try {
            deckARef.current.crossOrigin = "anonymous";
            deckBRef.current.crossOrigin = "anonymous";

            const ctx = new Ctx();
            audioCtxRef.current = ctx;

            const srcA = ctx.createMediaElementSource(deckARef.current);
            const srcB = ctx.createMediaElementSource(deckBRef.current);

            const gA = ctx.createGain();
            const gB = ctx.createGain();
            gainARef.current = gA;
            gainBRef.current = gB;

            const rgNode = ctx.createGain();
            replayGainNodeRef.current = rgNode;

            srcA.connect(gA);
            srcB.connect(gB);
            gA.connect(rgNode);
            gB.connect(rgNode);

            // 10-band ISO Equalizer
            let head = rgNode;
            const filters = EQUALIZER_NUMERIC_HZ.map((freq) => {
              const f = ctx.createBiquadFilter();
              f.type = "peaking";
              f.frequency.value = freq;
              f.Q.value = 1.4;
              f.gain.value = 0;
              head.connect(f);
              head = f;
              return f;
            });
            eqFiltersRef.current = filters;

            // Bass Boost lowshelf at 85 Hz
            const bass = ctx.createBiquadFilter();
            bass.type = "lowshelf";
            bass.frequency.value = 85;
            bass.gain.value = 0;
            head.connect(bass);
            bassBoostFilterRef.current = bass;

            // Virtualizer dry/wet blend
            const dryGain = ctx.createGain();
            const wetGain = ctx.createGain();
            dryGain.gain.value = 1;
            wetGain.gain.value = 0;
            virtualizerDryRef.current = dryGain;
            virtualizerWetRef.current = wetGain;

            const virtBus = ctx.createGain();
            bass.connect(dryGain);
            dryGain.connect(virtBus);
            try {
              const splitter = ctx.createChannelSplitter(2);
              const merger = ctx.createChannelMerger(2);
              const delayL = ctx.createDelay(0.05);
              const delayR = ctx.createDelay(0.05);
              delayL.delayTime.value = 0.011;
              delayR.delayTime.value = 0.017;
              bass.connect(splitter);
              splitter.connect(delayL, 0);
              splitter.connect(delayR, 1);
              delayL.connect(merger, 0, 1);
              delayR.connect(merger, 0, 0);
              merger.connect(wetGain);
              wetGain.connect(virtBus);
            } catch {
              // Skip stereo splitter cleanly on mono/restricted WebAudio graphs
            }

            // Loudness Enhancer + Master Gain
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -18;
            comp.knee.value = 24;
            comp.ratio.value = 1;
            const loudGain = ctx.createGain();
            loudGain.gain.value = 1;
            loudnessCompRef.current = comp;
            loudnessGainRef.current = loudGain;

            const master = ctx.createGain();
            master.gain.value = volumeRef.current;
            masterGainRef.current = master;

            virtBus.connect(comp);
            comp.connect(loudGain);
            loudGain.connect(master);
            master.connect(ctx.destination);

            dspAttachedRef.current = true;
          } catch (err) {
            console.warn("Web Audio DSP init skipped, using direct native output:", err);
            deckARef.current.crossOrigin = null;
            deckBRef.current.crossOrigin = null;
            dspAttachedRef.current = false;
          }
        }
      }

      if (dspAttachedRef.current && audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume().catch(() => {});
      }

      syncDeckVolumes();
    },
    [syncDeckVolumes]
  );

  // Sync Equalizer & Audio Effects preferences to live Web Audio nodes (lazily attaches DSP when enabled)
  useEffect(() => {
    const anyDspEnabled = Boolean(
      prefs.equalizerEnabled ||
        prefs.bassBoostEnabled ||
        prefs.virtualizerEnabled ||
        prefs.loudnessEnhancerEnabled
    );
    if (anyDspEnabled && !dspAttachedRef.current) {
      ensureAudioGraph({ attachDsp: true });
    }

    const filters = eqFiltersRef.current;
    if (filters.length === 10) {
      const enabled = Boolean(prefs.equalizerEnabled);
      let bands = prefs.equalizerCustomBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      if (prefs.equalizerPreset && prefs.equalizerPreset !== "custom") {
        const builtIn = EQUALIZER_PRESETS.find((p) => p.name === prefs.equalizerPreset);
        const custom = (prefs.customPresets || []).find((p) => p.name === prefs.equalizerPreset);
        if (builtIn) bands = builtIn.bandLevels;
        else if (custom) bands = custom.bandLevels;
      }
      filters.forEach((node, idx) => {
        node.gain.value = enabled ? Number(bands[idx] || 0) : 0;
      });
    }

    if (bassBoostFilterRef.current) {
      const bbGain = prefs.bassBoostEnabled
        ? Math.max(0, Math.min(12, (Number(prefs.bassBoostStrength) || 0) / 80))
        : 0;
      bassBoostFilterRef.current.gain.value = bbGain;
    }

    if (virtualizerDryRef.current && virtualizerWetRef.current) {
      const amt = prefs.virtualizerEnabled
        ? Math.max(0, Math.min(0.45, (Number(prefs.virtualizerStrength) || 0) / 2200))
        : 0;
      virtualizerWetRef.current.gain.value = amt;
      virtualizerDryRef.current.gain.value = 1 - amt * 0.35;
    }

    if (loudnessCompRef.current && loudnessGainRef.current) {
      if (prefs.loudnessEnhancerEnabled && Number(prefs.loudnessEnhancerStrength) > 0) {
        const ratio = 1 + (Number(prefs.loudnessEnhancerStrength) / 1000) * 3.5;
        const boost = 1 + (Number(prefs.loudnessEnhancerStrength) / 1000) * 0.9;
        loudnessCompRef.current.ratio.value = ratio;
        loudnessGainRef.current.gain.value = boost;
      } else {
        loudnessCompRef.current.ratio.value = 1;
        loudnessGainRef.current.gain.value = 1;
      }
    }
  }, [
    prefs.equalizerEnabled,
    prefs.equalizerPreset,
    prefs.equalizerCustomBands,
    prefs.customPresets,
    prefs.bassBoostEnabled,
    prefs.bassBoostStrength,
    prefs.virtualizerEnabled,
    prefs.virtualizerStrength,
    prefs.loudnessEnhancerEnabled,
    prefs.loudnessEnhancerStrength,
    ensureAudioGraph,
  ]);

  // Apply ReplayGain + Master Volume cleanly in both native & DSP modes
  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    syncDeckVolumes();
  }, [volume, isMuted, prefs.replayGainEnabled, prefs.replayGainUseAlbumGain, syncDeckVolumes]);

  const applyReplayGainForTrack = useCallback(
    (track) => {
      if (!prefsRef.current.replayGainEnabled || !track) {
        replayGainFactorRef.current = 1.0;
        syncDeckVolumes();
        return;
      }
      const dbGain = prefsRef.current.replayGainUseAlbumGain
        ? track.replay_gain_album ?? track.replay_gain_track
        : track.replay_gain_track ?? track.replay_gain_album;
      replayGainFactorRef.current = dbToLinearGain(dbGain);
      syncDeckVolumes();
    },
    [syncDeckVolumes]
  );

  // Flush listening engagement stats to Dexie
  const flushListeningSession = useCallback(async () => {
    const sess = sessionRef.current;
    if (!sess.songId) return;
    if (isPlayingRef.current && sess.lastTickAt > 0) {
      sess.accumulatedMs += Math.max(0, Date.now() - sess.lastTickAt);
    }
    const playedMs = Math.round(sess.accumulatedMs);
    const endedAt = Date.now();
    const songId = sess.songId;
    const startedAt = sess.startedAt || endedAt - playedMs;
    sessionRef.current = { songId: null, startedAt: 0, accumulatedMs: 0, lastTickAt: 0 };

    if (playedMs < 5000) return;

    try {
      const existing = await db.engagement_stats.get(songId);
      await db.engagement_stats.put({
        song_id: songId,
        play_count: (existing?.play_count || 0) + 1,
        total_duration_ms: (existing?.total_duration_ms || 0) + playedMs,
        last_played_at: endedAt,
      });
      await db.playback_history.add({
        song_id: songId,
        timestamp: endedAt,
        duration_ms: playedMs,
        start_timestamp: startedAt,
        end_timestamp: endedAt,
      });
    } catch (err) {
      console.warn("Failed recording listening stats:", err);
    }
  }, []);

  const getActiveAudio = useCallback(() => {
    return activeDeckRef.current === "A" ? deckARef.current : deckBRef.current;
  }, []);

  const getInactiveDeck = useCallback(() => {
    return activeDeckRef.current === "A" ? "B" : "A";
  }, []);

  const resolveAudioSourceUrl = useCallback(
    (track, forceTranscode = false) => {
      if (!track) return "";
      if (track.raw_path || track.file_path) {
        const needsTranscode =
          forceTranscode ||
          (track.format && !hasAudioFormatBrowserSupport(track.format));
        return getLocalAudioUrl(track, needsTranscode ? "mp3" : "");
      }
      const sid = track.spotify_id || track.id;
      const baseUrl = normalizeServerUrl(prefsRef.current.vibesServerUrl);
      return getCloudStreamUrl(sid, baseUrl);
    },
    []
  );

  const resolveTransitionForTrack = useCallback(
    async (fromTrack, toTrack) => {
      if (!prefsRef.current.isCrossfadeEnabled) {
        return { mode: TRANSITION_MODES.NONE, durationMs: 0, curveIn: "S_CURVE", curveOut: "S_CURVE" };
      }
      if (currentPlaylistId) {
        try {
          const rules = await db.transition_rules
            .where("playlist_id")
            .equals(String(currentPlaylistId))
            .toArray();
          const specific = rules.find(
            (r) => r.from_track_id === fromTrack?.id && r.to_track_id === toTrack?.id
          );
          if (specific) {
            return {
              mode: specific.mode,
              durationMs: specific.duration_ms,
              curveIn: specific.curve_in,
              curveOut: specific.curve_out,
            };
          }
          const playlistDefault = rules.find((r) => !r.from_track_id && !r.to_track_id);
          if (playlistDefault) {
            return {
              mode: playlistDefault.mode,
              durationMs: playlistDefault.duration_ms,
              curveIn: playlistDefault.curve_in,
              curveOut: playlistDefault.curve_out,
            };
          }
        } catch {
          // ignore
        }
      }
      const g = prefsRef.current.globalTransitionSettings || {};
      return {
        mode: g.mode || TRANSITION_MODES.OVERLAP,
        durationMs: Number(g.durationMs ?? prefsRef.current.crossfadeDuration ?? 2000),
        curveIn: g.curveIn || "S_CURVE",
        curveOut: g.curveOut || "S_CURVE",
      };
    },
    [currentPlaylistId]
  );

  const playTrack = useCallback(
    async (track, { useCrossfade = false } = {}) => {
      if (!track) return;
      const seq = ++playSeqRef.current;

      const srcUrl = resolveAudioSourceUrl(track);
      if (!srcUrl) {
        showToast(`No playable audio source for "${track.title}".`, "error");
        return;
      }

      const anyDspEnabled = Boolean(
        prefsRef.current.equalizerEnabled ||
          prefsRef.current.bassBoostEnabled ||
          prefsRef.current.virtualizerEnabled ||
          prefsRef.current.loudnessEnhancerEnabled
      );
      await ensureAudioGraph({ attachDsp: anyDspEnabled });
      if (seq !== playSeqRef.current) return;

      await flushListeningSession();
      if (seq !== playSeqRef.current) return;

      const prevTrack = currentTrackRef.current;
      if (prevTrack && prevTrack.id !== track.id) {
        setPlayedHistory((prev) =>
          [prevTrack, ...prev.filter((h) => h.id !== prevTrack.id)].slice(0, 40)
        );
      }

      if (crossfadeIntervalRef.current) {
        clearInterval(crossfadeIntervalRef.current);
        crossfadeIntervalRef.current = null;
      }

      const trans = useCrossfade
        ? await resolveTransitionForTrack(prevTrack, track)
        : { mode: TRANSITION_MODES.NONE, durationMs: 0 };
      if (seq !== playSeqRef.current) return;

      const prevDeckName = activeDeckRef.current;
      const shouldCrossfade = Boolean(
        useCrossfade &&
          trans.mode !== TRANSITION_MODES.NONE &&
          trans.durationMs > 0
      );
      const targetDeckName = shouldCrossfade ? getInactiveDeck() : prevDeckName;
      const nextAudio = targetDeckName === "A" ? deckARef.current : deckBRef.current;
      const oldAudio = prevDeckName === "A" ? deckARef.current : deckBRef.current;

      // Update active refs synchronously before awaiting play() so outgoing deck
      // timeupdate/ended events cannot re-trigger nextTrack() during buffering.
      activeDeckRef.current = targetDeckName;
      currentTrackRef.current = track;
      crossfadeStartedForTrackRef.current = null;

      const initialDurSec = (track.duration || 0) / 1000;
      durationRef.current = initialDurSec;
      setIsPreparing(true);
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(initialDurSec);
      applyReplayGainForTrack(track);

      sessionRef.current = {
        songId: track.id,
        startedAt: Date.now(),
        accumulatedMs: 0,
        lastTickAt: Date.now(),
      };

      const setDeckWeights = (aWeight, bWeight) => {
        deckWeightARef.current = aWeight;
        deckWeightBRef.current = bWeight;
        syncDeckVolumes();
      };

      if (!shouldCrossfade && oldAudio && oldAudio !== nextAudio) {
        oldAudio.pause();
      } else if (!shouldCrossfade) {
        const inactive = targetDeckName === "A" ? deckBRef.current : deckARef.current;
        inactive?.pause();
      }

      nextAudio.src = srcUrl;

      try {
        if (shouldCrossfade && targetDeckName !== prevDeckName) {
          setDeckWeights(
            targetDeckName === "A" ? 0 : deckWeightARef.current,
            targetDeckName === "B" ? 0 : deckWeightBRef.current
          );
          await nextAudio.play();
          if (seq !== playSeqRef.current) return;
          setIsPlaying(true);
          setIsPreparing(false);

          const startTs = performance.now();
          const dur = trans.durationMs;
          crossfadeIntervalRef.current = setInterval(() => {
            if (seq !== playSeqRef.current) {
              clearInterval(crossfadeIntervalRef.current);
              crossfadeIntervalRef.current = null;
              return;
            }
            const p = Math.min(1, (performance.now() - startTs) / dur);
            const { outGain, inGain } = evaluateTransitionGains(
              p,
              trans.mode,
              trans.curveIn,
              trans.curveOut
            );
            setDeckWeights(
              targetDeckName === "A" ? inGain : outGain,
              targetDeckName === "B" ? inGain : outGain
            );
            if (p >= 1) {
              clearInterval(crossfadeIntervalRef.current);
              crossfadeIntervalRef.current = null;
              oldAudio?.pause();
            }
          }, 40);
        } else {
          setDeckWeights(targetDeckName === "A" ? 1 : 0, targetDeckName === "B" ? 1 : 0);
          await nextAudio.play();
          if (seq !== playSeqRef.current) return;
          setIsPlaying(true);
          setIsPreparing(false);
        }
      } catch (err) {
        if (seq !== playSeqRef.current || err?.name === "AbortError") {
          return;
        }
        if ((track.raw_path || track.file_path) && !nextAudio.src.includes("transcode=mp3")) {
          try {
            nextAudio.src = resolveAudioSourceUrl(track, true);
            await nextAudio.play();
            if (seq !== playSeqRef.current) return;
            setDeckWeights(targetDeckName === "A" ? 1 : 0, targetDeckName === "B" ? 1 : 0);
            setIsPlaying(true);
            setIsPreparing(false);
            return;
          } catch (transcodeErr) {
            if (seq !== playSeqRef.current || transcodeErr?.name === "AbortError") {
              return;
            }
          }
        }
        console.warn("Playback start failed:", err);
        setIsPlaying(false);
        setIsPreparing(false);
        showToast(`Could not play "${track.title}".`, "error");
      }
    },
    [
      ensureAudioGraph,
      syncDeckVolumes,
      flushListeningSession,
      resolveTransitionForTrack,
      getInactiveDeck,
      applyReplayGainForTrack,
      resolveAudioSourceUrl,
      showToast,
    ]
  );

  const playPlaylist = useCallback(
    (tracks, startIndex = 0, { sourceName = "Playlist", playlistId = null } = {}) => {
      if (!Array.isArray(tracks) || tracks.length === 0) return;
      const safeIdx = Math.max(0, Math.min(tracks.length - 1, startIndex));
      setDismissedSnapshot(null);
      setQueue(tracks);
      setQueueSourceName(sourceName);
      setCurrentPlaylistId(playlistId);
      setCurrentIndex(safeIdx);
      playTrack(tracks[safeIdx]);
    },
    [playTrack]
  );

  const getNextTrackIndex = useCallback(() => {
    const q = queueRef.current;
    const idx = currentIndexRef.current;
    if (q.length === 0) return -1;
    if (shuffleRef.current) {
      if (q.length === 1) return 0;
      let rand;
      do {
        rand = Math.floor(Math.random() * q.length);
      } while (rand === idx);
      return rand;
    }
    if (idx + 1 < q.length) return idx + 1;
    if (repeatRef.current === 2) return 0;
    return -1;
  }, []);

  const nextTrack = useCallback(
    ({ autoCrossfade = false } = {}) => {
      const q = queueRef.current;
      if (q.length === 0) return;

      if (sleepEotRef.current) {
        setSleepTimerMode(null);
        getActiveAudio()?.pause();
        setIsPlaying(false);
        showToast("Sleep timer paused playback at end of track.", "info");
        return;
      }

      if (sleepTracksRef.current > 0) {
        const remaining = sleepTracksRef.current - 1;
        setSleepTimerTracksRemaining(remaining);
        if (remaining <= 0) {
          setSleepTimerMode(null);
          getActiveAudio()?.pause();
          setIsPlaying(false);
          showToast("Sleep timer track limit reached.", "info");
          return;
        }
      }

      if (repeatRef.current === 1 && autoCrossfade) {
        const a = getActiveAudio();
        if (a) {
          a.currentTime = 0;
          a.play().catch(() => {});
          return;
        }
      }

      const nextIdx = getNextTrackIndex();
      if (nextIdx >= 0) {
        setCurrentIndex(nextIdx);
        playTrack(q[nextIdx], { useCrossfade: autoCrossfade });
      } else {
        setIsPlaying(false);
        setCurrentTime(0);
      }
    },
    [getActiveAudio, getNextTrackIndex, playTrack, showToast]
  );

  const prevTrack = useCallback(() => {
    const a = getActiveAudio();
    if (a && a.currentTime > 3) {
      a.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const q = queueRef.current;
    if (q.length === 0) return;
    let prevIdx = currentIndexRef.current - 1;
    if (prevIdx < 0) prevIdx = q.length - 1;
    setCurrentIndex(prevIdx);
    playTrack(q[prevIdx]);
  }, [getActiveAudio, playTrack]);

  const togglePlay = useCallback(() => {
    const a = getActiveAudio();
    if (!a || !currentTrackRef.current) return;
    const anyDspEnabled = Boolean(
      prefsRef.current.equalizerEnabled ||
        prefsRef.current.bassBoostEnabled ||
        prefsRef.current.virtualizerEnabled ||
        prefsRef.current.loudnessEnhancerEnabled
    );
    ensureAudioGraph({ attachDsp: anyDspEnabled });
    if (isPlayingRef.current) {
      if (sessionRef.current.lastTickAt > 0) {
        sessionRef.current.accumulatedMs += Date.now() - sessionRef.current.lastTickAt;
        sessionRef.current.lastTickAt = 0;
      }
      a.pause();
      setIsPlaying(false);
    } else {
      if (!a.src) {
        playTrack(currentTrackRef.current);
        return;
      }
      syncDeckVolumes();
      sessionRef.current.lastTickAt = Date.now();
      a.play().catch(() => {});
      setIsPlaying(true);
    }
  }, [getActiveAudio, ensureAudioGraph, syncDeckVolumes, playTrack]);

  const seek = useCallback(
    (timeSec) => {
      const a = getActiveAudio();
      if (!a) return;
      const clamped = Math.max(0, Math.min(a.duration || duration || timeSec, timeSec));
      a.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [getActiveAudio, duration]
  );

  const setVolume = useCallback(
    (val) => {
      const next = Math.max(0, Math.min(1, Number(val)));
      setVolumeState(next);
      setIsMuted(next === 0);
      if (next === 0 && prefsRef.current.pauseOnVolumeZero && isPlayingRef.current) {
        togglePlay();
      }
    },
    [togglePlay]
  );

  const toggleMute = useCallback(() => setIsMuted((m) => !m), []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      setPref("isShuffleOn", next);
      return next;
    });
  }, [setPref]);

  const toggleRepeat = useCallback(() => {
    setRepeat((prev) => {
      // Cycle OFF (0) -> ALL (2) -> ONE (1) -> OFF (0) matching PixelPlayer BottomToggleRow
      const next = prev === 0 ? 2 : prev === 2 ? 1 : 0;
      setPref("repeatMode", next);
      return next;
    });
  }, [setPref]);

  const toggleCurrentFavorite = useCallback(async () => {
    if (!currentTrackRef.current) return;
    const nextLiked = await toggleFavoriteSong(currentTrackRef.current.id);
    setCurrentTrack((prev) => (prev ? { ...prev, is_liked: nextLiked } : prev));
    setQueue((prev) =>
      prev.map((s) =>
        s.id === currentTrackRef.current.id ? { ...s, is_liked: nextLiked } : s
      )
    );
  }, []);

  // Queue mutation helpers
  const addToQueue = useCallback((tracks) => {
    const items = Array.isArray(tracks) ? tracks : [tracks];
    setQueue((prev) => [...prev, ...items.filter(Boolean)]);
    showToast(`Added ${items.length} track${items.length > 1 ? "s" : ""} to queue.`, "info");
  }, [showToast]);

  const playNextInQueue = useCallback((tracks) => {
    const items = Array.isArray(tracks) ? tracks : [tracks];
    setQueue((prev) => {
      if (prev.length === 0 || currentIndexRef.current < 0) return [...items];
      const copy = [...prev];
      copy.splice(currentIndexRef.current + 1, 0, ...items);
      return copy;
    });
    showToast(`Queued ${items.length} track${items.length > 1 ? "s" : ""} to play next.`, "info");
  }, [showToast]);

  const removeFromQueue = useCallback((idx) => {
    setQueue((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const copy = [...prev];
      copy.splice(idx, 1);
      if (idx < currentIndexRef.current) {
        setCurrentIndex((c) => Math.max(0, c - 1));
      } else if (idx === currentIndexRef.current && copy.length > 0) {
        const nextIdx = Math.min(idx, copy.length - 1);
        setCurrentIndex(nextIdx);
        playTrack(copy[nextIdx]);
      }
      return copy;
    });
  }, [playTrack]);

  const moveQueueItem = useCallback((fromIdx, toIdx) => {
    setQueue((prev) => {
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      if (currentIndexRef.current === fromIdx) {
        setCurrentIndex(toIdx);
      } else if (fromIdx < currentIndexRef.current && toIdx >= currentIndexRef.current) {
        setCurrentIndex((c) => c - 1);
      } else if (fromIdx > currentIndexRef.current && toIdx <= currentIndexRef.current) {
        setCurrentIndex((c) => c + 1);
      }
      return copy;
    });
  }, []);

  const clearQueue = useCallback(() => {
    if (queueRef.current.length === 0) return;
    setDismissedSnapshot({
      queue: queueRef.current,
      currentTrack: currentTrackRef.current,
      currentIndex: currentIndexRef.current,
      currentTime,
      queueSourceName,
    });
    getActiveAudio()?.pause();
    setIsPlaying(false);
    setQueue([]);
    setCurrentTrack(null);
    setCurrentIndex(-1);
    setIsFullPlayerOpen(false);
  }, [getActiveAudio, currentTime, queueSourceName]);

  const undoDismissQueue = useCallback(() => {
    if (!dismissedSnapshot) return;
    setQueue(dismissedSnapshot.queue);
    setCurrentTrack(dismissedSnapshot.currentTrack);
    setCurrentIndex(dismissedSnapshot.currentIndex);
    setQueueSourceName(dismissedSnapshot.queueSourceName || "Library");
    if (dismissedSnapshot.currentTrack) {
      playTrack(dismissedSnapshot.currentTrack);
    }
    setDismissedSnapshot(null);
  }, [dismissedSnapshot, playTrack]);

  const playRandomSong = useCallback(async () => {
    const all = await db.songs.toArray();
    if (!all.length) return;
    const randIdx = Math.floor(Math.random() * all.length);
    playPlaylist(all, randIdx, { sourceName: "All Songs" });
  }, [playPlaylist]);

  // Sleep Timer controls
  const startSleepTimerMinutes = useCallback((mins) => {
    if (!mins || mins <= 0) {
      setSleepTimerMode(null);
      setSleepTimerRemainingSec(0);
      return;
    }
    setSleepTimerMode("minutes");
    setSleepTimerRemainingSec(mins * 60);
    setSleepTimerTracksRemaining(0);
    setSleepTimerTargetTime(null);
  }, []);

  const startSleepTimerTracks = useCallback((count) => {
    if (!count || count <= 0) {
      setSleepTimerMode(null);
      setSleepTimerTracksRemaining(0);
      return;
    }
    setSleepTimerMode("tracks");
    setSleepTimerTracksRemaining(count);
    setSleepTimerRemainingSec(0);
    setSleepTimerTargetTime(null);
  }, []);

  const toggleEndOfTrackTimer = useCallback((enable) => {
    if (enable) {
      setSleepTimerMode("eot");
      setSleepTimerRemainingSec(0);
      setSleepTimerTracksRemaining(0);
      setSleepTimerTargetTime(null);
    } else {
      setSleepTimerMode(null);
    }
  }, []);

  const startSleepTimerClock = useCallback((hhmm) => {
    if (!hhmm) return;
    const [hh, mm] = hhmm.split(":").map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
    const now = new Date();
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    setSleepTimerMode("clock");
    setSleepTimerTargetTime(target.getTime());
    setSleepTimerRemainingSec(Math.round((target.getTime() - now.getTime()) / 1000));
  }, []);

  const cancelSleepTimer = useCallback(() => {
    setSleepTimerMode(null);
    setSleepTimerRemainingSec(0);
    setSleepTimerTracksRemaining(0);
    setSleepTimerTargetTime(null);
  }, []);

  // Sleep timer countdown tick
  useEffect(() => {
    if (sleepTimerMode !== "minutes" && sleepTimerMode !== "clock") return;
    const timer = setInterval(() => {
      setSleepTimerRemainingSec((sec) => {
        if (sec <= 1) {
          setSleepTimerMode(null);
          getActiveAudio()?.pause();
          setIsPlaying(false);
          showToast("Sleep timer finished — playback paused.", "info");
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepTimerMode, getActiveAudio, showToast]);

  // Attach listeners to active audio deck (progress, ended, pre-end crossfade trigger)
  useEffect(() => {
    ensureAudioGraph();
    const dA = deckARef.current;
    const dB = deckBRef.current;

    const handleTimeUpdate = (deckName) => (e) => {
      if (activeDeckRef.current !== deckName) return;
      const el = e.currentTarget;
      const pos = el.currentTime || 0;
      const hasLoadedDur = Number.isFinite(el.duration) && el.duration > 0;
      const dur = hasLoadedDur ? el.duration : durationRef.current;
      setCurrentTime(pos);
      if (hasLoadedDur) {
        durationRef.current = el.duration;
        setDuration(el.duration);
      }

      // Trigger automatic crossfade cleanly before track end (only once metadata duration is loaded)
      const cfMs = Number(
        prefsRef.current.globalTransitionSettings?.durationMs ??
          prefsRef.current.crossfadeDuration ??
          2000
      );
      const cfSec = cfMs / 1000;
      if (
        prefsRef.current.isCrossfadeEnabled &&
        cfSec > 0.3 &&
        hasLoadedDur &&
        pos > 0.5 &&
        dur > cfSec + 1 &&
        dur - pos <= cfSec &&
        repeatRef.current !== 1 &&
        !sleepEotRef.current &&
        currentTrackRef.current?.id &&
        crossfadeStartedForTrackRef.current !== currentTrackRef.current.id
      ) {
        const nextIdx = getNextTrackIndex();
        if (nextIdx >= 0) {
          crossfadeStartedForTrackRef.current = currentTrackRef.current.id;
          nextTrack({ autoCrossfade: true });
        }
      }
    };

    const handleEnded = (deckName) => () => {
      if (activeDeckRef.current !== deckName) return;
      if (repeatRef.current === 1) {
        const a = getActiveAudio();
        if (a) {
          a.currentTime = 0;
          a.play().catch(() => {});
          return;
        }
      }
      nextTrack({ autoCrossfade: false });
    };

    const upA = handleTimeUpdate("A");
    const upB = handleTimeUpdate("B");
    const endA = handleEnded("A");
    const endB = handleEnded("B");

    dA.addEventListener("timeupdate", upA);
    dB.addEventListener("timeupdate", upB);
    dA.addEventListener("ended", endA);
    dB.addEventListener("ended", endB);

    return () => {
      dA.removeEventListener("timeupdate", upA);
      dB.removeEventListener("timeupdate", upB);
      dA.removeEventListener("ended", endA);
      dB.removeEventListener("ended", endB);
    };
  }, [ensureAudioGraph, getNextTrackIndex, nextTrack, getActiveAudio]);

  // Persist Queue & Player Snapshot
  useEffect(() => {
    if (!stateLoadedRef.current) return;
    if (!currentTrack && queue.length === 0) return;
    try {
      localStorage.setItem(
        "vibes-player-snapshot-v2",
        JSON.stringify({
          queue: queue.slice(0, 200),
          currentIndex,
          queueSourceName,
          volume,
          currentTime,
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [currentTrack, queue, currentIndex, queueSourceName, volume, currentTime]);

  useEffect(() => {
    (async () => {
      try {
        const saved = localStorage.getItem("vibes-player-snapshot-v2");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed.queue) && parsed.queue.length > 0) {
            // Re-hydrate queue entries from db.songs so repaired artist/album metadata appears immediately
            const freshById = new Map(
              (await db.songs.bulkGet(parsed.queue.map((t) => t?.id).filter(Boolean)))
                .filter(Boolean)
                .map((s) => [s.id, s])
            );
            const hydratedQueue = parsed.queue.map((t) => (t?.id && freshById.get(t.id)) || t);
            const idx = Math.max(0, Math.min(hydratedQueue.length - 1, parsed.currentIndex || 0));
            const track = hydratedQueue[idx];
            setQueue(hydratedQueue);
            setCurrentIndex(idx);
            setCurrentTrack(track);
            setQueueSourceName(parsed.queueSourceName || "Library");
            if (typeof parsed.volume === "number" && parsed.volume >= 0 && parsed.volume <= 1) {
              setVolumeState(parsed.volume);
            }
            if (typeof parsed.currentTime === "number") setCurrentTime(parsed.currentTime);
            if (track) setDuration((track.duration || 0) / 1000);
          }
        }
      } catch {
        // ignore
      } finally {
        stateLoadedRef.current = true;
      }
    })();
  }, []);

  // Push MPRIS2 system metadata + handle MPRIS media key events + global keyboard shortcuts
  useEffect(() => {
    if (!currentTrack) return;
    wailsBridge.updateSystemNowPlaying({
      title: currentTrack.title || "",
      artist: currentTrack.artist || "",
      album: currentTrack.album || "",
      artUrl: resolveTrackArtworkUrl(currentTrack) || "",
      trackId: currentTrack.id || "",
      durationMs: Math.round((duration || (currentTrack.duration || 0) / 1000) * 1000),
      positionMs: Math.round(currentTime * 1000),
      isPlaying,
      rate: 1.0,
      canGoNext: queue.length > 0,
      canGoPrev: queue.length > 0,
    });
  }, [currentTrack?.id, isPlaying, duration, queue.length]);

  useEffect(() => {
    const offMpris = window.runtime?.EventsOn?.("mpris:command", (evt) => {
      switch (evt?.command) {
        case "playPause":
          togglePlay();
          break;
        case "play":
          if (!isPlayingRef.current) togglePlay();
          break;
        case "pause":
        case "stop":
          if (isPlayingRef.current) togglePlay();
          break;
        case "next":
          nextTrack();
          break;
        case "previous":
          prevTrack();
          break;
        case "seekByMs":
          seek((getActiveAudio()?.currentTime || 0) + Number(evt.payload || 0) / 1000);
          break;
        case "seekToMs":
          seek(Number(evt.payload || 0) / 1000);
          break;
        default:
          break;
      }
    });

    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const isEditing = tag === "input" || tag === "textarea" || e.target?.isContentEditable;
      if (isEditing) return;

      if (e.code === "Space" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        togglePlay();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("vibes:focus-search"));
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      if (typeof offMpris === "function") offMpris();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [togglePlay, nextTrack, prevTrack, seek, getActiveAudio]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        queueSourceName,
        playedHistory,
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
        clearDismissedSnapshot: () => setDismissedSnapshot(null),
        playTrack,
        playPlaylist,
        playRandomSong,
        togglePlay,
        seek,
        nextTrack,
        prevTrack,
        setVolume,
        toggleMute,
        toggleShuffle,
        toggleRepeat,
        toggleCurrentFavorite,
        addToQueue,
        playNextInQueue,
        removeFromQueue,
        moveQueueItem,
        clearQueue,
        sleepTimerMode,
        sleepTimerRemainingSec,
        sleepTimerTracksRemaining,
        sleepTimerTargetTime,
        startSleepTimerMinutes,
        startSleepTimerTracks,
        toggleEndOfTrackTimer,
        startSleepTimerClock,
        cancelSleepTimer,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => useContext(PlayerContext);
