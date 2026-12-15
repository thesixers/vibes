import { ALBUM_ART_PALETTE_STYLES } from "../data/preferencesSchema.js";

export const DEFAULT_DARK_SCHEME = {
  background: "#1E1234",
  surface: "#1E1234",
  surfaceContainerLowest: "#160D28",
  surfaceContainerLow: "#24173B",
  surfaceContainer: "#2A1F40",
  surfaceContainerHigh: "#34274E",
  surfaceContainerHighest: "#3F305C",
  surfaceVariant: "#4A3A66",
  onSurface: "#F4EDFF",
  onSurfaceVariant: "#CBBCE3",
  primary: "#AB47BC",
  onPrimary: "#FFFFFF",
  primaryContainer: "#5B216E",
  onPrimaryContainer: "#F5D9FF",
  secondary: "#F06292",
  onSecondary: "#2C0715",
  secondaryContainer: "#691E3E",
  onSecondaryContainer: "#FFD9E4",
  tertiary: "#FF8A65",
  onTertiary: "#2E0C02",
  tertiaryContainer: "#6E2A14",
  onTertiaryContainer: "#FFDBD0",
  primaryFixed: "#E1BEE7",
  secondaryFixedDim: "#F8BBD0",
  onSecondaryFixed: "#380D1F",
  tertiaryFixedDim: "#FFAB91",
  onTertiaryFixed: "#3B1004",
  outline: "#7D6B99",
  outlineVariant: "#45365E",
  error: "#F2B8B5",
  onError: "#601410",
  errorContainer: "#8C1D18",
  onErrorContainer: "#F9DEDC",
};

export const DEFAULT_LIGHT_SCHEME = {
  background: "#F7F2FF",
  surface: "#FBF8FF",
  surfaceContainerLowest: "#FFFFFF",
  surfaceContainerLow: "#F4EEFC",
  surfaceContainer: "#EDE5FA",
  surfaceContainerHigh: "#E8DEF9",
  surfaceContainerHighest: "#DFD3F5",
  surfaceVariant: "#E8DEF9",
  onSurface: "#1E1237",
  onSurfaceVariant: "#4D4165",
  primary: "#6C4FF5",
  onPrimary: "#FFFFFF",
  primaryContainer: "#E3DBFF",
  onPrimaryContainer: "#23005C",
  secondary: "#AB47BC",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#F7D8FF",
  onSecondaryContainer: "#370048",
  tertiary: "#D85C3A",
  onTertiary: "#FFFFFF",
  tertiaryContainer: "#FFDBD0",
  onTertiaryContainer: "#3A0B00",
  primaryFixed: "#E3DBFF",
  secondaryFixedDim: "#EDB8F8",
  onSecondaryFixed: "#2E003B",
  tertiaryFixedDim: "#FFB59E",
  onTertiaryFixed: "#3A0B00",
  outline: "#78659A",
  outlineVariant: "#D2C5EB",
  error: "#B3261E",
  onError: "#FFFFFF",
  errorContainer: "#F9DEDC",
  onErrorContainer: "#410E0B",
};

export const SETTINGS_CATEGORY_COLORS = {
  library: {
    dark: { bg: "#004A77", fg: "#C2E7FF" },
    light: { bg: "#D7E3FF", fg: "#005AC1" },
  },
  appearance: {
    dark: { bg: "#7D5260", fg: "#FFD8E4" },
    light: { bg: "#FFD8E4", fg: "#631835" },
  },
  playback: {
    dark: { bg: "#633B48", fg: "#FFD8EC" },
    light: { bg: "#FFD8EC", fg: "#631B4B" },
  },
  behavior: {
    dark: { bg: "#3E4C63", fg: "#D7E3FF" },
    light: { bg: "#D7E3FF", fg: "#253347" },
  },
  vibes: {
    dark: { bg: "#5B216E", fg: "#F5D9FF" },
    light: { bg: "#E3DBFF", fg: "#3F148C" },
  },
  ai: {
    dark: { bg: "#004F58", fg: "#88FAFF" },
    light: { bg: "#CCE8EA", fg: "#004F58" },
  },
  backup_restore: {
    dark: { bg: "#3B4869", fg: "#D9E2FF" },
    light: { bg: "#D9E2FF", fg: "#27304E" },
  },
  developer: {
    dark: { bg: "#324F34", fg: "#CBEFD0" },
    light: { bg: "#CBEFD0", fg: "#042106" },
  },
  equalizer: {
    dark: { bg: "#6E4E13", fg: "#FFDEAC" },
    light: { bg: "#FFDEAC", fg: "#281900" },
  },
  device_capabilities: {
    dark: { bg: "#004D61", fg: "#ACEFEE" },
    light: { bg: "#ACEFEE", fg: "#002022" },
  },
  about: {
    dark: { bg: "#3F474D", fg: "#DEE3EB" },
    light: { bg: "#EFF1F7", fg: "#44474F" },
  },
};

