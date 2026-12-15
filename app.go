package main

import (
	"context"
	"encoding/base64"
	"errors"
	"io"
	"mime"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/dhowden/tag"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App struct
type App struct {
	ctx                     context.Context
	keepPlayingInBackground atomic.Bool
	forceQuitting           atomic.Bool
	sys                     *systemIntegration
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{
		sys: newSystemIntegration(),
	}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	if a.sys != nil {
		go a.sys.init(ctx)
	}
}

func (a *App) shutdown(_ context.Context) {
	if a.sys != nil {
		a.sys.shutdown()
	}
}

func (a *App) beforeClose(ctx context.Context) (prevent bool) {
	if a.forceQuitting.Load() {
		return false
	}
	if a.keepPlayingInBackground.Load() {
		runtime.WindowHide(ctx)
		return true
	}
	return false
}

// Window control methods exposed to frontend
func (a *App) MinimizeWindow() {
	if a.ctx != nil {
		runtime.WindowMinimise(a.ctx)
	}
}

func (a *App) MaximizeWindow() {
	if a.ctx != nil {
		runtime.WindowToggleMaximise(a.ctx)
	}
}

func (a *App) CloseWindow() {
	if a.ctx == nil {
		return
	}
	if a.keepPlayingInBackground.Load() {
		runtime.WindowHide(a.ctx)
		return
	}
	a.forceQuitting.Store(true)
	runtime.Quit(a.ctx)
}

func (a *App) ForceQuitApp() {
	a.forceQuitting.Store(true)
	if a.ctx != nil {
		runtime.Quit(a.ctx)
	}
}

func (a *App) ShowMainWindow() {
	if a.ctx != nil {
		runtime.WindowShow(a.ctx)
		runtime.WindowUnminimise(a.ctx)
	}
}

func (a *App) SetKeepPlayingInBackground(enabled bool) {
	a.keepPlayingInBackground.Store(enabled)
}

func (a *App) SelectDirectory(title string) (string, error) {
	if a.ctx == nil {
		return "", errors.New("window context not ready")
	}
	return runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title:                title,
		CanCreateDirectories: true,
	})
}

func (a *App) SelectFile(title string, displayName string, pattern string) (string, error) {
	if a.ctx == nil {
		return "", errors.New("window context not ready")
	}
	opts := runtime.OpenDialogOptions{Title: title}
	if pattern != "" {
		opts.Filters = []runtime.FileFilter{{DisplayName: displayName, Pattern: pattern}}
	}
	return runtime.OpenFileDialog(a.ctx, opts)
}

func (a *App) SaveFile(title string, defaultFilename string, displayName string, pattern string) (string, error) {
	if a.ctx == nil {
		return "", errors.New("window context not ready")
	}
	opts := runtime.SaveDialogOptions{
		Title:                title,
		DefaultFilename:      defaultFilename,
		CanCreateDirectories: true,
	}
	if pattern != "" {
		opts.Filters = []runtime.FileFilter{{DisplayName: displayName, Pattern: pattern}}
	}
	return runtime.SaveFileDialog(a.ctx, opts)
}

func (a *App) ReadTextFile(path string) (string, error) {
	resolved := resolveLocalMediaPath(path)
	if resolved == "" {
		return "", errors.New("path is required")
	}
	data, err := os.ReadFile(resolved)
	if err != nil {
		return "", err
	}
	if len(data) > 4*1024*1024 {
		return "", errors.New("file exceeds 4MB text limit")
	}
	return string(data), nil
}

func (a *App) WriteTextFile(path string, content string) error {
	if strings.TrimSpace(path) == "" {
		return errors.New("path is required")
	}
	return os.WriteFile(path, []byte(content), 0o644)
}

func (a *App) ReadFileBase64(path string) (string, error) {
	resolved := resolveLocalMediaPath(path)
	if resolved == "" {
		return "", errors.New("path is required")
	}
	data, err := os.ReadFile(resolved)
	if err != nil {
		return "", err
	}
	if len(data) > 15*1024*1024 {
		return "", errors.New("image file exceeds 15MB limit")
	}
	return base64.StdEncoding.EncodeToString(data), nil
}

func (a *App) ListSubfolders(dirPath string) ([]FolderEntry, error) {
	return listSubfoldersWithCounts(dirPath)
}

