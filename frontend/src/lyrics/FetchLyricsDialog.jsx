import React, { useEffect, useState } from "react";
import { Check, FileUp, Music, RefreshCw, Search } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { wailsBridge } from "../data/wailsBridge";
import { parseLyrics, validateLyricsImport } from "./lyricsParser";
import { persistSongLyrics, searchLrclibCandidates } from "./lyricsRepository";
import { M3Modal } from "../components/m3/M3Primitives";

export default function FetchLyricsDialog({ open, onClose, song, onLyricsLoaded }) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [searchedOnce, setSearchedOnce] = useState(false);

  useEffect(() => {
    if (open && song) {
      setTitle(song.title || "");
      setArtist(song.artist || "");
      setResults([]);
      setSearchedOnce(false);
      // Auto search right when dialog opens if requested
      runSearch(song.title || "", song.artist || "");
    }
  }, [open, song?.id]);

  const runSearch = async (t, a) => {
    if (!t.trim()) return;
    setLoading(true);
    setSearchedOnce(true);
    try {
      const hits = await searchLrclibCandidates(t, a, song);
      setResults(hits);
    } catch {
      showToast("Failed querying LRCLIB.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCandidate = async (cand) => {
    const raw = cand.syncedLyrics || cand.plainLyrics;
    const parsed = parseLyrics(raw, true);
    if (!parsed.synced && !parsed.plain) {
      showToast("Selected entry contains no readable lyrics.", "error");
      return;
    }
    await persistSongLyrics(song.id, parsed, "lrclib");
    onLyricsLoaded?.({ ...parsed, source: "lrclib" });
    onClose?.();
    showToast("Lyrics applied.", "success");
  };

  const handleImportFile = async () => {
    const filePath = await wailsBridge.selectFile(
      "Import Lyrics File (.lrc, .ttml, .txt)",
      "Lyrics Files (*.lrc;*.ttml;*.txt)",
      "*.lrc;*.ttml;*.txt"
    );
    if (!filePath) return;
    try {
      const rawText = await wailsBridge.readTextFile(filePath);
      const valid = validateLyricsImport(filePath, rawText);
      if (!valid.valid) {
        showToast(valid.error, "error");
        return;
      }
      const parsed = parseLyrics(valid.text, false);
      if (!parsed.synced && !parsed.plain) {
        showToast("Could not parse lyrics from selected file.", "error");
        return;
      }
      await persistSongLyrics(song.id, parsed, "imported");
      onLyricsLoaded?.({ ...parsed, source: "imported" });
      onClose?.();
      showToast("Imported lyrics file.", "success");
    } catch (err) {
      showToast(err.message || "Error reading lyrics file.", "error");
    }
  };

  return (
    <M3Modal open={open} onClose={onClose} title="Fetch or Import Lyrics" maxWidth="max-w-xl">
      <div className="p-6 space-y-5">
        {/* Search Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(title, artist);
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Track Title"
              className="px-4 py-2.5 rounded-2xl text-sm border outline-none"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline)",
              }}
            />
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Artist Name"
              className="px-4 py-2.5 rounded-2xl text-sm border outline-none"
              style={{
                backgroundColor: "var(--m3-surface-container-low)",
                borderColor: "var(--m3-outline)",
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleImportFile}
              className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-surface-container-high)",
                color: "var(--m3-on-surface)",
              }}
            >
              <FileUp size={14} /> Import .lrc / .ttml
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--m3-primary)",
                color: "var(--m3-on-primary)",
              }}
            >
              {loading ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
              Search LRCLIB
            </button>
          </div>
        </form>

        {/* Results */}
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {loading ? (
            <div className="py-10 text-center text-xs opacity-70">Searching LRCLIB catalog...</div>
          ) : searchedOnce && results.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Music size={26} className="mx-auto opacity-45" />
              <div className="text-sm font-semibold">No lyrics found on LRCLIB</div>
              <div className="text-xs opacity-65">
                Try simplifying the track title or import a local .lrc / .ttml file.
              </div>
            </div>
          ) : (
            results.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => handleSelectCandidate(cand)}
                className="w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 hover:brightness-110 transition cursor-pointer"
                style={{
                  backgroundColor: "var(--m3-surface-container-low)",
                  borderColor: "var(--m3-outline-variant)",
                }}
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{cand.trackName || cand.name}</div>
                  <div className="text-xs truncate opacity-75">
                    {cand.artistName}
                    {cand.albumName ? ` • ${cand.albumName}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor: cand.syncedLyrics
                        ? "var(--m3-primary-container)"
                        : "var(--m3-surface-container-high)",
                      color: cand.syncedLyrics
                        ? "var(--m3-on-primary-container)"
                        : "var(--m3-on-surface-variant)",
                    }}
                  >
                    {cand.syncedLyrics ? "Synced" : "Plain"}
                  </span>
                  <Check size={16} style={{ color: "var(--m3-primary)" }} />
                </div>
              </button>
            ))
          )}
          <div className="text-[10px] text-center opacity-55 pt-1">
            Lyrics search powered by LRCLIB.net
          </div>
        </div>
      </div>
    </M3Modal>
  );
}
