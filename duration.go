package main

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// AudioTechInfo holds duration and technical stream properties for an audio file.
type AudioTechInfo struct {
	Duration   float64
	SampleRate int
	Bitrate    int
	Format     string
}

// extractAudioDurationSeconds extracts approximate or exact audio duration in seconds
// using lightweight pure-Go format parsers, falling back to ffprobe when installed.
func extractAudioDurationSeconds(fullPath string) float64 {
	return extractAudioTechInfo(fullPath).Duration
}

// extractAudioTechInfo extracts duration, sample rate, bitrate (bps), and format.
func extractAudioTechInfo(fullPath string) AudioTechInfo {
	ext := strings.ToLower(filepath.Ext(fullPath))
	formatLabel := strings.TrimPrefix(ext, ".")
	info := AudioTechInfo{Format: formatLabel}

	switch ext {
	case ".mp3":
		info = mp3TechInfo(fullPath)
	case ".wav":
		info = wavTechInfo(fullPath)
	case ".flac":
		info = flacTechInfo(fullPath)
	case ".m4a", ".mp4", ".aac":
		info.Duration = mp4DurationSeconds(fullPath)
	case ".ogg", ".opus":
		info = oggTechInfo(fullPath)
	}
	if info.Format == "" {
		info.Format = formatLabel
	}

	// Bulk scans only fall back to ffprobe when pure-Go parsers cannot determine duration.
	if info.Duration <= 0 {
		if probed := ffprobeTechInfo(fullPath); probed.Duration > 0 || probed.SampleRate > 0 || probed.Bitrate > 0 {
			if info.Duration <= 0 && probed.Duration > 0 {
				info.Duration = probed.Duration
			}
			if info.SampleRate <= 0 && probed.SampleRate > 0 {
				info.SampleRate = probed.SampleRate
			}
			if info.Bitrate <= 0 && probed.Bitrate > 0 {
				info.Bitrate = probed.Bitrate
			}
		}
	}

	// Estimate bitrate from file size if duration is known and bitrate wasn't explicit
	if info.Bitrate <= 0 && info.Duration > 0 {
		if st, err := os.Stat(fullPath); err == nil && st.Size() > 0 {
			info.Bitrate = int((float64(st.Size()) * 8.0) / info.Duration)
		}
	}

	return info
}

// extractAudioTechInfoDeep runs ffprobe when sample rate or bitrate are missing after fast parsing.
func extractAudioTechInfoDeep(fullPath string) AudioTechInfo {
	info := extractAudioTechInfo(fullPath)
	if info.SampleRate <= 0 || info.Bitrate <= 0 || info.Duration <= 0 {
		probed := ffprobeTechInfo(fullPath)
		if info.Duration <= 0 && probed.Duration > 0 {
			info.Duration = probed.Duration
		}
		if info.SampleRate <= 0 && probed.SampleRate > 0 {
			info.SampleRate = probed.SampleRate
		}
		if info.Bitrate <= 0 && probed.Bitrate > 0 {
			info.Bitrate = probed.Bitrate
		}
	}
	return info
}

func wavTechInfo(fullPath string) AudioTechInfo {
	f, err := os.Open(fullPath)
	if err != nil {
		return AudioTechInfo{}
	}
	defer f.Close()

	var header [12]byte
	if _, err := io.ReadFull(f, header[:]); err != nil {
		return AudioTechInfo{}
	}
	if string(header[0:4]) != "RIFF" || string(header[8:12]) != "WAVE" {
		return AudioTechInfo{}
	}

	var sampleRate uint32
	var byteRate uint32
	var dataSize uint32
	var chunkHdr [8]byte

	for {
		if _, err := io.ReadFull(f, chunkHdr[:]); err != nil {
			break
		}
		chunkID := string(chunkHdr[0:4])
		chunkSize := binary.LittleEndian.Uint32(chunkHdr[4:8])

		if chunkID == "fmt " && chunkSize >= 16 {
			buf := make([]byte, chunkSize)
			if _, err := io.ReadFull(f, buf); err != nil {
				return AudioTechInfo{}
			}
			sampleRate = binary.LittleEndian.Uint32(buf[4:8])
			byteRate = binary.LittleEndian.Uint32(buf[8:12])
		} else if chunkID == "data" {
			dataSize = chunkSize
			break
		} else {
			skip := int64(chunkSize)
			if chunkSize%2 == 1 {
				skip++
			}
			if _, err := f.Seek(skip, io.SeekCurrent); err != nil {
				break
			}
		}
		if chunkID == "fmt " && chunkSize%2 == 1 {
			_, _ = f.Seek(1, io.SeekCurrent)
		}
	}

	if byteRate == 0 || dataSize == 0 {
		return AudioTechInfo{}
	}
	return AudioTechInfo{
		Duration:   float64(dataSize) / float64(byteRate),
		SampleRate: int(sampleRate),
		Bitrate:    int(byteRate * 8),
		Format:     "wav",
	}
}

