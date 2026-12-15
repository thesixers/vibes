import React, { useEffect, useState } from "react";
import { ImagePlus, Search, Trash2 } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { db } from "../data/db";
import { parseReplayGainDb } from "../data/db_utils";
import { resolveTrackArtworkUrl } from "../data/utils";
import { wailsBridge } from "../data/wailsBridge";
import { persistSongLyrics } from "../lyrics/lyricsRepository";
import { parseLyrics } from "../lyrics/lyricsParser";
import FetchLyricsDialog from "../lyrics/FetchLyricsDialog";
import { M3Modal, SmartArtwork } from "./m3/M3Primitives";

export default function EditSongSheet({ open, onClose, song = null, songs = [] }) {
  const { showToast } = useToast();
  const isBatch = Array.isArray(songs) && songs.length > 1;
  const targetSongs = isBatch ? songs : song ? [song] : [];

  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [album, setAlbum] = useState("");
  const [albumArtist, setAlbumArtist] = useState("");
  const [composer, setComposer] = useState("");
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [trackNumber, setTrackNumber] = useState("");
  const [discNumber, setDiscNumber] = useState("");
  const [replayGainTrack, setReplayGainTrack] = useState("");
  const [replayGainAlbum, setReplayGainAlbum] = useState("");
  const [lyricsText, setLyricsText] = useState("");
  const [coverBase64, setCoverBase64] = useState("");
  const [coverMime, setCoverMime] = useState("");
  const [removeCover, setRemoveCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showFetchLyrics, setShowFetchLyrics] = useState(false);

  useEffect(() => {
    if (!open || targetSongs.length === 0) return;
    if (isBatch) {
      setTitle("");
      setArtist("");
      setAlbum("");
      setAlbumArtist("");
      setComposer("");
      setGenre("");
      setYear("");
      setTrackNumber("");
      setDiscNumber("");
      setReplayGainTrack("");
      setReplayGainAlbum("");
      setLyricsText("");
      setCoverBase64("");
      setCoverMime("");
      setRemoveCover(false);
      return;
    }

    const s = targetSongs[0];
    setTitle(s.title || "");
    setArtist(s.artist || "");
    setAlbum(s.album || "");
    setAlbumArtist(s.album_artist || "");
    setComposer(s.composer || "");
    setGenre(s.genre || "");
    setYear(s.year ? String(s.year) : "");
    setTrackNumber(s.track_number ? String(s.track_number) : "");
    setDiscNumber(s.disc_number ? String(s.disc_number) : "");
    setReplayGainTrack(
      s.replay_gain_track !== null && s.replay_gain_track !== undefined
        ? String(s.replay_gain_track)
        : ""
    );
    setReplayGainAlbum(
      s.replay_gain_album !== null && s.replay_gain_album !== undefined
        ? String(s.replay_gain_album)
        : ""
    );
    setLyricsText(s.embedded_lyrics || "");
    setCoverBase64("");
    setCoverMime("");
    setRemoveCover(false);
  }, [open, song?.id, songs.length]);

  const handlePickCover = async () => {
    const file = await wailsBridge.selectFile(
      "Choose Cover Artwork",
      "Images (*.jpg;*.jpeg;*.png;*.webp)",
      "*.jpg;*.jpeg;*.png;*.webp"
    );
    if (!file) return;
    const b64 = await wailsBridge.readFileBase64(file);
    if (!b64) return;
    const mime = file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    setCoverBase64(b64);
    setCoverMime(mime);
    setRemoveCover(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (targetSongs.length === 0) return;
    setSaving(true);
    try {
      let updatedCount = 0;
      for (const s of targetSongs) {
        const nextTitle = isBatch ? title.trim() || s.title : title.trim() || s.title;
        const nextArtist = isBatch ? artist.trim() || s.artist : artist.trim();
        const nextAlbum = isBatch ? album.trim() || s.album : album.trim();
        const nextAlbumArtist = isBatch ? albumArtist.trim() || s.album_artist : albumArtist.trim();
        const nextComposer = isBatch ? composer.trim() || s.composer : composer.trim();
        const nextGenre = isBatch ? genre.trim() || s.genre : genre.trim() || "Unknown";
        const nextYear = year.trim() ? Number.parseInt(year, 10) || 0 : s.year || 0;
        const nextTrackNum = trackNumber.trim()
          ? Number.parseInt(trackNumber, 10) || 0
          : s.track_number || 1;
        const nextDiscNum = discNumber.trim()
          ? Number.parseInt(discNumber, 10) || 1
          : s.disc_number || 1;

        const nextRgTrack = replayGainTrack.trim()
          ? parseReplayGainDb(replayGainTrack)
          : isBatch
            ? s.replay_gain_track
            : null;
        const nextRgAlbum = replayGainAlbum.trim()
          ? parseReplayGainDb(replayGainAlbum)
          : isBatch
            ? s.replay_gain_album
            : null;

        const rawPath = s.raw_path || String(s.file_path || "").replace(/^\/media/, "");
        if (rawPath) {
          await wailsBridge
            .updateAudioMetadata({
              path: rawPath,
              title: nextTitle || "",
              artist: nextArtist || "",
              album: nextAlbum || "",
              albumArtist: nextAlbumArtist || "",
              composer: nextComposer || "",
              genre: nextGenre || "",
              year: nextYear,
              trackNumber: nextTrackNum,
              discNumber: nextDiscNum,
              lyrics: isBatch ? s.embedded_lyrics || "" : lyricsText,
              replayGainTrack: nextRgTrack !== null && nextRgTrack !== undefined ? `${nextRgTrack} dB` : "",
              replayGainAlbum: nextRgAlbum !== null && nextRgAlbum !== undefined ? `${nextRgAlbum} dB` : "",
              coverBase64,
              coverMime,
              removeCover,
            })
            .catch((err) => {
              console.warn("Embedded tag write skipped:", err);
            });
        }

        const updates = {
          title: nextTitle,
          artist: nextArtist,
          album: nextAlbum,
          album_artist: nextAlbumArtist,
          composer: nextComposer,
          genre: nextGenre,
          year: nextYear,
          track_number: nextTrackNum,
          disc_number: nextDiscNum,
          replay_gain_track: nextRgTrack,
          replay_gain_album: nextRgAlbum,
        };
        if (!isBatch) {
          updates.embedded_lyrics = lyricsText;
          if (lyricsText.trim()) {
            await persistSongLyrics(s.id, parseLyrics(lyricsText, false), "embedded");
          }
        }
        if (removeCover) {
          updates.images = [];
          updates.has_cover = false;
        } else if (coverBase64) {
          const dataUri = `data:${coverMime || "image/jpeg"};base64,${coverBase64}`;
          updates.images = [{ url: dataUri, width: 600, height: 600 }];
          updates.has_cover = true;
        }
        await db.songs.update(s.id, updates);
        updatedCount++;
      }

      showToast(
        `Updated metadata for ${updatedCount} song${updatedCount === 1 ? "" : "s"}.`,
        "success"
      );
      onClose?.();
    } catch (err) {
      showToast(err.message || "Failed saving metadata.", "error");
    } finally {
      setSaving(false);
    }
  };

  const previewCover =
    removeCover
      ? ""
      : coverBase64
        ? `data:${coverMime || "image/jpeg"};base64,${coverBase64}`
        : !isBatch && targetSongs[0]
          ? resolveTrackArtworkUrl(targetSongs[0])
          : "";

  const inputStyle = {
    backgroundColor: "var(--m3-surface-container-low)",
    borderColor: "var(--m3-outline-variant)",
    color: "var(--m3-on-surface)",
  };

  return (
    <>
      <M3Modal
        open={open}
        onClose={onClose}
        title={isBatch ? `Batch Edit (${targetSongs.length} Songs)` : "Edit Song Metadata"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="p-6 space-y-4">
          {isBatch && (
            <p className="text-xs px-3 py-2 rounded-2xl" style={{ backgroundColor: "var(--m3-primary-container)", color: "var(--m3-on-primary-container)" }}>
              Leave any field blank to keep each track&apos;s existing value.
            </p>
          )}

          {/* Cover Artwork Row */}
          <div className="flex items-center gap-4">
            <SmartArtwork src={previewCover} className="w-20 h-20" rounded="rounded-2xl" />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handlePickCover}
                className="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: "var(--m3-primary-container)", color: "var(--m3-on-primary-container)" }}
              >
                <ImagePlus size={14} /> Replace Cover Art
              </button>
              <button
                type="button"
                onClick={() => {
                  setRemoveCover(true);
                  setCoverBase64("");
                }}
                className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 text-red-400 cursor-pointer"
                style={{ backgroundColor: "var(--m3-surface-container-high)" }}
              >
                <Trash2 size={14} /> Remove Art
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {!isBatch && (
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold uppercase opacity-65">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                  style={inputStyle}
                />
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">Artist</label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder={isBatch ? "Keep existing" : ""}
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">Album</label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder={isBatch ? "Keep existing" : ""}
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">Album Artist</label>
              <input
                type="text"
                value={albumArtist}
                onChange={(e) => setAlbumArtist(e.target.value)}
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">Genre</label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">Composer</label>
              <input
                type="text"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-bold uppercase opacity-65">Year</label>
                <input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 rounded-2xl border outline-none"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase opacity-65">Track #</label>
                <input
                  type="number"
                  value={trackNumber}
                  onChange={(e) => setTrackNumber(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 rounded-2xl border outline-none"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase opacity-65">Disc #</label>
                <input
                  type="number"
                  value={discNumber}
                  onChange={(e) => setDiscNumber(e.target.value)}
                  className="w-full mt-1 px-3 py-2.5 rounded-2xl border outline-none"
                  style={inputStyle}
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">ReplayGain Track (dB)</label>
              <input
                type="text"
                value={replayGainTrack}
                onChange={(e) => setReplayGainTrack(e.target.value)}
                placeholder="e.g. -4.5"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase opacity-65">ReplayGain Album (dB)</label>
              <input
                type="text"
                value={replayGainAlbum}
                onChange={(e) => setReplayGainAlbum(e.target.value)}
                placeholder="e.g. -5.2"
                className="w-full mt-1 px-3.5 py-2.5 rounded-2xl border outline-none"
                style={inputStyle}
              />
            </div>
          </div>

          {!isBatch && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase opacity-65">
                  Embedded Lyrics / LRC
                </label>
                <button
                  type="button"
                  onClick={() => setShowFetchLyrics(true)}
                  className="text-xs font-bold flex items-center gap-1 cursor-pointer"
                  style={{ color: "var(--m3-primary)" }}
                >
                  <Search size={12} /> Search LRCLIB
                </button>
              </div>
              <textarea
                rows={4}
                value={lyricsText}
                onChange={(e) => setLyricsText(e.target.value)}
                placeholder="[00:12.00] Paste synced or plain lyrics..."
                className="w-full px-3.5 py-2.5 rounded-2xl text-xs font-mono border outline-none"
                style={inputStyle}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--m3-surface-container-high)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-full text-xs font-bold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--m3-primary)", color: "var(--m3-on-primary)" }}
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </M3Modal>

      {!isBatch && targetSongs[0] && (
        <FetchLyricsDialog
          open={showFetchLyrics}
          onClose={() => setShowFetchLyrics(false)}
          song={targetSongs[0]}
          onLyricsLoaded={(parsed) => {
            const text = parsed?.synced
              ? parsed.synced.map((l) => l.line).join("\n")
              : (parsed?.plain || []).join("\n");
            setLyricsText(text);
          }}
        />
      )}
    </>
  );
}
