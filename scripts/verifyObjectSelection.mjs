import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createServer } from "vite";
import { createObjectSelectionService } from "../server/object-selection.js";
import { stampPixelToWorld } from "../src/rasterCloneStamp.js";
import { undoImageEditor, zoomImageEditor } from "../test/browser/imageEditorControls.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)), directory = await mkdtemp(path.join(tmpdir(), "newtnode-object-ui-"));
const background = await sharp(await readFile(path.join(root, "public/storyboard/MOOD_BOARD.png"))).resize(800, 450, { fit: "cover" }).png().toBuffer();
const pixels = await sharp(background).extract({ left: 300, top: 80, width: 200, height: 280 }).ensureAlpha().raw().toBuffer();
for (let y = 35; y < 40; y++) for (let x = 20; x < 25; x++) pixels[(y * 200 + x) * 4 + 3] = 0;
pixels[(60 * 200 + 40) * 4 + 3] = 128;
const subject = await sharp(pixels, { raw: { width: 200, height: 280, channels: 4 } }).png().toBuffer();
await writeFile(path.join(directory, "editor-bg.png"), background); await writeFile(path.join(directory, "editor-subject.png"), subject);
const map = await sharp({ create: { width: 200, height: 280, channels: 4, background: "#000" } }).composite([
  { input: { create: { width: 70, height: 180, channels: 4, background: "#ff2255" } }, left: 15, top: 25 },
  { input: { create: { width: 65, height: 125, channels: 4, background: "#22cc77" } }, left: 110, top: 80 }
]).png().toBuffer();
let sequence = 0, submits = 0, downloadsFail = false, failUpload = false, pending = false;
const posts = [], histories = [], uploads = [], errors = [], unexpected = [];
const service = createObjectSelectionService({ directory, getKey: () => "fake-key", resolveAsset: async url => ({ filePath: path.join(directory, path.basename(url)) }),
  createTarget: async () => { const fileName = `editor-object-map-${++sequence}.png`; return { filePath: path.join(directory, fileName), publicPath: `/outputs/${fileName}` }; },
  readGenerated: async () => { if (downloadsFail) throw new Error("Test map download interruption"); return map; },
  recordHistory: async value => histories.push(value), sleep: ms => new Promise(resolve => setTimeout(resolve, Math.min(ms, 50))),
  clientFor: () => ({ storage: { upload: async () => "https://mock/source" }, queue: {
    submit: async () => { submits++; return { request_id: `mock-${submits}` }; },
    status: async () => ({ status: pending ? "IN_PROGRESS" : "COMPLETED" }),
    result: async () => ({ data: { task: "instance_segmentation", image: { url: "https://mock/map" } } })
  } }) });
