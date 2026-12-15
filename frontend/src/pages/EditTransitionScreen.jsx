import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Save } from "lucide-react";
import { evaluateTransitionGains } from "../audio/transitionMath";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { TRANSITION_CURVES, TRANSITION_MODES } from "../data/preferencesSchema";
import {
  ExpressiveTopBar,
  M3Switch,
  SettingsSubsection,
  SliderSettingsItem,
  ThemeSelectorItem,
} from "../components/m3/M3Primitives";

export default function EditTransitionScreen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const playlistId = params.get("playlistId");
  const { prefs, updatePrefs } = usePreferences();
  const { showToast } = useToast();

  const [mode, setMode] = useState(
    prefs.globalTransitionSettings?.mode || TRANSITION_MODES.OVERLAP
  );
  const [durationMs, setDurationMs] = useState(
    prefs.globalTransitionSettings?.durationMs ?? 2000
  );
  const [curveIn, setCurveIn] = useState(
    prefs.globalTransitionSettings?.curveIn || TRANSITION_CURVES.S_CURVE
  );
  const [curveOut, setCurveOut] = useState(
    prefs.globalTransitionSettings?.curveOut || TRANSITION_CURVES.S_CURVE
  );

  useEffect(() => {
    if (!playlistId) return;
    (async () => {
      const rule = await db.transition_rules
        .where("playlist_id")
        .equals(String(playlistId))
        .filter((r) => !r.from_track_id && !r.to_track_id)
        .first();
      if (rule) {
        setMode(rule.mode);
        setDurationMs(rule.duration_ms);
        setCurveIn(rule.curve_in);
        setCurveOut(rule.curve_out);
      }
    })();
  }, [playlistId]);

  const handleSave = async () => {
    if (playlistId) {
      await db.transition_rules
        .where("playlist_id")
        .equals(String(playlistId))
        .filter((r) => !r.from_track_id && !r.to_track_id)
        .delete();
      await db.transition_rules.add({
        playlist_id: String(playlistId),
        from_track_id: null,
        to_track_id: null,
        mode,
        duration_ms: durationMs,
        curve_in: curveIn,
        curve_out: curveOut,
      });
      showToast("Saved playlist transition rule.", "success");
    } else {
      await updatePrefs({
        isCrossfadeEnabled: mode !== TRANSITION_MODES.NONE,
        crossfadeDuration: durationMs,
        globalTransitionSettings: { mode, durationMs, curveIn, curveOut },
      });
      showToast("Saved global transition settings.", "success");
    }
    navigate(-1);
  };

  // Live SVG curve graph preview
  const svgPaths = useMemo(() => {
    const w = 520;
    const h = 160;
    const pad = 16;
    const steps = 40;
    let outPath = "";
    let inPath = "";
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = pad + t * (w - pad * 2);
      const { outGain, inGain } = evaluateTransitionGains(t, mode, curveIn, curveOut);
      const yOut = h - pad - outGain * (h - pad * 2);
      const yIn = h - pad - inGain * (h - pad * 2);
      outPath += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${yOut.toFixed(1)} `;
      inPath += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${yIn.toFixed(1)} `;
    }
    return { w, h, outPath, inPath };
  }, [mode, curveIn, curveOut]);

  return (
    <div
      className="flex-1 overflow-y-auto pb-40"
      style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
    >
      <ExpressiveTopBar
        title={playlistId ? "Playlist Transition" : "Transition Rules"}
        subtitle={
          playlistId
            ? `Override transitions for playlist #${playlistId}`
            : "Global audio crossfade & volume envelope"
        }
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
          >
            <Save size={14} /> Save
          </button>
        }
      />

      <div className="max-w-3xl mx-auto p-6 space-y-6">
        {/* Live Transition Envelope Visualizer */}
        <div
          className="rounded-3xl p-5 border space-y-3"
          style={{
            backgroundColor: "var(--m3-surface-container-low)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span style={{ color: "var(--m3-secondary)" }}>Outgoing Track</span>
            <span style={{ color: "var(--m3-on-surface-variant)" }}>
              {mode === TRANSITION_MODES.NONE ? "Cut" : `${(durationMs / 1000).toFixed(1)}s`}
            </span>
            <span style={{ color: "var(--m3-primary)" }}>Incoming Track</span>
          </div>
          <svg viewBox={`0 0 ${svgPaths.w} ${svgPaths.h}`} className="w-full h-40">
            <path
              d={svgPaths.outPath}
              fill="none"
              stroke="var(--m3-secondary)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d={svgPaths.inPath}
              fill="none"
              stroke="var(--m3-primary)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <SettingsSubsection title="Transition Mode & Timing">
          <div className="px-5 py-4 flex items-center justify-between">
            <div>
              <div className="font-semibold text-sm">Enable Smooth Transitions</div>
              <div className="text-xs" style={{ color: "var(--m3-on-surface-variant)" }}>
                Dual-deck audio engine transitions seamlessly before track ends
              </div>
            </div>
            <M3Switch
              checked={mode !== TRANSITION_MODES.NONE}
              onChange={(on) =>
                setMode(on ? TRANSITION_MODES.OVERLAP : TRANSITION_MODES.NONE)
              }
            />
          </div>

          <ThemeSelectorItem
            label="Mode"
            options={{
              [TRANSITION_MODES.NONE]: "None",
              [TRANSITION_MODES.FADE_IN_OUT]: "Fade Out -> In",
              [TRANSITION_MODES.OVERLAP]: "Overlap",
              [TRANSITION_MODES.SMOOTH]: "Smooth",
            }}
            selectedKey={mode}
            onSelectionChanged={setMode}
          />

          <SliderSettingsItem
            label="Duration"
            value={durationMs}
            min={500}
            max={12000}
            step={500}
            onChange={setDurationMs}
            formatValue={(v) => `${(v / 1000).toFixed(1)}s`}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Volume Curves">
          <ThemeSelectorItem
            label="Outgoing Curve"
            options={{
              [TRANSITION_CURVES.S_CURVE]: "S-Curve",
              [TRANSITION_CURVES.LINEAR]: "Linear",
              [TRANSITION_CURVES.EXP]: "Exponential",
              [TRANSITION_CURVES.LOG]: "Logarithmic",
            }}
            selectedKey={curveOut}
            onSelectionChanged={setCurveOut}
          />
          <ThemeSelectorItem
            label="Incoming Curve"
            options={{
              [TRANSITION_CURVES.S_CURVE]: "S-Curve",
              [TRANSITION_CURVES.LINEAR]: "Linear",
              [TRANSITION_CURVES.EXP]: "Exponential",
              [TRANSITION_CURVES.LOG]: "Logarithmic",
            }}
            selectedKey={curveIn}
            onSelectionChanged={setCurveIn}
          />
        </SettingsSubsection>
      </div>
    </div>
  );
}
