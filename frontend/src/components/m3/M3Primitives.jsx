import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Music } from "lucide-react";
import { COLLAGE_PATTERNS } from "../../data/preferencesSchema";

export function SmartArtwork({
  src,
  alt = "",
  className = "",
  rounded = "rounded-2xl",
  iconSize = 22,
  badge = null,
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center flex-shrink-0 ${rounded} ${className}`}
      style={{ backgroundColor: "var(--m3-surface-container-highest)" }}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-opacity duration-200"
        />
      ) : (
        <Music
          size={iconSize}
          style={{ color: "var(--m3-on-surface-variant)", opacity: 0.7 }}
        />
      )}
      {badge}
    </div>
  );
}

export function PlayingEqBars({ active = true, color = "var(--m3-primary)" }) {
  if (!active) {
    return (
      <span
        className="inline-block w-2 h-2 rounded-full"
        style={{ backgroundColor: color }}
      />
    );
  }
  return (
    <div className="flex items-end gap-[2px] h-3.5 w-3.5 justify-center">
      <div className="w-[3px] h-full rounded-full eq-bar-1" style={{ backgroundColor: color }} />
      <div className="w-[3px] h-full rounded-full eq-bar-2" style={{ backgroundColor: color }} />
      <div className="w-[3px] h-full rounded-full eq-bar-3" style={{ backgroundColor: color }} />
    </div>
  );
}

export function M3Switch({ checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      className={`relative inline-flex items-center w-12 h-7 rounded-full transition-colors duration-200 flex-shrink-0 ${
        disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"
      }`}
      style={{
        backgroundColor: checked
          ? "var(--m3-primary)"
          : "var(--m3-surface-container-highest)",
        border: checked ? "2px solid var(--m3-primary)" : "2px solid var(--m3-outline)",
      }}
    >
      <span
        className="inline-flex items-center justify-center rounded-full transition-all duration-200 shadow-sm"
        style={{
          width: checked ? 20 : 16,
          height: checked ? 20 : 16,
          transform: checked ? "translateX(22px)" : "translateX(4px)",
          backgroundColor: checked ? "var(--m3-on-primary)" : "var(--m3-outline)",
          color: checked ? "var(--m3-primary)" : "transparent",
        }}
      >
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
    </button>
  );
}

export function M3Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  onChangeCommitted,
  disabled = false,
  className = "",
}) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;

  return (
    <div className={`relative flex items-center w-full h-6 ${className}`}>
      <div
        className="w-full h-2 rounded-full overflow-hidden"
        style={{ backgroundColor: "var(--m3-surface-container-highest)" }}
      >
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${pct}%`,
            backgroundColor: disabled ? "var(--m3-outline)" : "var(--m3-primary)",
          }}
        />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange?.(Number(e.target.value))}
        onMouseUp={(e) => onChangeCommitted?.(Number(e.currentTarget.value))}
        onTouchEnd={(e) => onChangeCommitted?.(Number(e.currentTarget.value))}
        onKeyUp={(e) => onChangeCommitted?.(Number(e.currentTarget.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
      />
      <div
        className="pointer-events-none absolute w-4 h-4 rounded-full shadow-md border-2 transition-[left] duration-75"
        style={{
          left: `calc(${pct}% - 8px)`,
          backgroundColor: disabled ? "var(--m3-outline)" : "var(--m3-primary)",
          borderColor: "var(--m3-surface)",
        }}
      />
    </div>
  );
}

/**
 * Animated wavy scrubber bar mirroring PixelPlayer's WavySliderExpressive.
 */
export function WavySlider({
  value = 0,
  max = 100,
  isPlaying = false,
  activeColor = "var(--m3-on-primary-container)",
  trackColor = "rgba(255,255,255,0.22)",
  onSeek,
  className = "",
}) {
  const barRef = useRef(null);
  const [draggingValue, setDraggingValue] = useState(null);
  const currentVal = draggingValue !== null ? draggingValue : value;
  const pct = max > 0 ? Math.max(0, Math.min(1, currentVal / max)) : 0;

  const computeValFromPointer = (clientX) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * max;
  };

  const wavePath = useMemo(() => {
    const width = 400;
    const midY = 12;
    const amp = isPlaying ? 3.2 : 0.7;
    const pts = [];
    for (let x = 0; x <= width; x += 4) {
      const y = midY + Math.sin((x / 24) * Math.PI * 2) * amp;
      pts.push(`${x === 0 ? "M" : "L"}${x},${y.toFixed(2)}`);
    }
    return pts.join(" ");
  }, [isPlaying]);

  return (
    <div
      ref={barRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const val = computeValFromPointer(e.clientX);
        setDraggingValue(val);
      }}
      onPointerMove={(e) => {
        if (draggingValue === null) return;
        setDraggingValue(computeValFromPointer(e.clientX));
      }}
      onPointerUp={(e) => {
        if (draggingValue !== null) {
          const val = computeValFromPointer(e.clientX);
          setDraggingValue(null);
          onSeek?.(val);
        }
      }}
      className={`relative h-8 flex items-center cursor-pointer select-none ${className}`}
    >
      {/* Background flat track */}
      <div
        className="w-full h-[5px] rounded-full overflow-hidden"
        style={{ backgroundColor: trackColor }}
      />
      {/* Active wavy overlay clipped to progress */}
      <div
        className="absolute left-0 top-1/2 -translate-y-1/2 h-6 overflow-hidden pointer-events-none"
        style={{ width: `${pct * 100}%` }}
      >
        <svg
          viewBox="0 0 400 24"
          preserveAspectRatio="none"
          className="h-full w-[400px] min-w-full"
        >
          <path
            d={wavePath}
            fill="none"
            stroke={activeColor}
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {/* Pill thumb */}
      <div
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-2.5 h-5 rounded-full shadow-md transition-transform"
        style={{
          left: `calc(${pct * 100}% - 5px)`,
          backgroundColor: activeColor,
        }}
      />
    </div>
  );
}

