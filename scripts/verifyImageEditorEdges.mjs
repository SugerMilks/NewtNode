import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { zoomImageEditor } from "../test/browser/imageEditorControls.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(path.join(tmpdir(), "newt-preview-edges-"));
const color = [36, 52, 66];
const source = alpha => sharp({ create: { width: 1025, height: 683, channels: 4, background: { r: color[0], g: color[1], b: color[2], alpha } } }).png().toBuffer();
const opaque = await source(1), transparent = await source(.5);
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  for (const deviceScaleFactor of [1, 2]) {
    const page = await browser.newPage({ viewport: { width: 1439, height: 999 }, deviceScaleFactor });
    const errors = [], apiCalls = [];
    let alpha = false;
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/editor-portrait.png", route => route.fulfill({ contentType: "image/png", body: alpha ? transparent : opaque }));
    await page.route(/^https?:\/\/[^/]+\/api\//, route => { apiCalls.push(route.request().url()); return route.abort(); });
    const button = name => page.getByRole("button", { name, exact: true });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html?portrait`);
    await button("Open Editor").click();
    await button("Hand tool (H)").click();
    // The selection outline is a separate intentional overlay, not image alpha.
    await page.addStyleTag({ content: ".layers-object.selected { outline: none !important; }" });
    const checkEdges = async label => {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const rect = await page.locator(".layers-artboard").boundingBox();
      const viewport = await page.getByLabel("Layers image viewport", { exact: true }).boundingBox();
      const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const x0 = Math.ceil(rect.x * deviceScaleFactor), y0 = Math.ceil(rect.y * deviceScaleFactor);
      const x1 = Math.floor((rect.x + rect.width) * deviceScaleFactor) - 1, y1 = Math.floor((rect.y + rect.height) * deviceScaleFactor) - 1;
      const points = [];
      for (const fraction of [.2, .5, .8]) {
        const x = Math.round(x0 + (x1 - x0) * fraction), y = Math.round(y0 + (y1 - y0) * fraction);
        points.push([x0, y], [x1, y], [x, y0], [x, y1]);
      }
      let checked = 0;
      for (const [x, y] of points) {
        if (x / deviceScaleFactor <= viewport.x + 1 || x / deviceScaleFactor >= viewport.x + viewport.width - 1 || y / deviceScaleFactor <= viewport.y + 1 || y / deviceScaleFactor >= viewport.y + viewport.height - 1) continue;
        const actual = Array.from(data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3));
        assert.ok(actual.every((value, channel) => Math.abs(value - color[channel]) <= 2), `${label} at ${deviceScaleFactor}x: opaque edge ${x},${y} has a fringe: ${actual}`);
        checked++;
      }
      assert.ok(checked >= 4, "sample visible edges, not just interior pixels");
    };
    for (const viewport of [{ width: 1439, height: 999 }, { width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await zoomImageEditor(page, "0");
      await checkEdges(`${viewport.width}px fit`);
    }
    await page.setViewportSize({ width: 1439, height: 999 });
    await zoomImageEditor(page, "0");
    const rect = await page.locator(".layers-artboard").boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.wheel(0, -9);
    await page.waitForTimeout(150);
    await checkEdges("fractional zoom");
    await page.mouse.down(); await page.mouse.move(rect.x + rect.width / 2 + 7, rect.y + rect.height / 2 + 5, { steps: 4 }); await page.mouse.up();
    await checkEdges("panned");
    await zoomImageEditor(page, "0");
    await button("Layer adjustments").click();
    await page.getByLabel("Layer blur", { exact: true }).fill("6");
    await page.locator('.layers-object img[data-blur-ready="true"]').waitFor();
    await checkEdges("blurred");
    await page.screenshot({ path: path.join(directory, `opaque-${deviceScaleFactor}x.png`) });
    // Genuine alpha still reveals the checkerboard; the fix must not crop or fill it.
    alpha = true;
    await page.evaluate(() => localStorage.clear());
    await page.reload(); await button("Open Editor").click(); await button("Hand tool (H)").click();
    const image = page.locator(".layers-object img");
    const pixel = await image.evaluate(element => {
      const canvas = document.createElement("canvas"); canvas.width = element.naturalWidth; canvas.height = element.naturalHeight;
      const ctx = canvas.getContext("2d"); ctx.drawImage(element, 0, 0);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    });
    assert.equal(pixel[3], 128);
    assert.equal(await page.locator(".layers-artboard").evaluate(el => getComputedStyle(el).backgroundImage.includes("conic-gradient")), true);
    const state = JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent());
    assert.deepEqual([state.imageEditorDocument.width, state.imageEditorDocument.height], [1025, 683]);
    assert.deepEqual(state.imageEditorDocument.layers.map(({ x, y, width, height }) => ({ x, y, width, height })), [{ x: 0, y: 0, width: 1025, height: 683 }]);
    assert.deepEqual(errors, []); assert.deepEqual(apiCalls, []);
    await page.screenshot({ path: path.join(directory, `alpha-${deviceScaleFactor}x.png`) });
    await page.close();
  }
  console.log(JSON.stringify({ ok: true, paidCalls: 0, screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
