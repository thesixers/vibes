//go:build !linux

package main

import "context"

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
	ctx context.Context
}

func newSystemIntegration() *systemIntegration {
	return &systemIntegration{}
}

func (s *systemIntegration) init(ctx context.Context)               { s.ctx = ctx }
func (s *systemIntegration) updateNowPlaying(_ NowPlayingSystemState) {}
func (s *systemIntegration) setKeepScreenOn(_ bool)                 {}
func (s *systemIntegration) shutdown()                              {}
