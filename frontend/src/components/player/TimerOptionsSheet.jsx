import React, { useState } from "react";
import { Clock, ListOrdered, Moon, PlaySquare, Power } from "lucide-react";
import { usePlayer } from "../../context/PlayerContext";
import { M3Modal, M3Slider, M3Switch } from "../m3/M3Primitives";

const PREDEFINED_MINUTES = [0, 5, 10, 15, 20, 30, 45, 60];

export default function TimerOptionsSheet({ open, onClose }) {
  const {
    sleepTimerMode,
    sleepTimerRemainingSec,
    sleepTimerTracksRemaining,
    startSleepTimerMinutes,
    startSleepTimerTracks,
    toggleEndOfTrackTimer,
    startSleepTimerClock,
    cancelSleepTimer,
  } = usePlayer();

  const [tab, setTab] = useState("duration"); // 'duration' | 'tracks' | 'clock'
  const [sliderIdx, setSliderIdx] = useState(3); // default 15 min
  const [trackCount, setTrackCount] = useState(3);
  const [clockTime, setClockTime] = useState("23:30");

  const formatCountdown = (totalSec) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <M3Modal open={open} onClose={onClose} title="Sleep Timer" maxWidth="max-w-md">
      <div className="p-6 space-y-6">
        {/* Active Banner */}
        {sleepTimerMode && (
          <div
            className="p-4 rounded-2xl flex items-center justify-between gap-3"
            style={{
              backgroundColor: "var(--m3-primary-container)",
              color: "var(--m3-on-primary-container)",
            }}
          >
            <div className="flex items-center gap-2.5 text-sm font-bold">
              <Moon size={18} />
              <span>
                {sleepTimerMode === "eot" && "Stops at end of current track"}
                {sleepTimerMode === "tracks" &&
                  `Stops after ${sleepTimerTracksRemaining} more track${sleepTimerTracksRemaining === 1 ? "" : "s"}`}
                {(sleepTimerMode === "minutes" || sleepTimerMode === "clock") &&
                  `Pauses in ${formatCountdown(sleepTimerRemainingSec)}`}
              </span>
            </div>
            <button
              type="button"
              onClick={cancelSleepTimer}
              className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface)",
                color: "var(--m3-on-surface)",
              }}
            >
              <Power size={13} /> Turn Off
            </button>
          </div>
        )}

        {/* End of Current Track Quick Switch (EotStateHolder parity) */}
        <div
          className="p-4 rounded-2xl flex items-center justify-between gap-3"
          style={{ backgroundColor: "var(--m3-surface-container-low)" }}
        >
          <div className="flex items-center gap-3">
            <PlaySquare size={19} style={{ color: "var(--m3-secondary)" }} />
            <div>
              <div className="text-sm font-bold">End of Current Track</div>
              <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                Pause automatically when this song finishes
              </div>
            </div>
          </div>
          <M3Switch
            checked={sleepTimerMode === "eot"}
            onChange={(val) => toggleEndOfTrackTimer(val)}
          />
        </div>

        {/* Mode Tabs */}
        <div
          className="grid grid-cols-3 gap-1.5 p-1.5 rounded-full"
          style={{ backgroundColor: "var(--m3-surface-container-low)" }}
        >
          {[
            ["duration", "Duration", Clock],
            ["tracks", "Tracks", ListOrdered],
            ["clock", "Target Time", Moon],
          ].map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--m3-primary)" : "transparent",
                  color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
                }}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {tab === "duration" && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold">Timer Duration</span>
              <span className="text-lg font-extrabold" style={{ color: "var(--m3-primary)" }}>
                {PREDEFINED_MINUTES[sliderIdx] === 0 ? "Off" : `${PREDEFINED_MINUTES[sliderIdx]} min`}
              </span>
            </div>
            <M3Slider
              value={sliderIdx}
              min={0}
              max={PREDEFINED_MINUTES.length - 1}
              step={1}
              onChange={setSliderIdx}
            />
            <div className="flex justify-between text-[10px] font-semibold opacity-60">
              {PREDEFINED_MINUTES.map((m) => (
                <span key={m}>{m === 0 ? "Off" : `${m}m`}</span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                startSleepTimerMinutes(PREDEFINED_MINUTES[sliderIdx]);
                onClose?.();
              }}
              className="w-full py-3 rounded-full text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary)",
                color: "var(--m3-on-primary)",
              }}
            >
              {PREDEFINED_MINUTES[sliderIdx] === 0
                ? "Disable Sleep Timer"
                : `Set ${PREDEFINED_MINUTES[sliderIdx]} Minute Timer`}
            </button>
          </div>
        )}

        {tab === "tracks" && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold">Play Count Limit</span>
              <span className="text-lg font-extrabold" style={{ color: "var(--m3-primary)" }}>
                {trackCount} {trackCount === 1 ? "song" : "songs"}
              </span>
            </div>
            <M3Slider
              value={trackCount}
              min={1}
              max={10}
              step={1}
              onChange={setTrackCount}
            />
            <button
              type="button"
              onClick={() => {
                startSleepTimerTracks(trackCount);
                onClose?.();
              }}
              className="w-full py-3 rounded-full text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary)",
                color: "var(--m3-on-primary)",
              }}
            >
              Stop After {trackCount} {trackCount === 1 ? "Song" : "Songs"}
            </button>
          </div>
        )}

        {tab === "clock" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Pause Playback At</span>
              <input
                type="time"
                value={clockTime}
                onChange={(e) => setClockTime(e.target.value)}
                className="px-4 py-2 rounded-2xl text-base font-bold border outline-none"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline)",
                  color: "var(--m3-on-surface)",
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                startSleepTimerClock(clockTime);
                onClose?.();
              }}
              className="w-full py-3 rounded-full text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary)",
                color: "var(--m3-on-primary)",
              }}
            >
              Schedule Stop at {clockTime}
            </button>
          </div>
        )}
      </div>
    </M3Modal>
  );
}
