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
    ["t1-l1", /你本護照/],
    ["t1-l2", /我嘅護照/],
    ["t2-l2", /我嘅登機證同護照/],
    ["r4-l6", /我唔要甜品.*我哋/],
    ["r5-l2", /我哋.*兩張單.*你哋/],
    ["d13-l8", /我哋.*幫你預約.*覆診/],
    ["j16-l5", /我哋.*首字母/],
    ["j20-l7", /我張收據/],
    ["j20-l8", /你張收據.*總價/],
    ["d5-l8", /你嘅追蹤號碼.*收據/],
    ["w1-l5", /幫你轉駁.*你嘅回電號碼/],
    ["w8-l1", /我哋嘅設計工作/],
    ["j22-l6", /我今晚.*電郵.*畀你.*我哋.*刻字/],
    ["t10-l8", /我哋.*你嘅行李.*你間酒店房/],
    ["t19-l8", /我哋.*幫你.*海景房/],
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
  assert.match(meaning("j20", 2), /我張收據/);
  assert.match(lesson("j20").chunks[2].glossYue, /我張收據/);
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

const evidence = JSON.parse(readFileSync(new URL("../release-evidence/pronoun-audio.json", import.meta.url)));
const cleaned = s => s.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/ +/g, " ");

test("F2 uses the same Alex in the greeting, introduction and spelling at both speeds", () => {
  // Different recognisers use A-L-E-X, A.L.E.X. or A L E X.
  const normalise = s => cleaned(s).replace(/\ba l e x$/, "alex");
  const speaker = lines.get("name-demo-greeting").kokoroSpeaker;
  assert.ok(Number.isInteger(speaker));
  for (const [part, expected] of [
    ["greeting", "Good morning. My name is Alex."],
    ["intro", "My name is Alex."],
    ["spell", "My name is Alex. A, L, E, X."],
  ]) {
    const demo = lines.get("name-demo-" + part);
    assert.equal(demo.text, expected);
    assert.equal(demo.kokoroSpeaker, speaker);
    assert.equal(demo.audioSlow, demo.audio.replace(".mp3", "-slow.mp3"));
    const pair = evidence.pairs[demo.audio];
    assert.ok(pair, demo.audio);
    for (const speed of ["normal", "slow"]) {
      for (const text of Object.values(pair[speed].transcripts)) {
        assert.equal(normalise(text), normalise(expected), demo.id);
      }
    }
  }
});

