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

test("shop and data remain clear outside the main lesson, with voiced verb endings", () => {
  const { pairs } = read("release-evidence/context-audio.json");
  const take = name => pairs["assets/audio/words/" + name + ".mp3"];
  for (const key of ["after-prep-ex2", "never-adv-ex2"]) {
    assert.match(take(key).text, /close the shop/);
    assert.ok(take(key).say.includes("[[klˈoʊz]] the shop"));
  }
  for (const key of ["unlimited-adj-ex2", "unlimited-adj-md1"]) {
    assert.match(take(key).text, /use data all month/);
    assert.ok(take(key).say.includes("[[jˈuːz]] data"));
  }
  assert.match(take("cover-my-shift-phrase-ex2").text, /^Amy can cover my shift.*shop/);
  assert.match(take("lustre-noun-ex3").text, /shop lights.*lustre/);
});

test("W7 identifies the same colleague and shop in the recording and every exercise", () => {
  const lesson = read("content/lessons/w7.json");
  const item = lesson.dialogue.find(t => t.id === "w7-l5");
  const turn = lesson.roleplay.turns.find(t => t.modelAudio === item.audio);
  assert.match(item.text, /^Amy can cover my shift at the shop this morning/);
  assert.equal(lines.find(t => t.id === item.id).text, item.text);
  assert.equal(read("release-evidence/context-audio.json").pairs[item.audio]?.text, item.text);
  assert.equal(lesson.shadow.hint, item.text);
  assert.equal(turn.expect, item.text);
  assert.deepEqual(turn.keywords, ["Amy", "shift"]);
  assert.ok(lesson.chunks.some(t => t.example === item.text));
  assert.ok(lesson.build.some(t => t.type === "order" && t.answer.join(" ") === "Amy can cover my shift"));
  assert.doesNotMatch(JSON.stringify(lesson), /\bMei\b/);
});

test("D4 top-ups, paper bags and tax use checked recordings and connected answers", () => {
  const { pairs } = read("release-evidence/context-audio.json");
  const [top, data, bag, tax] = ["top-up-noun", "data-noun", "bag-noun", "tax-noun"].map(id => lex.find(c => c.id === id));
  const gap = read("content/lessons/d4.json").chunks.find(c => c.answer === "enough");
  assert.equal(gap.pattern.replace("___", gap.answer), top.example);
  assert.equal(gap.example, top.example);
  assert.match(top.example, /give me enough data/);
  assert.match(data.examples[2].en, /videos.*mobile data/);
  assert.match(top.miniDialogue[1].en, /counter/);
  assert.match(bag.miniDialogue[1].en, /paper bag/i);
  assert.match(tax.miniDialogue[0].en, /^Where/);
  assert.match(tax.miniDialogue[1].en, /receipt/);
  for (const card of [top, data, bag, tax]) {
    for (const ref of [...card.examples, ...card.miniDialogue]) {
      assert.equal(pairs[ref.audio]?.text, ref.en, ref.audio);
    }
  }
});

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
    const match = file.match(/^assets\/audio\/lines\/([a-z]+\d+)-[lma]\d+\.mp3$/);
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

test("the address, flight and telephone examples model the intended word senses", () => {
  const { pairs } = read("release-evidence/context-audio.json");
  for (const key of ["lines/f1-l1", "lines/f3-l1", "lines/f5-l2", "lines/t1-m1", "words/from-prep",
    "words/tourist-noun-ex2", "words/tourist-noun-md1", "words/hong-kong-noun-ex2",
    "words/hong-kong-noun-ex3", "words/hong-kong-noun-md1", "words/destination-noun-ex3"]) {
    const pair = pairs["assets/audio/" + key + ".mp3"];
    assert.ok(pair, key);
    if (key !== "lines/f1-l1" && key !== "lines/f3-l1") assert.match(pair.text, /Hong Kong/);
  }
  const f5 = read("content/lessons/f5.json");
  const from = f5.dialogue.find(line => line.id === "f5-l2");
  assert.equal(from.text, f5.shadow.hint);
  assert.match(from.say, /Hong Kong.*\[\[lˈɪv\]\]/);
  assert.ok(f5.roleplay.turns.some(t => t.expect === from.text && t.modelAudio === from.audio && t.modelSlow === from.audioSlow));
  const call = lex.find(card => card.id === "transfer-verb").examples[2];
  assert.match(call.en, /transfer my call to the front desk/);
  assert.match(call.yue, /電話.*前台/);
  assert.match(call.say, /tɹænsfˈɜːɹ/);
  const shift = lex.find(card => card.id === "cover-my-shift-phrase").miniDialogue;
  assert.ok(shift.every(t => /Monday morning/.test(t.en)));
  assert.match(shift[1].en, /cover your shift/);
});

test("the hotel and buffet exercises practise the same sentence the learner hears", () => {
  const hotel = read("content/lessons/t19.json");
  const order = hotel.build.find(q => q.type === "order" && q.tokens.includes("Maintenance"));
  const room = hotel.dialogue.find(line => line.id === "t19-l8");
  assert.equal(order.answer.join(" "), room.text);
  const meal = read("content/lessons/r15.json");
  const fill = meal.chunks.find(q => q.answer === "buffet");
  const buffet = meal.dialogue.find(line => line.id === "r15-l2");
  assert.equal(fill.pattern.replace("___", fill.answer), buffet.text);
  assert.equal(fill.example, buffet.text);
  assert.equal(fill.glossYue, buffet.glossYue);
});
