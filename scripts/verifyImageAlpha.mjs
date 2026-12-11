import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { writeImageThumbnail } from "../server/image-thumbnails.js";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-image-alpha-"));
const source = path.join(directory, "alpha.png"), thumbnail = path.join(directory, "alpha-preview.webp");
await sharp({ create: { width: 1200, height: 720, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    { input: { create: { width: 400, height: 720, channels: 4, background: { r: 50, g: 160, b: 220, alpha: .5 } } }, left: 400, top: 0 },
    { input: { create: { width: 400, height: 720, channels: 4, background: "#e7cf35" } }, left: 800, top: 0 }
  ]).png().toFile(source);
await writeImageThumbnail(source, thumbnail);
const original = await readFile(source), alphaPreview = await readFile(thumbnail);
const opaque = await sharp({ create: { width: 600, height: 360, channels: 3, background: "#8090a0" } }).png().toBuffer();
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], unexpected = [], previews = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/outputs/**", route => {
    const url = new URL(route.request().url());
    if (url.pathname === "/outputs/alpha.png") return route.fulfill({ contentType: "image/png", body: original });
    if (url.pathname === "/outputs/opaque.png") return route.fulfill({ contentType: "image/png", body: opaque });
    unexpected.push(url.pathname); return route.abort();
  });
  await page.route(/^https?:\/\/[^/]+\/api\//, route => {
    const url = new URL(route.request().url()), sourceUrl = url.searchParams.get("url");
    if (url.pathname === "/api/media-thumbnail" && ["/outputs/alpha.png", "/outputs/opaque.png"].includes(sourceUrl)) {
      previews.push(sourceUrl);
      return route.fulfill({ contentType: sourceUrl === "/outputs/alpha.png" ? "image/webp" : "image/png", body: sourceUrl === "/outputs/alpha.png" ? alphaPreview : opaque });
    }
    unexpected.push(url.pathname); return route.abort();
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/media-alpha.html`);
  const alpha = page.getByRole("region", { name: "Transparent image" }).locator("img");
  const opaqueImage = page.getByRole("region", { name: "Opaque image" }).locator("img");
  await page.waitForFunction(() => [...document.querySelectorAll(".media-preview img")].every(image => image.complete && image.naturalWidth));
  assert.ok(previews.includes("/outputs/alpha.png"), "legacy JPEG preview must be bypassed");
  assert.equal(await alpha.getAttribute("data-full-resolution-url"), "/outputs/alpha.png");
  const alphaPixels = await alpha.evaluate(image => {
    const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d"); context.drawImage(image, 0, 0);
    return [.1, .5, .9].map(x => context.getImageData(Math.floor(canvas.width * x), 100, 1, 1).data[3]);
  });
  assert.deepEqual(alphaPixels, [0, 128, 255]);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await alpha.evaluate(image => getComputedStyle(image).backgroundColor), "rgba(0, 0, 0, 0)");
    assert.match(await alpha.evaluate(image => getComputedStyle(image.parentElement).backgroundImage), /conic-gradient/);
    assert.equal(await page.locator(".media-preview.empty").evaluate(element => getComputedStyle(element).backgroundImage), "none");
    const box = await alpha.boundingBox(), opaqueBox = await opaqueImage.boundingBox();
    const screenshot = await page.screenshot({ path: path.join(directory, `preview-${width}.png`) });
    const { data, info } = await sharp(screenshot).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixel = (x, y) => [...data.subarray((Math.floor(y) * info.width + Math.floor(x)) * 4, (Math.floor(y) * info.width + Math.floor(x)) * 4 + 3)];
    const colors = new Set();
    for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) colors.add(pixel(box.x + box.width * .1 + x, box.y + box.height * .4 + y).join(","));
    assert.deepEqual([...colors].sort(), ["37,37,37", "48,48,48"], "transparent pixels reveal the checkerboard, not a black fill");
    assert.deepEqual(pixel(opaqueBox.x + opaqueBox.width * .5, opaqueBox.y + opaqueBox.height * .5), [128, 144, 160], "opaque images cover the checkerboard");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  const drag = await alpha.evaluate(image => {
    const dataTransfer = new DataTransfer(); image.parentElement.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
    return JSON.parse(dataTransfer.getData("application/x-newtnode-output"));
  });
  assert.equal(drag.url, "/outputs/alpha.png"); assert.equal(drag.mimeType, "image/png");
  await alpha.dblclick();
  const opened = JSON.parse(await page.getByLabel("Opened preview").textContent());
  assert.equal(opened.url, "/outputs/alpha.png"); assert.equal(opened.editContext.nodeId, "alpha");
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ ok: true, checks: "partial alpha, legacy preview refresh, checkerboard pixels, opaque images, full-resolution drag/expand, desktop/mobile; no paid calls", screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
