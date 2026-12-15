import test from "node:test";
import assert from "node:assert/strict";
import { parseLyrics, serializeLyricsToLrc } from "./lyricsParser.js";
import { romanizeLine } from "./romanizer.js";

test("parses standard LRC with paired same-timestamp translation", () => {
  const raw = `[ti:Test Song]\n[00:05.50] 안녕하세요\n[00:05.50] Hello world\n[00:10.00] Second line`;
  const parsed = parseLyrics(raw, false);
  assert.equal(parsed.synced.length, 2);
  assert.equal(parsed.synced[0].time, 5500);
  assert.equal(parsed.synced[0].line, "안녕하세요");
  assert.equal(parsed.synced[0].translation, "Hello world");
  assert.ok(parsed.synced[0].romanization);
});

test("parses enhanced word-by-word LRC and serializes cleanly", () => {
  const raw = `[00:12.30] <00:12.30>Glow <00:12.80>bright`;
  const parsed = parseLyrics(raw, true);
  assert.equal(parsed.areFromRemote, true);
  assert.equal(parsed.synced[0].words.length, 2);
  assert.equal(parsed.synced[0].words[1].time, 12800);
  const out = serializeLyricsToLrc(parsed, true);
  assert.ok(out.includes("[00:12.30]"));
  assert.ok(out.includes("<00:12.80>bright"));
});

test("parses TTML XML timed spans", () => {
  const ttml = `<tt><body><div><p begin="00:01.500"><span begin="00:01.500">One </span><span begin="00:02.000">two</span></p></div></body></tt>`;
  const parsed = parseLyrics(ttml);
  assert.equal(parsed.synced.length, 1);
  assert.equal(parsed.synced[0].time, 1500);
  assert.equal(parsed.synced[0].words.length, 2);
});

test("romanizes Korean, Japanese kana, and Cyrillic lines", () => {
  assert.ok(romanizeLine("사랑해")?.toLowerCase().includes("sa"));
  assert.ok(romanizeLine("ありがとう")?.toLowerCase().includes("arigatou"));
  assert.equal(romanizeLine("Привет")?.toLowerCase(), "privet");
  assert.equal(romanizeLine("Pure English text"), null);
});
