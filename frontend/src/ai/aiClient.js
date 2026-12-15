import { db } from "../data/db.ts";
import { AI_PROVIDERS, DEFAULT_SYSTEM_PROMPT } from "../data/preferencesSchema.js";
import { wailsBridge } from "../data/wailsBridge.js";

const OPENAI_COMPAT_ENDPOINTS = {
  DEEPSEEK: "https://api.deepseek.com/v1",
  GROQ: "https://api.groq.com/openai/v1",
  MISTRAL: "https://api.mistral.ai/v1",
  NVIDIA: "https://integrate.api.nvidia.com/v1",
  KIMI: "https://api.moonshot.cn/v1",
  GLM: "https://open.bigmodel.cn/api/paas/v4",
  OPENAI: "https://api.openai.com/v1",
  OPENROUTER: "https://openrouter.ai/api/v1",
  OLLAMA: "http://127.0.0.1:11434/v1",
};

export function getProviderConfig(prefs, providerId) {
  const id = providerId || prefs?.aiProvider || "GEMINI";
  const cfg = prefs?.aiProviderConfigs?.[id] || {};
  const meta = AI_PROVIDERS.find((p) => p.id === id) || AI_PROVIDERS[0];
  return {
    id,
    apiKey: cfg.apiKey || "",
    model: cfg.model || meta.defaultModel || "",
    systemPrompt: cfg.systemPrompt || DEFAULT_SYSTEM_PROMPT,
    baseUrl: cfg.baseUrl || OPENAI_COMPAT_ENDPOINTS[id] || "",
  };
}

