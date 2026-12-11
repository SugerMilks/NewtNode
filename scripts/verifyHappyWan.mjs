import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-happywan-"));
const vite = await createServer({ configFile: "test/browser/storyboard.config.js", server: { port: 0, open: false } });
await vite.listen();
let browser, page;
const errors = [], paidCalls = [];
try {
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  page.on("pageerror", error => errors.push(error.message));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    if (new URL(route.request().url()).pathname === "/api/pricing/quote") return route.fulfill({ status: 200, contentType: "application/json", body: "{\"amountUsd\":null}" });
    paidCalls.push(route.request().url()); return route.abort();
  });
  const url = `http://127.0.0.1:${vite.httpServer.address().port}/test/browser/happywan.html`;
  const state = () => page.getByLabel("Saved settings").evaluate(el => JSON.parse(el.textContent));
  const node = page.getByTestId("video");
  const control = (container, label) => container.locator(".node-row").filter({ has: page.locator("span", { hasText: new RegExp(`^${label}$`) }) }).locator("select");
  for (const provider of ["fal", "krea", "atlas"]) {
    await page.goto(url);
    await page.getByLabel("Provider", { exact: true }).selectOption(provider);
    assert.equal((await state()).data.model, "Seedance 2.5");
    for (const model of ["HappyWan", "HappyWan Prime"]) {
      await control(node, "Model").selectOption(model);
      assert.equal((await state()).data.model, model);
      assert.equal(await control(node, "Duration").locator("option").count(), 44);
      await control(node, "Duration").selectOption("45 seconds");
      await control(node, "Resolution").selectOption("1080p");
      await control(node, "Aspect Ratio").selectOption("21:9");
      await node.getByRole("button", { name: "Generate audio", exact: true }).click();
      await page.getByRole("button", { name: "Reload saved node", exact: true }).click();
      assert.equal(await control(node, "Duration").inputValue(), "45 seconds");
      assert.equal((await state()).data.model, model);
      assert.equal(await node.getByRole("switch", { name: "Seedance Draft mode" }).count(), 0);
      assert.ok(await node.locator(".node-row").filter({ hasText: "Reference Audio" }).count());
      await node.getByRole("button", { name: /^Run Video/ }).click();
      assert.equal((await state()).request.model, model);
      assert.equal((await state()).request.duration, "45 seconds");
      for (const width of [1200, 390]) {
        await page.setViewportSize({ width, height: 1400 });
        await node.screenshot({ path: path.join(directory, `${provider}-${model.replaceAll(" ", "-")}-${width}.png`) });
        assert.ok(await node.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "node controls fit the viewport");
      }
      await page.setViewportSize({ width: 1200, height: 1400 });
    }
  }
  await page.getByLabel("Show Director", { exact: true }).check();
  const director = page.getByTestId("director");
  await control(director, "Video Model").selectOption("HappyWan Prime");
  await control(director, "Duration").selectOption("45");
  await control(director, "Resolution").selectOption("1080p");
  assert.equal(await control(director, "Resolution").locator("option").count(), 3);
  await director.screenshot({ path: path.join(directory, "director.png") });
  await page.getByLabel("Attach Director", { exact: true }).check();
  assert.equal(await control(node, "Duration").inputValue(), "45 seconds");
  assert.equal(await control(node, "Duration").isDisabled(), true);
  assert.deepEqual(errors, []); assert.deepEqual(paidCalls, []);
  console.log(JSON.stringify({ ok: true, directory, paidCalls: 0, checks: ["all three providers", "both variants", "saved settings", "native limits", "Director", "desktop/mobile layout"] }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ directory, errors, paidCalls, body: await page?.locator("body").innerText().catch(() => "") }));
  await page?.screenshot({ path: path.join(directory, "failure.png") }).catch(() => {});
  throw error;
} finally { await browser?.close(); await vite.close(); }
