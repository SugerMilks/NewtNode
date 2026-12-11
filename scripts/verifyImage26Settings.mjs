import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const server = await createServer({ root: fileURLToPath(new URL("../", import.meta.url)),
  configFile: fileURLToPath(new URL("../test/browser/storyboard.config.js", import.meta.url)),
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage();
  const errors = [], paidCalls = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    if (!route.request().url().includes("/api/media-thumbnail?")) paidCalls.push(route.request().url());
    return route.abort();
  });
  const screenshots = await mkdtemp(path.join(tmpdir(), "newtnode-image26-settings-"));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-models.html`);
    if (width === 390) await page.getByLabel("Test width").selectOption("360");
    for (const provider of ["fal", "atlas", "krea"]) for (const variant of ["Sunburst", "Flare"]) {
      await page.getByLabel("Test provider").selectOption(provider);
      await page.getByLabel("Image model", { exact: true }).selectOption(`OpenAI Image 2.6 ${variant}`);
      const quality = page.getByLabel("Image quality", { exact: true });
      assert.deepEqual(await quality.locator("option").evaluateAll(options => options.map(option => option.value)),
        provider === "krea" ? ["low", "medium", "high", "xhigh", "max"] : ["auto", "low", "medium", "high", "xhigh", "max"]);
      await quality.selectOption("max");
      const planning = page.getByLabel("Image planning effort", { exact: true });
      assert.equal(await planning.count(), provider === "krea" ? 0 : 1);
      if (provider !== "krea") await planning.selectOption("low");
      const run = page.getByRole("button", { name: /^Run Image/ });
      assert.ok(await run.isEnabled());
      await run.click();
      const state = JSON.parse(await page.getByLabel("Test result").textContent());
      assert.equal(state.quality, "max"); assert.equal(state.ran, true);
      if (provider !== "krea") assert.equal(state.planningEffort, "low");
      await page.getByLabel("Image resolution", { exact: true }).selectOption("4K");
      for (const control of [quality, ...(provider === "krea" ? [] : [planning])]) {
        const bounds = await control.boundingBox();
        assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, "settings fit the viewport");
      }
      assert.ok(await page.locator(".result-pane img").evaluate(image => image.complete && image.naturalWidth > 0));
      await quality.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(screenshots, `${provider}-${variant}-${width}.png`) });
    }
  }
  assert.deepEqual(errors, []); assert.deepEqual(paidCalls, []);
  console.log(JSON.stringify({ ok: true, screenshots, paidCalls: 0, checks: "Both variants on Fal, Atlas and Krea; quality, planning, provider availability, 4K and desktop/mobile layout" }));
} finally { await browser?.close(); await server.close(); }
