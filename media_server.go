package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/dhowden/tag"
)

const MediaServerPort = 38900

type CacheStats struct {
	StreamCacheBytes    int64  `json:"stream_cache_bytes"`
	StreamCacheCount    int    `json:"stream_cache_count"`
	TranscodeCacheBytes int64  `json:"transcode_cache_bytes"`
	CacheDir            string `json:"cache_dir"`
	LimitMb             int    `json:"limit_mb"`
}

type streamCacheMeta struct {
	ID          string `json:"id"`
	ContentType string `json:"content_type"`
	Size        int64  `json:"size"`
	CachedAt    int64  `json:"cached_at"`
	LastAccess  int64  `json:"last_access"`
}

type mediaCacheManager struct {
	baseDir         string
	streamsDir      string
	transcodeDir    string
	limitBytes      atomic.Int64
	mu              sync.Mutex
	inFlightStreams map[string]bool
	transcodeLocks  map[string]*sync.Mutex
	httpClient      *http.Client
}

var defaultMediaCache = newMediaCacheManager("")

func newMediaCacheManager(overrideBaseDir string) *mediaCacheManager {
	base := overrideBaseDir
	if base == "" {
		if uc, err := os.UserCacheDir(); err == nil && uc != "" {
			base = filepath.Join(uc, "vibes-player")
		} else {
			base = filepath.Join(os.TempDir(), "vibes-player")
		}
	}
	streamsDir := filepath.Join(base, "streams")
	transcodeDir := filepath.Join(base, "transcode")
	_ = os.MkdirAll(streamsDir, 0o755)
	_ = os.MkdirAll(transcodeDir, 0o755)

	mgr := &mediaCacheManager{
		baseDir:         base,
		streamsDir:      streamsDir,
		transcodeDir:    transcodeDir,
		inFlightStreams: make(map[string]bool),
		transcodeLocks:  make(map[string]*sync.Mutex),
		httpClient: &http.Client{
			Timeout: 10 * time.Minute,
		},
	}
	mgr.limitBytes.Store(500 * 1024 * 1024) // 500 MB default
	return mgr
}

// resolveLocalMediaPath cleans OS file paths passed via URL path, /media prefix, file:// URI, or query parameters
// safely on POSIX and Windows alike.
func resolveLocalMediaPath(raw string) string {
	cleaned := strings.TrimSpace(raw)
	if cleaned == "" {
		return ""
	}
	if decoded, err := url.QueryUnescape(cleaned); err == nil {
		cleaned = decoded
	} else if unescaped, err := url.PathUnescape(cleaned); err == nil {
		cleaned = unescaped
	}

	cleaned = strings.TrimPrefix(cleaned, "file://")
	cleaned = strings.TrimPrefix(cleaned, "/media")

	// Strip leading slash before Windows drive letter (e.g. "/C:/Music/song.mp3" -> "C:/Music/song.mp3")
	if len(cleaned) >= 3 && cleaned[0] == '/' && ((cleaned[1] >= 'A' && cleaned[1] <= 'Z') || (cleaned[1] >= 'a' && cleaned[1] <= 'z')) && cleaned[2] == ':' {
		cleaned = cleaned[1:]
	}

	cleaned = filepath.Clean(cleaned)
	isWindowsDrive := len(cleaned) >= 2 && ((cleaned[0] >= 'A' && cleaned[0] <= 'Z') || (cleaned[0] >= 'a' && cleaned[0] <= 'z')) && cleaned[1] == ':'
	if !isWindowsDrive && !filepath.IsAbs(cleaned) {
		cleaned = "/" + strings.TrimLeft(cleaned, "/")
	}
	return cleaned
}

func sanitizeStreamKey(id string, upstreamURL string) string {
	src := strings.TrimSpace(id)
	if src == "" {
		src = upstreamURL
	}
	h := sha256.Sum256([]byte(src))
	return hex.EncodeToString(h[:16])
}

func (m *mediaCacheManager) streamPaths(key string) (audioPath string, metaPath string) {
	return filepath.Join(m.streamsDir, key+".audio"), filepath.Join(m.streamsDir, key+".meta.json")
}

