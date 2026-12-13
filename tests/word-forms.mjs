import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const cards = read("content/word-audio.json").items;
const lex = read("content/lexicon.json").items.filter(item => !item.hidden);

test("standalone US word prompts preserve the stressed rhotic vowel and strong forms", () => {
  const missing = lex.filter(item => item.ipa.includes("ɝ") && cards[item.id].say.includes("[[")
    && !/ɝ|ɜː?ɹ/.test(cards[item.id].say));
  assert.deepEqual(missing.map(item => item.id), []);
  assert.equal(cards["to-prep"].say, "[[tˈuː]]");
  assert.equal(cards["your-det"].say, "[[jˈʊɹ]]");
});

// Compare speech, not the MP3 container length or the encoder's silence padding.
function active(file) {
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ar", "16000", "-ac", "1", "-f", "f32le", "-"]);
  const sums = [];
  let total = 0;
  for (let i = 0; i < pcm.length; i += 4) sums.push(total += pcm.readFloatLE(i) ** 2);
  assert.ok(total > 0, file);
  return sums.findIndex(x => x >= total * .998) - sums.findIndex(x => x >= total * .002);
}

test("both takes match the reviewed transcripts and slow speech is audibly extended", () => {
  const report = read("release-evidence/word-forms.json");
  const ids = ["keep-verb", "to-prep", "your-det", "know-verb", "meter-noun", "certified-adj", "perfect-adj",
    "password-noun", "emergency-noun", "transfer-verb", "transfer-verb-bag"];
  assert.deepEqual(Object.keys(report.cards).sort(), ids.sort());
  for (const id of ids) {
    const row = report.cards[id], word = cards[id];
    assert.equal(row.say, word.say);
    for (const [key, file] of [["normal", word.audio], ["slow", word.audioSlow]]) {
      const take = row[key];
      assert.equal(take.sha256, createHash("sha256").update(readFileSync(file)).digest("hex"), file);
      assert.equal(take.whisper.length, 6);
    }
    assert.ok(active(word.audioSlow) >= active(word.audio) * 1.1, id);
  }
  execFileSync("python3", ["-c", `
import json, sys
sys.path.insert(0, 'scripts')
from check_audio_asr import alternates, compare_word, homophones
same = homophones()
lex = {i['id']: i['lemma'] for i in json.load(open('content/lexicon.json'))['items']}
for key, row in json.load(open('release-evidence/word-forms.json'))['cards'].items():
    for take in [row['normal'], row['slow']]:
        for transcript in [take['parakeet'], *take['whisper']]:
            assert not compare_word(lex[key], transcript, alternates(lex[key], key, same)), (key, transcript)
`]);
});

test("card notes distinguish weak forms from emphasis and match the wallet recording", () => {
  const byId = Object.fromEntries(lex.map(row => [row.id, row]));
  assert.equal(byId["a-art"].ipa, "/ə/");
  assert.match(byId["a-art"].note, /強調.*eɪ/);
  assert.doesNotMatch(byId["a-art"].note, /字母名先至/);
  assert.ok(byId["a-art"].variants.some(v => v.includes("/eɪ/ strong")));
  assert.match(byId["to-prep"].note, /tuː/);
  assert.match(byId["can-verb"].note, /單獨.*kæn/);
  const wallet = byId["wallet-noun"];
  assert.equal(wallet.ipa, "/ˈwɑ.lɪt/");
  assert.deepEqual(wallet.syllableIpa, ["ˈwɑ", "lɪt"]);
  assert.equal(wallet.arpabet, "W AA1 L IH0 T");
  assert.match(wallet.pitfallsYue, /ɪ/);
});
