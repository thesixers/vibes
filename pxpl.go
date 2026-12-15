package main

import (
	"archive/zip"
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"time"
)

const (
	maxPxplManifestBytes     = 512 * 1024
	maxPxplModulePayloadByte = 16 * 1024 * 1024
	maxPxplLegacyBytes       = 32 * 1024 * 1024
)

var pxplMagic = []byte{'P', 'X', 'P', 'L'}

type PxplDeviceInfo struct {
	Manufacturer   string `json:"manufacturer"`
	Model          string `json:"model"`
	AndroidVersion int    `json:"androidVersion"`
}

type PxplModuleInfo struct {
	Checksum   string `json:"checksum"`
	EntryCount int    `json:"entryCount"`
	SizeBytes  int64  `json:"sizeBytes"`
}

type PxplManifest struct {
	SchemaVersion  int                       `json:"schemaVersion"`
	AppVersion     string                    `json:"appVersion"`
	AppVersionCode int                       `json:"appVersionCode"`
	CreatedAt      int64                     `json:"createdAt"`
	DeviceInfo     PxplDeviceInfo            `json:"deviceInfo"`
	Modules        map[string]PxplModuleInfo `json:"modules"`
}

type PxplBackupData struct {
	Format   string            `json:"format"`
	Manifest PxplManifest      `json:"manifest"`
	Modules  map[string]string `json:"modules"`
}

func WritePxplFile(destPath string, manifest PxplManifest, modules map[string]string) error {
	if strings.TrimSpace(destPath) == "" {
		return errors.New("destination path is required")
	}
	if manifest.SchemaVersion <= 0 {
		manifest.SchemaVersion = 4
	}
	if manifest.CreatedAt <= 0 {
		manifest.CreatedAt = time.Now().UnixMilli()
	}
	manifest.Modules = make(map[string]PxplModuleInfo, len(modules))

	for key, payload := range modules {
		b := []byte(payload)
		sum := sha256.Sum256(b)
		manifest.Modules[key] = PxplModuleInfo{
			Checksum:   "sha256:" + hex.EncodeToString(sum[:]),
			EntryCount: countJSONEntries(payload),
			SizeBytes:  int64(len(b)),
		}
	}

	manifestBytes, err := json.Marshal(manifest)
	if err != nil {
		return fmt.Errorf("marshal manifest: %w", err)
	}

	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)

	mf, err := zw.Create("manifest.json")
	if err != nil {
		return err
	}
	if _, err := mf.Write(manifestBytes); err != nil {
		return err
	}

	for key, payload := range modules {
		ef, err := zw.Create(key + ".json")
		if err != nil {
			return err
		}
		if _, err := ef.Write([]byte(payload)); err != nil {
			return err
		}
	}

	if err := zw.Close(); err != nil {
		return err
	}

	tmpPath := destPath + ".tmp"
	f, err := os.Create(tmpPath)
	if err != nil {
		return err
	}
	if _, err := f.Write(pxplMagic); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if _, err := f.Write(zipBuf.Bytes()); err != nil {
		_ = f.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return os.Rename(tmpPath, destPath)
}

func ReadPxplFile(srcPath string) (*PxplBackupData, error) {
	raw, err := os.ReadFile(srcPath)
	if err != nil {
		return nil, err
	}
	if len(raw) < 4 {
		return nil, errors.New("unrecognized backup file: too small")
	}

	hasMagic := bytes.HasPrefix(raw, pxplMagic)
	payload := raw
	if hasMagic {
		payload = raw[4:]
	}

	// 1. PXPL v3 ZIP (magic + PK\x03\x04)
	if hasMagic && len(payload) >= 2 && payload[0] == 'P' && payload[1] == 'K' {
		return readPxplZip(payload, "PXPL_V3_ZIP")
	}

	// 2. PXPL v2 GZIP or Legacy GZIP (1f 8b)
	if len(payload) >= 2 && payload[0] == 0x1f && payload[1] == 0x8b {
		gz, err := gzip.NewReader(bytes.NewReader(payload))
		if err != nil {
			return nil, fmt.Errorf("invalid gzip backup: %w", err)
		}
		defer gz.Close()
		limited, err := io.ReadAll(io.LimitReader(gz, maxPxplLegacyBytes+1))
		if err != nil {
			return nil, err
		}
		if len(limited) > maxPxplLegacyBytes {
			return nil, errors.New("legacy backup exceeds maximum size limit")
		}
		fmtName := "LEGACY_GZIP"
		if hasMagic {
			fmtName = "PXPL_V2_GZIP"
		}
		return parseLegacyPxplJSON(limited, fmtName)
	}

	// 3. Raw legacy JSON
	if payload[0] == '{' {
		if len(payload) > maxPxplLegacyBytes {
			return nil, errors.New("legacy backup exceeds maximum size limit")
		}
		return parseLegacyPxplJSON(payload, "LEGACY_RAW")
	}

	return nil, errors.New("unrecognized backup file format")
}

