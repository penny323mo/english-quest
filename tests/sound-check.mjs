import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { beginnerLesson, lessonOpen, todayLesson } from "../web/src/unlock.mjs";
import { parseRoute } from "../web/src/route.mjs";
import { emptyPersisted, exportJson, importJson } from "../web/src/persist.mjs";

const profile = { name:"May", goal:"work", level:"new", minutes:10, sound:true, jyutping:false, xp:7, streak:2, lastActive:null };
const roundTrip = (extra = {}) => importJson(exportJson({ ...emptyPersisted(), profile:{ ...profile, ...extra } })).profile;
const check = { date:"2026-12-13", scores:["pass","miss","skip"] };

test("sound check preserves a mixed result across backups without awarding progress", () => {
  assert.deepEqual(roundTrip(), profile);
  assert.deepEqual(roundTrip({ soundCheck:check }), { ...profile, soundCheck:check });
  for (const bad of [null, {}, {...check,date:"2026-02-29"}, {...check,scores:["pass","pass"]},
    {...check,scores:["skip","skip","skip"]}, {...check,scores:["pass",false,"skip"]}]) {
    assert.deepEqual(roundTrip({ soundCheck:bad }), profile);
  }
});

const content = file => JSON.parse(readFileSync(new URL("../content/" + file + ".json", import.meta.url)));
const shipped = content("path").units.flatMap(u => u.lessons).filter(l => !l.soon && !content("lessons/" + l.id.toLowerCase()).hidden).map(l => l.id);

test("the three listening topics recommend a starting point without marking lessons as earned", () => {
  const goals = { foundation:"F1", daily:"D4", restaurant:"R1", travel:"T1", work:"W1", jewellery:"J1" };
  for (const [goal, expected] of Object.entries(goals)) {
    const direct = todayLesson(goal, {}, shipped);
    assert.equal(direct, expected);
    assert.equal(beginnerLesson("new", {}, ["pass","pass","pass"]) ?? direct, expected);
    assert.equal(beginnerLesson("new", {}, ["pass","miss","skip"]) ?? direct, "F1");
    assert.equal(beginnerLesson("some", {}, ["pass","miss","skip"]) ?? direct, expected);
    assert.ok(lessonOpen(expected, goal, {}, shipped));
    assert.ok(!lessonOpen("F3", goal, {}, shipped));
    assert.ok(lessonOpen("F3", goal, { F2:{} }, shipped));
  }
});

test("each studio comparison uses the published English script and both corresponding audio files", () => {
  const pairs = content("listening-pairs");
  const wordClips = content("word-audio").items;
  const words = new Map(content("lexicon").items.map(row => [row.id,row]));
  const lines = new Map(content("lines").map(row => [row.id,row]));
  assert.equal(pairs.length, 7);
  assert.equal(new Set(pairs.map(p => p.id)).size, 7);
  assert.ok(["vowel","greeting","number"].every(id => pairs.some(p => p.id === id)));
  for (const pair of pairs) {
    assert.ok(shipped.includes(pair.hero));
    assert.equal(parseRoute("#/review/studio/" + pair.id).pair, pair.id);
    assert.equal(pair.clips.length, 2);
    assert.notEqual(pair.clips[0].meaning, pair.clips[1].meaning);
    assert.notEqual(pair.clips[0].id, pair.clips[1].id);
    for (const clip of pair.clips) {
      const source = lines.get(clip.id) ?? wordClips[clip.id];
      assert.equal(clip.text, source.text ?? words.get(clip.id).lemma);
      assert.equal(clip.ipa, words.get(clip.id)?.ipa ?? "");
      assert.notEqual(clip.audio, clip.audioSlow);
      for (const role of ["audio","audioSlow"]) {
        assert.equal(clip[role], source[role]);
        assert.ok(readFileSync(new URL("../" + clip[role], import.meta.url)).length > 400);
      }
    }
  }
});
