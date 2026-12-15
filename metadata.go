package main

import (
	"archive/zip"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type SidecarLyricsResult struct {
	Found   bool   `json:"found"`
	Content string `json:"content"`
	Format  string `json:"format"`
	Path    string `json:"path"`
}

type MetadataUpdateRequest struct {
	Path            string `json:"path"`
	Title           string `json:"title"`
	Artist          string `json:"artist"`
	Album           string `json:"album"`
	AlbumArtist     string `json:"albumArtist"`
	Composer        string `json:"composer"`
	Genre           string `json:"genre"`
	Year            int    `json:"year"`
	TrackNumber     int    `json:"trackNumber"`
	DiscNumber      int    `json:"discNumber"`
	Lyrics          string `json:"lyrics"`
	ReplayGainTrack string `json:"replayGainTrack"`
	ReplayGainAlbum string `json:"replayGainAlbum"`
	CoverBase64     string `json:"coverBase64"`
	CoverMime       string `json:"coverMime"`
	RemoveCover     bool   `json:"removeCover"`
}

type DownloadTrackRequest struct {
	URL         string `json:"url"`
	SpotifyID   string `json:"spotifyId"`
	Title       string `json:"title"`
	Artist      string `json:"artist"`
	Album       string `json:"album"`
	AlbumArtist string `json:"albumArtist"`
	Genre       string `json:"genre"`
	ReleaseDate string `json:"releaseDate"`
	TrackNumber int    `json:"trackNumber"`
	ArtworkURL  string `json:"artworkUrl"`
	TargetDir   string `json:"targetDir"`
}

type DownloadTrackResult struct {
	Path     string `json:"path"`
	RawPath  string `json:"raw_path"`
	FileSize int64  `json:"file_size"`
}

type FolderEntry struct {
	Name       string `json:"name"`
	Path       string `json:"path"`
	TrackCount int    `json:"track_count"`
}

func readSidecarLyricsForAudio(audioPath string) (SidecarLyricsResult, error) {
	resolved := resolveLocalMediaPath(audioPath)
	if resolved == "" {
		return SidecarLyricsResult{}, nil
	}
	dir := filepath.Dir(resolved)
	base := strings.TrimSuffix(filepath.Base(resolved), filepath.Ext(resolved))

	candidates := []struct {
		path string
		fmt  string
	}{
		{filepath.Join(dir, base+".ttml"), "ttml"},
		{filepath.Join(dir, base+".lrc"), "lrc"},
		{filepath.Join(dir, base+".txt"), "plain"},
	}

	for _, c := range candidates {
		data, err := os.ReadFile(c.path)
		if err != nil || len(data) == 0 || len(data) > 2*1024*1024 {
			continue
		}
		if utf8.Valid(data) {
			return SidecarLyricsResult{
				Found:   true,
				Content: string(data),
				Format:  c.fmt,
				Path:    c.path,
			}, nil
		}
	}
	return SidecarLyricsResult{Found: false}, nil
}

func saveSidecarLyricsForAudio(audioPath string, content string, ext string) (string, error) {
	resolved := resolveLocalMediaPath(audioPath)
	if resolved == "" {
		return "", errors.New("audio path is required")
	}
	cleanExt := strings.ToLower(strings.TrimPrefix(strings.TrimSpace(ext), "."))
	if cleanExt != "lrc" && cleanExt != "ttml" && cleanExt != "txt" {
		cleanExt = "lrc"
	}
	dir := filepath.Dir(resolved)
	base := strings.TrimSuffix(filepath.Base(resolved), filepath.Ext(resolved))
	destPath := filepath.Join(dir, base+"."+cleanExt)
	if err := os.WriteFile(destPath, []byte(content), 0o644); err != nil {
		return "", err
	}
	return destPath, nil
}

func updateAudioFileMetadata(req MetadataUpdateRequest) error {
	resolved := resolveLocalMediaPath(req.Path)
	if resolved == "" {
		return errors.New("file path is required")
	}
	st, err := os.Stat(resolved)
	if err != nil || st.IsDir() {
		return errors.New("audio file not found")
	}

	bin, err := exec.LookPath("ffmpeg")
	if err != nil {
		return errors.New("ffmpeg is required to write embedded audio tags on desktop")
	}

	ext := strings.ToLower(filepath.Ext(resolved))
	dir := filepath.Dir(resolved)
	tmpFile := filepath.Join(dir, fmt.Sprintf(".vibes-tag-%d%s", time.Now().UnixNano(), ext))
	var coverTmp string
	defer func() {
		_ = os.Remove(tmpFile)
		if coverTmp != "" {
			_ = os.Remove(coverTmp)
		}
	}()

	args := []string{"-y", "-v", "error", "-i", resolved}
	hasNewCover := strings.TrimSpace(req.CoverBase64) != "" && !req.RemoveCover

	if hasNewCover {
		rawCover := req.CoverBase64
		if idx := strings.Index(rawCover, ","); idx >= 0 {
			rawCover = rawCover[idx+1:]
		}
		imgBytes, decErr := base64.StdEncoding.DecodeString(rawCover)
		if decErr == nil && len(imgBytes) > 0 {
			coverExt := ".jpg"
			if strings.Contains(strings.ToLower(req.CoverMime), "png") {
				coverExt = ".png"
			}
			coverTmp = filepath.Join(dir, fmt.Sprintf(".vibes-cover-%d%s", time.Now().UnixNano(), coverExt))
			if writeErr := os.WriteFile(coverTmp, imgBytes, 0o644); writeErr == nil {
				args = append(args, "-i", coverTmp)
			} else {
				hasNewCover = false
			}
		} else {
			hasNewCover = false
		}
	}

	if hasNewCover {
		args = append(args, "-map", "0:a", "-map", "1:0", "-c:a", "copy", "-c:v", "copy", "-disposition:v:0", "attached_pic")
		if ext == ".mp3" {
			args = append(args, "-id3v2_version", "3")
		}
	} else if req.RemoveCover {
		args = append(args, "-map", "0:a", "-c:a", "copy")
	} else {
		args = append(args, "-map", "0", "-c", "copy")
	}

	addMeta := func(k, v string) {
		args = append(args, "-metadata", fmt.Sprintf("%s=%s", k, v))
	}

	addMeta("title", req.Title)
	addMeta("artist", req.Artist)
	addMeta("album", req.Album)
	addMeta("album_artist", req.AlbumArtist)
	addMeta("composer", req.Composer)
	addMeta("genre", req.Genre)
	if req.Year > 0 {
		addMeta("date", strconv.Itoa(req.Year))
	}
	if req.TrackNumber > 0 {
		addMeta("track", strconv.Itoa(req.TrackNumber))
	}
	if req.DiscNumber > 0 {
		addMeta("disc", strconv.Itoa(req.DiscNumber))
	}
	if req.Lyrics != "" {
		addMeta("lyrics", req.Lyrics)
	}
	if req.ReplayGainTrack != "" {
		addMeta("REPLAYGAIN_TRACK_GAIN", req.ReplayGainTrack)
	}
	if req.ReplayGainAlbum != "" {
		addMeta("REPLAYGAIN_ALBUM_GAIN", req.ReplayGainAlbum)
	}

	args = append(args, tmpFile)

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	if out, err := exec.CommandContext(ctx, bin, args...).CombinedOutput(); err != nil {
		return fmt.Errorf("ffmpeg metadata write failed: %w (%s)", err, strings.TrimSpace(string(out)))
	}

	return os.Rename(tmpFile, resolved)
}

func exportTracksToZip(paths []string, destZipPath string) error {
	if strings.TrimSpace(destZipPath) == "" {
		return errors.New("destination zip path is required")
	}
	tmpPath := destZipPath + ".tmp"
	zf, err := os.Create(tmpPath)
	if err != nil {
		return err
	}

	zw := zip.NewWriter(zf)
	usedNames := make(map[string]int)

	for _, rawPath := range paths {
		resolved := resolveLocalMediaPath(rawPath)
		if resolved == "" {
			continue
		}
		f, err := os.Open(resolved)
		if err != nil {
			continue
		}
		baseName := filepath.Base(resolved)
		if count, exists := usedNames[baseName]; exists {
			usedNames[baseName] = count + 1
			ext := filepath.Ext(baseName)
			stem := strings.TrimSuffix(baseName, ext)
			baseName = fmt.Sprintf("%s (%d)%s", stem, count, ext)
		} else {
			usedNames[baseName] = 1
		}

		entry, err := zw.Create(baseName)
		if err != nil {
			_ = f.Close()
			continue
		}
		_, _ = io.Copy(entry, f)
		_ = f.Close()
	}

	if err := zw.Close(); err != nil {
		_ = zf.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := zf.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return os.Rename(tmpPath, destZipPath)
}

func downloadRemoteTrack(req DownloadTrackRequest) (DownloadTrackResult, error) {
	if strings.TrimSpace(req.URL) == "" {
		return DownloadTrackResult{}, errors.New("download URL is required")
	}
	targetDir := strings.TrimSpace(req.TargetDir)
	if targetDir == "" {
		homeDir, err := os.UserHomeDir()
		if err != nil {
			return DownloadTrackResult{}, err
		}
		targetDir = filepath.Join(homeDir, "Music", "Vibes Downloads")
	}
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return DownloadTrackResult{}, err
	}

	httpReq, err := http.NewRequest(http.MethodGet, req.URL, nil)
	if err != nil {
		return DownloadTrackResult{}, err
	}
	resp, err := sharedBackendHTTPClient.Do(httpReq)
	if err != nil {
		return DownloadTrackResult{}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return DownloadTrackResult{}, fmt.Errorf("download failed with HTTP %d", resp.StatusCode)
	}

	ext := ".mp3"
	if exts, _ := mime.ExtensionsByType(resp.Header.Get("Content-Type")); len(exts) > 0 {
		ext = exts[0]
	}
	if ext == ".mpga" || ext == ".mp2" {
		ext = ".mp3"
	}
	if cd := resp.Header.Get("Content-Disposition"); cd != "" {
		if _, params, err := mime.ParseMediaType(cd); err == nil {
			if fn := params["filename"]; fn != "" {
				if parsedExt := strings.ToLower(filepath.Ext(fn)); parsedExt != "" {
					ext = parsedExt
				}
			}
		}
	}

	fileTitle := sanitizeDesktopFilename(req.Title)
	if fileTitle == "" {
		fileTitle = req.SpotifyID
	}
	fileArtist := sanitizeDesktopFilename(req.Artist)
	baseFile := fileTitle
	if fileArtist != "" {
		baseFile = fileArtist + " - " + fileTitle
	}
	destPath := filepath.Join(targetDir, baseFile+ext)
	tmpPath := destPath + ".downloading"

	out, err := os.Create(tmpPath)
	if err != nil {
		return DownloadTrackResult{}, err
	}
	n, copyErr := io.Copy(out, resp.Body)
	closeErr := out.Close()
	if copyErr != nil || closeErr != nil || n == 0 {
		_ = os.Remove(tmpPath)
		return DownloadTrackResult{}, errors.New("incomplete audio download")
	}
	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return DownloadTrackResult{}, err
	}

	// Best-effort ID3/tag & cover embedding using authoritative Vibes metadata (mirrors VibesRepository.writeCleanTagsToFile)
	var coverB64, coverMime string
	if req.ArtworkURL != "" {
		if art, err := fetchRemoteImageBase64(req.ArtworkURL); err == nil {
			coverB64 = art.Base64
			coverMime = art.MimeType
		}
	}
	year := 0
	if len(req.ReleaseDate) >= 4 {
		if y, err := strconv.Atoi(req.ReleaseDate[:4]); err == nil {
			year = y
		}
	}
	_ = updateAudioFileMetadata(MetadataUpdateRequest{
		Path:        destPath,
		Title:       req.Title,
		Artist:      req.Artist,
		Album:       req.Album,
		AlbumArtist: req.AlbumArtist,
		Genre:       req.Genre,
		Year:        year,
		TrackNumber: req.TrackNumber,
		CoverBase64: coverB64,
		CoverMime:   coverMime,
	})

	st, _ := os.Stat(destPath)
	var finalSize int64
	if st != nil {
		finalSize = st.Size()
	}

	return DownloadTrackResult{
		Path:     "/media" + destPath,
		RawPath:  destPath,
		FileSize: finalSize,
	}, nil
}

