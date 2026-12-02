import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const read = file => JSON.parse(readFileSync(new URL("../content/" + file, import.meta.url)));
const lessons = readdirSync(new URL("../content/lessons/", import.meta.url)).map(file => read("lessons/" + file));
const lines = new Map(read("lines.json").map(line => [line.audio, line]));

test("each visible card has at least two distinct playable examples of its sense", () => {
  const missing = read("lexicon.json").items.filter(card => !card.hidden && (
    new Set((card.examples || []).filter(e => e.audio && e.audioSlow && e.yue).map(e => e.en.toLowerCase())).size < 2
  ));
  assert.deepEqual(missing.map(card => card.id), []);
});

test("every live B2 lesson includes two recorded voices and a separate unscripted follow-up", () => {
  const advanced = lessons.filter(lesson => lesson.cefr === "B2" && !lesson.hidden);
  assert.equal(advanced.length, 5);
  for (const lesson of advanced) {
    assert.ok(lesson.dialogue.length >= 10 && lesson.dialogue.length <= 16, lesson.id);
    assert.ok(new Set(lesson.dialogue.map(line => lines.get(line.audio).kokoroSpeaker)).size >= 2, lesson.id);
    const challenge = lines.get(lesson.challenge.audio);
    assert.equal(challenge.text, lesson.challenge.text);
    assert.equal(challenge.audioSlow, lesson.challenge.audioSlow);
    assert.ok(!lesson.dialogue.some(line => line.audio === challenge.audio), lesson.id);
  }
});

test("every role-play partner and model subtitle matches the line attached to its playback button", () => {
  const differences = [];
  for (const lesson of lessons) {
    for (const [index, turn] of lesson.roleplay.turns.entries()) {
      for (const [key, text] of [[turn.audio, turn.line], [turn.modelAudio, turn.expect]]) {
        if (text !== lines.get(key)?.text) differences.push([lesson.id, index + 1, key, text]);
      }
    }
  }
  assert.deepEqual(differences, []);
});

test("foundation contrasts teach vowel quality and the first consonant of the weak form", () => {
  const f1 = read("lessons/f1.json");
  assert.match(f1.sound.note, /ðə/);
  assert.match(f1.sound.note, /舌位/);
  assert.match(read("lessons/t6.json").sound.note, /\/b\/.*\/l\//);
});

test("the pharmacy tasks teach how to ask about instructions and driving", () => {
  for (const id of ["d6", "t13"]) {
    const lesson = read("lessons/" + id + ".json");
    assert.doesNotMatch(JSON.stringify(lesson), /after meals is safer|extra symptom is a drug allergy|won't make you sleepy|six tablets/i);
    assert.match(lesson.dialogue.map(line => line.text).join(" "), /label/);
  }
});

test("pharmacy cards use label questions and contextual examples for dose and frequency", () => {
  const cards = read("lexicon.json").items.filter(i => !i.hidden);
  for (const card of cards) {
    const text = [card.example, ...card.examples.map(e => e.en), ...card.miniDialogue.map(e => e.en)].join("\n");
    assert.doesNotMatch(text, /the dosage is one tablet twice a day|^(?:please )?take (?:one|this|the) tablet (?:twice a day|after meals)|please take it three times a day|cough syrup works only if|white tablets need water|swallow the tablet with water/im, card.id);
  }
});

test("fixed lesson scripts retain recorded audio on devices without speech synthesis", () => {
  for (const line of lines.values()) {
    if (line.runtimeTts) assert.match(line.say, /\{\{learner/, line.id);
  }
});

test("the blind listening answer sheet describes the current recordings at both speeds", () => {
  const html = readFileSync(new URL("../release-evidence/listen.html", import.meta.url), "utf8");
  const release = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  assert.equal(html.match(/^const edition = "([^"]+)";$/m)?.[1], release);
  const cases = JSON.parse(html.match(/^const clips=(.*);$/m)[1]);
  const targets = new Map();
  const add = (normal, slow, text) => { targets.set(normal, text); targets.set(slow, text); };
  const words = read("word-audio.json").items;
  for (const card of read("lexicon.json").items) {
    add(card.audio, card.audioSlow, card.example);
    if (words[card.id]) add(words[card.id].audio, words[card.id].audioSlow, card.lemma);
    for (const row of [...(card.examples || []), ...(card.miniDialogue || [])]) add(row.audio, row.audioSlow, row.en);
  }
  for (const line of lines.values()) add(line.audio, line.audioSlow, line.text);
  for (const [path, expected, speed] of cases) {
    assert.equal(targets.get(path), expected, path);
    assert.equal(path.endsWith("-slow.mp3"), speed === "slow", path);
  }
});

test("practical word-order tasks ask for a complete, context-specific utterance", () => {
  const lessonIds = ["D7", "D8", "D9", "D10", "D13", "F6", "J15", "J17", "T6", "T11", "T12", "T14", "W8"];
  for (const id of lessonIds) {
    const task = lessons.find(lesson => lesson.id === id).build.find(row => row.type === "order");
    assert.match(task.promptYue, /「.+」/, id);
    assert.match(task.answer.join(" "), /^[A-Z].+[.!?]$/, id);
    assert.deepEqual([...task.tokens].sort(), [...task.answer].sort(), id);
  }
});

test("listening prompts leave the answer for the recording", () => {
  const instruction = /^(?:撳播放，揀你聽到嘅字。|你聽到邊個？|聽一次，揀你聽到嘅字[。.]|邊個有 \/θ\/？)$/;
  for (const lesson of lessons.filter(lesson => !lesson.hidden)) {
    for (const quiz of lesson.quiz.filter(quiz => quiz.type === "listen")) {
      assert.match(quiz.prompt, instruction, lesson.id + " " + quiz.lemma);
    }
  }
});

test("meaning questions name a distinct target and full-sentence answers preserve key details", () => {
  for (const lesson of lessons.filter(lesson => !lesson.hidden)) {
    const answers = new Map();
    for (const quiz of lesson.quiz.filter(quiz => quiz.type === "meaning")) {
      const answer = quiz.choices[quiz.answer];
      assert.doesNotMatch(quiz.prompt, /^(?:呢句|依句|嗰句)入面.+[？?]$|\b(?:in this sentence|the highlighted word)\b/i, lesson.id);
      const target = quiz.prompt.match(/^「(.+)」入面嘅「(.+)」係咩意思？$/);
      if (target) assert.ok(target[1].toLowerCase().includes(target[2].toLowerCase()), lesson.id);
      if (answers.has(quiz.prompt)) assert.equal(answers.get(quiz.prompt), answer, lesson.id);
      answers.set(quiz.prompt, answer);
    }
  }
  const meaningAnswers = id => lessons.find(lesson => lesson.id === id).quiz
    .filter(quiz => quiz.type === "meaning").map(quiz => quiz.choices[quiz.answer]);
  assert.match(meaningAnswers("T2")[0], /液體.*托盤.*拎出.*手提電腦/);
  assert.match(meaningAnswers("T2")[1], /直行.*舖頭.*閘口.*左手邊/);
  assert.match(meaningAnswers("R2")[0], /水.*唔好加冰/);
  assert.match(meaningAnswers("R2")[1], /雞.*加一份細沙律/);
});
