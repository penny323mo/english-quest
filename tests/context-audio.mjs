import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const lines = read("content/lines.json");
const lex = read("content/lexicon.json").items;
const audio = [...lines, ...lex.flatMap(i => [i, ...(i.examples || []), ...(i.miniDialogue || [])])];
const caption = row => row.text ?? row.en ?? row.example;
const sha = data => createHash("sha256").update(data).digest("hex");

test("past participles of read never use the present-tense default, including retained material", () => {
  const past = audio.filter(row => /\bhas (?:not )?read\b/i.test(caption(row)));
  assert.ok(past.some(row => row.id === "w14-l3"));
  for (const row of past) assert.match(row.say || "", /has (?:not )?\[\[ɹˈɛd\]\]/, row.audio);
  const lesson = read("content/lessons/w14.json");
  assert.ok(lesson.hidden);
  const chunk = lesson.chunks.find(c => c.example.includes("has not read"));
  assert.equal(chunk.pattern.replace("___", "circulate"), chunk.example);
  assert.match(chunk.glossYue, /電郵/);
  for (const line of lesson.dialogue.filter(l => /has (not )?read/.test(l.text))) {
    const master = lines.find(row => row.id === line.id);
    assert.equal(master.say, line.say);
    assert.equal(master.kokoroSpeaker, line.kokoroSpeaker);
  }
});

test("repaired clips use the reviewed voice, prompt and verified audio at both speeds", () => {
  const { pairs } = read("release-evidence/context-audio.json");
  for (const key of ["read-verb-present-md1", "read-verb-past-md0", "live-adj-md0", "wind-noun-md0",
    "close-adj-md0", "long-adj-md0", "sheep-noun-md0", "seat-noun-md1", "hi-intj-md1"]) {
    assert.ok(pairs["assets/audio/words/" + key + ".mp3"], key);
  }
  const byFile = new Map();
  for (const ref of audio) {
    if (!byFile.has(ref.audio)) byFile.set(ref.audio, []);
    byFile.get(ref.audio).push(ref);
  }
  for (const [file, row] of Object.entries(pairs)) {
    const refs = byFile.get(file);
    assert.ok(refs?.length, file);
    for (const ref of refs) {
      assert.equal(caption(ref), row.text, file);
      assert.equal(ref.say || caption(ref), row.say, file);
      assert.equal(ref.kokoroSpeaker, row.speaker, file);
      if (ref.audioTextSha256) assert.equal(sha(row.say), ref.audioTextSha256, file);
      if (ref.audioSha256) assert.equal(sha(readFileSync(file)), ref.audioSha256, file);
      assert.equal(ref.audioSlow, file.replace(/\.mp3$/, "-slow.mp3"), file);
    }
    assert.equal(sha(readFileSync(file)), row.normal.sha256, file);
    assert.equal(sha(readFileSync(refs[0].audioSlow)), row.slow.sha256, file);
    assert.notEqual(row.normal.sha256, row.slow.sha256, file);
    assert.ok(row.stretch > 1, file);
  }
  execFileSync("python3", ["-c", `
import sys, json
sys.path.insert(0, "scripts")
from check_audio_asr import norm
for key, pair in json.load(open("release-evidence/context-audio.json"))["pairs"].items():
    expected = norm(pair["text"])
    for speed in ("normal", "slow"):
        take = pair[speed]
        assert expected and norm(take["whisper"]) == expected == norm(take["parakeet"]), (key, speed)
`]);
});
