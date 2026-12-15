import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Cpu,
  HardDrive,
  Heart,
  Info,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { usePreferences } from "../context/PreferencesContext";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { splitArtistsWithRules } from "../data/db_utils";
import { ALBUM_ART_PALETTE_STYLES, DEFAULT_PREFERENCES } from "../data/preferencesSchema";
import { formatFileSize } from "../data/utils";
import { wailsBridge } from "../data/wailsBridge";
import { generateColorSchemeFromSeed } from "../theme/colorRoles";
import {
  ExpressiveTopBar,
  M3Modal,
  NavSettingsItem,
  SettingsSubsection,
  SliderSettingsItem,
  SwitchSettingItem,
  ThemeSelectorItem,
} from "../components/m3/M3Primitives";

/* ─── 1. Album Art Palette Style & Accuracy Screen ────────────────────────────────── */
export function PaletteStyleSettingsScreen() {
  const navigate = useNavigate();
  const { prefs, setPref, isDarkTheme } = usePreferences();

  const previewScheme = useMemo(
    () =>
      generateColorSchemeFromSeed(
        "#A36AF2",
        isDarkTheme,
        prefs.albumArtPaletteStyle || ALBUM_ART_PALETTE_STYLES.TONAL_SPOT
      ),
    [isDarkTheme, prefs.albumArtPaletteStyle]
  );

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Album Art Palette"
        subtitle="Dynamic color generation style & sampling accuracy"
        onBack={() => navigate(-1)}
      />
      <div className="max-w-3xl mx-auto px-5 pt-6 space-y-6">
        {/* Live Preview Card */}
        <section
          className="rounded-[28px] p-6 border space-y-4"
          style={{
            backgroundColor: previewScheme.surfaceContainer,
            borderColor: previewScheme.outlineVariant,
            color: previewScheme.onSurface,
          }}
        >
          <div className="text-xs font-bold uppercase tracking-wider opacity-70">
            Live Palette Preview
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center font-bold"
                style={{
                  backgroundColor: previewScheme.primaryContainer,
                  color: previewScheme.onPrimaryContainer,
                }}
              >
                ♪
              </div>
              <div>
                <div className="font-bold">Dynamic Now Playing Theme</div>
                <div className="text-xs" style={{ color: previewScheme.onSurfaceVariant }}>
                  Style: {prefs.albumArtPaletteStyle}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="px-4 py-2 rounded-full text-xs font-bold"
              style={{
                backgroundColor: previewScheme.primary,
                color: previewScheme.onPrimary,
              }}
            >
              Primary Pill
            </button>
          </div>
          <div className="flex gap-2">
            {[
              ["Primary", previewScheme.primary],
              ["Secondary", previewScheme.secondary],
              ["Tertiary", previewScheme.tertiary],
              ["Container", previewScheme.primaryContainer],
            ].map(([lbl, hex]) => (
              <div key={lbl} className="flex-1 text-center">
                <div className="h-6 rounded-lg mb-1" style={{ backgroundColor: hex }} />
                <span className="text-[10px] opacity-75">{lbl}</span>
              </div>
            ))}
          </div>
        </section>

        <SettingsSubsection title="Palette Style">
          <ThemeSelectorItem
            label="Color Scheme Algorithm"
            options={{
              [ALBUM_ART_PALETTE_STYLES.TONAL_SPOT]: "Tonal Spot (M3 Default)",
              [ALBUM_ART_PALETTE_STYLES.VIBRANT]: "Vibrant",
              [ALBUM_ART_PALETTE_STYLES.EXPRESSIVE]: "Expressive",
              [ALBUM_ART_PALETTE_STYLES.FRUIT_SALAD]: "Fruit Salad",
            }}
            selectedKey={prefs.albumArtPaletteStyle}
            onSelectionChanged={(v) => setPref("albumArtPaletteStyle", v)}
          />
          <SliderSettingsItem
            label="Sampling Accuracy"
            value={Number(prefs.albumArtColorAccuracy ?? 0)}
            min={0}
            max={2}
            step={1}
            valueDisplayText={
              prefs.albumArtColorAccuracy === 0
                ? "Fast"
                : prefs.albumArtColorAccuracy === 1
                  ? "Balanced"
                  : "Maximum"
            }
            onValueChange={(v) => setPref("albumArtColorAccuracy", v)}
          />
        </SettingsSubsection>
      </div>
    </div>
  );
}

