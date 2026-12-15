import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Bookmark,
  Check,
  Pin,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Volume2,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import {
  EQUALIZER_FREQUENCIES,
  EQUALIZER_PRESETS,
  EQUALIZER_VIEW_MODES,
} from "../data/preferencesSchema";
import {
  ExpressiveTopBar,
  M3Modal,
  M3Slider,
  M3Switch,
  SettingsSubsection,
} from "../components/m3/M3Primitives";

export default function EqualizerScreen() {
  const navigate = useNavigate();
  const { prefs, setPref, updatePrefs } = usePreferences();
  const { volume, setVolume } = usePlayer();
  const { showToast } = useToast();

  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [showManageCustom, setShowManageCustom] = useState(false);

  const customPresets = prefs.customPresets || [];
  const pinnedNames = prefs.pinnedPresets || [];

  const allPresets = useMemo(() => {
    const combined = [...EQUALIZER_PRESETS, ...customPresets];
    // Put pinned first cleanly
    return combined.sort((a, b) => {
      const aPin = pinnedNames.includes(a.name) ? -1 : 0;
      const bPin = pinnedNames.includes(b.name) ? -1 : 0;
      return aPin - bPin;
    });
  }, [customPresets, pinnedNames]);

  const activeBands = useMemo(() => {
    if (prefs.equalizerPreset && prefs.equalizerPreset !== "custom") {
      const found = [...EQUALIZER_PRESETS, ...customPresets].find(
        (p) => p.name === prefs.equalizerPreset
      );
      if (found) return found.bandLevels;
    }
    return prefs.equalizerCustomBands || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }, [prefs.equalizerPreset, prefs.equalizerCustomBands, customPresets]);

  const handleSelectPreset = (preset) => {
    updatePrefs({
      equalizerEnabled: true,
      equalizerPreset: preset.name,
      equalizerCustomBands: [...preset.bandLevels],
    });
  };

  const handleBandChange = (bandIndex, val) => {
    const next = [...activeBands];
    next[bandIndex] = val;
    updatePrefs({
      equalizerEnabled: true,
      equalizerPreset: "custom",
      equalizerCustomBands: next,
    });
  };

  const handleResetFlat = () => {
    updatePrefs({
      equalizerPreset: "flat",
      equalizerCustomBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    showToast("Equalizer reset to Flat.", "info");
  };

  const handleSaveCustomPreset = (e) => {
    e.preventDefault();
    const label = newPresetName.trim();
    if (!label) return;
    const key = `custom_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${Date.now()}`;
    const created = {
      name: key,
      displayName: label.toUpperCase(),
      bandLevels: [...activeBands],
      isCustom: true,
    };
    updatePrefs({
      customPresets: [...customPresets, created],
      equalizerPreset: key,
    });
    setShowSaveDialog(false);
    setNewPresetName("");
    showToast(`Saved preset "${label}".`, "success");
  };

  const handleDeleteCustomPreset = (name) => {
    updatePrefs({
      customPresets: customPresets.filter((p) => p.name !== name),
      pinnedPresets: pinnedNames.filter((p) => p !== name),
      equalizerPreset: prefs.equalizerPreset === name ? "custom" : prefs.equalizerPreset,
    });
  };

  const togglePinPreset = (name) => {
    const exists = pinnedNames.includes(name);
    setPref(
      "pinnedPresets",
      exists ? pinnedNames.filter((n) => n !== name) : [...pinnedNames, name]
    );
  };

  // Build smooth SVG frequency response curve across the 10 ISO bands
  const eqCurveSvg = useMemo(() => {
    const w = 600;
    const h = 150;
    const midY = h / 2;
    const pts = activeBands.map((db, idx) => {
      const x = 24 + (idx / 9) * (w - 48);
      const y = midY - (db / 15) * (midY - 18);
      return { x, y, db };
    });

    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    const area = `${d} L ${pts[pts.length - 1].x} ${h} L ${pts[0].x} ${h} Z`;
    return { w, h, midY, pts, d, area };
  }, [activeBands]);

  const viewMode = prefs.equalizerViewMode || EQUALIZER_VIEW_MODES.SLIDERS;

  return (
    <div
      className="flex-1 overflow-y-auto pb-40"
      style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
    >
      <ExpressiveTopBar
        title="Equalizer"
        subtitle="10-Band ISO Web Audio DSP & Effects"
        onBack={() => navigate(-1)}
        rightActions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetFlat}
              title="Reset Flat"
              className="p-2.5 rounded-full cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              <RotateCcw size={16} />
            </button>
            <M3Switch
              checked={Boolean(prefs.equalizerEnabled)}
              onChange={(v) => setPref("equalizerEnabled", v)}
            />
          </div>
        }
      />

      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Preset Bar & View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {[
              [EQUALIZER_VIEW_MODES.SLIDERS, "Sliders", Sliders],
              [EQUALIZER_VIEW_MODES.GRAPH, "Graph", Activity],
              [EQUALIZER_VIEW_MODES.HYBRID, "Hybrid", Sliders],
            ].map(([mode, label, Icon]) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPref("equalizerViewMode", mode)}
                  className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--m3-primary)"
                      : "var(--m3-surface-container)",
                    color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface-variant)",
                  }}
                >
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManageCustom(true)}
              className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              <Bookmark size={13} /> Presets ({customPresets.length})
            </button>
            <button
              type="button"
              onClick={() => setShowSaveDialog(true)}
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary-container)",
                color: "var(--m3-on-primary-container)",
              }}
            >
              <Plus size={14} /> Save Preset
            </button>
          </div>
        </div>

        {/* Preset Chips Row */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {allPresets.map((p) => {
            const active = prefs.equalizerPreset === p.name;
            const pinned = pinnedNames.includes(p.name);
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => handleSelectPreset(p)}
                className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 flex-shrink-0 cursor-pointer transition-all"
                style={{
                  backgroundColor: active
                    ? "var(--m3-primary)"
                    : "var(--m3-surface-container)",
                  color: active ? "var(--m3-on-primary)" : "var(--m3-on-surface)",
                }}
              >
                {pinned && <Pin size={11} />}
                <span>{p.displayName}</span>
                {active && <Check size={12} />}
              </button>
            );
          })}
          {prefs.equalizerPreset === "custom" && (
            <span
              className="px-4 py-2 rounded-full text-xs font-bold flex-shrink-0"
              style={{
                backgroundColor: "var(--m3-secondary-container)",
                color: "var(--m3-on-secondary-container)",
              }}
            >
              CUSTOM
            </span>
          )}
        </div>

        {/* Frequency Response Curve (GRAPH & HYBRID) */}
        {(viewMode === EQUALIZER_VIEW_MODES.GRAPH ||
          viewMode === EQUALIZER_VIEW_MODES.HYBRID) && (
          <div
            className={`rounded-3xl p-5 border ${prefs.equalizerEnabled ? "" : "opacity-50"}`}
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <svg viewBox={`0 0 ${eqCurveSvg.w} ${eqCurveSvg.h}`} className="w-full h-44">
              <defs>
                <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--m3-primary)" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="var(--m3-primary)" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <line
                x1="20"
                y1={eqCurveSvg.midY}
                x2={eqCurveSvg.w - 20}
                y2={eqCurveSvg.midY}
                stroke="var(--m3-outline-variant)"
                strokeDasharray="4 4"
              />
              <path d={eqCurveSvg.area} fill="url(#eqFill)" />
              <path
                d={eqCurveSvg.d}
                fill="none"
                stroke="var(--m3-primary)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {eqCurveSvg.pts.map((pt, i) => (
                <g key={i}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="5.5"
                    fill="var(--m3-on-primary)"
                    stroke="var(--m3-primary)"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={eqCurveSvg.h - 4}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--m3-on-surface-variant)"
                  >
                    {EQUALIZER_FREQUENCIES[i]}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}

        {/* Sliders Grid (SLIDERS & HYBRID) */}
        {(viewMode === EQUALIZER_VIEW_MODES.SLIDERS ||
          viewMode === EQUALIZER_VIEW_MODES.HYBRID) && (
          <div
            className={`rounded-3xl p-5 border space-y-3 ${
              prefs.equalizerEnabled ? "" : "opacity-50"
            }`}
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
              {EQUALIZER_FREQUENCIES.map((freq, idx) => {
                const db = Number(activeBands[idx] || 0);
                return (
                  <div key={freq} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span style={{ color: "var(--m3-on-surface-variant)" }}>{freq}</span>
                      <span style={{ color: "var(--m3-primary)" }}>
                        {db > 0 ? `+${db}` : db} dB
                      </span>
                    </div>
                    <M3Slider
                      value={db}
                      min={-15}
                      max={15}
                      step={1}
                      onChange={(v) => handleBandChange(idx, v)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Effects Section */}
        <SettingsSubsection title="Audio Effects">
          {[
            {
              title: "Bass Boost",
              desc: "Lowshelf sub-bass reinforcement at 85Hz",
              enabledKey: "bassBoostEnabled",
              strengthKey: "bassBoostStrength",
            },
            {
              title: "Virtualizer",
              desc: "Subtle stereo widening & spatial ambience",
              enabledKey: "virtualizerEnabled",
              strengthKey: "virtualizerStrength",
            },
            {
              title: "Loudness Enhancer",
              desc: "Adaptive dynamic range & vocal presence boost",
              enabledKey: "loudnessEnhancerEnabled",
              strengthKey: "loudnessEnhancerStrength",
            },
          ].map((eff) => {
            const on = Boolean(prefs[eff.enabledKey]);
            const val = Number(prefs[eff.strengthKey] || 0);
            return (
              <div key={eff.enabledKey} className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-sm">{eff.title}</div>
                    <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                      {eff.desc}
                    </div>
                  </div>
                  <M3Switch checked={on} onChange={(v) => setPref(eff.enabledKey, v)} />
                </div>
                {on && (
                  <div className="flex items-center gap-4">
                    <M3Slider
                      value={val}
                      min={0}
                      max={1000}
                      step={25}
                      onChange={(v) => setPref(eff.strengthKey, v)}
                    />
                    <span className="text-xs font-mono font-bold w-14 text-right">
                      {Math.round(val / 10)}%
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </SettingsSubsection>

        {/* Master Volume Card */}
        <div
          className="rounded-3xl p-5 border space-y-2"
          style={{
            backgroundColor: "var(--m3-surface-container-low)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm flex items-center gap-2">
              <Volume2 size={17} style={{ color: "var(--m3-primary)" }} /> Output Gain / Volume
            </span>
            <span className="text-xs font-bold">{Math.round(volume * 100)}%</span>
          </div>
          <M3Slider
            value={Math.round(volume * 100)}
            min={0}
            max={100}
            step={1}
            onChange={(v) => setVolume(v / 100)}
          />
        </div>
      </div>

      {/* Save Preset Modal */}
      <M3Modal
        open={showSaveDialog}
        onClose={() => setShowSaveDialog(false)}
        title="Save Custom EQ Preset"
      >
        <form onSubmit={handleSaveCustomPreset} className="p-6 space-y-4">
          <input
            type="text"
            autoFocus
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="Preset name (e.g. Late Night)"
            className="w-full px-4 py-3 rounded-2xl text-sm border outline-none"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline)",
            }}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSaveDialog(false)}
              className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              Save
            </button>
          </div>
        </form>
      </M3Modal>

      {/* Manage & Pin Presets Modal */}
      <M3Modal
        open={showManageCustom}
        onClose={() => setShowManageCustom(false)}
        title="Manage & Pin Presets"
      >
        <div className="p-4 divide-y" style={{ borderColor: "var(--m3-outline-variant)" }}>
          {[...EQUALIZER_PRESETS, ...customPresets].map((p) => {
            const pinned = pinnedNames.includes(p.name);
            return (
              <div key={p.name} className="py-3 px-2 flex items-center justify-between gap-3">
                <span className="text-sm font-bold">{p.displayName}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => togglePinPreset(p.name)}
                    className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: pinned
                        ? "var(--m3-primary-container)"
                        : "var(--m3-surface-container-high)",
                      color: pinned ? "var(--m3-on-primary-container)" : "var(--m3-on-surface)",
                    }}
                  >
                    {pinned ? "Pinned" : "Pin"}
                  </button>
                  {p.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomPreset(p.name)}
                      className="p-1.5 rounded-full hover:bg-red-500/20 text-red-400 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </M3Modal>
    </div>
  );
}