func flacTechInfo(fullPath string) AudioTechInfo {
	f, err := os.Open(fullPath)
	if err != nil {
		return AudioTechInfo{}
	}
	defer f.Close()

	var hdr [42]byte
	if _, err := io.ReadFull(f, hdr[:]); err != nil {
		return AudioTechInfo{}
	}
	if string(hdr[0:4]) != "fLaC" {
		return AudioTechInfo{}
	}
	blockType := hdr[4] & 0x7f
	if blockType != 0 {
		return AudioTechInfo{}
	}

	// STREAMINFO starts at hdr[8], length 34 bytes
	si := hdr[8:]
	sampleRate := (uint32(si[10]) << 12) | (uint32(si[11]) << 4) | (uint32(si[12]) >> 4)
	totalSamples := (uint64(si[13]&0x0f) << 32) |
		(uint64(si[14]) << 24) |
		(uint64(si[15]) << 16) |
		(uint64(si[16]) << 8) |
		uint64(si[17])

	if sampleRate == 0 || totalSamples == 0 {
		return AudioTechInfo{}
	}
	return AudioTechInfo{
		Duration:   float64(totalSamples) / float64(sampleRate),
		SampleRate: int(sampleRate),
		Format:     "flac",
	}
}

func mp4DurationSeconds(fullPath string) float64 {
	f, err := os.Open(fullPath)
	if err != nil {
		return 0
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil {
		return 0
	}
	fileSize := stat.Size()

	var offset int64
	for offset+8 <= fileSize {
		size, boxType, headerLen, ok := readAtomHeader(f, offset, fileSize)
		if !ok || size < headerLen {
			break
		}
		if boxType == "moov" {
			return readMvhdInMoov(f, offset+headerLen, offset+size)
		}
		offset += size
	}
	return 0
}

func readMvhdInMoov(f *os.File, start, end int64) float64 {
	offset := start
	for offset+8 <= end {
		size, boxType, headerLen, ok := readAtomHeader(f, offset, end)
		if !ok || size < headerLen {
			break
		}
		if boxType == "mvhd" {
			payloadSize := size - headerLen
			if payloadSize < 20 || payloadSize > 256 {
				return 0
			}
			buf := make([]byte, payloadSize)
			if _, err := f.ReadAt(buf, offset+headerLen); err != nil {
				return 0
			}
			version := buf[0]
			if version == 0 && len(buf) >= 20 {
				timescale := binary.BigEndian.Uint32(buf[12:16])
				duration := binary.BigEndian.Uint32(buf[16:20])
				if timescale > 0 && duration > 0 {
					return float64(duration) / float64(timescale)
				}
			} else if version == 1 && len(buf) >= 32 {
				timescale := binary.BigEndian.Uint32(buf[20:24])
				duration := binary.BigEndian.Uint64(buf[24:32])
				if timescale > 0 && duration > 0 {
					return float64(duration) / float64(timescale)
				}
			}
			return 0
		}
		offset += size
	}
	return 0
}

func readAtomHeader(f *os.File, offset, limit int64) (size int64, boxType string, headerLen int64, ok bool) {
	var hdr [8]byte
	if _, err := f.ReadAt(hdr[:], offset); err != nil {
		return 0, "", 0, false
	}
	rawSize := int64(binary.BigEndian.Uint32(hdr[0:4]))
	boxType = string(hdr[4:8])
	headerLen = 8
	size = rawSize
	if rawSize == 1 {
		if offset+16 > limit {
			return 0, "", 0, false
		}
		var ext [8]byte
		if _, err := f.ReadAt(ext[:], offset+8); err != nil {
			return 0, "", 0, false
		}
		size = int64(binary.BigEndian.Uint64(ext[:]))
		headerLen = 16
	} else if rawSize == 0 {
		size = limit - offset
	}
	if size <= 0 || offset+size > limit {
		return 0, "", 0, false
	}
	return size, boxType, headerLen, true
}

func oggTechInfo(fullPath string) AudioTechInfo {
	f, err := os.Open(fullPath)
	if err != nil {
		return AudioTechInfo{}
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil {
		return AudioTechInfo{}
	}
	fileSize := stat.Size()
	if fileSize < 32 {
		return AudioTechInfo{}
	}

	headSize := int64(4096)
	if fileSize < headSize {
		headSize = fileSize
	}
	head := make([]byte, headSize)
	if _, err := f.ReadAt(head, 0); err != nil && err != io.EOF {
		return AudioTechInfo{}
	}

	var sampleRate uint32
	var preSkip uint64
	formatName := "ogg"

	if idx := bytes.Index(head, []byte("OpusHead")); idx >= 0 && idx+16 <= len(head) {
		sampleRate = 48000
		preSkip = uint64(binary.LittleEndian.Uint16(head[idx+10 : idx+12]))
		formatName = "opus"
	} else if idx := bytes.Index(head, []byte("\x01vorbis")); idx >= 0 && idx+16 <= len(head) {
		sampleRate = binary.LittleEndian.Uint32(head[idx+12 : idx+16])
	}
	if sampleRate == 0 {
		return AudioTechInfo{}
	}

	tailSize := int64(65536)
	if fileSize < tailSize {
		tailSize = fileSize
	}
	tail := make([]byte, tailSize)
	if _, err := f.ReadAt(tail, fileSize-tailSize); err != nil && err != io.EOF {
		return AudioTechInfo{SampleRate: int(sampleRate), Format: formatName}
	}

	for pos := len(tail) - 27; pos >= 0; pos-- {
		if tail[pos] == 'O' && tail[pos+1] == 'g' && tail[pos+2] == 'g' && tail[pos+3] == 'S' && tail[pos+4] == 0 {
			granule := int64(binary.LittleEndian.Uint64(tail[pos+6 : pos+14]))
			if granule > 0 && uint64(granule) > preSkip {
				return AudioTechInfo{
					Duration:   float64(uint64(granule)-preSkip) / float64(sampleRate),
					SampleRate: int(sampleRate),
					Format:     formatName,
				}
			}
		}
	}
	return AudioTechInfo{SampleRate: int(sampleRate), Format: formatName}
}

func mp3TechInfo(fullPath string) AudioTechInfo {
	f, err := os.Open(fullPath)
	if err != nil {
		return AudioTechInfo{}
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil {
		return AudioTechInfo{}
	}
	fileSize := stat.Size()
	if fileSize < 16 {
		return AudioTechInfo{}
	}

	var id3Hdr [10]byte
	if _, err := f.ReadAt(id3Hdr[:], 0); err != nil {
		return AudioTechInfo{}
	}

	audioStart := int64(0)
	if string(id3Hdr[0:3]) == "ID3" && id3Hdr[3] < 0xFF && id3Hdr[4] < 0xFF {
		tagSize := (int64(id3Hdr[6]&0x7f) << 21) |
			(int64(id3Hdr[7]&0x7f) << 14) |
			(int64(id3Hdr[8]&0x7f) << 7) |
			int64(id3Hdr[9]&0x7f)
		audioStart = 10 + tagSize
		if id3Hdr[5]&0x10 != 0 {
			audioStart += 10
		}
		if audioStart > fileSize {
			return AudioTechInfo{}
		}
	}

	audioEnd := fileSize
	if fileSize >= 128 {
		var id3v1 [3]byte
		if _, err := f.ReadAt(id3v1[:], fileSize-128); err == nil && string(id3v1[:]) == "TAG" {
			audioEnd -= 128
		}
	}

	scanLen := int64(65536)
	if audioEnd-audioStart < scanLen {
		scanLen = audioEnd - audioStart
	}
	if scanLen < 4 {
		return AudioTechInfo{}
	}
	buf := make([]byte, scanLen)
	if _, err := f.ReadAt(buf, audioStart); err != nil && err != io.EOF {
		return AudioTechInfo{}
	}

	for i := 0; i+4 <= len(buf); i++ {
		frame, ok := parseMpegFrameHeader(buf[i : i+4])
		if !ok {
			continue
		}
		if i+frame.frameSize+4 <= len(buf) {
			if _, okNext := parseMpegFrameHeader(buf[i+frame.frameSize : i+frame.frameSize+4]); !okNext {
				continue
			}
		}

		// Check Xing / Info VBR header
		xingOffset := i + 4 + frame.sideInfoSize
		if xingOffset+12 <= len(buf) {
			tagName := string(buf[xingOffset : xingOffset+4])
			if tagName == "Xing" || tagName == "Info" {
				flags := binary.BigEndian.Uint32(buf[xingOffset+4 : xingOffset+8])
				if flags&0x01 != 0 {
					frames := binary.BigEndian.Uint32(buf[xingOffset+8 : xingOffset+12])
					if frames > 0 {
						dur := float64(frames) * float64(frame.samplesPerFrame) / float64(frame.sampleRate)
						br := frame.bitrateBps
						if dur > 0 {
							br = int(float64((audioEnd-audioStart)*8) / dur)
						}
						return AudioTechInfo{
							Duration:   dur,
							SampleRate: frame.sampleRate,
							Bitrate:    br,
							Format:     "mp3",
						}
					}
				}
			}
		}

		// Check VBRI VBR header
		vbriOffset := i + 4 + 32
		if vbriOffset+18 <= len(buf) && string(buf[vbriOffset:vbriOffset+4]) == "VBRI" {
			frames := binary.BigEndian.Uint32(buf[vbriOffset+14 : vbriOffset+18])
			if frames > 0 {
				dur := float64(frames) * float64(frame.samplesPerFrame) / float64(frame.sampleRate)
				br := frame.bitrateBps
				if dur > 0 {
					br = int(float64((audioEnd-audioStart)*8) / dur)
				}
				return AudioTechInfo{
					Duration:   dur,
					SampleRate: frame.sampleRate,
					Bitrate:    br,
					Format:     "mp3",
				}
			}
		}

		audioBytes := audioEnd - audioStart - int64(i)
		if frame.bitrateBps > 0 && audioBytes > 0 {
			return AudioTechInfo{
				Duration:   float64(audioBytes*8) / float64(frame.bitrateBps),
				SampleRate: frame.sampleRate,
				Bitrate:    frame.bitrateBps,
				Format:     "mp3",
			}
		}
	}

	return AudioTechInfo{Format: "mp3"}
}

type mpegFrameInfo struct {
	sampleRate      int
	bitrateBps      int
	samplesPerFrame int
	sideInfoSize    int
	frameSize       int
}

func parseMpegFrameHeader(h []byte) (mpegFrameInfo, bool) {
	if len(h) < 4 || h[0] != 0xFF || (h[1]&0xE0) != 0xE0 {
		return mpegFrameInfo{}, false
	}

	versionBits := (h[1] >> 3) & 0x03
	layerBits := (h[1] >> 1) & 0x03
	bitrateIdx := (h[2] >> 4) & 0x0F
	sampleRateIdx := (h[2] >> 2) & 0x03
	padding := int((h[2] >> 1) & 0x01)
	channelMode := (h[3] >> 6) & 0x03

	if versionBits == 1 || layerBits == 0 || bitrateIdx == 0 || bitrateIdx == 15 || sampleRateIdx == 3 {
		return mpegFrameInfo{}, false
	}

	var sampleRates [3]int
	switch versionBits {
	case 3: // MPEG 1
		sampleRates = [3]int{44100, 48000, 32000}
	case 2: // MPEG 2
		sampleRates = [3]int{22050, 24000, 16000}
	default: // MPEG 2.5
		sampleRates = [3]int{11025, 12000, 8000}
	}
	sampleRate := sampleRates[sampleRateIdx]

	var bitrateKbps int
	if versionBits == 3 { // MPEG 1
		switch layerBits {
		case 3: // Layer I
			bitrateKbps = [16]int{0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0}[bitrateIdx]
		case 2: // Layer II
			bitrateKbps = [16]int{0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0}[bitrateIdx]
		case 1: // Layer III
			bitrateKbps = [16]int{0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0}[bitrateIdx]
		}
	} else { // MPEG 2 / 2.5
		if layerBits == 3 { // Layer I
			bitrateKbps = [16]int{0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0}[bitrateIdx]
		} else { // Layer II / III
			bitrateKbps = [16]int{0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0}[bitrateIdx]
		}
	}
	if bitrateKbps <= 0 {
		return mpegFrameInfo{}, false
	}

	bitrateBps := bitrateKbps * 1000
	var samplesPerFrame int
	var frameSize int
	switch layerBits {
	case 3: // Layer I
		samplesPerFrame = 384
		frameSize = (12*bitrateBps/sampleRate + padding) * 4
	case 2: // Layer II
		samplesPerFrame = 1152
		frameSize = 144*bitrateBps/sampleRate + padding
	default: // Layer III
		if versionBits == 3 {
			samplesPerFrame = 1152
			frameSize = 144*bitrateBps/sampleRate + padding
		} else {
			samplesPerFrame = 576
			frameSize = 72*bitrateBps/sampleRate + padding
		}
	}
	if frameSize <= 4 {
		return mpegFrameInfo{}, false
	}

	var sideInfoSize int
	if versionBits == 3 {
		if channelMode == 3 {
			sideInfoSize = 17
		} else {
			sideInfoSize = 32
		}
	} else {
		if channelMode == 3 {
			sideInfoSize = 9
		} else {
			sideInfoSize = 17
		}
	}

	return mpegFrameInfo{
		sampleRate:      sampleRate,
		bitrateBps:      bitrateBps,
		samplesPerFrame: samplesPerFrame,
		sideInfoSize:    sideInfoSize,
		frameSize:       frameSize,
	}, true
}

type ffprobeJSON struct {
	Streams []struct {
		SampleRate string `json:"sample_rate"`
		BitRate    string `json:"bit_rate"`
	} `json:"streams"`
	Format struct {
		Duration string `json:"duration"`
		BitRate  string `json:"bit_rate"`
	} `json:"format"`
}

func ffprobeTechInfo(fullPath string) AudioTechInfo {
	bin, err := exec.LookPath("ffprobe")
	if err != nil {
		return AudioTechInfo{}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	out, err := exec.CommandContext(
		ctx,
		bin,
		"-v", "error",
		"-show_entries", "format=duration,bit_rate:stream=sample_rate,bit_rate",
		"-select_streams", "a:0",
		"-of", "json",
		fullPath,
	).Output()
	if err != nil {
		return AudioTechInfo{}
	}

	var parsed ffprobeJSON
	if err := json.Unmarshal(out, &parsed); err != nil {
		return AudioTechInfo{}
	}

	var info AudioTechInfo
	if v, err := strconv.ParseFloat(strings.TrimSpace(parsed.Format.Duration), 64); err == nil && v > 0 {
		info.Duration = v
	}
	if len(parsed.Streams) > 0 {
		if sr, err := strconv.Atoi(strings.TrimSpace(parsed.Streams[0].SampleRate)); err == nil && sr > 0 {
			info.SampleRate = sr
		}
		if br, err := strconv.Atoi(strings.TrimSpace(parsed.Streams[0].BitRate)); err == nil && br > 0 {
			info.Bitrate = br
		}
	}
	if info.Bitrate <= 0 {
		if br, err := strconv.Atoi(strings.TrimSpace(parsed.Format.BitRate)); err == nil && br > 0 {
			info.Bitrate = br
		}
	}
	return info
}
