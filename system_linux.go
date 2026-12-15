//go:build linux

package main

import (
	"context"
	"sync"

	"github.com/godbus/dbus/v5"
	"github.com/godbus/dbus/v5/introspect"
	"github.com/godbus/dbus/v5/prop"
	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	mprisBusName    = "org.mpris.MediaPlayer2.VibesPlayer"
	mprisObjectPath = "/org/mpris/MediaPlayer2"
)

type NowPlayingSystemState struct {
	Title      string  `json:"title"`
	Artist     string  `json:"artist"`
	Album      string  `json:"album"`
	ArtURL     string  `json:"artUrl"`
	TrackID    string  `json:"trackId"`
	DurationMs int64   `json:"durationMs"`
	PositionMs int64   `json:"positionMs"`
	IsPlaying  bool    `json:"isPlaying"`
	Rate       float64 `json:"rate"`
	CanGoNext  bool    `json:"canGoNext"`
	CanGoPrev  bool    `json:"canGoPrev"`
}

type systemIntegration struct {
	mu             sync.Mutex
	ctx            context.Context
	conn           *dbus.Conn
	props          *prop.Properties
	inhibitCookie  uint32
	hasInhibit     bool
}

func newSystemIntegration() *systemIntegration {
	return &systemIntegration{}
}

type mprisRoot struct {
	sys *systemIntegration
}

func (m *mprisRoot) Raise() *dbus.Error {
	if m.sys.ctx != nil {
		wailsRuntime.WindowShow(m.sys.ctx)
		wailsRuntime.WindowUnminimise(m.sys.ctx)
	}
	return nil
}

func (m *mprisRoot) Quit() *dbus.Error {
	if m.sys.ctx != nil {
		wailsRuntime.Quit(m.sys.ctx)
	}
	return nil
}

type mprisPlayer struct {
	sys *systemIntegration
}

func (p *mprisPlayer) emitCmd(cmd string, payload interface{}) {
	if p.sys.ctx != nil {
		wailsRuntime.EventsEmit(p.sys.ctx, "mpris:command", map[string]interface{}{
			"command": cmd,
			"payload": payload,
		})
	}
}

func (p *mprisPlayer) Next() *dbus.Error                         { p.emitCmd("next", nil); return nil }
func (p *mprisPlayer) Previous() *dbus.Error                     { p.emitCmd("previous", nil); return nil }
func (p *mprisPlayer) Pause() *dbus.Error                        { p.emitCmd("pause", nil); return nil }
func (p *mprisPlayer) PlayPause() *dbus.Error                    { p.emitCmd("playPause", nil); return nil }
func (p *mprisPlayer) Stop() *dbus.Error                         { p.emitCmd("stop", nil); return nil }
func (p *mprisPlayer) Play() *dbus.Error                         { p.emitCmd("play", nil); return nil }
func (p *mprisPlayer) MprisSeek(offsetUs int64) *dbus.Error      { p.emitCmd("seekByMs", offsetUs/1000); return nil }
func (p *mprisPlayer) SetPosition(_ dbus.ObjectPath, posUs int64) *dbus.Error {
	p.emitCmd("seekToMs", posUs/1000)
	return nil
}
func (p *mprisPlayer) OpenUri(uri string) *dbus.Error {
	p.emitCmd("openUri", uri)
	return nil
}