func (a *App) GetDefaultMusicDirectories() []string {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return []string{}
	}
	musicDir := filepath.Join(homeDir, "Music")
	if st, err := os.Stat(musicDir); err == nil && st.IsDir() {
		return []string{musicDir}
	}
	return []string{}
}

func (a *App) GetTrackTechInfo(filePath string) AudioTechInfo {
	resolved := resolveLocalMediaPath(filePath)
	if resolved == "" {
		return AudioTechInfo{}
	}
	return extractAudioTechInfoDeep(resolved)
}

func (a *App) UpdateAudioMetadata(req MetadataUpdateRequest) error {
	return updateAudioFileMetadata(req)
}

func (a *App) ReadSidecarLyrics(audioPath string) (SidecarLyricsResult, error) {
	return readSidecarLyricsForAudio(audioPath)
}

func (a *App) SaveSidecarLyrics(audioPath string, content string, ext string) (string, error) {
	return saveSidecarLyricsForAudio(audioPath, content, ext)
}

func (a *App) ExportTracksZip(paths []string, destZipPath string) error {
	return exportTracksToZip(paths, destZipPath)
}

func (a *App) DownloadTrackToLocal(req DownloadTrackRequest) (DownloadTrackResult, error) {
	return downloadRemoteTrack(req)
}

func (a *App) RevealInFileManager(path string) error {
	return revealPathInFileManager(path)
}

func (a *App) DeleteLocalFile(path string) error {
	return deleteAudioFileFromDisk(path)
}

func (a *App) GetCacheStats() CacheStats {
	return defaultMediaCache.stats()
}

func (a *App) SetStreamCacheLimitMb(limitMb int) {
	if limitMb < 50 {
		limitMb = 50
	}
	if limitMb > 5000 {
		limitMb = 5000
	}
	defaultMediaCache.limitBytes.Store(int64(limitMb) * 1024 * 1024)
	defaultMediaCache.evictIfNeeded()
}

func (a *App) ClearStreamCache() error {
	return defaultMediaCache.clearAll()
}

func (a *App) GetCachedStreamIds() []string {
	return defaultMediaCache.cachedStreamIDs()
}

func (a *App) GetDeviceAudioCapabilities() DeviceCapabilities {
	return detectDeviceCapabilities(defaultMediaCache)
}

func (a *App) WritePxplBackup(destPath string, manifest PxplManifest, modules map[string]string) error {
	return WritePxplFile(destPath, manifest, modules)
}

func (a *App) ReadPxplBackup(srcPath string) (*PxplBackupData, error) {
	return ReadPxplFile(srcPath)
}

func (a *App) HttpRequest(payload HttpRequestPayload) HttpResponsePayload {
	return executeHttpRequest(payload)
}

func (a *App) FetchRemoteImageBase64(target string) (ArtworkDataPayload, error) {
	return fetchRemoteImageBase64(target)
}

func (a *App) UpdateSystemNowPlaying(state NowPlayingSystemState) {
	if a.sys != nil {
		a.sys.updateNowPlaying(state)
	}
}

func (a *App) SetKeepScreenOn(enable bool) {
	if a.sys != nil {
		a.sys.setKeepScreenOn(enable)
	}
}

// Track represents a music track in the library
type Track struct {
	Artists         []string `json:"artists"`
	Artist          string   `json:"artist"`
	RawArtist       string   `json:"raw_artist"`
	Title           string   `json:"title"`
	RawTitle        string   `json:"raw_title"`
	Album           string   `json:"album"`
	AlbumArtist     string   `json:"album_artist"`
	Composer        string   `json:"composer"`
	Genre           string   `json:"genre"`
	Year            int      `json:"year"`
	TrackNumber     int      `json:"track_number"`
	DiscNumber      int      `json:"disc_number"`
	Lyrics          string   `json:"lyrics"`
	ReplayGainTrack string   `json:"replay_gain_track"`
	ReplayGainAlbum string   `json:"replay_gain_album"`
	Path            string   `json:"path"`
	RawPath         string   `json:"raw_path"`
	FolderPath      string   `json:"folder_path"`
	Filename        string   `json:"filename"`
	Duration        float64  `json:"duration"`
	Bitrate         int      `json:"bitrate"`
	SampleRate      int      `json:"sample_rate"`
	Format          string   `json:"format"`
	FileSize        int64    `json:"file_size"`
	ModifiedAt      int64    `json:"modified_at"`
	HasCover        bool     `json:"has_cover"`
	Query           string   `json:"query"`
}