const GENRE_THEME_ENTRIES = [
  { key: "pop", dark: ["#3B1836", "#FF8AC2"], light: ["#FFD8EC", "#6E1349"] },
  { key: "rock", dark: ["#3F1917", "#FF8A80"], light: ["#FFDAD6", "#781713"] },
  { key: "hip", dark: ["#3C2B0C", "#FFD180"], light: ["#FFE5B8", "#684300"] },
  { key: "rap", dark: ["#3C2B0C", "#FFD180"], light: ["#FFE5B8", "#684300"] },
  { key: "afro", dark: ["#38250D", "#FFB74D"], light: ["#FFE1B5", "#613800"] },
  { key: "electronic", dark: ["#0E2F3B", "#64FFDA"], light: ["#C4F6EC", "#004D42"] },
  { key: "dance", dark: ["#132946", "#82B1FF"], light: ["#D6E4FF", "#0A306E"] },
  { key: "jazz", dark: ["#22253E", "#B39DDB"], light: ["#E7E1FA", "#322263"] },
  { key: "classical", dark: ["#2B2335", "#D7BDE2"], light: ["#F0E4F7", "#48265E"] },
  { key: "indie", dark: ["#1B3325", "#81C784"], light: ["#D4F2D8", "#124A20"] },
  { key: "r&b", dark: ["#32193B", "#CE93D8"], light: ["#F3DCFA", "#531469"] },
  { key: "soul", dark: ["#36211B", "#FFAB91"], light: ["#FFE0D6", "#6A2311"] },
  { key: "metal", dark: ["#24262B", "#CFD8DC"], light: ["#E4E8EE", "#28323B"] },
  { key: "country", dark: ["#342615", "#FFCC80"], light: ["#FFEBCC", "#5C3C08"] },
  { key: "reggae", dark: ["#16331F", "#A5D6A7"], light: ["#D7F5D8", "#114B21"] },
  { key: "latin", dark: ["#3E1B24", "#FF8A9E"], light: ["#FFD9E0", "#721129"] },
  { key: "gospel", dark: ["#1B2A42", "#90CAF9"], light: ["#DCEEFF", "#0C3969"] },
  { key: "soundtrack", dark: ["#1F2B38", "#80DEEA"], light: ["#D2F5FA", "#004954"] },
];

export function getGenreThemeColors(genreName, isDark = true) {
  const lower = String(genreName || "").toLowerCase();
  if (!lower || lower === "unknown" || lower === "unknown genre") {
    return isDark
      ? { container: "#2B2635", content: "#D7CFE4" }
      : { container: "#EAE5F2", content: "#433C52" };
  }
  const hit = GENRE_THEME_ENTRIES.find((entry) => lower.includes(entry.key));
  if (hit) {
    const [bg, fg] = isDark ? hit.dark : hit.light;
    return { container: bg, content: fg };
  }
  // Deterministic vibrant fallback from genre string hash
  let h = 0;
  for (let i = 0; i < lower.length; i++) {
    h = (h * 31 + lower.charCodeAt(i)) % 360;
  }
  return isDark
    ? {
        container: hslToHex(h, 0.38, 0.19),
        content: hslToHex(h, 0.82, 0.78),
      }
    : {
        container: hslToHex(h, 0.72, 0.9),
        content: hslToHex(h, 0.68, 0.24),
      };
}