func readPxplZip(zipBytes []byte, format string) (*PxplBackupData, error) {
	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		return nil, fmt.Errorf("invalid pxpl zip: %w", err)
	}

	result := &PxplBackupData{
		Format:  format,
		Modules: make(map[string]string),
	}

	var hasManifest bool
	for _, f := range zr.File {
		name := strings.TrimSpace(f.Name)
		if strings.Contains(name, "..") {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			return nil, err
		}

		limit := int64(maxPxplModulePayloadByte)
		if name == "manifest.json" {
			limit = maxPxplManifestBytes
		}
		content, err := io.ReadAll(io.LimitReader(rc, limit+1))
		_ = rc.Close()
		if err != nil {
			return nil, err
		}
		if int64(len(content)) > limit {
			return nil, fmt.Errorf("backup entry %s exceeds size limit", name)
		}

		if name == "manifest.json" {
			if err := json.Unmarshal(content, &result.Manifest); err != nil {
				return nil, fmt.Errorf("invalid manifest.json: %w", err)
			}
			hasManifest = true
			continue
		}

		if strings.HasSuffix(name, ".json") {
			modKey := strings.TrimSuffix(name, ".json")
			result.Modules[modKey] = string(content)
		}
	}

	if !hasManifest {
		return nil, errors.New("manifest.json missing from pxpl archive")
	}

	// Verify sha256 checksums if provided in manifest
	for modKey, modInfo := range result.Manifest.Modules {
		if strings.HasPrefix(modInfo.Checksum, "sha256:") {
			rawMod, ok := result.Modules[modKey]
			if !ok {
				continue
			}
			expected := strings.TrimPrefix(modInfo.Checksum, "sha256:")
			sum := sha256.Sum256([]byte(rawMod))
			actual := hex.EncodeToString(sum[:])
			if !strings.EqualFold(expected, actual) {
				return nil, fmt.Errorf("checksum mismatch for module %s", modKey)
			}
		}
	}

	return result, nil
}

func parseLegacyPxplJSON(raw []byte, format string) (*PxplBackupData, error) {
	var top map[string]json.RawMessage
	if err := json.Unmarshal(raw, &top); err != nil {
		return nil, fmt.Errorf("invalid legacy backup json: %w", err)
	}
	res := &PxplBackupData{
		Format:  format,
		Manifest: PxplManifest{SchemaVersion: 1, Modules: map[string]PxplModuleInfo{}},
		Modules: make(map[string]string),
	}
	for k, v := range top {
		if k == "manifest" {
			_ = json.Unmarshal(v, &res.Manifest)
			continue
		}
		res.Modules[k] = string(v)
		sum := sha256.Sum256(v)
		res.Manifest.Modules[k] = PxplModuleInfo{
			Checksum:   "sha256:" + hex.EncodeToString(sum[:]),
			EntryCount: countJSONEntries(string(v)),
			SizeBytes:  int64(len(v)),
		}
	}
	return res, nil
}

func countJSONEntries(payload string) int {
	trimmed := strings.TrimSpace(payload)
	if strings.HasPrefix(trimmed, "[") {
		var arr []json.RawMessage
		if json.Unmarshal([]byte(trimmed), &arr) == nil {
			return len(arr)
		}
	}
	return 1
}