func (s *systemIntegration) init(ctx context.Context) {
	s.mu.Lock()
	s.ctx = ctx
	s.mu.Unlock()

	conn, err := dbus.SessionBus()
	if err != nil {
		return
	}
	reply, err := conn.RequestName(mprisBusName, dbus.NameFlagDoNotQueue)
	if err != nil || reply != dbus.RequestNameReplyPrimaryOwner {
		_ = conn.Close()
		return
	}

	root := &mprisRoot{sys: s}
	player := &mprisPlayer{sys: s}
	_ = conn.Export(root, mprisObjectPath, "org.mpris.MediaPlayer2")
	_ = conn.ExportWithMap(player, map[string]string{"MprisSeek": "Seek"}, mprisObjectPath, "org.mpris.MediaPlayer2.Player")

	propsSpec := prop.Map{
		"org.mpris.MediaPlayer2": {
			"CanQuit":             {Value: true, Writable: false, Emit: prop.EmitTrue},
			"CanRaise":            {Value: true, Writable: false, Emit: prop.EmitTrue},
			"HasTrackList":        {Value: false, Writable: false, Emit: prop.EmitTrue},
			"Identity":            {Value: "Vibes Player", Writable: false, Emit: prop.EmitTrue},
			"DesktopEntry":        {Value: "vibes", Writable: false, Emit: prop.EmitTrue},
			"SupportedUriSchemes": {Value: []string{"file", "http", "https"}, Writable: false, Emit: prop.EmitConst},
			"SupportedMimeTypes":  {Value: []string{"audio/mpeg", "audio/flac", "audio/mp4", "audio/ogg", "audio/wav"}, Writable: false, Emit: prop.EmitConst},
		},
		"org.mpris.MediaPlayer2.Player": {
			"PlaybackStatus": {Value: "Stopped", Writable: false, Emit: prop.EmitTrue},
			"LoopStatus":     {Value: "None", Writable: false, Emit: prop.EmitTrue},
			"Rate":           {Value: 1.0, Writable: false, Emit: prop.EmitTrue},
			"Shuffle":        {Value: false, Writable: false, Emit: prop.EmitTrue},
			"Metadata":       {Value: map[string]dbus.Variant{}, Writable: false, Emit: prop.EmitTrue},
			"Volume":         {Value: 1.0, Writable: false, Emit: prop.EmitTrue},
			"Position":       {Value: int64(0), Writable: false, Emit: prop.EmitFalse},
			"MinimumRate":    {Value: 0.5, Writable: false, Emit: prop.EmitConst},
			"MaximumRate":    {Value: 2.0, Writable: false, Emit: prop.EmitConst},
			"CanGoNext":      {Value: true, Writable: false, Emit: prop.EmitTrue},
			"CanGoPrevious":  {Value: true, Writable: false, Emit: prop.EmitTrue},
			"CanPlay":        {Value: true, Writable: false, Emit: prop.EmitTrue},
			"CanPause":       {Value: true, Writable: false, Emit: prop.EmitTrue},
			"CanSeek":        {Value: true, Writable: false, Emit: prop.EmitTrue},
			"CanControl":     {Value: true, Writable: false, Emit: prop.EmitConst},
		},
	}

	props, err := prop.Export(conn, mprisObjectPath, propsSpec)
	if err != nil {
		_ = conn.Close()
		return
	}

	playerMethods := introspect.Methods(player)
	for i := range playerMethods {
		if playerMethods[i].Name == "MprisSeek" {
			playerMethods[i].Name = "Seek"
		}
	}

	n := &introspect.Node{
		Name: mprisObjectPath,
		Interfaces: []introspect.Interface{
			introspect.IntrospectData,
			prop.IntrospectData,
			{
				Name:       "org.mpris.MediaPlayer2",
				Methods:    introspect.Methods(root),
				Properties: props.Introspection("org.mpris.MediaPlayer2"),
			},
			{
				Name:       "org.mpris.MediaPlayer2.Player",
				Methods:    playerMethods,
				Properties: props.Introspection("org.mpris.MediaPlayer2.Player"),
			},
		},
	}
	_ = conn.Export(introspect.NewIntrospectable(n), mprisObjectPath, "org.freedesktop.DBus.Introspectable")

	s.mu.Lock()
	s.conn = conn
	s.props = props
	s.mu.Unlock()
}

func (s *systemIntegration) updateNowPlaying(state NowPlayingSystemState) {
	s.mu.Lock()
	props := s.props
	s.mu.Unlock()
	if props == nil {
		return
	}

	status := "Paused"
	if state.IsPlaying {
		status = "Playing"
	} else if state.TrackID == "" && state.Title == "" {
		status = "Stopped"
	}

	meta := map[string]dbus.Variant{
		"mpris:trackid": dbus.MakeVariant(dbus.ObjectPath("/org/vibes/player/track/current")),
		"mpris:length":  dbus.MakeVariant(state.DurationMs * 1000),
		"xesam:title":   dbus.MakeVariant(state.Title),
		"xesam:album":   dbus.MakeVariant(state.Album),
	}
	if state.Artist != "" {
		meta["xesam:artist"] = dbus.MakeVariant([]string{state.Artist})
	}
	if state.ArtURL != "" {
		meta["mpris:artUrl"] = dbus.MakeVariant(state.ArtURL)
	}

	props.SetMust("org.mpris.MediaPlayer2.Player", "PlaybackStatus", status)
	props.SetMust("org.mpris.MediaPlayer2.Player", "Metadata", meta)
	props.SetMust("org.mpris.MediaPlayer2.Player", "Position", state.PositionMs*1000)
	props.SetMust("org.mpris.MediaPlayer2.Player", "CanGoNext", state.CanGoNext)
	props.SetMust("org.mpris.MediaPlayer2.Player", "CanGoPrevious", state.CanGoPrev)
}

func (s *systemIntegration) setKeepScreenOn(enable bool) {
	s.mu.Lock()
	conn := s.conn
	has := s.hasInhibit
	cookie := s.inhibitCookie
	s.mu.Unlock()

	if conn == nil {
		return
	}
	obj := conn.Object("org.freedesktop.ScreenSaver", "/org/freedesktop/ScreenSaver")
	if enable && !has {
		var newCookie uint32
		if err := obj.Call("org.freedesktop.ScreenSaver.Inhibit", 0, "Vibes Player", "Lyrics display active").Store(&newCookie); err == nil {
			s.mu.Lock()
			s.inhibitCookie = newCookie
			s.hasInhibit = true
			s.mu.Unlock()
		}
	} else if !enable && has {
		_ = obj.Call("org.freedesktop.ScreenSaver.UnInhibit", 0, cookie).Store()
		s.mu.Lock()
		s.hasInhibit = false
		s.inhibitCookie = 0
		s.mu.Unlock()
	}
}

func (s *systemIntegration) shutdown() {
	s.setKeepScreenOn(false)
	s.mu.Lock()
	if s.conn != nil {
		_ = s.conn.Close()
		s.conn = nil
	}
	s.mu.Unlock()
}