const server = await createServer({ root, configFile: path.join(root, "test/browser/storyboard.config.js"), server: { host: "127.0.0.1", port: 0, hmr: false }, logLevel: "error" });
let browser;
try {
  await server.listen(); browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }); page.setDefaultTimeout(12000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/editor-*.png", async route => route.fulfill({ contentType: "image/png", body: await readFile(path.join(directory, path.basename(new URL(route.request().url()).pathname))) }));
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const url = new URL(route.request().url()), reply = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
    if (url.pathname === "/api/health") return reply({ routes: { imageLayers: true, imageLayersRotation: true, imageLayerMasks: true, imageObjectSelection: true } });
    if (url.pathname === "/api/node/object-selection") { const body = route.request().postDataJSON(); posts.push(body); return reply(await service.start(body), 202); }
    if (url.pathname.startsWith("/api/node/object-selection/")) return reply(await service.inspect(url.pathname.split("/").at(-1), { resume: url.searchParams.get("resume") === "true" }));
    if (url.pathname === "/api/node/upload-asset") {
      const form = await new Response(route.request().postDataBuffer(), { headers: { "content-type": route.request().headers()["content-type"] } }).formData();
      const buffer = Buffer.from(await form.get("asset").arrayBuffer()); uploads.push(buffer);
      if (failUpload) return reply({ error: "Test mask upload failure" }, 500);
      const name = `editor-object-mask-${uploads.length}.png`; await writeFile(path.join(directory, name), buffer); return reply({ asset: { localUrl: `/uploads/${name}` } });
    }
    unexpected.push(url.pathname); return route.abort();
  });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/test/browser/image-editor-node.html`;
  const button = name => page.getByRole("button", { name, exact: true }), tick = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const state = async () => { await tick(); return JSON.parse(await page.getByLabel("Editor state", { exact: true }).textContent()); };
  const layer = async () => (await state()).imageEditorDocument.layers[1];
  const point = async p => { const l = await layer(), board = await page.locator(".layers-artboard").boundingBox(), world = stampPixelToWorld(p, l, { width: 200, height: 280 }); return { x: board.x + world.x * board.width / 800, y: board.y + world.y * board.height / 450 }; };
  const clickObject = async (p, modifiers = []) => { const pos = await point(p); for (const key of modifiers) await page.keyboard.down(key); await page.mouse.click(pos.x, pos.y); for (const key of modifiers) await page.keyboard.up(key); await tick(); };
  const open = async () => { await button("Layer Mask").click(); await page.locator("canvas.raster-stamp-preview").waitFor(); await button("Object Select").click(); };
  const ready = () => page.getByText("2 objects / 0 selected", { exact: true }).waitFor();
  const undo = () => undoImageEditor(page);
  const alpha = (x, y) => page.locator("canvas.raster-stamp-preview").evaluate((el, p) => el.getContext("2d").getImageData(p.x, p.y, 1, 1).data[3], { x, y });
  const overlayColor = (x, y) => page.locator(".raster-mask-shape-preview").evaluate((el, p) => [...el.getContext("2d").getImageData(p.x, p.y, 1, 1).data], { x, y });
  const expectOverlay = async (x, y, expected) => {
    await tick(); const actual = await overlayColor(x, y);
    assert.ok(actual.every((value, i) => Math.abs(value - expected[i]) <= 3), `Overlay ${actual} should match ${expected}`);
  };
  await page.goto(url); await button("Open Editor").click(); await open();
  assert.equal(posts.length, 0, "opening tools never starts paid analysis");
  assert.ok(await page.getByText("Variable cost", { exact: true }).isVisible());
  pending = true; await button("Find Objects").click(); await page.getByRole("status").filter({ hasText: "Finding objects" }).waitFor();
  assert.ok(await page.locator(".raster-object-controls .layers-export-spinner").isVisible());
  await button("Close Image Editor").click();
  await page.locator(".image-editor-node-actions [role=status]").filter({ hasText: "Finding objects" }).waitFor();
  await button("Open Editor").click();
  await page.getByRole("status").filter({ hasText: "Finding objects" }).waitFor();
  await button("Close mask tools").click(); pending = false; await open(); await ready(); assert.equal(submits, 1);
  await clickObject({ x: 22, y: 37 }); await ready();
  const hover = await point({ x: 30, y: 50 }); await page.mouse.move(hover.x, hover.y); await tick();
  await expectOverlay(30, 50, [245, 214, 49, 65]);
  await expectOverlay(15, 50, [245, 214, 49, 235]);
  await clickObject({ x: 30, y: 50 }); await page.getByText("2 objects / 1 selected", { exact: true }).waitFor();
  await expectOverlay(30, 50, [56, 214, 232, 100]);
  await expectOverlay(15, 50, [56, 214, 232, 235]);
  const otherHover = await point({ x: 130, y: 100 }); await page.mouse.move(otherHover.x, otherHover.y);
  await expectOverlay(30, 50, [56, 214, 232, 100]);
  await expectOverlay(130, 100, [245, 214, 49, 65]);
  await clickObject({ x: 130, y: 100 }, ["Shift"]); await page.getByText("2 objects / 2 selected", { exact: true }).waitFor();
  await expectOverlay(130, 100, [56, 214, 232, 100]);
  await clickObject({ x: 30, y: 50 }, ["Alt"]); await page.getByText("2 objects / 1 selected", { exact: true }).waitFor();
  await expectOverlay(30, 50, [245, 214, 49, 65]);
  await undo(); await page.getByText("2 objects / 2 selected", { exact: true }).waitFor();
  await expectOverlay(30, 50, [56, 214, 232, 100]);
  await clickObject({ x: 30, y: 50 });
  await page.mouse.move(otherHover.x, otherHover.y); await tick();
  await page.screenshot({ path: path.join(directory, "object-select-desktop.png") });
  const original = await layer(); await button("Make Mask").click(); await tick(); assert.equal(await alpha(30, 50), 255); assert.equal(await alpha(130, 100), 0); assert.equal(await alpha(40, 60), 128);
  await undo(); await tick(); assert.equal(await alpha(130, 100), 255); await undoImageEditor(page, true); await tick(); assert.equal(await alpha(130, 100), 0);
  assert.equal(await button("Brush mask").getAttribute("aria-pressed"), "true");
  await page.getByLabel("Mask brush size", { exact: true }).fill("10"); await page.getByLabel("Mask brush hardness", { exact: true }).fill("100");
  await clickObject({ x: 30.5, y: 50.5 }); assert.equal(await alpha(30, 50), 0); await undo(); await tick(); assert.equal(await alpha(30, 50), 255);
  failUpload = true; await button("Apply Mask").click(); await page.getByRole("alert").filter({ hasText: "Test mask upload" }).waitFor(); assert.equal((await layer()).maskUrl, undefined);
  failUpload = false; await button("Apply Mask").click(); await page.locator(".raster-mask-panel").waitFor({ state: "detached" });
  assert.equal((await layer()).url, original.url); assert.ok((await layer()).maskUrl); await undo();
  await open(); await ready(); await clickObject({ x: 30, y: 50 }); await button("Extract to Layer").click(); await page.locator(".raster-mask-panel").waitFor({ state: "detached" });
  let doc = (await state()).imageEditorDocument; assert.equal(doc.layers.length, 3); assert.deepEqual(doc.layers[1], original);
  const extracted = doc.layers[2]; assert.equal(extracted.url, original.url); assert.ok(extracted.maskUrl); assert.equal(extracted.x, original.x); assert.equal(extracted.rotation, original.rotation);
  const uploaded = await sharp(uploads.at(-1)).greyscale().raw().toBuffer(); assert.equal(uploaded[50 * 200 + 30], 255); assert.equal(uploaded[100 * 200 + 130], 0);
  await undo(); assert.equal((await state()).imageEditorDocument.layers.length, 2); await undoImageEditor(page, true); assert.equal((await state()).imageEditorDocument.layers[2].id, extracted.id); await undo();
  assert.equal(submits, 1); assert.equal(posts.length, 1, "hover, selection, masks, extraction and Undo are local");
  console.log("Rotation, pan, cache after reload and saving recovery");
  await button("Close Image Editor").click();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith("newtnode-object-selection:"));
    const { requestId } = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ requestId, noSubmission: false }));
  });
  await page.evaluate(() => { const data = JSON.parse(localStorage.getItem("qa-image-editor")); data.imageEditorDocument.layers[1].rotation = 25; localStorage.setItem("qa-image-editor", JSON.stringify(data)); });
  await page.reload(); await button("Open Editor").click(); await open(); await ready(); await zoomImageEditor(page);
  const restored = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith("newtnode-object-selection:"));
    return JSON.parse(localStorage.getItem(key)).completed;
  });
  assert.equal(restored.requestId, posts[0].requestId, "older receipts upgrade without resubmission");
  assert.equal(restored.result.ids, undefined, "decoded pixel data must not enter browser storage");
  const center = await point({ x: 100, y: 140 }); await page.getByLabel("Layers image viewport", { exact: true }).focus(); await page.mouse.move(center.x, center.y); await page.keyboard.down("Space"); await page.mouse.down(); await page.mouse.move(center.x + 20, center.y + 10); await page.mouse.up(); await page.keyboard.up("Space");
  await clickObject({ x: 130, y: 100 }); await page.getByText("2 objects / 1 selected", { exact: true }).waitFor(); await button("Make Mask").click(); await tick(); assert.equal(await alpha(130, 100), 255); assert.equal(await alpha(30, 50), 0);
  const discard = page.getByRole("alertdialog", { name: "Discard mask changes?" });
  await button("Close mask tools").click();
  await discard.waitFor();
  await page.keyboard.press("Escape");
  await discard.waitFor({ state: "hidden" });
  assert.equal(await alpha(130, 100), 255);
  assert.equal(await alpha(30, 50), 0);
  await button("Close mask tools").click();
  await discard.getByRole("button", { name: "Discard" }).click();
  await open(); await ready(); assert.equal(submits, 1);
  downloadsFail = true; await button("Find Objects Again").click();
  await page.getByRole("alertdialog", { name: "Find objects again?" }).getByRole("button", { name: "Analyze Again", exact: true }).click();
  await button("Check Request").waitFor(); assert.equal(submits, 2);
  await ready(); assert.ok(await button("Find Objects Again").isDisabled());
  await clickObject({ x: 30, y: 50 }); assert.ok(await button("Make Mask").isEnabled(), "a failed refresh preserves the working map");
  await button("Close mask tools").click(); await open(); await button("Check Request").waitFor(); await ready();
  downloadsFail = false; await button("Check Request").click();
  await button("Check Request").waitFor({ state: "detached" });
  await page.waitForFunction(() => !document.querySelector('[aria-label="Find Objects Again"]')?.disabled);
  await ready(); assert.equal(submits, 2, "recovering local saving never repeats detection");
  await page.setViewportSize({ width: 390, height: 844 }); await tick(); await button("Object Select").scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(directory, "object-select-mobile.png") });
  assert.equal(await page.locator(".image-editor-dialog").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  assert.equal(await page.locator(".raster-mask-panel").evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
  for (const icon of await page.locator(".raster-object-controls button svg").all()) { const box = await icon.boundingBox(); assert.ok(box.width >= 15 && box.height >= 15); }
  assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
  console.log(JSON.stringify({ ok: true, submissions: submits, paidCalls: 0, uploads: uploads.length, screenshots: directory }));
} finally { await browser?.close(); await server.close(); }
