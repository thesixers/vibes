package main

import (
	"context"
	"io"
	"mime"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"

	"github.com/dhowden/tag"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App struct
type App struct {
	ctx context.Context
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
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
	if a.ctx != nil {
		runtime.Quit(a.ctx)
	}
}

// Track represents a music track in the library
type Track struct {
	Artists  []string `json:"artists"`
	Artist   string   `json:"artist"`
	Title    string   `json:"title"`
	Album    string   `json:"album"`
	Path     string   `json:"path"`
	Filename string   `json:"filename"`
	Duration float64  `json:"duration"`
	HasCover bool     `json:"has_cover"`
	Query    string   `json:"query"`
}

// TrackBuffer represents the raw audio file payload for backups
type TrackBuffer struct {
	Buffer      []byte `json:"buffer"`
	ContentType string `json:"contentType"`
	FileName    string `json:"fileName"`
}

var junks = []string{
	"ft.", "feat.", "feat", "ft", "prod.", "via:", "prod:", "via", "prod",
	"-", "9jaflaver.com", "x", "&", "tooxclusive.com", "krizbeatz",
}

var supportedAudioExts = map[string]bool{
	".mp3":  true,
	".m4a":  true,
	".flac": true,
	".ogg":  true,
	".wav":  true,
	".aac":  true,
	".opus": true,
}

// LoadMusicLibrary scans the user's OS Music folder concurrently and extracts metadata
func (a *App) LoadMusicLibrary() ([]Track, error) {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return nil, err
	}

	musicPath := filepath.Join(homeDir, "Music")
	if _, err := os.Stat(musicPath); os.IsNotExist(err) {
		return []Track{}, nil
	}

	var audioFiles []string
	_ = filepath.WalkDir(musicPath, func(path string, d os.DirEntry, walkErr error) error {
		if walkErr != nil || d == nil {
			return nil
		}
		if d.IsDir() {
			if strings.HasPrefix(d.Name(), ".") && path != musicPath {
				return filepath.SkipDir
			}
			return nil
		}
		ext := strings.ToLower(filepath.Ext(d.Name()))
		if supportedAudioExts[ext] {
			audioFiles = append(audioFiles, path)
		}
		return nil
	})

	resultsChan := make(chan Track, len(audioFiles))
	var wg sync.WaitGroup

	// Worker pool for concurrent ID3 tag extraction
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

	var tracks []Track
	for t := range resultsChan {
		tracks = append(tracks, t)
	}

	return tracks, nil
}

func parseAudioTrack(fullPath string) Track {
	fileName := filepath.Base(fullPath)
	fileTitle := cleanTitleString("", fileName)

	track := Track{
		Path:     "/media" + fullPath,
		Filename: fileTitle,
		Title:    fileTitle,
		Artist:   "Unknown Artist",
		Album:    "Unknown Album",
		Artists:  []string{},
		Duration: 0,
		HasCover: false,
	}

	f, err := os.Open(fullPath)
	if err != nil {
		track.Query = cleanQuery(track.Title + " " + track.Artist)
		return track
	}
	defer f.Close()

	m, err := tag.ReadFrom(f)
	if err == nil && m != nil {
		if m.Title() != "" {
			track.Title = cleanTitleString(m.Title(), fileName)
		}
		if m.Artist() != "" {
			track.Artist = cleanTitleString(m.Artist(), "")
			track.Artists = []string{track.Artist}
		}
		if m.Album() != "" {
			track.Album = m.Album()
		}
		if m.Picture() != nil && len(m.Picture().Data) > 0 {
			track.HasCover = true
		}
	}

	track.Query = cleanQuery(track.Title + " " + track.Artist)
	return track
}

// GetTrackBuffer reads the local audio file bytes and MIME type for remote backup
func (a *App) GetTrackBuffer(filePath string) (TrackBuffer, error) {
	// Strip URL prefixes like "file://" or "/media"
	cleanPath := filePath
	cleanPath = strings.TrimPrefix(cleanPath, "file://")
	cleanPath = strings.TrimPrefix(cleanPath, "/media")

	cleanPath = filepath.Clean(cleanPath)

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

var extPattern = regexp.MustCompile(`\.[a-zA-Z0-9]+$`)

func cleanTitleString(rawTitle string, fileName string) string {
	title := rawTitle
	if title == "" && fileName != "" {
		ext := filepath.Ext(fileName)
		base := strings.TrimSuffix(fileName, ext)
		base = strings.ReplaceAll(base, "_", " ")
		base = strings.ReplaceAll(base, "-", " ")
		base = strings.ReplaceAll(base, "%20", " ")
		title = base
	}

	title = strings.ReplaceAll(title, "(", "")
	title = strings.ReplaceAll(title, ")", "")
	if strings.Contains(title, "|") {
		parts := strings.Split(title, "|")
		title = parts[0]
	}

	words := strings.Fields(title)
	var cleaned []string
	wordCount := len(words)

	for i, w := range words {
		lower := strings.ToLower(w)
		isJunk := false
		for _, j := range junks {
			if lower == j {
				isJunk = true
				break
			}
		}
		if isJunk {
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
