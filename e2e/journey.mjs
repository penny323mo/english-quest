import { checkLessonAnswers } from "./lesson-answers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { preview } from "vite";
import { chromium, webkit } from "playwright";

const server = process.env.EQ_ORIGIN ? null : await preview({ preview: {host:"127.0.0.1", port:0} });
const origin = process.env.EQ_ORIGIN || "http://127.0.0.1:" + server.httpServer.address().port + "/english-quest/";
const url = origin + "?trial=1";
const button = (page, name) => page.getByRole("button", {name, exact:true});
const route = JSON.parse(await fs.readFile("content/path.json","utf8")).units;
const ids = route.flatMap(unit => unit.lessons.filter(l => !l.soon).map(l => l.id));
assert.equal(ids.length, 91);
async function backup(page) {
  await page.goto(url + "#/settings");
  const getting = page.waitForEvent("download");
  await button(page, "匯出進度").click();
  return JSON.parse(await fs.readFile(await (await getting).path(), "utf8"));
}
async function check(page, engine) {
  const shot = async name => {
    assert.ok(await page.evaluate(() => [...document.querySelectorAll(".screen, .sheet")].every(e => e.scrollWidth <= e.clientWidth + 1)));
    if (!process.env.EQ_SHOTS) return;
    await fs.mkdir(process.env.EQ_SHOTS,{recursive:true});
    await page.screenshot({path:process.env.EQ_SHOTS + "/" + engine + "-" + name + ".png"});
  };
  await page.goto(url);
  await button(page, "即試第一課").click();
  await button(page, "入去場景").waitFor();
  const original = await backup(page);
  async function finish(id, prior) {
    await page.goto(url + "#/settings");
    const progress = Object.fromEntries(prior.map(key => [key,{at:"2026-01-01T00:00:00.000Z",xp:15}]));
    const lessonCursor = {lessonId:id, beat:9, sub:0, quizScore:0, quizAnswered:0};
    await page.locator('input[type="file"]').setInputFiles({name:"check.json", mimeType:"application/json",
      buffer:Buffer.from(JSON.stringify({...original, progress, lessonCursor}))});
    await button(page, "確定匯入").click();
    await page.getByText("已匯入呢部機。",{exact:true}).waitFor();
    await page.goto(url + "#/lesson/" + id);
    await button(page, "繼續").click();
    await button(page, "去溫習").click();
  }
  const badge = page.getByRole("region", {name:"課堂里程碑"});
  await finish("F1", []);
  await badge.waitFor();
  assert.match(await badge.innerText(),/第一課完成/);
  assert.match(await badge.innerText(),/打好基礎.*1 \/ 5/);
  await button(page, "跳過動畫").click();
  const firstGoal = await page.locator('.sheet > h2').first().innerText();
  await shot("first");
  const word = page.getByRole("button", { name:/^hello / });
  await word.click();
  const drawer = page.getByRole("dialog", {name:"生字發音"});
  await drawer.waitFor();
  const file = page.waitForRequest(r => r.url().endsWith("/hello-intj-word-slow.mp3"));
  await button(drawer,"慢速單字").click();
  await file;
  await shot("word-sheet");
  await page.keyboard.press("Escape");
  await drawer.waitFor({state:"hidden"});
  assert.ok(page.url().endsWith("#/lesson/F1"));
  assert.ok(await word.evaluate(node=>node===document.activeElement));
  await page.getByRole("link", {name:/直接開始 F2/}).click();
  await button(page, "入去場景").waitFor();
  const after = await backup(page);
  assert.equal(after.profile.xp, original.profile.xp+15);
  assert.deepEqual(Object.keys(after.progress), ["F1"]);
  await page.goto(url + "#/lesson/F1");
  await checkLessonAnswers(page, JSON.parse(await fs.readFile("content/lessons/f1.json","utf8")), original.profile.name);
  await page.getByText("重練完成", { exact:true }).waitFor();
  assert.equal((await backup(page)).profile.xp, after.profile.xp);
  for (const [id, strong, weak] of [["to-prep","/tuː/","/tə/"],["can-verb","/kæn/","/kən/"]]) {
    await page.goto(url + "#/word/" + id);
    await page.getByText("單獨讀 " + strong + " · 句中常見弱讀 " + weak, {exact:true}).waitFor();
    const playing = page.waitForRequest(r => r.url().endsWith("/" + id + "-word.mp3"));
    await button(page,"聽單字").click();
    await playing;
  }
  await finish("F5",["F4","F2","F1","F3"]);
  await page.getByText("打好基礎完成",{exact:true}).waitFor();
  await page.waitForTimeout(1250);
  await shot("chapter");
  await page.getByRole("link",{name:"關閉"}).click();
  await page.getByRole("heading",{name:"學習路徑"}).waitFor();
  await page.getByRole("group",{name:"六段學習旅程"}).waitFor();
  await page.waitForTimeout(330);
  await shot("map");
  const stages = page.getByRole("group",{name:"六段學習旅程"});
  await button(stages,"打好基礎 5 / 5").click();
  await page.locator('a[data-lesson="F1"]').waitFor();
  assert.ok(!page.url().includes("/lesson"));
  const basics = ["F1", "F2", "F3", "F4", "F5", "F6"];
  for (const [id, prior, next] of [
    ["F6", basics.slice(0, 5), "J1"],
    ["R1", [...basics, "J1"], "J2"],
    ["J13", ids.filter(key => key !== "J13" && key !== "R1"), "R1"],
  ]) {
    await finish(id, prior);
    await badge.waitFor();
    const link = page.locator(".onward");
    assert.deepEqual(await link.evaluateAll(nodes => nodes.map(a => a.hash)), ["#/lesson/" + next], id);
    await button(page, "下一課").click();
    assert.equal(await page.getByRole("link", {name:"開始", exact:true}).getAttribute("href"), "#/lesson/" + next);
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:320,height:568});
  await finish("J13",ids.filter(id=>id!=="J13"));
  await badge.waitFor();
  assert.match(await badge.innerText(),/91 課全部完成/);
  assert.equal(await button(page,"跳過動畫").count(),0);
  assert.equal(await badge.evaluate(e=>e.getAnimations({subtree:true}).length),0);
  await shot("final");
  await page.setViewportSize({width:844,height:390});
  await page.waitForFunction(() => window.innerWidth === 844 && document.querySelector(".phone")?.clientHeight === 390);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  await shot("landscape");
  const practice = page.getByRole("link", { name:"去練習", exact:true });
  assert.deepEqual({
    invitation: firstGoal.startsWith("試吓聽出"),
    next: await button(page, "下一課").count(),
    practice: await practice.count(),
    sheets: await page.locator(".sheet").count(),
  }, { invitation:true, next:0, practice:1, sheets:1 });
  await page.locator(".sheet").evaluate(e => e.scrollTop = e.scrollHeight);
  await page.getByRole("link", {name:"溫習呢課生字"}).click();
  await page.goBack();
  await finish("F5",ids.filter(id=>id!=="F5"));
  await page.getByText("91 課全部完成",{exact:true}).waitFor();
  await practice.click();
  await page.getByRole("heading", {name:"到期先再睇"}).waitFor();
  console.log(engine, "first lesson, direct continuation, chapter, final, reduced motion and 15 XP passed");
}
try {
  for (const engine of [chromium,webkit]) {
    const browser=await engine.launch();
    try {
      const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"no-preference"});
      page.setDefaultTimeout(11000);
      const errors=[];
      page.on("pageerror", e=>errors.push(e.message));
      await check(page,engine.name());
      assert.deepEqual(errors,[]);
    } finally {await browser.close();}
  }
} finally {await server?.close();}