export function hexToRgb(hex) {
  const clean = String(hex || "#AB47BC").replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

export function hslToHex(h, s, l) {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = Math.max(0, Math.min(1, s));
  const ln = Math.max(0, Math.min(1, l));
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return rgbToHex(v, v, v);
  }
  const hue2rgb = (p, q, t) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return rgbToHex(
    hue2rgb(p, q, hn + 1 / 3) * 255,
    hue2rgb(p, q, hn) * 255,
    hue2rgb(p, q, hn - 1 / 3) * 255
  );
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const cn = c / 255;
    return cn <= 0.03928 ? cn / 12.92 : ((cn + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function pickReadableOnColor(bgHex, preferDarkHex = "#1A1128", preferLightHex = "#FAF6FF") {
  return contrastRatio(bgHex, preferLightHex) >= contrastRatio(bgHex, preferDarkHex)
    ? preferLightHex
    : preferDarkHex;
}

/**
 * Generates paired Light & Dark Material 3 color schemes from a seed color hex,
 * supporting TONAL_SPOT, VIBRANT, EXPRESSIVE, FRUIT_SALAD, and automatic grayscale
 * detection (matching PixelPlayer ColorRoles.kt).
 */
export function generateColorSchemeFromSeed(
  seedHex,
  paletteStyle = ALBUM_ART_PALETTE_STYLES.TONAL_SPOT
) {
  if (!seedHex || !/^#[0-9a-fA-F]{6}$/.test(seedHex)) {
    return {
      light: DEFAULT_LIGHT_SCHEME,
      dark: DEFAULT_DARK_SCHEME,
      lavaColors: [DEFAULT_DARK_SCHEME.primary, DEFAULT_DARK_SCHEME.secondary, DEFAULT_DARK_SCHEME.tertiary],
    };
  }

  const { r, g, b } = hexToRgb(seedHex);
  const { h, s } = rgbToHsl(r, g, b);
  const isNeutral = s < 0.1;

  if (isNeutral) {
    const light = {
      ...DEFAULT_LIGHT_SCHEME,
      background: "#F5F5F7",
      surface: "#FAFAFC",
      surfaceContainerLowest: "#FFFFFF",
      surfaceContainerLow: "#F1F1F4",
      surfaceContainer: "#EAEAEF",
      surfaceContainerHigh: "#E2E2E8",
      surfaceContainerHighest: "#D8D8E0",
      surfaceVariant: "#E2E2E8",
      onSurface: "#19191D",
      onSurfaceVariant: "#4A4A54",
      primary: "#43434E",
      onPrimary: "#FFFFFF",
      primaryContainer: "#DFDFE8",
      onPrimaryContainer: "#191922",
      secondary: "#5B5B66",
      onSecondary: "#FFFFFF",
      secondaryContainer: "#E4E4EC",
      onSecondaryContainer: "#1C1C24",
      tertiary: "#6A6572",
      onTertiary: "#FFFFFF",
      tertiaryContainer: "#EAE5F0",
      onTertiaryContainer: "#201B27",
      outline: "#767682",
      outlineVariant: "#CACAD4",
    };
    const dark = {
      ...DEFAULT_DARK_SCHEME,
      background: "#131317",
      surface: "#131317",
      surfaceContainerLowest: "#0D0D10",
      surfaceContainerLow: "#1B1B20",
      surfaceContainer: "#212127",
      surfaceContainerHigh: "#2B2B33",
      surfaceContainerHighest: "#35353E",
      surfaceVariant: "#3D3D47",
      onSurface: "#EFEFF5",
      onSurfaceVariant: "#C1C1CC",
      primary: "#CACAD8",
      onPrimary: "#1D1D24",
      primaryContainer: "#3C3C48",
      onPrimaryContainer: "#ECECF6",
      secondary: "#B7B7C4",
      onSecondary: "#22222A",
      secondaryContainer: "#363640",
      onSecondaryContainer: "#E2E2ED",
      tertiary: "#D0C6DA",
      onTertiary: "#272030",
      tertiaryContainer: "#41374B",
      onTertiaryContainer: "#F0E8F8",
      outline: "#8B8B96",
      outlineVariant: "#42424D",
    };
    return {
      light,
      dark,
      lavaColors: [dark.primary, dark.secondary, dark.tertiary],
    };
  }

  let secondaryHue = (h + 24) % 360;
  let tertiaryHue = (h + 62) % 360;
  let satBoost = Math.max(0.45, Math.min(0.85, s));
  let neutralSat = 0.14;

  switch (paletteStyle) {
    case ALBUM_ART_PALETTE_STYLES.VIBRANT:
      secondaryHue = (h + 18) % 360;
      tertiaryHue = (h + 45) % 360;
      satBoost = Math.max(0.65, Math.min(0.92, s + 0.16));
      neutralSat = 0.18;
      break;
    case ALBUM_ART_PALETTE_STYLES.EXPRESSIVE:
      secondaryHue = (h + 120) % 360;
      tertiaryHue = (h + 215) % 360;
      satBoost = Math.max(0.58, Math.min(0.88, s + 0.1));
      neutralSat = 0.18;
      break;
    case ALBUM_ART_PALETTE_STYLES.FRUIT_SALAD:
      secondaryHue = (h + 310) % 360;
      tertiaryHue = (h + 40) % 360;
      satBoost = Math.max(0.62, Math.min(0.9, s + 0.14));
      neutralSat = 0.16;
      break;
    default: // TONAL_SPOT
      break;
  }

  const darkPrimary = hslToHex(h, Math.min(0.86, satBoost), 0.72);
  const darkPrimaryContainer = hslToHex(h, Math.min(0.55, satBoost), 0.27);
  const darkSecondary = hslToHex(secondaryHue, Math.min(0.75, satBoost * 0.9), 0.72);
  const darkSecondaryContainer = hslToHex(secondaryHue, Math.min(0.48, satBoost * 0.8), 0.26);
  const darkTertiary = hslToHex(tertiaryHue, Math.min(0.8, satBoost * 0.95), 0.74);
  const darkTertiaryContainer = hslToHex(tertiaryHue, Math.min(0.5, satBoost * 0.8), 0.27);

  const dark = {
    ...DEFAULT_DARK_SCHEME,
    background: hslToHex(h, neutralSat + 0.08, 0.08),
    surface: hslToHex(h, neutralSat + 0.08, 0.08),
    surfaceContainerLowest: hslToHex(h, neutralSat + 0.06, 0.05),
    surfaceContainerLow: hslToHex(h, neutralSat + 0.08, 0.11),
    surfaceContainer: hslToHex(h, neutralSat + 0.09, 0.14),
    surfaceContainerHigh: hslToHex(h, neutralSat + 0.1, 0.18),
    surfaceContainerHighest: hslToHex(h, neutralSat + 0.1, 0.22),
    surfaceVariant: hslToHex(h, neutralSat + 0.06, 0.26),
    onSurface: hslToHex(h, 0.25, 0.94),
    onSurfaceVariant: hslToHex(h, 0.2, 0.78),
    primary: darkPrimary,
    onPrimary: pickReadableOnColor(darkPrimary, hslToHex(h, 0.6, 0.12), "#FFFFFF"),
    primaryContainer: darkPrimaryContainer,
    onPrimaryContainer: hslToHex(h, Math.min(0.78, satBoost), 0.9),
    secondary: darkSecondary,
    onSecondary: pickReadableOnColor(darkSecondary, hslToHex(secondaryHue, 0.55, 0.12), "#FFFFFF"),
    secondaryContainer: darkSecondaryContainer,
    onSecondaryContainer: hslToHex(secondaryHue, Math.min(0.74, satBoost), 0.9),
    tertiary: darkTertiary,
    onTertiary: pickReadableOnColor(darkTertiary, hslToHex(tertiaryHue, 0.55, 0.12), "#FFFFFF"),
    tertiaryContainer: darkTertiaryContainer,
    onTertiaryContainer: hslToHex(tertiaryHue, Math.min(0.76, satBoost), 0.9),
    primaryFixed: hslToHex(h, Math.min(0.7, satBoost), 0.85),
    secondaryFixedDim: hslToHex(secondaryHue, Math.min(0.68, satBoost), 0.78),
    onSecondaryFixed: hslToHex(secondaryHue, 0.6, 0.14),
    tertiaryFixedDim: hslToHex(tertiaryHue, Math.min(0.7, satBoost), 0.78),
    onTertiaryFixed: hslToHex(tertiaryHue, 0.6, 0.14),
    outline: hslToHex(h, 0.18, 0.52),
    outlineVariant: hslToHex(h, 0.18, 0.28),
  };

  const lightPrimary = hslToHex(h, Math.min(0.78, satBoost), 0.42);
  const lightPrimaryContainer = hslToHex(h, Math.min(0.72, satBoost), 0.9);
  const lightSecondary = hslToHex(secondaryHue, Math.min(0.68, satBoost * 0.9), 0.43);
  const lightSecondaryContainer = hslToHex(secondaryHue, Math.min(0.66, satBoost), 0.9);
  const lightTertiary = hslToHex(tertiaryHue, Math.min(0.72, satBoost * 0.95), 0.44);
  const lightTertiaryContainer = hslToHex(tertiaryHue, Math.min(0.7, satBoost), 0.9);

  const light = {
    ...DEFAULT_LIGHT_SCHEME,
    background: hslToHex(h, neutralSat + 0.08, 0.97),
    surface: hslToHex(h, neutralSat + 0.08, 0.985),
    surfaceContainerLowest: "#FFFFFF",
    surfaceContainerLow: hslToHex(h, neutralSat + 0.08, 0.95),
    surfaceContainer: hslToHex(h, neutralSat + 0.09, 0.92),
    surfaceContainerHigh: hslToHex(h, neutralSat + 0.1, 0.89),
    surfaceContainerHighest: hslToHex(h, neutralSat + 0.1, 0.86),
    surfaceVariant: hslToHex(h, neutralSat + 0.1, 0.89),
    onSurface: hslToHex(h, 0.35, 0.13),
    onSurfaceVariant: hslToHex(h, 0.22, 0.34),
    primary: lightPrimary,
    onPrimary: pickReadableOnColor(lightPrimary, "#140D20", "#FFFFFF"),
    primaryContainer: lightPrimaryContainer,
    onPrimaryContainer: hslToHex(h, Math.min(0.78, satBoost), 0.18),
    secondary: lightSecondary,
    onSecondary: pickReadableOnColor(lightSecondary, "#140D20", "#FFFFFF"),
    secondaryContainer: lightSecondaryContainer,
    onSecondaryContainer: hslToHex(secondaryHue, Math.min(0.75, satBoost), 0.18),
    tertiary: lightTertiary,
    onTertiary: pickReadableOnColor(lightTertiary, "#140D20", "#FFFFFF"),
    tertiaryContainer: lightTertiaryContainer,
    onTertiaryContainer: hslToHex(tertiaryHue, Math.min(0.75, satBoost), 0.18),
    primaryFixed: lightPrimaryContainer,
    secondaryFixedDim: hslToHex(secondaryHue, Math.min(0.65, satBoost), 0.82),
    onSecondaryFixed: hslToHex(secondaryHue, 0.6, 0.16),
    tertiaryFixedDim: hslToHex(tertiaryHue, Math.min(0.68, satBoost), 0.82),
    onTertiaryFixed: hslToHex(tertiaryHue, 0.6, 0.16),
    outline: hslToHex(h, 0.18, 0.48),
    outlineVariant: hslToHex(h, 0.22, 0.82),
  };

  return {
    light,
    dark,
    lavaColors: [
      hslToHex(h, Math.min(0.85, satBoost), 0.56),
      hslToHex(secondaryHue, Math.min(0.8, satBoost), 0.52),
      hslToHex(tertiaryHue, Math.min(0.82, satBoost), 0.55),
    ],
  };
}

/**
 * Pure pixel-scoring algorithm (runs on RGBA pixel buffers and inside Unit Tests).
 */
export function selectSeedColorFromPixels(rgbaData, accuracy = 0) {
  if (!rgbaData || rgbaData.length < 4) return DEFAULT_DARK_SCHEME.primary;

  const normalizedAccuracy = Math.max(0, Math.min(10, Number(accuracy) || 0)) / 10;
  const buckets = new Map();
  let totalWeight = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < rgbaData.length; i += 4) {
    const a = rgbaData[i + 3];
    if (a < 160) continue;
    const r = rgbaData[i];
    const g = rgbaData[i + 1];
    const b = rgbaData[i + 2];

    sumR += r;
    sumG += g;
    sumB += b;
    totalWeight++;

    // 5-bit quantized bucket key
    const rq = r >> 3;
    const gq = g >> 3;
    const bq = b >> 3;
    const key = (rq << 10) | (gq << 5) | bq;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { count: 0, r: 0, g: 0, b: 0 };
      buckets.set(key, bucket);
    }
    bucket.count++;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
  }

  if (totalWeight === 0) return DEFAULT_DARK_SCHEME.primary;

  let bestScore = -1;
  let bestHex = rgbToHex(sumR / totalWeight, sumG / totalWeight, sumB / totalWeight);

  for (const bkt of buckets.values()) {
    const ar = bkt.r / bkt.count;
    const ag = bkt.g / bkt.count;
    const ab = bkt.b / bkt.count;
    const { s, l } = rgbToHsl(ar, ag, ab);
    const pop = bkt.count / totalWeight;
    const lightnessPenalty = l < 0.1 || l > 0.9 ? 0.25 : 1.0;
    const chromaFactor = (1 - normalizedAccuracy * 0.45) * (s * 2.4 + 0.15);
    const popFactor = pop * (1 + normalizedAccuracy * 2.5);
    const score = (chromaFactor + popFactor * 1.8) * lightnessPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestHex = rgbToHex(ar, ag, ab);
    }
  }

  return bestHex;
}

export async function extractSeedFromImageUrl(corsSafeUrl, accuracy = 0) {
  if (typeof document === "undefined" || !corsSafeUrl) {
    return DEFAULT_DARK_SCHEME.primary;
  }
  return await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const maxDim = 128;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_DARK_SCHEME.primary);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        resolve(selectSeedColorFromPixels(data, accuracy));
      } catch {
        resolve(DEFAULT_DARK_SCHEME.primary);
      }
    };
    img.onerror = () => resolve(DEFAULT_DARK_SCHEME.primary);
    img.src = corsSafeUrl;
  });
}