/* ─── 2. NavBar Corner Radius Screen ──────────────────────────────────────────────── */
export function NavBarCornerRadiusScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const radius = Number(prefs.navBarCornerRadius ?? 32);

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Nav Bar Shape"
        subtitle="Customize navigation pill corner radius (0px to 60px)"
        onBack={() => navigate(-1)}
      />
      <div className="max-w-2xl mx-auto px-5 pt-6 space-y-6">
        <div
          className="p-8 rounded-3xl border flex flex-col items-center gap-4"
          style={{
            backgroundColor: "var(--m3-surface-container-low)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <div
            className="w-72 h-16 border flex items-center justify-around px-6 shadow-xl transition-all"
            style={{
              backgroundColor: "var(--m3-surface-container-high)",
              borderColor: "var(--m3-outline-variant)",
              borderRadius: `${radius}px`,
            }}
          >
            <span
              className="px-4 py-1.5 rounded-full text-xs font-bold"
              style={{
                backgroundColor: "var(--m3-primary-container)",
                color: "var(--m3-on-primary-container)",
              }}
            >
              Home
            </span>
            <span className="text-xs font-semibold opacity-70">Search</span>
            <span className="text-xs font-semibold opacity-70">Library</span>
          </div>
          <span className="text-xs font-mono opacity-70">Radius: {radius}px</span>
        </div>

        <SettingsSubsection title="Corner Radius">
          <SliderSettingsItem
            label="Corner Radius"
            value={radius}
            min={0}
            max={60}
            step={2}
            valueDisplayText={`${radius}px`}
            onValueChange={(v) => setPref("navBarCornerRadius", v)}
          />
        </SettingsSubsection>
      </div>
    </div>
  );
}

/* ─── 3. Experimental Settings Screen ─────────────────────────────────────────────── */
export function ExperimentalSettingsScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const tweaks = prefs.fullPlayerLoadingTweaks || DEFAULT_PREFERENCES.fullPlayerLoadingTweaks;

  const setTweak = (key, val) => {
    setPref("fullPlayerLoadingTweaks", { ...tweaks, [key]: val });
  };

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Experimental Tweaks"
        subtitle="Full player transitions, animated lyrics blur & cover quality"
        onBack={() => navigate(-1)}
      />
      <div className="max-w-3xl mx-auto px-5 pt-6 space-y-6">
        <SettingsSubsection title="Animated Lyrics & Blur">
          <SwitchSettingItem
            title="Use Animated Lyrics Renderer"
            checked={Boolean(prefs.useAnimatedLyrics)}
            onCheckedChange={(v) => setPref("useAnimatedLyrics", v)}
          />
          <SwitchSettingItem
            title="Depth Blur on Inactive Lyrics Lines"
            checked={Boolean(prefs.animatedLyricsBlurEnabled)}
            onCheckedChange={(v) => setPref("animatedLyricsBlurEnabled", v)}
          />
          <SliderSettingsItem
            label="Lyrics Blur Strength"
            value={Number(prefs.animatedLyricsBlurStrength ?? 2.5)}
            min={0.5}
            max={8}
            step={0.5}
            valueDisplayText={`${Number(prefs.animatedLyricsBlurStrength ?? 2.5).toFixed(1)}px`}
            onValueChange={(v) => setPref("animatedLyricsBlurStrength", v)}
          />
          <ThemeSelectorItem
            label="Album Art Render Quality"
            options={{ LOW: "Low", MEDIUM: "Medium", HIGH: "High", ORIGINAL: "Original" }}
            selectedKey={prefs.albumArtQuality}
            onSelectionChanged={(v) => setPref("albumArtQuality", v)}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Full Player Sheet Loading Tweaks">
          <SwitchSettingItem
            title="Show Placeholders During Open"
            checked={Boolean(tweaks.showPlaceholders)}
            onCheckedChange={(v) => setTweak("showPlaceholders", v)}
          />
          <SwitchSettingItem
            title="Switch Track on Drag Release Only"
            checked={Boolean(tweaks.switchOnDragRelease)}
            onCheckedChange={(v) => setTweak("switchOnDragRelease", v)}
          />
          <SliderSettingsItem
            label="Content Appear Threshold"
            value={Number(tweaks.contentAppearThresholdPercent ?? 98)}
            min={50}
            max={100}
            step={1}
            valueDisplayText={`${tweaks.contentAppearThresholdPercent ?? 98}%`}
            onValueChange={(v) => setTweak("contentAppearThresholdPercent", v)}
          />
        </SettingsSubsection>
      </div>
    </div>
  );
}