export async function fetchAvailableModels(providerId, apiKey, customBaseUrl) {
  if (providerId === "GEMINI") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
    const res = await wailsBridge.httpRequest({ method: "GET", url });
    if (!res.ok) throw new Error(res.error || `Gemini HTTP ${res.status}`);
    const data = JSON.parse(res.body || "{}");
    return (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => ({
        name: m.name.replace(/^models\//, ""),
        displayName: m.displayName || m.name.replace(/^models\//, ""),
      }));
  }

  const base = (customBaseUrl || OPENAI_COMPAT_ENDPOINTS[providerId] || "").replace(/\/+$/, "");
  if (!base) throw new Error("Missing API Base URL");
  const headers = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await wailsBridge.httpRequest({
    method: "GET",
    url: `${base}/models`,
    headers,
  });
  if (!res.ok) throw new Error(res.error || `HTTP ${res.status}`);
  const parsed = JSON.parse(res.body || "{}");
  const list = Array.isArray(parsed.data) ? parsed.data : Array.isArray(parsed) ? parsed : [];
  return list.map((m) => ({
    name: m.id || m.name || String(m),
    displayName: m.name || m.id || String(m),
  }));
}

async function callLlm({ prefs, prompt, feature = "playlist" }) {
  const cfg = getProviderConfig(prefs);
  if (!cfg.apiKey && cfg.id !== "OLLAMA") {
    throw new Error(`No API key configured for ${cfg.id}. Add one in Settings -> AI Integration.`);
  }

  const temperature = Number(prefs.aiTemperature ?? 0.7);
  const topP = Number(prefs.aiTopP ?? 0.95);
  const maxTokens = Number(prefs.aiMaxTokens ?? 2048);

  if (cfg.id === "GEMINI") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cfg.model || "gemini-2.5-flash"
    )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;

    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: cfg.systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        topP,
        topK: Number(prefs.aiTopK ?? 40),
        maxOutputTokens: maxTokens,
      },
    });
    const res = await wailsBridge.httpRequest({
      method: "POST",
      url,
      headers: { "Content-Type": "application/json" },
      body,
    });
    if (!res.ok) throw new Error(res.error || `Gemini error ${res.status}: ${res.body}`);
    const json = JSON.parse(res.body || "{}");
    const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("\n") || "";
    const usage = json?.usageMetadata || {};
    await db.ai_usage.add({
      provider: cfg.id,
      model: cfg.model,
      feature,
      prompt_tokens: Number(usage.promptTokenCount || 0),
      output_tokens: Number(usage.candidatesTokenCount || 0),
      thought_tokens: Number(usage.thoughtsTokenCount || 0),
      total_tokens: Number(usage.totalTokenCount || 0),
      timestamp: Date.now(),
    });
    return text;
  }

  const base = (cfg.baseUrl || "").replace(/\/+$/, "");
  if (!base) throw new Error(`Missing Base URL for ${cfg.id}`);
  const headers = { "Content-Type": "application/json" };
  if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

  const res = await wailsBridge.httpRequest({
    method: "POST",
    url: `${base}/chat/completions`,
    headers,
    body: JSON.stringify({
      model: cfg.model,
      temperature,
      top_p: topP,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: cfg.systemPrompt },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(res.error || `AI error ${res.status}: ${res.body}`);
  const json = JSON.parse(res.body || "{}");
  const text = json?.choices?.[0]?.message?.content || "";
  const usage = json?.usage || {};
  await db.ai_usage.add({
    provider: cfg.id,
    model: cfg.model,
    feature,
    prompt_tokens: Number(usage.prompt_tokens || 0),
    output_tokens: Number(usage.completion_tokens || 0),
    thought_tokens: 0,
    total_tokens: Number(usage.total_tokens || 0),
    timestamp: Date.now(),
  });
  return text;
}

function cleanJsonResponse(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const objMatch = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  return JSON.parse(objMatch ? objMatch[1] : cleaned);
}

export async function generateAiPlaylist({ prompt, songs, prefs, minLength = 10, maxLength = 25 }) {
  const sampleLimit = Number(prefs.aiSampleSize ?? 60);
  const extended = Boolean(prefs.aiIncludeExtendedFields);
  const stats = await db.engagement_stats.toArray();
  const statMap = new Map(stats.map((s) => [s.song_id, s]));

  // Pick diverse candidate sample weighted slightly by engagement + recency
  const pool = [...songs]
    .sort(() => Math.random() - 0.5)
    .slice(0, prefs.aiSafeTokenLimit ? Math.min(80, sampleLimit) : sampleLimit);

  const catalog = pool.map((s) => {
    const item = {
      id: s.id,
      title: s.title,
      artist: s.artist || "Unknown",
      genre: s.genre || "Unknown",
    };
    if (extended) {
      item.album = s.album || "";
      item.year = s.year || "";
      item.plays = statMap.get(s.id)?.play_count || 0;
    }
    return item;
  });

  const userMsg = `Build a music playlist of ${minLength} to ${maxLength} tracks matching this request: "${prompt}".
Only choose track IDs from the provided library JSON. Return STRICT JSON ONLY in this format:
{"title": "Short Playlist Name", "description": "One-sentence vibe summary", "songIds": ["id1", "id2", ...]}

Library Catalog:
${JSON.stringify(catalog)}`;

  const raw = await callLlm({ prefs, prompt: userMsg, feature: "playlist_generator" });
  const parsed = cleanJsonResponse(raw);
  const validSet = new Set(songs.map((s) => s.id));
  const ids = (Array.isArray(parsed?.songIds) ? parsed.songIds : []).filter((id) =>
    validSet.has(id)
  );
  if (ids.length === 0) {
    throw new Error("AI did not return valid matching tracks from your library.");
  }
  return {
    title: String(parsed?.title || "AI Curated Mix"),
    description: String(parsed?.description || prompt),
    songIds: [...new Set(ids)],
  };
}

export async function translateLyricsViaAi({ lyrics, targetLang = "English", prefs }) {
  if (!lyrics) throw new Error("No lyrics available to translate.");
  const lines = Array.isArray(lyrics.synced) && lyrics.synced.length > 0
    ? lyrics.synced.map((l) => l.line)
    : Array.isArray(lyrics.plain)
      ? lyrics.plain
      : [];

  if (lines.length === 0) throw new Error("Lyrics contain no translatable lines.");

  const prompt = `Translate each lyric line naturally into ${targetLang}. Keep the exact same array length (${lines.length} items) and order.
Return STRICT JSON ONLY as a JSON array of strings:
["translated line 0", "translated line 1", ...]

Lines:
${JSON.stringify(lines)}`;

  const raw = await callLlm({ prefs, prompt, feature: "lyrics_translation" });
  const translatedArray = cleanJsonResponse(raw);
  if (!Array.isArray(translatedArray)) {
    throw new Error("Invalid AI translation response format.");
  }

  if (Array.isArray(lyrics.synced) && lyrics.synced.length > 0) {
    return {
      ...lyrics,
      synced: lyrics.synced.map((item, idx) => ({
        ...item,
        translation: translatedArray[idx] ? String(translatedArray[idx]) : item.translation,
      })),
    };
  }
  return {
    ...lyrics,
    plain: lyrics.plain.map((orig, idx) =>
      translatedArray[idx] ? `${orig}\n${translatedArray[idx]}` : orig
    ),
  };
}
