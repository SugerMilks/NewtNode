import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { nodeDraftStorageKey } from "../src/useNodeEditorDraft.js";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(path.join(tmpdir(), "newtnode-editor-drag-"));
const image = await readFile(path.join(root, "public/storyboard/MOOD_BOARD.png"));
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"),
  server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const errors = [], unexpected = [];
  for (const [width, scale] of [[1440, 0.8], [390, 0.5]]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", error => errors.push(error.message));
    let uploads = 0;
    await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
      const request = route.request(), pathname = new URL(request.url()).pathname;
      if (pathname === "/api/node/upload-asset") {
        uploads++; return route.fulfill({ json: { asset: { localUrl: "/uploads/drag-test.png", fileName: "Test image.png" } } });
      }
      const responses = {
        "/api/health": { ok: true, routes: { systemNewtPresets: true, newtPresets: true, projectCanvases: true } },
        "/api/settings": { apiKeysFound: false, modelPreferences: {}, nodePreferences: {}, generationProvider: "fal" },
        "/api/pricing": { enabled: false, sources: {}, catalog: null }, "/api/pricing/quote": { amountUsd: null },
        "/api/saved-workflows": [], "/api/newt-presets": [], "/api/history": []
      };
      if (!(pathname in responses)) unexpected.push(`${request.method()} ${pathname}`);
      return route.fulfill({ json: responses[pathname] ?? {} });
    });
    await page.route("**/uploads/drag-test.png", route => route.fulfill({ contentType: "image/png", body: image }));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-drag.html?scale=${scale}`);
    const canvas = page.locator(".node-canvas"), card = page.locator(".node-card.imageEditor");
    const button = name => page.getByRole("button", { name, exact: true });
    await canvas.waitFor();
    const hidePalette = button("Hide node palette");
    if (await hidePalette.isVisible()) await hidePalette.click();
    const snap = button("Snap nodes to grid");
    if (await snap.count() && await snap.getAttribute("aria-pressed") === "true") await snap.click();
    const draft = async () => {
      await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      return page.evaluate(key => JSON.parse(localStorage.getItem(key)), nodeDraftStorageKey);
    };
    const position = async () => { const node = (await draft()).nodes.find(node => node.type === "imageEditor"); return { x: node.x, y: node.y }; };
    const create = async () => {
      await canvas.click({ button: "right", position: { x: 30, y: 90 } });
      await page.locator(".node-context-menu").getByRole("button", { name: "Image Editor", exact: true }).click();
      await card.locator(".image-editor-body").waitFor();
    };
    const drag = async (target, dx, dy, offset) => {
      const box = await target.boundingBox(); assert.ok(box);
      const x = box.x + (offset?.x ?? box.width / 2), y = box.y + (offset?.y ?? box.height / 2);
      await page.mouse.move(x, y); await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 8 }); await page.mouse.up();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    const assertMove = async (target, dx, dy, offset) => {
      const before = await position(); await drag(target, dx, dy, offset); const after = await position();
      assert.ok(Math.abs(after.x - before.x - dx / scale) < 0.1, `first drag moves horizontally: ${JSON.stringify({ before, after, dx, scale })}`);
      assert.ok(Math.abs(after.y - before.y - dy / scale) < 0.1, "first drag moves vertically");
      assert.equal(await card.evaluate(el => el.classList.contains("selected")), true);
      return before;
    };
    await create();
    console.log(`First drag of a new empty editor at ${width}px, zoom ${scale}`);
    const original = await assertMove(card.getByText("Not connected", { exact: true }), 30, 20);
    await canvas.focus(); await page.keyboard.press("Control+z"); assert.deepEqual(await position(), original);
    await page.keyboard.press("Control+Shift+z");
    await assertMove(card.locator(".node-title"), 10, -10, { x: 8, y: 8 });
    await assertMove(card.locator(".image-editor-body"), -20, 10, { x: 3, y: 3 });
    await assertMove(card.getByText("Image output", { exact: true }), 10, -10);

    const beforeControls = await position();
    await drag(card.getByTitle("Disconnect Images"), 15, 10); assert.deepEqual(await position(), beforeControls);
    await drag(card.getByRole("button", { name: "Open Editor", exact: true }), 10, 10); assert.deepEqual(await position(), beforeControls);
    const chooser = page.waitForEvent("filechooser"); await card.getByRole("button", { name: "Add image", exact: true }).click();
    await (await chooser).setFiles([]); assert.deepEqual(await position(), beforeControls);
    assert.equal(uploads, 0);
    const attach = page.waitForEvent("filechooser"); await card.getByRole("button", { name: "Add image", exact: true }).click();
    await (await attach).setFiles({ name: "Test image.png", mimeType: "image/png", buffer: image });
    await page.waitForFunction(() => document.querySelector('.image-editor-preview img')?.naturalWidth > 0);
    assert.equal(uploads, 1); assert.deepEqual(await position(), beforeControls);
    await assertMove(card.getByText("Unpublished changes", { exact: true }), 10, 10);

    const beforeOpen = await position();
    await card.getByRole("button", { name: "Open Editor", exact: true }).click();
    await page.getByRole("dialog", { name: "Image Editor", exact: true }).waitFor();
    await button("Close Image Editor").click(); assert.deepEqual(await position(), beforeOpen);
    await canvas.click({ position: { x: 8, y: 8 } });
    await assertMove(card.getByText("Not connected", { exact: true }), -10, -10);
    const saved = await position(); await draft(); await page.reload();
    await card.locator(".image-editor-body").waitFor(); assert.deepEqual(await position(), saved);
    await assertMove(card.getByText("Not connected", { exact: true }), 10, 10);
    await page.screenshot({ path: path.join(directory, `canvas-drag-${width}.png`) });
    await page.close();
  }
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ ok: true, screenshots: directory, paidCalls: 0 }));
} finally { await browser?.close(); await server.close(); }