func sanitizeDesktopFilename(raw string) string {
	r := strings.NewReplacer(
		"/", "-", "\\", "-", ":", "-", "*", "", "?", "", "\"", "", "<", "", ">", "", "|", "-",
	)
	return strings.TrimSpace(r.Replace(raw))
}

func revealPathInFileManager(rawPath string) error {
	resolved := resolveLocalMediaPath(rawPath)
	if resolved == "" {
		return errors.New("path is required")
	}
	switch runtime.GOOS {
	case "windows":
		return exec.Command("explorer", "/select,", resolved).Start()
	case "darwin":
		return exec.Command("open", "-R", resolved).Start()
	default:
		targetDir := resolved
		if st, err := os.Stat(resolved); err == nil && !st.IsDir() {
			targetDir = filepath.Dir(resolved)
		}
		return exec.Command("xdg-open", targetDir).Start()
	}
}

func deleteAudioFileFromDisk(rawPath string) error {
	resolved := resolveLocalMediaPath(rawPath)
	if resolved == "" {
		return errors.New("path is required")
	}
	info, err := os.Stat(resolved)
	if err != nil {
		return err
	}
	if info.IsDir() {
		return errors.New("refusing to delete directory")
	}
	return os.Remove(resolved)
}

func listSubfoldersWithCounts(dirPath string) ([]FolderEntry, error) {
	resolved := resolveLocalMediaPath(dirPath)
	if resolved == "" {
		homeDir, err := os.UserHomeDir()
		if err != nil {
			return nil, err
		}
		resolved = filepath.Join(homeDir, "Music")
	}
	entries, err := os.ReadDir(resolved)
	if err != nil {
		return nil, err
	}
	var out []FolderEntry
	for _, e := range entries {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		full := filepath.Join(resolved, e.Name())
		count := 0
		if subEntries, err := os.ReadDir(full); err == nil {
			for _, se := range subEntries {
				if !se.IsDir() && supportedAudioExts[strings.ToLower(filepath.Ext(se.Name()))] {
					count++
				}
			}
		}
		out = append(out, FolderEntry{
			Name:       e.Name(),
			Path:       full,
			TrackCount: count,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out, nil
}