/* ─── 4. Artist Settings + Delimiter + Word Delimiter Screens ────────────────────── */
export function ArtistSettingsScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const { showToast } = useToast();

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Multi-Artist Parsing"
        subtitle="Configure how featured and collaborating artists are split"
        onBack={() => navigate(-1)}
      />
      <div className="max-w-3xl mx-auto px-5 pt-6 space-y-6">
        <SettingsSubsection title="Artist Attribution">
          <SwitchSettingItem
            title="Group Albums by Album Artist"
            checked={Boolean(prefs.groupByAlbumArtist)}
            onCheckedChange={(v) => setPref("groupByAlbumArtist", v)}
          />
          <SwitchSettingItem
            title="Extract Featured Artists from Song Title"
            subtitle="Detects patterns like '(feat. Artist)' in track titles"
            checked={Boolean(prefs.extractArtistsFromTitle)}
            onCheckedChange={(v) => setPref("extractArtistsFromTitle", v)}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Delimiters">
          <NavSettingsItem
            title="Character Delimiters"
            subtitle={(prefs.artistDelimiters || []).join("  ") || "None"}
            onClick={() => navigate("/settings/delimiters")}
          />
          <NavSettingsItem
            title="Word Delimiters"
            subtitle={(prefs.artistWordDelimiters || []).slice(0, 6).join(", ")}
            onClick={() => navigate("/settings/word-delimiters")}
          />
        </SettingsSubsection>

        <SettingsSubsection title="Sample Live Test">
          <div className="p-4 text-xs space-y-1.5">
            <div className="opacity-70">
              Preview on &ldquo;Song Title (feat. Wizkid) / Burna Boy; Tems&rdquo;:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {splitArtistsWithRules(
                "Burna Boy; Tems",
                "Song Title (feat. Wizkid)",
                {
                  artistDelimiters: prefs.artistDelimiters,
                  artistWordDelimiters: prefs.artistWordDelimiters,
                  extractArtistsFromTitle: prefs.extractArtistsFromTitle,
                }
              ).map((name) => (
                <span
                  key={name}
                  className="px-2.5 py-1 rounded-full font-bold"
                  style={{
                    backgroundColor: "var(--m3-primary-container)",
                    color: "var(--m3-on-primary-container)",
                  }}
                >
                  {name}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => showToast("Rules apply dynamically across Artist & Library views.", "info")}
              className="mt-2 text-xs font-bold cursor-pointer"
              style={{ color: "var(--m3-primary)" }}
            >
              Verify Parsing Rules
            </button>
          </div>
        </SettingsSubsection>
      </div>
    </div>
  );
}