// TrackBuffer represents the raw audio file payload for backups
type TrackBuffer struct {
	Buffer      []byte `json:"buffer"`
	ContentType string `json:"contentType"`
	FileName    string `json:"fileName"`
}

var junks = map[string]bool{
	"ft.":               true,
	"feat.":             true,
	"feat":              true,
	"ft":                true,
	"featuring":         true,
	"prod.":             true,
	"via:":              true,
	"prod:":             true,
	"via":               true,
	"prod":              true,
	"-":                 true,
	"&":                 true,
	"x":                 true,
	"9jaflaver.com":     true,
	"9jaflaver":         true,
	"tooxclusive.com":   true,
	"tooxclusive":       true,
	"xclusiveloaded.com": true,
	"xclusiveloaded":    true,
	"trendybeatz.com":   true,
	"trendybeatz":       true,
	"naijaloaded.com":   true,
	"naijaloaded":       true,
	"justnaija.com":     true,
	"justnaija":         true,
	"val9ja.com":        true,
	"val9ja":            true,
	"krizbeatz":         true,
}

var unknownArtistNames = map[string]bool{
	"unknown artist":  true,
	"<unknown>":       true,
	"unknown":         true,
	"various artists": true,
	"various":         true,
	"va":              true,
}

var supportedAudioExts = map[string]bool{
	".mp3":  true,
	".m4a":  true,
	".flac": true,
	".ogg":  true,
	".wav":  true,
	".aac":  true,
	".opus": true,
	".alac": true,
	".wma":  true,
	".aiff": true,
	".ape":  true,
	".wv":   true,
}

func isPathBlocked(path string, blockedDirs []string) bool {
	if len(blockedDirs) == 0 {
		return false
	}
	cleanTarget := filepath.Clean(path)
	for _, blocked := range blockedDirs {
		b := strings.TrimSpace(blocked)
		if b == "" {
			continue
		}
		cleanBlocked := filepath.Clean(b)
		if cleanTarget == cleanBlocked {
			return true
		}
		rel, err := filepath.Rel(cleanBlocked, cleanTarget)
		if err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
			return true
		}
	}
	return false
}

// LoadMusicLibrary scans the default OS Music folder concurrently and extracts metadata.
func (a *App) LoadMusicLibrary() ([]Track, error) {
	return a.ScanMusicDirectories(nil, nil)
}

// ScanMusicDirectories walks allowedDirs (defaulting to ~/Music when empty), skips blockedDirs,
// and concurrently extracts technical specs and ID3/Vorbis/MP4 tags.
func (a *App) ScanMusicDirectories(allowedDirs []string, blockedDirs []string) ([]Track, error) {
	roots := make([]string, 0, len(allowedDirs))
	for _, dir := range allowedDirs {
		d := strings.TrimSpace(dir)
		if d != "" {
			roots = append(roots, filepath.Clean(d))
		}
	}
	if len(roots) == 0 {
		roots = a.GetDefaultMusicDirectories()
	}
	if len(roots) == 0 {
		return []Track{}, nil
	}

	seenFiles := make(map[string]struct{})
	var audioFiles []string

	for _, rootDir := range roots {
		if _, err := os.Stat(rootDir); os.IsNotExist(err) || isPathBlocked(rootDir, blockedDirs) {
			continue
		}
		_ = filepath.WalkDir(rootDir, func(path string, d os.DirEntry, walkErr error) error {
			if walkErr != nil || d == nil {
				return nil
			}
			if d.IsDir() {
				if (strings.HasPrefix(d.Name(), ".") && path != rootDir) || isPathBlocked(path, blockedDirs) {
					return filepath.SkipDir
				}
				return nil
			}
			ext := strings.ToLower(filepath.Ext(d.Name()))
			if supportedAudioExts[ext] {
				cleanPath := filepath.Clean(path)
				if _, dup := seenFiles[cleanPath]; !dup {
					seenFiles[cleanPath] = struct{}{}
					audioFiles = append(audioFiles, cleanPath)
				}
			}
			return nil
		})
	}

	resultsChan := make(chan Track, len(audioFiles))
	var wg sync.WaitGroup

	workerLimit := 16
	sem := make(chan struct{}, workerLimit)

	for _, filePath := range audioFiles {
		wg.Add(1)
		go func(p string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()

			track := parseAudioTrack(p)
			resultsChan <- track
		}(filePath)
	}

	wg.Wait()
	close(resultsChan)

	tracks := make([]Track, 0, len(audioFiles))
	for t := range resultsChan {
		tracks = append(tracks, t)
	}

	return tracks, nil
}

