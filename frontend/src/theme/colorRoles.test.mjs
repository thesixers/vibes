import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DARK_SCHEME,
  DEFAULT_LIGHT_SCHEME,
  contrastRatio,
  generateColorSchemeFromSeed,
  selectSeedColorFromPixels,
} from "./colorRoles.js";

test("default schemes satisfy readable surface contrast", () => {
  assert.ok(contrastRatio(DEFAULT_DARK_SCHEME.surface, DEFAULT_DARK_SCHEME.onSurface) >= 7);
  assert.ok(contrastRatio(DEFAULT_LIGHT_SCHEME.surface, DEFAULT_LIGHT_SCHEME.onSurface) >= 7);
});

test("generateColorSchemeFromSeed produces distinct expressive and neutral schemes", () => {
  const vibrant = generateColorSchemeFromSeed("#FF5722", "expressive");
  assert.ok(vibrant.dark.primary.startsWith("#"));
  assert.ok(vibrant.light.primary.startsWith("#"));
  assert.equal(vibrant.lavaColors.length, 3);
  assert.ok(contrastRatio(vibrant.dark.surface, vibrant.dark.onSurface) >= 4.5);
  assert.ok(contrastRatio(vibrant.light.surface, vibrant.light.onSurface) >= 4.5);

  const gray = generateColorSchemeFromSeed("#808080", "tonal_spot");
  assert.equal(gray.dark.background, "#131317");
});

test("selectSeedColorFromPixels picks dominant colorful cluster over transparent pixels", () => {
  // 4 pixels: 1 transparent, 3 rich purple (171, 71, 188)
  const buf = new Uint8ClampedArray([
    0, 0, 0, 0,
    171, 71, 188, 255,
    171, 71, 188, 255,
    171, 71, 188, 255,
  ]);
  const seed = selectSeedColorFromPixels(buf, 5);
  assert.equal(seed, "#AB47BC");
});
