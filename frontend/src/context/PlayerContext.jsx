import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

const PlayerContext = createContext(null);

export const usePlayer = () => useContext(PlayerContext);

const STORAGE_KEY = "vibes-player-state";

export const PlayerProvider = ({ children }) => {
  const audioRef = useRef(new Audio());

  const [currentTrack, setCurrentTrack] = useState(null);
  const [queue, setQueue] = useState([]);
  const [originalQueue, setOriginalQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const [volume, setVolume] = useState(70);
  const [isShuffling, setIsShuffling] = useState(false);
  const [isRepeating, setIsRepeating] = useState(false);

  // -------------------------
  // Local Storage Helpers
  // -------------------------
  const checkPlayerState = () => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(STORAGE_KEY) ? true : false;
  };

  const getPlayerState = () => {
    if (!checkPlayerState()) return null;
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  };

  const updatePlayerState = (key, value) => {
    if (typeof window === "undefined") return;

    const currentState = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    const newState = { ...currentState, [key]: value };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(newState));
  };

  const createPlayerState = () => {
    if (typeof window === "undefined") return;

    const initialState = {
      queue: [],
      originalQueue: [],
      currentIndex: -1,
      isShuffling: false,
      isRepeating: false,
      progress: 0,
      volume: 70,
      currentTrackDuration: 0,
      currentTrack: null,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(initialState));
  };

  // -------------------------
  // Core Audio Functions
  // -------------------------
  const MEDIA_PORT = 38900;

  const getMediaUrl = (path) => {
    if (!path) return "";
    if (path.startsWith("http://") || path.startsWith("https://")) {
      return path;
    }
    let clean = path;
    if (clean.startsWith("/media/")) {
      clean = clean.replace(/^\/media/, "");
    } else if (clean.startsWith("file://")) {
      clean = clean.replace(/^file:\/\//, "");
    }
    return `http://127.0.0.1:${MEDIA_PORT}/media?path=${encodeURIComponent(clean)}`;
  };

  const loadAndPlay = (track) => {
    if (!track) return;

    setCurrentTrack(track);
    updatePlayerState("currentTrack", track);

    const url = getMediaUrl(track.file_path);
    audioRef.current.src = url;
    audioRef.current.play().catch((err) => {
      console.warn("Audio play failed:", err);
    });
    setIsPlaying(true);
  };

  const togglePlay = () => {
    const audio = audioRef.current;

    if (!audio.src) return;

    if (audio.paused) {
      audio.play().catch((err) => {
        console.warn("Audio play toggle failed:", err);
      });
      setIsPlaying(true);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const seek = (percent) => {
    const audio = audioRef.current;

    if (!audio.duration) return;

    const time = (percent / 100) * audio.duration;
    audio.currentTime = time;
    setProgress(percent);
    updatePlayerState("progress", percent);
  };

  // -------------------------
  // Track Navigation
  // -------------------------
  const nextTrack = () => {
    if (queue.length === 0) return;

    const nextIndex = currentIndex + 1;

    if (nextIndex >= queue.length) {
      setIsPlaying(false);
      return;
    }

    setCurrentIndex(nextIndex);
    updatePlayerState("currentIndex", nextIndex);

    loadAndPlay(queue[nextIndex]);
  };

  const prevTrack = () => {
    const audio = audioRef.current;

    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }

    if (queue.length === 0) return;

    let prevIndex = currentIndex - 1;

    if (prevIndex < 0) {
      prevIndex = 0;
    }

    setCurrentIndex(prevIndex);
    updatePlayerState("currentIndex", prevIndex);

    loadAndPlay(queue[prevIndex]);
  };

  // -------------------------
  // Playlist / Queue Actions
  // -------------------------
  const playTrack = (track) => {
    if (!track) return;

    setQueue([track]);
    setOriginalQueue([track]);
    setCurrentIndex(0);

    updatePlayerState("queue", [track]);
    updatePlayerState("originalQueue", [track]);
    updatePlayerState("currentIndex", 0);

    loadAndPlay(track);
  };

  const playPlaylist = (tracks, startIndex = 0) => {
    if (!tracks || tracks.length === 0) return;

    setQueue(tracks);
    setOriginalQueue(tracks);
    setCurrentIndex(startIndex);

    updatePlayerState("queue", tracks);
    updatePlayerState("originalQueue", tracks);
    updatePlayerState("currentIndex", startIndex);

    loadAndPlay(tracks[startIndex]);
  };

  const shuffleQueue = () => {
    if (!originalQueue.length) return;

    const shuffled = [...originalQueue].sort(() => Math.random() - 0.5);

    const currentIndex = shuffled.findIndex(track => track.id === currentTrack.id);
    setCurrentIndex(currentIndex)
    updatePlayerState("currentIndex", currentIndex)

    setQueue(shuffled);
    updatePlayerState("queue", shuffled);
  };

  const toggleShuffle = () => {
    
    if (!isShuffling) {
      shuffleQueue();
    } else {
      setQueue(originalQueue);
      updatePlayerState("queue", originalQueue);
    }
    setIsShuffling(!isShuffling);
    updatePlayerState("isShuffling", !isShuffling);
  };

  const toggleRepeat = () => {
    setIsRepeating((prev) => {
      updatePlayerState("isRepeating", !prev);
      return !prev;
    });
  };

  // -------------------------
  // Load Saved State (on mount)
  // -------------------------
  useEffect(() => {
    if (!checkPlayerState()) {
      createPlayerState();
      return;
    }

    const saved = getPlayerState();
    if (!saved) return;

    setQueue(saved.queue || []);
    setOriginalQueue(saved.originalQueue || []);
    setCurrentIndex(saved.currentIndex ?? -1);

    setIsShuffling(saved.isShuffling || false);
    setIsRepeating(saved.isRepeating || false);
    setProgress(saved.progress || 0);
    setVolume(saved.volume ?? 70);

    const track = saved.queue?.[saved.currentIndex];
    if (track) {
      setCurrentTrack(track);
      audioRef.current.src = getMediaUrl(track.file_path);
      audioRef.current.currentTime = saved.currentTrackDuration || 0;
    }
  }, []);

  // -------------------------
  // Volume Sync
  // -------------------------
  useEffect(() => {
    audioRef.current.volume = volume / 100;
    updatePlayerState("volume", volume);
  }, [volume]);

  // -------------------------
  // Audio Event Listeners
  // -------------------------
  useEffect(() => {
    const audio = audioRef.current;

    const updateProgress = () => {
      if (!audio.duration) return;

      const percent = (audio.currentTime / audio.duration) * 100;
      setProgress(percent);
      updatePlayerState("progress", percent);
      updatePlayerState("currentTrackDuration", audio.currentTime);
    };

    const handleEnded = () => {
      if (isRepeating && queue[currentIndex]) {
        loadAndPlay(queue[currentIndex]);
        return;
      }

      nextTrack();
    };

    audio.addEventListener("timeupdate", updateProgress);
    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.removeEventListener("timeupdate", updateProgress);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [isRepeating, queue, currentIndex]);

  // -------------------------
  // Media Session Controls
  // -------------------------
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;

    navigator.mediaSession.setActionHandler("previoustrack", prevTrack);
    navigator.mediaSession.setActionHandler("nexttrack", nextTrack);

    navigator.mediaSession.setActionHandler("play", () => {
      if (!isPlaying) togglePlay();
    });

    navigator.mediaSession.setActionHandler("pause", () => {
      if (isPlaying) togglePlay();
    });
  }, [prevTrack, nextTrack, togglePlay, isPlaying]);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        progress,
        volume,
        queue,
        isShuffling,
        isRepeating,
        setVolume,
        playTrack,
        playPlaylist,
        togglePlay,
        seek,
        nextTrack,
        prevTrack,
        toggleShuffle,
        toggleRepeat,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};