func extractRawTagString(raw map[string]interface{}, candidates ...string) string {
	if len(raw) == 0 {
		return ""
	}
	for _, target := range candidates {
		for k, v := range raw {
			if strings.EqualFold(k, target) {
				if s, ok := v.(string); ok && strings.TrimSpace(s) != "" {
					return strings.TrimSpace(s)
				}
			}
		}
	}
	return ""
}

func parseAudioTrack(fullPath string) Track {
	fileName := filepath.Base(fullPath)
	fileTitle := cleanTitleString("", fileName)
	tech := extractAudioTechInfo(fullPath)

	var fileSize int64
	var modifiedAt int64
	if st, err := os.Stat(fullPath); err == nil {
		fileSize = st.Size()
		modifiedAt = st.ModTime().UnixMilli()
	}

	track := Track{
		Path:       "/media" + filepath.ToSlash(fullPath),
		RawPath:    fullPath,
		FolderPath: filepath.Dir(fullPath),
		Filename:   fileTitle,
		Title:      fileTitle,
		RawTitle:   fileTitle,
		Artist:     "",
		RawArtist:  "",
		Album:      "",
		Artists:    []string{},
		Duration:   tech.Duration,
		Bitrate:    tech.Bitrate,
		SampleRate: tech.SampleRate,
		Format:     tech.Format,
		FileSize:   fileSize,
		ModifiedAt: modifiedAt,
		HasCover:   false,
	}

	f, err := os.Open(fullPath)
	if err != nil {
		track.Query = cleanQuery(track.Title)
		return track
	}
	defer f.Close()

	m, err := tag.ReadFrom(f)
	if err == nil && m != nil {
		if rawTitle := strings.TrimSpace(m.Title()); rawTitle != "" {
			track.RawTitle = rawTitle
			cleanedTitle := cleanTitleString(rawTitle, fileName)
			if cleanedTitle != "" {
				track.Title = cleanedTitle
			}
		}
		if rawArtist := strings.TrimSpace(m.Artist()); rawArtist != "" {
			track.RawArtist = rawArtist
			cleanedArtist := cleanArtistString(rawArtist)
			if cleanedArtist != "" {
				track.Artist = cleanedArtist
				track.Artists = []string{cleanedArtist}
			}
		}
		if m.Album() != "" {
			track.Album = strings.TrimSpace(m.Album())
		}
		if m.AlbumArtist() != "" {
			track.AlbumArtist = strings.TrimSpace(m.AlbumArtist())
		}
		if m.Composer() != "" {
			track.Composer = strings.TrimSpace(m.Composer())
		}
		if m.Genre() != "" {
			track.Genre = strings.TrimSpace(m.Genre())
		}
		if m.Year() > 0 {
			track.Year = m.Year()
		}
		if tn, _ := m.Track(); tn > 0 {
			track.TrackNumber = tn
		}
		if dn, _ := m.Disc(); dn > 0 {
			track.DiscNumber = dn
		}
		if pic := m.Picture(); pic != nil && len(pic.Data) > 0 {
			track.HasCover = true
		}

		raw := m.Raw()
		if lyr := strings.TrimSpace(m.Lyrics()); lyr != "" {
			track.Lyrics = lyr
		} else if extraLyr := extractRawTagString(raw, "SYNCEDLYRICS", "TTML", "LYRICS", "UNSYNCEDLYRICS", "USLT", "SYLT"); extraLyr != "" {
			track.Lyrics = extraLyr
		}
		if rgt := extractRawTagString(raw, "REPLAYGAIN_TRACK_GAIN"); rgt != "" {
			track.ReplayGainTrack = rgt
		}
		if rga := extractRawTagString(raw, "REPLAYGAIN_ALBUM_GAIN"); rga != "" {
			track.ReplayGainAlbum = rga
		}
		if track.TrackNumber == 0 {
			if rawTrack := extractRawTagString(raw, "TRCK", "TRACKNUMBER", "trkn"); rawTrack != "" {
				parts := strings.Split(rawTrack, "/")
				if n, err := strconv.Atoi(strings.TrimSpace(parts[0])); err == nil && n > 0 {
					track.TrackNumber = n
				}
			}
		}
	}

	if track.Artist != "" {
		track.Query = cleanQuery(track.Title + " " + track.Artist)
	} else {
		track.Query = cleanQuery(track.Title)
	}
	return track
}