export function ExpressiveTopBar({
  title,
  subtitle = null,
  onBack = null,
  rightActions = null,
  sticky = true,
}) {
  return (
    <header
      className={`${
        sticky ? "sticky top-0 z-20 backdrop-blur-xl" : ""
      } px-6 pt-5 pb-4 flex items-center justify-between gap-4 border-b`}
      style={{
        backgroundColor: "color-mix(in srgb, var(--m3-surface) 88%, transparent)",
        borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 hover:opacity-90 flex-shrink-0"
            style={{
              backgroundColor: "var(--m3-surface-container-high)",
              color: "var(--m3-on-surface)",
            }}
            aria-label="Back"
          >
            <ArrowLeft size={19} />
          </button>
        )}
        <div className="min-w-0">
          <h1
            className="text-2xl font-bold truncate font-display-expressive"
            style={{ color: "var(--m3-on-surface)" }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className="text-xs truncate mt-0.5"
              style={{ color: "var(--m3-on-surface-variant)" }}
            >
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {rightActions && <div className="flex items-center gap-2 flex-shrink-0">{rightActions}</div>}
    </header>
  );
}

export function SettingsSubsection({ title, children, className = "" }) {
  return (
    <section className={`space-y-2.5 ${className}`}>
      {title && (
        <h3
          className="px-2 text-xs font-bold uppercase tracking-wider"
          style={{ color: "var(--m3-primary)" }}
        >
          {title}
        </h3>
      )}
      <div
        className="rounded-3xl overflow-hidden divide-y"
        style={{
          backgroundColor: "var(--m3-surface-container-low)",
          borderColor: "var(--m3-outline-variant)",
          borderWidth: 1,
          borderStyle: "solid",
        }}
      >
        {children}
      </div>
    </section>
  );
}

export function SwitchSettingItem({
  title,
  subtitle,
  checked,
  onCheckedChange,
  icon = null,
  disabled = false,
}) {
  return (
    <div
      onClick={() => !disabled && onCheckedChange?.(!checked)}
      className={`px-5 py-4 flex items-center justify-between gap-4 transition-colors ${
        disabled ? "opacity-55 cursor-not-allowed" : "cursor-pointer hover:bg-white/[0.03]"
      }`}
      style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)" }}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        {icon && (
          <div style={{ color: "var(--m3-secondary)" }} className="flex-shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="font-semibold text-[15px]" style={{ color: "var(--m3-on-surface)" }}>
            {title}
          </div>
          {subtitle && (
            <div className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--m3-on-surface-variant)" }}>
              {subtitle}
            </div>
          )}
        </div>
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <M3Switch checked={checked} onChange={onCheckedChange} disabled={disabled} />
      </div>
    </div>
  );
}

export function NavSettingsItem({ title, subtitle, icon = null, trailing = null, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors cursor-pointer"
      style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)" }}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        {icon && (
          <div style={{ color: "var(--m3-secondary)" }} className="flex-shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="font-semibold text-[15px]" style={{ color: "var(--m3-on-surface)" }}>
            {title}
          </div>
          {subtitle && (
            <div className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--m3-on-surface-variant)" }}>
              {subtitle}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0" style={{ color: "var(--m3-on-surface-variant)" }}>
        {trailing || <ChevronRight size={19} />}
      </div>
    </button>
  );
}

