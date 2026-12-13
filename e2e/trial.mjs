import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { preview } from "vite";
import { chromium, webkit } from "playwright";

const server = process.env.EQ_ORIGIN ? null : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const origin = process.env.EQ_ORIGIN || "http://127.0.0.1:" + server.httpServer.address().port + "/english-quest/";
const url = origin + "?trial=1";
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
async function csv(page) {
  const download = page.waitForEvent("download");
  await btn(page, "下載記錄 CSV").click();
  return readFile(await (await download).path(), "utf8");
}
async function capture(page, name) {
  assert.ok(await page.evaluate(() => [...document.querySelectorAll("main, .screen")].every(e => e.scrollWidth <= e.clientWidth)));
  if (process.env.EQ_SHOTS) {
    await mkdir(process.env.EQ_SHOTS, { recursive: true });
    await page.screenshot({path: process.env.EQ_SHOTS + "/" + name + ".png"});
  }
}
async function study(page, engine) {
  await page.clock.setFixedTime(new Date("2026-12-13T05:00:00Z"));
  await page.goto(url);
  await link(page, "試學記錄").click();
  await capture(page, engine + "-trial");
  await link(page, "兩日試學").click();
  await field(page, "測試裝置").fill("Test browser");
  await field(page, "聽聲首次").selectOption("答錯");
  await field(page, "認字首次").selectOption("答啱");
  await field(page, "實際講法同對方理解").fill('=trial, "ship"');
  await field(page, "需要幾多幫手？").selectOption("自己做到");
  await page.reload();
  assert.equal(await field(page, "聽聲首次").inputValue(), "答錯");
  assert.equal(await field(page, "認字首次").inputValue(), "答啱");
  assert.equal(await field(page, "實際講法同對方理解").inputValue(), '=trial, "ship"');
  assert.ok(await btn(page, "下載記錄 CSV").isDisabled());
  await capture(page, engine + "-day1");
  await btn(page, "記低呢項").click();
  await field(page, "實際講法同對方理解").fill("do not export my draft");
  const first = await csv(page);
  assert.ok(first.includes('F1') && first.includes("答錯") && first.includes("答啱") && first.includes("2026-12-13"));
  assert.ok(first.includes(`"'=trial, ""ship"""`) && !first.includes("do not export"));
  await page.reload();
  assert.equal(await field(page, "實際講法同對方理解").inputValue(), "do not export my draft");
  async function answer(text) {
    await field(page, "實際講法同對方理解").fill(text);
    await field(page, "需要幾多幫手？").selectOption("自己做到");
    await btn(page, "記低呢項").click();
  }
  await answer("Could you repeat that?");
  await answer("Four, then five.");
  await page.getByText(/隔一晚再返嚟/).waitFor();
  assert.equal(await btn(page, "播放新詞").count(), 0);
  await page.clock.setFixedTime(new Date("2026-12-13T16:05:00Z"));
  await page.reload();
  await btn(page, "確認已經隔咗一晚").click();
  assert.doesNotMatch(await page.innerText("main"), /\b(sit|seat)\b/i);
  assert.ok(await btn(page, "座位").isDisabled());
  const request = page.waitForRequest(req => /\/(sit-verb|seat-noun)-word\.mp3$/.test(req.url()));
  await btn(page, "播放新詞").click();
  const file = (await request).url().split("/").pop();
  await btn(page, "座位").click();
  await page.reload();
  assert.ok(await btn(page, "坐低").isDisabled());
  await capture(page, engine + "-day2");
  await answer("A seat please.");
  await answer("Good evening.");
  await answer("Eight dollars. Seven o'clock.");
  const all = await csv(page);
  assert.equal(all.trim().split(/\r?\n/).length, 7);
  assert.ok(all.includes(file) && all.includes("座位") && all.includes("2026-12-14") && all.includes("Seven o'clock"));
  assert.ok(all.includes("Four, then five.") && all.includes("Good evening.") && all.includes("Test browser"));
}
async function listen(page, engine) {
  await page.goto(url + "#/trial/listen");
  await page.getByRole("heading", { name: "重點盲聽" }).waitFor();
  const play = btn(page, "播放錄音");
  const save = btn(page, "記低呢項");
  await field(page, "測試裝置").fill("Listening test");
  const first = page.waitForRequest(r => r.url().endsWith(".mp3"));
  await play.click();
  const firstFile = (await first).url();
  await field(page, "聽到嘅英文").fill("first attempt");
  await field(page, "清晰度").selectOption("重播先聽得清");
  await field(page, "補充觀察（選填）").fill("test draft");
  await page.reload();
  assert.equal(await field(page, "聽到嘅英文").inputValue(), "first attempt");
  assert.equal(await field(page, "清晰度").inputValue(), "重播先聽得清");
  assert.equal(await field(page, "補充觀察（選填）").inputValue(), "test draft");
  assert.ok(await save.isDisabled());
  await capture(page, engine + "-blind");
  await page.addInitScript(() => {
    const orig = HTMLMediaElement.prototype.play;
    window.requested = [];
    HTMLMediaElement.prototype.play = function () {
      window.requested.push(this.src);
      return orig.call(this).then(() => { this.playbackRate = 3; });
    };
  });
  await page.reload();
  const files = [];
  for (let n = 0; n < 14; n++) {
    assert.doesNotMatch(await page.innerText("main"), /What ID|G&M|\bdollars\b|\bMei\b/);
    if (n) {
      await field(page, "聽到嘅英文").fill("test " + n);
      assert.equal(await field(page, "清晰度").inputValue(), "");
      await field(page, "清晰度").selectOption("仍然聽唔清");
    }
    assert.ok(await save.isDisabled());
    await play.click();
    await save.click({timeout: 25000});
    files.push((await page.evaluate(() => window.requested.at(-1))).split("/").pop());
  }
  assert.ok(firstFile.endsWith(files[0]));
  const ids = ["d9-l5", "j16-l4", "f3-l2", "w1-l7", "t17-l7", "r13-l7", "w3-l4"];
  assert.deepEqual([...files].sort(), ids.flatMap(id => [id+".mp3", id+"-slow.mp3"]).sort());
  for (let i = 0; i < 7; i++) assert.equal(files[i].replace("-slow", ""), files[i+7].replace("-slow", ""));
  const records = (await csv(page)).trim().split(/\r?\n/);
  assert.equal(records.length, 15);
  for (const [i, file] of files.entries()) {
    const record = records[i+1];
    assert.ok(record.includes(file) && record.includes(i ? '"test ' + i + '"' : "first attempt"));
  }
  assert.ok(records.some(r => r.includes("What ID do I need")));
  assert.ok(records.some(r => r.includes('""12.06.2021 G&M""')));
  console.log(engine, "14 paired clips played, drafts restored, ratings and CSV verified");
}