// GetTrackBuffer reads the local audio file bytes and MIME type for remote backup
func (a *App) GetTrackBuffer(filePath string) (TrackBuffer, error) {
	cleanPath := resolveLocalMediaPath(filePath)
	if cleanPath == "" {
		return TrackBuffer{}, errors.New("file path is required")
	}

	f, err := os.Open(cleanPath)
	if err != nil {
		return TrackBuffer{}, err
	}
	defer f.Close()

	data, err := io.ReadAll(f)
	if err != nil {
		return TrackBuffer{}, err
	}

	ext := filepath.Ext(cleanPath)
	contentType := mime.TypeByExtension(ext)
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	return TrackBuffer{
		Buffer:      data,
		ContentType: contentType,
		FileName:    filepath.Base(cleanPath),
	}, nil
}

var (
	extPattern         = regexp.MustCompile(`\.[a-zA-Z0-9]{2,5}$`)
	squareBracketNoise = regexp.MustCompile(`\[[^\]]*\]`)
	parenNoise         = regexp.MustCompile(`(?i)\(\s*(?:official\s*(?:music\s*)?(?:video|audio|visualizer|lyric\s*video)?|lyrics?|audio|visualizer|hd|hq|explicit|clean|feat\.?\b[^)]*|ft\.?\b[^)]*|featuring\b[^)]*|prod\.?\b[^)]*)\s*\)`)
)

func cleanArtistString(rawArtist string) string {
	trimmed := strings.TrimSpace(rawArtist)
	if trimmed == "" || unknownArtistNames[strings.ToLower(trimmed)] {
		return ""
	}
	normalized := strings.NewReplacer(",", " ", ";", " ").Replace(trimmed)
	cleaned := cleanTitleString(normalized, "")
	if unknownArtistNames[strings.ToLower(cleaned)] {
		return ""
	}
	return cleaned
}

func cleanTitleString(rawTitle string, fileName string) string {
	title := strings.TrimSpace(rawTitle)
	if (title == "" || strings.EqualFold(title, "<unknown>")) && fileName != "" {
		ext := filepath.Ext(fileName)
		base := strings.TrimSuffix(fileName, ext)
		base = strings.ReplaceAll(base, "%20", " ")
		base = strings.ReplaceAll(base, "_", " ")
		base = strings.ReplaceAll(base, "-", " ")
		title = base
	}

	if strings.Contains(title, "|") {
		beforePipe := strings.TrimSpace(strings.SplitN(title, "|", 2)[0])
		if beforePipe != "" {
			title = beforePipe
		} else {
			title = strings.ReplaceAll(title, "|", " ")
		}
	}

	title = squareBracketNoise.ReplaceAllString(title, " ")
	title = parenNoise.ReplaceAllString(title, " ")
	title = strings.ReplaceAll(title, "(", " ")
	title = strings.ReplaceAll(title, ")", " ")

	words := strings.Fields(title)
	var cleaned []string
	wordCount := len(words)

	for i, w := range words {
		lower := strings.ToLower(w)
		if junks[lower] {
			continue
		}
		if i == wordCount-1 && extPattern.MatchString(w) {
			continue
		}
		if i == wordCount-1 && strings.HasPrefix(w, "@") {
			continue
		}
		if strings.HasPrefix(w, "%") {
			continue
		}

		cleaned = append(cleaned, w)
	}

	return strings.TrimSpace(strings.Join(cleaned, " "))
}

func cleanQuery(str string) string {
	r := strings.NewReplacer(".", "", ",", "", ":", "")
	return strings.TrimSpace(r.Replace(str))
}
