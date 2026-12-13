import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => JSON.parse(readFileSync(new URL("../content/" + file + ".json", import.meta.url)));
const lines = new Map(read("lines").map(line => [line.id, line]));
const lesson = id => read("lessons/" + id);
const meaning = (id, n) => {
  const question = lesson(id).understand[n];
  return question.choices[question.answer];
};

test("translations preserve speaker, group and recipient when English changes pronouns", () => {
  for (const [id, target] of [
    ["r9-l4", /我哋.*分開.*兩.*銀碼/],
    ["j13-l8", /我今晚.*報價.*我哋/],
    ["w11-l4", /二十五號.*加班.*冇計/],
    ["w11-l6", /加班.*你四月.*糧單/],
    ["w12-l1", /我哋.*我嘅績效面談/],
    ["w12-l8", /我哋.*新目標.*我會.*總結.*畀你/],
  ]) {
    const row = lesson(id.split("-")[0]).dialogue.find(line => line.id === id);
    assert.match(row.glossYue, target, id);
    assert.equal(lines.get(id).glossYue, row.glossYue, id);
  }
  assert.match(meaning("w11", 1), /加班.*冇計/);
  assert.match(meaning("w12", 2), /我哋.*我會.*畀你/);
  assert.match(lesson("j13").chunks[0].glossYue, /你哋.*標誌/);
  assert.match(lesson("j13").chunks[2].glossYue, /我哋公司/);
});

test("learner cards distinguish subject, object and possessive forms with examples", () => {
  const cards = new Map(read("lexicon").items.map(item => [item.id, item]));
  for (const [id, words] of [
    ["i-pron", ["I", "me"]], ["me-pron", ["me", "I"]], ["my-det", ["my", "mine"]],
    ["we-pron", ["we", "us"]], ["our-det", ["our", "ours"]], ["your-det", ["your", "yours"]],
    ["you-pron", ["you", "你哋"]], ["it-pron", ["it", "them"]],
    ["this-det", ["this", "these"]], ["these-det", ["these", "this"]],
    ["which-det", ["which", "what"]], ["what-det", ["what", "which"]],
    ["anything-pron", ["anything", "something"]], ["something-pron", ["something", "anything"]],
  ]) {
    const card = cards.get(id);
    const guidance = [card.note, card.usageNotes].join(" ");
    for (const word of words) {
      const pattern = /^[a-z]+$/i.test(word) ? new RegExp("\\b" + word + "\\b", "i") : new RegExp(word);
      assert.match(guidance, pattern, id);
    }
  }
  assert.doesNotMatch(cards.get("what-det").note, /wɑnt/);
});

test("Kokoro retains the pronoun before the stressed refund noun", () => {
  execFileSync("python3", ["tests/helpers/kokoro_pronouns.py"]);
});