test("both speeds match the checked pronoun audio, including the learner's role in W10", () => {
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
  const required = new Map([
    ["assets/audio/lines/d14-l6.mp3", "Yes. I will note that damage because the box is split."],
    ["assets/audio/lines/r10-l2.mp3", "Hot or iced for that latte?"],
    ["assets/audio/lines/f3-l3.mp3", "What time is it, please?"],
    ["assets/audio/lines/t1-l1.mp3", "Good afternoon. Where are you flying today? May I see your passport?"],
    ["assets/audio/lines/t1-l2.mp3", "I'm flying to Hong Kong. Here is my passport."],
    ["assets/audio/lines/d12-l3.mp3", "Sure. What are your symptoms?"],
    ["assets/audio/lines/j18-l1.mp3", "My watch has stopped. Can you change the battery?"],
    ["assets/audio/lines/j20-l8.mp3", "Yes. Your receipt shows the weight, the purity, and the full price."],
    ["assets/audio/lines/j11-l4.mp3", "I prefer it understated. I'd keep this gold piece as a quiet investment."],
    ["assets/audio/lines/w10-l3.mp3", "Should we offer her a full refund?"],
    ["assets/audio/lines/w10-l5.mp3", "How much store credit should we offer her?"],
    ["assets/audio/words/your-det-md0.mp3", "May I see your boarding pass?"],
    ["assets/audio/words/your-det-md1.mp3", "Here it is. Is your lane for this flight?"],
    ["assets/audio/words/we-pron-md0.mp3", "We need two seats together."],
  ]);
  for (const [file, caption] of required) {
    assert.equal(evidence.pairs[file]?.caption, caption, file);
    if (/\/(w10|j11)-l/.test(file)) {
      const id = file.split("/").at(-1).split("-")[0];
      const turn = lesson(id).roleplay.turns.find(turn => turn.modelAudio === file);
      assert.equal(turn.expect, caption);
      assert.equal(turn.modelSlow, file.replace(".mp3", "-slow.mp3"));
    }
  }
  const nia = lesson("j11").dialogue.filter(row => row.speaker === "nia");
  assert.ok(nia.length > 1);
  for (const row of nia) {
    assert.equal(voices.get(row.audio), nia[0].kokoroSpeaker, row.id);
  }
  // These linked words were previously dropped, added or heard as another person.
  for (const path of [
    "words/following-up-phrase-md1", "words/bilingual-adj-ex3",
    "lines/j7-l1", "lines/j18-l7", "lines/r14-l4",
  ]) {
    assert.ok(evidence.pairs["assets/audio/" + path + ".mp3"], path);
  }
  const pronouns = text => text.toLowerCase().match(
    /\b(?:i|we|you|he|she|it|they|me|us|him|her|them|mine|yours|ours|your|our|my|his|hers|its|their|theirs|these|this|those|that|which|what|who|whom|whose|anything|something|nothing|everything|someone|everyone|nobody|anybody|both|each)\b/g,
  ) ?? [];
  for (const [file, pair] of Object.entries(evidence.pairs)) {
    assert.equal(voices.get(file), pair.speaker, file);
    assert.equal(scripts.get(file), pair.caption, file);
    const match = file.match(/^assets\/audio\/lines\/([a-z]+\d+)-l\d+\.mp3$/);
    if (match) {
      const row = lesson(match[1]).dialogue.find(line => line.audio === file);
      assert.equal(row?.text, pair.caption, file);
      assert.equal(row.kokoroSpeaker, pair.speaker, file);
      assert.equal(row.audioSlow, file.replace(".mp3", "-slow.mp3"));
    }
    for (const speed of ["normal", "slow"]) {
      const path = speed === "slow" ? file.replace(".mp3", "-slow.mp3") : file;
      const bytes = readFileSync(new URL("../" + path, import.meta.url));
      assert.equal(createHash("sha256").update(bytes).digest("hex"), pair[speed].sha256, path);
      for (const model of ["base.en", "small.en", "parakeet"]) {
        const transcript = pair[speed].transcripts[model];
        if (file === which.audio) {
          assert.match(transcript.trim(), /^(?:which|witch)[.!?]?$/i, path + " " + model);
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

test("J22 identifies who finishes the lettering and T3 asks how to join the network", () => {
  const order = lesson("j22");
  const question = order.dialogue[2];
  const reply = order.dialogue[3];
  assert.match(question.text, /^Can you finish the plain lettering.*wedding on Saturday\?/);
  assert.match(reply.text, /We'll finish it on Friday.*before the wedding/);
  assert.match(question.glossYue, /星期六.*你哋/);
  assert.match(reply.glossYue, /我哋.*星期五/);
  assert.equal(order.roleplay.turns[0].expect, question.text);
  assert.equal(order.roleplay.turns[1].line, reply.text);
  assert.equal(order.chunks[0].pattern.replace("___", "rush"), order.dialogue[0].text);
  assert.equal(order.chunks[1].pattern.replace("___", "lettering"), question.text);
  assert.equal(order.build[0].choices[order.build[0].answer], question.text);
  assert.ok(order.quiz.some(q => q.prompt.replace("___", "wedding").startsWith(question.text)));
  const card = read("lexicon").items.find(item => item.id === "lettering-noun");
  assert.match(card.example, /^We can finish the lettering/);
  assert.match(card.miniDialogue[0].en, /Can you finish the lettering/);
  assert.match(card.miniDialogue[1].en, /we can finish it/);
  const hotel = lesson("t3");
  assert.match(hotel.dialogue[3].text, /tell me the wifi password and how to join the network/);
  assert.equal(hotel.roleplay.turns[1].expect, hotel.dialogue[3].text);
  for (const row of [question, reply, hotel.dialogue[3], card, ...card.miniDialogue]) {
    assert.ok(evidence.pairs[row.audio], row.audio);
  }
});

test("demonstratives identify a specific sample, dish and damaged box in context", () => {
  const work = lesson("w8");
  const sample = work.dialogue[2];
  assert.match(work.dialogue[1].text, /Which sample.*who is looking after it/);
  assert.match(sample.text, /The blue sample is late, and I'm looking after it/);
  assert.match(sample.glossYue, /藍色.*我.*負責/);
  assert.equal(work.roleplay.turns[0].expect, sample.text);
  assert.equal(work.build[0].choices[work.build[0].answer], sample.text);
  assert.match(work.build[0].explain, /it.*樣辦/);
  const meal = lesson("r7");
  const request = meal.dialogue[4];
  assert.match(request.text, /bring us a dessert after you replace that dish/);
  assert.match(request.glossYue, /換.*餸.*我哋.*一份甜品/);
  assert.equal(meal.shadow.hint, request.text);
  const turn = meal.roleplay.turns.find(t => t.modelAudio === request.audio);
  assert.equal(turn.expect, request.text);
  assert.deepEqual(turn.keywords, ["dish", "dessert"]);
  assert.match(lesson("d14").dialogue[5].glossYue, /我會記低.*損壞/);
  for (const row of [sample, request, lesson("d14").dialogue[1]]) {
    assert.ok(evidence.pairs[row.audio], row.audio);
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
