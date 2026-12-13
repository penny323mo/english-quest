// Only the learner UI, recorded media and exported progress are under test.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { preview } from "vite";
import { chromium, webkit } from "playwright";
const server = await preview({ preview: { host: "127.0.0.1", port: 0, strictPort: false } });
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/english-quest/?trial=1";
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const tap = (page, name) => btn(page, name).click();
const link = (page, name) => page.getByRole("link", { name }).click();
const visible = (page, label) => page.getByText(label, { exact: true }).first().waitFor();

async function backup(page) {
  await page.goto(url + "#/settings");
  const file = page.waitForEvent("download");
  await tap(page, "匯出進度");
  return JSON.parse(await fs.readFile(await (await file).path(), "utf8"));
}

async function check(page, engine) {
  const capture = async name => {
    if (!process.env.EQ_SHOTS) return;
    await fs.mkdir(process.env.EQ_SHOTS, { recursive: true });
    await page.screenshot({ path: process.env.EQ_SHOTS + "/" + engine + "-" + name + ".png" });
  };
  // Cached audio need not generate a network response. Observe actual playback.
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    window.played = [];
    HTMLMediaElement.prototype.play = async function () {
      const src = this.src;
      await play.call(this);
      window.played.push(src);
    };
  });
  async function playClip(button) {
    const before = await page.evaluate(() => window.played.length);
    await button.click();
    await page.waitForFunction(n => window.played.length > n, before);
    return new URL(await page.evaluate(() => window.played.at(-1))).pathname;
  }
  await page.clock.setFixedTime(new Date("2026-12-13T15:59:00Z"));
  await page.goto(url);
  await page.getByLabel("點稱呼你？").fill("Kai");
  await tap(page, "下一步");
  await page.getByRole("radio", { name:/返工職場/ }).click();
  await tap(page, "下一步");
  await tap(page, "下一步");
  await tap(page, "開始");
  await visible(page, "學習路徑");
  assert.equal(await page.locator(".today-line").getAttribute("data-today"), "F1");
  await capture("home");
  await link(page, /三題搵起點/);
  await visible(page, "搵你嘅起步點");
  const answers = page.locator(".sound-options button");
  assert.equal(await answers.count(), 2);
  assert.ok(await answers.first().isDisabled());
  const block = route => route.abort();
  await page.route("**/*-word.mp3", block);
  await tap(page, "播放錄音");
  await page.getByRole("alert").filter({hasText:/播唔到/}).waitFor();
  assert.ok(await answers.first().isDisabled());
  await page.unroute("**/*-word.mp3", block);
  await capture("retry");
  await tap(page, "跳過呢題");
  await tap(page, "跳過呢題");
  await tap(page, "跳過呢題");
  await visible(page, "今次未有作答");
  const empty = await backup(page);
  assert.equal(empty.profile.soundCheck, undefined);
  assert.deepEqual(empty.progress, {});
  assert.equal(empty.profile.xp, 0);
  const choices = {
    "ship-noun-word":"船", "sheep-noun-word":"羊",
    "f2-new-name":"對方問你叫咩名", "f2-repeat":"對方請你再講一次",
    "f3-l5":"約你五點見", "f3-l6":"問係咪五蚊",
  };
  async function answer(correct, slow = false) {
    const path = await playClip(btn(page, slow ? "慢速聽" : "播放錄音"));
    const file = path.split("/").pop();
    assert.equal(file.endsWith("-slow.mp3"), slow);
    const label = choices[file.replace(/(-slow)?\.mp3$/, "")];
    assert.ok(label, file);
    const choice = correct ? btn(page, label) : answers.filter({hasNotText:label});
    await choice.click();
    await visible(page, correct ? "聽啱咗" : "再聽吓呢句");
    assert.ok(await answers.first().isDisabled());
    await tap(page, "繼續");
  }
  await page.goto(url + "#/review/check");
  await answer(true, true);
  await answer(false);
  await tap(page, "跳過呢題");
  await visible(page, "答啱 1 / 2 · 跳過 1 題");
  await visible(page, "先練打招呼");
  await page.waitForURL(url + "#/review/result");
  await page.reload();
  await visible(page, "先練打招呼");
  await capture("plan");
  await link(page, /練習 · 問名/);
  await page.getByRole("heading", {name:"聽講練習室"}).waitFor();
  await visible(page, "Could you say that again, please?");
  const saved = await backup(page);
  assert.deepEqual(saved.profile.soundCheck, {date:"2026-12-13", scores:["pass","miss","skip"]});
  assert.equal(saved.profile.xp, empty.profile.xp);
  assert.deepEqual(saved.lessonCursor, empty.lessonCursor);
  await page.clock.setFixedTime(new Date("2026-12-13T16:01:00Z"));
  await page.goto(url + "#/");
  await page.reload();
  await link(page, /建議先練 · 打招呼/);
  await visible(page, "答啱 1 / 2 · 跳過 1 題");
  await btn(page, "再試三題").press("Enter");
  await page.waitForURL(url + "#/review/check");
  for (let i = 0; i < 3; i++) await tap(page, "跳過呢題");
  await visible(page, "今次未有作答");
  assert.deepEqual((await backup(page)).profile.soundCheck, saved.profile.soundCheck);
  await page.goto(url + "#/review/check");
  await answer(true);
  await link(page, /返路徑/);
  assert.deepEqual((await backup(page)).profile.soundCheck, saved.profile.soundCheck);
  await page.goto(url + "#/review/check");
  for (let i = 0; i < 3; i++) await answer(true);
  await visible(page, "答啱 3 / 3 · 跳過 0 題");
  await link(page, /返路徑/);
  assert.equal(await page.locator(".today-line").getAttribute("data-today"), "W1");
  assert.ok(await page.locator('a[data-lesson="F1"]').isVisible());
  const direct = await backup(page);
  assert.deepEqual(direct.profile.soundCheck, {date:"2026-12-14", scores:["pass","pass","pass"]});
  assert.deepEqual(direct.progress, {});
  await page.goto(url + "#/review");
  await link(page, /聽講練習室/);
  await page.getByRole("heading", {name:"聽講練習室"}).waitFor();
  await capture("studio");
  await page.evaluate(() => Object.defineProperty(navigator, "mediaDevices", {
    configurable:true, value:{getUserMedia:async () => { throw new DOMException("denied", "NotAllowedError"); }}
  }));
  await tap(page, "錄低自己嘅回答");
  await visible(page, "開唔到咪高峰。可以唔錄音，直接跟住講。");
  assert.ok(await btn(page,"原速").first().isEnabled());
  const select = page.getByRole("combobox", {name:/揀一組練習/});
  const pairs = JSON.parse(await fs.readFile(new URL("../content/listening-pairs.json",import.meta.url)));
  assert.equal(await select.locator("option").count(), 7);
  for (const pair of pairs) {
    if (await select.inputValue() !== pair.id) await select.selectOption(pair.id);
    for (const clip of pair.clips) {
      const group = page.getByRole("group", {name:clip.text,exact:true});
      await group.waitFor();
      for (const [label,field] of [["原速","audio"],["慢速","audioSlow"]]) {
        const path = await playClip(group.getByRole("button", {name:label,exact:true}));
        assert.ok(path.endsWith("/" + clip[field]), path + " should play " + clip[field]);
      }
    }
  }
  await select.selectOption("vowel");
  await visible(page, "ship");
  await tap(page, "收起原文試聽");
  assert.equal(await page.getByText("ship", {exact:true}).count(), 0);
  await answer(true);
  await tap(page, "返去對播");
  await visible(page, "ship");
  await page.evaluate(() => {
    const stream = { getTracks: () => [{ stop() { window.live = false; } }] };
    Object.defineProperty(navigator, "mediaDevices", { configurable:true, value:{
      getUserMedia:async () => { window.live = true; return stream; }
    }});
    window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      state = "inactive";
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop(); }
    };
  });
  const released = async () => {
    await page.waitForFunction(() => window.live === false);
    assert.equal(await btn(page, "重聽自己嘅回答").count(), 0);
  };
  await tap(page, "錄低自己嘅回答");
  await btn(page, "停止錄音").waitFor();
  assert.ok(await btn(page,"原速").first().isDisabled());
  await select.selectOption("seat");
  await visible(page, "seat");
  await released();
  await tap(page, "錄低自己嘅回答");
  await btn(page, "停止錄音").waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await released();
  await tap(page, "錄低自己嘅回答");
  await tap(page, "停止錄音");
  await btn(page,"重聽自己嘅回答").waitFor();
  await tap(page, "收起原文試聽");
  await released();
  await link(page, /返練習/);
  assert.deepEqual((await backup(page)).profile.soundCheck, direct.profile.soundCheck);
  for (const [width,height,scale] of [[320,570,1],[844,390,1],[320,680,2]]) {
    await page.setViewportSize({width,height});
    await page.addStyleTag({content:"html{font-size:"+scale*100+"%}body{font-size:"+scale+"rem}"});
    for (const [route, heading] of [["check","搵你嘅起步點"],["studio/greeting","聽講練習室"],["result","你嘅起步建議"]]) {
      await page.goto(url + "#/review/" + route);
      const screen=page.locator(".sound-page");
      await screen.getByRole("heading", {name:heading}).waitFor();
      const overflow = await screen.evaluate(node => node.scrollWidth - node.clientWidth);
      assert.ok(overflow <= 1, route + " width " + width + " scale " + scale + " overflow " + overflow);
      if (scale === 2) await capture(route.replace("/", "-") + "-zoom");
    }
  }
}

try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport:{ width:390, height:844 }, reducedMotion:"reduce", serviceWorkers:"block" });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.setDefaultTimeout(8500);
      await check(page, engine.name());
      assert.deepEqual(errors, []);
      console.log(engine.name(), "sound check passed");
    } finally { await browser.close(); }
  }
} finally { server.httpServer.close(); }
