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

test("price, time, food and negation checks bind the actual lessons to the new takes", () => {
  const { pairs } = read("release-evidence/context-audio.json");
  const turns = read("content/lessons/f3.json").roleplay.turns;
  const price = turns.find(turn => turn.line === "Is it five dollars?");
  assert.equal(price.audio, "assets/audio/lines/f3-l6.mp3");
  assert.equal(price.modelAudio, "assets/audio/lines/f3-m3.mp3");
  assert.equal(price.expect, "Yes. Five dollars.");
  for (const key of ["f3-l6", "f3-m3", "r8-l1", "r8-l5", "r12-l6", "r14-l5", "t18-l2", "w10-l6"]) {
    const file = "assets/audio/lines/" + key + ".mp3";
    assert.ok(pairs[file], key);
  }
  for (const [file, pair] of Object.entries(pairs)) {
    const match = file.match(/^assets\/audio\/lines\/([a-z]+\d+)-[lm]\d+\.mp3$/);
    if (!match) continue;
    const lesson = read("content/lessons/" + match[1] + ".json");
    const line = lesson.dialogue.find(turn => turn.audio === file);
    if (line) {
      assert.equal(line.text, pair.text, file);
      assert.equal(line.say, pair.say, file);
      assert.equal(line.kokoroSpeaker, pair.speaker, file);
    } else {
      assert.ok(lesson.roleplay.turns.some(turn =>
        (turn.audio === file && turn.line === pair.text) ||
        (turn.modelAudio === file && turn.expect === pair.text)) || lesson.challenge?.audio === file, file);
    }
  }
});

test("the delivery question and checkout exchange teach usable requests", () => {
  const office = read("content/lessons/r8.json").dialogue.find(row => row.id === "r8-l4");
  assert.equal(office.text, "How long will it take to deliver the chicken to my office?");
  assert.match(office.glossYue, /幾耐.*雞餐.*公司/);
  const total = lex.find(card => card.id === "total-noun");
  assert.equal(total.example, "Your total is forty dollars.");
  assert.equal(total.examples[1].en, "Does that total include tax?");
  assert.deepEqual(total.miniDialogue.map(t => [t.en, t.yue]), total.examples.slice(0, 2).map(t => [t.en, t.yue]));
  const { pairs } = read("release-evidence/context-audio.json");
  for (const row of [office, total, ...total.examples, ...total.miniDialogue]) {
    assert.equal(pairs[row.audio]?.text, caption(row), row.audio);
  }
});