async function reports(page) {
  await page.goto(url + "#/trial");
  await link(page, "iPhone 實測").click();
  await field(page, "測試裝置").fill("Browser simulation only");
  await field(page, "實際情況").fill("No hardware");
  assert.equal(await field(page, "實測結果").inputValue(), "");
  await field(page, "實測結果").selectOption("未試");
  await btn(page, "記低呢項").click();
  assert.match(await csv(page), /未試/);
  await link(page, "返回試學記錄").click();
  await link(page, "情境實習").click();
  await field(page, "測試裝置").fill("Practice browser");
  await field(page, "實際講法同對方理解").fill("A draft");
  await page.reload();
  assert.equal(await field(page, "實際講法同對方理解").inputValue(), "A draft");
  page.once("dialog", d => d.accept());
  await btn(page, "清除呢份記錄").click();
  assert.equal(await field(page, "實際講法同對方理解").inputValue(), "");
  await page.goto(url + "#/trial/device");
  assert.match(await csv(page), /未試/);
}

try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 360, height: 800 }, acceptDownloads: true });
      page.setDefaultTimeout(8500);
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await study(page, engine.name());
      await reports(page);
      await listen(page, engine.name());
      assert.deepEqual(errors, []);
      console.log(engine.name(), "trial checks passed");
    } finally { await browser.close(); }
  }
} finally { await server?.close(); }