func (m *mediaCacheManager) getCachedStream(key string) (audioPath string, meta streamCacheMeta, ok bool) {
	audioPath, metaPath := m.streamPaths(key)
	info, err := os.Stat(audioPath)
	if err != nil || info.IsDir() || info.Size() == 0 {
		return "", streamCacheMeta{}, false
	}
	rawMeta, err := os.ReadFile(metaPath)
	if err == nil {
		_ = json.Unmarshal(rawMeta, &meta)
	}
	if meta.Size <= 0 {
		meta.Size = info.Size()
	}
	// Update last access asynchronously on hit
	now := time.Now().UnixMilli()
	meta.LastAccess = now
	if rawUpdated, err := json.Marshal(meta); err == nil {
		_ = os.WriteFile(metaPath, rawUpdated, 0o644)
	}
	return audioPath, meta, true
}

func (m *mediaCacheManager) commitCachedStream(key string, id string, tmpPath string, contentType string, size int64) error {
	audioPath, metaPath := m.streamPaths(key)
	if err := os.Rename(tmpPath, audioPath); err != nil {
		return err
	}
	now := time.Now().UnixMilli()
	meta := streamCacheMeta{
		ID:          id,
		ContentType: contentType,
		Size:        size,
		CachedAt:    now,
		LastAccess:  now,
	}
	if raw, err := json.Marshal(meta); err == nil {
		_ = os.WriteFile(metaPath, raw, 0o644)
	}
	m.evictIfNeeded()
	return nil
}

func (m *mediaCacheManager) evictIfNeeded() {
	limit := m.limitBytes.Load()
	if limit <= 0 {
		return
	}

	entries, err := os.ReadDir(m.streamsDir)
	if err != nil {
		return
	}

	type cacheItem struct {
		key        string
		size       int64
		lastAccess int64
	}
	var items []cacheItem
	var totalBytes int64

	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".audio") {
			continue
		}
		key := strings.TrimSuffix(e.Name(), ".audio")
		audioPath, metaPath := m.streamPaths(key)
		info, err := e.Info()
		if err != nil {
			continue
		}
		sz := info.Size()
		access := info.ModTime().UnixMilli()
		if raw, err := os.ReadFile(metaPath); err == nil {
			var meta streamCacheMeta
			if json.Unmarshal(raw, &meta) == nil && meta.LastAccess > 0 {
				access = meta.LastAccess
			}
		}
		totalBytes += sz
		items = append(items, cacheItem{key: key, size: sz, lastAccess: access})
		_ = audioPath
	}

	if totalBytes <= limit {
		return
	}

	sort.Slice(items, func(i, j int) bool {
		return items[i].lastAccess < items[j].lastAccess
	})

	for _, it := range items {
		if totalBytes <= limit {
			break
		}
		audioPath, metaPath := m.streamPaths(it.key)
		_ = os.Remove(audioPath)
		_ = os.Remove(metaPath)
		totalBytes -= it.size
	}
}

func (m *mediaCacheManager) stats() CacheStats {
	var streamBytes, transcodeBytes int64
	var streamCount int

	if entries, err := os.ReadDir(m.streamsDir); err == nil {
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(e.Name(), ".audio") {
				continue
			}
			if info, err := e.Info(); err == nil {
				streamBytes += info.Size()
				streamCount++
			}
		}
	}
	if entries, err := os.ReadDir(m.transcodeDir); err == nil {
		for _, e := range entries {
			if e.IsDir() {
				continue
			}
			if info, err := e.Info(); err == nil {
				transcodeBytes += info.Size()
			}
		}
	}

	return CacheStats{
		StreamCacheBytes:    streamBytes,
		StreamCacheCount:    streamCount,
		TranscodeCacheBytes: transcodeBytes,
		CacheDir:            m.baseDir,
		LimitMb:             int(m.limitBytes.Load() / (1024 * 1024)),
	}
}

