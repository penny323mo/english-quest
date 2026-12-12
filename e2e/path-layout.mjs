import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium, webkit } from "playwright";

const server = await preview({ preview: { host: "127.0.0.1", port: 0, strictPort: false } });
const origin = "http://127.0.0.1:" + server.httpServer.address().port + "/english-quest/";

async function check(page) {
  await page.goto(origin);
  const tap = name => page.getByRole("button", { name, exact: true }).click();
  await page.getByLabel("點稱呼你？").fill("Kai");
  await tap("下一步");
  await page.getByRole("radio", { name: /返工職場/ }).click();
  await tap("下一步");
  await tap("下一步");
  await tap("開始");
  await page.getByRole("heading", { name: "學習路徑" }).waitFor();
  assert.equal(await page.locator('a[href="#/daily"]').count(), 1, "one in-flow daily card");
  assert.equal(await page.locator(".today-line").getAttribute("data-today"), "F1");
  assert.ok(await page.locator('.path-head a[href="#/lesson/W1"]').isVisible());
  assert.equal(await page.locator(".goal-bar").count(), 0);
  for (const [width, height] of [[320,568], [390,844], [844,390], [1280,820]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const covered = await page.evaluate(() => {
      const screen = document.querySelector(".screen");
      const bottom = screen.getBoundingClientRect().bottom;
      const hits = [];
      for (const node of document.querySelectorAll(".node-copy strong")) {
        const box = node.getBoundingClientRect();
        screen.scrollTop += box.top - bottom + 30;
        const rect = node.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (hit?.closest('a[href="#/daily"]')) hits.push(node.textContent);
      }
      screen.scrollTop = 0;
      return hits;
    });
    assert.deepEqual(covered, [], "no lesson label hidden under the task link");
  }
  await page.setViewportSize({width:390,height:844});
  await page.addStyleTag({ content: "html { font-size: 200% } body { font-size: 2rem }", });
  assert.ok(await page.evaluate(() => document.querySelector(".screen").scrollWidth <= innerWidth), "large text path fits");
  await page.addStyleTag({ content: "html { font-size: 100% } body { font-size: 17px }" });
  await page.locator(".daily-entry").click();
  const tabs = page.getByRole("tab");
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await tabs.nth(1).getAttribute("aria-selected"), "true");
  await page.getByRole("button", { name: "撳卡翻轉" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "聽例句");
}
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:"reduce", serviceWorkers:"block"});
      page.setDefaultTimeout(7500);
      await check(page);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.getByRole("button", { name: "翻返正面" }).focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => !!document.activeElement?.closest(".draw-face.front"));
      console.log(engine.name(), "beginner route, path layout and keyboard passed");
    } finally { await browser.close(); }
  }
} finally { server.httpServer.close(); }
