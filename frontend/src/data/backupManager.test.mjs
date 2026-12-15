import test from "node:test";
import assert from "node:assert/strict";
import {
  decodePreferenceBackupEntry,
  encodePreferenceBackupEntry,
  MOBILE_KEY_TO_DESKTOP,
} from "./backupCodec.js";

test("encode/decode preference backup entry maps mobile keys <-> desktop keys round-trip", () => {
  const cases = [
    ["appThemeMode", "DARK", "app_theme_mode", "string"],
    ["keepPlayingInBackground", true, "keep_playing_in_background", "boolean"],
    ["navBarCornerRadius", 28, "nav_bar_corner_radius", "int"],
    ["animatedLyricsBlurStrength", 3.5, "animated_lyrics_blur_strength", "float"],
    ["customGenres", ["Afrobeats", "Jazz"], "custom_genres", "string_set"],
    ["artistDelimiters", [";", "/"], "artist_delimiters", "string"],
    [
      "globalTransitionSettings",
      { mode: "OVERLAP", durationMs: 2500, curveIn: "S_CURVE", curveOut: "S_CURVE" },
      "global_transition_settings_json",
      "string",
    ],
  ];

  for (const [desktopKey, value, expectedMobileKey, expectedType] of cases) {
    assert.equal(MOBILE_KEY_TO_DESKTOP[expectedMobileKey], desktopKey);
    const encoded = encodePreferenceBackupEntry(desktopKey, value);
    assert.equal(encoded.key, expectedMobileKey);
    assert.equal(encoded.type, expectedType);

    const decoded = decodePreferenceBackupEntry(encoded);
    assert.ok(decoded, `expected decoded entry for ${desktopKey}`);
    assert.equal(decoded.key, desktopKey);
    assert.deepEqual(decoded.value, value);
  }
});

test("decodePreferenceBackupEntry tolerates unknown keys and long/double mobile scalar types", () => {
  assert.equal(
    decodePreferenceBackupEntry({
      key: "some_future_mobile_only_flag",
      type: "boolean",
      booleanValue: true,
    }),
    null
  );

  const longMinDur = decodePreferenceBackupEntry({
    key: "min_song_duration_ms",
    type: "long",
    longValue: 45000,
  });
  assert.deepEqual(longMinDur, { key: "minSongDurationMs", value: 45000 });

  const doubleBlur = decodePreferenceBackupEntry({
    key: "animated_lyrics_blur_strength",
    type: "double",
    doubleValue: 4.25,
  });
  assert.deepEqual(doubleBlur, { key: "animatedLyricsBlurStrength", value: 4.25 });
});
