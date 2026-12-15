import stringSimilarity from "string-similarity";

export const MATCH_THRESHOLD = 0.75;
export const UNKNOWN_ARTIST_TITLE_THRESHOLD = 0.85;
export const MAX_DURATION_DIFF_MS = 10_000;
export const STRICT_DURATION_DIFF_MS = 8_000;

const UNKNOWN_ARTIST_LABELS = new Set([
  "unknown artist",
  "<unknown>",
  "unknown",
  "various artists",
  "various",
  "va",
]);

const JUNK_WORDS = new Set([
  "ft.",
  "feat.",
  "feat",
  "ft",
  "featuring",
  "prod.",
  "prod",
  "via:",
  "via",
  "-",
  "&",
  "x",
  "9jaflaver.com",
  "9jaflaver",
  "tooxclusive.com",
  "tooxclusive",
  "xclusiveloaded.com",
  "xclusiveloaded",
  "trendybeatz.com",
  "trendybeatz",
  "naijaloaded.com",
  "naijaloaded",
  "justnaija.com",
  "justnaija",
  "val9ja.com",
  "val9ja",
  "krizbeatz",
]);

const SQUARE_BRACKET_NOISE = /\[[^\]]*\]/g;
const PAREN_NOISE =
  /\(\s*(?:official\s*(?:music\s*)?(?:video|audio|visualizer|lyric\s*video)?|lyrics?|audio|visualizer|hd|hq|explicit|clean|feat\.?\b[^)]*|ft\.?\b[^)]*|featuring\b[^)]*|prod\.?\b[^)]*)\s*\)/gi;
const AUDIO_EXT_SUFFIX = /\.(mp3|m4a|flac|wav|ogg|aac|opus|wma|aiff)$/i;
const TRAILING_WORD_EXT = /\.[a-zA-Z0-9]{2,5}$/;

export function cleanTextForSearch(raw = "", fallbackFileName = "") {
  let candidate = String(raw || "").trim();
  if ((!candidate || candidate.toLowerCase() === "<unknown>") && fallbackFileName) {
    candidate = String(fallbackFileName)
      .replace(AUDIO_EXT_SUFFIX, "")
      .replaceAll("%20", " ")
      .replaceAll("_", " ")
      .replaceAll("-", " ");
  }

  if (candidate.includes("|")) {
    const beforePipe = candidate.split("|")[0].trim();
    candidate = beforePipe || candidate.replaceAll("|", " ");
  }

  candidate = candidate
    .replace(SQUARE_BRACKET_NOISE, " ")
    .replace(PAREN_NOISE, " ")
    .replaceAll("(", " ")
    .replaceAll(")", " ")
    .replaceAll(",", " ")
    .replaceAll(":", " ")
    .trim();

  if (!candidate) return "";

  const words = candidate.split(/\s+/);
  const kept = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const lower = w.toLowerCase();
    if (JUNK_WORDS.has(lower)) continue;
    if (i === words.length - 1 && TRAILING_WORD_EXT.test(w)) continue;
    if (i === words.length - 1 && w.startsWith("@")) continue;
    if (w.startsWith("%")) continue;
    kept.push(w);
  }
  return kept.join(" ").trim();
}

export function cleanArtistForSearch(rawArtist = "") {
  const trimmed = String(rawArtist || "").trim();
  if (!trimmed || UNKNOWN_ARTIST_LABELS.has(trimmed.toLowerCase())) {
    return "";
  }
  const cleaned = cleanTextForSearch(trimmed.replaceAll(",", " ").replaceAll(";", " "));
  if (!cleaned || UNKNOWN_ARTIST_LABELS.has(cleaned.toLowerCase())) {
    return "";
  }
  return cleaned;
}

export function normalizeForComparison(str = "") {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildSearchQueries(track) {
  if (!track) return [];
  const rawFileName = track.filename || "";
  const cleanTitle = cleanTextForSearch(track.title, rawFileName);
  const cleanArtist = cleanArtistForSearch(track.artist);
  const cleanFile = cleanTextForSearch("", rawFileName);

  const queries = [];
  const seen = new Set();
  const pushUnique = (q) => {
    const trimmed = q.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      queries.push(trimmed);
    }
  };

  if (cleanTitle && cleanArtist) {
    pushUnique(`${cleanTitle} ${cleanArtist}`);
  }
  if (cleanTitle) {
    pushUnique(cleanTitle);
  }
  if (cleanFile.length >= 2) {
    pushUnique(cleanFile);
  }

  return queries;
}