func (m *mediaCacheManager) cachedStreamIDs() []string {
	entries, err := os.ReadDir(m.streamsDir)
	if err != nil {
		return []string{}
	}
	ids := make([]string, 0)
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".meta.json") {
			continue
		}
		raw, err := os.ReadFile(filepath.Join(m.streamsDir, e.Name()))
		if err != nil {
			continue
		}
		var meta streamCacheMeta
		if json.Unmarshal(raw, &meta) == nil && meta.ID != "" {
			audioPath, _ := m.streamPaths(strings.TrimSuffix(e.Name(), ".meta.json"))
			if st, err := os.Stat(audioPath); err == nil && st.Size() > 0 {
				ids = append(ids, meta.ID)
			}
		}
	}
	return ids
}

func (m *mediaCacheManager) clearAll() error {
	for _, dir := range []string{m.streamsDir, m.transcodeDir} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, e := range entries {
			_ = os.RemoveAll(filepath.Join(dir, e.Name()))
		}
	}
	return nil
}

func (m *mediaCacheManager) getOrTranscodeFile(srcPath string, modUnix int64, target string) (string, error) {
	bin, err := exec.LookPath("ffmpeg")
	if err != nil {
		return "", fmt.Errorf("ffmpeg is not installed on this system")
	}

	targetExt := ".mp3"
	codecArgs := []string{"-codec:a", "libmp3lame", "-q:a", "0"}
	if target == "wav" {
		targetExt = ".wav"
		codecArgs = []string{"-codec:a", "pcm_s16le"}
	}

	sum := sha256.Sum256([]byte(fmt.Sprintf("%s|%d|%s", srcPath, modUnix, targetExt)))
	destPath := filepath.Join(m.transcodeDir, hex.EncodeToString(sum[:16])+targetExt)

	m.mu.Lock()
	lk, exists := m.transcodeLocks[destPath]
	if !exists {
		lk = &sync.Mutex{}
		m.transcodeLocks[destPath] = lk
	}
	m.mu.Unlock()

	lk.Lock()
	defer lk.Unlock()

	if st, err := os.Stat(destPath); err == nil && st.Size() > 0 {
		return destPath, nil
	}

	tmpPath := destPath + ".tmp" + targetExt
	_ = os.Remove(tmpPath)

	args := append([]string{"-y", "-v", "error", "-i", srcPath, "-vn"}, codecArgs...)
	args = append(args, tmpPath)

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	if out, err := exec.CommandContext(ctx, bin, args...).CombinedOutput(); err != nil {
		_ = os.Remove(tmpPath)
		// Fallback to wav if libmp3lame failed or is missing in minimal ffmpeg builds
		if targetExt == ".mp3" {
			return m.getOrTranscodeFile(srcPath, modUnix, "wav")
		}
		return "", fmt.Errorf("ffmpeg transcode failed: %w (%s)", err, strings.TrimSpace(string(out)))
	}

	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	return destPath, nil
}

func (m *mediaCacheManager) ensureStreamCachedAsync(key string, trackID string, upstreamURL string) {
	m.mu.Lock()
	if m.inFlightStreams[key] {
		m.mu.Unlock()
		return
	}
	m.inFlightStreams[key] = true
	m.mu.Unlock()

	go func() {
		defer func() {
			m.mu.Lock()
			delete(m.inFlightStreams, key)
			m.mu.Unlock()
		}()

		if _, _, ok := m.getCachedStream(key); ok {
			return
		}

		req, err := http.NewRequest(http.MethodGet, upstreamURL, nil)
		if err != nil {
			return
		}
		resp, err := m.httpClient.Do(req)
		if err != nil {
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return
		}

		tmpPath := filepath.Join(m.streamsDir, fmt.Sprintf("%s.%d.tmp", key, time.Now().UnixNano()))
		tmpFile, err := os.Create(tmpPath)
		if err != nil {
			return
		}

		written, copyErr := io.Copy(tmpFile, resp.Body)
		closeErr := tmpFile.Close()
		if copyErr != nil || closeErr != nil || written <= 0 || (resp.ContentLength > 0 && written != resp.ContentLength) {
			_ = os.Remove(tmpPath)
			return
		}

		ct := resp.Header.Get("Content-Type")
		if ct == "" {
			ct = "audio/mpeg"
		}
		if err := m.commitCachedStream(key, trackID, tmpPath, ct, written); err != nil {
			_ = os.Remove(tmpPath)
		}
	}()
}

