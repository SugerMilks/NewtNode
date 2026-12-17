import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { createServer } from "vite";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-preview-compare-"));
const image = index => `/storyboard/MOOD_BOARD.png?result=${index}`;
const solid = (background, width = 400, height = 225) => sharp({ create: { width, height, channels: 4, background } }).png().toBuffer();
const assets = [null, await solid("#00000000"), await solid("#1234bc", 1600, 900), await solid("#de4321"), await solid("#39aa4c", 180, 270)];
// Chrome's download manager bypasses page.route, so serve the same bytes to both clients.
const server = await createServer({
  configFile: "test/browser/storyboard.config.js", server: { port: 0, hmr: false }, logLevel: "error",
  plugins: [{ name: "preview-test-images", configureServer({ middlewares }) {
    middlewares.use((req, res, next) => {
      const asset = assets.find((buffer, index) => buffer && req.url === image(index));
      if (!asset) return next();
      res.setHeader("Content-Type", "image/png");
      res.end(asset);
    });
  } }]
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1160, height: 960 } });
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/media-thumbnail") {
      const source = assets.find((asset, index) => asset && image(index) === url.searchParams.get("url"));
      if (source) return route.fulfill({ contentType: "image/webp", body: await sharp(source).resize(160).webp().toBuffer() });
    }
    errors.push(url.href);
    return route.abort();
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-models.html?preview`);
  const tab = name => page.getByRole("tab", { name, exact: true }).click();
  const node = page.locator(".node-card");
  const stage = page.locator(".preview-compare-stage");
  const divider = page.getByRole("slider", { name: "Preview comparison divider" });
  const percent = async () => Number(await divider.getAttribute("aria-valuenow"));
  const left = page.getByLabel("Left image", { exact: true }), right = page.getByLabel("Right image", { exact: true });
  const layout = () => page.getByLabel("Layout URLs").textContent().then(JSON.parse);
  const download = async (name, index) => {
    const link = node.getByRole("link", { name, exact: true });
    assert.equal(await link.getAttribute("href"), image(index));
    const received = page.waitForEvent("download");
    await link.click();
    const file = await received;
    assert.equal(file.suggestedFilename(), "MOOD_BOARD.png");
    assert.ok((await readFile(await file.path())).equals(assets[index]), name + " must preserve the displayed source bytes");
  };
  const settle = () => stage.locator("img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  const sample = async x => {
    await settle();
    const { data, info } = await sharp(await stage.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const i = (Math.round(info.height / 2) * info.width + Math.round(info.width * x)) * 3;
    return [...data.subarray(i, i + 3)];
  };
  await page.locator(".preview-layout-item").first().waitFor();
  await node.evaluate(el => { el.style.width = "330px"; });
  const initial = await layout();
  await node.locator(".preview-layout-item").nth(1).hover();
  await page.waitForFunction(() => document.querySelectorAll(".preview-layout-item img")[1]?.naturalWidth === 160);
  assert.equal(await node.locator(".preview-layout-item img").nth(1).getAttribute("data-full-resolution-url"), image(2));
  await node.screenshot({ path: path.join(directory, "layout-download.png") });
  await download("Download layout image 2", 2);
  assert.deepEqual(await layout(), initial);
  await tab("Compare");
  await node.evaluate(el => { el.style.width = "330px"; });
  assert.equal(await left.inputValue(), image(2));
  assert.equal(await right.inputValue(), image(3));
  await download("Download left image", 2);
  await download("Download right image", 3);
  assert.equal(await left.locator("option").count(), 3, "Layout duplicates are suppressed");
  assert.deepEqual(await sample(.25), [18, 52, 188]);
  assert.deepEqual(await sample(.75), [222, 67, 33]);
  assert.ok(await node.evaluate(el => el.scrollWidth <= el.clientWidth));
  await node.screenshot({ path: path.join(directory, "compact.png") });

  for (const scale of [.65, 1, 1.4]) {
    await node.evaluate((el, scale) => {
      el.style.width = "600px";
      el.style.transformOrigin = "center top";
      el.style.transform = `scale(${scale})`;
      el.style.setProperty("--comparison-scale", 1 / scale);
    }, scale);
    const bounds = await stage.boundingBox();
    const handle = await divider.locator("span").boundingBox();
    assert.ok(Math.abs(handle.width - 28) < 1);
    const drag = async to => {
      const handle = await divider.boundingBox();
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(handle.x + handle.width / 2 + 4, y);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width * to + 4, y, { steps: 4 });
    };
    await drag(.83);
    assert.ok(Math.abs(await percent() - 83) <= 1, "drag uses displayed bounds and preserves grab offset");
    await page.keyboard.press("Escape");
    await page.mouse.up();
    assert.equal(await percent(), 50);
    await drag(.2);
    await page.mouse.up();
    assert.ok(Math.abs(await percent() - 20) <= 1);
    await divider.press("Home");
    assert.equal(await percent(), 0);
    await divider.press("End");
    assert.equal(await percent(), 100);
    for (let i = 0; i < 5; i++) await divider.press("Shift+ArrowLeft");
    assert.equal(await percent(), 50);
  }
  await node.evaluate(el => { el.style.transform = "none"; el.style.removeProperty("--comparison-scale"); });
  await page.getByRole("button", { name: "Swap images" }).click();
  assert.equal(await right.inputValue(), image(2));
  await left.selectOption(image(1));
  await download("Download left image", 1);
  const alpha = await sample(.25);
  assert.ok(alpha.every(channel => channel === alpha[0]) && alpha[0] > 30, "clear pixels show the grid, not the other image");
  await right.selectOption(image(1));
  assert.equal(await left.inputValue(), image(2), "choosing the opposite side swaps the images");
  await tab("Preview");
  assert.equal(await page.locator(".preview-stage img").getAttribute("src"), image(3));
  await page.waitForFunction(() => document.querySelector(".preview-thumb-strip button.active img")?.naturalWidth === 160);
  await download("Download image", 3);
  await node.screenshot({ path: path.join(directory, "preview-download.png") });
  await tab("Compare");
  assert.equal(await right.inputValue(), image(1));
  await page.getByRole("button", { name: "Simulate next generation" }).click();
  assert.deepEqual(await layout(), [image(1), image(2), image(3)]);
  await right.selectOption(image(4));
  await settle();
  await node.screenshot({ path: path.join(directory, "mixed.png") });
  assert.deepEqual(await sample(.6), [57, 170, 76]);
  assert.deepEqual(await sample(.25), [18, 52, 188]);
  await tab("Preview");
  await download("Download image", 4);
  await tab("Layout");
  assert.deepEqual(await layout(), [image(1), image(2), image(3), image(4)]);
  await download("Download layout image 4", 4);
  for (let i = 0; i < 3; i++) await page.getByLabel("Remove from layout").first().click();
  await download("Download layout image 1", 4);
  await tab("Compare");
  assert.equal(await divider.count(), 0);
  assert.equal(await node.locator('[data-port-id="sourceIn"]').count(), 1);
  assert.equal(await node.getByText("Two images needed to compare").count(), 1);
  assert.deepEqual(errors, []);
  console.log({ ok: true, directory });
} finally {
  await browser?.close();
  await server.close();
}
