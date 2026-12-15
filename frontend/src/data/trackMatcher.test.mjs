import test from "node:test";
import assert from "node:assert/strict";
import { buildSearchQueries, verifyMatch } from "./trackMatcher.js";

test("buildSearchQueries omits Unknown Artist and strips blog/video noise", () => {
  const queries = buildSearchQueries({
    title: "Akonuche (Official Video) | Xclusiveloaded",
    artist: "Unknown Artist",
    filename: "Akonuche_Xclusiveloaded.mp3",
  });

  assert.equal(queries.length > 0, true);
  assert.equal(queries.some((q) => /unknown artist/i.test(q)), false);
  assert.equal(queries.some((q) => /xclusiveloaded/i.test(q)), false);
  assert.equal(queries[0], "Akonuche");
});

test("verifyMatch rejects empty-string inflation", () => {
  const matched = verifyMatch(
    {
      title: "| Xclusiveloaded",
      artist: "...",
      filename: "recording",
      duration: 200,
    },
    {
      id: 42,
      spotify_id: "sp_grace",
      name: "Grace",
      duration_ms: 200_000,
      artists: [{ id: 1, name: "Burna Boy" }],
    }
  );
  assert.equal(matched, false);
});

test("verifyMatch rejects duration mismatch (skit vs full song)", () => {
  const matched = verifyMatch(
    {
      title: "Intro",
      artist: "Phyno",
      filename: "Intro",
      duration: 16,
    },
    {
      id: 12,
      spotify_id: "sp_intro",
      name: "Intro",
      duration_ms: 215_000,
      artists: [{ id: 2, name: "Phyno" }],
    }
  );
  assert.equal(matched, false);
});

test("verifyMatch accepts dirty blog track and untagged Artist - Title with matching duration", () => {
  assert.equal(
    verifyMatch(
      {
        title: "Akonuche | Xclusiveloaded",
        artist: "Priesst",
        filename: "Akonuche",
        duration: 169,
      },
      {
        id: 1,
        spotify_id: "sp_1",
        name: "Akonuche",
        duration_ms: 168_000,
        artists: [{ id: 1, name: "Priesst" }],
      }
    ),
    true
  );

  assert.equal(
    verifyMatch(
      {
        title: "Burna Boy - Last Last [TrendyBeatz.com]",
        artist: "",
        filename: "Burna Boy Last Last",
        duration: 172.4,
      },
      {
        id: 2,
        spotify_id: "sp_ll",
        name: "Last Last",
        duration_ms: 172_000,
        artists: [{ id: 2, name: "Burna Boy" }],
      }
    ),
    true
  );
});
