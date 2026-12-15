package main

import (
	"archive/zip"
	"bytes"
	"encoding/binary"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCleanTitleStringStripsNoiseAndPipeSuffixes(t *testing.T) {
	got := cleanTitleString("Akonuche (Official Video) [TrendyBeatz.com] | Xclusiveloaded", "fallback.mp3")
	if got != "Akonuche" {
		t.Fatalf("expected 'Akonuche', got %q", got)
	}

	gotFeat := cleanTitleString("Al-Jannah (feat. ODUMODUBLVCK) [Official Audio]", "")
	if gotFeat != "Al-Jannah" {
		t.Fatalf("expected 'Al-Jannah', got %q", gotFeat)
	}

	gotLeadingPipe := cleanTitleString("| Xclusiveloaded", "")
	if gotLeadingPipe != "" {
		t.Fatalf("expected empty string, got %q", gotLeadingPipe)
	}
}

func TestCleanArtistStringOmitsUnknownPlaceholders(t *testing.T) {
	for _, unknown := range []string{"Unknown Artist", "<unknown>", "unknown", "Various Artists", ""} {
		if got := cleanArtistString(unknown); got != "" {
			t.Fatalf("expected empty for %q, got %q", unknown, got)
		}
	}

	if got := cleanArtistString("Kizz Daniel, ODUMODUBLVCK"); got != "Kizz Daniel ODUMODUBLVCK" {
		t.Fatalf("unexpected cleaned artist: %q", got)
	}
}

func TestWavAndFlacDurationExtraction(t *testing.T) {
	tmpDir := t.TempDir()

	// 1. Valid 2.5s PCM WAV (44100 Hz, mono, 16-bit => byteRate 88200, dataSize 220500)
	wavPath := filepath.Join(tmpDir, "tone.wav")
	wavBytes := make([]byte, 44+220500)
	copy(wavBytes[0:4], "RIFF")
	binary.LittleEndian.PutUint32(wavBytes[4:8], uint32(36+220500))
	copy(wavBytes[8:12], "WAVE")
	copy(wavBytes[12:16], "fmt ")
	binary.LittleEndian.PutUint32(wavBytes[16:20], 16)
	binary.LittleEndian.PutUint16(wavBytes[20:22], 1)     // PCM
	binary.LittleEndian.PutUint16(wavBytes[22:24], 1)     // Mono
	binary.LittleEndian.PutUint32(wavBytes[24:28], 44100) // Sample rate
	binary.LittleEndian.PutUint32(wavBytes[28:32], 88200) // Byte rate
	binary.LittleEndian.PutUint16(wavBytes[32:34], 2)     // Block align
	binary.LittleEndian.PutUint16(wavBytes[34:36], 16)    // Bits per sample
	copy(wavBytes[36:40], "data")
	binary.LittleEndian.PutUint32(wavBytes[40:44], 220500)
	if err := os.WriteFile(wavPath, wavBytes, 0644); err != nil {
		t.Fatal(err)
	}
	wavDur := extractAudioDurationSeconds(wavPath)
	if math.Abs(wavDur-2.5) > 0.01 {
		t.Fatalf("expected ~2.5s wav duration, got %f", wavDur)
	}

	// 2. Valid 3.0s FLAC header (48000 Hz => totalSamples 144000)
	flacPath := filepath.Join(tmpDir, "test.flac")
	flacHdr := make([]byte, 42)
	copy(flacHdr[0:4], "fLaC")
	flacHdr[4] = 0x80 // last metadata block, STREAMINFO (0)
	// block length = 34
	flacHdr[7] = 34
	// STREAMINFO starts at [8]: sampleRate=48000 (0x0BB80) at bytes [10..12]
	sr := uint32(48000)
	flacHdr[18] = byte(sr >> 12)
	flacHdr[19] = byte(sr >> 4)
	flacHdr[20] = byte(sr << 4)
	totalSamples := uint64(144000)
	flacHdr[21] = byte((totalSamples >> 32) & 0x0F)
	flacHdr[22] = byte(totalSamples >> 24)
	flacHdr[23] = byte(totalSamples >> 16)
	flacHdr[24] = byte(totalSamples >> 8)
	flacHdr[25] = byte(totalSamples)
	if err := os.WriteFile(flacPath, flacHdr, 0644); err != nil {
		t.Fatal(err)
	}
	flacDur := extractAudioDurationSeconds(flacPath)
	if math.Abs(flacDur-3.0) > 0.01 {
		t.Fatalf("expected ~3.0s flac duration, got %f", flacDur)
	}

	// 3. Valid 10.0s CBR MPEG-1 Layer III MP3 stream (128kbps => 160000 bytes audio)
	mp3Path := filepath.Join(tmpDir, "test.mp3")
	// Header: 0xFF 0xFB (MPEG1 Layer3 no CRC), 0x90 (128kbps, 44100Hz, no padding), 0x00 (stereo)
	// frameSize = 144 * 128000 / 44100 = 417 bytes
	frameSize := 417
	numFrames := 384 // 384 * 1152 / 44100 = 10.03s
	mp3Buf := make([]byte, frameSize*numFrames)
	for fIdx := 0; fIdx < numFrames; fIdx++ {
		off := fIdx * frameSize
		mp3Buf[off] = 0xFF
		mp3Buf[off+1] = 0xFB
		mp3Buf[off+2] = 0x90
		mp3Buf[off+3] = 0x00
	}
	if err := os.WriteFile(mp3Path, mp3Buf, 0644); err != nil {
		t.Fatal(err)
	}
	mp3Dur := extractAudioDurationSeconds(mp3Path)
	if math.Abs(mp3Dur-10.0) > 0.15 {
		t.Fatalf("expected ~10.0s mp3 duration, got %f", mp3Dur)
	}
}

type mockRoundTripper func(*http.Request) (*http.Response, error)

func (f mockRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}

func TestStreamCacheHitMissAndEviction(t *testing.T) {
	cache := newMediaCacheManager(t.TempDir())
	upstreamCalls := 0
	audioPayload := bytes.Repeat([]byte("AB"), 256)

	cache.httpClient = &http.Client{
		Transport: mockRoundTripper(func(req *http.Request) (*http.Response, error) {
			upstreamCalls++
			rec := httptest.NewRecorder()
			rec.Header().Set("Content-Type", "audio/mpeg")
			rec.Header().Set("Content-Length", "512")
			rec.WriteHeader(http.StatusOK)
			_, _ = rec.Write(audioPayload)
			return rec.Result(), nil
		}),
	}

	req1 := httptest.NewRequest(http.MethodGet, "/stream?id=track1&url=https://example.com/a.mp3", nil)
	rec1 := httptest.NewRecorder()
	handleStreamRequest(cache, rec1, req1)

	if rec1.Code != http.StatusOK || rec1.Header().Get("X-Vibes-Cache") != "MISS" {
		t.Fatalf("expected MISS 200 on first fetch, got %d (%s)", rec1.Code, rec1.Header().Get("X-Vibes-Cache"))
	}
	if !bytes.Equal(rec1.Body.Bytes(), audioPayload) {
		t.Fatalf("body mismatch on cache MISS")
	}

	// Second request should hit local disk without touching upstream
	req2 := httptest.NewRequest(http.MethodGet, "/stream?id=track1&url=https://example.com/a.mp3", nil)
	rec2 := httptest.NewRecorder()
	handleStreamRequest(cache, rec2, req2)

	if rec2.Code != http.StatusOK || rec2.Header().Get("X-Vibes-Cache") != "HIT" {
		t.Fatalf("expected HIT 200 on cached replay, got %d (%s)", rec2.Code, rec2.Header().Get("X-Vibes-Cache"))
	}
	if upstreamCalls != 1 {
		t.Fatalf("expected exactly 1 upstream fetch, got %d", upstreamCalls)
	}

	ids := cache.cachedStreamIDs()
	if len(ids) != 1 || ids[0] != "track1" {
		t.Fatalf("unexpected cached IDs: %v", ids)
	}

	// Force eviction below payload size
	cache.limitBytes.Store(100)
	cache.evictIfNeeded()
	if stats := cache.stats(); stats.StreamCacheCount != 0 {
		t.Fatalf("expected 0 cached streams after eviction, got %d", stats.StreamCacheCount)
	}
}

func TestPxplRoundTripAndIntegrity(t *testing.T) {
	tmp := t.TempDir()
	dest := filepath.Join(tmp, "vibes_backup.pxpl")

	manifest := PxplManifest{
		AppVersion:     "2.1.2",
		AppVersionCode: 212,
		DeviceInfo: PxplDeviceInfo{
			Manufacturer: "Desktop",
			Model:        "linux/amd64",
		},
	}
	modules := map[string]string{
		"playlists":       `[{"id":"1","name":"Roadtrip"}]`,
		"favorites":       `["sp1","sp2"]`,
		"global_settings": `{"theme":"DARK"}`,
	}

	if err := WritePxplFile(dest, manifest, modules); err != nil {
		t.Fatalf("WritePxplFile failed: %v", err)
	}

	raw, err := os.ReadFile(dest)
	if err != nil || !bytes.HasPrefix(raw, []byte("PXPLPK")) {
		t.Fatalf("expected PXPL+PK header in written backup file")
	}

	parsed, err := ReadPxplFile(dest)
	if err != nil {
		t.Fatalf("ReadPxplFile failed: %v", err)
	}
	if parsed.Format != "PXPL_V3_ZIP" || len(parsed.Modules) != 3 {
		t.Fatalf("unexpected parsed backup: format=%s modules=%d", parsed.Format, len(parsed.Modules))
	}
	if parsed.Modules["favorites"] != modules["favorites"] {
		t.Fatalf("favorites payload mismatch: %s", parsed.Modules["favorites"])
	}
}

func TestDirectoryScanExclusionsSidecarLyricsAndZipExport(t *testing.T) {
	root := t.TempDir()
	musicDir := filepath.Join(root, "Music")
	blockedDir := filepath.Join(musicDir, "Excluded")
	siblingDir := filepath.Join(musicDir, "ExcludedBonus") // should NOT be blocked!
	if err := os.MkdirAll(blockedDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(siblingDir, 0o755); err != nil {
		t.Fatal(err)
	}

	makeWav := func(p string) {
		buf := make([]byte, 44+88200)
		copy(buf[0:4], "RIFF")
		binary.LittleEndian.PutUint32(buf[4:8], 36+88200)
		copy(buf[8:16], "WAVEfmt ")
		binary.LittleEndian.PutUint32(buf[16:20], 16)
		binary.LittleEndian.PutUint16(buf[20:22], 1)
		binary.LittleEndian.PutUint16(buf[22:24], 1)
		binary.LittleEndian.PutUint32(buf[24:28], 44100)
		binary.LittleEndian.PutUint32(buf[28:32], 88200)
		binary.LittleEndian.PutUint16(buf[32:34], 2)
		binary.LittleEndian.PutUint16(buf[34:36], 16)
		copy(buf[36:40], "data")
		binary.LittleEndian.PutUint32(buf[40:44], 88200)
		if err := os.WriteFile(p, buf, 0o644); err != nil {
			t.Fatal(err)
		}
	}

	keepSong := filepath.Join(siblingDir, "KeepMe.wav")
	skipSong := filepath.Join(blockedDir, "SkipMe.wav")
	makeWav(keepSong)
	makeWav(skipSong)

	app := NewApp()
	tracks, err := app.ScanMusicDirectories([]string{musicDir}, []string{blockedDir})
	if err != nil {
		t.Fatalf("ScanMusicDirectories failed: %v", err)
	}
	if len(tracks) != 1 || tracks[0].RawPath != keepSong {
		t.Fatalf("expected only %s, got %+v", keepSong, tracks)
	}
	if tracks[0].SampleRate != 44100 || tracks[0].Format != "wav" {
		t.Fatalf("expected 44100Hz wav tech info, got %+v", tracks[0])
	}

	// Sidecar lyrics round-trip
	lrcPath, err := saveSidecarLyricsForAudio(keepSong, "[00:01.00] Hello world", "lrc")
	if err != nil {
		t.Fatalf("saveSidecarLyricsForAudio failed: %v", err)
	}
	sidecar, err := readSidecarLyricsForAudio(keepSong)
	if err != nil || !sidecar.Found || !strings.Contains(sidecar.Content, "Hello world") || sidecar.Path != lrcPath {
		t.Fatalf("unexpected sidecar result: %+v err=%v", sidecar, err)
	}

	// Multi-track zip export (with duplicate basename collision)
	zipOut := filepath.Join(root, "export.zip")
	if err := exportTracksToZip([]string{keepSong, keepSong}, zipOut); err != nil {
		t.Fatalf("exportTracksToZip failed: %v", err)
	}
	zr, err := zip.OpenReader(zipOut)
	if err != nil {
		t.Fatalf("zip open failed: %v", err)
	}
	defer zr.Close()
	if len(zr.File) != 2 {
		t.Fatalf("expected 2 zipped files on duplicate path collision, got %d", len(zr.File))
	}
}
