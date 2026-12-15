package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"io"
	"net/http"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

type HttpRequestPayload struct {
	Method  string            `json:"method"`
	URL     string            `json:"url"`
	Headers map[string]string `json:"headers"`
	Body    string            `json:"body"`
}

type HttpResponsePayload struct {
	Status     int               `json:"status"`
	OK         bool              `json:"ok"`
	Body       string            `json:"body"`
	Headers    map[string]string `json:"headers"`
	Error      string            `json:"error"`
}

type ArtworkDataPayload struct {
	Base64   string `json:"base64"`
	MimeType string `json:"mimeType"`
}

type DeviceCapabilities struct {
	OS              string     `json:"os"`
	Arch            string     `json:"arch"`
	NumCPU          int        `json:"num_cpu"`
	FFmpegAvailable bool       `json:"ffmpeg_available"`
	FFprobeAvailable bool      `json:"ffprobe_available"`
	FFmpegVersion   string     `json:"ffmpeg_version"`
	MediaServerPort int        `json:"media_server_port"`
	CacheStats      CacheStats `json:"cache_stats"`
	NativeFormats   []string   `json:"native_formats"`
	TranscodeFormats []string  `json:"transcode_formats"`
}

var sharedBackendHTTPClient = &http.Client{
	Timeout: 60 * time.Second,
}

func executeHttpRequest(payload HttpRequestPayload) HttpResponsePayload {
	method := strings.ToUpper(strings.TrimSpace(payload.Method))
	if method == "" {
		method = http.MethodGet
	}
	target := strings.TrimSpace(payload.URL)
	if !strings.HasPrefix(target, "http://") && !strings.HasPrefix(target, "https://") {
		return HttpResponsePayload{Status: 0, OK: false, Error: "Only http/https URLs are supported"}
	}

	var bodyReader io.Reader
	if payload.Body != "" {
		bodyReader = bytes.NewBufferString(payload.Body)
	}

	req, err := http.NewRequest(method, target, bodyReader)
	if err != nil {
		return HttpResponsePayload{Status: 0, OK: false, Error: err.Error()}
	}
	for k, v := range payload.Headers {
		req.Header.Set(k, v)
	}
	if req.Header.Get("User-Agent") == "" {
		req.Header.Set("User-Agent", "VibesPlayerDesktop/2.1.2")
	}

	resp, err := sharedBackendHTTPClient.Do(req)
	if err != nil {
		return HttpResponsePayload{Status: 0, OK: false, Error: err.Error()}
	}
	defer resp.Body.Close()

	limited, err := io.ReadAll(io.LimitReader(resp.Body, 16*1024*1024))
	if err != nil {
		return HttpResponsePayload{Status: resp.StatusCode, OK: false, Error: err.Error()}
	}

	respHeaders := make(map[string]string)
	for k, vals := range resp.Header {
		if len(vals) > 0 {
			respHeaders[strings.ToLower(k)] = vals[0]
		}
	}

	return HttpResponsePayload{
		Status:  resp.StatusCode,
		OK:      resp.StatusCode >= 200 && resp.StatusCode < 300,
		Body:    string(limited),
		Headers: respHeaders,
	}
}

func fetchRemoteImageBase64(target string) (ArtworkDataPayload, error) {
	req, err := http.NewRequest(http.MethodGet, strings.TrimSpace(target), nil)
	if err != nil {
		return ArtworkDataPayload{}, err
	}
	resp, err := sharedBackendHTTPClient.Do(req)
	if err != nil {
		return ArtworkDataPayload{}, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 10*1024*1024))
	if err != nil {
		return ArtworkDataPayload{}, err
	}
	ct := resp.Header.Get("Content-Type")
	if ct == "" {
		ct = "image/jpeg"
	}
	return ArtworkDataPayload{
		Base64:   base64.StdEncoding.EncodeToString(data),
		MimeType: ct,
	}, nil
}

func detectDeviceCapabilities(cache *mediaCacheManager) DeviceCapabilities {
	ffmpegPath, ffmpegErr := exec.LookPath("ffmpeg")
	_, ffprobeErr := exec.LookPath("ffprobe")
	ffmpegVer := ""
	if ffmpegErr == nil && ffmpegPath != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if out, err := exec.CommandContext(ctx, ffmpegPath, "-version").Output(); err == nil {
			lines := strings.Split(string(out), "\n")
			if len(lines) > 0 {
				ffmpegVer = strings.TrimSpace(lines[0])
			}
		}
	}

	return DeviceCapabilities{
		OS:               runtime.GOOS,
		Arch:             runtime.GOARCH,
		NumCPU:           runtime.NumCPU(),
		FFmpegAvailable:  ffmpegErr == nil,
		FFprobeAvailable: ffprobeErr == nil,
		FFmpegVersion:    ffmpegVer,
		MediaServerPort:  MediaServerPort,
		CacheStats:       cache.stats(),
		NativeFormats:    []string{"mp3", "m4a", "aac", "wav", "flac", "ogg", "opus"},
		TranscodeFormats: []string{"alac", "wma", "aiff", "ape", "wv", "ac3"},
	}
}