test("both speeds match the checked pronoun audio, including the learner's role in W10", () => {
  const evidence = JSON.parse(readFileSync(new URL("../release-evidence/pronoun-audio.json", import.meta.url)));
  const items = read("lexicon").items;
  const scripts = new Map([...lines.values()].map(line => [line.audio, line.text]));
  const voices = new Map([...lines.values()].map(line => [line.audio, line.kokoroSpeaker]));
  for (const item of items) {
    voices.set(item.audio, item.kokoroSpeaker);
    scripts.set(item.audio, item.example);
    for (const turn of [...(item.examples ?? []), ...(item.miniDialogue ?? [])]) {
      scripts.set(turn.audio, turn.en);
      voices.set(turn.audio, turn.kokoroSpeaker);
    }
  }
  const which = read("word-audio").items["which-det"];
  scripts.set(which.audio, "which");
  voices.set(which.audio, which.speaker);
  const cleaned = s => s.toLowerCase().replace(/[^a-z ]/g, "").trim();
  const required = new Map([
    ["assets/audio/lines/w10-l3.mp3", "Should we offer her a full refund?"],
    ["assets/audio/lines/w10-l5.mp3", "How much store credit should we offer her?"],
    ["assets/audio/words/your-det-md0.mp3", "May I see your boarding pass?"],
    ["assets/audio/words/your-det-md1.mp3", "Here it is. Is your lane for this flight?"],
    ["assets/audio/words/we-pron-md0.mp3", "We need two seats together."],
  ]);
  for (const [file, caption] of required) {
    assert.equal(evidence.pairs[file].caption, caption);
    if (file.includes("/lines/")) {
      const turn = lesson("w10").roleplay.turns.find(turn => turn.modelAudio === file);
      assert.equal(turn.expect, caption);
      assert.equal(turn.modelSlow, file.replace(".mp3", "-slow.mp3"));
    }
  }
  // These linked words were previously dropped, added or heard as another person.
  for (const path of [
    "words/following-up-phrase-md1", "words/bilingual-adj-ex3",
    "lines/j7-l1", "lines/j18-l7", "lines/r14-l4",
  ]) {
    assert.ok(evidence.pairs["assets/audio/" + path + ".mp3"], path);
  }
  const pronouns = text => text.toLowerCase().match(
    /\b(?:i|we|you|he|she|it|they|me|us|him|her|them|mine|yours|ours|your|our|my|his|hers|its|their|theirs|these|this|those|which|what|anything|something)\b/g,
  ) ?? [];
  for (const [file, pair] of Object.entries(evidence.pairs)) {
    assert.equal(voices.get(file), pair.speaker, file);
    assert.equal(scripts.get(file), pair.caption, file);
    for (const speed of ["normal", "slow"]) {
      const path = speed === "slow" ? file.replace(".mp3", "-slow.mp3") : file;
      const bytes = readFileSync(new URL("../" + path, import.meta.url));
      assert.equal(createHash("sha256").update(bytes).digest("hex"), pair[speed].sha256, path);
      for (const model of ["base.en", "small.en", "parakeet"]) {
        const transcript = pair[speed].transcripts[model];
        if (file === which.audio) {
          assert.match(transcript, /\b(?:which|witch)\b/i, path + " " + model);
        } else {
          assert.deepEqual(pronouns(transcript), pronouns(pair.caption), path + " " + model);
        }
        if (required.has(file)) {
          assert.equal(cleaned(transcript), cleaned(required.get(file)), path + " " + model);
        }
      }
    }
  }
});

test("the same pronoun points to the correct object across explanations and practice", () => {
  const repair = lesson("j9");
  const clerk = repair.dialogue[4];
  assert.match(clerk.text, /review the receipt.*repair the clasp if the policy allows/);
  assert.equal(repair.roleplay.turns.find(t => t.modelAudio === clerk.audio).expect, clerk.text);
  const check = repair.quiz.find(q => q.prompt.includes(clerk.text));
  assert.match(check.choices[check.answer], /收據.*首飾扣/);

  const certificate = lesson("j19");
  const reply = certificate.dialogue.at(-1);
  assert.match(reply.text, /name on the report identifies the lab/);
  assert.match(meaning("j19", 2), /報告.*實驗室.*品牌/);
  assert.equal(certificate.chunks.at(-1).example, reply.text);
  assert.equal(certificate.build.at(-1).answer.join(" "), reply.text);
  for (const [id, noun] of [["j18-l7", "手錶"], ["r14-l4", "蛋糕"]]) {
    assert.match(lines.get(id).text, /pick it up/);
    assert.ok(lines.get(id).glossYue.includes(noun), id);
  }
  const cards = new Map(read("lexicon").items.map(c => [c.id, c]));
  assert.match(cards.get("three-num").miniDialogue[1].yue, /三個問題/);
  assert.match(cards.get("much-adv").miniDialogue[1].yue, /快車.*我哋/);
  assert.match(cards.get("noisy-adj").miniDialogue[1].yue, /我哋.*房/);
});
