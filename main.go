package main

import (
	"embed"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	go startLocalMediaServer()

	app := NewApp()

	err := wails.Run(&options.App{
		Title:            "Vibes Player",
		Width:            1360,
		Height:           880,
		MinWidth:         390,
		MinHeight:        680,
		Frameless:        true,
		BackgroundColour: &options.RGBA{R: 30, G: 18, B: 52, A: 255},
		AssetServer: &assetserver.Options{
			Assets:  assets,
			Handler: mediaHandler(),
		},
		OnStartup:     app.startup,
		OnBeforeClose: app.beforeClose,
		OnShutdown:    app.shutdown,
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
