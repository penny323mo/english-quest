import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = id => JSON.parse(fs.readFileSync(new URL(`../content/lessons/${id.toLowerCase()}.json`, import.meta.url)));
test('W10 and J22 meaning questions identify one target word', () => {
 const w = read('W10'), j = read('J22');
 for (const [index, word] of [[2,'apology'],[3,'sincere']]) assert.ok(w.quiz[index].prompt.endsWith(`呢句入面，${word} 係咩意思？`));
 for (const [index,word,meaning] of [[0,'engraving','刻字'],[1,'design proof','設計校對稿'],[2,'wedding','婚禮']]) {
  assert.ok(j.understand[index].prompt.endsWith(`呢句入面，${word} 係咩意思？`));
  assert.equal(j.understand[index].explain, `${word} 係「${meaning}」。`);
 }
 assert.deepEqual(w.quiz.slice(2,4).map(q => q.choices[q.answer]), ['道歉','誠懇']);
 assert.deepEqual(j.understand.map(q=>q.choices[q.answer]), ['刻字','校對稿','婚禮']);
});
test('D3 uses agent prompts and tenant responses with exact existing audio references', () => {
 const d = read('D3');assert.equal(d.roleplay.you,'tom');
 for (const [i,turn] of d.roleplay.turns.entries()) {
  const partner=d.dialogue.find(l=>l.id===`d3-l${2*i+1}`);
  const model=d.dialogue.find(l=>l.id===`d3-l${2*i+2}`);
  assert.equal(turn.partnerId,partner.speaker);
  assert.equal(turn.partner,partner.speakerLabel);
  assert.equal(model.speaker,d.roleplay.you);
  assert.equal(turn.line,partner.text);assert.equal(turn.expect,model.text);
  assert.equal(partner.say,turn.line);assert.equal(model.say,turn.expect);
  assert.equal(turn.audio,partner.audio);assert.equal(turn.audioSlow,partner.audioSlow);
  assert.equal(turn.modelAudio,model.audio);assert.equal(turn.modelSlow,model.audioSlow);
  for (const word of turn.keywords) assert.ok(turn.expect.toLowerCase().includes(word.toLowerCase()));
 }
 assert.deepEqual(d.roleplay.turns[1].keywords,['deposit','rent']);
 assert.deepEqual(d.roleplay.turns[2].keywords,['lease','fee']);
});
test('W1 shadow and first partner text match the existing spoken line', () => {
 const d=read('W1');const line=d.dialogue.find(l=>l.id==='w1-l2');
 assert.equal(d.shadow.lineId,line.id);assert.equal(d.shadow.hint,line.text);
 const turn=d.roleplay.turns[0];assert.equal(turn.line,line.text);
 assert.equal(turn.line,line.say);assert.equal(turn.audio,line.audio);assert.equal(turn.audioSlow,line.audioSlow);
 assert.equal(turn.partnerId,line.speaker);
});
test('a learner repeating a shadow recording sees exactly its transcript', () => {
 const path=JSON.parse(fs.readFileSync(new URL('../content/path.json',import.meta.url)));
 for(const entry of path.units.flatMap(unit=>unit.lessons)){
  const lesson=read(entry.id);
  const line=lesson.dialogue.find(row=>row.id===lesson.shadow.lineId);
  assert.equal(lesson.shadow.hint,line.text,entry.id);
 }
});

test('the receptionist answers an incoming call and the model covers the entire spelling request', () => {
 const w=read('W1');
 assert.doesNotMatch(w.dialogue[0].text,/calling from/i);
 const last=w.roleplay.turns.at(-1);
 assert.match(last.line,/spell/i);
 assert.doesNotMatch(last.line,/extension/i);
 assert.match(last.expect,/M E I/);
});

test('the officer addresses the traveller and the meeting model acknowledges the concern', () => {
 const t=read('T17'), w=read('W3');
 assert.match(t.roleplay.turns[0].line,/your bottles/i);
 assert.match(w.roleplay.turns[1].expect,/I see your point/i);
 assert.match(w.roleplay.turns[1].expect,/Mei/);
});

test("each shadow and role model earns its own words without partial-word matches", async () => {
  const { keywordHits, shadowKeywords } = await import("../web/src/speech-match.mjs");
  assert.deepEqual(keywordHits("friendship, clockwork, triplets", ["ship", "clock", "trip"]), []);
  assert.deepEqual(keywordHits("WE’LL try, again.", ["we'll", "try again"]), ["we'll", "try again"]);
  const path = JSON.parse(fs.readFileSync(new URL("../content/path.json", import.meta.url)));
  const failures = [];
  for (const {id} of path.units.flatMap(unit => unit.lessons)) {
    const lesson = read(id);
    const script = lesson.dialogue.find(row => row.id === lesson.shadow.lineId).text;
    const targets = shadowKeywords(script);
    assert.ok(targets.length, id);
    assert.deepEqual(keywordHits(script, targets), targets, id);
    for (const [index, turn] of lesson.roleplay.turns.entries()) {
      const hits = keywordHits(turn.expect, turn.keywords);
      for (const word of turn.keywords) if (!hits.includes(word)) failures.push([id, index, word]);
    }
  }
  assert.deepEqual(failures, []);
});

test("every shipped quiz gives feedback beyond the answer key", async () => {
  const { quizFeedback } = await import("../web/src/quiz-feedback.mjs");
  const load = name => JSON.parse(fs.readFileSync(new URL("../content/" + name + ".json", import.meta.url)));
  const byId = Object.fromEntries(load("lexicon").items.filter(i => !i.hidden).map(i => [i.id, i]));
  const missing = [];
  for (const {id} of load("path").units.flatMap(unit => unit.lessons)) {
    const lesson = read(id);
    for (const [index, item] of lesson.quiz.entries()) {
      const text = quizFeedback(item, lesson.lemmas, byId);
      if (!text || text === item.choices[item.answer] || text.includes("undefined")) missing.push([id, index]);
    }
  }
  assert.deepEqual(missing, []);
});

test("a wrong listening answer gets its exact comparison clip when there is one", async () => {
  const { contrastWord } = await import("../web/src/quiz-feedback.mjs");
  const load = name => JSON.parse(fs.readFileSync(new URL("../content/" + name + ".json", import.meta.url)));
  const lex = load("lexicon").items.filter(i => !i.hidden);
  const clips = load("word-audio").items;
  const unavailable = new Set();
  for (const {id} of load("path").units.flatMap(unit => unit.lessons)) {
    const lesson = read(id);
    for (const item of lesson.quiz.filter(q => q.type === "listen")) {
      for (const [index, choice] of item.choices.entries()) {
        if (index === item.answer) continue;
        const match = contrastWord(choice, lesson, lex, clips);
        if (!match) unavailable.add(choice);
        else {
          assert.notEqual(match, item.lemma);
          assert.equal(lex.find(i => i.id === match).lemma.toLowerCase(), choice.toLowerCase());
          assert.ok(clips[match].audio);
        }
      }
    }
  }
  // Never invent speech for choices outside the verified word bank.
  assert.deepEqual([...unavailable].sort(), ["bed", "cat", "tour", "water-resistant"]);
});
