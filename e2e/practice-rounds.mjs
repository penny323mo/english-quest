import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { preview } from "vite";
import { chromium, webkit } from "playwright";
import { variantFor } from "../web/src/rounds.mjs";

const scenes = JSON.parse(await fs.readFile(new URL("../content/missions.json", import.meta.url)));
const server = await preview({ preview: { host: "127.0.0.1", port: 0, strictPort: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/english-quest/?trial=1";
const tap = (page, name) => page.getByRole("button", { name, exact: true }).click();
const see = (page, text) => page.getByText(text, { exact: true }).first().waitFor();

async function check(page, engine) {
  const shots = process.env.EQ_SHOTS;
  async function capture(id) {
    if (!shots) return;
    await fs.mkdir(shots, { recursive:true });
    await page.screenshot({ path: shots + "/" + engine + "-" + id + ".png" });
  }
  async function visit(date) {
    await page.clock.setFixedTime(new Date(date + "T08:00:00+08:00"));
    await page.goto(url + "#/review");
    await page.reload();
    await see(page, "本週情境挑戰");
  }
  async function save() {
    await page.goto(url + "#/settings");
    const pending = page.waitForEvent("download");
    await tap(page, "匯出進度");
    return JSON.parse(await fs.readFile(await (await pending).path(), "utf8"));
  }
  await page.clock.setFixedTime(new Date("2026-12-13T00:00:00Z"));
  await page.goto(url);
  await tap(page, "即試第一課");
  await tap(page, "入去場景");
  const initial = await save();
  const lessonCursor = {lessonId:"F1",beat:8,sub:0,quizScore:0,quizAnswered:0};
  const buffer = Buffer.from(JSON.stringify({...initial,lessonCursor}));
  await page.locator('input[type="file"]').setInputFiles({name:"quiz.json",mimeType:"application/json",buffer});
  await tap(page, "確定匯入");
  await see(page, "已匯入呢部機。");
  await page.goto(url+"#/lesson/F1");
  await tap(page,"繼續");
  await tap(page,"播放");
  await page.locator("button.choice").filter({hasText:/sheep$/}).click();
  await tap(page,"繼續");
  await tap(page,"跳過呢題");
  const wrong = await save();
  assert.equal(Object.keys(wrong.profile.retries).length,1);
  for (const [date, due, count] of [["2026-12-13","2026-12-14",1],["2026-12-14","2026-12-17",1],["2026-12-17",null,0]]) {
    await visit(date);
    await page.getByRole("link", {name:/錯題重練/}).click();
    const answer=page.locator("button.choice").filter({hasText:/ship$/});
    await answer.waitFor();
    assert.ok(await answer.isDisabled());
    await tap(page, "播放");
    await answer.click();
    await see(page, "啱晒");
    await tap(page,"繼續");
    await see(page, "今輪完成");
    const snapshot=await save();
    const entries=Object.values(snapshot.profile.retries??{});
    assert.equal(entries.length,count);
    if (count) assert.equal(entries[0].due,due);
    assert.deepEqual(snapshot.lessonCursor,wrong.lessonCursor);
    assert.equal(snapshot.profile.xp,initial.profile.xp);
  }

  for (const [day, date] of ["2026-12-18","2026-12-19","2026-12-20"].entries()) {
    await visit(date);
    const idx=variantFor(date);
    for (const scene of scenes) {
      const variant=scene.variants[idx];
      const paths=day===0 ? variant.paths : day===1 ? [...variant.paths].reverse() : variant.paths.slice(0,1);
      for (const [index, path] of paths.entries()) {
        await page.getByRole("link",{name:new RegExp(scene.title)}).click();
        await see(page,variant.opening.text);
        if (day===0 && index===0) {
          await tap(page,"睇提示");
          await page.reload();
          await see(page,variant.opening.text);
        }
        await tap(page,path.choice.text);
        await see(page,path.question.text);
        if (day===0 && scene.id==="cafe" && index===0) {
          // Interrupt the learner's model with the other speaker. A late
          // rejection from the old element must not label the new clip broken.
          await page.evaluate(() => {
            const proto = HTMLAudioElement.prototype;
            const play = proto.play;
            proto.play = function () {
              proto.play = play;
              return new Promise((_, reject) => { window.rejectOld = reject; });
            };
          });
          await page.locator(".player-turn button").first().click();
          await page.locator(".speaker-turn button").last().click();
          await page.evaluate(() => window.rejectOld(new DOMException("interrupted", "AbortError")));
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          assert.equal(await page.locator(".mission-audio [role=alert]").count(), 0);
        }
        if (day===0) {
          await tap(page,path.misses[index].text);
          await see(page,path.repair.text);
          await see(page,path.misses[index].feedback);
          if (scene.id==="cafe" && !index) await capture("repair");
        }
        if (day===1 && scene.id==="travel" && !index) await capture("travel");
        await tap(page,path.replies[index].text);
        await see(page,path.result);
        // Cover both valid sentences and both repairs. A replay that needs
        // help must not downgrade the first independent result.
        if (day < 2) {
          await tap(page, "試另一個做法");
          await tap(page, path.choice.text);
          for (const error of path.misses) {
            await tap(page, error.text);
            await see(page, error.feedback);
            await see(page, path.repair.text);
          }
          await tap(page, path.replies[1 - index].text);
          await see(page, path.result);
        }
        await page.getByRole("link",{name:"返練習"}).click();
        await see(page,"本週情境挑戰");
      }
    }
    if(day===2) await capture("badges");
    const snapshot=await save();
    assert.equal(snapshot.profile.xp,initial.profile.xp);
    for (const scene of scenes) {
      const record=snapshot.profile.missions[scene.id];
      assert.equal(record.outcome,day===0?"guided":"solo");
      assert.equal(record.retained,day===2?date:undefined);
    }
  }
  await visit("2026-12-21");
  await see(page,"本週自己揀啱 0 / 3");
  assert.equal(await page.getByText(/隔日再做到/).count(),3);
  for (const width of [320,390,844]) {
    await page.setViewportSize({width,height:width===844?390:670});
    assert.ok(await page.evaluate(()=>document.querySelector(".screen").scrollWidth<=innerWidth));
  }
}

try {
  for (const type of [chromium,webkit]) {
    const browser=await type.launch();
    try {
      const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
      page.setDefaultTimeout(8500);
      await check(page,type.name());
      console.log(type.name(),"retry, 12 branches, assisted and independent days, weekly reset and retention passed");
    } finally { await browser.close(); }
  }
} finally { server.httpServer.close(); }
