package main

import (
	"embed"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/dhowden/tag"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
)

//go:embed all:frontend/dist
var assets embed.FS

func mediaHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path

		// Stream embedded cover artwork from audio file ID3 tag
		if path == "/cover" || path == "/cover/" {
			filePath := r.URL.Query().Get("path")
			if filePath == "" {
				http.NotFound(w, r)
				return
			}
			decoded, err := url.QueryUnescape(filePath)
			if err == nil {
				filePath = decoded
			}
			filePath = filepath.Clean(filePath)
			if !strings.HasPrefix(filePath, "/") {
				filePath = "/" + filePath
			}

			f, err := os.Open(filePath)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			defer f.Close()

			m, err := tag.ReadFrom(f)
			if err != nil || m == nil || m.Picture() == nil {
				http.NotFound(w, r)
				return
			}

			pic := m.Picture()
			w.Header().Set("Access-Control-Allow-Origin", "*")
			w.Header().Set("Content-Type", pic.MIMEType)
			w.Header().Set("Cache-Control", "public, max-age=604800")
			w.Write(pic.Data)
			return
		}

		if strings.HasPrefix(path, "/media/") || strings.HasPrefix(path, "/media") {
			relPath := strings.TrimPrefix(path, "/media")
			decoded, err := url.PathUnescape(relPath)
			if err != nil {
				http.Error(w, "Bad Request", http.StatusBadRequest)
				return
			}

			// Ensure absolute filesystem path
			filePath := filepath.Clean(decoded)
			if !strings.HasPrefix(filePath, "/") {
				filePath = "/" + filePath
			}

			info, err := os.Stat(filePath)
			if err != nil || info.IsDir() {
				http.NotFound(w, r)
				return
			}

			// Set audio headers & serve with range request support for seeking
			w.Header().Set("Access-Control-Allow-Origin", "*")
			http.ServeFile(w, r, filePath)
			return
		}

		http.NotFound(w, r)
	})
}

func main() {
	app := NewApp()

	err := wails.Run(&options.App{
		Title:             "Vibes",
		Width:             1400,
		Height:            900,
		MinWidth:          380,
		MinHeight:         700,
		Frameless:         true,
		BackgroundColour:  &options.RGBA{R: 5, G: 5, B: 5, A: 255},
		AssetServer: &assetserver.Options{
			Assets:  assets,
			Handler: mediaHandler(),
		},
		OnStartup:        app.startup,
		Bind: []interface{}{
			app,
		},
		Linux: &linux.Options{
			WindowIsTranslucent: false,
			WebviewGpuPolicy:    linux.WebviewGpuPolicyAlways,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
