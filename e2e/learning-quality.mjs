// Test the lesson UI with a disposable browser profile. No learner data is read.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { preview } from "vite";
import { chromium, webkit } from "playwright";

const server = await preview({ preview: { host: "127.0.0.1", port: 0, strictPort: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/english-quest/?trial=1";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const click = (page, name) => button(page, name).click();

async function exportProgress(page) {
  await page.goto(url + "#/settings");
  const download = page.waitForEvent("download");
  await click(page, "匯出進度");
  return JSON.parse(await fs.readFile(await (await download).path(), "utf8"));
}

async function resume(page, backup, lessonId, beat) {
  await page.goto(url + "#/settings");
  const lessonCursor = { lessonId, beat, sub: 0, quizScore: 0, quizAnswered: 0 };
  await page.locator('input[type="file"]').setInputFiles({
    name: "practice.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...backup, lessonCursor })),
  });
  await click(page, "確定匯入");
  await page.getByText("已匯入呢部機。", { exact: true }).waitFor();
  await page.goto(url + "#/lesson/" + lessonId);
  await click(page, "繼續");
}

async function capture(page, name) {
  if (!process.env.EQ_SHOTS) return;
  const folder = process.env.EQ_SHOTS;
  await fs.mkdir(folder, { recursive: true });
  await page.screenshot({ path: folder + "/" + page.context().browser().browserType().name() + "-" + name + ".png" });
}

async function check(page) {
  await page.addInitScript(() => {
    // A repeated clip can come from memory without another network response.
    // Observe real playback completion, including the cached case.
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const src = this.src;
      this.addEventListener("ended", () => { window.lastCompletedClip = src; }, { once: true });
      return play.call(this);
    };
    // Only replace the device recogniser. The answer matching and UI are real.
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: location.hash.endsWith("J1")
          ? "Welcome to our jewellery store. How can I help you today?"
          : location.hash.endsWith("J2") ? "What are you looking for? A ring or a watch?" : "friendship" }]] });
        this.onend();
      }
      stop() {}
    };
  });
  await page.goto(url);
  await click(page, "即試第一課");
  await click(page, "入去場景");
  const starter = page.getByRole("region", { name: "起步聆聽" });
  const clip = /\/(ship|sheep)-noun-word(-slow)?\.mp3$/;
  await page.route(clip, route => route.abort());
  const failed = page.waitForEvent("requestfailed", { predicate: r => clip.test(r.url()) });
  await click(starter, "只聽聲揀意思");
  await failed;
  assert.ok(await button(starter, "船").isDisabled(), "unheard words cannot score");
  await starter.getByRole("alert").waitFor();
  await capture(page, "retry");
  await page.unroute(clip);
  await click(starter, "慢速重播");
  await click(starter, "羊");
  if (await button(starter, "船").isVisible()) await click(starter, "船");
  await click(starter, "只睇字揀意思");
  assert.equal(await starter.getByText(/· (船|羊)/).count(), 0);
  await capture(page, "read");
  const word = await starter.locator("p[lang=en]").innerText();
  await click(starter, word === "ship" ? "船" : "羊");
  await starter.getByText("認啱咗。").waitFor();
  const data = await exportProgress(page);
  assert.equal(data.profile.starterScores.F1.listen[1], 1);
  assert.deepEqual(data.profile.starterScores.F1.read, [1, 1]);

  await resume(page, data, "F1", 7);
  await click(page, "開始講");
  await page.getByText(/friendship/).waitFor();
  assert.match(await page.getByText(/關鍵/).innerText(), /關鍵 0\/2/);
  await resume(page, { ...data, profile: { ...data.profile, goal: "jewellery" } }, "J1", 5);
  await click(page, "開始講");
  await page.getByText(/關鍵 4\/4/).waitFor();
  await capture(page, "shadow");
  await resume(page, { ...data, profile: { ...data.profile, goal: "jewellery" } }, "J2", 5);
  await click(page, "開始講");
  await page.getByText(/關鍵 4\/4/).waitFor();
  await resume(page, data, "F1", 8);
  const ship = page.locator("button.choice").filter({ hasText: /ship$/ });
  assert.ok(await ship.isDisabled(), "no quiz credit without playback");
  await page.route(clip, route => route.abort());
  await click(page, "播放");
  await page.getByRole("alert").waitFor();
  assert.ok(await ship.isDisabled());
  await page.unroute(clip);
  await click(page, "播放");
  await ship.click();
  await click(page, "繼續");
  assert.ok(await ship.isDisabled(), "playing the last question does not unlock this one");
  for (let i = 0; i < 4; i++) await click(page, "跳過呢題");
  await click(page, "去溫習");
  await page.getByText(/小測 1 \/ 1 · 準確 100% · 跳過 4 題/).waitFor();
  await resume(page, data, "F1", 8);
  await click(page, "播放");
  await page.locator("button.choice").filter({ hasText: /sheep$/ }).click();
  await page.getByText(/你揀咗「sheep」，正確係「ship」/).waitFor();
  await capture(page, "feedback");
  const pair = page.getByRole("group", { name: "對照兩個音" });
  for (const [id, label] of [["ship", "船"], ["sheep", "羊"]]) {
    await page.evaluate(() => { window.lastCompletedClip = ""; });
    await click(pair, "聽 " + id + " · " + label);
    await page.waitForFunction(id => window.lastCompletedClip.endsWith("/" + id + "-noun-word.mp3"), id);
  }
}

try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      page.setDefaultTimeout(8000);
      await check(page);
      console.log(engine.name(), "learning quality passed");
    } finally { await browser.close(); }
  }
} finally { server.httpServer.close(); }
