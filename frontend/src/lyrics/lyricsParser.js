import { romanizeLine } from "./romanizer.js";

const LRC_LINE_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const ENHANCED_WORD_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>([^<]*)/g;
const KUGOU_LINE_RE = /^\[(\d+),(\d+)\](.+)$/;
const KUGOU_WORD_RE = /<(\d+),(\d+),\d+>([^<]*)/g;

export function parseTimeTokenToMs(minStr, secStr, fracStr = "0") {
  const min = Number.parseInt(minStr, 10) || 0;
  const sec = Number.parseInt(secStr, 10) || 0;
  let ms = 0;
  if (fracStr) {
    if (fracStr.length === 1) ms = Number.parseInt(fracStr, 10) * 100;
    else if (fracStr.length === 2) ms = Number.parseInt(fracStr, 10) * 10;
    else ms = Number.parseInt(fracStr.slice(0, 3), 10);
  }
  return (min * 60 + sec) * 1000 + ms;
}

export function formatMsToLrcTag(ms) {
  const safe = Math.max(0, Math.round(ms));
  const m = Math.floor(safe / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function unescapeXmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'");
}

function parseClockTimeToMs(token) {
  if (!token) return null;
  const s = String(token).trim();
  if (/^\d+(?:\.\d+)?s$/i.test(s)) {
    return Math.round(Number.parseFloat(s) * 1000);
  }
  const parts = s.split(":");
  if (parts.length === 2) {
    return Math.round((Number(parts[0]) * 60 + Number(parts[1])) * 1000);
  }
  if (parts.length === 3) {
    return Math.round(
      (Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2])) * 1000
    );
  }
  return null;
}

/**
 * Parses TTML (<tt> / <p begin=...> / <span begin=...>) XML lyrics into SyncedLine[].
 */
export function parseTtmlLyrics(rawXml) {
  const synced = [];
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let match;
  while ((match = pRegex.exec(rawXml)) !== null) {
    const attrs = match[1];
    const body = match[2];
    const beginMatch = attrs.match(/\bbegin\s*=\s*["']([^"']+)["']/i);
    if (!beginMatch) continue;
    const lineMs = parseClockTimeToMs(beginMatch[1]);
    if (lineMs === null) continue;

    const words = [];
    const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    let spanMatch;
    while ((spanMatch = spanRegex.exec(body)) !== null) {
      const sBegin = spanMatch[1].match(/\bbegin\s*=\s*["']([^"']+)["']/i);
      const wordText = unescapeXmlEntities(spanMatch[2].replace(/<[^>]+>/g, ""));
      if (sBegin && wordText) {
        const wMs = parseClockTimeToMs(sBegin[1]);
        if (wMs !== null) {
          words.push({
            time: wMs,
            word: wordText,
            startsNewWord: !wordText.startsWith(" "),
          });
        }
      }
    }

    const plainText = unescapeXmlEntities(body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).trim();
    if (!plainText && words.length === 0) continue;
    const lineText = words.length > 0 ? words.map((w) => w.word).join("").trim() : plainText;
    synced.push({
      time: lineMs,
      line: lineText,
      words: words.length > 0 ? words : undefined,
      romanization: romanizeLine(lineText) || undefined,
    });
  }

  synced.sort((a, b) => a.time - b.time);
  return {
    synced: synced.length > 0 ? synced : null,
    plain: synced.length > 0 ? synced.map((l) => l.line) : null,
  };
}

/**
 * Parses standard LRC, Enhanced word-by-word (<mm:ss.xx>) LRC, Kugou [ms,dur]<offset,dur,0> LRC,
 * TTML XML, or plain text into Vibes unified Lyrics model.
 */