function GenericDelimiterEditor({ title, subtitle, prefKey, defaultList }) {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const [input, setInput] = useState("");
  const items = prefs[prefKey] || defaultList;

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title={title}
        subtitle={subtitle}
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={() => setPref(prefKey, defaultList)}
            className="px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: "var(--m3-surface-container-high)" }}
          >
            <RotateCcw size={13} /> Reset
          </button>
        }
      />
      <div className="max-w-2xl mx-auto px-5 pt-6 space-y-5">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Add delimiter..."
            className="flex-1 px-4 py-2.5 rounded-full text-sm outline-none border"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          />
          <button
            type="button"
            onClick={() => {
              const val = input.trim();
              if (!val) return;
              setPref(prefKey, [...new Set([...items, val])]);
              setInput("");
            }}
            className="px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
          >
            <Plus size={14} /> Add
          </button>
        </div>

        <div className="space-y-1.5">
          {items.map((item) => (
            <div
              key={item}
              className="px-4 py-3 rounded-2xl flex items-center justify-between border"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline-variant)",
              }}
            >
              <span className="font-mono text-sm font-bold">{item}</span>
              <button
                type="button"
                onClick={() =>
                  setPref(
                    prefKey,
                    items.filter((x) => x !== item)
                  )
                }
                className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DelimiterConfigScreen() {
  return (
    <GenericDelimiterEditor
      title="Character Delimiters"
      subtitle="Split artist tags on punctuation characters like ; or /"
      prefKey="artistDelimiters"
      defaultList={DEFAULT_PREFERENCES.artistDelimiters}
    />
  );
}

export function WordDelimiterConfigScreen() {
  return (
    <GenericDelimiterEditor
      title="Word Delimiters"
      subtitle="Split artist tags on connector words like feat., ft., with"
      prefKey="artistWordDelimiters"
      defaultList={DEFAULT_PREFERENCES.artistWordDelimiters}
    />
  );
}

/* ─── 5. Device Audio Capabilities & Stream Disk Cache Screen ─────────────────────── */
export function DeviceCapabilitiesScreen() {
  const navigate = useNavigate();
  const { prefs, setPref } = usePreferences();
  const { showToast } = useToast();

  const [caps, setCaps] = useState(null);
  const [cacheStats, setCacheStats] = useState(null);

  const loadStats = () => {
    wailsBridge.getDeviceAudioCapabilities().then(setCaps).catch(() => {});
    wailsBridge.getCacheStats().then(setCacheStats).catch(() => {});
  };

  useEffect(() => {
    loadStats();
  }, []);

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Device Capabilities"
        subtitle="Audio output decoders, FFmpeg fallback & stream disk cache"
        onBack={() => navigate(-1)}
      />
      <div className="max-w-3xl mx-auto px-5 pt-6 space-y-6">
        <SettingsSubsection title="Audio Engine Environment">
          <div className="p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-bold">
                <Cpu size={16} style={{ color: "var(--m3-primary)" }} />
                Runtime Platform
              </span>
              <span className="font-mono text-xs opacity-80">
                {caps ? `${caps.os} / ${caps.arch}` : "Loading..."}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold">FFmpeg Codec Fallback (ALAC / APE / WMA)</span>
              <span
                className="px-2.5 py-1 rounded-full text-xs font-bold"
                style={{
                  backgroundColor: caps?.ffmpegAvailable
                    ? "var(--m3-primary-container)"
                    : "var(--m3-error-container)",
                  color: caps?.ffmpegAvailable
                    ? "var(--m3-on-primary-container)"
                    : "var(--m3-on-error-container)",
                }}
              >
                {caps?.ffmpegAvailable ? "Available" : "Not detected in PATH"}
              </span>
            </div>
            {caps?.supportedFormats && (
              <div>
                <div className="text-xs font-bold opacity-75 mb-1.5">Supported Extensions</div>
                <div className="flex flex-wrap gap-1.5">
                  {caps.supportedFormats.map((ext) => (
                    <span
                      key={ext}
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold"
                      style={{ backgroundColor: "var(--m3-surface-container-high)" }}
                    >
                      .{ext}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SettingsSubsection>

        <SettingsSubsection title="Stream & Transcode Disk Cache">
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <HardDrive size={18} style={{ color: "var(--m3-secondary)" }} />
                <div>
                  <div className="font-bold text-sm">
                    {cacheStats ? formatFileSize(cacheStats.totalBytes || 0) : "0 B"} used on disk
                  </div>
                  <div className="text-xs opacity-70">
                    {cacheStats?.fileCount || 0} cached streams • Limit{" "}
                    {prefs.albumArtCacheLimitMb || 500} MB
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await wailsBridge.clearStreamCache();
                  loadStats();
                  showToast("Cleared stream disk cache.", "info");
                }}
                className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-error-container)",
                  color: "var(--m3-on-error-container)",
                }}
              >
                Clear Cache
              </button>
            </div>
            <SliderSettingsItem
              label="Stream Disk Cache Cap"
              value={Number(prefs.albumArtCacheLimitMb || 500)}
              min={100}
              max={4000}
              step={100}
              valueDisplayText={`${prefs.albumArtCacheLimitMb || 500} MB`}
              onValueChange={async (mb) => {
                await setPref("albumArtCacheLimitMb", mb);
                await wailsBridge.setStreamCacheLimitMb(mb);
                loadStats();
              }}
            />
          </div>
        </SettingsSubsection>
      </div>
    </div>
  );
}