func setCorsHeaders(w http.ResponseWriter, r *http.Request) {
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	if origin != "" {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Vary", "Origin")
	} else {
		w.Header().Set("Access-Control-Allow-Origin", "*")
	}
	w.Header().Set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "*")
	w.Header().Set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Content-Type, Accept-Ranges")
}

func handleCoverRequest(w http.ResponseWriter, r *http.Request) {
	setCorsHeaders(w, r)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	filePath := resolveLocalMediaPath(r.URL.Query().Get("path"))
	if filePath == "" {
		http.NotFound(w, r)
		return
	}

	f, err := os.Open(filePath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()

	m, err := tag.ReadFrom(f)
	if err != nil || m == nil || m.Picture() == nil || len(m.Picture().Data) == 0 {
		http.NotFound(w, r)
		return
	}

	pic := m.Picture()
	mimeType := pic.MIMEType
	if mimeType == "" {
		mimeType = "image/jpeg"
	}
	w.Header().Set("Content-Type", mimeType)
	w.Header().Set("Cache-Control", "public, max-age=604800")
	_, _ = w.Write(pic.Data)
}

func handleLocalMediaRequest(cache *mediaCacheManager, w http.ResponseWriter, r *http.Request) {
	setCorsHeaders(w, r)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	rawParam := r.URL.Query().Get("path")
	if rawParam == "" {
		rawParam = strings.TrimPrefix(r.URL.Path, "/media")
	}
	filePath := resolveLocalMediaPath(rawParam)
	if filePath == "" {
		http.NotFound(w, r)
		return
	}

	info, err := os.Stat(filePath)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	if transcode := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("transcode"))); transcode == "mp3" || transcode == "wav" {
		transcodedPath, err := cache.getOrTranscodeFile(filePath, info.ModTime().UnixNano(), transcode)
		if err == nil {
			http.ServeFile(w, r, transcodedPath)
			return
		}
	}

	http.ServeFile(w, r, filePath)
}