export function parseLyrics(rawInput, areFromRemote = false) {
  if (!rawInput || typeof rawInput !== "string") {
    return { plain: null, synced: null, areFromRemote };
  }
  const trimmed = rawInput.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    return { plain: null, synced: null, areFromRemote };
  }

  if (/<tt[\s>]/i.test(trimmed) || (/<p\b[^>]*begin=/i.test(trimmed) && trimmed.startsWith("<"))) {
    const ttml = parseTtmlLyrics(trimmed);
    if (ttml.synced) return { ...ttml, areFromRemote };
  }

  const lines = trimmed.split(/\r?\n/);
  const syncedBuckets = new Map();
  const plainLines = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Kugou format: [12340,2500]<0,300,0>Hel<300,400,0>lo
    const kugouMatch = line.match(KUGOU_LINE_RE);
    if (kugouMatch) {
      const startMs = Number.parseInt(kugouMatch[1], 10);
      const rest = kugouMatch[3];
      const words = [];
      let m;
      KUGOU_WORD_RE.lastIndex = 0;
      while ((m = KUGOU_WORD_RE.exec(rest)) !== null) {
        const offsetMs = Number.parseInt(m[1], 10);
        const wordTxt = m[3];
        if (wordTxt) {
          words.push({
            time: startMs + offsetMs,
            word: wordTxt,
            startsNewWord: wordTxt.startsWith(" ") || words.length === 0,
          });
        }
      }
      const combined = words.length > 0 ? words.map((w) => w.word).join("").trim() : rest.trim();
      if (combined) {
        syncedBuckets.set(startMs, [
          ...(syncedBuckets.get(startMs) || []),
          { text: combined, words: words.length > 0 ? words : undefined },
        ]);
      }
      continue;
    }

    // Standard / Enhanced LRC timestamps [mm:ss.xx]
    const timestamps = [];
    let m;
    LRC_LINE_TAG_RE.lastIndex = 0;
    while ((m = LRC_LINE_TAG_RE.exec(line)) !== null) {
      timestamps.push(parseTimeTokenToMs(m[1], m[2], m[3]));
    }

    if (timestamps.length === 0) {
      // Skip LRC metadata tags like [ar:...], [ti:...], [al:...], [by:...]
      if (/^\[[a-zA-Z]+:[^\]]*\]$/.test(line)) continue;
      plainLines.push(line);
      continue;
    }

    const contentAfterTags = line.replace(LRC_LINE_TAG_RE, "").trim();
    if (!contentAfterTags) continue;

    // Parse enhanced word timings <mm:ss.xx>
    const words = [];
    let wm;
    ENHANCED_WORD_RE.lastIndex = 0;
    while ((wm = ENHANCED_WORD_RE.exec(contentAfterTags)) !== null) {
      const wMs = parseTimeTokenToMs(wm[1], wm[2], wm[3]);
      const wText = wm[4];
      if (wText) {
        words.push({
          time: wMs,
          word: wText,
          startsNewWord: words.length === 0 || wText.startsWith(" "),
        });
      }
    }

    const cleanText =
      words.length > 0
        ? words.map((w) => w.word).join("").replace(/\s+/g, " ").trim()
        : contentAfterTags;

    for (const ts of timestamps) {
      syncedBuckets.set(ts, [
        ...(syncedBuckets.get(ts) || []),
        { text: cleanText, words: words.length > 0 ? words : undefined },
      ]);
    }
  }

  if (syncedBuckets.size > 0) {
    const synced = Array.from(syncedBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([time, entries]) => {
        const primary = entries[0];
        const translation = entries.length > 1 ? entries[1].text : undefined;
        const rom = romanizeLine(primary.text) || undefined;
        return {
          time,
          line: primary.text,
          words: primary.words,
          translation,
          romanization: rom,
        };
      });
    return {
      synced,
      plain: synced.map((s) => s.line),
      areFromRemote,
    };
  }

  return {
    plain: plainLines.length > 0 ? plainLines : null,
    synced: null,
    areFromRemote,
  };
}

export function serializeLyricsToLrc(lyrics, includeWordTimings = true) {
  if (!lyrics) return "";
  if (Array.isArray(lyrics.synced) && lyrics.synced.length > 0) {
    const lines = [];
    for (const item of lyrics.synced) {
      const prefix = `[${formatMsToLrcTag(item.time)}]`;
      if (includeWordTimings && Array.isArray(item.words) && item.words.length > 0) {
        const inlineWords = item.words
          .map((w) => `<${formatMsToLrcTag(w.time)}>${w.word}`)
          .join("");
        lines.push(`${prefix} ${inlineWords}`);
      } else {
        lines.push(`${prefix} ${item.line}`);
      }
      if (item.translation) {
        lines.push(`${prefix} ${item.translation}`);
      }
    }
    return lines.join("\n");
  }
  if (Array.isArray(lyrics.plain) && lyrics.plain.length > 0) {
    return lyrics.plain.join("\n");
  }
  return "";
}

export function validateLyricsImport(filename, rawText) {
  const lower = String(filename || "").toLowerCase();
  const byteLen = new Blob([rawText || ""]).size;
  const maxBytes = lower.endsWith(".ttml") ? 1024 * 1024 : 256 * 1024;
  if (byteLen === 0) {
    return { valid: false, error: "Lyrics file is empty." };
  }
  if (byteLen > maxBytes) {
    return { valid: false, error: `File exceeds maximum allowed lyrics size (${Math.round(maxBytes / 1024)} KB).` };
  }
  // Strip C0 control chars except tab/newline
  const sanitized = String(rawText).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  return { valid: true, text: sanitized };
}