/* ─── 6. About, Open-Source Licenses & Easter Egg Screen ────────────────────────────── */
export function AboutScreen() {
  const navigate = useNavigate();
  const [tapCount, setTapCount] = useState(0);
  const songsCount = useLiveQuery(() => db.songs.count(), []) ?? 0;

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar title="About" onBack={() => navigate(-1)} />
      <div className="max-w-2xl mx-auto px-5 pt-8 space-y-6">
        <div
          onClick={() => {
            const next = tapCount + 1;
            setTapCount(next);
            if (next >= 5) {
              setTapCount(0);
              navigate("/easter-egg");
            }
          }}
          className="rounded-[32px] p-8 border text-center space-y-3 cursor-pointer select-none"
          style={{
            background:
              "linear-gradient(135deg, var(--m3-primary-container) 0%, var(--m3-surface-container-low) 100%)",
            borderColor: "var(--m3-outline-variant)",
          }}
        >
          <img
            src="/logo_w.jpg"
            alt="Vibes Player"
            className="w-20 h-20 rounded-3xl mx-auto object-cover shadow-xl"
          />
          <h2 className="text-3xl font-extrabold font-display-expressive">
            Vibes Player Desktop
          </h2>
          <p className="text-xs font-semibold opacity-75">
            Version 2.0 • Unified Local &amp; Vibes Cloud Player ({songsCount} indexed tracks)
          </p>
          {tapCount > 0 && tapCount < 5 && (
            <p className="text-[11px] opacity-60">{5 - tapCount} more taps...</p>
          )}
        </div>

        <SettingsSubsection title="Project & Acknowledgments">
          <NavSettingsItem
            title="PixelPlayer Heritage"
            subtitle="Design grammar, expressive Material 3 color roles & workflows inspired by PixelPlayer (MIT / Apache open source)"
            icon={<Heart size={18} />}
            onClick={() => navigate("/open-source-licenses")}
          />
          <NavSettingsItem
            title="Open-Source Licenses"
            subtitle="Wails v2, React 19, Tailwind CSS, Dexie.js, Framer Motion, Lucide, Go-TagLib, FFmpeg, godbus"
            icon={<Info size={18} />}
            onClick={() => navigate("/open-source-licenses")}
          />
          <NavSettingsItem
            title="Launch Mini-Game"
            subtitle="Brick Breaker easter egg"
            icon={<Sparkles size={18} />}
            onClick={() => navigate("/easter-egg")}
          />
        </SettingsSubsection>
      </div>
    </div>
  );
}

