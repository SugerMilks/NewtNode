import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-seedance-4k-"));
const vite = await createServer({ configFile: "test/browser/storyboard.config.js", server: { port: 0, open: false } });
await vite.listen();
let browser, page;
const errors = [], apiCalls = [];
try {
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  page = await browser.newPage({ viewport: { width: 1200, height: 1300 } });
  page.on("pageerror", error => errors.push(error.message));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    if (new URL(route.request().url()).pathname === "/api/pricing/quote") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ amountUsd: null, unavailable: true }) });
    }
    apiCalls.push(route.request().url());
    return route.abort();
  });
  const url = `http://127.0.0.1:${vite.httpServer.address().port}/test/browser/seedance-draft.html`;
  const settings = () => page.getByLabel("Saved settings").evaluate(el => JSON.parse(el.textContent));
  for (const provider of ["fal", "atlas", "krea"]) {
    await page.goto(url);
    await page.waitForTimeout(800);
    await page.getByLabel("Test provider", { exact: true }).selectOption(provider);
    if (provider === "fal") await page.getByLabel("Legacy deadline", { exact: true }).check();
    const resolution = page.locator(".node-row").filter({ has: page.locator("span", { hasText: /^Resolution$/ }) }).locator("select");
    await resolution.selectOption("4K");
    assert.equal((await settings()).resolution, "4K");
    if (provider === "krea") assert.match(await resolution.getAttribute("title"), /account access/);
    await page.getByRole("switch", { name: "Seedance Draft mode" }).click();
    assert.equal(await resolution.inputValue(), "480p");
    assert.equal(await resolution.isDisabled(), true);
    await page.getByRole("button", { name: "Run Draft (480p)", exact: true }).click();
    const finishResolution = page.getByLabel("Draft finish resolution");
    assert.equal(await finishResolution.inputValue(), "1080p");
    if (provider === "fal") {
      const receipt = (await settings()).receipt;
      assert.ok(Date.parse(receipt.expiresAt) < Date.now(), "fixture retains its old seven-day date");
      const expected = await page.evaluate(createdAt => new Date(Date.parse(createdAt) + 14 * 86400000).toLocaleString(), receipt.createdAt);
      assert.ok((await page.locator(".seedance-draft-actions small").getAttribute("title")).endsWith(expected));
    }
    await finishResolution.selectOption("4k");
    assert.match(await page.getByRole("button", { name: "Finish at 4K", exact: true }).getAttribute("title"), provider === "fal" ? /within 14 days/ : /within 7 days/);
    await page.getByLabel("Show costs", { exact: true }).check();
    for (const [width, viewport] of [[540, 1200], [360, 390]]) {
      await page.getByLabel("Test width", { exact: true }).selectOption(String(width));
      await page.setViewportSize({ width: viewport, height: 1300 });
      await page.locator(".node-card").screenshot({ path: path.join(directory, `${provider}-${width}.png`) });
      assert.ok(await page.locator(".seedance-draft-actions").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    await page.getByLabel("Show costs", { exact: true }).uncheck();
    await page.getByRole("button", { name: "Finish at 4K", exact: true }).click();
    assert.equal(await finishResolution.isDisabled(), true);
    await page.waitForFunction(() => JSON.parse(document.querySelector('[aria-label="Saved settings"]').textContent).results === 2);
    const label = "4K";
    assert.equal((await settings()).labels[1], `Finished (${label})`);
    await page.getByRole("button", { name: "Select draft", exact: true }).click();
    await page.getByRole("button", { name: "Reload saved node", exact: true }).click();
    await page.getByRole("button", { name: `View ${label}`, exact: true }).click();
    assert.equal((await settings()).finishingSubmits, 1);
    await page.getByRole("button", { name: "Select draft", exact: true }).click();
    // The draft retains its original provider even after current provider changes.
    await page.getByLabel("Test provider", { exact: true }).selectOption(provider === "fal" ? "atlas" : "fal");
    await finishResolution.selectOption("1080p");
    assert.match(await page.getByRole("button", { name: "Finish at 1080p", exact: true }).getAttribute("title"), provider === "fal" ? /original Fal key within 14 days/ : /within 7 days/);
    await page.getByRole("button", { name: "Finish at 1080p", exact: true }).click();
    await page.waitForFunction(() => JSON.parse(document.querySelector('[aria-label="Saved settings"]').textContent).results === 3);
    assert.equal((await settings()).finishingSubmits, 2);
    await page.getByRole("switch", { name: "Seedance Draft mode" }).click();
    assert.equal(await resolution.inputValue(), "4K");
  }
  await page.setViewportSize({ width: 1200, height: 1300 });
  await page.getByLabel("Show Director", { exact: true }).check();
  await page.getByLabel("Attach Director", { exact: true }).check();
  await page.getByRole("switch", { name: "Director Draft mode" }).click();
  assert.equal((await settings()).directorBuilt, true);
  await page.locator(".node-card").first().screenshot({ path: path.join(directory, "director.png") });
  assert.deepEqual(errors, []); assert.deepEqual(apiCalls, []);
  console.log(JSON.stringify({ ok: true, directory, paidCalls: 0, checks: ["all provider 4K choices", "saved 4K restored after draft", "provider-aware finishing", "distinct HD/4K results", "reload without another generation", "desktop/mobile layout", "Director draft"] }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ directory, errors, apiCalls, body: await page?.locator("body").innerText().catch(() => "") }));
  await page?.screenshot({ path: path.join(directory, "failure.png") }).catch(() => {});
  throw error;
} finally { await browser?.close(); await vite.close(); }