export function verifyMatch(localTrack, serverResult) {
  if (!localTrack || !serverResult) return false;

  const spotifyId = String(serverResult.spotify_id || serverResult.id || "").trim();
  if (!spotifyId || !serverResult.name) return false;

  const localDurationMs = Math.round(Number(localTrack.duration || 0) * 1000);
  const serverDurationMs = Number(serverResult.duration_ms || 0);

  if (localDurationMs > 0 && serverDurationMs > 0) {
    if (Math.abs(localDurationMs - serverDurationMs) > MAX_DURATION_DIFF_MS) {
      return false;
    }
  }

  const serverTitle = normalizeForComparison(cleanTextForSearch(serverResult.name));
  if (!serverTitle) return false;

  const serverArtist = normalizeForComparison(
    (serverResult.artists || [])
      .map((art) => cleanArtistForSearch(art?.name || ""))
      .filter(Boolean)
      .join(" ")
  );

  const primaryTitle = normalizeForComparison(
    cleanTextForSearch(localTrack.title, localTrack.filename || "")
  );
  const localArtist = normalizeForComparison(cleanArtistForSearch(localTrack.artist));

  if (
    primaryTitle &&
    scoreCandidate({
      localTitle: primaryTitle,
      localArtist,
      localDurationMs,
      serverTitle,
      serverArtist,
      serverDurationMs,
    })
  ) {
    return true;
  }

  // Fallback when ID3 title was generic ("Track 01") while filename contains "Artist - Title"
  const fileClean = normalizeForComparison(cleanTextForSearch("", localTrack.filename || ""));
  if (fileClean && fileClean !== primaryTitle) {
    const serverCombined = normalizeForComparison(`${serverTitle} ${serverArtist}`);
    const containsTitle = fileClean.includes(serverTitle) || serverTitle.includes(fileClean);
    const sim = stringSimilarity.compareTwoStrings(fileClean, serverCombined);
    const durationOk =
      localDurationMs <= 0 ||
      serverDurationMs <= 0 ||
      Math.abs(localDurationMs - serverDurationMs) <= STRICT_DURATION_DIFF_MS;
    if (containsTitle && sim >= 0.7 && durationOk) {
      return true;
    }
  }

  return false;
}

function scoreCandidate({
  localTitle,
  localArtist,
  localDurationMs,
  serverTitle,
  serverArtist,
  serverDurationMs,
}) {
  if (!localTitle || !serverTitle) return false;

  if (!localArtist || !serverArtist) {
    const durationVerified =
      localDurationMs > 0 &&
      serverDurationMs > 0 &&
      Math.abs(localDurationMs - serverDurationMs) <= STRICT_DURATION_DIFF_MS;
    if (!durationVerified) return false;

    const titleSim =
      localTitle === serverTitle
        ? 1.0
        : stringSimilarity.compareTwoStrings(localTitle, serverTitle);
    if (titleSim >= UNKNOWN_ARTIST_TITLE_THRESHOLD) return true;

    if (!localArtist && serverArtist) {
      const serverArtistTokens = serverArtist.split(" ").filter((t) => t.length >= 2);
      const embedsBoth =
        localTitle.includes(serverTitle) &&
        serverArtistTokens.some((token) => localTitle.includes(token));
      if (embedsBoth) return true;
    }
    return false;
  }

  let totalScore = 0;

  // 1. Title similarity (weight 0.6), guarding accidental ultra-short substring hits
  const minLen = Math.min(localTitle.length, serverTitle.length);
  const maxLen = Math.max(localTitle.length, serverTitle.length);
  const lenRatio = maxLen > 0 ? minLen / maxLen : 0;

  if (
    localTitle === serverTitle ||
    ((serverTitle.includes(localTitle) || localTitle.includes(serverTitle)) && lenRatio >= 0.45)
  ) {
    totalScore += 0.6;
  } else {
    totalScore += stringSimilarity.compareTwoStrings(localTitle, serverTitle) * 0.6;
  }

  // 2. Artist similarity (weight 0.4)
  if (serverArtist.includes(localArtist) || localArtist.includes(serverArtist)) {
    totalScore += 0.4;
  } else {
    totalScore += stringSimilarity.compareTwoStrings(localArtist, serverArtist) * 0.4;
  }

  // 3. Bonus: all local artist words appear in serverArtist (+0.1)
  const localArtistsArray = localArtist.split(" ").filter((t) => t.length >= 2);
  if (localArtistsArray.length > 0 && localArtistsArray.every((art) => serverArtist.includes(art))) {
    totalScore += 0.1;
  }

  // 4. Bonus: artist mentioned in server title (+0.1)
  if (serverTitle.includes(localArtist) || localArtist.includes(serverTitle)) {
    totalScore += 0.1;
  }

  // 5. Bonus: title mentioned in server artist (+0.1)
  if (serverArtist.includes(localTitle) || localTitle.includes(serverArtist)) {
    totalScore += 0.1;
  }

  return totalScore >= MATCH_THRESHOLD;
}
