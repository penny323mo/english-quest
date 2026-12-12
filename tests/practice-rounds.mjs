import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { emptyPersisted, importJson, exportJson } from "../web/src/persist.mjs";

const load = name => JSON.parse(readFileSync(new URL("../content/" + name + ".json", import.meta.url)));
const learner = { name: "Kai", level: "new", goal: "work", minutes: 10, sound: false, jyutping: false, xp: 0, streak: 0, lastActive: null };
const backup = profile => importJson(exportJson({ ...emptyPersisted(), profile })).profile;

test("an old backup stays readable and a missed question survives a round trip", () => {
  assert.deepEqual(backup(learner), learner);
  const retries = { "F1.0.123abc": { due: "2026-12-14", step: 0 } };
  assert.deepEqual(backup({ ...learner, retries }).retries, retries);
  const invalid = { "F2.0.123abc": { due: "2026-02-31", step: 1 }, "F4.1.2": { due: "2026-12-14", step: -1 } };
  assert.deepEqual(backup({ ...learner, retries: { ...invalid, ...retries } }).retries, retries);
});

test("every branch offers two possible replies and a repair, with exact normal and slow recordings", () => {
  const lines = new Map(load("lines").map(row => [row.id, row]));
  const scenes = load("missions");
  assert.deepEqual(scenes.map(s => s.id), ["cafe", "travel", "work"]);
  for (const scene of scenes) {
    assert.equal(scene.variants.length, 2);
    assert.notEqual(scene.variants[0].opening.text, scene.variants[1].opening.text);
    for (const variant of scene.variants) {
      assert.equal(variant.paths.length, 2);
      assert.notEqual(variant.paths[0].question.text, variant.paths[1].question.text);
      const clips = [variant.opening];
      for (const path of variant.paths) {
        assert.equal(path.replies.length, 2);
        assert.equal(path.misses.length, 2);
        assert.equal(new Set([...path.replies, ...path.misses].map(x => x.text)).size, 4);
        for (const miss of path.misses) assert.ok(miss.feedback.length > 6);
        clips.push(path.choice, path.question, ...path.replies, path.repair);
      }
      for (const clip of clips) {
        const row = lines.get(clip.id);
        assert.equal(row.text, clip.text, clip.id);
        assert.ok(row.glossYue);
        for (const suffix of ["", "-slow"]) {
          const file = "assets/audio/lines/" + clip.id + suffix + ".mp3";
          assert.equal(row[suffix ? "audioSlow" : "audio"], file);
          assert.ok(readFileSync(new URL("../" + file, import.meta.url)).length > 400);
        }
      }
    }
  }
});

test("misses return on the Macau calendar, with no same-day clearance or mismatched content", async () => {
  const { retryKey, nextRetries } = await import("../web/src/rounds.mjs");
  const item = load("lessons/f1").quiz[0];
  const id = retryKey("F1", 0, item);
  assert.notEqual(id, retryKey("F1", 0, { ...item, answer: 1 }));
  let queue = nextRetries({}, id, false, "2026-12-31");
  assert.deepEqual(queue[id], { due: "2027-01-01", step: 0 });
  assert.deepEqual(nextRetries(queue, id, true, "2026-12-31"), queue);
  queue = nextRetries(queue, id, false, "2027-01-01");
  assert.equal(queue[id].due, "2027-01-02");
  assert.deepEqual(nextRetries(queue, id, true, "2027-01-01"), queue);
  queue = nextRetries(queue, id, true, "2027-01-02");
  assert.deepEqual(queue[id], { due: "2027-01-05", step: 1 });
  assert.deepEqual(nextRetries(queue, id, true, "2027-01-05"), {});
});

test("hints survive reload, replay never upgrades a guided day and a new variant earns retention", async () => {
  const { nextMission, weekStart, variantFor } = await import("../web/src/rounds.mjs");
  const sunday = "2026-12-13", monday = "2026-12-14", tuesday = "2026-12-15";
  assert.equal(weekStart(sunday), "2026-12-07");
  assert.equal(weekStart(monday), monday);
  assert.notEqual(variantFor(sunday), variantFor(monday));
  let cafe = nextMission(undefined, sunday, "help");
  cafe = backup({ ...learner, missions: { cafe } }).missions.cafe;
  assert.equal(cafe.outcome, "help");
  cafe = nextMission(cafe, sunday, "finish");
  assert.equal(cafe.outcome, "guided");
  assert.deepEqual(nextMission(cafe, sunday, "finish"), cafe);
  assert.equal(cafe.solo, undefined);
  cafe = nextMission(cafe, monday, "finish");
  assert.equal(cafe.solo, monday);
  assert.equal(cafe.retained, undefined);
  assert.equal(nextMission(cafe, "2026-12-16", "finish").retained, undefined);
  cafe = nextMission(cafe, tuesday, "finish");
  assert.equal(cafe.retained, tuesday);
  assert.deepEqual(backup({ ...learner, missions: { cafe, alien: cafe } }).missions, { cafe });
});

test("all published questions survive a retry-queue backup with unique IDs", async () => {
  const { retryKey } = await import("../web/src/rounds.mjs");
  const retries = {};
  for (const entry of load("path").units.flatMap(unit => unit.lessons)) {
    if (entry.soon) continue;
    const lesson = load("lessons/" + entry.id.toLowerCase());
    if (lesson.hidden) continue;
    lesson.quiz.forEach((q, i) => {
      const key = retryKey(lesson.id, i, q);
      assert.ok(!Object.hasOwn(retries, key));
      retries[key] = { due: "2026-12-18", step: 0 };
    });
  }
  assert.equal(Object.keys(retries).length, 457);
  assert.deepEqual(backup({ ...learner, retries }).retries, retries);
});

test("rebuilding the dialogue manifest keeps both speakers and their recorded scripts", () => {
  const generated = execFileSync("python3", ["-B", "-c", [
    "import json",
    "from scripts.emit_content import mission_lines",
    "print(json.dumps(list(mission_lines())))",
  ].join("\n")], { cwd: new URL("../", import.meta.url) });
  assert.deepEqual(JSON.parse(generated), load("lines").filter(line => line.id.startsWith("quest-")));
});