export function ThemeSelectorItem({
  label,
  description,
  options = {},
  selectedKey,
  onSelectionChanged,
  icon = null,
}) {
  const entries = Array.isArray(options) ? options : Object.entries(options);
  return (
    <div
      className="px-5 py-4 space-y-3"
      style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)" }}
    >
      <div className="flex items-center gap-3.5">
        {icon && (
          <div style={{ color: "var(--m3-secondary)" }} className="flex-shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="font-semibold text-[15px]" style={{ color: "var(--m3-on-surface)" }}>
            {label}
          </div>
          {description && (
            <div className="text-xs mt-0.5" style={{ color: "var(--m3-on-surface-variant)" }}>
              {description}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 pl-0 sm:pl-8">
        {entries.map(([key, text]) => {
          const active = String(selectedKey) === String(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectionChanged?.(key)}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
              style={{
                backgroundColor: active
                  ? "var(--m3-primary-container)"
                  : "var(--m3-surface-container-high)",
                color: active
                  ? "var(--m3-on-primary-container)"
                  : "var(--m3-on-surface-variant)",
              }}
            >
              {active && <Check size={13} />}
              <span>{text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SliderSettingsItem({
  label,
  subtitle = null,
  value,
  min,
  max,
  step = 1,
  onChange,
  onChangeCommitted,
  formatValue = (v) => String(v),
  icon = null,
}) {
  return (
    <div
      className="px-5 py-4 space-y-2"
      style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)" }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {icon && <div style={{ color: "var(--m3-secondary)" }}>{icon}</div>}
          <div>
            <div className="font-semibold text-[15px]" style={{ color: "var(--m3-on-surface)" }}>
              {label}
            </div>
            {subtitle && (
              <div className="text-xs mt-0.5" style={{ color: "var(--m3-on-surface-variant)" }}>
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <span
          className="text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0"
          style={{
            backgroundColor: "var(--m3-primary-container)",
            color: "var(--m3-on-primary-container)",
          }}
        >
          {formatValue(value)}
        </span>
      </div>
      <M3Slider
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
        onChangeCommitted={onChangeCommitted}
      />
    </div>
  );
}

export function ActionSettingsItem({
  title,
  subtitle,
  icon = null,
  primaryLabel,
  onPrimaryAction,
  secondaryLabel = null,
  onSecondaryAction = null,
  disabled = false,
}) {
  return (
    <div
      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 45%, transparent)" }}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        {icon && (
          <div style={{ color: "var(--m3-secondary)" }} className="mt-0.5 flex-shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="font-semibold text-[15px]" style={{ color: "var(--m3-on-surface)" }}>
            {title}
          </div>
          {subtitle && (
            <div className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--m3-on-surface-variant)" }}>
              {subtitle}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {secondaryLabel && (
          <button
            type="button"
            disabled={disabled}
            onClick={onSecondaryAction}
            className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--m3-surface-container-high)",
              color: "var(--m3-on-surface)",
            }}
          >
            {secondaryLabel}
          </button>
        )}
        {primaryLabel && (
          <button
            type="button"
            disabled={disabled}
            onClick={onPrimaryAction}
            className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--m3-primary)",
              color: "var(--m3-on-primary)",
            }}
          >
            {primaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function M3Select({
  value,
  options = [],
  onChange,
  align = "right",
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const normalized = useMemo(
    () =>
      options.map((opt) =>
        Array.isArray(opt)
          ? { value: opt[0], label: opt[1] }
          : { value: opt.value, label: opt.label }
      ),
    [options]
  );

  const activeOpt =
    normalized.find((o) => String(o.value) === String(value)) || normalized[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 border cursor-pointer transition-colors"
        style={{
          backgroundColor: "var(--m3-surface-container-high)",
          color: "var(--m3-on-surface)",
          borderColor: open
            ? "var(--m3-primary)"
            : "color-mix(in srgb, var(--m3-outline-variant) 65%, transparent)",
        }}
      >
        <span>{activeOpt?.label ?? value}</span>
        <ChevronDown
          size={14}
          className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className={`absolute ${
              align === "left" ? "left-0" : "right-0"
            } mt-2 min-w-[180px] max-h-72 overflow-y-auto rounded-[20px] p-1.5 border shadow-2xl z-50 backdrop-blur-xl`}
            style={{
              backgroundColor: "var(--m3-surface-container-high)",
              borderColor: "var(--m3-outline-variant)",
              color: "var(--m3-on-surface)",
            }}
          >
            {normalized.map((opt) => {
              const selected = String(opt.value) === String(value);
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => {
                    onChange?.(opt.value);
                    setOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-2xl text-xs font-bold flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--m3-primary-container)"
                      : "transparent",
                    color: selected
                      ? "var(--m3-on-primary-container)"
                      : "var(--m3-on-surface)",
                  }}
                >
                  <span className="truncate">{opt.label}</span>
                  {selected && <Check size={13} className="flex-shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function M3Modal({ open, onClose, title = null, maxWidth = "max-w-lg", children }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidth} max-h-[86vh] flex flex-col rounded-[28px] shadow-2xl overflow-hidden border`}
            style={{
              backgroundColor: "var(--m3-surface-container)",
              color: "var(--m3-on-surface)",
              borderColor: "var(--m3-outline-variant)",
            }}
          >
            {title && (
              <div
                className="px-6 py-4 border-b flex items-center justify-between"
                style={{ borderColor: "color-mix(in srgb, var(--m3-outline-variant) 50%, transparent)" }}
              >
                <h2 className="text-lg font-bold">{title}</h2>
              </div>
            )}
            <div className="overflow-y-auto flex-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Renders PixelPlayer's 5 Home Mix AlbumArtCollage patterns
 * (COSMIC_SWIRL, HONEYCOMB_GROOVE, VINYL_STACK, PIXEL_MOSAIC, STARDUST_SCATTER).
 */
export function AlbumArtCollage({
  artUrls = [],
  pattern = COLLAGE_PATTERNS.COSMIC_SWIRL,
  className = "",
}) {
  const padded = useMemo(() => {
    const clean = artUrls.filter(Boolean);
    if (clean.length === 0) return [null, null, null, null];
    const out = [];
    for (let i = 0; i < 4; i++) out.push(clean[i % clean.length]);
    return out;
  }, [artUrls]);

  if (pattern === COLLAGE_PATTERNS.VINYL_STACK) {
    return (
      <div className={`relative h-44 flex items-center justify-center ${className}`}>
        {padded.slice(0, 4).map((url, idx) => (
          <div
            key={idx}
            className="absolute w-32 h-32 rounded-3xl overflow-hidden shadow-xl border-2 transition-transform"
            style={{
              transform: `translateX(${(idx - 1.5) * 34}px) rotate(${(idx - 1.5) * 6}deg)`,
              zIndex: idx + 1,
              borderColor: "var(--m3-surface)",
            }}
          >
            <SmartArtwork src={url} className="w-full h-full" rounded="rounded-none" />
          </div>
        ))}
      </div>
    );
  }

  if (pattern === COLLAGE_PATTERNS.HONEYCOMB_GROOVE) {
    return (
      <div className={`grid grid-cols-4 gap-2 ${className}`}>
        {padded.map((url, idx) => (
          <SmartArtwork
            key={idx}
            src={url}
            className={`w-full aspect-square ${idx % 2 === 1 ? "translate-y-2" : ""}`}
            rounded="rounded-[34%]"
          />
        ))}
      </div>
    );
  }

  if (pattern === COLLAGE_PATTERNS.STARDUST_SCATTER) {
    return (
      <div className={`grid grid-cols-4 gap-3 items-center ${className}`}>
        {padded.map((url, idx) => (
          <SmartArtwork
            key={idx}
            src={url}
            className="w-full aspect-square shadow-lg"
            rounded={idx % 2 === 0 ? "rounded-full" : "rounded-[24px]"}
          />
        ))}
      </div>
    );
  }

  if (pattern === COLLAGE_PATTERNS.PIXEL_MOSAIC) {
    return (
      <div className={`grid grid-cols-4 gap-1.5 ${className}`}>
        {padded.map((url, idx) => (
          <SmartArtwork
            key={idx}
            src={url}
            className="w-full aspect-square"
            rounded="rounded-xl"
          />
        ))}
      </div>
    );
  }

  // COSMIC_SWIRL (default signature rounded + flower mix shapes)
  const radii = ["rounded-full", "rounded-[28px]", "rounded-tl-full rounded-br-full rounded-tr-2xl rounded-bl-2xl", "rounded-3xl"];
  return (
    <div className={`grid grid-cols-4 gap-3 ${className}`}>
      {padded.map((url, idx) => (
        <SmartArtwork
          key={idx}
          src={url}
          className="w-full aspect-square shadow-lg"
          rounded={radii[idx % radii.length]}
        />
      ))}
    </div>
  );
}