export function OpenSourceLicensesScreen() {
  const navigate = useNavigate();
  const libs = [
    ["PixelPlayer", "GPLv3 / Open Source Architecture Inspiration", "Expressive Material 3 player UX, dual-deck crossfade model, and .pxpl backup format."],
    ["Wails v2", "MIT License", "Go + native WebView desktop framework."],
    ["React & React Router", "MIT License", "Declarative UI and hash routing."],
    ["Dexie.js", "Apache 2.0 License", "IndexedDB wrapper for songs, albums, lyrics, engagement stats, and history."],
    ["Framer Motion & Lucide", "MIT & ISC Licenses", "Fluid sheet spring transitions and icon primitives."],
    ["godbus/dbus/v5", "BSD-2-Clause License", "Linux MPRIS2 D-Bus media integration & ScreenSaver inhibit."],
  ];

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar title="Open-Source Licenses" onBack={() => navigate(-1)} />
      <div className="max-w-3xl mx-auto px-5 pt-6 space-y-3">
        {libs.map(([name, license, desc]) => (
          <div
            key={name}
            className="p-5 rounded-3xl border space-y-1"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">{name}</span>
              <span className="text-[11px] font-mono opacity-70">{license}</span>
            </div>
            <p className="text-xs opacity-75">{desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EasterEggScreen() {
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const [score, setScore] = useState(0);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let animId;

    let paddleX = 200;
    let ballX = 240;
    let ballY = 260;
    let dx = 3;
    let dy = -3;
    const bricks = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) {
        bricks.push({ x: 18 + c * 64, y: 24 + r * 24, w: 56, h: 16, alive: true });
      }
    }

    const onMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      paddleX = Math.max(0, Math.min(400, e.clientX - rect.left - 40));
    };
    canvas.addEventListener("mousemove", onMouseMove);

    const draw = () => {
      if (!running) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Bricks
      ctx.fillStyle = "#D0BCFF";
      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        if (ballX > b.x && ballX < b.x + b.w && ballY > b.y && ballY < b.y + b.h) {
          dy = -dy;
          b.alive = false;
          setScore((s) => s + 10);
        }
      }

      // Paddle
      ctx.fillStyle = "#EFB8C8";
      ctx.fillRect(paddleX, 295, 80, 10);

      // Ball
      ctx.beginPath();
      ctx.arc(ballX, ballY, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();

      ballX += dx;
      ballY += dy;
      if (ballX < 6 || ballX > canvas.width - 6) dx = -dx;
      if (ballY < 6) dy = -dy;
      if (ballY > 290 && ballX >= paddleX && ballX <= paddleX + 80) dy = -Math.abs(dy);
      if (ballY > canvas.height) {
        ballX = 240;
        ballY = 220;
        dy = -3;
      }
      animId = requestAnimationFrame(draw);
    };
    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      canvas.removeEventListener("mousemove", onMouseMove);
    };
  }, [running]);

  return (
    <div className="min-h-full pb-36">
      <ExpressiveTopBar
        title="Brick Breaker"
        subtitle={`Score: ${score}`}
        onBack={() => navigate(-1)}
        rightActions={
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
          >
            <Play size={13} /> {running ? "Pause" : "Resume"}
          </button>
        }
      />
      <div className="flex flex-col items-center pt-8 px-5 space-y-3">
        <canvas
          ref={canvasRef}
          width={480}
          height={320}
          className="rounded-3xl border shadow-2xl max-w-full"
          style={{
            backgroundColor: "#140D1B",
            borderColor: "var(--m3-outline-variant)",
          }}
        />
        <p className="text-xs opacity-70">Move your pointer inside the arena to control the paddle.</p>
      </div>
    </div>
  );
}
