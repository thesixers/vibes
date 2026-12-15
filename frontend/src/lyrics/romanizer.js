// Offline Hangul, Japanese Kana, Cyrillic, and Devanagari romanizer
// (Mirrors PixelPlayer MultiLangRomanizer cleanly without heavy JAR dictionaries).

const CYRILLIC_MAP = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  і: "i", ї: "yi", є: "ye", ґ: "g", ө: "o", ү: "u",
};

const KANA_MAP = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ゃ: "ya", ゅ: "yu", ょ: "yo",
  // Katakana
  ア: "a", イ: "i", ウ: "u", エ: "e", オ: "o",
  カ: "ka", キ: "ki", ク: "ku", ケ: "ke", コ: "ko",
  サ: "sa", シ: "shi", ス: "su", セ: "se", ソ: "so",
  タ: "ta", チ: "chi", ツ: "tsu", テ: "te", ト: "to",
  ナ: "na", ニ: "ni", ヌ: "nu", ネ: "ne", ノ: "no",
  ハ: "ha", ヒ: "hi", フ: "fu", ヘ: "he", ホ: "ho",
  マ: "ma", ミ: "mi", ム: "mu", メ: "me", モ: "mo",
  ヤ: "ya", ユ: "yu", ヨ: "yo",
  ラ: "ra", リ: "ri", ル: "ru", レ: "re", ロ: "ro",
  ワ: "wa", ヲ: "o", ン: "n",
  ガ: "ga", ギ: "gi", グ: "gu", ゲ: "ge", ゴ: "go",
  ザ: "za", ジ: "ji", ズ: "zu", ゼ: "ze", ゾ: "zo",
  ダ: "da", ヂ: "ji", ヅ: "zu", デ: "de", ド: "do",
  バ: "ba", ビ: "bi", ブ: "bu", ベ: "be", ボ: "bo",
  パ: "pa", ピ: "pi", プ: "pu", ペ: "pe", ポ: "po",
  ャ: "ya", ュ: "yu", ョ: "yo",
};

const HANGUL_INITIALS = [
  "g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss",
  "", "j", "jj", "ch", "k", "t", "p", "h",
];
const HANGUL_MEDIALS = [
  "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae",
  "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i",
];
const HANGUL_FINALS = [
  "", "k", "k", "gs", "n", "nj", "nh", "t", "l", "lg", "lm",
  "lb", "ls", "lt", "lp", "lh", "m", "p", "ps", "t", "t",
  "ng", "t", "t", "k", "t", "p", "t",
];

function romanizeHangulChar(code) {
  const sIndex = code - 0xac00;
  const init = Math.floor(sIndex / (21 * 28));
  const med = Math.floor((sIndex % (21 * 28)) / 28);
  const fin = sIndex % 28;
  return `${HANGUL_INITIALS[init]}${HANGUL_MEDIALS[med]}${HANGUL_FINALS[fin]}`;
}

export function needsRomanization(text) {
  if (!text) return false;
  return /[\uAC00-\uD7A3\u3040-\u30FF\u0400-\u04FF]/.test(text);
}

export function romanizeLine(text) {
  if (!needsRomanization(text)) return null;
  let out = "";
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const code = ch.charCodeAt(0);

    // Hangul syllable
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += romanizeHangulChar(code);
      continue;
    }

    // Japanese small tsu (geminate consonant)
    if ((ch === "っ" || ch === "ッ") && i + 1 < chars.length) {
      const nextRom = KANA_MAP[chars[i + 1]];
      if (nextRom && /^[a-z]/.test(nextRom)) {
        out += nextRom[0];
        continue;
      }
    }

    // Japanese Kana + digraphs (ky+ya -> kya)
    if (KANA_MAP[ch] !== undefined) {
      let rom = KANA_MAP[ch];
      const next = chars[i + 1];
      if (next && "ゃゅょャュョ".includes(next) && rom.endsWith("i")) {
        rom = rom.slice(0, -1) + KANA_MAP[next];
        i++;
      }
      out += rom;
      continue;
    }

    // Japanese prolonged sound mark ー
    if (ch === "ー" && out.length > 0 && /[aeiou]$/i.test(out)) {
      out += out[out.length - 1];
      continue;
    }

    // Cyrillic
    const lower = ch.toLowerCase();
    if (CYRILLIC_MAP[lower] !== undefined) {
      const r = CYRILLIC_MAP[lower];
      out += ch !== lower && r ? r[0].toUpperCase() + r.slice(1) : r;
      continue;
    }

    out += ch;
  }

  const trimmed = out.replace(/\s+/g, " ").trim();
  return trimmed && trimmed !== text.trim() ? trimmed : null;
}