func handleStreamRequest(cache *mediaCacheManager, w http.ResponseWriter, r *http.Request) {
	setCorsHeaders(w, r)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	upstreamURL := strings.TrimSpace(r.URL.Query().Get("url"))
	trackID := strings.TrimSpace(r.URL.Query().Get("id"))
	if upstreamURL == "" || (!strings.HasPrefix(upstreamURL, "http://") && !strings.HasPrefix(upstreamURL, "https://")) {
		http.Error(w, "invalid stream url", http.StatusBadRequest)
		return
	}

	key := sanitizeStreamKey(trackID, upstreamURL)
	if cachedPath, meta, ok := cache.getCachedStream(key); ok {
		if meta.ContentType != "" {
			w.Header().Set("Content-Type", meta.ContentType)
		}
		w.Header().Set("X-Vibes-Cache", "HIT")
		http.ServeFile(w, r, cachedPath)
		return
	}

	reqRange := strings.TrimSpace(r.Header.Get("Range"))
	isFullFromZero := reqRange == "" || strings.EqualFold(reqRange, "bytes=0-")

	upstreamReq, err := http.NewRequestWithContext(r.Context(), r.Method, upstreamURL, nil)
	if err != nil {
		http.Error(w, "bad upstream request", http.StatusBadGateway)
		return
	}
	if reqRange != "" {
		upstreamReq.Header.Set("Range", reqRange)
	}

	resp, err := cache.httpClient.Do(upstreamReq)
	if err != nil {
		http.Error(w, "upstream stream unreachable", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()

	// Copy response headers
	for _, hdr := range []string{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag"} {
		if val := resp.Header.Get(hdr); val != "" {
			w.Header().Set(hdr, val)
		}
	}
	w.Header().Set("X-Vibes-Cache", "MISS")

	if resp.StatusCode < 200 || resp.StatusCode >= 300 || r.Method == http.MethodHead {
		w.WriteHeader(resp.StatusCode)
		return
	}

	// Only inline-save single-pass when receiving from byte 0 to complete EOF without mid-file seeks
	canInlineCache := isFullFromZero &&
		(resp.StatusCode == http.StatusOK || (resp.StatusCode == http.StatusPartialContent && isFullContentRange(resp.Header.Get("Content-Range"), resp.ContentLength)))

	if !canInlineCache {
		// Still cache the full track in background so future plays and seeks stay local
		cache.ensureStreamCachedAsync(key, trackID, upstreamURL)
		w.WriteHeader(resp.StatusCode)
		_, _ = io.Copy(w, resp.Body)
		return
	}

	tmpPath := filepath.Join(cache.streamsDir, fmt.Sprintf("%s.%d.tmp", key, time.Now().UnixNano()))
	tmpFile, err := os.Create(tmpPath)
	if err != nil {
		w.WriteHeader(resp.StatusCode)
		_, _ = io.Copy(w, resp.Body)
		return
	}

	w.WriteHeader(resp.StatusCode)
	mw := io.MultiWriter(w, tmpFile)
	written, copyErr := io.Copy(mw, resp.Body)
	closeErr := tmpFile.Close()

	expectedLen := resp.ContentLength
	complete := copyErr == nil && closeErr == nil && written > 0 && (expectedLen <= 0 || written == expectedLen)
	if complete {
		ct := resp.Header.Get("Content-Type")
		if ct == "" {
			ct = "audio/mpeg"
		}
		if err := cache.commitCachedStream(key, trackID, tmpPath, ct, written); err != nil {
			_ = os.Remove(tmpPath)
		}
	} else {
		_ = os.Remove(tmpPath)
	}
}

func isFullContentRange(contentRange string, contentLength int64) bool {
	// Expected e.g. "bytes 0-12345/12346"
	if !strings.HasPrefix(contentRange, "bytes 0-") {
		return false
	}
	parts := strings.Split(strings.TrimPrefix(contentRange, "bytes 0-"), "/")
	if len(parts) != 2 {
		return false
	}
	endByte, err1 := strconv.ParseInt(strings.TrimSpace(parts[0]), 10, 64)
	totalLen, err2 := strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
	if err1 != nil || err2 != nil || totalLen <= 0 {
		return false
	}
	return endByte+1 == totalLen && (contentLength <= 0 || contentLength == totalLen)
}

func handleProxyImageRequest(cache *mediaCacheManager, w http.ResponseWriter, r *http.Request) {
	setCorsHeaders(w, r)
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	target := strings.TrimSpace(r.URL.Query().Get("url"))
	if target == "" || (!strings.HasPrefix(target, "http://") && !strings.HasPrefix(target, "https://")) {
		http.Error(w, "invalid image url", http.StatusBadRequest)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, target, nil)
	if err != nil {
		http.Error(w, "bad url", http.StatusBadRequest)
		return
	}
	resp, err := cache.httpClient.Do(req)
	if err != nil {
		http.Error(w, "upstream image unreachable", http.StatusBadGateway)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		w.WriteHeader(resp.StatusCode)
		return
	}
	ct := resp.Header.Get("Content-Type")
	if ct == "" {
		ct = "image/jpeg"
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("Cache-Control", "public, max-age=604800")
	_, _ = io.Copy(w, resp.Body)
}

func buildMediaMux(cache *mediaCacheManager) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/cover", handleCoverRequest)
	mux.HandleFunc("/cover/", handleCoverRequest)
	mux.HandleFunc("/media", func(w http.ResponseWriter, r *http.Request) {
		handleLocalMediaRequest(cache, w, r)
	})
	mux.HandleFunc("/media/", func(w http.ResponseWriter, r *http.Request) {
		handleLocalMediaRequest(cache, w, r)
	})
	mux.HandleFunc("/stream", func(w http.ResponseWriter, r *http.Request) {
		handleStreamRequest(cache, w, r)
	})
	mux.HandleFunc("/proxy-image", func(w http.ResponseWriter, r *http.Request) {
		handleProxyImageRequest(cache, w, r)
	})
	return mux
}

func mediaHandler() http.Handler {
	return buildMediaMux(defaultMediaCache)
}

func startLocalMediaServer() {
	server := &http.Server{
		Addr:    fmt.Sprintf("127.0.0.1:%d", MediaServerPort),
		Handler: buildMediaMux(defaultMediaCache),
	}
	_ = server.ListenAndServe()
}
